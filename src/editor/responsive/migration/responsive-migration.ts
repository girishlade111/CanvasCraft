import type {
  EditorComponent,
  ResponsiveBreakpoint,
  ResponsiveVisibilityState,
  SitePage,
  SiteProject,
  StyleClassDefinition,
} from '@/lib/editor-types';
import type {
  BlockStateStyles,
  InteractivePseudoState,
  StyleRecord,
} from '@/editor/styles/types/style-types';
import {
  cloneDefaultBreakpoints,
  getProjectBreakpoints,
} from '@/editor/responsive/breakpoints/breakpoint-engine';

const INTERACTIVE_STATES: InteractivePseudoState[] = [
  'hover',
  'focus',
  'focus-visible',
  'active',
  'disabled',
];

function cleanStyleBucket(raw: unknown): StyleRecord | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: StyleRecord = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    if (v !== undefined && v !== null && v !== '') {
      out[k] = v as string | number;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function migrateBlockStateStyles(raw: BlockStateStyles | undefined): BlockStateStyles | undefined {
  if (!raw || typeof raw !== 'object') return raw;
  const nextResponsive: Record<string, Partial<Record<InteractivePseudoState, StyleRecord>> | undefined> = {
    ...(raw.responsive || {}),
  };

  const absorbLegacyDevice = (dev: 'tablet' | 'mobile') => {
    const legacy = raw[dev];
    if (!legacy || typeof legacy !== 'object') return;
    const bucket: Partial<Record<InteractivePseudoState, StyleRecord>> = { ...(nextResponsive[dev] || {}) };
    for (const st of INTERACTIVE_STATES) {
      const cleaned = cleanStyleBucket(legacy[st]);
      if (cleaned) {
        bucket[st] = { ...cleaned, ...(bucket[st] || {}) };
      }
    }
    if (Object.keys(bucket).length > 0) {
      nextResponsive[dev] = bucket;
    }
  };

  absorbLegacyDevice('tablet');
  absorbLegacyDevice('mobile');

  const out: BlockStateStyles = { ...raw };
  if (Object.keys(nextResponsive).length > 0) {
    out.responsive = nextResponsive;
  }
  return out;
}

function migrateBlockResponsiveData(
  block: EditorComponent,
  validBreakpointIds: Set<string>
): EditorComponent {
  const nextChildren = block.children?.length
    ? block.children.map((c) => migrateBlockResponsiveData(c, validBreakpointIds))
    : block.children;

  // Migrate legacy visibility flags into canonical responsiveVisibility without deleting legacy flags
  const nextVis: Record<string, ResponsiveVisibilityState | undefined> = {
    ...(block.responsiveVisibility || {}),
  };
  if (block.hiddenOnDesktop && !nextVis.desktop) {
    nextVis.desktop = 'hidden';
  }
  if (block.hiddenOnTablet && !nextVis.tablet) {
    nextVis.tablet = 'hidden';
  } else if (block.hiddenOnDesktop && block.hiddenOnTablet === false && !nextVis.tablet) {
    nextVis.tablet = 'visible';
  }
  if (block.hiddenOnMobile && !nextVis.mobile) {
    nextVis.mobile = 'hidden';
  } else if ((block.hiddenOnDesktop || block.hiddenOnTablet) && block.hiddenOnMobile === false && !nextVis.mobile) {
    nextVis.mobile = 'visible';
  }

  // Keep valid breakpoint responsive entries without silently dropping legacy tablet/mobile
  const nextResponsive: Record<string, StyleRecord | undefined> = {};
  if (block.responsive && typeof block.responsive === 'object') {
    for (const [bpId, styles] of Object.entries(block.responsive)) {
      if (bpId === '__proto__' || bpId === 'constructor' || bpId === 'prototype') continue;
      if (!validBreakpointIds.has(bpId) && bpId !== 'tablet' && bpId !== 'mobile') continue;
      const cleaned = cleanStyleBucket(styles);
      if (cleaned) nextResponsive[bpId] = cleaned;
    }
  }

  const nextStateStyles = migrateBlockStateStyles(block.stateStyles);

  // Clean responsiveVisibility to known breakpoint IDs + 'desktop'
  const cleanVis: Record<string, ResponsiveVisibilityState | undefined> = {};
  for (const [bpId, state] of Object.entries(nextVis)) {
    if (bpId !== 'desktop' && !validBreakpointIds.has(bpId) && bpId !== 'tablet' && bpId !== 'mobile') {
      continue;
    }
    if (state === 'visible' || state === 'hidden' || state === 'inherit') {
      cleanVis[bpId] = state;
    }
  }

  const nextComponentInstance = block.componentInstance?.slotContent
    ? {
        ...block.componentInstance,
        slotContent: Object.fromEntries(
          Object.entries(block.componentInstance.slotContent).map(([sid, sBlocks]) => [
            sid,
            Array.isArray(sBlocks)
              ? sBlocks.map((sb) => migrateBlockResponsiveData(sb, validBreakpointIds))
              : sBlocks,
          ])
        ),
      }
    : block.componentInstance;

  return {
    ...block,
    responsive: Object.keys(nextResponsive).length > 0 ? nextResponsive : block.responsive ? {} : undefined,
    ...(nextStateStyles ? { stateStyles: nextStateStyles } : {}),
    ...(Object.keys(cleanVis).length > 0 ? { responsiveVisibility: cleanVis } : {}),
    ...(nextComponentInstance ? { componentInstance: nextComponentInstance } : {}),
    children: nextChildren,
  };
}

function migrateStyleClass(
  cls: StyleClassDefinition,
  validBreakpointIds: Set<string>
): StyleClassDefinition {
  const nextResp: Record<string, StyleRecord | undefined> = {};
  if (cls.responsive && typeof cls.responsive === 'object') {
    for (const [bpId, styles] of Object.entries(cls.responsive)) {
      if (bpId === '__proto__' || bpId === 'constructor' || bpId === 'prototype') continue;
      if (!validBreakpointIds.has(bpId) && bpId !== 'tablet' && bpId !== 'mobile') continue;
      const cleaned = cleanStyleBucket(styles);
      if (cleaned) nextResp[bpId] = cleaned;
    }
  }

  const nextRespStates: Record<string, Partial<Record<InteractivePseudoState, StyleRecord>> | undefined> = {};
  if (cls.responsiveStates && typeof cls.responsiveStates === 'object') {
    for (const [bpId, states] of Object.entries(cls.responsiveStates)) {
      if (!validBreakpointIds.has(bpId) && bpId !== 'tablet' && bpId !== 'mobile') continue;
      if (!states || typeof states !== 'object') continue;
      const bucket: Partial<Record<InteractivePseudoState, StyleRecord>> = {};
      for (const st of INTERACTIVE_STATES) {
        const cleaned = cleanStyleBucket(states[st]);
        if (cleaned) bucket[st] = cleaned;
      }
      if (Object.keys(bucket).length > 0) nextRespStates[bpId] = bucket;
    }
  }

  return {
    ...cls,
    ...(Object.keys(nextResp).length > 0 ? { responsive: nextResp } : {}),
    ...(Object.keys(nextRespStates).length > 0 ? { responsiveStates: nextRespStates } : {}),
  };
}

/**
 * Deterministic, idempotent, non-destructive migration of v1/v2 responsive structures
 * (blocks, classes, states, visibility, and default breakpoints) into the canonical
 * Phase 04 breakpoint model. Does not mutate input objects.
 */
export function migrateResponsiveProjectData(project: SiteProject): SiteProject {
  const breakpoints: ResponsiveBreakpoint[] =
    Array.isArray(project.breakpoints) && project.breakpoints.length > 0
      ? getProjectBreakpoints(project)
      : cloneDefaultBreakpoints();

  const validBpIds = new Set(breakpoints.map((bp) => bp.id));

  const migratePage = (page: SitePage): SitePage => ({
    ...page,
    blocks: (page.blocks || []).map((b) => migrateBlockResponsiveData(b, validBpIds)),
    abTest: page.abTest
      ? {
          ...page.abTest,
          blocksB: (page.abTest.blocksB || []).map((b) => migrateBlockResponsiveData(b, validBpIds)),
        }
      : page.abTest,
  });

  const nextGlobals = project.globals
    ? {
        ...project.globals,
        headerBlock: project.globals.headerBlock
          ? migrateBlockResponsiveData(project.globals.headerBlock, validBpIds)
          : project.globals.headerBlock,
        footerBlock: project.globals.footerBlock
          ? migrateBlockResponsiveData(project.globals.footerBlock, validBpIds)
          : project.globals.footerBlock,
      }
    : project.globals;

  return {
    ...project,
    breakpoints,
    styleClasses: (project.styleClasses || []).map((cls) => migrateStyleClass(cls, validBpIds)),
    pages: (project.pages || []).map(migratePage),
    componentDefinitions: project.componentDefinitions?.map((def) => ({
      ...def,
      rootTree: (def.rootTree || []).map((b) => migrateBlockResponsiveData(b, validBpIds)),
    })),
    reusableSections: project.reusableSections?.map((sec) => ({
      ...sec,
      blocks: (sec.blocks || []).map((b) => migrateBlockResponsiveData(b, validBpIds)),
    })),
    globals: nextGlobals,
  };
}
