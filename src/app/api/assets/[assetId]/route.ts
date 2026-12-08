import { verifyAuthenticatedCaller } from '@/server/auth/verify-caller';
import { authorizeWorkspaceOperation } from '@/server/authorization/authorize';
import { ApiError, createRequestId, jsonError, jsonOk } from '@/server/errors/api-errors';
import { getCloudRepositories } from '@/server/repositories';
import {
  assertSameOriginForMutation,
  enforceRateLimit,
  readJsonBodyBounded,
} from '@/server/security/request-security';
import { AssetMetadataUpdateSchema, SafeIdSchema } from '@/server/validation/cloud-schemas';

export async function GET(
  request: Request,
  context: { params: Promise<{ assetId: string }> }
) {
  const reqId = createRequestId();
  try {
    const { assetId } = await context.params;
    if (!SafeIdSchema.safeParse(assetId).success) {
      throw new ApiError('INVALID_REQUEST', 'Invalid asset ID.');
    }
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`asset-get:${caller.uid}`, 120, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'read_asset');

    const asset = await repo.getAssetMetadata(ctx.workspaceId, assetId);
    if (!asset) throw new ApiError('NOT_FOUND', 'Asset not found.');
    return jsonOk({ asset }, 200, reqId);
  } catch (err) {
    return jsonError(err, reqId);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ assetId: string }> }
) {
  const reqId = createRequestId();
  try {
    assertSameOriginForMutation(request);
    const { assetId } = await context.params;
    if (!SafeIdSchema.safeParse(assetId).success) {
      throw new ApiError('INVALID_REQUEST', 'Invalid asset ID.');
    }
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`asset-mut:${caller.uid}`, 60, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'update_asset');

    const body = await readJsonBodyBounded(request, 16 * 1024);
    const parsed = AssetMetadataUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError('INVALID_REQUEST', parsed.error.issues[0]?.message || 'Invalid asset update.');
    }

    const updated = await repo.updateAssetMetadata(ctx.workspaceId, assetId, parsed.data);
    return jsonOk({ asset: updated }, 200, reqId);
  } catch (err) {
    return jsonError(err, reqId);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ assetId: string }> }
) {
  const reqId = createRequestId();
  try {
    assertSameOriginForMutation(request);
    const { assetId } = await context.params;
    if (!SafeIdSchema.safeParse(assetId).success) {
      throw new ApiError('INVALID_REQUEST', 'Invalid asset ID.');
    }
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`asset-del:${caller.uid}`, 30, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'delete_asset');

    const res = await repo.deleteAssetIfUnreferenced(ctx.workspaceId, assetId);
    if (!res.deleted) {
      return jsonOk({ deleted: false, blockingProjectIds: res.blockingProjectIds }, 409, reqId);
    }
    return jsonOk({ deleted: true, blockingProjectIds: [] }, 200, reqId);
  } catch (err) {
    return jsonError(err, reqId);
  }
}
