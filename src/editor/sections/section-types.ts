import type { BlockType, EditorComponent } from '@/lib/editor-types';
import { blockRegistry } from '@/editor/registry';
import { cloneWithNewIds } from '@/lib/block-tree';
import { uid } from '@/lib/editor-data';

export type SectionCategory =
  | 'Hero'
  | 'Navigation'
  | 'Features'
  | 'About'
  | 'Services'
  | 'Pricing'
  | 'Social Proof'
  | 'Portfolio'
  | 'Content'
  | 'Conversion'
  | 'Contact'
  | 'FAQ'
  | 'Footers';

export interface SectionTemplate {
  id: string;
  name: string;
  category: SectionCategory;
  description: string;
  keywords: string[];
  /** Lightweight layout descriptor for sidebar preview thumbnails without mounting live runtimes. */
  previewHint: {
    layout: 'centered' | 'split' | 'grid-2' | 'grid-3' | 'grid-4' | 'bar' | 'stack';
    accentLabel: string;
  };
  buildBlocks: () => EditorComponent[];
}

export function node(
  type: BlockType,
  props: Record<string, unknown> = {},
  styles: EditorComponent['styles'] = {},
  opts?: {
    responsive?: EditorComponent['responsive'];
    children?: EditorComponent[];
  }
): EditorComponent {
  const b = blockRegistry.createBlock(type, uid(type.toLowerCase()), props);
  b.styles = { ...b.styles, ...styles };
  if (opts?.responsive) b.responsive = opts.responsive;
  if (opts?.children) b.children = opts.children;
  return b;
}

export function instantiateSectionBlocks(
  rawBlocks: EditorComponent[],
  existingIds: Set<string>
): EditorComponent[] {
  const used = new Set(existingIds);
  return rawBlocks.map((b) => cloneWithNewIds(b, 0, used));
}
