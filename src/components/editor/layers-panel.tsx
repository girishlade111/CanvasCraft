"use client";

import { useRef } from 'react';
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, Lock, Trash2, Unlock } from 'lucide-react';
import { blockRegistry } from '@/editor/registry';
import {
  useActiveBlocks,
  useEditorActions,
  useEditorDevice,
  useSelectedId,
  useSelectedIds,
} from '@/editor/selectors/use-editor-selectors';
import type { EditorComponent } from '@/lib/editor-types';
import { isBlockLocked, isBlockOrAncestorLocked } from '@/editor/canvas/selection/selection-engine';
import { setActiveDragSession } from '@/editor/canvas/drag-drop/drag-session';

const labelFor = (type: string) =>
  blockRegistry.has(type) ? blockRegistry.require(type).displayName : type;

export default function LayersPanel() {
  const activeBlocks = useActiveBlocks();
  const selectedId = useSelectedId();
  const selectedIds = useSelectedIds();
  const device = useEditorDevice();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const {
    selectBlock,
    toggleSelectBlock,
    moveBlock,
    duplicateBlock,
    duplicateBlocks,
    removeBlock,
    removeBlocks,
    setBlocksLocked,
    updateBlock,
  } = useEditorActions();

  if (!activeBlocks.length) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 text-center">
        <p className="text-[13px] text-subtle">This page has no blocks yet.</p>
      </div>
    );
  }

  const handleContainerDragOver = (event: React.DragEvent) => {
    event.preventDefault();
    const container = scrollContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const edge = 36;
    if (event.clientY - rect.top < edge) {
      container.scrollTop = Math.max(0, container.scrollTop - 10);
    } else if (rect.bottom - event.clientY < edge) {
      container.scrollTop += 10;
    }
  };

  const renderList = (blocks: EditorComponent[], depth = 0, parentId?: string) =>
    blocks.map((block, index) => {
      const selected = selectedIds.includes(block.id) || selectedId === block.id;
      const selfLocked = isBlockLocked(block);
      const effectiveLocked = isBlockOrAncestorLocked(activeBlocks, block.id);
      const isHidden =
        (device === 'mobile' && block.hiddenOnMobile) ||
        (device === 'tablet' && block.hiddenOnTablet) ||
        (device === 'desktop' && block.hiddenOnDesktop);

      const toggleVisibility = () => {
        if (effectiveLocked) return;
        if (device === 'mobile') updateBlock(block.id, { hiddenOnMobile: !block.hiddenOnMobile });
        else if (device === 'tablet') updateBlock(block.id, { hiddenOnTablet: !block.hiddenOnTablet });
        else updateBlock(block.id, { hiddenOnDesktop: !block.hiddenOnDesktop });
      };

      return (
        <div key={block.id}>
          <div
            draggable={!effectiveLocked}
            onDragStart={(event) => {
              if (effectiveLocked) {
                event.preventDefault();
                return;
              }
              event.stopPropagation();
              event.dataTransfer.setData('application/x-canvascraft-id', block.id);
              event.dataTransfer.effectAllowed = 'move';
              setActiveDragSession({
                source: { kind: 'existing', blockId: block.id },
                label: labelFor(block.type),
                startedAt: Date.now(),
              });
            }}
            onDragEnd={() => setActiveDragSession(null)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setActiveDragSession(null);
              const id = event.dataTransfer.getData('application/x-canvascraft-id');
              if (id && id !== block.id) moveBlock(id, index, parentId);
            }}
            onClick={(event) => {
              if (event.shiftKey) {
                toggleSelectBlock(block.id, 'range');
              } else if (event.ctrlKey || event.metaKey) {
                toggleSelectBlock(block.id, 'toggle');
              } else {
                selectBlock(block.id);
              }
            }}
            style={{ paddingLeft: 8 + depth * 12 }}
            className={`flex h-9 items-center gap-0.5 rounded-md pr-1.5 ${
              selected ? 'bg-soft' : 'hover:bg-raised'
            } ${effectiveLocked ? 'opacity-80' : ''}`}
          >
            <span className="min-w-0 flex-1 truncate text-[12px] text-ink">
              {labelFor(block.type)}
            </span>
            <button
              type="button"
              aria-label={selfLocked ? `Unlock ${labelFor(block.type)}` : `Lock ${labelFor(block.type)}`}
              title={selfLocked ? 'Unlock element' : effectiveLocked ? 'Locked by parent container' : 'Lock element'}
              onClick={(event) => {
                event.stopPropagation();
                setBlocksLocked([block.id], !selfLocked);
              }}
              className={`p-1 ${selfLocked ? 'text-amber-600 hover:text-amber-700' : 'text-subtle hover:text-ink'}`}
            >
              {selfLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3 opacity-60" />}
            </button>
            <button
              type="button"
              aria-label={`Toggle visibility on ${device}`}
              title={`Toggle on ${device}`}
              disabled={effectiveLocked}
              onClick={(event) => {
                event.stopPropagation();
                toggleVisibility();
              }}
              className={`p-1 disabled:opacity-30 ${isHidden ? 'text-brand' : 'text-subtle hover:text-ink'}`}
            >
              {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              aria-label={`Move ${labelFor(block.type)} up`}
              disabled={index === 0 || effectiveLocked}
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
              disabled={index === blocks.length - 1 || effectiveLocked}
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
              disabled={effectiveLocked}
              onClick={(event) => {
                event.stopPropagation();
                duplicateBlock(block.id);
              }}
              className="p-1 text-subtle hover:text-ink disabled:opacity-30"
            >
              <Copy className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-label={`Delete ${labelFor(block.type)}`}
              disabled={effectiveLocked}
              onClick={(event) => {
                event.stopPropagation();
                removeBlock(block.id);
              }}
              className="p-1 text-subtle hover:text-negative disabled:opacity-30"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
          {block.children && block.children.length > 0 && renderList(block.children, depth + 1, block.id)}
        </div>
      );
    });

  return (
    <div ref={scrollContainerRef} onDragOver={handleContainerDragOver} className="flex-1 overflow-auto p-2">
      {selectedIds.length > 1 && (
        <div className="mb-2 flex items-center justify-between gap-1 rounded-md border border-line bg-soft px-2 py-1.5 text-[11px]">
          <span className="font-medium text-brand">{selectedIds.length} selected</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setBlocksLocked(selectedIds, true)}
              title="Lock selected"
              className="rounded px-1.5 py-0.5 text-ink hover:bg-surface"
            >
              Lock
            </button>
            <button
              type="button"
              onClick={() => setBlocksLocked(selectedIds, false)}
              title="Unlock selected"
              className="rounded px-1.5 py-0.5 text-ink hover:bg-surface"
            >
              Unlock
            </button>
            <button
              type="button"
              onClick={() => duplicateBlocks(selectedIds)}
              title="Duplicate selected"
              className="rounded px-1.5 py-0.5 text-ink hover:bg-surface"
            >
              Dup
            </button>
            <button
              type="button"
              onClick={() => removeBlocks(selectedIds)}
              title="Delete selected"
              className="rounded px-1.5 py-0.5 text-negative hover:bg-surface"
            >
              Del
            </button>
          </div>
        </div>
      )}
      <div className="space-y-0.5">{renderList(activeBlocks)}</div>
      <p className="px-2 pt-3 text-[11px] text-subtle">
        Click to select, Shift/Ctrl+click for multi-select. Drag rows to reorder. Eye toggles {device} visibility.
      </p>
    </div>
  );
}
