export const BASE_BREAKPOINT_ID = 'desktop' as const;

export const MIN_BREAKPOINT_WIDTH = 240;
export const MAX_BREAKPOINT_WIDTH = 3840;
export const MAX_PROJECT_BREAKPOINTS = 16;

export const VIEWPORT_WIDTH_MIN = 240;
export const VIEWPORT_WIDTH_MAX = 3840;
export const VIEWPORT_HEIGHT_MIN = 240;
export const VIEWPORT_HEIGHT_MAX = 2400;

export const DEFAULT_DESKTOP_VIEWPORT_WIDTH = 1280;
export const DEFAULT_DESKTOP_VIEWPORT_HEIGHT = 800;

export interface ResponsiveBreakpoint {
  /** Stable unique identifier (e.g. 'tablet', 'mobile', 'bp-lx9k'). Never 'desktop' or 'base'. */
  id: string;
  /** Human-readable display label (editable without changing `id`). */
  name: string;
  /** Max-width CSS threshold in px (`@media (max-width: <maxWidth>px)`). */
  maxWidth: number;
  /** Default viewport preview width in px when switching to this breakpoint. */
  previewWidth: number;
  /** Optional default viewport preview height in px. */
  previewHeight?: number;
  /** Whether this breakpoint is active in cascade and CSS generation (defaults to true). */
  enabled?: boolean;
}

export type ResponsiveVisibilityState = 'inherit' | 'visible' | 'hidden';

export type ViewportOrientation = 'portrait' | 'landscape';
export type ViewportHeightMode = 'auto' | 'fixed';
export type BreakpointEditingMode = 'auto' | 'pinned';

export interface DevicePreset {
  id: string;
  name: string;
  category: 'mobile' | 'tablet' | 'laptop' | 'desktop';
  width: number;
  height: number;
  description: string;
}

export interface ResponsiveMediaEntry {
  src?: string;
  srcset?: string;
  sizes?: string;
}

export interface ResponsiveAnimationOverride {
  enabled?: boolean;
  durationMs?: number;
  delayMs?: number;
  preset?: string;
}

export type ResponsiveDiagnosticSeverity = 'error' | 'warning' | 'info';

export type ResponsiveDiagnosticCategory =
  | 'overflow'
  | 'clipping'
  | 'grid'
  | 'visibility'
  | 'accessibility'
  | 'layout';

export interface ResponsiveDiagnostic {
  id: string;
  severity: ResponsiveDiagnosticSeverity;
  category: ResponsiveDiagnosticCategory;
  breakpointId: string;
  breakpointName: string;
  viewportWidth: number;
  blockId?: string;
  blockLabel?: string;
  title: string;
  description: string;
  evidence: string;
  suggestion: string;
  classification: 'measured' | 'heuristic';
}

export interface ResponsiveDiagnosticsReport {
  scannedAt: number;
  viewportWidth: number;
  viewportHeight: number;
  breakpointId: string;
  breakpointName: string;
  documentScrollWidth: number;
  documentClientWidth: number;
  hasGlobalOverflow: boolean;
  diagnostics: ResponsiveDiagnostic[];
  counts: { error: number; warning: number; info: number };
}

export interface BreakpointReferenceSummary {
  breakpointId: string;
  blockStyleCount: number;
  classStyleCount: number;
  blockStateCount: number;
  classStateCount: number;
  visibilityCount: number;
  tokenCount: number;
  mediaCount: number;
  animationCount: number;
  totalReferences: number;
}
