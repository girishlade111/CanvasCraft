"use client";

import Link from 'next/link';
import { useContext, useEffect, useState } from 'react';
import { ArrowLeft, Code, Download, Monitor, Tablet, Smartphone, LogOut, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Icons } from '@/components/icons';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useAuth, useUser } from '@/firebase';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import AuthDialog from './auth-dialog';
import { EditorContext, type PreviewDevice } from '@/contexts/editor-context';

const devices: { id: PreviewDevice; label: string; icon: typeof Monitor }[] = [
  { id: 'desktop', label: 'Desktop', icon: Monitor },
  { id: 'tablet', label: 'Tablet', icon: Tablet },
  { id: 'mobile', label: 'Mobile', icon: Smartphone },
];

export default function EditorHeader() {
  const auth = useAuth();
  const { user, isUserLoading } = useUser();
  const context = useContext(EditorContext);
  const [isAuthDialogOpen, setIsAuthDialogOpen] = useState(false);
  const [siteName, setSiteName] = useState('Untitled site');

  useEffect(() => {
    const name = new URLSearchParams(window.location.search).get('name');
    if (name) setSiteName(name);
  }, []);

  const initials = (value: string | null | undefined) =>
    value?.split(' ').map((part) => part[0]).join('') || 'U';

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-3 px-3">
      <div className="flex min-w-0 items-center gap-3">
        <Button variant="ghost" size="icon" className="h-8 w-8 text-subtle hover:text-ink" asChild>
          <Link href="/" aria-label="Back to home"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <Icons.logo className="hidden h-5 w-5 shrink-0 text-brand sm:block" />
        <h1 className="min-w-[80px] truncate text-[18px] font-medium text-ink">{siteName}</h1>
        <span className="ui-mono hidden rounded bg-active px-1.5 py-0.5 text-[10px] text-subtle sm:inline">draft</span>
      </div>

      <div className="hidden items-center gap-1 md:flex" role="group" aria-label="Preview device">
        {devices.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={context?.device === id}
            onClick={() => context?.setDevice(id)}
            className={`flex h-8 w-9 items-center justify-center rounded-t border-b-2 transition-colors ${
              context?.device === id ? 'border-brand text-ink' : 'border-transparent text-subtle hover:text-ink'
            }`}
          >
            <Icon className="h-4 w-4" />
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" className="hidden h-8 gap-1.5 px-2 text-[13px] lg:inline-flex" onClick={() => context?.setIsAiGeneratorOpen(true)}>
          <Sparkles className="h-4 w-4" /> <span className="hidden lg:inline">Generate</span>
        </Button>
        <span className="hidden h-5 w-px bg-line sm:block" aria-hidden="true" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="hidden h-8 gap-1.5 px-2.5 text-[13px] lg:inline-flex">
              <Code className="h-4 w-4" /> Export
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem><Download className="mr-2 h-4 w-4" /> Download as ZIP</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button size="sm" className="h-8 px-3 text-[13px]">Publish</Button>
        <span className="hidden h-5 w-px bg-line sm:block" aria-hidden="true" />

        {isUserLoading ? (
          <div className="loading-skeleton h-8 w-8 rounded-full bg-active" aria-label="Loading account" />
        ) : user ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" aria-label="Account menu" className="rounded-full">
                <Avatar className="h-8 w-8">
                  <AvatarImage src={user.photoURL ?? undefined} />
                  <AvatarFallback className="text-[11px]">{initials(user.displayName || user.email)}</AvatarFallback>
                </Avatar>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem className="flex flex-col items-start gap-0.5">
                <span className="text-[13px] font-medium">{user.displayName || 'User'}</span>
                <span className="text-[11px] text-subtle">{user.email}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => auth?.signOut()}>
                <LogOut className="mr-2 h-4 w-4" /> Logout
              </DropdownMenuItem>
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
