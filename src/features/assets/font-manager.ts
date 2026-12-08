import type { MediaAsset } from '@/lib/editor-types';
import { storage } from '@/lib/storage/idb';

const loadedFontIds = new Set<string>();

export async function registerCustomFontAssetInBrowser(asset: MediaAsset): Promise<boolean> {
  if (typeof window === 'undefined' || typeof FontFace === 'undefined' || !asset.fontFamily) {
    return false;
  }
  if (loadedFontIds.has(asset.id)) return true;

  try {
    let source: ArrayBuffer | string | null = null;
    if (asset.blobRef) {
      const rec = await storage.getAssetBlob(asset.blobRef);
      if (rec?.blob) {
        source = await rec.blob.arrayBuffer();
      }
    } else if (asset.dataUrl) {
      source = `url(${asset.dataUrl})`;
    }
    if (!source) return false;

    const face = new FontFace(asset.fontFamily, source as string | ArrayBuffer);
    await face.load();
    document.fonts.add(face);
    loadedFontIds.add(asset.id);
    return true;
  } catch {
    return false;
  }
}

export function buildFontFaceCssDeclaration(asset: MediaAsset, resolvedUrl: string): string {
  if (!asset.fontFamily || !resolvedUrl) return '';
  const safeFamily = asset.fontFamily.replace(/[^a-zA-Z0-9_-]/g, '');
  const format = asset.mimeType === 'font/woff2' ? 'woff2' : 'woff';
  return `@font-face { font-family: '${safeFamily}'; src: url('${resolvedUrl}') format('${format}'); font-display: swap; }`;
}
