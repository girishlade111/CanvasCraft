"use client";

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Database, Inbox, LayoutGrid, Pencil, Rocket, ShoppingBag, TrendingUp } from 'lucide-react';
import type { SiteProject } from '@/lib/editor-types';
import { migrateProject, starterProject } from '@/lib/editor-data';
import { storage } from '@/lib/storage/idb';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import SitesView from '@/components/dashboard/sites-view';
import CmsView from '@/components/dashboard/cms-view';
import CommerceView from '@/components/dashboard/commerce-view';
import InboxBookingView from '@/components/dashboard/inbox-booking-view';
import GrowthDevView from '@/components/dashboard/growth-dev-view';

type DashboardTab = 'sites' | 'cms' | 'commerce' | 'inbox' | 'growth';

const navTabs: { id: DashboardTab; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'sites', label: 'Sites & Templates', icon: LayoutGrid },
  { id: 'cms', label: 'CMS & Blog', icon: Database },
  { id: 'commerce', label: 'E-Commerce', icon: ShoppingBag },
  { id: 'inbox', label: 'Forms, Bookings & Members', icon: Inbox },
  { id: 'growth', label: 'Analytics, SEO, Workflows & API', icon: TrendingUp },
];

export default function DashboardPage() {
  const [sites, setSites] = useState<SiteProject[]>([]);
  const [activeSiteId, setActiveSiteId] = useState<string>('');
  const [tab, setTab] = useState<DashboardTab>('sites');
  const [loaded, setLoaded] = useState(false);

  const reloadSites = useCallback(async () => {
    let all = await storage.listSites();
    if (!all.length) {
      const legacy = storage.readLegacyProject();
      const first = legacy ? migrateProject(legacy) : starterProject();
      await storage.saveSite(first);
      all = [first];
    }
    all = all.map(migrateProject).sort((a, b) => b.updatedAt - a.updatedAt);
    setSites(all);
    const savedId = storage.getActiveSiteId();
    const valid = all.find((s) => s.id === savedId) || all[0];
    if (valid) {
      setActiveSiteId(valid.id);
      storage.setActiveSiteId(valid.id);
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    reloadSites();
  }, [reloadSites]);

  const activeSite = sites.find((s) => s.id === activeSiteId) ?? sites[0];

  const handleUpdateSite = async (next: SiteProject) => {
    const stamped = { ...next, updatedAt: Date.now() };
    await storage.saveSite(stamped);
    setSites((prev) => prev.map((s) => (s.id === stamped.id ? stamped : s)));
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
          {activeSite && (
            <span className="hidden rounded-md border border-line bg-raised px-2.5 py-1 text-[12px] text-subtle sm:inline">
              Active site: <strong className="text-ink">{activeSite.name}</strong>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {activeSite && (
            <>
              <Button size="sm" variant="outline" className="h-8 gap-1.5 text-[12px]" asChild>
                <Link href={`/staging/${activeSite.id}`} target="_blank">
                  <Rocket className="h-3.5 w-3.5" /> Test Staging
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

      <div className="mx-auto max-w-7xl px-4 py-6 lg:px-6">
        <nav className="mb-6 flex gap-1.5 overflow-auto border-b border-line pb-3">
          {navTabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-3.5 text-[13px] transition-colors ${
                tab === id
                  ? 'bg-ink font-medium text-white'
                  : 'border border-line bg-surface text-subtle hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </nav>

        {!loaded ? (
          <div className="rounded-xl border border-line bg-surface p-8 text-center text-[13px] text-subtle">
            Loading sites from IndexedDB...
          </div>
        ) : !activeSite ? null : (
          <>
            {tab === 'sites' && (
              <SitesView
                sites={sites}
                activeSiteId={activeSite.id}
                onSelectSite={(id) => {
                  setActiveSiteId(id);
                  storage.setActiveSiteId(id);
                }}
                onSitesChanged={reloadSites}
              />
            )}
            {tab === 'cms' && <CmsView site={activeSite} onUpdateSite={handleUpdateSite} />}
            {tab === 'commerce' && <CommerceView site={activeSite} onUpdateSite={handleUpdateSite} />}
            {tab === 'inbox' && <InboxBookingView site={activeSite} onUpdateSite={handleUpdateSite} />}
            {tab === 'growth' && <GrowthDevView site={activeSite} onUpdateSite={handleUpdateSite} />}
          </>
        )}
      </div>
    </div>
  );
}
