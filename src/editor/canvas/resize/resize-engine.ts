import type { ComponentStyle } from '@/lib/editor-types';
import type { Rect } from '@/editor/canvas/geometry/canvas-geometry';
import type { BlockResizeCapability, ResizeHandle } from './resize-capabilities';

export interface ResizeCalculationInput {
  startRect: Rect;
  handle: ResizeHandle;
  /** Pointer displacement in workspace screen CSS pixels. */
  deltaWorkspaceX: number;
  deltaWorkspaceY: number;
  zoom: number;
  capability: BlockResizeCapability;
  parentRect?: Rect | null;
  shiftKey?: boolean;
}

export interface ResizeCalculationResult {
  width: number;
  height: number;
  stylePatch: ComponentStyle;
}

export function computeResizedDimensions(input: ResizeCalculationInput): ResizeCalculationResult {
  const {
    startRect,
    handle,
    deltaWorkspaceX,
    deltaWorkspaceY,
    zoom,
    capability,
    parentRect,
    shiftKey = false,
  } = input;

  const safeZoom = zoom > 0 && Number.isFinite(zoom) ? zoom : 1;
  const dx = (Number.isFinite(deltaWorkspaceX) ? deltaWorkspaceX : 0) / safeZoom;
  const dy = (Number.isFinite(deltaWorkspaceY) ? deltaWorkspaceY : 0) / safeZoom;

  const touchesEast = handle.includes('e');
  const touchesWest = handle.includes('w');
  const touchesSouth = handle.includes('s');
  const touchesNorth = handle.includes('n');

  let nextWidth = startRect.width;
  let nextHeight = startRect.height;

  if (capability.supportsWidth) {
    // Centered document-flow blocks grow symmetrically from horizontal handles when margin: 0 auto,
    // while explicit width blocks expand directly by pointer delta. Using 2x for centered maxWidth
    // keeps the grabbed edge tracking the cursor smoothly!
    const symFactor = capability.widthStyleKey === 'maxWidth' ? 2 : 1;
    if (touchesEast) nextWidth = startRect.width + dx * symFactor;
    else if (touchesWest) nextWidth = startRect.width - dx * symFactor;
  }

  if (capability.supportsHeight) {
    if (touchesSouth) nextHeight = startRect.height + dy;
    else if (touchesNorth) nextHeight = startRect.height - dy;
  }

  const maxAllowedW = Math.min(
    capability.maxWidth ?? Infinity,
    parentRect && parentRect.width > 0 ? parentRect.width : Infinity
  );
  const maxAllowedH = capability.maxHeight ?? Infinity;

  nextWidth = Math.max(capability.minWidth, Math.min(maxAllowedW, nextWidth));
  nextHeight = Math.max(capability.minHeight, Math.min(maxAllowedH, nextHeight));

  // Aspect-ratio lock when Shift is held on corner handles for supported blocks
  const isCorner = (touchesNorth || touchesSouth) && (touchesEast || touchesWest);
  if (
    shiftKey &&
    isCorner &&
    capability.supportsAspectRatio &&
    capability.supportsWidth &&
    capability.supportsHeight &&
    startRect.height > 0 &&
    startRect.width > 0
  ) {
    const ratio = startRect.width / startRect.height;
    const widthDeltaRatio = Math.abs(nextWidth - startRect.width) / startRect.width;
    const heightDeltaRatio = Math.abs(nextHeight - startRect.height) / startRect.height;

    if (widthDeltaRatio >= heightDeltaRatio) {
      nextHeight = nextWidth / ratio;
      if (nextHeight < capability.minHeight) {
        nextHeight = capability.minHeight;
        nextWidth = nextHeight * ratio;
      } else if (nextHeight > maxAllowedH) {
        nextHeight = maxAllowedH;
        nextWidth = nextHeight * ratio;
      }
    } else {
      nextWidth = nextHeight * ratio;
      if (nextWidth < capability.minWidth) {
        nextWidth = capability.minWidth;
        nextHeight = nextWidth / ratio;
      } else if (nextWidth > maxAllowedW) {
        nextWidth = maxAllowedW;
        nextHeight = nextWidth / ratio;
      }
    }
    nextWidth = Math.max(capability.minWidth, Math.min(maxAllowedW, nextWidth));
    nextHeight = Math.max(capability.minHeight, Math.min(maxAllowedH, nextHeight));
  }

  const roundedW = Math.round(nextWidth);
  const roundedH = Math.round(nextHeight);

  return {
    width: roundedW,
    height: roundedH,
    stylePatch: buildResizeStylePatch(roundedW, roundedH, capability, touchesEast || touchesWest, touchesNorth || touchesSouth),
  };
}

export function buildResizeStylePatch(
  width: number,
  height: number,
  capability: BlockResizeCapability,
  changedWidth: boolean,
  changedHeight: boolean
): ComponentStyle {
  const patch: ComponentStyle = {};
  if (changedWidth && capability.supportsWidth && capability.widthStyleKey) {
    patch[capability.widthStyleKey] = `${Math.round(width)}px`;
  }
  if (changedHeight && capability.supportsHeight && capability.heightStyleKey) {
    patch[capability.heightStyleKey] = `${Math.round(height)}px`;
  }
  return patch;
}
