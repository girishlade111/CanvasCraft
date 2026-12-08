import type { BlockType, EditorComponent } from '@/lib/editor-types';
import { uid } from '@/lib/editor-data';
import { blockRegistry } from '@/editor/registry';

/**
 * Pure, atomic element-tree operations. Kept out of the React provider so the
 * invariants (valid parent/container, no cycles, depth bounds, unique ids) are
 * strictly testable.
 */

export const MAX_TREE_DEPTH = 100;

export const CONTAINER_BLOCK_TYPES = new Set<BlockType>(
  blockRegistry
    .list()
    .filter((def) => def.capabilities.isContainer)
    .map((def) => def.type)
);

export function isContainerBlock(type: BlockType | string): boolean {
  return blockRegistry.isContainer(type);
}

export type TreeMutationStatus =
  | 'SUCCESS'
  | 'INVALID_SOURCE'
  | 'INVALID_PARENT'
  | 'INVALID_CONTAINER'
  | 'INVALID_INDEX'
  | 'CYCLE_DETECTED'
  | 'DEPTH_LIMIT_EXCEEDED'
  | 'DUPLICATE_ID';

export interface TreeMutationResult {
  status: TreeMutationStatus;
  blocks: EditorComponent[];
  reason?: string;
}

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

export function getNodeDepth(blocks: EditorComponent[], id: string, depth = 0): number | null {
  if (depth > MAX_TREE_DEPTH) return null;
  for (const block of blocks) {
    if (block.id === id) return depth;
    if (block.children?.length) {
      const found = getNodeDepth(block.children, id, depth + 1);
      if (found !== null) return found;
    }
  }
  return null;
}

export function subtreeMaxDepth(block: EditorComponent, depth = 0): number {
  if (!block.children?.length) return depth;
  let max = depth;
  for (const child of block.children) {
    const childDepth = subtreeMaxDepth(child, depth + 1);
    if (childDepth > max) max = childDepth;
    if (max > MAX_TREE_DEPTH + 1) return max;
  }
  return max;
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
      let nextStyles = block.styles;
      if (patch.styles) {
        nextStyles = { ...block.styles, ...patch.styles };
        for (const [k, v] of Object.entries(patch.styles)) {
          if (v === undefined) {
            delete (nextStyles as Record<string, unknown>)[k];
          }
        }
      }
      return {
        ...block,
        ...patch,
        props: patch.props ? { ...block.props, ...patch.props } : block.props,
        styles: nextStyles,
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
      const at = index == null ? children.length : Math.max(0, Math.min(Math.floor(index), children.length));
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

/**
 * Atomic insert with explicit status reporting. Never falls back to root when
 * an explicit `parentId` is missing or is not a container block.
 */
export function insertBlockResult(
  blocks: EditorComponent[],
  block: EditorComponent,
  index?: number,
  parentId?: string
): TreeMutationResult {
  if (index !== undefined && (!Number.isFinite(index) || index < 0)) {
    return { status: 'INVALID_INDEX', blocks, reason: 'Insertion index must be a non-negative finite number.' };
  }

  const existingIds = new Set(collectBlockIds(blocks));
  const incomingIds = collectBlockIds([block]);
  for (const incomingId of incomingIds) {
    if (existingIds.has(incomingId)) {
      return { status: 'DUPLICATE_ID', blocks, reason: `Block id "${incomingId}" already exists in the tree.` };
    }
  }

  const incomingDepth = subtreeMaxDepth(block);

  if (parentId !== undefined) {
    if (!parentId) {
      return { status: 'INVALID_PARENT', blocks, reason: 'Parent id cannot be empty.' };
    }
    const parent = findBlock(blocks, parentId);
    if (!parent) {
      return { status: 'INVALID_PARENT', blocks, reason: `Target parent "${parentId}" was not found.` };
    }
    if (!isContainerBlock(parent.type)) {
      return {
        status: 'INVALID_CONTAINER',
        blocks,
        reason: `Block type "${parent.type}" cannot contain child blocks.`,
      };
    }
    const parentDepth = getNodeDepth(blocks, parentId);
    if (parentDepth === null || parentDepth + 1 + incomingDepth > MAX_TREE_DEPTH) {
      return {
        status: 'DEPTH_LIMIT_EXCEEDED',
        blocks,
        reason: `Insertion would exceed max tree depth (${MAX_TREE_DEPTH}).`,
      };
    }
    const inserted = insertInto(blocks, block, index, parentId, 0);
    if (!inserted.inserted) {
      return { status: 'INVALID_PARENT', blocks, reason: `Could not insert into parent "${parentId}".` };
    }
    return { status: 'SUCCESS', blocks: inserted.blocks };
  }

  if (incomingDepth > MAX_TREE_DEPTH) {
    return {
      status: 'DEPTH_LIMIT_EXCEEDED',
      blocks,
      reason: `Block subtree exceeds max tree depth (${MAX_TREE_DEPTH}).`,
    };
  }

  const at = index == null ? blocks.length : Math.max(0, Math.min(Math.floor(index), blocks.length));
  return {
    status: 'SUCCESS',
    blocks: [...blocks.slice(0, at), block, ...blocks.slice(at)],
  };
}

export function insertBlock(
  blocks: EditorComponent[],
  block: EditorComponent,
  index?: number,
  parentId?: string
): EditorComponent[] {
  return insertBlockResult(blocks, block, index, parentId).blocks;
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
 * Atomic move with explicit outcome reporting:
 * - Validates source existence, finite non-negative index, target parent,
 *   container capability, cycle avoidance, and resulting subtree depth before
 *   mutating anything.
 * - Adjusts destination index when moving forward within the same parent.
 */
export function moveBlockResult(
  blocks: EditorComponent[],
  id: string,
  toIndex: number,
  targetParentId?: string
): TreeMutationResult {
  if (!Number.isFinite(toIndex) || toIndex < 0) {
    return { status: 'INVALID_INDEX', blocks, reason: 'Target index must be a non-negative finite number.' };
  }

  const source = locate(blocks, id);
  if (!source) {
    return { status: 'INVALID_SOURCE', blocks, reason: `Source block "${id}" was not found.` };
  }

  const movedSubtreeDepth = subtreeMaxDepth(source.block);

  if (targetParentId !== undefined) {
    if (!targetParentId) {
      return { status: 'INVALID_PARENT', blocks, reason: 'Target parent id cannot be empty.' };
    }
    if (targetParentId === id) {
      return { status: 'CYCLE_DETECTED', blocks, reason: 'Cannot move a block into itself.' };
    }
    const targetParent = findBlock(blocks, targetParentId);
    if (!targetParent) {
      return { status: 'INVALID_PARENT', blocks, reason: `Target parent "${targetParentId}" was not found.` };
    }
    if (isDescendant(blocks, id, targetParentId)) {
      return { status: 'CYCLE_DETECTED', blocks, reason: 'Cannot move a block into its own descendant.' };
    }
    if (!isContainerBlock(targetParent.type)) {
      return {
        status: 'INVALID_CONTAINER',
        blocks,
        reason: `Block type "${targetParent.type}" cannot contain child blocks.`,
      };
    }
    const parentDepth = getNodeDepth(blocks, targetParentId);
    if (parentDepth === null || parentDepth + 1 + movedSubtreeDepth > MAX_TREE_DEPTH) {
      return {
        status: 'DEPTH_LIMIT_EXCEEDED',
        blocks,
        reason: `Move would exceed max tree depth (${MAX_TREE_DEPTH}).`,
      };
    }
  } else if (movedSubtreeDepth > MAX_TREE_DEPTH) {
    return {
      status: 'DEPTH_LIMIT_EXCEEDED',
      blocks,
      reason: `Move would exceed max tree depth (${MAX_TREE_DEPTH}).`,
    };
  }

  let index = Math.floor(toIndex);
  if ((source.parentId ?? undefined) === targetParentId && source.index < index) {
    index -= 1;
  }

  const stripped = removeBlock(blocks, id);
  const inserted = insertBlockResult(stripped, source.block, index, targetParentId);
  if (inserted.status !== 'SUCCESS') {
    return { status: inserted.status, blocks, reason: inserted.reason };
  }
  return inserted;
}

export function moveBlock(
  blocks: EditorComponent[],
  id: string,
  toIndex: number,
  targetParentId?: string
): EditorComponent[] {
  return moveBlockResult(blocks, id, toIndex, targetParentId).blocks;
}

export function cloneWithNewIds(
  block: EditorComponent,
  depth = 0,
  usedIds: Set<string> = new Set()
): EditorComponent {
  if (depth > MAX_TREE_DEPTH) {
    throw new Error('Block tree is too deep to duplicate.');
  }
  let nextId = uid(block.type.toLowerCase());
  while (usedIds.has(nextId)) {
    nextId = uid(block.type.toLowerCase());
  }
  usedIds.add(nextId);

  const cloned: EditorComponent = {
    ...structuredClone(block),
    id: nextId,
  };
  if (block.children) {
    cloned.children = block.children.map((child) => cloneWithNewIds(child, depth + 1, usedIds));
  }
  return cloned;
}

export function duplicateBlock(
  blocks: EditorComponent[],
  id: string
): { next: EditorComponent[]; copyId: string | null } {
  const usedIds = new Set(collectBlockIds(blocks));

  const duplicateInList = (
    list: EditorComponent[],
    depth: number
  ): { next: EditorComponent[]; copyId: string | null } => {
    if (depth > MAX_TREE_DEPTH) return { next: list, copyId: null };
    const index = list.findIndex((block) => block.id === id);
    if (index >= 0) {
      const target = list[index];
      if (depth + subtreeMaxDepth(target) > MAX_TREE_DEPTH) {
        return { next: list, copyId: null };
      }
      const copy = cloneWithNewIds(target, depth, usedIds);
      return {
        next: [...list.slice(0, index + 1), copy, ...list.slice(index + 1)],
        copyId: copy.id,
      };
    }

    let copyId: string | null = null;
    const next = list.map((block) => {
      if (block.children?.length && !copyId) {
        const result = duplicateInList(block.children, depth + 1);
        if (result.copyId) {
          copyId = result.copyId;
          return { ...block, children: result.next };
        }
      }
      return block;
    });
    return { next, copyId };
  };

  return duplicateInList(blocks, 0);
}

export function collectBlockIds(blocks: EditorComponent[], depth = 0, output: string[] = []): string[] {
  if (depth > MAX_TREE_DEPTH) return output;
  blocks.forEach((block) => {
    output.push(block.id);
    if (block.children?.length) collectBlockIds(block.children, depth + 1, output);
  });
  return output;
}
