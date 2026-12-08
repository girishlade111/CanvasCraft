"use client";

import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, EyeOff, GripVertical, Trash2 } from 'lucide-react';
import type { BlockType, EditorComponent, PreviewDevice, SitePage, SiteProject } from '@/lib/editor-types';
import { ModularBlockRenderer } from '@/editor/rendering/renderer-registry';
import { isBlockHiddenOnDevice } from '@/editor/rendering/style-resolver';
import { ProjectStylesheet } from '@/editor/styles/css-generation/ProjectStylesheet';
import type { StylePseudoState } from '@/editor/styles/types/style-types';
import {
  normalizeRect,
  type Point,
  type Rect,
} from '@/editor/canvas/geometry/canvas-geometry';
import { isBlockOrAncestorLocked } from '@/editor/canvas/selection/selection-engine';
import {
  resolveDropTarget,
  type DragSourcePayload,
  type DropTargetDescriptor,
} from '@/editor/canvas/drag-drop/drop-target-engine';
import {
  getActiveDragSession,
  setActiveDragSession,
} from '@/editor/canvas/drag-drop/drag-session';
import {
  getActiveGlobalAssignmentsForPage,
  makeGlobalVirtualInstance,
} from '@/editor/components/component-resolver';

export interface SelectionModifiers {
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
}

export interface CanvasSurfaceProps {
  project: SiteProject;
  activePage: SitePage;
  activeBlocks: EditorComponent[];
  activeVariant: 'A' | 'B';
  activeLang: string;
  device: PreviewDevice;
  breakpointId?: string;
  useMediaQueries?: boolean;
  selectedId: string | null;
  selectedIds?: string[];
  onSelectBlock: (id: string | null, modifiers?: SelectionModifiers) => void;
  onInsertBlock: (type: BlockType, index?: number, parentId?: string) => void;
  onUpdateBlockProp: (id: string, patch: Partial<EditorComponent>) => void;
  onMoveBlock: (id: string, toIndex: number, targetParentId?: string) => void;
  onDuplicateBlock: (id: string) => void;
  onRemoveBlock: (id: string) => void;
  showFrameMeta?: boolean;
  useExternalOverlays?: boolean;
  interactionDisabled?: boolean;
  forcedPseudoState?: StylePseudoState;
  inlineFallback?: boolean;
  zoomScale?: number;
  activeDragSource?: DragSourcePayload | null;
  onHoverBlock?: (id: string | null) => void;
  onContextMenuBlock?: (blockId: string | null, clientX: number, clientY: number) => void;
  onDropTargetChange?: (target: DropTargetDescriptor | null, clientX?: number, clientY?: number) => void;
  onPointerDownEmpty?: (clientX: number, clientY: number, shiftKey: boolean) => void;
  onStageMeasure?: (stageWidth: number, stageHeight: number, rects: Record<string, Rect>) => void;
  editingComponentId?: string | null;
}

export function measureStageElements(
  stageEl: HTMLElement,
  zoomScale = 1
): { stageWidth: number; stageHeight: number; rects: Record<string, Rect> } {
  const safeZoom = zoomScale > 0 && Number.isFinite(zoomScale) ? zoomScale : 1;
  const stageRect = stageEl.getBoundingClientRect();
  const stageWidth = Math.round((stageRect.width / safeZoom) * 100) / 100;
  const stageHeight = Math.max(
    Math.round((stageRect.height / safeZoom) * 100) / 100,
    stageEl.scrollHeight
  );

  const rects: Record<string, Rect> = {};
  const nodes = stageEl.querySelectorAll<HTMLElement>('[data-cc-block-id]');
  nodes.forEach((node) => {
    const id = node.getAttribute('data-cc-block-id');
    if (!id) return;
    const blockRoot = node.querySelector<HTMLElement>(':scope > [data-cc-block-root]');
    const innerEl = (blockRoot?.firstElementChild as HTMLElement | null) ?? node;
    const innerRect = innerEl.getBoundingClientRect();
    const r = innerRect.width > 0 || innerRect.height > 0 ? innerRect : node.getBoundingClientRect();
    rects[id] = normalizeRect(
      (r.left - stageRect.left) / safeZoom,
      (r.top - stageRect.top) / safeZoom,
      r.width / safeZoom,
      r.height / safeZoom
    );
  });

  return { stageWidth, stageHeight, rects };
}

export function CanvasSurface({
  project,
  activePage,
  activeBlocks,
  activeVariant,
  activeLang,
  device,
  breakpointId,
  useMediaQueries = false,
  selectedId,
  selectedIds = [],
  onSelectBlock,
  onInsertBlock,
  onUpdateBlockProp,
  onMoveBlock,
  onDuplicateBlock,
  onRemoveBlock,
  showFrameMeta = true,
  useExternalOverlays = false,
  interactionDisabled = false,
  forcedPseudoState = 'normal',
  inlineFallback = false,
  zoomScale = 1,
  activeDragSource = null,
  onHoverBlock,
  onContextMenuBlock,
  onDropTargetChange,
  onPointerDownEmpty,
  onStageMeasure,
  editingComponentId,
}: CanvasSurfaceProps) {
  const activeBpId = breakpointId ?? device;
  const [dragOver, setDragOver] = useState<number | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const lastHoveredRef = useRef<string | null>(null);
  const dragRafRef = useRef<number | null>(null);
  const measureRafRef = useRef<number | null>(null);

  const scheduleMeasure = useCallback(() => {
    if (!onStageMeasure || !stageRef.current) return;
    if (measureRafRef.current !== null) return;
    measureRafRef.current = window.requestAnimationFrame(() => {
      measureRafRef.current = null;
      if (!stageRef.current) return;
      const measured = measureStageElements(stageRef.current, zoomScale);
      onStageMeasure(measured.stageWidth, measured.stageHeight, measured.rects);
    });
  }, [onStageMeasure, zoomScale]);

  useEffect(() => {
    scheduleMeasure();
  }, [activeBlocks, activeBpId, activeLang, activeVariant, device, project, scheduleMeasure]);

  useEffect(() => {
    if (!onStageMeasure || !stageRef.current || typeof ResizeObserver === 'undefined') return;
    const el = stageRef.current;
    const ro = new ResizeObserver(() => scheduleMeasure());
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (measureRafRef.current !== null) {
        window.cancelAnimationFrame(measureRafRef.current);
        measureRafRef.current = null;
      }
    };
  }, [onStageMeasure, scheduleMeasure]);

  useEffect(() => {
    return () => {
      if (dragRafRef.current !== null) {
        window.cancelAnimationFrame(dragRafRef.current);
      }
    };
  }, []);

  const toStagePoint = useCallback(
    (clientX: number, clientY: number): Point | null => {
      if (!stageRef.current) return null;
      const safeZoom = zoomScale > 0 && Number.isFinite(zoomScale) ? zoomScale : 1;
      const stageRect = stageRef.current.getBoundingClientRect();
      return {
        x: (clientX - stageRect.left) / safeZoom,
        y: (clientY - stageRect.top) / safeZoom,
      };
    },
    [zoomScale]
  );

  const emitHover = useCallback(
    (nextId: string | null) => {
      if (!onHoverBlock || lastHoveredRef.current === nextId) return;
      lastHoveredRef.current = nextId;
      onHoverBlock(nextId);
    },
    [onHoverBlock]
  );

  const handleDragStartBlock = useCallback(
    (blockId: string, event: React.DragEvent) => {
      if (interactionDisabled || isBlockOrAncestorLocked(activeBlocks, blockId)) {
        event.preventDefault();
        return;
      }
      event.dataTransfer.setData('application/x-canvascraft-id', blockId);
      event.dataTransfer.effectAllowed = 'move';
      const match = activeBlocks.find((b) => b.id === blockId);
      setActiveDragSession({
        source: { kind: 'existing', blockId },
        label: match?.type || 'Block',
        startedAt: Date.now(),
      });
    },
    [activeBlocks, interactionDisabled]
  );

  const handleDragEndBlock = useCallback(() => {
    setActiveDragSession(null);
    setDragOver(null);
    onDropTargetChange?.(null);
  }, [onDropTargetChange]);

  const resolveCurrentDragSource = useCallback(
    (event?: React.DragEvent): DragSourcePayload | null => {
      if (event) {
        const dtType = event.dataTransfer.getData('application/x-canvascraft-type') as BlockType;
        const dtId = event.dataTransfer.getData('application/x-canvascraft-id');
        if (dtType) return { kind: 'new', blockType: dtType };
        if (dtId) return { kind: 'existing', blockId: dtId };
      }
      return activeDragSource ?? getActiveDragSession()?.source ?? null;
    },
    [activeDragSource]
  );

  const handleStageDragOver = useCallback(
    (event: React.DragEvent) => {
      if (interactionDisabled) return;
      event.preventDefault();
      const source = resolveCurrentDragSource();
      if (!source || !stageRef.current || !onDropTargetChange) return;

      const clientX = event.clientX;
      const clientY = event.clientY;
      if (dragRafRef.current !== null) return;
      dragRafRef.current = window.requestAnimationFrame(() => {
        dragRafRef.current = null;
        if (!stageRef.current) return;
        const pt = toStagePoint(clientX, clientY);
        if (!pt) return;
        const measured = measureStageElements(stageRef.current, zoomScale);
        const stageBounds = normalizeRect(0, 0, measured.stageWidth, measured.stageHeight);
        const target = resolveDropTarget({
          pointer: pt,
          blocks: activeBlocks,
          rectsById: measured.rects,
          stageBounds,
          dragSource: source,
          breakpointId: activeBpId,
          project,
        });
        onDropTargetChange(target, clientX, clientY);
      });
    },
    [activeBlocks, activeBpId, interactionDisabled, onDropTargetChange, project, resolveCurrentDragSource, toStagePoint, zoomScale]
  );

  const handleStageDrop = useCallback(
    (event: React.DragEvent) => {
      if (interactionDisabled) return;
      event.preventDefault();
      event.stopPropagation();
      const source = resolveCurrentDragSource(event);
      setDragOver(null);
      onDropTargetChange?.(null);
      setActiveDragSession(null);
      if (!source || !stageRef.current) return;

      const pt = toStagePoint(event.clientX, event.clientY);
      if (!pt) {
        if (source.kind === 'new') onInsertBlock(source.blockType, activeBlocks.length);
        else onMoveBlock(source.blockId, activeBlocks.length);
        return;
      }

      const measured = measureStageElements(stageRef.current, zoomScale);
      const stageBounds = normalizeRect(0, 0, measured.stageWidth, measured.stageHeight);
      const target = resolveDropTarget({
        pointer: pt,
        blocks: activeBlocks,
        rectsById: measured.rects,
        stageBounds,
        dragSource: source,
        breakpointId: activeBpId,
        project,
      });

      if (!target.valid) return;
      if (source.kind === 'new') {
        onInsertBlock(source.blockType, target.index, target.parentId);
      } else {
        onMoveBlock(source.blockId, target.index, target.parentId);
      }
    },
    [
      activeBlocks,
      activeBpId,
      interactionDisabled,
      onDropTargetChange,
      onInsertBlock,
      onMoveBlock,
      project,
      resolveCurrentDragSource,
      toStagePoint,
      zoomScale,
    ]
  );

  const dropAt = useCallback(
    (event: React.DragEvent, index: number, parentId?: string) => {
      event.preventDefault();
      event.stopPropagation();
      const type = event.dataTransfer.getData('application/x-canvascraft-type') as BlockType;
      const id = event.dataTransfer.getData('application/x-canvascraft-id');
      if (type) onInsertBlock(type, index, parentId);
      else if (id) onMoveBlock(id, index, parentId);
      setDragOver(null);
      onDropTargetChange?.(null);
      setActiveDragSession(null);
    },
    [onDropTargetChange, onInsertBlock, onMoveBlock]
  );

  return (
    <div
      className="min-h-full px-4 py-5"
      onMouseLeave={() => emitHover(null)}
      onPointerDown={(event) => {
        if (interactionDisabled) return;
        if (event.button === 0 && event.target === event.currentTarget) {
          onPointerDownEmpty?.(event.clientX, event.clientY, event.shiftKey);
        }
      }}
      onClick={(event) => {
        if (interactionDisabled) return;
        if (event.target === event.currentTarget) {
          onSelectBlock(null);
        }
      }}
      onContextMenu={(event) => {
        if (interactionDisabled || !onContextMenuBlock) return;
        event.preventDefault();
        onContextMenuBlock(null, event.clientX, event.clientY);
      }}
      onDragOver={handleStageDragOver}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) {
          onDropTargetChange?.(null);
        }
      }}
      onDrop={handleStageDrop}
    >
      <div ref={stageRef} data-cc-stage-root="true" className="cc-site-root mx-auto w-full">
        <ProjectStylesheet
          project={project}
          blocks={(() => {
            if (editingComponentId) return activeBlocks;
            const glb = getActiveGlobalAssignmentsForPage(project, activePage.id);
            const defs = new Set((project.componentDefinitions || []).map((d) => d.id));
            const pre = [...glb.announcements, ...glb.headers]
              .filter((a) => defs.has(a.componentId))
              .map((a) => makeGlobalVirtualInstance(a, activePage.id));
            const post = [...glb.sections, ...glb.footers]
              .filter((a) => defs.has(a.componentId))
              .map((a) => makeGlobalVirtualInstance(a, activePage.id));
            return [...pre, ...activeBlocks, ...post];
          })()}
          scopeSelector=".cc-site-root"
          includeForcedStates
          activeDevice={device}
          activeBreakpointId={activeBpId}
          useMediaQueries={useMediaQueries}
          inlineFallback={inlineFallback}
        />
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
            {!editingComponentId && (() => {
              const glb = getActiveGlobalAssignmentsForPage(project, activePage.id);
              const defs = new Map((project.componentDefinitions || []).map((d) => [d.id, d]));
              const pre = [...glb.announcements, ...glb.headers].filter((a) => defs.has(a.componentId));
              return pre.map((assign) => {
                const vBlock = makeGlobalVirtualInstance(assign, activePage.id);
                return (
                  <div key={vBlock.id} data-cc-global-role={assign.role} className="relative border-b border-dashed border-violet-300/60">
                    <span className="pointer-events-none absolute right-2 top-1 z-10 rounded bg-violet-100 px-1.5 py-0.5 text-[9px] font-semibold text-violet-800">
                      Global {assign.role}: {defs.get(assign.componentId)?.name}
                    </span>
                    <ModularBlockRenderer
                      block={vBlock}
                      theme={project.theme}
                      project={project}
                      device={device}
                      breakpointId={activeBpId}
                      useMediaQueries={useMediaQueries}
                      lang={activeLang}
                      mode="editor"
                      interactionDisabled={true}
                    />
                  </div>
                );
              });
            })()}
            {activeBlocks.map((block, index) => {
              const hiddenForDevice = isBlockHiddenOnDevice(block, activeBpId, project);
              const isSelected = selectedId === block.id || selectedIds.includes(block.id);
              const isLocked = isBlockOrAncestorLocked(activeBlocks, block.id);
              const canDrag = !isLocked && !interactionDisabled;

              return (
                <div key={block.id}>
                  {!useExternalOverlays && (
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
                  )}

                  <div
                    role="button"
                    tabIndex={0}
                    data-cc-block-id={block.id}
                    data-cc-selected={isSelected ? 'true' : undefined}
                    data-cc-locked={isLocked ? 'true' : undefined}
                    aria-label={`${block.type} block${isLocked ? ' (locked)' : ''}`}
                    onMouseOver={(event) => {
                      if (interactionDisabled) return;
                      const closest = (event.target as HTMLElement | null)?.closest?.('[data-cc-block-id]');
                      const targetId = closest?.getAttribute('data-cc-block-id') ?? block.id;
                      emitHover(targetId);
                    }}
                    onClick={(event) => {
                      if (interactionDisabled) return;
                      event.stopPropagation();
                      onSelectBlock(block.id, {
                        shiftKey: event.shiftKey,
                        ctrlKey: event.ctrlKey,
                        metaKey: event.metaKey,
                      });
                    }}
                    onContextMenu={(event) => {
                      if (interactionDisabled || !onContextMenuBlock) return;
                      event.preventDefault();
                      event.stopPropagation();
                      onContextMenuBlock(block.id, event.clientX, event.clientY);
                    }}
                    onKeyDown={(event) => {
                      if (interactionDisabled) return;
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onSelectBlock(block.id, {
                          shiftKey: event.shiftKey,
                          ctrlKey: event.ctrlKey,
                          metaKey: event.metaKey,
                        });
                      }
                    }}
                    draggable={canDrag}
                    onDragStart={(event) => handleDragStartBlock(block.id, event)}
                    onDragEnd={handleDragEndBlock}
                    className={`group relative outline-none transition-shadow ${
                      !useExternalOverlays
                        ? isSelected
                          ? 'ring-2 ring-brand'
                          : 'hover:ring-1 hover:ring-control'
                        : ''
                    } ${hiddenForDevice ? 'opacity-35' : ''}`}
                  >
                    {!useExternalOverlays && (
                      <div
                        className={`absolute -top-7 left-1 z-10 items-center gap-0.5 rounded-md border border-line bg-surface p-0.5 ${
                          isSelected ? 'flex' : 'hidden group-hover:flex'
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
                          disabled={index === 0 || isLocked}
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
                          disabled={index === activeBlocks.length - 1 || isLocked}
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
                          disabled={isLocked}
                          onClick={(event) => {
                            event.stopPropagation();
                            onDuplicateBlock(block.id);
                          }}
                          className="p-1 text-subtle hover:text-ink disabled:opacity-30"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete block"
                          disabled={isLocked}
                          onClick={(event) => {
                            event.stopPropagation();
                            onRemoveBlock(block.id);
                          }}
                          className="p-1 text-subtle hover:text-negative disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    <ModularBlockRenderer
                      block={block}
                      theme={project.theme}
                      project={project}
                      device={device}
                      breakpointId={activeBpId}
                      useMediaQueries={useMediaQueries}
                      lang={activeLang}
                      mode="editor"
                      selectedId={selectedId}
                      selectedIds={selectedIds}
                      forcedPseudoState={forcedPseudoState}
                      inlineFallback={inlineFallback}
                      interactionDisabled={interactionDisabled}
                      useExternalOverlays={useExternalOverlays}
                      onSelectBlock={(childId, mods) => onSelectBlock(childId, mods)}
                      onUpdateBlock={onUpdateBlockProp}
                      onDragStartBlock={handleDragStartBlock}
                      onDragEndBlock={handleDragEndBlock}
                      onContextMenuBlock={(childId, e) => {
                        if (onContextMenuBlock) {
                          onContextMenuBlock(childId, e.clientX, e.clientY);
                        }
                      }}
                    />
                  </div>
                </div>
              );
            })}
            {!useExternalOverlays && (
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragOver(activeBlocks.length);
                }}
                onDragLeave={() => setDragOver((current) => (current === activeBlocks.length ? null : current))}
                onDrop={(event) => dropAt(event, activeBlocks.length)}
                className={`h-6 rounded ${dragOver === activeBlocks.length ? 'bg-brand/20' : ''}`}
              />
            )}
            {!editingComponentId && (() => {
              const glb = getActiveGlobalAssignmentsForPage(project, activePage.id);
              const defs = new Map((project.componentDefinitions || []).map((d) => [d.id, d]));
              const post = [...glb.sections, ...glb.footers].filter((a) => defs.has(a.componentId));
              return post.map((assign) => {
                const vBlock = makeGlobalVirtualInstance(assign, activePage.id);
                return (
                  <div key={vBlock.id} data-cc-global-role={assign.role} className="relative border-t border-dashed border-violet-300/60">
                    <span className="pointer-events-none absolute right-2 top-1 z-10 rounded bg-violet-100 px-1.5 py-0.5 text-[9px] font-semibold text-violet-800">
                      Global {assign.role}: {defs.get(assign.componentId)?.name}
                    </span>
                    <ModularBlockRenderer
                      block={vBlock}
                      theme={project.theme}
                      project={project}
                      device={device}
                      breakpointId={activeBpId}
                      useMediaQueries={useMediaQueries}
                      lang={activeLang}
                      mode="editor"
                      interactionDisabled={true}
                    />
                  </div>
                );
              });
            })()}
          </div>
        )}
      </div>
    </div>
  );
}
