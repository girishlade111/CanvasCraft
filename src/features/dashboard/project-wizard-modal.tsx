"use client";

import { useState } from 'react';
import { FilePlus2, FolderOpen, LayoutTemplate, Sparkles, Upload, X } from 'lucide-react';
import type { CustomSiteTemplate, ProjectFolder } from '@/lib/editor-types';
import { starterProject, uid } from '@/lib/editor-data';
import { normalizeProject } from '@/lib/project-schema';
import { storage } from '@/lib/storage/idb';
import { buildProjectMetadata } from '@/features/projects/metadata';
import { createProjectAndPersist, sanitizeProjectForDuplication } from '@/features/projects/lifecycle';
import { generateProjectSchematicThumbnail } from '@/features/projects/thumbnail';
import { FULL_SITE_TEMPLATES, FULL_SITE_TEMPLATE_CATEGORIES } from '@/features/templates/template-catalog';
import { instantiateBuiltInTemplate, instantiateCustomTemplate } from '@/features/templates/custom-templates';
import { importPortableProjectPackage } from '@/features/portability/package-codec';
import { Button } from '@/components/ui/button';

const PROJECT_CATEGORIES = [
  'Business',
  'Personal & Portfolio',
  'SaaS & Technology',
  'Agency',
  'Blog & Content',
  'Local Services',
  'Commerce Demonstration',
  'Event & Community',
  'Other',
];

type WizardMode = 'blank' | 'starter' | 'template' | 'custom_template' | 'import';

export function ProjectWizardModal({
  open,
  onClose,
  folders,
  customTemplates,
  initialFolderId,
  initialTemplateId,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  folders: ProjectFolder[];
  customTemplates: CustomSiteTemplate[];
  initialFolderId?: string | null;
  initialTemplateId?: string | null;
  onCreated: (siteId: string, openEditor: boolean) => Promise<void>;
}) {
  const [mode, setMode] = useState<WizardMode>(initialTemplateId ? 'template' : 'starter');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Business');
  const [folderId, setFolderId] = useState<string | null>(initialFolderId ?? null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    initialTemplateId || FULL_SITE_TEMPLATES[0]?.id || ''
  );
  const [selectedCustomTplId, setSelectedCustomTplId] = useState<string>(customTemplates[0]?.id || '');
  const [tplCategory, setTplCategory] = useState<string>('All');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const visibleBuiltIn = FULL_SITE_TEMPLATES.filter(
    (t) => tplCategory === 'All' || t.category === tplCategory
  );

  const handleSubmit = async (openEditorAfter: boolean) => {
    if (busy) return;
    setError(null);
    setBusy(true);

    try {
      if (mode === 'import') {
        if (!importFile) {
          setError('Choose a .canvascraft.zip package or .json project file first.');
          return;
        }
        if (importFile.name.toLowerCase().endsWith('.json')) {
          const text = await importFile.text();
          let parsed: unknown;
          try {
            parsed = JSON.parse(text);
          } catch {
            setError('Selected JSON file is not valid JSON.');
            return;
          }
          const norm = normalizeProject(parsed, starterProject('Imported Site'));
          if (norm.fatal) {
            setError(norm.issues[0]?.message || 'Imported JSON failed project validation.');
            return;
          }
          const fresh = sanitizeProjectForDuplication(norm.project, name.trim() || norm.project.name);
          const now = Date.now();
          const meta = buildProjectMetadata(fresh, {
            folderId,
            category: category || fresh.category || 'Website',
            description: description.trim() || fresh.description || '',
            createdAt: now,
            updatedAt: now,
            lastOpenedAt: now,
            thumbnail: generateProjectSchematicThumbnail(fresh),
          });
          const res = await storage.saveSiteWithMeta(fresh, meta);
          if (!res.ok) {
            setError(res.error || 'Could not save imported project.');
            return;
          }
          await onCreated(fresh.id, openEditorAfter);
          onClose();
          return;
        }

        const res = await importPortableProjectPackage(importFile, {
          targetMode: 'new_project',
          folderId,
        });
        if (!res.ok || !res.project) {
          setError(res.error || 'Package import failed.');
          return;
        }
        await onCreated(res.project.id, openEditorAfter);
        onClose();
        return;
      }

      const cleanName = name.trim();
      if (!cleanName) {
        setError('Please enter a website name.');
        return;
      }

      if (mode === 'template') {
        const res = await instantiateBuiltInTemplate(selectedTemplateId, {
          name: cleanName,
          description,
          folderId,
        });
        if (!res.ok || !res.data) {
          setError(res.error || 'Could not create site from template.');
          return;
        }
        await onCreated(res.data.project.id, openEditorAfter);
        onClose();
        return;
      }

      if (mode === 'custom_template') {
        const res = await instantiateCustomTemplate(selectedCustomTplId, {
          name: cleanName,
          description,
          folderId,
        });
        if (!res.ok || !res.data) {
          setError(res.error || 'Could not create site from custom template.');
          return;
        }
        await onCreated(res.data.project.id, openEditorAfter);
        onClose();
        return;
      }

      const res = await createProjectAndPersist({
        mode: mode === 'blank' ? 'blank' : 'starter',
        name: cleanName,
        description,
        category,
        folderId,
      });
      if (!res.ok || !res.data) {
        setError(res.error || 'Could not create website.');
        return;
      }
      await onCreated(res.data.project.id, openEditorAfter);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4" role="dialog" aria-modal="true" aria-labelledby="wizard-title">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-xl">
        <div className="flex h-13 shrink-0 items-center justify-between border-b border-rule px-5">
          <div>
            <h2 id="wizard-title" className="text-[15px] font-semibold text-ink">
              Create Website Project
            </h2>
            <p className="text-[11px] text-subtle">Stored locally in browser IndexedDB</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wizard"
            className="flex h-8 w-8 items-center justify-center rounded-md text-subtle hover:bg-raised hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-auto p-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[
              { id: 'starter' as const, label: 'Starter Site', icon: Sparkles },
              { id: 'blank' as const, label: 'Blank Canvas', icon: FilePlus2 },
              { id: 'template' as const, label: 'Full Template', icon: LayoutTemplate },
              { id: 'custom_template' as const, label: 'My Templates', icon: FolderOpen },
              { id: 'import' as const, label: 'Import Package', icon: Upload },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setMode(id);
                  setError(null);
                }}
                className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center text-[12px] transition-colors ${
                  mode === id
                    ? 'border-brand bg-soft font-medium text-brand'
                    : 'border-line bg-raised/50 text-subtle hover:border-control hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {error && (
            <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-[12px] text-red-900">
              {error}
            </div>
          )}

          {mode !== 'import' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-ink">Website Name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Pune Craft Collective"
                  className="h-9 w-full rounded-lg border border-line bg-raised px-3 text-[13px] outline-none focus:border-brand"
                />
              </label>

              <div className="space-y-1">
                <span className="block text-[11px] font-medium text-ink">Target Folder</span>
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setFolderId(null)}
                    className={`h-8 rounded-md border px-2.5 text-[11px] ${
                      folderId === null ? 'border-brand bg-soft font-medium text-brand' : 'border-line bg-raised text-subtle'
                    }`}
                  >
                    Root
                  </button>
                  {folders.slice(0, 6).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFolderId(f.id)}
                      className={`h-8 rounded-md border px-2.5 text-[11px] ${
                        folderId === f.id ? 'border-brand bg-soft font-medium text-brand' : 'border-line bg-raised text-subtle'
                      }`}
                    >
                      {f.name}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-[11px] font-medium text-ink">Description (optional)</span>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short summary for workspace organization"
                  className="h-9 w-full rounded-lg border border-line bg-raised px-3 text-[13px] outline-none focus:border-brand"
                />
              </label>
            </div>
          )}

          {(mode === 'blank' || mode === 'starter') && (
            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium text-ink">Website Category</span>
              <div className="flex flex-wrap gap-1.5">
                {PROJECT_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`h-7 rounded-md border px-2.5 text-[11px] ${
                      category === cat ? 'border-brand bg-soft font-medium text-brand' : 'border-line bg-surface text-subtle'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === 'template' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1">
                {FULL_SITE_TEMPLATE_CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setTplCategory(c)}
                    className={`h-7 rounded-md border px-2 text-[11px] ${
                      tplCategory === c ? 'border-brand bg-soft font-medium text-brand' : 'border-line bg-raised text-subtle'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="grid max-h-56 gap-2 overflow-auto pr-1 sm:grid-cols-2">
                {visibleBuiltIn.map((tpl) => {
                  const selected = selectedTemplateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setSelectedTemplateId(tpl.id);
                        if (!name.trim()) setName(tpl.name);
                      }}
                      className={`rounded-xl border p-3 text-left transition-colors ${
                        selected ? 'border-brand bg-soft/60 ring-1 ring-brand' : 'border-line bg-surface hover:border-control'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-medium uppercase tracking-wide text-brand">{tpl.category}</span>
                        <span className="text-[10px] text-subtle">{tpl.pageNames.length} pages</span>
                      </div>
                      <div className="mt-1 text-[13px] font-medium text-ink">{tpl.name}</div>
                      <div className="mt-0.5 line-clamp-2 text-[11px] text-subtle">{tpl.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {mode === 'custom_template' && (
            <div className="space-y-2">
              {customTemplates.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line p-6 text-center text-[12px] text-subtle">
                  No custom templates saved yet. Save any existing project as a template from the Dashboard or Editor.
                </div>
              ) : (
                <div className="grid max-h-52 gap-2 overflow-auto sm:grid-cols-2">
                  {customTemplates.map((ct) => (
                    <button
                      key={ct.id}
                      type="button"
                      onClick={() => {
                        setSelectedCustomTplId(ct.id);
                        if (!name.trim()) setName(`${ct.name} Site`);
                      }}
                      className={`rounded-xl border p-3 text-left ${
                        selectedCustomTplId === ct.id ? 'border-brand bg-soft/60 ring-1 ring-brand' : 'border-line bg-surface'
                      }`}
                    >
                      <div className="text-[10px] font-medium uppercase text-brand">{ct.category}</div>
                      <div className="mt-0.5 text-[13px] font-medium text-ink">{ct.name}</div>
                      <div className="mt-0.5 text-[11px] text-subtle">{ct.pageCount} pages</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {mode === 'import' && (
            <div className="space-y-3 rounded-xl border border-dashed border-line bg-raised/40 p-5 text-center">
              <p className="text-[13px] font-medium text-ink">Import Portable Package (.canvascraft.zip) or Project JSON</p>
              <p className="text-[11px] text-subtle">
                Packages are validated for schema integrity, ZIP path safety, checksums, and asset signatures before creating a new local project.
              </p>
              <input
                type="file"
                accept=".zip,.canvascraft.zip,.json,application/json,application/zip"
                onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
                className="mx-auto block text-[12px]"
              />
              {importFile && (
                <div className="text-[11px] text-brand">
                  Selected: {importFile.name} ({Math.max(1, Math.round(importFile.size / 1024))} KB)
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-rule px-5 py-3">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy} className="h-9 text-[12px]">
            Cancel
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy || (mode === 'custom_template' && customTemplates.length === 0)}
            onClick={() => void handleSubmit(false)}
            className="h-9 text-[12px]"
          >
            {busy ? 'Creating...' : 'Create in Dashboard'}
          </Button>
          <Button
            type="button"
            disabled={busy || (mode === 'custom_template' && customTemplates.length === 0)}
            onClick={() => void handleSubmit(true)}
            className="h-9 bg-brand text-[12px] text-white"
          >
            {busy ? 'Creating...' : 'Create & Open Editor'}
          </Button>
        </div>
      </div>
    </div>
  );
}
