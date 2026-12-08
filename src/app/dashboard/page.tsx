"use client";

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Archive,
  ArrowLeft,
  Clock,
  Cloud,
  CloudDownload,
  CloudUpload,
  Database,
  Folder,
  HardDrive,
  Inbox,
  LayoutGrid,
  LayoutTemplate,
  Pencil,
  Plus,
  Rocket,
  ShoppingBag,
  Star,
  Trash2,
  TrendingUp,
  User,
} from 'lucide-react';
import type { CloudProjectMetadata } from '@/lib/cloud-types';
import { useOptionalAuth } from '@/features/auth/auth-provider';
import { isProjectVisibleForSession } from '@/features/cloud-sync/account-cache-scope';
import { CloudMigrationDialog } from '@/features/migration/cloud-migration-dialog';
import type {
  CustomSiteTemplate,
  ProjectFolder,
  ProjectMetadataRecord,
  SiteProject,
} from '@/lib/editor-types';
import { starterProject } from '@/lib/editor-data';
import { normalizeProject } from '@/lib/project-schema';
import { storage } from '@/lib/storage/idb';
import { useToast } from '@/hooks/use-toast';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import CmsView from '@/components/dashboard/cms-view';
import CommerceView from '@/components/dashboard/commerce-view';
import InboxBookingView from '@/components/dashboard/inbox-booking-view';
import GrowthDevView from '@/components/dashboard/growth-dev-view';
import {
  buildProjectMetadata,
  syncDashboardProjectMetadata,
} from '@/features/projects/metadata';
import {
  ProjectsWorkspace,
  type WorkspaceSectionView,
} from '@/features/dashboard/projects-workspace';
import { TemplateGalleryView } from '@/features/dashboard/template-gallery';
import { StorageMaintenancePanel } from '@/features/dashboard/storage-panel';
import { ProjectWizardModal } from '@/features/dashboard/project-wizard-modal';

type DashboardTab =
  | WorkspaceSectionView
  | 'templates'
  | 'storage'
  | 'cms'
  | 'commerce'
  | 'inbox'
  | 'growth';

const workspaceNav: { id: DashboardTab; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'all', label: 'All Projects', icon: LayoutGrid },
  { id: 'recent', label: 'Recent', icon: Clock },
  { id: 'favorites', label: 'Favorites', icon: Star },
  { id: 'folders', label: 'Folders', icon: Folder },
  { id: 'templates', label: 'Templates', icon: LayoutTemplate },
  { id: 'archived', label: 'Archived', icon: Archive },
  { id: 'trash', label: 'Trash', icon: Trash2 },
  { id: 'storage', label: 'Storage', icon: HardDrive },
];

const siteSuiteNav: { id: DashboardTab; label: string; icon: typeof Database }[] = [
  { id: 'cms', label: 'CMS & Blog', icon: Database },
  { id: 'commerce', label: 'E-Commerce', icon: ShoppingBag },
  { id: 'inbox', label: 'Forms & Bookings', icon: Inbox },
  { id: 'growth', label: 'SEO & Analytics', icon: TrendingUp },
];

export default function DashboardPage() {
  const { toast } = useToast();
  const auth = useOptionalAuth();
  const activeUid = auth?.user?.uid ?? null;
  const router = useRouter();
  const [sites, setSites] = useState<SiteProject[]>([]);
  const [metas, setMetas] = useState<ProjectMetadataRecord[]>([]);
  const [folders, setFolders] = useState<ProjectFolder[]>([]);
  const [customTemplates, setCustomTemplates] = useState<CustomSiteTemplate[]>([]);
  const [cloudProjects, setCloudProjects] = useState<CloudProjectMetadata[]>([]);
  const [migrateOpen, setMigrateOpen] = useState(false);
  const [activeSiteId, setActiveSiteId] = useState<string>('');
  const [tab, setTab] = useState<DashboardTab>('all');
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardFolderId, setWizardFolderId] = useState<string | null>(null);

  const reloadWorkspace = useCallback(async () => {
    try {
      setLoadError(null);
      const [rawList, existingMetas, rawFolders, rawCustomTpls] = await Promise.all([
        storage.listSites(),
        storage.listProjectMeta(),
        storage.listProjectFolders(),
        storage.listCustomTemplates(),
      ]);

      let all: SiteProject[] = [];
      if (!rawList.length) {
        const legacy = storage.readLegacyProject();
        const firstResult = legacy
          ? normalizeProject(legacy, starterProject())
          : { project: starterProject(), fatal: false };
        const first = firstResult.fatal ? starterProject() : firstResult.project;
        const firstMeta = buildProjectMetadata(first);
        const saveRes = await storage.saveSiteWithMeta(first, firstMeta);
        if (!saveRes.ok) {
          toast({
            variant: 'destructive',
            title: 'Storage error',
            description: saveRes.error || 'Could not save initial site.',
          });
        }
        all = [first];
      } else {
        for (const raw of rawList) {
          const res = normalizeProject(raw, starterProject(raw?.name || 'Site', raw?.id || 'site'));
          if (!res.fatal) {
            all.push(res.project);
          } else {
            console.warn('[CanvasCraft] Skipped invalid stored site in dashboard:', raw?.id, res.issues);
          }
        }
        all.sort((a, b) => b.updatedAt - a.updatedAt);
      }

      const syncedMetas = await syncDashboardProjectMetadata(all, existingMetas);
      const metaMap = new Map(syncedMetas.map((m) => [m.id, m]));
      const visibleSites = all.filter((s) => isProjectVisibleForSession(metaMap.get(s.id), activeUid));
      const visibleMetas = syncedMetas.filter((m) => isProjectVisibleForSession(m, activeUid));
      setSites(visibleSites);
      setMetas(visibleMetas);
      setFolders(rawFolders);
      setCustomTemplates(rawCustomTpls.sort((a, b) => b.updatedAt - a.updatedAt));

      const savedId = storage.getActiveSiteId();
      const valid = visibleSites.find((s) => s.id === savedId) || visibleSites[0];
      if (valid) {
        setActiveSiteId(valid.id);
        storage.setActiveSiteId(valid.id);
      }

      if (auth?.status === 'authenticated' && auth.envStatus.cloudConfigured) {
        const tok = await auth.getIdToken(false);
        if (tok) {
          const resp = await fetch('/api/projects?status=all', {
            headers: { Authorization: `Bearer ${tok}` },
            cache: 'no-store',
          }).catch(() => null);
          if (resp && resp.ok) {
            const data = (await resp.json()) as { items?: CloudProjectMetadata[] };
            setCloudProjects(data.items || []);
          }
        }
      } else {
        setCloudProjects([]);
      }
      setLoaded(true);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Failed to load workspace from IndexedDB.');
      setLoaded(true);
    }
  }, [toast, activeUid, auth]);

  useEffect(() => {
    void reloadWorkspace();
  }, [reloadWorkspace]);

  const activeSite = sites.find((s) => s.id === activeSiteId) ?? sites[0];

  const handleUpdateSite = async (next: SiteProject) => {
    const stamped = { ...next, updatedAt: Date.now() };
    const prevMeta = metas.find((m) => m.id === stamped.id);
    const nextMeta = buildProjectMetadata(stamped, prevMeta);
    const saveRes = await storage.saveSiteWithMeta(stamped, nextMeta);
    if (!saveRes.ok) {
      toast({
        variant: 'destructive',
        title: 'Save failed',
        description: saveRes.error || 'Could not save site changes.',
      });
      return;
    }
    setSites((prev) => prev.map((s) => (s.id === stamped.id ? stamped : s)));
    setMetas((prev) => prev.map((m) => (m.id === nextMeta.id ? nextMeta : m)));
  };

  const countBySection = (id: DashboardTab): number | null => {
    if (id === 'all') return metas.filter((m) => m.status === 'active').length;
    if (id === 'favorites') return metas.filter((m) => m.status === 'active' && m.favorite).length;
    if (id === 'archived') return metas.filter((m) => m.status === 'archived').length;
    if (id === 'trash') return metas.filter((m) => m.status === 'trashed').length;
    if (id === 'folders') return folders.length;
    if (id === 'templates') return customTemplates.length;
    return null;
  };

  return (
    <div className="min-h-dvh bg-ground text-ink">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-line bg-surface px-4 lg:px-6">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2 text-ink hover:opacity-80">
            <ArrowLeft className="h-4 w-4 text-subtle" />
            <Icons.logo className="h-5 w-5 text-brand" />
            <strong className="text-[15px] font-semibold">CanvasCraft Studio</strong>
          </Link>
          <span className="hidden rounded-md border border-line bg-raised px-2 py-0.5 text-[11px] text-subtle md:inline">
            {auth?.user && auth.envStatus.cloudConfigured
              ? `Cloud + Local (${auth.workspace?.name || auth.user.displayName})`
              : 'Local Browser Workspace (IndexedDB)'}
          </span>
          {activeSite && (
            <span className="hidden rounded-md border border-line bg-raised px-2.5 py-1 text-[12px] text-subtle lg:inline">
              Active: <strong className="text-ink">{activeSite.name}</strong>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {auth?.user ? (
            <Button size="sm" variant="outline" className="h-8 gap-1.5 text-[12px]" asChild>
              <Link href="/account">
                <User className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{auth.user.displayName}</span>
              </Link>
            </Button>
          ) : (
            <Button size="sm" variant="outline" className="h-8 gap-1.5 text-[12px]" asChild>
              <Link href="/login">
                <User className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign In</span>
              </Link>
            </Button>
          )}
          {activeSite && auth?.user && auth.envStatus.cloudConfigured && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setMigrateOpen(true)}
              className="hidden h-8 gap-1.5 text-[12px] md:inline-flex"
            >
              <CloudUpload className="h-3.5 w-3.5" /> Sync to Cloud
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setWizardFolderId(null);
              setWizardOpen(true);
            }}
            className="h-8 gap-1.5 text-[12px]"
          >
            <Plus className="h-3.5 w-3.5" /> New Website
          </Button>
          {activeSite && (
            <>
              <Button size="sm" variant="outline" className="hidden h-8 gap-1.5 text-[12px] sm:inline-flex" asChild>
                <Link href={`/staging/${activeSite.id}`} target="_blank">
                  <Rocket className="h-3.5 w-3.5" /> Preview Staging
                </Link>
              </Button>
              <Button size="sm" className="h-8 gap-1.5 bg-brand text-[12px] text-white" asChild>
                <Link href={`/editor?site=${activeSite.id}`}>
                  <Pencil className="h-3.5 w-3.5" /> Open Editor
                </Link>
              </Button>
            </>
          )}
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[220px_1fr] lg:px-6">
        <aside className="space-y-5">
          <nav aria-label="Workspace navigation" className="space-y-1">
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-subtle">
              Workspace
            </div>
            {workspaceNav.map(({ id, label, icon: Icon }) => {
              const badge = countBySection(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-[13px] transition-colors ${
                    tab === id
                      ? 'bg-ink font-medium text-white'
                      : 'text-subtle hover:bg-surface hover:text-ink'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-4 w-4" />
                    <span>{label}</span>
                  </span>
                  {badge !== null && (
                    <span className={`ui-mono text-[11px] ${tab === id ? 'text-white/80' : 'text-subtle'}`}>
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {activeSite && (
            <nav aria-label="Active site tools" className="space-y-1 border-t border-line pt-4">
              <div className="truncate px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-subtle">
                Site Suite: {activeSite.name}
              </div>
              {siteSuiteNav.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-[13px] transition-colors ${
                    tab === id
                      ? 'bg-ink font-medium text-white'
                      : 'text-subtle hover:bg-surface hover:text-ink'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          )}
        </aside>

        <main className="min-w-0">
          {!loaded ? (
            <div className="rounded-xl border border-line bg-surface p-10 text-center text-[13px] text-subtle">
              Loading workspace from IndexedDB...
            </div>
          ) : loadError ? (
            <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-6 text-[13px] text-red-900">
              <strong>Could not load workspace:</strong> {loadError}
            </div>
          ) : (
            <>
              {(tab === 'all' ||
                tab === 'recent' ||
                tab === 'favorites' ||
                tab === 'folders' ||
                tab === 'archived' ||
                tab === 'trash') && (
                <div className="space-y-6">
                  {cloudProjects.length > 0 && tab === 'all' && (
                    <section className="rounded-xl border border-line bg-surface p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                          <Cloud className="h-4 w-4 text-brand" />
                          <span>Cloud Workspace Projects ({cloudProjects.length})</span>
                        </div>
                        <span className="text-[11px] text-subtle">Synced across authorized devices</span>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {cloudProjects.map((cp) => (
                          <div
                            key={cp.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-line bg-raised px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-medium text-ink">{cp.name}</div>
                              <div className="text-[11px] text-subtle">
                                r{cp.currentRevision} ({cp.status})
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 shrink-0 gap-1 px-2 text-[11px]"
                              onClick={() => {
                                storage.setActiveSiteId(cp.id);
                                router.push(`/editor?site=${encodeURIComponent(cp.id)}`);
                              }}
                            >
                              <CloudDownload className="h-3 w-3" /> Open
                            </Button>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  <ProjectsWorkspace
                    metas={metas}
                    folders={folders}
                    customTemplates={customTemplates}
                    activeSiteId={activeSite?.id || ''}
                    section={tab}
                    onSelectSite={(id) => {
                      setActiveSiteId(id);
                      storage.setActiveSiteId(id);
                    }}
                    onReload={reloadWorkspace}
                    onOpenWizard={(fid) => {
                      setWizardFolderId(fid ?? null);
                      setWizardOpen(true);
                    }}
                  />
                </div>
              )}

              {tab === 'templates' && (
                <TemplateGalleryView
                  customTemplates={customTemplates}
                  onReload={reloadWorkspace}
                  onOpenEditor={(siteId) => {
                    setActiveSiteId(siteId);
                    storage.setActiveSiteId(siteId);
                    router.push(`/editor?site=${siteId}`);
                  }}
                />
              )}

              {tab === 'storage' && <StorageMaintenancePanel onDataChanged={reloadWorkspace} />}

              {activeSite && tab === 'cms' && <CmsView site={activeSite} onUpdateSite={handleUpdateSite} />}
              {activeSite && tab === 'commerce' && <CommerceView site={activeSite} onUpdateSite={handleUpdateSite} />}
              {activeSite && tab === 'inbox' && <InboxBookingView site={activeSite} onUpdateSite={handleUpdateSite} />}
              {activeSite && tab === 'growth' && <GrowthDevView site={activeSite} onUpdateSite={handleUpdateSite} />}
            </>
          )}
        </main>
      </div>

      <ProjectWizardModal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        folders={folders}
        customTemplates={customTemplates}
        initialFolderId={wizardFolderId}
        onCreated={async (siteId, openEditorAfter) => {
          setActiveSiteId(siteId);
          storage.setActiveSiteId(siteId);
          await reloadWorkspace();
          if (openEditorAfter) {
            router.push(`/editor?site=${siteId}`);
          }
        }}
      />

      {activeSite && (
        <CloudMigrationDialog
          open={migrateOpen}
          onOpenChange={setMigrateOpen}
          project={activeSite}
          onMigrated={() => void reloadWorkspace()}
        />
      )}
    </div>
  );
}
