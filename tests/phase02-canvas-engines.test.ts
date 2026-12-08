import { describe, expect, it } from 'vitest';
import {
  clampPan,
  clampZoom,
  computeFitToScreen,
  stepZoom,
  zoomAtPoint,
  ZOOM_MAX,
  ZOOM_MIN,
} from '@/editor/canvas/viewport/viewport-state';
import {
  clientPointToWorkspace,
  iframeViewportRectToStageRect,
  normalizeRect,
  scaleDeltaByZoom,
  stagePointToWorkspace,
  stageRectToWorkspaceRect,
  workspacePointToStage,
  workspaceRectToStageRect,
} from '@/editor/canvas/geometry/canvas-geometry';
import {
  collectMarqueeMatches,
  isBlockOrAncestorLocked,
  pruneSelectedDescendants,
  selectRangeIds,
  toggleSelectionId,
} from '@/editor/canvas/selection/selection-engine';
import {
  getBlockResizeCapability,
  getEffectiveResizeCapability,
} from '@/editor/canvas/resize/resize-capabilities';
import { computeResizedDimensions } from '@/editor/canvas/resize/resize-engine';
import {
  computeResizeSnap,
  computeSpacingMeasurements,
  getZoomAwareSnapThreshold,
} from '@/editor/canvas/snapping/snap-engine';
import { resolveDropTarget } from '@/editor/canvas/drag-drop/drop-target-engine';
import {
  clearEditorClipboards,
  copyBlocksToClipboard,
  copyBlockStylesToClipboard,
  getClipboardBlocks,
  getClipboardStylesPatch,
} from '@/editor/canvas/clipboard/block-clipboard';
import { matchShortcutAction } from '@/editor/canvas/shortcuts/shortcut-registry';
import { makeBlock } from '@/lib/editor-data';
import { buildBlockIndex } from '@/editor/store/editor-store';
import type { EditorComponent } from '@/lib/editor-types';

describe('Phase 02 viewport & geometry engine', () => {
  it('enforces zoom bounds, step presets, and pan clamping', () => {
    expect(clampZoom(0.01)).toBe(ZOOM_MIN);
    expect(clampZoom(12)).toBe(ZOOM_MAX);
    expect(clampZoom(Number.NaN)).toBe(1);
    expect(stepZoom(1, 1)).toBe(1.25);
    expect(stepZoom(1, -1)).toBe(0.75);
    expect(clampPan(99999)).toBe(4000);
    expect(clampPan(-99999)).toBe(-4000);
  });

  it('preserves focal world point during pointer-centered zoom', () => {
    const start = { zoom: 1, panX: 40, panY: 20 };
    const focal = { x: 340, y: 220 };
    const worldBeforeX = (focal.x - start.panX) / start.zoom;
    const worldBeforeY = (focal.y - start.panY) / start.zoom;

    const zoomed = zoomAtPoint(start, 2, focal.x, focal.y);
    const worldAfterX = (focal.x - zoomed.panX) / zoomed.zoom;
    const worldAfterY = (focal.y - zoomed.panY) / zoomed.zoom;

    expect(zoomed.zoom).toBe(2);
    expect(worldAfterX).toBeCloseTo(worldBeforeX, 2);
    expect(worldAfterY).toBeCloseTo(worldBeforeY, 2);
  });

  it('computes fit-to-screen zoom within bounds', () => {
    const fit = computeFitToScreen({
      workspaceWidth: 800,
      workspaceHeight: 600,
      contentWidth: 1200,
      contentHeight: 1600,
    });
    expect(fit.zoom).toBeGreaterThanOrEqual(ZOOM_MIN);
    expect(fit.zoom).toBeLessThan(1);
  });

  it('round-trips coordinates accurately across 25%, 50%, 100%, 200%, and 400% zoom', () => {
    const zooms = [0.25, 0.5, 1, 2, 4];
    const origin = { x: 48, y: 32 };
    const stagePt = { x: 240, y: 180 };
    const stageRect = normalizeRect(100, 120, 320, 160);

    for (const z of zooms) {
      const wsPt = stagePointToWorkspace(stagePt, origin, z);
      const backPt = workspacePointToStage(wsPt, origin, z);
      expect(backPt.x).toBeCloseTo(stagePt.x, 4);
      expect(backPt.y).toBeCloseTo(stagePt.y, 4);

      const wsRect = stageRectToWorkspaceRect(stageRect, origin, z);
      const backRect = workspaceRectToStageRect(wsRect, origin, z);
      expect(backRect.left).toBeCloseTo(stageRect.left, 4);
      expect(backRect.top).toBeCloseTo(stageRect.top, 4);
      expect(backRect.width).toBeCloseTo(stageRect.width, 4);
      expect(backRect.height).toBeCloseTo(stageRect.height, 4);

      const delta = scaleDeltaByZoom({ x: 40, y: -20 }, z);
      expect(delta.x).toBeCloseTo(40 / z, 4);
      expect(delta.y).toBeCloseTo(-20 / z, 4);
    }

    const ws = clientPointToWorkspace({ x: 500, y: 400 }, { left: 100, top: 80, width: 800, height: 600 }, { x: 20, y: 50 });
    expect(ws).toEqual({ x: 420, y: 370 });

    const iframeDocRect = iframeViewportRectToStageRect({ left: 10, top: 20, width: 200, height: 100 }, { x: 0, y: 150 });
    expect(iframeDocRect).toEqual({ left: 10, top: 170, width: 200, height: 100, right: 210, bottom: 270 });
  });
});

describe('Phase 02 selection & marquee engine', () => {
  it('supports toggle, range, descendant pruning, lock inspection, and marquee filtering', () => {
    const child = makeBlock('Heading');
    const container: EditorComponent = { ...makeBlock('Container'), children: [child] };
    const sibling = makeBlock('Text');
    const lockedBlock: EditorComponent = { ...makeBlock('Image'), locked: true };
    const hiddenMobile: EditorComponent = { ...makeBlock('Button'), hiddenOnMobile: true };
    const blocks = [container, sibling, lockedBlock, hiddenMobile];
    const index = buildBlockIndex(blocks);

    expect(toggleSelectionId([], sibling.id, index)).toEqual([sibling.id]);
    expect(toggleSelectionId([sibling.id], sibling.id, index)).toEqual([]);
    expect(toggleSelectionId([sibling.id], 'missing-id', index)).toEqual([sibling.id]);

    expect(selectRangeIds(blocks, container.id, sibling.id)).toEqual([container.id, child.id, sibling.id]);
    expect(pruneSelectedDescendants([container.id, child.id, sibling.id], blocks)).toEqual([container.id, sibling.id]);
    expect(isBlockOrAncestorLocked(blocks, lockedBlock.id)).toBe(true);

    const rects = {
      [container.id]: normalizeRect(0, 0, 600, 200),
      [child.id]: normalizeRect(20, 20, 560, 80),
      [sibling.id]: normalizeRect(0, 220, 600, 80),
      [lockedBlock.id]: normalizeRect(0, 320, 600, 120),
      [hiddenMobile.id]: normalizeRect(0, 460, 600, 60),
    };

    const hits = collectMarqueeMatches({
      marqueeRect: normalizeRect(10, 10, 500, 500),
      blocks,
      blockIndex: index,
      rectsById: rects,
      device: 'mobile',
    });
    // Excludes lockedBlock, excludes hiddenMobile on mobile, prunes child inside container
    expect(hits).toEqual([container.id, sibling.id]);
  });
});

describe('Phase 02 resize capabilities & calculations', () => {
  it('exposes layout-appropriate resize handles and restricts grid children width', () => {
    expect(getBlockResizeCapability('Image').handles).toHaveLength(8);
    expect(getBlockResizeCapability('Spacer').handles).toEqual(['n', 's']);
    expect(getBlockResizeCapability('Navbar').resizable).toBe(false);

    const gridParent = makeBlock('Grid');
    const textChild = makeBlock('Text');
    const effective = getEffectiveResizeCapability(textChild, gridParent);
    expect(effective.resizable).toBe(false);
  });

  it('computes zoom-adjusted dimensions, clamps min/max, and locks aspect ratio with Shift', () => {
    const imgCap = getBlockResizeCapability('Image');
    const startRect = normalizeRect(0, 0, 400, 200);
    const parentRect = normalizeRect(0, 0, 800, 1000);

    // At 200% zoom, +100px pointer delta = +50px stage CSS width
    const resZoom = computeResizedDimensions({
      startRect,
      handle: 'e',
      deltaWorkspaceX: 100,
      deltaWorkspaceY: 0,
      zoom: 2,
      capability: imgCap,
      parentRect,
    });
    expect(resZoom.width).toBe(450);
    expect(resZoom.stylePatch.width).toBe('450px');

    // Shift-modified corner resize maintains 2:1 aspect ratio
    const resRatio = computeResizedDimensions({
      startRect,
      handle: 'se',
      deltaWorkspaceX: 200,
      deltaWorkspaceY: 20,
      zoom: 1,
      capability: imgCap,
      parentRect,
      shiftKey: true,
    });
    expect(resRatio.width).toBe(600);
    expect(resRatio.height).toBe(300);

    // Clamp to parent maxWidth
    const resClamp = computeResizedDimensions({
      startRect,
      handle: 'e',
      deltaWorkspaceX: 1000,
      deltaWorkspaceY: 0,
      zoom: 1,
      capability: imgCap,
      parentRect,
    });
    expect(resClamp.width).toBe(800);
  });
});

describe('Phase 02 snap & spacing engine', () => {
  it('snaps to sibling dimensions, parent edges, scales threshold by zoom, and supports bypass', () => {
    expect(getZoomAwareSnapThreshold(6, 2)).toBe(3);
    expect(getZoomAwareSnapThreshold(6, 0.5)).toBe(12);

    const target = normalizeRect(0, 0, 300, 200);
    const parent = normalizeRect(0, 0, 800, 1000);
    const sibling = normalizeRect(0, 240, 420, 180);

    const snapped = computeResizeSnap({
      targetRect: target,
      proposedWidth: 417,
      proposedHeight: 200,
      changedWidth: true,
      changedHeight: false,
      parentRect: parent,
      siblingRects: [sibling],
      zoom: 1,
      snappingEnabled: true,
    });
    expect(snapped.width).toBe(420);
    expect(snapped.snappedWidth).toBe(true);
    expect(snapped.guides.some((g) => g.kind === 'size-match')).toBe(true);

    const bypassed = computeResizeSnap({
      targetRect: target,
      proposedWidth: 417,
      proposedHeight: 200,
      changedWidth: true,
      changedHeight: false,
      parentRect: parent,
      siblingRects: [sibling],
      zoom: 1,
      snappingEnabled: true,
      bypassSnap: true,
    });
    expect(bypassed.width).toBe(417);
    expect(bypassed.snappedWidth).toBe(false);
    expect(bypassed.guides).toHaveLength(0);

    const spacings = computeSpacingMeasurements({
      selectedRect: normalizeRect(40, 100, 300, 80),
      parentRect: parent,
      siblingRects: [normalizeRect(40, 20, 300, 50)],
    });
    expect(spacings.some((s) => s.id === 'gap-sib-above' && s.distancePx === 30)).toBe(true);
  });
});

describe('Phase 02 drop target engine, clipboard, & shortcuts', () => {
  it('resolves nested container drops, horizontal row slots, and rejects cycles/locked targets', () => {
    const childA = makeBlock('Heading');
    const childB = makeBlock('Text');
    const rowContainer: EditorComponent = {
      ...makeBlock('Container'),
      props: { maxWidth: '1120px', direction: 'row', gap: '16px', align: 'stretch', justify: 'flex-start' },
      children: [childA, childB],
    };
    const emptyContainer: EditorComponent = { ...makeBlock('Container'), children: [] };
    const lockedLeaf: EditorComponent = { ...makeBlock('Button'), locked: true };
    const blocks = [rowContainer, emptyContainer, lockedLeaf];

    const rects: Record<string, ReturnType<typeof normalizeRect>> = {
      [rowContainer.id]: normalizeRect(0, 0, 800, 200),
      [childA.id]: normalizeRect(20, 20, 350, 160),
      [childB.id]: normalizeRect(400, 20, 350, 160),
      [emptyContainer.id]: normalizeRect(0, 220, 800, 120),
      [lockedLeaf.id]: normalizeRect(0, 360, 800, 60),
    };

    // Drop before childB inside horizontal rowContainer -> horizontal orientation
    const nestedDrop = resolveDropTarget({
      pointer: { x: 430, y: 100 },
      blocks,
      rectsById: rects,
      dragSource: { kind: 'new', blockType: 'Image' },
    });
    expect(nestedDrop.valid).toBe(true);
    expect(nestedDrop.parentId).toBe(rowContainer.id);
    expect(nestedDrop.index).toBe(1);
    expect(nestedDrop.orientation).toBe('horizontal');

    // Drop inside empty container
    const emptyDrop = resolveDropTarget({
      pointer: { x: 200, y: 280 },
      blocks,
      rectsById: rects,
      dragSource: { kind: 'new', blockType: 'Text' },
    });
    expect(emptyDrop.valid).toBe(true);
    expect(emptyDrop.kind).toBe('inside-empty');
    expect(emptyDrop.parentId).toBe(emptyContainer.id);

    // Reject dropping rowContainer into its own child / self
    const cycleDrop = resolveDropTarget({
      pointer: { x: 100, y: 100 },
      blocks,
      rectsById: rects,
      dragSource: { kind: 'existing', blockId: rowContainer.id },
    });
    expect(cycleDrop.valid).toBe(false);
    expect(cycleDrop.kind).toBe('invalid');

    // Reject dragging a locked element
    const lockedDrag = resolveDropTarget({
      pointer: { x: 200, y: 280 },
      blocks,
      rectsById: rects,
      dragSource: { kind: 'existing', blockId: lockedLeaf.id },
    });
    expect(lockedDrag.valid).toBe(false);
  });

  it('copies blocks with fresh IDs and copies compatible styles safely', () => {
    clearEditorClipboards();
    const nested = makeBlock('Text');
    const container: EditorComponent = {
      ...makeBlock('Container'),
      locked: true,
      styles: { padding: '24px', maxWidth: '640px' },
      children: [nested],
    };

    copyBlocksToClipboard([container]);
    const pasted = getClipboardBlocks(new Set([container.id, nested.id]));
    expect(pasted).toHaveLength(1);
    expect(pasted[0].id).not.toBe(container.id);
    expect(pasted[0].children?.[0].id).not.toBe(nested.id);
    expect(pasted[0].locked).toBeUndefined();

    copyBlockStylesToClipboard(container);
    expect(getClipboardStylesPatch()).toEqual({ padding: '24px', maxWidth: '640px' });
    clearEditorClipboards();
  });

  it('matches editor keyboard shortcuts accurately', () => {
    expect(matchShortcutAction({ key: 'v', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })).toBe('tool.select');
    expect(matchShortcutAction({ key: 'h', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })).toBe('tool.hand');
    expect(matchShortcutAction({ key: 'f', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })).toBe('zoom.fit');
    expect(matchShortcutAction({ key: '0', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false })).toBe('zoom.reset');
    expect(matchShortcutAction({ key: 'd', ctrlKey: false, metaKey: true, shiftKey: false, altKey: false })).toBe('edit.duplicate');
    expect(matchShortcutAction({ key: 'ArrowUp', ctrlKey: false, metaKey: false, shiftKey: false, altKey: true })).toBe('edit.moveUp');
  });
});
