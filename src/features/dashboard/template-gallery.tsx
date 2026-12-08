"use client";

import { useMemo, useRef, useState } from 'react';
import { Download, Eye, Layers, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import type { CustomSiteTemplate, SiteProject } from '@/lib/editor-types';
import { storage } from '@/lib/storage/idb';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import {
  FULL_SITE_TEMPLATES,
  FULL_SITE_TEMPLATE_CATEGORIES,
  type FullSiteTemplateEntry,
} from '@/features/templates/template-catalog';
import {
  exportCustomTemplateJson,
  importCustomTemplateJson,
  instantiateBuiltInTemplate,
  instantiateCustomTemplate,
} from '@/features/templates/custom-templates';
import { generateProjectSchematicThumbnail } from '@/features/projects/thumbnail';

export function TemplateGalleryView({
  customTemplates,
  onReload,
  onOpenEditor,
}: {
  customTemplates: CustomSiteTemplate[];
  onReload: () => Promise<void>;
  onOpenEditor: (siteId: string) => void;
}) {
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [previewEntry, setPreviewEntry] = useState<{
    name: string;
    description: string;
    built: SiteProject;
    isCustom: boolean;
    sourceId: string;
  } | null>(null);
  const [previewPageIdx, setPreviewPageIdx] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const filteredBuiltIn = useMemo(() => {
    const q = search.trim().toLowerCase();
    return FULL_SITE_TEMPLATES.filter((t) => {
      if (category !== 'All' && t.category !== category) return false;
      if (!q) return true;
      return `${t.name} ${t.description} ${t.category} ${t.tags.join(' ')}`.toLowerCase().includes(q);
    });
  }, [category, search]);

  const filteredCustom = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customTemplates.filter((t) => {
      if (!q) return true;
      return `${t.name} ${t.description} ${t.category} ${t.tags.join(' ')}`.toLowerCase().includes(q);
    });
  }, [customTemplates, search]);

  const openBuiltInPreview = (tpl: FullSiteTemplateEntry) => {
    try {
      const built = tpl.build();
      setPreviewPageIdx(0);
      setPreviewEntry({
        name: tpl.name,
        description: tpl.description,
        built,
        isCustom: false,
        sourceId: tpl.id,
      });
    } catch {
      toast({ variant: 'destructive', title: 'Preview error', description: 'Could not construct template preview.' });
    }
  };

  const openCustomPreview = (tpl: CustomSiteTemplate) => {
    try {
      const parsed = JSON.parse(tpl.projectBlueprint) as SiteProject;
      setPreviewPageIdx(0);
      setPreviewEntry({
        name: tpl.name,
        description: tpl.description,
        built: parsed,
        isCustom: true,
        sourceId: tpl.id,
      });
    } catch {
      toast({ variant: 'destructive', title: 'Preview error', description: 'Custom template JSON is invalid.' });
    }
  };

  const handleUseBuiltIn = async (tplId: string) => {
    setBusyId(tplId);
    try {
      const res = await instantiateBuiltInTemplate(tplId);
      if (!res.ok || !res.data) {
        toast({ variant: 'destructive', title: 'Instantiation failed', description: res.error });
        return;
      }
      await onReload();
      toast({ title: 'Site created from template', description: res.data.project.name });
      onOpenEditor(res.data.project.id);
    } finally {
      setBusyId(null);
    }
  };

  const handleUseCustom = async (tplId: string) => {
    setBusyId(tplId);
    try {
      const res = await instantiateCustomTemplate(tplId);
      if (!res.ok || !res.data) {
        toast({ variant: 'destructive', title: 'Instantiation failed', description: res.error });
        return;
      }
      await onReload();
      toast({ title: 'Site created from custom template', description: res.data.project.name });
      onOpenEditor(res.data.project.id);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteCustom = async (tpl: CustomSiteTemplate) => {
    const res = await storage.deleteCustomTemplate(tpl.id);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Delete failed', description: res.error });
      return;
    }
    await onReload();
    toast({ title: 'Custom template deleted', description: tpl.name });
  };

  const handleExportCustom = (tpl: CustomSiteTemplate) => {
    const json = exportCustomTemplateJson(tpl);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tpl.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'template'}.template.canvascraft.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCustom = async (file: File) => {
    const text = await file.text();
    const res = await importCustomTemplateJson(text);
    if (!res.ok || !res.data) {
      toast({ variant: 'destructive', title: 'Import failed', description: res.error });
      return;
    }
    await onReload();
    toast({ title: 'Template imported', description: res.data.name });
  };

  const activePreviewPage = previewEntry?.built.pages[previewPageIdx] || previewEntry?.built.pages[0];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold text-ink">
            Full-Site Template Library ({FULL_SITE_TEMPLATES.length})
          </h2>
          <p className="text-[12px] text-subtle">
            Complete multi-page website blueprints with global headers, footers, responsive layouts, and editable blocks.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-subtle" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search templates..."
              className="h-8 w-56 rounded-lg border border-line bg-surface pl-8 pr-3 text-[12px] outline-none focus:border-brand"
            />
          </div>
          <input
            ref={importRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportCustom(f);
              e.target.value = '';
            }}
          />
          <Button size="sm" variant="outline" onClick={() => importRef.current?.click()} className="h-8 gap-1.5 text-[12px]">
            <Upload className="h-3.5 w-3.5" /> Import Template JSON
          </Button>
        </div>
      </div>

      {filteredCustom.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-[14px] font-medium text-ink">Your Saved Custom Templates ({filteredCustom.length})</h3>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredCustom.map((ct) => (
              <div key={ct.id} className="flex flex-col justify-between rounded-xl border border-line bg-surface p-4">
                <div>
                  {ct.thumbnail?.dataUrl && (
                    <img
                      src={ct.thumbnail.dataUrl}
                      alt={`${ct.name} layout schematic`}
                      loading="lazy"
                      className="mb-3 aspect-[16/10] w-full rounded-lg border border-rule object-cover"
                    />
                  )}
                  <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wide text-brand">
                    <span>{ct.category}</span>
                    <span className="text-subtle">{ct.pageCount} pages</span>
                  </div>
                  <h4 className="mt-1 text-[14px] font-semibold text-ink">{ct.name}</h4>
                  <p className="mt-1 line-clamp-2 text-[12px] text-subtle">{ct.description}</p>
                </div>
                <div className="mt-4 flex items-center gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => openCustomPreview(ct)} className="h-8 gap-1 px-2.5 text-[11px]">
                    <Eye className="h-3.5 w-3.5" /> Preview
                  </Button>
                  <Button
                    size="sm"
                    disabled={busyId === ct.id}
                    onClick={() => void handleUseCustom(ct.id)}
                    className="h-8 flex-1 gap-1 bg-brand text-[11px] text-white"
                  >
                    <Plus className="h-3.5 w-3.5" /> Use Template
                  </Button>
                  <button
                    type="button"
                    title="Export template JSON"
                    onClick={() => handleExportCustom(ct)}
                    className="flex h-8 w-8 items-center justify-center rounded-md border border-line text-subtle hover:text-ink"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete custom template"
                    onClick={() => void handleDeleteCustom(ct)}
                    className="flex h-8 w-8 items-center justify-center rounded-md border border-line text-subtle hover:text-negative"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {FULL_SITE_TEMPLATE_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`h-7 rounded-md border px-2.5 text-[11px] ${
                category === c ? 'border-brand bg-soft font-medium text-brand' : 'border-line bg-surface text-subtle hover:text-ink'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {filteredBuiltIn.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-surface p-8 text-center text-[13px] text-subtle">
            No templates match &quot;{search}&quot; in this category.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredBuiltIn.map((tpl) => {
              const previewThumb = generateProjectSchematicThumbnail({
                id: tpl.id,
                version: 2,
                name: tpl.name,
                subdomain: tpl.id,
                activePageId: 'home',
                theme: {
                  primary: tpl.accentColor,
                  background: tpl.backgroundColor,
                  surface: tpl.surfaceColor,
                  text: tpl.textColor,
                  muted: '#64748b',
                  radius: 6,
                  maxWidth: 1120,
                  font: tpl.bodyFont,
                  headingFont: tpl.headingFont,
                },
                pages: [
                  {
                    id: 'home',
                    name: 'Home',
                    slug: 'index',
                    title: tpl.name,
                    description: tpl.description,
                    blocks: [
                      { id: 'n', type: 'Navbar', props: {}, styles: {} },
                      { id: 'h', type: 'Hero', props: {}, styles: {} },
                      { id: 'f', type: 'Features', props: {}, styles: {} },
                      { id: 'ft', type: 'Footer', props: {}, styles: {} },
                    ],
                  },
                ],
                globals: { syncHeader: true, syncFooter: true },
                collections: [],
                cmsItems: [],
                products: [],
                coupons: [],
                payments: { razorpay: { enabled: false, keyId: '', mode: 'test' }, stripe: { enabled: false, publishableKey: '', mode: 'test' }, paypal: { enabled: false, clientId: '', mode: 'sandbox' }, taxPercent: 0, shippingFlat: 0, currency: '$' },
                bookingServices: [],
                workflows: [],
                seo: { sitemapEnabled: true, robotsTxt: '', organizationName: tpl.name, organizationType: 'Organization', redirects: [] },
                cookies: { enabled: false, bannerText: '', acceptLabel: '', declineLabel: '', privacyEmail: '', companyName: tpl.name },
                languages: { defaultLang: 'en', enabledLangs: ['en'], translations: {} },
                team: [],
                activeRole: 'admin',
                customDomain: { domain: '', status: 'unverified', sslStatus: 'pending' },
                enabledPluginIds: [],
                updatedAt: 0,
              });

              return (
                <div key={tpl.id} className="flex flex-col justify-between rounded-xl border border-line bg-surface p-4">
                  <div>
                    <img
                      src={previewThumb.dataUrl}
                      alt={`${tpl.name} schematic preview`}
                      loading="lazy"
                      className="mb-3 aspect-[16/10] w-full rounded-lg border border-rule object-cover"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-medium uppercase tracking-wide text-brand">{tpl.category}</span>
                      <span className="inline-flex items-center gap-1 text-[10px] text-subtle">
                        <Layers className="h-3 w-3" /> {tpl.pageNames.length} pages
                      </span>
                    </div>
                    <h3 className="mt-1 text-[14px] font-semibold text-ink">{tpl.name}</h3>
                    <p className="mt-1 text-[12px] leading-[1.45] text-subtle">{tpl.description}</p>
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {tpl.features.slice(0, 3).map((feat) => (
                        <span key={feat} className="rounded bg-raised px-1.5 py-0.5 text-[10px] text-subtle">
                          {feat}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="mt-4 flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => openBuiltInPreview(tpl)} className="h-8 gap-1 px-3 text-[12px]">
                      <Eye className="h-3.5 w-3.5" /> Preview
                    </Button>
                    <Button
                      size="sm"
                      disabled={busyId === tpl.id}
                      onClick={() => void handleUseBuiltIn(tpl.id)}
                      className="h-8 flex-1 bg-brand text-[12px] text-white"
                    >
                      {busyId === tpl.id ? 'Creating...' : 'Use Template'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {previewEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" role="dialog" aria-modal="true">
          <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-xl">
            <div className="flex h-13 shrink-0 items-center justify-between border-b border-rule px-5">
              <div>
                <h3 className="text-[14px] font-semibold text-ink">Template Preview: {previewEntry.name}</h3>
                <p className="text-[11px] text-subtle">
                  {previewEntry.built.pages.length} pages, {previewEntry.built.componentDefinitions?.length || 0} reusable components
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewEntry(null)}
                aria-label="Close preview"
                className="flex h-8 w-8 items-center justify-center rounded-md text-subtle hover:bg-raised hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 border-b border-rule bg-raised/50 px-5 py-2">
              {previewEntry.built.pages.map((pg, idx) => (
                <button
                  key={pg.id}
                  type="button"
                  onClick={() => setPreviewPageIdx(idx)}
                  className={`h-7 rounded-md px-2.5 text-[11px] ${
                    idx === previewPageIdx ? 'bg-ink font-medium text-white' : 'bg-surface text-subtle hover:text-ink'
                  }`}
                >
                  {pg.name} (/{pg.slug})
                </button>
              ))}
            </div>
            <div className="flex-1 space-y-4 overflow-auto p-5">
              <div className="rounded-xl border border-line p-4" style={{ background: previewEntry.built.theme.background, color: previewEntry.built.theme.text }}>
                <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: previewEntry.built.theme.border || '#e5e7eb' }}>
                  <strong className="text-[14px]">{previewEntry.built.name}</strong>
                  <span className="text-[11px] opacity-75">
                    Font: {previewEntry.built.theme.headingFont || previewEntry.built.theme.font} / {previewEntry.built.theme.font}
                  </span>
                </div>
                {activePreviewPage && (
                  <div className="mt-4 space-y-2.5">
                    <div className="text-[12px] font-medium opacity-80">
                      Page: {activePreviewPage.title} ({activePreviewPage.blocks.length} root blocks)
                    </div>
                    {activePreviewPage.blocks.map((block) => (
                      <div
                        key={block.id}
                        className="rounded-lg border p-3"
                        style={{
                          background: previewEntry.built.theme.surface,
                          borderColor: previewEntry.built.theme.border || '#e5e7eb',
                          borderRadius: `${previewEntry.built.theme.radius}px`,
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold" style={{ color: previewEntry.built.theme.primary }}>
                            {block.type}
                          </span>
                          <span className="ui-mono text-[10px] opacity-60">{block.id}</span>
                        </div>
                        {typeof (block.props as Record<string, unknown>).title === 'string' && (
                          <div className="mt-1 text-[14px] font-medium">
                            {String((block.props as Record<string, unknown>).title)}
                          </div>
                        )}
                        {typeof (block.props as Record<string, unknown>).text === 'string' && (
                          <div className="mt-1 text-[12px] opacity-80">
                            {String((block.props as Record<string, unknown>).text)}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-rule px-5 py-3">
              <Button variant="outline" onClick={() => setPreviewEntry(null)} className="h-8 text-[12px]">
                Close
              </Button>
              <Button
                onClick={() => {
                  const id = previewEntry.sourceId;
                  const isCust = previewEntry.isCustom;
                  setPreviewEntry(null);
                  if (isCust) void handleUseCustom(id);
                  else void handleUseBuiltIn(id);
                }}
                className="h-8 bg-brand text-[12px] text-white"
              >
                Use This Template
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
