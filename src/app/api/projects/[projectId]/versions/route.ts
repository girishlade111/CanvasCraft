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
import { SafeIdSchema, VersionCreateSchema } from '@/server/validation/cloud-schemas';

export async function GET(
  request: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const reqId = createRequestId();
  try {
    const { projectId } = await context.params;
    if (!SafeIdSchema.safeParse(projectId).success) {
      throw new ApiError('INVALID_REQUEST', 'Invalid project ID.');
    }
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`ver-list:${caller.uid}`, 60, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'read_version');
    await authorizeProjectAccess(repo, ctx, projectId);

    const versions = await repo.listVersions(ctx.workspaceId, projectId);
    return jsonOk({ versions }, 200, reqId);
  } catch (err) {
    return jsonError(err, reqId);
  }
}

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
    enforceRateLimit(`ver-create:${caller.uid}`, 20, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'create_version');
    await authorizeProjectAccess(repo, ctx, projectId);

    const body = await readJsonBodyBounded(request, 16 * 1024);
    const parsed = VersionCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError('INVALID_REQUEST', parsed.error.issues[0]?.message || 'Invalid version request.');
    }

    const versionId = `ver_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const res = await repo.createVersion({
      workspaceId: ctx.workspaceId,
      ownerId: caller.uid,
      projectId,
      versionId,
      operationId: parsed.data.operationId,
      label: parsed.data.label,
      description: parsed.data.description,
      snapshotType: parsed.data.snapshotType,
    });

    return jsonOk({ version: res.version, idempotentReplay: res.idempotentReplay }, res.idempotentReplay ? 200 : 201, reqId);
  } catch (err) {
    return jsonError(err, reqId);
  }
}
