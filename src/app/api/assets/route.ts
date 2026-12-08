import { verifyAuthenticatedCaller } from '@/server/auth/verify-caller';
import {
  authorizeProjectAccess,
  authorizeWorkspaceOperation,
} from '@/server/authorization/authorize';
import { ApiError, createRequestId, jsonError, jsonOk } from '@/server/errors/api-errors';
import { getCloudRepositories } from '@/server/repositories';
import { enforceRateLimit } from '@/server/security/request-security';
import { SafeIdSchema } from '@/server/validation/cloud-schemas';

export async function GET(request: Request) {
  const reqId = createRequestId();
  try {
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`assets-list:${caller.uid}`, 90, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'read_asset');

    const url = new URL(request.url);
    const projectId = url.searchParams.get('projectId') || undefined;
    if (projectId) {
      if (!SafeIdSchema.safeParse(projectId).success) {
        throw new ApiError('INVALID_REQUEST', 'Invalid projectId filter.');
      }
      await authorizeProjectAccess(repo, ctx, projectId);
    }

    const assets = await repo.listAssets(ctx.workspaceId, projectId);
    return jsonOk({ assets }, 200, reqId);
  } catch (err) {
    return jsonError(err, reqId);
  }
}
