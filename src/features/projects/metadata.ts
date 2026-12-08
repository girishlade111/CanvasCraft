import type {
  ProjectLifecycleStatus,
  ProjectMetadataRecord,
  SiteProject,
} from '@/lib/editor-types';
import { storage } from '@/lib/storage/idb';
import { generateProjectSchematicThumbnail } from './thumbnail';

export type ProjectSortField =
  | 'updatedAt_desc'
  | 'lastOpenedAt_desc'
  | 'createdAt_desc'
  | 'name_asc'
  | 'name_desc';

export type ProjectFilterStatus = 'active' | 'archived' | 'trashed' | 'favorites' | 'recent' | 'all';

export interface ProjectQueryOptions {
  search?: string;
  status?: ProjectFilterStatus;
  folderId?: string | null | 'all';
  publicationFilter?: 'all' | 'published' | 'draft';
  category?: string;
  sortBy?: ProjectSortField;
}

export function estimateProjectSizeBytes(project: SiteProject): number {
  try {
    return new Blob([JSON.stringify(project)]).size;
  } catch {
    try {
      return JSON.stringify(project).length;
    } catch {
      return 0;
    }
  }
}

export function buildProjectMetadata(
  project: SiteProject,
  existing?: Partial<ProjectMetadataRecord>
): ProjectMetadataRecord {
  const now = Date.now();
  return {
    id: project.id,
    name: project.name || 'Untitled Site',
    description: existing?.description ?? project.description ?? '',
    category: existing?.category ?? project.category ?? 'Website',
    tags: existing?.tags ?? project.tags ?? [],
    folderId: existing?.folderId !== undefined ? existing.folderId : null,
    favorite: existing?.favorite ?? false,
    status: existing?.status ?? 'active',
    createdAt: existing?.createdAt ?? project.updatedAt ?? now,
    updatedAt: project.updatedAt || existing?.updatedAt || now,
    lastOpenedAt: existing?.lastOpenedAt ?? project.updatedAt ?? now,
    archivedAt: existing?.archivedAt,
    deletedAt: existing?.deletedAt,
    originalFolderId: existing?.originalFolderId,
    pageCount: Array.isArray(project.pages) ? project.pages.length : 1,
    subdomain: project.subdomain || 'site',
    publishedAt: project.publishedAt,
    estimatedSizeBytes: estimateProjectSizeBytes(project),
    thumbnail: existing?.thumbnail ?? generateProjectSchematicThumbnail(project),
  };
}

/**
 * Ensures every site in storage has an up-to-date metadata record without
 * rewriting full site documents.
 */
export async function syncDashboardProjectMetadata(
  sites: SiteProject[],
  existingMetas: ProjectMetadataRecord[]
): Promise<ProjectMetadataRecord[]> {
  const metaMap = new Map(existingMetas.map((m) => [m.id, m]));
  const result: ProjectMetadataRecord[] = [];
  const toSave: ProjectMetadataRecord[] = [];

  for (const site of sites) {
    const prev = metaMap.get(site.id);
    if (!prev) {
      const created = buildProjectMetadata(site);
      toSave.push(created);
      result.push(created);
    } else {
      const needsSync =
        prev.name !== site.name ||
        prev.pageCount !== site.pages.length ||
        prev.subdomain !== site.subdomain ||
        prev.publishedAt !== site.publishedAt ||
        prev.updatedAt < site.updatedAt ||
        !prev.thumbnail;
      if (needsSync) {
        const updated: ProjectMetadataRecord = {
          ...prev,
          name: site.name,
          pageCount: site.pages.length,
          subdomain: site.subdomain,
          publishedAt: site.publishedAt,
          updatedAt: Math.max(prev.updatedAt, site.updatedAt || 0),
          estimatedSizeBytes: estimateProjectSizeBytes(site),
          thumbnail: prev.thumbnail && prev.updatedAt >= (site.updatedAt || 0)
            ? prev.thumbnail
            : generateProjectSchematicThumbnail(site),
        };
        toSave.push(updated);
        result.push(updated);
      } else {
        result.push(prev);
      }
    }
  }

  for (const rec of toSave) {
    await storage.saveProjectMeta(rec);
  }
  return result;
}

/**
 * Records that a project was opened in the editor without modifying the
 * SiteProject document or triggering document history.
 */
export async function recordProjectOpened(siteId: string, project?: SiteProject): Promise<void> {
  const existing = await storage.getProjectMeta(siteId);
  const now = Date.now();
  if (existing) {
    await storage.saveProjectMeta({
      ...existing,
      lastOpenedAt: now,
    });
  } else if (project) {
    await storage.saveProjectMeta(buildProjectMetadata(project, { lastOpenedAt: now }));
  }
}

export function queryProjectMetadata(
  items: readonly ProjectMetadataRecord[],
  opts: ProjectQueryOptions
): ProjectMetadataRecord[] {
  const statusFilter = opts.status ?? 'active';
  const search = (opts.search || '').trim().toLowerCase();
  const folderFilter = opts.folderId ?? 'all';
  const pubFilter = opts.publicationFilter ?? 'all';
  const catFilter = (opts.category || '').trim().toLowerCase();

  const filtered = items.filter((item) => {
    const st: ProjectLifecycleStatus = item.status || 'active';
    if (statusFilter === 'active' && st !== 'active') return false;
    if (statusFilter === 'archived' && st !== 'archived') return false;
    if (statusFilter === 'trashed' && st !== 'trashed') return false;
    if (statusFilter === 'favorites' && (!item.favorite || st !== 'active')) return false;
    if (statusFilter === 'recent' && (st !== 'active' || !item.lastOpenedAt)) return false;

    if (folderFilter !== 'all' && statusFilter !== 'trashed' && statusFilter !== 'archived') {
      if ((item.folderId ?? null) !== folderFilter) return false;
    }

    if (pubFilter === 'published' && !item.publishedAt) return false;
    if (pubFilter === 'draft' && Boolean(item.publishedAt)) return false;

    if (catFilter && catFilter !== 'all' && item.category.toLowerCase() !== catFilter) {
      return false;
    }

    if (search) {
      const haystack = `${item.name} ${item.description} ${item.category} ${(item.tags || []).join(' ')} ${item.subdomain}`.toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });

  const sortBy = opts.sortBy ?? (statusFilter === 'recent' ? 'lastOpenedAt_desc' : 'updatedAt_desc');
  return [...filtered].sort((a, b) => {
    switch (sortBy) {
      case 'name_asc': {
        const cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
        return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
      }
      case 'name_desc': {
        const cmp = b.name.localeCompare(a.name, undefined, { sensitivity: 'base' });
        return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
      }
      case 'createdAt_desc':
        return b.createdAt !== a.createdAt ? b.createdAt - a.createdAt : a.id.localeCompare(b.id);
      case 'lastOpenedAt_desc':
        return b.lastOpenedAt !== a.lastOpenedAt ? b.lastOpenedAt - a.lastOpenedAt : a.id.localeCompare(b.id);
      case 'updatedAt_desc':
      default:
        return b.updatedAt !== a.updatedAt ? b.updatedAt - a.updatedAt : a.id.localeCompare(b.id);
    }
  });
}
