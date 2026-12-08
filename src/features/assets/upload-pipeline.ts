import type { AssetKind, MediaAsset } from '@/lib/editor-types';
import { uid } from '@/lib/editor-data';
import {
  decodeImageDimensions,
  MAX_UPLOAD_BYTES,
  validateImageDimensions,
} from '@/lib/media-validation';
import { sanitizeFileName, sanitizeSvg } from '@/lib/sanitize';
import { storage } from '@/lib/storage/idb';
import { blobToDataUrl } from './asset-resolver';

export const SUPPORTED_UPLOAD_MIME_TYPES: Record<string, { kind: AssetKind; maxBytes: number }> = {
  'image/png': { kind: 'image', maxBytes: MAX_UPLOAD_BYTES },
  'image/jpeg': { kind: 'image', maxBytes: MAX_UPLOAD_BYTES },
  'image/webp': { kind: 'image', maxBytes: MAX_UPLOAD_BYTES },
  'image/gif': { kind: 'image', maxBytes: MAX_UPLOAD_BYTES },
  'image/avif': { kind: 'image', maxBytes: MAX_UPLOAD_BYTES },
  'image/svg+xml': { kind: 'svg', maxBytes: 1024 * 1024 },
  'application/pdf': { kind: 'document', maxBytes: 10 * 1024 * 1024 },
  'audio/mpeg': { kind: 'audio', maxBytes: 15 * 1024 * 1024 },
  'audio/wav': { kind: 'audio', maxBytes: 15 * 1024 * 1024 },
  'audio/ogg': { kind: 'audio', maxBytes: 15 * 1024 * 1024 },
  'audio/webm': { kind: 'audio', maxBytes: 15 * 1024 * 1024 },
  'video/mp4': { kind: 'video', maxBytes: 25 * 1024 * 1024 },
  'video/webm': { kind: 'video', maxBytes: 25 * 1024 * 1024 },
  'font/woff2': { kind: 'font', maxBytes: 5 * 1024 * 1024 },
  'font/woff': { kind: 'font', maxBytes: 5 * 1024 * 1024 },
};

export const MAX_BATCH_FILES = 20;
export const MAX_BATCH_TOTAL_BYTES = 50 * 1024 * 1024;
export const UPLOAD_CONCURRENCY = 3;

export function inferAssetMimeType(file: { name: string; type: string }): string {
  if (file.type && SUPPORTED_UPLOAD_MIME_TYPES[file.type.toLowerCase()]) {
    return file.type.toLowerCase();
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.woff2')) return 'font/woff2';
  if (lower.endsWith('.woff')) return 'font/woff';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  return (file.type || 'application/octet-stream').toLowerCase();
}

export async function verifyMagicSignature(blob: Blob, mimeType: string): Promise<boolean> {
  const headerBuf = await blob.slice(0, 16).arrayBuffer();
  const bytes = new Uint8Array(headerBuf);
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
        bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
        bytes.length >= 12 &&
        bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
      );
    case 'application/pdf':
      return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
    case 'font/woff2':
      return bytes[0] === 0x77 && bytes[1] === 0x4f && bytes[2] === 0x46 && bytes[3] === 0x32;
    case 'font/woff':
      return bytes[0] === 0x77 && bytes[1] === 0x4f && bytes[2] === 0x46 && bytes[3] === 0x46;
    default:
      return true;
  }
}

export async function computeSha256Hex(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    const hashBuf = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback FNV-1a hex if Web Crypto is unavailable in constrained environment
  const view = new Uint8Array(buffer);
  let h1 = 0x811c9dc5;
  for (let i = 0; i < view.length; i += 1) {
    h1 ^= view[i];
    h1 = Math.imul(h1, 0x01000193);
  }
  return `fnv-${(h1 >>> 0).toString(16).padStart(8, '0')}-${view.length}`;
}

export function sanitizeUploadedSvgText(rawSvg: string): { ok: boolean; cleanSvg: string; error?: string } {
  if (!rawSvg || !rawSvg.trim()) {
    return { ok: false, cleanSvg: '', error: 'SVG file is empty.' };
  }
  if (/<script[\s>]|on[a-z]+\s*=|javascript:|<foreignObject|<iframe|<object|<embed/i.test(rawSvg)) {
    const cleaned = sanitizeSvg(rawSvg);
    if (!cleaned) {
      return { ok: false, cleanSvg: '', error: 'SVG was rejected because it contains unsafe or executable markup.' };
    }
    // Check if anything remained after stripping dangerous content
    return {
      ok: false,
      cleanSvg: '',
      error: 'SVG contains disallowed script, event-handler, or embedded HTML content and was rejected.',
    };
  }
  const cleaned = sanitizeSvg(rawSvg);
  if (!cleaned) {
    return { ok: false, cleanSvg: '', error: 'SVG could not be parsed as a valid vector graphic.' };
  }
  return { ok: true, cleanSvg: cleaned };
}

function parseSvgDimensions(cleanSvg: string): { width: number; height: number } {
  const vb = /viewBox\s*=\s*["']\s*[-0-9.]+\s+[-0-9.]+\s+([0-9.]+)\s+([0-9.]+)\s*["']/i.exec(cleanSvg);
  if (vb) {
    const w = Math.round(Number(vb[1]));
    const h = Math.round(Number(vb[2]));
    if (w > 0 && h > 0) return { width: w, height: h };
  }
  const wAttr = /\bwidth\s*=\s*["']\s*([0-9.]+)/i.exec(cleanSvg);
  const hAttr = /\bheight\s*=\s*["']\s*([0-9.]+)/i.exec(cleanSvg);
  const w = Math.round(Number(wAttr?.[1] || 256));
  const h = Math.round(Number(hAttr?.[1] || 256));
  return { width: Math.max(1, w), height: Math.max(1, h) };
}

export interface PreparedAssetUpload {
  safeName: string;
  mimeType: string;
  kind: AssetKind;
  width: number;
  height: number;
  sizeBytes: number;
  checksum: string;
  blob: Blob;
  dataUrl: string;
  duplicateOf?: MediaAsset;
}

export async function prepareValidatedAssetFile(
  file: File,
  existingAssets: readonly MediaAsset[]
): Promise<{ ok: boolean; error?: string; prepared?: PreparedAssetUpload }> {
  const safeName = sanitizeFileName(file.name);
  const mimeType = inferAssetMimeType(file);
  const spec = SUPPORTED_UPLOAD_MIME_TYPES[mimeType];
  if (!spec) {
    return { ok: false, error: `"${safeName}" (${file.type || 'unknown'}) is not a supported asset format.` };
  }
  if (file.size <= 0) {
    return { ok: false, error: `"${safeName}" is empty.` };
  }
  if (file.size > spec.maxBytes) {
    return {
      ok: false,
      error: `"${safeName}" exceeds the ${Math.round(spec.maxBytes / (1024 * 1024))} MB limit for ${spec.kind} files.`,
    };
  }

  let finalBlob: Blob = file;
  let width = 0;
  let height = 0;

  if (spec.kind === 'svg') {
    const rawText = await file.text();
    const svgCheck = sanitizeUploadedSvgText(rawText);
    if (!svgCheck.ok) {
      return { ok: false, error: svgCheck.error };
    }
    finalBlob = new Blob([svgCheck.cleanSvg], { type: 'image/svg+xml' });
    const dims = parseSvgDimensions(svgCheck.cleanSvg);
    const dimValid = validateImageDimensions(dims.width, dims.height, safeName);
    if (!dimValid.ok) return { ok: false, error: dimValid.error };
    width = dimValid.width;
    height = dimValid.height;
  } else {
    const sigOk = await verifyMagicSignature(file, mimeType);
    if (!sigOk) {
      return { ok: false, error: `"${safeName}" failed file signature verification for ${mimeType}.` };
    }
    if (spec.kind === 'image') {
      const decoded = await decodeImageDimensions(file, safeName);
      if (!decoded.ok) {
        return { ok: false, error: decoded.error || `Could not decode "${safeName}".` };
      }
      width = decoded.width;
      height = decoded.height;
    }
  }

  const checksum = await computeSha256Hex(finalBlob);
  const duplicateOf = existingAssets.find((a) => a.checksum && a.checksum === checksum);

  // For raster images & SVGs keep a lightweight preview/portable dataUrl when small enough (<= 1.5MB),
  // while storing binary Blob in assetBlobs store for larger files, audio, video, pdf, and fonts.
  let dataUrl = '';
  if (spec.kind === 'svg') {
    const svgText = await finalBlob.text();
    dataUrl = `data:image/svg+xml;utf8,${encodeURIComponent(svgText)}`;
  } else if (spec.kind === 'image' && finalBlob.size <= 1_500_000) {
    dataUrl = await blobToDataUrl(finalBlob);
  }

  return {
    ok: true,
    prepared: {
      safeName,
      mimeType,
      kind: spec.kind,
      width,
      height,
      sizeBytes: finalBlob.size,
      checksum,
      blob: finalBlob,
      dataUrl,
      duplicateOf,
    },
  };
}

export async function commitPreparedAssetUpload(
  prepared: PreparedAssetUpload,
  opts?: { folderId?: string | null; folderName?: string; altText?: string }
): Promise<{ ok: boolean; error?: string; asset?: MediaAsset }> {
  const now = Date.now();
  const assetId = uid('med');
  const blobId = uid('blob');

  const blobRes = await storage.saveAssetBlob({
    id: blobId,
    mimeType: prepared.mimeType,
    sizeBytes: prepared.sizeBytes,
    checksum: prepared.checksum,
    blob: prepared.blob,
    createdAt: now,
  });

  // If IDB blob store succeeded, we can reference blobId cleanly; if unavailable (e.g. constrained test env), fall back to dataUrl for raster/svg
  let dataUrl = prepared.dataUrl;
  if (!blobRes.ok && !dataUrl && (prepared.kind === 'image' || prepared.kind === 'svg')) {
    dataUrl = await blobToDataUrl(prepared.blob);
  }
  if (!blobRes.ok && !dataUrl) {
    return { ok: false, error: blobRes.error || 'Binary storage unavailable for this asset type.' };
  }

  const asset: MediaAsset = {
    id: assetId,
    name: prepared.safeName,
    folder: opts?.folderName || 'Uploads',
    folderId: opts?.folderId ?? null,
    mimeType: prepared.mimeType,
    assetKind: prepared.kind,
    width: prepared.width,
    height: prepared.height,
    sizeBytes: prepared.sizeBytes,
    dataUrl,
    blobRef: blobRes.ok ? blobId : undefined,
    checksum: prepared.checksum,
    altText: opts?.altText ?? '',
    fontFamily: prepared.kind === 'font' ? `cc-font-${assetId.replace(/[^a-zA-Z0-9_-]/g, '')}` : undefined,
    createdAt: now,
    updatedAt: now,
  };

  const metaRes = await storage.saveMedia(asset);
  if (!metaRes.ok) {
    if (blobRes.ok) await storage.deleteAssetBlob(blobId);
    return { ok: false, error: metaRes.error || 'Could not save asset metadata.' };
  }
  return { ok: true, asset };
}
