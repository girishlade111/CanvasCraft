"use client";

import { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Grid3X3,
  Hand,
  Keyboard,
  Magnet,
  Maximize2,
  MousePointer2,
  RefreshCw,
  RotateCcw,
  Ruler,
  Shield,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { CanvasViewportState, PreviewDevice } from '@/lib/editor-types';
import { ZOOM_MIN, ZOOM_MAX, ZOOM_PRESETS, stepZoom } from '@/editor/canvas/viewport/viewport-state';
import { EDITOR_SHORTCUTS, type ShortcutCategory } from '@/editor/canvas/shortcuts/shortcut-registry';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
  onTogglePreference: (key: 'showGrid' | 'showGuides' | 'showDimensions' | 'snappingEnabled') => void;
  onToggleFallback: () => void;
  shortcutsOpen: boolean;
  onOpenShortcutsChange: (open: boolean) => void;
}

const SHORTCUT_CATEGORIES: ShortcutCategory[] = ['Tools & View', 'Selection & Edit', 'History & File'];

export function CanvasToolbar({
  viewport,
  device,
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
  shortcutsOpen,
  onOpenShortcutsChange,
}: CanvasToolbarProps) {
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);
  const zoomPercent = Math.round(viewport.zoom * 100);

  return (
    <>
      <div
        data-cc-canvas-toolbar="true"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-3 py-1.5"
      >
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
                  className="ui-mono num inline-flex h-7 min-w-[60px] items-center justify-center gap-1 rounded border border-line bg-raised px-2 text-[11px] font-medium text-ink hover:bg-soft"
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
              title="Reset zoom and pan (Ctrl/Cmd + 0)"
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
              aria-label="Toggle dimensions"
              aria-pressed={viewport.showDimensions}
              title="Toggle element dimension badges (hold Alt to view spacing)"
              onClick={() => onTogglePreference('showDimensions')}
              className={`flex h-7 w-7 items-center justify-center rounded border text-[12px] ${
                viewport.showDimensions
                  ? 'border-brand/40 bg-soft text-brand'
                  : 'border-transparent text-subtle hover:border-line hover:bg-raised hover:text-ink'
              }`}
            >
              <Ruler className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Right side: page info, mode status, fallback toggle, shortcuts */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="ui-mono hidden text-[11px] text-subtle xl:inline">
            /{pageSlug} {variantLabel ? `(${variantLabel})` : ''} [{lang.toUpperCase()}] | {blockCount} blocks | {device}
          </span>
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
