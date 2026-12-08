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
import { isSupportedStyleProperty } from '@/editor/styles/registry/css-property-registry';
import { validateStylePropertyValue } from '@/editor/styles/validation/style-validator';
import type { StyleRecord } from '@/editor/styles/types/style-types';
import type { ExportDocument, ExportNode } from '../../core/export-types';

export function jsxText(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\{/g, '&#123;')
    .replace(/\}/g, '&#125;');
}

export function jsxAttr(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\{/g, '&#123;')
    .replace(/\}/g, '&#125;');
}

function nodeClassName(node: ExportNode): string {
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

const NUMERIC_CSS_PROPS = new Set([
  'zIndex',
  'order',
  'flexGrow',
  'flexShrink',
  'columnCount',
  'opacity',
]);

function buildSanitizedStyleRecord(
  raw: Record<string, unknown> | undefined,
  exclude?: Set<string>
): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (!raw) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (v === undefined || v === null || v === '') continue;
    if (exclude?.has(k)) continue;
    if (!isSupportedStyleProperty(k)) continue;
    const check = validateStylePropertyValue(k, v);
    if (check.ok && check.value !== undefined && check.value !== '') {
      const str = String(check.value);
      if (NUMERIC_CSS_PROPS.has(k) && /^-?\d+(?:\.\d+)?$/.test(str)) {
        out[k] = Number(str);
      } else {
        out[k] = str;
      }
    }
  }
  return out;
}

function buildWrapStyleObject(node: ExportNode, theme: SiteTheme, project: SiteProject): Record<string, string | number> {
  const overridden = collectResponsiveOverriddenKeys(node as unknown as Parameters<typeof collectResponsiveOverriddenKeys>[0], project);
  const stateKeys = new Set<string>();
  if (node.stateStyles) {
    for (const st of ['hover', 'focus', 'focus-visible', 'active', 'disabled'] as const) {
      const rec = node.stateStyles[st];
      if (rec) {
        for (const [k, v] of Object.entries(rec)) {
          if (v !== undefined && v !== '') stateKeys.add(k);
        }
      }
    }
  }
  const exclude = new Set<string>([...overridden, ...stateKeys]);
  const s = buildSanitizedStyleRecord(node.styles as Record<string, unknown>, exclude);
  if (!s.color && !exclude.has('color')) s.color = sanitizeCssColor(theme.text, '#131416');
  if (!s.fontFamily && !exclude.has('fontFamily')) s.fontFamily = sanitizeCssValue(theme.font, 'Inter');
  return s;
}

function styleExpr(obj: Record<string, string | number | undefined>): string {
  const clean: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== '') clean[k] = v;
  }
  return Object.keys(clean).length > 0 ? JSON.stringify(clean) : '{}';
}

function styleAttr(obj: Record<string, string | number | undefined>): string {
  const clean: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== '') clean[k] = v;
  }
  return Object.keys(clean).length > 0 ? ` style={${JSON.stringify(clean)}}` : '';
}

function innerLayoutObject(
  node: ExportNode,
  defaults: Record<string, string | number>,
  project: SiteProject
): Record<string, string | number> {
  const s = (node.styles || {}) as StyleRecord;
  const overridden = collectResponsiveOverriddenKeys(node as unknown as Parameters<typeof collectResponsiveOverriddenKeys>[0], project);
  const keys = [
    'display', 'flexDirection', 'flexWrap', 'justifyContent', 'alignItems',
    'alignContent', 'justifyItems', 'gap', 'rowGap', 'columnGap',
    'gridTemplateColumns', 'gridTemplateRows', 'gridAutoColumns',
    'gridAutoRows', 'gridAutoFlow',
  ];
  const merged: Record<string, string | number> = { ...defaults };
  for (const k of keys) {
    if (s[k] !== undefined && s[k] !== '') {
      const check = validateStylePropertyValue(k, s[k]);
      if (check.ok && check.value) merged[k] = check.value;
    }
  }
  for (const k of overridden) delete merged[k];
  return merged;
}

function typographyObject(node: ExportNode, project: SiteProject): Record<string, string> {
  const s = (node.styles || {}) as StyleRecord;
  const overridden = collectResponsiveOverriddenKeys(node as unknown as Parameters<typeof collectResponsiveOverriddenKeys>[0], project);
  const keys = [
    'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight',
    'letterSpacing', 'wordSpacing', 'textAlign', 'textTransform',
    'textDecorationLine', 'textDecorationStyle', 'textDecorationColor',
    'whiteSpace', 'overflowWrap', 'wordBreak', 'textOverflow',
    'textIndent', 'textShadow', 'color',
  ];
  const out: Record<string, string> = {};
  for (const k of keys) {
    if (overridden.has(k)) continue;
    if (s[k] !== undefined && s[k] !== '') {
      const check = validateStylePropertyValue(k, s[k]);
      if (check.ok && check.value) out[k] = check.value;
    }
  }
  return out;
}

export interface NextJsRenderContext {
  doc: ExportDocument;
  projectForCss: SiteProject;
  usedNextLink: { value: boolean };
  usedSiteIcon: { value: boolean };
  usedClientComponents: Set<string>;
  rewriteUrl: (rawUrl: unknown) => string;
  resolveCmsPostPath: (slug: string) => string;
}

function renderLink(
  rawUrl: unknown,
  labelJsx: string,
  ctx: NextJsRenderContext,
  linkStyle: Record<string, string | number> | undefined,
  extraProps = ''
): string {
  const href = ctx.rewriteUrl(rawUrl);
  const isExternal = /^https?:\/\//i.test(href) || /^(mailto:|tel:)/i.test(href) || href.startsWith('#');
  const styleStr = linkStyle ? styleAttr(linkStyle) : '';
  if (isExternal) {
    const rel = /^https?:\/\//i.test(href) ? ' rel="noopener noreferrer"' : '';
    return `<a href=${JSON.stringify(href)}${rel}${extraProps}${styleStr}>${labelJsx}</a>`;
  }
  ctx.usedNextLink.value = true;
  return `<Link href=${JSON.stringify(href)}${extraProps}${styleStr}>${labelJsx}</Link>`;
}

export function renderNextJsExportNode(node: ExportNode, ctx: NextJsRenderContext, indent = '      '): string {
  const p = node.props as Record<string, any>;
  const theme = ctx.doc.theme;
  const project = ctx.projectForCss;
  const cls = nodeClassName(node);
  const wrapObj = buildWrapStyleObject(node, theme, project);
  const overridden = collectResponsiveOverriddenKeys(node as unknown as Parameters<typeof collectResponsiveOverriddenKeys>[0], project);

  const safeRadius = Number.isFinite(Number(theme.radius)) ? Math.max(0, Math.min(200, Number(theme.radius))) : 8;
  const safeMaxWidth = Number.isFinite(Number(theme.maxWidth)) ? Math.max(200, Math.min(4000, Number(theme.maxWidth))) : 1120;
  const btnRadius = theme.buttonStyle === 'pill' ? '999px' : `${safeRadius}px`;
  const P = sanitizeCssColor(theme.primary, '#1b6c80');
  const M = `${sanitizeCssColor(theme.muted, '#5d5f60')}44`;
  const surface = sanitizeCssColor(theme.surface, '#ffffff');
  const headingFont = sanitizeCssValue(theme.headingFont || theme.font, 'Inter').replace(/['"]/g, '');
  const innerObj: Record<string, string | number> = { maxWidth: `${safeMaxWidth}px`, margin: '0 auto' };

  const renderChildren = () =>
    node.children.map((ch) => renderNextJsExportNode(ch, ctx, `${indent}  `)).join(`\n${indent}  `);

  const renderSiteIcon = (name: string, size = 16, color = 'currentColor', strokeWidth = 2, fill = 'none') => {
    ctx.usedSiteIcon.value = true;
    return `<SiteIcon name=${JSON.stringify(name)} size={${size}} color=${JSON.stringify(color)} strokeWidth={${strokeWidth}} fill=${JSON.stringify(fill)} />`;
  };

  switch (node.type) {
    // -----------------------------------------------------------------------
    // STRUCTURE & LAYOUT
    // -----------------------------------------------------------------------
    case 'Section': {
      const maxW = sanitizeCssValue(p.maxWidth || `${safeMaxWidth}px`, `${safeMaxWidth}px`);
      const padY = p.paddingY ? sanitizeCssValue(p.paddingY, '') : '';
      const secObj = padY ? { ...wrapObj, paddingTop: padY, paddingBottom: padY } : wrapObj;
      return `<section${p.ariaLabel ? ` aria-label=${JSON.stringify(String(p.ariaLabel))}` : ''} className=${JSON.stringify(cls)}${styleAttr(secObj)}><div className="cc-layout-target"${styleAttr({ maxWidth: maxW, margin: '0 auto' })}>${renderChildren()}</div></section>`;
    }
    case 'MainContent': {
      const safeId = String(p.idAttr || 'main-content').replace(/[^a-zA-Z0-9_-]/g, '') || 'main-content';
      const maxW = sanitizeCssValue(p.maxWidth || `${safeMaxWidth}px`, `${safeMaxWidth}px`);
      return `<main id=${JSON.stringify(safeId)} className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div className="cc-layout-target"${styleAttr({ maxWidth: maxW, margin: '0 auto' })}>${renderChildren()}</div></main>`;
    }
    case 'Article': {
      const maxW = sanitizeCssValue(p.maxWidth || '760px', '760px');
      return `<article${p.ariaLabel ? ` aria-label=${JSON.stringify(String(p.ariaLabel))}` : ''} className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div className="cc-layout-target"${styleAttr({ maxWidth: maxW, margin: '0 auto' })}>${renderChildren()}</div></article>`;
    }
    case 'Aside': {
      const width = sanitizeCssValue(p.width || '100%', '100%');
      return `<aside${p.ariaLabel ? ` aria-label=${JSON.stringify(String(p.ariaLabel))}` : ''} className=${JSON.stringify(cls)}${styleAttr({ ...wrapObj, width })}><div className="cc-layout-target">${renderChildren()}</div></aside>`;
    }
    case 'Container': {
      const maxW = sanitizeCssValue(p.maxWidth || `${safeMaxWidth}px`, `${safeMaxWidth}px`);
      const layoutObj = innerLayoutObject(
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
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div className="cc-layout-target"${styleAttr({ maxWidth: maxW, margin: '0 auto', ...layoutObj })}>${renderChildren()}</div></div>`;
    }
    case 'Grid': {
      const cols = Math.max(1, Math.min(12, Number(p.columns) || 3));
      const layoutObj = innerLayoutObject(
        node,
        { display: 'grid', gridTemplateColumns: `repeat(${cols},minmax(0,1fr))`, gap: String(p.gap || '20px') },
        project
      );
      const gCls = overridden.has('gridTemplateColumns') ? 'cc-layout-target' : 'cc-grid-cols cc-layout-target';
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div className=${JSON.stringify(gCls)}${styleAttr({ ...innerObj, ...layoutObj })}>${renderChildren()}</div></div>`;
    }
    case 'Columns': {
      const cols = p.ratio === '2:1' ? '2fr 1fr' : p.ratio === '1:2' ? '1fr 2fr' : '1fr 1fr';
      const layoutObj = innerLayoutObject(
        node,
        { display: 'grid', gridTemplateColumns: cols, gap: String(p.gap || '24px') },
        project
      );
      const gCls = overridden.has('gridTemplateColumns') ? 'cc-layout-target' : 'cc-grid-cols cc-layout-target';
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div className=${JSON.stringify(gCls)}${styleAttr({ ...innerObj, ...layoutObj })}>${renderChildren()}</div></div>`;
    }
    case 'Stack': {
      const layoutObj = innerLayoutObject(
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
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div className="cc-layout-target"${styleAttr(layoutObj)}>${renderChildren()}</div></div>`;
    }
    case 'SplitLayout': {
      const ratioMap: Record<string, string> = { '30/70': '3fr 7fr', '40/60': '4fr 6fr', '50/50': '1fr 1fr', '60/40': '6fr 4fr', '70/30': '7fr 3fr' };
      const cols = ratioMap[String(p.ratio || '40/60')] || '4fr 6fr';
      const layoutObj = innerLayoutObject(
        node,
        { display: 'grid', gridTemplateColumns: cols, gap: sanitizeCssValue(p.gap || '32px', '32px') },
        project
      );
      const gCls = overridden.has('gridTemplateColumns') ? 'cc-layout-target' : 'cc-grid-cols cc-layout-target';
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div className=${JSON.stringify(gCls)}${styleAttr({ ...innerObj, ...layoutObj })}>${renderChildren()}</div></div>`;
    }
    case 'SidebarLayout': {
      const sbW = sanitizeCssValue(p.sidebarWidth || '260px', '260px');
      const cols = p.sidebarPosition === 'right' ? `minmax(0,1fr) ${sbW}` : `${sbW} minmax(0,1fr)`;
      const layoutObj = innerLayoutObject(
        node,
        { display: 'grid', gridTemplateColumns: cols, gap: sanitizeCssValue(p.gap || '28px', '28px'), alignItems: 'start' },
        project
      );
      const gCls = overridden.has('gridTemplateColumns') ? 'cc-layout-target' : 'cc-grid-cols cc-layout-target';
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div className=${JSON.stringify(gCls)}${styleAttr({ ...innerObj, ...layoutObj })}>${renderChildren()}</div></div>`;
    }
    case 'Card': {
      const cardObj = {
        ...wrapObj,
        ...(p.bordered !== false ? { border: `1px solid ${M}` } : {}),
        ...(p.elevation === 'crisp'
          ? { boxShadow: '0 8px 24px rgba(15,23,42,0.12)' }
          : p.elevation === 'soft'
            ? { boxShadow: '0 2px 12px rgba(15,23,42,0.06)' }
            : {}),
        borderRadius: `${safeRadius}px`,
      };
      return `<div className=${JSON.stringify(`${cls}${p.interactiveHover ? ' cc-hover-lift' : ''}`)}${styleAttr(cardObj)}><div className="cc-layout-target">${renderChildren()}</div></div>`;
    }
    case 'StickyContainer':
      return `<div className=${JSON.stringify(cls)}${styleAttr({ ...wrapObj, position: 'sticky', top: `${Number(p.topOffset) || 24}px`, zIndex: Math.min(30, Number(p.zIndex) || 10) })}><div className="cc-layout-target">${renderChildren()}</div></div>`;
    case 'ScrollContainer': {
      const horiz = p.axis === 'horizontal';
      const scObj = {
        ...wrapObj,
        overflowX: horiz ? 'auto' : 'hidden',
        overflowY: horiz ? 'hidden' : 'auto',
        ...(!horiz ? { maxHeight: sanitizeCssValue(p.maxHeight || '420px', '420px') } : {}),
        ...(p.snapType && p.snapType !== 'none' ? { scrollSnapType: `${horiz ? 'x' : 'y'} ${sanitizeCssValue(p.snapType, 'mandatory')}` } : {}),
      };
      return `<div className=${JSON.stringify(cls)}${styleAttr(scObj)}><div className="cc-layout-target"${horiz ? styleAttr({ display: 'flex', gap: '16px' }) : ''}>${renderChildren()}</div></div>`;
    }
    case 'Slot':
      return `<div className=${JSON.stringify(cls)} data-cc-slot-id=${JSON.stringify(String(p.slotId || 'slot-main'))}${styleAttr(wrapObj)}>${renderChildren()}</div>`;
    case 'Hero': {
      const heroImg = sanitizeImageUrl(p.image);
      const primaryLink = p.buttonLabel
        ? renderLink(p.buttonUrl, jsxText(p.buttonLabel), ctx, {
            display: 'inline-flex', alignItems: 'center', height: '42px', padding: '0 20px',
            borderRadius: btnRadius, background: P, color: '#fff', fontSize: '14px', textDecoration: 'none',
          }, ' className="cc-btn"')
        : '';
      const secLink = p.secondaryLabel
        ? renderLink(p.secondaryUrl, jsxText(p.secondaryLabel), ctx, {
            display: 'inline-flex', alignItems: 'center', height: '42px', padding: '0 20px',
            borderRadius: btnRadius, border: `1px solid ${M}`, fontSize: '14px', textDecoration: 'none',
          }, ' className="cc-btn"')
        : '';
      return `<section className=${JSON.stringify(`${cls} cc-hero`)}${styleAttr(wrapObj)}><div className="cc-hero-grid"${styleAttr({ ...innerObj, display: 'grid', gap: '40px', gridTemplateColumns: heroImg ? '1.1fr 0.9fr' : '1fr', alignItems: 'center' })}><div><h1${styleAttr({ fontSize: 'clamp(30px, 4.6vw, 52px)', lineHeight: 1.05, letterSpacing: '-0.03em', fontWeight: 600, margin: 0, fontFamily: `'${headingFont}', sans-serif` })}>${jsxText(p.title || '')}</h1><p${styleAttr({ fontSize: '17px', lineHeight: 1.55, opacity: 0.78, maxWidth: '48ch', margin: '20px 0 28px' })}>${jsxText(p.subtitle || '')}</p><div${styleAttr({ display: 'flex', gap: '12px', flexWrap: 'wrap' })}>${primaryLink}${secLink}</div></div>${heroImg ? `<img src=${JSON.stringify(heroImg)} alt=${JSON.stringify(String(p.title || ''))}${styleAttr({ width: '100%', borderRadius: `${safeRadius}px`, display: 'block' })} />` : ''}</div></section>`;
    }
    case 'Divider': {
      const sp = Math.max(0, Math.min(200, Number(p.spacing) || 16));
      return `<div className=${JSON.stringify(cls)}${styleAttr({ ...wrapObj, paddingTop: `${sp}px`, paddingBottom: `${sp}px` })}><div${styleAttr({ ...innerObj, height: '1px', background: M })} /></div>`;
    }
    case 'Spacer':
      return `<div className=${JSON.stringify(cls)} aria-hidden="true"${styleAttr({ ...wrapObj, height: `${Math.max(0, Math.min(2000, Number(p.height) || 48))}px` })} />`;
    case 'Footer':
      return `<footer className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, display: 'flex', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap', borderTop: `1px solid ${M}`, paddingTop: '24px' })}><span${styleAttr({ fontSize: '13px', opacity: 0.7 })}>${jsxText(p.text || '')}</span><nav aria-label="Footer navigation"${styleAttr({ display: 'flex', gap: '16px', flexWrap: 'wrap' })}>${(p.links || []).map((l: any) => renderLink(l.url, jsxText(l.label), ctx, { fontSize: '13px' })).join('')}</nav></div></footer>`;

    // -----------------------------------------------------------------------
    // NAVIGATION
    // -----------------------------------------------------------------------
    case 'Navbar': {
      ctx.usedClientComponents.add('NavbarBlock');
      const logoSvg = theme.logoSvg ? sanitizeSvg(theme.logoSvg) : '';
      const navLinks = (p.links || []).map((l: any) => {
        const href = ctx.rewriteUrl(l.url);
        return { label: String(l.label || ''), href, external: /^https?:\/\//i.test(href) || /^(mailto:|tel:)/i.test(href) || href.startsWith('#') };
      });
      return `<NavbarBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr({ ...innerObj, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' })}} brand=${JSON.stringify(String(p.brand || 'Brand'))} homeHref=${JSON.stringify(ctx.rewriteUrl('/'))} ${logoSvg ? `logoSvg=${JSON.stringify(logoSvg)} ` : ''}links={${JSON.stringify(navLinks)}} showCart={${Boolean(p.showCart)}} btnRadius=${JSON.stringify(btnRadius)} mutedBorder=${JSON.stringify(M)} />`;
    }
    case 'Breadcrumbs':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><nav aria-label="Breadcrumb"${styleAttr(innerObj)}><ol${styleAttr({ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', listStyle: 'none', margin: 0, padding: 0, fontSize: '13px' })}>${(p.items || []).map((it: any, idx: number, arr: any[]) => `<li${styleAttr({ display: 'inline-flex', alignItems: 'center', gap: '8px' })}>${idx === arr.length - 1 ? `<strong aria-current="page">${jsxText(it.label)}</strong>` : `${renderLink(it.url, jsxText(it.label), ctx, { textDecoration: 'none', opacity: 0.78 })}<span aria-hidden="true"${styleAttr({ opacity: 0.45 })}>${jsxText(p.separator || '/')}</span>`}</li>`).join('')}</ol></nav></div>`;
    case 'VerticalNav':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><nav aria-label=${JSON.stringify(String(p.title || 'Vertical navigation'))}${styleAttr(innerObj)}>${p.title ? `<div${styleAttr({ fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', opacity: 0.65, marginBottom: '10px' })}>${jsxText(p.title)}</div>` : ''}<ul${styleAttr({ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '6px' })}>${(p.links || []).map((l: any) => `<li>${renderLink(l.url, `<span>${jsxText(l.label)}</span>${l.badge ? `<span${styleAttr({ fontSize: '10px', fontWeight: 600, padding: '2px 6px', borderRadius: '999px', background: `${P}1a`, color: P })}>${jsxText(l.badge)}</span>` : ''}`, ctx, { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: '6px', textDecoration: 'none', fontSize: '13.5px' })}</li>`).join('')}</ul></nav></div>`;
    case 'DropdownMenu': {
      ctx.usedClientComponents.add('DropdownMenuBlock');
      const items = (p.items || []).map((it: any) => {
        const href = ctx.rewriteUrl(it.url);
        return { label: String(it.label || ''), description: it.description ? String(it.description) : undefined, href, external: /^https?:\/\//i.test(href) || href.startsWith('#') };
      });
      return `<DropdownMenuBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} label=${JSON.stringify(String(p.label || 'Menu'))} items={${JSON.stringify(items)}} btnRadius=${JSON.stringify(btnRadius)} radiusPx={${safeRadius}} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} />`;
    }
    case 'MegaMenu': {
      ctx.usedClientComponents.add('MegaMenuBlock');
      const groups = (p.groups || []).map((g: any) => ({
        title: String(g.title || ''),
        links: (g.links || []).map((l: any) => {
          const href = ctx.rewriteUrl(l.url);
          return { label: String(l.label || ''), href, external: /^https?:\/\//i.test(href) || href.startsWith('#') };
        }),
      }));
      return `<MegaMenuBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} brand=${JSON.stringify(String(p.brand || 'Brand'))} groups={${JSON.stringify(groups)}} btnRadius=${JSON.stringify(btnRadius)} mutedBorder=${JSON.stringify(M)} />`;
    }
    case 'Pagination': {
      ctx.usedClientComponents.add('PaginationBlock');
      return `<PaginationBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} totalPages={${Number(p.totalPages) || 5}} currentPage={${Number(p.currentPage) || 1}} showLabels={${p.showLabels !== false}} primaryColor=${JSON.stringify(P)} mutedBorder=${JSON.stringify(M)} />`;
    }
    case 'StepNav': {
      const steps = Array.isArray(p.steps) ? p.steps : [];
      const active = Math.max(1, Number(p.activeStep) || 1);
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><nav aria-label="Steps" className="cc-grid-cols"${styleAttr({ ...innerObj, display: 'grid', gap: '12px', gridTemplateColumns: `repeat(${Math.max(1, Math.min(4, steps.length))},minmax(0,1fr))` })}>${steps.map((s: any, i: number) => {
        const num = i + 1;
        const isCurrent = num === active;
        const isDone = num < active;
        return `<div${styleAttr({ padding: '12px', borderRadius: `${safeRadius}px`, border: `1px solid ${isCurrent ? P : M}` })}><div${styleAttr({ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' })}><span${styleAttr({ width: '22px', height: '22px', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: 600, background: isCurrent || isDone ? P : M, color: isCurrent || isDone ? '#fff' : 'inherit' })}>${num}</span><strong${styleAttr({ fontSize: '13.5px' })}>${jsxText(s.title)}</strong></div>${s.description ? `<p${styleAttr({ margin: 0, fontSize: '12.5px', opacity: 0.78 })}>${jsxText(s.description)}</p>` : ''}</div>`;
      }).join('')}</nav></div>`;
    }
    case 'TableOfContents':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><nav aria-label=${JSON.stringify(String(p.title || 'Table of contents'))}${styleAttr({ ...innerObj, padding: '16px', borderRadius: `${safeRadius}px`, border: `1px solid ${M}` })}>${p.title ? `<div${styleAttr({ fontSize: '13px', fontWeight: 600, marginBottom: '10px' })}>${jsxText(p.title)}</div>` : ''}<ul${styleAttr({ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '6px' })}>${(p.items || []).map((it: any) => `<li${styleAttr({ paddingLeft: `${((Number(it.level) || 2) - 1) * 12}px` })}><a href=${JSON.stringify(`#${String(it.anchorId || '').replace(/[^a-zA-Z0-9_-]/g, '')}`)}${styleAttr({ fontSize: '13px', textDecoration: 'none', color: P })}>${jsxText(it.label)}</a></li>`).join('')}</ul></nav></div>`;
    case 'BackToTop': {
      ctx.usedClientComponents.add('BackToTopBlock');
      return `<BackToTopBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} label=${JSON.stringify(String(p.label || 'Back to top'))} align=${JSON.stringify(String(p.align || 'left'))} variant=${JSON.stringify(String(p.variant || 'outline'))} primaryColor=${JSON.stringify(P)} mutedBorder=${JSON.stringify(M)} btnRadius=${JSON.stringify(btnRadius)} />`;
    }
    case 'SkipLink': {
      const tid = String(p.targetId || 'main-content').replace(/[^a-zA-Z0-9_-]/g, '') || 'main-content';
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr(innerObj)}><a href=${JSON.stringify(`#${tid}`)}${styleAttr({ display: 'inline-block', padding: '6px 12px', borderRadius: '6px', border: `1px solid ${P}`, color: P, fontSize: '12.5px', textDecoration: 'none' })}>${jsxText(p.label || 'Skip to main content')}</a></div></div>`;
    }

    // -----------------------------------------------------------------------
    // CONTENT & TYPOGRAPHY
    // -----------------------------------------------------------------------
    case 'Heading': {
      const tag = p.level === 'h1' ? 'h1' : p.level === 'h3' ? 'h3' : 'h2';
      const size = p.level === 'h1' ? 42 : p.level === 'h3' ? 20 : 30;
      const typo = typographyObject(node, project);
      const hObj = {
        ...(overridden.has('fontSize') ? {} : { fontSize: `${size}px` }),
        lineHeight: 1.15,
        letterSpacing: '-0.02em',
        fontWeight: 600,
        margin: 0,
        fontFamily: `'${headingFont}', sans-serif`,
        ...typo,
      };
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr(innerObj)}><${tag} className="cc-typo-target"${styleAttr(hObj)}>${jsxText(p.text || '')}</${tag}></div></div>`;
    }
    case 'Text': {
      const typo = typographyObject(node, project);
      const tObj = {
        ...(overridden.has('fontSize') ? {} : { fontSize: `${Number(theme.baseFontSize) || 16}px` }),
        lineHeight: 1.65,
        maxWidth: '68ch',
        margin: 0,
        ...typo,
      };
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr(innerObj)}><p className="cc-typo-target"${styleAttr(tObj)}>${jsxText(p.text || '')}</p></div></div>`;
    }
    case 'RichText':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, lineHeight: 1.65 })} dangerouslySetInnerHTML={{ __html: ${JSON.stringify(sanitizeHtml(p.html))} }} /></div>`;
    case 'Icon': {
      const sz = Math.max(12, Math.min(200, Number(p.size) || 28));
      const sw = Math.max(0.5, Math.min(5, Number(p.strokeWidth) || 2));
      const col = sanitizeCssColor(p.color || P, P);
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr(innerObj)}><span role="img" aria-label=${JSON.stringify(String(p.label || p.name || 'Icon'))}${styleAttr({ display: 'inline-flex', alignItems: 'center' })}>${renderSiteIcon(String(p.name || 'sparkles'), sz, col, sw)}</span></div></div>`;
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
      const fz = p.size === 'sm' ? '11px' : '12px';
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr(innerObj)}><span${styleAttr({ display: 'inline-flex', alignItems: 'center', padding: pad, borderRadius: '999px', background: pal.bg, color: pal.fg, border: `1px solid ${pal.border}`, fontSize: fz, fontWeight: 600 })}>${jsxText(p.text || 'Badge')}</span></div></div>`;
    }
    case 'TagList':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, display: 'flex', flexWrap: 'wrap', gap: sanitizeCssValue(p.gap || '8px', '8px') })}>${(p.tags || []).map((t: string) => `<span${styleAttr({ padding: '4px 10px', borderRadius: '6px', fontSize: '12px', border: `1px solid ${M}` })}>${jsxText(t)}</span>`).join('')}</div></div>`;
    case 'Avatar': {
      const sz = Math.max(20, Math.min(240, Number(p.size) || 56));
      const safeSrc = sanitizeImageUrl(p.src);
      const rad = p.shape === 'rounded' ? `${Math.max(6, safeRadius)}px` : '999px';
      const initials = String(p.name || 'CC').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]?.toUpperCase() || '').join('') || 'A';
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, display: 'inline-flex', alignItems: 'center' })}>${safeSrc ? `<img src=${JSON.stringify(safeSrc)} alt=${JSON.stringify(String(p.alt || p.name || 'Avatar'))}${styleAttr({ width: `${sz}px`, height: `${sz}px`, objectFit: 'cover', borderRadius: rad, display: 'block' })} />` : `<span role="img" aria-label=${JSON.stringify(String(p.alt || p.name || 'Avatar'))}${styleAttr({ display: 'inline-flex', width: `${sz}px`, height: `${sz}px`, borderRadius: rad, background: `${P}22`, color: P, alignItems: 'center', justifyContent: 'center', fontWeight: 600, fontSize: `${Math.max(12, Math.round(sz * 0.34))}px` })}>${jsxText(initials)}</span>`}</div></div>`;
    }
    case 'Blockquote': {
      const citeHref = p.citationUrl ? ctx.rewriteUrl(p.citationUrl) : '';
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><figure${styleAttr(innerObj)}><blockquote${styleAttr({ margin: 0, fontSize: '20px', lineHeight: 1.45, fontStyle: 'italic', maxWidth: '58ch' })}>&ldquo;${jsxText(p.quote || '')}&rdquo;</blockquote>${(p.author || p.citation) ? `<figcaption${styleAttr({ marginTop: '10px', fontSize: '13px', opacity: 0.78 })}>${p.author ? `<strong>${jsxText(p.author)}</strong>` : ''}${p.citation ? `<span>${p.author ? ': ' : ''}${citeHref && citeHref !== '#' ? `<a href=${JSON.stringify(citeHref)} rel="noopener noreferrer"${styleAttr({ textDecoration: 'underline' })}>${jsxText(p.citation)}</a>` : jsxText(p.citation)}</span>` : ''}</figcaption>` : ''}</figure></div>`;
    }
    case 'HighlightText':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><p${styleAttr({ ...innerObj, fontSize: '16px', lineHeight: 1.65 })}>${jsxText(p.prefix || '')}<mark${styleAttr({ background: sanitizeCssColor(p.highlightColor || '#fef08a', '#fef08a'), color: '#111827', padding: '1px 5px', borderRadius: '4px' })}>${jsxText(p.highlighted || '')}</mark>${jsxText(p.suffix || '')}</p></div>`;
    case 'CodeBlock': {
      ctx.usedClientComponents.add('CodeBlockClient');
      return `<CodeBlockClient className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} language=${JSON.stringify(String(p.language || 'text'))} code=${JSON.stringify(String(p.code ?? ''))} ${p.caption ? `caption=${JSON.stringify(String(p.caption))} ` : ''}showCopyButton={${p.showCopyButton !== false}} showLineNumbers={${Boolean(p.showLineNumbers)}} radiusPx={${safeRadius}} />`;
    }
    case 'InlineCode':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px' })}>${p.label ? `<span${styleAttr({ opacity: 0.75 })}>${jsxText(p.label)}</span>` : ''}<code${styleAttr({ padding: '3px 8px', borderRadius: '5px', border: `1px solid ${M}`, fontFamily: 'ui-monospace, monospace', fontSize: '12px' })}>${jsxText(p.code || '')}</code></div></div>`;
    case 'BulletList': {
      const tag = p.ordered ? 'ol' : 'ul';
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><${tag}${styleAttr({ ...innerObj, paddingLeft: '20px', display: 'grid', gap: sanitizeCssValue(p.spacing || '8px', '8px'), listStyleType: p.ordered ? 'decimal' : 'disc' })}>${(p.items || []).map((it: string) => `<li${styleAttr({ fontSize: '15px', lineHeight: 1.55 })}>${jsxText(it)}</li>`).join('')}</${tag}></div>`;
    }
    case 'DefinitionList':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><dl${styleAttr({ ...innerObj, display: 'grid', gap: '12px' })}>${(p.items || []).map((it: any) => `<div${styleAttr({ paddingBottom: '10px', borderBottom: `1px solid ${M}` })}><dt${styleAttr({ fontWeight: 600, fontSize: '14px' })}>${jsxText(it.term)}</dt><dd${styleAttr({ margin: '4px 0 0', fontSize: '14px', opacity: 0.85 })}>${jsxText(it.description)}</dd></div>`).join('')}</dl></div>`;
    case 'TextLink':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr(innerObj)}>${renderLink(p.url, jsxText(p.label || 'Link'), ctx, { color: P, textDecoration: p.underline !== false ? 'underline' : 'none', textUnderlineOffset: '4px', fontSize: '15px', fontWeight: 500 }, p.openInNewTab ? ' target="_blank"' : '')}</div></div>`;
    case 'StatusIndicator': {
      const dots: Record<string, string> = { online: '#10b981', busy: '#f59e0b', maintenance: '#3b82f6', offline: '#6b7280' };
      const dot = dots[String(p.status || 'online')] || '#10b981';
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px' })}><span aria-hidden="true"${styleAttr({ width: '9px', height: '9px', borderRadius: '999px', background: dot, display: 'inline-block' })} /><span>${jsxText(p.label || '')}</span></div></div>`;
    }
    case 'ProgressBar': {
      const max = Math.max(1, Number(p.max) || 100);
      const val = Math.max(0, Math.min(max, Number(p.value) || 0));
      const pct = Math.round((val / max) * 100);
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr(innerObj)}><div${styleAttr({ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px' })}><span>${jsxText(p.label || '')}</span>${p.showPercent !== false ? `<strong>${pct}%</strong>` : ''}</div><div role="progressbar" aria-label=${JSON.stringify(String(p.label || 'Progress'))} aria-valuenow={${val}} aria-valuemin={0} aria-valuemax={${max}}${styleAttr({ height: '10px', borderRadius: '999px', background: M, overflow: 'hidden' })}><div${styleAttr({ width: `${pct}%`, height: '100%', background: P, borderRadius: '999px' })} /></div></div></div>`;
    }
    case 'Table':
      return `<section className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, overflowX: 'auto' })}><table${styleAttr({ width: '100%', borderCollapse: 'collapse', fontSize: '14px' })}><thead><tr>${(p.headers || []).map((h: string) => `<th${styleAttr({ textAlign: 'left', padding: '10px 12px', borderBottom: `2px solid ${M}` })}>${jsxText(h)}</th>`).join('')}</tr></thead><tbody>${(p.rows || []).map((row: string[]) => `<tr>${(row || []).map((cell) => `<td${styleAttr({ padding: '10px 12px', borderBottom: `1px solid ${M}` })}>${jsxText(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
    case 'Button': {
      const s = (node.styles || {}) as Record<string, unknown>;
      const btnStyleObj = buildSanitizedStyleRecord(
        {
          background: s.background, backgroundColor: s.backgroundColor, backgroundImage: s.backgroundImage,
          color: s.color, borderRadius: s.borderRadius, borderWidth: s.borderWidth, borderStyle: s.borderStyle,
          borderColor: s.borderColor, boxShadow: s.boxShadow, fontSize: s.fontSize, fontWeight: s.fontWeight,
          fontFamily: s.fontFamily, padding: s.padding, opacity: s.opacity, transform: s.transform, transition: s.transition,
        },
        overridden
      );
      const isOutline = p.variant === 'outline' || theme.buttonStyle === 'outline';
      const finalBtnStyle = {
        display: 'inline-flex', alignItems: 'center', height: '42px', padding: '0 20px',
        borderRadius: btnRadius, background: isOutline ? 'transparent' : P, color: isOutline ? P : '#fff',
        border: `1px solid ${P}`, fontSize: '14px', textDecoration: 'none',
        ...btnStyleObj,
      };
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr(innerObj)}>${renderLink(p.url, jsxText(p.label || 'Button'), ctx, finalBtnStyle, ' className="cc-btn cc-btn-target"')}</div></div>`;
    }

    // -----------------------------------------------------------------------
    // MEDIA
    // -----------------------------------------------------------------------
    case 'Image': {
      const imgSrc = sanitizeImageUrl(p.src);
      const hasHeight = Boolean(node.styles?.height);
      const fit = sanitizeCssValue(node.styles?.objectFit, '');
      const pos = sanitizeCssValue(node.styles?.objectPosition, '');
      const imgStyleObj: Record<string, string> = {
        width: '100%',
        display: 'block',
        borderRadius: node.styles?.borderRadius ? sanitizeCssValue(node.styles.borderRadius, `${safeRadius}px`) : `${safeRadius}px`,
      };
      if (hasHeight) {
        imgStyleObj.height = p.caption ? 'calc(100% - 26px)' : '100%';
        imgStyleObj.objectFit = fit || 'cover';
      } else if (fit) {
        imgStyleObj.objectFit = fit;
      }
      if (pos) imgStyleObj.objectPosition = pos;
      if (node.styles?.aspectRatio) {
        imgStyleObj.aspectRatio = sanitizeCssValue(node.styles.aspectRatio, '');
        if (!imgStyleObj.objectFit) imgStyleObj.objectFit = 'cover';
      }
      const srcsetProp = p._packagedSrcset ? ` srcSet=${JSON.stringify(String(p._packagedSrcset))}` : '';
      const sizesProp = p._packagedSizes ? ` sizes=${JSON.stringify(String(p._packagedSizes))}` : '';
      let imgJsx = imgSrc
        ? `<img src=${JSON.stringify(imgSrc)}${srcsetProp}${sizesProp} alt=${JSON.stringify(String(p.alt || ''))} loading="lazy"${styleAttr(imgStyleObj)} />`
        : '';
      if (imgJsx && node.responsiveMedia) {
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
          sources.push(`<source media=${JSON.stringify(`(max-width: ${Math.round(bp.maxWidth)}px)`)} srcSet=${JSON.stringify(srcSet)}${entry.sizes ? ` sizes=${JSON.stringify(String(entry.sizes))}` : ''} />`);
        }
        if (sources.length > 0) {
          imgJsx = `<picture>${sources.join('')}${imgJsx}</picture>`;
        }
      }
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, ...(hasHeight ? { height: '100%' } : {}) })}>${imgJsx}${p.caption ? `<p${styleAttr({ fontSize: '12px', opacity: 0.7, marginTop: '10px' })}>${jsxText(p.caption)}</p>` : ''}</div></div>`;
    }
    case 'Gallery':
      return `<section id="work" className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div className="cc-gallery"${styleAttr({ ...innerObj, display: 'grid', gridTemplateColumns: `repeat(${Math.max(1, Math.min(8, Number(p.columns) || 3))},minmax(0,1fr))`, gap: '12px' })}>${(p.images || []).map((i: any) => {
        const s = sanitizeImageUrl(i.src);
        return s ? `<img src=${JSON.stringify(s)} alt=${JSON.stringify(String(i.alt || ''))} loading="lazy"${styleAttr({ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: `${safeRadius}px` })} />` : '';
      }).join('')}</div></section>`;
    case 'Carousel': {
      ctx.usedClientComponents.add('CarouselBlock');
      const slides = (p.slides || []).map((sl: any) => ({
        src: sanitizeImageUrl(sl.src) || undefined,
        title: String(sl.title || ''),
        caption: String(sl.caption || ''),
      }));
      return `<CarouselBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} slides={${JSON.stringify(slides)}} autoplay={${Boolean(p.autoplay)}} primaryColor=${JSON.stringify(P)} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} radiusPx={${safeRadius}} />`;
    }
    case 'Video': {
      const embed = safeVideoEmbedUrl(p.url);
      const hasHeight = Boolean(node.styles?.height);
      const vObj = hasHeight
        ? { width: '100%', height: '100%', border: 0, borderRadius: `${safeRadius}px` }
        : { width: '100%', aspectRatio: '16 / 9', border: 0, borderRadius: `${safeRadius}px` };
      return `<section className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, ...(hasHeight ? { height: '100%' } : {}) })}>${embed ? `<iframe src=${JSON.stringify(embed)} title="Embedded video" sandbox="allow-scripts allow-same-origin allow-presentation" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen${styleAttr(vObj)} />` : `<div${styleAttr({ ...vObj, display: 'grid', placeItems: 'center', border: `1px dashed ${M}`, opacity: 0.7 })}>No valid YouTube or Vimeo video URL provided.</div>`}</div></section>`;
    }
    case 'Audio': {
      const audioSrc = sanitizeAudioUrl(p.src);
      return `<section className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, padding: '20px', border: `1px solid ${M}`, borderRadius: `${safeRadius}px`, background: surface })}><strong${styleAttr({ display: 'block', fontSize: '15px' })}>${jsxText(p.title || '')}</strong><span${styleAttr({ display: 'block', fontSize: '12px', opacity: 0.7, margin: '4px 0 12px' })}>${jsxText(p.artist || '')}</span>${audioSrc ? `<audio controls src=${JSON.stringify(audioSrc)}${styleAttr({ width: '100%' })} />` : `<p${styleAttr({ fontSize: '12px', opacity: 0.65 })}>No valid audio URL provided.</p>`}</div></section>`;
    }
    case 'Figure': {
      const src = sanitizeImageUrl(p.src);
      const ratio = p.aspectRatio && p.aspectRatio !== 'auto' ? sanitizeCssValue(p.aspectRatio, '') : '';
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><figure${styleAttr(innerObj)}>${src ? `<img src=${JSON.stringify(src)} alt=${JSON.stringify(String(p.alt || ''))} loading="lazy"${styleAttr({ width: '100%', ...(ratio ? { aspectRatio: ratio, objectFit: 'cover' } : {}), borderRadius: `${safeRadius}px`, display: 'block' })} />` : ''}${p.caption ? `<figcaption${styleAttr({ marginTop: '8px', fontSize: '13px', opacity: 0.75 })}>${jsxText(p.caption)}</figcaption>` : ''}</figure></div>`;
    }
    case 'ImageCard': {
      const src = sanitizeImageUrl(p.src);
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, borderRadius: `${safeRadius}px`, border: `1px solid ${M}`, background: surface, overflow: 'hidden' })}>${src ? `<img src=${JSON.stringify(src)} alt=${JSON.stringify(String(p.alt || p.title || ''))} loading="lazy"${styleAttr({ width: '100%', height: '220px', objectFit: 'cover', display: 'block' })} />` : ''}<div${styleAttr({ padding: '20px' })}><h3${styleAttr({ margin: '0 0 8px', fontSize: '18px' })}>${jsxText(p.title || '')}</h3>${p.description ? `<p${styleAttr({ margin: '0 0 14px', fontSize: '14px', opacity: 0.8 })}>${jsxText(p.description)}</p>` : ''}${p.ctaLabel ? renderLink(p.ctaUrl, `${jsxText(p.ctaLabel)} -&gt;`, ctx, { fontSize: '13.5px', fontWeight: 600, color: P, textDecoration: 'none' }) : ''}</div></div></div>`;
    }
    case 'BeforeAfter': {
      ctx.usedClientComponents.add('BeforeAfterBlock');
      return `<BeforeAfterBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} beforeSrc=${JSON.stringify(sanitizeImageUrl(p.beforeSrc))} afterSrc=${JSON.stringify(sanitizeImageUrl(p.afterSrc))} beforeAlt=${JSON.stringify(String(p.beforeAlt || 'Before'))} afterAlt=${JSON.stringify(String(p.afterAlt || 'After'))} ${p.beforeLabel ? `beforeLabel=${JSON.stringify(String(p.beforeLabel))} ` : ''}${p.afterLabel ? `afterLabel=${JSON.stringify(String(p.afterLabel))} ` : ''}initialPosition={${Number(p.initialPosition) || 50}} primaryColor=${JSON.stringify(P)} radiusPx={${safeRadius}} />`;
    }
    case 'ImageLightbox': {
      ctx.usedClientComponents.add('LightboxBlock');
      return `<LightboxBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} src=${JSON.stringify(sanitizeImageUrl(p.src))} alt=${JSON.stringify(String(p.alt || ''))} ${p.caption ? `caption=${JSON.stringify(String(p.caption))} ` : ''}${p.zoomLabel ? `zoomLabel=${JSON.stringify(String(p.zoomLabel))} ` : ''}radiusPx={${safeRadius}} />`;
    }
    case 'MasonryGallery':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, columnCount: Math.max(1, Math.min(6, Number(p.columns) || 3)), columnGap: sanitizeCssValue(p.gap || '14px', '14px') })}>${(p.images || []).map((img: any) => {
        const s = sanitizeImageUrl(img.src);
        return s ? `<div${styleAttr({ breakInside: 'avoid', marginBottom: '14px' })}><img src=${JSON.stringify(s)} alt=${JSON.stringify(String(img.alt || ''))} loading="lazy"${styleAttr({ width: '100%', borderRadius: `${safeRadius}px`, display: 'block' })} />${img.caption ? `<div${styleAttr({ fontSize: '12px', opacity: 0.72, marginTop: '4px' })}>${jsxText(img.caption)}</div>` : ''}</div>` : '';
      }).join('')}</div></div>`;
    case 'LogoGrid':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr(innerObj)}>${p.title ? `<p${styleAttr({ margin: '0 0 16px', textAlign: 'center', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', opacity: 0.65 })}>${jsxText(p.title)}</p>` : ''}<div className="cc-grid-cols"${styleAttr({ display: 'grid', gap: '14px', gridTemplateColumns: `repeat(${Math.max(2, Math.min(6, Number(p.columns) || 4))},minmax(0,1fr))` })}>${(p.logos || []).map((lg: any) => {
        const lsrc = sanitizeImageUrl(lg.src);
        return `<div${styleAttr({ padding: '14px 16px', borderRadius: `${safeRadius}px`, border: `1px solid ${M}`, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '58px', fontWeight: 600, fontSize: '14px' })}>${lsrc ? `<img src=${JSON.stringify(lsrc)} alt=${JSON.stringify(String(lg.name || ''))}${styleAttr({ maxHeight: '32px', maxWidth: '100%', objectFit: 'contain' })} />` : jsxText(lg.name || '')}</div>`;
      }).join('')}</div></div></div>`;
    case 'FileDownload':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, padding: '18px', borderRadius: `${safeRadius}px`, border: `1px solid ${M}`, background: surface, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' })}><div><strong>${jsxText(p.title || '')}</strong>${p.description ? `<p${styleAttr({ margin: '4px 0 6px', fontSize: '13px', opacity: 0.78 })}>${jsxText(p.description)}</p>` : ''}<div${styleAttr({ fontSize: '12px', opacity: 0.65, fontFamily: 'monospace' })}>${jsxText(p.fileName || '')}${p.fileType ? ` (${jsxText(p.fileType)})` : ''}${p.fileSize ? ` - ${jsxText(p.fileSize)}` : ''}</div></div><a href=${JSON.stringify(ctx.rewriteUrl(p.url))}${p.fileName ? ` download=${JSON.stringify(String(p.fileName))}` : ''}${styleAttr({ display: 'inline-flex', alignItems: 'center', gap: '6px', height: '38px', padding: '0 16px', borderRadius: btnRadius, background: P, color: '#fff', fontSize: '13px', textDecoration: 'none' })}>${renderSiteIcon('download', 14, '#fff')}<span>Download</span></a></div></div>`;

    // -----------------------------------------------------------------------
    // INTERACTIVE
    // -----------------------------------------------------------------------
    case 'Tabs': {
      ctx.usedClientComponents.add('TabsBlock');
      const items = (p.tabs || []).map((t: any) => ({ title: String(t.title || ''), content: String(t.content || '') }));
      return `<TabsBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} items={${JSON.stringify(items)}} primaryColor=${JSON.stringify(P)} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} radiusPx={${safeRadius}} variant="tabs" />`;
    }
    case 'SegmentedControl': {
      ctx.usedClientComponents.add('TabsBlock');
      const options = Array.isArray(p.options) ? p.options : [];
      const items = options.map((o: any) => ({ title: String(o.label || ''), content: String(o.content || '') }));
      const defIdx = Math.max(0, options.findIndex((o: any) => o.value === p.defaultValue));
      return `<TabsBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} items={${JSON.stringify(items)}} primaryColor=${JSON.stringify(P)} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} radiusPx={${safeRadius}} variant="segment" defaultIndex={${defIdx}} />`;
    }
    case 'Accordion':
    case 'FAQ':
      return `<section className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr(innerObj)}>${(p.items || []).map((i: any) => `<details${styleAttr({ borderBottom: `1px solid ${M}`, padding: '16px 0' })}><summary${styleAttr({ cursor: 'pointer', fontSize: '15px', fontWeight: 500 })}>${jsxText(i.question)}</summary><p${styleAttr({ fontSize: '14px', lineHeight: 1.6, opacity: 0.75, margin: '12px 0 0' })}>${jsxText(i.answer)}</p></details>`).join('')}</div></section>`;
    case 'Collapsible':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><details${p.defaultOpen ? ' open' : ''}${styleAttr({ ...innerObj, padding: '12px 16px', borderRadius: `${safeRadius}px`, border: `1px solid ${M}`, background: surface })}><summary${styleAttr({ cursor: 'pointer', fontWeight: 500, fontSize: '14px' })}>${jsxText(p.summary || '')}</summary><p${styleAttr({ margin: '10px 0 0', fontSize: '13.5px', opacity: 0.84 })}>${jsxText(p.content || '')}</p></details></div>`;
    case 'Tooltip': {
      ctx.usedClientComponents.add('TooltipBlock');
      return `<TooltipBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} triggerLabel=${JSON.stringify(String(p.triggerLabel || 'Info'))} content=${JSON.stringify(String(p.content || ''))} btnRadius=${JSON.stringify(btnRadius)} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} />`;
    }
    case 'Popover':
    case 'Dialog':
    case 'Drawer':
    case 'Popup': {
      ctx.usedClientComponents.add('DisclosureBlock');
      const kind = node.type === 'Popover' ? 'popover' : node.type === 'Drawer' ? 'drawer' : node.type === 'Popup' ? 'popup' : 'dialog';
      const ctaHref = p.ctaUrl ? ctx.rewriteUrl(p.ctaUrl) : '';
      const safeSide = p.side === 'left' ? 'left' : p.side === 'right' ? 'right' : undefined;
      return `<DisclosureBlock kind=${JSON.stringify(kind)} className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} triggerLabel=${JSON.stringify(String(p.triggerLabel || 'Open'))} title=${JSON.stringify(String(p.title || ''))} body=${JSON.stringify(String(p.body || ''))} ${p.confirmLabel ? `confirmLabel=${JSON.stringify(String(p.confirmLabel))} ` : ''}${p.ctaLabel ? `ctaLabel=${JSON.stringify(String(p.ctaLabel))} ` : ''}${ctaHref ? `ctaHref=${JSON.stringify(ctaHref)} ` : ''}${safeSide ? `side=${JSON.stringify(safeSide)} ` : ''}primaryColor=${JSON.stringify(P)} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} radiusPx={${safeRadius}} btnRadius=${JSON.stringify(btnRadius)} />`;
    }
    case 'ToggleSwitch': {
      ctx.usedClientComponents.add('ToggleSwitchBlock');
      return `<ToggleSwitchBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} label=${JSON.stringify(String(p.label || ''))} ${p.description ? `description=${JSON.stringify(String(p.description))} ` : ''}defaultChecked={${Boolean(p.defaultChecked)}} primaryColor=${JSON.stringify(P)} mutedBorder=${JSON.stringify(M)} />`;
    }
    case 'AlertBanner': {
      ctx.usedClientComponents.add('DismissibleBannerBlock');
      return `<DismissibleBannerBlock kind="alert" className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} title=${JSON.stringify(String(p.title || ''))} message=${JSON.stringify(String(p.message || ''))} variant=${JSON.stringify(String(p.variant || 'info'))} dismissible={${p.dismissible !== false}} primaryColor=${JSON.stringify(P)} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} radiusPx={${safeRadius}} btnRadius=${JSON.stringify(btnRadius)} />`;
    }
    case 'AnnouncementBar': {
      ctx.usedClientComponents.add('DismissibleBannerBlock');
      const linkHref = p.linkUrl ? ctx.rewriteUrl(p.linkUrl) : '';
      return `<DismissibleBannerBlock kind="announcement" className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} message=${JSON.stringify(String(p.message || ''))} ${p.badge ? `badge=${JSON.stringify(String(p.badge))} ` : ''}${p.linkLabel ? `linkLabel=${JSON.stringify(String(p.linkLabel))} ` : ''}${linkHref ? `linkHref=${JSON.stringify(linkHref)} ` : ''}dismissible={${p.dismissible !== false}} primaryColor=${JSON.stringify(P)} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} radiusPx={${safeRadius}} btnRadius=${JSON.stringify(btnRadius)} />`;
    }
    case 'CookieNotice': {
      ctx.usedClientComponents.add('DismissibleBannerBlock');
      return `<DismissibleBannerBlock kind="cookie" className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} message=${JSON.stringify(String(p.message || ''))} ${p.acceptLabel ? `acceptLabel=${JSON.stringify(String(p.acceptLabel))} ` : ''}${p.declineLabel ? `declineLabel=${JSON.stringify(String(p.declineLabel))} ` : ''}primaryColor=${JSON.stringify(P)} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} radiusPx={${safeRadius}} btnRadius=${JSON.stringify(btnRadius)} />`;
    }
    case 'Stepper': {
      ctx.usedClientComponents.add('StepperBlock');
      const steps = (p.steps || []).map((s: any) => ({ title: String(s.title || ''), content: String(s.content || '') }));
      return `<StepperBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} steps={${JSON.stringify(steps)}} initialStep={${Number(p.initialStep) || 1}} primaryColor=${JSON.stringify(P)} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} radiusPx={${safeRadius}} />`;
    }

    // -----------------------------------------------------------------------
    // CONVERSION & MARKETING
    // -----------------------------------------------------------------------
    case 'Features':
      return `<section id="features" className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: '32px' })}>${(p.items || []).map((i: any) => `<div><div${styleAttr({ width: '28px', height: '2px', background: P, marginBottom: '16px' })} /><h3${styleAttr({ fontSize: '18px', fontWeight: 500, margin: '0 0 8px' })}>${jsxText(i.title)}</h3><p${styleAttr({ fontSize: '14px', lineHeight: 1.6, opacity: 0.75, margin: 0 })}>${jsxText(i.text)}</p></div>`).join('')}</div></section>`;
    case 'Pricing':
      return `<section id="pricing" className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: '16px' })}>${(p.plans || []).map((plan: any) => `<div${styleAttr({ border: `1px solid ${plan.highlighted ? P : M}`, borderRadius: `${safeRadius}px`, padding: '24px', background: surface })}><div${styleAttr({ fontSize: '14px', fontWeight: 500 })}>${jsxText(plan.name)}</div><div${styleAttr({ fontSize: '34px', fontWeight: 600, letterSpacing: '-0.03em', margin: '12px 0 20px' })}>${jsxText(plan.price)}</div><ul${styleAttr({ listStyle: 'none', padding: 0, margin: '0 0 24px', fontSize: '14px', lineHeight: 1.9 })}>${String(plan.features || '').split('\n').filter(Boolean).map((f) => `<li>${jsxText(f)}</li>`).join('')}</ul>${renderLink(plan.url, jsxText(plan.cta || 'Choose'), ctx, { display: 'inline-flex', alignItems: 'center', height: '38px', padding: '0 16px', borderRadius: btnRadius, background: P, color: '#fff', fontSize: '13px', textDecoration: 'none' }, ' className="cc-btn"')}</div>`).join('')}</div></section>`;
    case 'Testimonial':
      return `<section className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr(innerObj)}><blockquote${styleAttr({ margin: 0, fontSize: '24px', lineHeight: 1.35, letterSpacing: '-0.02em', maxWidth: '44ch' })}>&ldquo;${jsxText(p.quote || '')}&rdquo;</blockquote><p${styleAttr({ fontSize: '13px', opacity: 0.7, marginTop: '20px' })}>${jsxText(p.author || '')}${p.role ? ` | ${jsxText(p.role)}` : ''}</p></div></section>`;
    case 'StatsCounter':
      return `<section className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: '24px' })}>${(p.items || []).map((st: any) => `<div${styleAttr({ padding: '18px', border: `1px solid ${M}`, borderRadius: `${safeRadius}px`, background: surface })}><div${styleAttr({ fontSize: '32px', fontWeight: 600, color: P })}>${jsxText(st.value)}</div><div${styleAttr({ fontSize: '13px', opacity: 0.75, marginTop: '4px' })}>${jsxText(st.label)}</div></div>`).join('')}</div></section>`;
    case 'Countdown': {
      ctx.usedClientComponents.add('CountdownBlock');
      return `<CountdownBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} title=${JSON.stringify(String(p.title || ''))} targetDate=${JSON.stringify(String(p.targetDate || ''))} expiredText=${JSON.stringify(String(p.expiredText || 'Live now'))} primaryColor=${JSON.stringify(P)} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} radiusPx={${safeRadius}} />`;
    }
    case 'CallToAction':
      return `<section className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, textAlign: p.align === 'center' ? 'center' : 'left' })}>${p.eyebrow ? `<div${styleAttr({ fontSize: '12px', fontWeight: 600, color: P, textTransform: 'uppercase', marginBottom: '8px' })}>${jsxText(p.eyebrow)}</div>` : ''}<h2${styleAttr({ margin: p.align === 'center' ? '0 auto' : '0', maxWidth: '24ch', fontSize: '32px', lineHeight: 1.15 })}>${jsxText(p.title || '')}</h2>${p.description ? `<p${styleAttr({ margin: p.align === 'center' ? '14px auto 24px' : '14px 0 24px', maxWidth: '54ch', opacity: 0.8 })}>${jsxText(p.description)}</p>` : ''}<div${styleAttr({ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: p.align === 'center' ? 'center' : 'flex-start' })}>${p.primaryLabel ? renderLink(p.primaryUrl, jsxText(p.primaryLabel), ctx, { display: 'inline-flex', alignItems: 'center', height: '42px', padding: '0 20px', borderRadius: btnRadius, background: P, color: '#fff', textDecoration: 'none', fontSize: '14px' }) : ''}${p.secondaryLabel ? renderLink(p.secondaryUrl, jsxText(p.secondaryLabel), ctx, { display: 'inline-flex', alignItems: 'center', height: '42px', padding: '0 20px', borderRadius: btnRadius, border: `1px solid ${M}`, textDecoration: 'none', fontSize: '14px' }) : ''}</div></div></section>`;
    case 'FeatureCard':
      return `<div className=${JSON.stringify(cls)}${styleAttr({ ...wrapObj, border: `1px solid ${M}`, borderRadius: `${safeRadius}px` })}><div${styleAttr({ display: 'inline-flex', padding: '8px', borderRadius: '8px', background: `${P}14`, color: P, marginBottom: '12px' })}>${renderSiteIcon('sparkles', 18, P)}</div><h3${styleAttr({ margin: '0 0 8px', fontSize: '17px' })}>${jsxText(p.title || '')}</h3><p${styleAttr({ margin: '0 0 12px', fontSize: '14px', opacity: 0.8 })}>${jsxText(p.description || '')}</p>${p.linkLabel ? renderLink(p.linkUrl, `${jsxText(p.linkLabel)} -&gt;`, ctx, { fontSize: '13px', fontWeight: 600, color: P, textDecoration: 'none' }) : ''}</div>`;
    case 'BenefitList':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr(innerObj)}>${p.title ? `<h3${styleAttr({ margin: '0 0 14px', fontSize: '18px' })}>${jsxText(p.title)}</h3>` : ''}<ul className="cc-grid-cols"${styleAttr({ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '10px', gridTemplateColumns: `repeat(${Math.max(1, Math.min(3, Number(p.columns) || 2))},minmax(0,1fr))` })}>${(p.items || []).map((it: string) => `<li${styleAttr({ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px' })}>${renderSiteIcon('check', 16, P)}<span>${jsxText(it)}</span></li>`).join('')}</ul></div></div>`;
    case 'RatingStars': {
      const max = Math.max(1, Math.min(10, Number(p.maxRating) || 5));
      const rating = Math.max(0, Math.min(max, Number(p.rating) || 0));
      const filled = Math.round(rating);
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' })}><div${styleAttr({ display: 'inline-flex', gap: '2px' })} aria-label=${JSON.stringify(`${rating} out of ${max} stars`)}>${Array.from({ length: max }, (_, i) => renderSiteIcon('star', 16, i < filled ? '#f59e0b' : '#94a3b8', 2, i < filled ? '#f59e0b' : 'none')).join('')}</div><strong>${rating.toFixed(1)}</strong><span${styleAttr({ fontSize: '13px', opacity: 0.72 })}>(${Number(p.reviewCount || 0)}) ${jsxText(p.label || '')}</span></div></div>`;
    }
    case 'PricingCard':
      return `<div className=${JSON.stringify(cls)}${styleAttr({ ...wrapObj, border: `1px solid ${p.highlighted ? P : M}`, borderRadius: `${safeRadius}px` })}><div${styleAttr({ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' })}><strong>${jsxText(p.name || '')}</strong>${p.badge ? `<span${styleAttr({ fontSize: '11px', padding: '2px 8px', borderRadius: '999px', background: `${P}18`, color: P })}>${jsxText(p.badge)}</span>` : ''}</div><div${styleAttr({ fontSize: '30px', fontWeight: 700, marginBottom: '8px' })}>${jsxText(p.price || '')} <span${styleAttr({ fontSize: '13px', fontWeight: 400, opacity: 0.7 })}>${jsxText(p.period || '')}</span></div>${p.description ? `<p${styleAttr({ margin: '0 0 14px', fontSize: '13.5px', opacity: 0.8 })}>${jsxText(p.description)}</p>` : ''}<ul${styleAttr({ listStyle: 'none', margin: '0 0 18px', padding: 0, display: 'grid', gap: '6px' })}>${(p.features || []).map((f: string) => `<li${styleAttr({ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '13.5px' })}>${renderSiteIcon('check', 14, P)}<span>${jsxText(f)}</span></li>`).join('')}</ul>${p.ctaLabel ? renderLink(p.ctaUrl, jsxText(p.ctaLabel), ctx, { display: 'flex', alignItems: 'center', justifyContent: 'center', height: '40px', borderRadius: btnRadius, background: p.highlighted ? P : 'transparent', border: `1px solid ${p.highlighted ? P : M}`, color: p.highlighted ? '#fff' : 'inherit', textDecoration: 'none', fontSize: '13.5px', fontWeight: 600 }) : ''}</div>`;
    case 'ComparisonTable':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, overflowX: 'auto' })}><table${styleAttr({ width: '100%', borderCollapse: 'collapse', fontSize: '14px' })}><thead><tr><th${styleAttr({ textAlign: 'left', padding: '12px 10px', borderBottom: `2px solid ${M}` })}>Feature</th>${(p.plans || []).map((pl: string) => `<th${styleAttr({ textAlign: 'left', padding: '12px 10px', borderBottom: `2px solid ${M}` })}>${jsxText(pl)}</th>`).join('')}</tr></thead><tbody>${(p.rows || []).map((r: any) => `<tr><td${styleAttr({ padding: '10px', borderBottom: `1px solid ${M}`, fontWeight: 500 })}>${jsxText(r.feature)}</td>${(r.values || []).map((v: string) => `<td${styleAttr({ padding: '10px', borderBottom: `1px solid ${M}` })}>${jsxText(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
    case 'TeamMemberCard': {
      const av = sanitizeImageUrl(p.avatar);
      return `<div className=${JSON.stringify(cls)}${styleAttr({ ...wrapObj, border: `1px solid ${M}`, borderRadius: `${safeRadius}px` })}>${av ? `<img src=${JSON.stringify(av)} alt=${JSON.stringify(String(p.name || ''))}${styleAttr({ width: '64px', height: '64px', borderRadius: '999px', objectFit: 'cover', marginBottom: '12px' })} />` : ''}<div${styleAttr({ fontWeight: 600, fontSize: '16px' })}>${jsxText(p.name || '')}</div><div${styleAttr({ fontSize: '12.5px', color: P, marginBottom: '8px' })}>${jsxText(p.role || '')}</div><p${styleAttr({ margin: '0 0 10px', fontSize: '13.5px', opacity: 0.8 })}>${jsxText(p.bio || '')}</p>${p.linkUrl && sanitizeLinkUrl(p.linkUrl) !== '#' ? renderLink(p.linkUrl, 'Profile -&gt;', ctx, { fontSize: '12.5px', fontWeight: 500, color: P, textDecoration: 'none' }) : ''}</div>`;
    }
    case 'Timeline':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, display: 'grid', gap: '16px' })}>${(p.items || []).map((it: any, idx: number) => `<div${styleAttr({ display: 'grid', gridTemplateColumns: '28px 1fr', gap: '12px', alignItems: 'start' })}><div${styleAttr({ width: '26px', height: '26px', borderRadius: '999px', background: `${P}1a`, color: P, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: 700 })}>${idx + 1}</div><div><div${styleAttr({ fontSize: '11.5px', fontWeight: 600, color: P })}>${jsxText(it.date)}</div><div${styleAttr({ fontSize: '15.5px', fontWeight: 600 })}>${jsxText(it.title)}</div><p${styleAttr({ margin: '4px 0 0', fontSize: '13.5px', opacity: 0.8 })}>${jsxText(it.description)}</p></div></div>`).join('')}</div></div>`;
    case 'CaseStudyCard': {
      const img = sanitizeImageUrl(p.image);
      return `<div className=${JSON.stringify(cls)}${styleAttr({ ...wrapObj, border: `1px solid ${M}`, borderRadius: `${safeRadius}px` })}>${img ? `<img src=${JSON.stringify(img)} alt=${JSON.stringify(String(p.title || ''))} loading="lazy"${styleAttr({ width: '100%', height: '190px', objectFit: 'cover', borderRadius: '6px', marginBottom: '12px' })} />` : ''}${p.category ? `<div${styleAttr({ fontSize: '11.5px', fontWeight: 600, color: P })}>${jsxText(p.category)}</div>` : ''}<h3${styleAttr({ margin: '4px 0', fontSize: '18px' })}>${jsxText(p.title || '')}</h3>${p.metric ? `<div${styleAttr({ fontSize: '13px', fontWeight: 600, marginBottom: '6px' })}>${jsxText(p.metric)}</div>` : ''}<p${styleAttr({ margin: '0 0 10px', fontSize: '13.5px', opacity: 0.8 })}>${jsxText(p.summary || '')}</p>${p.url && sanitizeLinkUrl(p.url) !== '#' ? renderLink(p.url, 'Read case study -&gt;', ctx, { fontSize: '13px', fontWeight: 600, color: P, textDecoration: 'none' }) : ''}</div>`;
    }

    // -----------------------------------------------------------------------
    // SOCIAL
    // -----------------------------------------------------------------------
    case 'SocialIcons':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: p.align === 'center' ? 'center' : 'flex-start' })}>${(p.links || []).map((l: any) => `<a href=${JSON.stringify(ctx.rewriteUrl(l.url))} target="_blank" rel="noopener noreferrer"${styleAttr({ padding: '6px 12px', border: `1px solid ${M}`, borderRadius: `${safeRadius}px`, fontSize: '13px', textDecoration: 'none' })}>${jsxText(l.platform)}</a>`).join('')}</div></div>`;
    case 'SocialShare': {
      ctx.usedClientComponents.add('SocialShareBlock');
      const platforms = Array.isArray(p.platforms) ? p.platforms : ['x', 'linkedin', 'email', 'copy'];
      return `<SocialShareBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} title=${JSON.stringify(String(p.title || 'Share'))} ${p.url ? `url=${JSON.stringify(String(p.url))} ` : ''}platforms={${JSON.stringify(platforms)}} btnRadius=${JSON.stringify(btnRadius)} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} />`;
    }
    case 'AuthorCard': {
      const av = sanitizeImageUrl(p.avatar);
      return `<div className=${JSON.stringify(cls)}${styleAttr({ ...wrapObj, border: `1px solid ${M}`, borderRadius: `${safeRadius}px` })}><div${styleAttr({ display: 'flex', alignItems: 'center', gap: '12px' })}>${av ? `<img src=${JSON.stringify(av)} alt=${JSON.stringify(String(p.name || ''))}${styleAttr({ width: '52px', height: '52px', borderRadius: '999px', objectFit: 'cover' })} />` : ''}<div><strong>${jsxText(p.name || '')}</strong><div${styleAttr({ fontSize: '12.5px', opacity: 0.72 })}>${jsxText(p.role || '')}</div></div></div>${p.bio ? `<p${styleAttr({ margin: '10px 0 0', fontSize: '13.5px', opacity: 0.84 })}>${jsxText(p.bio)}</p>` : ''}${p.url && sanitizeLinkUrl(p.url) !== '#' ? renderLink(p.url, 'All articles -&gt;', ctx, { display: 'inline-block', marginTop: '10px', fontSize: '12.5px', fontWeight: 500, color: P, textDecoration: 'none' }) : ''}</div>`;
    }

    // -----------------------------------------------------------------------
    // FORMS & INPUTS
    // -----------------------------------------------------------------------
    case 'Form': {
      ctx.usedClientComponents.add('FormControls');
      const fields = (p.fields || [
        { name: 'name', label: 'Name', type: 'text', required: true },
        { name: 'email', label: 'Email', type: 'email', required: true },
        { name: 'message', label: 'Message', type: 'textarea', required: true },
      ]) as any[];
      const safeEndpoint = sanitizeWebhookUrl(p.recipient || '');
      const allowedFieldTypes = new Set(['text', 'email', 'phone', 'tel', 'date', 'number', 'url']);
      const fieldJsx = fields.map((f, idx) => {
        const fname = String(f.name || `field_${idx}`);
        if (f.type === 'textarea') {
          return `<label key={${idx}}${styleAttr({ display: 'grid', gap: '6px', fontSize: '13px' })}><span>${jsxText(f.label)}${f.required ? ' *' : ''}</span><textarea name=${JSON.stringify(fname)} required={${Boolean(f.required)}} placeholder=${JSON.stringify(String(f.placeholder || ''))} rows={4}${styleAttr({ padding: '12px', borderRadius: `${safeRadius}px`, border: `1px solid ${M}`, background: 'transparent', color: 'inherit' })} /></label>`;
        }
        if (f.type === 'select') {
          const opts = Array.isArray(f.options) ? f.options.map(String) : [];
          return `<CustomSelectField key={${idx}} className="cc-select-wrap" label=${JSON.stringify(String(f.label || 'Select'))} name=${JSON.stringify(fname)} options={${JSON.stringify(opts)}} required={${Boolean(f.required)}} radiusPx={${safeRadius}} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} />`;
        }
        if (f.type === 'checkbox') {
          return `<label key={${idx}}${styleAttr({ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' })}><input type="checkbox" name=${JSON.stringify(fname)} required={${Boolean(f.required)}} /><span>${jsxText(f.label)}</span></label>`;
        }
        if (f.type === 'radio') {
          const opts = Array.isArray(f.options) ? f.options : ['Option A', 'Option B'];
          return `<fieldset key={${idx}}${styleAttr({ border: 0, margin: 0, padding: 0, display: 'grid', gap: '8px' })}><legend${styleAttr({ fontSize: '13px', fontWeight: 500 })}>${jsxText(f.label)}</legend>${opts.map((o: string) => `<label${styleAttr({ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' })}><input type="radio" name=${JSON.stringify(fname)} value=${JSON.stringify(String(o))} /><span>${jsxText(o)}</span></label>`).join('')}</fieldset>`;
        }
        if (f.type === 'file') {
          return `<label key={${idx}}${styleAttr({ display: 'grid', gap: '6px', fontSize: '13px' })}><span>${jsxText(f.label)}</span><input type="file" name=${JSON.stringify(fname)} required={${Boolean(f.required)}} /></label>`;
        }
        const itype = allowedFieldTypes.has(f.type) ? f.type : 'text';
        return `<label key={${idx}}${styleAttr({ display: 'grid', gap: '6px', fontSize: '13px' })}><span>${jsxText(f.label)}${f.required ? ' *' : ''}</span><input type=${JSON.stringify(itype)} name=${JSON.stringify(fname)} required={${Boolean(f.required)}} placeholder=${JSON.stringify(String(f.placeholder || ''))}${styleAttr({ height: '40px', padding: '0 12px', borderRadius: `${safeRadius}px`, border: `1px solid ${M}`, background: 'transparent', color: 'inherit' })} /></label>`;
      }).join('');
      return `<ExportFormWrapper className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr({ ...innerObj, display: 'grid', gap: '12px', maxWidth: '520px' })}} title=${JSON.stringify(String(p.title || ''))} endpoint=${JSON.stringify(safeEndpoint)}>${fieldJsx}<button type="submit"${styleAttr({ height: '42px', borderRadius: btnRadius, border: 0, background: P, color: '#fff', fontSize: '14px', cursor: 'pointer' })}>${jsxText(p.buttonLabel || 'Send')}</button></ExportFormWrapper>`;
    }
    case 'FormContainer': {
      ctx.usedClientComponents.add('FormControls');
      const safeEndpoint = sanitizeWebhookUrl(p.submitUrl || '');
      return `<ExportFormWrapper className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr({ maxWidth: '640px', margin: '0 auto', display: 'grid', gap: '12px' })}} title=${JSON.stringify(String(p.title || ''))} endpoint=${JSON.stringify(safeEndpoint)} resetOnSubmit={${p.resetOnSubmit !== false}}>${renderChildren()}</ExportFormWrapper>`;
    }
    case 'TextField': {
      const allowed = new Set(['text', 'email', 'password', 'number', 'tel', 'url']);
      const itype = allowed.has(String(p.inputType)) ? String(p.inputType) : 'text';
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><label${styleAttr({ display: 'grid', gap: '6px', fontSize: '13px' })}><span${styleAttr({ fontWeight: 500 })}>${jsxText(p.label || 'Field')}${p.required ? ` <span aria-hidden="true"${styleAttr({ color: '#dc2626' })}>*</span>` : ''}</span><input type=${JSON.stringify(itype)} name=${JSON.stringify(String(p.name || 'field'))} required={${Boolean(p.required)}} placeholder=${JSON.stringify(String(p.placeholder || ''))} autoComplete="off"${styleAttr({ height: '40px', padding: '0 12px', borderRadius: `${safeRadius}px`, border: `1px solid ${M}`, background: surface, color: 'inherit', fontSize: '13.5px' })} />${p.helpText ? `<span${styleAttr({ fontSize: '11.5px', opacity: 0.7 })}>${jsxText(p.helpText)}</span>` : ''}</label></div>`;
    }
    case 'TextareaField':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><label${styleAttr({ display: 'grid', gap: '6px', fontSize: '13px' })}><span${styleAttr({ fontWeight: 500 })}>${jsxText(p.label || 'Message')}${p.required ? ` <span aria-hidden="true"${styleAttr({ color: '#dc2626' })}>*</span>` : ''}</span><textarea name=${JSON.stringify(String(p.name || 'message'))} rows={${Math.max(2, Math.min(12, Number(p.rows) || 4))}} required={${Boolean(p.required)}} placeholder=${JSON.stringify(String(p.placeholder || ''))}${styleAttr({ padding: '10px 12px', borderRadius: `${safeRadius}px`, border: `1px solid ${M}`, background: surface, color: 'inherit', fontSize: '13.5px' })} />${p.helpText ? `<span${styleAttr({ fontSize: '11.5px', opacity: 0.7 })}>${jsxText(p.helpText)}</span>` : ''}</label></div>`;
    case 'SelectField': {
      ctx.usedClientComponents.add('FormControls');
      const options = Array.isArray(p.options) ? p.options.map(String) : [];
      return `<CustomSelectField className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} label=${JSON.stringify(String(p.label || 'Select'))} name=${JSON.stringify(String(p.name || 'select'))} options={${JSON.stringify(options)}} ${p.placeholder ? `placeholder=${JSON.stringify(String(p.placeholder))} ` : ''}required={${Boolean(p.required)}} ${p.helpText ? `helpText=${JSON.stringify(String(p.helpText))} ` : ''}radiusPx={${safeRadius}} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} />`;
    }
    case 'CheckboxField':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><label${styleAttr({ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13.5px', cursor: 'pointer' })}><input type="checkbox" name=${JSON.stringify(String(p.name || 'agree'))} defaultChecked={${Boolean(p.defaultChecked)}} required={${Boolean(p.required)}} /><span >${jsxText(p.label || '')}</span></label>${p.helpText ? `<div${styleAttr({ fontSize: '11.5px', opacity: 0.7, marginTop: '4px', paddingLeft: '26px' })}>${jsxText(p.helpText)}</div>` : ''}</div>`;
    case 'RadioGroupField':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><fieldset${styleAttr({ border: 0, margin: 0, padding: 0, display: 'grid', gap: '8px' })}><legend${styleAttr({ fontSize: '13px', fontWeight: 500, marginBottom: '4px' })}>${jsxText(p.label || '')}</legend>${(p.options || []).map((o: string) => `<label${styleAttr({ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13.5px', cursor: 'pointer' })}><input type="radio" name=${JSON.stringify(String(p.name || `rg-${node.outputId}`))} value=${JSON.stringify(String(o))} defaultChecked={${o === p.defaultValue}} required={${Boolean(p.required)}} /><span>${jsxText(o)}</span></label>`).join('')}</fieldset></div>`;
    case 'RangeField': {
      ctx.usedClientComponents.add('FormControls');
      const min = Number.isFinite(Number(p.min)) ? Number(p.min) : 0;
      const max = Number.isFinite(Number(p.max)) ? Number(p.max) : 100;
      const step = Number.isFinite(Number(p.step)) && Number(p.step) > 0 ? Number(p.step) : 1;
      const defVal = Number.isFinite(Number(p.defaultValue)) ? Number(p.defaultValue) : min;
      return `<RangeFieldControl className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} label=${JSON.stringify(String(p.label || 'Range'))} name=${JSON.stringify(String(p.name || 'range'))} min={${min}} max={${max}} step={${step}} defaultValue={${defVal}} primaryColor=${JSON.stringify(P)} />`;
    }
    case 'DateField':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><label${styleAttr({ display: 'grid', gap: '6px', fontSize: '13px' })}><span${styleAttr({ fontWeight: 500 })}>${jsxText(p.label || '')}${p.required ? ` <span aria-hidden="true"${styleAttr({ color: '#dc2626' })}>*</span>` : ''}</span><input type=${JSON.stringify(p.mode === 'time' ? 'time' : 'date')} name=${JSON.stringify(String(p.name || 'date'))} ${p.min ? `min=${JSON.stringify(String(p.min))} ` : ''}${p.max ? `max=${JSON.stringify(String(p.max))} ` : ''}required={${Boolean(p.required)}}${styleAttr({ height: '40px', padding: '0 12px', borderRadius: `${safeRadius}px`, border: `1px solid ${M}`, background: surface, color: 'inherit', fontSize: '13.5px' })} /></label></div>`;
    case 'FileField':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><label${styleAttr({ display: 'grid', gap: '6px', fontSize: '13px' })}><span${styleAttr({ fontWeight: 500 })}>${jsxText(p.label || '')}</span><input type="file" name=${JSON.stringify(String(p.name || 'file'))}${p.accept ? ` accept=${JSON.stringify(String(p.accept))}` : ''}${styleAttr({ fontSize: '12.5px' })} />${p.helpText ? `<span${styleAttr({ fontSize: '11.5px', opacity: 0.7 })}>${jsxText(p.helpText)}</span>` : ''}</label></div>`;
    case 'FormButton': {
      const isReset = p.actionType === 'reset';
      const isOutline = p.variant === 'outline' || isReset;
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><button type=${JSON.stringify(isReset ? 'reset' : 'submit')} className="cc-btn-target"${styleAttr({ height: '40px', padding: '0 20px', borderRadius: btnRadius, border: `1px solid ${isOutline ? M : P}`, background: isOutline ? 'transparent' : P, color: isOutline ? 'inherit' : '#fff', fontSize: '13.5px', fontWeight: 500, cursor: 'pointer' })}>${jsxText(p.label || (isReset ? 'Reset' : 'Submit'))}</button></div>`;
    }

    // -----------------------------------------------------------------------
    // BUSINESS & UTILITY
    // -----------------------------------------------------------------------
    case 'Newsletter': {
      ctx.usedClientComponents.add('FormControls');
      return `<ExportFormWrapper className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr({ ...innerObj, padding: '28px', border: `1px solid ${M}`, borderRadius: `${safeRadius}px`, background: surface })}} title=${JSON.stringify(String(p.title || ''))} endpoint=""><p${styleAttr({ margin: '0 0 16px', fontSize: '14px', opacity: 0.75 })}>${jsxText(p.subtitle || '')}</p><div${styleAttr({ display: 'flex', gap: '10px', flexWrap: 'wrap' })}><input type="email" name="email" required placeholder=${JSON.stringify(String(p.placeholder || 'you@example.com'))}${styleAttr({ flex: 1, minWidth: '220px', height: '40px', padding: '0 12px', borderRadius: `${safeRadius}px`, border: `1px solid ${M}`, background: 'transparent', color: 'inherit' })} /><button type="submit"${styleAttr({ height: '40px', padding: '0 18px', borderRadius: btnRadius, border: 0, background: P, color: '#fff', cursor: 'pointer' })}>${jsxText(p.buttonLabel || 'Subscribe')}</button></div></ExportFormWrapper>`;
    }
    case 'ProductGrid': {
      ctx.usedClientComponents.add('ProductGridBlock');
      const products = ctx.doc.publicProducts.map((pr) => ({
        id: pr.id,
        title: pr.title,
        description: pr.description,
        price: Number(pr.price) || 0,
        currency: pr.currency || '$',
        category: pr.category || 'General',
        image: sanitizeImageUrl(pr.image),
        isDigital: Boolean(pr.isDigital),
      }));
      return `<ProductGridBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} title=${JSON.stringify(String(p.title || 'Shop'))} showFilter={${Boolean(p.showFilter)}} products={${JSON.stringify(products)}} primaryColor=${JSON.stringify(P)} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} radiusPx={${safeRadius}} btnRadius=${JSON.stringify(btnRadius)} />`;
    }
    case 'BlogFeed': {
      ctx.usedClientComponents.add('BlogFeedBlock');
      const posts = ctx.doc.publicCmsItems
        .filter((item) => !p.collectionId || item.collectionId === p.collectionId)
        .map((post) => ({
          id: post.id,
          slug: post.slug,
          title: post.title,
          excerpt: post.excerpt,
          coverImage: sanitizeImageUrl(post.coverImage) || undefined,
          category: post.category,
          tags: post.tags,
          href: ctx.resolveCmsPostPath(safeSlug(post.slug, 'post')),
        }));
      return `<BlogFeedBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} title=${JSON.stringify(String(p.title || 'Blog'))} showSearch={${p.showSearch !== false}} posts={${JSON.stringify(posts)}} primaryColor=${JSON.stringify(P)} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} radiusPx={${safeRadius}} />`;
    }
    case 'Booking': {
      ctx.usedClientComponents.add('FormControls');
      const services = ctx.doc.publicBookingServices;
      const srvOpts = services.length
        ? services.map((sv) => `${sv.name} (${Number(sv.durationMin) || 30}m)`)
        : ['Consultation (30m)'];
      return `<ExportFormWrapper className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr({ ...innerObj, padding: '24px', border: `1px solid ${M}`, borderRadius: `${safeRadius}px`, background: surface, display: 'grid', gap: '12px', maxWidth: '500px' })}} title=${JSON.stringify(String(p.title || 'Book'))} endpoint=""><p${styleAttr({ margin: '0 0 8px', fontSize: '14px', opacity: 0.75 })}>${jsxText(p.subtitle || '')}</p><CustomSelectField className="cc-select-wrap" label="Service" name="service" options={${JSON.stringify(srvOpts)}} radiusPx={${safeRadius}} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} /><input type="date" name="date" required aria-label="Appointment date"${styleAttr({ height: '40px', padding: '0 12px', borderRadius: `${safeRadius}px`, border: `1px solid ${M}`, background: 'transparent', color: 'inherit' })} /><input type="text" name="name" required placeholder="Your Name" aria-label="Your Name"${styleAttr({ height: '40px', padding: '0 12px', borderRadius: `${safeRadius}px`, border: `1px solid ${M}`, background: 'transparent', color: 'inherit' })} /><input type="email" name="email" required placeholder="Your Email" aria-label="Your Email"${styleAttr({ height: '40px', padding: '0 12px', borderRadius: `${safeRadius}px`, border: `1px solid ${M}`, background: 'transparent', color: 'inherit' })} /><button type="submit"${styleAttr({ height: '40px', borderRadius: btnRadius, border: 0, background: P, color: '#fff', cursor: 'pointer' })}>Request Booking</button></ExportFormWrapper>`;
    }
    case 'MemberPortal':
      return `<section className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ ...innerObj, padding: '24px', border: `1px solid ${M}`, borderRadius: `${safeRadius}px`, background: surface, maxWidth: '520px' })}><h2${styleAttr({ margin: '0 0 8px', fontSize: '22px' })}>${jsxText(p.title || 'Member Portal')}</h2><p${styleAttr({ margin: '0 0 14px', fontSize: '14px', opacity: 0.75 })}>${jsxText(p.subtitle || '')}</p><div role="note"${styleAttr({ padding: '12px 14px', borderRadius: `${safeRadius}px`, border: `1px solid ${M}`, fontSize: '13px', lineHeight: 1.5 })}>Authentication backend required: exported Next.js projects omit member credentials and require a server-side auth provider to enable sign-in.</div></div></section>`;
    case 'BusinessHours':
      return `<div className=${JSON.stringify(cls)}${styleAttr({ ...wrapObj, border: `1px solid ${M}`, borderRadius: `${safeRadius}px` })}><div${styleAttr({ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' })}><strong${styleAttr({ display: 'inline-flex', alignItems: 'center', gap: '6px' })}>${renderSiteIcon('clock', 15)}<span>${jsxText(p.title || '')}</span></strong>${p.timezone ? `<span${styleAttr({ fontSize: '11.5px', opacity: 0.65 })}>${jsxText(p.timezone)}</span>` : ''}</div><div${styleAttr({ display: 'grid', gap: '6px' })}>${(p.hours || []).map((r: any, idx: number) => `<div key={${idx}}${styleAttr({ display: 'flex', justifyContent: 'space-between', fontSize: '13.5px' })}><span>${jsxText(r.day)}</span><span${styleAttr({ opacity: r.closed ? 0.55 : 1 })}>${jsxText(r.hours)}</span></div>`).join('')}</div></div>`;
    case 'LocationCard': {
      const hasDir = p.directionsUrl && sanitizeLinkUrl(p.directionsUrl) !== '#';
      return `<div className=${JSON.stringify(cls)}${styleAttr({ ...wrapObj, border: `1px solid ${M}`, borderRadius: `${safeRadius}px` })}><strong${styleAttr({ display: 'block', fontSize: '16px', marginBottom: '10px' })}>${jsxText(p.name || '')}</strong><div${styleAttr({ display: 'grid', gap: '8px', fontSize: '13.5px' })}>${p.address ? `<div${styleAttr({ display: 'flex', gap: '8px' })}>${renderSiteIcon('map-pin', 15)}<span>${jsxText(p.address)}</span></div>` : ''}${p.phone ? `<div${styleAttr({ display: 'flex', gap: '8px' })}>${renderSiteIcon('phone', 15)}<span>${jsxText(p.phone)}</span></div>` : ''}${p.email ? `<div${styleAttr({ display: 'flex', gap: '8px' })}>${renderSiteIcon('mail', 15)}<span>${jsxText(p.email)}</span></div>` : ''}</div>${hasDir ? `<a href=${JSON.stringify(ctx.rewriteUrl(p.directionsUrl))} target="_blank" rel="noopener noreferrer"${styleAttr({ display: 'inline-block', marginTop: '12px', fontSize: '13px', fontWeight: 600, color: P, textDecoration: 'none' })}>Get directions -&gt;</a>` : ''}</div>`;
    }
    case 'EventCard':
      return `<div className=${JSON.stringify(cls)}${styleAttr({ ...wrapObj, border: `1px solid ${M}`, borderRadius: `${safeRadius}px` })}><div${styleAttr({ fontSize: '12px', fontWeight: 600, color: P })}>${jsxText(p.date || '')}${p.time ? ` | ${jsxText(p.time)}` : ''}</div><h3${styleAttr({ margin: '4px 0 6px', fontSize: '17px' })}>${jsxText(p.title || '')}</h3>${p.location ? `<div${styleAttr({ fontSize: '12.5px', opacity: 0.72, marginBottom: '8px' })}>${jsxText(p.location)}</div>` : ''}<p${styleAttr({ margin: '0 0 12px', fontSize: '13.5px', opacity: 0.84 })}>${jsxText(p.description || '')}</p>${p.ctaLabel ? renderLink(p.ctaUrl, jsxText(p.ctaLabel), ctx, { display: 'inline-flex', alignItems: 'center', height: '36px', padding: '0 14px', borderRadius: btnRadius, background: P, color: '#fff', fontSize: '13px', textDecoration: 'none' }) : ''}</div>`;
    case 'Map':
      return `<section className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr(innerObj)}><iframe title="Location map" sandbox="allow-scripts allow-same-origin" referrerPolicy="strict-origin-when-cross-origin" src="https://www.openstreetmap.org/export/embed.html?bbox=73.8,18.48,73.92,18.58&layer=mapnik"${styleAttr({ width: '100%', height: `${Math.max(120, Math.min(1200, Number(p.height) || 320))}px`, border: `1px solid ${M}`, borderRadius: `${safeRadius}px` })} /><p${styleAttr({ fontSize: '12px', opacity: 0.7, marginTop: '8px' })}>${jsxText(p.address || '')}</p></div></section>`;
    case 'SearchBar': {
      ctx.usedClientComponents.add('SearchBarBlock');
      const safeScope = ['all', 'pages', 'blog', 'shop'].includes(String(p.scope)) ? String(p.scope) : 'all';
      return `<SearchBarBlock className=${JSON.stringify(cls)} style={${styleExpr(wrapObj)}} innerStyle={${styleExpr(innerObj)}} placeholder=${JSON.stringify(String(p.placeholder || 'Search...'))} scope=${JSON.stringify(safeScope)} radiusPx={${safeRadius}} mutedBorder=${JSON.stringify(M)} surfaceColor=${JSON.stringify(surface)} />`;
    }
    case 'Embed':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)} dangerouslySetInnerHTML={{ __html: ${JSON.stringify(sanitizeHtml(p.html))} }} />`;
    case 'EmptyState':
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div${styleAttr({ maxWidth: '460px', margin: '0 auto', textAlign: 'center', padding: '28px', borderRadius: `${safeRadius}px`, border: `1px dashed ${M}` })}><h3${styleAttr({ margin: '0 0 8px', fontSize: '17px' })}>${jsxText(p.title || '')}</h3><p${styleAttr({ margin: '0 0 16px', fontSize: '13.5px', opacity: 0.75 })}>${jsxText(p.description || '')}</p>${p.ctaLabel ? renderLink(p.ctaUrl, jsxText(p.ctaLabel), ctx, { display: 'inline-flex', alignItems: 'center', height: '36px', padding: '0 16px', borderRadius: btnRadius, background: P, color: '#fff', fontSize: '13px', textDecoration: 'none' }) : ''}</div></div>`;
    case 'SkeletonBlock': {
      const lines = Math.max(1, Math.min(12, Number(p.lines) || 3));
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)}><div aria-busy="true" aria-label="Loading placeholder"${styleAttr({ ...innerObj, display: 'grid', gap: '10px' })}>${p.variant === 'card' ? `<div${styleAttr({ height: '140px', borderRadius: `${safeRadius}px`, background: M })} />` : ''}${Array.from({ length: lines }, (_, idx) => `<div key={${idx}}${styleAttr({ height: '14px', width: idx === lines - 1 ? '65%' : '100%', borderRadius: '6px', background: M })} />`).join('')}</div></div>`;
    }
    case 'ComponentInstance':
      return renderChildren();

    default:
      return `<div className=${JSON.stringify(cls)}${styleAttr(wrapObj)} data-unsupported-block=${JSON.stringify(String(node.type))}>Unsupported block: ${jsxText(node.type)}</div>`;
  }
}
