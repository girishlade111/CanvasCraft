'use client';

import type { CloudAssetRecord } from '@/lib/cloud-types';
import type { MediaAsset, SiteProject } from '@/lib/editor-types';
import { sha256Hex } from '@/lib/crypto-hash';
import { parseAssetIdFromUri } from '@/features/assets/asset-resolver';
import { storage } from '@/lib/storage/idb';

const ASSET_URI_RE = /cc-asset:\/\/([A-Za-z0-9_.:-]+)/g;

export function collectProjectAssetIds(project: SiteProject): string[] {
  const ids = new Set<string>();
  const scan = (val: unknown) => {
    if (typeof val === 'string') {
      const direct = parseAssetIdFromUri(val);
      if (direct) ids.add(direct);
      for (const m of val.matchAll(ASSET_URI_RE)) {
        if (m[1]) ids.add(m[1]);
      }
      return;
    }
    if (Array.isArray(val)) {
      for (const item of val) scan(item);
    } else if (val && typeof val === 'object') {
      for (const v of Object.values(val)) scan(v);
    }
  };
  scan(project.pages);
  scan(project.componentDefinitions);
  scan(project.reusableSections);
  scan(project.globals);
  scan(project.styleClasses);
  scan(project.designTokens);
  scan(project.cmsItems);
  scan(project.products);
  scan(project.theme?.logoSvg);
  return Array.from(ids);
}

async function dataUrlToBytes(dataUrl: string, fallbackMime: string): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  try {
    const resp = await fetch(dataUrl);
    if (!resp.ok) return null;
    const buf = new Uint8Array(await resp.arrayBuffer());
    return { bytes: buf, mimeType: fallbackMime };
  } catch {
    return null;
  }
}

export async function uploadProjectAssetsToCloud(params: {
  project: SiteProject;
  targetCloudProjectId: string;
  token: string;
  ownerId: string;
  workspaceId: string;
}): Promise<{
  uploadedCount: number;
  deduplicatedCount: number;
  missingAssetIds: string[];
  failedAssetIds: string[];
  assets: CloudAssetRecord[];
}> {
  const assetIds = collectProjectAssetIds(params.project);
  const uploaded: CloudAssetRecord[] = [];
  const missingAssetIds: string[] = [];
  const failedAssetIds: string[] = [];
  let uploadedCount = 0;
  let deduplicatedCount = 0;

  for (const assetId of assetIds) {
    const localMeta = await storage.getMedia(assetId);
    if (!localMeta) {
      missingAssetIds.push(assetId);
      continue;
    }

    let bytes: Uint8Array | null = null;
    let mimeType = localMeta.mimeType || 'application/octet-stream';

    if (localMeta.blobRef) {
      const blobRec = await storage.getAssetBlob(localMeta.blobRef);
      if (blobRec?.blob) {
        bytes = new Uint8Array(await blobRec.blob.arrayBuffer());
        mimeType = blobRec.mimeType || mimeType;
      }
    }
    if (!bytes && localMeta.dataUrl?.startsWith('data:')) {
      const dec = await dataUrlToBytes(localMeta.dataUrl, mimeType);
      if (dec) {
        bytes = dec.bytes;
        mimeType = dec.mimeType;
      }
    }

    if (!bytes) {
      missingAssetIds.push(assetId);
      continue;
    }

    const digest = await sha256Hex(bytes);
    const form = new FormData();
    const safeBuf = new Uint8Array(bytes.byteLength);
    safeBuf.set(bytes);
    form.append('file', new Blob([safeBuf.buffer], { type: mimeType }), localMeta.name || `${assetId}.bin`);
    form.append('projectId', params.targetCloudProjectId);
    form.append('assetId', assetId);
    form.append('operationId', `up_${params.targetCloudProjectId}_${assetId}_${digest.slice(0, 12)}`);
    form.append('mimeType', mimeType);
    form.append('width', String(localMeta.width || 0));
    form.append('height', String(localMeta.height || 0));
    form.append('sha256', digest);
    if (localMeta.fontFamily) form.append('fontFamily', localMeta.fontFamily);
    if (localMeta.altText) form.append('altText', localMeta.altText);

    const resp = await fetch('/api/assets/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${params.token}` },
      body: form,
    });

    if (!resp.ok) {
      failedAssetIds.push(assetId);
      continue;
    }

    const data = (await resp.json()) as { asset: CloudAssetRecord; deduplicated?: boolean };
    uploaded.push(data.asset);
    if (data.deduplicated) deduplicatedCount += 1;
    else uploadedCount += 1;

    await storage.saveMedia({
      ...localMeta,
      ownerId: params.ownerId,
      workspaceId: params.workspaceId,
      storageObjectPath: data.asset.storageObjectPath,
      cloudVersion: data.asset.currentVersion,
      sha256: data.asset.sha256,
      cloudSynced: true,
    });
  }

  return { uploadedCount, deduplicatedCount, missingAssetIds, failedAssetIds, assets: uploaded };
}

/**
 * Resolves a cloud asset binary cleanly via the authenticated API endpoint
 * and optionally hydrates the local authorized cache.
 */
export function buildCloudAssetLoader(
  getIdToken: () => Promise<string | null>
): (assetId: string, asset?: MediaAsset) => Promise<{ bytes: Uint8Array; mimeType?: string } | null> {
  return async (assetId: string) => {
    const token = await getIdToken();
    if (!token) return null;
    try {
      const resp = await fetch(`/api/assets/${encodeURIComponent(assetId)}/content`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!resp.ok) return null;
      const mimeType = resp.headers.get('content-type') || 'application/octet-stream';
      const bytes = new Uint8Array(await resp.arrayBuffer());
      return { bytes, mimeType };
    } catch {
      return null;
    }
  };
}
