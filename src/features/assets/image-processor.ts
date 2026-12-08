import type { MediaAsset, ResponsiveAssetVariant } from '@/lib/editor-types';
import { uid } from '@/lib/editor-data';
import { MAX_IMAGE_DIMENSION, validateImageDimensions } from '@/lib/media-validation';
import { storage } from '@/lib/storage/idb';
import { blobToDataUrl } from './asset-resolver';
import { computeSha256Hex } from './upload-pipeline';

export const RESPONSIVE_VARIANT_WIDTHS = [320, 480, 768, 1024, 1440, 1920] as const;

export interface ImageOptimizationOptions {
  maxWidth?: number;
  maxHeight?: number;
  format: 'image/webp' | 'image/jpeg' | 'image/png' | 'image/avif';
  quality: number; // 0.1 to 1.0
}

export interface ImageOptimizationResult {
  ok: boolean;
  error?: string;
  originalBytes: number;
  outputBytes: number;
  width: number;
  height: number;
  actualMimeType: string;
  blob?: Blob;
  dataUrl?: string;
  largerThanOriginal?: boolean;
}

async function loadDrawableImage(src: string): Promise<HTMLImageElement> {
  return await new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image.'));
    img.src = src;
  });
}

async function resolveAssetSrcForCanvas(asset: MediaAsset): Promise<{ src: string; revoke?: () => void }> {
  if (asset.blobRef) {
    const rec = await storage.getAssetBlob(asset.blobRef);
    if (rec?.blob) {
      const url = URL.createObjectURL(rec.blob);
      return { src: url, revoke: () => URL.revokeObjectURL(url) };
    }
  }
  return { src: asset.dataUrl };
}

export async function canvasToBlobAsync(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob | null> {
  return await new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

export async function optimizeMediaAsset(
  asset: MediaAsset,
  opts: ImageOptimizationOptions
): Promise<ImageOptimizationResult> {
  if (typeof document === 'undefined') {
    return {
      ok: false,
      error: 'Canvas image optimization requires a browser context.',
      originalBytes: asset.sizeBytes,
      outputBytes: 0,
      width: 0,
      height: 0,
      actualMimeType: asset.mimeType,
    };
  }

  const resolved = await resolveAssetSrcForCanvas(asset);
  try {
    const img = await loadDrawableImage(resolved.src);
    const origW = img.naturalWidth || img.width || asset.width;
    const origH = img.naturalHeight || img.height || asset.height;

    let targetW = origW;
    let targetH = origH;
    const maxW = opts.maxWidth && opts.maxWidth > 0 ? Math.min(MAX_IMAGE_DIMENSION, opts.maxWidth) : origW;
    const maxH = opts.maxHeight && opts.maxHeight > 0 ? Math.min(MAX_IMAGE_DIMENSION, opts.maxHeight) : origH;

    // Never upscale during optimization
    const ratio = Math.min(1, maxW / origW, maxH / origH);
    targetW = Math.max(1, Math.round(origW * ratio));
    targetH = Math.max(1, Math.round(origH * ratio));

    const dimCheck = validateImageDimensions(targetW, targetH, asset.name);
    if (!dimCheck.ok) {
      return {
        ok: false,
        error: dimCheck.error,
        originalBytes: asset.sizeBytes,
        outputBytes: 0,
        width: targetW,
        height: targetH,
        actualMimeType: asset.mimeType,
      };
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        ok: false,
        error: '2D canvas context unavailable.',
        originalBytes: asset.sizeBytes,
        outputBytes: 0,
        width: targetW,
        height: targetH,
        actualMimeType: asset.mimeType,
      };
    }

    if (opts.format === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const safeQuality = Math.min(1, Math.max(0.1, opts.quality));
    const blob = await canvasToBlobAsync(canvas, opts.format, safeQuality);
    if (!blob) {
      return {
        ok: false,
        error: `Browser could not encode ${opts.format}.`,
        originalBytes: asset.sizeBytes,
        outputBytes: 0,
        width: targetW,
        height: targetH,
        actualMimeType: asset.mimeType,
      };
    }

    if (opts.format === 'image/avif' && blob.type !== 'image/avif') {
      return {
        ok: false,
        error: `This browser does not support AVIF encoding (fell back to ${blob.type}). Choose WebP, JPEG, or PNG.`,
        originalBytes: asset.sizeBytes,
        outputBytes: blob.size,
        width: targetW,
        height: targetH,
        actualMimeType: blob.type,
      };
    }

    const dataUrl = blob.size <= 1_500_000 ? await blobToDataUrl(blob) : '';
    return {
      ok: true,
      originalBytes: asset.sizeBytes,
      outputBytes: blob.size,
      width: targetW,
      height: targetH,
      actualMimeType: blob.type || opts.format,
      blob,
      dataUrl,
      largerThanOriginal: blob.size >= asset.sizeBytes,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Optimization failed.',
      originalBytes: asset.sizeBytes,
      outputBytes: 0,
      width: 0,
      height: 0,
      actualMimeType: asset.mimeType,
    };
  } finally {
    resolved.revoke?.();
  }
}

export async function generateResponsiveVariantsForAsset(
  asset: MediaAsset,
  selectedWidths: number[] = [...RESPONSIVE_VARIANT_WIDTHS]
): Promise<{
  ok: boolean;
  error?: string;
  variants: ResponsiveAssetVariant[];
  skippedUpscaleWidths: number[];
}> {
  if (typeof document === 'undefined') {
    return { ok: false, error: 'Variant generation requires a browser context.', variants: [], skippedUpscaleWidths: [] };
  }

  const resolved = await resolveAssetSrcForCanvas(asset);
  try {
    const img = await loadDrawableImage(resolved.src);
    const origW = img.naturalWidth || img.width || asset.width;
    const origH = img.naturalHeight || img.height || asset.height;
    if (!origW || !origH) {
      return { ok: false, error: 'Source image has invalid dimensions.', variants: [], skippedUpscaleWidths: [] };
    }

    const uniqueSorted = Array.from(new Set(selectedWidths)).sort((a, b) => a - b);
    const skippedUpscaleWidths: number[] = [];
    const variants: ResponsiveAssetVariant[] = [];

    for (const targetW of uniqueSorted) {
      if (targetW >= origW) {
        skippedUpscaleWidths.push(targetW);
        continue;
      }
      const targetH = Math.max(1, Math.round((origH * targetW) / origW));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const blob = await canvasToBlobAsync(canvas, 'image/webp', 0.84);
      if (!blob) continue;

      const blobId = uid('blob');
      const checksum = await computeSha256Hex(blob);
      const blobRes = await storage.saveAssetBlob({
        id: blobId,
        mimeType: blob.type || 'image/webp',
        sizeBytes: blob.size,
        checksum,
        blob,
        createdAt: Date.now(),
      });
      const dataUrl = blob.size <= 400_000 ? await blobToDataUrl(blob) : undefined;
      variants.push({
        id: uid('var'),
        width: targetW,
        height: targetH,
        mimeType: blob.type || 'image/webp',
        sizeBytes: blob.size,
        blobRef: blobRes.ok ? blobId : undefined,
        dataUrl,
        createdAt: Date.now(),
      });
    }

    return { ok: true, variants, skippedUpscaleWidths };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not generate responsive variants.',
      variants: [],
      skippedUpscaleWidths: [],
    };
  } finally {
    resolved.revoke?.();
  }
}

export function buildResponsiveSrcsetFromVariants(variants: readonly ResponsiveAssetVariant[]): string {
  return variants
    .filter((v) => Boolean(v.dataUrl))
    .sort((a, b) => a.width - b.width)
    .map((v) => `${v.dataUrl} ${v.width}w`)
    .join(', ');
}
