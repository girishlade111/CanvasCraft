import { describe, expect, it } from 'vitest';
import type { EditorComponent } from '@/lib/editor-types';
import {
  MAX_TREE_DEPTH,
  collectBlockIds,
  duplicateBlock,
  findBlock,
  insertBlock,
  insertBlockResult,
  isDescendant,
  moveBlock,
  moveBlockResult,
  removeBlock,
  updateBlock,
} from '@/lib/block-tree';

function block(id: string, type: EditorComponent['type'] = 'Container', children?: EditorComponent[]): EditorComponent {
  const node: EditorComponent = { id, type, props: {}, styles: {} };
  if (children) node.children = children;
  return node;
}

const tree = (): EditorComponent[] => [
  block('a', 'Container', [block('a1', 'Text'), block('a2', 'Container', [block('a2x', 'Text')])]),
  block('b', 'Text'),
  block('c', 'Container'),
];

describe('findBlock', () => {
  it('finds nested blocks and returns null for unknown ids', () => {
    expect(findBlock(tree(), 'a2x')?.id).toBe('a2x');
    expect(findBlock(tree(), 'nope')).toBeNull();
    expect(findBlock(tree(), null)).toBeNull();
  });
});

describe('isDescendant', () => {
  it('detects direct and deep descendants', () => {
    expect(isDescendant(tree(), 'a', 'a1')).toBe(true);
    expect(isDescendant(tree(), 'a', 'a2x')).toBe(true);
    expect(isDescendant(tree(), 'a', 'b')).toBe(false);
    expect(isDescendant(tree(), 'a2x', 'a')).toBe(false);
  });
});

describe('updateBlock', () => {
  it('merges props without dropping existing keys', () => {
    const source = tree();
    source[0].props = { keep: true, change: 1 };
    const next = updateBlock(source, 'a', { props: { change: 2 } });
    const updated = findBlock(next, 'a')!;
    expect(updated.props).toEqual({ keep: true, change: 2 });
    expect(findBlock(source, 'a')!.props).toEqual({ keep: true, change: 1 });
  });

  it('updates a deeply nested block', () => {
    const next = updateBlock(tree(), 'a2x', { styles: { color: 'red' } });
    expect(findBlock(next, 'a2x')!.styles).toEqual({ color: 'red' });
  });
});

describe('removeBlock', () => {
  it('removes nested blocks and leaves no orphan', () => {
    const next = removeBlock(tree(), 'a2x');
    expect(findBlock(next, 'a2x')).toBeNull();
    expect(findBlock(next, 'a2')?.children).toEqual([]);
  });
});

describe('insertBlock', () => {
  it('inserts at the root at a clamped index', () => {
    const next = insertBlock(tree(), block('x', 'Text'), 99);
    expect(next[next.length - 1].id).toBe('x');
  });

  // Phase 00.1: missing parent must be rejected rather than silently redirecting to root.
  it('inserts into a valid container parent and rejects missing or non-container parents', () => {
    const source = tree();
    const nested = insertBlockResult(source, block('x', 'Text'), 0, 'a2');
    expect(nested.status).toBe('SUCCESS');
    expect(findBlock(nested.blocks, 'a2')!.children!.map((b) => b.id)).toEqual(['x', 'a2x']);

    const missingParent = insertBlockResult(source, block('y', 'Text'), 0, 'missing-parent');
    expect(missingParent.status).toBe('INVALID_PARENT');
    expect(missingParent.blocks).toBe(source);
    expect(collectBlockIds(missingParent.blocks)).not.toContain('y');

    const nonContainer = insertBlockResult(source, block('z', 'Text'), 0, 'b');
    expect(nonContainer.status).toBe('INVALID_CONTAINER');
    expect(nonContainer.blocks).toBe(source);
    expect(collectBlockIds(nonContainer.blocks)).not.toContain('z');

    expect(insertBlock(source, block('y', 'Text'), 0, 'missing-parent')).toEqual(source);
  });

  it('rejects duplicate block ids and negative/NaN indexes', () => {
    const source = tree();
    expect(insertBlockResult(source, block('a1', 'Text'), 0).status).toBe('DUPLICATE_ID');
    expect(insertBlockResult(source, block('x', 'Text'), -1).status).toBe('INVALID_INDEX');
    expect(insertBlockResult(source, block('x', 'Text'), Number.NaN).status).toBe('INVALID_INDEX');
  });
});

describe('moveBlock', () => {
  it('moves a block within the same parent with index correction', () => {
    const next = moveBlock(tree(), 'a', 2);
    expect(next.map((b) => b.id)).toEqual(['b', 'a', 'c']);
    expect(findBlock(next, 'a')!.children!.map((b) => b.id)).toEqual(['a1', 'a2']);
  });

  it('moves a block into another container parent and preserves descendants', () => {
    const res = moveBlockResult(tree(), 'a2', 0, 'c');
    expect(res.status).toBe('SUCCESS');
    expect(findBlock(res.blocks, 'c')!.children!.map((b) => b.id)).toEqual(['a2']);
    expect(findBlock(res.blocks, 'a2x')).not.toBeNull();
    expect(findBlock(res.blocks, 'a')!.children!.map((b) => b.id)).toEqual(['a1']);
  });

  it('refuses to move a block into its own subtree or itself', () => {
    const source = tree();
    const selfRes = moveBlockResult(source, 'a', 0, 'a');
    expect(selfRes.status).toBe('CYCLE_DETECTED');
    expect(selfRes.blocks).toBe(source);

    const descRes = moveBlockResult(source, 'a', 0, 'a2x');
    expect(descRes.status).toBe('CYCLE_DETECTED');
    expect(descRes.blocks).toBe(source);
  });

  it('refuses a move to a non-container or missing parent without losing the block', () => {
    const source = tree();
    const missing = moveBlockResult(source, 'b', 0, 'ghost');
    expect(missing.status).toBe('INVALID_PARENT');
    expect(missing.blocks).toBe(source);

    const nonContainer = moveBlockResult(source, 'a1', 0, 'b');
    expect(nonContainer.status).toBe('INVALID_CONTAINER');
    expect(nonContainer.blocks).toBe(source);
  });

  it('rejects moves that would exceed MAX_TREE_DEPTH due to moved subtree height', () => {
    // Build a deep container chain of depth MAX_TREE_DEPTH - 1 (last id = 'deep-target')
    let root = block('deep-0', 'Container');
    let cur = root;
    for (let i = 1; i <= MAX_TREE_DEPTH - 1; i += 1) {
      const child = block(`deep-${i}`, 'Container');
      cur.children = [child];
      cur = child;
    }
    const subtree = block('sub-root', 'Container', [block('sub-child', 'Text')]);
    const treeWithBoth = [root, subtree];

    const res = moveBlockResult(treeWithBoth, 'sub-root', 0, `deep-${MAX_TREE_DEPTH - 1}`);
    expect(res.status).toBe('DEPTH_LIMIT_EXCEEDED');
    expect(res.blocks).toBe(treeWithBoth);
  });

  it('returns INVALID_SOURCE and preserves tree for an unknown block id', () => {
    const source = tree();
    const res = moveBlockResult(source, 'ghost', 0);
    expect(res.status).toBe('INVALID_SOURCE');
    expect(res.blocks).toBe(source);
  });
});

describe('duplicateBlock', () => {
  it('clones a block with fresh ids for the whole subtree', () => {
    const source = tree();
    const { next, copyId } = duplicateBlock(source, 'a');
    expect(copyId).toBeTruthy();
    expect(copyId).not.toBe('a');
    const copy = findBlock(next, copyId!)!;
    expect(copy.children).toHaveLength(2);
    const allIds = collectBlockIds(next);
    expect(new Set(allIds).size).toBe(allIds.length);
    expect(allIds).toContain('a');
    expect(allIds).toContain('a2x');
  });

  it('duplicates a nested block in place', () => {
    const { next, copyId } = duplicateBlock(tree(), 'a2');
    expect(copyId).toBeTruthy();
    const parent = findBlock(next, 'a')!;
    expect(parent.children!.map((b) => b.id)).toContain(copyId);
  });

  it('reports no copy for an unknown id', () => {
    const { next, copyId } = duplicateBlock(tree(), 'ghost');
    expect(copyId).toBeNull();
    expect(next).toEqual(tree());
  });
});

describe('collectBlockIds', () => {
  it('collects every id depth-first in order', () => {
    expect(collectBlockIds(tree())).toEqual(['a', 'a1', 'a2', 'a2x', 'b', 'c']);
  });
});
