import type { CSSProperties } from 'react';
import type {
  ComponentStyle,
  EditorComponent,
  PreviewDevice,
  RenderMode,
  SiteTheme,
} from '@/lib/editor-types';
import { safeCssId, sanitizeCssColor, sanitizeCssValue } from '@/lib/sanitize';

export interface ResolvedBlockStyle {
  wrap: CSSProperties;
  radius: number;
  btnRadius: number;
  shadowValue: string | undefined;
  hoverClass: string;
  hidden: boolean;
}

export function isBlockHiddenOnDevice(block: EditorComponent, device: PreviewDevice): boolean {
  if (device === 'mobile' && block.hiddenOnMobile) return true;
  if (device === 'tablet' && block.hiddenOnTablet) return true;
  if (device === 'desktop' && block.hiddenOnDesktop) return true;
  return false;
}

/**
 * Pure, non-mutating responsive style inheritance:
 * Desktop base styles -> Tablet overrides -> Mobile overrides.
 */
export function resolveResponsiveStyles(block: EditorComponent, device: PreviewDevice): ComponentStyle {
  const baseStyles = block.styles || {};
  if (device === 'tablet') {
    return { ...baseStyles, ...(block.responsive?.tablet || {}) };
  }
  if (device === 'mobile') {
    return {
      ...baseStyles,
      ...(block.responsive?.tablet || {}),
      ...(block.responsive?.mobile || {}),
    };
  }
  return { ...baseStyles };
}

export function resolveBlockStyle({
  block,
  theme,
  device,
  mode,
  isVisible = true,
}: {
  block: EditorComponent;
  theme: SiteTheme;
  device: PreviewDevice;
  mode: RenderMode;
  isVisible?: boolean;
}): ResolvedBlockStyle {
  const s = resolveResponsiveStyles(block, device);

  const shadowValue =
    theme.shadowDepth === 'crisp'
      ? '0 4px 12px rgba(0,0,0,0.08)'
      : theme.shadowDepth === 'soft'
      ? '0 10px 30px rgba(0,0,0,0.07)'
      : undefined;

  const safeThemeRadius = Number.isFinite(Number(theme.radius))
    ? Math.max(0, Math.min(200, Number(theme.radius)))
    : 8;
  const styleRadiusNum = Number(s.borderRadius);
  const radius = Number.isFinite(styleRadiusNum) && s.borderRadius !== undefined && s.borderRadius !== ''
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

  const wrap: CSSProperties = {
    width: sanitizeCssValue(s.width, '') || undefined,
    height: sanitizeCssValue(s.height, '') || undefined,
    minWidth: sanitizeCssValue(s.minWidth, '') || undefined,
    maxWidth: sanitizeCssValue(s.maxWidth, '') || undefined,
    minHeight: sanitizeCssValue(s.minHeight, '') || undefined,
    maxHeight: sanitizeCssValue(s.maxHeight, '') || undefined,
    aspectRatio: sanitizeCssValue(s.aspectRatio, '') || undefined,
    padding: sanitizeCssValue(s.padding, '') || undefined,
    margin: sanitizeCssValue(s.margin, '') || undefined,
    background: sanitizeCssValue(s.background, '') || undefined,
    color: sanitizeCssValue(s.color, '') || sanitizeCssColor(theme.text, '#131416'),
    textAlign: s.textAlign as CSSProperties['textAlign'],
    fontSize: sanitizeCssValue(s.fontSize, '') || undefined,
    border: sanitizeCssValue(s.border, '') || undefined,
    borderRadius: sanitizeCssValue(s.borderRadius, '') || undefined,
    boxShadow: sanitizeCssValue(s.boxShadow, '') || shadowValue,
    fontFamily: sanitizeCssValue(theme.font, 'Inter'),
    ...animCss,
  };

  return {
    wrap,
    radius,
    btnRadius,
    shadowValue,
    hoverClass,
    hidden: isBlockHiddenOnDevice(block, device),
  };
}

export function cssObjectToDeclarationString(value: CSSProperties): string {
  return Object.entries(value)
    .filter(([, v]) => v != null && v !== '')
    .map(([key, v]) => {
      const prop = key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
      const safeVal = sanitizeCssValue(v);
      return safeVal ? `${prop}:${safeVal}` : '';
    })
    .filter(Boolean)
    .join(';');
}

export function resolveExportWrapCss(block: EditorComponent, theme: SiteTheme): string {
  const s = block.styles || {};
  return cssObjectToDeclarationString({
    width: s.width as string | undefined,
    height: s.height as string | undefined,
    minWidth: s.minWidth as string | undefined,
    maxWidth: s.maxWidth as string | undefined,
    minHeight: s.minHeight as string | undefined,
    maxHeight: s.maxHeight as string | undefined,
    aspectRatio: s.aspectRatio as string | undefined,
    padding: s.padding as string | undefined,
    margin: s.margin as string | undefined,
    background: s.background as string | undefined,
    color: (s.color as string | undefined) || sanitizeCssColor(theme.text, '#131416'),
    textAlign: s.textAlign as CSSProperties['textAlign'],
    fontSize: s.fontSize as string | undefined,
    border: s.border as string | undefined,
    borderRadius: s.borderRadius as string | undefined,
    boxShadow: s.boxShadow as string | undefined,
    fontFamily: sanitizeCssValue(theme.font, 'Inter'),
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
