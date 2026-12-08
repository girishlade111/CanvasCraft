import type { BlockType, EditorComponent, SiteProject } from '@/lib/editor-types';
import {
  findBlock,
  getNodeDepth,
  isContainerBlock,
  isDescendant,
  MAX_TREE_DEPTH,
  subtreeMaxDepth,
} from '@/lib/block-tree';
import type { Point, Rect } from '@/editor/canvas/geometry/canvas-geometry';
import { pointInRect } from '@/editor/canvas/geometry/canvas-geometry';
import { isBlockOrAncestorLocked } from '@/editor/canvas/selection/selection-engine';
import { resolveResponsiveStyles } from '@/editor/rendering/style-resolver';

export type DragSourcePayload =
  | { kind: 'new'; blockType: BlockType }
  | { kind: 'existing'; blockId: string };

export type DropTargetKind = 'before' | 'after' | 'inside-empty' | 'inside-append' | 'invalid';

export interface DropTargetDescriptor {
  valid: boolean;
  kind: DropTargetKind;
  parentId?: string;
  index: number;
  orientation: 'horizontal' | 'vertical';
  indicatorRect?: Rect;
  containerRect?: Rect;
  targetBlockId?: string;
  reason?: string;
}

function getContainerLayoutOrientation(
  container: EditorComponent | null,
  breakpointId = 'desktop',
  project?: SiteProject | null
): 'horizontal' | 'vertical' {
  if (!container) return 'vertical';
  const s = resolveResponsiveStyles(container, breakpointId, project);
  const disp = String(s.display || '');
  if (disp === 'grid' || disp === 'inline-grid') return 'horizontal';
  if (disp === 'flex' || disp === 'inline-flex') {
    const dir = String(s.flexDirection || (container.props.direction === 'row' ? 'row' : 'column'));
    return dir === 'row' || dir === 'row-reverse' ? 'horizontal' : 'vertical';
  }
  if (container.type === 'Grid' || container.type === 'Columns') return 'horizontal';
  if (container.type === 'Container' && container.props.direction === 'row') return 'horizontal';
  return 'vertical';
}

function validatePlacement(opts: {
  blocks: EditorComponent[];
  dragSource: DragSourcePayload;
  parentId?: string;
}): { valid: true } | { valid: false; reason: string } {
  const { blocks, dragSource, parentId } = opts;

  if (parentId !== undefined) {
    const parent = findBlock(blocks, parentId);
    if (!parent) return { valid: false, reason: 'Target container no longer exists.' };
    if (!isContainerBlock(parent.type)) {
      return { valid: false, reason: `${parent.type} cannot contain child blocks.` };
    }
    if (isBlockOrAncestorLocked(blocks, parentId)) {
      return { valid: false, reason: 'Target container is locked.' };
    }
  }

  if (dragSource.kind === 'existing') {
    const src = findBlock(blocks, dragSource.blockId);
    if (!src) return { valid: false, reason: 'Dragged block no longer exists.' };
    if (isBlockOrAncestorLocked(blocks, dragSource.blockId)) {
      return { valid: false, reason: 'Dragged block is locked.' };
    }
    if (parentId !== undefined) {
      if (parentId === dragSource.blockId) {
        return { valid: false, reason: 'Cannot drop a block into itself.' };
      }
      if (isDescendant(blocks, dragSource.blockId, parentId)) {
        return { valid: false, reason: 'Cannot move a container into its own descendant.' };
      }
      const parentDepth = getNodeDepth(blocks, parentId);
      if (parentDepth === null || parentDepth + 1 + subtreeMaxDepth(src) > MAX_TREE_DEPTH) {
        return { valid: false, reason: `Maximum nesting depth (${MAX_TREE_DEPTH}) reached.` };
      }
    }
  } else if (parentId !== undefined) {
    const parentDepth = getNodeDepth(blocks, parentId);
    if (parentDepth === null || parentDepth + 1 > MAX_TREE_DEPTH) {
      return { valid: false, reason: `Maximum nesting depth (${MAX_TREE_DEPTH}) reached.` };
    }
  }

  return { valid: true };
}

function makeIndicatorRect(
  rect: Rect,
  side: 'before' | 'after',
  orientation: 'horizontal' | 'vertical'
): Rect {
  if (orientation === 'horizontal') {
    const x = side === 'before' ? rect.left - 2 : rect.right - 2;
    return { left: x, top: rect.top, right: x + 4, bottom: rect.bottom, width: 4, height: rect.height };
  }
  const y = side === 'before' ? rect.top - 2 : rect.bottom - 2;
  return { left: rect.left, top: y, right: rect.right, bottom: y + 4, width: rect.width, height: 4 };
}

/**
 * Deterministic nested drop target resolution in canonical stage document coordinates.
 */
export function resolveDropTarget(opts: {
  pointer: Point;
  blocks: EditorComponent[];
  rectsById: Record<string, Rect>;
  stageBounds?: Rect | null;
  dragSource: DragSourcePayload;
  forceInsideContainerId?: string;
  breakpointId?: string;
  project?: SiteProject | null;
}): DropTargetDescriptor {
  const {
    pointer,
    blocks,
    rectsById,
    stageBounds,
    dragSource,
    forceInsideContainerId,
    breakpointId = 'desktop',
    project,
  } = opts;

  if (dragSource.kind === 'existing' && isBlockOrAncestorLocked(blocks, dragSource.blockId)) {
    return {
      valid: false,
      kind: 'invalid',
      index: 0,
      orientation: 'vertical',
      reason: 'Dragged block is locked.',
    };
  }

  if (blocks.length === 0) {
    return {
      valid: true,
      kind: 'inside-empty',
      index: 0,
      orientation: 'vertical',
      containerRect: stageBounds ?? undefined,
      indicatorRect: stageBounds
        ? {
            left: stageBounds.left + 12,
            top: stageBounds.top + 12,
            right: stageBounds.right - 12,
            bottom: stageBounds.top + 16,
            width: Math.max(40, stageBounds.width - 24),
            height: 4,
          }
        : undefined,
    };
  }

  const resolveInList = (
    list: EditorComponent[],
    parentBlock: EditorComponent | null
  ): DropTargetDescriptor => {
    const parentId = parentBlock?.id;
    const orientation = getContainerLayoutOrientation(parentBlock, breakpointId, project);
    const parentRect = parentId ? rectsById[parentId] : stageBounds ?? undefined;

    if (list.length === 0) {
      const check = validatePlacement({ blocks, dragSource, parentId });
      if (!check.valid) {
        return {
          valid: false,
          kind: 'invalid',
          parentId,
          index: 0,
          orientation,
          containerRect: parentRect,
          reason: check.reason,
        };
      }
      return {
        valid: true,
        kind: 'inside-empty',
        parentId,
        index: 0,
        orientation,
        containerRect: parentRect,
      };
    }

    // Check if pointer directly lands inside any child container's inner region first
    for (let i = 0; i < list.length; i += 1) {
      const child = list[i];
      const rect = rectsById[child.id];
      if (!rect) continue;

      if (pointInRect(pointer, rect)) {
        const isContainer = isContainerBlock(child.type);
        const edgeInset = orientation === 'horizontal'
          ? Math.min(14, rect.width * 0.16)
          : Math.min(14, rect.height * 0.16);

        const insideInner =
          forceInsideContainerId === child.id ||
          (isContainer &&
            (orientation === 'horizontal'
              ? pointer.x > rect.left + edgeInset && pointer.x < rect.right - edgeInset
              : pointer.y > rect.top + edgeInset && pointer.y < rect.bottom - edgeInset));

        if (isContainer && insideInner) {
          return resolveInList(child.children || [], child);
        }

        // If hovering over the dragged element itself (non-container or edge), mark invalid no-op
        if (dragSource.kind === 'existing' && dragSource.blockId === child.id) {
          return {
            valid: false,
            kind: 'invalid',
            parentId,
            index: i,
            orientation,
            targetBlockId: child.id,
            containerRect: parentRect,
            reason: 'Cannot drop a block onto itself.',
          };
        }

        const check = validatePlacement({ blocks, dragSource, parentId });
        if (!check.valid) {
          return {
            valid: false,
            kind: 'invalid',
            parentId,
            index: i,
            orientation,
            targetBlockId: child.id,
            containerRect: parentRect,
            reason: check.reason,
          };
        }

        const mid =
          orientation === 'horizontal'
            ? rect.left + rect.width / 2
            : rect.top + rect.height / 2;
        const pos = orientation === 'horizontal' ? pointer.x : pointer.y;
        const isBefore = pos < mid;

        return {
          valid: true,
          kind: isBefore ? 'before' : 'after',
          parentId,
          index: isBefore ? i : i + 1,
          orientation,
          targetBlockId: child.id,
          containerRect: parentRect,
          indicatorRect: makeIndicatorRect(rect, isBefore ? 'before' : 'after', orientation),
        };
      }
    }

    // Pointer is inside parent container padding/gap or outside all children: find closest gap
    const check = validatePlacement({ blocks, dragSource, parentId });
    if (!check.valid) {
      return {
        valid: false,
        kind: 'invalid',
        parentId,
        index: list.length,
        orientation,
        containerRect: parentRect,
        reason: check.reason,
      };
    }

    let bestIndex = list.length;
    let bestRect: Rect | undefined;
    let bestSide: 'before' | 'after' = 'after';
    let bestDist = Infinity;

    for (let i = 0; i < list.length; i += 1) {
      const rect = rectsById[list[i].id];
      if (!rect) continue;
      if (orientation === 'horizontal') {
        const dBefore = Math.hypot(pointer.x - rect.left, pointer.y - (rect.top + rect.height / 2));
        const dAfter = Math.hypot(pointer.x - rect.right, pointer.y - (rect.top + rect.height / 2));
        if (dBefore < bestDist) {
          bestDist = dBefore;
          bestIndex = i;
          bestRect = rect;
          bestSide = 'before';
        }
        if (dAfter < bestDist) {
          bestDist = dAfter;
          bestIndex = i + 1;
          bestRect = rect;
          bestSide = 'after';
        }
      } else {
        if (pointer.y < rect.top + rect.height / 2) {
          bestIndex = i;
          bestRect = rect;
          bestSide = 'before';
          break;
        }
        bestIndex = i + 1;
        bestRect = rect;
        bestSide = 'after';
      }
    }

    return {
      valid: true,
      kind: bestRect ? bestSide : 'inside-append',
      parentId,
      index: bestIndex,
      orientation,
      containerRect: parentRect,
      indicatorRect: bestRect ? makeIndicatorRect(bestRect, bestSide, orientation) : undefined,
    };
  };

  if (forceInsideContainerId) {
    const forced = findBlock(blocks, forceInsideContainerId);
    if (forced && isContainerBlock(forced.type)) {
      return resolveInList(forced.children || [], forced);
    }
    return {
      valid: false,
      kind: 'invalid',
      parentId: forceInsideContainerId,
      index: 0,
      orientation: 'vertical',
      reason: forced ? `${forced.type} cannot contain child blocks.` : 'Target container not found.',
    };
  }

  return resolveInList(blocks, null);
}
