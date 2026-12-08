import { getServerEnvStatus } from '@/server/config/server-env';
import { verifyAuthenticatedCaller } from '@/server/auth/verify-caller';
import { authorizeWorkspaceOperation } from '@/server/authorization/authorize';
import { ApiError, createRequestId, jsonError, jsonOk } from '@/server/errors/api-errors';
import { getCloudRepositories } from '@/server/repositories';
import {
  assertSameOriginForMutation,
  enforceRateLimit,
  logBackendEvent,
  readJsonBodyBounded,
} from '@/server/security/request-security';
import { AccountUpdateSchema } from '@/server/validation/cloud-schemas';

export async function GET(request: Request) {
  const reqId = createRequestId();
  const started = Date.now();
  try {
    const repo = getCloudRepositories();
    if (repo.modeName === 'firebase_admin' && !getServerEnvStatus().cloudConfigured) {
      throw new ApiError('PROVIDER_UNAVAILABLE', 'Cloud account backend is not configured on this server.');
    }
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`account:${caller.uid}`, 60, 60_000);
    await authorizeWorkspaceOperation(repo, caller, 'read_account');
    const result = await repo.ensureAccountAndWorkspace(caller);

    logBackendEvent({ requestId: reqId, operation: 'account.get', outcome: 'ok', durationMs: Date.now() - started, resourceId: caller.uid });
    return jsonOk(
      {
        mode: repo.modeName,
        account: result.account,
        workspace: result.workspace,
        role: result.membership.role,
      },
      200,
      reqId
    );
  } catch (err) {
    const code = err instanceof ApiError ? err.code : 'INTERNAL_ERROR';
    logBackendEvent({ requestId: reqId, operation: 'account.get', outcome: 'error', code, durationMs: Date.now() - started });
    return jsonError(err, reqId);
  }
}

export async function PATCH(request: Request) {
  const reqId = createRequestId();
  const started = Date.now();
  try {
    assertSameOriginForMutation(request);
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`account-mut:${caller.uid}`, 20, 60_000);
    await authorizeWorkspaceOperation(repo, caller, 'update_account');

    const body = await readJsonBodyBounded(request, 16 * 1024);
    const parsed = AccountUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError('INVALID_REQUEST', parsed.error.issues[0]?.message || 'Invalid account profile update.');
    }

    const updated = await repo.updateAccount(caller.uid, parsed.data);
    logBackendEvent({ requestId: reqId, operation: 'account.update', outcome: 'ok', durationMs: Date.now() - started, resourceId: caller.uid });
    return jsonOk({ account: updated }, 200, reqId);
  } catch (err) {
    const code = err instanceof ApiError ? err.code : 'INTERNAL_ERROR';
    logBackendEvent({ requestId: reqId, operation: 'account.update', outcome: 'error', code, durationMs: Date.now() - started });
    return jsonError(err, reqId);
  }
}
