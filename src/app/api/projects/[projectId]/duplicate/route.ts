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
  logBackendEvent,
  readJsonBodyBounded,
} from '@/server/security/request-security';
import { ProjectDuplicateSchema, SafeIdSchema } from '@/server/validation/cloud-schemas';

export async function POST(
  request: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const reqId = createRequestId();
  const started = Date.now();
  try {
    assertSameOriginForMutation(request);
    const { projectId } = await context.params;
    if (!SafeIdSchema.safeParse(projectId).success) {
      throw new ApiError('INVALID_REQUEST', 'Invalid project ID.');
    }
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`proj-dup:${caller.uid}`, 15, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'create_project');
    await authorizeProjectAccess(repo, ctx, projectId);

    const body = await readJsonBodyBounded(request, 16 * 1024);
    const parsed = ProjectDuplicateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError('INVALID_REQUEST', parsed.error.issues[0]?.message || 'Invalid duplicate request.');
    }

    const newProjectId = `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const res = await repo.duplicateProject({
      workspaceId: ctx.workspaceId,
      actorUid: caller.uid,
      sourceProjectId: projectId,
      newProjectId,
      operationId: parsed.data.operationId,
      newName: parsed.data.name,
    });

    logBackendEvent({ requestId: reqId, operation: 'projects.duplicate', outcome: 'ok', durationMs: Date.now() - started, resourceId: newProjectId });
    return jsonOk({ project: res.metadata, idempotentReplay: res.idempotentReplay }, res.idempotentReplay ? 200 : 201, reqId);
  } catch (err) {
    const code = err instanceof ApiError ? err.code : 'INTERNAL_ERROR';
    logBackendEvent({ requestId: reqId, operation: 'projects.duplicate', outcome: 'error', code, durationMs: Date.now() - started });
    return jsonError(err, reqId);
  }
}
