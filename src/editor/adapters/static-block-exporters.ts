import type { EditorComponent, SiteProject, SiteTheme } from '@/lib/editor-types';
import {
  safeCssId,
  sanitizeCssColor,
  sanitizeCssValue,
  sanitizeImageUrl,
  sanitizeLinkUrl,
} from '@/lib/sanitize';
import { resolveComponentInstance } from '@/editor/components/component-resolver';

const esc = (value: unknown) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const linkAttrs = (url: unknown) => {
  const safe = esc(sanitizeLinkUrl(url || '#'));
  if (safe.startsWith('http://') || safe.startsWith('https://')) {
    return `href="${safe}" rel="noopener noreferrer"`;
  }
  return `href="${safe}"`;
};

export interface StaticExportRenderHelpers {
  cls: string;
  wrapStyle: string;
  animStyle: string;
  innerStyle: string;
  radiusPx: number;
  btnRadius: string;
  primaryColor: string;
  mutedBorder: string;
  surface: string;
  maxWidthPx: number;
  renderChild: (child: EditorComponent) => string;
}

export function renderExtendedStaticBlock(
  block: EditorComponent,
  theme: SiteTheme,
  project: SiteProject,
  h: StaticExportRenderHelpers
): string | null {
  const p = block.props as Record<string, any>;
  const { cls, wrapStyle: w, animStyle, innerStyle: inner, radiusPx, btnRadius, primaryColor: P, mutedBorder: M, surface, renderChild } = h;
  const R = `border-radius:${radiusPx}px`;
  const childrenHtml = (block.children || []).map(renderChild).join('\n');

  switch (block.type) {
    case 'Section': {
      const maxW = sanitizeCssValue(p.maxWidth || `${h.maxWidthPx}px`, `${h.maxWidthPx}px`);
      return `<section aria-label="${esc(p.ariaLabel || '')}" class="${cls}" style="${w};${animStyle}"><div class="cc-layout-target" style="max-width:${esc(maxW)};margin:0 auto">${childrenHtml}</div></section>`;
    }
    case 'MainContent': {
      const safeId = String(p.idAttr || 'main-content').replace(/[^a-zA-Z0-9_-]/g, '') || 'main-content';
      const maxW = sanitizeCssValue(p.maxWidth || `${h.maxWidthPx}px`, `${h.maxWidthPx}px`);
      return `<main id="${esc(safeId)}" class="${cls}" style="${w};${animStyle}"><div class="cc-layout-target" style="max-width:${esc(maxW)};margin:0 auto">${childrenHtml}</div></main>`;
    }
    case 'Article': {
      const maxW = sanitizeCssValue(p.maxWidth || '760px', '760px');
      return `<article aria-label="${esc(p.ariaLabel || '')}" class="${cls}" style="${w};${animStyle}"><div class="cc-layout-target" style="max-width:${esc(maxW)};margin:0 auto">${childrenHtml}</div></article>`;
    }
    case 'Aside':
      return `<aside aria-label="${esc(p.ariaLabel || '')}" class="${cls}" style="${w};${animStyle}"><div class="cc-layout-target">${childrenHtml}</div></aside>`;
    case 'Stack': {
      const dir = p.direction === 'horizontal' ? 'row' : 'column';
      const gap = sanitizeCssValue(p.gap || '16px', '16px');
      const align = sanitizeCssValue(p.align || 'stretch', 'stretch');
      const justify = sanitizeCssValue(p.justify || 'flex-start', 'flex-start');
      return `<div class="${cls}" style="${w};${animStyle}"><div class="cc-layout-target" style="display:flex;flex-direction:${esc(dir)};gap:${esc(gap)};align-items:${esc(align)};justify-content:${esc(justify)};flex-wrap:${p.wrap ? 'wrap' : 'nowrap'}">${childrenHtml}</div></div>`;
    }
    case 'SplitLayout': {
      const ratioMap: Record<string, string> = { '30/70': '3fr 7fr', '40/60': '4fr 6fr', '50/50': '1fr 1fr', '60/40': '6fr 4fr', '70/30': '7fr 3fr' };
      const cols = ratioMap[String(p.ratio || '40/60')] || '4fr 6fr';
      const gap = sanitizeCssValue(p.gap || '32px', '32px');
      return `<div class="${cls}" style="${w};${animStyle}"><div class="cc-grid-cols cc-layout-target" style="${inner};display:grid;grid-template-columns:${cols};gap:${esc(gap)}">${childrenHtml}</div></div>`;
    }
    case 'SidebarLayout': {
      const sbW = sanitizeCssValue(p.sidebarWidth || '260px', '260px');
      const cols = p.sidebarPosition === 'right' ? `minmax(0,1fr) ${sbW}` : `${sbW} minmax(0,1fr)`;
      const gap = sanitizeCssValue(p.gap || '28px', '28px');
      return `<div class="${cls}" style="${w};${animStyle}"><div class="cc-grid-cols cc-layout-target" style="${inner};display:grid;grid-template-columns:${esc(cols)};gap:${esc(gap)};align-items:start">${childrenHtml}</div></div>`;
    }
    case 'Card':
      return `<div class="${cls}${p.interactiveHover ? ' cc-hover-lift' : ''}" style="${w};${animStyle};${p.bordered !== false ? `border:1px solid ${M};` : ''}${R}"><div class="cc-layout-target">${childrenHtml}</div></div>`;
    case 'StickyContainer':
      return `<div class="${cls}" style="${w};position:sticky;top:${Number(p.topOffset) || 24}px;z-index:${Math.min(30, Number(p.zIndex) || 10)};${animStyle}"><div class="cc-layout-target">${childrenHtml}</div></div>`;
    case 'ScrollContainer': {
      const horiz = p.axis === 'horizontal';
      return `<div class="${cls}" style="${w};overflow-x:${horiz ? 'auto' : 'hidden'};overflow-y:${horiz ? 'hidden' : 'auto'};${!horiz ? `max-height:${esc(sanitizeCssValue(p.maxHeight || '420px', '420px'))};` : ''}${animStyle}"><div class="cc-layout-target" style="${horiz ? 'display:flex;gap:16px' : ''}">${childrenHtml}</div></div>`;
    }
    case 'Slot':
      return `<div class="${cls}" data-cc-slot-id="${esc(p.slotId || 'slot-main')}" style="${w};${animStyle}">${childrenHtml}</div>`;
    case 'ComponentInstance': {
      const res = resolveComponentInstance(project, block);
      if (!res.ok || res.blocks.length === 0) return `<div class="${cls}" style="${w}"></div>`;
      return `<div class="${cls}" data-cc-component-instance="${esc(safeCssId(block.id))}" style="${w};${animStyle}">${res.blocks.map(renderChild).join('\n')}</div>`;
    }

    // Typography & Basic
    case 'Icon':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner}"><span role="img" aria-label="${esc(p.label || p.name || 'Icon')}" style="display:inline-flex;align-items:center;justify-content:center;width:${Number(p.size) || 28}px;height:${Number(p.size) || 28}px;color:${esc(sanitizeCssColor(p.color || P, P))};font-weight:700">[${esc(p.name || 'icon')}]</span></div></div>`;
    case 'Badge':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner}"><span style="display:inline-flex;padding:4px 12px;border-radius:999px;background:${P}18;color:${P};border:1px solid ${P}44;font-size:12px;font-weight:600">${esc(p.text || 'Badge')}</span></div></div>`;
    case 'TagList':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};display:flex;flex-wrap:wrap;gap:${esc(sanitizeCssValue(p.gap || '8px', '8px'))}">${(p.tags || []).map((t: string) => `<span style="padding:4px 10px;border-radius:6px;font-size:12px;border:1px solid ${M}">${esc(t)}</span>`).join('')}</div></div>`;
    case 'Avatar': {
      const sz = Math.max(20, Math.min(240, Number(p.size) || 56));
      const safeSrc = sanitizeImageUrl(p.src);
      const rad = p.shape === 'rounded' ? `${radiusPx}px` : '999px';
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner}">${safeSrc ? `<img src="${esc(safeSrc)}" alt="${esc(p.alt || p.name || '')}" style="width:${sz}px;height:${sz}px;object-fit:cover;border-radius:${rad}">` : `<span style="display:inline-flex;width:${sz}px;height:${sz}px;border-radius:${rad};background:${P}22;color:${P};align-items:center;justify-content:center;font-weight:600">${esc(String(p.name || 'A').slice(0, 2).toUpperCase())}</span>`}</div></div>`;
    }
    case 'Blockquote':
      return `<div class="${cls}" style="${w};${animStyle}"><figure style="${inner}"><blockquote style="margin:0;font-size:20px;line-height:1.45;font-style:italic">&ldquo;${esc(p.quote || '')}&rdquo;</blockquote>${(p.author || p.citation) ? `<figcaption style="margin-top:10px;font-size:13px;opacity:.78">${p.author ? `<strong>${esc(p.author)}</strong>` : ''}${p.citation ? ` - ${esc(p.citation)}` : ''}</figcaption>` : ''}</figure></div>`;
    case 'HighlightText':
      return `<div class="${cls}" style="${w};${animStyle}"><p style="${inner};font-size:16px;line-height:1.65">${esc(p.prefix || '')}<mark style="background:${esc(sanitizeCssColor(p.highlightColor || '#fef08a', '#fef08a'))};color:#111827;padding:1px 5px;border-radius:4px">${esc(p.highlighted || '')}</mark>${esc(p.suffix || '')}</p></div>`;
    case 'CodeBlock':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};border-radius:${radiusPx}px;overflow:hidden;background:#0f172a;color:#e2e8f0"><div style="display:flex;justify-content:space-between;padding:8px 12px;border-bottom:1px solid rgba(255,255,255,0.1);font-size:11px"><span>${esc(p.language || 'text')}</span>${p.showCopyButton !== false ? `<button type="button" class="cc-copy-code" style="background:rgba(255,255,255,0.1);color:#fff;border:0;border-radius:4px;padding:3px 8px;cursor:pointer;font-size:11px">Copy</button>` : ''}</div><pre style="margin:0;padding:12px 14px;overflow-x:auto;font-size:12.5px;line-height:1.55"><code>${esc(p.code || '')}</code></pre>${p.caption ? `<div style="padding:6px 12px;border-top:1px solid rgba(255,255,255,0.08);font-size:11px;opacity:.7">${esc(p.caption)}</div>` : ''}</div></div>`;
    case 'InlineCode':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};font-size:13px">${p.label ? `<span>${esc(p.label)} </span>` : ''}<code style="padding:3px 8px;border-radius:5px;border:1px solid ${M};font-family:monospace">${esc(p.code || '')}</code></div></div>`;
    case 'BulletList': {
      const tag = p.ordered ? 'ol' : 'ul';
      return `<div class="${cls}" style="${w};${animStyle}"><${tag} style="${inner};padding-left:20px;display:grid;gap:${esc(sanitizeCssValue(p.spacing || '8px', '8px'))}">${(p.items || []).map((it: string) => `<li style="font-size:15px;line-height:1.55">${esc(it)}</li>`).join('')}</${tag}></div>`;
    }
    case 'DefinitionList':
      return `<div class="${cls}" style="${w};${animStyle}"><dl style="${inner};display:grid;gap:12px">${(p.items || []).map((it: any) => `<div style="padding-bottom:10px;border-bottom:1px solid ${M}"><dt style="font-weight:600;font-size:14px">${esc(it.term)}</dt><dd style="margin:4px 0 0;font-size:14px;opacity:.85">${esc(it.description)}</dd></div>`).join('')}</dl></div>`;
    case 'TextLink':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner}"><a ${linkAttrs(p.url)} ${p.openInNewTab ? 'target="_blank" rel="noopener noreferrer"' : ''} style="color:${P};text-decoration:${p.underline !== false ? 'underline' : 'none'};font-size:15px;font-weight:500">${esc(p.label || 'Link')}</a></div></div>`;
    case 'StatusIndicator':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};display:inline-flex;align-items:center;gap:8px;font-size:13px"><span aria-hidden style="width:9px;height:9px;border-radius:999px;background:#10b981;display:inline-block"></span><span>${esc(p.label || '')}</span></div></div>`;
    case 'ProgressBar': {
      const max = Math.max(1, Number(p.max) || 100);
      const val = Math.max(0, Math.min(max, Number(p.value) || 0));
      const pct = Math.round((val / max) * 100);
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner}"><div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px"><span>${esc(p.label || '')}</span>${p.showPercent !== false ? `<strong>${pct}%</strong>` : ''}</div><div role="progressbar" aria-valuenow="${val}" aria-valuemin="0" aria-valuemax="${max}" style="height:10px;border-radius:999px;background:${M};overflow:hidden"><div style="width:${pct}%;height:100%;background:${P}"></div></div></div></div>`;
    }

    // Navigation
    case 'Breadcrumbs':
      return `<div class="${cls}" style="${w};${animStyle}"><nav aria-label="Breadcrumb" style="${inner}"><ol style="display:flex;flex-wrap:wrap;gap:8px;list-style:none;margin:0;padding:0;font-size:13px">${(p.items || []).map((it: any, idx: number, arr: any[]) => `<li>${idx === arr.length - 1 ? `<strong aria-current="page">${esc(it.label)}</strong>` : `<a ${linkAttrs(it.url)} style="text-decoration:none;opacity:.78">${esc(it.label)}</a> <span aria-hidden>${esc(p.separator || '/')}</span>`}</li>`).join('')}</ol></nav></div>`;
    case 'VerticalNav':
      return `<div class="${cls}" style="${w};${animStyle}"><nav aria-label="${esc(p.title || 'Vertical navigation')}" style="${inner}">${p.title ? `<div style="font-size:12px;font-weight:600;text-transform:uppercase;opacity:.65;margin-bottom:10px">${esc(p.title)}</div>` : ''}<ul style="list-style:none;margin:0;padding:0;display:grid;gap:6px">${(p.links || []).map((l: any) => `<li><a ${linkAttrs(l.url)} style="display:flex;justify-content:space-between;padding:8px 10px;border-radius:6px;text-decoration:none;font-size:13.5px"><span>${esc(l.label)}</span>${l.badge ? `<span style="font-size:10px;padding:2px 6px;border-radius:999px;background:${P}1a;color:${P}">${esc(l.badge)}</span>` : ''}</a></li>`).join('')}</ul></nav></div>`;
    case 'DropdownMenu':
      return `<div class="${cls} cc-dropdown" style="${w};${animStyle}"><div style="${inner};position:relative;display:inline-block"><button type="button" class="cc-dd-trigger" aria-expanded="false" style="height:38px;padding:0 14px;border-radius:${btnRadius};border:1px solid ${M};background:${surface};color:inherit;font-size:13.5px;cursor:pointer">${esc(p.label || 'Menu')}</button><div class="cc-dd-menu" role="menu" style="display:none;position:absolute;top:calc(100% + 6px);left:0;min-width:220px;z-index:30;background:${surface};border:1px solid ${M};${R};padding:6px">${(p.items || []).map((it: any) => `<a role="menuitem" ${linkAttrs(it.url)} style="display:block;padding:8px 10px;border-radius:6px;text-decoration:none;font-size:13px"><strong>${esc(it.label)}</strong>${it.description ? `<div style="font-size:11.5px;opacity:.7">${esc(it.description)}</div>` : ''}</a>`).join('')}</div></div></div>`;
    case 'MegaMenu':
      return `<header class="${cls}" style="${w};${animStyle}"><div style="${inner}"><div style="display:flex;justify-content:space-between;align-items:center"><strong>${esc(p.brand || 'Brand')}</strong></div><div style="margin-top:12px;display:grid;gap:20px;grid-template-columns:repeat(${Math.max(1, Math.min(4, (p.groups || []).length))},minmax(0,1fr))">${(p.groups || []).map((g: any) => `<div><div style="font-size:12px;font-weight:600;opacity:.7;margin-bottom:8px">${esc(g.title)}</div><div style="display:grid;gap:6px">${(g.links || []).map((l: any) => `<a ${linkAttrs(l.url)} style="font-size:13.5px;text-decoration:none">${esc(l.label)}</a>`).join('')}</div></div>`).join('')}</div></div></header>`;
    case 'Pagination': {
      const total = Math.max(1, Math.min(20, Number(p.totalPages) || 5));
      const cur = Math.max(1, Math.min(total, Number(p.currentPage) || 1));
      return `<div class="${cls}" style="${w};${animStyle}"><nav aria-label="Pagination" style="${inner};display:flex;flex-wrap:wrap;gap:6px">${Array.from({ length: total }, (_, i) => i + 1).map((n) => `<a href="${esc(sanitizeLinkUrl(`${p.baseUrl || '#page-'}${n}`))}" ${n === cur ? 'aria-current="page"' : ''} style="display:inline-flex;align-items:center;justify-content:center;height:34px;min-width:34px;padding:0 10px;border-radius:6px;border:1px solid ${n === cur ? P : M};background:${n === cur ? P : 'transparent'};color:${n === cur ? '#fff' : 'inherit'};font-size:12.5px;text-decoration:none">${n}</a>`).join('')}</nav></div>`;
    }
    case 'StepNav':
      return `<div class="${cls}" style="${w};${animStyle}"><nav aria-label="Steps" class="cc-grid-cols" style="${inner};display:grid;gap:12px;grid-template-columns:repeat(${Math.max(1, Math.min(4, (p.steps || []).length))},minmax(0,1fr))">${(p.steps || []).map((s: any, i: number) => `<div style="padding:12px;${R};border:1px solid ${i + 1 === Number(p.activeStep || 1) ? P : M}"><strong>${i + 1}. ${esc(s.title)}</strong>${s.description ? `<p style="margin:4px 0 0;font-size:12.5px;opacity:.78">${esc(s.description)}</p>` : ''}</div>`).join('')}</nav></div>`;
    case 'TableOfContents':
      return `<div class="${cls}" style="${w};${animStyle}"><nav aria-label="${esc(p.title || 'Contents')}" style="${inner};padding:16px;${R};border:1px solid ${M}">${p.title ? `<div style="font-size:13px;font-weight:600;margin-bottom:10px">${esc(p.title)}</div>` : ''}<ul style="list-style:none;margin:0;padding:0;display:grid;gap:6px">${(p.items || []).map((it: any) => `<li style="padding-left:${((Number(it.level) || 2) - 1) * 12}px"><a href="#${esc(String(it.anchorId || '').replace(/[^a-zA-Z0-9_-]/g, ''))}" style="font-size:13px;text-decoration:none;color:${P}">${esc(it.label)}</a></li>`).join('')}</ul></nav></div>`;
    case 'BackToTop':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};display:flex;justify-content:${p.align === 'right' ? 'flex-end' : p.align === 'center' ? 'center' : 'flex-start'}"><button type="button" class="cc-back-to-top" style="height:36px;padding:0 14px;border-radius:${btnRadius};border:1px solid ${p.variant === 'solid' ? P : M};background:${p.variant === 'solid' ? P : 'transparent'};color:${p.variant === 'solid' ? '#fff' : 'inherit'};font-size:13px;cursor:pointer">${esc(p.label || 'Back to top')}</button></div></div>`;
    case 'SkipLink': {
      const tid = String(p.targetId || 'main-content').replace(/[^a-zA-Z0-9_-]/g, '') || 'main-content';
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner}"><a href="#${esc(tid)}" style="display:inline-block;padding:6px 12px;border-radius:6px;border:1px solid ${P};color:${P};font-size:12.5px;text-decoration:none">${esc(p.label || 'Skip to main content')}</a></div></div>`;
    }

    // Media
    case 'Figure': {
      const src = sanitizeImageUrl(p.src);
      return `<div class="${cls}" style="${w};${animStyle}"><figure style="${inner}">${src ? `<img src="${esc(src)}" alt="${esc(p.alt || '')}" style="width:100%;${R};display:block">` : ''}${p.caption ? `<figcaption style="margin-top:8px;font-size:13px;opacity:.75">${esc(p.caption)}</figcaption>` : ''}</figure></div>`;
    }
    case 'ImageCard': {
      const src = sanitizeImageUrl(p.src);
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};${R};border:1px solid ${M};background:${surface};overflow:hidden">${src ? `<img src="${esc(src)}" alt="${esc(p.alt || p.title || '')}" style="width:100%;height:220px;object-fit:cover;display:block">` : ''}<div style="padding:20px"><h3 style="margin:0 0 8px;font-size:18px">${esc(p.title || '')}</h3>${p.description ? `<p style="margin:0 0 14px;font-size:14px;opacity:.8">${esc(p.description)}</p>` : ''}${p.ctaLabel ? `<a ${linkAttrs(p.ctaUrl)} style="font-size:13.5px;font-weight:600;color:${P};text-decoration:none">${esc(p.ctaLabel)}</a>` : ''}</div></div></div>`;
    }
    case 'BeforeAfter': {
      const bSrc = sanitizeImageUrl(p.beforeSrc);
      const aSrc = sanitizeImageUrl(p.afterSrc);
      const pos = Math.max(5, Math.min(95, Number(p.initialPosition) || 50));
      return `<div class="${cls} cc-before-after-wrap" style="${w};${animStyle}"><div style="${inner}"><div style="position:relative;aspect-ratio:16/9;overflow:hidden;${R}">${aSrc ? `<img src="${esc(aSrc)}" alt="${esc(p.afterAlt || 'After')}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : ''}${bSrc ? `<div class="cc-ba-before" style="position:absolute;inset:0;clip-path:inset(0 ${100 - pos}% 0 0)"><img src="${esc(bSrc)}" alt="${esc(p.beforeAlt || 'Before')}" style="width:100%;height:100%;object-fit:cover"></div>` : ''}</div><input type="range" class="cc-ba-range" min="5" max="95" value="${pos}" aria-label="Before and after comparison" style="width:100%;margin-top:8px"></div></div>`;
    }
    case 'ImageLightbox': {
      const src = sanitizeImageUrl(p.src);
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner}">${src ? `<a href="${esc(src)}" target="_blank" rel="noopener noreferrer"><img src="${esc(src)}" alt="${esc(p.alt || '')}" style="width:100%;${R};display:block"></a>` : ''}${p.caption ? `<p style="margin-top:8px;font-size:13px;opacity:.75">${esc(p.caption)}</p>` : ''}</div></div>`;
    }
    case 'MasonryGallery':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};column-count:${Math.max(1, Math.min(6, Number(p.columns) || 3))};column-gap:${esc(sanitizeCssValue(p.gap || '14px', '14px'))}">${(p.images || []).map((img: any) => { const s = sanitizeImageUrl(img.src); return s ? `<div style="break-inside:avoid;margin-bottom:14px"><img src="${esc(s)}" alt="${esc(img.alt || '')}" style="width:100%;${R};display:block"></div>` : ''; }).join('')}</div></div>`;
    case 'LogoGrid':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner}">${p.title ? `<p style="margin:0 0 16px;text-align:center;font-size:12px;font-weight:600;text-transform:uppercase;opacity:.65">${esc(p.title)}</p>` : ''}<div class="cc-grid-cols" style="display:grid;gap:14px;grid-template-columns:repeat(${Math.max(2, Math.min(6, Number(p.columns) || 4))},minmax(0,1fr))">${(p.logos || []).map((lg: any) => `<div style="padding:14px;${R};border:1px solid ${M};display:flex;align-items:center;justify-content:center;font-weight:600;font-size:14px">${esc(lg.name)}</div>`).join('')}</div></div></div>`;
    case 'FileDownload':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};padding:18px;${R};border:1px solid ${M};background:${surface};display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap"><div><strong>${esc(p.title || '')}</strong>${p.description ? `<p style="margin:4px 0 6px;font-size:13px;opacity:.78">${esc(p.description)}</p>` : ''}<div style="font-size:12px;opacity:.65;font-family:monospace">${esc(p.fileName || '')} (${esc(p.fileType || '')}) ${esc(p.fileSize || '')}</div></div><a ${linkAttrs(p.url)} style="display:inline-flex;align-items:center;height:38px;padding:0 16px;border-radius:${btnRadius};background:${P};color:#fff;font-size:13px;text-decoration:none">Download</a></div></div>`;

    // Interactive
    case 'Tooltip':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner}"><span title="${esc(p.content || '')}" style="display:inline-block;padding:6px 12px;border-radius:${btnRadius};border:1px solid ${M};font-size:13px">${esc(p.triggerLabel || 'Info')}</span></div></div>`;
    case 'Popover':
    case 'Dialog':
    case 'Drawer':
      return `<div class="${cls} cc-disclosure" style="${w};${animStyle}"><div style="${inner}"><button type="button" class="cc-disc-btn" aria-expanded="false" style="height:38px;padding:0 16px;border-radius:${btnRadius};border:1px solid ${P};background:${P};color:#fff;font-size:13px;cursor:pointer">${esc(p.triggerLabel || 'Open')}</button><div class="cc-disc-panel" style="display:none;margin-top:10px;padding:16px;${R};border:1px solid ${M};background:${surface}"><strong>${esc(p.title || '')}</strong><p style="margin:6px 0 0;font-size:13.5px;opacity:.85">${esc(p.body || '')}</p></div></div></div>`;
    case 'Collapsible':
      return `<div class="${cls}" style="${w};${animStyle}"><details ${p.defaultOpen ? 'open' : ''} style="${inner};padding:12px 16px;${R};border:1px solid ${M};background:${surface}"><summary style="cursor:pointer;font-weight:500;font-size:14px">${esc(p.summary || '')}</summary><p style="margin:10px 0 0;font-size:13.5px;opacity:.84">${esc(p.content || '')}</p></details></div>`;
    case 'ToggleSwitch':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};display:flex;justify-content:space-between;align-items:center;gap:16px"><div><strong style="font-size:14px">${esc(p.label || '')}</strong>${p.description ? `<div style="font-size:12.5px;opacity:.72">${esc(p.description)}</div>` : ''}</div><button type="button" class="cc-switch" role="switch" aria-checked="${Boolean(p.defaultChecked)}" style="width:44px;height:24px;border-radius:999px;border:0;padding:2px;background:${p.defaultChecked ? P : M};cursor:pointer"><span style="display:block;width:20px;height:20px;border-radius:999px;background:#fff"></span></button></div></div>`;
    case 'SegmentedControl':
      return `<div class="${cls} cc-tabs" style="${w};${animStyle}"><div style="${inner}"><div style="display:inline-flex;gap:4px;padding:4px;${R};border:1px solid ${M}">${(p.options || []).map((o: any, i: number) => `<button type="button" class="cc-tab-btn" data-tab="${i}" style="padding:6px 14px;border-radius:6px;border:0;background:transparent;cursor:pointer;font-size:13px">${esc(o.label)}</button>`).join('')}</div>${(p.options || []).map((o: any, i: number) => `<div class="cc-tab-panel" data-tab="${i}" style="display:${i === 0 ? 'block' : 'none'};margin-top:10px;padding:12px;${R};border:1px solid ${M};font-size:13.5px">${esc(o.content || '')}</div>`).join('')}</div></div>`;
    case 'AlertBanner':
      return `<div class="${cls}" style="${w};${animStyle}"><div role="status" style="${inner};padding:12px 16px;${R};border:1px solid ${M};background:${surface};display:flex;justify-content:space-between;gap:12px"><div><strong>${esc(p.title || '')}</strong><div style="font-size:13px;margin-top:2px">${esc(p.message || '')}</div></div></div></div>`;
    case 'Stepper':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};padding:20px;${R};border:1px solid ${M};background:${surface}">${(p.steps || []).map((s: any, i: number) => `<div style="margin-bottom:10px"><strong>${i + 1}. ${esc(s.title)}</strong><p style="margin:4px 0 0;font-size:13.5px;opacity:.82">${esc(s.content)}</p></div>`).join('')}</div></div>`;

    // Forms
    case 'FormContainer':
      return `<section class="${cls}" style="${w};${animStyle}"><form class="cc-form" data-endpoint="${esc(sanitizeLinkUrl(p.submitUrl || ''))}" style="max-width:640px;margin:0 auto;display:grid;gap:12px">${p.title ? `<h3 style="margin:0 0 4px;font-size:20px">${esc(p.title)}</h3>` : ''}${childrenHtml}<p class="cc-form-status" style="font-size:13px"></p></form></section>`;
    case 'TextField':
      return `<div class="${cls}" style="${w};${animStyle}"><label style="display:grid;gap:6px;font-size:13px"><span>${esc(p.label || '')}</span><input type="${esc(p.inputType || 'text')}" name="${esc(p.name || 'field')}" ${p.required ? 'required' : ''} placeholder="${esc(p.placeholder || '')}" style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:${surface};color:inherit"></label></div>`;
    case 'TextareaField':
      return `<div class="${cls}" style="${w};${animStyle}"><label style="display:grid;gap:6px;font-size:13px"><span>${esc(p.label || '')}</span><textarea name="${esc(p.name || 'message')}" rows="${Number(p.rows) || 4}" ${p.required ? 'required' : ''} placeholder="${esc(p.placeholder || '')}" style="padding:10px 12px;${R};border:1px solid ${M};background:${surface};color:inherit"></textarea></label></div>`;
    case 'SelectField':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="display:grid;gap:6px;font-size:13px"><span>${esc(p.label || '')}</span><select name="${esc(p.name || 'select')}" ${p.required ? 'required' : ''} style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:${surface};color:inherit">${(p.options || []).map((o: string) => `<option value="${esc(o)}">${esc(o)}</option>`).join('')}</select></div></div>`;
    case 'CheckboxField':
      return `<div class="${cls}" style="${w};${animStyle}"><label style="display:flex;align-items:center;gap:8px;font-size:13.5px"><input type="checkbox" name="${esc(p.name || 'agree')}" ${p.defaultChecked ? 'checked' : ''} ${p.required ? 'required' : ''}><span>${esc(p.label || '')}</span></label></div>`;
    case 'RadioGroupField':
      return `<div class="${cls}" style="${w};${animStyle}"><fieldset style="border:0;margin:0;padding:0;display:grid;gap:8px"><legend style="font-size:13px;font-weight:500">${esc(p.label || '')}</legend>${(p.options || []).map((o: string) => `<label style="display:flex;align-items:center;gap:8px;font-size:13.5px"><input type="radio" name="${esc(p.name || 'choice')}" value="${esc(o)}" ${o === p.defaultValue ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}</fieldset></div>`;
    case 'RangeField':
      return `<div class="${cls}" style="${w};${animStyle}"><label style="display:grid;gap:6px;font-size:13px"><span>${esc(p.label || '')}</span><input type="range" name="${esc(p.name || 'range')}" min="${Number(p.min) || 0}" max="${Number(p.max) || 100}" step="${Number(p.step) || 1}" value="${Number(p.defaultValue) || 0}"></label></div>`;
    case 'DateField':
      return `<div class="${cls}" style="${w};${animStyle}"><label style="display:grid;gap:6px;font-size:13px"><span>${esc(p.label || '')}</span><input type="${p.mode === 'time' ? 'time' : 'date'}" name="${esc(p.name || 'date')}" ${p.required ? 'required' : ''} style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:${surface};color:inherit"></label></div>`;
    case 'FileField':
      return `<div class="${cls}" style="${w};${animStyle}"><label style="display:grid;gap:6px;font-size:13px"><span>${esc(p.label || '')}</span><input type="file" name="${esc(p.name || 'file')}" accept="${esc(p.accept || '')}"></label></div>`;
    case 'FormButton':
      return `<div class="${cls}" style="${w};${animStyle}"><button type="${p.actionType === 'reset' ? 'reset' : 'submit'}" class="cc-btn-target" style="height:40px;padding:0 20px;border-radius:${btnRadius};border:1px solid ${p.variant === 'outline' ? M : P};background:${p.variant === 'outline' ? 'transparent' : P};color:${p.variant === 'outline' ? 'inherit' : '#fff'};font-size:13.5px;cursor:pointer">${esc(p.label || 'Submit')}</button></div>`;

    // Marketing, Social, Business, Utility
    case 'CallToAction':
      return `<section class="${cls}" style="${w};${animStyle}"><div style="${inner};text-align:${p.align === 'center' ? 'center' : 'left'}">${p.eyebrow ? `<div style="font-size:12px;font-weight:600;color:${P};text-transform:uppercase;margin-bottom:8px">${esc(p.eyebrow)}</div>` : ''}<h2 style="margin:0 auto;max-width:24ch;font-size:32px">${esc(p.title || '')}</h2>${p.description ? `<p style="margin:14px auto 24px;max-width:54ch;opacity:.8">${esc(p.description)}</p>` : ''}<div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:${p.align === 'center' ? 'center' : 'flex-start'}">${p.primaryLabel ? `<a ${linkAttrs(p.primaryUrl)} style="display:inline-flex;align-items:center;height:42px;padding:0 20px;border-radius:${btnRadius};background:${P};color:#fff;text-decoration:none;font-size:14px">${esc(p.primaryLabel)}</a>` : ''}${p.secondaryLabel ? `<a ${linkAttrs(p.secondaryUrl)} style="display:inline-flex;align-items:center;height:42px;padding:0 20px;border-radius:${btnRadius};border:1px solid ${M};text-decoration:none;font-size:14px">${esc(p.secondaryLabel)}</a>` : ''}</div></div></section>`;
    case 'FeatureCard':
      return `<div class="${cls}" style="${w};${animStyle};border:1px solid ${M};${R}"><h3 style="margin:0 0 8px;font-size:17px">${esc(p.title || '')}</h3><p style="margin:0 0 12px;font-size:14px;opacity:.8">${esc(p.description || '')}</p>${p.linkLabel ? `<a ${linkAttrs(p.linkUrl)} style="font-size:13px;font-weight:600;color:${P};text-decoration:none">${esc(p.linkLabel)}</a>` : ''}</div>`;
    case 'BenefitList':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner}">${p.title ? `<h3 style="margin:0 0 14px;font-size:18px">${esc(p.title)}</h3>` : ''}<ul class="cc-grid-cols" style="list-style:none;margin:0;padding:0;display:grid;gap:10px;grid-template-columns:repeat(${Math.max(1, Math.min(3, Number(p.columns) || 2))},minmax(0,1fr))">${(p.items || []).map((it: string) => `<li style="font-size:14px">✓ ${esc(it)}</li>`).join('')}</ul></div></div>`;
    case 'RatingStars':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};display:flex;align-items:center;gap:10px"><strong>${Number(p.rating || 5).toFixed(1)} / ${Number(p.maxRating || 5)}</strong><span style="font-size:13px;opacity:.72">(${Number(p.reviewCount || 0)}) ${esc(p.label || '')}</span></div></div>`;
    case 'PricingCard':
      return `<div class="${cls}" style="${w};${animStyle};border:1px solid ${p.highlighted ? P : M};${R}"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><strong>${esc(p.name || '')}</strong>${p.badge ? `<span style="font-size:11px;padding:2px 8px;border-radius:999px;background:${P}18;color:${P}">${esc(p.badge)}</span>` : ''}</div><div style="font-size:30px;font-weight:700;margin-bottom:8px">${esc(p.price || '')} <span style="font-size:13px;font-weight:400;opacity:.7">${esc(p.period || '')}</span></div>${p.description ? `<p style="margin:0 0 14px;font-size:13.5px;opacity:.8">${esc(p.description)}</p>` : ''}<ul style="list-style:none;margin:0 0 18px;padding:0;display:grid;gap:6px">${(p.features || []).map((f: string) => `<li style="font-size:13.5px">✓ ${esc(f)}</li>`).join('')}</ul>${p.ctaLabel ? `<a ${linkAttrs(p.ctaUrl)} style="display:flex;align-items:center;justify-content:center;height:40px;border-radius:${btnRadius};background:${p.highlighted ? P : 'transparent'};border:1px solid ${p.highlighted ? P : M};color:${p.highlighted ? '#fff' : 'inherit'};text-decoration:none;font-size:13.5px;font-weight:600">${esc(p.ctaLabel)}</a>` : ''}</div>`;
    case 'ComparisonTable':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr><th style="text-align:left;padding:12px 10px;border-bottom:2px solid ${M}">Feature</th>${(p.plans || []).map((pl: string) => `<th style="text-align:left;padding:12px 10px;border-bottom:2px solid ${M}">${esc(pl)}</th>`).join('')}</tr></thead><tbody>${(p.rows || []).map((r: any) => `<tr><td style="padding:10px;border-bottom:1px solid ${M};font-weight:500">${esc(r.feature)}</td>${(r.values || []).map((v: string) => `<td style="padding:10px;border-bottom:1px solid ${M}">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
    case 'AnnouncementBar':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;font-size:13px">${p.badge ? `<span style="padding:2px 8px;border-radius:999px;background:rgba(255,255,255,0.2);font-size:11px;font-weight:600">${esc(p.badge)}</span>` : ''}<span>${esc(p.message || '')}</span>${p.linkLabel ? `<a ${linkAttrs(p.linkUrl)} style="font-weight:600;text-decoration:underline">${esc(p.linkLabel)}</a>` : ''}</div></div>`;
    case 'TeamMemberCard': {
      const av = sanitizeImageUrl(p.avatar);
      return `<div class="${cls}" style="${w};${animStyle};border:1px solid ${M};${R}">${av ? `<img src="${esc(av)}" alt="${esc(p.name || '')}" style="width:64px;height:64px;border-radius:999px;object-fit:cover;margin-bottom:12px">` : ''}<div style="font-weight:600;font-size:16px">${esc(p.name || '')}</div><div style="font-size:12.5px;color:${P};margin-bottom:8px">${esc(p.role || '')}</div><p style="margin:0;font-size:13.5px;opacity:.8">${esc(p.bio || '')}</p></div>`;
    }
    case 'Timeline':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};display:grid;gap:16px">${(p.items || []).map((it: any, idx: number) => `<div><div style="font-size:11.5px;font-weight:600;color:${P}">${esc(it.date)}</div><div style="font-size:15.5px;font-weight:600">${idx + 1}. ${esc(it.title)}</div><p style="margin:4px 0 0;font-size:13.5px;opacity:.8">${esc(it.description)}</p></div>`).join('')}</div></div>`;
    case 'CaseStudyCard': {
      const img = sanitizeImageUrl(p.image);
      return `<div class="${cls}" style="${w};${animStyle};border:1px solid ${M};${R}">${img ? `<img src="${esc(img)}" alt="${esc(p.title || '')}" style="width:100%;height:190px;object-fit:cover;border-radius:6px;margin-bottom:12px">` : ''}${p.category ? `<div style="font-size:11.5px;font-weight:600;color:${P}">${esc(p.category)}</div>` : ''}<h3 style="margin:4px 0;font-size:18px">${esc(p.title || '')}</h3>${p.metric ? `<div style="font-size:13px;font-weight:600;margin-bottom:6px">${esc(p.metric)}</div>` : ''}<p style="margin:0 0 10px;font-size:13.5px;opacity:.8">${esc(p.summary || '')}</p></div>`;
    }
    case 'SocialShare':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span style="font-size:13px;font-weight:500">${esc(p.title || 'Share')}</span>${(p.platforms || []).map((pl: string) => `<span style="padding:5px 10px;border-radius:${btnRadius};border:1px solid ${M};font-size:12px;text-transform:capitalize">${esc(pl)}</span>`).join('')}</div></div>`;
    case 'AuthorCard': {
      const av = sanitizeImageUrl(p.avatar);
      return `<div class="${cls}" style="${w};${animStyle};border:1px solid ${M};${R}"><div style="display:flex;align-items:center;gap:12px">${av ? `<img src="${esc(av)}" alt="${esc(p.name || '')}" style="width:52px;height:52px;border-radius:999px;object-fit:cover">` : ''}<div><strong>${esc(p.name || '')}</strong><div style="font-size:12.5px;opacity:.72">${esc(p.role || '')}</div></div></div>${p.bio ? `<p style="margin:10px 0 0;font-size:13.5px;opacity:.84">${esc(p.bio)}</p>` : ''}</div>`;
    }
    case 'BusinessHours':
      return `<div class="${cls}" style="${w};${animStyle};border:1px solid ${M};${R}"><strong>${esc(p.title || '')}</strong><div style="margin-top:10px;display:grid;gap:6px">${(p.hours || []).map((r: any) => `<div style="display:flex;justify-content:space-between;font-size:13.5px"><span>${esc(r.day)}</span><span>${esc(r.hours)}</span></div>`).join('')}</div></div>`;
    case 'LocationCard':
      return `<div class="${cls}" style="${w};${animStyle};border:1px solid ${M};${R}"><strong>${esc(p.name || '')}</strong><p style="margin:8px 0 4px;font-size:13.5px">${esc(p.address || '')}</p>${p.phone ? `<div style="font-size:13px">${esc(p.phone)}</div>` : ''}${p.email ? `<div style="font-size:13px">${esc(p.email)}</div>` : ''}</div>`;
    case 'EventCard':
      return `<div class="${cls}" style="${w};${animStyle};border:1px solid ${M};${R}"><div style="font-size:12px;font-weight:600;color:${P}">${esc(p.date || '')} ${p.time ? `| ${esc(p.time)}` : ''}</div><h3 style="margin:4px 0 6px;font-size:17px">${esc(p.title || '')}</h3>${p.location ? `<div style="font-size:12.5px;opacity:.72;margin-bottom:8px">${esc(p.location)}</div>` : ''}<p style="margin:0 0 12px;font-size:13.5px;opacity:.84">${esc(p.description || '')}</p>${p.ctaLabel ? `<a ${linkAttrs(p.ctaUrl)} style="display:inline-flex;align-items:center;height:36px;padding:0 14px;border-radius:${btnRadius};background:${P};color:#fff;font-size:13px;text-decoration:none">${esc(p.ctaLabel)}</a>` : ''}</div>`;
    case 'CookieNotice':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};padding:16px;${R};border:1px solid ${M};background:${surface};display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px"><p style="margin:0;font-size:13px">${esc(p.message || '')}</p></div></div>`;
    case 'EmptyState':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="max-width:460px;margin:0 auto;text-align:center;padding:28px;${R};border:1px dashed ${M}"><h3 style="margin:0 0 8px;font-size:17px">${esc(p.title || '')}</h3><p style="margin:0 0 16px;font-size:13.5px;opacity:.75">${esc(p.description || '')}</p>${p.ctaLabel ? `<a ${linkAttrs(p.ctaUrl)} style="display:inline-flex;align-items:center;height:36px;padding:0 16px;border-radius:${btnRadius};background:${P};color:#fff;font-size:13px;text-decoration:none">${esc(p.ctaLabel)}</a>` : ''}</div></div>`;
    case 'SkeletonBlock':
      return `<div class="${cls}" style="${w};${animStyle}"><div aria-busy="true" style="${inner};display:grid;gap:10px">${Array.from({ length: Math.max(1, Math.min(12, Number(p.lines) || 3)) }, () => `<div style="height:14px;border-radius:6px;background:${M}"></div>`).join('')}</div></div>`;

    default:
      return null;
  }
}
