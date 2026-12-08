"use client";

import { useContext, useState } from 'react';
import {
  CopyPlus,
  Download,
  Edit3,
  GitCompare,
  History,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';
import type { SiteProject, SiteVersion } from '@/lib/editor-types';
import { storage } from '@/lib/storage/idb';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import {
  diffProjectVersions,
  restoreVersionAsNewProject,
  type VersionDiffSummary,
} from '@/features/versions/version-manager';
import {
  exportPortableProjectPackage,
  importPortableProjectPackage,
} from '@/features/portability/package-codec';
import { saveProjectAsCustomTemplate } from '@/features/templates/custom-templates';

export function VersionHistorySection() {
  const context = useContext(EditorContext);
  const { toast } = useToast();
  const [label, setLabel] = useState('');
  const [desc, setDesc] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [compareModal, setCompareModal] = useState<{ version: SiteVersion; diff: VersionDiffSummary } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<SiteVersion | null>(null);
  const [busy, setBusy] = useState(false);

  if (!context) return null;
  const { project, versions, saveVersion, restoreVersion } = context;

  const handleSaveSnapshot = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await saveVersion(label.trim() || `Version ${versions.length + 1}`, desc.trim() || undefined);
      setLabel('');
      setDesc('');
    } finally {
      setBusy(false);
    }
  };

  const handleCompare = (ver: SiteVersion) => {
    try {
      const parsed = JSON.parse(ver.projectSnapshot) as SiteProject;
      const diff = diffProjectVersions(parsed, project);
      setCompareModal({ version: ver, diff });
    } catch {
      toast({ variant: 'destructive', title: 'Compare failed', description: 'Version snapshot JSON is invalid.' });
    }
  };

  const handleRestoreAsNew = async (ver: SiteVersion) => {
    const res = await restoreVersionAsNewProject(ver);
    if (!res.ok || !res.project) {
      toast({ variant: 'destructive', title: 'Restore failed', description: res.error });
      return;
    }
    toast({
      title: 'Restored as new project',
      description: `Created "${res.project.name}" in Dashboard.`,
    });
  };

  const handleExportPackage = async (mode: 'design' | 'backup' | 'template') => {
    const res = await exportPortableProjectPackage(project, { mode });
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
      title: 'Portable package exported',
      description: `${res.manifest?.includedAssets.length || 0} asset(s), ${res.manifest?.includedVersionIds.length || 0} version(s).`,
    });
  };

  const handleImportPackage = async (file: File) => {
    const res = await importPortableProjectPackage(file, { targetMode: 'new_project' });
    if (!res.ok || !res.project) {
      toast({ variant: 'destructive', title: 'Package import failed', description: res.error });
      return;
    }
    toast({
      title: 'Package imported as new project',
      description: `Created "${res.project.name}" (${res.importedAssetsCount} assets). Open from Dashboard.`,
    });
  };

  const handleSaveAsTemplate = async () => {
    const res = await saveProjectAsCustomTemplate(project, {
      name: `${project.name} Template`,
      category: project.category || 'Custom',
    });
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Save failed', description: res.error });
      return;
    }
    toast({ title: 'Saved as custom template', description: res.data?.name });
  };

  return (
    <section className="space-y-3 border-b border-rule px-3.5 py-3.5">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
          <History className="h-3.5 w-3.5 text-brand" /> Versions & Portable Backups
        </h3>
        <span className="ui-mono text-[10px] text-subtle">{versions.length} saved</span>
      </div>

      <div className="space-y-1.5 rounded-lg border border-line bg-raised/50 p-2.5">
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Version name (e.g. Before Pricing Redesign)"
          className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px] outline-none focus:border-brand"
        />
        <input
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="Optional description..."
          className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px] outline-none focus:border-brand"
        />
        <Button size="sm" disabled={busy} onClick={() => void handleSaveSnapshot()} className="h-7 w-full gap-1 bg-brand text-[11px] text-white">
          <Save className="h-3 w-3" /> {busy ? 'Saving...' : 'Save Named Version'}
        </Button>
      </div>

      <div className="max-h-60 space-y-1.5 overflow-auto pr-0.5">
        {versions.length === 0 ? (
          <p className="text-[11px] text-subtle">No version snapshots saved yet.</p>
        ) : (
          versions.map((ver) => (
            <div key={ver.id} className="space-y-1 rounded-lg border border-line bg-surface p-2 text-[11px]">
              {renamingId === ver.id ? (
                <div className="flex gap-1">
                  <input
                    value={renameText}
                    onChange={(e) => setRenameText(e.target.value)}
                    className="h-6 min-w-0 flex-1 rounded border border-line px-1.5 text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const updated = { ...ver, label: renameText.trim() || ver.label };
                      await storage.saveVersion(updated);
                      ver.label = updated.label;
                      setRenamingId(null);
                      toast({ title: 'Version renamed' });
                    }}
                    className="rounded bg-brand px-2 text-[10px] text-white"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-ink">{ver.label}</div>
                    <div className="text-[10px] text-subtle">
                      {new Date(ver.createdAt).toLocaleString()} | {ver.snapshotType || 'manual'}
                      {ver.sizeBytes ? ` | ${Math.max(1, Math.round(ver.sizeBytes / 1024))} KB` : ''}
                    </div>
                  </div>
                </div>
              )}
              <div className="flex flex-wrap gap-1 pt-1">
                <button
                  type="button"
                  onClick={() => handleCompare(ver)}
                  className="inline-flex h-6 items-center gap-1 rounded border border-line px-1.5 text-[10px] text-ink hover:bg-raised"
                >
                  <GitCompare className="h-2.5 w-2.5" /> Compare
                </button>
                <button
                  type="button"
                  onClick={() => restoreVersion(ver.id)}
                  className="inline-flex h-6 items-center gap-1 rounded border border-brand/40 bg-soft px-1.5 text-[10px] font-medium text-brand"
                >
                  <RotateCcw className="h-2.5 w-2.5" /> Restore
                </button>
                <button
                  type="button"
                  onClick={() => void handleRestoreAsNew(ver)}
                  className="inline-flex h-6 items-center gap-1 rounded border border-line px-1.5 text-[10px] text-ink hover:bg-raised"
                >
                  <CopyPlus className="h-2.5 w-2.5" /> As New
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRenamingId(ver.id);
                    setRenameText(ver.label);
                  }}
                  title="Rename version"
                  className="inline-flex h-6 items-center rounded border border-line px-1.5 text-subtle hover:text-ink"
                >
                  <Edit3 className="h-2.5 w-2.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(ver)}
                  title="Delete version"
                  className="inline-flex h-6 items-center rounded border border-line px-1.5 text-subtle hover:text-negative"
                >
                  <Trash2 className="h-2.5 w-2.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="space-y-1.5 border-t border-rule pt-2.5">
        <div className="text-[11px] font-medium text-ink">Portable Packages & Templates</div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => void handleExportPackage('design')}
            className="inline-flex h-7 items-center justify-center gap-1 rounded border border-line text-[10px] text-ink hover:bg-raised"
          >
            <Download className="h-3 w-3" /> Design .zip
          </button>
          <button
            type="button"
            onClick={() => void handleExportPackage('backup')}
            className="inline-flex h-7 items-center justify-center gap-1 rounded border border-line text-[10px] text-ink hover:bg-raised"
          >
            <Download className="h-3 w-3" /> Full Backup .zip
          </button>
        </div>
        <button
          type="button"
          onClick={() => void handleSaveAsTemplate()}
          className="inline-flex h-7 w-full items-center justify-center gap-1 rounded border border-line text-[10px] text-ink hover:bg-raised"
        >
          Save Project as Custom Template
        </button>
        <label className="inline-flex h-7 w-full cursor-pointer items-center justify-center gap-1 rounded border border-dashed border-line text-[10px] text-subtle hover:border-brand hover:text-ink">
          <Upload className="h-3 w-3" /> Import .canvascraft.zip Package
          <input
            type="file"
            accept=".zip,.canvascraft.zip"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportPackage(f);
              e.target.value = '';
            }}
          />
        </label>
      </div>

      {compareModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4" role="dialog" aria-modal="true">
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-xl">
            <div className="flex h-12 items-center justify-between border-b border-rule px-4">
              <strong className="text-[13px] text-ink">Compare: &quot;{compareModal.version.label}&quot; vs Current</strong>
              <button type="button" onClick={() => setCompareModal(null)} className="text-subtle hover:text-ink">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-2.5 overflow-auto p-4 text-[12px]">
              <div className="rounded-lg border border-rule bg-raised/50 p-2.5">
                Total structural differences: <strong>{compareModal.diff.totalChanges}</strong>
              </div>
              {compareModal.diff.settingsChanged.length > 0 && (
                <div>Settings changed: {compareModal.diff.settingsChanged.join(', ')}</div>
              )}
              {compareModal.diff.homepageChanged && (
                <div>Homepage changed: {compareModal.diff.homepageChanged.from} -&gt; {compareModal.diff.homepageChanged.to}</div>
              )}
              {compareModal.diff.addedPages.length > 0 && (
                <div className="text-emerald-700">Added pages: {compareModal.diff.addedPages.map((p) => p.name).join(', ')}</div>
              )}
              {compareModal.diff.removedPages.length > 0 && (
                <div className="text-red-700">Removed pages: {compareModal.diff.removedPages.map((p) => p.name).join(', ')}</div>
              )}
              {compareModal.diff.modifiedPages.map((mp) => (
                <div key={mp.id} className="rounded border border-rule p-2 text-[11px]">
                  <strong>{mp.name}</strong>: +{mp.addedBlocks} / -{mp.removedBlocks} / ~{mp.modifiedBlocks} blocks
                </div>
              ))}
              {compareModal.diff.addedComponents.length + compareModal.diff.removedComponents.length + compareModal.diff.modifiedComponents.length > 0 && (
                <div className="text-[11px]">
                  Components changed: {[...compareModal.diff.addedComponents, ...compareModal.diff.modifiedComponents, ...compareModal.diff.removedComponents].join(', ')}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-rule px-4 py-2.5">
              <Button variant="outline" onClick={() => setCompareModal(null)} className="h-8 text-[12px]">Close</Button>
              <Button
                onClick={() => {
                  const id = compareModal.version.id;
                  setCompareModal(null);
                  restoreVersion(id);
                }}
                className="h-8 bg-brand text-[12px] text-white"
              >
                Restore This Version
              </Button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5 shadow-xl">
            <h3 className="text-[14px] font-semibold text-ink">Delete Version Snapshot?</h3>
            <p className="mt-1.5 text-[12px] text-subtle">
              Remove &quot;{confirmDelete.label}&quot; permanently from IndexedDB?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirmDelete(null)} className="h-8 text-[12px]">Cancel</Button>
              <Button
                variant="destructive"
                onClick={async () => {
                  await storage.deleteVersion(confirmDelete.id);
                  setConfirmDelete(null);
                  toast({ title: 'Version deleted' });
                }}
                className="h-8 text-[12px]"
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
