"use client";

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  ArchiveRestore,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Folder,
  FolderPlus,
  Globe,
  LayoutGrid,
  List,
  MoreVertical,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import type {
  CustomSiteTemplate,
  ProjectFolder,
  ProjectMetadataRecord,
} from '@/lib/editor-types';
import { storage } from '@/lib/storage/idb';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  queryProjectMetadata,
  type ProjectFilterStatus,
  type ProjectSortField,
} from '@/features/projects/metadata';
import {
  createProjectFolder,
  deleteProjectFolderSafely,
  getFolderBreadcrumbs,
  moveProjectToFolder,
  renameProjectFolder,
} from '@/features/projects/folders';
import {
  duplicateProjectSafely,
  inspectPermanentDeletionImpact,
  moveProjectToTrash,
  permanentlyDeleteProject,
  renameProjectSafely,
  restoreProjectFromTrash,
  setProjectArchiveStatus,
  toggleFavoriteProject,
  type PermanentDeleteImpact,
} from '@/features/projects/lifecycle';
import { saveProjectAsCustomTemplate } from '@/features/templates/custom-templates';
import { exportPortableProjectPackage } from '@/features/portability/package-codec';

function formatRelativeTime(ts: number): string {
  if (!ts) return 'Unknown';
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString();
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export type WorkspaceSectionView = 'all' | 'recent' | 'favorites' | 'folders' | 'archived' | 'trash';

export function ProjectsWorkspace({
  metas,
  folders,
  activeSiteId,
  section,
  onSelectSite,
  onReload,
  onOpenWizard,
}: {
  metas: ProjectMetadataRecord[];
  folders: ProjectFolder[];
  customTemplates: CustomSiteTemplate[];
  activeSiteId: string;
  section: WorkspaceSectionView;
  onSelectSite: (id: string) => void;
  onReload: () => Promise<void>;
  onOpenWizard: (folderId?: string | null) => void;
}) {
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<ProjectSortField>('updatedAt_desc');
  const [pubFilter, setPubFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [selectedTrashIds, setSelectedTrashIds] = useState<Set<string>>(new Set());

  // Dialog states
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [renameTarget, setRenameTarget] = useState<{ kind: 'project' | 'folder'; id: string; name: string } | null>(null);
  const [moveTarget, setMoveTarget] = useState<{ projectId: string; name: string } | null>(null);
  const [folderDeleteModal, setFolderDeleteModal] = useState<{ folder: ProjectFolder; childCount: number } | null>(null);
  const [folderDestId, setFolderDestId] = useState<string | null>(null);
  const [permDeleteImpact, setPermDeleteImpact] = useState<PermanentDeleteImpact | null>(null);
  const [saveTplModal, setSaveTplModal] = useState<{ siteId: string; name: string; desc: string; cat: string } | null>(null);

  const statusFilter: ProjectFilterStatus =
    section === 'archived'
      ? 'archived'
      : section === 'trash'
        ? 'trashed'
        : section === 'favorites'
          ? 'favorites'
          : section === 'recent'
            ? 'recent'
            : 'active';

  const visibleProjects = useMemo(
    () =>
      queryProjectMetadata(metas, {
        search,
        status: statusFilter,
        folderId: section === 'folders' ? currentFolderId : 'all',
        publicationFilter: pubFilter,
        sortBy: section === 'recent' && sortBy === 'updatedAt_desc' ? 'lastOpenedAt_desc' : sortBy,
      }),
    [currentFolderId, metas, pubFilter, search, section, sortBy, statusFilter]
  );

  const childFolders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return folders
      .filter((f) => f.parentId === currentFolderId && (!q || f.name.toLowerCase().includes(q)))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }, [currentFolderId, folders, search]);

  const breadcrumbs = useMemo(() => getFolderBreadcrumbs(folders, currentFolderId), [currentFolderId, folders]);

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    const res = await createProjectFolder(newFolderName, currentFolderId, folders);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Could not create folder', description: res.error });
      return;
    }
    setNewFolderName('');
    setCreatingFolder(false);
    await onReload();
    toast({ title: 'Folder created', description: res.data?.name });
  };

  const handleRenameSubmit = async () => {
    if (!renameTarget) return;
    if (renameTarget.kind === 'project') {
      const res = await renameProjectSafely(renameTarget.id, renameTarget.name);
      if (!res.ok) {
        toast({ variant: 'destructive', title: 'Rename failed', description: res.error });
        return;
      }
    } else {
      const res = await renameProjectFolder(renameTarget.id, renameTarget.name, folders);
      if (!res.ok) {
        toast({ variant: 'destructive', title: 'Rename failed', description: res.error });
        return;
      }
    }
    setRenameTarget(null);
    await onReload();
  };

  const handleDuplicate = async (siteId: string) => {
    const res = await duplicateProjectSafely(siteId);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Duplication failed', description: res.error });
      return;
    }
    await onReload();
    toast({ title: 'Project duplicated', description: res.data?.project.name });
  };

  const handleToggleFav = async (siteId: string) => {
    const res = await toggleFavoriteProject(siteId);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Update failed', description: res.error });
      return;
    }
    await onReload();
  };

  const handleArchive = async (siteId: string, archive: boolean) => {
    const res = await setProjectArchiveStatus(siteId, archive);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Archive failed', description: res.error });
      return;
    }
    await onReload();
    toast({ title: archive ? 'Moved to Archive' : 'Restored from Archive' });
  };

  const handleMoveToTrash = async (siteId: string) => {
    const res = await moveProjectToTrash(siteId);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Move to trash failed', description: res.error });
      return;
    }
    await onReload();
    toast({ title: 'Moved to Trash', description: 'Project can be restored from Trash.' });
  };

  const handleRestore = async (siteId: string) => {
    const res = await restoreProjectFromTrash(siteId);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Restore failed', description: res.error });
      return;
    }
    setSelectedTrashIds((prev) => {
      const next = new Set(prev);
      next.delete(siteId);
      return next;
    });
    await onReload();
    toast({ title: 'Project restored' });
  };

  const handleRestoreSelected = async () => {
    for (const id of Array.from(selectedTrashIds)) {
      await restoreProjectFromTrash(id);
    }
    setSelectedTrashIds(new Set());
    await onReload();
    toast({ title: 'Selected projects restored' });
  };

  const openPermanentDelete = async (siteId: string) => {
    const impact = await inspectPermanentDeletionImpact(siteId);
    if (!impact) {
      toast({ variant: 'destructive', title: 'Project not found' });
      return;
    }
    setPermDeleteImpact(impact);
  };

  const confirmPermanentDelete = async () => {
    if (!permDeleteImpact) return;
    const res = await permanentlyDeleteProject(permDeleteImpact.siteId);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Permanent deletion failed', description: res.error });
      return;
    }
    setPermDeleteImpact(null);
    await onReload();
    toast({ title: 'Project permanently deleted', description: 'All site-scoped records removed.' });
  };

  const handleExportPackage = async (siteId: string) => {
    const site = await storage.getSite(siteId);
    if (!site) {
      toast({ variant: 'destructive', title: 'Could not load site for export' });
      return;
    }
    const res = await exportPortableProjectPackage(site, { mode: 'backup' });
    if (!res.ok || !res.blob) {
      toast({ variant: 'destructive', title: 'Export failed', description: res.error });
      return;
    }
    const url = URL.createObjectURL(res.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = res.fileName || 'project.canvascraft.zip';
    a.click();
    URL.revokeObjectURL(url);
    toast({
      title: 'Portable package ready',
      description: `${res.manifest?.includedAssets.length || 0} asset(s) and ${res.manifest?.includedVersionIds.length || 0} version(s) packaged.`,
    });
  };

  const handleSaveAsTemplate = async () => {
    if (!saveTplModal) return;
    const site = await storage.getSite(saveTplModal.siteId);
    if (!site) return;
    const res = await saveProjectAsCustomTemplate(site, {
      name: saveTplModal.name,
      description: saveTplModal.desc,
      category: saveTplModal.cat,
    });
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Could not save template', description: res.error });
      return;
    }
    setSaveTplModal(null);
    await onReload();
    toast({ title: 'Saved as custom template', description: res.data?.name });
  };

  const requestDeleteFolder = (folder: ProjectFolder) => {
    const childFolderCount = folders.filter((f) => f.parentId === folder.id).length;
    const childProjectCount = metas.filter((m) => m.folderId === folder.id).length;
    const total = childFolderCount + childProjectCount;
    if (total === 0) {
      void deleteProjectFolderSafely(folder.id, 'move-to-parent').then(async (res) => {
        if (!res.ok) toast({ variant: 'destructive', title: 'Delete failed', description: res.error });
        else await onReload();
      });
      return;
    }
    setFolderDestId(folder.parentId);
    setFolderDeleteModal({ folder, childCount: total });
  };

  const sortLabels: Record<ProjectSortField, string> = {
    updatedAt_desc: 'Recently Modified',
    lastOpenedAt_desc: 'Recently Opened',
    createdAt_desc: 'Date Created',
    name_asc: 'Name (A-Z)',
    name_desc: 'Name (Z-A)',
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-subtle" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects, categories, tags..."
              className="h-8 w-64 rounded-lg border border-line bg-surface pl-8 pr-3 text-[12px] outline-none focus:border-brand"
            />
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline" className="h-8 gap-1.5 text-[12px]">
                Sort: {sortLabels[sortBy]}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {(Object.keys(sortLabels) as ProjectSortField[]).map((k) => (
                <DropdownMenuItem key={k} onSelect={() => setSortBy(k)}>
                  {sortLabels[k]}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="flex items-center rounded-lg border border-line bg-surface p-0.5">
            {(['all', 'published', 'draft'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setPubFilter(f)}
                className={`h-7 rounded-md px-2.5 text-[11px] capitalize ${
                  pubFilter === f ? 'bg-soft font-medium text-brand' : 'text-subtle hover:text-ink'
                }`}
              >
                {f === 'published' ? 'Local Snapshot' : f}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {section === 'trash' && selectedTrashIds.size > 0 && (
            <Button size="sm" variant="outline" onClick={() => void handleRestoreSelected()} className="h-8 gap-1.5 text-[12px]">
              <RotateCcw className="h-3.5 w-3.5" /> Restore Selected ({selectedTrashIds.size})
            </Button>
          )}
          {section === 'folders' && (
            <Button size="sm" variant="outline" onClick={() => setCreatingFolder((v) => !v)} className="h-8 gap-1.5 text-[12px]">
              <FolderPlus className="h-3.5 w-3.5" /> New Folder
            </Button>
          )}
          <div className="flex items-center rounded-lg border border-line bg-surface p-0.5">
            <button
              type="button"
              aria-label="Grid view"
              onClick={() => setViewMode('grid')}
              className={`flex h-7 w-7 items-center justify-center rounded ${viewMode === 'grid' ? 'bg-soft text-brand' : 'text-subtle'}`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="List view"
              onClick={() => setViewMode('list')}
              className={`flex h-7 w-7 items-center justify-center rounded ${viewMode === 'list' ? 'bg-soft text-brand' : 'text-subtle'}`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
          <Button size="sm" onClick={() => onOpenWizard(section === 'folders' ? currentFolderId : null)} className="h-8 gap-1.5 bg-brand text-[12px] text-white">
            <Plus className="h-3.5 w-3.5" /> New Project
          </Button>
        </div>
      </div>

      {/* Folder Breadcrumbs & Inline Folder Creator */}
      {section === 'folders' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-line bg-surface px-3 py-2 text-[12px]">
            <button
              type="button"
              onClick={() => setCurrentFolderId(null)}
              className={`rounded px-2 py-0.5 ${currentFolderId === null ? 'bg-soft font-medium text-brand' : 'text-subtle hover:text-ink'}`}
            >
              Root Workspace
            </button>
            {breadcrumbs.map((bc) => (
              <span key={bc.id} className="inline-flex items-center gap-1">
                <ChevronRight className="h-3.5 w-3.5 text-subtle" />
                <button
                  type="button"
                  onClick={() => setCurrentFolderId(bc.id)}
                  className={`rounded px-2 py-0.5 ${currentFolderId === bc.id ? 'bg-soft font-medium text-brand' : 'text-subtle hover:text-ink'}`}
                >
                  {bc.name}
                </button>
              </span>
            ))}
          </div>

          {creatingFolder && (
            <div className="flex items-center gap-2 rounded-xl border border-line bg-surface p-3">
              <input
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name (e.g. Client Sites)"
                className="h-8 flex-1 rounded-md border border-line bg-raised px-2.5 text-[12px] outline-none focus:border-brand"
              />
              <Button size="sm" onClick={() => void handleCreateFolder()} className="h-8 bg-brand text-[12px] text-white">
                Create Folder
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setCreatingFolder(false)} className="h-8 text-[12px]">
                Cancel
              </Button>
            </div>
          )}

          {childFolders.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {childFolders.map((fld) => {
                const count = metas.filter((m) => m.folderId === fld.id && m.status === 'active').length;
                return (
                  <div key={fld.id} className="flex items-center justify-between rounded-xl border border-line bg-surface p-3 hover:border-control">
                    <button
                      type="button"
                      onClick={() => setCurrentFolderId(fld.id)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <Folder className="h-4 w-4 shrink-0 text-brand" />
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-medium text-ink">{fld.name}</div>
                        <div className="text-[11px] text-subtle">{count} project{count === 1 ? '' : 's'}</div>
                      </div>
                    </button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button type="button" aria-label={`Folder actions for ${fld.name}`} className="flex h-7 w-7 items-center justify-center rounded text-subtle hover:bg-raised hover:text-ink">
                          <MoreVertical className="h-3.5 w-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setRenameTarget({ kind: 'folder', id: fld.id, name: fld.name })}>
                          <Edit3 className="mr-2 h-3.5 w-3.5" /> Rename Folder
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => requestDeleteFolder(fld)}>
                          <Trash2 className="mr-2 h-3.5 w-3.5 text-red-600" /> Delete Folder
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Projects List or Grid */}
      {visibleProjects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-surface p-10 text-center">
          <p className="text-[13px] font-medium text-ink">
            {section === 'trash'
              ? 'Trash is empty.'
              : section === 'archived'
                ? 'No archived projects.'
                : section === 'favorites'
                  ? 'No favorite projects yet. Star any project card to pin it here.'
                  : 'No projects match the current filter.'}
          </p>
          {section === 'all' && (
            <Button size="sm" onClick={() => onOpenWizard(null)} className="mt-3 h-8 gap-1.5 bg-brand text-[12px] text-white">
              <Plus className="h-3.5 w-3.5" /> Create Website Project
            </Button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleProjects.map((meta) => {
            const isSelected = meta.id === activeSiteId;
            const folderObj = meta.folderId ? folders.find((f) => f.id === meta.folderId) : null;
            return (
              <div
                key={meta.id}
                onClick={() => onSelectSite(meta.id)}
                className={`group flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-surface transition-colors ${
                  isSelected ? 'border-brand ring-1 ring-brand' : 'border-line hover:border-control'
                }`}
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-rule bg-raised">
                  {meta.thumbnail?.dataUrl ? (
                    <img
                      src={meta.thumbnail.dataUrl}
                      alt={`${meta.name} layout schematic`}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[11px] text-subtle">
                      Layout Schematic
                    </div>
                  )}
                  <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
                    <span className="rounded-md bg-surface/90 px-2 py-0.5 text-[10px] font-medium text-ink backdrop-blur">
                      {meta.category || 'Website'}
                    </span>
                    {folderObj && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-surface/90 px-2 py-0.5 text-[10px] text-subtle backdrop-blur">
                        <Folder className="h-2.5 w-2.5" /> {folderObj.name}
                      </span>
                    )}
                  </div>
                  <div className="absolute right-2.5 top-2.5 flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    {section === 'trash' ? (
                      <input
                        type="checkbox"
                        aria-label={`Select ${meta.name}`}
                        checked={selectedTrashIds.has(meta.id)}
                        onChange={() =>
                          setSelectedTrashIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(meta.id)) next.delete(meta.id);
                            else next.add(meta.id);
                            return next;
                          })
                        }
                        className="h-4 w-4 accent-brand"
                      />
                    ) : (
                      <button
                        type="button"
                        aria-label={meta.favorite ? `Unfavorite ${meta.name}` : `Favorite ${meta.name}`}
                        onClick={() => void handleToggleFav(meta.id)}
                        className="flex h-7 w-7 items-center justify-center rounded-md bg-surface/90 text-subtle hover:text-amber-500"
                      >
                        <Star className={`h-3.5 w-3.5 ${meta.favorite ? 'fill-amber-400 text-amber-500' : ''}`} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="truncate text-[15px] font-semibold text-ink">{meta.name}</h3>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          meta.status === 'trashed'
                            ? 'bg-red-50 text-red-700'
                            : meta.status === 'archived'
                              ? 'bg-amber-50 text-amber-800'
                              : meta.publishedAt
                                ? 'bg-soft text-brand'
                                : 'bg-raised text-subtle'
                        }`}
                      >
                        {meta.status === 'trashed'
                          ? 'In Trash'
                          : meta.status === 'archived'
                            ? 'Archived'
                            : meta.publishedAt
                              ? 'Local Snapshot'
                              : 'Local Draft'}
                      </span>
                    </div>
                    <p className="mt-1 ui-mono truncate text-[11px] text-subtle">
                      /{meta.subdomain} | {meta.pageCount} pages | {formatBytes(meta.estimatedSizeBytes)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-subtle">
                      Updated {formatRelativeTime(meta.updatedAt)}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    {section === 'trash' ? (
                      <>
                        <Button size="sm" variant="outline" onClick={() => void handleRestore(meta.id)} className="h-7 flex-1 gap-1 text-[11px]">
                          <RotateCcw className="h-3 w-3" /> Restore
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => void openPermanentDelete(meta.id)} className="h-7 gap-1 px-2.5 text-[11px]">
                          <Trash2 className="h-3 w-3" /> Delete Permanently
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button size="sm" className="h-7 gap-1 bg-brand px-2.5 text-[11px] text-white" asChild>
                          <Link href={`/editor?site=${meta.id}`}>
                            <Pencil className="h-3 w-3" /> Edit
                          </Link>
                        </Button>
                        <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-[11px]" asChild>
                          <Link href={`/staging/${meta.id}`} target="_blank">
                            <Play className="h-3 w-3" /> Preview
                          </Link>
                        </Button>
                        {meta.publishedAt && (
                          <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-[11px]" asChild>
                            <Link href={`/site/${meta.id}`} target="_blank">
                              <Globe className="h-3 w-3" /> Live <ExternalLink className="h-2.5 w-2.5" />
                            </Link>
                          </Button>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              aria-label={`Project menu for ${meta.name}`}
                              className="ml-auto flex h-7 w-7 items-center justify-center rounded border border-line text-subtle hover:text-ink"
                            >
                              <MoreVertical className="h-3.5 w-3.5" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setRenameTarget({ kind: 'project', id: meta.id, name: meta.name })}>
                              <Edit3 className="mr-2 h-3.5 w-3.5" /> Rename
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => void handleDuplicate(meta.id)}>
                              <Copy className="mr-2 h-3.5 w-3.5" /> Duplicate Project
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => setMoveTarget({ projectId: meta.id, name: meta.name })}>
                              <Folder className="mr-2 h-3.5 w-3.5" /> Move to Folder
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => void handleToggleFav(meta.id)}>
                              <Star className="mr-2 h-3.5 w-3.5" /> {meta.favorite ? 'Remove Favorite' : 'Add to Favorites'}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onSelect={() =>
                                setSaveTplModal({
                                  siteId: meta.id,
                                  name: `${meta.name} Template`,
                                  desc: meta.description || '',
                                  cat: meta.category || 'Custom',
                                })
                              }
                            >
                              <Plus className="mr-2 h-3.5 w-3.5" /> Save as Template
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => void handleExportPackage(meta.id)}>
                              <Download className="mr-2 h-3.5 w-3.5" /> Export Portable Backup (.zip)
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => void handleArchive(meta.id, meta.status !== 'archived')}>
                              {meta.status === 'archived' ? (
                                <>
                                  <ArchiveRestore className="mr-2 h-3.5 w-3.5" /> Unarchive
                                </>
                              ) : (
                                <>
                                  <Archive className="mr-2 h-3.5 w-3.5" /> Archive
                                </>
                              )}
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => void handleMoveToTrash(meta.id)}>
                              <Trash2 className="mr-2 h-3.5 w-3.5 text-red-600" /> Move to Trash
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-[12px]">
            <thead className="border-b border-rule bg-raised/60 text-[11px] text-subtle">
              <tr>
                <th className="px-4 py-2.5 font-medium">Project</th>
                <th className="px-3 py-2.5 font-medium">Category</th>
                <th className="px-3 py-2.5 font-medium">Pages</th>
                <th className="px-3 py-2.5 font-medium">Size</th>
                <th className="px-3 py-2.5 font-medium">Updated</th>
                <th className="px-4 py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {visibleProjects.map((meta) => (
                <tr key={meta.id} onClick={() => onSelectSite(meta.id)} className="cursor-pointer hover:bg-raised/40">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleToggleFav(meta.id);
                        }}
                        aria-label={`Toggle favorite ${meta.name}`}
                        className="text-subtle hover:text-amber-500"
                      >
                        <Star className={`h-3.5 w-3.5 ${meta.favorite ? 'fill-amber-400 text-amber-500' : ''}`} />
                      </button>
                      <span className="font-medium text-ink">{meta.name}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-subtle">{meta.category}</td>
                  <td className="px-3 py-2.5 ui-mono text-subtle">{meta.pageCount}</td>
                  <td className="px-3 py-2.5 ui-mono text-subtle">{formatBytes(meta.estimatedSizeBytes)}</td>
                  <td className="px-3 py-2.5 text-subtle">{formatRelativeTime(meta.updatedAt)}</td>
                  <td className="px-4 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1.5">
                      {section === 'trash' ? (
                        <>
                          <Button size="sm" variant="outline" onClick={() => void handleRestore(meta.id)} className="h-7 text-[11px]">
                            Restore
                          </Button>
                          <Button size="sm" variant="destructive" onClick={() => void openPermanentDelete(meta.id)} className="h-7 text-[11px]">
                            Delete
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button size="sm" className="h-7 bg-brand text-[11px] text-white" asChild>
                            <Link href={`/editor?site=${meta.id}`}>Edit</Link>
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => void handleDuplicate(meta.id)} className="h-7 text-[11px]">
                            Duplicate
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => void handleMoveToTrash(meta.id)} className="h-7 text-[11px]">
                            Trash
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5 shadow-xl">
            <h3 className="text-[14px] font-semibold text-ink">
              Rename {renameTarget.kind === 'project' ? 'Project' : 'Folder'}
            </h3>
            <input
              value={renameTarget.name}
              onChange={(e) => setRenameTarget({ ...renameTarget, name: e.target.value })}
              className="mt-3 h-9 w-full rounded-lg border border-line bg-raised px-3 text-[13px] outline-none focus:border-brand"
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRenameTarget(null)} className="h-8 text-[12px]">Cancel</Button>
              <Button onClick={() => void handleRenameSubmit()} className="h-8 bg-brand text-[12px] text-white">Save</Button>
            </div>
          </div>
        </div>
      )}

      {/* Move Project to Folder Modal */}
      {moveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5 shadow-xl">
            <h3 className="text-[14px] font-semibold text-ink">Move &quot;{moveTarget.name}&quot;</h3>
            <div className="mt-3 max-h-56 space-y-1 overflow-auto">
              <button
                type="button"
                onClick={async () => {
                  await moveProjectToFolder(moveTarget.projectId, null, folders);
                  setMoveTarget(null);
                  await onReload();
                }}
                className="flex w-full items-center gap-2 rounded-lg border border-line px-3 py-2 text-left text-[12px] hover:bg-raised"
              >
                <Folder className="h-3.5 w-3.5 text-subtle" /> Root Workspace
              </button>
              {folders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={async () => {
                    await moveProjectToFolder(moveTarget.projectId, f.id, folders);
                    setMoveTarget(null);
                    await onReload();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg border border-line px-3 py-2 text-left text-[12px] hover:bg-raised"
                >
                  <Folder className="h-3.5 w-3.5 text-brand" /> {f.name}
                </button>
              ))}
            </div>
            <div className="mt-4 flex justify-end">
              <Button variant="outline" onClick={() => setMoveTarget(null)} className="h-8 text-[12px]">Cancel</Button>
            </div>
          </div>
        </div>
      )}

      {/* Non-Empty Folder Safe Deletion Modal */}
      {folderDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-xl">
            <h3 className="text-[15px] font-semibold text-ink">Delete Folder &quot;{folderDeleteModal.folder.name}&quot;?</h3>
            <p className="mt-2 text-[12px] text-subtle">
              This folder contains {folderDeleteModal.childCount} item(s). Contained projects and subfolders are never silently deleted. Choose where to move them:
            </p>
            <div className="mt-3 space-y-1.5">
              <Button
                variant="outline"
                onClick={async () => {
                  const res = await deleteProjectFolderSafely(folderDeleteModal.folder.id, 'move-to-parent');
                  setFolderDeleteModal(null);
                  if (!res.ok) toast({ variant: 'destructive', title: 'Delete failed', description: res.error });
                  else await onReload();
                }}
                className="h-8 w-full justify-start text-[12px]"
              >
                Move contents to {folderDeleteModal.folder.parentId ? 'parent folder' : 'Root Workspace'} and delete folder
              </Button>
              {folders.filter((f) => f.id !== folderDeleteModal.folder.id).length > 0 && (
                <div className="space-y-1.5 rounded-lg border border-line p-2.5">
                  <div className="text-[11px] font-medium text-ink">Or move contents to another folder:</div>
                  <div className="flex flex-wrap gap-1">
                    {folders
                      .filter((f) => f.id !== folderDeleteModal.folder.id)
                      .map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setFolderDestId(f.id)}
                          className={`rounded border px-2 py-1 text-[11px] ${
                            folderDestId === f.id ? 'border-brand bg-soft text-brand' : 'border-line text-subtle'
                          }`}
                        >
                          {f.name}
                        </button>
                      ))}
                  </div>
                  <Button
                    size="sm"
                    onClick={async () => {
                      const res = await deleteProjectFolderSafely(folderDeleteModal.folder.id, 'move-to-folder', folderDestId);
                      setFolderDeleteModal(null);
                      if (!res.ok) toast({ variant: 'destructive', title: 'Delete failed', description: res.error });
                      else await onReload();
                    }}
                    className="h-7 bg-brand text-[11px] text-white"
                  >
                    Move to Selected & Delete Folder
                  </Button>
                </div>
              )}
            </div>
            <div className="mt-4 flex justify-end">
              <Button variant="ghost" onClick={() => setFolderDeleteModal(null)} className="h-8 text-[12px]">Cancel</Button>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Deletion Confirmation Modal */}
      {permDeleteImpact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-xl">
            <h3 className="text-[15px] font-semibold text-ink">Permanently Delete &quot;{permDeleteImpact.name}&quot;?</h3>
            <p className="mt-1.5 text-[12px] text-red-700">
              This action is irreversible. All project data and site-scoped records below will be permanently removed from IndexedDB. Shared Media Library assets referenced elsewhere are preserved.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl border border-rule bg-raised/50 p-3 text-[11px]">
              <div>Pages: <strong>{permDeleteImpact.pageCount}</strong></div>
              <div>Saved Versions: <strong>{permDeleteImpact.versionCount}</strong></div>
              <div>Submissions: <strong>{permDeleteImpact.submissionCount}</strong></div>
              <div>Orders: <strong>{permDeleteImpact.orderCount}</strong></div>
              <div>Bookings: <strong>{permDeleteImpact.bookingCount}</strong></div>
              <div>Members: <strong>{permDeleteImpact.memberCount}</strong></div>
              <div>Subscribers: <strong>{permDeleteImpact.subscriberCount}</strong></div>
              <div>Size: <strong>{formatBytes(permDeleteImpact.estimatedSiteBytes)}</strong></div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPermDeleteImpact(null)} className="h-8 text-[12px]">Cancel</Button>
              <Button variant="destructive" onClick={() => void confirmPermanentDelete()} className="h-8 text-[12px]">
                Permanently Delete
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Save as Custom Template Modal */}
      {saveTplModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-xl">
            <h3 className="text-[15px] font-semibold text-ink">Save Project as Custom Template</h3>
            <p className="mt-1 text-[11px] text-subtle">
              Creates an independent template snapshot without private business records, credentials, or workflow logs.
            </p>
            <div className="mt-3 space-y-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] text-subtle">Template Name</span>
                <input
                  value={saveTplModal.name}
                  onChange={(e) => setSaveTplModal({ ...saveTplModal, name: e.target.value })}
                  className="h-8 w-full rounded-md border border-line bg-raised px-2.5 text-[12px]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-subtle">Category</span>
                <input
                  value={saveTplModal.cat}
                  onChange={(e) => setSaveTplModal({ ...saveTplModal, cat: e.target.value })}
                  className="h-8 w-full rounded-md border border-line bg-raised px-2.5 text-[12px]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-subtle">Description</span>
                <textarea
                  rows={2}
                  value={saveTplModal.desc}
                  onChange={(e) => setSaveTplModal({ ...saveTplModal, desc: e.target.value })}
                  className="w-full rounded-md border border-line bg-raised px-2.5 py-1.5 text-[12px]"
                />
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setSaveTplModal(null)} className="h-8 text-[12px]">Cancel</Button>
              <Button onClick={() => void handleSaveAsTemplate()} className="h-8 bg-brand text-[12px] text-white">Save Template</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
