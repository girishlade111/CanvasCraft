import { verifyAuthenticatedCaller } from '@/server/auth/verify-caller';
import { authorizeWorkspaceOperation } from '@/server/authorization/authorize';
import { ApiError, createRequestId, jsonError, PRIVATE_SECURITY_HEADERS } from '@/server/errors/api-errors';
import { getCloudRepositories } from '@/server/repositories';
import { enforceRateLimit } from '@/server/security/request-security';
import { SafeIdSchema } from '@/server/validation/cloud-schemas';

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
    enforceRateLimit(`asset-read:${caller.uid}`, 180, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'read_asset');

    const { asset, bytes } = await repo.readAssetBinary(ctx.workspaceId, assetId);
    const safeBytes = new Uint8Array(bytes.byteLength);
    safeBytes.set(bytes);

    return new Response(safeBytes.buffer, {
      status: 200,
      headers: {
        ...PRIVATE_SECURITY_HEADERS,
        'Content-Type': asset.mimeType,
        'Content-Length': String(safeBytes.byteLength),
        'Content-Disposition': asset.mimeType === 'image/svg+xml' ? `attachment; filename="${asset.name}"` : `inline; filename="${asset.name}"`,
        ...(asset.mimeType === 'image/svg+xml' ? { 'Content-Security-Policy': "sandbox; default-src 'none'" } : {}),
        'X-Asset-Sha256': asset.sha256,
        'X-Request-Id': reqId,
      },
    });
  } catch (err) {
    return jsonError(err, reqId);
  }
}
