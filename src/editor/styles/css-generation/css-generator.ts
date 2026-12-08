import type { CSSProperties } from 'react';
import type { EditorComponent, PreviewDevice, SiteProject, SiteTheme } from '@/lib/editor-types';
import { safeCssId, sanitizeCssColor, sanitizeCssValue } from '@/lib/sanitize';
import { isSupportedStyleProperty } from '@/editor/styles/registry/css-property-registry';
import { validateStylePropertyValue } from '@/editor/styles/validation/style-validator';
import { generateTokensCssDeclarations } from '@/editor/styles/tokens/token-resolver';
import { makeStyleClassCssName } from '@/editor/styles/classes/style-class-engine';
import { generateAnimationCssForBlock } from '@/editor/styles/animation/animation-presets';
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

function emitClassRuleBlock(
  scope: string,
  cls: StyleClassDefinition,
  includeForcedStates: boolean,
  activeDevice?: PreviewDevice
): string[] {
  const lines: string[] = [];
  const clsSel = `${scope} .${makeStyleClassCssName(cls.id)}`;

  const emitForStyles = (sel: string, s?: StyleRecord) => {
    const css = styleObjectToCssText(s);
    if (css) lines.push(`${sel}{${css}}`);
  };

  if (activeDevice) {
    // Active device preview / editor: flatten responsive cascade for selected device
    const merged: StyleRecord = { ...(cls.styles || {}) };
    if (activeDevice === 'tablet' || activeDevice === 'mobile') {
      Object.assign(merged, cls.responsive?.tablet || {});
    }
    if (activeDevice === 'mobile') {
      Object.assign(merged, cls.responsive?.mobile || {});
    }
    emitForStyles(clsSel, merged);

    for (const st of INTERACTIVE_STATES) {
      const mergedState: StyleRecord = { ...(cls.states?.[st] || {}) };
      if (activeDevice === 'tablet' || activeDevice === 'mobile') {
        Object.assign(mergedState, cls.responsiveStates?.tablet?.[st] || {});
      }
      if (activeDevice === 'mobile') {
        Object.assign(mergedState, cls.responsiveStates?.mobile?.[st] || {});
      }
      if (Object.keys(mergedState).length > 0) {
        emitForStyles(buildStateSelector(clsSel, st, includeForcedStates), mergedState);
      }
    }
    return lines;
  }

  // Export / live site: emit base + pseudo-states + responsive @media
  emitForStyles(clsSel, cls.styles);
  for (const st of INTERACTIVE_STATES) {
    emitForStyles(buildStateSelector(clsSel, st, false), cls.states?.[st]);
  }
  if (cls.responsive?.tablet || cls.responsiveStates?.tablet) {
    const inner: string[] = [];
    const tabCss = styleObjectToCssText(cls.responsive?.tablet);
    if (tabCss) inner.push(`${clsSel}{${tabCss}}`);
    for (const st of INTERACTIVE_STATES) {
      const stCss = styleObjectToCssText(cls.responsiveStates?.tablet?.[st]);
      if (stCss) inner.push(`${clsSel}:${st}{${stCss}}`);
    }
    if (inner.length) lines.push(`@media (max-width:1024px){${inner.join('')}}`);
  }
  if (cls.responsive?.mobile || cls.responsiveStates?.mobile) {
    const inner: string[] = [];
    const mobCss = styleObjectToCssText(cls.responsive?.mobile);
    if (mobCss) inner.push(`${clsSel}{${mobCss}}`);
    for (const st of INTERACTIVE_STATES) {
      const stCss = styleObjectToCssText(cls.responsiveStates?.mobile?.[st]);
      if (stCss) inner.push(`${clsSel}:${st}{${stCss}}`);
    }
    if (inner.length) lines.push(`@media (max-width:720px){${inner.join('')}}`);
  }
  return lines;
}

const BUTTON_TARGET_PROPS = new Set([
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

function collectBlockCssRules(
  blocks: EditorComponent[],
  scope: string,
  opts: {
    includeForcedStates: boolean;
    activeDevice?: PreviewDevice;
    inlineFallback?: boolean;
  },
  lines: string[],
  keyframes: string[]
): void {
  for (const block of blocks) {
    const idClass = `cc-b-${safeCssId(block.id)}`;
    const baseSel = `${scope} .${idClass}`;
    const forcedScope = opts.includeForcedStates ? `${scope} [data-cc-block-id="${safeCssId(block.id)}"]` : undefined;

    if (opts.activeDevice) {
      // Active device mode (Canvas / Preview)
      const merged: StyleRecord = { ...(block.styles || {}) };
      if (opts.activeDevice === 'tablet' || opts.activeDevice === 'mobile') {
        Object.assign(merged, block.responsive?.tablet || {});
      }
      if (opts.activeDevice === 'mobile') {
        Object.assign(merged, block.responsive?.mobile || {});
      }
      const css = styleObjectToCssText(merged, { inlineFallback: opts.inlineFallback });
      if (css) lines.push(`${baseSel}{${css}}`);

      for (const st of INTERACTIVE_STATES) {
        const mergedState: StyleRecord = { ...(block.stateStyles?.[st] || {}) };
        if (opts.activeDevice === 'tablet' || opts.activeDevice === 'mobile') {
          Object.assign(mergedState, block.stateStyles?.tablet?.[st] || {});
        }
        if (opts.activeDevice === 'mobile') {
          Object.assign(mergedState, block.stateStyles?.mobile?.[st] || {});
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
    } else {
      // Static export / live site / unpinned device mode
      const baseCss = styleObjectToCssText(block.styles as StyleRecord, { inlineFallback: opts.inlineFallback });
      if (baseCss) lines.push(`${baseSel}{${baseCss}}`);

      for (const st of INTERACTIVE_STATES) {
        const stObj = block.stateStyles?.[st];
        if (stObj && Object.keys(stObj).length > 0) {
          const split = splitStateStylesForBlock(block, stObj);
          const wrapCss = styleObjectToCssText(split.wrapper, { inlineFallback: opts.inlineFallback });
          if (wrapCss) lines.push(`${baseSel}:${st}{${wrapCss}}`);
          const tgtCss = styleObjectToCssText(split.target, { inlineFallback: opts.inlineFallback });
          if (tgtCss) lines.push(`${baseSel} .cc-btn-target:${st}{${tgtCss}}`);
        }
      }

      if (block.responsive?.tablet || block.stateStyles?.tablet) {
        const inner: string[] = [];
        const tabCss = styleObjectToCssText(block.responsive?.tablet as StyleRecord);
        if (tabCss) inner.push(`${baseSel}{${tabCss}}`);
        for (const st of INTERACTIVE_STATES) {
          const stObj = block.stateStyles?.tablet?.[st];
          if (stObj) {
            const split = splitStateStylesForBlock(block, stObj);
            const wc = styleObjectToCssText(split.wrapper);
            if (wc) inner.push(`${baseSel}:${st}{${wc}}`);
            const tc = styleObjectToCssText(split.target);
            if (tc) inner.push(`${baseSel} .cc-btn-target:${st}{${tc}}`);
          }
        }
        if (inner.length) lines.push(`@media (max-width:1024px){${inner.join('')}}`);
      }

      if (block.responsive?.mobile || block.stateStyles?.mobile) {
        const inner: string[] = [];
        const mobCss = styleObjectToCssText(block.responsive?.mobile as StyleRecord);
        if (mobCss) inner.push(`${baseSel}{${mobCss}}`);
        for (const st of INTERACTIVE_STATES) {
          const stObj = block.stateStyles?.mobile?.[st];
          if (stObj) {
            const split = splitStateStylesForBlock(block, stObj);
            const wc = styleObjectToCssText(split.wrapper);
            if (wc) inner.push(`${baseSel}:${st}{${wc}}`);
            const tc = styleObjectToCssText(split.target);
            if (tc) inner.push(`${baseSel} .cc-btn-target:${st}{${tc}}`);
          }
        }
        if (inner.length) lines.push(`@media (max-width:720px){${inner.join('')}}`);
      }
    }

    // Keyframe animation rules
    if (block.cssAnimation && block.cssAnimation.preset !== 'none') {
      const anim = generateAnimationCssForBlock(block.id, block.cssAnimation);
      if (anim.keyframeRule && anim.animationDecl) {
        keyframes.push(anim.keyframeRule);
        lines.push(`${baseSel}{${anim.animationDecl}}`);
      }
    }

    if (block.children?.length) {
      collectBlockCssRules(block.children, scope, opts, lines, keyframes);
    }
  }
}

/**
 * Generates a deterministic, sanitized, project-scoped CSS stylesheet covering:
 * 1. Design tokens (--cc-tok-*)
 * 2. Reusable style classes (.cc-cls-*)
 * 3. Block-local base, pseudo-state, and responsive rules (.cc-b-*)
 * 4. Collision-safe @keyframes animations (with reduced-motion support)
 */
export function generateProjectStylesheet(
  project: SiteProject,
  blocks: EditorComponent[],
  opts: {
    scopeSelector?: string;
    includeForcedStates?: boolean;
    activeDevice?: PreviewDevice;
    inlineFallback?: boolean;
  } = {}
): string {
  const scope = opts.scopeSelector ?? '.cc-site-root';
  const lines: string[] = [];
  const keyframes: string[] = [];

  // 1. Design tokens
  const tokenDecls = generateTokensCssDeclarations(project);
  if (tokenDecls) {
    lines.push(`${scope}{${tokenDecls}}`);
  }

  // 2. Reusable style classes
  for (const cls of project.styleClasses || []) {
    lines.push(...emitClassRuleBlock(scope, cls, Boolean(opts.includeForcedStates), opts.activeDevice));
  }

  // 3. Block-local & state & animation rules
  collectBlockCssRules(
    blocks,
    scope,
    {
      includeForcedStates: Boolean(opts.includeForcedStates),
      activeDevice: opts.activeDevice,
      inlineFallback: opts.inlineFallback,
    },
    lines,
    keyframes
  );

  // 4. Reduced motion safeguard for animations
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
