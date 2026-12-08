import { sha256StringHex } from '@/lib/crypto-hash';
import { verifyAuthenticatedCaller } from '@/server/auth/verify-caller';
import {
  authorizeProjectAccess,
  authorizeWorkspaceOperation,
} from '@/server/authorization/authorize';
import { getServerEnvStatus } from '@/server/config/server-env';
import { ApiError, createRequestId, jsonError, jsonOk } from '@/server/errors/api-errors';
import { getCloudRepositories } from '@/server/repositories';
import {
  assertSameOriginForMutation,
  enforceRateLimit,
  logBackendEvent,
  readJsonBodyBounded,
} from '@/server/security/request-security';
import {
  ProjectSaveRevisionSchema,
  SafeIdSchema,
  validateAndSanitizeCloudDocument,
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
    enforceRateLimit(`rev-list:${caller.uid}`, 90, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'read_project');
    await authorizeProjectAccess(repo, ctx, projectId);

    const revisions = await repo.listProjectRevisions(ctx.workspaceId, projectId);
    logBackendEvent({ requestId: reqId, operation: 'revisions.list', outcome: 'ok', durationMs: Date.now() - started, resourceId: projectId });
    return jsonOk({ revisions }, 200, reqId);
  } catch (err) {
    const code = err instanceof ApiError ? err.code : 'INTERNAL_ERROR';
    logBackendEvent({ requestId: reqId, operation: 'revisions.list', outcome: 'error', code, durationMs: Date.now() - started });
    return jsonError(err, reqId);
  }
}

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
      throw new ApiError('INVALID_REQUEST', 'Invalid project ID format.');
    }
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`rev-save:${caller.uid}`, 45, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'update_project');
    await authorizeProjectAccess(repo, ctx, projectId);

    const maxBytes = getServerEnvStatus().projectMaxBytes + 64 * 1024;
    const raw = await readJsonBodyBounded(request, maxBytes);
    const parsed = ProjectSaveRevisionSchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError('INVALID_REQUEST', parsed.error.issues[0]?.message || 'Invalid revision payload.');
    }

    const validated = validateAndSanitizeCloudDocument(parsed.data.document, projectId);
    const sha256 = await sha256StringHex(validated.serializedJson);

    const result = await repo.saveRevisionCompareAndSet({
      workspaceId: ctx.workspaceId,
      actorUid: caller.uid,
      projectId,
      baseRevision: parsed.data.baseRevision,
      operationId: parsed.data.operationId,
      document: validated.project,
      serializedJson: validated.serializedJson,
      sizeBytes: validated.sizeBytes,
      sha256,
      forceOverwrite: parsed.data.forceOverwrite,
    });

    logBackendEvent({ requestId: reqId, operation: 'revisions.cas_save', outcome: 'ok', durationMs: Date.now() - started, resourceId: projectId });
    return jsonOk(
      {
        project: result.metadata,
        revision: result.revisionRecord.revision,
        sha256: result.revisionRecord.sha256,
        idempotentReplay: result.idempotentReplay,
      },
      result.idempotentReplay ? 200 : 201,
      reqId
    );
  } catch (err) {
    const code = err instanceof ApiError ? err.code : 'INTERNAL_ERROR';
    logBackendEvent({ requestId: reqId, operation: 'revisions.cas_save', outcome: 'error', code, durationMs: Date.now() - started });
    return jsonError(err, reqId);
  }
}
