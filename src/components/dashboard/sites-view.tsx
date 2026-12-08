"use client";

import { useState } from 'react';
import Link from 'next/link';
import { Copy, ExternalLink, Globe, Pencil, Play, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { SiteProject } from '@/lib/editor-types';
import { starterProject, templatesLibrary, uid } from '@/lib/editor-data';
import { runLocalAiCopilot } from '@/lib/ai-architect';
import { storage } from '@/lib/storage/idb';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';

export default function SitesView({
  sites,
  activeSiteId,
  onSelectSite,
  onSitesChanged,
}: {
  sites: SiteProject[];
  activeSiteId: string;
  onSelectSite: (id: string) => void;
  onSitesChanged: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [newName, setNewName] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');
  const [tplCategory, setTplCategory] = useState<string>('All');

  const createBlank = async () => {
    const project = starterProject(newName.trim() || `Site ${sites.length + 1}`);
    const res = await storage.saveSite(project);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Could not create site', description: res.error || 'Storage write failed.' });
      return;
    }
    storage.setActiveSiteId(project.id);
    onSelectSite(project.id);
    setNewName('');
    await onSitesChanged();
  };

  const createFromTemplate = async (tplId: string) => {
    const tpl = templatesLibrary.find((t) => t.id === tplId);
    if (!tpl) return;
    const project = tpl.build();
    project.id = uid('site');
    const res = await storage.saveSite(project);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Could not create site', description: res.error || 'Storage write failed.' });
      return;
    }
    storage.setActiveSiteId(project.id);
    onSelectSite(project.id);
    await onSitesChanged();
  };

  const createWithAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    const base = starterProject('AI Site');
    const result = runLocalAiCopilot(base, `build a website for ${aiPrompt}`);
    const res = await storage.saveSite(result.project);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Could not save generated site', description: res.error || 'Storage write failed.' });
      return;
    }
    storage.setActiveSiteId(result.project.id);
    onSelectSite(result.project.id);
    setAiPrompt('');
    await onSitesChanged();
  };

  const duplicate = async (site: SiteProject) => {
    const copy: SiteProject = {
      ...structuredClone(site),
      id: uid('site'),
      name: `${site.name} Copy`,
      subdomain: `${site.subdomain}-copy`,
      publishedAt: undefined,
      publishedSnapshot: undefined,
      updatedAt: Date.now(),
    };
    const res = await storage.saveSite(copy);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Duplicate failed', description: res.error || 'Storage write failed.' });
      return;
    }
    await onSitesChanged();
  };

  const remove = async (id: string) => {
    if (sites.length <= 1) return;
    const res = await storage.deleteSite(id);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Delete failed', description: res.error || 'Could not remove site.' });
      return;
    }
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        const ch = new BroadcastChannel(`canvascraft-collab:${id}`);
        ch.postMessage({ type: 'project_deleted', clientId: 'dashboard', projectId: id });
        ch.close();
      } catch {
        /* Ignore broadcast cleanup errors */
      }
    }
    await onSitesChanged();
  };

  const filtered = sites.filter((s) => !search.trim() || s.name.toLowerCase().includes(search.toLowerCase()));
  const cats = ['All', 'Business', 'SaaS', 'E-Commerce', 'Portfolio', 'Booking', 'Restaurant'];
  const visibleTemplates = templatesLibrary.filter((t) => tplCategory === 'All' || t.category === tplCategory);

  return (
    <div className="space-y-8">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-4">
          <h2 className="text-[15px] font-medium text-ink">Create New Site</h2>
          <p className="mt-1 text-[12px] text-subtle">Start with a structured starter project stored locally in IndexedDB.</p>
          <div className="mt-3 flex gap-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Site name (e.g. Pune Craft Cafe)"
              className="h-9 min-w-0 flex-1 rounded-md border border-line bg-raised px-3 text-[13px] outline-none focus:border-brand"
            />
            <Button onClick={createBlank} className="h-9 gap-1.5 bg-brand text-[13px] text-white">
              <Plus className="h-4 w-4" /> Create
            </Button>
          </div>
        </div>

        <form onSubmit={createWithAi} className="rounded-xl border border-line bg-surface p-4">
          <h2 className="flex items-center gap-1.5 text-[15px] font-medium text-ink">
            <Sparkles className="h-4 w-4 text-brand" /> Local AI Site Builder
            <span className="ml-1 rounded bg-soft px-1.5 py-0.5 text-[10px] font-medium text-brand">Local AI</span>
          </h2>
          <p className="mt-1 text-[12px] text-subtle">Uses deterministic local rules to assemble a multi-page starter site, palette, and SVG mark (no cloud LLM call).</p>
          <div className="mt-3 flex gap-2">
            <input
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="e.g. Modern Dental Clinic in Pune"
              className="h-9 min-w-0 flex-1 rounded-md border border-line bg-raised px-3 text-[13px] outline-none focus:border-brand"
            />
            <Button type="submit" variant="outline" className="h-9 gap-1.5 text-[13px]">
              Generate
            </Button>
          </div>
        </form>
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-medium text-ink">Your Websites ({sites.length})</h2>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter websites..."
            className="h-8 w-56 rounded-md border border-line bg-surface px-3 text-[12px] outline-none focus:border-brand"
          />
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((site) => {
            const isSelected = site.id === activeSiteId;
            return (
              <div
                key={site.id}
                onClick={() => onSelectSite(site.id)}
                className={`cursor-pointer rounded-xl border bg-surface p-4 transition-colors ${
                  isSelected ? 'border-brand ring-1 ring-brand' : 'border-line hover:border-control'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: site.theme.primary }} />
                      <h3 className="truncate text-[15px] font-medium text-ink">{site.name}</h3>
                    </div>
                    <p className="mt-1 ui-mono truncate text-[11px] text-subtle">
                      /{site.subdomain} (local) | {site.pages.length} pages
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      site.publishedAt ? 'bg-soft text-brand' : 'bg-raised text-subtle'
                    }`}
                  >
                    {site.publishedAt ? 'Local snapshot' : 'Local draft'}
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <Button size="sm" className="h-7 gap-1 bg-brand px-2.5 text-[11px] text-white" asChild>
                    <Link href={`/editor?site=${site.id}`}>
                      <Pencil className="h-3 w-3" /> Edit
                    </Link>
                  </Button>
                  <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-[11px]" asChild>
                    <Link href={`/staging/${site.id}`} target="_blank">
                      <Play className="h-3 w-3" /> Staging
                    </Link>
                  </Button>
                  {site.publishedAt && (
                    <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-[11px]" asChild>
                      <Link href={`/site/${site.id}`} target="_blank">
                        <Globe className="h-3 w-3" /> Live <ExternalLink className="h-2.5 w-2.5" />
                      </Link>
                    </Button>
                  )}
                  <button
                    type="button"
                    title="Duplicate site"
                    onClick={() => duplicate(site)}
                    className="ml-auto flex h-7 w-7 items-center justify-center rounded border border-line text-subtle hover:text-ink"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    title="Delete site"
                    disabled={sites.length <= 1}
                    onClick={() => remove(site.id)}
                    className="flex h-7 w-7 items-center justify-center rounded border border-line text-subtle hover:text-negative disabled:opacity-30"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-medium text-ink">Template Library</h2>
          <div className="flex flex-wrap gap-1">
            {cats.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setTplCategory(c)}
                className={`h-7 rounded-md border px-2.5 text-[11px] ${
                  tplCategory === c ? 'border-brand bg-soft font-medium text-brand' : 'border-line bg-surface text-subtle'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visibleTemplates.map((tpl) => (
            <div key={tpl.id} className="flex flex-col justify-between rounded-xl border border-line bg-surface p-4">
              <div>
                <span className="text-[10px] font-medium uppercase tracking-wide text-brand">{tpl.category}</span>
                <h3 className="mt-1 text-[14px] font-medium text-ink">{tpl.name}</h3>
                <p className="mt-1 text-[12px] leading-[1.45] text-subtle">{tpl.description}</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => createFromTemplate(tpl.id)} className="mt-4 h-8 w-full text-[12px]">
                Use Template
              </Button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
