import type { ProjectFolder, ProjectMetadataRecord } from '@/lib/editor-types';
import { uid } from '@/lib/editor-data';
import { storage } from '@/lib/storage/idb';

export const MAX_PROJECT_FOLDER_DEPTH = 8;

export interface FolderOpResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

export function getFolderDepth(folders: readonly ProjectFolder[], folderId: string | null): number {
  if (!folderId) return 0;
  const map = new Map(folders.map((f) => [f.id, f]));
  let depth = 0;
  let curr: string | null = folderId;
  const seen = new Set<string>();
  while (curr) {
    if (seen.has(curr)) return MAX_PROJECT_FOLDER_DEPTH + 1;
    seen.add(curr);
    const node = map.get(curr);
    if (!node) break;
    depth += 1;
    curr = node.parentId;
  }
  return depth;
}

export function wouldCreateFolderCycle(
  folders: readonly ProjectFolder[],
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

export function getFolderBreadcrumbs(
  folders: readonly ProjectFolder[],
  folderId: string | null
): ProjectFolder[] {
  if (!folderId) return [];
  const map = new Map(folders.map((f) => [f.id, f]));
  const trail: ProjectFolder[] = [];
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

export async function createProjectFolder(
  name: string,
  parentId: string | null = null,
  existingFolders?: ProjectFolder[]
): Promise<FolderOpResult<ProjectFolder>> {
  const cleanName = name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80);
  if (!cleanName) return { ok: false, error: 'Folder name cannot be empty.' };

  const folders = existingFolders ?? (await storage.listProjectFolders());
  if (parentId !== null && !folders.some((f) => f.id === parentId)) {
    return { ok: false, error: 'Parent folder does not exist.' };
  }
  if (parentId !== null && getFolderDepth(folders, parentId) >= MAX_PROJECT_FOLDER_DEPTH) {
    return { ok: false, error: `Maximum folder nesting depth (${MAX_PROJECT_FOLDER_DEPTH}) reached.` };
  }

  const now = Date.now();
  const folder: ProjectFolder = {
    id: uid('pfld'),
    name: cleanName,
    parentId,
    sortOrder: folders.filter((f) => f.parentId === parentId).length,
    createdAt: now,
    updatedAt: now,
  };
  const res = await storage.saveProjectFolder(folder);
  if (!res.ok) return { ok: false, error: res.error || 'Could not save folder.' };
  return { ok: true, data: folder };
}

export async function renameProjectFolder(
  folderId: string,
  name: string,
  existingFolders?: ProjectFolder[]
): Promise<FolderOpResult<ProjectFolder>> {
  const cleanName = name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80);
  if (!cleanName) return { ok: false, error: 'Folder name cannot be empty.' };

  const folders = existingFolders ?? (await storage.listProjectFolders());
  const target = folders.find((f) => f.id === folderId);
  if (!target) return { ok: false, error: 'Folder not found.' };

  const updated: ProjectFolder = { ...target, name: cleanName, updatedAt: Date.now() };
  const res = await storage.saveProjectFolder(updated);
  if (!res.ok) return { ok: false, error: res.error || 'Could not rename folder.' };
  return { ok: true, data: updated };
}

export async function moveProjectFolder(
  folderId: string,
  targetParentId: string | null,
  existingFolders?: ProjectFolder[]
): Promise<FolderOpResult<ProjectFolder>> {
  const folders = existingFolders ?? (await storage.listProjectFolders());
  const target = folders.find((f) => f.id === folderId);
  if (!target) return { ok: false, error: 'Folder not found.' };

  if (targetParentId !== null && !folders.some((f) => f.id === targetParentId)) {
    return { ok: false, error: 'Target parent folder does not exist.' };
  }
  if (wouldCreateFolderCycle(folders, folderId, targetParentId)) {
    return { ok: false, error: 'Cannot move a folder into itself or one of its descendants.' };
  }
  if (targetParentId !== null && getFolderDepth(folders, targetParentId) >= MAX_PROJECT_FOLDER_DEPTH) {
    return { ok: false, error: `Maximum folder nesting depth (${MAX_PROJECT_FOLDER_DEPTH}) reached.` };
  }

  const updated: ProjectFolder = { ...target, parentId: targetParentId, updatedAt: Date.now() };
  const res = await storage.saveProjectFolder(updated);
  if (!res.ok) return { ok: false, error: res.error || 'Could not move folder.' };
  return { ok: true, data: updated };
}

export async function moveProjectToFolder(
  projectId: string,
  targetFolderId: string | null,
  folders?: ProjectFolder[]
): Promise<FolderOpResult<ProjectMetadataRecord>> {
  const allFolders = folders ?? (await storage.listProjectFolders());
  if (targetFolderId !== null && !allFolders.some((f) => f.id === targetFolderId)) {
    return { ok: false, error: 'Destination folder does not exist.' };
  }
  const meta = await storage.getProjectMeta(projectId);
  if (!meta) return { ok: false, error: 'Project metadata not found.' };

  const updated: ProjectMetadataRecord = { ...meta, folderId: targetFolderId };
  const res = await storage.saveProjectMeta(updated);
  if (!res.ok) return { ok: false, error: res.error || 'Could not move project.' };
  return { ok: true, data: updated };
}

export async function deleteProjectFolderSafely(
  folderId: string,
  strategy: 'cancel' | 'move-to-parent' | 'move-to-folder',
  destinationFolderId?: string | null
): Promise<FolderOpResult> {
  if (strategy === 'cancel') return { ok: false, error: 'Cancelled.' };

  const folders = await storage.listProjectFolders();
  const target = folders.find((f) => f.id === folderId);
  if (!target) return { ok: false, error: 'Folder not found.' };

  const metas = await storage.listProjectMeta();
  const childFolders = folders.filter((f) => f.parentId === folderId);
  const childProjects = metas.filter((m) => m.folderId === folderId);

  let destId: string | null = target.parentId;
  if (strategy === 'move-to-folder') {
    destId = destinationFolderId ?? null;
    if (destId === folderId || (destId && wouldCreateFolderCycle(folders, folderId, destId))) {
      return { ok: false, error: 'Invalid destination folder.' };
    }
    if (destId !== null && !folders.some((f) => f.id === destId)) {
      return { ok: false, error: 'Destination folder does not exist.' };
    }
  }

  for (const child of childFolders) {
    const res = await storage.saveProjectFolder({ ...child, parentId: destId, updatedAt: Date.now() });
    if (!res.ok) return { ok: false, error: res.error || 'Failed while relocating child folders.' };
  }
  for (const proj of childProjects) {
    const res = await storage.saveProjectMeta({ ...proj, folderId: destId });
    if (!res.ok) return { ok: false, error: res.error || 'Failed while relocating contained projects.' };
  }

  const del = await storage.deleteProjectFolder(folderId);
  if (!del.ok) return { ok: false, error: del.error || 'Could not delete folder.' };
  return { ok: true };
}
