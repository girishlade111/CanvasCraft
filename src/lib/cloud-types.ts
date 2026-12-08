import type { ProjectLifecycleStatus, ProjectThumbnailRecord, SiteVersion } from './editor-types';

export type CloudApplicationMode = 'LOCAL_ONLY' | 'CLOUD_CONFIGURED';

export type CloudStorageMode =
  | 'LOCAL_ONLY'
  | 'CLOUD_SYNCED'
  | 'CLOUD_PENDING'
  | 'CLOUD_SYNC_ERROR'
  | 'CLOUD_CONFLICT'
  | 'CLOUD_UNAVAILABLE';

export type WorkspaceRole = 'owner' | 'admin' | 'editor' | 'viewer';

export interface AccountProfile {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  avatarUrl?: string;
  defaultWorkspaceId: string;
  status: 'active' | 'disabled';
  preferences: {
    defaultExportTarget?: 'staticHtml' | 'nextJs';
    compactDashboard?: boolean;
  };
  createdAt: number;
  updatedAt: number;
  lastSignedInAt: number;
}

export interface WorkspaceRecord {
  id: string;
  ownerId: string;
  type: 'personal';
  name: string;
  quotaBytes: number;
  usedAssetBytes: number;
  usedRevisionBytes: number;
  reservedUploadBytes: number;
  createdAt: number;
  updatedAt: number;
}

export interface WorkspaceMembership {
  id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  createdAt: number;
  updatedAt: number;
}

export interface CloudProjectMetadata {
  id: string;
  workspaceId: string;
  ownerId: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  folderId: string | null;
  favorite: boolean;
  status: ProjectLifecycleStatus;
  pageCount: number;
  subdomain: string;
  currentRevision: number;
  currentRevisionObjectPath: string;
  documentSizeBytes: number;
  documentSha256: string;
  schemaVersion: 2;
  thumbnail?: ProjectThumbnailRecord;
  createdAt: number;
  updatedAt: number;
  archivedAt?: number;
  deletedAt?: number;
  originalFolderId?: string | null;
}

export interface CloudProjectRevision {
  id: string;
  projectId: string;
  workspaceId: string;
  ownerId: string;
  revision: number;
  baseRevision: number;
  operationId: string;
  createdBy: string;
  storageObjectPath: string;
  inlineDocumentJson?: string;
  sizeBytes: number;
  sha256: string;
  createdAt: number;
}

export interface CloudProjectFolder {
  id: string;
  workspaceId: string;
  ownerId: string;
  name: string;
  parentId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface CloudAssetRecord {
  id: string;
  workspaceId: string;
  ownerId: string;
  projectIds: string[];
  name: string;
  mimeType: string;
  assetKind: string;
  width: number;
  height: number;
  sizeBytes: number;
  sha256: string;
  currentVersion: number;
  storageObjectPath: string;
  fontFamily?: string;
  altText?: string;
  caption?: string;
  variants: Array<{
    id: string;
    width: number;
    height: number;
    mimeType: string;
    sizeBytes: number;
    storageObjectPath: string;
    sha256: string;
  }>;
  status: 'pending' | 'ready' | 'deleted';
  createdAt: number;
  updatedAt: number;
}

export interface CloudVersionRecord {
  id: string;
  projectId: string;
  workspaceId: string;
  ownerId: string;
  label: string;
  description?: string;
  snapshotType: SiteVersion['snapshotType'];
  sourceRevision: number;
  storageObjectPath: string;
  inlineDocumentJson?: string;
  assetIds: string[];
  sizeBytes: number;
  sha256: string;
  createdAt: number;
}

export interface PendingSyncOperation {
  id?: string;
  siteId?: string;
  operationId: string;
  accountId: string;
  workspaceId: string;
  projectId: string;
  operationType: 'create' | 'save_revision' | 'metadata_update' | 'migrate' | 'delete_request';
  baseServerRevision: number;
  localRevision: number;
  documentSnapshotJson?: string;
  metadataPatch?: Record<string, unknown>;
  requiredAssetIds: string[];
  attemptCount: number;
  status: 'pending' | 'syncing' | 'paused_auth' | 'paused_conflict' | 'failed';
  lastError?: string;
  nextRetryAt: number;
  createdAt: number;
  updatedAt: number;
}

export interface SyncConflictInfo {
  projectId: string;
  localRevision: number;
  serverRevision: number;
  localUpdatedAt: number;
  serverUpdatedAt: number;
  serverProjectJson: string;
  reason: string;
}

export type ApiErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'INVALID_REQUEST'
  | 'REVISION_CONFLICT'
  | 'QUOTA_EXCEEDED'
  | 'PAYLOAD_TOO_LARGE'
  | 'INVALID_ASSET'
  | 'STORAGE_UNAVAILABLE'
  | 'PROVIDER_UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export interface ApiErrorResponse {
  error: {
    code: ApiErrorCode;
    message: string;
    requestId: string;
    retryable: boolean;
    fieldErrors?: Record<string, string>;
  };
}
