import type {
  ComponentStyle,
  EditorComponent,
  ResponsiveBreakpoint,
  SiteProject,
  StyleClassDefinition,
} from '@/lib/editor-types';
import type {
  InteractivePseudoState,
  StyleRecord,
} from '@/editor/styles/types/style-types';
import {
  BASE_BREAKPOINT_ID,
  DEFAULT_DESKTOP_VIEWPORT_WIDTH,
  MAX_BREAKPOINT_WIDTH,
  MAX_PROJECT_BREAKPOINTS,
  MIN_BREAKPOINT_WIDTH,
  VIEWPORT_HEIGHT_MAX,
  VIEWPORT_HEIGHT_MIN,
  type BreakpointReferenceSummary,
} from '@/editor/responsive/types/responsive-types';

export const DEFAULT_BREAKPOINTS: readonly ResponsiveBreakpoint[] = [
  {
    id: 'tablet',
    name: 'Tablet',
    maxWidth: 1024,
    previewWidth: 768,
    previewHeight: 1024,
    enabled: true,
  },
  {
    id: 'mobile',
    name: 'Mobile',
    maxWidth: 720,
    previewWidth: 390,
    previewHeight: 844,
    enabled: true,
  },
] as const;

export const RESERVED_BREAKPOINT_IDS = new Set([
  BASE_BREAKPOINT_ID,
  'base',
  'all',
  'default',
  'inherit',
  '__proto__',
  'constructor',
  'prototype',
]);

const BREAKPOINT_ID_RE = /^[a-z0-9][a-z0-9_-]{1,39}$/;

export function isBaseBreakpointId(breakpointId: string | null | undefined): boolean {
  return !breakpointId || breakpointId === BASE_BREAKPOINT_ID || breakpointId === 'base';
}

export function cloneDefaultBreakpoints(): ResponsiveBreakpoint[] {
  return DEFAULT_BREAKPOINTS.map((bp) => ({ ...bp }));
}

export function sortBreakpointsDescending(breakpoints: readonly ResponsiveBreakpoint[]): ResponsiveBreakpoint[] {
  return [...breakpoints].sort((a, b) => {
    if (b.maxWidth !== a.maxWidth) return b.maxWidth - a.maxWidth;
    return a.id.localeCompare(b.id);
  });
}

export function getProjectBreakpoints(project?: SiteProject | null): ResponsiveBreakpoint[] {
  const raw = project?.breakpoints;
  if (!Array.isArray(raw) || raw.length === 0) {
    return cloneDefaultBreakpoints();
  }
  const seenIds = new Set<string>();
  const seenWidths = new Set<number>();
  const clean: ResponsiveBreakpoint[] = [];
  for (const bp of raw) {
    if (!bp || typeof bp !== 'object') continue;
    if (typeof bp.id !== 'string' || RESERVED_BREAKPOINT_IDS.has(bp.id) || seenIds.has(bp.id)) continue;
    if (!BREAKPOINT_ID_RE.test(bp.id)) continue;
    const maxWidth = Math.round(Number(bp.maxWidth));
    if (!Number.isFinite(maxWidth) || maxWidth < MIN_BREAKPOINT_WIDTH || maxWidth > MAX_BREAKPOINT_WIDTH) {
      continue;
    }
    if (seenWidths.has(maxWidth)) continue;
    seenIds.add(bp.id);
    seenWidths.add(maxWidth);
    const previewWidthRaw = Math.round(Number(bp.previewWidth));
    const previewWidth = Number.isFinite(previewWidthRaw)
      ? Math.max(MIN_BREAKPOINT_WIDTH, Math.min(MAX_BREAKPOINT_WIDTH, previewWidthRaw))
      : Math.min(maxWidth, 768);
    const previewHeightRaw = bp.previewHeight !== undefined ? Math.round(Number(bp.previewHeight)) : undefined;
    const previewHeight =
      previewHeightRaw !== undefined && Number.isFinite(previewHeightRaw)
        ? Math.max(VIEWPORT_HEIGHT_MIN, Math.min(VIEWPORT_HEIGHT_MAX, previewHeightRaw))
        : undefined;
    clean.push({
      id: bp.id,
      name: String(bp.name || bp.id).trim().slice(0, 60) || bp.id,
      maxWidth,
      previewWidth,
      ...(previewHeight !== undefined ? { previewHeight } : {}),
      enabled: bp.enabled !== false,
    });
  }
  return clean.length > 0 ? sortBreakpointsDescending(clean) : cloneDefaultBreakpoints();
}

export function getBreakpointById(
  breakpoints: readonly ResponsiveBreakpoint[],
  breakpointId: string | null | undefined
): ResponsiveBreakpoint | null {
  if (!breakpointId || isBaseBreakpointId(breakpointId)) return null;
  return breakpoints.find((bp) => bp.id === breakpointId) ?? null;
}

export function getBreakpointLabel(
  breakpoints: readonly ResponsiveBreakpoint[],
  breakpointId: string | null | undefined
): string {
  if (isBaseBreakpointId(breakpointId)) return 'Desktop (Base)';
  const match = getBreakpointById(breakpoints, breakpointId);
  return match ? match.name : String(breakpointId);
}

export interface BreakpointValidationResult {
  ok: boolean;
  error?: string;
  normalized?: ResponsiveBreakpoint;
}

export function generateBreakpointId(name: string, existing: readonly ResponsiveBreakpoint[]): string {
  const used = new Set(existing.map((bp) => bp.id));
  const slug = String(name || 'bp')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const base = slug && !RESERVED_BREAKPOINT_IDS.has(slug) && slug.length >= 2 ? `bp-${slug}` : 'bp-custom';
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}-${n}`) && n < 1000) n += 1;
  return `${base}-${n}`;
}

export function validateBreakpointInput(
  input: {
    id?: string;
    name: string;
    maxWidth: number;
    previewWidth?: number;
    previewHeight?: number;
    enabled?: boolean;
  },
  existing: readonly ResponsiveBreakpoint[],
  editingId?: string
): BreakpointValidationResult {
  const cleanName = String(input.name ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!cleanName || cleanName.length > 60) {
    return { ok: false, error: 'Breakpoint name must be between 1 and 60 characters.' };
  }

  const maxWidth = Math.round(Number(input.maxWidth));
  if (!Number.isFinite(maxWidth) || maxWidth < MIN_BREAKPOINT_WIDTH || maxWidth > MAX_BREAKPOINT_WIDTH) {
    return {
      ok: false,
      error: `Max-width threshold must be between ${MIN_BREAKPOINT_WIDTH}px and ${MAX_BREAKPOINT_WIDTH}px.`,
    };
  }

  const candidateId = editingId ?? (input.id ? String(input.id).trim() : generateBreakpointId(cleanName, existing));
  if (RESERVED_BREAKPOINT_IDS.has(candidateId.toLowerCase())) {
    return { ok: false, error: `"${candidateId}" is a reserved breakpoint identifier.` };
  }
  if (!BREAKPOINT_ID_RE.test(candidateId)) {
    return {
      ok: false,
      error: 'Breakpoint ID must be 2-40 lowercase alphanumeric, hyphen, or underscore characters.',
    };
  }

  if (!editingId && existing.some((bp) => bp.id === candidateId)) {
    return { ok: false, error: `A breakpoint with ID "${candidateId}" already exists.` };
  }

  if (!editingId && existing.length >= MAX_PROJECT_BREAKPOINTS) {
    return { ok: false, error: `Maximum of ${MAX_PROJECT_BREAKPOINTS} custom breakpoints reached.` };
  }

  const duplicateThreshold = existing.find((bp) => bp.maxWidth === maxWidth && bp.id !== editingId);
  if (duplicateThreshold) {
    return {
      ok: false,
      error: `Threshold ${maxWidth}px is already used by "${duplicateThreshold.name}". Duplicate thresholds create ambiguous cascade order.`,
    };
  }

  const rawPreviewW = input.previewWidth !== undefined ? Math.round(Number(input.previewWidth)) : maxWidth;
  if (!Number.isFinite(rawPreviewW) || rawPreviewW < MIN_BREAKPOINT_WIDTH || rawPreviewW > MAX_BREAKPOINT_WIDTH) {
    return {
      ok: false,
      error: `Preview width must be between ${MIN_BREAKPOINT_WIDTH}px and ${MAX_BREAKPOINT_WIDTH}px.`,
    };
  }

  let previewHeight: number | undefined;
  if (input.previewHeight !== undefined && String(input.previewHeight).trim() !== '') {
    const rawH = Math.round(Number(input.previewHeight));
    if (!Number.isFinite(rawH) || rawH < VIEWPORT_HEIGHT_MIN || rawH > VIEWPORT_HEIGHT_MAX) {
      return {
        ok: false,
        error: `Preview height must be between ${VIEWPORT_HEIGHT_MIN}px and ${VIEWPORT_HEIGHT_MAX}px.`,
      };
    }
    previewHeight = rawH;
  }

  return {
    ok: true,
    normalized: {
      id: candidateId,
      name: cleanName,
      maxWidth,
      previewWidth: rawPreviewW,
      ...(previewHeight !== undefined ? { previewHeight } : {}),
      enabled: input.enabled !== false,
    },
  };
}

/**
 * Given a logical CSS viewport width, detects the most specific matching enabled
 * max-width breakpoint. Returns Desktop Base when no breakpoint matches.
 */
export function resolveActiveBreakpointForWidth(
  breakpoints: readonly ResponsiveBreakpoint[],
  viewportWidth: number
): { id: string; breakpoint: ResponsiveBreakpoint | null; isBase: boolean } {
  const safeWidth = Number.isFinite(viewportWidth) ? viewportWidth : DEFAULT_DESKTOP_VIEWPORT_WIDTH;
  const sorted = sortBreakpointsDescending(breakpoints).filter((bp) => bp.enabled !== false);
  let matched: ResponsiveBreakpoint | null = null;
  for (const bp of sorted) {
    if (safeWidth <= bp.maxWidth) {
      matched = bp;
    }
  }
  if (!matched) {
    return { id: BASE_BREAKPOINT_ID, breakpoint: null, isBase: true };
  }
  return { id: matched.id, breakpoint: matched, isBase: false };
}

/**
 * Ordered list of enabled custom breakpoint IDs that cascade down to `targetBreakpointId`
 * (from largest maxWidth down to smallest matching maxWidth).
 * Returns `[]` for Desktop Base.
 */
export function getBreakpointCascadeChain(
  breakpoints: readonly ResponsiveBreakpoint[],
  targetBreakpointId: string
): string[] {
  if (isBaseBreakpointId(targetBreakpointId)) return [];
  const sorted = sortBreakpointsDescending(breakpoints).filter((bp) => bp.enabled !== false);
  const targetIdx = sorted.findIndex((bp) => bp.id === targetBreakpointId);
  if (targetIdx === -1) return [];
  return sorted.slice(0, targetIdx + 1).map((bp) => bp.id);
}

/**
 * Computes a viewport width guaranteed to activate `breakpointId` (even when smaller
 * custom breakpoints exist below it).
 */
export function getRecommendedViewportWidthForBreakpoint(
  breakpoints: readonly ResponsiveBreakpoint[],
  breakpointId: string
): number {
  const sorted = sortBreakpointsDescending(breakpoints).filter((bp) => bp.enabled !== false);
  if (isBaseBreakpointId(breakpointId)) {
    const largest = sorted[0]?.maxWidth ?? 1024;
    return Math.min(MAX_BREAKPOINT_WIDTH, Math.max(DEFAULT_DESKTOP_VIEWPORT_WIDTH, largest + 160));
  }
  const idx = sorted.findIndex((bp) => bp.id === breakpointId);
  if (idx === -1) return DEFAULT_DESKTOP_VIEWPORT_WIDTH;
  const bp = sorted[idx];
  const nextSmaller = sorted[idx + 1];
  const minSafe = nextSmaller ? nextSmaller.maxWidth + 1 : MIN_BREAKPOINT_WIDTH;
  const maxSafe = bp.maxWidth;
  if (bp.previewWidth >= minSafe && bp.previewWidth <= maxSafe) {
    return bp.previewWidth;
  }
  if (minSafe <= maxSafe) {
    return Math.round((minSafe + maxSafe) / 2);
  }
  return bp.maxWidth;
}

export function getBreakpointWidthRangeLabel(
  breakpoints: readonly ResponsiveBreakpoint[],
  breakpointId: string
): string {
  const sorted = sortBreakpointsDescending(breakpoints).filter((bp) => bp.enabled !== false);
  if (isBaseBreakpointId(breakpointId)) {
    const largest = sorted[0];
    return largest ? `>= ${largest.maxWidth + 1}px (All widths base)` : 'All widths (Base)';
  }
  const idx = sorted.findIndex((bp) => bp.id === breakpointId);
  if (idx === -1) return 'Disabled / Inactive';
  const bp = sorted[idx];
  const nextSmaller = sorted[idx + 1];
  if (nextSmaller) {
    return `${nextSmaller.maxWidth + 1}px - ${bp.maxWidth}px (<= ${bp.maxWidth}px)`;
  }
  return `<= ${bp.maxWidth}px`;
}

export function countBreakpointReferences(
  project: SiteProject,
  breakpointId: string
): BreakpointReferenceSummary {
  let blockStyleCount = 0;
  let classStyleCount = 0;
  let blockStateCount = 0;
  let classStateCount = 0;
  let visibilityCount = 0;
  let tokenCount = 0;
  let mediaCount = 0;
  let animationCount = 0;

  const hasKeys = (obj: Record<string, unknown> | undefined): boolean =>
    Boolean(obj && Object.values(obj).some((v) => v !== undefined && v !== null && v !== ''));

  const walkBlocks = (blocks: EditorComponent[]) => {
    for (const b of blocks) {
      if (hasKeys(b.responsive?.[breakpointId] as Record<string, unknown> | undefined)) {
        blockStyleCount += 1;
      }
      const stateBucket =
        b.stateStyles?.responsive?.[breakpointId] ??
        (breakpointId === 'tablet'
          ? b.stateStyles?.tablet
          : breakpointId === 'mobile'
            ? b.stateStyles?.mobile
            : undefined);
      if (stateBucket && Object.values(stateBucket).some((rec) => hasKeys(rec as Record<string, unknown>))) {
        blockStateCount += 1;
      }
      const vis = b.responsiveVisibility?.[breakpointId];
      const legacyVis =
        (breakpointId === 'tablet' && b.hiddenOnTablet) ||
        (breakpointId === 'mobile' && b.hiddenOnMobile);
      if ((vis && vis !== 'inherit') || legacyVis) {
        visibilityCount += 1;
      }
      if (b.responsiveMedia?.[breakpointId]?.src || b.responsiveMedia?.[breakpointId]?.srcset) {
        mediaCount += 1;
      }
      if (b.responsiveAnimation?.[breakpointId]) {
        animationCount += 1;
      }
      if (b.componentInstance?.nodeOverrides) {
        for (const ov of Object.values(b.componentInstance.nodeOverrides)) {
          if (hasKeys(ov?.responsive?.[breakpointId] as Record<string, unknown> | undefined)) {
            blockStyleCount += 1;
          }
          if (ov?.responsiveVisibility?.[breakpointId] && ov.responsiveVisibility[breakpointId] !== 'inherit') {
            visibilityCount += 1;
          }
        }
      }
      if (b.componentInstance?.slotContent) {
        for (const slotBlocks of Object.values(b.componentInstance.slotContent)) {
          if (Array.isArray(slotBlocks)) walkBlocks(slotBlocks);
        }
      }
      if (b.children?.length) walkBlocks(b.children);
    }
  };

  for (const page of project.pages) {
    walkBlocks(page.blocks);
    if (page.abTest?.blocksB?.length) walkBlocks(page.abTest.blocksB);
  }
  for (const def of project.componentDefinitions || []) {
    walkBlocks(def.rootTree || []);
    for (const variant of def.variants || []) {
      for (const ov of Object.values(variant.nodeOverrides || {})) {
        if (hasKeys(ov?.responsive?.[breakpointId] as Record<string, unknown> | undefined)) {
          blockStyleCount += 1;
        }
      }
    }
  }
  for (const sec of project.reusableSections || []) {
    walkBlocks(sec.blocks || []);
  }

  for (const cls of project.styleClasses || []) {
    if (hasKeys(cls.responsive?.[breakpointId] as Record<string, unknown> | undefined)) {
      classStyleCount += 1;
    }
    const clsStates = cls.responsiveStates?.[breakpointId];
    if (clsStates && Object.values(clsStates).some((rec) => hasKeys(rec as Record<string, unknown>))) {
      classStateCount += 1;
    }
  }

  for (const tok of project.designTokens || []) {
    if (tok.responsiveValues?.[breakpointId]) {
      tokenCount += 1;
    }
  }

  const totalReferences =
    blockStyleCount +
    classStyleCount +
    blockStateCount +
    classStateCount +
    visibilityCount +
    tokenCount +
    mediaCount +
    animationCount;

  return {
    breakpointId,
    blockStyleCount,
    classStyleCount,
    blockStateCount,
    classStateCount,
    visibilityCount,
    tokenCount,
    mediaCount,
    animationCount,
    totalReferences,
  };
}

function mergeStyleBucket(
  target: StyleRecord | undefined,
  source: StyleRecord | undefined,
  overwrite: boolean
): StyleRecord {
  const base = { ...(target || {}) };
  if (!source) return base;
  for (const [k, v] of Object.entries(source)) {
    if (v === undefined || v === null || v === '') continue;
    if (overwrite || base[k] === undefined || base[k] === '') {
      base[k] = v;
    }
  }
  return base;
}

export function deleteBreakpointFromProject(
  project: SiteProject,
  breakpointId: string,
  options: {
    mode: 'remove' | 'transfer';
    targetBreakpointId?: string;
    conflictPolicy?: 'keep-target' | 'overwrite-target';
  }
): { ok: boolean; project: SiteProject; reason?: string } {
  if (isBaseBreakpointId(breakpointId)) {
    return { ok: false, project, reason: 'Desktop Base cannot be deleted.' };
  }

  const currentBps = getProjectBreakpoints(project);
  if (!currentBps.some((bp) => bp.id === breakpointId)) {
    return { ok: false, project, reason: `Breakpoint "${breakpointId}" does not exist.` };
  }

  const targetId = options.mode === 'transfer' ? (options.targetBreakpointId || BASE_BREAKPOINT_ID) : null;
  if (targetId && targetId === breakpointId) {
    return { ok: false, project, reason: 'Cannot transfer overrides to the breakpoint being deleted.' };
  }
  if (
    targetId &&
    !isBaseBreakpointId(targetId) &&
    !currentBps.some((bp) => bp.id === targetId)
  ) {
    return { ok: false, project, reason: `Transfer target "${targetId}" does not exist.` };
  }

  const overwrite = options.conflictPolicy === 'overwrite-target';
  const targetIsBase = targetId ? isBaseBreakpointId(targetId) : false;

  const transformBlock = (block: EditorComponent): EditorComponent => {
    const nextChildren = block.children?.length ? block.children.map(transformBlock) : block.children;
    const srcStyles = block.responsive?.[breakpointId] as StyleRecord | undefined;

    let nextStyles = block.styles;
    const nextResponsive: Record<string, ComponentStyle | undefined> = { ...(block.responsive || {}) };
    delete nextResponsive[breakpointId];

    if (targetId && srcStyles) {
      if (targetIsBase) {
        nextStyles = mergeStyleBucket(nextStyles as StyleRecord, srcStyles, overwrite) as EditorComponent['styles'];
      } else {
        nextResponsive[targetId] = mergeStyleBucket(
          nextResponsive[targetId] as StyleRecord | undefined,
          srcStyles,
          overwrite
        ) as ComponentStyle;
      }
    }

    // States
    let nextStateStyles = block.stateStyles ? { ...block.stateStyles } : undefined;
    if (nextStateStyles) {
      const srcStates =
        nextStateStyles.responsive?.[breakpointId] ??
        (breakpointId === 'tablet'
          ? nextStateStyles.tablet
          : breakpointId === 'mobile'
            ? nextStateStyles.mobile
            : undefined);

      if (nextStateStyles.responsive) {
        const nextRespStates = { ...nextStateStyles.responsive };
        delete nextRespStates[breakpointId];
        nextStateStyles.responsive = nextRespStates;
      }
      if (breakpointId === 'tablet') delete nextStateStyles.tablet;
      if (breakpointId === 'mobile') delete nextStateStyles.mobile;

      if (targetId && srcStates) {
        const statesList: InteractivePseudoState[] = ['hover', 'focus', 'focus-visible', 'active', 'disabled'];
        for (const st of statesList) {
          const stSrc = srcStates[st];
          if (!stSrc) continue;
          if (targetIsBase) {
            nextStateStyles[st] = mergeStyleBucket(nextStateStyles[st], stSrc, overwrite);
          } else {
            const respMap = { ...(nextStateStyles.responsive || {}) };
            const tgtBucket = { ...(respMap[targetId] || {}) };
            tgtBucket[st] = mergeStyleBucket(tgtBucket[st], stSrc, overwrite);
            respMap[targetId] = tgtBucket;
            nextStateStyles.responsive = respMap;
          }
        }
      }
    }

    // Visibility
    let nextVisibility = block.responsiveVisibility ? { ...block.responsiveVisibility } : undefined;
    const srcVis = nextVisibility?.[breakpointId];
    if (nextVisibility) {
      delete nextVisibility[breakpointId];
    }
    if (targetId && srcVis && srcVis !== 'inherit') {
      nextVisibility = nextVisibility || {};
      if (overwrite || !nextVisibility[targetId] || nextVisibility[targetId] === 'inherit') {
        nextVisibility[targetId] = srcVis;
      }
    }

    const nextMedia = block.responsiveMedia ? { ...block.responsiveMedia } : undefined;
    if (nextMedia) delete nextMedia[breakpointId];

    const nextAnim = block.responsiveAnimation ? { ...block.responsiveAnimation } : undefined;
    if (nextAnim) delete nextAnim[breakpointId];

    const nextBlock: EditorComponent = {
      ...block,
      styles: nextStyles,
      responsive: Object.keys(nextResponsive).length > 0 ? nextResponsive : undefined,
      stateStyles: nextStateStyles,
      responsiveVisibility: nextVisibility && Object.keys(nextVisibility).length > 0 ? nextVisibility : undefined,
      responsiveMedia: nextMedia && Object.keys(nextMedia).length > 0 ? nextMedia : undefined,
      responsiveAnimation: nextAnim && Object.keys(nextAnim).length > 0 ? nextAnim : undefined,
      children: nextChildren,
    };

    if (breakpointId === 'tablet') delete nextBlock.hiddenOnTablet;
    if (breakpointId === 'mobile') delete nextBlock.hiddenOnMobile;
    if (targetId === 'desktop' && nextVisibility?.desktop === 'hidden') {
      nextBlock.hiddenOnDesktop = true;
    } else if (targetId === 'tablet' && nextVisibility?.tablet === 'hidden') {
      nextBlock.hiddenOnTablet = true;
    } else if (targetId === 'mobile' && nextVisibility?.mobile === 'hidden') {
      nextBlock.hiddenOnMobile = true;
    }

    if (nextBlock.componentInstance) {
      const nextCi = { ...nextBlock.componentInstance };
      if (nextCi.nodeOverrides) {
        const mappedOv: typeof nextCi.nodeOverrides = {};
        for (const [nid, ov] of Object.entries(nextCi.nodeOverrides)) {
          if (!ov) continue;
          const nextOv = { ...ov };
          if (nextOv.responsive) {
            const ovResp = { ...nextOv.responsive };
            const srcOvStyles = ovResp[breakpointId] as StyleRecord | undefined;
            delete ovResp[breakpointId];
            if (targetId && srcOvStyles) {
              if (targetIsBase) {
                nextOv.styles = mergeStyleBucket(nextOv.styles as StyleRecord, srcOvStyles, overwrite) as ComponentStyle;
              } else {
                ovResp[targetId] = mergeStyleBucket(ovResp[targetId] as StyleRecord, srcOvStyles, overwrite) as ComponentStyle;
              }
            }
            nextOv.responsive = Object.keys(ovResp).length ? ovResp : undefined;
          }
          mappedOv[nid] = nextOv;
        }
        nextCi.nodeOverrides = mappedOv;
      }
      if (nextCi.slotContent) {
        nextCi.slotContent = Object.fromEntries(
          Object.entries(nextCi.slotContent).map(([sid, sBlocks]) => [
            sid,
            Array.isArray(sBlocks) ? sBlocks.map(transformBlock) : sBlocks,
          ])
        );
      }
      nextBlock.componentInstance = nextCi;
    }

    return nextBlock;
  };

  const transformClass = (cls: StyleClassDefinition): StyleClassDefinition => {
    const srcResp = cls.responsive?.[breakpointId];
    const nextResp: Record<string, StyleRecord | undefined> = { ...(cls.responsive || {}) };
    delete nextResp[breakpointId];

    let nextBase = cls.styles;
    if (targetId && srcResp) {
      if (targetIsBase) {
        nextBase = mergeStyleBucket(nextBase, srcResp, overwrite);
      } else {
        nextResp[targetId] = mergeStyleBucket(nextResp[targetId], srcResp, overwrite);
      }
    }

    const srcStates = cls.responsiveStates?.[breakpointId];
    const nextRespStates: Record<string, Partial<Record<InteractivePseudoState, StyleRecord>> | undefined> = {
      ...(cls.responsiveStates || {}),
    };
    delete nextRespStates[breakpointId];
    let nextBaseStates = cls.states ? { ...cls.states } : undefined;

    if (targetId && srcStates) {
      const statesList: InteractivePseudoState[] = ['hover', 'focus', 'focus-visible', 'active', 'disabled'];
      for (const st of statesList) {
        const stSrc = srcStates[st];
        if (!stSrc) continue;
        if (targetIsBase) {
          nextBaseStates = nextBaseStates || {};
          nextBaseStates[st] = mergeStyleBucket(nextBaseStates[st], stSrc, overwrite);
        } else {
          const tgtBucket = { ...(nextRespStates[targetId] || {}) };
          tgtBucket[st] = mergeStyleBucket(tgtBucket[st], stSrc, overwrite);
          nextRespStates[targetId] = tgtBucket;
        }
      }
    }

    return {
      ...cls,
      styles: nextBase,
      responsive: Object.keys(nextResp).length > 0 ? nextResp : undefined,
      states: nextBaseStates,
      responsiveStates: Object.keys(nextRespStates).length > 0 ? nextRespStates : undefined,
      updatedAt: Date.now(),
    };
  };

  const nextBreakpoints = currentBps.filter((bp) => bp.id !== breakpointId);

  return {
    ok: true,
    project: {
      ...project,
      breakpoints: nextBreakpoints,
      styleClasses: (project.styleClasses || []).map(transformClass),
      designTokens: (project.designTokens || []).map((tok) => {
        if (!tok.responsiveValues) return tok;
        const nextVals = { ...tok.responsiveValues };
        const srcVal = nextVals[breakpointId];
        delete nextVals[breakpointId];
        let baseVal = tok.value;
        if (targetId && srcVal) {
          if (targetIsBase) {
            if (overwrite || !baseVal) baseVal = srcVal;
          } else if (overwrite || !nextVals[targetId]) {
            nextVals[targetId] = srcVal;
          }
        }
        return {
          ...tok,
          value: baseVal,
          responsiveValues: Object.keys(nextVals).length > 0 ? nextVals : undefined,
        };
      }),
      pages: project.pages.map((p) => ({
        ...p,
        blocks: p.blocks.map(transformBlock),
        abTest: p.abTest
          ? { ...p.abTest, blocksB: p.abTest.blocksB.map(transformBlock) }
          : p.abTest,
      })),
      componentDefinitions: project.componentDefinitions?.map((def) => ({
        ...def,
        rootTree: def.rootTree.map(transformBlock),
      })),
      reusableSections: project.reusableSections?.map((sec) => ({
        ...sec,
        blocks: sec.blocks.map(transformBlock),
      })),
    },
  };
}
