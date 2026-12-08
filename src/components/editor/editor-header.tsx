"use client";

import { useContext } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  Code,
  Download,
  Eye,
  LayoutGrid,
  Monitor,
  Play,
  Plus,
  Redo2,
  Rocket,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
  Undo2,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Icons } from '@/components/icons';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EditorContext } from '@/contexts/editor-context';
import { generateSite } from '@/lib/editor-export';
import { generateNextJsProject } from '@/lib/nextjs-export';
import type { PreviewDevice, TeamRole } from '@/lib/editor-types';
import { useToast } from '@/hooks/use-toast';
import { resolveProjectAssetsForPortableExport } from '@/features/assets/asset-resolver';
import { exportPortableProjectPackage } from '@/features/portability/package-codec';

const devices: { id: PreviewDevice; label: string; icon: typeof Monitor }[] = [
  { id: 'desktop', label: 'Desktop', icon: Monitor },
  { id: 'tablet', label: 'Tablet', icon: Tablet },
  { id: 'mobile', label: 'Mobile', icon: Smartphone },
];

const roles: TeamRole[] = ['admin', 'editor', 'designer', 'client'];

export default function EditorHeader() {
  const context = useContext(EditorContext);
  const { toast } = useToast();

  if (!context) return null;
  const {
    project,
    activePage,
    setActivePage,
    addPage,
    device,
    setDevice,
    preview,
    setPreview,
    setInspectorTab,
    undo,
    redo,
    canUndo,
    canRedo,
    saveState,
    saveError,
    saveNow,
    retrySave,
    publishSite,
    updateProject,
    peers,
  } = context;

  const downloadZip = async (files: Record<string, string>, suffix: string) => {
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    Object.entries(files).forEach(([name, content]) => zip.file(name, content));
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'site'}-${suffix}.zip`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Export ready', description: `${Object.keys(files).length} files packaged in ZIP.` });
  };

  const downloadProjectJson = () => {
    const blob = new Blob([context.exportProject()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${project.subdomain || 'site'}.canvascraft.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface px-3">
      <div className="flex min-w-0 items-center gap-2">
        <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2 text-[12px] text-subtle hover:text-ink" asChild>
          <Link href="/dashboard" title="All Sites & Business Suite">
            <LayoutGrid className="h-4 w-4" />
            <span className="hidden sm:inline">Dashboard</span>
          </Link>
        </Button>
        <Icons.logo className="hidden h-5 w-5 shrink-0 text-brand sm:block" />
        <h1 className="max-w-[140px] truncate text-[14px] font-medium text-ink">{project.name}</h1>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Current page"
              className="hidden h-8 items-center gap-1.5 rounded-md border border-line bg-raised px-2.5 text-[12px] text-ink hover:bg-soft sm:inline-flex"
            >
              <span className="max-w-[90px] truncate">{activePage.name}</span>
              <ChevronDown className="h-3.5 w-3.5 text-subtle" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {project.pages.map((page) => (
              <DropdownMenuItem key={page.id} onSelect={() => setActivePage(page.id)}>
                {page.name} <span className="ml-auto pl-4 text-[11px] text-subtle">/{page.slug}</span>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={addPage}>
              <Plus className="mr-2 h-3.5 w-3.5" /> Add new page
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <button
          type="button"
          onClick={addPage}
          title="Add page"
          aria-label="Add page"
          className="flex h-8 w-8 items-center justify-center rounded-md border border-line text-subtle hover:text-ink"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      <div className="hidden items-center gap-1 lg:flex">
        <button type="button" aria-label="Undo" title="Undo" disabled={!canUndo} onClick={undo} className="flex h-8 w-8 items-center justify-center rounded-md text-subtle hover:text-ink disabled:opacity-30">
          <Undo2 className="h-4 w-4" />
        </button>
        <button type="button" aria-label="Redo" title="Redo" disabled={!canRedo} onClick={redo} className="flex h-8 w-8 items-center justify-center rounded-md text-subtle hover:text-ink disabled:opacity-30">
          <Redo2 className="h-4 w-4" />
        </button>
        <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
        <div className="flex items-center gap-0.5" role="group" aria-label="Preview device">
          {devices.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              title={label}
              aria-label={label}
              aria-pressed={device === id}
              onClick={() => setDevice(id)}
              className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                device === id ? 'bg-soft text-brand' : 'text-subtle hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <div className="hidden items-center gap-1.5 xl:flex">
          <span
            className={`text-[11px] ${saveState === 'error' ? 'text-red-600' : 'text-subtle'}`}
            role="status"
            title={saveState === 'error' ? saveError ?? 'Autosave failed.' : 'Saved locally in browser IndexedDB'}
          >
            {saveState === 'saving'
              ? 'Saving...'
              : saveState === 'unsaved'
                ? 'Unsaved changes'
                : saveState === 'error'
                  ? 'Save failed'
                  : 'Saved locally (IDB)'}
          </span>
          {saveState === 'error' && (
            <button
              type="button"
              onClick={() => void retrySave()}
              className="rounded border border-red-300 bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700 hover:bg-red-100"
            >
              Retry
            </button>
          )}
          {saveState === 'unsaved' && (
            <button
              type="button"
              onClick={() => void saveNow()}
              title="Save now (Ctrl/Cmd+S)"
              className="rounded border border-line bg-raised px-1.5 py-0.5 text-[10px] text-ink hover:bg-soft"
            >
              Save
            </button>
          )}
        </div>

        {peers.length > 0 && (
          <span
            className="hidden items-center gap-1 rounded-full border border-line bg-soft px-2 py-0.5 text-[11px] text-brand md:inline-flex"
            title="Same-browser tab sync via BroadcastChannel (not remote collaboration)"
          >
            <Users className="h-3 w-3" /> Same-browser sync ({peers.length + 1})
          </span>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="hidden h-8 gap-1 px-2 text-[11px] text-subtle xl:inline-flex">
              Role: {project.activeRole}
              <ChevronDown className="h-3 w-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {roles.map((r) => (
              <DropdownMenuItem key={r} onSelect={() => updateProject((c) => ({ ...c, activeRole: r }))}>
                Switch to {r.toUpperCase()}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          variant="ghost"
          size="sm"
          className="h-8 gap-1 px-2 text-[12px] text-ink"
          onClick={() => setInspectorTab('ai')}
        >
          <Sparkles className="h-3.5 w-3.5 text-brand" /> <span className="hidden sm:inline">AI Copilot</span>
        </Button>

        <Button
          variant="ghost"
          size="sm"
          className="hidden h-8 gap-1 px-2 text-[12px] text-ink md:inline-flex"
          onClick={() => setInspectorTab('tester')}
        >
          <ShieldCheck className="h-3.5 w-3.5 text-brand" /> Test
        </Button>

        <Button variant="outline" size="sm" className="h-8 gap-1 px-2 text-[12px]" onClick={() => setPreview(!preview)}>
          <Eye className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{preview ? 'Edit' : 'Preview'}</span>
        </Button>

        <Button variant="outline" size="sm" className="hidden h-8 gap-1 px-2 text-[12px] lg:inline-flex" asChild>
          <Link href={`/staging/${project.id}`} target="_blank">
            <Play className="h-3.5 w-3.5" /> Staging
          </Link>
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="hidden h-8 gap-1 px-2 text-[12px] md:inline-flex">
              <Code className="h-3.5 w-3.5" /> Export
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onSelect={async () => {
                const resolved = await resolveProjectAssetsForPortableExport(project);
                await downloadZip(generateSite(resolved.project), 'static-html');
              }}
            >
              <Download className="mr-2 h-4 w-4" /> Static HTML / CSS / JS (.zip)
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={async () => {
                const resolved = await resolveProjectAssetsForPortableExport(project);
                await downloadZip(generateNextJsProject(resolved.project), 'nextjs-react');
              }}
            >
              <Download className="mr-2 h-4 w-4" /> Next.js + Tailwind React (.zip)
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={async () => {
                const res = await exportPortableProjectPackage(project, { mode: 'backup' });
                if (!res.ok || !res.blob) {
                  toast({ variant: 'destructive', title: 'Export failed', description: res.error });
                  return;
                }
                const url = URL.createObjectURL(res.blob);
                const anchor = document.createElement('a');
                anchor.href = url;
                anchor.download = res.fileName || 'project.canvascraft.zip';
                anchor.click();
                URL.revokeObjectURL(url);
                toast({
                  title: 'Portable package ready',
                  description: `${res.manifest?.includedAssets.length || 0} asset(s), ${res.manifest?.includedVersionIds.length || 0} version(s).`,
                });
              }}
            >
              <Download className="mr-2 h-4 w-4" /> Portable Package (.canvascraft.zip)
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={downloadProjectJson}>
              <Download className="mr-2 h-4 w-4" /> Project JSON
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Button size="sm" onClick={publishSite} title="Save a local published snapshot in browser IndexedDB" className="h-8 gap-1 bg-brand px-2.5 text-[12px] text-white">
          <Rocket className="h-3.5 w-3.5" /> Publish
        </Button>
      </div>
    </header>
  );
}
