import type { CSSProperties } from 'react';
import type {
  ComponentStyle,
  EditorComponent,
  PreviewDevice,
  RenderMode,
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
import type {
  InteractivePseudoState,
  StylePseudoState,
  StyleRecord,
  StyleSourceInfo,
} from '@/editor/styles/types/style-types';

export interface ResolvedBlockStyle {
  wrap: CSSProperties;
  /** Safe inline style omitting properties overridden by interactive pseudo-states so CSS :hover/:focus wins. */
  domWrap: CSSProperties;
  /** Layout item properties applied to the direct child wrapper inside Flex/Grid containers. */
  itemWrap: CSSProperties;
  /** Scoped class names: `cc-b-<id>` + any assigned `cc-cls-<id>`. */
  surfaceClassName: string;
  /** Keys overridden in any interactive pseudo-state (for target routing). */
  stateOverriddenKeys: Set<string>;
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

export function isBlockHiddenOnDevice(block: EditorComponent, device: PreviewDevice): boolean {
  if (device === 'mobile' && block.hiddenOnMobile) return true;
  if (device === 'tablet' && block.hiddenOnTablet) return true;
  if (device === 'desktop' && block.hiddenOnDesktop) return true;
  return false;
}

/**
 * Pure, non-mutating responsive style inheritance:
 * Assigned style classes (desktop -> tablet -> mobile) ->
 * Block local base styles -> Tablet overrides -> Mobile overrides.
 */
export function resolveResponsiveStyles(
  block: EditorComponent,
  device: PreviewDevice,
  project?: SiteProject | null,
  pseudoState: StylePseudoState = 'normal'
): ComponentStyle {
  const classMap = project ? buildStyleClassLookup(project) : null;
  const classBase = classMap ? resolveClassStylesForBlock(block, classMap, device) : {};

  const localBase = block.styles || {};
  const merged: StyleRecord = {
    ...classBase,
    ...localBase,
  };
  if (device === 'tablet' || device === 'mobile') {
    Object.assign(merged, block.responsive?.tablet || {});
  }
  if (device === 'mobile') {
    Object.assign(merged, block.responsive?.mobile || {});
  }

  if (pseudoState !== 'normal') {
    if (classMap) {
      Object.assign(merged, resolveClassStylesForBlock(block, classMap, device, pseudoState));
    }
    Object.assign(merged, block.stateStyles?.[pseudoState] || {});
    if (device === 'tablet' || device === 'mobile') {
      Object.assign(merged, block.stateStyles?.tablet?.[pseudoState] || {});
    }
    if (device === 'mobile') {
      Object.assign(merged, block.stateStyles?.mobile?.[pseudoState] || {});
    }
  }

  return merged as ComponentStyle;
}

export function resolveBlockStyleSource(
  block: EditorComponent,
  propKey: string,
  device: PreviewDevice,
  project?: SiteProject | null,
  pseudoState: StylePseudoState = 'normal',
  themeDefault?: string | number
): StyleSourceInfo {
  const classMap = project ? buildStyleClassLookup(project) : new Map();
  const tokenMap = project ? buildTokenLookup(project) : new Map();

  const resolveRaw = (val: unknown): string | number | undefined => {
    if (val === undefined || val === null || val === '') return undefined;
    if (typeof val === 'string') {
      const resolved = resolveTokenValue(val, tokenMap);
      return resolved || val;
    }
    return val as string | number;
  };

  if (pseudoState !== 'normal') {
    const stateMob = device === 'mobile' ? block.stateStyles?.mobile?.[pseudoState]?.[propKey] : undefined;
    const stateTab = (device === 'tablet' || device === 'mobile') ? block.stateStyles?.tablet?.[pseudoState]?.[propKey] : undefined;
    const stateBase = block.stateStyles?.[pseudoState]?.[propKey];
    const authoredState = stateMob ?? stateTab ?? stateBase;
    if (authoredState !== undefined && authoredState !== '') {
      return {
        value: resolveRaw(authoredState),
        authoredValue: authoredState,
        source: 'state',
        sourceLabel: `:${pseudoState}`,
        isLocalOverride: true,
        isDeviceOverride: Boolean(stateMob !== undefined || stateTab !== undefined),
        isStateOverride: true,
      };
    }
  }

  const mobVal = device === 'mobile' ? (block.responsive?.mobile as StyleRecord | undefined)?.[propKey] : undefined;
  if (mobVal !== undefined && mobVal !== '') {
    return {
      value: resolveRaw(mobVal),
      authoredValue: mobVal,
      source: 'mobile',
      sourceLabel: 'Mobile',
      isLocalOverride: true,
      isDeviceOverride: true,
      isStateOverride: false,
    };
  }

  const tabVal = (device === 'tablet' || device === 'mobile')
    ? (block.responsive?.tablet as StyleRecord | undefined)?.[propKey]
    : undefined;
  if (tabVal !== undefined && tabVal !== '') {
    return {
      value: resolveRaw(tabVal),
      authoredValue: tabVal,
      source: 'tablet',
      sourceLabel: 'Tablet',
      isLocalOverride: true,
      isDeviceOverride: device === 'tablet',
      isStateOverride: false,
      inheritedFrom: device === 'mobile' ? 'Tablet' : undefined,
    };
  }

  const localVal = (block.styles as StyleRecord | undefined)?.[propKey];
  if (localVal !== undefined && localVal !== '') {
    return {
      value: resolveRaw(localVal),
      authoredValue: localVal,
      source: 'local',
      sourceLabel: 'Local',
      isLocalOverride: true,
      isDeviceOverride: false,
      isStateOverride: false,
      inheritedFrom: device !== 'desktop' ? 'Desktop' : undefined,
    };
  }

  // Class cascade
  const classIds = block.classNames || [];
  for (let i = classIds.length - 1; i >= 0; i -= 1) {
    const cls = classMap.get(classIds[i]);
    if (!cls) continue;
    const clsResolved = resolveClassStylesForBlock(
      { ...block, classNames: [cls.id] },
      classMap,
      device,
      pseudoState === 'normal' ? undefined : pseudoState
    );
    const cv = clsResolved[propKey];
    if (cv !== undefined && cv !== '') {
      return {
        value: resolveRaw(cv),
        authoredValue: cv,
        source: 'class',
        sourceLabel: `.${cls.name}`,
        isLocalOverride: false,
        isDeviceOverride: false,
        isStateOverride: false,
        inheritedFrom: cls.name,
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
    }
  }
  if (project && block.classNames?.length) {
    const map = buildStyleClassLookup(project);
    for (const cid of block.classNames) {
      const cls = map.get(cid);
      if (!cls) continue;
      for (const st of states) {
        scan(cls.states?.[st]);
        scan(cls.responsiveStates?.tablet?.[st]);
        scan(cls.responsiveStates?.mobile?.[st]);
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
  mode,
  isVisible = true,
  forcedState = 'normal',
  inlineFallback = false,
}: {
  block: EditorComponent;
  theme: SiteTheme;
  project?: SiteProject;
  device: PreviewDevice;
  mode: RenderMode;
  isVisible?: boolean;
  forcedState?: StylePseudoState;
  inlineFallback?: boolean;
}): ResolvedBlockStyle {
  const mergedRaw = resolveResponsiveStyles(
    block,
    device,
    project,
    mode === 'editor' ? forcedState : 'normal'
  );
  const { clean } = sanitizeStyleObject(mergedRaw as Record<string, unknown>);

  // Apply safe inline-fallback constraints if rendering directly in editor DOM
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

  // Note: fallback theme color/fontFamily/boxShadow applied when not explicitly set
  const fullWrapRecord: StyleRecord = {
    ...surfaceStyles,
    color: (surfaceStyles.color as string | undefined) || sanitizeCssColor(theme.text, '#131416'),
    fontFamily: (surfaceStyles.fontFamily as string | undefined) || sanitizeCssValue(theme.font, 'Inter'),
    boxShadow: (surfaceStyles.boxShadow as string | undefined) || shadowValue,
    ...animCss,
  };

  // In editor mode, display:none blocks stay subtly outlined via wrapper unless in site mode
  if (mode === 'editor' && fullWrapRecord.display === 'none') {
    delete fullWrapRecord.display;
  }

  const wrap = deduplicateShorthandsForReact(fullWrapRecord);

  // Build domWrap omitting props overridden by interactive pseudo-states (so CSS :hover/:focus wins!)
  const stateOverriddenKeys = collectStateOverriddenKeys(block, project);
  const domRecord: StyleRecord = { ...fullWrapRecord };
  if (stateOverriddenKeys.size > 0) {
    for (const k of stateOverriddenKeys) {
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
    radius,
    btnRadius,
    shadowValue,
    hoverClass,
    hidden: isBlockHiddenOnDevice(block, device),
  };
}

export function cssObjectToDeclarationString(value: CSSProperties): string {
  return styleObjectToCssText(value as StyleRecord);
}

export function resolveExportWrapCss(block: EditorComponent, theme: SiteTheme): string {
  const s = (block.styles || {}) as StyleRecord;
  const stateKeys = collectStateOverriddenKeys(block, undefined);
  const filtered: StyleRecord = {
    ...s,
    color: (s.color as string | undefined) || sanitizeCssColor(theme.text, '#131416'),
    fontFamily: (s.fontFamily as string | undefined) || sanitizeCssValue(theme.font, 'Inter'),
  };
  return styleObjectToCssText(filtered, {
    excludeKeys: stateKeys.size > 0 ? stateKeys : undefined,
  });
}

export function collectResponsiveExportCss(blocks: EditorComponent[]): string {
  const lines: string[] = [];
  for (const b of blocks) {
    const idClass = safeCssId(b.id);
    if (b.responsive?.tablet && Object.keys(b.responsive.tablet).length) {
      const rules = cssObjectToDeclarationString(b.responsive.tablet);
      if (rules) lines.push(`@media (max-width:1024px){ .cc-b-${idClass}{ ${rules} } }`);
    }
    if (b.responsive?.mobile && Object.keys(b.responsive.mobile).length) {
      const rules = cssObjectToDeclarationString(b.responsive.mobile);
      if (rules) lines.push(`@media (max-width:720px){ .cc-b-${idClass}{ ${rules} } }`);
    }
    if (b.children?.length) {
      lines.push(collectResponsiveExportCss(b.children));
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
