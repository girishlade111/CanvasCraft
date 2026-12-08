import { verifyAuthenticatedCaller } from '@/server/auth/verify-caller';
import {
  authorizeProjectAccess,
  authorizeWorkspaceOperation,
} from '@/server/authorization/authorize';
import { ApiError, createRequestId, jsonError, jsonOk } from '@/server/errors/api-errors';
import { getCloudRepositories } from '@/server/repositories';
import { assertSameOriginForMutation, enforceRateLimit } from '@/server/security/request-security';
import { SafeIdSchema } from '@/server/validation/cloud-schemas';

export async function POST(
  request: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const reqId = createRequestId();
  try {
    assertSameOriginForMutation(request);
    const { projectId } = await context.params;
    if (!SafeIdSchema.safeParse(projectId).success) {
      throw new ApiError('INVALID_REQUEST', 'Invalid project ID.');
    }
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`proj-restore:${caller.uid}`, 30, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'restore_project');
    await authorizeProjectAccess(repo, ctx, projectId);

    const updated = await repo.transitionProjectLifecycle(ctx.workspaceId, projectId, 'restore');
    return jsonOk({ project: updated }, 200, reqId);
  } catch (err) {
    return jsonError(err, reqId);
  }
}
