"use client";

import { useState } from 'react';
import { Monitor, Smartphone, Tablet, X } from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';
import { useContext } from 'react';
import BlockRenderer from './block-renderer';
import { findPage } from '@/lib/editor-data';
import type { PreviewDevice } from '@/lib/editor-types';

const devices: { id: PreviewDevice; label: string; icon: typeof Monitor }[] = [
  { id: 'desktop', label: 'Desktop', icon: Monitor },
  { id: 'tablet', label: 'Tablet', icon: Tablet },
  { id: 'mobile', label: 'Mobile', icon: Smartphone },
];

export default function Preview() {
  const context = useContext(EditorContext);
  const [pageId, setPageId] = useState(() => context?.activePage.id ?? '');
  if (!context) return null;
  const { project, setPreview, device, setDevice } = context;
  const page = findPage(project, pageId);

  const navigate = (url: string) => {
    if (url.startsWith('#')) {
      document.getElementById(url.slice(1))?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const clean = url.replace(/^\//, '').replace(/\.html$/, '').split('#')[0];
    const target = project.pages.find((candidate) => candidate.slug === clean);
    if (target) {
      setPageId(target.id);
      window.scrollTo({ top: 0 });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ground">
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 px-3">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" onClick={() => setPreview(false)} aria-label="Close preview" className="flex h-8 w-8 items-center justify-center rounded-md border border-line text-subtle hover:text-ink"><X className="h-4 w-4" /></button>
          <span className="truncate text-[14px] font-medium text-ink">Preview · {project.name}</span>
        </div>
        <div className="flex max-w-[55%] items-center gap-1 overflow-auto">
          {project.pages.map((candidate) => (
            <button key={candidate.id} type="button" onClick={() => { setPageId(candidate.id); window.scrollTo({ top: 0 }); }}
              className={`h-8 shrink-0 rounded-md px-2.5 text-[12px] ${candidate.id === page.id ? 'bg-ink text-white' : 'text-subtle hover:bg-raised'}`}>
              {candidate.name}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          {devices.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" title={label} aria-label={label} aria-pressed={device === id} onClick={() => setDevice(id)}
              className={`flex h-8 w-8 items-center justify-center rounded-md ${device === id ? 'bg-soft text-brand' : 'text-subtle hover:text-ink'}`}>
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-auto">
        <div className="mx-auto min-h-full" style={{ maxWidth: device === 'desktop' ? '100%' : device === 'tablet' ? 768 : 390, background: project.theme.background, color: project.theme.text }}>
          {page.blocks.filter((block) => !(device === 'mobile' && block.hiddenOnMobile)).map((block) => (
            <BlockRenderer key={block.id} block={block} theme={project.theme} onNavigate={navigate} />
          ))}
        </div>
      </div>
    </div>
  );
}
