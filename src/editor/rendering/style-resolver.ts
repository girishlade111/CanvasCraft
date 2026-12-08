import type { CSSProperties } from 'react';
import type {
  ComponentStyle,
  EditorComponent,
  PreviewDevice,
  RenderMode,
  ResponsiveBreakpoint,
  SiteProject,
  SiteTheme,
} from '@/lib/editor-types';
import { safeCssId, sanitizeCssColor, sanitizeCssValue } from '@/lib/sanitize';
import {
  buildStyleClassLookup,
  makeStyleClassCssName,
  resolveClassStylesForBlock,
} from '@/editor/styles/classes/style-class-engine';
import { buildTokenLookup, resolveTokenValue } from '@/editor/styles/tokens/token-resolver';
import { sanitizeStyleObject, validateStylePropertyValue } from '@/editor/styles/validation/style-validator';
import {
  INLINE_FALLBACK_MAX_ZINDEX,
  styleObjectToCssText,
} from '@/editor/styles/css-generation/css-generator';
import {
  getBreakpointCascadeChain,
  getBreakpointLabel,
  getProjectBreakpoints,
  isBaseBreakpointId,
  sortBreakpointsDescending,
} from '@/editor/responsive/breakpoints/breakpoint-engine';
import type {
  InteractivePseudoState,
  StylePseudoState,
  StyleRecord,
  StyleSourceInfo,
} from '@/editor/styles/types/style-types';

export interface ResolvedBlockStyle {
  wrap: CSSProperties;
  /** Safe inline style omitting properties overridden by interactive pseudo-states (and responsive rules in media-query mode). */
  domWrap: CSSProperties;
  /** Layout item properties applied to the direct child wrapper inside Flex/Grid containers. */
  itemWrap: CSSProperties;
  /** Scoped class names: `cc-b-<id>` + any assigned `cc-cls-<id>`. */
  surfaceClassName: string;
  /** Keys overridden in any interactive pseudo-state (for target routing). */
  stateOverriddenKeys: Set<string>;
  /** Keys overridden in any enabled breakpoint (for media-query CSS cascade). */
  responsiveOverriddenKeys: Set<string>;
  radius: number;
  btnRadius: number;
  shadowValue: string | undefined;
  hoverClass: string;
  hidden: boolean;
}

const ITEM_LAYOUT_KEYS = new Set<string>([
  'flexGrow',
  'flexShrink',
  'flexBasis',
  'alignSelf',
  'order',
  'gridColumnStart',
  'gridColumnEnd',
  'gridRowStart',
  'gridRowEnd',
  'justifySelf',
]);

const SHORTHAND_PAIRS: Array<[string, string[]]> = [
  ['padding', ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft']],
  ['margin', ['marginTop', 'marginRight', 'marginBottom', 'marginLeft']],
  ['border', ['borderWidth', 'borderStyle', 'borderColor', 'borderTopWidth', 'borderTopStyle', 'borderTopColor', 'borderRightWidth', 'borderRightStyle', 'borderRightColor', 'borderBottomWidth', 'borderBottomStyle', 'borderBottomColor', 'borderLeftWidth', 'borderLeftStyle', 'borderLeftColor']],
  ['borderRadius', ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius']],
  ['background', ['backgroundColor', 'backgroundImage', 'backgroundSize', 'backgroundPosition', 'backgroundRepeat', 'backgroundAttachment']],
  ['gap', ['rowGap', 'columnGap']],
  ['overflow', ['overflowX', 'overflowY']],
];

/**
 * Avoids React inline-style warnings & browser conflicts when both a shorthand
 * (e.g. `padding`) and a longhand (`paddingTop`) exist in the same CSSProperties object.
 */
export function deduplicateShorthandsForReact(style: StyleRecord): CSSProperties {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(style)) {
    if (v !== undefined && v !== null && v !== '') {
      out[k] = v;
    }
  }
  for (const [shorthand, longhands] of SHORTHAND_PAIRS) {
    if (shorthand in out && longhands.some((lh) => lh in out)) {
      delete out[shorthand];
    }
  }
  return out as CSSProperties;
}

export interface ResolvedVisibilityInfo {
  hidden: boolean;
  explicit: 'inherit' | 'visible' | 'hidden';
  sourceBreakpointId: string;
  sourceLabel: string;
}

export function resolveResponsiveVisibility(
  block: EditorComponent,
  breakpointId: string,
  project?: SiteProject | null
): ResolvedVisibilityInfo {
  const bps = getProjectBreakpoints(project);
  const desktopExplicit =
    block.responsiveVisibility?.desktop ??
    (block.hiddenOnDesktop ? 'hidden' : 'inherit');

  let currHidden = desktopExplicit === 'hidden';
  let sourceBp = 'desktop';

  if (isBaseBreakpointId(breakpointId)) {
    return {
      hidden: currHidden,
      explicit: desktopExplicit,
      sourceBreakpointId: 'desktop',
      sourceLabel: 'Desktop (Base)',
    };
  }

  const chain = getBreakpointCascadeChain(bps, breakpointId);
  const effectiveChain = chain.length > 0 ? chain : [breakpointId];
  let targetExplicit: 'inherit' | 'visible' | 'hidden' = 'inherit';

  for (const bpId of effectiveChain) {
    const rawExplicit = block.responsiveVisibility?.[bpId];
    const legacyFlag =
      bpId === 'tablet'
        ? block.hiddenOnTablet
        : bpId === 'mobile'
          ? block.hiddenOnMobile
          : undefined;
    const resolvedExplicit: 'inherit' | 'visible' | 'hidden' =
      rawExplicit === 'visible' || rawExplicit === 'hidden'
        ? rawExplicit
        : legacyFlag === true
          ? 'hidden'
          : legacyFlag === false
            ? 'visible'
            : 'inherit';

    if (bpId === breakpointId) {
      targetExplicit = resolvedExplicit;
    }
    if (resolvedExplicit === 'hidden') {
      currHidden = true;
      sourceBp = bpId;
    } else if (resolvedExplicit === 'visible') {
      currHidden = false;
      sourceBp = bpId;
    }
  }

  return {
    hidden: currHidden,
    explicit: targetExplicit,
    sourceBreakpointId: sourceBp,
    sourceLabel: getBreakpointLabel(bps, sourceBp),
  };
}

export function isBlockHiddenOnDevice(
  block: EditorComponent,
  deviceOrBreakpointId: PreviewDevice | string,
  project?: SiteProject | null
): boolean {
  return resolveResponsiveVisibility(block, deviceOrBreakpointId, project).hidden;
}

function getBlockStateBucketForBreakpoint(
  block: EditorComponent,
  breakpointId: string
): Partial<Record<InteractivePseudoState, StyleRecord>> | undefined {
  return (
    block.stateStyles?.responsive?.[breakpointId] ??
    (breakpointId === 'tablet'
      ? block.stateStyles?.tablet
      : breakpointId === 'mobile'
        ? block.stateStyles?.mobile
        : undefined)
  );
}

/**
 * Pure, non-mutating responsive style inheritance across arbitrary breakpoints:
 * Assigned style classes (base -> cascade chain) ->
 * Block local base styles -> Block responsive overrides (cascade chain) ->
 * Pseudo-states (class base/responsive -> local base/responsive).
 */
export function resolveResponsiveStyles(
  block: EditorComponent,
  deviceOrBreakpointId: PreviewDevice | string,
  project?: SiteProject | null,
  pseudoState: StylePseudoState = 'normal'
): ComponentStyle {
  const breakpoints = getProjectBreakpoints(project);
  const chain = isBaseBreakpointId(deviceOrBreakpointId)
    ? []
    : getBreakpointCascadeChain(breakpoints, deviceOrBreakpointId);
  const effectiveChain =
    chain.length > 0 || isBaseBreakpointId(deviceOrBreakpointId)
      ? chain
      : [deviceOrBreakpointId];

  const classMap = project ? buildStyleClassLookup(project) : null;
  const classBase = classMap
    ? resolveClassStylesForBlock(block, classMap, deviceOrBreakpointId, undefined, breakpoints)
    : {};

  const localBase = block.styles || {};
  const merged: StyleRecord = {
    ...classBase,
    ...localBase,
  };

  for (const bpId of effectiveChain) {
    const bpStyles = block.responsive?.[bpId];
    if (bpStyles) {
      Object.assign(merged, bpStyles);
    }
  }

  if (pseudoState !== 'normal') {
    if (classMap) {
      Object.assign(
        merged,
        resolveClassStylesForBlock(block, classMap, deviceOrBreakpointId, pseudoState, breakpoints)
      );
    }
    Object.assign(merged, block.stateStyles?.[pseudoState] || {});
    for (const bpId of effectiveChain) {
      const bpState = getBlockStateBucketForBreakpoint(block, bpId)?.[pseudoState];
      if (bpState) {
        Object.assign(merged, bpState);
      }
    }
  }

  return merged as ComponentStyle;
}

export function resolveBlockStyleSource(
  block: EditorComponent,
  propKey: string,
  deviceOrBreakpointId: PreviewDevice | string,
  project?: SiteProject | null,
  pseudoState: StylePseudoState = 'normal',
  themeDefault?: string | number
): StyleSourceInfo {
  const breakpoints = getProjectBreakpoints(project);
  const chain = isBaseBreakpointId(deviceOrBreakpointId)
    ? []
    : getBreakpointCascadeChain(breakpoints, deviceOrBreakpointId);
  const effectiveChain =
    chain.length > 0 || isBaseBreakpointId(deviceOrBreakpointId)
      ? chain
      : [deviceOrBreakpointId];

  const classMap = project ? buildStyleClassLookup(project) : new Map();
  const tokenMap = project ? buildTokenLookup(project) : new Map();

  const resolveRaw = (val: unknown): string | number | undefined => {
    if (val === undefined || val === null || val === '') return undefined;
    if (typeof val === 'string') {
      const resolved = resolveTokenValue(
        val,
        tokenMap,
        new Set(),
        0,
        deviceOrBreakpointId,
        effectiveChain
      );
      return resolved || val;
    }
    return val as string | number;
  };

  if (pseudoState !== 'normal') {
    for (let i = effectiveChain.length - 1; i >= 0; i -= 1) {
      const bpId = effectiveChain[i];
      const stVal = getBlockStateBucketForBreakpoint(block, bpId)?.[pseudoState]?.[propKey];
      if (stVal !== undefined && stVal !== '') {
        const bpName = getBreakpointLabel(breakpoints, bpId);
        return {
          value: resolveRaw(stVal),
          authoredValue: stVal,
          source: 'state',
          sourceLabel: `${bpName} :${pseudoState}`,
          isLocalOverride: true,
          isDeviceOverride: bpId === deviceOrBreakpointId,
          isStateOverride: true,
          breakpointId: bpId,
          inheritedFrom: bpId !== deviceOrBreakpointId ? `${bpName} :${pseudoState}` : undefined,
        };
      }
    }

    const stateBase = block.stateStyles?.[pseudoState]?.[propKey];
    if (stateBase !== undefined && stateBase !== '') {
      return {
        value: resolveRaw(stateBase),
        authoredValue: stateBase,
        source: 'state',
        sourceLabel: `:${pseudoState}`,
        isLocalOverride: true,
        isDeviceOverride: false,
        isStateOverride: true,
        breakpointId: 'desktop',
        inheritedFrom: !isBaseBreakpointId(deviceOrBreakpointId) ? `Base :${pseudoState}` : undefined,
      };
    }
  }

  // Local responsive override walking most-specific -> least-specific along cascade chain
  for (let i = effectiveChain.length - 1; i >= 0; i -= 1) {
    const bpId = effectiveChain[i];
    const bpVal = (block.responsive?.[bpId] as StyleRecord | undefined)?.[propKey];
    if (bpVal !== undefined && bpVal !== '') {
      const bpName = getBreakpointLabel(breakpoints, bpId);
      const isDirect = bpId === deviceOrBreakpointId;
      const legacyKind =
        bpId === 'mobile' ? 'mobile' : bpId === 'tablet' ? 'tablet' : 'breakpoint';
      return {
        value: resolveRaw(bpVal),
        authoredValue: bpVal,
        source: legacyKind,
        sourceLabel: bpName,
        isLocalOverride: true,
        isDeviceOverride: isDirect,
        isStateOverride: false,
        breakpointId: bpId,
        inheritedFrom: !isDirect ? bpName : undefined,
      };
    }
  }

  const localVal = (block.styles as StyleRecord | undefined)?.[propKey];
  if (localVal !== undefined && localVal !== '') {
    return {
      value: resolveRaw(localVal),
      authoredValue: localVal,
      source: 'local',
      sourceLabel: 'Local',
      isLocalOverride: true,
      isDeviceOverride: isBaseBreakpointId(deviceOrBreakpointId),
      isStateOverride: false,
      breakpointId: 'desktop',
      inheritedFrom: !isBaseBreakpointId(deviceOrBreakpointId) ? 'Desktop' : undefined,
    };
  }

  // Class cascade (last assigned class wins; within class, cascade chain -> base)
  const classIds = block.classNames || [];
  for (let i = classIds.length - 1; i >= 0; i -= 1) {
    const cls = classMap.get(classIds[i]);
    if (!cls) continue;

    if (pseudoState !== 'normal') {
      for (let j = effectiveChain.length - 1; j >= 0; j -= 1) {
        const bpId = effectiveChain[j];
        const csv = cls.responsiveStates?.[bpId]?.[pseudoState]?.[propKey];
        if (csv !== undefined && csv !== '') {
          const bpName = getBreakpointLabel(breakpoints, bpId);
          return {
            value: resolveRaw(csv),
            authoredValue: csv,
            source: 'class',
            sourceLabel: `.${cls.name}`,
            className: cls.name,
            breakpointId: bpId,
            isLocalOverride: false,
            isDeviceOverride: false,
            isStateOverride: true,
            inheritedFrom: `.${cls.name} (${bpName} :${pseudoState})`,
          };
        }
      }
      const baseSt = cls.states?.[pseudoState]?.[propKey];
      if (baseSt !== undefined && baseSt !== '') {
        return {
          value: resolveRaw(baseSt),
          authoredValue: baseSt,
          source: 'class',
          sourceLabel: `.${cls.name}`,
          className: cls.name,
          breakpointId: 'desktop',
          isLocalOverride: false,
          isDeviceOverride: false,
          isStateOverride: true,
          inheritedFrom: `.${cls.name} (:${pseudoState})`,
        };
      }
    }

    for (let j = effectiveChain.length - 1; j >= 0; j -= 1) {
      const bpId = effectiveChain[j];
      const crv = cls.responsive?.[bpId]?.[propKey];
      if (crv !== undefined && crv !== '') {
        const bpName = getBreakpointLabel(breakpoints, bpId);
        return {
          value: resolveRaw(crv),
          authoredValue: crv,
          source: 'class',
          sourceLabel: `.${cls.name}`,
          className: cls.name,
          breakpointId: bpId,
          isLocalOverride: false,
          isDeviceOverride: false,
          isStateOverride: false,
          inheritedFrom: `.${cls.name} (${bpName})`,
        };
      }
    }

    const baseCv = cls.styles?.[propKey];
    if (baseCv !== undefined && baseCv !== '') {
      return {
        value: resolveRaw(baseCv),
        authoredValue: baseCv,
        source: 'class',
        sourceLabel: `.${cls.name}`,
        className: cls.name,
        breakpointId: 'desktop',
        isLocalOverride: false,
        isDeviceOverride: false,
        isStateOverride: false,
        inheritedFrom: `.${cls.name}`,
      };
    }
  }

  if (themeDefault !== undefined && themeDefault !== '') {
    return {
      value: themeDefault,
      authoredValue: undefined,
      source: 'theme',
      sourceLabel: 'Theme',
      isLocalOverride: false,
      isDeviceOverride: false,
      isStateOverride: false,
      inheritedFrom: 'Site Theme',
    };
  }

  return {
    value: undefined,
    authoredValue: undefined,
    source: 'default',
    sourceLabel: 'Default',
    isLocalOverride: false,
    isDeviceOverride: false,
    isStateOverride: false,
  };
}

function collectStateOverriddenKeys(
  block: EditorComponent,
  project?: SiteProject | null
): Set<string> {
  const keys = new Set<string>();
  const states: InteractivePseudoState[] = ['hover', 'focus', 'focus-visible', 'active', 'disabled'];
  const scan = (rec?: StyleRecord) => {
    if (!rec) return;
    for (const [k, v] of Object.entries(rec)) {
      if (v !== undefined && v !== null && v !== '') keys.add(k);
    }
  };
  if (block.stateStyles) {
    for (const st of states) {
      scan(block.stateStyles[st]);
      scan(block.stateStyles.tablet?.[st]);
      scan(block.stateStyles.mobile?.[st]);
      if (block.stateStyles.responsive) {
        for (const bpBucket of Object.values(block.stateStyles.responsive)) {
          scan(bpBucket?.[st]);
        }
      }
    }
  }
  if (project && block.classNames?.length) {
    const map = buildStyleClassLookup(project);
    for (const cid of block.classNames) {
      const cls = map.get(cid);
      if (!cls) continue;
      for (const st of states) {
        scan(cls.states?.[st]);
        if (cls.responsiveStates) {
          for (const bpBucket of Object.values(cls.responsiveStates)) {
            scan(bpBucket?.[st]);
          }
        }
      }
    }
  }
  return keys;
}

export function collectResponsiveOverriddenKeys(
  block: EditorComponent,
  project?: SiteProject | null
): Set<string> {
  const keys = new Set<string>();
  const scan = (rec?: StyleRecord) => {
    if (!rec) return;
    for (const [k, v] of Object.entries(rec)) {
      if (v !== undefined && v !== null && v !== '') keys.add(k);
    }
  };
  if (block.responsive) {
    for (const bucket of Object.values(block.responsive)) {
      scan(bucket as StyleRecord);
    }
  }
  if (project && block.classNames?.length) {
    const map = buildStyleClassLookup(project);
    for (const cid of block.classNames) {
      const cls = map.get(cid);
      if (!cls?.responsive) continue;
      for (const bucket of Object.values(cls.responsive)) {
        scan(bucket);
      }
    }
  }
  return keys;
}

export function resolveBlockStyle({
  block,
  theme,
  project,
  device,
  breakpointId,
  mode,
  isVisible = true,
  forcedState = 'normal',
  inlineFallback = false,
  useMediaQueries = false,
}: {
  block: EditorComponent;
  theme: SiteTheme;
  project?: SiteProject;
  device: PreviewDevice;
  breakpointId?: string;
  mode: RenderMode;
  isVisible?: boolean;
  forcedState?: StylePseudoState;
  inlineFallback?: boolean;
  useMediaQueries?: boolean;
}): ResolvedBlockStyle {
  const targetBp = breakpointId ?? device;
  const mergedRaw = resolveResponsiveStyles(
    block,
    targetBp,
    project,
    mode === 'editor' ? forcedState : 'normal'
  );
  const { clean } = sanitizeStyleObject(mergedRaw as Record<string, unknown>);

  if (inlineFallback) {
    if (clean.position === 'fixed') {
      clean.position = 'sticky';
    }
    if (clean.zIndex !== undefined && clean.zIndex !== 'auto') {
      const n = Number(clean.zIndex);
      if (Number.isFinite(n)) {
        clean.zIndex = Math.max(-INLINE_FALLBACK_MAX_ZINDEX, Math.min(INLINE_FALLBACK_MAX_ZINDEX, n));
      }
    }
  }

  const shadowValue =
    theme.shadowDepth === 'crisp'
      ? '0 4px 12px rgba(0,0,0,0.08)'
      : theme.shadowDepth === 'soft'
      ? '0 10px 30px rgba(0,0,0,0.07)'
      : undefined;

  const safeThemeRadius = Number.isFinite(Number(theme.radius))
    ? Math.max(0, Math.min(200, Number(theme.radius)))
    : 8;
  const styleRadiusNum = Number.parseFloat(String(clean.borderRadius ?? ''));
  const radius =
    Number.isFinite(styleRadiusNum) && clean.borderRadius !== undefined && clean.borderRadius !== ''
      ? styleRadiusNum
      : safeThemeRadius;
  const btnRadius = theme.buttonStyle === 'pill' ? 999 : radius;

  const animType = block.animation?.type || 'none';
  const hoverType = block.animation?.hover || 'none';
  const isSiteLike = mode !== 'editor';

  const animCss: CSSProperties =
    isSiteLike && animType !== 'none'
      ? {
          transition: `opacity ${block.animation?.durationMs || 450}ms ease, transform ${block.animation?.durationMs || 450}ms ease`,
          transitionDelay: `${block.animation?.delayMs || 0}ms`,
          opacity: animType === 'reveal-scroll' && !isVisible ? 0 : 1,
          transform: animType === 'reveal-scroll' && !isVisible ? 'translateY(18px)' : 'none',
        }
      : {};

  const hoverClass =
    isSiteLike && hoverType !== 'none'
      ? hoverType === 'lift'
        ? 'transition-transform duration-200 hover:-translate-y-1'
        : hoverType === 'scale'
        ? 'transition-transform duration-200 hover:scale-[1.015]'
        : hoverType === 'glow'
        ? 'transition-shadow duration-200 hover:shadow-lg'
        : hoverType === 'border-accent'
        ? 'transition-colors duration-200 hover:ring-1 hover:ring-brand'
        : ''
      : '';

  const itemWrap: Record<string, string | number> = {};
  const surfaceStyles: StyleRecord = {};
  for (const [k, v] of Object.entries(clean)) {
    if (v === undefined || v === '') continue;
    if (ITEM_LAYOUT_KEYS.has(k)) {
      itemWrap[k] = v;
    } else {
      surfaceStyles[k] = v;
    }
  }

  const fullWrapRecord: StyleRecord = {
    ...surfaceStyles,
    color: (surfaceStyles.color as string | undefined) || sanitizeCssColor(theme.text, '#131416'),
    fontFamily: (surfaceStyles.fontFamily as string | undefined) || sanitizeCssValue(theme.font, 'Inter'),
    boxShadow: (surfaceStyles.boxShadow as string | undefined) || shadowValue,
    ...animCss,
  };

  if (mode === 'editor' && fullWrapRecord.display === 'none') {
    delete fullWrapRecord.display;
  }

  const wrap = deduplicateShorthandsForReact(fullWrapRecord);

  // Omit properties overridden by pseudo-states (and responsive rules in media-query mode)
  // so stylesheet rules and @media queries win cleanly without !important.
  const stateOverriddenKeys = collectStateOverriddenKeys(block, project);
  const responsiveOverriddenKeys = collectResponsiveOverriddenKeys(block, project);
  const domRecord: StyleRecord = { ...fullWrapRecord };
  for (const k of stateOverriddenKeys) {
    delete domRecord[k];
  }
  if (useMediaQueries) {
    for (const k of responsiveOverriddenKeys) {
      delete domRecord[k];
    }
  }
  const domWrap = deduplicateShorthandsForReact(domRecord);

  const classList = [`cc-b-${safeCssId(block.id)}`];
  if (block.classNames?.length) {
    for (const cid of block.classNames) {
      classList.push(makeStyleClassCssName(cid));
    }
  }
  if (mode === 'editor' && forcedState !== 'normal') {
    classList.push(`cc-force-${forcedState}`);
  }

  return {
    wrap,
    domWrap,
    itemWrap: itemWrap as CSSProperties,
    surfaceClassName: classList.join(' '),
    stateOverriddenKeys,
    responsiveOverriddenKeys,
    radius,
    btnRadius,
    shadowValue,
    hoverClass,
    hidden: isBlockHiddenOnDevice(block, targetBp, project),
  };
}

export function cssObjectToDeclarationString(value: CSSProperties): string {
  return styleObjectToCssText(value as StyleRecord);
}

export function resolveExportWrapCss(block: EditorComponent, theme: SiteTheme, project?: SiteProject): string {
  const s = (block.styles || {}) as StyleRecord;
  const stateKeys = collectStateOverriddenKeys(block, project);
  const respKeys = collectResponsiveOverriddenKeys(block, project);
  const excludeKeys = new Set<string>([...stateKeys, ...respKeys]);
  const filtered: StyleRecord = {
    ...s,
    color: (s.color as string | undefined) || sanitizeCssColor(theme.text, '#131416'),
    fontFamily: (s.fontFamily as string | undefined) || sanitizeCssValue(theme.font, 'Inter'),
  };
  return styleObjectToCssText(filtered, {
    excludeKeys: excludeKeys.size > 0 ? excludeKeys : undefined,
  });
}

export function collectResponsiveExportCss(blocks: EditorComponent[], project?: SiteProject): string {
  const breakpoints = sortBreakpointsDescending(getProjectBreakpoints(project)).filter(
    (bp) => bp.enabled !== false
  );
  const lines: string[] = [];
  const flat: EditorComponent[] = [];
  const walk = (list: EditorComponent[]) => {
    for (const b of list) {
      flat.push(b);
      if (b.children?.length) walk(b.children);
    }
  };
  walk(blocks);

  for (const bp of breakpoints) {
    const inner: string[] = [];
    for (const b of flat) {
      const idClass = safeCssId(b.id);
      const bucket = b.responsive?.[bp.id];
      if (bucket && Object.keys(bucket).length) {
        const rules = cssObjectToDeclarationString(bucket);
        if (rules) inner.push(`.cc-b-${idClass}{ ${rules} }`);
      }
    }
    if (inner.length) {
      lines.push(`@media (max-width:${Math.round(bp.maxWidth)}px){ ${inner.join(' ')} }`);
    }
  }
  return lines.join('\n');
}

export function validateStylePatch(patch: Record<string, unknown>): {
  clean: ComponentStyle;
  clearedKeys: string[];
  rejected: Array<{ key: string; reason: string }>;
} {
  const clean: StyleRecord = {};
  const clearedKeys: string[] = [];
  const rejected: Array<{ key: string; reason: string }> = [];

  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === null || v === '') {
      clearedKeys.push(k);
      continue;
    }
    const res = validateStylePropertyValue(k, v);
    if (res.ok && res.value !== undefined && res.value !== '') {
      clean[k] = res.value;
    } else if (!res.ok) {
      rejected.push({ key: k, reason: res.reason || 'Invalid CSS value' });
    }
  }

  return {
    clean: clean as ComponentStyle,
    clearedKeys,
    rejected,
  };
}
