import type { Rect } from '@/editor/canvas/geometry/canvas-geometry';

export interface GuideLine {
  id: string;
  axis: 'x' | 'y';
  position: number;
  start: number;
  end: number;
  kind: 'align' | 'center' | 'size-match' | 'parent';
  label?: string;
}

export interface SpacingMeasurement {
  id: string;
  axis: 'x' | 'y';
  from: number;
  to: number;
  crossPosition: number;
  distancePx: number;
  label: string;
}

export interface SnapCandidate {
  axis: 'x' | 'y';
  targetSize: number;
  diff: number;
  priority: number;
  kind: GuideLine['kind'];
  guide: GuideLine;
}

export interface ResizeSnapInput {
  targetRect: Rect;
  proposedWidth: number;
  proposedHeight: number;
  changedWidth: boolean;
  changedHeight: boolean;
  parentRect: Rect | null;
  siblingRects: Rect[];
  zoom: number;
  snappingEnabled: boolean;
  bypassSnap?: boolean;
  thresholdScreenPx?: number;
  gridStepPx?: number;
}

export interface ResizeSnapResult {
  width: number;
  height: number;
  snappedWidth: boolean;
  snappedHeight: boolean;
  guides: GuideLine[];
}

export function getZoomAwareSnapThreshold(thresholdScreenPx = 6, zoom = 1): number {
  const safeZoom = zoom > 0 && Number.isFinite(zoom) ? zoom : 1;
  return Math.max(1.5, Math.min(24, thresholdScreenPx / safeZoom));
}

export function computeResizeSnap(input: ResizeSnapInput): ResizeSnapResult {
  const {
    targetRect,
    proposedWidth,
    proposedHeight,
    changedWidth,
    changedHeight,
    parentRect,
    siblingRects,
    zoom,
    snappingEnabled,
    bypassSnap = false,
    thresholdScreenPx = 6,
    gridStepPx = 8,
  } = input;

  if (!snappingEnabled || bypassSnap) {
    return {
      width: Math.round(proposedWidth),
      height: Math.round(proposedHeight),
      snappedWidth: false,
      snappedHeight: false,
      guides: [],
    };
  }

  const threshold = getZoomAwareSnapThreshold(thresholdScreenPx, zoom);
  const widthCandidates: SnapCandidate[] = [];
  const heightCandidates: SnapCandidate[] = [];

  if (changedWidth) {
    if (parentRect && parentRect.width > 0) {
      const diffFull = Math.abs(proposedWidth - parentRect.width);
      if (diffFull <= threshold) {
        widthCandidates.push({
          axis: 'x',
          targetSize: Math.round(parentRect.width),
          diff: diffFull,
          priority: 1,
          kind: 'parent',
          guide: {
            id: 'snap-parent-width',
            axis: 'x',
            position: parentRect.right,
            start: Math.min(parentRect.top, targetRect.top),
            end: Math.max(parentRect.bottom, targetRect.bottom),
            kind: 'parent',
            label: `Full ${Math.round(parentRect.width)}px`,
          },
        });
      }

      const halfParent = Math.round(parentRect.width / 2);
      const diffHalf = Math.abs(proposedWidth - halfParent);
      if (diffHalf <= threshold) {
        widthCandidates.push({
          axis: 'x',
          targetSize: halfParent,
          diff: diffHalf,
          priority: 2,
          kind: 'center',
          guide: {
            id: 'snap-parent-half',
            axis: 'x',
            position: parentRect.left + halfParent,
            start: Math.min(parentRect.top, targetRect.top),
            end: Math.max(parentRect.bottom, targetRect.bottom),
            kind: 'center',
            label: `50% (${halfParent}px)`,
          },
        });
      }
    }

    siblingRects.forEach((sib, idx) => {
      if (sib.width <= 0) return;
      const diffSibW = Math.abs(proposedWidth - sib.width);
      if (diffSibW <= threshold) {
        widthCandidates.push({
          axis: 'x',
          targetSize: Math.round(sib.width),
          diff: diffSibW,
          priority: 0,
          kind: 'size-match',
          guide: {
            id: `snap-sib-w-${idx}`,
            axis: 'x',
            position: targetRect.left + sib.width,
            start: Math.min(sib.top, targetRect.top),
            end: Math.max(sib.bottom, targetRect.bottom),
            kind: 'size-match',
            label: `Match ${Math.round(sib.width)}px`,
          },
        });
      }
    });

    if (gridStepPx > 1) {
      const snappedGridW = Math.round(proposedWidth / gridStepPx) * gridStepPx;
      const diffGridW = Math.abs(proposedWidth - snappedGridW);
      if (diffGridW <= Math.min(threshold, gridStepPx / 2)) {
        widthCandidates.push({
          axis: 'x',
          targetSize: snappedGridW,
          diff: diffGridW,
          priority: 5,
          kind: 'align',
          guide: {
            id: 'snap-grid-w',
            axis: 'x',
            position: targetRect.left + snappedGridW,
            start: targetRect.top,
            end: targetRect.bottom,
            kind: 'align',
          },
        });
      }
    }
  }

  if (changedHeight) {
    siblingRects.forEach((sib, idx) => {
      if (sib.height <= 0) return;
      const diffSibH = Math.abs(proposedHeight - sib.height);
      if (diffSibH <= threshold) {
        heightCandidates.push({
          axis: 'y',
          targetSize: Math.round(sib.height),
          diff: diffSibH,
          priority: 0,
          kind: 'size-match',
          guide: {
            id: `snap-sib-h-${idx}`,
            axis: 'y',
            position: targetRect.top + sib.height,
            start: Math.min(sib.left, targetRect.left),
            end: Math.max(sib.right, targetRect.right),
            kind: 'size-match',
            label: `Match ${Math.round(sib.height)}px`,
          },
        });
      }
    });

    if (gridStepPx > 1) {
      const snappedGridH = Math.round(proposedHeight / gridStepPx) * gridStepPx;
      const diffGridH = Math.abs(proposedHeight - snappedGridH);
      if (diffGridH <= Math.min(threshold, gridStepPx / 2)) {
        heightCandidates.push({
          axis: 'y',
          targetSize: snappedGridH,
          diff: diffGridH,
          priority: 5,
          kind: 'align',
          guide: {
            id: 'snap-grid-h',
            axis: 'y',
            position: targetRect.top + snappedGridH,
            start: targetRect.left,
            end: targetRect.right,
            kind: 'align',
          },
        });
      }
    }
  }

  const pickBest = (list: SnapCandidate[]): SnapCandidate | null => {
    if (!list.length) return null;
    const sorted = [...list].sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.diff - b.diff;
    });
    return sorted[0];
  };

  const bestW = pickBest(widthCandidates);
  const bestH = pickBest(heightCandidates);
  const guides: GuideLine[] = [];
  if (bestW && bestW.priority <= 2) guides.push(bestW.guide);
  if (bestH && bestH.priority <= 2) guides.push(bestH.guide);

  return {
    width: bestW ? bestW.targetSize : Math.round(proposedWidth),
    height: bestH ? bestH.targetSize : Math.round(proposedHeight),
    snappedWidth: Boolean(bestW),
    snappedHeight: Boolean(bestH),
    guides,
  };
}

/**
 * Compute spacing distances between a selected block and its parent / adjacent siblings
 * using actual rendered CSS geometry.
 */
export function computeSpacingMeasurements(opts: {
  selectedRect: Rect;
  parentRect: Rect | null;
  siblingRects: Rect[];
}): SpacingMeasurement[] {
  const { selectedRect, parentRect, siblingRects } = opts;
  const out: SpacingMeasurement[] = [];
  const midX = selectedRect.left + selectedRect.width / 2;
  const midY = selectedRect.top + selectedRect.height / 2;

  if (parentRect) {
    const leftGap = Math.round(selectedRect.left - parentRect.left);
    const rightGap = Math.round(parentRect.right - selectedRect.right);
    const topGap = Math.round(selectedRect.top - parentRect.top);
    const bottomGap = Math.round(parentRect.bottom - selectedRect.bottom);

    if (leftGap >= 4) {
      out.push({
        id: 'gap-parent-left',
        axis: 'x',
        from: parentRect.left,
        to: selectedRect.left,
        crossPosition: midY,
        distancePx: leftGap,
        label: `${leftGap}px`,
      });
    }
    if (rightGap >= 4) {
      out.push({
        id: 'gap-parent-right',
        axis: 'x',
        from: selectedRect.right,
        to: parentRect.right,
        crossPosition: midY,
        distancePx: rightGap,
        label: `${rightGap}px`,
      });
    }
    if (topGap >= 4 && topGap <= 600) {
      out.push({
        id: 'gap-parent-top',
        axis: 'y',
        from: parentRect.top,
        to: selectedRect.top,
        crossPosition: midX,
        distancePx: topGap,
        label: `${topGap}px`,
      });
    }
    if (bottomGap >= 4 && bottomGap <= 600) {
      out.push({
        id: 'gap-parent-bottom',
        axis: 'y',
        from: selectedRect.bottom,
        to: parentRect.bottom,
        crossPosition: midX,
        distancePx: bottomGap,
        label: `${bottomGap}px`,
      });
    }
  }

  let closestAbove: Rect | null = null;
  let minAbove = Infinity;
  let closestBelow: Rect | null = null;
  let minBelow = Infinity;

  for (const sib of siblingRects) {
    if (sib.bottom <= selectedRect.top) {
      const gap = selectedRect.top - sib.bottom;
      if (gap < minAbove) {
        minAbove = gap;
        closestAbove = sib;
      }
    } else if (sib.top >= selectedRect.bottom) {
      const gap = sib.top - selectedRect.bottom;
      if (gap < minBelow) {
        minBelow = gap;
        closestBelow = sib;
      }
    }
  }

  if (closestAbove && minAbove >= 2 && minAbove <= 400) {
    const dist = Math.round(minAbove);
    out.push({
      id: 'gap-sib-above',
      axis: 'y',
      from: closestAbove.bottom,
      to: selectedRect.top,
      crossPosition: midX,
      distancePx: dist,
      label: `${dist}px`,
    });
  }
  if (closestBelow && minBelow >= 2 && minBelow <= 400) {
    const dist = Math.round(minBelow);
    out.push({
      id: 'gap-sib-below',
      axis: 'y',
      from: selectedRect.bottom,
      to: closestBelow.top,
      crossPosition: midX,
      distancePx: dist,
      label: `${dist}px`,
    });
  }

  return out;
}
