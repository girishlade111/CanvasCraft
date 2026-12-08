import type { EditorComponent } from '@/lib/editor-types';
import { uid } from '@/lib/editor-data';

/**
 * Pure element-tree operations. Kept out of the React provider so the
 * invariants (no orphan ids, no cycles, atomic moves) are testable.
 */

export const MAX_TREE_DEPTH = 100;

export function findBlock(blocks: EditorComponent[], id: string | null | undefined, depth = 0): EditorComponent | null {
  if (!id || depth > MAX_TREE_DEPTH) return null;
  for (const block of blocks) {
    if (block.id === id) return block;
    if (block.children?.length) {
      const found = findBlock(block.children, id, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

export function isDescendant(
  blocks: EditorComponent[],
  ancestorId: string,
  candidateId: string,
  depth = 0
): boolean {
  if (depth > MAX_TREE_DEPTH) return false;
  const ancestor = findBlock(blocks, ancestorId);
  if (!ancestor?.children?.length) return false;
  if (ancestor.children.some((child) => child.id === candidateId)) return true;
  return ancestor.children.some((child) => isDescendant(blocks, child.id, candidateId, depth + 1));
}

export function updateBlock(
  blocks: EditorComponent[],
  id: string,
  patch: Partial<EditorComponent>,
  depth = 0
): EditorComponent[] {
  if (depth > MAX_TREE_DEPTH) return blocks;
  return blocks.map((block) => {
    if (block.id === id) {
      return {
        ...block,
        ...patch,
        props: patch.props ? { ...block.props, ...patch.props } : block.props,
        styles: patch.styles ? { ...block.styles, ...patch.styles } : block.styles,
        responsive: patch.responsive ? { ...block.responsive, ...patch.responsive } : block.responsive,
        animation: patch.animation ? { ...block.animation, ...patch.animation } : block.animation,
      };
    }
    if (block.children?.length) {
      return { ...block, children: updateBlock(block.children, id, patch, depth + 1) };
    }
    return block;
  });
}

export function removeBlock(blocks: EditorComponent[], id: string, depth = 0): EditorComponent[] {
  if (depth > MAX_TREE_DEPTH) return blocks;
  return blocks
    .filter((block) => block.id !== id)
    .map((block) =>
      block.children?.length ? { ...block, children: removeBlock(block.children, id, depth + 1) } : block
    );
}

function insertInto(
  blocks: EditorComponent[],
  block: EditorComponent,
  index: number | undefined,
  parentId: string,
  depth: number
): { blocks: EditorComponent[]; inserted: boolean } {
  if (depth > MAX_TREE_DEPTH) return { blocks, inserted: false };

  for (let position = 0; position < blocks.length; position += 1) {
    const candidate = blocks[position];
    if (candidate.id === parentId) {
      const children = candidate.children || [];
      const at = index == null ? children.length : Math.max(0, Math.min(index, children.length));
      const next = [...blocks];
      next[position] = {
        ...candidate,
        children: [...children.slice(0, at), block, ...children.slice(at)],
      };
      return { blocks: next, inserted: true };
    }
    if (candidate.children?.length) {
      const nested = insertInto(candidate.children, block, index, parentId, depth + 1);
      if (nested.inserted) {
        const next = [...blocks];
        next[position] = { ...candidate, children: nested.blocks };
        return { blocks: next, inserted: true };
      }
    }
  }

  return { blocks, inserted: false };
}

export function insertBlock(
  blocks: EditorComponent[],
  block: EditorComponent,
  index?: number,
  parentId?: string
): EditorComponent[] {
  const at = index == null ? blocks.length : Math.max(0, Math.min(index, blocks.length));

  if (!parentId) {
    return [...blocks.slice(0, at), block, ...blocks.slice(at)];
  }

  const result = insertInto(blocks, block, index, parentId, 0);
  // Parent id was stale: keep the block at the root instead of dropping it.
  if (!result.inserted) {
    return [...blocks.slice(0, at), block, ...blocks.slice(at)];
  }
  return result.blocks;
}

function locate(
  blocks: EditorComponent[],
  id: string,
  parentId: string | null = null,
  depth = 0
): { block: EditorComponent; parentId: string | null; index: number } | null {
  if (depth > MAX_TREE_DEPTH) return null;
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (block.id === id) return { block, parentId, index };
    if (block.children?.length) {
      const found = locate(block.children, id, block.id, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Atomic move: validates the destination before removing anything, refuses
 * moves into the block's own subtree, and corrects the target index when the
 * source sits earlier in the same parent.
 */
export function moveBlock(
  blocks: EditorComponent[],
  id: string,
  toIndex: number,
  targetParentId?: string
): EditorComponent[] {
  const source = locate(blocks, id);
  if (!source) return blocks;

  if (targetParentId) {
    if (targetParentId === id) return blocks;
    if (!findBlock(blocks, targetParentId)) return blocks;
    if (isDescendant(blocks, id, targetParentId)) return blocks;
  }

  let index = toIndex;
  if ((source.parentId ?? undefined) === (targetParentId ?? undefined) && source.index < index) {
    index -= 1;
  }

  const stripped = removeBlock(blocks, id);
  return insertBlock(stripped, source.block, index, targetParentId);
}

export function cloneWithNewIds(block: EditorComponent, depth = 0): EditorComponent {
  if (depth > MAX_TREE_DEPTH) {
    throw new Error('Block tree is too deep to duplicate.');
  }
  return {
    ...structuredClone(block),
    id: uid(block.type.toLowerCase()),
    children: block.children?.map((child) => cloneWithNewIds(child, depth + 1)),
  };
}

export function duplicateBlock(
  blocks: EditorComponent[],
  id: string
): { next: EditorComponent[]; copyId: string | null } {
  const index = blocks.findIndex((block) => block.id === id);
  if (index >= 0) {
    const copy = cloneWithNewIds(blocks[index]);
    return {
      next: [...blocks.slice(0, index + 1), copy, ...blocks.slice(index + 1)],
      copyId: copy.id,
    };
  }

  let copyId: string | null = null;
  const next = blocks.map((block) => {
    if (block.children?.length && !copyId) {
      const result = duplicateBlock(block.children, id);
      if (result.copyId) {
        copyId = result.copyId;
        return { ...block, children: result.next };
      }
    }
    return block;
  });
  return { next, copyId };
}

export function collectBlockIds(blocks: EditorComponent[], depth = 0, output: string[] = []): string[] {
  if (depth > MAX_TREE_DEPTH) return output;
  blocks.forEach((block) => {
    output.push(block.id);
    if (block.children?.length) collectBlockIds(block.children, depth + 1, output);
  });
  return output;
}
