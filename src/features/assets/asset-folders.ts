import type { AssetFolder, MediaAsset } from '@/lib/editor-types';
import { uid } from '@/lib/editor-data';
import { storage } from '@/lib/storage/idb';

export const MAX_ASSET_FOLDER_DEPTH = 6;

export function wouldCreateAssetFolderCycle(
  folders: readonly AssetFolder[],
  folderId: string,
  targetParentId: string | null
): boolean {
  if (!targetParentId) return false;
  if (folderId === targetParentId) return true;
  const map = new Map(folders.map((f) => [f.id, f]));
  let curr: string | null = targetParentId;
  const seen = new Set<string>();
  while (curr) {
    if (curr === folderId) return true;
    if (seen.has(curr)) return true;
    seen.add(curr);
    curr = map.get(curr)?.parentId ?? null;
  }
  return false;
}

export function getAssetFolderDepth(folders: readonly AssetFolder[], folderId: string | null): number {
  if (!folderId) return 0;
  const map = new Map(folders.map((f) => [f.id, f]));
  let depth = 0;
  let curr: string | null = folderId;
  const seen = new Set<string>();
  while (curr) {
    if (seen.has(curr)) return MAX_ASSET_FOLDER_DEPTH + 1;
    seen.add(curr);
    const node = map.get(curr);
    if (!node) break;
    depth += 1;
    curr = node.parentId;
  }
  return depth;
}

export function getAssetFolderBreadcrumbs(
  folders: readonly AssetFolder[],
  folderId: string | null
): AssetFolder[] {
  if (!folderId) return [];
  const map = new Map(folders.map((f) => [f.id, f]));
  const trail: AssetFolder[] = [];
  let curr: string | null = folderId;
  const seen = new Set<string>();
  while (curr && !seen.has(curr)) {
    seen.add(curr);
    const node = map.get(curr);
    if (!node) break;
    trail.unshift(node);
    curr = node.parentId;
  }
  return trail;
}

export async function createAssetFolder(
  name: string,
  parentId: string | null = null,
  existing?: AssetFolder[]
): Promise<{ ok: boolean; error?: string; data?: AssetFolder }> {
  const clean = name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80);
  if (!clean) return { ok: false, error: 'Folder name cannot be empty.' };
  const folders = existing ?? (await storage.listAssetFolders());
  if (parentId !== null && !folders.some((f) => f.id === parentId)) {
    return { ok: false, error: 'Parent folder not found.' };
  }
  if (parentId !== null && getAssetFolderDepth(folders, parentId) >= MAX_ASSET_FOLDER_DEPTH) {
    return { ok: false, error: `Maximum folder nesting depth (${MAX_ASSET_FOLDER_DEPTH}) reached.` };
  }
  const now = Date.now();
  const folder: AssetFolder = {
    id: uid('afld'),
    name: clean,
    parentId,
    sortOrder: folders.filter((f) => f.parentId === parentId).length,
    createdAt: now,
    updatedAt: now,
  };
  const res = await storage.saveAssetFolder(folder);
  if (!res.ok) return { ok: false, error: res.error || 'Could not save asset folder.' };
  return { ok: true, data: folder };
}

export async function renameAssetFolder(
  folderId: string,
  name: string
): Promise<{ ok: boolean; error?: string; data?: AssetFolder }> {
  const clean = name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80);
  if (!clean) return { ok: false, error: 'Folder name cannot be empty.' };
  const folders = await storage.listAssetFolders();
  const target = folders.find((f) => f.id === folderId);
  if (!target) return { ok: false, error: 'Folder not found.' };
  const updated: AssetFolder = { ...target, name: clean, updatedAt: Date.now() };
  const res = await storage.saveAssetFolder(updated);
  if (!res.ok) return { ok: false, error: res.error || 'Could not rename folder.' };
  return { ok: true, data: updated };
}

export async function moveAssetsToFolder(
  assetIds: string[],
  targetFolderId: string | null,
  folders?: AssetFolder[]
): Promise<{ ok: boolean; error?: string; updated: MediaAsset[] }> {
  const allFolders = folders ?? (await storage.listAssetFolders());
  const folderObj = targetFolderId ? allFolders.find((f) => f.id === targetFolderId) : null;
  if (targetFolderId !== null && !folderObj) {
    return { ok: false, error: 'Destination folder not found.', updated: [] };
  }
  const updated: MediaAsset[] = [];
  for (const id of assetIds) {
    const asset = await storage.getMedia(id);
    if (!asset) continue;
    const next: MediaAsset = {
      ...asset,
      folderId: targetFolderId,
      folder: folderObj ? folderObj.name : 'Uploads',
      updatedAt: Date.now(),
    };
    const res = await storage.saveMedia(next);
    if (!res.ok) {
      return { ok: false, error: res.error || 'Could not move asset.', updated };
    }
    updated.push(next);
  }
  return { ok: true, updated };
}

export async function deleteAssetFolderSafely(
  folderId: string,
  strategy: 'move-to-parent' | 'cancel' = 'move-to-parent'
): Promise<{ ok: boolean; error?: string }> {
  if (strategy === 'cancel') return { ok: false, error: 'Cancelled.' };
  const folders = await storage.listAssetFolders();
  const target = folders.find((f) => f.id === folderId);
  if (!target) return { ok: false, error: 'Folder not found.' };
  const parentFolder = target.parentId ? folders.find((f) => f.id === target.parentId) : null;

  for (const child of folders.filter((f) => f.parentId === folderId)) {
    if (!wouldCreateAssetFolderCycle(folders, child.id, target.parentId)) {
      await storage.saveAssetFolder({ ...child, parentId: target.parentId, updatedAt: Date.now() });
    }
  }

  const assets = await storage.listMedia();
  for (const asset of assets.filter((a) => a.folderId === folderId)) {
    await storage.saveMedia({
      ...asset,
      folderId: target.parentId,
      folder: parentFolder ? parentFolder.name : 'Uploads',
      updatedAt: Date.now(),
    });
  }

  const del = await storage.deleteAssetFolder(folderId);
  if (!del.ok) return { ok: false, error: del.error || 'Could not delete folder.' };
  return { ok: true };
}
