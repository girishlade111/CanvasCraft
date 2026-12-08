import { sha256StringHex } from '@/lib/crypto-hash';
import { verifyAuthenticatedCaller } from '@/server/auth/verify-caller';
import { authorizeWorkspaceOperation } from '@/server/authorization/authorize';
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
  ProjectCreateSchema,
  validateAndSanitizeCloudDocument,
} from '@/server/validation/cloud-schemas';

export async function GET(request: Request) {
  const reqId = createRequestId();
  const started = Date.now();
  try {
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`proj-list:${caller.uid}`, 90, 60_000);

    const url = new URL(request.url);
    const workspaceParam = url.searchParams.get('workspaceId');
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'list_projects', workspaceParam);

    const statusParam = url.searchParams.get('status') || 'active';
    const validStatus =
      statusParam === 'active' || statusParam === 'archived' || statusParam === 'trashed' || statusParam === 'all'
        ? statusParam
        : 'active';
    const folderId = url.searchParams.has('folderId')
      ? url.searchParams.get('folderId') === 'null'
        ? null
        : url.searchParams.get('folderId')
      : undefined;
    const limit = Number(url.searchParams.get('limit') || '30');

    const result = await repo.listProjects(ctx.workspaceId, {
      status: validStatus,
      folderId,
      limit: Number.isFinite(limit) ? limit : 30,
      cursor: url.searchParams.get('cursor'),
    });

    logBackendEvent({ requestId: reqId, operation: 'projects.list', outcome: 'ok', durationMs: Date.now() - started, resourceId: ctx.workspaceId });
    return jsonOk({ workspaceId: ctx.workspaceId, ...result }, 200, reqId);
  } catch (err) {
    const code = err instanceof ApiError ? err.code : 'INTERNAL_ERROR';
    logBackendEvent({ requestId: reqId, operation: 'projects.list', outcome: 'error', code, durationMs: Date.now() - started });
    return jsonError(err, reqId);
  }
}

export async function POST(request: Request) {
  const reqId = createRequestId();
  const started = Date.now();
  try {
    assertSameOriginForMutation(request);
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`proj-create:${caller.uid}`, 20, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'create_project');

    const maxBytes = getServerEnvStatus().projectMaxBytes + 64 * 1024;
    const raw = await readJsonBodyBounded(request, maxBytes);
    const parsed = ProjectCreateSchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError('INVALID_REQUEST', parsed.error.issues[0]?.message || 'Invalid project creation payload.');
    }

    const projectId =
      parsed.data.id ||
      `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

    const validatedDoc = validateAndSanitizeCloudDocument(parsed.data.document, projectId);
    const sha256 = await sha256StringHex(validatedDoc.serializedJson);

    const created = await repo.createProject({
      workspaceId: ctx.workspaceId,
      ownerId: caller.uid,
      projectId,
      operationId: parsed.data.operationId,
      name: parsed.data.name,
      description: parsed.data.description || '',
      category: parsed.data.category || 'General',
      folderId: parsed.data.folderId ?? null,
      document: validatedDoc.project,
      serializedJson: validatedDoc.serializedJson,
      sizeBytes: validatedDoc.sizeBytes,
      sha256,
    });

    logBackendEvent({ requestId: reqId, operation: 'projects.create', outcome: 'ok', durationMs: Date.now() - started, resourceId: projectId });
    return jsonOk(
      {
        project: created.metadata,
        revision: created.revisionRecord.revision,
        excludedCategories: validatedDoc.excludedCategories,
        idempotentReplay: created.idempotentReplay,
      },
      created.idempotentReplay ? 200 : 201,
      reqId
    );
  } catch (err) {
    const code = err instanceof ApiError ? err.code : 'INTERNAL_ERROR';
    logBackendEvent({ requestId: reqId, operation: 'projects.create', outcome: 'error', code, durationMs: Date.now() - started });
    return jsonError(err, reqId);
  }
}
