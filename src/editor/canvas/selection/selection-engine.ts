import type { EditorComponent, PreviewDevice } from '@/lib/editor-types';
import { isDescendant } from '@/lib/block-tree';
import { isBlockHiddenOnDevice } from '@/editor/rendering/style-resolver';

export interface RectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export function isBlockLocked(block: Pick<EditorComponent, 'locked' | 'lockedBy'> | null | undefined): boolean {
  if (!block) return false;
  return Boolean(block.locked || block.lockedBy);
}

export function findParentBlockId(
  blocks: EditorComponent[],
  targetId: string,
  parentId: string | null = null
): string | null | undefined {
  for (const block of blocks) {
    if (block.id === targetId) return parentId;
    if (block.children?.length) {
      const found = findParentBlockId(block.children, targetId, block.id);
      if (found !== undefined) return found;
    }
  }
  return undefined;
}

export function isBlockOrAncestorLocked(blocks: EditorComponent[], targetId: string): boolean {
  const walk = (list: EditorComponent[], ancestorLocked: boolean): boolean | undefined => {
    for (const block of list) {
      const selfLocked = ancestorLocked || isBlockLocked(block);
      if (block.id === targetId) return selfLocked;
      if (block.children?.length) {
        const found = walk(block.children, selfLocked);
        if (found !== undefined) return found;
      }
    }
    return undefined;
  };
  return Boolean(walk(blocks, false));
}

export function normalizeSelectionIds(
  ids: string[],
  blockIndex: Map<string, EditorComponent>
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (!id || seen.has(id) || !blockIndex.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function toggleSelectionId(
  currentIds: string[],
  targetId: string,
  blockIndex: Map<string, EditorComponent>
): string[] {
  if (!targetId || !blockIndex.has(targetId)) {
    return normalizeSelectionIds(currentIds, blockIndex);
  }
  const normalized = normalizeSelectionIds(currentIds, blockIndex);
  if (normalized.includes(targetId)) {
    return normalized.filter((id) => id !== targetId);
  }
  return [...normalized, targetId];
}

/**
 * Remove any selected ID that is a descendant of another selected ID so batch
 * deletion or duplication never double-processes nested blocks.
 */
export function pruneSelectedDescendants(
  selectedIds: string[],
  blocks: EditorComponent[]
): string[] {
  const unique = Array.from(new Set(selectedIds));
  return unique.filter(
    (candidate) => !unique.some((other) => other !== candidate && isDescendant(blocks, other, candidate))
  );
}

/**
 * Flatten block IDs in visual tree order for Shift-range selection in Layers or canvas.
 */
export function flattenBlockOrder(blocks: EditorComponent[]): string[] {
  const order: string[] = [];
  const walk = (list: EditorComponent[]) => {
    for (const block of list) {
      order.push(block.id);
      if (block.children?.length) walk(block.children);
    }
  };
  walk(blocks);
  return order;
}

export function selectRangeIds(
  blocks: EditorComponent[],
  anchorId: string | null,
  targetId: string
): string[] {
  const order = flattenBlockOrder(blocks);
  if (!anchorId) return order.includes(targetId) ? [targetId] : [];
  const aIdx = order.indexOf(anchorId);
  const bIdx = order.indexOf(targetId);
  if (aIdx === -1 || bIdx === -1) return order.includes(targetId) ? [targetId] : [];
  const start = Math.min(aIdx, bIdx);
  const end = Math.max(aIdx, bIdx);
  return order.slice(start, end + 1);
}

export function rectsIntersect(a: RectLike, b: RectLike): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

export function rectContains(outer: RectLike, inner: RectLike): boolean {
  return (
    inner.left >= outer.left &&
    inner.right <= outer.right &&
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom
  );
}

/**
 * Determine eligible blocks for marquee selection:
 * - Excludes locked blocks (or descendants of locked ancestors) and hidden blocks on active device.
 * - Uses intersection policy with ancestor pruning so selecting a container does not redundantly
 *   select every child inside it unless only children are touched.
 */
export function collectMarqueeMatches(opts: {
  marqueeRect: RectLike;
  blocks: EditorComponent[];
  blockIndex: Map<string, EditorComponent>;
  rectsById: Record<string, RectLike>;
  device: PreviewDevice;
  mode?: 'intersect' | 'contain';
}): string[] {
  const { marqueeRect, blocks, blockIndex, rectsById, device, mode = 'intersect' } = opts;
  if (marqueeRect.width < 3 && marqueeRect.height < 3) return [];

  const matched: string[] = [];
  for (const [id, rect] of Object.entries(rectsById)) {
    const block = blockIndex.get(id);
    if (!block) continue;
    if (isBlockOrAncestorLocked(blocks, id)) continue;
    if (isBlockHiddenOnDevice(block, device)) continue;
    const hit = mode === 'contain' ? rectContains(marqueeRect, rect) : rectsIntersect(marqueeRect, rect);
    if (hit) matched.push(id);
  }

  return pruneSelectedDescendants(matched, blocks);
}
