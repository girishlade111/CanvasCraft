"use client";

import { useContext } from 'react';
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, Trash2 } from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';
import { blockDefs } from '@/lib/editor-data';

const labelFor = (type: string) => blockDefs.find((definition) => definition.type === type)?.label ?? type;

export default function LayersPanel() {
  const context = useContext(EditorContext);
  if (!context) return null;
  const { activePage, selectedId, selectBlock, moveBlock, duplicateBlock, removeBlock, updateBlock } = context;

  if (!activePage.blocks.length) {
    return <div className="flex flex-1 items-center justify-center px-6 text-center"><p className="text-[13px] text-subtle">This page has no blocks yet.</p></div>;
  }

  return (
    <div className="flex-1 overflow-auto p-2">
      <div className="space-y-0.5">
        {activePage.blocks.map((block, index) => {
          const selected = selectedId === block.id;
          return (
            <div
              key={block.id}
              draggable
              onDragStart={(event) => {
                event.dataTransfer.setData('application/x-canvascraft-id', block.id);
                event.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const id = event.dataTransfer.getData('application/x-canvascraft-id');
                if (id && id !== block.id) moveBlock(id, index);
              }}
              onClick={() => selectBlock(block.id)}
              className={`flex h-11 items-center gap-1.5 rounded-md px-2 ${selected ? 'bg-soft' : 'hover:bg-raised'}`}
            >
              <span className="ui-mono text-[10px] text-subtle">⠿</span>
              <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{labelFor(block.type)}</span>
              <button type="button" aria-label={`Hide ${labelFor(block.type)} on mobile`} title="Hide on mobile"
                onClick={(event) => { event.stopPropagation(); updateBlock(block.id, { hiddenOnMobile: !block.hiddenOnMobile }); }}
                className={`p-1 ${block.hiddenOnMobile ? 'text-brand' : 'text-subtle hover:text-ink'}`}>
                {block.hiddenOnMobile ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
              <button type="button" aria-label={`Move ${labelFor(block.type)} up`} disabled={index === 0}
                onClick={(event) => { event.stopPropagation(); moveBlock(block.id, index - 1); }}
                className="p-1 text-subtle hover:text-ink disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
              <button type="button" aria-label={`Move ${labelFor(block.type)} down`} disabled={index === activePage.blocks.length - 1}
                onClick={(event) => { event.stopPropagation(); moveBlock(block.id, index + 1); }}
                className="p-1 text-subtle hover:text-ink disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
              <button type="button" aria-label={`Duplicate ${labelFor(block.type)}`}
                onClick={(event) => { event.stopPropagation(); duplicateBlock(block.id); }}
                className="p-1 text-subtle hover:text-ink"><Copy className="h-3.5 w-3.5" /></button>
              <button type="button" aria-label={`Delete ${labelFor(block.type)}`}
                onClick={(event) => { event.stopPropagation(); removeBlock(block.id); }}
                className="p-1 text-subtle hover:text-negative"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          );
        })}
      </div>
      <p className="px-2 pt-3 text-[12px] text-subtle">Drag a row to reorder. The eye hides a block on phone previews and in the export.</p>
    </div>
  );
}
