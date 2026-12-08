import type {
  BlockType,
  ComponentDefinition,
  ComponentStyle,
  DesignToken,
  EditorComponent,
  SiteProject,
  StyleClassDefinition,
} from '@/lib/editor-types';
import { cloneWithNewIds } from '@/lib/block-tree';
import { EditorComponentSchema } from '@/lib/project-schema';
import { detachComponentInstanceToBlocks } from '@/editor/components/component-resolver';
import {
  collectBlockDependencies,
  transferDependenciesToProject,
  type DependencySourceContext,
} from '@/features/portability/dependency-transfer';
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
  version: 2;
  sourceProjectId?: string;
  blocks: EditorComponent[];
  sourceContext?: DependencySourceContext;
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
  sourceProjectOrId?: string | SiteProject
): ClipboardBlocksPayload | null {
  if (!blocks.length) return null;
  const sourceProject =
    typeof sourceProjectOrId === 'object' && sourceProjectOrId !== null ? sourceProjectOrId : undefined;
  const sourceProjectId =
    typeof sourceProjectOrId === 'string' ? sourceProjectOrId : sourceProject?.id;

  const sanitized = blocks.map((b) => {
    const copy = structuredClone(b);
    delete copy.locked;
    delete copy.lockedBy;
    return copy;
  });

  let sourceContext: DependencySourceContext | undefined;
  if (sourceProject) {
    const deps = collectBlockDependencies(sanitized, {
      projectId: sourceProject.id,
      componentDefinitions: sourceProject.componentDefinitions,
      styleClasses: sourceProject.styleClasses,
      designTokens: sourceProject.designTokens,
    });
    const defSet = new Set(deps.definitionIds);
    const clsSet = new Set(deps.classIds);
    const tokSet = new Set(deps.tokenIds);
    const defs: ComponentDefinition[] = (sourceProject.componentDefinitions || [])
      .filter((d) => defSet.has(d.id))
      .map((d) => structuredClone(d));
    const classes: StyleClassDefinition[] = (sourceProject.styleClasses || [])
      .filter((c) => clsSet.has(c.id))
      .map((c) => structuredClone(c));
    const tokens: DesignToken[] = (sourceProject.designTokens || [])
      .filter((t) => tokSet.has(t.id))
      .map((t) => structuredClone(t));
    if (defs.length || classes.length || tokens.length) {
      sourceContext = {
        projectId: sourceProject.id,
        componentDefinitions: defs,
        styleClasses: classes,
        designTokens: tokens,
      };
    }
  }

  const payload: ClipboardBlocksPayload = {
    kind: 'canvascraft-blocks',
    version: 2,
    sourceProjectId,
    blocks: sanitized,
    sourceContext,
    copiedAt: Date.now(),
  };
  memoryBlocksClipboard = payload;
  return payload;
}

export interface ClipboardPasteResolution {
  ok: boolean;
  reason?: string;
  blocks: EditorComponent[];
  nextProject?: SiteProject;
  transferredDefinitionsCount: number;
  detachedCount: number;
  missingDefinitionIds: string[];
  canDetach: boolean;
}

export function resolveClipboardBlocksPaste(
  existingIds: Set<string>,
  targetProject: SiteProject,
  opts?: { mode?: 'transfer' | 'detach' | 'reject' }
): ClipboardPasteResolution {
  if (!memoryBlocksClipboard || !memoryBlocksClipboard.blocks.length) {
    return {
      ok: false,
      reason: 'Clipboard is empty.',
      blocks: [],
      transferredDefinitionsCount: 0,
      detachedCount: 0,
      missingDefinitionIds: [],
      canDetach: false,
    };
  }

  const mode = opts?.mode ?? 'transfer';
  const parsedBlocks: EditorComponent[] = [];
  for (const raw of memoryBlocksClipboard.blocks) {
    const parsed = EditorComponentSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        reason: 'Clipboard contains invalid block data; paste rejected to protect document integrity.',
        blocks: [],
        transferredDefinitionsCount: 0,
        detachedCount: 0,
        missingDefinitionIds: [],
        canDetach: false,
      };
    }
    const clean = structuredClone(parsed.data);
    delete clean.locked;
    delete clean.lockedBy;
    parsedBlocks.push(clean);
  }

  const targetDeps = collectBlockDependencies(parsedBlocks, {
    projectId: targetProject.id,
    componentDefinitions: targetProject.componentDefinitions,
    styleClasses: targetProject.styleClasses,
    designTokens: targetProject.designTokens,
  });

  if (targetDeps.unresolvedDefinitionIds.length === 0) {
    const used = new Set(existingIds);
    const cloned = parsedBlocks.map((b) => cloneWithNewIds(b, 0, used));
    return {
      ok: true,
      blocks: cloned,
      nextProject: targetProject,
      transferredDefinitionsCount: 0,
      detachedCount: 0,
      missingDefinitionIds: [],
      canDetach: false,
    };
  }

  const srcCtx = memoryBlocksClipboard.sourceContext;
  const srcDefIds = new Set((srcCtx?.componentDefinitions || []).map((d) => d.id));
  const allResolvableFromClipboard = targetDeps.unresolvedDefinitionIds.every((id) => srcDefIds.has(id));

  if (!allResolvableFromClipboard || mode === 'reject') {
    return {
      ok: false,
      reason: `Cannot paste component instance(s): missing component definition(s) [${targetDeps.unresolvedDefinitionIds.join(', ')}] in target project.`,
      blocks: [],
      transferredDefinitionsCount: 0,
      detachedCount: 0,
      missingDefinitionIds: targetDeps.unresolvedDefinitionIds,
      canDetach: allResolvableFromClipboard,
    };
  }

  if (mode === 'detach' && srcCtx) {
    const syntheticSourceProject: SiteProject = {
      ...targetProject,
      componentDefinitions: [
        ...(targetProject.componentDefinitions || []),
        ...(srcCtx.componentDefinitions || []).filter(
          (d) => !(targetProject.componentDefinitions || []).some((td) => td.id === d.id)
        ),
      ],
    };
    const used = new Set(existingIds);
    const detachedOut: EditorComponent[] = [];
    let detachedCount = 0;

    const detachTree = (block: EditorComponent): EditorComponent[] => {
      if (block.type === 'ComponentInstance' && block.componentInstance?.definitionId) {
        const targetHas = (targetProject.componentDefinitions || []).some(
          (d) => d.id === block.componentInstance?.definitionId
        );
        if (!targetHas) {
          detachedCount += 1;
          return detachComponentInstanceToBlocks(syntheticSourceProject, block, used);
        }
      }
      const copy = cloneWithNewIds(block, 0, used);
      if (copy.children?.length) {
        copy.children = copy.children.flatMap((ch) => detachTree(ch));
      }
      return [copy];
    };

    for (const blk of parsedBlocks) {
      detachedOut.push(...detachTree(blk));
    }
    return {
      ok: true,
      blocks: detachedOut,
      nextProject: targetProject,
      transferredDefinitionsCount: 0,
      detachedCount,
      missingDefinitionIds: [],
      canDetach: true,
    };
  }

  const transfer = transferDependenciesToProject(parsedBlocks, srcCtx!, targetProject, {
    conflictStrategy: 'reuse_identical',
    existingBlockIds: existingIds,
    regenerateBlockIds: true,
  });

  if (!transfer.ok) {
    return {
      ok: false,
      reason: transfer.reason || 'Cross-project dependency transfer failed.',
      blocks: [],
      transferredDefinitionsCount: 0,
      detachedCount: 0,
      missingDefinitionIds: transfer.unresolvedDefinitionIds,
      canDetach: allResolvableFromClipboard,
    };
  }

  return {
    ok: true,
    blocks: transfer.blocks,
    nextProject: transfer.nextProject,
    transferredDefinitionsCount: transfer.addedDefinitions.length,
    detachedCount: 0,
    missingDefinitionIds: [],
    canDetach: true,
  };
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
