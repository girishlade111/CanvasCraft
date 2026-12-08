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
import {
  ProjectLifecycleActionSchema,
  ProjectMetadataUpdateSchema,
  SafeIdSchema,
} from '@/server/validation/cloud-schemas';

export async function GET(
  request: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const reqId = createRequestId();
  const started = Date.now();
  try {
    const { projectId } = await context.params;
    if (!SafeIdSchema.safeParse(projectId).success) {
      throw new ApiError('INVALID_REQUEST', 'Invalid project ID format.');
    }
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`proj-get:${caller.uid}`, 120, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'read_project');
    await authorizeProjectAccess(repo, ctx, projectId);

    const loaded = await repo.getProjectDocument(ctx.workspaceId, projectId);
    logBackendEvent({ requestId: reqId, operation: 'projects.get', outcome: 'ok', durationMs: Date.now() - started, resourceId: projectId });
    return jsonOk({ project: loaded.metadata, document: loaded.document }, 200, reqId);
  } catch (err) {
    const code = err instanceof ApiError ? err.code : 'INTERNAL_ERROR';
    logBackendEvent({ requestId: reqId, operation: 'projects.get', outcome: 'error', code, durationMs: Date.now() - started });
    return jsonError(err, reqId);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const reqId = createRequestId();
  const started = Date.now();
  try {
    assertSameOriginForMutation(request);
    const { projectId } = await context.params;
    if (!SafeIdSchema.safeParse(projectId).success) {
      throw new ApiError('INVALID_REQUEST', 'Invalid project ID format.');
    }
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`proj-patch:${caller.uid}`, 60, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'update_project');
    await authorizeProjectAccess(repo, ctx, projectId);

    const body = await readJsonBodyBounded(request, 32 * 1024);
    const parsed = ProjectMetadataUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError('INVALID_REQUEST', parsed.error.issues[0]?.message || 'Invalid metadata update.');
    }

    const updated = await repo.updateProjectMetadata(ctx.workspaceId, projectId, parsed.data);
    logBackendEvent({ requestId: reqId, operation: 'projects.update_meta', outcome: 'ok', durationMs: Date.now() - started, resourceId: projectId });
    return jsonOk({ project: updated }, 200, reqId);
  } catch (err) {
    const code = err instanceof ApiError ? err.code : 'INTERNAL_ERROR';
    logBackendEvent({ requestId: reqId, operation: 'projects.update_meta', outcome: 'error', code, durationMs: Date.now() - started });
    return jsonError(err, reqId);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const reqId = createRequestId();
  const started = Date.now();
  try {
    assertSameOriginForMutation(request);
    const { projectId } = await context.params;
    if (!SafeIdSchema.safeParse(projectId).success) {
      throw new ApiError('INVALID_REQUEST', 'Invalid project ID format.');
    }
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request, { checkRevoked: true });
    enforceRateLimit(`proj-del:${caller.uid}`, 15, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'delete_project');
    const meta = await authorizeProjectAccess(repo, ctx, projectId);

    const body = await readJsonBodyBounded(request, 8 * 1024);
    const parsed = ProjectLifecycleActionSchema.safeParse(body);
    if (!parsed.success || (parsed.data.confirmationText || '').trim() !== meta.name.trim()) {
      throw new ApiError('INVALID_REQUEST', 'Permanent deletion requires exact project name confirmation.');
    }

    const result = await repo.deleteProjectPermanently(ctx.workspaceId, caller.uid, projectId);
    logBackendEvent({ requestId: reqId, operation: 'projects.delete_permanent', outcome: 'ok', durationMs: Date.now() - started, resourceId: projectId });
    return jsonOk(result, 200, reqId);
  } catch (err) {
    const code = err instanceof ApiError ? err.code : 'INTERNAL_ERROR';
    logBackendEvent({ requestId: reqId, operation: 'projects.delete_permanent', outcome: 'error', code, durationMs: Date.now() - started });
    return jsonError(err, reqId);
  }
}
