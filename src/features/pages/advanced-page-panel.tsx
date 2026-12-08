"use client";

import { useContext, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Folder,
  FolderPlus,
  Home,
  Link2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';
import { useEditorActions } from '@/editor/selectors/use-editor-selectors';
import type { PageLifecycleStatus, RedirectRule, SitePage } from '@/lib/editor-types';
import { uid } from '@/lib/editor-data';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { scanPageInternalReferences } from '@/features/pages/link-tracker';
import { getPageDepth, getProjectHomepage } from '@/features/pages/page-hierarchy';
import { validatePageSlug, validateRedirectRule } from '@/features/pages/slug-validator';

export function AdvancedPagePanel() {
  const context = useContext(EditorContext);
  const actions = useEditorActions();
  const { toast } = useToast();

  const [pageSearch, setPageSearch] = useState('');
  const [slugDraft, setSlugDraft] = useState<string | null>(null);
  const [updateLinksOnSlug, setUpdateLinksOnSlug] = useState(true);
  const [newPageMode, setNewPageMode] = useState<'starter' | 'blank'>('starter');
  const [newFolderName, setNewFolderName] = useState('');
  const [showFolderInput, setShowFolderInput] = useState(false);

  const [redirFrom, setRedirFrom] = useState('');
  const [redirTo, setRedirTo] = useState('');
  const [deleteDialogPage, setDeleteDialogPage] = useState<SitePage | null>(null);
  const [deleteChildStrategy, setDeleteChildStrategy] = useState<'promote' | 'delete-children'>('promote');
  const [deleteLinkStrategy, setDeleteLinkStrategy] = useState<'clear' | 'retarget'>('clear');
  const [deleteRetargetId, setDeleteRetargetId] = useState<string>('');

  const project = context?.project;
  const activePage = context?.activePage;

  const homepage = useMemo(() => (project ? getProjectHomepage(project) : null), [project]);

  const activeSlug = slugDraft ?? activePage?.slug ?? '';
  const slugValidation = useMemo(() => {
    if (!project || !activePage) return { ok: true, normalized: '' };
    return validatePageSlug(activeSlug, project.pages, activePage.id);
  }, [activePage, activeSlug, project]);

  const incomingLinks = useMemo(() => {
    if (!project || !activePage) return [];
    return scanPageInternalReferences(project, activePage);
  }, [activePage, project]);

  const deleteLinks = useMemo(() => {
    if (!project || !deleteDialogPage) return [];
    return scanPageInternalReferences(project, deleteDialogPage);
  }, [deleteDialogPage, project]);

  if (!context || !project || !activePage) return null;
  const { updatePage, reorderPage, setActivePage } = context;

  const pageIndex = project.pages.findIndex((p) => p.id === activePage.id);
  const folders = project.pageFolders || [];
  const filteredPages = project.pages.filter((p) => {
    const q = pageSearch.trim().toLowerCase();
    if (!q) return true;
    return `${p.name} ${p.slug} ${p.title}`.toLowerCase().includes(q);
  });

  const handleApplySlug = () => {
    const res = actions.updatePageSlugSafely(activePage.id, activeSlug, {
      updateInternalLinks: updateLinksOnSlug,
    });
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Invalid slug', description: res.reason });
      return;
    }
    setSlugDraft(null);
    toast({
      title: 'URL slug updated',
      description: updateLinksOnSlug && incomingLinks.length > 0
        ? `Updated /${res.slug} and ${incomingLinks.length} internal reference(s).`
        : `Page URL is now /${res.slug}`,
    });
  };

  const handleAddRedirect = () => {
    const candidate: RedirectRule = {
      id: uid('redir'),
      from: redirFrom,
      to: redirTo,
      code: 301,
      enabled: true,
    };
    const check = validateRedirectRule(candidate, project.seo.redirects || []);
    if (!check.ok || !check.normalized) {
      toast({ variant: 'destructive', title: 'Invalid redirect', description: check.error });
      return;
    }
    actions.updateProject((c) => ({
      ...c,
      seo: { ...c.seo, redirects: [...(c.seo.redirects || []), check.normalized!] },
    }));
    setRedirFrom('');
    setRedirTo('');
    toast({ title: 'Redirect metadata saved', description: `${check.normalized.from} -> ${check.normalized.to}` });
  };

  const seoTitleLen = (activePage.title || '').length;
  const seoDescLen = (activePage.description || '').length;

  return (
    <div className="flex-1 overflow-auto">
      {/* Page Tree & Folders */}
      <section className="border-b border-rule px-3.5 py-3.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-[12px] font-semibold text-ink">Pages ({project.pages.length})</h3>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowFolderInput((v) => !v)}
              title="New page folder"
              className="flex h-6 w-6 items-center justify-center rounded border border-line text-subtle hover:text-ink"
            >
              <FolderPlus className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => actions.duplicatePage(activePage.id)}
              title="Duplicate active page"
              className="flex h-6 w-6 items-center justify-center rounded border border-line text-subtle hover:text-ink"
            >
              <Copy className="h-3 w-3" />
            </button>
          </div>
        </div>

        <div className="relative mb-2">
          <Search className="pointer-events-none absolute left-2 top-2 h-3 w-3 text-subtle" />
          <input
            type="search"
            value={pageSearch}
            onChange={(e) => setPageSearch(e.target.value)}
            placeholder="Filter pages..."
            className="h-7 w-full rounded border border-line bg-surface pl-6 pr-2 text-[11px] outline-none focus:border-brand"
          />
        </div>

        {showFolderInput && (
          <div className="mb-2 flex gap-1">
            <input
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name..."
              className="h-7 min-w-0 flex-1 rounded border border-line bg-surface px-2 text-[11px]"
            />
            <button
              type="button"
              onClick={() => {
                const res = actions.createPageFolder(newFolderName);
                if (res.ok) {
                  setNewFolderName('');
                  setShowFolderInput(false);
                }
              }}
              className="h-7 rounded bg-brand px-2 text-[11px] text-white"
            >
              Add
            </button>
          </div>
        )}

        {folders.length > 0 && (
          <div className="mb-2 space-y-1">
            {folders.map((fld) => (
              <div key={fld.id} className="flex items-center justify-between rounded border border-rule bg-raised/50 px-2 py-1 text-[11px]">
                <span className="flex items-center gap-1.5 font-medium text-ink">
                  <Folder className="h-3 w-3 text-brand" /> {fld.name}
                </span>
                <button
                  type="button"
                  onClick={() => actions.deletePageFolder(fld.id, 'move-to-parent')}
                  aria-label={`Remove folder ${fld.name}`}
                  className="text-subtle hover:text-negative"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-0.5">
          {filteredPages.map((page) => {
            const depth = getPageDepth(project.pages, page.id);
            const isHome = homepage?.id === page.id;
            const status = page.status || 'active';
            return (
              <div
                key={page.id}
                style={{ paddingLeft: `${8 + Math.min(4, depth) * 12}px` }}
                className={`flex h-8 items-center gap-1.5 rounded-md pr-2 ${
                  page.id === activePage.id ? 'bg-soft' : 'hover:bg-raised'
                }`}
              >
                {isHome && <Home className="h-3 w-3 shrink-0 text-brand" aria-label="Homepage" />}
                <button
                  type="button"
                  onClick={() => {
                    setSlugDraft(null);
                    setActivePage(page.id);
                  }}
                  className="min-w-0 flex-1 truncate text-left text-[12px] text-ink"
                >
                  {page.name}
                </button>
                {status !== 'active' && (
                  <span className="rounded bg-raised px-1 py-0.5 text-[9px] uppercase text-subtle">
                    {status}
                  </span>
                )}
                <span className="ui-mono max-w-[70px] truncate text-[10px] text-subtle">/{page.slug}</span>
              </div>
            );
          })}
        </div>

        <div className="mt-2.5 flex items-center gap-1.5">
          <div className="flex rounded border border-line bg-raised p-0.5">
            {(['starter', 'blank'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setNewPageMode(m)}
                className={`rounded px-2 py-0.5 text-[10px] capitalize ${
                  newPageMode === m ? 'bg-surface font-medium text-ink' : 'text-subtle'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => actions.addPageWithOptions({ mode: newPageMode })}
            className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-line text-[11px] text-ink hover:bg-raised"
          >
            <Plus className="h-3.5 w-3.5" /> Add Page
          </button>
        </div>
      </section>

      {/* Active Page Lifecycle, Hierarchy & Homepage */}
      <section className="space-y-2.5 border-b border-rule px-3.5 py-3.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[12px] font-semibold text-ink">Page Configuration</h3>
          {homepage?.id !== activePage.id ? (
            <button
              type="button"
              onClick={() => {
                const res = actions.setHomepage(activePage.id);
                if (res.ok) toast({ title: 'Homepage updated', description: `${activePage.name} is now the homepage.` });
              }}
              className="inline-flex h-6 items-center gap-1 rounded border border-brand/40 bg-soft px-2 text-[10px] font-medium text-brand hover:bg-soft/80"
            >
              <Home className="h-3 w-3" /> Set as Homepage
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 rounded bg-soft px-2 py-0.5 text-[10px] font-medium text-brand">
              <Home className="h-3 w-3" /> Homepage
            </span>
          )}
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] text-subtle">Page name</span>
          <input
            value={activePage.name}
            onChange={(e) => updatePage(activePage.id, { name: e.target.value })}
            className="h-8 w-full rounded-md border border-line bg-surface px-2 text-[12px] outline-none focus:border-brand"
          />
        </label>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-subtle">URL slug</span>
            {incomingLinks.length > 0 && (
              <span className="inline-flex items-center gap-1 text-[10px] text-subtle">
                <Link2 className="h-3 w-3" /> {incomingLinks.length} internal link(s)
              </span>
            )}
          </div>
          <div className="flex gap-1">
            <input
              value={activeSlug}
              onChange={(e) => setSlugDraft(e.target.value)}
              placeholder="about"
              className={`h-8 min-w-0 flex-1 rounded-md border bg-surface px-2 text-[12px] outline-none ${
                slugValidation.ok ? 'border-line focus:border-brand' : 'border-red-400'
              }`}
            />
            {slugDraft !== null && slugDraft !== activePage.slug && (
              <button
                type="button"
                disabled={!slugValidation.ok}
                onClick={handleApplySlug}
                className="h-8 rounded-md bg-brand px-2.5 text-[11px] text-white disabled:opacity-40"
              >
                Apply
              </button>
            )}
          </div>
          {!slugValidation.ok && (
            <p className="text-[10px] text-red-600">{slugValidation.error}</p>
          )}
          {slugDraft !== null && slugDraft !== activePage.slug && incomingLinks.length > 0 && (
            <label className="flex items-center gap-1.5 text-[10px] text-subtle">
              <input
                type="checkbox"
                checked={updateLinksOnSlug}
                onChange={(e) => setUpdateLinksOnSlug(e.target.checked)}
                className="h-3 w-3 accent-brand"
              />
              Update {incomingLinks.length} internal link(s) automatically
            </label>
          )}
        </div>

        <div className="space-y-1">
          <span className="block text-[11px] text-subtle">Page Status (local lifecycle)</span>
          <div className="grid grid-cols-4 gap-1">
            {(['active', 'draft', 'hidden', 'excluded'] as PageLifecycleStatus[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => updatePage(activePage.id, { status: st, excludeFromExport: st === 'excluded' })}
                className={`h-7 rounded border text-[10px] capitalize ${
                  (activePage.status || 'active') === st
                    ? 'border-brand bg-soft font-medium text-brand'
                    : 'border-line bg-surface text-subtle'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <span className="block text-[11px] text-subtle">Parent Page (Hierarchy)</span>
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => actions.movePageHierarchy(activePage.id, null)}
              className={`rounded border px-2 py-0.5 text-[10px] ${
                !activePage.parentId ? 'border-brand bg-soft text-brand' : 'border-line text-subtle'
              }`}
            >
              Top Level
            </button>
            {project.pages
              .filter((p) => p.id !== activePage.id)
              .slice(0, 8)
              .map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    const res = actions.movePageHierarchy(activePage.id, p.id);
                    if (!res.ok) toast({ variant: 'destructive', title: 'Invalid parent', description: res.reason });
                  }}
                  className={`max-w-[110px] truncate rounded border px-2 py-0.5 text-[10px] ${
                    activePage.parentId === p.id ? 'border-brand bg-soft text-brand' : 'border-line text-subtle'
                  }`}
                >
                  {p.name}
                </button>
              ))}
          </div>
        </div>

        {folders.length > 0 && (
          <div className="space-y-1">
            <span className="block text-[11px] text-subtle">Page Folder</span>
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => updatePage(activePage.id, { folderId: null })}
                className={`rounded border px-2 py-0.5 text-[10px] ${
                  !activePage.folderId ? 'border-brand bg-soft text-brand' : 'border-line text-subtle'
                }`}
              >
                None
              </button>
              {folders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => updatePage(activePage.id, { folderId: f.id })}
                  className={`rounded border px-2 py-0.5 text-[10px] ${
                    activePage.folderId === f.id ? 'border-brand bg-soft text-brand' : 'border-line text-subtle'
                  }`}
                >
                  {f.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Page-specific Global Component Exclusions */}
      {(project.globals?.globalAssignments || []).length > 0 && (
        <section className="space-y-2 border-b border-rule px-3.5 py-3.5">
          <h3 className="text-[12px] font-semibold text-ink">Global Components on This Page</h3>
          {(project.globals.globalAssignments || []).map((assign) => {
            const def = (project.componentDefinitions || []).find((d) => d.id === assign.componentId);
            const excluded = (assign.excludedPageIds || []).includes(activePage.id);
            return (
              <label key={assign.id} className="flex items-center justify-between text-[11px] text-ink">
                <span className="truncate">
                  {def?.name || assign.role} ({assign.role})
                </span>
                <input
                  type="checkbox"
                  checked={!excluded}
                  onChange={() => actions.toggleGlobalPageExclusion(assign.id, activePage.id)}
                  className="h-3.5 w-3.5 accent-brand"
                />
              </label>
            );
          })}
        </section>
      )}

      {/* SEO & Social Sharing */}
      <section className="space-y-2.5 border-b border-rule px-3.5 py-3.5">
        <h3 className="text-[12px] font-semibold text-ink">SEO & Social Metadata</h3>
        <label className="block space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-subtle">SEO Title</span>
            <span className={seoTitleLen > 60 ? 'text-amber-700' : 'text-subtle'}>{seoTitleLen}/60</span>
          </div>
          <input
            value={activePage.title}
            onChange={(e) => updatePage(activePage.id, { title: e.target.value })}
            className="h-8 w-full rounded-md border border-line bg-surface px-2 text-[12px] outline-none focus:border-brand"
          />
        </label>
        <label className="block space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-subtle">Meta Description</span>
            <span className={seoDescLen > 160 ? 'text-amber-700' : 'text-subtle'}>{seoDescLen}/160</span>
          </div>
          <textarea
            rows={2}
            value={activePage.description}
            onChange={(e) => updatePage(activePage.id, { description: e.target.value })}
            className="w-full rounded-md border border-line bg-surface px-2 py-1.5 text-[12px] outline-none focus:border-brand"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-[11px] text-subtle">Social Share Title (OG)</span>
          <input
            value={activePage.ogTitle || ''}
            onChange={(e) => updatePage(activePage.id, { ogTitle: e.target.value })}
            placeholder={activePage.title}
            className="h-8 w-full rounded-md border border-line bg-surface px-2 text-[12px]"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-[11px] text-subtle">Canonical URL</span>
          <input
            value={activePage.canonicalUrl || ''}
            onChange={(e) => updatePage(activePage.id, { canonicalUrl: e.target.value })}
            placeholder="https://example.com/page"
            className="h-8 w-full rounded-md border border-line bg-surface px-2 text-[12px]"
          />
        </label>

        {/* Search Snippet Preview */}
        <div className="rounded-lg border border-line bg-raised/50 p-2.5">
          <div className="text-[10px] font-medium uppercase text-subtle">Search Snippet Preview</div>
          <div className="mt-1 truncate text-[12px] font-medium text-blue-700">
            {activePage.title || project.name}
          </div>
          <div className="truncate text-[10px] text-emerald-700">
            https://{project.subdomain}.example/{activePage.slug === 'index' ? '' : activePage.slug}
          </div>
          <div className="mt-0.5 line-clamp-2 text-[11px] text-subtle">
            {activePage.description || 'Add a meta description to summarize this page for search results.'}
          </div>
        </div>

        <label className="flex items-center justify-between text-[11px] text-ink">
          Hide from search (noindex)
          <input
            type="checkbox"
            checked={Boolean(activePage.noIndex)}
            onChange={(e) => updatePage(activePage.id, { noIndex: e.target.checked })}
            className="h-3.5 w-3.5 accent-brand"
          />
        </label>
        <label className="flex items-center justify-between text-[11px] text-ink">
          Prevent link following (nofollow)
          <input
            type="checkbox"
            checked={Boolean(activePage.noFollow)}
            onChange={(e) => updatePage(activePage.id, { noFollow: e.target.checked })}
            className="h-3.5 w-3.5 accent-brand"
          />
        </label>
        <label className="flex items-center justify-between text-[11px] text-ink">
          Include in sitemap.xml
          <input
            type="checkbox"
            checked={activePage.includeInSitemap !== false}
            onChange={(e) => updatePage(activePage.id, { includeInSitemap: e.target.checked })}
            className="h-3.5 w-3.5 accent-brand"
          />
        </label>
      </section>

      {/* Redirect Metadata */}
      <section className="space-y-2 border-b border-rule px-3.5 py-3.5">
        <h3 className="text-[12px] font-semibold text-ink">Redirect Metadata (Stored Config)</h3>
        <p className="text-[10px] text-subtle">
          Evaluated locally in Staging/Live preview and exported in project metadata. HTTP server redirects require hosting integration.
        </p>
        <div className="flex gap-1">
          <input
            value={redirFrom}
            onChange={(e) => setRedirFrom(e.target.value)}
            placeholder="/old-path"
            className="h-7 min-w-0 flex-1 rounded border border-line bg-surface px-2 text-[11px]"
          />
          <input
            value={redirTo}
            onChange={(e) => setRedirTo(e.target.value)}
            placeholder="/new-path"
            className="h-7 min-w-0 flex-1 rounded border border-line bg-surface px-2 text-[11px]"
          />
          <button
            type="button"
            onClick={handleAddRedirect}
            className="h-7 rounded bg-ink px-2 text-[11px] text-white"
          >
            Add
          </button>
        </div>
        {(project.seo.redirects || []).map((r) => (
          <div key={r.id} className="flex items-center justify-between rounded border border-rule bg-raised/40 px-2 py-1 text-[10px]">
            <span className="ui-mono truncate">{r.from} -&gt; {r.to}</span>
            <button
              type="button"
              onClick={() =>
                actions.updateProject((c) => ({
                  ...c,
                  seo: { ...c.seo, redirects: c.seo.redirects.filter((x) => x.id !== r.id) },
                }))
              }
              className="text-subtle hover:text-negative"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        ))}
      </section>

      {/* Order, Safe Deletion & Recovery */}
      <section className="space-y-2.5 px-3.5 py-3.5">
        <h3 className="text-[12px] font-semibold text-ink">Order, Removal & Recovery</h3>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={pageIndex <= 0}
            onClick={() => reorderPage(activePage.id, -1)}
            className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-md border border-line text-[12px] disabled:opacity-30"
          >
            <ArrowUp className="h-3.5 w-3.5" /> Move Up
          </button>
          <button
            type="button"
            disabled={pageIndex >= project.pages.length - 1}
            onClick={() => reorderPage(activePage.id, 1)}
            className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-md border border-line text-[12px] disabled:opacity-30"
          >
            <ArrowDown className="h-3.5 w-3.5" /> Move Down
          </button>
        </div>

        <button
          type="button"
          disabled={project.pages.length <= 1 || homepage?.id === activePage.id}
          onClick={() => {
            const firstOther = project.pages.find((p) => p.id !== activePage.id)?.id || '';
            setDeleteRetargetId(firstOther);
            setDeleteDialogPage(activePage);
          }}
          className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-line text-[12px] text-negative hover:bg-red-50 disabled:opacity-35"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {homepage?.id === activePage.id ? 'Homepage Protected (Reassign First)' : 'Delete Page Safely'}
        </button>

        {(project.deletedPages || []).length > 0 && (
          <div className="space-y-1 border-t border-rule pt-2">
            <div className="text-[11px] font-medium text-ink">Recently Deleted Pages</div>
            {(project.deletedPages || []).map((snap) => (
              <div key={snap.id} className="flex items-center justify-between rounded border border-rule bg-raised/40 px-2 py-1 text-[11px]">
                <span className="truncate">{snap.page.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    const res = actions.restoreDeletedPage(snap.id);
                    if (res.ok) toast({ title: 'Page restored', description: snap.page.name });
                  }}
                  className="inline-flex items-center gap-1 text-brand hover:underline"
                >
                  <RotateCcw className="h-3 w-3" /> Restore
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {deleteDialogPage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-xl">
            <h3 className="text-[15px] font-semibold text-ink">Delete Page &quot;{deleteDialogPage.name}&quot;?</h3>
            <p className="mt-1 text-[12px] text-subtle">
              A recoverable snapshot will be saved in Recently Deleted Pages.
            </p>
            <div className="mt-3 space-y-2.5 text-[12px]">
              {deleteLinks.length > 0 && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-amber-950">
                  <div>Found {deleteLinks.length} internal link(s) pointing to /{deleteDialogPage.slug}.</div>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setDeleteLinkStrategy('clear')}
                      className={`rounded border px-2 py-1 text-[11px] ${deleteLinkStrategy === 'clear' ? 'border-brand bg-white font-medium' : 'border-amber-300'}`}
                    >
                      Clear Links (#)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteLinkStrategy('retarget')}
                      className={`rounded border px-2 py-1 text-[11px] ${deleteLinkStrategy === 'retarget' ? 'border-brand bg-white font-medium' : 'border-amber-300'}`}
                    >
                      Retarget Links
                    </button>
                  </div>
                  {deleteLinkStrategy === 'retarget' && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {project.pages
                        .filter((p) => p.id !== deleteDialogPage.id)
                        .map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setDeleteRetargetId(p.id)}
                            className={`rounded border px-2 py-0.5 text-[10px] ${deleteRetargetId === p.id ? 'border-brand bg-soft text-brand' : 'border-line bg-white'}`}
                          >
                            {p.name}
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              )}

              {project.pages.some((p) => p.parentId === deleteDialogPage.id) && (
                <div className="rounded-lg border border-line bg-raised/50 p-2.5">
                  <div className="font-medium text-ink">Child Pages Handling</div>
                  <div className="mt-1.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setDeleteChildStrategy('promote')}
                      className={`rounded border px-2 py-1 text-[11px] ${deleteChildStrategy === 'promote' ? 'border-brand bg-soft text-brand' : 'border-line'}`}
                    >
                      Promote Children
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteChildStrategy('delete-children')}
                      className={`rounded border px-2 py-1 text-[11px] ${deleteChildStrategy === 'delete-children' ? 'border-red-400 bg-red-50 text-red-700' : 'border-line'}`}
                    >
                      Delete Children Too
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeleteDialogPage(null)} className="h-8 text-[12px]">Cancel</Button>
              <Button
                variant="destructive"
                onClick={() => {
                  const res = actions.deletePageSafely(deleteDialogPage.id, {
                    childStrategy: deleteChildStrategy,
                    linkStrategy: deleteLinkStrategy,
                    replacementPageId: deleteRetargetId,
                  });
                  setDeleteDialogPage(null);
                  if (!res.ok) toast({ variant: 'destructive', title: 'Delete failed', description: res.reason });
                  else toast({ title: 'Page moved to recoverable snapshots' });
                }}
                className="h-8 text-[12px]"
              >
                Delete Page
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
