import { verifyAuthenticatedCaller } from '@/server/auth/verify-caller';
import {
  authorizeProjectAccess,
  authorizeWorkspaceOperation,
} from '@/server/authorization/authorize';
import { ApiError, createRequestId, jsonError, jsonOk } from '@/server/errors/api-errors';
import { getCloudRepositories } from '@/server/repositories';
import {
  assertSameOriginForMutation,
  enforceRateLimit,
  readJsonBodyBounded,
} from '@/server/security/request-security';
import { SafeIdSchema, VersionRestoreSchema } from '@/server/validation/cloud-schemas';

export async function POST(
  request: Request,
  context: { params: Promise<{ projectId: string; versionId: string }> }
) {
  const reqId = createRequestId();
  try {
    assertSameOriginForMutation(request);
    const { projectId, versionId } = await context.params;
    if (!SafeIdSchema.safeParse(projectId).success || !SafeIdSchema.safeParse(versionId).success) {
      throw new ApiError('INVALID_REQUEST', 'Invalid project or version ID.');
    }
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`ver-restore:${caller.uid}`, 15, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'restore_version');
    await authorizeProjectAccess(repo, ctx, projectId);

    const body = await readJsonBodyBounded(request, 16 * 1024);
    const parsed = VersionRestoreSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError('INVALID_REQUEST', parsed.error.issues[0]?.message || 'Invalid restore payload.');
    }

    const res = await repo.restoreVersion({
      workspaceId: ctx.workspaceId,
      actorUid: caller.uid,
      projectId,
      versionId,
      operationId: parsed.data.operationId,
      mode: parsed.data.mode,
      newProjectName: parsed.data.newProjectName,
      newProjectId: parsed.data.mode === 'as_new_project'
        ? `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
        : undefined,
    });

    return jsonOk({ project: res.metadata, idempotentReplay: res.idempotentReplay }, 200, reqId);
  } catch (err) {
    return jsonError(err, reqId);
  }
}
