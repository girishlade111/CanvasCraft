import 'server-only';
import { sanitizeFileName, sanitizeSvg } from '@/lib/sanitize';
import { sha256Hex } from '@/lib/crypto-hash';
import { ApiError } from '../errors/api-errors';

export const ALLOWED_CLOUD_ASSET_MIME: Record<string, { kind: string; maxBytes: number }> = {
  'image/png': { kind: 'image', maxBytes: 15 * 1024 * 1024 },
  'image/jpeg': { kind: 'image', maxBytes: 15 * 1024 * 1024 },
  'image/webp': { kind: 'image', maxBytes: 15 * 1024 * 1024 },
  'image/gif': { kind: 'image', maxBytes: 15 * 1024 * 1024 },
  'image/avif': { kind: 'image', maxBytes: 15 * 1024 * 1024 },
  'image/svg+xml': { kind: 'svg', maxBytes: 1024 * 1024 },
  'font/woff2': { kind: 'font', maxBytes: 5 * 1024 * 1024 },
  'font/woff': { kind: 'font', maxBytes: 5 * 1024 * 1024 },
  'application/pdf': { kind: 'document', maxBytes: 15 * 1024 * 1024 },
  'audio/mpeg': { kind: 'audio', maxBytes: 15 * 1024 * 1024 },
  'audio/wav': { kind: 'audio', maxBytes: 15 * 1024 * 1024 },
  'audio/ogg': { kind: 'audio', maxBytes: 15 * 1024 * 1024 },
  'video/mp4': { kind: 'video', maxBytes: 25 * 1024 * 1024 },
  'video/webm': { kind: 'video', maxBytes: 25 * 1024 * 1024 },
};

export function checkBinaryMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  if (bytes.length < 4) return false;
  switch (mimeType) {
    case 'image/png':
      return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    case 'image/jpeg':
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case 'image/gif':
      return bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38;
    case 'image/webp':
      return (
        bytes.length >= 12 &&
        bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
        bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
      );
    case 'image/avif':
      return bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
    case 'application/pdf':
      return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
    case 'font/woff2':
      return bytes[0] === 0x77 && bytes[1] === 0x4f && bytes[2] === 0x46 && bytes[3] === 0x32;
    case 'font/woff':
      return bytes[0] === 0x77 && bytes[1] === 0x4f && bytes[2] === 0x46 && bytes[3] === 0x46;
    case 'audio/mpeg':
      return (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
    case 'audio/wav':
      return bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
    case 'audio/ogg':
      return bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53;
    case 'video/mp4':
      return bytes.length >= 8 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
    case 'video/webm':
      return bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
    case 'image/svg+xml':
      return true;
    default:
      return false;
  }
}

export async function validateUploadedAssetBinary(params: {
  rawName: string;
  declaredMime: string;
  bytes: Uint8Array;
  declaredSha256?: string;
}): Promise<{ safeName: string; mimeType: string; assetKind: string; bytes: Uint8Array; sha256: string }> {
  const mimeType = params.declaredMime.toLowerCase().trim();
  const rule = ALLOWED_CLOUD_ASSET_MIME[mimeType];
  if (!rule) {
    throw new ApiError('INVALID_ASSET', `Unsupported asset MIME type "${mimeType}".`);
  }
  if (params.bytes.byteLength === 0) {
    throw new ApiError('INVALID_ASSET', 'Uploaded asset file is empty.');
  }
  if (params.bytes.byteLength > rule.maxBytes) {
    throw new ApiError(
      'PAYLOAD_TOO_LARGE',
      `Uploaded file exceeds the ${Math.round(rule.maxBytes / (1024 * 1024))} MB limit for ${mimeType}.`
    );
  }
  if (!checkBinaryMagicBytes(params.bytes, mimeType)) {
    throw new ApiError('INVALID_ASSET', `File signature does not match declared MIME type "${mimeType}".`);
  }

  let finalBytes = params.bytes;
  if (mimeType === 'image/svg+xml') {
    const rawSvg = new TextDecoder().decode(params.bytes);
    if (/<script\b|on\w+\s*=|<foreignObject\b/i.test(rawSvg)) {
      throw new ApiError('INVALID_ASSET', 'SVG contains forbidden executable scripts or unsafe elements.');
    }
    const cleanSvg = sanitizeSvg(rawSvg);
    if (!cleanSvg) {
      throw new ApiError('INVALID_ASSET', 'SVG payload failed security validation.');
    }
    finalBytes = new TextEncoder().encode(cleanSvg);
  }

  const sha256 = await sha256Hex(finalBytes);
  if (params.declaredSha256 && params.declaredSha256.toLowerCase() !== sha256 && mimeType !== 'image/svg+xml') {
    throw new ApiError('INVALID_ASSET', 'Uploaded asset integrity checksum (SHA-256) mismatch.');
  }

  return {
    safeName: sanitizeFileName(params.rawName, 'asset'),
    mimeType,
    assetKind: rule.kind,
    bytes: finalBytes,
    sha256,
  };
}
