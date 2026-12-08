"use client";

import { useCallback, useContext, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, EyeOff, GripVertical, Trash2 } from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';
import { EditorProvider } from '@/contexts/editor-provider';
import EditorLayout from '@/components/editor/editor-layout';
import BlockRenderer from '@/components/editor/block-renderer';
import type { BlockType } from '@/lib/editor-types';

function Canvas() {
  const context = useContext(EditorContext);
  if (!context) return null;
  const {
    project, activePage, selectedId, selectBlock, device, addBlock, moveBlock,
    duplicateBlock, removeBlock, undo, redo,
  } = context;
  const [dragOver, setDragOver] = useState<number | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.matches('input, textarea, select') || target.isContentEditable) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo(); else undo();
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId) {
        event.preventDefault();
        removeBlock(selectedId);
      }
      if (event.key === 'Escape') selectBlock(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId, removeBlock, selectBlock, undo, redo]);

  const dropAt = useCallback((event: React.DragEvent, index: number) => {
    event.preventDefault();
    const type = event.dataTransfer.getData('application/x-canvascraft-type') as BlockType;
    const id = event.dataTransfer.getData('application/x-canvascraft-id');
    if (type) addBlock(type, index);
    else if (id) moveBlock(id, index);
    setDragOver(null);
  }, [addBlock, moveBlock]);

  const width = device === 'desktop' ? undefined : device === 'tablet' ? 768 : 390;

  return (
    <div className="min-h-full px-4 py-5" onDragOver={(event) => event.preventDefault()} onDrop={(event) => dropAt(event, activePage.blocks.length)}>
      <div className="mx-auto w-full" style={{ maxWidth: width }}>
        <div className="mb-4 flex items-center justify-between">
          <span className="ui-mono text-[11px] text-subtle">site / {activePage.slug}</span>
          <span className="ui-mono text-[11px] text-subtle num">{activePage.blocks.length} blocks · {device}</span>
        </div>

        {!activePage.blocks.length ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-control bg-raised/60 px-6 text-center">
            <h2 className="text-[16px] font-medium text-ink">This page is empty</h2>
            <p className="mt-2 max-w-[340px] text-[13px] leading-[1.5] text-subtle">Click a block on the left, or drag one between the markers below.</p>
          </div>
        ) : (
          <div className="mx-auto w-full" style={{ maxWidth: project.theme.maxWidth + 80 }}>
            {activePage.blocks.map((block, index) => (
              <div key={block.id}>
                <div
                  onDragOver={(event) => { event.preventDefault(); setDragOver(index); }}
                  onDragLeave={() => setDragOver((current) => (current === index ? null : current))}
                  onDrop={(event) => dropAt(event, index)}
                  className={`relative h-3 ${dragOver === index ? 'bg-brand/20' : ''}`}
                >
                  <span className={`absolute left-1/2 top-1/2 h-px w-12 -translate-x-1/2 ${dragOver === index ? 'bg-brand' : 'bg-line'}`} />
                </div>
                <div
                  role="button"
                  tabIndex={0}
                  aria-label={`${block.type} block`}
                  onClick={() => selectBlock(block.id)}
                  onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectBlock(block.id); } }}
                  draggable
                  onDragStart={(event) => event.dataTransfer.setData('application/x-canvascraft-id', block.id)}
                  className={`group relative outline-none transition-shadow ${selectedId === block.id ? 'ring-2 ring-brand' : 'hover:ring-1 hover:ring-control'} ${block.hiddenOnMobile && device === 'mobile' ? 'opacity-40' : ''}`}
                >
                  <div className={`absolute -top-8 left-0 z-10 items-center gap-0.5 rounded-md border border-line bg-surface p-0.5 ${selectedId === block.id ? 'flex' : 'hidden group-hover:flex'}`}>
                    <span className="ui-mono flex h-6 w-6 items-center justify-center text-[10px] text-subtle" title="Drag to reorder"><GripVertical className="h-3.5 w-3.5" /></span>
                    <span className="px-1 text-[11px] text-subtle">{block.type}</span>
                    {block.hiddenOnMobile && <EyeOff className="mx-1 h-3.5 w-3.5 text-brand" />}
                    <button type="button" aria-label="Move up" disabled={index === 0} onClick={(event) => { event.stopPropagation(); moveBlock(block.id, index - 1); }} className="p-1 text-subtle hover:text-ink disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
                    <button type="button" aria-label="Move down" disabled={index === activePage.blocks.length - 1} onClick={(event) => { event.stopPropagation(); moveBlock(block.id, index + 1); }} className="p-1 text-subtle hover:text-ink disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
                    <button type="button" aria-label="Duplicate block" onClick={(event) => { event.stopPropagation(); duplicateBlock(block.id); }} className="p-1 text-subtle hover:text-ink"><Copy className="h-3.5 w-3.5" /></button>
                    <button type="button" aria-label="Delete block" onClick={(event) => { event.stopPropagation(); removeBlock(block.id); }} className="p-1 text-subtle hover:text-negative"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                  <BlockRenderer block={block} theme={project.theme} mode="editor" />
                </div>
              </div>
            ))}
            <div
              onDragOver={(event) => { event.preventDefault(); setDragOver(activePage.blocks.length); }}
              onDrop={(event) => dropAt(event, activePage.blocks.length)}
              className={`h-6 rounded ${dragOver === activePage.blocks.length ? 'bg-brand/20' : ''}`}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default function EditorPage() {
  return (
    <EditorProvider>
      <EditorLayout>
        <Canvas />
      </EditorLayout>
    </EditorProvider>
  );
}
