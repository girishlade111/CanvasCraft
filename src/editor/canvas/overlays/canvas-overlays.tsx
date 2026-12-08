"use client";

import { Lock } from 'lucide-react';
import type { EditorComponent } from '@/lib/editor-types';
import { blockRegistry } from '@/editor/registry';
import type { Rect } from '@/editor/canvas/geometry/canvas-geometry';
import { stageRectToWorkspaceRect } from '@/editor/canvas/geometry/canvas-geometry';
import type { BlockResizeCapability, ResizeHandle } from '@/editor/canvas/resize/resize-capabilities';
import type { GuideLine, SpacingMeasurement } from '@/editor/canvas/snapping/snap-engine';
import type { DropTargetDescriptor } from '@/editor/canvas/drag-drop/drop-target-engine';

const HANDLE_CURSORS: Record<ResizeHandle, string> = {
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
};

function handlePositionStyle(handle: ResizeHandle): React.CSSProperties {
  const base: React.CSSProperties = { position: 'absolute' };
  if (handle.includes('n')) base.top = -5;
  else if (handle.includes('s')) base.bottom = -5;
  else base.top = '50%';

  if (handle.includes('w')) base.left = -5;
  else if (handle.includes('e')) base.right = -5;
  else base.left = '50%';

  const tx = !handle.includes('w') && !handle.includes('e') ? '-50%' : '0';
  const ty = !handle.includes('n') && !handle.includes('s') ? '-50%' : '0';
  if (tx !== '0' || ty !== '0') {
    base.transform = `translate(${tx}, ${ty})`;
  }
  return base;
}

export interface ActiveResizeVisual {
  blockId: string;
  width: number;
  height: number;
  snapped: boolean;
  aspectLocked: boolean;
}

export interface CanvasOverlaysProps {
  zoom: number;
  rectsById: Record<string, Rect>;
  blockIndex: Map<string, EditorComponent>;
  selectedIds: string[];
  primarySelectedId: string | null;
  hoveredId: string | null;
  lockedMap: Record<string, boolean>;
  resizeCapability: BlockResizeCapability | null;
  activeResize: ActiveResizeVisual | null;
  showDimensions: boolean;
  showGuides: boolean;
  guides: GuideLine[];
  spacings: SpacingMeasurement[];
  marqueeWorkspaceRect: Rect | null;
  dropTarget: DropTargetDescriptor | null;
  onStartResize: (handle: ResizeHandle, event: React.PointerEvent) => void;
  floatingToolbar?: React.ReactNode;
}

export function CanvasOverlays({
  zoom,
  rectsById,
  blockIndex,
  selectedIds,
  primarySelectedId,
  hoveredId,
  lockedMap,
  resizeCapability,
  activeResize,
  showDimensions,
  showGuides,
  guides,
  spacings,
  marqueeWorkspaceRect,
  dropTarget,
  onStartResize,
  floatingToolbar,
}: CanvasOverlaysProps) {
  const origin = { x: 0, y: 0 };

  const hoveredRect =
    hoveredId && !selectedIds.includes(hoveredId) && rectsById[hoveredId]
      ? stageRectToWorkspaceRect(rectsById[hoveredId], origin, zoom)
      : null;

  const hoveredBlock = hoveredId ? blockIndex.get(hoveredId) : null;

  return (
    <div
      data-cc-canvas-overlays="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-visible"
    >
      {/* Hover outline */}
      {hoveredRect && hoveredBlock && (
        <div
          style={{
            left: hoveredRect.left,
            top: hoveredRect.top,
            width: hoveredRect.width,
            height: hoveredRect.height,
          }}
          className="absolute border border-dashed border-brand/70"
        >
          <span className="ui-mono absolute -top-5 left-0 rounded bg-brand/90 px-1.5 py-0.5 text-[10px] font-medium text-white">
            {blockRegistry.has(hoveredBlock.type)
              ? blockRegistry.require(hoveredBlock.type).displayName
              : hoveredBlock.type}
          </span>
        </div>
      )}

      {/* Selection bounding boxes */}
      {selectedIds.map((id) => {
        const rawRect = rectsById[id];
        const block = blockIndex.get(id);
        if (!rawRect || !block) return null;
        const rect = stageRectToWorkspaceRect(rawRect, origin, zoom);
        const isPrimary = id === primarySelectedId;
        const isLocked = Boolean(lockedMap[id]);
        const label = blockRegistry.has(block.type)
          ? blockRegistry.require(block.type).displayName
          : block.type;
        const displayW = activeResize && activeResize.blockId === id ? activeResize.width : Math.round(rawRect.width);
        const displayH = activeResize && activeResize.blockId === id ? activeResize.height : Math.round(rawRect.height);

        return (
          <div
            key={id}
            data-cc-selection-box={id}
            style={{
              left: rect.left,
              top: rect.top,
              width: rect.width,
              height: rect.height,
            }}
            className={`absolute ${
              isLocked
                ? 'border-2 border-amber-500/90'
                : isPrimary
                  ? 'border-2 border-brand'
                  : 'border border-brand/80 bg-brand/5'
            }`}
          >
            {/* Dimension / Lock pill */}
            {(showDimensions || isLocked || (activeResize && activeResize.blockId === id)) && (
              <div
                className={`ui-mono num absolute -bottom-6 left-0 flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-white shadow-sm ${
                  isLocked ? 'bg-amber-600' : 'bg-ink'
                }`}
              >
                {isLocked && <Lock className="h-2.5 w-2.5" />}
                <span>{label}</span>
                {showDimensions && (
                  <span className="opacity-85">
                    {displayW} x {displayH}
                  </span>
                )}
                {activeResize && activeResize.blockId === id && activeResize.aspectLocked && (
                  <span className="rounded bg-brand px-1 text-[9px]">Ratio</span>
                )}
                {activeResize && activeResize.blockId === id && activeResize.snapped && (
                  <span className="rounded bg-emerald-600 px-1 text-[9px]">Snap</span>
                )}
              </div>
            )}

            {/* Resize handles on primary single unlocked selection */}
            {isPrimary &&
              selectedIds.length === 1 &&
              !isLocked &&
              resizeCapability?.resizable &&
              resizeCapability.handles.map((handle) => {
                const isHorizontalEdge = handle === 'n' || handle === 's';
                const isVerticalEdge = handle === 'e' || handle === 'w';
                return (
                  <button
                    key={handle}
                    type="button"
                    aria-label={`Resize ${handle}`}
                    data-cc-resize-handle={handle}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onStartResize(handle, e);
                    }}
                    style={{
                      ...handlePositionStyle(handle),
                      cursor: HANDLE_CURSORS[handle],
                    }}
                    className={`pointer-events-auto flex items-center justify-center rounded-full border border-brand bg-white shadow-sm transition-transform hover:scale-110 ${
                      isHorizontalEdge
                        ? 'h-2.5 w-6'
                        : isVerticalEdge
                          ? 'h-6 w-2.5'
                          : 'h-3 w-3'
                    }`}
                  />
                );
              })}
          </div>
        );
      })}

      {/* Alignment / Snap Guides */}
      {showGuides &&
        guides.map((guide) => {
          const isX = guide.axis === 'x';
          const pos = (isX ? guide.position : guide.position) * zoom;
          const start = guide.start * zoom;
          const end = guide.end * zoom;
          const length = Math.max(8, end - start);
          return (
            <div
              key={guide.id}
              data-cc-guide-line={guide.id}
              style={
                isX
                  ? { left: pos, top: start, width: 1, height: length }
                  : { left: start, top: pos, width: length, height: 1 }
              }
              className={`absolute ${
                guide.kind === 'size-match' ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
            >
              {guide.label && (
                <span className="ui-mono absolute left-1 top-1 whitespace-nowrap rounded bg-rose-600 px-1 py-0.5 text-[9px] font-medium text-white">
                  {guide.label}
                </span>
              )}
            </div>
          );
        })}

      {/* Spacing distance indicators */}
      {spacings.map((sp) => {
        const start = Math.min(sp.from, sp.to) * zoom;
        const end = Math.max(sp.from, sp.to) * zoom;
        const length = Math.max(1, end - start);
        const cross = sp.crossPosition * zoom;
        return (
          <div
            key={sp.id}
            data-cc-spacing-indicator={sp.id}
            style={
              sp.axis === 'x'
                ? { left: start, top: cross, width: length, height: 1 }
                : { left: cross, top: start, width: 1, height: length }
            }
            className="absolute bg-amber-500"
          >
            <span className="ui-mono num absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded bg-amber-600 px-1 py-0.5 text-[9px] font-medium text-white">
              {sp.label}
            </span>
          </div>
        );
      })}

      {/* Drop indicators */}
      {dropTarget && (
        <>
          {dropTarget.containerRect && (
            <div
              data-cc-drop-container="true"
              style={{
                left: dropTarget.containerRect.left * zoom,
                top: dropTarget.containerRect.top * zoom,
                width: dropTarget.containerRect.width * zoom,
                height: dropTarget.containerRect.height * zoom,
              }}
              className={`absolute rounded-md border-2 border-dashed ${
                dropTarget.valid
                  ? 'border-brand/70 bg-brand/5'
                  : 'border-red-500/80 bg-red-500/10'
              }`}
            />
          )}
          {dropTarget.valid && dropTarget.indicatorRect && (
            <div
              data-cc-drop-indicator="valid"
              style={{
                left: dropTarget.indicatorRect.left * zoom,
                top: dropTarget.indicatorRect.top * zoom,
                width: Math.max(3, dropTarget.indicatorRect.width * zoom),
                height: Math.max(3, dropTarget.indicatorRect.height * zoom),
              }}
              className="absolute rounded-full bg-brand shadow-sm"
            />
          )}
          {!dropTarget.valid && dropTarget.reason && (
            <div
              data-cc-drop-indicator="invalid"
              style={{
                left: dropTarget.containerRect ? dropTarget.containerRect.left * zoom + 8 : 12,
                top: dropTarget.containerRect ? dropTarget.containerRect.top * zoom + 8 : 12,
              }}
              className="absolute rounded bg-red-600 px-2 py-1 text-[11px] font-medium text-white shadow-sm"
            >
              {dropTarget.reason}
            </div>
          )}
        </>
      )}

      {/* Marquee selection box */}
      {marqueeWorkspaceRect && (
        <div
          data-cc-marquee-box="true"
          style={{
            left: marqueeWorkspaceRect.left,
            top: marqueeWorkspaceRect.top,
            width: marqueeWorkspaceRect.width,
            height: marqueeWorkspaceRect.height,
          }}
          className="absolute border border-brand bg-brand/10"
        />
      )}

      {/* Floating Element Toolbar */}
      {floatingToolbar}
    </div>
  );
}
