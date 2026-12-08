import type { BlockType, ComponentStyle, EditorComponent, SiteProject } from '@/lib/editor-types';
import { cloneWithNewIds } from '@/lib/block-tree';
import { EditorComponentSchema } from '@/lib/project-schema';
import {
  getBlockStyleCapabilities,
  getCssPropertyDef,
  isSupportedStyleProperty,
} from '@/editor/styles/registry/css-property-registry';
import {
  extractTokenIdFromReference,
  validateStylePropertyValue,
} from '@/editor/styles/validation/style-validator';
import { buildTokenLookup, resolveTokenValue } from '@/editor/styles/tokens/token-resolver';
import type { StyleCategory, StyleRecord } from '@/editor/styles/types/style-types';

export interface ClipboardBlocksPayload {
  kind: 'canvascraft-blocks';
  version: 1;
  blocks: EditorComponent[];
  copiedAt: number;
}

export interface ClipboardStylesPayload {
  kind: 'canvascraft-styles';
  version: 2;
  sourceProjectId?: string;
  sourceType: string;
  styles: ComponentStyle;
  classNames?: string[];
  resolvedTokenValues?: Record<string, string>;
  copiedAt: number;
}

let memoryBlocksClipboard: ClipboardBlocksPayload | null = null;
let memoryStylesClipboard: ClipboardStylesPayload | null = null;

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

export function copyBlockStylesToClipboard(
  block: EditorComponent,
  opts?: {
    project?: SiteProject;
    sourceStylesOverride?: ComponentStyle;
    categories?: StyleCategory[];
    includeClasses?: boolean;
  }
): ClipboardStylesPayload {
  const sourceStyles = (opts?.sourceStylesOverride ?? block.styles ?? {}) as StyleRecord;
  const filtered: StyleRecord = {};
  const resolvedTokenValues: Record<string, string> = {};
  const tokenMap = opts?.project ? buildTokenLookup(opts.project) : new Map();

  for (const [key, rawVal] of Object.entries(sourceStyles)) {
    if (rawVal === undefined || rawVal === null || rawVal === '') continue;
    const def = getCssPropertyDef(key);
    if (!def) continue;
    if (opts?.categories && !opts.categories.includes(def.category)) continue;
    const check = validateStylePropertyValue(key, rawVal);
    if (!check.ok || !check.value) continue;
    filtered[key] = check.value;
    const tokId = extractTokenIdFromReference(check.value);
    if (tokId) {
      const concrete = resolveTokenValue(check.value, tokenMap);
      if (concrete) resolvedTokenValues[check.value] = concrete;
    }
  }

  const payload: ClipboardStylesPayload = {
    kind: 'canvascraft-styles',
    version: 2,
    sourceProjectId: opts?.project?.id,
    sourceType: block.type,
    styles: filtered as ComponentStyle,
    classNames: opts?.includeClasses && block.classNames?.length ? [...block.classNames] : undefined,
    resolvedTokenValues: Object.keys(resolvedTokenValues).length ? resolvedTokenValues : undefined,
    copiedAt: Date.now(),
  };
  memoryStylesClipboard = payload;
  return payload;
}

export function getClipboardStylesPatch(
  targetBlockType?: BlockType | string,
  targetProject?: SiteProject
): ComponentStyle | null {
  const res = resolveClipboardStylesForTarget(targetBlockType, targetProject);
  return res ? res.patch : null;
}

export function resolveClipboardStylesForTarget(
  targetBlockType?: BlockType | string,
  targetProject?: SiteProject
): { patch: ComponentStyle; skipped: string[]; classNames?: string[] } | null {
  if (!memoryStylesClipboard) return null;
  const patch: StyleRecord = {};
  const skipped: string[] = [];
  const caps = targetBlockType ? getBlockStyleCapabilities(targetBlockType) : null;
  const targetTokenIds = new Set((targetProject?.designTokens || []).map((t) => t.id));
  const sameProject =
    !memoryStylesClipboard.sourceProjectId ||
    !targetProject?.id ||
    memoryStylesClipboard.sourceProjectId === targetProject.id;

  for (const [key, rawVal] of Object.entries(memoryStylesClipboard.styles || {})) {
    if (!isSupportedStyleProperty(key)) {
      skipped.push(key);
      continue;
    }
    const def = getCssPropertyDef(key)!;
    if (caps) {
      if (key === 'display' && !caps.supportsDisplay) {
        skipped.push(key);
        continue;
      }
      if (def.applicableContext === 'media' && !caps.supportsMediaFit) {
        skipped.push(key);
        continue;
      }
      if (def.applicableContext === 'text' && !caps.supportsTypography) {
        skipped.push(key);
        continue;
      }
    }

    let finalVal = String(rawVal);
    const tokId = extractTokenIdFromReference(finalVal);
    if (tokId && (!sameProject || (targetProject && !targetTokenIds.has(tokId)))) {
      const concrete = memoryStylesClipboard.resolvedTokenValues?.[finalVal];
      if (!concrete) {
        skipped.push(key);
        continue;
      }
      finalVal = concrete;
    }

    const check = validateStylePropertyValue(key, finalVal);
    if (check.ok && check.value) patch[key] = check.value;
    else skipped.push(key);
  }

  const targetClassIds = new Set((targetProject?.styleClasses || []).map((c) => c.id));
  const classNames =
    sameProject && memoryStylesClipboard.classNames?.length
      ? memoryStylesClipboard.classNames.filter((cid) => !targetProject || targetClassIds.has(cid))
      : undefined;

  return { patch: patch as ComponentStyle, skipped, classNames };
}

export function hasClipboardStyles(): boolean {
  return Boolean(memoryStylesClipboard && Object.keys(memoryStylesClipboard.styles).length > 0);
}

export function clearEditorClipboards(): void {
  memoryBlocksClipboard = null;
  memoryStylesClipboard = null;
}
