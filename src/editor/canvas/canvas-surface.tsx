"use client";

import type React from 'react';
import { useCallback, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, EyeOff, GripVertical, Trash2 } from 'lucide-react';
import type { BlockType, EditorComponent, PreviewDevice, SitePage, SiteProject } from '@/lib/editor-types';
import { ModularBlockRenderer } from '@/editor/rendering/renderer-registry';
import { isBlockHiddenOnDevice } from '@/editor/rendering/style-resolver';

export interface CanvasSurfaceProps {
  project: SiteProject;
  activePage: SitePage;
  activeBlocks: EditorComponent[];
  activeVariant: 'A' | 'B';
  activeLang: string;
  device: PreviewDevice;
  selectedId: string | null;
  onSelectBlock: (id: string | null) => void;
  onInsertBlock: (type: BlockType, index?: number, parentId?: string) => void;
  onUpdateBlockProp: (id: string, patch: Partial<EditorComponent>) => void;
  onMoveBlock: (id: string, toIndex: number, targetParentId?: string) => void;
  onDuplicateBlock: (id: string) => void;
  onRemoveBlock: (id: string) => void;
  showFrameMeta?: boolean;
}

export function CanvasSurface({
  project,
  activePage,
  activeBlocks,
  activeVariant,
  activeLang,
  device,
  selectedId,
  onSelectBlock,
  onInsertBlock,
  onUpdateBlockProp,
  onMoveBlock,
  onDuplicateBlock,
  onRemoveBlock,
  showFrameMeta = true,
}: CanvasSurfaceProps) {
  const [dragOver, setDragOver] = useState<number | null>(null);

  const dropAt = useCallback(
    (event: React.DragEvent, index: number, parentId?: string) => {
      event.preventDefault();
      event.stopPropagation();
      const type = event.dataTransfer.getData('application/x-canvascraft-type') as BlockType;
      const id = event.dataTransfer.getData('application/x-canvascraft-id');
      if (type) onInsertBlock(type, index, parentId);
      else if (id) onMoveBlock(id, index, parentId);
      setDragOver(null);
    },
    [onInsertBlock, onMoveBlock]
  );

  const handleDropInContainer = useCallback(
    (parentId: string, event: React.DragEvent) => {
      const type = event.dataTransfer.getData('application/x-canvascraft-type') as BlockType;
      const id = event.dataTransfer.getData('application/x-canvascraft-id');
      const countChildren = (blocks: EditorComponent[]): number => {
        for (const b of blocks) {
          if (b.id === parentId) return b.children?.length ?? 0;
          if (b.children?.length) {
            const found = countChildren(b.children);
            if (found >= 0) return found;
          }
        }
        return -1;
      };
      const appendIndex = Math.max(0, countChildren(activeBlocks));
      if (type) onInsertBlock(type, undefined, parentId);
      else if (id) onMoveBlock(id, appendIndex, parentId);
    },
    [activeBlocks, onInsertBlock, onMoveBlock]
  );

  return (
    <div
      className="min-h-full px-4 py-5"
      onClick={() => onSelectBlock(null)}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => dropAt(event, activeBlocks.length)}
    >
      <div className="mx-auto w-full">
        {showFrameMeta && (
          <div className="mb-4 flex items-center justify-between gap-2">
            <span className="ui-mono text-[11px] text-subtle">
              site / {activePage.slug} {activePage.abTest?.enabled ? `(Variant ${activeVariant})` : ''} [
              {activeLang.toUpperCase()}]
            </span>
            <span className="ui-mono num text-[11px] text-subtle">
              {activeBlocks.length} blocks | {device} | Double-click text to edit
            </span>
          </div>
        )}

        {!activeBlocks.length ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-control bg-raised/60 px-6 text-center">
            <h2 className="text-[16px] font-medium text-ink">This page is empty</h2>
            <p className="mt-2 max-w-[340px] text-[13px] leading-[1.5] text-subtle">
              Click a block on the left, drag one here, or use AI Copilot on the right.
            </p>
          </div>
        ) : (
          <div
            className="mx-auto w-full rounded-xl border border-line/70 shadow-sm"
            style={{
              maxWidth: project.theme.maxWidth + 80,
              background: project.theme.background,
              color: project.theme.text,
            }}
          >
            {activeBlocks.map((block, index) => {
              const hiddenForDevice = isBlockHiddenOnDevice(block, device);

              return (
                <div key={block.id}>
                  <div
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDragOver(index);
                    }}
                    onDragLeave={() => setDragOver((current) => (current === index ? null : current))}
                    onDrop={(event) => dropAt(event, index)}
                    className={`relative h-3 ${dragOver === index ? 'bg-brand/20' : ''}`}
                  >
                    <span
                      className={`absolute left-1/2 top-1/2 h-px w-12 -translate-x-1/2 ${
                        dragOver === index ? 'bg-brand' : 'bg-line'
                      }`}
                    />
                  </div>

                  <div
                    role="button"
                    tabIndex={0}
                    data-cc-block-id={block.id}
                    aria-label={`${block.type} block`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelectBlock(block.id);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onSelectBlock(block.id);
                      }
                    }}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData('application/x-canvascraft-id', block.id);
                    }}
                    className={`group relative outline-none transition-shadow ${
                      selectedId === block.id ? 'ring-2 ring-brand' : 'hover:ring-1 hover:ring-control'
                    } ${hiddenForDevice ? 'opacity-35' : ''}`}
                  >
                    <div
                      className={`absolute -top-7 left-1 z-10 items-center gap-0.5 rounded-md border border-line bg-surface p-0.5 ${
                        selectedId === block.id ? 'flex' : 'hidden group-hover:flex'
                      }`}
                    >
                      <span
                        className="ui-mono flex h-6 w-6 items-center justify-center text-[10px] text-subtle"
                        title="Drag to reorder"
                      >
                        <GripVertical className="h-3.5 w-3.5" />
                      </span>
                      <span className="px-1 text-[11px] font-medium text-subtle">{block.type}</span>
                      {hiddenForDevice && <EyeOff className="mx-1 h-3.5 w-3.5 text-brand" />}
                      <button
                        type="button"
                        aria-label="Move up"
                        disabled={index === 0}
                        onClick={(event) => {
                          event.stopPropagation();
                          onMoveBlock(block.id, index - 1);
                        }}
                        className="p-1 text-subtle hover:text-ink disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Move down"
                        disabled={index === activeBlocks.length - 1}
                        onClick={(event) => {
                          event.stopPropagation();
                          onMoveBlock(block.id, index + 1);
                        }}
                        className="p-1 text-subtle hover:text-ink disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Duplicate block"
                        onClick={(event) => {
                          event.stopPropagation();
                          onDuplicateBlock(block.id);
                        }}
                        className="p-1 text-subtle hover:text-ink"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete block"
                        onClick={(event) => {
                          event.stopPropagation();
                          onRemoveBlock(block.id);
                        }}
                        className="p-1 text-subtle hover:text-negative"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <ModularBlockRenderer
                      block={block}
                      theme={project.theme}
                      project={project}
                      device={device}
                      lang={activeLang}
                      mode="editor"
                      selectedId={selectedId}
                      onSelectBlock={onSelectBlock}
                      onUpdateBlock={onUpdateBlockProp}
                      onDropInContainer={handleDropInContainer}
                    />
                  </div>
                </div>
              );
            })}
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setDragOver(activeBlocks.length);
              }}
              onDragLeave={() => setDragOver((current) => (current === activeBlocks.length ? null : current))}
              onDrop={(event) => dropAt(event, activeBlocks.length)}
              className={`h-6 rounded ${dragOver === activeBlocks.length ? 'bg-brand/20' : ''}`}
            />
          </div>
        )}
      </div>
    </div>
  );
}
