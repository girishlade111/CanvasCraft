import { verifyAuthenticatedCaller } from '@/server/auth/verify-caller';
import { authorizeWorkspaceOperation } from '@/server/authorization/authorize';
import { ApiError, createRequestId, jsonError, jsonOk } from '@/server/errors/api-errors';
import { getCloudRepositories } from '@/server/repositories';
import {
  assertSameOriginForMutation,
  enforceRateLimit,
  readJsonBodyBounded,
} from '@/server/security/request-security';
import { FolderCreateSchema } from '@/server/validation/cloud-schemas';

export async function GET(request: Request) {
  const reqId = createRequestId();
  try {
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`folders-list:${caller.uid}`, 60, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'list_projects');
    const folders = await repo.listFolders(ctx.workspaceId);
    return jsonOk({ folders }, 200, reqId);
  } catch (err) {
    return jsonError(err, reqId);
  }
}

export async function POST(request: Request) {
  const reqId = createRequestId();
  try {
    assertSameOriginForMutation(request);
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`folders-mut:${caller.uid}`, 30, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'manage_folders');

    const body = await readJsonBodyBounded(request, 8 * 1024);
    const parsed = FolderCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError('INVALID_REQUEST', parsed.error.issues[0]?.message || 'Invalid folder payload.');
    }
    const folderId =
      parsed.data.id || `fld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const folder = await repo.createFolder({
      workspaceId: ctx.workspaceId,
      ownerId: caller.uid,
      folderId,
      name: parsed.data.name,
      parentId: parsed.data.parentId ?? null,
    });
    return jsonOk({ folder }, 201, reqId);
  } catch (err) {
    return jsonError(err, reqId);
  }
}
