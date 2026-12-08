"use client";

import { useContext, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft, Code, Download, Monitor, Tablet, Smartphone, LogOut, Sparkles,
  Undo2, Redo2, Eye, Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Icons } from '@/components/icons';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useAuth, useUser } from '@/firebase';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import AuthDialog from './auth-dialog';
import { EditorContext } from '@/contexts/editor-context';
import { generateSite } from '@/lib/editor-export';
import type { PreviewDevice } from '@/lib/editor-types';
import { useToast } from '@/hooks/use-toast';

const devices: { id: PreviewDevice; label: string; icon: typeof Monitor }[] = [
  { id: 'desktop', label: 'Desktop', icon: Monitor },
  { id: 'tablet', label: 'Tablet', icon: Tablet },
  { id: 'mobile', label: 'Mobile', icon: Smartphone },
];

export default function EditorHeader() {
  const context = useContext(EditorContext);
  const auth = useAuth();
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();
  const [isAuthDialogOpen, setIsAuthDialogOpen] = useState(false);

  const downloadSite = async () => {
    if (!context) return;
    const files = generateSite(context.project);
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    Object.entries(files).forEach(([name, content]) => zip.file(name, content));
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${context.project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'site'}.zip`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Site exported', description: `${Object.keys(files).length} files ready to upload to any static host.` });
  };

  const downloadProject = () => {
    if (!context) return;
    const blob = new Blob([context.exportProject()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'canvascraft-project.json';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (!context) return null;
  const {
    project, activePage, setActivePage, addPage, device, setDevice, preview, setPreview,
    setIsAiGeneratorOpen, undo, redo, canUndo, canRedo, saveState,
  } = context;

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-3 px-3">
      <div className="flex min-w-0 items-center gap-2">
        <Button variant="ghost" size="icon" className="h-8 w-8 text-subtle hover:text-ink" asChild>
          <Link href="/" aria-label="Back to home"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <Icons.logo className="hidden h-5 w-5 shrink-0 text-brand sm:block" />
        <h1 className="min-w-[76px] truncate text-[14px] font-medium text-ink sm:max-w-[140px] sm:text-[16px] lg:max-w-[220px]">{project.name}</h1>
        <select
          aria-label="Current page"
          value={activePage.id}
          onChange={(event) => setActivePage(event.target.value)}
          className="hidden h-8 max-w-[120px] rounded-md border border-line bg-surface px-2 text-[12px] text-ink outline-none sm:block"
        >
          {project.pages.map((page) => <option key={page.id} value={page.id}>{page.name}</option>)}
        </select>
        <button type="button" onClick={addPage} title="Add page" aria-label="Add page"
          className="flex h-8 w-8 items-center justify-center rounded-md border border-line text-subtle hover:text-ink"><Plus className="h-4 w-4" /></button>
      </div>

      <div className="hidden items-center gap-1 lg:flex">
        <button type="button" aria-label="Undo" title="Undo" disabled={!canUndo} onClick={undo} className="flex h-8 w-8 items-center justify-center rounded-md text-subtle hover:text-ink disabled:opacity-30"><Undo2 className="h-4 w-4" /></button>
        <button type="button" aria-label="Redo" title="Redo" disabled={!canRedo} onClick={redo} className="flex h-8 w-8 items-center justify-center rounded-md text-subtle hover:text-ink disabled:opacity-30"><Redo2 className="h-4 w-4" /></button>
        <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
        <div className="flex items-center gap-1" role="group" aria-label="Preview device">
          {devices.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" title={label} aria-label={label} aria-pressed={device === id} onClick={() => setDevice(id)}
              className={`flex h-8 w-9 items-center justify-center rounded-t border-b-2 transition-colors ${device === id ? 'border-brand text-ink' : 'border-transparent text-subtle hover:text-ink'}`}>
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <span className="hidden text-[11px] text-subtle xl:inline">{saveState === 'saving' ? 'Saving…' : 'Saved locally'}</span>
        <Button variant="ghost" size="sm" className="hidden h-8 gap-1.5 px-2 text-[13px] lg:inline-flex" onClick={() => setIsAiGeneratorOpen(true)}>
          <Sparkles className="h-4 w-4" /> Generate
        </Button>
        <Button variant="outline" size="sm" className="h-8 gap-1.5 px-2.5 text-[13px]" onClick={() => setPreview(!preview)}>
          <Eye className="h-4 w-4" /> {preview ? 'Edit' : 'Preview'}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="hidden h-8 gap-1.5 px-2.5 text-[13px] md:inline-flex">
              <Code className="h-4 w-4" /> Export
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={downloadSite}><Download className="mr-2 h-4 w-4" /> Download website ZIP</DropdownMenuItem>
            <DropdownMenuItem onSelect={downloadProject}><Download className="mr-2 h-4 w-4" /> Download project JSON</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button size="sm" className="h-8 px-3 text-[13px]" onClick={downloadSite}>Publish</Button>
        <span className="hidden h-5 w-px bg-line sm:block" aria-hidden="true" />
        {isUserLoading ? (
          <div className="loading-skeleton h-8 w-8 rounded-full bg-active" aria-label="Loading account" />
        ) : user ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" aria-label="Account menu" className="rounded-full">
                <Avatar className="h-8 w-8"><AvatarImage src={user.photoURL ?? undefined} /><AvatarFallback className="text-[11px]">{user.displayName?.[0] || user.email?.[0] || 'U'}</AvatarFallback></Avatar>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem className="flex flex-col items-start gap-0.5">
                <span className="text-[13px] font-medium">{user.displayName || 'User'}</span>
                <span className="text-[11px] text-subtle">{user.email}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => auth?.signOut()}><LogOut className="mr-2 h-4 w-4" /> Logout</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Button variant="outline" size="sm" className="h-8 px-3 text-[13px]" onClick={() => setIsAuthDialogOpen(true)}>Login</Button>
        )}
      </div>
      <AuthDialog open={isAuthDialogOpen} onOpenChange={setIsAuthDialogOpen} />
    </header>
  );
}
