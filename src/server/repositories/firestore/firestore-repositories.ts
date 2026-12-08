import 'server-only';
import type {
  AccountProfile,
  CloudAssetRecord,
  CloudProjectFolder,
  CloudProjectMetadata,
  CloudProjectRevision,
  CloudVersionRecord,
  WorkspaceMembership,
  WorkspaceRecord,
} from '@/lib/cloud-types';
import type { SiteProject, SiteVersion } from '@/lib/editor-types';
import { sanitizeFileName } from '@/lib/sanitize';
import { sha256StringHex } from '@/lib/crypto-hash';
import { getServerEnvStatus } from '../../config/server-env';
import { getFirebaseAdmin } from '../../database/firebase-admin-client';
import { ApiError } from '../../errors/api-errors';
import type {
  CloudAssetContentResult,
  CloudBackendRepositories,
  CloudSaveRevisionResult,
  ProjectListQuery,
  ProjectListResult,
  VerifiedCaller,
} from '../contracts';

const INLINE_DOC_MAX_BYTES = 400 * 1024; // Keep Firestore documents well below 1 MiB limit
const MAX_FOLDER_DEPTH = 6;
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

function safeIdSegment(raw: string): string {
  return raw.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120) || 'id';
}

export function personalWorkspaceIdForUid(uid: string): string {
  return `ws_${safeIdSegment(uid)}`;
}

async function storeRevisionPayload(
  workspaceId: string,
  projectId: string,
  revision: number,
  serializedJson: string,
  sizeBytes: number
): Promise<{ storageObjectPath: string; inlineDocumentJson?: string }> {
  const objectPath = `workspaces/${safeIdSegment(workspaceId)}/projects/${safeIdSegment(projectId)}/revisions/rev-${revision}.json`;
  if (sizeBytes <= INLINE_DOC_MAX_BYTES) {
    return { storageObjectPath: objectPath, inlineDocumentJson: serializedJson };
  }
  const { storage, storageBucket } = getFirebaseAdmin();
  const bucket = storage.bucket(storageBucket);
  await bucket.file(objectPath).save(Buffer.from(serializedJson, 'utf8'), {
    contentType: 'application/json; charset=utf-8',
    resumable: false,
  });
  return { storageObjectPath: objectPath };
}

async function readRevisionPayload(rev: CloudProjectRevision): Promise<SiteProject> {
  if (rev.inlineDocumentJson) {
    return JSON.parse(rev.inlineDocumentJson) as SiteProject;
  }
  const { storage, storageBucket } = getFirebaseAdmin();
  const bucket = storage.bucket(storageBucket);
  const [buf] = await bucket.file(rev.storageObjectPath).download();
  return JSON.parse(buf.toString('utf8')) as SiteProject;
}

async function cleanupStagedObjectSafe(objectPath: string): Promise<void> {
  try {
    const { storage, storageBucket } = getFirebaseAdmin();
    await storage.bucket(storageBucket).file(objectPath).delete({ ignoreNotFound: true });
  } catch {
    /* ignore orphan cleanup errors */
  }
}

export class FirestoreCloudRepositories implements CloudBackendRepositories {
  readonly modeName = 'firebase_admin' as const;

  async ensureAccountAndWorkspace(caller: VerifiedCaller): Promise<{
    account: AccountProfile;
    workspace: WorkspaceRecord;
    membership: WorkspaceMembership;
  }> {
    const { db } = getFirebaseAdmin();
    const env = getServerEnvStatus();
    const workspaceId = personalWorkspaceIdForUid(caller.uid);
    const accRef = db.collection('accounts').doc(caller.uid);
    const wsRef = db.collection('workspaces').doc(workspaceId);
    const memRef = wsRef.collection('memberships').doc(caller.uid);

    return await db.runTransaction(async (tx) => {
      const [accSnap, wsSnap, memSnap] = await Promise.all([
        tx.get(accRef),
        tx.get(wsRef),
        tx.get(memRef),
      ]);
      const now = Date.now();

      let account: AccountProfile;
      if (!accSnap.exists) {
        account = {
          uid: caller.uid,
          email: caller.email,
          emailVerified: caller.emailVerified,
          displayName: caller.displayName,
          defaultWorkspaceId: workspaceId,
          status: 'active',
          preferences: {},
          createdAt: now,
          updatedAt: now,
          lastSignedInAt: now,
        };
        tx.set(accRef, account);
      } else {
        const prev = accSnap.data() as AccountProfile;
        account = {
          ...prev,
          email: caller.email || prev.email,
          emailVerified: caller.emailVerified,
          lastSignedInAt: now,
        };
        tx.set(accRef, { email: account.email, emailVerified: account.emailVerified, lastSignedInAt: now }, { merge: true });
      }

      let workspace: WorkspaceRecord;
      if (!wsSnap.exists) {
        workspace = {
          id: workspaceId,
          ownerId: caller.uid,
          type: 'personal',
          name: `${caller.displayName}'s Workspace`,
          quotaBytes: env.workspaceQuotaBytes,
          usedAssetBytes: 0,
          usedRevisionBytes: 0,
          reservedUploadBytes: 0,
          createdAt: now,
          updatedAt: now,
        };
        tx.set(wsRef, workspace);
      } else {
        workspace = wsSnap.data() as WorkspaceRecord;
      }

      let membership: WorkspaceMembership;
      if (!memSnap.exists) {
        membership = {
          id: caller.uid,
          workspaceId,
          userId: caller.uid,
          role: 'owner',
          createdAt: now,
          updatedAt: now,
        };
        tx.set(memRef, membership);
      } else {
        membership = memSnap.data() as WorkspaceMembership;
      }

      return { account, workspace, membership };
    });
  }

  async getAccount(uid: string): Promise<AccountProfile | null> {
    const { db } = getFirebaseAdmin();
    const snap = await db.collection('accounts').doc(uid).get();
    return snap.exists ? (snap.data() as AccountProfile) : null;
  }

  async updateAccount(
    uid: string,
    patch: Partial<Pick<AccountProfile, 'displayName' | 'preferences'>>
  ): Promise<AccountProfile> {
    const { db } = getFirebaseAdmin();
    const ref = db.collection('accounts').doc(uid);
    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new ApiError('NOT_FOUND', 'Account profile not found.');
      const cur = snap.data() as AccountProfile;
      const updated: AccountProfile = {
        ...cur,
        displayName: patch.displayName ?? cur.displayName,
        preferences: patch.preferences ? { ...cur.preferences, ...patch.preferences } : cur.preferences,
        updatedAt: Date.now(),
      };
      tx.set(ref, updated);
      return updated;
    });
  }

  async listWorkspaces(uid: string): Promise<WorkspaceRecord[]> {
    const { db } = getFirebaseAdmin();
    const snap = await db.collection('workspaces').where('ownerId', '==', uid).get();
    return snap.docs.map((d) => d.data() as WorkspaceRecord);
  }

  async getWorkspace(workspaceId: string): Promise<WorkspaceRecord | null> {
    const { db } = getFirebaseAdmin();
    const snap = await db.collection('workspaces').doc(workspaceId).get();
    return snap.exists ? (snap.data() as WorkspaceRecord) : null;
  }

  async getMembership(workspaceId: string, uid: string): Promise<WorkspaceMembership | null> {
    const { db } = getFirebaseAdmin();
    const snap = await db.collection('workspaces').doc(workspaceId).collection('memberships').doc(uid).get();
    return snap.exists ? (snap.data() as WorkspaceMembership) : null;
  }

  async listProjects(workspaceId: string, query: ProjectListQuery): Promise<ProjectListResult> {
    const { db } = getFirebaseAdmin();
    const limit = Math.max(1, Math.min(100, query.limit ?? 30));
    let ref: FirebaseFirestore.Query = db
      .collection('workspaces')
      .doc(workspaceId)
      .collection('projects')
      .orderBy('updatedAt', 'desc');

    if (query.status && query.status !== 'all') {
      ref = db
        .collection('workspaces')
        .doc(workspaceId)
        .collection('projects')
        .where('status', '==', query.status)
        .orderBy('updatedAt', 'desc');
    }

    const snap = await ref.limit(limit + 1).get();
    const all = snap.docs.map((d) => d.data() as CloudProjectMetadata);
    const filtered =
      query.folderId !== undefined ? all.filter((p) => p.folderId === query.folderId) : all;
    const hasMore = filtered.length > limit;
    const items = filtered.slice(0, limit);
    return {
      items,
      nextCursor: hasMore && items.length > 0 ? items[items.length - 1].id : null,
    };
  }

  async getProjectMetadata(workspaceId: string, projectId: string): Promise<CloudProjectMetadata | null> {
    const { db } = getFirebaseAdmin();
    const snap = await db
      .collection('workspaces')
      .doc(workspaceId)
      .collection('projects')
      .doc(projectId)
      .get();
    return snap.exists ? (snap.data() as CloudProjectMetadata) : null;
  }

  async getProjectDocument(
    workspaceId: string,
    projectId: string,
    revision?: number
  ): Promise<{ metadata: CloudProjectMetadata; document: SiteProject }> {
    const { db } = getFirebaseAdmin();
    const meta = await this.getProjectMetadata(workspaceId, projectId);
    if (!meta) throw new ApiError('NOT_FOUND', 'Project not found.');
    const targetRev = revision ?? meta.currentRevision;
    const revSnap = await db
      .collection('workspaces')
      .doc(workspaceId)
      .collection('projects')
      .doc(projectId)
      .collection('revisions')
      .doc(String(targetRev))
      .get();
    if (!revSnap.exists) {
      throw new ApiError('NOT_FOUND', `Revision ${targetRev} was not found.`);
    }
    const revData = revSnap.data() as CloudProjectRevision;
    const document = await readRevisionPayload(revData);
    return { metadata: meta, document };
  }

  async listProjectRevisions(
    workspaceId: string,
    projectId: string,
    limit = 25
  ): Promise<CloudProjectRevision[]> {
    const { db } = getFirebaseAdmin();
    const snap = await db
      .collection('workspaces')
      .doc(workspaceId)
      .collection('projects')
      .doc(projectId)
      .collection('revisions')
      .orderBy('revision', 'desc')
      .limit(Math.max(1, Math.min(100, limit)))
      .get();
    return snap.docs.map((d) => d.data() as CloudProjectRevision);
  }

  async createProject(params: {
    workspaceId: string;
    ownerId: string;
    projectId: string;
    operationId: string;
    name: string;
    description: string;
    category: string;
    folderId: string | null;
    document: SiteProject;
    serializedJson: string;
    sizeBytes: number;
    sha256: string;
  }) {
    const { db } = getFirebaseAdmin();
    const env = getServerEnvStatus();
    if (params.sizeBytes > env.projectMaxBytes) {
      throw new ApiError('PAYLOAD_TOO_LARGE', `Project exceeds ${env.projectMaxBytes} byte maximum.`);
    }

    const wsRef = db.collection('workspaces').doc(params.workspaceId);
    const projRef = wsRef.collection('projects').doc(params.projectId);
    const revRef = projRef.collection('revisions').doc('1');
    const opRef = wsRef.collection('idempotency').doc(params.operationId);

    const staged = await storeRevisionPayload(
      params.workspaceId,
      params.projectId,
      1,
      params.serializedJson,
      params.sizeBytes
    );

    try {
      return await db.runTransaction(async (tx) => {
        const [wsSnap, projSnap, opSnap] = await Promise.all([
          tx.get(wsRef),
          tx.get(projRef),
          tx.get(opRef),
        ]);

        if (opSnap.exists) {
          const opData = opSnap.data() as {
            operationType: string;
            projectId: string;
            sha256: string;
            metadata: CloudProjectMetadata;
            revisionRecord: CloudProjectRevision;
          };
          if (opData.operationType !== 'create_project' || opData.sha256 !== params.sha256) {
            throw new ApiError('INVALID_REQUEST', 'Idempotency key reused with mismatched payload.');
          }
          return { metadata: opData.metadata, revisionRecord: opData.revisionRecord, idempotentReplay: true };
        }

        if (projSnap.exists) {
          throw new ApiError('REVISION_CONFLICT', `Project "${params.projectId}" already exists.`);
        }
        const ws = wsSnap.data() as WorkspaceRecord | undefined;
        if (!ws) throw new ApiError('NOT_FOUND', 'Workspace not found.');

        const nextTotal = ws.usedAssetBytes + ws.usedRevisionBytes + ws.reservedUploadBytes + params.sizeBytes;
        if (nextTotal > ws.quotaBytes) {
          throw new ApiError('QUOTA_EXCEEDED', 'Workspace storage quota exceeded.');
        }

        const now = Date.now();
        const metadata: CloudProjectMetadata = {
          id: params.projectId,
          workspaceId: params.workspaceId,
          ownerId: params.ownerId,
          name: params.name,
          description: params.description,
          category: params.category,
          tags: [],
          folderId: params.folderId,
          favorite: false,
          status: 'active',
          pageCount: params.document.pages.length,
          subdomain: params.document.subdomain,
          currentRevision: 1,
          currentRevisionObjectPath: staged.storageObjectPath,
          documentSizeBytes: params.sizeBytes,
          documentSha256: params.sha256,
          schemaVersion: 2,
          createdAt: now,
          updatedAt: now,
        };

        const revisionRecord: CloudProjectRevision = {
          id: '1',
          projectId: params.projectId,
          workspaceId: params.workspaceId,
          ownerId: params.ownerId,
          revision: 1,
          baseRevision: 0,
          operationId: params.operationId,
          createdBy: params.ownerId,
          storageObjectPath: staged.storageObjectPath,
          ...(staged.inlineDocumentJson ? { inlineDocumentJson: staged.inlineDocumentJson } : {}),
          sizeBytes: params.sizeBytes,
          sha256: params.sha256,
          createdAt: now,
        };

        tx.set(projRef, metadata);
        tx.set(revRef, revisionRecord);
        tx.update(wsRef, { usedRevisionBytes: ws.usedRevisionBytes + params.sizeBytes, updatedAt: now });
        tx.set(opRef, {
          operationType: 'create_project',
          projectId: params.projectId,
          sha256: params.sha256,
          metadata,
          revisionRecord,
          expiresAt: now + IDEMPOTENCY_TTL_MS,
        });

        return { metadata, revisionRecord, idempotentReplay: false };
      });
    } catch (err) {
      if (!staged.inlineDocumentJson) {
        await cleanupStagedObjectSafe(staged.storageObjectPath);
      }
      throw err;
    }
  }

  async updateProjectMetadata(
    workspaceId: string,
    projectId: string,
    patch: Partial<Pick<CloudProjectMetadata, 'name' | 'description' | 'category' | 'tags' | 'folderId' | 'favorite'>>
  ): Promise<CloudProjectMetadata> {
    const { db } = getFirebaseAdmin();
    const wsRef = db.collection('workspaces').doc(workspaceId);
    const projRef = wsRef.collection('projects').doc(projectId);

    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(projRef);
      if (!snap.exists) throw new ApiError('NOT_FOUND', 'Project not found.');
      const cur = snap.data() as CloudProjectMetadata;

      if (patch.folderId) {
        const folderSnap = await tx.get(wsRef.collection('folders').doc(patch.folderId));
        if (!folderSnap.exists) {
          throw new ApiError('NOT_FOUND', 'Target folder was not found in this workspace.');
        }
      }

      const updated: CloudProjectMetadata = {
        ...cur,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.category !== undefined ? { category: patch.category } : {}),
        ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
        ...(patch.folderId !== undefined ? { folderId: patch.folderId } : {}),
        ...(patch.favorite !== undefined ? { favorite: patch.favorite } : {}),
        updatedAt: Date.now(),
      };
      tx.set(projRef, updated);
      return updated;
    });
  }

  async saveRevisionCompareAndSet(params: {
    workspaceId: string;
    actorUid: string;
    projectId: string;
    baseRevision: number;
    operationId: string;
    document: SiteProject;
    serializedJson: string;
    sizeBytes: number;
    sha256: string;
    forceOverwrite?: boolean;
  }): Promise<CloudSaveRevisionResult> {
    const { db } = getFirebaseAdmin();
    const env = getServerEnvStatus();
    if (params.sizeBytes > env.projectMaxBytes) {
      throw new ApiError('PAYLOAD_TOO_LARGE', `Revision exceeds ${env.projectMaxBytes} byte limit.`);
    }

    const wsRef = db.collection('workspaces').doc(params.workspaceId);
    const projRef = wsRef.collection('projects').doc(params.projectId);
    const opRef = wsRef.collection('idempotency').doc(params.operationId);

    const preMeta = await this.getProjectMetadata(params.workspaceId, params.projectId);
    if (!preMeta) throw new ApiError('NOT_FOUND', 'Project not found.');
    const tentativeRev = preMeta.currentRevision + 1;
    const staged = await storeRevisionPayload(
      params.workspaceId,
      params.projectId,
      tentativeRev,
      params.serializedJson,
      params.sizeBytes
    );

    try {
      return await db.runTransaction(async (tx) => {
        const [wsSnap, projSnap, opSnap] = await Promise.all([
          tx.get(wsRef),
          tx.get(projRef),
          tx.get(opRef),
        ]);

        if (opSnap.exists) {
          const prev = opSnap.data() as {
            operationType: string;
            projectId: string;
            sha256: string;
            metadata: CloudProjectMetadata;
            revisionRecord: CloudProjectRevision;
          };
          if (
            prev.operationType !== 'save_revision' ||
            prev.projectId !== params.projectId ||
            prev.sha256 !== params.sha256
          ) {
            throw new ApiError('INVALID_REQUEST', 'Idempotency operationId reused for a different revision.');
          }
          return { metadata: prev.metadata, revisionRecord: prev.revisionRecord, idempotentReplay: true };
        }

        if (!projSnap.exists) throw new ApiError('NOT_FOUND', 'Project not found.');
        const cur = projSnap.data() as CloudProjectMetadata;
        if (cur.status === 'trashed') {
          throw new ApiError('FORBIDDEN', 'Cannot save revisions to a trashed project. Restore it first.');
        }

        if (!params.forceOverwrite && cur.currentRevision !== params.baseRevision) {
          throw new ApiError(
            'REVISION_CONFLICT',
            `Revision conflict: client based on r${params.baseRevision}, server is at r${cur.currentRevision}.`,
            { status: 409, retryable: false }
          );
        }

        const ws = wsSnap.data() as WorkspaceRecord;
        const deltaBytes = params.sizeBytes - cur.documentSizeBytes;
        if (deltaBytes > 0 && ws.usedAssetBytes + ws.usedRevisionBytes + ws.reservedUploadBytes + deltaBytes > ws.quotaBytes) {
          throw new ApiError('QUOTA_EXCEEDED', 'Workspace storage quota exceeded.');
        }

        const nextRev = cur.currentRevision + 1;
        const now = Date.now();
        const revRef = projRef.collection('revisions').doc(String(nextRev));

        const revisionRecord: CloudProjectRevision = {
          id: String(nextRev),
          projectId: params.projectId,
          workspaceId: params.workspaceId,
          ownerId: cur.ownerId,
          revision: nextRev,
          baseRevision: params.baseRevision,
          operationId: params.operationId,
          createdBy: params.actorUid,
          storageObjectPath: staged.storageObjectPath,
          ...(staged.inlineDocumentJson ? { inlineDocumentJson: staged.inlineDocumentJson } : {}),
          sizeBytes: params.sizeBytes,
          sha256: params.sha256,
          createdAt: now,
        };

        const updatedMeta: CloudProjectMetadata = {
          ...cur,
          name: params.document.name || cur.name,
          pageCount: params.document.pages.length,
          subdomain: params.document.subdomain || cur.subdomain,
          currentRevision: nextRev,
          currentRevisionObjectPath: staged.storageObjectPath,
          documentSizeBytes: params.sizeBytes,
          documentSha256: params.sha256,
          updatedAt: now,
        };

        tx.set(revRef, revisionRecord);
        tx.set(projRef, updatedMeta);
        tx.update(wsRef, {
          usedRevisionBytes: Math.max(0, ws.usedRevisionBytes + deltaBytes),
          updatedAt: now,
        });
        tx.set(opRef, {
          operationType: 'save_revision',
          projectId: params.projectId,
          sha256: params.sha256,
          metadata: updatedMeta,
          revisionRecord,
          expiresAt: now + IDEMPOTENCY_TTL_MS,
        });

        return { metadata: updatedMeta, revisionRecord, idempotentReplay: false };
      });
    } catch (err) {
      if (!staged.inlineDocumentJson) {
        await cleanupStagedObjectSafe(staged.storageObjectPath);
      }
      throw err;
    }
  }

  async duplicateProject(params: {
    workspaceId: string;
    actorUid: string;
    sourceProjectId: string;
    newProjectId: string;
    operationId: string;
    newName?: string;
  }) {
    const source = await this.getProjectDocument(params.workspaceId, params.sourceProjectId);
    const clonedDoc = structuredClone(source.document);
    clonedDoc.id = params.newProjectId;
    clonedDoc.name = params.newName || `${source.metadata.name} (Copy)`;
    clonedDoc.publishedSnapshot = undefined;
    clonedDoc.publishedAt = undefined;
    clonedDoc.updatedAt = Date.now();
    const serializedJson = JSON.stringify(clonedDoc);
    const sizeBytes = new TextEncoder().encode(serializedJson).byteLength;
    const sha256 = await sha256StringHex(serializedJson);

    const created = await this.createProject({
      workspaceId: params.workspaceId,
      ownerId: params.actorUid,
      projectId: params.newProjectId,
      operationId: params.operationId,
      name: clonedDoc.name,
      description: source.metadata.description,
      category: source.metadata.category,
      folderId: source.metadata.folderId,
      document: clonedDoc,
      serializedJson,
      sizeBytes,
      sha256,
    });
    return { metadata: created.metadata, idempotentReplay: created.idempotentReplay };
  }

  async transitionProjectLifecycle(
    workspaceId: string,
    projectId: string,
    action: 'archive' | 'unarchive' | 'trash' | 'restore'
  ): Promise<CloudProjectMetadata> {
    const { db } = getFirebaseAdmin();
    const wsRef = db.collection('workspaces').doc(workspaceId);
    const projRef = wsRef.collection('projects').doc(projectId);

    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(projRef);
      if (!snap.exists) throw new ApiError('NOT_FOUND', 'Project not found.');
      const cur = snap.data() as CloudProjectMetadata;
      const now = Date.now();

      const next: CloudProjectMetadata = { ...cur, updatedAt: now };
      if (action === 'archive') {
        next.status = 'archived';
        next.archivedAt = now;
      } else if (action === 'unarchive') {
        next.status = 'active';
        delete next.archivedAt;
      } else if (action === 'trash') {
        next.originalFolderId = cur.folderId;
        next.status = 'trashed';
        next.deletedAt = now;
      } else {
        next.status = 'active';
        delete next.deletedAt;
        if (next.originalFolderId) {
          const folderSnap = await tx.get(wsRef.collection('folders').doc(next.originalFolderId));
          next.folderId = folderSnap.exists ? next.originalFolderId : null;
        }
        delete next.originalFolderId;
      }

      tx.set(projRef, next);
      return next;
    });
  }

  async deleteProjectPermanently(
    workspaceId: string,
    _actorUid: string,
    projectId: string
  ): Promise<{ deleted: boolean; preservedSharedAssetIds: string[] }> {
    const { db } = getFirebaseAdmin();
    const wsRef = db.collection('workspaces').doc(workspaceId);
    const projRef = wsRef.collection('projects').doc(projectId);

    const metaSnap = await projRef.get();
    if (!metaSnap.exists) throw new ApiError('NOT_FOUND', 'Project not found.');
    const meta = metaSnap.data() as CloudProjectMetadata;

    const [revsSnap, versSnap, assetsSnap] = await Promise.all([
      projRef.collection('revisions').get(),
      projRef.collection('versions').get(),
      wsRef.collection('assets').where('projectIds', 'array-contains', projectId).get(),
    ]);

    const preservedSharedAssetIds: string[] = [];
    const batch = db.batch();
    for (const d of revsSnap.docs) {
      const r = d.data() as CloudProjectRevision;
      if (!r.inlineDocumentJson) {
        await cleanupStagedObjectSafe(r.storageObjectPath);
      }
      batch.delete(d.ref);
    }
    for (const d of versSnap.docs) {
      const v = d.data() as CloudVersionRecord;
      if (!v.inlineDocumentJson) {
        await cleanupStagedObjectSafe(v.storageObjectPath);
      }
      batch.delete(d.ref);
    }
    for (const aDoc of assetsSnap.docs) {
      const asset = aDoc.data() as CloudAssetRecord;
      const remaining = asset.projectIds.filter((pid) => pid !== projectId);
      if (remaining.length > 0) {
        preservedSharedAssetIds.push(asset.id);
      }
      batch.update(aDoc.ref, { projectIds: remaining, updatedAt: Date.now() });
    }
    batch.delete(projRef);

    const wsSnap = await wsRef.get();
    if (wsSnap.exists) {
      const ws = wsSnap.data() as WorkspaceRecord;
      batch.update(wsRef, {
        usedRevisionBytes: Math.max(0, ws.usedRevisionBytes - meta.documentSizeBytes),
        updatedAt: Date.now(),
      });
    }

    await batch.commit();
    return { deleted: true, preservedSharedAssetIds };
  }

  async listFolders(workspaceId: string): Promise<CloudProjectFolder[]> {
    const { db } = getFirebaseAdmin();
    const snap = await db.collection('workspaces').doc(workspaceId).collection('folders').get();
    return snap.docs.map((d) => d.data() as CloudProjectFolder);
  }

  async createFolder(params: {
    workspaceId: string;
    ownerId: string;
    folderId: string;
    name: string;
    parentId: string | null;
  }): Promise<CloudProjectFolder> {
    const { db } = getFirebaseAdmin();
    const folders = await this.listFolders(params.workspaceId);
    if (params.parentId) {
      let curId: string | null = params.parentId;
      let depth = 0;
      while (curId) {
        depth += 1;
        if (depth >= MAX_FOLDER_DEPTH) {
          throw new ApiError('INVALID_REQUEST', `Maximum folder nesting depth (${MAX_FOLDER_DEPTH}) exceeded.`);
        }
        const parent = folders.find((f) => f.id === curId);
        if (!parent) throw new ApiError('NOT_FOUND', 'Parent folder not found.');
        curId = parent.parentId;
      }
    }
    const now = Date.now();
    const folder: CloudProjectFolder = {
      id: params.folderId,
      workspaceId: params.workspaceId,
      ownerId: params.ownerId,
      name: params.name,
      parentId: params.parentId,
      createdAt: now,
      updatedAt: now,
    };
    await db
      .collection('workspaces')
      .doc(params.workspaceId)
      .collection('folders')
      .doc(params.folderId)
      .set(folder);
    return folder;
  }

  async updateFolder(
    workspaceId: string,
    folderId: string,
    patch: { name?: string; parentId?: string | null }
  ): Promise<CloudProjectFolder> {
    const { db } = getFirebaseAdmin();
    const folders = await this.listFolders(workspaceId);
    const target = folders.find((f) => f.id === folderId);
    if (!target) throw new ApiError('NOT_FOUND', 'Folder not found.');

    if (patch.parentId !== undefined && patch.parentId !== null) {
      if (patch.parentId === folderId) {
        throw new ApiError('INVALID_REQUEST', 'A folder cannot be moved inside itself.');
      }
      let curId: string | null = patch.parentId;
      let depth = 0;
      while (curId) {
        if (curId === folderId) {
          throw new ApiError('INVALID_REQUEST', 'Circular folder hierarchy is not allowed.');
        }
        depth += 1;
        if (depth >= MAX_FOLDER_DEPTH) {
          throw new ApiError('INVALID_REQUEST', 'Maximum folder depth exceeded.');
        }
        const p = folders.find((f) => f.id === curId);
        if (!p) throw new ApiError('NOT_FOUND', 'Target parent folder not found.');
        curId = p.parentId;
      }
    }

    const updated: CloudProjectFolder = {
      ...target,
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.parentId !== undefined ? { parentId: patch.parentId } : {}),
      updatedAt: Date.now(),
    };
    await db
      .collection('workspaces')
      .doc(workspaceId)
      .collection('folders')
      .doc(folderId)
      .set(updated);
    return updated;
  }

  async deleteFolder(workspaceId: string, folderId: string): Promise<void> {
    const { db } = getFirebaseAdmin();
    const wsRef = db.collection('workspaces').doc(workspaceId);
    const folderRef = wsRef.collection('folders').doc(folderId);
    const snap = await folderRef.get();
    if (!snap.exists) throw new ApiError('NOT_FOUND', 'Folder not found.');
    const cur = snap.data() as CloudProjectFolder;

    const [projectsInFolder, childFolders] = await Promise.all([
      wsRef.collection('projects').where('folderId', '==', folderId).get(),
      wsRef.collection('folders').where('parentId', '==', folderId).get(),
    ]);

    const batch = db.batch();
    for (const p of projectsInFolder.docs) {
      batch.update(p.ref, { folderId: cur.parentId, updatedAt: Date.now() });
    }
    for (const c of childFolders.docs) {
      batch.update(c.ref, { parentId: cur.parentId, updatedAt: Date.now() });
    }
    batch.delete(folderRef);
    await batch.commit();
  }

  async listAssets(workspaceId: string, projectId?: string): Promise<CloudAssetRecord[]> {
    const { db } = getFirebaseAdmin();
    const col = db.collection('workspaces').doc(workspaceId).collection('assets');
    const snap = projectId
      ? await col.where('projectIds', 'array-contains', projectId).get()
      : await col.get();
    return snap.docs.map((d) => d.data() as CloudAssetRecord).filter((a) => a.status !== 'deleted');
  }

  async getAssetMetadata(workspaceId: string, assetId: string): Promise<CloudAssetRecord | null> {
    const { db } = getFirebaseAdmin();
    const snap = await db
      .collection('workspaces')
      .doc(workspaceId)
      .collection('assets')
      .doc(assetId)
      .get();
    if (!snap.exists) return null;
    const data = snap.data() as CloudAssetRecord;
    return data.status === 'deleted' ? null : data;
  }

  async uploadAssetBinary(params: {
    workspaceId: string;
    ownerId: string;
    operationId: string;
    assetId: string;
    projectId: string;
    name: string;
    mimeType: string;
    assetKind: string;
    width: number;
    height: number;
    bytes: Uint8Array;
    sha256: string;
    fontFamily?: string;
    altText?: string;
  }): Promise<{ asset: CloudAssetRecord; deduplicated: boolean; idempotentReplay: boolean }> {
    const { db, storage, storageBucket } = getFirebaseAdmin();
    const wsRef = db.collection('workspaces').doc(params.workspaceId);
    const opRef = wsRef.collection('idempotency').doc(params.operationId);
    const opSnap = await opRef.get();
    if (opSnap.exists) {
      const opData = opSnap.data() as { asset: CloudAssetRecord; sha256: string; deduplicated: boolean };
      if (opData.sha256 !== params.sha256) {
        throw new ApiError('INVALID_REQUEST', 'Idempotency key reused for different asset payload.');
      }
      return { asset: opData.asset, deduplicated: opData.deduplicated, idempotentReplay: true };
    }

    // Check within-workspace deduplication by cryptographic SHA-256
    const existingByHash = await wsRef
      .collection('assets')
      .where('sha256', '==', params.sha256)
      .where('status', '==', 'ready')
      .limit(1)
      .get();

    if (!existingByHash.empty) {
      const existingDoc = existingByHash.docs[0];
      const existingAsset = existingDoc.data() as CloudAssetRecord;
      const mergedProjects = Array.from(new Set([...existingAsset.projectIds, params.projectId]));
      const updatedAsset: CloudAssetRecord = { ...existingAsset, projectIds: mergedProjects, updatedAt: Date.now() };
      await existingDoc.ref.update({ projectIds: mergedProjects, updatedAt: updatedAsset.updatedAt });
      await opRef.set({
        operationType: 'upload_asset',
        sha256: params.sha256,
        asset: updatedAsset,
        deduplicated: true,
        expiresAt: Date.now() + IDEMPOTENCY_TTL_MS,
      });
      return { asset: updatedAsset, deduplicated: true, idempotentReplay: false };
    }

    const safeName = sanitizeFileName(params.name, 'asset');
    const objectPath = `workspaces/${safeIdSegment(params.workspaceId)}/assets/${safeIdSegment(params.assetId)}/v1-${safeName}`;

    // Reserve workspace quota atomically before uploading binary
    const wsSnap = await wsRef.get();
    const ws = wsSnap.data() as WorkspaceRecord;
    if (!ws) throw new ApiError('NOT_FOUND', 'Workspace not found.');
    if (ws.usedAssetBytes + ws.usedRevisionBytes + ws.reservedUploadBytes + params.bytes.byteLength > ws.quotaBytes) {
      throw new ApiError('QUOTA_EXCEEDED', 'Workspace storage quota exceeded.');
    }

    const bucket = storage.bucket(storageBucket);
    await bucket.file(objectPath).save(Buffer.from(params.bytes), {
      contentType: params.mimeType,
      resumable: false,
      metadata: {
        metadata: {
          sha256: params.sha256,
          ownerId: params.ownerId,
          workspaceId: params.workspaceId,
        },
      },
    });

    const now = Date.now();
    const asset: CloudAssetRecord = {
      id: params.assetId,
      workspaceId: params.workspaceId,
      ownerId: params.ownerId,
      projectIds: [params.projectId],
      name: safeName,
      mimeType: params.mimeType,
      assetKind: params.assetKind,
      width: params.width,
      height: params.height,
      sizeBytes: params.bytes.byteLength,
      sha256: params.sha256,
      currentVersion: 1,
      storageObjectPath: objectPath,
      ...(params.fontFamily ? { fontFamily: params.fontFamily } : {}),
      ...(params.altText ? { altText: params.altText } : {}),
      variants: [],
      status: 'ready',
      createdAt: now,
      updatedAt: now,
    };

    try {
      await db.runTransaction(async (tx) => {
        const freshWs = (await tx.get(wsRef)).data() as WorkspaceRecord;
        if (freshWs.usedAssetBytes + freshWs.usedRevisionBytes + params.bytes.byteLength > freshWs.quotaBytes) {
          throw new ApiError('QUOTA_EXCEEDED', 'Workspace storage quota exceeded.');
        }
        tx.set(wsRef.collection('assets').doc(params.assetId), asset);
        tx.update(wsRef, {
          usedAssetBytes: freshWs.usedAssetBytes + params.bytes.byteLength,
          updatedAt: now,
        });
        tx.set(opRef, {
          operationType: 'upload_asset',
          sha256: params.sha256,
          asset,
          deduplicated: false,
          expiresAt: now + IDEMPOTENCY_TTL_MS,
        });
      });
      return { asset, deduplicated: false, idempotentReplay: false };
    } catch (err) {
      await cleanupStagedObjectSafe(objectPath);
      throw err;
    }
  }

  async readAssetBinary(workspaceId: string, assetId: string): Promise<CloudAssetContentResult> {
    const asset = await this.getAssetMetadata(workspaceId, assetId);
    if (!asset) throw new ApiError('NOT_FOUND', 'Asset not found.');
    const { storage, storageBucket } = getFirebaseAdmin();
    const [buf] = await storage.bucket(storageBucket).file(asset.storageObjectPath).download();
    return { asset, bytes: new Uint8Array(buf) };
  }

  async updateAssetMetadata(
    workspaceId: string,
    assetId: string,
    patch: { name?: string; altText?: string; caption?: string; projectIdToLink?: string }
  ): Promise<CloudAssetRecord> {
    const { db } = getFirebaseAdmin();
    const ref = db.collection('workspaces').doc(workspaceId).collection('assets').doc(assetId);
    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new ApiError('NOT_FOUND', 'Asset not found.');
      const cur = snap.data() as CloudAssetRecord;
      if (cur.status === 'deleted') throw new ApiError('NOT_FOUND', 'Asset not found.');
      const next: CloudAssetRecord = {
        ...cur,
        ...(patch.name !== undefined ? { name: sanitizeFileName(patch.name, cur.name) } : {}),
        ...(patch.altText !== undefined ? { altText: patch.altText } : {}),
        ...(patch.caption !== undefined ? { caption: patch.caption } : {}),
        projectIds: patch.projectIdToLink
          ? Array.from(new Set([...cur.projectIds, patch.projectIdToLink]))
          : cur.projectIds,
        updatedAt: Date.now(),
      };
      tx.set(ref, next);
      return next;
    });
  }

  async deleteAssetIfUnreferenced(
    workspaceId: string,
    assetId: string
  ): Promise<{ deleted: boolean; blockingProjectIds: string[] }> {
    const { db } = getFirebaseAdmin();
    const wsRef = db.collection('workspaces').doc(workspaceId);
    const assetRef = wsRef.collection('assets').doc(assetId);
    const snap = await assetRef.get();
    if (!snap.exists) throw new ApiError('NOT_FOUND', 'Asset not found.');
    const asset = snap.data() as CloudAssetRecord;

    if (asset.projectIds.length > 0) {
      return { deleted: false, blockingProjectIds: asset.projectIds };
    }

    await cleanupStagedObjectSafe(asset.storageObjectPath);
    await db.runTransaction(async (tx) => {
      const wsSnap = await tx.get(wsRef);
      if (wsSnap.exists) {
        const ws = wsSnap.data() as WorkspaceRecord;
        tx.update(wsRef, {
          usedAssetBytes: Math.max(0, ws.usedAssetBytes - asset.sizeBytes),
          updatedAt: Date.now(),
        });
      }
      tx.update(assetRef, { status: 'deleted', updatedAt: Date.now() });
    });
    return { deleted: true, blockingProjectIds: [] };
  }

  async listVersions(workspaceId: string, projectId: string): Promise<CloudVersionRecord[]> {
    const { db } = getFirebaseAdmin();
    const snap = await db
      .collection('workspaces')
      .doc(workspaceId)
      .collection('projects')
      .doc(projectId)
      .collection('versions')
      .orderBy('createdAt', 'desc')
      .get();
    return snap.docs.map((d) => d.data() as CloudVersionRecord);
  }

  async createVersion(params: {
    workspaceId: string;
    ownerId: string;
    projectId: string;
    versionId: string;
    operationId: string;
    label: string;
    description?: string;
    snapshotType: SiteVersion['snapshotType'];
  }): Promise<{ version: CloudVersionRecord; idempotentReplay: boolean }> {
    const { db } = getFirebaseAdmin();
    const wsRef = db.collection('workspaces').doc(params.workspaceId);
    const opRef = wsRef.collection('idempotency').doc(params.operationId);
    const existingOp = await opRef.get();
    if (existingOp.exists) {
      const prev = existingOp.data() as { version: CloudVersionRecord };
      return { version: prev.version, idempotentReplay: true };
    }

    const current = await this.getProjectDocument(params.workspaceId, params.projectId);
    const serializedJson = JSON.stringify(current.document);
    const sizeBytes = new TextEncoder().encode(serializedJson).byteLength;
    const sha256 = await sha256StringHex(serializedJson);
    const objectPath = `workspaces/${safeIdSegment(params.workspaceId)}/projects/${safeIdSegment(params.projectId)}/versions/${safeIdSegment(params.versionId)}.json`;

    let inlineDocumentJson: string | undefined;
    if (sizeBytes <= INLINE_DOC_MAX_BYTES) {
      inlineDocumentJson = serializedJson;
    } else {
      const { storage, storageBucket } = getFirebaseAdmin();
      await storage.bucket(storageBucket).file(objectPath).save(Buffer.from(serializedJson, 'utf8'), {
        contentType: 'application/json; charset=utf-8',
        resumable: false,
      });
    }

    const version: CloudVersionRecord = {
      id: params.versionId,
      projectId: params.projectId,
      workspaceId: params.workspaceId,
      ownerId: params.ownerId,
      label: params.label,
      ...(params.description ? { description: params.description } : {}),
      snapshotType: params.snapshotType,
      sourceRevision: current.metadata.currentRevision,
      storageObjectPath: objectPath,
      ...(inlineDocumentJson ? { inlineDocumentJson } : {}),
      assetIds: [],
      sizeBytes,
      sha256,
      createdAt: Date.now(),
    };

    const verRef = wsRef.collection('projects').doc(params.projectId).collection('versions').doc(params.versionId);
    await verRef.set(version);
    await opRef.set({
      operationType: 'create_version',
      version,
      expiresAt: Date.now() + IDEMPOTENCY_TTL_MS,
    });
    return { version, idempotentReplay: false };
  }

  async getVersionDocument(
    workspaceId: string,
    projectId: string,
    versionId: string
  ): Promise<{ version: CloudVersionRecord; document: SiteProject }> {
    const { db } = getFirebaseAdmin();
    const snap = await db
      .collection('workspaces')
      .doc(workspaceId)
      .collection('projects')
      .doc(projectId)
      .collection('versions')
      .doc(versionId)
      .get();
    if (!snap.exists) throw new ApiError('NOT_FOUND', 'Version not found.');
    const version = snap.data() as CloudVersionRecord;
    const document = version.inlineDocumentJson
      ? (JSON.parse(version.inlineDocumentJson) as SiteProject)
      : await (async () => {
          const { storage, storageBucket } = getFirebaseAdmin();
          const [buf] = await storage.bucket(storageBucket).file(version.storageObjectPath).download();
          return JSON.parse(buf.toString('utf8')) as SiteProject;
        })();
    return { version, document };
  }

  async restoreVersion(params: {
    workspaceId: string;
    actorUid: string;
    projectId: string;
    versionId: string;
    operationId: string;
    mode: 'replace_current' | 'as_new_project';
    newProjectName?: string;
    newProjectId?: string;
  }): Promise<{ metadata: CloudProjectMetadata; idempotentReplay: boolean }> {
    const loaded = await this.getVersionDocument(params.workspaceId, params.projectId, params.versionId);
    if (params.mode === 'as_new_project') {
      const targetId = params.newProjectId || `proj_${Date.now().toString(36)}`;
      const cloned = structuredClone(loaded.document);
      cloned.id = targetId;
      cloned.name = params.newProjectName || `${cloned.name} (Restored)`;
      cloned.publishedSnapshot = undefined;
      cloned.updatedAt = Date.now();
      const serializedJson = JSON.stringify(cloned);
      const sizeBytes = new TextEncoder().encode(serializedJson).byteLength;
      const sha256 = await sha256StringHex(serializedJson);
      const created = await this.createProject({
        workspaceId: params.workspaceId,
        ownerId: params.actorUid,
        projectId: targetId,
        operationId: params.operationId,
        name: cloned.name,
        description: '',
        category: cloned.category || 'General',
        folderId: null,
        document: cloned,
        serializedJson,
        sizeBytes,
        sha256,
      });
      return { metadata: created.metadata, idempotentReplay: created.idempotentReplay };
    }

    const cur = await this.getProjectMetadata(params.workspaceId, params.projectId);
    if (!cur) throw new ApiError('NOT_FOUND', 'Project not found.');
    const docToSave = structuredClone(loaded.document);
    docToSave.id = params.projectId;
    docToSave.updatedAt = Date.now();
    const serializedJson = JSON.stringify(docToSave);
    const sizeBytes = new TextEncoder().encode(serializedJson).byteLength;
    const sha256 = await sha256StringHex(serializedJson);

    const saved = await this.saveRevisionCompareAndSet({
      workspaceId: params.workspaceId,
      actorUid: params.actorUid,
      projectId: params.projectId,
      baseRevision: cur.currentRevision,
      operationId: params.operationId,
      document: docToSave,
      serializedJson,
      sizeBytes,
      sha256,
    });
    return { metadata: saved.metadata, idempotentReplay: saved.idempotentReplay };
  }
}
