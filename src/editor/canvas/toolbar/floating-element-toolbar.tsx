"use client";

import {
  ArrowDown,
  ArrowUp,
  CornerLeftUp,
  Copy,
  GripVertical,
  Lock,
  MoreHorizontal,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { EditorComponent } from '@/lib/editor-types';
import { blockRegistry } from '@/editor/registry';
import type { Rect } from '@/editor/canvas/geometry/canvas-geometry';
import { setActiveDragSession } from '@/editor/canvas/drag-drop/drag-session';

export interface FloatingElementToolbarProps {
  block: EditorComponent;
  rectInWorkspace: Rect;
  stageWidth: number;
  parentId: string | null;
  siblingIndex: number;
  siblingCount: number;
  locked: boolean;
  selfLocked: boolean;
  multiCount: number;
  onSelectParent: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDuplicate: () => void;
  onToggleLock: () => void;
  onDelete: () => void;
  onOpenContextMenu: (clientX: number, clientY: number) => void;
}

export function FloatingElementToolbar({
  block,
  rectInWorkspace,
  parentId,
  siblingIndex,
  siblingCount,
  locked,
  selfLocked,
  multiCount,
  onSelectParent,
  onMoveUp,
  onMoveDown,
  onDuplicate,
  onToggleLock,
  onDelete,
  onOpenContextMenu,
}: FloatingElementToolbarProps) {
  const displayName = blockRegistry.has(block.type)
    ? blockRegistry.require(block.type).displayName
    : block.type;

  const placeBelow = rectInWorkspace.top < 36;
  const top = placeBelow ? rectInWorkspace.bottom + 6 : Math.max(4, rectInWorkspace.top - 32);
  const left = Math.max(4, rectInWorkspace.left);

  return (
    <div
      data-cc-floating-toolbar="true"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      style={{ top, left }}
      className="pointer-events-auto absolute z-30 flex h-7 items-center gap-0.5 rounded-md border border-line bg-surface px-1 shadow-sm"
    >
      <span
        draggable={!locked}
        onDragStart={(event) => {
          if (locked) {
            event.preventDefault();
            return;
          }
          event.stopPropagation();
          event.dataTransfer.setData('application/x-canvascraft-id', block.id);
          event.dataTransfer.effectAllowed = 'move';
          setActiveDragSession({
            source: { kind: 'existing', blockId: block.id },
            label: displayName,
            startedAt: Date.now(),
          });
        }}
        onDragEnd={() => setActiveDragSession(null)}
        title={locked ? 'Element is locked' : 'Drag to reorder'}
        className={`flex h-5 w-5 items-center justify-center rounded text-subtle ${
          locked ? 'cursor-not-allowed opacity-40' : 'cursor-grab hover:bg-raised hover:text-ink active:cursor-grabbing'
        }`}
      >
        <GripVertical className="h-3.5 w-3.5" />
      </span>

      <span className="max-w-[120px] truncate px-1 text-[11px] font-medium text-ink">
        {multiCount > 1 ? `${multiCount} selected` : displayName}
      </span>

      {parentId && (
        <button
          type="button"
          aria-label="Select parent"
          title="Select parent container"
          onClick={onSelectParent}
          className="flex h-5 w-5 items-center justify-center rounded text-subtle hover:bg-raised hover:text-ink"
        >
          <CornerLeftUp className="h-3 w-3" />
        </button>
      )}

      <span className="mx-0.5 h-3.5 w-px bg-line" aria-hidden="true" />

      <button
        type="button"
        aria-label="Move up"
        title="Move up (Alt + Up)"
        disabled={locked || siblingIndex <= 0}
        onClick={onMoveUp}
        className="flex h-5 w-5 items-center justify-center rounded text-subtle hover:bg-raised hover:text-ink disabled:opacity-30"
      >
        <ArrowUp className="h-3 w-3" />
      </button>
      <button
        type="button"
        aria-label="Move down"
        title="Move down (Alt + Down)"
        disabled={locked || siblingIndex < 0 || siblingIndex >= siblingCount - 1}
        onClick={onMoveDown}
        className="flex h-5 w-5 items-center justify-center rounded text-subtle hover:bg-raised hover:text-ink disabled:opacity-30"
      >
        <ArrowDown className="h-3 w-3" />
      </button>
      <button
        type="button"
        aria-label="Duplicate"
        title="Duplicate (Ctrl/Cmd + D)"
        disabled={locked}
        onClick={onDuplicate}
        className="flex h-5 w-5 items-center justify-center rounded text-subtle hover:bg-raised hover:text-ink disabled:opacity-30"
      >
        <Copy className="h-3 w-3" />
      </button>
      <button
        type="button"
        aria-label={selfLocked ? 'Unlock element' : 'Lock element'}
        title={selfLocked ? 'Unlock element' : locked ? 'Locked by parent' : 'Lock element'}
        onClick={onToggleLock}
        className={`flex h-5 w-5 items-center justify-center rounded ${
          selfLocked
            ? 'bg-amber-50 text-amber-600 hover:bg-amber-100'
            : 'text-subtle hover:bg-raised hover:text-ink'
        }`}
      >
        {selfLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
      </button>
      <button
        type="button"
        aria-label="Delete"
        title="Delete (Del)"
        disabled={locked}
        onClick={onDelete}
        className="flex h-5 w-5 items-center justify-center rounded text-subtle hover:bg-raised hover:text-negative disabled:opacity-30"
      >
        <Trash2 className="h-3 w-3" />
      </button>
      <button
        type="button"
        aria-label="Element actions menu"
        title="More actions"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          onOpenContextMenu(r.left, r.bottom + 4);
        }}
        className="flex h-5 w-5 items-center justify-center rounded text-subtle hover:bg-raised hover:text-ink"
      >
        <MoreHorizontal className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
