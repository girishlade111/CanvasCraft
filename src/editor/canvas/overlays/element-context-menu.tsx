"use client";

import { useEffect, useRef } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Box,
  Clipboard,
  ClipboardPaste,
  Copy,
  CornerLeftUp,
  Eye,
  EyeOff,
  Lock,
  Paintbrush,
  RotateCcw,
  Trash2,
  Unlock,
  Unlink,
} from 'lucide-react';
import type { EditorComponent, PreviewDevice } from '@/lib/editor-types';

export interface ElementContextMenuState {
  blockId: string;
  x: number;
  y: number;
}

export interface ElementContextMenuProps {
  menu: ElementContextMenuState;
  block: EditorComponent;
  parentId: string | null;
  siblingIndex: number;
  siblingCount: number;
  device: PreviewDevice;
  locked: boolean;
  selfLocked: boolean;
  canPasteBlocks: boolean;
  canPasteStyles: boolean;
  onClose: () => void;
  onSelectParent: () => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onCopyStyles: () => void;
  onPasteStyles: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onMoveToStart: () => void;
  onMoveToEnd: () => void;
  onToggleLock: () => void;
  onToggleVisibility: () => void;
  onCreateComponent?: () => void;
  onSaveSection?: () => void;
  onEditMainComponent?: () => void;
  onDetachInstance?: () => void;
  onResetOverrides?: () => void;
  onDelete: () => void;
}

export function ElementContextMenu({
  menu,
  block,
  parentId,
  siblingIndex,
  siblingCount,
  device,
  locked,
  selfLocked,
  canPasteBlocks,
  canPasteStyles,
  onClose,
  onSelectParent,
  onDuplicate,
  onCopy,
  onPaste,
  onCopyStyles,
  onPasteStyles,
  onMoveUp,
  onMoveDown,
  onMoveToStart,
  onMoveToEnd,
  onToggleLock,
  onToggleVisibility,
  onCreateComponent,
  onSaveSection,
  onEditMainComponent,
  onDetachInstance,
  onResetOverrides,
  onDelete,
}: ElementContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [onClose]);

  const isHidden =
    device === 'mobile'
      ? Boolean(block.hiddenOnMobile)
      : device === 'tablet'
        ? Boolean(block.hiddenOnTablet)
        : Boolean(block.hiddenOnDesktop);

  const menuWidth = 228;
  const approxHeight = 380;
  const maxX = typeof window !== 'undefined' ? Math.max(8, window.innerWidth - menuWidth - 8) : menu.x;
  const maxY = typeof window !== 'undefined' ? Math.max(8, window.innerHeight - approxHeight - 8) : menu.y;
  const left = Math.max(8, Math.min(maxX, menu.x));
  const top = Math.max(8, Math.min(maxY, menu.y));

  const item = (
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    opts?: { disabled?: boolean; danger?: boolean; shortcut?: string }
  ) => (
    <button
      type="button"
      role="menuitem"
      disabled={opts?.disabled}
      onClick={() => {
        onClick();
        onClose();
      }}
      className={`flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-[12px] transition-colors disabled:pointer-events-none disabled:opacity-40 ${
        opts?.danger
          ? 'text-negative hover:bg-red-50'
          : 'text-ink hover:bg-raised'
      }`}
    >
      <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">{icon}</span>
      <span className="flex-1 truncate">{label}</span>
      {opts?.shortcut && <span className="ui-mono text-[10px] text-subtle">{opts.shortcut}</span>}
    </button>
  );

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Element context menu"
      data-cc-context-menu="true"
      style={{ left, top, width: menuWidth }}
      className="fixed z-50 rounded-lg border border-line bg-surface p-1 shadow-lg"
    >
      {parentId && item('Select parent', <CornerLeftUp className="h-3.5 w-3.5" />, onSelectParent)}
      {item('Duplicate', <Copy className="h-3.5 w-3.5" />, onDuplicate, {
        disabled: locked,
        shortcut: 'Ctrl+D',
      })}
      {item('Copy', <Clipboard className="h-3.5 w-3.5" />, onCopy, { shortcut: 'Ctrl+C' })}
      {item('Paste', <ClipboardPaste className="h-3.5 w-3.5" />, onPaste, {
        disabled: !canPasteBlocks || locked,
        shortcut: 'Ctrl+V',
      })}

      <div className="my-1 h-px bg-rule" role="separator" />

      {item('Copy styles', <Paintbrush className="h-3.5 w-3.5" />, onCopyStyles)}
      {item('Paste compatible styles', <Paintbrush className="h-3.5 w-3.5" />, onPasteStyles, {
        disabled: !canPasteStyles || locked,
      })}

      <div className="my-1 h-px bg-rule" role="separator" />

      {item('Move up', <ArrowUp className="h-3.5 w-3.5" />, onMoveUp, {
        disabled: locked || siblingIndex <= 0,
      })}
      {item('Move down', <ArrowDown className="h-3.5 w-3.5" />, onMoveDown, {
        disabled: locked || siblingIndex < 0 || siblingIndex >= siblingCount - 1,
      })}
      {item('Move to beginning', <ArrowUp className="h-3.5 w-3.5" />, onMoveToStart, {
        disabled: locked || siblingIndex <= 0,
      })}
      {item('Move to end', <ArrowDown className="h-3.5 w-3.5" />, onMoveToEnd, {
        disabled: locked || siblingIndex < 0 || siblingIndex >= siblingCount - 1,
      })}

      <div className="my-1 h-px bg-rule" role="separator" />

      {item(
        selfLocked ? 'Unlock element' : 'Lock element',
        selfLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />,
        onToggleLock
      )}
      {item(
        isHidden ? `Show on ${device}` : `Hide on ${device}`,
        isHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />,
        onToggleVisibility,
        { disabled: locked }
      )}

      {(onCreateComponent || onSaveSection || onEditMainComponent || onDetachInstance || onResetOverrides) && (
        <>
          <div className="my-1 h-px bg-rule" role="separator" />
          {block.type === 'ComponentInstance' ? (
            <>
              {onEditMainComponent && item('Edit main component', <Box className="h-3.5 w-3.5" />, onEditMainComponent)}
              {onResetOverrides && item('Reset overrides', <RotateCcw className="h-3.5 w-3.5" />, onResetOverrides, { disabled: locked })}
              {onDetachInstance && item('Detach instance', <Unlink className="h-3.5 w-3.5" />, onDetachInstance, { disabled: locked })}
            </>
          ) : (
            <>
              {onCreateComponent && item('Create component', <Box className="h-3.5 w-3.5" />, onCreateComponent, { disabled: locked })}
              {onSaveSection && item('Save as section', <BookmarkPlus className="h-3.5 w-3.5" />, onSaveSection)}
            </>
          )}
        </>
      )}

      <div className="my-1 h-px bg-rule" role="separator" />

      {item('Delete', <Trash2 className="h-3.5 w-3.5" />, onDelete, {
        disabled: locked,
        danger: true,
        shortcut: 'Del',
      })}
    </div>
  );
}
