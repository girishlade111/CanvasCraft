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
import { ApiError } from '../../errors/api-errors';
import type {
  CloudAssetContentResult,
  CloudBackendRepositories,
  CloudSaveRevisionResult,
  ProjectListQuery,
  ProjectListResult,
  VerifiedCaller,
} from '../contracts';
import { personalWorkspaceIdForUid } from '../firestore/firestore-repositories';

const MAX_FOLDER_DEPTH = 6;

function assertTestRuntime(): void {
  if (process.env.NODE_ENV !== 'test' || !process.env.VITEST) {
    throw new Error('MemoryTestRepositories may only execute inside Vitest unit tests.');
  }
}

/**
 * Isolated Vitest-only repository adapter matching the exact FirestoreCloudRepositories
 * validation, ownership, CAS revision, idempotency, folder hierarchy, and quota contracts.
 */
export class MemoryTestRepositories implements CloudBackendRepositories {
  readonly modeName = 'test_memory' as const;

  private accounts = new Map<string, AccountProfile>();
  private workspaces = new Map<string, WorkspaceRecord>();
  private memberships = new Map<string, WorkspaceMembership>();
  private projects = new Map<string, CloudProjectMetadata>();
  private revisions = new Map<string, CloudProjectRevision>();
  private objects = new Map<string, Uint8Array>();
  private folders = new Map<string, CloudProjectFolder>();
  private assets = new Map<string, CloudAssetRecord>();
  private versions = new Map<string, CloudVersionRecord>();
  private idempotency = new Map<string, unknown>();

  constructor(private readonly quotaOverrideBytes?: number) {
    assertTestRuntime();
  }

  private pKey(wsId: string, pid: string) {
    return `${wsId}::${pid}`;
  }
  private rKey(wsId: string, pid: string, rev: number) {
    return `${wsId}::${pid}::${rev}`;
  }

  async ensureAccountAndWorkspace(caller: VerifiedCaller) {
    assertTestRuntime();
    const now = Date.now();
    const wsId = personalWorkspaceIdForUid(caller.uid);
    let account = this.accounts.get(caller.uid);
    if (!account) {
      account = {
        uid: caller.uid,
        email: caller.email,
        emailVerified: caller.emailVerified,
        displayName: caller.displayName,
        defaultWorkspaceId: wsId,
        status: 'active',
        preferences: {},
        createdAt: now,
        updatedAt: now,
        lastSignedInAt: now,
      };
      this.accounts.set(caller.uid, account);
    } else {
      account = { ...account, email: caller.email || account.email, emailVerified: caller.emailVerified, lastSignedInAt: now };
      this.accounts.set(caller.uid, account);
    }

    let workspace = this.workspaces.get(wsId);
    if (!workspace) {
      const env = getServerEnvStatus();
      workspace = {
        id: wsId,
        ownerId: caller.uid,
        type: 'personal',
        name: `${caller.displayName}'s Workspace`,
        quotaBytes: this.quotaOverrideBytes ?? env.workspaceQuotaBytes,
        usedAssetBytes: 0,
        usedRevisionBytes: 0,
        reservedUploadBytes: 0,
        createdAt: now,
        updatedAt: now,
      };
      this.workspaces.set(wsId, workspace);
    }

    const mKey = `${wsId}::${caller.uid}`;
    let membership = this.memberships.get(mKey);
    if (!membership) {
      membership = { id: caller.uid, workspaceId: wsId, userId: caller.uid, role: 'owner', createdAt: now, updatedAt: now };
      this.memberships.set(mKey, membership);
    }
    return { account, workspace, membership };
  }

  async getAccount(uid: string) {
    return this.accounts.get(uid) ?? null;
  }

  async updateAccount(uid: string, patch: Partial<Pick<AccountProfile, 'displayName' | 'preferences'>>) {
    const cur = this.accounts.get(uid);
    if (!cur) throw new ApiError('NOT_FOUND', 'Account not found.');
    const next: AccountProfile = {
      ...cur,
      displayName: patch.displayName ?? cur.displayName,
      preferences: patch.preferences ? { ...cur.preferences, ...patch.preferences } : cur.preferences,
      updatedAt: Date.now(),
    };
    this.accounts.set(uid, next);
    return next;
  }

  async listWorkspaces(uid: string) {
    return Array.from(this.workspaces.values()).filter((w) => w.ownerId === uid);
  }

  async getWorkspace(workspaceId: string) {
    return this.workspaces.get(workspaceId) ?? null;
  }

  async getMembership(workspaceId: string, uid: string) {
    return this.memberships.get(`${workspaceId}::${uid}`) ?? null;
  }

  async listProjects(workspaceId: string, query: ProjectListQuery): Promise<ProjectListResult> {
    const limit = Math.max(1, Math.min(100, query.limit ?? 30));
    const list = Array.from(this.projects.values())
      .filter((p) => p.workspaceId === workspaceId)
      .filter((p) => !query.status || query.status === 'all' || p.status === query.status)
      .filter((p) => query.folderId === undefined || p.folderId === query.folderId)
      .sort((a, b) => b.updatedAt - a.updatedAt);
    const items = list.slice(0, limit);
    return { items, nextCursor: list.length > limit && items.length ? items[items.length - 1].id : null };
  }

  async getProjectMetadata(workspaceId: string, projectId: string) {
    return this.projects.get(this.pKey(workspaceId, projectId)) ?? null;
  }

  async getProjectDocument(workspaceId: string, projectId: string, revision?: number) {
    const meta = await this.getProjectMetadata(workspaceId, projectId);
    if (!meta) throw new ApiError('NOT_FOUND', 'Project not found.');
    const rev = this.revisions.get(this.rKey(workspaceId, projectId, revision ?? meta.currentRevision));
    if (!rev) throw new ApiError('NOT_FOUND', 'Revision not found.');
    const buf = this.objects.get(rev.storageObjectPath);
    if (!buf) throw new ApiError('STORAGE_UNAVAILABLE', 'Revision object missing.');
    return { metadata: meta, document: JSON.parse(new TextDecoder().decode(buf)) as SiteProject };
  }

  async listProjectRevisions(workspaceId: string, projectId: string, limit = 25) {
    return Array.from(this.revisions.values())
      .filter((r) => r.workspaceId === workspaceId && r.projectId === projectId)
      .sort((a, b) => b.revision - a.revision)
      .slice(0, limit);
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
    const opKey = `${params.workspaceId}::${params.operationId}`;
    const existingOp = this.idempotency.get(opKey) as
      | { operationType: string; sha256: string; metadata: CloudProjectMetadata; revisionRecord: CloudProjectRevision }
      | undefined;
    if (existingOp) {
      if (existingOp.operationType !== 'create_project' || existingOp.sha256 !== params.sha256) {
        throw new ApiError('INVALID_REQUEST', 'Idempotency key reused with incompatible payload.');
      }
      return { metadata: existingOp.metadata, revisionRecord: existingOp.revisionRecord, idempotentReplay: true };
    }

    const pk = this.pKey(params.workspaceId, params.projectId);
    if (this.projects.has(pk)) {
      throw new ApiError('REVISION_CONFLICT', 'Project ID already exists.');
    }
    const ws = this.workspaces.get(params.workspaceId);
    if (!ws) throw new ApiError('NOT_FOUND', 'Workspace not found.');
    if (ws.usedAssetBytes + ws.usedRevisionBytes + params.sizeBytes > ws.quotaBytes) {
      throw new ApiError('QUOTA_EXCEEDED', 'Workspace storage quota exceeded.');
    }

    const now = Date.now();
    const objPath = `workspaces/${params.workspaceId}/projects/${params.projectId}/revisions/rev-1.json`;
    this.objects.set(objPath, new TextEncoder().encode(params.serializedJson));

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
      currentRevisionObjectPath: objPath,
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
      storageObjectPath: objPath,
      sizeBytes: params.sizeBytes,
      sha256: params.sha256,
      createdAt: now,
    };

    this.projects.set(pk, metadata);
    this.revisions.set(this.rKey(params.workspaceId, params.projectId, 1), revisionRecord);
    ws.usedRevisionBytes += params.sizeBytes;
    ws.updatedAt = now;
    this.idempotency.set(opKey, { operationType: 'create_project', sha256: params.sha256, metadata, revisionRecord });
    return { metadata, revisionRecord, idempotentReplay: false };
  }

  async updateProjectMetadata(
    workspaceId: string,
    projectId: string,
    patch: Partial<Pick<CloudProjectMetadata, 'name' | 'description' | 'category' | 'tags' | 'folderId' | 'favorite'>>
  ) {
    const pk = this.pKey(workspaceId, projectId);
    const cur = this.projects.get(pk);
    if (!cur) throw new ApiError('NOT_FOUND', 'Project not found.');
    if (patch.folderId && !this.folders.has(`${workspaceId}::${patch.folderId}`)) {
      throw new ApiError('NOT_FOUND', 'Target folder was not found in this workspace.');
    }
    const next: CloudProjectMetadata = {
      ...cur,
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.description !== undefined ? { description: patch.description } : {}),
      ...(patch.category !== undefined ? { category: patch.category } : {}),
      ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
      ...(patch.folderId !== undefined ? { folderId: patch.folderId } : {}),
      ...(patch.favorite !== undefined ? { favorite: patch.favorite } : {}),
      updatedAt: Date.now(),
    };
    this.projects.set(pk, next);
    return next;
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
    const opKey = `${params.workspaceId}::${params.operationId}`;
    const prevOp = this.idempotency.get(opKey) as
      | { operationType: string; projectId: string; sha256: string; metadata: CloudProjectMetadata; revisionRecord: CloudProjectRevision }
      | undefined;
    if (prevOp) {
      if (prevOp.operationType !== 'save_revision' || prevOp.projectId !== params.projectId || prevOp.sha256 !== params.sha256) {
        throw new ApiError('INVALID_REQUEST', 'Idempotency operationId reused for a different revision.');
      }
      return { metadata: prevOp.metadata, revisionRecord: prevOp.revisionRecord, idempotentReplay: true };
    }

    const pk = this.pKey(params.workspaceId, params.projectId);
    const cur = this.projects.get(pk);
    if (!cur) throw new ApiError('NOT_FOUND', 'Project not found.');
    if (cur.status === 'trashed') {
      throw new ApiError('FORBIDDEN', 'Cannot save revisions to a trashed project.');
    }
    if (!params.forceOverwrite && cur.currentRevision !== params.baseRevision) {
      throw new ApiError(
        'REVISION_CONFLICT',
        `Revision conflict: expected base r${cur.currentRevision}, received r${params.baseRevision}.`,
        { status: 409, retryable: false }
      );
    }

    const ws = this.workspaces.get(params.workspaceId)!;
    const delta = params.sizeBytes - cur.documentSizeBytes;
    if (delta > 0 && ws.usedAssetBytes + ws.usedRevisionBytes + delta > ws.quotaBytes) {
      throw new ApiError('QUOTA_EXCEEDED', 'Workspace storage quota exceeded.');
    }

    const nextRev = cur.currentRevision + 1;
    const now = Date.now();
    const objPath = `workspaces/${params.workspaceId}/projects/${params.projectId}/revisions/rev-${nextRev}.json`;
    this.objects.set(objPath, new TextEncoder().encode(params.serializedJson));

    const revisionRecord: CloudProjectRevision = {
      id: String(nextRev),
      projectId: params.projectId,
      workspaceId: params.workspaceId,
      ownerId: cur.ownerId,
      revision: nextRev,
      baseRevision: params.baseRevision,
      operationId: params.operationId,
      createdBy: params.actorUid,
      storageObjectPath: objPath,
      sizeBytes: params.sizeBytes,
      sha256: params.sha256,
      createdAt: now,
    };

    const metadata: CloudProjectMetadata = {
      ...cur,
      name: params.document.name || cur.name,
      pageCount: params.document.pages.length,
      subdomain: params.document.subdomain || cur.subdomain,
      currentRevision: nextRev,
      currentRevisionObjectPath: objPath,
      documentSizeBytes: params.sizeBytes,
      documentSha256: params.sha256,
      updatedAt: now,
    };

    this.projects.set(pk, metadata);
    this.revisions.set(this.rKey(params.workspaceId, params.projectId, nextRev), revisionRecord);
    ws.usedRevisionBytes = Math.max(0, ws.usedRevisionBytes + delta);
    this.idempotency.set(opKey, {
      operationType: 'save_revision',
      projectId: params.projectId,
      sha256: params.sha256,
      metadata,
      revisionRecord,
    });
    return { metadata, revisionRecord, idempotentReplay: false };
  }

  async duplicateProject(params: {
    workspaceId: string;
    actorUid: string;
    sourceProjectId: string;
    newProjectId: string;
    operationId: string;
    newName?: string;
  }) {
    const src = await this.getProjectDocument(params.workspaceId, params.sourceProjectId);
    const cloned = structuredClone(src.document);
    cloned.id = params.newProjectId;
    cloned.name = params.newName || `${src.metadata.name} (Copy)`;
    cloned.publishedSnapshot = undefined;
    cloned.updatedAt = Date.now();
    const json = JSON.stringify(cloned);
    const bytes = new TextEncoder().encode(json).byteLength;
    const sha256 = await sha256StringHex(json);
    const res = await this.createProject({
      workspaceId: params.workspaceId,
      ownerId: params.actorUid,
      projectId: params.newProjectId,
      operationId: params.operationId,
      name: cloned.name,
      description: src.metadata.description,
      category: src.metadata.category,
      folderId: src.metadata.folderId,
      document: cloned,
      serializedJson: json,
      sizeBytes: bytes,
      sha256,
    });
    return { metadata: res.metadata, idempotentReplay: res.idempotentReplay };
  }

  async transitionProjectLifecycle(workspaceId: string, projectId: string, action: 'archive' | 'unarchive' | 'trash' | 'restore') {
    const pk = this.pKey(workspaceId, projectId);
    const cur = this.projects.get(pk);
    if (!cur) throw new ApiError('NOT_FOUND', 'Project not found.');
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
      if (next.originalFolderId && !this.folders.has(`${workspaceId}::${next.originalFolderId}`)) {
        next.folderId = null;
      } else if (next.originalFolderId !== undefined) {
        next.folderId = next.originalFolderId;
      }
      delete next.originalFolderId;
    }
    this.projects.set(pk, next);
    return next;
  }

  async deleteProjectPermanently(workspaceId: string, _actorUid: string, projectId: string) {
    const pk = this.pKey(workspaceId, projectId);
    const meta = this.projects.get(pk);
    if (!meta) throw new ApiError('NOT_FOUND', 'Project not found.');
    this.projects.delete(pk);

    for (const [rk, rv] of this.revisions.entries()) {
      if (rv.workspaceId === workspaceId && rv.projectId === projectId) {
        this.objects.delete(rv.storageObjectPath);
        this.revisions.delete(rk);
      }
    }
    for (const [vk, vv] of this.versions.entries()) {
      if (vv.workspaceId === workspaceId && vv.projectId === projectId) {
        this.objects.delete(vv.storageObjectPath);
        this.versions.delete(vk);
      }
    }
    const preservedSharedAssetIds: string[] = [];
    for (const asset of this.assets.values()) {
      if (asset.workspaceId === workspaceId && asset.projectIds.includes(projectId)) {
        asset.projectIds = asset.projectIds.filter((pid) => pid !== projectId);
        if (asset.projectIds.length > 0) preservedSharedAssetIds.push(asset.id);
      }
    }
    const ws = this.workspaces.get(workspaceId);
    if (ws) ws.usedRevisionBytes = Math.max(0, ws.usedRevisionBytes - meta.documentSizeBytes);
    return { deleted: true, preservedSharedAssetIds };
  }

  async listFolders(workspaceId: string) {
    return Array.from(this.folders.values()).filter((f) => f.workspaceId === workspaceId);
  }

  async createFolder(params: { workspaceId: string; ownerId: string; folderId: string; name: string; parentId: string | null }) {
    const all = await this.listFolders(params.workspaceId);
    if (params.parentId) {
      let curId: string | null = params.parentId;
      let depth = 0;
      while (curId) {
        depth += 1;
        if (depth >= MAX_FOLDER_DEPTH) throw new ApiError('INVALID_REQUEST', 'Max folder depth exceeded.');
        const p = all.find((f) => f.id === curId);
        if (!p) throw new ApiError('NOT_FOUND', 'Parent folder not found.');
        curId = p.parentId;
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
    this.folders.set(`${params.workspaceId}::${params.folderId}`, folder);
    return folder;
  }

  async updateFolder(workspaceId: string, folderId: string, patch: { name?: string; parentId?: string | null }) {
    const fKey = `${workspaceId}::${folderId}`;
    const target = this.folders.get(fKey);
    if (!target) throw new ApiError('NOT_FOUND', 'Folder not found.');
    if (patch.parentId !== undefined && patch.parentId !== null) {
      if (patch.parentId === folderId) throw new ApiError('INVALID_REQUEST', 'Cannot nest folder inside itself.');
      let curId: string | null = patch.parentId;
      let depth = 0;
      while (curId) {
        if (curId === folderId) throw new ApiError('INVALID_REQUEST', 'Circular folder hierarchy detected.');
        depth += 1;
        if (depth >= MAX_FOLDER_DEPTH) throw new ApiError('INVALID_REQUEST', 'Max folder depth exceeded.');
        const p = this.folders.get(`${workspaceId}::${curId}`);
        if (!p) throw new ApiError('NOT_FOUND', 'Parent folder not found.');
        curId = p.parentId;
      }
    }
    const next = { ...target, ...(patch.name ? { name: patch.name } : {}), ...(patch.parentId !== undefined ? { parentId: patch.parentId } : {}), updatedAt: Date.now() };
    this.folders.set(fKey, next);
    return next;
  }

  async deleteFolder(workspaceId: string, folderId: string) {
    const fKey = `${workspaceId}::${folderId}`;
    const cur = this.folders.get(fKey);
    if (!cur) throw new ApiError('NOT_FOUND', 'Folder not found.');
    for (const p of this.projects.values()) {
      if (p.workspaceId === workspaceId && p.folderId === folderId) p.folderId = cur.parentId;
    }
    for (const f of this.folders.values()) {
      if (f.workspaceId === workspaceId && f.parentId === folderId) f.parentId = cur.parentId;
    }
    this.folders.delete(fKey);
  }

  async listAssets(workspaceId: string, projectId?: string) {
    return Array.from(this.assets.values())
      .filter((a) => a.workspaceId === workspaceId && a.status !== 'deleted')
      .filter((a) => !projectId || a.projectIds.includes(projectId));
  }

  async getAssetMetadata(workspaceId: string, assetId: string) {
    const a = this.assets.get(`${workspaceId}::${assetId}`);
    return a && a.status !== 'deleted' ? a : null;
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
  }) {
    const opKey = `${params.workspaceId}::${params.operationId}`;
    const op = this.idempotency.get(opKey) as { asset: CloudAssetRecord; sha256: string; deduplicated: boolean } | undefined;
    if (op) {
      if (op.sha256 !== params.sha256) throw new ApiError('INVALID_REQUEST', 'Idempotency key reused for different asset.');
      return { asset: op.asset, deduplicated: op.deduplicated, idempotentReplay: true };
    }

    const existing = Array.from(this.assets.values()).find(
      (a) => a.workspaceId === params.workspaceId && a.sha256 === params.sha256 && a.status === 'ready'
    );
    if (existing) {
      if (!existing.projectIds.includes(params.projectId)) existing.projectIds.push(params.projectId);
      existing.updatedAt = Date.now();
      this.idempotency.set(opKey, { asset: existing, sha256: params.sha256, deduplicated: true });
      return { asset: existing, deduplicated: true, idempotentReplay: false };
    }

    const ws = this.workspaces.get(params.workspaceId)!;
    if (ws.usedAssetBytes + ws.usedRevisionBytes + params.bytes.byteLength > ws.quotaBytes) {
      throw new ApiError('QUOTA_EXCEEDED', 'Workspace storage quota exceeded.');
    }

    const safeName = sanitizeFileName(params.name, 'asset');
    const objPath = `workspaces/${params.workspaceId}/assets/${params.assetId}/v1-${safeName}`;
    this.objects.set(objPath, new Uint8Array(params.bytes));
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
      storageObjectPath: objPath,
      ...(params.fontFamily ? { fontFamily: params.fontFamily } : {}),
      ...(params.altText ? { altText: params.altText } : {}),
      variants: [],
      status: 'ready',
      createdAt: now,
      updatedAt: now,
    };
    this.assets.set(`${params.workspaceId}::${params.assetId}`, asset);
    ws.usedAssetBytes += params.bytes.byteLength;
    this.idempotency.set(opKey, { asset, sha256: params.sha256, deduplicated: false });
    return { asset, deduplicated: false, idempotentReplay: false };
  }

  async readAssetBinary(workspaceId: string, assetId: string): Promise<CloudAssetContentResult> {
    const asset = await this.getAssetMetadata(workspaceId, assetId);
    if (!asset) throw new ApiError('NOT_FOUND', 'Asset not found.');
    const bytes = this.objects.get(asset.storageObjectPath);
    if (!bytes) throw new ApiError('STORAGE_UNAVAILABLE', 'Asset binary missing.');
    return { asset, bytes };
  }

  async updateAssetMetadata(
    workspaceId: string,
    assetId: string,
    patch: { name?: string; altText?: string; caption?: string; projectIdToLink?: string }
  ) {
    const a = await this.getAssetMetadata(workspaceId, assetId);
    if (!a) throw new ApiError('NOT_FOUND', 'Asset not found.');
    const next: CloudAssetRecord = {
      ...a,
      ...(patch.name !== undefined ? { name: sanitizeFileName(patch.name, a.name) } : {}),
      ...(patch.altText !== undefined ? { altText: patch.altText } : {}),
      ...(patch.caption !== undefined ? { caption: patch.caption } : {}),
      projectIds: patch.projectIdToLink ? Array.from(new Set([...a.projectIds, patch.projectIdToLink])) : a.projectIds,
      updatedAt: Date.now(),
    };
    this.assets.set(`${workspaceId}::${assetId}`, next);
    return next;
  }

  async deleteAssetIfUnreferenced(workspaceId: string, assetId: string) {
    const a = await this.getAssetMetadata(workspaceId, assetId);
    if (!a) throw new ApiError('NOT_FOUND', 'Asset not found.');
    if (a.projectIds.length > 0) return { deleted: false, blockingProjectIds: [...a.projectIds] };
    a.status = 'deleted';
    this.objects.delete(a.storageObjectPath);
    const ws = this.workspaces.get(workspaceId);
    if (ws) ws.usedAssetBytes = Math.max(0, ws.usedAssetBytes - a.sizeBytes);
    return { deleted: true, blockingProjectIds: [] };
  }

  async listVersions(workspaceId: string, projectId: string) {
    return Array.from(this.versions.values())
      .filter((v) => v.workspaceId === workspaceId && v.projectId === projectId)
      .sort((a, b) => b.createdAt - a.createdAt);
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
  }) {
    const opKey = `${params.workspaceId}::${params.operationId}`;
    const prev = this.idempotency.get(opKey) as { version: CloudVersionRecord } | undefined;
    if (prev) return { version: prev.version, idempotentReplay: true };
    const cur = await this.getProjectDocument(params.workspaceId, params.projectId);
    const json = JSON.stringify(cur.document);
    const sizeBytes = new TextEncoder().encode(json).byteLength;
    const sha256 = await sha256StringHex(json);
    const objPath = `workspaces/${params.workspaceId}/projects/${params.projectId}/versions/${params.versionId}.json`;
    this.objects.set(objPath, new TextEncoder().encode(json));

    const version: CloudVersionRecord = {
      id: params.versionId,
      projectId: params.projectId,
      workspaceId: params.workspaceId,
      ownerId: params.ownerId,
      label: params.label,
      ...(params.description ? { description: params.description } : {}),
      snapshotType: params.snapshotType,
      sourceRevision: cur.metadata.currentRevision,
      storageObjectPath: objPath,
      assetIds: [],
      sizeBytes,
      sha256,
      createdAt: Date.now(),
    };
    this.versions.set(`${params.workspaceId}::${params.projectId}::${params.versionId}`, version);
    this.idempotency.set(opKey, { version });
    return { version, idempotentReplay: false };
  }

  async getVersionDocument(workspaceId: string, projectId: string, versionId: string) {
    const v = this.versions.get(`${workspaceId}::${projectId}::${versionId}`);
    if (!v) throw new ApiError('NOT_FOUND', 'Version not found.');
    const buf = this.objects.get(v.storageObjectPath);
    if (!buf) throw new ApiError('STORAGE_UNAVAILABLE', 'Version snapshot missing.');
    return { version: v, document: JSON.parse(new TextDecoder().decode(buf)) as SiteProject };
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
  }) {
    const loaded = await this.getVersionDocument(params.workspaceId, params.projectId, params.versionId);
    if (params.mode === 'as_new_project') {
      const targetId = params.newProjectId || `proj_${Date.now().toString(36)}`;
      const cloned = structuredClone(loaded.document);
      cloned.id = targetId;
      cloned.name = params.newProjectName || `${cloned.name} (Restored)`;
      cloned.publishedSnapshot = undefined;
      cloned.updatedAt = Date.now();
      const json = JSON.stringify(cloned);
      const sizeBytes = new TextEncoder().encode(json).byteLength;
      const sha256 = await sha256StringHex(json);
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
        serializedJson: json,
        sizeBytes,
        sha256,
      });
      return { metadata: created.metadata, idempotentReplay: created.idempotentReplay };
    }
    const cur = await this.getProjectMetadata(params.workspaceId, params.projectId);
    if (!cur) throw new ApiError('NOT_FOUND', 'Project not found.');
    const doc = structuredClone(loaded.document);
    doc.id = params.projectId;
    doc.updatedAt = Date.now();
    const json = JSON.stringify(doc);
    const sizeBytes = new TextEncoder().encode(json).byteLength;
    const sha256 = await sha256StringHex(json);
    const res = await this.saveRevisionCompareAndSet({
      workspaceId: params.workspaceId,
      actorUid: params.actorUid,
      projectId: params.projectId,
      baseRevision: cur.currentRevision,
      operationId: params.operationId,
      document: doc,
      serializedJson: json,
      sizeBytes,
      sha256,
    });
    return { metadata: res.metadata, idempotentReplay: res.idempotentReplay };
  }
}
