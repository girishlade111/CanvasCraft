import { describe, expect, it } from 'vitest';
import type { EditorComponent } from '@/lib/editor-types';
import {
  collectBlockIds,
  duplicateBlock,
  findBlock,
  insertBlock,
  isDescendant,
  moveBlock,
  removeBlock,
  updateBlock,
} from '@/lib/block-tree';

function block(id: string, type: EditorComponent['type'] = 'Container', children?: EditorComponent[]): EditorComponent {
  const node: EditorComponent = { id, type, props: {}, styles: {} };
  if (children) node.children = children;
  return node;
}

const tree = (): EditorComponent[] => [
  block('a', 'Container', [block('a1'), block('a2', 'Container', [block('a2x')])]),
  block('b'),
  block('c'),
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
    // Original tree is untouched (immutability).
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
    const next = insertBlock(tree(), block('x'), 99);
    expect(next[next.length - 1].id).toBe('x');
  });

  it('inserts into a parent and falls back to root for a stale parent', () => {
    const nested = insertBlock(tree(), block('x'), 0, 'a2');
    expect(findBlock(nested, 'a2')!.children!.map((b) => b.id)).toEqual(['x', 'a2x']);

    const fallback = insertBlock(tree(), block('y'), 0, 'missing-parent');
    expect(fallback[0].id).toBe('y');
    expect(collectBlockIds(fallback)).toContain('y');
  });
});

describe('moveBlock', () => {
  it('moves a block within the same parent with index correction', () => {
    const next = moveBlock(tree(), 'a', 2);
    expect(next.map((b) => b.id)).toEqual(['b', 'a', 'c']);
    expect(findBlock(next, 'a')!.children!.map((b) => b.id)).toEqual(['a1', 'a2']);
  });

  it('moves a block into another parent', () => {
    const next = moveBlock(tree(), 'b', 0, 'a2');
    expect(findBlock(next, 'a2')!.children!.map((b) => b.id)).toEqual(['b', 'a2x']);
    expect(next.map((b) => b.id)).toEqual(['a', 'c']);
  });

  it('refuses to move a block into its own subtree or itself', () => {
    expect(moveBlock(tree(), 'a', 0, 'a2x')).toEqual(tree());
    expect(moveBlock(tree(), 'a', 0, 'a')).toEqual(tree());
  });

  it('refuses a move to a missing parent without losing the block', () => {
    const next = moveBlock(tree(), 'b', 0, 'ghost');
    expect(next).toEqual(tree());
    expect(findBlock(next, 'b')).not.toBeNull();
  });

  it('returns the original tree for an unknown block id', () => {
    expect(moveBlock(tree(), 'ghost', 0)).toEqual(tree());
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
    // Original ids still present.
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
