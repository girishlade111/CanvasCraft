import type { SiteProject, SiteTheme } from '@/lib/editor-types';
import {
  safeCssId,
  safeSlug,
  safeVideoEmbedUrl,
  sanitizeAudioUrl,
  sanitizeCssColor,
  sanitizeCssValue,
  sanitizeHtml,
  sanitizeImageUrl,
  sanitizeLinkUrl,
  sanitizeSvg,
  sanitizeWebhookUrl,
} from '@/lib/sanitize';
import { collectResponsiveOverriddenKeys } from '@/editor/rendering/style-resolver';
import { getProjectBreakpoints, sortBreakpointsDescending } from '@/editor/responsive/breakpoints/breakpoint-engine';
import { makeStyleClassCssName } from '@/editor/styles/classes/style-class-engine';
import { styleObjectToCssText } from '@/editor/styles/css-generation/css-generator';
import type { StyleRecord } from '@/editor/styles/types/style-types';
import type { ExportDocument, ExportNode } from '../../core/export-types';

export const escHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const SVG_ICONS: Record<string, string> = {
  sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92Z"/>',
  'arrow-right': '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  'arrow-up': '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  compass: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  'map-pin': '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  maximize: '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" x2="14" y1="3" y2="10"/><line x1="3" x2="10" y1="21" y2="14"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  'check-circle': '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  'alert-triangle': '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  'alert-circle': '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
  menu: '<line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
};

function svgIcon(name: string, size = 16, color = 'currentColor', strokeWidth = 2): string {
  const paths = SVG_ICONS[name.toLowerCase()] || SVG_ICONS.sparkles;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${escHtml(color)}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

function nodeClasses(node: ExportNode): string {
  const classes = ['cc-block', `cc-b-${safeCssId(node.outputId)}`];
  if (node.classNames?.length) {
    for (const cid of node.classNames) {
      classes.push(makeStyleClassCssName(cid));
    }
  }
  if (node.animation?.type && node.animation.type !== 'none') {
    classes.push('cc-anim', `cc-anim-${safeCssId(node.animation.type)}`);
  }
  if (node.animation?.hover && node.animation.hover !== 'none') {
    classes.push(`cc-hover-${safeCssId(node.animation.hover)}`);
  }
  return classes.join(' ');
}

function collectOverriddenKeys(node: ExportNode, project: SiteProject): Set<string> {
  const keys = new Set<string>();
  const scan = (rec?: StyleRecord) => {
    if (!rec) return;
    for (const [k, v] of Object.entries(rec)) {
      if (v !== undefined && v !== null && v !== '') keys.add(k);
    }
  };
  if (node.responsive) {
    for (const bucket of Object.values(node.responsive)) scan(bucket as StyleRecord);
  }
  if (node.classNames?.length && project.styleClasses?.length) {
    const classMap = new Map(project.styleClasses.map((c) => [c.id, c]));
    for (const cid of node.classNames) {
      const cls = classMap.get(cid);
      if (cls?.responsive) {
        for (const bucket of Object.values(cls.responsive)) scan(bucket);
      }
    }
  }
  // State-overridden keys
  const states = ['hover', 'focus', 'focus-visible', 'active', 'disabled'] as const;
  if (node.stateStyles) {
    for (const st of states) {
      scan(node.stateStyles[st]);
      if (node.stateStyles.responsive) {
        for (const bpBucket of Object.values(node.stateStyles.responsive)) {
          scan(bpBucket?.[st]);
        }
      }
    }
  }
  return keys;
}

function wrapStyleForNode(node: ExportNode, theme: SiteTheme, project: SiteProject): string {
  const s = (node.styles || {}) as StyleRecord;
  const exclude = collectOverriddenKeys(node, project);
  const filtered: StyleRecord = {
    ...s,
    color: (s.color as string | undefined) || sanitizeCssColor(theme.text, '#131416'),
    fontFamily: (s.fontFamily as string | undefined) || sanitizeCssValue(theme.font, 'Inter'),
  };
  return styleObjectToCssText(filtered, { excludeKeys: exclude.size ? exclude : undefined });
}

function innerLayoutCssFromNode(
  node: ExportNode,
  defaults: StyleRecord,
  project: SiteProject
): string {
  const s = (node.styles || {}) as StyleRecord;
  const overridden = collectResponsiveOverriddenKeys(node as unknown as Parameters<typeof collectResponsiveOverriddenKeys>[0], project);
  const keys = [
    'display', 'flexDirection', 'flexWrap', 'justifyContent', 'alignItems',
    'alignContent', 'justifyItems', 'gap', 'rowGap', 'columnGap',
    'gridTemplateColumns', 'gridTemplateRows', 'gridAutoColumns',
    'gridAutoRows', 'gridAutoFlow',
  ];
  const merged: StyleRecord = { ...defaults };
  for (const k of keys) {
    if (s[k] !== undefined && s[k] !== '') merged[k] = s[k];
  }
  for (const k of overridden) {
    delete merged[k];
  }
  return styleObjectToCssText(merged);
}

function typographyCssFromNode(node: ExportNode, project: SiteProject): string {
  const s = (node.styles || {}) as StyleRecord;
  const overridden = collectResponsiveOverriddenKeys(node as unknown as Parameters<typeof collectResponsiveOverriddenKeys>[0], project);
  const keys = [
    'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight',
    'letterSpacing', 'wordSpacing', 'textAlign', 'textTransform',
    'textDecorationLine', 'textDecorationStyle', 'textDecorationColor',
    'whiteSpace', 'overflowWrap', 'wordBreak', 'textOverflow',
    'textIndent', 'textShadow', 'color',
  ];
  const picked: StyleRecord = {};
  for (const k of keys) {
    if (overridden.has(k)) continue;
    if (s[k] !== undefined && s[k] !== '') picked[k] = s[k];
  }
  return styleObjectToCssText(picked);
}

export interface StaticRenderContext {
  doc: ExportDocument;
  projectForCss: SiteProject;
  rewriteUrl: (rawUrl: unknown) => string;
  resolveCmsPostUrl: (slug: string) => string;
}

function makeLinkAttrs(rawUrl: unknown, ctx: StaticRenderContext, openInNewTab = false): string {
  const rewritten = ctx.rewriteUrl(rawUrl);
  const safe = escHtml(rewritten);
  const isExternal = /^https?:\/\//i.test(rewritten);
  const targetAttr = openInNewTab ? ' target="_blank"' : '';
  const relAttr = isExternal || openInNewTab ? ' rel="noopener noreferrer"' : '';
  return `href="${safe}"${targetAttr}${relAttr}`;
}

export function renderStaticExportNode(node: ExportNode, ctx: StaticRenderContext): string {
  const p = node.props as Record<string, any>;
  const theme = ctx.doc.theme;
  const project = ctx.projectForCss;
  const w = wrapStyleForNode(node, theme, project);
  const overridden = collectResponsiveOverriddenKeys(node as unknown as Parameters<typeof collectResponsiveOverriddenKeys>[0], project);
  const cls = nodeClasses(node);

  const safeRadius = Number.isFinite(Number(theme.radius)) ? Math.max(0, Math.min(200, Number(theme.radius))) : 8;
  const safeMaxWidth = Number.isFinite(Number(theme.maxWidth)) ? Math.max(200, Math.min(4000, Number(theme.maxWidth))) : 1120;
  const R = `border-radius:${safeRadius}px`;
  const btnRadius = theme.buttonStyle === 'pill' ? '999px' : `${safeRadius}px`;
  const P = sanitizeCssColor(theme.primary, '#1b6c80');
  const M = `${sanitizeCssColor(theme.muted, '#5d5f60')}44`;
  const surface = sanitizeCssColor(theme.surface, '#ffffff');
  const headingFont = sanitizeCssValue(theme.headingFont || theme.font, 'Inter').replace(/['"]/g, '');
  const inner = `max-width:${safeMaxWidth}px;margin:0 auto`;

  const dur = Number.isFinite(Number(node.animation?.durationMs))
    ? Math.max(0, Math.min(60000, Number(node.animation?.durationMs)))
    : 0;
  const delay = Number.isFinite(Number(node.animation?.delayMs))
    ? Math.max(0, Math.min(60000, Number(node.animation?.delayMs)))
    : 0;
  const animStyle = dur ? `transition-duration:${dur}ms;transition-delay:${delay}ms;` : '';
  const fullStyle = [w, animStyle].filter(Boolean).join(';');

  const renderChildren = () => node.children.map((ch) => renderStaticExportNode(ch, ctx)).join('\n');

  switch (node.type) {
    // -----------------------------------------------------------------------
    // STRUCTURE & LAYOUT
    // -----------------------------------------------------------------------
    case 'Section': {
      const maxW = sanitizeCssValue(p.maxWidth || `${safeMaxWidth}px`, `${safeMaxWidth}px`);
      const padY = p.paddingY ? sanitizeCssValue(p.paddingY, '') : '';
      const secStyle = [fullStyle, padY ? `padding-top:${padY};padding-bottom:${padY}` : ''].filter(Boolean).join(';');
      return `<section${p.ariaLabel ? ` aria-label="${escHtml(p.ariaLabel)}"` : ''} class="${cls}" style="${secStyle}"><div class="cc-layout-target" style="max-width:${escHtml(maxW)};margin:0 auto">${renderChildren()}</div></section>`;
    }
    case 'MainContent': {
      const safeId = String(p.idAttr || 'main-content').replace(/[^a-zA-Z0-9_-]/g, '') || 'main-content';
      const maxW = sanitizeCssValue(p.maxWidth || `${safeMaxWidth}px`, `${safeMaxWidth}px`);
      return `<main id="${escHtml(safeId)}" class="${cls}" style="${fullStyle}"><div class="cc-layout-target" style="max-width:${escHtml(maxW)};margin:0 auto">${renderChildren()}</div></main>`;
    }
    case 'Article': {
      const maxW = sanitizeCssValue(p.maxWidth || '760px', '760px');
      return `<article${p.ariaLabel ? ` aria-label="${escHtml(p.ariaLabel)}"` : ''} class="${cls}" style="${fullStyle}"><div class="cc-layout-target" style="max-width:${escHtml(maxW)};margin:0 auto">${renderChildren()}</div></article>`;
    }
    case 'Aside': {
      const width = sanitizeCssValue(p.width || '100%', '100%');
      return `<aside${p.ariaLabel ? ` aria-label="${escHtml(p.ariaLabel)}"` : ''} class="${cls}" style="${fullStyle};width:${escHtml(width)}"><div class="cc-layout-target">${renderChildren()}</div></aside>`;
    }
    case 'Container': {
      const maxW = sanitizeCssValue(p.maxWidth || `${safeMaxWidth}px`, `${safeMaxWidth}px`);
      const layoutCss = innerLayoutCssFromNode(
        node,
        {
          display: 'flex',
          flexDirection: p.direction === 'row' ? 'row' : 'column',
          gap: String(p.gap || '16px'),
          alignItems: String(p.align || 'stretch'),
          justifyContent: String(p.justify || 'flex-start'),
        },
        project
      );
      return `<div class="${cls}" style="${fullStyle}"><div class="cc-layout-target" style="max-width:${escHtml(maxW)};margin:0 auto;${layoutCss}">${renderChildren()}</div></div>`;
    }
    case 'Grid': {
      const cols = Math.max(1, Math.min(12, Number(p.columns) || 3));
      const layoutCss = innerLayoutCssFromNode(
        node,
        {
          display: 'grid',
          gridTemplateColumns: `repeat(${cols},minmax(0,1fr))`,
          gap: String(p.gap || '20px'),
        },
        project
      );
      const gridCls = overridden.has('gridTemplateColumns') ? 'cc-layout-target' : 'cc-grid-cols cc-layout-target';
      return `<div class="${cls}" style="${fullStyle}"><div class="${gridCls}" style="${inner};${layoutCss}">${renderChildren()}</div></div>`;
    }
    case 'Columns': {
      const cols = p.ratio === '2:1' ? '2fr 1fr' : p.ratio === '1:2' ? '1fr 2fr' : '1fr 1fr';
      const layoutCss = innerLayoutCssFromNode(
        node,
        {
          display: 'grid',
          gridTemplateColumns: cols,
          gap: String(p.gap || '24px'),
        },
        project
      );
      const gridCls = overridden.has('gridTemplateColumns') ? 'cc-layout-target' : 'cc-grid-cols cc-layout-target';
      return `<div class="${cls}" style="${fullStyle}"><div class="${gridCls}" style="${inner};${layoutCss}">${renderChildren()}</div></div>`;
    }
    case 'Stack': {
      const layoutCss = innerLayoutCssFromNode(
        node,
        {
          display: 'flex',
          flexDirection: p.direction === 'horizontal' ? 'row' : 'column',
          gap: sanitizeCssValue(p.gap || '16px', '16px'),
          alignItems: sanitizeCssValue(p.align || 'stretch', 'stretch'),
          justifyContent: sanitizeCssValue(p.justify || 'flex-start', 'flex-start'),
          flexWrap: p.wrap ? 'wrap' : 'nowrap',
        },
        project
      );
      return `<div class="${cls}" style="${fullStyle}"><div class="cc-layout-target" style="${layoutCss}">${renderChildren()}</div></div>`;
    }
    case 'SplitLayout': {
      const ratioMap: Record<string, string> = { '30/70': '3fr 7fr', '40/60': '4fr 6fr', '50/50': '1fr 1fr', '60/40': '6fr 4fr', '70/30': '7fr 3fr' };
      const cols = ratioMap[String(p.ratio || '40/60')] || '4fr 6fr';
      const layoutCss = innerLayoutCssFromNode(
        node,
        {
          display: 'grid',
          gridTemplateColumns: cols,
          gap: sanitizeCssValue(p.gap || '32px', '32px'),
        },
        project
      );
      const gridCls = overridden.has('gridTemplateColumns') ? 'cc-layout-target' : 'cc-grid-cols cc-layout-target';
      return `<div class="${cls}" style="${fullStyle}"><div class="${gridCls}" style="${inner};${layoutCss}">${renderChildren()}</div></div>`;
    }
    case 'SidebarLayout': {
      const sbW = sanitizeCssValue(p.sidebarWidth || '260px', '260px');
      const cols = p.sidebarPosition === 'right' ? `minmax(0,1fr) ${sbW}` : `${sbW} minmax(0,1fr)`;
      const layoutCss = innerLayoutCssFromNode(
        node,
        {
          display: 'grid',
          gridTemplateColumns: cols,
          gap: sanitizeCssValue(p.gap || '28px', '28px'),
          alignItems: 'start',
        },
        project
      );
      const gridCls = overridden.has('gridTemplateColumns') ? 'cc-layout-target' : 'cc-grid-cols cc-layout-target';
      return `<div class="${cls}" style="${fullStyle}"><div class="${gridCls}" style="${inner};${layoutCss}">${renderChildren()}</div></div>`;
    }
    case 'Card': {
      const shadow =
        p.elevation === 'crisp'
          ? 'box-shadow:0 8px 24px rgba(15,23,42,0.12);'
          : p.elevation === 'soft'
            ? 'box-shadow:0 2px 12px rgba(15,23,42,0.06);'
            : '';
      return `<div class="${cls}${p.interactiveHover ? ' cc-hover-lift' : ''}" style="${fullStyle};${p.bordered !== false ? `border:1px solid ${M};` : ''}${shadow}${R}"><div class="cc-layout-target">${renderChildren()}</div></div>`;
    }
    case 'StickyContainer':
      return `<div class="${cls}" style="${fullStyle};position:sticky;top:${Number(p.topOffset) || 24}px;z-index:${Math.min(30, Number(p.zIndex) || 10)}"><div class="cc-layout-target">${renderChildren()}</div></div>`;
    case 'ScrollContainer': {
      const horiz = p.axis === 'horizontal';
      const snap = p.snapType && p.snapType !== 'none' ? `scroll-snap-type:${horiz ? 'x' : 'y'} ${escHtml(sanitizeCssValue(p.snapType, 'mandatory'))};` : '';
      return `<div class="${cls}" style="${fullStyle};overflow-x:${horiz ? 'auto' : 'hidden'};overflow-y:${horiz ? 'hidden' : 'auto'};${!horiz ? `max-height:${escHtml(sanitizeCssValue(p.maxHeight || '420px', '420px'))};` : ''}${snap}"><div class="cc-layout-target" style="${horiz ? 'display:flex;gap:16px' : ''}">${renderChildren()}</div></div>`;
    }
    case 'Slot':
      return `<div class="${cls}" data-cc-slot-id="${escHtml(p.slotId || 'slot-main')}" style="${fullStyle}">${renderChildren()}</div>`;
    case 'Hero': {
      const heroImg = sanitizeImageUrl(p.image);
      return `<section class="${cls} cc-hero" style="${fullStyle}"><div class="cc-hero-grid" style="${inner};display:grid;gap:40px;grid-template-columns:${heroImg ? '1.1fr .9fr' : '1fr'};align-items:center"><div><h1 style="font-size:clamp(30px,4.6vw,52px);line-height:1.05;letter-spacing:-.03em;font-weight:600;margin:0;font-family:'${escHtml(headingFont)}',sans-serif">${escHtml(p.title)}</h1><p style="font-size:17px;line-height:1.55;opacity:.78;max-width:48ch;margin:20px 0 28px">${escHtml(p.subtitle)}</p><div style="display:flex;gap:12px;flex-wrap:wrap">${p.buttonLabel ? `<a ${makeLinkAttrs(p.buttonUrl, ctx)} class="cc-btn" style="display:inline-flex;align-items:center;height:42px;padding:0 20px;border-radius:${btnRadius};background:${P};color:#fff;font-size:14px;text-decoration:none">${escHtml(p.buttonLabel)}</a>` : ''}${p.secondaryLabel ? `<a ${makeLinkAttrs(p.secondaryUrl, ctx)} class="cc-btn" style="display:inline-flex;align-items:center;height:42px;padding:0 20px;border-radius:${btnRadius};border:1px solid ${M};font-size:14px;text-decoration:none">${escHtml(p.secondaryLabel)}</a>` : ''}</div></div>${heroImg ? `<img src="${escHtml(heroImg)}" alt="${escHtml(p.title)}" style="width:100%;${R};display:block">` : ''}</div></section>`;
    }
    case 'Divider': {
      const sp = Math.max(0, Math.min(200, Number(p.spacing) || 16));
      return `<div class="${cls}" style="${fullStyle};padding-top:${sp}px;padding-bottom:${sp}px"><div style="${inner};height:1px;background:${M}"></div></div>`;
    }
    case 'Spacer':
      return `<div class="${cls}" aria-hidden="true" style="height:${Math.max(0, Math.min(2000, Number(p.height) || 48))}px;${fullStyle}"></div>`;
    case 'Footer':
      return `<footer class="${cls}" style="${fullStyle}"><div style="${inner};display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;border-top:1px solid ${M};padding-top:24px"><span style="font-size:13px;opacity:.7">${escHtml(p.text)}</span><nav aria-label="Footer navigation" style="display:flex;gap:16px;flex-wrap:wrap">${(p.links || []).map((l: any) => `<a ${makeLinkAttrs(l.url, ctx)} style="font-size:13px">${escHtml(l.label)}</a>`).join('')}</nav></div></footer>`;

    // -----------------------------------------------------------------------
    // NAVIGATION
    // -----------------------------------------------------------------------
    case 'Navbar': {
      const navId = `cc-nav-${safeCssId(node.outputId)}`;
      const logo = theme.logoSvg ? sanitizeSvg(theme.logoSvg) : '';
      return `<header class="${cls}" style="${fullStyle}"><div style="${inner};display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap"><a ${makeLinkAttrs('/', ctx)} style="display:inline-flex;align-items:center;gap:8px;font-size:16px;letter-spacing:-.02em;text-decoration:none;font-weight:700">${logo}${escHtml(p.brand)}</a><button type="button" class="cc-nav-mobile-btn" aria-expanded="false" aria-controls="${navId}" aria-label="Toggle navigation menu" style="align-items:center;justify-content:center;height:36px;padding:0 10px;border-radius:${btnRadius};border:1px solid ${M};background:transparent;color:inherit;cursor:pointer;gap:6px;font-size:13px">${svgIcon('menu', 16)}<span>Menu</span></button><nav id="${navId}" class="cc-nav-links" data-open="false" aria-label="Primary navigation" style="display:flex;gap:18px;flex-wrap:wrap;align-items:center">${(p.links || []).map((l: any) => `<a ${makeLinkAttrs(l.url, ctx)} style="font-size:14px;text-decoration:none">${escHtml(l.label)}</a>`).join('')}${p.showCart ? `<button type="button" class="cc-open-cart" style="height:32px;padding:0 12px;border-radius:${btnRadius};border:1px solid ${M};background:transparent;color:inherit;cursor:pointer;font-size:13px">Cart (<span class="cc-cart-count">0</span>)</button>` : ''}</nav></div></header>`;
    }
    case 'Breadcrumbs':
      return `<div class="${cls}" style="${fullStyle}"><nav aria-label="Breadcrumb" style="${inner}"><ol style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;list-style:none;margin:0;padding:0;font-size:13px">${(p.items || []).map((it: any, idx: number, arr: any[]) => `<li style="display:inline-flex;align-items:center;gap:8px">${idx === arr.length - 1 ? `<strong aria-current="page">${escHtml(it.label)}</strong>` : `<a ${makeLinkAttrs(it.url, ctx)} style="text-decoration:none;opacity:.78">${escHtml(it.label)}</a><span aria-hidden="true" style="opacity:.45">${escHtml(p.separator || '/')}</span>`}</li>`).join('')}</ol></nav></div>`;
    case 'VerticalNav':
      return `<div class="${cls}" style="${fullStyle}"><nav aria-label="${escHtml(p.title || 'Vertical navigation')}" style="${inner}">${p.title ? `<div style="font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;opacity:.65;margin-bottom:10px">${escHtml(p.title)}</div>` : ''}<ul style="list-style:none;margin:0;padding:0;display:grid;gap:6px">${(p.links || []).map((l: any) => `<li><a ${makeLinkAttrs(l.url, ctx)} style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-radius:6px;text-decoration:none;font-size:13.5px"><span>${escHtml(l.label)}</span>${l.badge ? `<span style="font-size:10px;font-weight:600;padding:2px 6px;border-radius:999px;background:${P}1a;color:${P}">${escHtml(l.badge)}</span>` : ''}</a></li>`).join('')}</ul></nav></div>`;
    case 'DropdownMenu':
      return `<div class="${cls} cc-dropdown" style="${fullStyle}"><div style="${inner};position:relative;display:inline-block"><button type="button" class="cc-dd-trigger" aria-expanded="false" aria-haspopup="menu" style="display:inline-flex;align-items:center;gap:6px;height:38px;padding:0 14px;border-radius:${btnRadius};border:1px solid ${M};background:${surface};color:inherit;font-size:13.5px;cursor:pointer"><span>${escHtml(p.label || 'Menu')}</span>${svgIcon('chevron-down', 14)}</button><div class="cc-dd-menu" role="menu" style="display:none;position:absolute;top:calc(100% + 6px);left:0;min-width:230px;z-index:30;background:${surface};border:1px solid ${M};${R};padding:6px;box-shadow:0 10px 28px rgba(15,23,42,0.12)">${(p.items || []).map((it: any) => `<a role="menuitem" ${makeLinkAttrs(it.url, ctx)} style="display:block;padding:8px 10px;border-radius:6px;text-decoration:none;font-size:13px"><div style="font-weight:500">${escHtml(it.label)}</div>${it.description ? `<div style="font-size:11.5px;opacity:.7">${escHtml(it.description)}</div>` : ''}</a>`).join('')}</div></div></div>`;
    case 'MegaMenu': {
      const groups = Array.isArray(p.groups) ? p.groups : [];
      return `<header class="${cls} cc-megamenu" style="${fullStyle}"><div style="${inner}"><div style="display:flex;justify-content:space-between;align-items:center;gap:16px"><strong style="font-size:16px">${escHtml(p.brand || 'Brand')}</strong><button type="button" class="cc-mm-trigger" aria-expanded="false" style="display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:${btnRadius};border:1px solid ${M};background:transparent;color:inherit;font-size:13px;cursor:pointer"><span>Browse All</span>${svgIcon('chevron-down', 14)}</button></div><div class="cc-mm-panel" style="display:none;margin-top:14px;padding-top:14px;border-top:1px solid ${M}"><div class="cc-grid-cols" style="display:grid;gap:20px;grid-template-columns:repeat(${Math.max(1, Math.min(4, groups.length))},minmax(0,1fr))">${groups.map((g: any) => `<div><div style="font-size:12px;font-weight:600;opacity:.7;margin-bottom:8px">${escHtml(g.title)}</div><div style="display:grid;gap:6px">${(g.links || []).map((l: any) => `<a ${makeLinkAttrs(l.url, ctx)} style="font-size:13.5px;text-decoration:none">${escHtml(l.label)}</a>`).join('')}</div></div>`).join('')}</div></div></div></header>`;
    }
    case 'Pagination': {
      const total = Math.max(1, Math.min(20, Number(p.totalPages) || 5));
      const cur = Math.max(1, Math.min(total, Number(p.currentPage) || 1));
      return `<div class="${cls}" style="${fullStyle}"><nav class="cc-pagination" data-total="${total}" data-current="${cur}" data-primary="${escHtml(P)}" aria-label="Pagination" style="${inner};display:flex;flex-wrap:wrap;gap:6px;align-items:center">${p.showLabels !== false ? `<button type="button" class="cc-pg-prev" ${cur <= 1 ? 'disabled' : ''} style="height:34px;padding:0 12px;border-radius:6px;border:1px solid ${M};background:transparent;color:inherit;font-size:12.5px;cursor:pointer">Previous</button>` : ''}${Array.from({ length: total }, (_, i) => i + 1).map((n) => `<a class="cc-pg-num" data-page="${n}" ${makeLinkAttrs(`${p.baseUrl || '#page-'}${n}`, ctx)} ${n === cur ? 'aria-current="page"' : ''} style="display:inline-flex;align-items:center;justify-content:center;height:34px;min-width:34px;padding:0 10px;border-radius:6px;border:1px solid ${n === cur ? P : M};background:${n === cur ? P : 'transparent'};color:${n === cur ? '#fff' : 'inherit'};font-size:12.5px;text-decoration:none">${n}</a>`).join('')}${p.showLabels !== false ? `<button type="button" class="cc-pg-next" ${cur >= total ? 'disabled' : ''} style="height:34px;padding:0 12px;border-radius:6px;border:1px solid ${M};background:transparent;color:inherit;font-size:12.5px;cursor:pointer">Next</button>` : ''}</nav></div>`;
    }
    case 'StepNav': {
      const steps = Array.isArray(p.steps) ? p.steps : [];
      const active = Math.max(1, Number(p.activeStep) || 1);
      return `<div class="${cls}" style="${fullStyle}"><nav aria-label="Steps" class="cc-grid-cols" style="${inner};display:grid;gap:12px;grid-template-columns:repeat(${Math.max(1, Math.min(4, steps.length))},minmax(0,1fr))">${steps.map((s: any, i: number) => {
        const num = i + 1;
        const isCurrent = num === active;
        const isDone = num < active;
        return `<div style="padding:12px;${R};border:1px solid ${isCurrent ? P : M}"><div style="display:flex;align-items:center;gap:8px;margin-bottom:4px"><span style="width:22px;height:22px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:600;background:${isCurrent || isDone ? P : M};color:${isCurrent || isDone ? '#fff' : 'inherit'}">${num}</span><strong style="font-size:13.5px">${escHtml(s.title)}</strong></div>${s.description ? `<p style="margin:0;font-size:12.5px;opacity:.78">${escHtml(s.description)}</p>` : ''}</div>`;
      }).join('')}</nav></div>`;
    }
    case 'TableOfContents':
      return `<div class="${cls}" style="${fullStyle}"><nav aria-label="${escHtml(p.title || 'Table of contents')}" style="${inner};padding:16px;${R};border:1px solid ${M}">${p.title ? `<div style="font-size:13px;font-weight:600;margin-bottom:10px">${escHtml(p.title)}</div>` : ''}<ul style="list-style:none;margin:0;padding:0;display:grid;gap:6px">${(p.items || []).map((it: any) => `<li style="padding-left:${((Number(it.level) || 2) - 1) * 12}px"><a href="#${escHtml(String(it.anchorId || '').replace(/[^a-zA-Z0-9_-]/g, ''))}" style="font-size:13px;text-decoration:none;color:${P}">${escHtml(it.label)}</a></li>`).join('')}</ul></nav></div>`;
    case 'BackToTop':
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner};display:flex;justify-content:${p.align === 'right' ? 'flex-end' : p.align === 'center' ? 'center' : 'flex-start'}"><button type="button" class="cc-back-to-top cc-btn-target" style="display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;border-radius:${btnRadius};border:1px solid ${p.variant === 'solid' ? P : M};background:${p.variant === 'solid' ? P : 'transparent'};color:${p.variant === 'solid' ? '#fff' : 'inherit'};font-size:13px;cursor:pointer">${svgIcon('arrow-up', 14)}<span>${escHtml(p.label || 'Back to top')}</span></button></div></div>`;
    case 'SkipLink': {
      const tid = String(p.targetId || 'main-content').replace(/[^a-zA-Z0-9_-]/g, '') || 'main-content';
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner}"><a href="#${escHtml(tid)}" style="display:inline-block;padding:6px 12px;border-radius:6px;border:1px solid ${P};color:${P};font-size:12.5px;text-decoration:none">${escHtml(p.label || 'Skip to main content')}</a></div></div>`;
    }

    // -----------------------------------------------------------------------
    // CONTENT & TYPOGRAPHY
    // -----------------------------------------------------------------------
    case 'Heading': {
      const tag = p.level === 'h1' ? 'h1' : p.level === 'h3' ? 'h3' : 'h2';
      const size = p.level === 'h1' ? 42 : p.level === 'h3' ? 20 : 30;
      const typo = typographyCssFromNode(node, project);
      const sizeDecl = overridden.has('fontSize') ? '' : `font-size:${size}px;`;
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner}"><${tag} class="cc-typo-target" style="${sizeDecl}line-height:1.15;letter-spacing:-.02em;font-weight:600;margin:0;font-family:'${escHtml(headingFont)}',sans-serif;${typo}">${escHtml(p.text)}</${tag}></div></div>`;
    }
    case 'Text': {
      const typo = typographyCssFromNode(node, project);
      const sizeDecl = overridden.has('fontSize') ? '' : `font-size:${Number(theme.baseFontSize) || 16}px;`;
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner}"><p class="cc-typo-target" style="${sizeDecl}line-height:1.65;max-width:68ch;margin:0;${typo}">${escHtml(p.text)}</p></div></div>`;
    }
    case 'RichText':
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner};line-height:1.65">${sanitizeHtml(p.html)}</div></div>`;
    case 'Icon': {
      const sz = Math.max(12, Math.min(200, Number(p.size) || 28));
      const sw = Math.max(0.5, Math.min(5, Number(p.strokeWidth) || 2));
      const col = sanitizeCssColor(p.color || P, P);
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner}"><span role="img" aria-label="${escHtml(p.label || p.name || 'Icon')}" style="display:inline-flex;align-items:center">${svgIcon(String(p.name || 'sparkles'), sz, col, sw)}</span></div></div>`;
    }
    case 'Badge': {
      const palette: Record<string, { bg: string; fg: string; border: string }> = {
        neutral: { bg: 'rgba(100,116,139,0.12)', fg: sanitizeCssColor(theme.text, '#131416'), border: 'rgba(100,116,139,0.28)' },
        brand: { bg: `${P}18`, fg: P, border: `${P}44` },
        success: { bg: '#ecfdf5', fg: '#047857', border: '#a7f3d0' },
        warning: { bg: '#fffbeb', fg: '#b45309', border: '#fde68a' },
        danger: { bg: '#fef2f2', fg: '#b91c1c', border: '#fecaca' },
      };
      const pal = palette[String(p.variant || 'brand')] || palette.brand;
      const pad = p.size === 'sm' ? '3px 9px' : '5px 12px';
      const fz = p.size === 'sm' ? 11 : 12;
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner}"><span style="display:inline-flex;align-items:center;padding:${pad};border-radius:999px;background:${pal.bg};color:${pal.fg};border:1px solid ${pal.border};font-size:${fz}px;font-weight:600">${escHtml(p.text || 'Badge')}</span></div></div>`;
    }
    case 'TagList':
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner};display:flex;flex-wrap:wrap;gap:${escHtml(sanitizeCssValue(p.gap || '8px', '8px'))}">${(p.tags || []).map((t: string) => `<span style="padding:4px 10px;border-radius:6px;font-size:12px;border:1px solid ${M}">${escHtml(t)}</span>`).join('')}</div></div>`;
    case 'Avatar': {
      const sz = Math.max(20, Math.min(240, Number(p.size) || 56));
      const safeSrc = sanitizeImageUrl(p.src);
      const rad = p.shape === 'rounded' ? `${Math.max(6, safeRadius)}px` : '999px';
      const initials = String(p.name || 'CC').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]?.toUpperCase() || '').join('') || 'A';
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner};display:inline-flex;align-items:center">${safeSrc ? `<img src="${escHtml(safeSrc)}" alt="${escHtml(p.alt || p.name || 'Avatar')}" style="width:${sz}px;height:${sz}px;object-fit:cover;border-radius:${rad};display:block">` : `<span role="img" aria-label="${escHtml(p.alt || p.name || 'Avatar')}" style="display:inline-flex;width:${sz}px;height:${sz}px;border-radius:${rad};background:${P}22;color:${P};align-items:center;justify-content:center;font-weight:600;font-size:${Math.max(12, Math.round(sz * 0.34))}px">${escHtml(initials)}</span>`}</div></div>`;
    }
    case 'Blockquote': {
      const citeHref = p.citationUrl ? ctx.rewriteUrl(p.citationUrl) : '';
      return `<div class="${cls}" style="${fullStyle}"><figure style="${inner}"><blockquote style="margin:0;font-size:20px;line-height:1.45;font-style:italic;max-width:58ch">&ldquo;${escHtml(p.quote || '')}&rdquo;</blockquote>${(p.author || p.citation) ? `<figcaption style="margin-top:10px;font-size:13px;opacity:.78">${p.author ? `<strong>${escHtml(p.author)}</strong>` : ''}${p.citation ? `<span>${p.author ? ': ' : ''}${citeHref && citeHref !== '#' ? `<a href="${escHtml(citeHref)}" rel="noopener noreferrer" style="text-decoration:underline">${escHtml(p.citation)}</a>` : escHtml(p.citation)}</span>` : ''}</figcaption>` : ''}</figure></div>`;
    }
    case 'HighlightText':
      return `<div class="${cls}" style="${fullStyle}"><p style="${inner};font-size:16px;line-height:1.65">${escHtml(p.prefix || '')}<mark style="background:${escHtml(sanitizeCssColor(p.highlightColor || '#fef08a', '#fef08a'))};color:#111827;padding:1px 5px;border-radius:4px">${escHtml(p.highlighted || '')}</mark>${escHtml(p.suffix || '')}</p></div>`;
    case 'CodeBlock': {
      const lines = String(p.code ?? '').split('\n');
      const showNums = Boolean(p.showLineNumbers);
      const renderedCode = showNums
        ? lines.map((line, i) => `<span style="display:flex;gap:12px"><span aria-hidden="true" style="user-select:none;opacity:.4;min-width:22px;text-align:right">${i + 1}</span><span>${escHtml(line || ' ')}</span></span>`).join('\n')
        : escHtml(p.code ?? '');
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner};${R};overflow:hidden;background:#0f172a;color:#e2e8f0"><div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-bottom:1px solid rgba(255,255,255,0.1);font-size:11px"><span style="font-family:monospace;text-transform:uppercase;opacity:.75">${escHtml(p.language || 'text')}</span>${p.showCopyButton !== false ? `<button type="button" class="cc-copy-code" style="background:rgba(255,255,255,0.1);color:#fff;border:0;border-radius:4px;padding:3px 8px;cursor:pointer;font-size:11px">Copy</button>` : ''}</div><pre style="margin:0;padding:12px 14px;overflow-x:auto;font-size:12.5px;line-height:1.55;font-family:ui-monospace,SFMono-Regular,Menlo,monospace"><code>${renderedCode}</code></pre>${p.caption ? `<div style="padding:6px 12px;border-top:1px solid rgba(255,255,255,0.08);font-size:11px;opacity:.7">${escHtml(p.caption)}</div>` : ''}</div></div>`;
    }
    case 'InlineCode':
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner};display:inline-flex;align-items:center;gap:8px;font-size:13px">${p.label ? `<span style="opacity:.75">${escHtml(p.label)}</span>` : ''}<code style="padding:3px 8px;border-radius:5px;border:1px solid ${M};font-family:ui-monospace,monospace;font-size:12px">${escHtml(p.code || '')}</code></div></div>`;
    case 'BulletList': {
      const tag = p.ordered ? 'ol' : 'ul';
      return `<div class="${cls}" style="${fullStyle}"><${tag} style="${inner};padding-left:20px;display:grid;gap:${escHtml(sanitizeCssValue(p.spacing || '8px', '8px'))};list-style-type:${p.ordered ? 'decimal' : 'disc'}">${(p.items || []).map((it: string) => `<li style="font-size:15px;line-height:1.55">${escHtml(it)}</li>`).join('')}</${tag}></div>`;
    }
    case 'DefinitionList':
      return `<div class="${cls}" style="${fullStyle}"><dl style="${inner};display:grid;gap:12px">${(p.items || []).map((it: any) => `<div style="padding-bottom:10px;border-bottom:1px solid ${M}"><dt style="font-weight:600;font-size:14px">${escHtml(it.term)}</dt><dd style="margin:4px 0 0;font-size:14px;opacity:.85">${escHtml(it.description)}</dd></div>`).join('')}</dl></div>`;
    case 'TextLink':
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner}"><a ${makeLinkAttrs(p.url, ctx, Boolean(p.openInNewTab))} style="color:${P};text-decoration:${p.underline !== false ? 'underline' : 'none'};text-underline-offset:4px;font-size:15px;font-weight:500">${escHtml(p.label || 'Link')}</a></div></div>`;
    case 'StatusIndicator': {
      const dots: Record<string, string> = { online: '#10b981', busy: '#f59e0b', maintenance: '#3b82f6', offline: '#6b7280' };
      const dot = dots[String(p.status || 'online')] || '#10b981';
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner};display:inline-flex;align-items:center;gap:8px;font-size:13px"><span aria-hidden="true" style="width:9px;height:9px;border-radius:999px;background:${dot};display:inline-block"></span><span>${escHtml(p.label || '')}</span></div></div>`;
    }
    case 'ProgressBar': {
      const max = Math.max(1, Number(p.max) || 100);
      const val = Math.max(0, Math.min(max, Number(p.value) || 0));
      const pct = Math.round((val / max) * 100);
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner}"><div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px"><span>${escHtml(p.label || '')}</span>${p.showPercent !== false ? `<strong>${pct}%</strong>` : ''}</div><div role="progressbar" aria-label="${escHtml(p.label || 'Progress')}" aria-valuenow="${val}" aria-valuemin="0" aria-valuemax="${max}" style="height:10px;border-radius:999px;background:${M};overflow:hidden"><div style="width:${pct}%;height:100%;background:${P};border-radius:999px"></div></div></div></div>`;
    }
    case 'Table':
      return `<section class="${cls}" style="${fullStyle}"><div style="${inner};overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr>${(p.headers || []).map((h: string) => `<th style="text-align:left;padding:10px 12px;border-bottom:2px solid ${M}">${escHtml(h)}</th>`).join('')}</tr></thead><tbody>${(p.rows || []).map((row: string[]) => `<tr>${(row || []).map((cell) => `<td style="padding:10px 12px;border-bottom:1px solid ${M}">${escHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
    case 'Button': {
      const s = (node.styles || {}) as StyleRecord;
      const pickedBtn: StyleRecord = {
        background: s.background,
        backgroundColor: s.backgroundColor,
        backgroundImage: s.backgroundImage,
        color: s.color,
        borderRadius: s.borderRadius,
        borderWidth: s.borderWidth,
        borderStyle: s.borderStyle,
        borderColor: s.borderColor,
        boxShadow: s.boxShadow,
        fontSize: s.fontSize,
        fontWeight: s.fontWeight,
        fontFamily: s.fontFamily,
        padding: s.padding,
        opacity: s.opacity,
        transform: s.transform,
        transition: s.transition,
      };
      for (const k of overridden) delete pickedBtn[k];
      const btnCss = styleObjectToCssText(pickedBtn);
      const isOutline = p.variant === 'outline' || theme.buttonStyle === 'outline';
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner}"><a ${makeLinkAttrs(p.url, ctx)} class="cc-btn cc-btn-target" style="display:inline-flex;align-items:center;height:42px;padding:0 20px;border-radius:${btnRadius};background:${isOutline ? 'transparent' : P};color:${isOutline ? P : '#fff'};border:1px solid ${P};font-size:14px;text-decoration:none;${btnCss}">${escHtml(p.label)}</a></div></div>`;
    }

    // -----------------------------------------------------------------------
    // MEDIA
    // -----------------------------------------------------------------------
    case 'Image': {
      const imgSrc = sanitizeImageUrl(p.src);
      const hasHeight = Boolean(node.styles?.height);
      const fit = sanitizeCssValue(node.styles?.objectFit, '');
      const pos = sanitizeCssValue(node.styles?.objectPosition, '');
      const imgStyle = `width:100%;${hasHeight ? `height:${p.caption ? 'calc(100% - 26px)' : '100%'};object-fit:${fit || 'cover'};` : fit ? `object-fit:${fit};` : ''}${pos ? `object-position:${pos};` : ''}${node.styles?.aspectRatio ? `aspect-ratio:${escHtml(sanitizeCssValue(node.styles.aspectRatio))};object-fit:${fit || 'cover'};` : ''}${node.styles?.borderRadius ? `border-radius:${escHtml(sanitizeCssValue(node.styles.borderRadius))};` : R};display:block`;
      const srcsetAttr = p._packagedSrcset ? ` srcset="${escHtml(p._packagedSrcset)}"` : '';
      const sizesAttr = p._packagedSizes ? ` sizes="${escHtml(p._packagedSizes)}"` : '';
      let imgTag = imgSrc
        ? `<img src="${escHtml(imgSrc)}"${srcsetAttr}${sizesAttr} alt="${escHtml(p.alt || '')}" loading="lazy" style="${imgStyle}">`
        : '';
      if (imgTag && node.responsiveMedia) {
        const bps = sortBreakpointsDescending(getProjectBreakpoints(project))
          .filter((bp) => bp.enabled !== false)
          .slice()
          .reverse();
        const sources: string[] = [];
        for (const bp of bps) {
          const entry = node.responsiveMedia[bp.id];
          if (!entry) continue;
          const safeSingle = entry.src ? sanitizeImageUrl(entry.src) : '';
          const srcSet = entry.srcset?.trim() || safeSingle;
          if (!srcSet) continue;
          const sAttr = entry.sizes ? ` sizes="${escHtml(entry.sizes)}"` : '';
          sources.push(`<source media="(max-width: ${Math.round(bp.maxWidth)}px)" srcset="${escHtml(srcSet)}"${sAttr}>`);
        }
        if (sources.length > 0) {
          imgTag = `<picture>${sources.join('')}${imgTag}</picture>`;
        }
      }
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner};${hasHeight ? 'height:100%' : ''}">${imgTag}${p.caption ? `<p style="font-size:12px;opacity:.7;margin-top:10px">${escHtml(p.caption)}</p>` : ''}</div></div>`;
    }
    case 'Gallery':
      return `<section id="work" class="${cls}" style="${fullStyle}"><div class="cc-gallery" style="${inner};display:grid;grid-template-columns:repeat(${Math.max(1, Math.min(8, Number(p.columns) || 3))},minmax(0,1fr));gap:12px">${(p.images || []).map((i: any) => {
        const s = sanitizeImageUrl(i.src);
        return s ? `<img src="${escHtml(s)}" alt="${escHtml(i.alt || '')}" loading="lazy" style="width:100%;aspect-ratio:4/3;object-fit:cover;${R}">` : '';
      }).join('')}</div></section>`;
    case 'Carousel': {
      const slides = Array.isArray(p.slides) ? p.slides : [];
      return `<section class="${cls}" style="${fullStyle}"><div class="cc-carousel" data-autoplay="${p.autoplay ? 'true' : 'false'}" role="region" aria-roledescription="carousel" aria-label="Image carousel" style="${inner};position:relative;overflow:hidden;border:1px solid ${M};${R}">${slides.map((sl: any, idx: number) => {
        const s = sanitizeImageUrl(sl.src);
        return `<div class="cc-slide" role="group" aria-roledescription="slide" aria-label="Slide ${idx + 1} of ${slides.length}" style="display:${idx === 0 ? 'block' : 'none'}">${s ? `<img src="${escHtml(s)}" alt="${escHtml(sl.title || '')}" style="width:100%;max-height:440px;object-fit:cover;display:block">` : ''}<div style="padding:14px;background:${surface}"><strong>${escHtml(sl.title || '')}</strong><p style="margin:4px 0 0;font-size:13px;opacity:.75">${escHtml(sl.caption || '')}</p></div></div>`;
      }).join('')}<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 14px;background:${surface};border-top:1px solid ${M}"><div style="display:flex;gap:8px"><button type="button" class="cc-car-prev" style="padding:6px 12px;border:1px solid ${M};background:${surface};${R};cursor:pointer;font-size:12.5px">Prev</button><button type="button" class="cc-car-next" style="padding:6px 12px;border:1px solid ${M};background:${surface};${R};cursor:pointer;font-size:12.5px">Next</button></div><div class="cc-car-dots" style="display:flex;gap:6px">${slides.map((_: unknown, idx: number) => `<button type="button" class="cc-car-dot" data-slide="${idx}" aria-label="Go to slide ${idx + 1}" aria-pressed="${idx === 0 ? 'true' : 'false'}" style="width:10px;height:10px;border-radius:999px;border:0;background:${idx === 0 ? P : M};cursor:pointer;padding:0"></button>`).join('')}</div></div></div></section>`;
    }
    case 'Video': {
      const embed = safeVideoEmbedUrl(p.url);
      const hasHeight = Boolean(node.styles?.height);
      const vStyle = hasHeight ? `width:100%;height:100%;border:0;${R}` : `width:100%;aspect-ratio:16/9;border:0;${R}`;
      return `<section class="${cls}" style="${fullStyle}"><div style="${inner};${hasHeight ? 'height:100%' : ''}">${embed ? `<iframe src="${escHtml(embed)}" title="Embedded video" sandbox="allow-scripts allow-same-origin allow-presentation" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen style="${vStyle}"></iframe>` : `<div style="${hasHeight ? 'height:100%' : 'aspect-ratio:16/9'};display:grid;place-items:center;border:1px dashed ${M};${R};opacity:.7">No valid YouTube or Vimeo video URL provided.</div>`}</div></section>`;
    }
    case 'Audio': {
      const audioSrc = sanitizeAudioUrl(p.src);
      return `<section class="${cls}" style="${fullStyle}"><div style="${inner};padding:20px;border:1px solid ${M};${R};background:${surface}"><strong style="display:block;font-size:15px">${escHtml(p.title)}</strong><span style="display:block;font-size:12px;opacity:.7;margin:4px 0 12px">${escHtml(p.artist)}</span>${audioSrc ? `<audio controls src="${escHtml(audioSrc)}" style="width:100%"></audio>` : '<p style="font-size:12px;opacity:.65">No valid audio URL provided.</p>'}</div></section>`;
    }
    case 'Figure': {
      const src = sanitizeImageUrl(p.src);
      const ratio = p.aspectRatio && p.aspectRatio !== 'auto' ? sanitizeCssValue(p.aspectRatio, '') : '';
      return `<div class="${cls}" style="${fullStyle}"><figure style="${inner}">${src ? `<img src="${escHtml(src)}" alt="${escHtml(p.alt || '')}" loading="lazy" style="width:100%;${ratio ? `aspect-ratio:${escHtml(ratio)};object-fit:cover;` : ''}${R};display:block">` : ''}${p.caption ? `<figcaption style="margin-top:8px;font-size:13px;opacity:.75">${escHtml(p.caption)}</figcaption>` : ''}</figure></div>`;
    }
    case 'ImageCard': {
      const src = sanitizeImageUrl(p.src);
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner};${R};border:1px solid ${M};background:${surface};overflow:hidden">${src ? `<img src="${escHtml(src)}" alt="${escHtml(p.alt || p.title || '')}" loading="lazy" style="width:100%;height:220px;object-fit:cover;display:block">` : ''}<div style="padding:20px"><h3 style="margin:0 0 8px;font-size:18px">${escHtml(p.title || '')}</h3>${p.description ? `<p style="margin:0 0 14px;font-size:14px;opacity:.8">${escHtml(p.description)}</p>` : ''}${p.ctaLabel ? `<a ${makeLinkAttrs(p.ctaUrl, ctx)} style="font-size:13.5px;font-weight:600;color:${P};text-decoration:none">${escHtml(p.ctaLabel)} -&gt;</a>` : ''}</div></div></div>`;
    }
    case 'BeforeAfter': {
      const bSrc = sanitizeImageUrl(p.beforeSrc);
      const aSrc = sanitizeImageUrl(p.afterSrc);
      const pos = Math.max(5, Math.min(95, Number(p.initialPosition) || 50));
      const rid = `ba-${safeCssId(node.outputId)}`;
      return `<div class="${cls} cc-before-after-wrap" style="${fullStyle}"><div style="${inner}"><div class="cc-before-after" style="position:relative;aspect-ratio:16/9;overflow:hidden;${R};user-select:none;background:#111827">${aSrc ? `<img src="${escHtml(aSrc)}" alt="${escHtml(p.afterAlt || 'After')}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : ''}${bSrc ? `<div class="cc-ba-before" style="position:absolute;inset:0;clip-path:inset(0 ${100 - pos}% 0 0)"><img src="${escHtml(bSrc)}" alt="${escHtml(p.beforeAlt || 'Before')}" style="width:100%;height:100%;object-fit:cover"></div>` : ''}<div class="cc-ba-divider" aria-hidden="true" style="position:absolute;top:0;bottom:0;left:${pos}%;width:2px;background:#ffffff;box-shadow:0 0 8px rgba(0,0,0,0.4)"></div>${p.beforeLabel ? `<span style="position:absolute;top:12px;left:12px;padding:3px 8px;border-radius:4px;background:rgba(0,0,0,0.65);color:#fff;font-size:11px">${escHtml(p.beforeLabel)}</span>` : ''}${p.afterLabel ? `<span style="position:absolute;top:12px;right:12px;padding:3px 8px;border-radius:4px;background:rgba(0,0,0,0.65);color:#fff;font-size:11px">${escHtml(p.afterLabel)}</span>` : ''}</div><div style="margin-top:10px;display:flex;align-items:center;gap:10px"><label for="${rid}" class="cc-ba-label" style="font-size:12px;opacity:.75">Comparison (${pos}%)</label><input id="${rid}" type="range" class="cc-ba-range" min="5" max="95" value="${pos}" aria-label="Before and after comparison position" style="flex:1;accent-color:${P}"></div></div></div>`;
    }
    case 'ImageLightbox': {
      const src = sanitizeImageUrl(p.src);
      return `<div class="${cls} cc-lightbox-wrap" style="${fullStyle}"><div style="${inner}">${src ? `<button type="button" class="cc-lb-trigger" style="position:relative;display:block;width:100%;padding:0;border:0;background:transparent;cursor:pointer;text-align:left"><img src="${escHtml(src)}" alt="${escHtml(p.alt || '')}" style="width:100%;${R};display:block"><span style="position:absolute;bottom:12px;right:12px;display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:6px;background:rgba(0,0,0,0.72);color:#fff;font-size:11.5px">${svgIcon('maximize', 12, '#fff')}<span>${escHtml(p.zoomLabel || 'Expand')}</span></span></button>` : ''}${p.caption ? `<p style="margin-top:8px;font-size:13px;opacity:.75">${escHtml(p.caption)}</p>` : ''}${src ? `<div class="cc-lb-modal" role="dialog" aria-modal="true" aria-label="${escHtml(p.alt || 'Expanded image')}" style="display:none;position:fixed;inset:0;z-index:70;background:rgba(0,0,0,0.82);align-items:center;justify-content:center;padding:24px"><div class="cc-lb-content" style="position:relative;max-width:960px;width:100%"><button type="button" class="cc-lb-close" aria-label="Close lightbox" style="position:absolute;top:-38px;right:0;background:transparent;border:0;color:#fff;cursor:pointer;font-size:18px;padding:4px">${svgIcon('x', 20, '#fff')}</button><img src="${escHtml(src)}" alt="${escHtml(p.alt || '')}" style="width:100%;max-height:80vh;object-fit:contain;border-radius:8px;display:block"></div></div>` : ''}</div></div>`;
    }
    case 'MasonryGallery':
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner};column-count:${Math.max(1, Math.min(6, Number(p.columns) || 3))};column-gap:${escHtml(sanitizeCssValue(p.gap || '14px', '14px'))}">${(p.images || []).map((img: any) => { const s = sanitizeImageUrl(img.src); return s ? `<div style="break-inside:avoid;margin-bottom:14px"><img src="${escHtml(s)}" alt="${escHtml(img.alt || '')}" loading="lazy" style="width:100%;${R};display:block">${img.caption ? `<div style="font-size:12px;opacity:.72;margin-top:4px">${escHtml(img.caption)}</div>` : ''}</div>` : ''; }).join('')}</div></div>`;
    case 'LogoGrid':
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner}">${p.title ? `<p style="margin:0 0 16px;text-align:center;font-size:12px;font-weight:600;text-transform:uppercase;opacity:.65">${escHtml(p.title)}</p>` : ''}<div class="cc-grid-cols" style="display:grid;gap:14px;grid-template-columns:repeat(${Math.max(2, Math.min(6, Number(p.columns) || 4))},minmax(0,1fr))">${(p.logos || []).map((lg: any) => { const lsrc = sanitizeImageUrl(lg.src); return `<div style="padding:14px 16px;${R};border:1px solid ${M};display:flex;align-items:center;justify-content:center;min-height:58px;font-weight:600;font-size:14px">${lsrc ? `<img src="${escHtml(lsrc)}" alt="${escHtml(lg.name || '')}" style="max-height:32px;max-width:100%;object-fit:contain">` : escHtml(lg.name)}</div>`; }).join('')}</div></div></div>`;
    case 'FileDownload':
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner};padding:18px;${R};border:1px solid ${M};background:${surface};display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap"><div><strong>${escHtml(p.title || '')}</strong>${p.description ? `<p style="margin:4px 0 6px;font-size:13px;opacity:.78">${escHtml(p.description)}</p>` : ''}<div style="font-size:12px;opacity:.65;font-family:monospace">${escHtml(p.fileName || '')}${p.fileType ? ` (${escHtml(p.fileType)})` : ''}${p.fileSize ? ` - ${escHtml(p.fileSize)}` : ''}</div></div><a ${makeLinkAttrs(p.url, ctx)} ${p.fileName ? `download="${escHtml(p.fileName)}"` : ''} style="display:inline-flex;align-items:center;gap:6px;height:38px;padding:0 16px;border-radius:${btnRadius};background:${P};color:#fff;font-size:13px;text-decoration:none">${svgIcon('download', 14, '#fff')}<span>Download</span></a></div></div>`;

    // -----------------------------------------------------------------------
    // INTERACTIVE
    // -----------------------------------------------------------------------
    case 'Tabs': {
      const tabItems = Array.isArray(p.tabs) ? p.tabs : [];
      const groupId = safeCssId(node.outputId);
      return `<section class="${cls}" style="${fullStyle}"><div class="cc-tabs" data-primary="${escHtml(P)}" style="${inner}"><div role="tablist" style="display:flex;gap:8px;border-bottom:1px solid ${M};margin-bottom:16px;flex-wrap:wrap">${tabItems.map((t: any, idx: number) => `<button type="button" role="tab" id="tab-${groupId}-${idx}" aria-controls="panel-${groupId}-${idx}" aria-selected="${idx === 0 ? 'true' : 'false'}" class="cc-tab-btn" data-tab="${idx}" style="padding:8px 14px;border:0;border-bottom:2px solid ${idx === 0 ? P : 'transparent'};background:transparent;color:inherit;cursor:pointer;font-weight:${idx === 0 ? 600 : 400}">${escHtml(t.title)}</button>`).join('')}</div>${tabItems.map((t: any, idx: number) => `<div role="tabpanel" id="panel-${groupId}-${idx}" aria-labelledby="tab-${groupId}-${idx}" class="cc-tab-panel" data-tab="${idx}" ${idx === 0 ? '' : 'hidden'} style="display:${idx === 0 ? 'block' : 'none'};font-size:15px;line-height:1.6">${escHtml(t.content)}</div>`).join('')}</div></section>`;
    }
    case 'Accordion':
    case 'FAQ':
      return `<section class="${cls}" style="${fullStyle}"><div style="${inner}">${(p.items || []).map((i: any) => `<details style="border-bottom:1px solid ${M};padding:16px 0"><summary style="cursor:pointer;font-size:15px;font-weight:500">${escHtml(i.question)}</summary><p style="font-size:14px;line-height:1.6;opacity:.75;margin:12px 0 0">${escHtml(i.answer)}</p></details>`).join('')}</div></section>`;
    case 'Tooltip': {
      const tipId = `cc-tip-${safeCssId(node.outputId)}`;
      return `<div class="${cls} cc-tooltip-wrap" style="${fullStyle}"><div style="${inner};position:relative;display:inline-block"><button type="button" class="cc-tip-trigger" aria-describedby="${tipId}" style="padding:6px 12px;border-radius:${btnRadius};border:1px solid ${M};background:${surface};color:inherit;font-size:13px;cursor:pointer">${escHtml(p.triggerLabel || 'Info')}</button><div id="${tipId}" role="tooltip" class="cc-tip-panel" style="display:none;position:absolute;bottom:calc(100% + 6px);left:0;z-index:35;max-width:260px;padding:8px 10px;border-radius:6px;background:#0f172a;color:#f8fafc;font-size:12px;line-height:1.4">${escHtml(p.content || '')}</div></div></div>`;
    }
    case 'Popover':
      return `<div class="${cls} cc-disclosure" style="${fullStyle}"><div style="${inner};position:relative;display:inline-block"><button type="button" class="cc-disc-btn" aria-expanded="false" style="height:36px;padding:0 14px;border-radius:${btnRadius};border:1px solid ${M};background:${surface};color:inherit;font-size:13px;cursor:pointer">${escHtml(p.triggerLabel || 'Details')}</button><div class="cc-disc-panel" role="dialog" aria-label="${escHtml(p.title || 'Popover')}" style="display:none;position:absolute;top:calc(100% + 8px);left:0;width:280px;z-index:40;padding:14px;${R};border:1px solid ${M};background:${surface};box-shadow:0 10px 28px rgba(15,23,42,0.14)"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><strong style="font-size:13.5px">${escHtml(p.title || '')}</strong><button type="button" class="cc-disc-close" aria-label="Close popover" style="background:transparent;border:0;cursor:pointer;color:inherit">${svgIcon('x', 14)}</button></div><p style="margin:0;font-size:12.5px;line-height:1.5;opacity:.85">${escHtml(p.body || '')}</p></div></div></div>`;
    case 'Dialog':
    case 'Popup': {
      const ctaUrl = p.ctaUrl ? ctx.rewriteUrl(p.ctaUrl) : '';
      return `<div class="${cls} cc-disclosure" style="${fullStyle}"><div style="${inner}"><button type="button" class="cc-disc-btn cc-btn-target" aria-expanded="false" style="height:40px;padding:0 18px;border-radius:${btnRadius};border:1px solid ${P};background:${P};color:#fff;font-size:13.5px;cursor:pointer">${escHtml(p.triggerLabel || 'Open')}</button><div class="cc-disc-panel cc-modal-backdrop" role="dialog" aria-modal="true" aria-label="${escHtml(p.title || 'Dialog')}" style="display:none;position:fixed;inset:0;z-index:60;background:rgba(15,23,42,0.55);align-items:center;justify-content:center;padding:20px"><div class="cc-modal-card" style="max-width:440px;width:100%;padding:24px;${R};background:${surface};border:1px solid ${M}"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><h3 style="margin:0;font-size:18px;font-weight:600">${escHtml(p.title || '')}</h3><button type="button" class="cc-disc-close" aria-label="Close dialog" style="background:transparent;border:0;cursor:pointer;color:inherit">${svgIcon('x', 16)}</button></div><p style="margin:0 0 18px;font-size:14px;line-height:1.55;opacity:.85">${escHtml(p.body || '')}</p><div style="display:flex;gap:10px">${p.ctaLabel && ctaUrl && ctaUrl !== '#' ? `<a href="${escHtml(ctaUrl)}" style="display:inline-flex;align-items:center;height:36px;padding:0 16px;border-radius:${btnRadius};background:${P};color:#fff;font-size:13px;text-decoration:none">${escHtml(p.ctaLabel)}</a>` : ''}<button type="button" class="cc-disc-close" style="height:36px;padding:0 16px;border-radius:${btnRadius};border:1px solid ${M};background:transparent;color:inherit;font-size:13px;cursor:pointer">${escHtml(p.confirmLabel || 'Close')}</button></div></div></div></div></div>`;
    }
    case 'Drawer': {
      const isLeft = p.side === 'left';
      return `<div class="${cls} cc-disclosure" style="${fullStyle}"><div style="${inner}"><button type="button" class="cc-disc-btn cc-btn-target" aria-expanded="false" style="height:38px;padding:0 16px;border-radius:${btnRadius};border:1px solid ${M};background:${surface};color:inherit;font-size:13px;cursor:pointer">${escHtml(p.triggerLabel || 'Open Drawer')}</button><div class="cc-disc-panel cc-modal-backdrop" role="dialog" aria-modal="true" aria-label="${escHtml(p.title || 'Drawer')}" style="display:none;position:fixed;inset:0;z-index:60;background:rgba(15,23,42,0.45);justify-content:${isLeft ? 'flex-start' : 'flex-end'}"><div class="cc-modal-card" style="width:320px;max-width:88vw;height:100%;padding:24px;background:${surface};border-left:${isLeft ? '0' : `1px solid ${M}`};border-right:${isLeft ? `1px solid ${M}` : '0'}"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><strong style="font-size:16px">${escHtml(p.title || '')}</strong><button type="button" class="cc-disc-close" aria-label="Close drawer" style="background:transparent;border:0;cursor:pointer;color:inherit">${svgIcon('x', 16)}</button></div><p style="margin:0;font-size:14px;line-height:1.6;opacity:.85">${escHtml(p.body || '')}</p></div></div></div></div>`;
    }
    case 'Collapsible':
      return `<div class="${cls}" style="${fullStyle}"><details ${p.defaultOpen ? 'open' : ''} style="${inner};padding:12px 16px;${R};border:1px solid ${M};background:${surface}"><summary style="cursor:pointer;font-weight:500;font-size:14px">${escHtml(p.summary || '')}</summary><p style="margin:10px 0 0;font-size:13.5px;opacity:.84">${escHtml(p.content || '')}</p></details></div>`;
    case 'ToggleSwitch': {
      const checked = Boolean(p.defaultChecked);
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner};display:flex;justify-content:space-between;align-items:center;gap:16px"><div><strong style="font-size:14px">${escHtml(p.label || '')}</strong>${p.description ? `<div style="font-size:12.5px;opacity:.72">${escHtml(p.description)}</div>` : ''}</div><button type="button" class="cc-switch" role="switch" aria-checked="${checked}" aria-label="${escHtml(p.label || 'Toggle')}" data-primary="${escHtml(P)}" data-muted="${escHtml(M)}" style="width:44px;height:24px;border-radius:999px;border:0;padding:2px;background:${checked ? P : M};cursor:pointer;display:flex;align-items:center;justify-content:${checked ? 'flex-end' : 'flex-start'}"><span style="display:block;width:20px;height:20px;border-radius:999px;background:#fff"></span></button></div></div>`;
    }
    case 'SegmentedControl': {
      const options = Array.isArray(p.options) ? p.options : [];
      const activeIdx = Math.max(0, options.findIndex((o: any) => o.value === p.defaultValue));
      const gid = safeCssId(node.outputId);
      return `<div class="${cls} cc-tabs" data-primary="${escHtml(P)}" data-mode="segment" style="${fullStyle}"><div style="${inner}"><div role="tablist" style="display:inline-flex;gap:4px;padding:4px;${R};border:1px solid ${M}">${options.map((o: any, i: number) => `<button type="button" role="tab" id="seg-${gid}-${i}" aria-controls="segp-${gid}-${i}" aria-selected="${i === activeIdx ? 'true' : 'false'}" class="cc-tab-btn" data-tab="${i}" style="padding:6px 14px;border-radius:6px;border:0;background:${i === activeIdx ? surface : 'transparent'};color:inherit;font-weight:${i === activeIdx ? 600 : 400};cursor:pointer;font-size:13px">${escHtml(o.label)}</button>`).join('')}</div>${options.map((o: any, i: number) => `<div role="tabpanel" id="segp-${gid}-${i}" aria-labelledby="seg-${gid}-${i}" class="cc-tab-panel" data-tab="${i}" ${i === activeIdx ? '' : 'hidden'} style="display:${i === activeIdx ? 'block' : 'none'};margin-top:10px;padding:12px;${R};border:1px solid ${M};font-size:13.5px">${escHtml(o.content || '')}</div>`).join('')}</div></div>`;
    }
    case 'AlertBanner': {
      const tones: Record<string, { bg: string; fg: string; border: string; icon: string }> = {
        info: { bg: '#eff6ff', fg: '#1e40af', border: '#bfdbfe', icon: 'info' },
        success: { bg: '#ecfdf5', fg: '#065f46', border: '#a7f3d0', icon: 'check-circle' },
        warning: { bg: '#fffbeb', fg: '#92400e', border: '#fde68a', icon: 'alert-triangle' },
        error: { bg: '#fef2f2', fg: '#991b1b', border: '#fecaca', icon: 'alert-circle' },
      };
      const tone = tones[String(p.variant || 'info')] || tones.info;
      return `<div class="${cls} cc-dismissible" style="${fullStyle}"><div role="status" style="${inner};padding:12px 16px;${R};border:1px solid ${tone.border};background:${tone.bg};color:${tone.fg};display:flex;align-items:flex-start;justify-content:space-between;gap:12px"><div style="display:flex;gap:10px;align-items:flex-start">${svgIcon(tone.icon, 18, tone.fg)}<div>${p.title ? `<strong style="font-size:13.5px;display:block">${escHtml(p.title)}</strong>` : ''}${p.message ? `<div style="font-size:13px;margin-top:2px">${escHtml(p.message)}</div>` : ''}</div></div>${p.dismissible !== false ? `<button type="button" class="cc-dismiss-btn" aria-label="Dismiss alert" style="background:transparent;border:0;color:inherit;cursor:pointer;padding:2px">${svgIcon('x', 15)}</button>` : ''}</div></div>`;
    }
    case 'Stepper': {
      const steps = Array.isArray(p.steps) ? p.steps : [];
      const initIdx = Math.max(0, Math.min(steps.length - 1, (Number(p.initialStep) || 1) - 1));
      return `<div class="${cls} cc-stepper" data-step="${initIdx}" data-primary="${escHtml(P)}" data-muted="${escHtml(M)}" style="${fullStyle}"><div style="${inner};padding:20px;${R};border:1px solid ${M};background:${surface}"><div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px">${steps.map((s: any, i: number) => `<button type="button" class="cc-step-tab" data-step="${i}" style="padding:5px 11px;border-radius:999px;border:1px solid ${i === initIdx ? P : M};background:${i === initIdx ? P : 'transparent'};color:${i === initIdx ? '#fff' : 'inherit'};font-size:12px;cursor:pointer">${i + 1}. ${escHtml(s.title)}</button>`).join('')}</div>${steps.map((s: any, i: number) => `<p class="cc-step-panel" data-step="${i}" style="display:${i === initIdx ? 'block' : 'none'};margin:0 0 14px;font-size:14px;line-height:1.55">${escHtml(s.content)}</p>`).join('')}<div style="display:flex;gap:8px"><button type="button" class="cc-step-prev" ${initIdx <= 0 ? 'disabled' : ''} style="height:32px;padding:0 12px;border-radius:6px;border:1px solid ${M};background:transparent;color:inherit;font-size:12px;cursor:pointer">Back</button><button type="button" class="cc-step-next" ${initIdx >= steps.length - 1 ? 'disabled' : ''} style="height:32px;padding:0 12px;border-radius:6px;border:0;background:${P};color:#fff;font-size:12px;cursor:pointer">Next step</button></div></div></div>`;
    }

    // -----------------------------------------------------------------------
    // CONVERSION & MARKETING
    // -----------------------------------------------------------------------
    case 'Features':
      return `<section id="features" class="${cls}" style="${fullStyle}"><div style="${inner};display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:32px">${(p.items || []).map((i: any) => `<div><div style="width:28px;height:2px;background:${P};margin-bottom:16px"></div><h3 style="font-size:18px;font-weight:500;margin:0 0 8px">${escHtml(i.title)}</h3><p style="font-size:14px;line-height:1.6;opacity:.75;margin:0">${escHtml(i.text)}</p></div>`).join('')}</div></section>`;
    case 'Pricing':
      return `<section id="pricing" class="${cls}" style="${fullStyle}"><div style="${inner};display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px">${(p.plans || []).map((plan: any) => `<div style="border:1px solid ${plan.highlighted ? P : M};${R};padding:24px;background:${surface}"><div style="font-size:14px;font-weight:500">${escHtml(plan.name)}</div><div style="font-size:34px;font-weight:600;letter-spacing:-.03em;margin:12px 0 20px">${escHtml(plan.price)}</div><ul style="list-style:none;padding:0;margin:0 0 24px;font-size:14px;line-height:1.9">${String(plan.features || '').split('\n').filter(Boolean).map((f) => `<li>${escHtml(f)}</li>`).join('')}</ul><a ${makeLinkAttrs(plan.url, ctx)} class="cc-btn" style="display:inline-flex;align-items:center;height:38px;padding:0 16px;border-radius:${btnRadius};background:${P};color:#fff;font-size:13px;text-decoration:none">${escHtml(plan.cta)}</a></div>`).join('')}</div></section>`;
    case 'Testimonial':
      return `<section class="${cls}" style="${fullStyle}"><div style="${inner}"><blockquote style="margin:0;font-size:24px;line-height:1.35;letter-spacing:-.02em;max-width:44ch">&ldquo;${escHtml(p.quote)}&rdquo;</blockquote><p style="font-size:13px;opacity:.7;margin-top:20px">${escHtml(p.author)}${p.role ? ` | ${escHtml(p.role)}` : ''}</p></div></section>`;
    case 'StatsCounter':
      return `<section class="${cls}" style="${fullStyle}"><div style="${inner};display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:24px">${(p.items || []).map((st: any) => `<div style="padding:18px;border:1px solid ${M};${R};background:${surface}"><div style="font-size:32px;font-weight:600;color:${P}">${escHtml(st.value)}</div><div style="font-size:13px;opacity:.75;margin-top:4px">${escHtml(st.label)}</div></div>`).join('')}</div></section>`;
    case 'Countdown':
      return `<section class="${cls}" style="${fullStyle}"><div class="cc-countdown" data-target="${escHtml(p.targetDate)}" data-expired="${escHtml(p.expiredText || 'Live now')}" style="${inner};padding:24px;border:1px solid ${M};${R};text-align:center;background:${surface}"><h3 style="margin:0 0 12px;font-size:20px">${escHtml(p.title)}</h3><div class="cc-cd-readout" style="font-size:28px;font-weight:600;letter-spacing:.02em;color:${P}">00d : 00h : 00m : 00s</div></div></section>`;
    case 'CallToAction':
      return `<section class="${cls}" style="${fullStyle}"><div style="${inner};text-align:${p.align === 'center' ? 'center' : 'left'}">${p.eyebrow ? `<div style="font-size:12px;font-weight:600;color:${P};text-transform:uppercase;margin-bottom:8px">${escHtml(p.eyebrow)}</div>` : ''}<h2 style="margin:${p.align === 'center' ? '0 auto' : '0'};max-width:24ch;font-size:32px;line-height:1.15">${escHtml(p.title || '')}</h2>${p.description ? `<p style="margin:${p.align === 'center' ? '14px auto 24px' : '14px 0 24px'};max-width:54ch;opacity:.8">${escHtml(p.description)}</p>` : ''}<div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:${p.align === 'center' ? 'center' : 'flex-start'}">${p.primaryLabel ? `<a ${makeLinkAttrs(p.primaryUrl, ctx)} style="display:inline-flex;align-items:center;height:42px;padding:0 20px;border-radius:${btnRadius};background:${P};color:#fff;text-decoration:none;font-size:14px">${escHtml(p.primaryLabel)}</a>` : ''}${p.secondaryLabel ? `<a ${makeLinkAttrs(p.secondaryUrl, ctx)} style="display:inline-flex;align-items:center;height:42px;padding:0 20px;border-radius:${btnRadius};border:1px solid ${M};text-decoration:none;font-size:14px">${escHtml(p.secondaryLabel)}</a>` : ''}</div></div></section>`;
    case 'FeatureCard':
      return `<div class="${cls}" style="${fullStyle};border:1px solid ${M};${R}"><div style="display:inline-flex;padding:8px;border-radius:8px;background:${P}14;color:${P};margin-bottom:12px">${svgIcon('sparkles', 18, P)}</div><h3 style="margin:0 0 8px;font-size:17px">${escHtml(p.title || '')}</h3><p style="margin:0 0 12px;font-size:14px;opacity:.8">${escHtml(p.description || '')}</p>${p.linkLabel ? `<a ${makeLinkAttrs(p.linkUrl, ctx)} style="font-size:13px;font-weight:600;color:${P};text-decoration:none">${escHtml(p.linkLabel)} -&gt;</a>` : ''}</div>`;
    case 'BenefitList':
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner}">${p.title ? `<h3 style="margin:0 0 14px;font-size:18px">${escHtml(p.title)}</h3>` : ''}<ul class="cc-grid-cols" style="list-style:none;margin:0;padding:0;display:grid;gap:10px;grid-template-columns:repeat(${Math.max(1, Math.min(3, Number(p.columns) || 2))},minmax(0,1fr))">${(p.items || []).map((it: string) => `<li style="display:flex;align-items:center;gap:8px;font-size:14px">${svgIcon('check', 16, P)}<span>${escHtml(it)}</span></li>`).join('')}</ul></div></div>`;
    case 'RatingStars': {
      const max = Math.max(1, Math.min(10, Number(p.maxRating) || 5));
      const rating = Math.max(0, Math.min(max, Number(p.rating) || 0));
      const filled = Math.round(rating);
      const stars = Array.from({ length: max }, (_, i) =>
        `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="${i < filled ? '#f59e0b' : 'none'}" stroke="${i < filled ? '#f59e0b' : '#94a3b8'}" stroke-width="2" aria-hidden="true">${SVG_ICONS.star}</svg>`
      ).join('');
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner};display:flex;align-items:center;gap:10px;flex-wrap:wrap"><div style="display:inline-flex;gap:2px" aria-label="${rating} out of ${max} stars">${stars}</div><strong>${rating.toFixed(1)}</strong><span style="font-size:13px;opacity:.72">(${Number(p.reviewCount || 0)}) ${escHtml(p.label || '')}</span></div></div>`;
    }
    case 'PricingCard':
      return `<div class="${cls}" style="${fullStyle};border:1px solid ${p.highlighted ? P : M};${R}"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><strong>${escHtml(p.name || '')}</strong>${p.badge ? `<span style="font-size:11px;padding:2px 8px;border-radius:999px;background:${P}18;color:${P}">${escHtml(p.badge)}</span>` : ''}</div><div style="font-size:30px;font-weight:700;margin-bottom:8px">${escHtml(p.price || '')} <span style="font-size:13px;font-weight:400;opacity:.7">${escHtml(p.period || '')}</span></div>${p.description ? `<p style="margin:0 0 14px;font-size:13.5px;opacity:.8">${escHtml(p.description)}</p>` : ''}<ul style="list-style:none;margin:0 0 18px;padding:0;display:grid;gap:6px">${(p.features || []).map((f: string) => `<li style="display:flex;align-items:center;gap:7px;font-size:13.5px">${svgIcon('check', 14, P)}<span>${escHtml(f)}</span></li>`).join('')}</ul>${p.ctaLabel ? `<a ${makeLinkAttrs(p.ctaUrl, ctx)} style="display:flex;align-items:center;justify-content:center;height:40px;border-radius:${btnRadius};background:${p.highlighted ? P : 'transparent'};border:1px solid ${p.highlighted ? P : M};color:${p.highlighted ? '#fff' : 'inherit'};text-decoration:none;font-size:13.5px;font-weight:600">${escHtml(p.ctaLabel)}</a>` : ''}</div>`;
    case 'ComparisonTable':
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner};overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr><th style="text-align:left;padding:12px 10px;border-bottom:2px solid ${M}">Feature</th>${(p.plans || []).map((pl: string) => `<th style="text-align:left;padding:12px 10px;border-bottom:2px solid ${M}">${escHtml(pl)}</th>`).join('')}</tr></thead><tbody>${(p.rows || []).map((r: any) => `<tr><td style="padding:10px;border-bottom:1px solid ${M};font-weight:500">${escHtml(r.feature)}</td>${(r.values || []).map((v: string) => `<td style="padding:10px;border-bottom:1px solid ${M}">${escHtml(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
    case 'AnnouncementBar':
      return `<div class="${cls} cc-dismissible" style="${fullStyle}"><div style="${inner};display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;font-size:13px">${p.badge ? `<span style="padding:2px 8px;border-radius:999px;background:rgba(255,255,255,0.2);font-size:11px;font-weight:600">${escHtml(p.badge)}</span>` : ''}<span>${escHtml(p.message || '')}</span>${p.linkLabel ? `<a ${makeLinkAttrs(p.linkUrl, ctx)} style="font-weight:600;text-decoration:underline">${escHtml(p.linkLabel)}</a>` : ''}${p.dismissible !== false ? `<button type="button" class="cc-dismiss-btn" aria-label="Dismiss announcement" style="background:transparent;border:0;color:inherit;cursor:pointer;padding:2px">${svgIcon('x', 14)}</button>` : ''}</div></div>`;
    case 'TeamMemberCard': {
      const av = sanitizeImageUrl(p.avatar);
      return `<div class="${cls}" style="${fullStyle};border:1px solid ${M};${R}">${av ? `<img src="${escHtml(av)}" alt="${escHtml(p.name || '')}" style="width:64px;height:64px;border-radius:999px;object-fit:cover;margin-bottom:12px">` : ''}<div style="font-weight:600;font-size:16px">${escHtml(p.name || '')}</div><div style="font-size:12.5px;color:${P};margin-bottom:8px">${escHtml(p.role || '')}</div><p style="margin:0 0 10px;font-size:13.5px;opacity:.8">${escHtml(p.bio || '')}</p>${p.linkUrl && sanitizeLinkUrl(p.linkUrl) !== '#' ? `<a ${makeLinkAttrs(p.linkUrl, ctx)} style="font-size:12.5px;font-weight:500;color:${P};text-decoration:none">Profile -&gt;</a>` : ''}</div>`;
    }
    case 'Timeline':
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner};display:grid;gap:16px">${(p.items || []).map((it: any, idx: number) => `<div style="display:grid;grid-template-columns:28px 1fr;gap:12px;align-items:start"><div style="width:26px;height:26px;border-radius:999px;background:${P}1a;color:${P};display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700">${idx + 1}</div><div><div style="font-size:11.5px;font-weight:600;color:${P}">${escHtml(it.date)}</div><div style="font-size:15.5px;font-weight:600">${escHtml(it.title)}</div><p style="margin:4px 0 0;font-size:13.5px;opacity:.8">${escHtml(it.description)}</p></div></div>`).join('')}</div></div>`;
    case 'CaseStudyCard': {
      const img = sanitizeImageUrl(p.image);
      return `<div class="${cls}" style="${fullStyle};border:1px solid ${M};${R}">${img ? `<img src="${escHtml(img)}" alt="${escHtml(p.title || '')}" loading="lazy" style="width:100%;height:190px;object-fit:cover;border-radius:6px;margin-bottom:12px">` : ''}${p.category ? `<div style="font-size:11.5px;font-weight:600;color:${P}">${escHtml(p.category)}</div>` : ''}<h3 style="margin:4px 0;font-size:18px">${escHtml(p.title || '')}</h3>${p.metric ? `<div style="font-size:13px;font-weight:600;margin-bottom:6px">${escHtml(p.metric)}</div>` : ''}<p style="margin:0 0 10px;font-size:13.5px;opacity:.8">${escHtml(p.summary || '')}</p>${p.url && sanitizeLinkUrl(p.url) !== '#' ? `<a ${makeLinkAttrs(p.url, ctx)} style="font-size:13px;font-weight:600;color:${P};text-decoration:none">Read case study -&gt;</a>` : ''}</div>`;
    }

    // -----------------------------------------------------------------------
    // SOCIAL
    // -----------------------------------------------------------------------
    case 'SocialIcons':
      return `<div class="${cls}" style="${fullStyle}"><div style="${inner};display:flex;gap:12px;flex-wrap:wrap;justify-content:${p.align === 'center' ? 'center' : 'flex-start'}">${(p.links || []).map((l: any) => `<a ${makeLinkAttrs(l.url, ctx, true)} style="padding:6px 12px;border:1px solid ${M};${R};font-size:13px;text-decoration:none">${escHtml(l.platform)}</a>`).join('')}</div></div>`;
    case 'SocialShare': {
      const platforms = Array.isArray(p.platforms) ? p.platforms : ['x', 'linkedin', 'email', 'copy'];
      return `<div class="${cls} cc-social-share" data-share-url="${escHtml(p.url || '')}" data-share-title="${escHtml(p.title || '')}" style="${fullStyle}"><div style="${inner};display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span style="display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:500">${svgIcon('share', 14)}<span>${escHtml(p.title || 'Share')}</span></span>${platforms.map((pl: string) => `<button type="button" class="cc-share-btn" data-platform="${escHtml(pl)}" style="height:32px;padding:0 12px;border-radius:${btnRadius};border:1px solid ${M};background:${surface};color:inherit;font-size:12px;text-transform:capitalize;cursor:pointer">${pl === 'copy' ? 'Copy link' : escHtml(pl)}</button>`).join('')}</div></div>`;
    }
    case 'AuthorCard': {
      const av = sanitizeImageUrl(p.avatar);
      return `<div class="${cls}" style="${fullStyle};border:1px solid ${M};${R}"><div style="display:flex;align-items:center;gap:12px">${av ? `<img src="${escHtml(av)}" alt="${escHtml(p.name || '')}" style="width:52px;height:52px;border-radius:999px;object-fit:cover">` : ''}<div><strong>${escHtml(p.name || '')}</strong><div style="font-size:12.5px;opacity:.72">${escHtml(p.role || '')}</div></div></div>${p.bio ? `<p style="margin:10px 0 0;font-size:13.5px;opacity:.84">${escHtml(p.bio)}</p>` : ''}${p.url && sanitizeLinkUrl(p.url) !== '#' ? `<a ${makeLinkAttrs(p.url, ctx)} style="display:inline-block;margin-top:10px;font-size:12.5px;font-weight:500;color:${P};text-decoration:none">All articles -&gt;</a>` : ''}</div>`;
    }

    // -----------------------------------------------------------------------
    // FORMS (Zero native <select>; custom ARIA listbox for SelectField/Form select)
    // -----------------------------------------------------------------------
    case 'Form': {
      const fields = (p.fields || [
        { name: 'name', label: 'Name', type: 'text', required: true },
        { name: 'email', label: 'Email', type: 'email', required: true },
        { name: 'message', label: 'Message', type: 'textarea', required: true },
      ]) as any[];
      const safeEndpoint = sanitizeWebhookUrl(p.recipient || '');
      const allowedFieldTypes = new Set(['text', 'email', 'phone', 'tel', 'date', 'number', 'url']);
      const fidBase = safeCssId(node.outputId);
      return `<section class="${cls}" style="${fullStyle}"><div style="${inner}"><h2 style="font-size:28px;font-weight:500;margin:0 0 24px">${escHtml(p.title)}</h2><form class="cc-form" data-endpoint="${escHtml(safeEndpoint)}" style="display:grid;gap:12px;max-width:520px">${fields.map((f, idx) => {
        const fid = `cc-f-${fidBase}-${idx}`;
        const fname = escHtml(f.name || `field_${idx}`);
        if (f.type === 'textarea') {
          return `<label for="${fid}" style="display:grid;gap:6px;font-size:13px"><span>${escHtml(f.label)}${f.required ? ' *' : ''}</span><textarea id="${fid}" name="${fname}" ${f.required ? 'required' : ''} placeholder="${escHtml(f.placeholder || '')}" rows="4" style="padding:12px;${R};border:1px solid ${M};background:transparent;color:inherit;font-family:inherit"></textarea></label>`;
        }
        if (f.type === 'select') {
          const opts = Array.isArray(f.options) ? f.options : [];
          return `<div class="cc-select-field" style="position:relative;display:grid;gap:6px;font-size:13px"><span id="${fid}-lbl">${escHtml(f.label)}</span><input type="hidden" name="${fname}" value="${escHtml(opts[0] || '')}" ${f.required ? 'required' : ''}><button type="button" class="cc-sel-trigger" aria-labelledby="${fid}-lbl" aria-haspopup="listbox" aria-expanded="false" style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:${surface};color:inherit;display:flex;align-items:center;justify-content:space-between;cursor:pointer;text-align:left"><span class="cc-sel-value">${escHtml(opts[0] || 'Select an option')}</span>${svgIcon('chevron-down', 15)}</button><div class="cc-sel-list" role="listbox" style="display:none;position:absolute;top:100%;left:0;right:0;margin-top:4px;z-index:30;background:${surface};border:1px solid ${M};${R};padding:4px">${opts.map((o: string, oi: number) => `<button type="button" role="option" class="cc-sel-opt" data-value="${escHtml(o)}" aria-selected="${oi === 0 ? 'true' : 'false'}" style="display:block;width:100%;padding:8px 10px;border:0;border-radius:6px;background:transparent;color:inherit;font-size:13px;text-align:left;cursor:pointer">${escHtml(o)}</button>`).join('')}</div></div>`;
        }
        if (f.type === 'checkbox') {
          return `<label for="${fid}" style="display:flex;align-items:center;gap:8px;font-size:13px"><input id="${fid}" type="checkbox" name="${fname}" ${f.required ? 'required' : ''}><span>${escHtml(f.label)}</span></label>`;
        }
        if (f.type === 'radio') {
          const opts = Array.isArray(f.options) ? f.options : ['Option A', 'Option B'];
          return `<fieldset style="border:0;margin:0;padding:0;display:grid;gap:8px"><legend style="font-size:13px;font-weight:500">${escHtml(f.label)}</legend>${opts.map((o: string) => `<label style="display:flex;align-items:center;gap:8px;font-size:13px"><input type="radio" name="${fname}" value="${escHtml(o)}"><span>${escHtml(o)}</span></label>`).join('')}</fieldset>`;
        }
        if (f.type === 'file') {
          return `<label for="${fid}" style="display:grid;gap:6px;font-size:13px"><span>${escHtml(f.label)}</span><input id="${fid}" type="file" name="${fname}" ${f.required ? 'required' : ''}></label>`;
        }
        return `<label for="${fid}" style="display:grid;gap:6px;font-size:13px"><span>${escHtml(f.label)}${f.required ? ' *' : ''}</span><input id="${fid}" type="${allowedFieldTypes.has(f.type) ? escHtml(f.type) : 'text'}" name="${fname}" ${f.required ? 'required' : ''} placeholder="${escHtml(f.placeholder || '')}" style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:transparent;color:inherit"></label>`;
      }).join('')}<button type="submit" style="height:42px;border-radius:${btnRadius};border:0;background:${P};color:#fff;font-size:14px;cursor:pointer">${escHtml(p.buttonLabel || 'Send')}</button><p class="cc-form-status" role="status" aria-live="polite" style="font-size:13px"></p></form></div></section>`;
    }
    case 'FormContainer': {
      const safeEndpoint = sanitizeWebhookUrl(p.submitUrl || '');
      return `<section class="${cls}" style="${fullStyle}"><form class="cc-form" data-endpoint="${escHtml(safeEndpoint)}" data-reset="${p.resetOnSubmit !== false ? 'true' : 'false'}" style="max-width:640px;margin:0 auto;display:grid;gap:12px">${p.title ? `<h3 style="margin:0 0 4px;font-size:20px">${escHtml(p.title)}</h3>` : ''}${renderChildren()}<p class="cc-form-status" role="status" aria-live="polite" style="font-size:13px"></p></form></section>`;
    }
    case 'TextField': {
      const id = `cc-f-${safeCssId(node.outputId)}`;
      const allowed = new Set(['text', 'email', 'password', 'number', 'tel', 'url']);
      const inputType = allowed.has(String(p.inputType)) ? String(p.inputType) : 'text';
      return `<div class="${cls}" style="${fullStyle}"><label for="${id}" style="display:grid;gap:6px;font-size:13px"><span style="font-weight:500">${escHtml(p.label || 'Field')}${p.required ? ' <span aria-hidden="true" style="color:#dc2626">*</span>' : ''}</span><input id="${id}" type="${escHtml(inputType)}" name="${escHtml(p.name || 'field')}" ${p.required ? 'required' : ''} placeholder="${escHtml(p.placeholder || '')}" autocomplete="off" style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:${surface};color:inherit;font-size:13.5px">${p.helpText ? `<span style="font-size:11.5px;opacity:.7">${escHtml(p.helpText)}</span>` : ''}</label></div>`;
    }
    case 'TextareaField': {
      const id = `cc-ta-${safeCssId(node.outputId)}`;
      return `<div class="${cls}" style="${fullStyle}"><label for="${id}" style="display:grid;gap:6px;font-size:13px"><span style="font-weight:500">${escHtml(p.label || 'Message')}${p.required ? ' <span aria-hidden="true" style="color:#dc2626">*</span>' : ''}</span><textarea id="${id}" name="${escHtml(p.name || 'message')}" rows="${Math.max(2, Math.min(12, Number(p.rows) || 4))}" ${p.required ? 'required' : ''} placeholder="${escHtml(p.placeholder || '')}" style="padding:10px 12px;${R};border:1px solid ${M};background:${surface};color:inherit;font-size:13.5px;font-family:inherit"></textarea>${p.helpText ? `<span style="font-size:11.5px;opacity:.7">${escHtml(p.helpText)}</span>` : ''}</label></div>`;
    }
    case 'SelectField': {
      const options = Array.isArray(p.options) ? p.options : [];
      const lblId = `cc-sel-lbl-${safeCssId(node.outputId)}`;
      return `<div class="${cls} cc-select-field" style="${fullStyle}"><div style="position:relative;display:grid;gap:6px;font-size:13px"><span id="${lblId}" style="font-weight:500">${escHtml(p.label || 'Select')}${p.required ? ' <span aria-hidden="true" style="color:#dc2626">*</span>' : ''}</span><input type="hidden" name="${escHtml(p.name || 'select')}" value="" ${p.required ? 'required' : ''}><button type="button" class="cc-sel-trigger" aria-labelledby="${lblId}" aria-haspopup="listbox" aria-expanded="false" style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:${surface};color:inherit;font-size:13.5px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;text-align:left"><span class="cc-sel-value">${escHtml(p.placeholder || 'Select an option')}</span>${svgIcon('chevron-down', 15)}</button><div class="cc-sel-list" role="listbox" style="display:none;position:absolute;top:100%;left:0;right:0;margin-top:4px;z-index:30;background:${surface};border:1px solid ${M};${R};padding:4px;box-shadow:0 8px 20px rgba(0,0,0,0.1)">${options.map((o: string) => `<button type="button" role="option" class="cc-sel-opt" data-value="${escHtml(o)}" aria-selected="false" style="display:block;width:100%;padding:8px 10px;border:0;border-radius:6px;background:transparent;color:inherit;font-size:13px;text-align:left;cursor:pointer">${escHtml(o)}</button>`).join('')}</div>${p.helpText ? `<span style="font-size:11.5px;opacity:.7">${escHtml(p.helpText)}</span>` : ''}</div></div>`;
    }
    case 'CheckboxField': {
      const id = `cc-cb-${safeCssId(node.outputId)}`;
      return `<div class="${cls}" style="${fullStyle}"><label for="${id}" style="display:flex;align-items:center;gap:10px;font-size:13.5px;cursor:pointer"><input id="${id}" type="checkbox" name="${escHtml(p.name || 'agree')}" ${p.defaultChecked ? 'checked' : ''} ${p.required ? 'required' : ''} style="width:16px;height:16px;accent-color:${P}"><span>${escHtml(p.label || '')}</span></label>${p.helpText ? `<div style="font-size:11.5px;opacity:.7;margin-top:4px;padding-left:26px">${escHtml(p.helpText)}</div>` : ''}</div>`;
    }
    case 'RadioGroupField':
      return `<div class="${cls}" style="${fullStyle}"><fieldset style="border:0;margin:0;padding:0;display:grid;gap:8px"><legend style="font-size:13px;font-weight:500;margin-bottom:4px">${escHtml(p.label || '')}</legend>${(p.options || []).map((o: string) => `<label style="display:flex;align-items:center;gap:8px;font-size:13.5px;cursor:pointer"><input type="radio" name="${escHtml(p.name || `rg-${node.outputId}`)}" value="${escHtml(o)}" ${o === p.defaultValue ? 'checked' : ''} ${p.required ? 'required' : ''} style="accent-color:${P}"><span>${escHtml(o)}</span></label>`).join('')}</fieldset></div>`;
    case 'RangeField': {
      const min = Number.isFinite(Number(p.min)) ? Number(p.min) : 0;
      const max = Number.isFinite(Number(p.max)) ? Number(p.max) : 100;
      const step = Number.isFinite(Number(p.step)) && Number(p.step) > 0 ? Number(p.step) : 1;
      const val = Number.isFinite(Number(p.defaultValue)) ? Number(p.defaultValue) : min;
      const id = `cc-rng-${safeCssId(node.outputId)}`;
      return `<div class="${cls} cc-range-field" style="${fullStyle}"><label for="${id}" style="display:grid;gap:6px;font-size:13px"><div style="display:flex;justify-content:space-between"><span style="font-weight:500">${escHtml(p.label || '')}</span><span class="cc-range-out" style="font-family:monospace;font-weight:600">${val}</span></div><input id="${id}" class="cc-range-input" type="range" name="${escHtml(p.name || 'range')}" min="${min}" max="${max}" step="${step}" value="${val}" style="width:100%;accent-color:${P}"></label></div>`;
    }
    case 'DateField': {
      const id = `cc-dt-${safeCssId(node.outputId)}`;
      return `<div class="${cls}" style="${fullStyle}"><label for="${id}" style="display:grid;gap:6px;font-size:13px"><span style="font-weight:500">${escHtml(p.label || '')}${p.required ? ' <span aria-hidden="true" style="color:#dc2626">*</span>' : ''}</span><input id="${id}" type="${p.mode === 'time' ? 'time' : 'date'}" name="${escHtml(p.name || 'date')}" ${p.min ? `min="${escHtml(p.min)}"` : ''} ${p.max ? `max="${escHtml(p.max)}"` : ''} ${p.required ? 'required' : ''} style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:${surface};color:inherit;font-size:13.5px"></label></div>`;
    }
    case 'FileField': {
      const id = `cc-file-${safeCssId(node.outputId)}`;
      return `<div class="${cls}" style="${fullStyle}"><label for="${id}" style="display:grid;gap:6px;font-size:13px"><span style="font-weight:500">${escHtml(p.label || '')}</span><input id="${id}" type="file" name="${escHtml(p.name || 'file')}" ${p.accept ? `accept="${escHtml(p.accept)}"` : ''} style="font-size:12.5px">${p.helpText ? `<span style="font-size:11.5px;opacity:.7">${escHtml(p.helpText)}</span>` : ''}</label></div>`;
    }
    case 'FormButton': {
      const isReset = p.actionType === 'reset';
      const isOutline = p.variant === 'outline' || isReset;
      return `<div class="${cls}" style="${fullStyle}"><button type="${isReset ? 'reset' : 'submit'}" class="cc-btn-target" style="height:40px;padding:0 20px;border-radius:${btnRadius};border:1px solid ${isOutline ? M : P};background:${isOutline ? 'transparent' : P};color:${isOutline ? 'inherit' : '#fff'};font-size:13.5px;font-weight:500;cursor:pointer">${escHtml(p.label || (isReset ? 'Reset' : 'Submit'))}</button></div>`;
    }

    // -----------------------------------------------------------------------
    // BUSINESS & BACKEND-DEPENDENT
    // -----------------------------------------------------------------------
    case 'Newsletter':
      return `<section class="${cls}" style="${fullStyle}"><div style="${inner};padding:28px;border:1px solid ${M};${R};background:${surface}"><h3 style="margin:0 0 8px;font-size:22px">${escHtml(p.title)}</h3><p style="margin:0 0 16px;font-size:14px;opacity:.75">${escHtml(p.subtitle)}</p><form class="cc-form" data-endpoint="" style="display:flex;gap:10px;flex-wrap:wrap"><input type="email" name="email" required placeholder="${escHtml(p.placeholder || 'you@example.com')}" style="flex:1;min-width:220px;height:40px;padding:0 12px;${R};border:1px solid ${M};background:transparent;color:inherit"><button type="submit" style="height:40px;padding:0 18px;border-radius:${btnRadius};border:0;background:${P};color:#fff;cursor:pointer">${escHtml(p.buttonLabel || 'Subscribe')}</button><p class="cc-form-status" role="status" aria-live="polite" style="width:100%;font-size:13px;margin:4px 0 0"></p></form></div></section>`;
    case 'ProductGrid': {
      const products = ctx.doc.publicProducts;
      const categories = ['All', ...Array.from(new Set(products.map((pr) => pr.category)))];
      return `<section id="shop" class="${cls} cc-product-grid" style="${fullStyle}"><div style="${inner}"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:20px"><h2 style="margin:0;font-size:28px">${escHtml(p.title)}</h2>${p.showFilter && categories.length > 1 ? `<div class="cc-shop-filters" style="display:flex;gap:6px;flex-wrap:wrap">${categories.map((cat, i) => `<button type="button" class="cc-shop-cat" data-category="${escHtml(cat)}" data-primary="${escHtml(P)}" data-muted="${escHtml(M)}" style="padding:5px 12px;border-radius:999px;border:1px solid ${i === 0 ? P : M};background:${i === 0 ? P : 'transparent'};color:${i === 0 ? '#fff' : 'inherit'};font-size:12px;cursor:pointer">${escHtml(cat)}</button>`).join('')}</div>` : ''}</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px">${products.map((pr) => {
        const prImg = sanitizeImageUrl(pr.image);
        return `<div class="cc-product-card" data-category="${escHtml(pr.category)}" style="border:1px solid ${M};${R};overflow:hidden;background:${surface}">${prImg ? `<img src="${escHtml(prImg)}" alt="${escHtml(pr.title)}" loading="lazy" style="width:100%;aspect-ratio:4/3;object-fit:cover;display:block">` : ''}<div style="padding:16px"><div style="font-size:11px;opacity:.65">${escHtml(pr.category)}${pr.isDigital ? ' | Digital' : ''}</div><div style="font-weight:600;font-size:16px;margin-top:4px">${escHtml(pr.title)}</div><p style="font-size:13px;opacity:.75;margin:6px 0 12px">${escHtml(pr.description)}</p><div style="display:flex;justify-content:space-between;align-items:center"><strong>${escHtml(pr.currency)}${Number(pr.price) || 0}</strong><button type="button" class="cc-add-cart" data-id="${escHtml(pr.id)}" data-title="${escHtml(pr.title)}" data-price="${Number(pr.price) || 0}" style="height:34px;padding:0 14px;border-radius:${btnRadius};border:0;background:${P};color:#fff;cursor:pointer;font-size:13px">Add to cart</button></div></div></div>`;
      }).join('')}</div></div></section>`;
    }
    case 'BlogFeed': {
      const posts = ctx.doc.publicCmsItems.filter((item) => !p.collectionId || item.collectionId === p.collectionId);
      const cats = ['All', ...Array.from(new Set(posts.map((i) => i.category)))];
      return `<section class="${cls} cc-blog-feed" style="${fullStyle}"><div style="${inner}"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:20px"><h2 style="margin:0;font-size:28px">${escHtml(p.title)}</h2><div style="display:flex;gap:8px;flex-wrap:wrap">${p.showSearch !== false ? '<input type="search" class="cc-blog-search" placeholder="Filter posts..." aria-label="Filter blog posts" style="height:34px;padding:0 10px;border-radius:6px;border:1px solid rgba(148,163,184,0.35);font-size:13px">' : ''}${cats.map((c, i) => `<button type="button" class="cc-blog-cat" data-category="${escHtml(c)}" data-primary="${escHtml(P)}" data-muted="${escHtml(M)}" style="padding:4px 12px;border-radius:999px;border:1px solid ${i === 0 ? P : M};background:${i === 0 ? P : 'transparent'};color:${i === 0 ? '#fff' : 'inherit'};font-size:12px;cursor:pointer">${escHtml(c)}</button>`).join('')}</div></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px">${posts.map((post) => {
        const cover = sanitizeImageUrl(post.coverImage);
        const postHref = escHtml(ctx.resolveCmsPostUrl(safeSlug(post.slug, 'post')));
        return `<article class="cc-blog-card" data-category="${escHtml(post.category)}" data-title="${escHtml(post.title.toLowerCase())}" data-tags="${escHtml(post.tags.join(',').toLowerCase())}" style="border:1px solid ${M};${R};overflow:hidden;background:${surface}">${cover ? `<img src="${escHtml(cover)}" alt="${escHtml(post.title)}" loading="lazy" style="width:100%;aspect-ratio:16/10;object-fit:cover;display:block">` : ''}<div style="padding:18px"><span style="font-size:11px;text-transform:uppercase;color:${P};font-weight:600">${escHtml(post.category)}</span><h3 style="margin:6px 0 8px;font-size:18px"><a href="${postHref}" style="text-decoration:none">${escHtml(post.title)}</a></h3><p style="margin:0;font-size:14px;opacity:.75;line-height:1.5">${escHtml(post.excerpt)}</p></div></article>`;
      }).join('')}</div></div></section>`;
    }
    case 'Booking': {
      const services = ctx.doc.publicBookingServices;
      const srvOpts = services.length
        ? services.map((sv) => `${sv.name} (${Number(sv.durationMin) || 30}m)`)
        : ['Consultation (30m)'];
      const bId = safeCssId(node.outputId);
      return `<section id="booking" class="${cls}" style="${fullStyle}"><div style="${inner};padding:24px;border:1px solid ${M};${R};background:${surface}"><h2 style="margin:0 0 8px;font-size:24px">${escHtml(p.title)}</h2><p style="margin:0 0 16px;font-size:14px;opacity:.75">${escHtml(p.subtitle)}</p><form class="cc-form" data-endpoint="" style="display:grid;gap:12px;max-width:460px"><div class="cc-select-field" style="position:relative;display:grid;gap:6px;font-size:13px"><span id="bk-lbl-${bId}">Service</span><input type="hidden" name="service" value="${escHtml(srvOpts[0])}"><button type="button" class="cc-sel-trigger" aria-labelledby="bk-lbl-${bId}" aria-haspopup="listbox" aria-expanded="false" style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:${surface};color:inherit;display:flex;align-items:center;justify-content:space-between;cursor:pointer;text-align:left"><span class="cc-sel-value">${escHtml(srvOpts[0])}</span>${svgIcon('chevron-down', 15)}</button><div class="cc-sel-list" role="listbox" style="display:none;position:absolute;top:100%;left:0;right:0;margin-top:4px;z-index:30;background:${surface};border:1px solid ${M};${R};padding:4px">${srvOpts.map((opt, idx) => `<button type="button" role="option" class="cc-sel-opt" data-value="${escHtml(opt)}" aria-selected="${idx === 0 ? 'true' : 'false'}" style="display:block;width:100%;padding:8px 10px;border:0;border-radius:6px;background:transparent;color:inherit;font-size:13px;text-align:left;cursor:pointer">${escHtml(opt)}</button>`).join('')}</div></div><input type="date" name="date" required aria-label="Appointment date" style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:transparent;color:inherit"><input type="text" name="name" required placeholder="Your Name" aria-label="Your Name" style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:transparent;color:inherit"><input type="email" name="email" required placeholder="Your Email" aria-label="Your Email" style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:transparent;color:inherit"><button type="submit" style="height:40px;border-radius:${btnRadius};border:0;background:${P};color:#fff;cursor:pointer">Request Booking</button><p class="cc-form-status" role="status" aria-live="polite" style="font-size:13px">Booking calendar preview only. Connect a scheduling backend to confirm reservations.</p></form></div></section>`;
    }
    case 'MemberPortal':
      return `<section class="${cls}" style="${fullStyle}"><div style="${inner};padding:24px;border:1px solid ${M};${R};background:${surface};max-width:520px"><h2 style="margin:0 0 8px;font-size:22px">${escHtml(p.title)}</h2><p style="margin:0 0 14px;font-size:14px;opacity:.75">${escHtml(p.subtitle)}</p><div role="note" style="padding:12px 14px;${R};border:1px solid ${M};font-size:13px;line-height:1.5">Authentication backend required: static exports omit member credentials and require a server-side auth provider to enable sign-in.</div></div></section>`;
    case 'BusinessHours':
      return `<div class="${cls}" style="${fullStyle};border:1px solid ${M};${R}"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px"><strong style="display:inline-flex;align-items:center;gap:6px">${svgIcon('clock', 15)}<span>${escHtml(p.title || '')}</span></strong>${p.timezone ? `<span style="font-size:11.5px;opacity:.65">${escHtml(p.timezone)}</span>` : ''}</div><div style="display:grid;gap:6px">${(p.hours || []).map((r: any) => `<div style="display:flex;justify-content:space-between;font-size:13.5px"><span>${escHtml(r.day)}</span><span style="opacity:${r.closed ? '.55' : '1'}">${escHtml(r.hours)}</span></div>`).join('')}</div></div>`;
    case 'LocationCard': {
      const hasDir = p.directionsUrl && sanitizeLinkUrl(p.directionsUrl) !== '#';
      return `<div class="${cls}" style="${fullStyle};border:1px solid ${M};${R}"><strong style="display:block;font-size:16px;margin-bottom:10px">${escHtml(p.name || '')}</strong><div style="display:grid;gap:8px;font-size:13.5px">${p.address ? `<div style="display:flex;gap:8px">${svgIcon('map-pin', 15)}<span>${escHtml(p.address)}</span></div>` : ''}${p.phone ? `<div style="display:flex;gap:8px">${svgIcon('phone', 15)}<span>${escHtml(p.phone)}</span></div>` : ''}${p.email ? `<div style="display:flex;gap:8px">${svgIcon('mail', 15)}<span>${escHtml(p.email)}</span></div>` : ''}</div>${hasDir ? `<a ${makeLinkAttrs(p.directionsUrl, ctx, true)} style="display:inline-block;margin-top:12px;font-size:13px;font-weight:600;color:${P};text-decoration:none">Get directions -&gt;</a>` : ''}</div>`;
    }
    case 'EventCard':
      return `<div class="${cls}" style="${fullStyle};border:1px solid ${M};${R}"><div style="font-size:12px;font-weight:600;color:${P}">${escHtml(p.date || '')}${p.time ? ` | ${escHtml(p.time)}` : ''}</div><h3 style="margin:4px 0 6px;font-size:17px">${escHtml(p.title || '')}</h3>${p.location ? `<div style="font-size:12.5px;opacity:.72;margin-bottom:8px">${escHtml(p.location)}</div>` : ''}<p style="margin:0 0 12px;font-size:13.5px;opacity:.84">${escHtml(p.description || '')}</p>${p.ctaLabel ? `<a ${makeLinkAttrs(p.ctaUrl, ctx)} style="display:inline-flex;align-items:center;height:36px;padding:0 14px;border-radius:${btnRadius};background:${P};color:#fff;font-size:13px;text-decoration:none">${escHtml(p.ctaLabel)}</a>` : ''}</div>`;

    // -----------------------------------------------------------------------
    // UTILITY & SYSTEM
    // -----------------------------------------------------------------------
    case 'Map':
      return `<section class="${cls}" style="${fullStyle}"><div style="${inner}"><iframe title="Location map" sandbox="allow-scripts allow-same-origin" referrerpolicy="strict-origin-when-cross-origin" src="https://www.openstreetmap.org/export/embed.html?bbox=73.8,18.48,73.92,18.58&layer=mapnik" style="width:100%;height:${Math.max(120, Math.min(1200, Number(p.height) || 320))}px;border:1px solid ${M};${R}"></iframe><p style="font-size:12px;opacity:.7;margin-top:8px">${escHtml(p.address)}</p></div></section>`;
    case 'SearchBar':
      return `<div class="${cls} cc-search-wrap" data-scope="${escHtml(p.scope || 'all')}" style="${fullStyle}"><div style="${inner}"><input type="search" class="cc-search-input" placeholder="${escHtml(p.placeholder || 'Search...')}" aria-label="${escHtml(p.placeholder || 'Search site')}" style="width:100%;max-width:460px;height:42px;padding:0 14px;${R};border:1px solid ${M};background:${surface};color:inherit"><div class="cc-search-results" role="region" aria-live="polite" style="margin-top:10px;font-size:13px"></div></div></div>`;
    case 'Embed':
      return `<div class="${cls}" style="${fullStyle}">${sanitizeHtml(p.html)}</div>`;
    case 'CookieNotice':
      return `<div class="${cls} cc-dismissible" style="${fullStyle}"><div style="${inner};padding:16px;${R};border:1px solid ${M};background:${surface};display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px"><p style="margin:0;font-size:13px;flex:1">${escHtml(p.message || '')}</p><div style="display:flex;gap:8px"><button type="button" class="cc-dismiss-btn" style="height:34px;padding:0 12px;border-radius:${btnRadius};border:1px solid ${M};background:transparent;color:inherit;font-size:12.5px;cursor:pointer">${escHtml(p.declineLabel || 'Essential only')}</button><button type="button" class="cc-dismiss-btn" style="height:34px;padding:0 14px;border-radius:${btnRadius};border:0;background:${P};color:#fff;font-size:12.5px;cursor:pointer">${escHtml(p.acceptLabel || 'Accept')}</button></div></div></div>`;
    case 'EmptyState':
      return `<div class="${cls}" style="${fullStyle}"><div style="max-width:460px;margin:0 auto;text-align:center;padding:28px;${R};border:1px dashed ${M}"><h3 style="margin:0 0 8px;font-size:17px">${escHtml(p.title || '')}</h3><p style="margin:0 0 16px;font-size:13.5px;opacity:.75">${escHtml(p.description || '')}</p>${p.ctaLabel ? `<a ${makeLinkAttrs(p.ctaUrl, ctx)} style="display:inline-flex;align-items:center;height:36px;padding:0 16px;border-radius:${btnRadius};background:${P};color:#fff;font-size:13px;text-decoration:none">${escHtml(p.ctaLabel)}</a>` : ''}</div></div>`;
    case 'SkeletonBlock': {
      const skLines = Math.max(1, Math.min(12, Number(p.lines) || 3));
      const skBars = Array.from({ length: skLines }, (_, idx) => `<div style="height:14px;width:${idx === skLines - 1 ? '65%' : '100%'};border-radius:6px;background:${M}"></div>`).join('');
      return `<div class="${cls}" style="${fullStyle}"><div aria-busy="true" aria-label="Loading placeholder" style="${inner};display:grid;gap:10px">${p.variant === 'card' ? `<div style="height:140px;${R};background:${M}"></div>` : ''}${skBars}</div></div>`;
    }

    case 'ComponentInstance':
      // Should already be expanded; fallback renders children cleanly if ever passed directly
      return renderChildren();

    default:
      return `<!-- Unsupported block type: ${escHtml(node.type)} -->`;
  }
}
