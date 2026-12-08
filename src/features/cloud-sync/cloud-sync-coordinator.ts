import type {
  CloudStorageMode,
  PendingSyncOperation,
  SyncConflictInfo,
} from '@/lib/cloud-types';
import type { ProjectMetadataRecord, SiteProject } from '@/lib/editor-types';
import { storage } from '@/lib/storage/idb';
import { buildProjectMetadata } from '@/features/projects/metadata';
import { uploadProjectAssetsToCloud } from '@/features/cloud-assets/cloud-asset-client';
import { filterSyncQueueForAccount } from './account-cache-scope';

export interface CloudSyncStatusSnapshot {
  storageMode: CloudStorageMode;
  cloudRevision: number;
  lastSyncedAt: number | null;
  pendingCount: number;
  lastError: string | null;
  conflict: SyncConflictInfo | null;
  isOnlineHint: boolean;
}

export interface CloudSyncCoordinatorOptions {
  debounceMs?: number;
  getAuthContext: () => {
    uid: string | null;
    workspaceId: string | null;
    cloudConfigured: boolean;
    getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  };
  onStatusChange?: (status: CloudSyncStatusSnapshot) => void;
  onCloudRevisionAck?: (projectId: string, revision: number) => void;
  onConflict?: (conflict: SyncConflictInfo) => void;
}

const BACKOFF_MS = [2000, 4000, 8000, 16000];

/**
 * Local-first Cloud Synchronization Coordinator.
 * - Never blocks or replaces local IndexedDB autosave.
 * - Persists unacknowledged edits in IndexedDB `cloudSyncQueue` scoped per accountId + projectId.
 * - Enforces single-flight uploads with revision compare-and-set.
 * - Stops retries cleanly on 401/403 (auth pause) or 409 (conflict requiring explicit user resolution).
 */
export class CloudSyncCoordinator {
  private readonly debounceMs: number;
  private readonly getAuthContext: CloudSyncCoordinatorOptions['getAuthContext'];
  private readonly onStatusChange?: CloudSyncCoordinatorOptions['onStatusChange'];
  private readonly onCloudRevisionAck?: CloudSyncCoordinatorOptions['onCloudRevisionAck'];
  private readonly onConflict?: CloudSyncCoordinatorOptions['onConflict'];

  private activeProjectId = '';
  private activeStorageMode: CloudStorageMode = 'LOCAL_ONLY';
  private activeCloudRevision = 0;
  private lastSyncedAt: number | null = null;
  private lastError: string | null = null;
  private conflict: SyncConflictInfo | null = null;
  private pendingCount = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private inFlight = false;
  private localSeq = 0;

  constructor(opts: CloudSyncCoordinatorOptions) {
    this.debounceMs = opts.debounceMs ?? 1200;
    this.getAuthContext = opts.getAuthContext;
    this.onStatusChange = opts.onStatusChange;
    this.onCloudRevisionAck = opts.onCloudRevisionAck;
    this.onConflict = opts.onConflict;
  }

  getStatus(): CloudSyncStatusSnapshot {
    const isOnlineHint = typeof navigator !== 'undefined' ? navigator.onLine : true;
    return {
      storageMode: this.activeStorageMode,
      cloudRevision: this.activeCloudRevision,
      lastSyncedAt: this.lastSyncedAt,
      pendingCount: this.pendingCount,
      lastError: this.lastError,
      conflict: this.conflict,
      isOnlineHint,
    };
  }

  private emit(): void {
    this.onStatusChange?.(this.getStatus());
  }

  private clearTimers(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  bindProject(project: SiteProject, meta?: ProjectMetadataRecord | null): void {
    this.clearTimers();
    this.activeProjectId = project.id;
    const auth = this.getAuthContext();
    const isCloudOwned =
      Boolean(meta?.ownerId && meta.ownerId === auth.uid && meta.storageMode && meta.storageMode !== 'LOCAL_ONLY');

    this.activeStorageMode = isCloudOwned
      ? meta?.conflictDetected
        ? 'CLOUD_CONFLICT'
        : meta?.storageMode || 'CLOUD_SYNCED'
      : 'LOCAL_ONLY';
    this.activeCloudRevision = meta?.cloudRevision ?? 0;
    this.lastSyncedAt = meta?.lastSyncedAt ?? null;
    this.lastError = meta?.syncError ?? null;
    this.conflict = null;
    this.localSeq = 0;
    this.emit();

    if (isCloudOwned) {
      void this.flushQueue();
    }
  }

  async enqueueSave(project: SiteProject): Promise<void> {
    if (this.activeStorageMode === 'LOCAL_ONLY') return;
    if (this.activeProjectId !== project.id) return;

    const auth = this.getAuthContext();
    if (!auth.uid || !auth.workspaceId) return;

    this.localSeq += 1;
    const serialized = JSON.stringify(project);
    const now = Date.now();
    const opId = `op_${project.id}_${now.toString(36)}_${this.localSeq}`;

    // Coalesce any older unstarted pending save_revision operations for the same account + project
    const existingAll = await storage.listCloudSyncOps().catch(() => []);
    const accountOps = filterSyncQueueForAccount(existingAll, auth.uid);
    for (const old of accountOps) {
      if (
        old.projectId === project.id &&
        old.operationType === 'save_revision' &&
        (old.status === 'pending' || old.status === 'failed')
      ) {
        await storage.deleteCloudSyncOp(old.operationId).catch(() => {});
      }
    }

    const op: PendingSyncOperation = {
      id: opId,
      siteId: project.id,
      operationId: opId,
      accountId: auth.uid,
      workspaceId: auth.workspaceId,
      projectId: project.id,
      operationType: 'save_revision',
      baseServerRevision: this.activeCloudRevision,
      localRevision: this.localSeq,
      documentSnapshotJson: serialized,
      requiredAssetIds: [],
      attemptCount: 0,
      status: 'pending',
      nextRetryAt: now,
      createdAt: now,
      updatedAt: now,
    };
    await storage.saveCloudSyncOp(op).catch(() => {});

    this.activeStorageMode = 'CLOUD_PENDING';
    this.pendingCount = accountOps.filter((o) => o.projectId === project.id && o.status === 'pending').length + 1;
    this.lastError = null;
    this.emit();

    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flushQueue();
    }, this.debounceMs);
  }

  async flushQueue(opts: { forceOverwrite?: boolean } = {}): Promise<boolean> {
    if (this.inFlight) return false;
    const auth = this.getAuthContext();
    if (!auth.uid || !auth.workspaceId || !auth.cloudConfigured) {
      if (this.activeStorageMode !== 'LOCAL_ONLY') {
        this.activeStorageMode = 'CLOUD_UNAVAILABLE';
        this.emit();
      }
      return false;
    }

    this.inFlight = true;
    try {
      const allOps = await storage.listCloudSyncOps().catch(() => []);
      const queue = filterSyncQueueForAccount(allOps, auth.uid)
        .filter((o) => !this.activeProjectId || o.projectId === this.activeProjectId)
        .sort((a, b) => a.createdAt - b.createdAt);

      this.pendingCount = queue.length;
      if (queue.length === 0) {
        this.emit();
        return true;
      }

      const token = await auth.getIdToken(false);
      if (!token) {
        this.activeStorageMode = 'CLOUD_SYNC_ERROR';
        this.lastError = 'Authentication required to complete cloud sync.';
        this.emit();
        return false;
      }

      for (const op of queue) {
        if (op.status === 'paused_conflict' && !opts.forceOverwrite) {
          this.activeStorageMode = 'CLOUD_CONFLICT';
          this.emit();
          return false;
        }
        if (op.operationType !== 'save_revision' || !op.documentSnapshotJson) {
          await storage.deleteCloudSyncOp(op.operationId).catch(() => {});
          continue;
        }

        const doc = JSON.parse(op.documentSnapshotJson) as SiteProject;

        // Upload any newly referenced local assets before pushing revision
        const assetUpload = await uploadProjectAssetsToCloud({
          project: doc,
          targetCloudProjectId: op.projectId,
          token,
          ownerId: auth.uid,
          workspaceId: auth.workspaceId,
        });
        if (assetUpload.failedAssetIds.length > 0) {
          this.activeStorageMode = 'CLOUD_SYNC_ERROR';
          this.lastError = `Failed uploading ${assetUpload.failedAssetIds.length} asset(s). Retained in local queue.`;
          this.emit();
          return false;
        }

        let baseRev = op.baseServerRevision;
        if (opts.forceOverwrite) {
          const latestMetaResp = await fetch(`/api/projects/${encodeURIComponent(op.projectId)}`, {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
          });
          if (latestMetaResp.ok) {
            const latestData = (await latestMetaResp.json()) as { project: { currentRevision: number } };
            baseRev = latestData.project.currentRevision;
          }
        }

        const resp = await fetch(`/api/projects/${encodeURIComponent(op.projectId)}/revisions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            baseRevision: baseRev,
            operationId: op.operationId,
            document: doc,
            ...(opts.forceOverwrite ? { forceOverwrite: true } : {}),
          }),
        });

        if (resp.ok) {
          const ack = (await resp.json()) as { revision: number };
          await storage.deleteCloudSyncOp(op.operationId).catch(() => {});
          this.activeCloudRevision = ack.revision;
          this.lastSyncedAt = Date.now();
          this.lastError = null;
          this.conflict = null;
          this.pendingCount = Math.max(0, queue.length - 1);
          this.activeStorageMode = this.pendingCount === 0 ? 'CLOUD_SYNCED' : 'CLOUD_PENDING';

          const prevMeta = await storage.getProjectMeta(op.projectId);
          await storage.saveProjectMeta({
            ...buildProjectMetadata(doc, prevMeta || undefined),
            storageMode: this.activeStorageMode,
            ownerId: auth.uid,
            workspaceId: auth.workspaceId,
            cloudRevision: ack.revision,
            lastSyncedAt: this.lastSyncedAt,
            syncError: null,
            conflictDetected: false,
          });
          this.onCloudRevisionAck?.(op.projectId, ack.revision);
          continue;
        }

        if (resp.status === 401 || resp.status === 403) {
          await storage.saveCloudSyncOp({
            ...op,
            status: 'paused_auth',
            lastError: 'Authentication or authorization rejected by server.',
            updatedAt: Date.now(),
          });
          this.activeStorageMode = 'CLOUD_SYNC_ERROR';
          this.lastError = 'Sign in again to resume cloud synchronization.';
          this.emit();
          return false;
        }

        if (resp.status === 409) {
          const remoteResp = await fetch(`/api/projects/${encodeURIComponent(op.projectId)}`, {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
          });
          let serverRev = op.baseServerRevision + 1;
          let serverUpdatedAt = Date.now();
          let serverProjectJson = '';
          if (remoteResp.ok) {
            const remoteData = (await remoteResp.json()) as {
              project: { currentRevision: number; updatedAt: number };
              document: SiteProject;
            };
            serverRev = remoteData.project.currentRevision;
            serverUpdatedAt = remoteData.project.updatedAt;
            serverProjectJson = JSON.stringify(remoteData.document);
          }

          const conflictInfo: SyncConflictInfo = {
            projectId: op.projectId,
            localRevision: op.baseServerRevision,
            serverRevision: serverRev,
            localUpdatedAt: doc.updatedAt,
            serverUpdatedAt,
            serverProjectJson,
            reason: `Another session updated this project to revision ${serverRev}.`,
          };
          this.conflict = conflictInfo;
          this.activeStorageMode = 'CLOUD_CONFLICT';
          this.lastError = conflictInfo.reason;
          await storage.saveCloudSyncOp({
            ...op,
            status: 'paused_conflict',
            lastError: conflictInfo.reason,
            updatedAt: Date.now(),
          });
          this.emit();
          this.onConflict?.(conflictInfo);
          return false;
        }

        // Transient error: schedule bounded retry without losing local edits
        const errPayload = (await resp.json().catch(() => null)) as { error?: { message?: string } } | null;
        const msg = errPayload?.error?.message || `Cloud sync failed (${resp.status}).`;
        const nextAttempts = op.attemptCount + 1;
        await storage.saveCloudSyncOp({
          ...op,
          attemptCount: nextAttempts,
          status: 'failed',
          lastError: msg,
          updatedAt: Date.now(),
        });
        this.activeStorageMode = 'CLOUD_SYNC_ERROR';
        this.lastError = msg;
        this.emit();

        if (nextAttempts <= BACKOFF_MS.length) {
          const waitMs = BACKOFF_MS[nextAttempts - 1];
          this.retryTimer = setTimeout(() => {
            this.retryTimer = null;
            void this.flushQueue();
          }, waitMs);
        }
        return false;
      }

      this.pendingCount = 0;
      this.activeStorageMode = 'CLOUD_SYNCED';
      this.emit();
      return true;
    } catch {
      this.activeStorageMode = typeof navigator !== 'undefined' && !navigator.onLine ? 'CLOUD_UNAVAILABLE' : 'CLOUD_SYNC_ERROR';
      this.lastError = 'Offline or unreachable cloud server. Changes saved locally on this device.';
      this.emit();
      return false;
    } finally {
      this.inFlight = false;
    }
  }

  dispose(): void {
    this.clearTimers();
  }
}
