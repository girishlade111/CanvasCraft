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

export interface VerifiedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
}

export interface ProjectListQuery {
  status?: 'active' | 'archived' | 'trashed' | 'all';
  folderId?: string | null;
  limit?: number;
  cursor?: string | null;
}

export interface ProjectListResult {
  items: CloudProjectMetadata[];
  nextCursor: string | null;
}

export interface CloudSaveRevisionResult {
  metadata: CloudProjectMetadata;
  revisionRecord: CloudProjectRevision;
  idempotentReplay: boolean;
}

export interface CloudAssetContentResult {
  asset: CloudAssetRecord;
  bytes: Uint8Array;
}

export interface CloudBackendRepositories {
  readonly modeName: 'firebase_admin' | 'test_memory';

  // Account & Workspace
  ensureAccountAndWorkspace(caller: VerifiedCaller): Promise<{
    account: AccountProfile;
    workspace: WorkspaceRecord;
    membership: WorkspaceMembership;
  }>;
  getAccount(uid: string): Promise<AccountProfile | null>;
  updateAccount(
    uid: string,
    patch: Partial<Pick<AccountProfile, 'displayName' | 'preferences'>>
  ): Promise<AccountProfile>;
  listWorkspaces(uid: string): Promise<WorkspaceRecord[]>;
  getWorkspace(workspaceId: string): Promise<WorkspaceRecord | null>;
  getMembership(workspaceId: string, uid: string): Promise<WorkspaceMembership | null>;

  // Projects & Revisions
  listProjects(workspaceId: string, query: ProjectListQuery): Promise<ProjectListResult>;
  getProjectMetadata(workspaceId: string, projectId: string): Promise<CloudProjectMetadata | null>;
  getProjectDocument(
    workspaceId: string,
    projectId: string,
    revision?: number
  ): Promise<{ metadata: CloudProjectMetadata; document: SiteProject }>;
  listProjectRevisions(workspaceId: string, projectId: string, limit?: number): Promise<CloudProjectRevision[]>;
  createProject(params: {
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
  }): Promise<{ metadata: CloudProjectMetadata; revisionRecord: CloudProjectRevision; idempotentReplay: boolean }>;
  updateProjectMetadata(
    workspaceId: string,
    projectId: string,
    patch: Partial<Pick<CloudProjectMetadata, 'name' | 'description' | 'category' | 'tags' | 'folderId' | 'favorite'>>
  ): Promise<CloudProjectMetadata>;
  saveRevisionCompareAndSet(params: {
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
  }): Promise<CloudSaveRevisionResult>;
  duplicateProject(params: {
    workspaceId: string;
    actorUid: string;
    sourceProjectId: string;
    newProjectId: string;
    operationId: string;
    newName?: string;
  }): Promise<{ metadata: CloudProjectMetadata; idempotentReplay: boolean }>;
  transitionProjectLifecycle(
    workspaceId: string,
    projectId: string,
    action: 'archive' | 'unarchive' | 'trash' | 'restore'
  ): Promise<CloudProjectMetadata>;
  deleteProjectPermanently(
    workspaceId: string,
    actorUid: string,
    projectId: string
  ): Promise<{ deleted: boolean; preservedSharedAssetIds: string[] }>;

  // Folders
  listFolders(workspaceId: string): Promise<CloudProjectFolder[]>;
  createFolder(params: {
    workspaceId: string;
    ownerId: string;
    folderId: string;
    name: string;
    parentId: string | null;
  }): Promise<CloudProjectFolder>;
  updateFolder(
    workspaceId: string,
    folderId: string,
    patch: { name?: string; parentId?: string | null }
  ): Promise<CloudProjectFolder>;
  deleteFolder(workspaceId: string, folderId: string): Promise<void>;

  // Private Assets
  listAssets(workspaceId: string, projectId?: string): Promise<CloudAssetRecord[]>;
  getAssetMetadata(workspaceId: string, assetId: string): Promise<CloudAssetRecord | null>;
  uploadAssetBinary(params: {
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
  }): Promise<{ asset: CloudAssetRecord; deduplicated: boolean; idempotentReplay: boolean }>;
  readAssetBinary(workspaceId: string, assetId: string): Promise<CloudAssetContentResult>;
  updateAssetMetadata(
    workspaceId: string,
    assetId: string,
    patch: { name?: string; altText?: string; caption?: string; projectIdToLink?: string }
  ): Promise<CloudAssetRecord>;
  deleteAssetIfUnreferenced(
    workspaceId: string,
    assetId: string
  ): Promise<{ deleted: boolean; blockingProjectIds: string[] }>;

  // Cloud Versions
  listVersions(workspaceId: string, projectId: string): Promise<CloudVersionRecord[]>;
  createVersion(params: {
    workspaceId: string;
    ownerId: string;
    projectId: string;
    versionId: string;
    operationId: string;
    label: string;
    description?: string;
    snapshotType: SiteVersion['snapshotType'];
  }): Promise<{ version: CloudVersionRecord; idempotentReplay: boolean }>;
  getVersionDocument(
    workspaceId: string,
    projectId: string,
    versionId: string
  ): Promise<{ version: CloudVersionRecord; document: SiteProject }>;
  restoreVersion(params: {
    workspaceId: string;
    actorUid: string;
    projectId: string;
    versionId: string;
    operationId: string;
    mode: 'replace_current' | 'as_new_project';
    newProjectName?: string;
    newProjectId?: string;
  }): Promise<{ metadata: CloudProjectMetadata; idempotentReplay: boolean }>;
}
