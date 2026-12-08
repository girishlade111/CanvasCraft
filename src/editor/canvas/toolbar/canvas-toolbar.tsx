"use client";

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Grid3X3,
  Hand,
  Keyboard,
  Laptop,
  Lock,
  Magnet,
  Maximize2,
  Monitor,
  MousePointer2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Ruler,
  ScanSearch,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tablet,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  BreakpointEditingMode,
  CanvasViewportState,
  PreviewDevice,
  ResponsiveBreakpoint,
  ViewportHeightMode,
} from '@/lib/editor-types';
import { ZOOM_MIN, ZOOM_MAX, ZOOM_PRESETS, stepZoom } from '@/editor/canvas/viewport/viewport-state';
import { EDITOR_SHORTCUTS, type ShortcutCategory } from '@/editor/canvas/shortcuts/shortcut-registry';
import { DEVICE_PRESETS, getDevicePresetById } from '@/editor/responsive/presets/device-presets';
import {
  getBreakpointLabel,
  getBreakpointWidthRangeLabel,
  resolveActiveBreakpointForWidth,
} from '@/editor/responsive/breakpoints/breakpoint-engine';
import { BASE_BREAKPOINT_ID } from '@/editor/responsive/types/responsive-types';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface CanvasToolbarProps {
  viewport: CanvasViewportState;
  device: PreviewDevice;
  breakpoints: ResponsiveBreakpoint[];
  blockCount: number;
  pageSlug: string;
  variantLabel?: string;
  lang: string;
  runtimeReady: boolean;
  compatibilityFallback: boolean;
  onSetTool: (tool: 'select' | 'hand') => void;
  onSetZoom: (zoom: number) => void;
  onFitToScreen: () => void;
  onResetViewport: () => void;
  onTogglePreference: (
    key: 'showGrid' | 'showGuides' | 'showDimensions' | 'snappingEnabled' | 'showRuler' | 'showBreakpointMarkers'
  ) => void;
  onToggleFallback: () => void;
  onSetViewportDimensions: (width: number, height?: number) => void;
  onSelectDevicePreset: (presetId: string) => void;
  onToggleOrientation: () => void;
  onSetHeightMode: (mode: ViewportHeightMode) => void;
  onSelectBreakpointTarget: (breakpointId: string, opts?: { moveViewport?: boolean }) => void;
  onSetBreakpointEditingMode: (mode: BreakpointEditingMode) => void;
  onOpenBreakpointManager: () => void;
  onRunViewportDiagnostics?: () => void;
  shortcutsOpen: boolean;
  onOpenShortcutsChange: (open: boolean) => void;
}

const SHORTCUT_CATEGORIES: ShortcutCategory[] = ['Tools & View', 'Selection & Edit', 'History & File'];

export function CanvasToolbar({
  viewport,
  device,
  breakpoints,
  blockCount,
  pageSlug,
  variantLabel,
  lang,
  runtimeReady,
  compatibilityFallback,
  onSetTool,
  onSetZoom,
  onFitToScreen,
  onResetViewport,
  onTogglePreference,
  onToggleFallback,
  onSetViewportDimensions,
  onSelectDevicePreset,
  onToggleOrientation,
  onSetHeightMode,
  onSelectBreakpointTarget,
  onSetBreakpointEditingMode,
  onOpenBreakpointManager,
  onRunViewportDiagnostics,
  shortcutsOpen,
  onOpenShortcutsChange,
}: CanvasToolbarProps) {
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);
  const [widthDraft, setWidthDraft] = useState(String(viewport.viewportWidth));
  const [heightDraft, setHeightDraft] = useState(String(viewport.viewportHeight));
  const [editingW, setEditingW] = useState(false);
  const [editingH, setEditingH] = useState(false);

  useEffect(() => {
    if (!editingW) setWidthDraft(String(viewport.viewportWidth));
  }, [viewport.viewportWidth, editingW]);

  useEffect(() => {
    if (!editingH) setHeightDraft(String(viewport.viewportHeight));
  }, [viewport.viewportHeight, editingH]);

  const zoomPercent = Math.round(viewport.zoom * 100);
  const activePreset = getDevicePresetById(viewport.selectedDevicePresetId);
  const detectedBp = resolveActiveBreakpointForWidth(breakpoints, viewport.viewportWidth);
  const activeBpLabel = getBreakpointLabel(breakpoints, viewport.activeBreakpointId);
  const isPinnedMismatch =
    viewport.breakpointEditingMode === 'pinned' &&
    viewport.activeBreakpointId !== detectedBp.id;

  const commitWidth = () => {
    setEditingW(false);
    const n = Number(widthDraft);
    if (Number.isFinite(n) && n > 0) {
      onSetViewportDimensions(n, undefined);
    } else {
      setWidthDraft(String(viewport.viewportWidth));
    }
  };

  const commitHeight = () => {
    setEditingH(false);
    const n = Number(heightDraft);
    if (Number.isFinite(n) && n > 0) {
      onSetViewportDimensions(viewport.viewportWidth, n);
    } else {
      setHeightDraft(String(viewport.viewportHeight));
    }
  };

  const PresetIcon =
    activePreset?.category === 'mobile'
      ? Smartphone
      : activePreset?.category === 'tablet'
        ? Tablet
        : activePreset?.category === 'laptop'
          ? Laptop
          : Monitor;

  return (
    <>
      <div
        data-cc-canvas-toolbar="true"
        className="flex flex-col border-b border-line bg-surface"
      >
        {/* Primary Canvas & Zoom Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
          <div className="flex flex-wrap items-center gap-1">
            {/* Tool selection */}
            <div className="flex items-center rounded-md border border-line bg-raised p-0.5" role="group" aria-label="Canvas tools">
              <button
                type="button"
                aria-label="Select tool (V)"
                aria-pressed={viewport.activeTool === 'select'}
                title="Select tool (V)"
                onClick={() => onSetTool('select')}
                className={`flex h-7 w-7 items-center justify-center rounded text-[12px] transition-colors ${
                  viewport.activeTool === 'select'
                    ? 'bg-surface text-brand shadow-sm'
                    : 'text-subtle hover:text-ink'
                }`}
              >
                <MousePointer2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Hand tool (H)"
                aria-pressed={viewport.activeTool === 'hand'}
                title="Hand tool (H) - Pan workspace (or hold Space + drag)"
                onClick={() => onSetTool('hand')}
                className={`flex h-7 w-7 items-center justify-center rounded text-[12px] transition-colors ${
                  viewport.activeTool === 'hand'
                    ? 'bg-surface text-brand shadow-sm'
                    : 'text-subtle hover:text-ink'
                }`}
              >
                <Hand className="h-3.5 w-3.5" />
              </button>
            </div>

            <span className="mx-1 h-4 w-px bg-line" aria-hidden="true" />

            {/* Zoom controls */}
            <div className="flex items-center gap-0.5" role="group" aria-label="Canvas zoom">
              <button
                type="button"
                aria-label="Zoom out"
                title="Zoom out (Ctrl/Cmd + -)"
                disabled={viewport.zoom <= ZOOM_MIN}
                onClick={() => onSetZoom(stepZoom(viewport.zoom, -1))}
                className="flex h-7 w-7 items-center justify-center rounded border border-transparent text-subtle hover:border-line hover:bg-raised hover:text-ink disabled:opacity-35"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>

              <DropdownMenu open={zoomMenuOpen} onOpenChange={setZoomMenuOpen}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Zoom level"
                    title="Select zoom preset"
                    className="ui-mono num inline-flex h-7 min-w-[58px] items-center justify-center gap-1 rounded border border-line bg-raised px-2 text-[11px] font-medium text-ink hover:bg-soft"
                  >
                    {zoomPercent}%
                    <ChevronDown className="h-3 w-3 text-subtle" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-[150px]">
                  {ZOOM_PRESETS.map((preset) => (
                    <DropdownMenuItem
                      key={preset}
                      onSelect={() => onSetZoom(preset)}
                      className="ui-mono num flex items-center justify-between text-[12px]"
                    >
                      <span>{Math.round(preset * 100)}%</span>
                      {Math.abs(viewport.zoom - preset) < 0.01 && (
                        <span className="text-[10px] font-medium text-brand">Active</span>
                      )}
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={onFitToScreen} className="text-[12px]">
                    Fit to screen <span className="ml-auto pl-4 text-[10px] text-subtle">F</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={onResetViewport} className="text-[12px]">
                    Reset view (100%) <span className="ml-auto pl-4 text-[10px] text-subtle">Ctrl+0</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <button
                type="button"
                aria-label="Zoom in"
                title="Zoom in (Ctrl/Cmd + +)"
                disabled={viewport.zoom >= ZOOM_MAX}
                onClick={() => onSetZoom(stepZoom(viewport.zoom, 1))}
                className="flex h-7 w-7 items-center justify-center rounded border border-transparent text-subtle hover:border-line hover:bg-raised hover:text-ink disabled:opacity-35"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                aria-label="Fit to screen"
                title="Fit canvas to workspace (F)"
                onClick={onFitToScreen}
                className="flex h-7 items-center gap-1 rounded border border-line bg-surface px-2 text-[11px] text-subtle hover:bg-raised hover:text-ink"
              >
                <Maximize2 className="h-3 w-3" />
                <span className="hidden sm:inline">Fit</span>
              </button>

              <button
                type="button"
                aria-label="Reset viewport"
                title="Reset zoom, pan, and viewport (Ctrl/Cmd + 0)"
                onClick={onResetViewport}
                className="flex h-7 w-7 items-center justify-center rounded border border-transparent text-subtle hover:border-line hover:bg-raised hover:text-ink"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>

            <span className="mx-1 h-4 w-px bg-line" aria-hidden="true" />

            {/* Visual preferences */}
            <div className="flex items-center gap-0.5" role="group" aria-label="Canvas guides and preferences">
              <button
                type="button"
                aria-label="Toggle workspace grid"
                aria-pressed={viewport.showGrid}
                title="Toggle workspace dot grid"
                onClick={() => onTogglePreference('showGrid')}
                className={`flex h-7 w-7 items-center justify-center rounded border text-[12px] ${
                  viewport.showGrid
                    ? 'border-brand/40 bg-soft text-brand'
                    : 'border-transparent text-subtle hover:border-line hover:bg-raised hover:text-ink'
                }`}
              >
                <Grid3X3 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Toggle alignment guides"
                aria-pressed={viewport.showGuides}
                title="Toggle alignment guides"
                onClick={() => onTogglePreference('showGuides')}
                className={`flex h-7 w-7 items-center justify-center rounded border text-[12px] ${
                  viewport.showGuides
                    ? 'border-brand/40 bg-soft text-brand'
                    : 'border-transparent text-subtle hover:border-line hover:bg-raised hover:text-ink'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Toggle snapping"
                aria-pressed={viewport.snappingEnabled}
                title="Toggle layout snapping (hold Alt while resizing to bypass)"
                onClick={() => onTogglePreference('snappingEnabled')}
                className={`flex h-7 w-7 items-center justify-center rounded border text-[12px] ${
                  viewport.snappingEnabled
                    ? 'border-brand/40 bg-soft text-brand'
                    : 'border-transparent text-subtle hover:border-line hover:bg-raised hover:text-ink'
                }`}
              >
                <Magnet className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Toggle responsive ruler"
                aria-pressed={viewport.showRuler}
                title="Toggle responsive CSS pixel ruler and breakpoint markers"
                onClick={() => onTogglePreference('showRuler')}
                className={`flex h-7 w-7 items-center justify-center rounded border text-[12px] ${
                  viewport.showRuler
                    ? 'border-brand/40 bg-soft text-brand'
                    : 'border-transparent text-subtle hover:border-line hover:bg-raised hover:text-ink'
                }`}
              >
                <Ruler className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Right side: page info, mode status, diagnostics, shortcuts */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="ui-mono hidden text-[11px] text-subtle xl:inline">
              /{pageSlug} {variantLabel ? `(${variantLabel})` : ''} [{lang.toUpperCase()}] | {blockCount} blocks
            </span>
            {onRunViewportDiagnostics && !compatibilityFallback && (
              <button
                type="button"
                onClick={onRunViewportDiagnostics}
                title="Run responsive overflow & layout diagnostics on current viewport"
                className="inline-flex h-7 items-center gap-1 rounded border border-line bg-raised px-2 text-[10px] font-medium text-ink hover:bg-soft"
              >
                <ScanSearch className="h-3 w-3 text-brand" />
                <span className="hidden sm:inline">Scan</span>
              </button>
            )}
            <span
              className="inline-flex items-center gap-1 rounded border border-line bg-raised px-1.5 py-0.5 text-[10px] text-subtle"
              title="Isolated CSS/DOM viewport via dedicated canvas runtime route and typed postMessage bridge"
            >
              <Shield className="h-3 w-3 text-brand" />
              {compatibilityFallback ? 'Compatibility Canvas' : runtimeReady ? 'Isolated Viewport' : 'Connecting...'}
            </span>
            <button
              type="button"
              onClick={onToggleFallback}
              className="rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] text-subtle hover:text-ink"
              title="Toggle between isolated iframe canvas and inline compatibility fallback"
            >
              {compatibilityFallback ? 'Use Isolated Frame' : 'Inline Fallback'}
            </button>
            <button
              type="button"
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
              onClick={() => onOpenShortcutsChange(true)}
              className="flex h-7 w-7 items-center justify-center rounded border border-line bg-surface text-subtle hover:bg-raised hover:text-ink"
            >
              <Keyboard className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Responsive Viewport & Breakpoint Bar */}
        <div
          data-cc-responsive-toolbar="true"
          className="flex flex-wrap items-center justify-between gap-2 border-t border-rule bg-raised/60 px-3 py-1"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Device Presets */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Device preset"
                  className="inline-flex h-7 items-center gap-1.5 rounded border border-line bg-surface px-2 text-[11px] font-medium text-ink hover:bg-soft"
                >
                  <PresetIcon className="h-3.5 w-3.5 text-brand" />
                  <span>{activePreset ? activePreset.name : 'Custom Viewport'}</span>
                  <ChevronDown className="h-3 w-3 text-subtle" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-64">
                <DropdownMenuLabel className="text-[10px] uppercase tracking-wide text-subtle">
                  CSS Viewport Presets (Separate from Breakpoints)
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {DEVICE_PRESETS.map((preset) => (
                  <DropdownMenuItem
                    key={preset.id}
                    onSelect={() => onSelectDevicePreset(preset.id)}
                    className="flex items-center justify-between text-[12px]"
                  >
                    <span>{preset.name}</span>
                    <span className="ui-mono num text-[10px] text-subtle">
                      {preset.width} x {preset.height}
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Editable Width x Height */}
            <div className="flex items-center gap-1 rounded border border-line bg-surface px-1.5 py-0.5">
              <label className="flex items-center gap-1 text-[10px] text-subtle">
                <span>W</span>
                <input
                  type="number"
                  aria-label="Viewport width (px)"
                  min={240}
                  max={3840}
                  value={widthDraft}
                  onFocus={() => setEditingW(true)}
                  onChange={(e) => setWidthDraft(e.target.value)}
                  onBlur={commitWidth}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitWidth();
                    if (e.key === 'Escape') {
                      setEditingW(false);
                      setWidthDraft(String(viewport.viewportWidth));
                      (e.target as HTMLInputElement).blur();
                    }
                  }}
                  className="ui-mono num h-5 w-14 rounded bg-raised px-1 text-center text-[11px] font-medium text-ink outline-none focus:ring-1 focus:ring-brand"
                />
              </label>
              <span className="text-[10px] text-subtle">x</span>
              <label className="flex items-center gap-1 text-[10px] text-subtle">
                <span>H</span>
                <input
                  type="number"
                  aria-label="Viewport height (px)"
                  min={240}
                  max={2400}
                  value={heightDraft}
                  onFocus={() => setEditingH(true)}
                  onChange={(e) => setHeightDraft(e.target.value)}
                  onBlur={commitHeight}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitHeight();
                    if (e.key === 'Escape') {
                      setEditingH(false);
                      setHeightDraft(String(viewport.viewportHeight));
                      (e.target as HTMLInputElement).blur();
                    }
                  }}
                  className="ui-mono num h-5 w-14 rounded bg-raised px-1 text-center text-[11px] font-medium text-ink outline-none focus:ring-1 focus:ring-brand"
                />
              </label>
              <span className="text-[10px] text-subtle">px</span>
            </div>

            {/* Height Mode (Auto vs Fixed Viewport) */}
            <button
              type="button"
              aria-label="Toggle fixed viewport height"
              aria-pressed={viewport.viewportHeightMode === 'fixed'}
              title={
                viewport.viewportHeightMode === 'fixed'
                  ? 'Fixed Viewport Height (vh/dvh/fixed/sticky match H). Click for Auto-grow.'
                  : 'Auto Document Height. Click for Fixed Viewport Height (tests vh/sticky/fixed).'
              }
              onClick={() =>
                onSetHeightMode(viewport.viewportHeightMode === 'fixed' ? 'auto' : 'fixed')
              }
              className={`h-7 rounded border px-2 text-[10px] font-medium ${
                viewport.viewportHeightMode === 'fixed'
                  ? 'border-brand/50 bg-soft text-brand'
                  : 'border-line bg-surface text-subtle hover:text-ink'
              }`}
            >
              {viewport.viewportHeightMode === 'fixed' ? 'Fixed H' : 'Auto H'}
            </button>

            {/* Portrait / Landscape Orientation Toggle */}
            <button
              type="button"
              aria-label="Switch portrait and landscape orientation"
              title={`Orientation: ${viewport.orientation} (click to swap W and H)`}
              onClick={onToggleOrientation}
              className="inline-flex h-7 items-center gap-1 rounded border border-line bg-surface px-2 text-[10px] text-ink hover:bg-soft"
            >
              <RotateCw className="h-3 w-3 text-subtle" />
              <span className="capitalize">{viewport.orientation}</span>
            </button>
          </div>

          {/* Breakpoint Target & Breakpoint Manager */}
          <div className="flex flex-wrap items-center gap-1.5">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Active breakpoint"
                  className={`inline-flex h-7 items-center gap-1.5 rounded border px-2 text-[11px] font-medium ${
                    isPinnedMismatch
                      ? 'border-amber-400 bg-amber-50 text-amber-950'
                      : 'border-brand/40 bg-soft text-brand'
                  }`}
                >
                  {viewport.breakpointEditingMode === 'pinned' && <Lock className="h-3 w-3" />}
                  <span>Editing: {activeBpLabel}</span>
                  <ChevronDown className="h-3 w-3 opacity-70" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72">
                <DropdownMenuLabel className="text-[10px] uppercase tracking-wide text-subtle">
                  Select Breakpoint Layer
                </DropdownMenuLabel>
                <DropdownMenuItem
                  onSelect={() =>
                    onSelectBreakpointTarget(BASE_BREAKPOINT_ID, {
                      moveViewport: viewport.breakpointEditingMode === 'auto',
                    })
                  }
                  className="flex items-center justify-between text-[12px]"
                >
                  <span>Desktop (Base)</span>
                  <span className="text-[10px] text-subtle">
                    {getBreakpointWidthRangeLabel(breakpoints, BASE_BREAKPOINT_ID)}
                  </span>
                </DropdownMenuItem>
                {breakpoints.map((bp) => (
                  <DropdownMenuItem
                    key={bp.id}
                    disabled={bp.enabled === false}
                    onSelect={() =>
                      onSelectBreakpointTarget(bp.id, {
                        moveViewport: viewport.breakpointEditingMode === 'auto',
                      })
                    }
                    className="flex items-center justify-between text-[12px]"
                  >
                    <span>
                      {bp.name}
                      {bp.enabled === false ? ' (Disabled)' : ''}
                    </span>
                    <span className="ui-mono num text-[10px] text-subtle">&lt;= {bp.maxWidth}px</span>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() =>
                    onSetBreakpointEditingMode(
                      viewport.breakpointEditingMode === 'auto' ? 'pinned' : 'auto'
                    )
                  }
                  className="flex items-center justify-between text-[11px]"
                >
                  <span>Editing Mode</span>
                  <span className="font-medium text-brand">
                    {viewport.breakpointEditingMode === 'auto'
                      ? 'AUTO (follows width)'
                      : 'PINNED (manual target)'}
                  </span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onOpenBreakpointManager} className="text-[12px] font-medium text-brand">
                  Manage Breakpoints...
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {isPinnedMismatch && (
              <span
                className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-950"
                title="Pinned breakpoint differs from viewport width breakpoint"
              >
                Viewport matches {getBreakpointLabel(breakpoints, detectedBp.id)}
              </span>
            )}

            <button
              type="button"
              aria-label="Open Breakpoint Manager"
              title="Manage custom breakpoints"
              onClick={onOpenBreakpointManager}
              className="inline-flex h-7 items-center gap-1 rounded border border-line bg-surface px-2 text-[11px] font-medium text-ink hover:bg-soft"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-brand" />
              <span className="hidden md:inline">Breakpoints</span>
            </button>
          </div>
        </div>
      </div>

      <Dialog open={shortcutsOpen} onOpenChange={onOpenShortcutsChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-[16px]">Canvas Keyboard Shortcuts</DialogTitle>
            <DialogDescription className="text-[12px] text-subtle">
              Shortcuts are disabled automatically while typing in inputs or editing text inline.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] space-y-4 overflow-auto pr-1">
            {SHORTCUT_CATEGORIES.map((category) => (
              <div key={category}>
                <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-subtle">{category}</h4>
                <div className="divide-y divide-rule rounded-lg border border-line bg-raised/50">
                  {EDITOR_SHORTCUTS.filter((s) => s.category === category).map((shortcut) => (
                    <div key={shortcut.id} className="flex items-center justify-between gap-3 px-3 py-2 text-[12px]">
                      <div>
                        <div className="font-medium text-ink">{shortcut.label}</div>
                        <div className="text-[11px] text-subtle">{shortcut.description}</div>
                      </div>
                      <kbd className="ui-mono shrink-0 rounded border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-ink">
                        {shortcut.keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function RuntimeErrorBanner({
  message,
  onReload,
  onFallback,
}: {
  message: string;
  onReload: () => void;
  onFallback: () => void;
}) {
  return (
    <div
      role="alert"
      className="mx-3 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] text-amber-950"
    >
      <span className="inline-flex items-center gap-1.5">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        {message}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onReload}
          className="inline-flex items-center gap-1 rounded border border-amber-400 bg-white px-2 py-1 text-[11px] font-medium hover:bg-amber-100"
        >
          <RefreshCw className="h-3 w-3" /> Reload Canvas
        </button>
        <button
          type="button"
          onClick={onFallback}
          className="rounded border border-amber-400 bg-amber-700 px-2 py-1 text-[11px] font-medium text-white hover:bg-amber-800"
        >
          Use Inline Compatibility Mode
        </button>
      </div>
    </div>
  );
}
