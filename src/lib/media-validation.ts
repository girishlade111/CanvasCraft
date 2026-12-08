import { sanitizeFileName } from '@/lib/sanitize';

export const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
]);

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION = 8192;
export const MAX_IMAGE_PIXELS = 25_000_000;

export interface MediaFileMetaCheck {
  ok: boolean;
  safeName: string;
  error?: string;
}

export interface MediaDimensionCheck {
  ok: boolean;
  width: number;
  height: number;
  error?: string;
}

export function validateImageFileMeta(file: { name: string; type: string; size: number }): MediaFileMetaCheck {
  const safeName = sanitizeFileName(file.name);
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return {
      ok: false,
      safeName,
      error: `"${safeName}" is not a supported image type (PNG, JPEG, WebP, GIF, AVIF). SVG uploads are blocked for security.`,
    };
  }
  if (file.size <= 0) {
    return { ok: false, safeName, error: `"${safeName}" is empty.` };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, safeName, error: `"${safeName}" is larger than the 10 MB limit.` };
  }
  return { ok: true, safeName };
}

export function validateImageDimensions(width: number, height: number, fileName = 'image'): MediaDimensionCheck {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return {
      ok: false,
      width: 0,
      height: 0,
      error: `"${fileName}" could not be decoded as a valid image.`,
    };
  }
  if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
    return {
      ok: false,
      width,
      height,
      error: `"${fileName}" (${width}x${height}) exceeds the ${MAX_IMAGE_DIMENSION}px dimension limit.`,
    };
  }
  if (width * height > MAX_IMAGE_PIXELS) {
    return {
      ok: false,
      width,
      height,
      error: `"${fileName}" (${width}x${height}) exceeds the 25 megapixel decoded image limit.`,
    };
  }
  return { ok: true, width: Math.round(width), height: Math.round(height) };
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma === -1) return 0;
  const payload = dataUrl.slice(comma + 1);
  if (dataUrl.slice(0, comma).toLowerCase().includes(';base64')) {
    const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
    return Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
  }
  return payload.length;
}

export function extractDataUrlMimeType(dataUrl: string, fallback = 'image/png'): string {
  const match = /^data:([^;,]+)/i.exec(dataUrl);
  return match ? match[1].toLowerCase() : fallback;
}

/**
 * Decode an image File using an object URL and extract true pixel dimensions.
 * Always revokes the temporary object URL in `finally`.
 */
export async function decodeImageDimensions(file: Blob, fileName = 'image'): Promise<MediaDimensionCheck> {
  if (typeof URL === 'undefined' || typeof Image === 'undefined') {
    return { ok: false, width: 0, height: 0, error: 'Image decoding is unavailable in this environment.' };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    const dims = await new Promise<{ width: number; height: number }>((resolve, reject) => {
      img.onload = () => resolve({ width: img.naturalWidth || img.width, height: img.naturalHeight || img.height });
      img.onerror = () => reject(new Error('Image decode failed'));
      img.src = objectUrl;
    });
    if (typeof img.decode === 'function') {
      try {
        await img.decode();
      } catch {
        return {
          ok: false,
          width: 0,
          height: 0,
          error: `"${fileName}" is corrupted or unreadable.`,
        };
      }
    }
    return validateImageDimensions(dims.width, dims.height, fileName);
  } catch {
    return {
      ok: false,
      width: 0,
      height: 0,
      error: `"${fileName}" is malformed or corrupted and could not be decoded.`,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
