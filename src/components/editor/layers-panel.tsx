"use client";

import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, Trash2 } from 'lucide-react';
import { blockRegistry } from '@/editor/registry';
import {
  useActiveBlocks,
  useEditorActions,
  useEditorDevice,
  useSelectedId,
} from '@/editor/selectors/use-editor-selectors';
import type { EditorComponent } from '@/lib/editor-types';

const labelFor = (type: string) =>
  blockRegistry.has(type) ? blockRegistry.require(type).displayName : type;

export default function LayersPanel() {
  const activeBlocks = useActiveBlocks();
  const selectedId = useSelectedId();
  const device = useEditorDevice();
  const { selectBlock, moveBlock, duplicateBlock, removeBlock, updateBlock } = useEditorActions();

  if (!activeBlocks.length) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 text-center">
        <p className="text-[13px] text-subtle">This page has no blocks yet.</p>
      </div>
    );
  }

  const renderList = (blocks: EditorComponent[], depth = 0, parentId?: string) =>
    blocks.map((block, index) => {
      const selected = selectedId === block.id;
      const isHidden =
        (device === 'mobile' && block.hiddenOnMobile) ||
        (device === 'tablet' && block.hiddenOnTablet) ||
        (device === 'desktop' && block.hiddenOnDesktop);

      const toggleVisibility = () => {
        if (device === 'mobile') updateBlock(block.id, { hiddenOnMobile: !block.hiddenOnMobile });
        else if (device === 'tablet') updateBlock(block.id, { hiddenOnTablet: !block.hiddenOnTablet });
        else updateBlock(block.id, { hiddenOnDesktop: !block.hiddenOnDesktop });
      };

      return (
        <div key={block.id}>
          <div
            draggable
            onDragStart={(event) => {
              event.stopPropagation();
              event.dataTransfer.setData('application/x-canvascraft-id', block.id);
              event.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              event.stopPropagation();
              const id = event.dataTransfer.getData('application/x-canvascraft-id');
              if (id && id !== block.id) moveBlock(id, index, parentId);
            }}
            onClick={() => selectBlock(block.id)}
            style={{ paddingLeft: 8 + depth * 12 }}
            className={`flex h-9 items-center gap-1 rounded-md pr-1.5 ${selected ? 'bg-soft' : 'hover:bg-raised'}`}
          >
            <span className="min-w-0 flex-1 truncate text-[12px] text-ink">
              {labelFor(block.type)}
            </span>
            <button
              type="button"
              aria-label={`Toggle visibility on ${device}`}
              title={`Toggle on ${device}`}
              onClick={(event) => {
                event.stopPropagation();
                toggleVisibility();
              }}
              className={`p-1 ${isHidden ? 'text-brand' : 'text-subtle hover:text-ink'}`}
            >
              {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              aria-label={`Move ${labelFor(block.type)} up`}
              disabled={index === 0}
              onClick={(event) => {
                event.stopPropagation();
                moveBlock(block.id, index - 1, parentId);
              }}
              className="p-1 text-subtle hover:text-ink disabled:opacity-30"
            >
              <ArrowUp className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-label={`Move ${labelFor(block.type)} down`}
              disabled={index === blocks.length - 1}
              onClick={(event) => {
                event.stopPropagation();
                moveBlock(block.id, index + 1, parentId);
              }}
              className="p-1 text-subtle hover:text-ink disabled:opacity-30"
            >
              <ArrowDown className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-label={`Duplicate ${labelFor(block.type)}`}
              onClick={(event) => {
                event.stopPropagation();
                duplicateBlock(block.id);
              }}
              className="p-1 text-subtle hover:text-ink"
            >
              <Copy className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-label={`Delete ${labelFor(block.type)}`}
              onClick={(event) => {
                event.stopPropagation();
                removeBlock(block.id);
              }}
              className="p-1 text-subtle hover:text-negative"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
          {block.children && block.children.length > 0 && renderList(block.children, depth + 1, block.id)}
        </div>
      );
    });

  return (
    <div className="flex-1 overflow-auto p-2">
      <div className="space-y-0.5">{renderList(activeBlocks)}</div>
      <p className="px-2 pt-3 text-[11px] text-subtle">
        Drag rows to reorder. Eye toggles visibility for the active breakpoint ({device}).
      </p>
    </div>
  );
}
