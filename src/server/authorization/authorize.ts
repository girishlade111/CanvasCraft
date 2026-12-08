import 'server-only';
import type { WorkspaceRole } from '@/lib/cloud-types';
import { ApiError } from '../errors/api-errors';
import type { CloudBackendRepositories, VerifiedCaller } from '../repositories/contracts';

export type AuthOperation =
  | 'read_account'
  | 'update_account'
  | 'read_workspace'
  | 'list_projects'
  | 'create_project'
  | 'read_project'
  | 'update_project'
  | 'move_project'
  | 'archive_project'
  | 'trash_project'
  | 'restore_project'
  | 'delete_project'
  | 'manage_folders'
  | 'read_asset'
  | 'upload_asset'
  | 'update_asset'
  | 'delete_asset'
  | 'read_version'
  | 'create_version'
  | 'restore_version';

const OPERATION_ALLOWED_ROLES: Record<AuthOperation, readonly WorkspaceRole[]> = {
  read_account: ['owner', 'admin', 'editor', 'viewer'],
  update_account: ['owner', 'admin', 'editor', 'viewer'],
  read_workspace: ['owner', 'admin', 'editor', 'viewer'],
  list_projects: ['owner', 'admin', 'editor', 'viewer'],
  create_project: ['owner', 'admin', 'editor'],
  read_project: ['owner', 'admin', 'editor', 'viewer'],
  update_project: ['owner', 'admin', 'editor'],
  move_project: ['owner', 'admin', 'editor'],
  archive_project: ['owner', 'admin', 'editor'],
  trash_project: ['owner', 'admin', 'editor'],
  restore_project: ['owner', 'admin', 'editor'],
  delete_project: ['owner', 'admin'],
  manage_folders: ['owner', 'admin', 'editor'],
  read_asset: ['owner', 'admin', 'editor', 'viewer'],
  upload_asset: ['owner', 'admin', 'editor'],
  update_asset: ['owner', 'admin', 'editor'],
  delete_asset: ['owner', 'admin', 'editor'],
  read_version: ['owner', 'admin', 'editor', 'viewer'],
  create_version: ['owner', 'admin', 'editor'],
  restore_version: ['owner', 'admin', 'editor'],
};

export interface AuthorizedWorkspaceContext {
  caller: VerifiedCaller;
  workspaceId: string;
  role: WorkspaceRole;
}

/**
 * Derives personal workspace id deterministically from verified caller UID, or verifies
 * an explicitly requested workspaceId against server-side membership records.
 * Never trusts client-supplied ownerId or role.
 */
export async function authorizeWorkspaceOperation(
  repo: CloudBackendRepositories,
  caller: VerifiedCaller,
  operation: AuthOperation,
  requestedWorkspaceId?: string | null
): Promise<AuthorizedWorkspaceContext> {
  const { workspace, membership } = await repo.ensureAccountAndWorkspace(caller);

  const targetWorkspaceId = (requestedWorkspaceId || '').trim() || workspace.id;

  let effectiveRole: WorkspaceRole | null = null;
  if (targetWorkspaceId === workspace.id && workspace.ownerId === caller.uid) {
    effectiveRole = membership.role;
  } else {
    const member = await repo.getMembership(targetWorkspaceId, caller.uid);
    if (!member) {
      throw new ApiError('FORBIDDEN', 'You do not have access to this workspace.');
    }
    effectiveRole = member.role;
  }

  const allowed = OPERATION_ALLOWED_ROLES[operation];
  if (!allowed.includes(effectiveRole)) {
    throw new ApiError('FORBIDDEN', `Role "${effectiveRole}" is not authorized for operation "${operation}".`);
  }

  return {
    caller,
    workspaceId: targetWorkspaceId,
    role: effectiveRole,
  };
}

/**
 * Ensures any client-requested project belongs to the verified caller's authorized workspace
 * before returning or mutating it.
 */
export async function authorizeProjectAccess(
  repo: CloudBackendRepositories,
  ctx: AuthorizedWorkspaceContext,
  projectId: string
) {
  const meta = await repo.getProjectMetadata(ctx.workspaceId, projectId);
  if (!meta || meta.workspaceId !== ctx.workspaceId) {
    throw new ApiError('NOT_FOUND', 'Project not found.');
  }
  return meta;
}
