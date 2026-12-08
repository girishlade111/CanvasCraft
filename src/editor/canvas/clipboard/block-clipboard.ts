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
import { resolveResponsiveStyles } from '@/editor/rendering/style-resolver';
import {
  getBreakpointCascadeChain,
  getProjectBreakpoints,
  isBaseBreakpointId,
} from '@/editor/responsive/breakpoints/breakpoint-engine';
import type {
  InteractivePseudoState,
  StyleCategory,
  StylePseudoState,
  StyleRecord,
} from '@/editor/styles/types/style-types';

export interface ClipboardBlocksPayload {
  kind: 'canvascraft-blocks';
  version: 1;
  sourceProjectId?: string;
  blocks: EditorComponent[];
  copiedAt: number;
}

export interface ClipboardStylesPayload {
  kind: 'canvascraft-styles';
  version: 2;
  sourceProjectId?: string;
  sourceType: string;
  sourceBreakpointId?: string;
  copyMode?: 'overrides' | 'resolved';
  pseudoState?: StylePseudoState;
  styles: ComponentStyle;
  classNames?: string[];
  resolvedTokenValues?: Record<string, string>;
  copiedAt: number;
}

let memoryBlocksClipboard: ClipboardBlocksPayload | null = null;
let memoryStylesClipboard: ClipboardStylesPayload | null = null;

export function copyBlocksToClipboard(
  blocks: EditorComponent[],
  sourceProjectId?: string
): ClipboardBlocksPayload | null {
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
    sourceProjectId,
    blocks: sanitized,
    copiedAt: Date.now(),
  };
  memoryBlocksClipboard = payload;
  return payload;
}

export function getClipboardBlocks(
  existingIds: Set<string>,
  targetProject?: SiteProject
): EditorComponent[] {
  if (!memoryBlocksClipboard || !memoryBlocksClipboard.blocks.length) return [];
  const used = new Set(existingIds);
  const validDefIds = targetProject
    ? new Set((targetProject.componentDefinitions || []).map((d) => d.id))
    : null;

  const sanitizeComponentRefs = (b: EditorComponent): EditorComponent | null => {
    if (b.type === 'ComponentInstance') {
      const defId = b.componentInstance?.definitionId;
      if (validDefIds && (!defId || !validDefIds.has(defId))) {
        return null;
      }
    }
    let next = b;
    if (b.componentInstance?.slotContent) {
      const cleanedSlots: Record<string, EditorComponent[]> = {};
      for (const [sid, sBlocks] of Object.entries(b.componentInstance.slotContent)) {
        if (Array.isArray(sBlocks)) {
          cleanedSlots[sid] = sBlocks
            .map((sb) => sanitizeComponentRefs(sb))
            .filter((sb): sb is EditorComponent => Boolean(sb));
        }
      }
      next = { ...next, componentInstance: { ...b.componentInstance, slotContent: cleanedSlots } };
    }
    if (next.children?.length) {
      next = {
        ...next,
        children: next.children
          .map((ch) => sanitizeComponentRefs(ch))
          .filter((ch): ch is EditorComponent => Boolean(ch)),
      };
    }
    return next;
  };

  const out: EditorComponent[] = [];
  for (const raw of memoryBlocksClipboard.blocks) {
    const parsed = EditorComponentSchema.safeParse(raw);
    if (!parsed.success) continue;
    const cloned = cloneWithNewIds(parsed.data, 0, used);
    delete cloned.locked;
    delete cloned.lockedBy;
    const sanitized = sanitizeComponentRefs(cloned);
    if (sanitized) out.push(sanitized);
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
    breakpointId?: string;
    copyMode?: 'overrides' | 'resolved';
    pseudoState?: StylePseudoState;
    categories?: StyleCategory[];
    includeClasses?: boolean;
  }
): ClipboardStylesPayload {
  const bpId = opts?.breakpointId || 'desktop';
  const copyMode = opts?.copyMode ?? 'overrides';
  const pseudoState = opts?.pseudoState ?? 'normal';

  let rawSource: StyleRecord;
  if (opts?.sourceStylesOverride) {
    rawSource = opts.sourceStylesOverride as StyleRecord;
  } else if (copyMode === 'resolved') {
    rawSource = resolveResponsiveStyles(block, bpId, opts?.project, pseudoState) as StyleRecord;
  } else if (pseudoState !== 'normal') {
    const st = pseudoState as InteractivePseudoState;
    rawSource = isBaseBreakpointId(bpId)
      ? (block.stateStyles?.[st] ?? {})
      : (block.stateStyles?.responsive?.[bpId]?.[st] ??
        (bpId === 'tablet'
          ? block.stateStyles?.tablet?.[st]
          : bpId === 'mobile'
            ? block.stateStyles?.mobile?.[st]
            : undefined) ??
        {});
  } else {
    rawSource = isBaseBreakpointId(bpId)
      ? ((block.styles ?? {}) as StyleRecord)
      : ((block.responsive?.[bpId] ?? {}) as StyleRecord);
  }

  const sourceStyles = rawSource;
  const filtered: StyleRecord = {};
  const resolvedTokenValues: Record<string, string> = {};
  const tokenMap = opts?.project ? buildTokenLookup(opts.project) : new Map();
  const bps = getProjectBreakpoints(opts?.project);
  const chain = getBreakpointCascadeChain(bps, bpId);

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
      const concrete = resolveTokenValue(check.value, tokenMap, new Set(), 0, bpId, chain);
      if (concrete) resolvedTokenValues[check.value] = concrete;
    }
  }

  const payload: ClipboardStylesPayload = {
    kind: 'canvascraft-styles',
    version: 2,
    sourceProjectId: opts?.project?.id,
    sourceType: block.type,
    sourceBreakpointId: bpId,
    copyMode,
    pseudoState,
    styles: filtered as ComponentStyle,
    classNames: opts?.includeClasses && block.classNames?.length ? [...block.classNames] : undefined,
    resolvedTokenValues: Object.keys(resolvedTokenValues).length ? resolvedTokenValues : undefined,
    copiedAt: Date.now(),
  };
  memoryStylesClipboard = payload;
  return payload;
}

export function getClipboardStylesMeta(): ClipboardStylesPayload | null {
  return memoryStylesClipboard;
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
