import { verifyAuthenticatedCaller } from '@/server/auth/verify-caller';
import { authorizeWorkspaceOperation } from '@/server/authorization/authorize';
import { ApiError, createRequestId, jsonError, jsonOk } from '@/server/errors/api-errors';
import { getCloudRepositories } from '@/server/repositories';
import { enforceRateLimit, logBackendEvent } from '@/server/security/request-security';

export async function GET(request: Request) {
  const reqId = createRequestId();
  const started = Date.now();
  try {
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`workspaces:${caller.uid}`, 60, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'read_workspace');
    const workspaces = await repo.listWorkspaces(caller.uid);

    logBackendEvent({ requestId: reqId, operation: 'workspaces.list', outcome: 'ok', durationMs: Date.now() - started, resourceId: ctx.workspaceId });
    return jsonOk(
      {
        defaultWorkspaceId: ctx.workspaceId,
        workspaces,
      },
      200,
      reqId
    );
  } catch (err) {
    const code = err instanceof ApiError ? err.code : 'INTERNAL_ERROR';
    logBackendEvent({ requestId: reqId, operation: 'workspaces.list', outcome: 'error', code, durationMs: Date.now() - started });
    return jsonError(err, reqId);
  }
}
