"use client";

import { useContext, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Box, Download, Edit3, Globe, Plus, Trash2, Upload } from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';
import { useEditorActions } from '@/editor/selectors/use-editor-selectors';
import type { GlobalComponentRole } from '@/lib/editor-types';
import { fontLibrary, themePresets, uid } from '@/lib/editor-data';
import { autoTranslateProject, supportedLanguages } from '@/lib/translator';

function Field({
  label,
  value,
  onChange,
  multiline,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  placeholder?: string;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] text-subtle">{label}</span>
      {multiline ? (
        <textarea
          value={value}
          placeholder={placeholder}
          rows={3}
          onChange={(e) => onChange(e.target.value)}
          className="w-full resize-y rounded-md border border-line bg-surface px-2 py-1.5 text-[12px] outline-none focus:border-brand"
        />
      ) : (
        <input
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-full rounded-md border border-line bg-surface px-2 text-[12px] outline-none focus:border-brand"
        />
      )}
    </label>
  );
}

function ColourRow({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="space-y-1">
      <span className="block text-[11px] text-subtle">{label}</span>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={label}
          value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-9 cursor-pointer rounded border border-line bg-surface p-0.5"
        />
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 min-w-0 flex-1 rounded-md border border-line bg-surface px-2 text-[12px] outline-none focus:border-brand"
        />
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-rule px-3.5 py-3.5">
      <h3 className="mb-2.5 text-[12px] font-medium text-ink">{title}</h3>
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

export function PagePanel() {
  const context = useContext(EditorContext);
  if (!context) return null;
  const { project, activePage, updatePage, addPage, deletePage, reorderPage, setActivePage } = context;
  const index = project.pages.findIndex((page) => page.id === activePage.id);

  return (
    <div className="flex-1 overflow-auto">
      <Section title="Pages">
        <div className="space-y-0.5">
          {project.pages.map((page) => (
            <div key={page.id} className={`flex h-9 items-center gap-1 rounded-md px-2 ${page.id === activePage.id ? 'bg-soft' : 'hover:bg-raised'}`}>
              <button type="button" onClick={() => setActivePage(page.id)} className="min-w-0 flex-1 truncate text-left text-[12px] text-ink">
                {page.name}
              </button>
              <span className="ui-mono text-[10px] text-subtle">/{page.slug}</span>
            </div>
          ))}
        </div>
        <button type="button" onClick={addPage} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] text-ink hover:bg-raised">
          <Plus className="h-3.5 w-3.5" /> Add page
        </button>
      </Section>

      <Section title="Page & SEO Settings">
        <Field label="Page name" value={activePage.name} onChange={(v) => updatePage(activePage.id, { name: v })} />
        <Field label="URL slug" value={activePage.slug} onChange={(v) => updatePage(activePage.id, { slug: v.toLowerCase().replace(/[^a-z0-9-]/g, '-') || 'page' })} placeholder="about" />
        <Field label="SEO Title" value={activePage.title} onChange={(v) => updatePage(activePage.id, { title: v })} />
        <Field label="Meta Description" value={activePage.description} onChange={(v) => updatePage(activePage.id, { description: v })} multiline />
        <Field label="Canonical URL" value={activePage.canonicalUrl || ''} onChange={(v) => updatePage(activePage.id, { canonicalUrl: v })} placeholder="https://..." />
        <label className="flex items-center justify-between text-[12px] text-ink">
          Hide from search (noindex)
          <input type="checkbox" checked={Boolean(activePage.noIndex)} onChange={(e) => updatePage(activePage.id, { noIndex: e.target.checked })} className="h-4 w-4 accent-brand" />
        </label>
        <label className="flex items-center justify-between text-[12px] text-ink">
          Members-only gated page
          <input type="checkbox" checked={Boolean(activePage.requiresAuth)} onChange={(e) => updatePage(activePage.id, { requiresAuth: e.target.checked })} className="h-4 w-4 accent-brand" />
        </label>
      </Section>

      <Section title="A/B Split Testing">
        <label className="flex items-center justify-between text-[12px] text-ink">
          Enable Variant B Test
          <input
            type="checkbox"
            checked={Boolean(activePage.abTest?.enabled)}
            onChange={(e) =>
              updatePage(activePage.id, {
                abTest: {
                  enabled: e.target.checked,
                  variantBName: activePage.abTest?.variantBName || 'Variant B',
                  trafficSplit: activePage.abTest?.trafficSplit ?? 50,
                  blocksB: activePage.abTest?.blocksB?.length ? activePage.abTest.blocksB : structuredClone(activePage.blocks),
                },
              })
            }
            className="h-4 w-4 accent-brand"
          />
        </label>
        {activePage.abTest?.enabled && (
          <div className="space-y-2 pt-1">
            <Field
              label="Variant B Traffic (%)"
              value={String(activePage.abTest.trafficSplit)}
              onChange={(v) =>
                updatePage(activePage.id, {
                  abTest: { ...activePage.abTest!, trafficSplit: Math.min(100, Math.max(0, Number(v) || 50)) },
                })
              }
            />
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => context.setActiveVariant('A')}
                className={`h-7 flex-1 rounded border text-[11px] ${context.activeVariant === 'A' ? 'border-brand bg-soft font-medium text-brand' : 'border-line text-subtle'}`}
              >
                Edit Variant A
              </button>
              <button
                type="button"
                onClick={() => context.setActiveVariant('B')}
                className={`h-7 flex-1 rounded border text-[11px] ${context.activeVariant === 'B' ? 'border-brand bg-soft font-medium text-brand' : 'border-line text-subtle'}`}
              >
                Edit Variant B
              </button>
            </div>
          </div>
        )}
      </Section>

      <Section title="Order and removal">
        <div className="flex gap-2">
          <button type="button" disabled={index === 0} onClick={() => reorderPage(activePage.id, -1)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] disabled:opacity-30">
            <ArrowUp className="h-3.5 w-3.5" /> Up
          </button>
          <button type="button" disabled={index === project.pages.length - 1} onClick={() => reorderPage(activePage.id, 1)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] disabled:opacity-30">
            <ArrowDown className="h-3.5 w-3.5" /> Down
          </button>
        </div>
        <button type="button" disabled={project.pages.length <= 1} onClick={() => deletePage(activePage.id)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] text-negative disabled:opacity-30">
          <Trash2 className="h-3.5 w-3.5" /> Delete page
        </button>
      </Section>
    </div>
  );
}

export function SitePanel() {
  const context = useContext(EditorContext);
  const actions = useEditorActions();
  const [globalRole, setGlobalRole] = useState<GlobalComponentRole>('header');
  const fileRef = useRef<HTMLInputElement>(null);
  if (!context) return null;
  const { project, renameProject, updateTheme, updateProject, exportProject, importProject, resetProject, activeLang, setActiveLang } = context;

  const download = () => {
    const blob = new Blob([exportProject()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'site'}.canvascraft.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 overflow-auto">
      <Section title="Site & Globals">
        <Field label="Site name" value={project.name} onChange={renameProject} />
        <label className="flex items-center justify-between text-[12px] text-ink">
          Sync Header across all pages
          <input
            type="checkbox"
            checked={project.globals.syncHeader}
            onChange={(e) => updateProject((c) => ({ ...c, globals: { ...c.globals, syncHeader: e.target.checked } }))}
            className="h-4 w-4 accent-brand"
          />
        </label>
        <label className="flex items-center justify-between text-[12px] text-ink">
          Sync Footer across all pages
          <input
            type="checkbox"
            checked={project.globals.syncFooter}
            onChange={(e) => updateProject((c) => ({ ...c, globals: { ...c.globals, syncFooter: e.target.checked } }))}
            className="h-4 w-4 accent-brand"
          />
        </label>
      </Section>

      <Section title="Global Components">
        {(project.componentDefinitions || []).length === 0 ? (
          <p className="text-[11px] text-subtle">
            Create a reusable component first to assign a global header, footer, announcement bar, or shared section across pages.
          </p>
        ) : (
          <div className="space-y-2.5" data-cc-global-manager="true">
            <div className="space-y-1">
              <div className="text-[10px] font-medium text-subtle">1. Choose Global Role</div>
              <div className="grid grid-cols-4 gap-1">
                {(['header', 'footer', 'announcement', 'section'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setGlobalRole(r)}
                    className={`rounded border px-1.5 py-1 text-[10px] capitalize ${
                      globalRole === r
                        ? 'border-brand bg-soft font-medium text-brand'
                        : 'border-line bg-surface text-subtle hover:text-ink'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] font-medium text-subtle">2. Assign Component as Global {globalRole}</div>
              <div className="flex flex-wrap gap-1">
                {(project.componentDefinitions || []).map((def) => (
                  <button
                    key={def.id}
                    type="button"
                    onClick={() => actions.assignGlobalComponent(globalRole, def.id)}
                    className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-1 text-[10px] text-ink hover:border-brand"
                  >
                    <Plus className="h-2.5 w-2.5 text-brand" />
                    {def.name}
                  </button>
                ))}
              </div>
            </div>

            {(project.globals?.globalAssignments || []).length > 0 && (
              <div className="space-y-1.5 border-t border-rule pt-2">
                <div className="text-[10px] font-medium text-ink">Active Assignments</div>
                {(project.globals?.globalAssignments || []).map((assign) => {
                  const def = (project.componentDefinitions || []).find((d) => d.id === assign.componentId);
                  return (
                    <div key={assign.id} className="space-y-1.5 rounded border border-line bg-raised/50 p-2 text-[10px]">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex min-w-0 items-center gap-1">
                          <Box className="h-3 w-3 shrink-0 text-brand" />
                          <span className="rounded bg-brand/10 px-1 py-0.5 text-[9px] font-semibold uppercase text-brand">
                            {assign.role}
                          </span>
                          <span className="truncate font-medium text-ink">{def?.name || 'Missing Component'}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <label className="inline-flex items-center gap-1 text-[9px] text-subtle">
                            <input
                              type="checkbox"
                              checked={assign.enabled}
                              onChange={(e) => actions.toggleGlobalAssignment(assign.id, e.target.checked)}
                              className="h-3 w-3 accent-brand"
                            />
                            On
                          </label>
                          {def && (
                            <button
                              type="button"
                              aria-label={`Edit global ${assign.role}`}
                              onClick={() => actions.enterComponentEditMode(def.id)}
                              className="rounded border border-line bg-surface p-0.5 text-brand"
                            >
                              <Edit3 className="h-2.5 w-2.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={`Remove global ${assign.role}`}
                            onClick={() => actions.removeGlobalAssignment(assign.id)}
                            className="rounded border border-line bg-surface p-0.5 text-subtle hover:text-negative"
                          >
                            <Trash2 className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      </div>
                      {project.pages.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 border-t border-rule/60 pt-1 text-[9px] text-subtle">
                          <span>Exclude on:</span>
                          {project.pages.map((pg) => {
                            const excluded = (assign.excludedPageIds || []).includes(pg.id);
                            return (
                              <label key={pg.id} className="inline-flex items-center gap-0.5">
                                <input
                                  type="checkbox"
                                  checked={excluded}
                                  onChange={() => actions.toggleGlobalPageExclusion(assign.id, pg.id)}
                                  className="h-2.5 w-2.5 accent-brand"
                                />
                                {pg.name}
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Section>

      <Section title="Design System Presets">
        <div className="grid grid-cols-2 gap-1.5">
          {themePresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => updateTheme(preset.theme)}
              className="flex items-center gap-2 rounded-md border border-line bg-surface p-2 text-left text-[11px] hover:bg-raised"
            >
              <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-line" style={{ background: preset.theme.primary }} />
              <span className="truncate text-ink">{preset.name}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Theme Tokens">
        <ColourRow label="Primary" value={project.theme.primary} onChange={(v) => updateTheme({ primary: v })} />
        <ColourRow label="Background" value={project.theme.background} onChange={(v) => updateTheme({ background: v })} />
        <ColourRow label="Surface" value={project.theme.surface} onChange={(v) => updateTheme({ surface: v })} />
        <ColourRow label="Text" value={project.theme.text} onChange={(v) => updateTheme({ text: v })} />
        <ColourRow label="Muted" value={project.theme.muted} onChange={(v) => updateTheme({ muted: v })} />
        <Field label="Max Width (px)" value={String(project.theme.maxWidth)} onChange={(v) => updateTheme({ maxWidth: Number(v) || 1120 })} />
        <Field label="Corner Radius (px)" value={String(project.theme.radius)} onChange={(v) => updateTheme({ radius: Number(v) || 0 })} />

        <div className="space-y-1">
          <span className="block text-[11px] text-subtle">Font Family</span>
          <div className="flex flex-wrap gap-1">
            {fontLibrary.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => updateTheme({ font: f, headingFont: f })}
                className={`rounded border px-2 py-1 text-[10px] ${project.theme.font === f ? 'border-brand bg-soft text-brand' : 'border-line text-subtle'}`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <span className="block text-[11px] text-subtle">Button Shape</span>
          <div className="flex gap-1">
            {(['solid', 'outline', 'pill'] as const).map((shape) => (
              <button
                key={shape}
                type="button"
                onClick={() => updateTheme({ buttonStyle: shape })}
                className={`h-7 flex-1 rounded border text-[11px] ${project.theme.buttonStyle === shape ? 'border-brand bg-soft text-brand' : 'border-line text-subtle'}`}
              >
                {shape}
              </button>
            ))}
          </div>
        </div>
      </Section>

      <Section title="Multi-Language Translation">
        <div className="flex flex-wrap gap-1">
          {supportedLanguages.map((lang) => {
            const enabled = project.languages.enabledLangs.includes(lang.code);
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => {
                  if (!enabled) {
                    updateProject((c) => autoTranslateProject(c, lang.code));
                  }
                  setActiveLang(lang.code);
                }}
                className={`inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] ${
                  activeLang === lang.code
                    ? 'border-brand bg-soft font-medium text-brand'
                    : enabled
                    ? 'border-line bg-surface text-ink'
                    : 'border-dashed border-line text-subtle'
                }`}
              >
                <Globe className="h-3 w-3" /> {lang.name}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => updateProject((c) => autoTranslateProject(c, activeLang))}
          className="h-7 w-full rounded border border-line text-[11px] text-ink hover:bg-raised"
        >
          Auto-translate blocks to {activeLang.toUpperCase()}
        </button>
      </Section>

      <Section title="GDPR & Cookie Banner">
        <label className="flex items-center justify-between text-[12px] text-ink">
          Enable Cookie Consent
          <input
            type="checkbox"
            checked={project.cookies.enabled}
            onChange={(e) => updateProject((c) => ({ ...c, cookies: { ...c.cookies, enabled: e.target.checked } }))}
            className="h-4 w-4 accent-brand"
          />
        </label>
        <Field
          label="Banner Message"
          value={project.cookies.bannerText}
          onChange={(v) => updateProject((c) => ({ ...c, cookies: { ...c.cookies, bannerText: v } }))}
          multiline
        />
      </Section>

      <Section title="Custom Domain (Backend Required)">
        <Field
          label="Domain Name"
          value={project.customDomain.domain}
          placeholder="www.yourdomain.com"
          onChange={(v) =>
            updateProject((c) => ({
              ...c,
              customDomain: { ...c.customDomain, domain: v, status: v ? 'ready_for_backend' : 'unverified' },
            }))
          }
        />
        <p className="text-[11px] text-subtle">
          Status: {project.customDomain.domain ? 'Saved as local metadata only (Backend required: does not provision DNS or SSL)' : 'Not configured'}
        </p>
      </Section>

      <Section title="Project Backup">
        <button type="button" onClick={download} className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] text-ink hover:bg-raised">
          <Download className="h-3.5 w-3.5" /> Download JSON
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] text-ink hover:bg-raised">
          <Upload className="h-3.5 w-3.5" /> Import JSON
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (file) importProject(await file.text());
            event.target.value = '';
          }}
        />
        <button type="button" onClick={resetProject} className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] text-subtle hover:bg-raised">
          Reset to starter site
        </button>
      </Section>
    </div>
  );
}
