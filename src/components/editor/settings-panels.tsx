"use client";

import { useContext, useRef } from 'react';
import { ArrowDown, ArrowUp, Download, Plus, Trash2, Upload } from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';

function Field({ label, value, onChange, multiline, placeholder }: {
  label: string; value: string; onChange: (value: string) => void; multiline?: boolean; placeholder?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[12px] text-subtle">{label}</span>
      {multiline ? (
        <textarea value={value} placeholder={placeholder} rows={3} onChange={(e) => onChange(e.target.value)}
          className="w-full resize-y rounded-md border border-line bg-surface px-2 py-1.5 text-[13px] outline-none focus:border-brand" />
      ) : (
        <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
          className="h-8 w-full rounded-md border border-line bg-surface px-2 text-[13px] outline-none focus:border-brand" />
      )}
    </label>
  );
}

function ColourRow({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="space-y-1.5">
      <span className="block text-[12px] text-subtle">{label}</span>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={label} value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'}
          onChange={(e) => onChange(e.target.value)} className="h-8 w-10 cursor-pointer rounded border border-line bg-surface p-0.5" />
        <input value={value} onChange={(e) => onChange(e.target.value)} className="h-8 min-w-0 flex-1 rounded-md border border-line bg-surface px-2 text-[12px] outline-none focus:border-brand" />
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="border-b border-rule px-4 py-4"><h3 className="mb-3 text-[13px] font-medium text-ink">{title}</h3><div className="space-y-3">{children}</div></section>;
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
              <button type="button" onClick={() => setActivePage(page.id)} className="min-w-0 flex-1 truncate text-left text-[13px] text-ink">{page.name}</button>
              <span className="ui-mono text-[10px] text-subtle">{page.slug}</span>
            </div>
          ))}
        </div>
        <button type="button" onClick={addPage} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] text-ink hover:bg-raised"><Plus className="h-3.5 w-3.5" /> Add page</button>
      </Section>
      <Section title="Page settings">
        <Field label="Page name" value={activePage.name} onChange={(v) => updatePage(activePage.id, { name: v })} />
        <Field label="File name" value={activePage.slug} onChange={(v) => updatePage(activePage.id, { slug: v.toLowerCase().replace(/[^a-z0-9-]/g, '-') || 'page' })} placeholder="about" />
        <Field label="Browser title" value={activePage.title} onChange={(v) => updatePage(activePage.id, { title: v })} />
        <Field label="Description" value={activePage.description} onChange={(v) => updatePage(activePage.id, { description: v })} multiline />
      </Section>
      <Section title="Order and removal">
        <div className="flex gap-2">
          <button type="button" disabled={index === 0} onClick={() => reorderPage(activePage.id, -1)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /> Up</button>
          <button type="button" disabled={index === project.pages.length - 1} onClick={() => reorderPage(activePage.id, 1)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /> Down</button>
        </div>
        <button type="button" disabled={project.pages.length <= 1} onClick={() => deletePage(activePage.id)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] text-negative disabled:opacity-30"><Trash2 className="h-3.5 w-3.5" /> Delete page</button>
      </Section>
    </div>
  );
}

export function SitePanel() {
  const context = useContext(EditorContext);
  if (!context) return null;
  const { project, renameProject, updateTheme, exportProject, importProject, resetProject } = context;
  const fileRef = useRef<HTMLInputElement>(null);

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
      <Section title="Site">
        <Field label="Site name" value={project.name} onChange={renameProject} />
      </Section>
      <Section title="Theme">
        <ColourRow label="Primary" value={project.theme.primary} onChange={(v) => updateTheme({ primary: v })} />
        <ColourRow label="Background" value={project.theme.background} onChange={(v) => updateTheme({ background: v })} />
        <ColourRow label="Surface" value={project.theme.surface} onChange={(v) => updateTheme({ surface: v })} />
        <ColourRow label="Text" value={project.theme.text} onChange={(v) => updateTheme({ text: v })} />
        <ColourRow label="Muted" value={project.theme.muted} onChange={(v) => updateTheme({ muted: v })} />
        <Field label="Content width" value={String(project.theme.maxWidth)} onChange={(v) => updateTheme({ maxWidth: Number(v) || 1120 })} />
        <Field label="Corner radius" value={String(project.theme.radius)} onChange={(v) => updateTheme({ radius: Number(v) || 0 })} />
        <Field label="Font" value={project.theme.font} onChange={(v) => updateTheme({ font: v })} />
      </Section>
      <Section title="Project file">
        <button type="button" onClick={download} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] text-ink hover:bg-raised"><Download className="h-3.5 w-3.5" /> Download project JSON</button>
        <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] text-ink hover:bg-raised"><Upload className="h-3.5 w-3.5" /> Import project JSON</button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={async (event) => {
          const file = event.target.files?.[0];
          if (file) importProject(await file.text());
          event.target.value = '';
        }} />
        <button type="button" onClick={resetProject} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] text-subtle hover:bg-raised">Reset to starter site</button>
        <p className="text-[12px] leading-[1.5] text-subtle">Projects autosave in this browser. Download a JSON file to move a site to another machine.</p>
      </Section>
    </div>
  );
}
