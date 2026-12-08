export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface ViewportTransform {
  zoom: number;
  panX: number;
  panY: number;
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function sanitizeRect(rect: Partial<Rect> | null | undefined): Rect | null {
  if (!rect) return null;
  const left = rect.left;
  const top = rect.top;
  const width = rect.width;
  const height = rect.height;
  if (!isFiniteNumber(left) || !isFiniteNumber(top) || !isFiniteNumber(width) || !isFiniteNumber(height)) {
    return null;
  }
  const safeW = Math.max(0, width);
  const safeH = Math.max(0, height);
  return {
    left,
    top,
    width: safeW,
    height: safeH,
    right: left + safeW,
    bottom: top + safeH,
  };
}

export function normalizeRect(left: number, top: number, width: number, height: number): Rect {
  const safeW = Math.max(0, Number.isFinite(width) ? width : 0);
  const safeH = Math.max(0, Number.isFinite(height) ? height : 0);
  const safeL = Number.isFinite(left) ? left : 0;
  const safeT = Number.isFinite(top) ? top : 0;
  return {
    left: safeL,
    top: safeT,
    width: safeW,
    height: safeH,
    right: safeL + safeW,
    bottom: safeT + safeH,
  };
}

export function rectFromPoints(a: Point, b: Point): Rect {
  const left = Math.min(a.x, b.x);
  const top = Math.min(a.y, b.y);
  const right = Math.max(a.x, b.x);
  const bottom = Math.max(a.y, b.y);
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
  };
}

export function rectUnion(rects: Rect[]): Rect | null {
  if (!rects.length) return null;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const r of rects) {
    if (r.left < left) left = r.left;
    if (r.top < top) top = r.top;
    if (r.right > right) right = r.right;
    if (r.bottom > bottom) bottom = r.bottom;
  }
  if (!Number.isFinite(left) || !Number.isFinite(top)) return null;
  return {
    left,
    top,
    right,
    bottom,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

export function rectIntersection(a: Rect, b: Rect): Rect | null {
  const left = Math.max(a.left, b.left);
  const top = Math.max(a.top, b.top);
  const right = Math.min(a.right, b.right);
  const bottom = Math.min(a.bottom, b.bottom);
  if (right <= left || bottom <= top) return null;
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
  };
}

export function pointInRect(point: Point, rect: Rect): boolean {
  return (
    point.x >= rect.left &&
    point.x <= rect.right &&
    point.y >= rect.top &&
    point.y <= rect.bottom
  );
}

export function rectCenter(rect: Rect): Point {
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

/**
 * Convert a browser client point (e.g., `event.clientX`, `event.clientY` in parent shell)
 * to workspace-local coordinates (relative to the workspace viewport container top-left).
 */
export function clientPointToWorkspace(
  clientPoint: Point,
  workspaceBounds: Pick<Rect, 'left' | 'top'>,
  workspaceScroll: Point = { x: 0, y: 0 }
): Point {
  return {
    x: clientPoint.x - workspaceBounds.left + workspaceScroll.x,
    y: clientPoint.y - workspaceBounds.top + workspaceScroll.y,
  };
}

/**
 * Convert a workspace-local point (scaled/panned visual space) into unscaled stage
 * document coordinates (1:1 website CSS pixels).
 */
export function workspacePointToStage(
  workspacePoint: Point,
  stageOriginInWorkspace: Point,
  zoom: number
): Point {
  const safeZoom = zoom > 0 && Number.isFinite(zoom) ? zoom : 1;
  return {
    x: (workspacePoint.x - stageOriginInWorkspace.x) / safeZoom,
    y: (workspacePoint.y - stageOriginInWorkspace.y) / safeZoom,
  };
}

/**
 * Convert an unscaled stage document point (1:1 website CSS pixels) back into
 * workspace-local visual coordinates (accounting for stage origin + zoom).
 */
export function stagePointToWorkspace(
  stagePoint: Point,
  stageOriginInWorkspace: Point,
  zoom: number
): Point {
  const safeZoom = zoom > 0 && Number.isFinite(zoom) ? zoom : 1;
  return {
    x: stageOriginInWorkspace.x + stagePoint.x * safeZoom,
    y: stageOriginInWorkspace.y + stagePoint.y * safeZoom,
  };
}

/**
 * Convert a stage-space rectangle (1:1 website CSS pixels) to workspace-space
 * rectangle for crisp unscaled overlay rendering.
 */
export function stageRectToWorkspaceRect(
  stageRect: Rect,
  stageOriginInWorkspace: Point,
  zoom: number
): Rect {
  const safeZoom = zoom > 0 && Number.isFinite(zoom) ? zoom : 1;
  const left = stageOriginInWorkspace.x + stageRect.left * safeZoom;
  const top = stageOriginInWorkspace.y + stageRect.top * safeZoom;
  const width = stageRect.width * safeZoom;
  const height = stageRect.height * safeZoom;
  return normalizeRect(left, top, width, height);
}

/**
 * Convert a workspace-space rectangle (e.g., marquee box) to stage-space coordinates.
 */
export function workspaceRectToStageRect(
  workspaceRect: Rect,
  stageOriginInWorkspace: Point,
  zoom: number
): Rect {
  const safeZoom = zoom > 0 && Number.isFinite(zoom) ? zoom : 1;
  const left = (workspaceRect.left - stageOriginInWorkspace.x) / safeZoom;
  const top = (workspaceRect.top - stageOriginInWorkspace.y) / safeZoom;
  const width = workspaceRect.width / safeZoom;
  const height = workspaceRect.height / safeZoom;
  return normalizeRect(left, top, width, height);
}

/**
 * Convert an iframe-viewport-relative DOMRect (from `el.getBoundingClientRect()` inside iframe)
 * into canonical stage document coordinates by adding iframe internal scroll offsets.
 */
export function iframeViewportRectToStageRect(
  iframeLocalRect: Pick<Rect, 'left' | 'top' | 'width' | 'height'>,
  iframeScroll: Point = { x: 0, y: 0 }
): Rect {
  return normalizeRect(
    iframeLocalRect.left + iframeScroll.x,
    iframeLocalRect.top + iframeScroll.y,
    iframeLocalRect.width,
    iframeLocalRect.height
  );
}

/**
 * Scale a raw pointer displacement `(dx, dy)` from browser/workspace screen pixels
 * into stage CSS pixels at the current workspace zoom.
 */
export function scaleDeltaByZoom(delta: Point, zoom: number): Point {
  const safeZoom = zoom > 0 && Number.isFinite(zoom) ? zoom : 1;
  return {
    x: delta.x / safeZoom,
    y: delta.y / safeZoom,
  };
}
