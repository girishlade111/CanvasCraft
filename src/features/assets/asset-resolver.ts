import type { AssetBlobRecord, EditorComponent, MediaAsset, SiteProject } from '@/lib/editor-types';
import { storage } from '@/lib/storage/idb';

const ASSET_URI_PREFIX = 'cc-asset://';

export function makeAssetUri(assetId: string): string {
  return `${ASSET_URI_PREFIX}${assetId}`;
}

export function parseAssetIdFromUri(src: unknown): string | null {
  if (typeof src !== 'string') return null;
  const trimmed = src.trim();
  if (!trimmed.startsWith(ASSET_URI_PREFIX)) return null;
  const id = trimmed.slice(ASSET_URI_PREFIX.length);
  return /^[A-Za-z0-9_.:-]+$/.test(id) ? id : null;
}

const activeBlobUrlCache = new Map<string, { url: string; refCount: number }>();

export function acquireBlobObjectUrl(cacheKey: string, blob: Blob): string {
  const existing = activeBlobUrlCache.get(cacheKey);
  if (existing) {
    existing.refCount += 1;
    return existing.url;
  }
  const url = URL.createObjectURL(blob);
  activeBlobUrlCache.set(cacheKey, { url, refCount: 1 });
  return url;
}

export function releaseBlobObjectUrl(cacheKey: string): void {
  const entry = activeBlobUrlCache.get(cacheKey);
  if (!entry) return;
  entry.refCount -= 1;
  if (entry.refCount <= 0) {
    try {
      URL.revokeObjectURL(entry.url);
    } catch {
      /* ignore revoke failure */
    }
    activeBlobUrlCache.delete(cacheKey);
  }
}

export function clearAllBlobObjectUrls(): void {
  for (const entry of activeBlobUrlCache.values()) {
    try {
      URL.revokeObjectURL(entry.url);
    } catch {
      /* ignore */
    }
  }
  activeBlobUrlCache.clear();
}

export async function resolveAssetUrlForRuntime(
  src: unknown,
  mediaCache?: Map<string, MediaAsset>
): Promise<string> {
  if (typeof src !== 'string' || !src) return '';
  const assetId = parseAssetIdFromUri(src);
  if (!assetId) return src;

  const asset = mediaCache?.get(assetId) ?? (await storage.getMedia(assetId));
  if (asset?.blobRef) {
    const blobRec = await storage.getAssetBlob(asset.blobRef);
    if (blobRec?.blob) {
      return acquireBlobObjectUrl(asset.blobRef, blobRec.blob);
    }
  }
  if (asset?.dataUrl) return asset.dataUrl;
  return '';
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Blob read failed'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Resolves `cc-asset://<id>` URIs inside a SiteProject clone to portable data URLs
 * for standalone static HTML / Next.js exports so exported websites never depend on
 * browser-local `blob:` URLs or IndexedDB lookups.
 */
export async function resolveProjectAssetsForPortableExport(
  project: SiteProject,
  opts: {
    cloudAssetLoader?: (assetId: string) => Promise<{ bytes: Uint8Array; mimeType?: string } | null>;
  } = {}
): Promise<{ project: SiteProject; unresolvedAssetIds: string[] }> {
  const mediaList = await storage.listMedia();
  const mediaMap = new Map(mediaList.map((m) => [m.id, m]));
  const blobCache = new Map<string, AssetBlobRecord | null>();
  const resolvedDataMap = new Map<string, string>();
  const unresolved = new Set<string>();

  const resolveUri = async (val: unknown): Promise<unknown> => {
    if (typeof val !== 'string') return val;
    const assetId = parseAssetIdFromUri(val);
    if (!assetId) return val;

    if (resolvedDataMap.has(assetId)) return resolvedDataMap.get(assetId)!;

    const asset = mediaMap.get(assetId);
    if (asset?.dataUrl && asset.dataUrl.startsWith('data:')) {
      resolvedDataMap.set(assetId, asset.dataUrl);
      return asset.dataUrl;
    }
    if (asset?.blobRef) {
      let blobRec = blobCache.get(asset.blobRef);
      if (blobRec === undefined) {
        blobRec = await storage.getAssetBlob(asset.blobRef);
        blobCache.set(asset.blobRef, blobRec);
      }
      if (blobRec?.blob) {
        const dUrl = await blobToDataUrl(blobRec.blob);
        resolvedDataMap.set(assetId, dUrl);
        return dUrl;
      }
    }
    if (opts.cloudAssetLoader) {
      const cloudRes = await opts.cloudAssetLoader(assetId).catch(() => null);
      if (cloudRes?.bytes) {
        const copy = new Uint8Array(cloudRes.bytes.byteLength);
        copy.set(cloudRes.bytes);
        const dUrl = await blobToDataUrl(new Blob([copy.buffer], { type: cloudRes.mimeType || 'application/octet-stream' }));
        resolvedDataMap.set(assetId, dUrl);
        return dUrl;
      }
    }
    unresolved.add(assetId);
    return val;
  };

  const walkObj = async (obj: unknown): Promise<unknown> => {
    if (typeof obj === 'string') return await resolveUri(obj);
    if (Array.isArray(obj)) {
      return await Promise.all(obj.map((x) => walkObj(x)));
    }
    if (obj && typeof obj === 'object') {
      const entries = await Promise.all(
        Object.entries(obj).map(async ([k, v]) => [k, await walkObj(v)] as const)
      );
      return Object.fromEntries(entries);
    }
    return obj;
  };

  const resolveBlocks = async (blocks: EditorComponent[]): Promise<EditorComponent[]> => {
    const out: EditorComponent[] = [];
    for (const b of blocks) {
      const next: EditorComponent = {
        ...b,
        props: (await walkObj(b.props)) as EditorComponent['props'],
        styles: (await walkObj(b.styles)) as EditorComponent['styles'],
        ...(b.responsiveMedia ? { responsiveMedia: (await walkObj(b.responsiveMedia)) as EditorComponent['responsiveMedia'] } : {}),
        ...(b.children?.length ? { children: await resolveBlocks(b.children) } : {}),
      };
      out.push(next);
    }
    return out;
  };

  const nextProject: SiteProject = {
    ...structuredClone(project),
    pages: await Promise.all(
      project.pages.map(async (p) => ({
        ...p,
        ...(p.ogImage ? { ogImage: String(await resolveUri(p.ogImage)) } : {}),
        blocks: await resolveBlocks(p.blocks),
      }))
    ),
  };

  return {
    project: nextProject,
    unresolvedAssetIds: Array.from(unresolved),
  };
}
