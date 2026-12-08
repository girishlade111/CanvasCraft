import type { ComponentStyle, EditorComponent } from '@/lib/editor-types';
import { cloneWithNewIds } from '@/lib/block-tree';
import { EditorComponentSchema } from '@/lib/project-schema';

export interface ClipboardBlocksPayload {
  kind: 'canvascraft-blocks';
  version: 1;
  blocks: EditorComponent[];
  copiedAt: number;
}

export interface ClipboardStylesPayload {
  kind: 'canvascraft-styles';
  version: 1;
  sourceType: string;
  styles: ComponentStyle;
  copiedAt: number;
}

let memoryBlocksClipboard: ClipboardBlocksPayload | null = null;
let memoryStylesClipboard: ClipboardStylesPayload | null = null;

const COMPATIBLE_STYLE_KEYS: Array<keyof ComponentStyle> = [
  'padding',
  'margin',
  'background',
  'color',
  'textAlign',
  'fontSize',
  'border',
  'borderRadius',
  'boxShadow',
  'width',
  'height',
  'minWidth',
  'maxWidth',
  'minHeight',
  'maxHeight',
  'aspectRatio',
];

export function copyBlocksToClipboard(blocks: EditorComponent[]): ClipboardBlocksPayload | null {
  if (!blocks.length) return null;
  const sanitized = blocks.map((b) => {
    const copy = structuredClone(b);
    delete copy.locked;
    delete copy.lockedBy;
    return copy;
  });
  const payload: ClipboardBlocksPayload = {
    kind: 'canvascraft-blocks',
    version: 1,
    blocks: sanitized,
    copiedAt: Date.now(),
  };
  memoryBlocksClipboard = payload;
  return payload;
}

export function getClipboardBlocks(existingIds: Set<string>): EditorComponent[] {
  if (!memoryBlocksClipboard || !memoryBlocksClipboard.blocks.length) return [];
  const used = new Set(existingIds);
  const out: EditorComponent[] = [];
  for (const raw of memoryBlocksClipboard.blocks) {
    const parsed = EditorComponentSchema.safeParse(raw);
    if (!parsed.success) continue;
    const cloned = cloneWithNewIds(parsed.data, 0, used);
    delete cloned.locked;
    delete cloned.lockedBy;
    out.push(cloned);
  }
  return out;
}

export function hasClipboardBlocks(): boolean {
  return Boolean(memoryBlocksClipboard && memoryBlocksClipboard.blocks.length > 0);
}

export function copyBlockStylesToClipboard(block: EditorComponent): ClipboardStylesPayload {
  const filtered: ComponentStyle = {};
  for (const key of COMPATIBLE_STYLE_KEYS) {
    if (block.styles && block.styles[key] !== undefined) {
      (filtered as Record<string, unknown>)[key] = block.styles[key];
    }
  }
  const payload: ClipboardStylesPayload = {
    kind: 'canvascraft-styles',
    version: 1,
    sourceType: block.type,
    styles: filtered,
    copiedAt: Date.now(),
  };
  memoryStylesClipboard = payload;
  return payload;
}

export function getClipboardStylesPatch(): ComponentStyle | null {
  if (!memoryStylesClipboard) return null;
  return { ...memoryStylesClipboard.styles };
}

export function hasClipboardStyles(): boolean {
  return Boolean(memoryStylesClipboard && Object.keys(memoryStylesClipboard.styles).length > 0);
}

export function clearEditorClipboards(): void {
  memoryBlocksClipboard = null;
  memoryStylesClipboard = null;
}
