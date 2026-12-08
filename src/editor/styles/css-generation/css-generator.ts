import type { CSSProperties } from 'react';
import type { EditorComponent, ResponsiveBreakpoint, SiteProject, SiteTheme } from '@/lib/editor-types';
import { safeCssId, sanitizeCssColor, sanitizeCssValue } from '@/lib/sanitize';
import { isSupportedStyleProperty } from '@/editor/styles/registry/css-property-registry';
import { validateStylePropertyValue } from '@/editor/styles/validation/style-validator';
import {
  generateBreakpointTokenOverrideCssDeclarations,
  generateTokensCssDeclarations,
} from '@/editor/styles/tokens/token-resolver';
import { makeStyleClassCssName } from '@/editor/styles/classes/style-class-engine';
import { generateAnimationCssForBlock } from '@/editor/styles/animation/animation-presets';
import {
  getBreakpointCascadeChain,
  getProjectBreakpoints,
  sortBreakpointsDescending,
} from '@/editor/responsive/breakpoints/breakpoint-engine';
import type {
  InteractivePseudoState,
  StyleClassDefinition,
  StyleRecord,
} from '@/editor/styles/types/style-types';

const SHORTHAND_ORDER: Record<string, number> = {
  margin: 1,
  padding: 1,
  border: 1,
  borderWidth: 2,
  borderStyle: 2,
  borderColor: 2,
  borderRadius: 1,
  background: 1,
  backgroundColor: 2,
  backgroundImage: 2,
  gap: 1,
  overflow: 1,
  outline: 1,
};

const INTERACTIVE_STATES: InteractivePseudoState[] = [
  'hover',
  'focus',
  'focus-visible',
  'active',
  'disabled',
];

export const INLINE_FALLBACK_MAX_ZINDEX = 20;

export const LAYOUT_TARGET_PROPS = new Set([
  'display',
  'flexDirection',
  'flexWrap',
  'justifyContent',
  'alignItems',
  'alignContent',
  'justifyItems',
  'gap',
  'rowGap',
  'columnGap',
  'gridTemplateColumns',
  'gridTemplateRows',
  'gridAutoColumns',
  'gridAutoRows',
  'gridAutoFlow',
]);

export const TYPOGRAPHY_TARGET_PROPS = new Set([
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'lineHeight',
  'letterSpacing',
  'wordSpacing',
  'textAlign',
  'textTransform',
  'textDecorationLine',
  'textDecorationStyle',
  'textDecorationColor',
  'whiteSpace',
  'overflowWrap',
  'wordBreak',
  'textOverflow',
  'textIndent',
  'textShadow',
  'color',
]);

export const BUTTON_TARGET_PROPS = new Set([
  'background', 'backgroundColor', 'backgroundImage', 'backgroundSize', 'backgroundPosition',
  'backgroundRepeat', 'color', 'border', 'borderWidth', 'borderStyle', 'borderColor',
  'borderTopWidth', 'borderTopStyle', 'borderTopColor', 'borderRightWidth', 'borderRightStyle',
  'borderRightColor', 'borderBottomWidth', 'borderBottomStyle', 'borderBottomColor',
  'borderLeftWidth', 'borderLeftStyle', 'borderLeftColor', 'borderRadius',
  'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius',
  'boxShadow', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing',
  'textTransform', 'textDecorationLine', 'padding', 'paddingTop', 'paddingRight', 'paddingBottom',
  'paddingLeft', 'opacity', 'transform', 'transition', 'filter', 'cursor',
]);

export function sanitizeAndSortDeclarations(
  styles: StyleRecord | undefined,
  opts?: {
    inlineFallback?: boolean;
    excludeKeys?: Set<string>;
  }
): Array<[string, string]> {
  if (!styles) return [];
  const entries = Object.entries(styles)
    .filter(([k, v]) => {
      if (v === undefined || v === null || v === '') return false;
      if (opts?.excludeKeys?.has(k)) return false;
      return isSupportedStyleProperty(k);
    })
    .sort(([a], [b]) => (SHORTHAND_ORDER[a] ?? 5) - (SHORTHAND_ORDER[b] ?? 5));

  const out: Array<[string, string]> = [];
  for (const [key, rawVal] of entries) {
    const validated = validateStylePropertyValue(key, rawVal);
    if (!validated.ok || validated.value === undefined || validated.value === '') continue;
    let finalVal = validated.value;
    if (opts?.inlineFallback) {
      if (key === 'position' && finalVal === 'fixed') {
        finalVal = 'sticky';
      } else if (key === 'zIndex' && finalVal !== 'auto') {
        const n = Number(finalVal);
        if (Number.isFinite(n)) {
          finalVal = String(Math.max(-INLINE_FALLBACK_MAX_ZINDEX, Math.min(INLINE_FALLBACK_MAX_ZINDEX, n)));
        }
      }
    }
    const cssProp = key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
    out.push([cssProp, finalVal]);
  }
  return out;
}

export function styleObjectToCssText(
  styles: StyleRecord | undefined,
  opts?: { inlineFallback?: boolean; excludeKeys?: Set<string> }
): string {
  return sanitizeAndSortDeclarations(styles, opts)
    .map(([prop, val]) => `${prop}:${val}`)
    .join(';');
}

function buildStateSelector(
  baseSelector: string,
  state: InteractivePseudoState,
  includeForcedState: boolean,
  forcedAttrScope?: string
): string {
  const realSel = `${baseSelector}:${state}`;
  if (!includeForcedState) return realSel;
  if (forcedAttrScope) {
    return `${realSel}, ${forcedAttrScope}[data-cc-force-state="${state}"] ${baseSelector}, ${baseSelector}.cc-force-${state}`;
  }
  return `${realSel}, ${baseSelector}.cc-force-${state}`;
}

function getBlockStateMapForBreakpoint(
  block: EditorComponent,
  breakpointId: string
): Partial<Record<InteractivePseudoState, StyleRecord>> | undefined {
  const fromCanonical = block.stateStyles?.responsive?.[breakpointId];
  if (fromCanonical) return fromCanonical;
  if (breakpointId === 'tablet') return block.stateStyles?.tablet;
  if (breakpointId === 'mobile') return block.stateStyles?.mobile;
  return undefined;
}

function splitStylesForBlockTargets(
  block: EditorComponent,
  styles: StyleRecord
): {
  wrapper: StyleRecord;
  btnTarget: StyleRecord;
  layoutTarget: StyleRecord;
  typoTarget: StyleRecord;
} {
  const wrapper: StyleRecord = {};
  const btnTarget: StyleRecord = {};
  const layoutTarget: StyleRecord = {};
  const typoTarget: StyleRecord = {};

  const isBtn = block.type === 'Button' || block.type === 'Popup';
  const isLayoutContainer = block.type === 'Container' || block.type === 'Grid' || block.type === 'Columns';
  const isTypoBlock = block.type === 'Heading' || block.type === 'Text';

  for (const [k, v] of Object.entries(styles)) {
    if (isBtn && BUTTON_TARGET_PROPS.has(k)) {
      btnTarget[k] = v;
    } else if (isLayoutContainer && LAYOUT_TARGET_PROPS.has(k)) {
      if (k === 'display' && v === 'none') {
        wrapper[k] = v;
      } else {
        layoutTarget[k] = v;
      }
    } else if (isTypoBlock && TYPOGRAPHY_TARGET_PROPS.has(k)) {
      typoTarget[k] = v;
    } else {
      wrapper[k] = v;
    }
  }
  return { wrapper, btnTarget, layoutTarget, typoTarget };
}

function splitStateStylesForBlock(
  block: EditorComponent,
  stateStyles: StyleRecord
): { wrapper: StyleRecord; target: StyleRecord } {
  if (block.type !== 'Button' && block.type !== 'Popup') {
    return { wrapper: stateStyles, target: {} };
  }
  const wrapper: StyleRecord = {};
  const target: StyleRecord = {};
  for (const [k, v] of Object.entries(stateStyles)) {
    if (BUTTON_TARGET_PROPS.has(k)) target[k] = v;
    else wrapper[k] = v;
  }
  return { wrapper, target };
}

function resolveBlockHiddenChain(
  block: EditorComponent,
  breakpoints: readonly ResponsiveBreakpoint[]
): {
  baseHidden: boolean;
  byBreakpoint: Map<string, { hidden: boolean; explicitRestore: boolean }>;
} {
  const baseHidden =
    block.responsiveVisibility?.desktop === 'hidden' ||
    (block.responsiveVisibility?.desktop !== 'visible' && Boolean(block.hiddenOnDesktop));

  const sorted = sortBreakpointsDescending(breakpoints).filter((bp) => bp.enabled !== false);
  const byBreakpoint = new Map<string, { hidden: boolean; explicitRestore: boolean }>();
  let currHidden = baseHidden;

  for (const bp of sorted) {
    const explicit = block.responsiveVisibility?.[bp.id];
    let nextHidden = currHidden;
    let explicitRestore = false;

    if (explicit === 'hidden') {
      nextHidden = true;
    } else if (explicit === 'visible') {
      nextHidden = false;
      if (currHidden) explicitRestore = true;
    } else {
      const legacyHidden =
        (bp.id === 'tablet' && Boolean(block.hiddenOnTablet)) ||
        (bp.id === 'mobile' && Boolean(block.hiddenOnMobile));
      if (legacyHidden) nextHidden = true;
    }

    byBreakpoint.set(bp.id, { hidden: nextHidden, explicitRestore });
    currHidden = nextHidden;
  }

  return { baseHidden, byBreakpoint };
}

function resolveEffectiveNonNoneDisplay(
  block: EditorComponent,
  cascadeChain: string[]
): string {
  let d = block.styles?.display;
  for (const bpId of cascadeChain) {
    const ov = block.responsive?.[bpId]?.display;
    if (ov !== undefined && ov !== '') d = ov;
  }
  if (d && d !== 'none') return String(d);
  return 'block';
}

function emitClassRuleBlockFlat(
  scope: string,
  cls: StyleClassDefinition,
  includeForcedStates: boolean,
  breakpointId: string,
  breakpoints: readonly ResponsiveBreakpoint[]
): string[] {
  const lines: string[] = [];
  const clsSel = `${scope} .${makeStyleClassCssName(cls.id)}`;
  const chain = getBreakpointCascadeChain(breakpoints, breakpointId);

  const merged: StyleRecord = { ...(cls.styles || {}) };
  for (const bpId of chain) {
    if (cls.responsive?.[bpId]) Object.assign(merged, cls.responsive[bpId]);
  }
  const baseCss = styleObjectToCssText(merged);
  if (baseCss) lines.push(`${clsSel}{${baseCss}}`);

  for (const st of INTERACTIVE_STATES) {
    const mergedState: StyleRecord = { ...(cls.states?.[st] || {}) };
    for (const bpId of chain) {
      if (cls.responsiveStates?.[bpId]?.[st]) {
        Object.assign(mergedState, cls.responsiveStates[bpId]![st]);
      }
    }
    const stCss = styleObjectToCssText(mergedState);
    if (stCss) {
      lines.push(`${buildStateSelector(clsSel, st, includeForcedStates)}{${stCss}}`);
    }
  }
  return lines;
}

function emitClassBaseRules(
  scope: string,
  cls: StyleClassDefinition,
  includeForcedStates: boolean
): string[] {
  const lines: string[] = [];
  const clsSel = `${scope} .${makeStyleClassCssName(cls.id)}`;
  const baseCss = styleObjectToCssText(cls.styles);
  if (baseCss) lines.push(`${clsSel}{${baseCss}}`);
  for (const st of INTERACTIVE_STATES) {
    const stCss = styleObjectToCssText(cls.states?.[st]);
    if (stCss) {
      lines.push(`${buildStateSelector(clsSel, st, includeForcedStates)}{${stCss}}`);
    }
  }
  return lines;
}

function emitClassBreakpointRules(
  scope: string,
  cls: StyleClassDefinition,
  breakpointId: string,
  includeForcedStates: boolean
): string[] {
  const lines: string[] = [];
  const clsSel = `${scope} .${makeStyleClassCssName(cls.id)}`;
  const bpCss = styleObjectToCssText(cls.responsive?.[breakpointId]);
  if (bpCss) lines.push(`${clsSel}{${bpCss}}`);
  for (const st of INTERACTIVE_STATES) {
    const stCss = styleObjectToCssText(cls.responsiveStates?.[breakpointId]?.[st]);
    if (stCss) {
      lines.push(`${buildStateSelector(clsSel, st, includeForcedStates)}{${stCss}}`);
    }
  }
  return lines;
}

function flattenBlocks(blocks: EditorComponent[]): EditorComponent[] {
  const out: EditorComponent[] = [];
  const walk = (list: EditorComponent[]) => {
    for (const b of list) {
      out.push(b);
      if (b.children?.length) walk(b.children);
    }
  };
  walk(blocks);
  return out;
}

function emitBlockResponsiveTargetCss(
  baseSel: string,
  block: EditorComponent,
  styles: StyleRecord,
  inlineFallback?: boolean
): string[] {
  const lines: string[] = [];
  const split = splitStylesForBlockTargets(block, styles);
  const wrapCss = styleObjectToCssText(split.wrapper, { inlineFallback });
  if (wrapCss) lines.push(`${baseSel}{${wrapCss}}`);
  const btnCss = styleObjectToCssText(split.btnTarget, { inlineFallback });
  if (btnCss) lines.push(`${baseSel} .cc-btn-target{${btnCss}}`);
  const layoutCss = styleObjectToCssText(split.layoutTarget, { inlineFallback });
  if (layoutCss) lines.push(`${baseSel} > .cc-layout-target{${layoutCss}}`);
  const typoCss = styleObjectToCssText(split.typoTarget, { inlineFallback });
  if (typoCss) lines.push(`${baseSel} .cc-typo-target{${typoCss}}`);
  return lines;
}

function collectFlatBlockCssRules(
  blocks: EditorComponent[],
  scope: string,
  breakpointId: string,
  breakpoints: readonly ResponsiveBreakpoint[],
  opts: { includeForcedStates: boolean; inlineFallback?: boolean },
  lines: string[],
  keyframes: string[]
): void {
  const chain = getBreakpointCascadeChain(breakpoints, breakpointId);
  for (const block of flattenBlocks(blocks)) {
    const idClass = `cc-b-${safeCssId(block.id)}`;
    const baseSel = `${scope} .${idClass}`;
    const forcedScope = opts.includeForcedStates
      ? `${scope} [data-cc-block-id="${safeCssId(block.id)}"]`
      : undefined;

    const merged: StyleRecord = { ...(block.styles || {}) };
    for (const bpId of chain) {
      if (block.responsive?.[bpId]) Object.assign(merged, block.responsive[bpId]);
    }
    const css = styleObjectToCssText(merged, { inlineFallback: opts.inlineFallback });
    if (css) lines.push(`${baseSel}{${css}}`);

    for (const st of INTERACTIVE_STATES) {
      const mergedState: StyleRecord = { ...(block.stateStyles?.[st] || {}) };
      for (const bpId of chain) {
        const bpSt = getBlockStateMapForBreakpoint(block, bpId)?.[st];
        if (bpSt) Object.assign(mergedState, bpSt);
      }
      if (Object.keys(mergedState).length > 0) {
        const split = splitStateStylesForBlock(block, mergedState);
        const wrapCss = styleObjectToCssText(split.wrapper, { inlineFallback: opts.inlineFallback });
        if (wrapCss) {
          lines.push(`${buildStateSelector(baseSel, st, opts.includeForcedStates, forcedScope)}{${wrapCss}}`);
        }
        const tgtCss = styleObjectToCssText(split.target, { inlineFallback: opts.inlineFallback });
        if (tgtCss) {
          lines.push(
            `${buildStateSelector(`${baseSel} .cc-btn-target`, st, opts.includeForcedStates, forcedScope)}{${tgtCss}}`
          );
        }
      }
    }

    if (block.cssAnimation && block.cssAnimation.preset !== 'none') {
      const effectiveSpec = { ...block.cssAnimation };
      let disabledAtBp = false;
      for (const bpId of chain) {
        const ov = block.responsiveAnimation?.[bpId];
        if (!ov) continue;
        if (ov.enabled === false) disabledAtBp = true;
        else if (ov.enabled === true) disabledAtBp = false;
        if (ov.durationMs !== undefined) effectiveSpec.durationMs = ov.durationMs;
        if (ov.delayMs !== undefined) effectiveSpec.delayMs = ov.delayMs;
      }
      if (!disabledAtBp) {
        const anim = generateAnimationCssForBlock(block.id, effectiveSpec);
        if (anim.keyframeRule && anim.animationDecl) {
          keyframes.push(anim.keyframeRule);
          lines.push(`${baseSel}{${anim.animationDecl}}`);
        }
      }
    }
  }
}

/**
 * Generates a deterministic, sanitized, project-scoped CSS stylesheet covering:
 * 1. Design tokens (--cc-tok-*) including responsive token overrides
 * 2. Reusable style classes (.cc-cls-*) and responsive class overrides
 * 3. Block-local base, pseudo-state, and dynamic @media breakpoint rules (.cc-b-*)
 * 4. Responsive element visibility rules
 * 5. Collision-safe @keyframes animations (with reduced-motion support)
 */
export function generateProjectStylesheet(
  project: SiteProject,
  blocks: EditorComponent[],
  opts: {
    scopeSelector?: string;
    includeForcedStates?: boolean;
    /** Legacy/pinned single-breakpoint flattening target (e.g. 'desktop' | 'tablet' | 'mobile' | bpId). */
    activeDevice?: string;
    activeBreakpointId?: string;
    /** When true, generates base + dynamic `@media (max-width: ...)` rules regardless of `activeDevice`. */
    useMediaQueries?: boolean;
    inlineFallback?: boolean;
  } = {}
): string {
  const scope = opts.scopeSelector ?? '.cc-site-root';
  const lines: string[] = [];
  const keyframes: string[] = [];
  const breakpoints = getProjectBreakpoints(project);
  const flatTargetBp = opts.activeBreakpointId ?? opts.activeDevice;

  // Pinned / single-device flat mode
  if (flatTargetBp && !opts.useMediaQueries) {
    const tokenDecls = generateTokensCssDeclarations(project, flatTargetBp);
    if (tokenDecls) {
      lines.push(`${scope}{${tokenDecls}}`);
    }
    for (const cls of project.styleClasses || []) {
      lines.push(...emitClassRuleBlockFlat(scope, cls, Boolean(opts.includeForcedStates), flatTargetBp, breakpoints));
    }
    collectFlatBlockCssRules(
      blocks,
      scope,
      flatTargetBp,
      breakpoints,
      {
        includeForcedStates: Boolean(opts.includeForcedStates),
        inlineFallback: opts.inlineFallback,
      },
      lines,
      keyframes
    );
    if (keyframes.length > 0) {
      lines.push(...keyframes);
      lines.push('@media (prefers-reduced-motion:reduce){.cc-block,[data-cc-block-root]{animation-duration:0.01ms !important;animation-iteration-count:1 !important;transition-duration:0.01ms !important;}}');
    }
    return lines.join('\n').replace(/<\/style/gi, '<\\/style');
  }

  // Dynamic @media query mode (Export, LiveSiteRunner, Staging, True Preview, Auto-Viewport Canvas)
  const includeForced = Boolean(opts.includeForcedStates);
  const allBlocks = flattenBlocks(blocks);

  // 1. Base design tokens
  const baseTokenDecls = generateTokensCssDeclarations(project);
  if (baseTokenDecls) {
    lines.push(`${scope}{${baseTokenDecls}}`);
  }

  // 2. Base reusable style classes
  for (const cls of project.styleClasses || []) {
    lines.push(...emitClassBaseRules(scope, cls, includeForced));
  }

  // 3. Base block rules, base states, base visibility, and animations
  const blockVisibilityMap = new Map<string, ReturnType<typeof resolveBlockHiddenChain>>();
  for (const block of allBlocks) {
    const idClass = `cc-b-${safeCssId(block.id)}`;
    const baseSel = `${scope} .${idClass}`;
    const forcedScope = includeForced ? `${scope} [data-cc-block-id="${safeCssId(block.id)}"]` : undefined;

    const baseCss = styleObjectToCssText(block.styles as StyleRecord, {
      inlineFallback: opts.inlineFallback,
    });
    if (baseCss) lines.push(`${baseSel}{${baseCss}}`);

    if (block.responsive && Object.keys(block.responsive).length > 0) {
      const splitBase = splitStylesForBlockTargets(block, (block.styles || {}) as StyleRecord);
      const layoutBaseCss = styleObjectToCssText(splitBase.layoutTarget, { inlineFallback: opts.inlineFallback });
      if (layoutBaseCss) lines.push(`${baseSel} > .cc-layout-target{${layoutBaseCss}}`);
      const typoBaseCss = styleObjectToCssText(splitBase.typoTarget, { inlineFallback: opts.inlineFallback });
      if (typoBaseCss) lines.push(`${baseSel} .cc-typo-target{${typoBaseCss}}`);
      const btnBaseCss = styleObjectToCssText(splitBase.btnTarget, { inlineFallback: opts.inlineFallback });
      if (btnBaseCss) lines.push(`${baseSel} .cc-btn-target{${btnBaseCss}}`);
    }

    for (const st of INTERACTIVE_STATES) {
      const stObj = block.stateStyles?.[st];
      if (stObj && Object.keys(stObj).length > 0) {
        const split = splitStateStylesForBlock(block, stObj);
        const wrapCss = styleObjectToCssText(split.wrapper, { inlineFallback: opts.inlineFallback });
        if (wrapCss) lines.push(`${buildStateSelector(baseSel, st, includeForced, forcedScope)}{${wrapCss}}`);
        const tgtCss = styleObjectToCssText(split.target, { inlineFallback: opts.inlineFallback });
        if (tgtCss) {
          lines.push(`${buildStateSelector(`${baseSel} .cc-btn-target`, st, includeForced, forcedScope)}{${tgtCss}}`);
        }
      }
    }

    const vis = resolveBlockHiddenChain(block, breakpoints);
    blockVisibilityMap.set(block.id, vis);
    if (vis.baseHidden && !opts.inlineFallback) {
      lines.push(`${baseSel}{display:none !important}`);
    }

    if (block.cssAnimation && block.cssAnimation.preset !== 'none') {
      const anim = generateAnimationCssForBlock(block.id, block.cssAnimation);
      if (anim.keyframeRule && anim.animationDecl) {
        keyframes.push(anim.keyframeRule);
        lines.push(`${baseSel}{${anim.animationDecl}}`);
      }
    }
  }

  // 4. Ordered @media (max-width: <threshold>px) blocks from largest threshold down to smallest
  const enabledBreakpoints = sortBreakpointsDescending(breakpoints).filter((bp) => bp.enabled !== false);
  for (const bp of enabledBreakpoints) {
    const inner: string[] = [];
    const safeMax = Math.round(bp.maxWidth);
    if (!Number.isFinite(safeMax) || safeMax < 240 || safeMax > 3840) continue;

    // 4a. Responsive token overrides
    const bpTokens = generateBreakpointTokenOverrideCssDeclarations(project, bp.id);
    if (bpTokens) inner.push(`${scope}{${bpTokens}}`);

    // 4b. Responsive classes
    for (const cls of project.styleClasses || []) {
      inner.push(...emitClassBreakpointRules(scope, cls, bp.id, includeForced));
    }

    // 4c. Responsive blocks, states, visibility, and animations
    const chainToBp = getBreakpointCascadeChain(breakpoints, bp.id);
    for (const block of allBlocks) {
      const idClass = `cc-b-${safeCssId(block.id)}`;
      const baseSel = `${scope} .${idClass}`;
      const forcedScope = includeForced ? `${scope} [data-cc-block-id="${safeCssId(block.id)}"]` : undefined;

      const bpStyles = block.responsive?.[bp.id] as StyleRecord | undefined;
      if (bpStyles && Object.keys(bpStyles).length > 0) {
        inner.push(...emitBlockResponsiveTargetCss(baseSel, block, bpStyles, opts.inlineFallback));
      }

      const bpStateMap = getBlockStateMapForBreakpoint(block, bp.id);
      if (bpStateMap) {
        for (const st of INTERACTIVE_STATES) {
          const stObj = bpStateMap[st];
          if (!stObj || Object.keys(stObj).length === 0) continue;
          const split = splitStateStylesForBlock(block, stObj);
          const wc = styleObjectToCssText(split.wrapper, { inlineFallback: opts.inlineFallback });
          if (wc) inner.push(`${buildStateSelector(baseSel, st, includeForced, forcedScope)}{${wc}}`);
          const tc = styleObjectToCssText(split.target, { inlineFallback: opts.inlineFallback });
          if (tc) {
            inner.push(`${buildStateSelector(`${baseSel} .cc-btn-target`, st, includeForced, forcedScope)}{${tc}}`);
          }
        }
      }

      const visEntry = blockVisibilityMap.get(block.id)?.byBreakpoint.get(bp.id);
      if (visEntry && !opts.inlineFallback) {
        if (visEntry.hidden) {
          inner.push(`${baseSel}{display:none !important}`);
        } else if (visEntry.explicitRestore) {
          const restoredDisplay = resolveEffectiveNonNoneDisplay(block, chainToBp);
          inner.push(`${baseSel}{display:${restoredDisplay} !important}`);
        }
      }

      const animOv = block.responsiveAnimation?.[bp.id];
      if (animOv && block.cssAnimation && block.cssAnimation.preset !== 'none') {
        if (animOv.enabled === false) {
          inner.push(`${baseSel}{animation:none !important}`);
        } else {
          const mergedAnim = {
            ...block.cssAnimation,
            ...(animOv.durationMs !== undefined ? { durationMs: animOv.durationMs } : {}),
            ...(animOv.delayMs !== undefined ? { delayMs: animOv.delayMs } : {}),
          };
          const anim = generateAnimationCssForBlock(block.id, mergedAnim);
          if (anim.animationDecl) {
            inner.push(`${baseSel}{${anim.animationDecl}}`);
          }
        }
      }
    }

    if (inner.length > 0) {
      lines.push(`@media (max-width:${safeMax}px){${inner.join('')}}`);
    }
  }

  // 5. Keyframes & reduced-motion safeguard
  if (keyframes.length > 0) {
    lines.push(...keyframes);
    lines.push('@media (prefers-reduced-motion:reduce){.cc-block,[data-cc-block-root]{animation-duration:0.01ms !important;animation-iteration-count:1 !important;transition-duration:0.01ms !important;}}');
  }

  // Safe serialization: never allow closing </style> tag inside generated CSS text
  return lines.join('\n').replace(/<\/style/gi, '<\\/style');
}

export function buildSiteThemeCssDefaults(theme: SiteTheme): CSSProperties {
  return {
    color: sanitizeCssColor(theme.text, '#131416'),
    fontFamily: sanitizeCssValue(theme.font, 'Inter'),
  };
}
