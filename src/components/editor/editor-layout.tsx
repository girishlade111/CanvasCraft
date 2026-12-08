"use client";

import { useContext, useEffect, useState } from 'react';
import { PanelLeft, PanelRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import EditorHeader from './editor-header';
import ComponentLibrary from './component-library';
import LayersPanel from './layers-panel';
import StylePanel from './style-panel';
import { PagePanel, SitePanel } from './settings-panels';
import AiTemplateGenerator from './ai-template-generator';
import Preview from './preview';
import { EditorContext } from '@/contexts/editor-context';
import type { InspectorTab } from '@/lib/editor-types';

const tabs: { id: InspectorTab; label: string }[] = [
  { id: 'block', label: 'Block' },
  { id: 'layers', label: 'Layers' },
  { id: 'page', label: 'Page' },
  { id: 'site', label: 'Site' },
];

export default function EditorLayout({ children }: { children: React.ReactNode }) {
  const context = useContext(EditorContext);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [mobilePanel, setMobilePanel] = useState<'none' | 'left' | 'right'>('none');

  useEffect(() => {
    if (window.innerWidth < 1024) { setLeftOpen(false); setRightOpen(false); }
  }, []);

  if (!context) return null;
  const { inspectorTab, setInspectorTab, preview } = context;

  const toggleLeft = () => {
    if (window.innerWidth < 1024) setMobilePanel((panel) => (panel === 'left' ? 'none' : 'left'));
    else setLeftOpen((open) => !open);
  };
  const toggleRight = () => {
    if (window.innerWidth < 1024) setMobilePanel((panel) => (panel === 'right' ? 'none' : 'right'));
    else setRightOpen((open) => !open);
  };

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-ground">
      <EditorHeader />
      <div className="relative flex min-h-0 flex-1 gap-3 p-2">
        {!leftOpen && (
          <Button variant="ghost" size="icon" className="absolute left-3 top-1/2 z-20 h-8 w-8 -translate-y-1/2 rounded-md border border-line bg-surface text-subtle" onClick={toggleLeft} aria-label="Show blocks">
            <PanelRight className="h-4 w-4" />
          </Button>
        )}
        {(leftOpen || mobilePanel === 'left') && (
          <aside className={`flex w-[232px] shrink-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface max-lg:hidden ${mobilePanel === 'left' ? 'max-lg:absolute max-lg:inset-2 max-lg:z-30 max-lg:block max-lg:w-auto' : ''}`}>
            <div className="flex h-11 shrink-0 items-center justify-between px-4">
              <h2 className="text-[14px] font-medium text-ink">Blocks</h2>
              <Button variant="ghost" size="icon" className="h-7 w-7 text-subtle" onClick={toggleLeft} aria-label="Hide blocks"><PanelLeft className="h-4 w-4" /></Button>
            </div>
            <ComponentLibrary />
          </aside>
        )}

        <main className="min-w-0 flex-1 overflow-auto rounded-2xl border border-line bg-raised">{children}</main>

        {!rightOpen && (
          <Button variant="ghost" size="icon" className="absolute right-3 top-1/2 z-20 h-8 w-8 -translate-y-1/2 rounded-md border border-line bg-surface text-subtle" onClick={toggleRight} aria-label="Show settings">
            <PanelLeft className="h-4 w-4" />
          </Button>
        )}
        {(rightOpen || mobilePanel === 'right') && (
          <aside className={`flex w-[260px] shrink-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface max-lg:hidden ${mobilePanel === 'right' ? 'max-lg:absolute max-lg:inset-2 max-lg:z-30 max-lg:block max-lg:w-auto' : ''}`}>
            <div className="flex h-11 shrink-0 items-center gap-1 border-b border-rule px-2">
              {tabs.map((tab) => (
                <button key={tab.id} type="button" onClick={() => setInspectorTab(tab.id)}
                  className={`h-8 rounded-md px-2 text-[12px] ${inspectorTab === tab.id ? 'bg-soft text-ink' : 'text-subtle hover:bg-raised'}`}>
                  {tab.label}
                </button>
              ))}
              <Button variant="ghost" size="icon" className="ml-auto h-7 w-7 text-subtle" onClick={toggleRight} aria-label="Hide settings"><PanelRight className="h-4 w-4" /></Button>
            </div>
            {inspectorTab === 'block' && <StylePanel />}
            {inspectorTab === 'layers' && <LayersPanel />}
            {inspectorTab === 'page' && <PagePanel />}
            {inspectorTab === 'site' && <SitePanel />}
          </aside>
        )}
        {mobilePanel !== 'none' && <button type="button" aria-label="Close panel" onClick={() => setMobilePanel('none')} className="absolute inset-0 z-20 bg-ink/10 lg:hidden" />}
      </div>
      <AiTemplateGenerator />
      {preview && <Preview />}
    </div>
  );
}
