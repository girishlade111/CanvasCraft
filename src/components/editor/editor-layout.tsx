"use client";

import { useEffect, useState } from 'react';
import { PanelLeft, PanelRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import EditorHeader from './editor-header';
import ComponentLibrary from './component-library';
import StylePanel from './style-panel';
import AiTemplateGenerator from './ai-template-generator';

export default function EditorLayout({ children }: { children: React.ReactNode }) {
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [mobilePanel, setMobilePanel] = useState<'none' | 'left' | 'right'>('none');

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setLeftOpen(false);
      setRightOpen(false);
    }
  }, []);

  const toggleLeft = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobilePanel((p) => (p === 'left' ? 'none' : 'left'));
    } else {
      setLeftOpen((open) => !open);
    }
  };

  const toggleRight = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobilePanel((p) => (p === 'right' ? 'none' : 'right'));
    } else {
      setRightOpen((open) => !open);
    }
  };

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-ground">
      <EditorHeader />
      <div className="relative flex min-h-0 flex-1 gap-3 p-2">
        {!leftOpen && (
          <Button variant="ghost" size="icon" className="absolute left-3 top-1/2 z-20 h-8 w-8 -translate-y-1/2 rounded-md border border-line bg-surface text-subtle" onClick={toggleLeft} aria-label="Show components">
            <PanelRight className="h-4 w-4" />
          </Button>
        )}

        {(leftOpen || mobilePanel === 'left') && (
          <aside className={`flex w-[232px] shrink-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface max-lg:hidden ${mobilePanel === 'left' ? 'max-lg:absolute max-lg:inset-2 max-lg:z-30 max-lg:block max-lg:w-auto' : ''}`}>
            <div className="flex h-11 shrink-0 items-center justify-between px-4">
              <h2 className="text-[14px] font-medium text-ink">Components</h2>
              <Button variant="ghost" size="icon" className="h-7 w-7 text-subtle" onClick={toggleLeft} aria-label="Hide components">
                <PanelLeft className="h-4 w-4" />
              </Button>
            </div>
            <ComponentLibrary />
          </aside>
        )}

        <main className="min-w-0 flex-1 overflow-auto rounded-2xl border border-line bg-raised">
          {children}
        </main>

        {!rightOpen && (
          <Button variant="ghost" size="icon" className="absolute right-3 top-1/2 z-20 h-8 w-8 -translate-y-1/2 rounded-md border border-line bg-surface text-subtle" onClick={toggleRight} aria-label="Show styles">
            <PanelLeft className="h-4 w-4" />
          </Button>
        )}

        {(rightOpen || mobilePanel === 'right') && (
          <aside className={`flex w-[260px] shrink-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface max-lg:hidden ${mobilePanel === 'right' ? 'max-lg:absolute max-lg:inset-2 max-lg:z-30 max-lg:block max-lg:w-auto' : ''}`}>
            <div className="flex h-11 shrink-0 items-center justify-between px-4">
              <h2 className="text-[14px] font-medium text-ink">Styles</h2>
              <Button variant="ghost" size="icon" className="h-7 w-7 text-subtle" onClick={toggleRight} aria-label="Hide styles">
                <PanelRight className="h-4 w-4" />
              </Button>
            </div>
            <StylePanel />
          </aside>
        )}

        {mobilePanel !== 'none' && (
          <button type="button" aria-label="Close panel" onClick={() => setMobilePanel('none')} className="absolute inset-0 z-20 bg-ink/10 lg:hidden" />
        )}
      </div>
      <AiTemplateGenerator />
    </div>
  );
}
