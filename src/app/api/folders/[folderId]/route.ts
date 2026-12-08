import { verifyAuthenticatedCaller } from '@/server/auth/verify-caller';
import { authorizeWorkspaceOperation } from '@/server/authorization/authorize';
import { ApiError, createRequestId, jsonError, jsonOk } from '@/server/errors/api-errors';
import { getCloudRepositories } from '@/server/repositories';
import {
  assertSameOriginForMutation,
  enforceRateLimit,
  readJsonBodyBounded,
} from '@/server/security/request-security';
import { FolderUpdateSchema, SafeIdSchema } from '@/server/validation/cloud-schemas';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ folderId: string }> }
) {
  const reqId = createRequestId();
  try {
    assertSameOriginForMutation(request);
    const { folderId } = await context.params;
    if (!SafeIdSchema.safeParse(folderId).success) {
      throw new ApiError('INVALID_REQUEST', 'Invalid folder ID.');
    }
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`folders-mut:${caller.uid}`, 30, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'manage_folders');

    const body = await readJsonBodyBounded(request, 8 * 1024);
    const parsed = FolderUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError('INVALID_REQUEST', parsed.error.issues[0]?.message || 'Invalid folder update.');
    }
    const folder = await repo.updateFolder(ctx.workspaceId, folderId, parsed.data);
    return jsonOk({ folder }, 200, reqId);
  } catch (err) {
    return jsonError(err, reqId);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ folderId: string }> }
) {
  const reqId = createRequestId();
  try {
    assertSameOriginForMutation(request);
    const { folderId } = await context.params;
    if (!SafeIdSchema.safeParse(folderId).success) {
      throw new ApiError('INVALID_REQUEST', 'Invalid folder ID.');
    }
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`folders-mut:${caller.uid}`, 30, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'manage_folders');

    await repo.deleteFolder(ctx.workspaceId, folderId);
    return jsonOk({ deleted: true }, 200, reqId);
  } catch (err) {
    return jsonError(err, reqId);
  }
}
