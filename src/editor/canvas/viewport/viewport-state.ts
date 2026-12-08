import type { CanvasViewportState, PreviewDevice } from '@/lib/editor-types';
import {
  BASE_BREAKPOINT_ID,
  DEFAULT_DESKTOP_VIEWPORT_HEIGHT,
  DEFAULT_DESKTOP_VIEWPORT_WIDTH,
} from '@/editor/responsive/types/responsive-types';
import { clampViewportHeight, clampViewportWidth } from '@/editor/responsive/presets/device-presets';

export const ZOOM_MIN = 0.1;
export const ZOOM_MAX = 4.0;
export const ZOOM_PRESETS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4] as const;

export const PAN_MIN = -4000;
export const PAN_MAX = 4000;

export const DEVICE_VIEWPORT_WIDTHS: Record<PreviewDevice, number | null> = {
  desktop: null,
  tablet: 768,
  mobile: 390,
};

export const DESKTOP_MIN_LOGICAL_WIDTH = 1024;

/**
 * Compute logical CSS website viewport width independently of visual canvas zoom.
 * Desktop stays >= 1024px so zooming never triggers tablet/mobile breakpoints.
 */
export function computeStageLogicalWidth(device: PreviewDevice, workspaceWidth: number): number {
  const fixed = DEVICE_VIEWPORT_WIDTHS[device];
  if (fixed) return fixed;
  const safeWidth = Number.isFinite(workspaceWidth) ? workspaceWidth : DESKTOP_MIN_LOGICAL_WIDTH;
  return Math.max(DESKTOP_MIN_LOGICAL_WIDTH, Math.round(safeWidth - 32));
}

export interface CanvasVisualPreferences {
  showGrid: boolean;
  showGuides: boolean;
  showDimensions: boolean;
  snappingEnabled: boolean;
  showRuler: boolean;
  showBreakpointMarkers: boolean;
}

export const DEFAULT_CANVAS_PREFERENCES: CanvasVisualPreferences = {
  showGrid: true,
  showGuides: true,
  showDimensions: true,
  snappingEnabled: true,
  showRuler: true,
  showBreakpointMarkers: true,
};

export function createDefaultViewportState(prefs: Partial<CanvasVisualPreferences> = {}): CanvasViewportState {
  return {
    zoom: 1,
    panX: 0,
    panY: 0,
    activeTool: 'select',
    showGrid: prefs.showGrid ?? DEFAULT_CANVAS_PREFERENCES.showGrid,
    showGuides: prefs.showGuides ?? DEFAULT_CANVAS_PREFERENCES.showGuides,
    showDimensions: prefs.showDimensions ?? DEFAULT_CANVAS_PREFERENCES.showDimensions,
    snappingEnabled: prefs.snappingEnabled ?? DEFAULT_CANVAS_PREFERENCES.snappingEnabled,
    viewportWidth: clampViewportWidth(DEFAULT_DESKTOP_VIEWPORT_WIDTH),
    viewportHeight: clampViewportHeight(DEFAULT_DESKTOP_VIEWPORT_HEIGHT),
    viewportHeightMode: 'auto',
    selectedDevicePresetId: 'laptop',
    activeBreakpointId: BASE_BREAKPOINT_ID,
    breakpointEditingMode: 'auto',
    orientation: 'landscape',
    showRuler: prefs.showRuler ?? DEFAULT_CANVAS_PREFERENCES.showRuler,
    showBreakpointMarkers: prefs.showBreakpointMarkers ?? DEFAULT_CANVAS_PREFERENCES.showBreakpointMarkers,
  };
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.round(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom)) * 1000) / 1000;
}

export function clampPan(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.max(PAN_MIN, Math.min(PAN_MAX, value)) * 100) / 100;
}

export function stepZoom(currentZoom: number, direction: 1 | -1): number {
  const current = clampZoom(currentZoom);
  if (direction > 0) {
    const next = ZOOM_PRESETS.find((preset) => preset > current + 0.01);
    return next ?? clampZoom(current * 1.25);
  }
  const reversed = [...ZOOM_PRESETS].reverse();
  const prev = reversed.find((preset) => preset < current - 0.01);
  return prev ?? clampZoom(current / 1.25);
}

/**
 * Zoom around a focal point `(focalX, focalY)` in workspace-local coordinates so
 * the canvas point underneath the pointer remains anchored.
 */
export function zoomAtPoint(
  viewport: Pick<CanvasViewportState, 'zoom' | 'panX' | 'panY'>,
  nextZoomRaw: number,
  focalX: number,
  focalY: number
): { zoom: number; panX: number; panY: number } {
  const prevZoom = clampZoom(viewport.zoom);
  const nextZoom = clampZoom(nextZoomRaw);
  if (prevZoom === nextZoom || !Number.isFinite(focalX) || !Number.isFinite(focalY)) {
    return { zoom: nextZoom, panX: clampPan(viewport.panX), panY: clampPan(viewport.panY) };
  }
  const worldX = (focalX - viewport.panX) / prevZoom;
  const worldY = (focalY - viewport.panY) / prevZoom;
  return {
    zoom: nextZoom,
    panX: clampPan(focalX - worldX * nextZoom),
    panY: clampPan(focalY - worldY * nextZoom),
  };
}

/**
 * Compute zoom & pan to fit a device stage `(contentWidth x contentHeight)` inside
 * an available workspace `(workspaceWidth x workspaceHeight)` with padding.
 */
export function computeFitToScreen(opts: {
  workspaceWidth: number;
  workspaceHeight: number;
  contentWidth: number;
  contentHeight: number;
  padding?: number;
  maxFitZoom?: number;
}): { zoom: number; panX: number; panY: number } {
  const padding = opts.padding ?? 48;
  const maxFitZoom = opts.maxFitZoom ?? 1.5;
  const availW = Math.max(120, opts.workspaceWidth - padding * 2);
  const availH = Math.max(120, opts.workspaceHeight - padding * 2);
  const contentW = Math.max(100, opts.contentWidth);
  const contentH = Math.max(100, opts.contentHeight);

  const scaleW = availW / contentW;
  const scaleH = availH / contentH;
  const rawScale = Math.min(scaleW, Math.max(scaleW * 0.65, scaleH));
  const zoom = clampZoom(Math.min(maxFitZoom, rawScale));
  const scaledW = contentW * zoom;
  const panX = clampPan(Math.max(0, (opts.workspaceWidth - scaledW) / 2 - padding / 2));
  const panY = 0;
  return { zoom, panX, panY };
}

const PREFS_STORAGE_KEY = 'canvascraft:canvas-preferences:v1';

export function loadCanvasPreferences(): CanvasVisualPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_CANVAS_PREFERENCES };
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CANVAS_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<CanvasVisualPreferences>;
    return {
      showGrid: typeof parsed.showGrid === 'boolean' ? parsed.showGrid : DEFAULT_CANVAS_PREFERENCES.showGrid,
      showGuides: typeof parsed.showGuides === 'boolean' ? parsed.showGuides : DEFAULT_CANVAS_PREFERENCES.showGuides,
      showDimensions:
        typeof parsed.showDimensions === 'boolean' ? parsed.showDimensions : DEFAULT_CANVAS_PREFERENCES.showDimensions,
      snappingEnabled:
        typeof parsed.snappingEnabled === 'boolean' ? parsed.snappingEnabled : DEFAULT_CANVAS_PREFERENCES.snappingEnabled,
      showRuler:
        typeof parsed.showRuler === 'boolean' ? parsed.showRuler : DEFAULT_CANVAS_PREFERENCES.showRuler,
      showBreakpointMarkers:
        typeof parsed.showBreakpointMarkers === 'boolean'
          ? parsed.showBreakpointMarkers
          : DEFAULT_CANVAS_PREFERENCES.showBreakpointMarkers,
    };
  } catch {
    return { ...DEFAULT_CANVAS_PREFERENCES };
  }
}

export function saveCanvasPreferences(prefs: CanvasVisualPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* Ignore quota/private-browsing errors */
  }
}
