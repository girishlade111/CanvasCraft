"use client";

import { useMemo } from 'react';
import type { ResponsiveBreakpoint } from '@/editor/responsive/types/responsive-types';
import { BASE_BREAKPOINT_ID } from '@/editor/responsive/types/responsive-types';
import { getBreakpointLabel } from '@/editor/responsive/breakpoints/breakpoint-engine';

export interface ResponsiveRulerProps {
  viewportWidth: number;
  zoom: number;
  breakpoints: readonly ResponsiveBreakpoint[];
  activeBreakpointId: string;
  showBreakpointMarkers: boolean;
  onSelectBreakpoint: (breakpointId: string) => void;
  onSelectWidth: (width: number) => void;
}

/**
 * Horizontal CSS-pixel ruler aligned to the left edge of the stage (`0px`)
 * and scaled accurately by `zoom`. Displays adaptive pixel ticks, current
 * viewport width marker, and clickable breakpoint thresholds.
 */
export function ResponsiveRuler({
  viewportWidth,
  zoom,
  breakpoints,
  activeBreakpointId,
  showBreakpointMarkers,
  onSelectBreakpoint,
  onSelectWidth,
}: ResponsiveRulerProps) {
  const safeZoom = zoom > 0 && Number.isFinite(zoom) ? zoom : 1;
  const maxEnabledThreshold = breakpoints.reduce(
    (max, bp) => (bp.enabled !== false && bp.maxWidth > max ? bp.maxWidth : max),
    1024
  );
  const rulerLogicalMax = Math.max(viewportWidth + 160, maxEnabledThreshold + 240, 1440);
  const rulerScaledWidth = Math.round(rulerLogicalMax * safeZoom);
  const currentScaledWidth = Math.round(viewportWidth * safeZoom);

  // Adaptive tick step so labels never collide at low zoom
  const majorStep = safeZoom < 0.35 ? 400 : safeZoom < 0.6 ? 200 : safeZoom < 1.25 ? 100 : 50;
  const ticks = useMemo(() => {
    const out: number[] = [];
    for (let x = 0; x <= rulerLogicalMax; x += majorStep) {
      out.push(x);
    }
    return out;
  }, [majorStep, rulerLogicalMax]);

  const enabledBreakpoints = useMemo(
    () => breakpoints.filter((bp) => bp.enabled !== false),
    [breakpoints]
  );

  const activeLabel = getBreakpointLabel(breakpoints, activeBreakpointId);

  return (
    <div
      data-cc-responsive-ruler="true"
      className="relative mb-1.5 select-none overflow-hidden rounded-md border border-line bg-surface/95"
      style={{ width: Math.max(currentScaledWidth, rulerScaledWidth), height: 34 }}
    >
      {/* Active viewport width band */}
      <div
        className="pointer-events-none absolute inset-y-0 left-0 bg-brand/10 border-r-2 border-brand"
        style={{ width: currentScaledWidth }}
      />

      {/* Clickable CSS pixel scale */}
      <div
        role="slider"
        aria-label="Responsive ruler viewport width"
        aria-valuemin={240}
        aria-valuemax={3840}
        aria-valuenow={viewportWidth}
        tabIndex={0}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const logicalX = Math.round((e.clientX - rect.left) / safeZoom);
          if (logicalX >= 240 && logicalX <= 3840) {
            onSelectWidth(logicalX);
          }
        }}
        className="relative h-full w-full cursor-crosshair"
      >
        {ticks.map((x) => {
          const left = Math.round(x * safeZoom);
          return (
            <div
              key={x}
              style={{ left }}
              className="pointer-events-none absolute bottom-0 top-0 border-l border-line/70"
            >
              <span className="ui-mono num ml-1 text-[9px] leading-none text-subtle">{x}</span>
            </div>
          );
        })}

        {/* Current width readout badge */}
        <div
          style={{ left: Math.max(4, currentScaledWidth - 88) }}
          className="pointer-events-none absolute bottom-0.5 rounded bg-brand px-1.5 py-0.5 text-[9px] font-medium text-white shadow-sm"
        >
          {viewportWidth}px · {activeLabel}
        </div>

        {/* Breakpoint threshold markers */}
        {showBreakpointMarkers && (
          <>
            <button
              type="button"
              title="Desktop Base (>= largest threshold)"
              onClick={(e) => {
                e.stopPropagation();
                onSelectBreakpoint(BASE_BREAKPOINT_ID);
              }}
              style={{ left: Math.round((maxEnabledThreshold + 120) * safeZoom) }}
              className={`absolute top-0.5 -translate-x-1/2 rounded px-1.5 py-0.5 text-[9px] font-medium border ${
                activeBreakpointId === BASE_BREAKPOINT_ID
                  ? 'border-brand bg-brand text-white'
                  : 'border-line bg-raised text-ink hover:border-brand'
              }`}
            >
              Base
            </button>
            {enabledBreakpoints.map((bp) => {
              const left = Math.round(bp.maxWidth * safeZoom);
              const isActive = activeBreakpointId === bp.id;
              return (
                <button
                  key={bp.id}
                  type="button"
                  title={`${bp.name}: max-width ${bp.maxWidth}px (click to inspect)`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectBreakpoint(bp.id);
                  }}
                  style={{ left }}
                  className={`absolute bottom-0.5 -translate-x-1/2 rounded border px-1 py-0.5 text-[9px] font-medium transition-colors ${
                    isActive
                      ? 'border-brand bg-brand text-white'
                      : 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                  }`}
                >
                  {bp.name} {bp.maxWidth}
                </button>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}
