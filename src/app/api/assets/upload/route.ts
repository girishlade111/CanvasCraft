import { verifyAuthenticatedCaller } from '@/server/auth/verify-caller';
import {
  authorizeProjectAccess,
  authorizeWorkspaceOperation,
} from '@/server/authorization/authorize';
import { getServerEnvStatus } from '@/server/config/server-env';
import { validateUploadedAssetBinary } from '@/server/assets/server-asset-validation';
import { ApiError, createRequestId, jsonError, jsonOk } from '@/server/errors/api-errors';
import { getCloudRepositories } from '@/server/repositories';
import {
  assertSameOriginForMutation,
  enforceRateLimit,
  logBackendEvent,
  readBinaryBodyBounded,
} from '@/server/security/request-security';
import { SafeIdSchema } from '@/server/validation/cloud-schemas';

export async function POST(request: Request) {
  const reqId = createRequestId();
  const started = Date.now();
  try {
    assertSameOriginForMutation(request);
    const repo = getCloudRepositories();
    const caller = await verifyAuthenticatedCaller(request);
    enforceRateLimit(`asset-up:${caller.uid}`, 30, 60_000);
    const ctx = await authorizeWorkspaceOperation(repo, caller, 'upload_asset');

    const maxBytes = getServerEnvStatus().assetMaxBytes;
    const ct = (request.headers.get('content-type') || '').toLowerCase();

    let projectId = '';
    let operationId = '';
    let requestedAssetId = '';
    let rawName = 'asset';
    let declaredMime = 'application/octet-stream';
    let width = 0;
    let height = 0;
    let fontFamily: string | undefined;
    let altText: string | undefined;
    let declaredSha256: string | undefined;
    let bytes: Uint8Array;

    if (ct.includes('multipart/form-data')) {
      const contentLength = request.headers.get('content-length');
      if (contentLength && Number(contentLength) > maxBytes + 128 * 1024) {
        throw new ApiError('PAYLOAD_TOO_LARGE', 'Multipart upload exceeds allowed size limit.');
      }
      const form = await request.formData();
      const file = form.get('file');
      if (!(file instanceof Blob)) {
        throw new ApiError('INVALID_REQUEST', 'Missing uploaded binary field "file".');
      }
      if (file.size > maxBytes) {
        throw new ApiError('PAYLOAD_TOO_LARGE', `Asset exceeds ${Math.round(maxBytes / (1024 * 1024))} MB limit.`);
      }
      projectId = String(form.get('projectId') || '');
      operationId = String(form.get('operationId') || '');
      requestedAssetId = String(form.get('assetId') || '');
      rawName = file instanceof File ? file.name : String(form.get('name') || 'asset');
      declaredMime = String(form.get('mimeType') || file.type || 'application/octet-stream');
      width = Math.max(0, Number(form.get('width') || 0) || 0);
      height = Math.max(0, Number(form.get('height') || 0) || 0);
      fontFamily = form.get('fontFamily') ? String(form.get('fontFamily')) : undefined;
      altText = form.get('altText') ? String(form.get('altText')) : undefined;
      declaredSha256 = form.get('sha256') ? String(form.get('sha256')) : undefined;
      bytes = new Uint8Array(await file.arrayBuffer());
    } else {
      projectId = request.headers.get('x-cc-project-id') || '';
      operationId = request.headers.get('x-cc-operation-id') || '';
      requestedAssetId = request.headers.get('x-cc-asset-id') || '';
      rawName = request.headers.get('x-cc-file-name') || 'asset';
      declaredMime = request.headers.get('x-cc-mime-type') || ct || 'application/octet-stream';
      width = Math.max(0, Number(request.headers.get('x-cc-width') || 0) || 0);
      height = Math.max(0, Number(request.headers.get('x-cc-height') || 0) || 0);
      fontFamily = request.headers.get('x-cc-font-family') || undefined;
      altText = request.headers.get('x-cc-alt-text') || undefined;
      declaredSha256 = request.headers.get('x-cc-sha256') || undefined;
      bytes = await readBinaryBodyBounded(request, maxBytes);
    }

    if (!SafeIdSchema.safeParse(projectId).success || !SafeIdSchema.safeParse(operationId).success) {
      throw new ApiError('INVALID_REQUEST', 'Valid projectId and operationId are required for asset upload.');
    }
    if (requestedAssetId && !SafeIdSchema.safeParse(requestedAssetId).success) {
      throw new ApiError('INVALID_REQUEST', 'Invalid requested assetId format.');
    }

    await authorizeProjectAccess(repo, ctx, projectId);

    const validated = await validateUploadedAssetBinary({
      rawName,
      declaredMime,
      bytes,
      declaredSha256,
    });

    const assetId =
      requestedAssetId ||
      `ast_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

    const uploaded = await repo.uploadAssetBinary({
      workspaceId: ctx.workspaceId,
      ownerId: caller.uid,
      operationId,
      assetId,
      projectId,
      name: validated.safeName,
      mimeType: validated.mimeType,
      assetKind: validated.assetKind,
      width,
      height,
      bytes: validated.bytes,
      sha256: validated.sha256,
      fontFamily,
      altText,
    });

    logBackendEvent({ requestId: reqId, operation: 'assets.upload', outcome: 'ok', durationMs: Date.now() - started, resourceId: uploaded.asset.id });
    return jsonOk(
      {
        asset: uploaded.asset,
        deduplicated: uploaded.deduplicated,
        idempotentReplay: uploaded.idempotentReplay,
      },
      uploaded.idempotentReplay ? 200 : 201,
      reqId
    );
  } catch (err) {
    const code = err instanceof ApiError ? err.code : 'INTERNAL_ERROR';
    logBackendEvent({ requestId: reqId, operation: 'assets.upload', outcome: 'error', code, durationMs: Date.now() - started });
    return jsonError(err, reqId);
  }
}
