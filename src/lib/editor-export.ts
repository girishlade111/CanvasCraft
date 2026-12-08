import type { EditorComponent, SitePage, SiteProject, SiteTheme } from './editor-types';
import { applyLanguageToBlock } from './translator';
import {
  resolveSharedExportStyles,
  resolveSharedResponsiveCss,
} from '@/editor/adapters/export-adapter';
import {
  generateProjectStylesheet,
  styleObjectToCssText,
} from '@/editor/styles/css-generation/css-generator';
import { renderExtendedStaticBlock } from '@/editor/adapters/static-block-exporters';
import {
  expandBlockTreeForExport,
  getEffectivePageBlocks,
} from '@/editor/components/component-resolver';
import { collectResponsiveOverriddenKeys } from '@/editor/rendering/style-resolver';
import {
  getProjectBreakpoints,
  sortBreakpointsDescending,
} from '@/editor/responsive/breakpoints/breakpoint-engine';
import { makeStyleClassCssName } from '@/editor/styles/classes/style-class-engine';
import type { StyleRecord } from '@/editor/styles/types/style-types';
import {
  safeCssId,
  safeJsonForHtmlScript,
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
} from './sanitize';

const esc = (value: unknown) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const wrapStyle = resolveSharedExportStyles;

function blockClasses(block: EditorComponent): string {
  const classes = ['cc-block', `cc-b-${safeCssId(block.id)}`];
  if (block.classNames?.length) {
    for (const cid of block.classNames) {
      classes.push(makeStyleClassCssName(cid));
    }
  }
  if (block.animation?.type && block.animation.type !== 'none') {
    classes.push('cc-anim', `cc-anim-${safeCssId(block.animation.type)}`);
  }
  if (block.animation?.hover && block.animation.hover !== 'none') {
    classes.push(`cc-hover-${safeCssId(block.animation.hover)}`);
  }
  return classes.join(' ');
}

function innerLayoutCssFromBlock(
  block: EditorComponent,
  defaults: StyleRecord,
  project?: SiteProject
): string {
  const s = (block.styles || {}) as StyleRecord;
  const overridden = collectResponsiveOverriddenKeys(block, project);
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

function typographyCssFromBlock(block: EditorComponent, project?: SiteProject): string {
  const s = (block.styles || {}) as StyleRecord;
  const overridden = collectResponsiveOverriddenKeys(block, project);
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

function linkAttrs(url: string): string {
  const safe = esc(sanitizeLinkUrl(url || '#'));
  if (safe.startsWith('http://') || safe.startsWith('https://')) {
    return `href="${safe}" rel="noopener noreferrer"`;
  }
  return `href="${safe}"`;
}

const collectResponsiveCss = resolveSharedResponsiveCss;

function renderBlock(block: EditorComponent, theme: SiteTheme, project: SiteProject): string {
  const p = block.props as Record<string, any>;
  const w = wrapStyle(block, theme, project);
  const overridden = collectResponsiveOverriddenKeys(block, project);
  const cls = blockClasses(block);
  const safeRadius = Number.isFinite(Number(theme.radius)) ? Math.max(0, Math.min(200, Number(theme.radius))) : 8;
  const safeMaxWidth = Number.isFinite(Number(theme.maxWidth)) ? Math.max(200, Math.min(4000, Number(theme.maxWidth))) : 1120;
  const R = `border-radius:${safeRadius}px`;
  const btnRadius = theme.buttonStyle === 'pill' ? '999px' : `${safeRadius}px`;
  const P = sanitizeCssColor(theme.primary, '#1b6c80');
  const M = `${sanitizeCssColor(theme.muted, '#5d5f60')}44`;
  const surface = sanitizeCssColor(theme.surface, '#ffffff');
  const headingFont = sanitizeCssValue(theme.headingFont || theme.font, 'Inter').replace(/['"]/g, '');
  const inner = `max-width:${safeMaxWidth}px;margin:0 auto`;
  const dur = Number.isFinite(Number(block.animation?.durationMs)) ? Math.max(0, Math.min(60000, Number(block.animation?.durationMs))) : 0;
  const delay = Number.isFinite(Number(block.animation?.delayMs)) ? Math.max(0, Math.min(60000, Number(block.animation?.delayMs))) : 0;
  const animStyle = dur
    ? `transition-duration:${dur}ms;transition-delay:${delay}ms;`
    : '';

  switch (block.type) {
    case 'Navbar':
      return `<header class="${cls}" style="${w};${animStyle}"><div style="${inner};display:flex;align-items:center;justify-content:space-between;gap:16px"><strong style="display:inline-flex;align-items:center;gap:8px;font-size:16px;letter-spacing:-.02em">${theme.logoSvg ? sanitizeSvg(theme.logoSvg) : ''}${esc(p.brand)}</strong><nav style="display:flex;gap:18px;flex-wrap:wrap;align-items:center">${(p.links || []).map((l: any) => `<a ${linkAttrs(l.url)} style="font-size:14px;text-decoration:none">${esc(l.label)}</a>`).join('')}${p.showCart ? `<button type="button" class="cc-open-cart" style="height:32px;padding:0 12px;border-radius:${btnRadius};border:1px solid ${M};background:transparent;color:inherit;cursor:pointer;font-size:13px">Cart (<span class="cc-cart-count">0</span>)</button>` : ''}</nav></div></header>`;

    case 'Hero': {
      const heroImg = sanitizeImageUrl(p.image);
      return `<section class="${cls} cc-hero" style="${w};${animStyle}"><div style="${inner};display:grid;gap:40px;grid-template-columns:${heroImg ? '1.1fr .9fr' : '1fr'};align-items:center"><div><h1 style="font-size:50px;line-height:1.05;letter-spacing:-.03em;font-weight:600;margin:0;font-family:'${esc(headingFont)}',sans-serif">${esc(p.title)}</h1><p style="font-size:17px;line-height:1.55;opacity:.78;max-width:48ch;margin:20px 0 28px">${esc(p.subtitle)}</p><div style="display:flex;gap:12px;flex-wrap:wrap">${p.buttonLabel ? `<a ${linkAttrs(p.buttonUrl)} class="cc-btn" style="display:inline-flex;align-items:center;height:42px;padding:0 20px;border-radius:${btnRadius};background:${P};color:#fff;font-size:14px;text-decoration:none">${esc(p.buttonLabel)}</a>` : ''}${p.secondaryLabel ? `<a ${linkAttrs(p.secondaryUrl)} class="cc-btn" style="display:inline-flex;align-items:center;height:42px;padding:0 20px;border-radius:${btnRadius};border:1px solid ${M};font-size:14px;text-decoration:none">${esc(p.secondaryLabel)}</a>` : ''}</div></div>${heroImg ? `<img src="${esc(heroImg)}" alt="${esc(p.title)}" style="width:100%;${R};display:block">` : ''}</div></section>`;
    }

    case 'Container': {
      const childrenHtml = (block.children || []).map((c) => renderBlock(c, theme, project)).join('\n');
      const maxW = sanitizeCssValue(p.maxWidth || `${safeMaxWidth}px`, `${safeMaxWidth}px`);
      const layoutCss = innerLayoutCssFromBlock(
        block,
        {
          display: 'flex',
          flexDirection: p.direction === 'row' ? 'row' : 'column',
          gap: String(p.gap || '16px'),
          alignItems: String(p.align || 'stretch'),
          justifyContent: String(p.justify || 'flex-start'),
        },
        project
      );
      return `<div class="${cls}" style="${w};${animStyle}"><div class="cc-layout-target" style="max-width:${esc(maxW)};margin:0 auto;${layoutCss}">${childrenHtml}</div></div>`;
    }

    case 'Grid': {
      const childrenHtml = (block.children || []).map((c) => renderBlock(c, theme, project)).join('\n');
      const cols = Math.max(1, Math.min(12, Number(p.columns) || 3));
      const layoutCss = innerLayoutCssFromBlock(
        block,
        {
          display: 'grid',
          gridTemplateColumns: `repeat(${cols},minmax(0,1fr))`,
          gap: String(p.gap || '20px'),
        },
        project
      );
      const gridCls = overridden.has('gridTemplateColumns') ? 'cc-layout-target' : 'cc-grid-cols cc-layout-target';
      return `<div class="${cls}" style="${w};${animStyle}"><div class="${gridCls}" style="${inner};${layoutCss}">${childrenHtml}</div></div>`;
    }

    case 'Columns': {
      const cols = p.ratio === '2:1' ? '2fr 1fr' : p.ratio === '1:2' ? '1fr 2fr' : '1fr 1fr';
      const childrenHtml = (block.children || []).map((c) => renderBlock(c, theme, project)).join('\n');
      const layoutCss = innerLayoutCssFromBlock(
        block,
        {
          display: 'grid',
          gridTemplateColumns: cols,
          gap: String(p.gap || '24px'),
        },
        project
      );
      const gridCls = overridden.has('gridTemplateColumns') ? 'cc-layout-target' : 'cc-grid-cols cc-layout-target';
      return `<div class="${cls}" style="${w};${animStyle}"><div class="${gridCls}" style="${inner};${layoutCss}">${childrenHtml}</div></div>`;
    }

    case 'Heading': {
      const tag = p.level === 'h1' ? 'h1' : p.level === 'h3' ? 'h3' : 'h2';
      const size = p.level === 'h1' ? 44 : p.level === 'h3' ? 20 : 30;
      const typo = typographyCssFromBlock(block, project);
      const sizeDecl = overridden.has('fontSize') ? '' : `font-size:${size}px;`;
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner}"><${tag} class="cc-typo-target" style="${sizeDecl}line-height:1.15;letter-spacing:-.02em;font-weight:600;margin:0;font-family:'${esc(headingFont)}',sans-serif;${typo}">${esc(p.text)}</${tag}></div></div>`;
    }

    case 'Text': {
      const typo = typographyCssFromBlock(block, project);
      const sizeDecl = overridden.has('fontSize') ? '' : 'font-size:16px;';
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner}"><p class="cc-typo-target" style="${sizeDecl}line-height:1.65;max-width:68ch;margin:0;${typo}">${esc(p.text)}</p></div></div>`;
    }

    case 'RichText':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};line-height:1.65">${sanitizeHtml(p.html)}</div></div>`;

    case 'Button': {
      const s = (block.styles || {}) as StyleRecord;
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
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner}"><a ${linkAttrs(p.url)} class="cc-btn cc-btn-target" style="display:inline-flex;align-items:center;height:42px;padding:0 20px;border-radius:${btnRadius};background:${p.variant === 'outline' ? 'transparent' : P};color:${p.variant === 'outline' ? P : '#fff'};border:1px solid ${P};font-size:14px;text-decoration:none;${btnCss}">${esc(p.label)}</a></div></div>`;
    }

    case 'Image': {
      const imgSrc = sanitizeImageUrl(p.src);
      const hasHeight = Boolean(block.styles?.height);
      const fit = sanitizeCssValue(block.styles?.objectFit, '');
      const pos = sanitizeCssValue(block.styles?.objectPosition, '');
      const imgStyle = `width:100%;${hasHeight ? `height:${p.caption ? 'calc(100% - 26px)' : '100%'};object-fit:${fit || 'cover'};` : fit ? `object-fit:${fit};` : ''}${pos ? `object-position:${pos};` : ''}${block.styles?.aspectRatio ? `aspect-ratio:${esc(sanitizeCssValue(block.styles.aspectRatio))};object-fit:${fit || 'cover'};` : ''}${block.styles?.borderRadius ? `border-radius:${esc(sanitizeCssValue(block.styles.borderRadius))};` : R};display:block`;
      let imgTag = imgSrc ? `<img src="${esc(imgSrc)}" alt="${esc(p.alt)}" style="${imgStyle}">` : '';
      if (imgTag && block.responsiveMedia) {
        const bps = sortBreakpointsDescending(getProjectBreakpoints(project))
          .filter((bp) => bp.enabled !== false)
          .slice()
          .reverse();
        const sources: string[] = [];
        for (const bp of bps) {
          const entry = block.responsiveMedia[bp.id];
          if (!entry) continue;
          const safeSingle = entry.src ? sanitizeImageUrl(entry.src) : '';
          const srcSet = entry.srcset?.trim() || safeSingle;
          if (!srcSet) continue;
          const sizesAttr = entry.sizes ? ` sizes="${esc(entry.sizes)}"` : '';
          sources.push(`<source media="(max-width: ${bp.maxWidth}px)" srcset="${esc(srcSet)}"${sizesAttr}>`);
        }
        if (sources.length > 0) {
          imgTag = `<picture>${sources.join('')}${imgTag}</picture>`;
        }
      }
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};${hasHeight ? 'height:100%' : ''}">${imgTag}${p.caption ? `<p style="font-size:12px;opacity:.7;margin-top:10px">${esc(p.caption)}</p>` : ''}</div></div>`;
    }

    case 'Gallery':
      return `<section id="work" class="${cls}" style="${w};${animStyle}"><div class="cc-gallery" style="${inner};display:grid;grid-template-columns:repeat(${Math.max(1, Math.min(8, Number(p.columns) || 3))},minmax(0,1fr));gap:12px">${(p.images || []).map((i: any) => {
        const s = sanitizeImageUrl(i.src);
        return s ? `<img src="${esc(s)}" alt="${esc(i.alt)}" style="width:100%;aspect-ratio:4/3;object-fit:cover;${R}">` : '';
      }).join('')}</div></section>`;

    case 'Carousel':
      return `<section class="${cls}" style="${w};${animStyle}"><div class="cc-carousel" style="${inner};position:relative;overflow:hidden;${R}">${(p.slides || []).map((sl: any, idx: number) => {
        const s = sanitizeImageUrl(sl.src);
        return `<div class="cc-slide" style="display:${idx === 0 ? 'block' : 'none'}">${s ? `<img src="${esc(s)}" alt="${esc(sl.title)}" style="width:100%;max-height:440px;object-fit:cover;display:block">` : ''}<div style="padding:14px;background:${surface}"><strong>${esc(sl.title)}</strong><p style="margin:4px 0 0;font-size:13px;opacity:.75">${esc(sl.caption)}</p></div></div>`;
      }).join('')}<div style="display:flex;gap:8px;margin-top:10px"><button type="button" class="cc-car-prev" style="padding:6px 12px;border:1px solid ${M};background:${surface};${R};cursor:pointer">Prev</button><button type="button" class="cc-car-next" style="padding:6px 12px;border:1px solid ${M};background:${surface};${R};cursor:pointer">Next</button></div></div></section>`;

    case 'Tabs':
      return `<section class="${cls}" style="${w};${animStyle}"><div class="cc-tabs" style="${inner}"><div style="display:flex;gap:8px;border-bottom:1px solid ${M};margin-bottom:16px">${(p.tabs || []).map((t: any, idx: number) => `<button type="button" class="cc-tab-btn" data-tab="${idx}" style="padding:8px 14px;border:0;border-bottom:2px solid ${idx === 0 ? P : 'transparent'};background:transparent;color:inherit;cursor:pointer;font-weight:500">${esc(t.title)}</button>`).join('')}</div>${(p.tabs || []).map((t: any, idx: number) => `<div class="cc-tab-panel" data-tab="${idx}" style="display:${idx === 0 ? 'block' : 'none'};font-size:15px;line-height:1.6">${esc(t.content)}</div>`).join('')}</div></section>`;

    case 'Accordion':
    case 'FAQ':
      return `<section class="${cls}" style="${w};${animStyle}"><div style="${inner}">${(p.items || []).map((i: any) => `<details style="border-bottom:1px solid ${M};padding:16px 0"><summary style="cursor:pointer;font-size:15px;font-weight:500">${esc(i.question)}</summary><p style="font-size:14px;line-height:1.6;opacity:.75;margin:12px 0 0">${esc(i.answer)}</p></details>`).join('')}</div></section>`;

    case 'Table':
      return `<section class="${cls}" style="${w};${animStyle}"><div style="${inner};overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr>${(p.headers || []).map((h: string) => `<th style="text-align:left;padding:10px 12px;border-bottom:2px solid ${M}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${(p.rows || []).map((row: string[]) => `<tr>${row.map((cell) => `<td style="padding:10px 12px;border-bottom:1px solid ${M}">${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;

    case 'Map':
      return `<section class="${cls}" style="${w};${animStyle}"><div style="${inner}"><iframe title="Map" sandbox="allow-scripts allow-same-origin" referrerpolicy="strict-origin-when-cross-origin" src="https://www.openstreetmap.org/export/embed.html?bbox=73.8,18.48,73.92,18.58&layer=mapnik" style="width:100%;height:${Math.max(120, Math.min(1200, Number(p.height) || 320))}px;border:1px solid ${M};${R}"></iframe><p style="font-size:12px;opacity:.7;margin-top:8px">${esc(p.address)}</p></div></section>`;

    case 'SocialIcons':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner};display:flex;gap:12px;flex-wrap:wrap">${(p.links || []).map((l: any) => `<a ${linkAttrs(l.url)} style="padding:6px 12px;border:1px solid ${M};${R};font-size:13px;text-decoration:none">${esc(l.platform)}</a>`).join('')}</div></div>`;

    case 'SearchBar':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner}"><input type="search" class="cc-search-input" placeholder="${esc(p.placeholder)}" style="width:100%;max-width:460px;height:42px;padding:0 14px;${R};border:1px solid ${M};background:${surface};color:inherit"><div class="cc-search-results" style="margin-top:10px;font-size:13px"></div></div></div>`;

    case 'Audio': {
      const audioSrc = sanitizeAudioUrl(p.src);
      return `<section class="${cls}" style="${w};${animStyle}"><div style="${inner};padding:20px;border:1px solid ${M};${R};background:${surface}"><strong style="display:block;font-size:15px">${esc(p.title)}</strong><span style="display:block;font-size:12px;opacity:.7;margin:4px 0 12px">${esc(p.artist)}</span>${audioSrc ? `<audio controls src="${esc(audioSrc)}" style="width:100%"></audio>` : ''}</div></section>`;
    }

    case 'Features':
      return `<section id="features" class="${cls}" style="${w};${animStyle}"><div style="${inner};display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:32px">${(p.items || []).map((i: any) => `<div><div style="width:28px;height:2px;background:${P};margin-bottom:16px"></div><h3 style="font-size:18px;font-weight:500;margin:0 0 8px">${esc(i.title)}</h3><p style="font-size:14px;line-height:1.6;opacity:.75;margin:0">${esc(i.text)}</p></div>`).join('')}</div></section>`;

    case 'Pricing':
      return `<section id="pricing" class="${cls}" style="${w};${animStyle}"><div style="${inner};display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px">${(p.plans || []).map((plan: any) => `<div style="border:1px solid ${plan.highlighted ? P : M};${R};padding:24px;background:${surface}"><div style="font-size:14px;font-weight:500">${esc(plan.name)}</div><div style="font-size:34px;font-weight:600;letter-spacing:-.03em;margin:12px 0 20px">${esc(plan.price)}</div><ul style="list-style:none;padding:0;margin:0 0 24px;font-size:14px;line-height:1.9">${String(plan.features).split('\n').filter(Boolean).map((f) => `<li>${esc(f)}</li>`).join('')}</ul><a ${linkAttrs(plan.url)} class="cc-btn" style="display:inline-flex;align-items:center;height:38px;padding:0 16px;border-radius:${btnRadius};background:${P};color:#fff;font-size:13px;text-decoration:none">${esc(plan.cta)}</a></div>`).join('')}</div></section>`;

    case 'Testimonial':
      return `<section class="${cls}" style="${w};${animStyle}"><div style="${inner}"><blockquote style="margin:0;font-size:24px;line-height:1.35;letter-spacing:-.02em;max-width:44ch">"${esc(p.quote)}"</blockquote><p style="font-size:13px;opacity:.7;margin-top:20px">${esc(p.author)}${p.role ? ` | ${esc(p.role)}` : ''}</p></div></section>`;

    case 'StatsCounter':
      return `<section class="${cls}" style="${w};${animStyle}"><div style="${inner};display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:24px">${(p.items || []).map((st: any) => `<div style="padding:18px;border:1px solid ${M};${R};background:${surface}"><div style="font-size:32px;font-weight:600;color:${P}">${esc(st.value)}</div><div style="font-size:13px;opacity:.75;margin-top:4px">${esc(st.label)}</div></div>`).join('')}</div></section>`;

    case 'Countdown':
      return `<section class="${cls}" style="${w};${animStyle}"><div class="cc-countdown" data-target="${esc(p.targetDate)}" data-expired="${esc(p.expiredText)}" style="${inner};padding:24px;border:1px solid ${M};${R};text-align:center"><h3 style="margin:0 0 12px;font-size:20px">${esc(p.title)}</h3><div class="cc-cd-readout" style="font-size:28px;font-weight:600;letter-spacing:.02em">00d : 00h : 00m : 00s</div></div></section>`;

    case 'Form': {
      const fields = (p.fields || [
        { name: 'name', label: 'Name', type: 'text', required: true },
        { name: 'email', label: 'Email', type: 'email', required: true },
        { name: 'message', label: 'Message', type: 'textarea', required: true },
      ]) as any[];
      const safeEndpoint = sanitizeWebhookUrl(p.recipient || '');
      const allowedFieldTypes = new Set(['text', 'email', 'phone', 'tel', 'date', 'number', 'url']);
      return `<section class="${cls}" style="${w};${animStyle}"><div style="${inner}"><h2 style="font-size:28px;font-weight:500;margin:0 0 24px">${esc(p.title)}</h2><form class="cc-form" data-endpoint="${esc(safeEndpoint)}" style="display:grid;gap:12px;max-width:520px">${fields.map((f) => f.type === 'textarea'
        ? `<label style="display:grid;gap:6px;font-size:13px"><span>${esc(f.label)}</span><textarea name="${esc(f.name)}" ${f.required ? 'required' : ''} placeholder="${esc(f.placeholder || '')}" rows="4" style="padding:12px;${R};border:1px solid ${M};background:transparent;color:inherit;font-family:inherit"></textarea></label>`
        : f.type === 'select'
        ? `<label style="display:grid;gap:6px;font-size:13px"><span>${esc(f.label)}</span><select name="${esc(f.name)}" style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:${surface};color:inherit">${(f.options || []).map((o: string) => `<option value="${esc(o)}">${esc(o)}</option>`).join('')}</select></label>`
        : f.type === 'checkbox'
        ? `<label style="display:flex;align-items:center;gap:8px;font-size:13px"><input type="checkbox" name="${esc(f.name)}" ${f.required ? 'required' : ''}><span>${esc(f.label)}</span></label>`
        : `<label style="display:grid;gap:6px;font-size:13px"><span>${esc(f.label)}</span><input type="${allowedFieldTypes.has(f.type) ? esc(f.type) : 'text'}" name="${esc(f.name)}" ${f.required ? 'required' : ''} placeholder="${esc(f.placeholder || '')}" style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:transparent;color:inherit"></label>`
      ).join('')}<button type="submit" style="height:42px;border-radius:${btnRadius};border:0;background:${P};color:#fff;font-size:14px;cursor:pointer">${esc(p.buttonLabel || 'Send')}</button><p class="cc-form-status" role="status" style="font-size:13px"></p></form></div></section>`;
    }

    case 'Newsletter':
      return `<section class="${cls}" style="${w};${animStyle}"><div style="${inner};padding:28px;border:1px solid ${M};${R};background:${surface}"><h3 style="margin:0 0 8px;font-size:22px">${esc(p.title)}</h3><p style="margin:0 0 16px;font-size:14px;opacity:.75">${esc(p.subtitle)}</p><form class="cc-form" style="display:flex;gap:10px;flex-wrap:wrap"><input type="email" name="email" required placeholder="${esc(p.placeholder)}" style="flex:1;min-width:220px;height:40px;padding:0 12px;${R};border:1px solid ${M};background:transparent;color:inherit"><button type="submit" style="height:40px;padding:0 18px;border-radius:${btnRadius};border:0;background:${P};color:#fff;cursor:pointer">${esc(p.buttonLabel)}</button><p class="cc-form-status" style="width:100%;font-size:13px;margin:4px 0 0"></p></form></div></section>`;

    case 'ProductGrid':
      return `<section id="shop" class="${cls}" style="${w};${animStyle}"><div style="${inner}"><h2 style="margin:0 0 24px;font-size:28px">${esc(p.title)}</h2><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px">${project.products.filter((pr) => pr.active).map((pr) => {
        const prImg = sanitizeImageUrl(pr.image);
        return `<div style="border:1px solid ${M};${R};overflow:hidden;background:${surface}">${prImg ? `<img src="${esc(prImg)}" alt="${esc(pr.title)}" style="width:100%;aspect-ratio:4/3;object-fit:cover;display:block">` : ''}<div style="padding:16px"><div style="font-weight:600;font-size:16px">${esc(pr.title)}</div><p style="font-size:13px;opacity:.75;margin:6px 0 12px">${esc(pr.description)}</p><div style="display:flex;justify-content:space-between;align-items:center"><strong>${esc(pr.currency)}${Number(pr.price) || 0}</strong><button type="button" class="cc-add-cart" data-id="${esc(pr.id)}" data-title="${esc(pr.title)}" data-price="${Number(pr.price) || 0}" style="height:34px;padding:0 14px;border-radius:${btnRadius};border:0;background:${P};color:#fff;cursor:pointer;font-size:13px">Add to cart</button></div></div></div>`;
      }).join('')}</div></div></section>`;

    case 'BlogFeed': {
      const posts = project.cmsItems.filter((item) => item.published);
      return `<section class="${cls}" style="${w};${animStyle}"><div style="${inner}"><h2 style="margin:0 0 24px;font-size:28px">${esc(p.title)}</h2><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px">${posts.map((post) => {
        const cover = sanitizeImageUrl(post.coverImage);
        return `<article style="border:1px solid ${M};${R};overflow:hidden;background:${surface}">${cover ? `<img src="${esc(cover)}" alt="${esc(post.title)}" style="width:100%;aspect-ratio:16/10;object-fit:cover;display:block">` : ''}<div style="padding:18px"><span style="font-size:11px;text-transform:uppercase;color:${P};font-weight:600">${esc(post.category)}</span><h3 style="margin:6px 0 8px;font-size:18px"><a href="/blog-${esc(safeSlug(post.slug, 'post'))}.html" style="text-decoration:none">${esc(post.title)}</a></h3><p style="margin:0;font-size:14px;opacity:.75;line-height:1.5">${esc(post.excerpt)}</p></div></article>`;
      }).join('')}</div></div></section>`;
    }

    case 'Booking':
      return `<section id="booking" class="${cls}" style="${w};${animStyle}"><div style="${inner};padding:24px;border:1px solid ${M};${R};background:${surface}"><h2 style="margin:0 0 8px;font-size:24px">${esc(p.title)}</h2><p style="margin:0 0 16px;font-size:14px;opacity:.75">${esc(p.subtitle)}</p><form class="cc-form" style="display:grid;gap:12px;max-width:460px"><select name="service" style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:transparent;color:inherit">${project.bookingServices.map((sv) => `<option value="${esc(sv.name)}">${esc(sv.name)} (${Number(sv.durationMin) || 30}m)</option>`).join('')}</select><input type="date" name="date" required style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:transparent;color:inherit"><input type="text" name="name" required placeholder="Your Name" style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:transparent;color:inherit"><input type="email" name="email" required placeholder="Your Email" style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:transparent;color:inherit"><button type="submit" style="height:40px;border-radius:${btnRadius};border:0;background:${P};color:#fff;cursor:pointer">Confirm Booking</button><p class="cc-form-status" style="font-size:13px"></p></form></div></section>`;

    case 'MemberPortal':
      return `<section class="${cls}" style="${w};${animStyle}"><div style="${inner};padding:24px;border:1px solid ${M};${R};background:${surface}"><h2 style="margin:0 0 8px">${esc(p.title)}</h2><p style="margin:0 0 16px;font-size:14px;opacity:.75">${esc(p.subtitle)}</p><p style="font-size:13px;opacity:.8">Backend required: connect Member Auth backend to activate live sign-in on static export.</p></div></section>`;

    case 'Popup':
      return `<div class="${cls}" style="${w};${animStyle}"><div style="${inner}"><button type="button" class="cc-popup-trigger" style="height:40px;padding:0 18px;border-radius:${btnRadius};border:0;background:${P};color:#fff;cursor:pointer">${esc(p.triggerLabel)}</button></div></div>`;

    case 'Divider':
      return `<div class="${cls}" style="${w}"><div style="${inner};height:1px;background:${M}"></div></div>`;

    case 'Spacer':
      return `<div class="${cls}" style="height:${Math.max(0, Math.min(2000, Number(p.height) || 48))}px;${w}"></div>`;

    case 'Video': {
      const embed = safeVideoEmbedUrl(p.url);
      const hasHeight = Boolean(block.styles?.height);
      const vStyle = hasHeight ? `width:100%;height:100%;border:0;${R}` : `width:100%;aspect-ratio:16/9;border:0;${R}`;
      return `<section class="${cls}" style="${w};${animStyle}"><div style="${inner};${hasHeight ? 'height:100%' : ''}">${embed ? `<iframe src="${esc(embed)}" title="Embedded video" sandbox="allow-scripts allow-same-origin allow-presentation" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen style="${vStyle}"></iframe>` : `<div style="${hasHeight ? 'height:100%' : 'aspect-ratio:16/9'};display:grid;place-items:center;border:1px dashed ${M};${R};opacity:.7">Add a video URL in the editor.</div>`}</div></section>`;
    }

    case 'Embed':
      return `<div class="${cls}" style="${w}">${sanitizeHtml(p.html)}</div>`;

    case 'Footer':
      return `<footer class="${cls}" style="${w};${animStyle}"><div style="${inner};display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;border-top:1px solid ${M};padding-top:24px"><span style="font-size:13px;opacity:.7">${esc(p.text)}</span><span style="display:flex;gap:16px">${(p.links || []).map((l: any) => `<a ${linkAttrs(l.url)} style="font-size:13px">${esc(l.label)}</a>`).join('')}</span></div></footer>`;

    default: {
      const ext = renderExtendedStaticBlock(block, theme, project, {
        cls,
        wrapStyle: w,
        animStyle,
        innerStyle: inner,
        radiusPx: safeRadius,
        btnRadius,
        primaryColor: P,
        mutedBorder: M,
        surface,
        maxWidthPx: safeMaxWidth,
        renderChild: (child) => renderBlock(child, theme, project),
      });
      return ext ?? '';
    }
  }
}

function pageHtml(
  project: SiteProject,
  page: SitePage,
  lang: string,
  extraBodyHtml = ''
): string {
  const theme = project.theme;
  const effectiveBlocks = getEffectivePageBlocks(project, page, 'A');
  const translatedBlocks = effectiveBlocks.map((b) => applyLanguageToBlock(b, project, lang));
  const expandedForCss = expandBlockTreeForExport(project, translatedBlocks);
  const prefix = lang !== project.languages.defaultLang ? '../' : '';
  const fontUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(theme.font)}:wght@400;500;600;700&display=swap`;
  const projectCss = generateProjectStylesheet(project, expandedForCss, {
    scopeSelector: '.cc-site-root',
    includeForcedStates: false,
  });
  const respCss = projectCss || collectResponsiveCss(expandedForCss);

  const schemaJson = safeJsonForHtmlScript({
    '@context': 'https://schema.org',
    '@type': project.seo.organizationType || 'Organization',
    name: project.seo.organizationName || project.name,
    url: project.customDomain.domain
      ? `https://${safeSlug(project.customDomain.domain, 'site')}`
      : `https://${safeSlug(project.subdomain, 'site')}.canvascraft.app`,
  });

  const bg = sanitizeCssColor(theme.background, '#f9fbfc');
  const txt = sanitizeCssColor(theme.text, '#131416');
  const surf = sanitizeCssColor(theme.surface, '#ffffff');
  const muted = sanitizeCssColor(theme.muted, '#5d5f60');
  const primary = sanitizeCssColor(theme.primary, '#1b6c80');
  const safeRadius = Number.isFinite(Number(theme.radius)) ? Math.max(0, Math.min(200, Number(theme.radius))) : 8;
  const bodyFont = sanitizeCssValue(theme.font, 'Inter').replace(/['"]/g, '');

  const cookieHtml = project.cookies.enabled
    ? `<div id="cc-cookie-banner" style="position:fixed;bottom:16px;left:16px;right:16px;max-width:540px;z-index:50;background:${surf};border:1px solid ${muted}44;border-radius:${safeRadius}px;padding:16px;display:none;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap"><p style="margin:0;font-size:13px;flex:1">${esc(project.cookies.bannerText)}</p><div style="display:flex;gap:8px"><button type="button" id="cc-cookie-decline" style="padding:6px 12px;border:1px solid ${muted}44;background:transparent;border-radius:6px;cursor:pointer;font-size:12px">${esc(project.cookies.declineLabel)}</button><button type="button" id="cc-cookie-accept" style="padding:6px 12px;border:0;background:${primary};color:#fff;border-radius:6px;cursor:pointer;font-size:12px">${esc(project.cookies.acceptLabel)}</button></div></div>`
    : '';

  const ogImg = sanitizeImageUrl(page.ogImage);
  const canonical = sanitizeLinkUrl(page.canonicalUrl);
  const ogTitle = page.ogTitle || page.title || project.name;
  const ogDesc = page.ogDescription || page.description;
  const pageLang = safeSlug(page.lang || lang, lang);
  const robotsDirectives: string[] = [];
  if (page.noIndex) robotsDirectives.push('noindex');
  if (page.noFollow) robotsDirectives.push('nofollow');

  return `<!doctype html>
<html lang="${esc(pageLang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(page.title || project.name)}</title>
<meta name="description" content="${esc(page.description)}">
${robotsDirectives.length > 0 ? `<meta name="robots" content="${robotsDirectives.join(',')}">` : ''}
${page.canonicalUrl && canonical !== '#' ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
<meta property="og:title" content="${esc(ogTitle)}">
<meta property="og:description" content="${esc(ogDesc)}">
${ogImg ? `<meta property="og:image" content="${esc(ogImg)}">` : ''}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="${fontUrl}">
<link rel="stylesheet" href="${prefix}styles.css">
<script type="application/ld+json">${schemaJson}</script>
${respCss ? `<style>${respCss}</style>` : ''}
</head>
<body class="cc-site-root" style="background:${bg};color:${txt};font-family:'${esc(bodyFont)}',system-ui,sans-serif;margin:0">
${translatedBlocks.map((block) => renderBlock(block, theme, project)).join('\n')}
${extraBodyHtml}
<div id="cc-cart-drawer" style="display:none;position:fixed;inset:0;z-index:60;background:rgba(0,0,0,0.4)"><div style="position:absolute;right:0;top:0;bottom:0;width:min(360px,100%);background:${surf};padding:20px;display:flex;flex-direction:column;gap:12px"><div style="display:flex;justify-content:space-between;align-items:center"><strong>Your Cart</strong><button type="button" id="cc-close-cart" style="border:0;background:transparent;font-size:18px;cursor:pointer">x</button></div><div id="cc-cart-items" style="flex:1;overflow:auto;font-size:14px"></div><div id="cc-cart-total" style="font-weight:600"></div><button type="button" id="cc-checkout-btn" style="height:40px;border:0;border-radius:${safeRadius}px;background:${primary};color:#fff;cursor:pointer">Place Demo Order</button></div></div>
${cookieHtml}
<script src="${prefix}script.js" defer></script>
</body>
</html>`;
}

export function generateSite(project: SiteProject): Record<string, string> {
  const files: Record<string, string> = {};
  const defaultLang = safeSlug(project.languages?.defaultLang || 'en', 'en');
  const langs = project.languages?.enabledLangs?.length
    ? Array.from(new Set(project.languages.enabledLangs.map((l) => safeSlug(l, defaultLang))))
    : [defaultLang];

  const homepageId =
    project.pages.find((p) => p.id === project.homepagePageId)?.id ||
    project.pages.find((p) => p.isHomepage)?.id ||
    project.pages.find((p) => p.slug === 'index')?.id ||
    project.pages[0]?.id;

  const usedHtmlFiles = new Set<string>();
  const claimFileName = (baseSlug: string, isHome = false): string => {
    const clean = safeSlug(baseSlug, 'page');
    let candidate = isHome || clean === 'index' ? 'index.html' : `${clean}.html`;
    let n = 2;
    while (usedHtmlFiles.has(candidate)) {
      candidate = `${clean}-${n}.html`;
      n += 1;
    }
    usedHtmlFiles.add(candidate);
    return candidate;
  };

  const exportablePages = project.pages.filter(
    (page) => page.id === homepageId || (!page.excludeFromExport && page.status !== 'excluded')
  );

  // Claim homepage first so it always gets index.html
  const orderedPages = [
    ...exportablePages.filter((p) => p.id === homepageId),
    ...exportablePages.filter((p) => p.id !== homepageId),
  ];

  orderedPages.forEach((page) => {
    const isHome = page.id === homepageId;
    const fileName = claimFileName(page.slug, isHome);
    files[fileName] = pageHtml(project, page, defaultLang);

    langs.forEach((lang) => {
      if (lang !== defaultLang) {
        files[`${lang}/${fileName}`] = pageHtml(project, page, lang);
      }
    });
  });

  // Dynamic CMS blog detail pages
  project.cmsItems.filter((i) => i.published).forEach((item) => {
    const coverImg = sanitizeImageUrl(item.coverImage);
    const blogSlug = `blog-${safeSlug(item.slug, 'post')}`;
    const fileName = claimFileName(blogSlug);
    const detailPage: SitePage = {
      id: `dyn-${item.id}`,
      name: item.title,
      slug: blogSlug,
      title: `${item.title} | ${project.name}`,
      description: item.excerpt,
      blocks: [
        ...(project.globals.headerBlock ? [project.globals.headerBlock] : []),
        {
          id: `art-${item.id}`,
          type: 'RichText',
          props: {
            html: `<article style="max-width:740px;margin:0 auto"><h1>${esc(item.title)}</h1><p style="opacity:.7;font-size:13px">${esc(item.category)} | By ${esc(item.author)}</p>${coverImg ? `<img src="${esc(coverImg)}" alt="${esc(item.title)}" style="width:100%;border-radius:8px;margin:16px 0">` : ''}<div>${item.content}</div></article>`,
          },
          styles: { padding: '48px 24px', background: 'transparent' },
        },
        ...(project.globals.footerBlock ? [project.globals.footerBlock] : []),
      ],
    };
    files[fileName] = pageHtml(project, detailPage, defaultLang);
  });

  if (project.seo?.sitemapEnabled) {
    const baseUrl = project.customDomain.domain
      ? `https://${esc(project.customDomain.domain.replace(/[^a-zA-Z0-9.-]/g, ''))}`
      : `https://${safeSlug(project.subdomain, 'site')}.canvascraft.app`;
    const urls = exportablePages
      .filter((p) => !p.noIndex && p.includeInSitemap !== false && p.status !== 'draft')
      .map((p) => {
        const s = safeSlug(p.slug, 'page');
        const isHome = p.id === homepageId;
        return `  <url><loc>${baseUrl}/${isHome || s === 'index' ? '' : `${s}.html`}</loc></url>`;
      })
      .join('\n');
    files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
    files['robots.txt'] = project.seo.robotsTxt || 'User-agent: *\nAllow: /';
  }

  files['styles.css'] = `/* Exported from CanvasCraft v2 */
* { box-sizing: border-box; }
body { margin: 0; }
img { max-width: 100%; }
a { color: inherit; }
.cc-block { width: 100%; transition: transform .35s ease, opacity .45s ease, box-shadow .25s ease, border-color .25s ease; }
.cc-form-status:empty { display: none; }
.cc-hover-lift:hover { transform: translateY(-4px); }
.cc-hover-scale:hover { transform: scale(1.015); }
.cc-hover-glow:hover { box-shadow: 0 12px 30px rgba(0,0,0,0.12); }
.cc-anim-reveal-scroll { opacity: 0; transform: translateY(20px); }
.cc-anim-reveal-scroll.is-visible { opacity: 1; transform: none; }
.cc-anim-fade-up { animation: ccFadeUp .55s ease both; }
.cc-anim-fade-in { animation: ccFadeIn .5s ease both; }
@keyframes ccFadeUp { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
@keyframes ccFadeIn { from { opacity: 0; } to { opacity: 1; } }
@media (max-width: 720px) {
  .cc-block > div { padding-left: 18px !important; padding-right: 18px !important; }
  .cc-hero { grid-template-columns: 1fr !important; }
  .cc-hero h1 { font-size: 28px !important; }
  .cc-grid-cols { grid-template-columns: 1fr !important; }
  .cc-gallery { grid-template-columns: repeat(2, minmax(0,1fr)) !important; }
}
`;

  files['script.js'] = `// Exported from CanvasCraft v2
(() => {
  // Scroll reveal animations
  const revealEls = document.querySelectorAll('.cc-anim-reveal-scroll');
  if ('IntersectionObserver' in window && revealEls.length) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) e.target.classList.add('is-visible'); });
    }, { threshold: 0.12 });
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }

  // Tabs
  document.querySelectorAll('.cc-tabs').forEach((wrap) => {
    const btns = wrap.querySelectorAll('.cc-tab-btn');
    const panels = wrap.querySelectorAll('.cc-tab-panel');
    btns.forEach((btn) => btn.addEventListener('click', () => {
      const idx = btn.dataset.tab;
      btns.forEach((b) => b.style.borderBottomColor = b.dataset.tab === idx ? 'currentColor' : 'transparent');
      panels.forEach((p) => p.style.display = p.dataset.tab === idx ? 'block' : 'none');
    }));
  });

  // Carousel
  document.querySelectorAll('.cc-carousel').forEach((car) => {
    const slides = car.querySelectorAll('.cc-slide');
    let idx = 0;
    const show = (n) => {
      idx = (n + slides.length) % slides.length;
      slides.forEach((s, i) => s.style.display = i === idx ? 'block' : 'none');
    };
    car.querySelector('.cc-car-prev')?.addEventListener('click', () => show(idx - 1));
    car.querySelector('.cc-car-next')?.addEventListener('click', () => show(idx + 1));
  });

  // Countdown
  document.querySelectorAll('.cc-countdown').forEach((el) => {
    const target = new Date(el.dataset.target || '').getTime();
    const out = el.querySelector('.cc-cd-readout');
    if (!out || isNaN(target)) return;
    const tick = () => {
      const diff = target - Date.now();
      if (diff <= 0) { out.textContent = el.dataset.expired || 'Live now'; return; }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      out.textContent = d + 'd : ' + h + 'h : ' + m + 'm : ' + s + 's';
    };
    tick();
    setInterval(tick, 1000);
  });

  // Cart
  const cartKey = 'cc_export_cart';
  let cart = [];
  try { cart = JSON.parse(localStorage.getItem(cartKey) || '[]'); } catch {}
  const renderCart = () => {
    localStorage.setItem(cartKey, JSON.stringify(cart));
    document.querySelectorAll('.cc-cart-count').forEach((el) => el.textContent = String(cart.reduce((s, i) => s + i.qty, 0)));
    const box = document.getElementById('cc-cart-items');
    const tot = document.getElementById('cc-cart-total');
    if (box) {
      box.textContent = '';
      if (cart.length) {
        cart.forEach(function (i) {
          var row = document.createElement('div');
          row.style.cssText = 'display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #eee';
          var left = document.createElement('span');
          left.textContent = i.title + ' x' + i.qty;
          var right = document.createElement('strong');
          right.textContent = '$' + (i.price * i.qty);
          row.appendChild(left); row.appendChild(right); box.appendChild(row);
        });
      } else {
        var empty = document.createElement('p');
        empty.textContent = 'Cart is empty.';
        box.appendChild(empty);
      }
    }
    if (tot) tot.textContent = 'Total: $' + cart.reduce((s, i) => s + i.price * i.qty, 0);
  };
  renderCart();
  document.querySelectorAll('.cc-add-cart').forEach((btn) => btn.addEventListener('click', () => {
    const id = btn.dataset.id, title = btn.dataset.title, price = Number(btn.dataset.price || 0);
    const existing = cart.find((c) => c.id === id);
    if (existing) existing.qty += 1; else cart.push({ id, title, price, qty: 1 });
    renderCart();
    document.getElementById('cc-cart-drawer').style.display = 'block';
  }));
  document.querySelectorAll('.cc-open-cart').forEach((b) => b.addEventListener('click', () => {
    document.getElementById('cc-cart-drawer').style.display = 'block';
  }));
  document.getElementById('cc-close-cart')?.addEventListener('click', () => {
    document.getElementById('cc-cart-drawer').style.display = 'none';
  });
  document.getElementById('cc-checkout-btn')?.addEventListener('click', () => {
    alert('Demo order placed! Connect payment backend keys to process live charges.');
    cart = [];
    renderCart();
    document.getElementById('cc-cart-drawer').style.display = 'none';
  });

  // Cookie banner
  const banner = document.getElementById('cc-cookie-banner');
  if (banner && !localStorage.getItem('cc_cookie_choice')) banner.style.display = 'flex';
  document.getElementById('cc-cookie-accept')?.addEventListener('click', () => { localStorage.setItem('cc_cookie_choice', 'accepted'); banner.style.display = 'none'; });
  document.getElementById('cc-cookie-decline')?.addEventListener('click', () => { localStorage.setItem('cc_cookie_choice', 'declined'); banner.style.display = 'none'; });

  // Forms
  document.addEventListener('submit', async (event) => {
    const form = event.target.closest('.cc-form');
    if (!form) return;
    event.preventDefault();
    const status = form.querySelector('.cc-form-status');
    const endpoint = form.dataset.endpoint || '';
    if (!endpoint || !endpoint.startsWith('http')) {
      if (status) status.textContent = 'Form received locally. Connect a backend webhook URL to store submissions on a server.';
      form.reset();
      return;
    }
    try {
      if (status) status.textContent = 'Sending...';
      const data = Object.fromEntries(new FormData(form).entries());
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      if (!response.ok) throw new Error('bad status');
      form.reset();
      if (status) status.textContent = 'Message sent.';
    } catch {
      if (status) status.textContent = 'Could not reach form endpoint.';
    }
  });

  // Phase 05 Extended Interactions
  document.querySelectorAll('.cc-dropdown').forEach((dd) => {
    const btn = dd.querySelector('.cc-dd-trigger');
    const menu = dd.querySelector('.cc-dd-menu');
    if (!btn || !menu) return;
    btn.addEventListener('click', () => {
      const next = menu.style.display !== 'block';
      menu.style.display = next ? 'block' : 'none';
      btn.setAttribute('aria-expanded', next ? 'true' : 'false');
    });
  });

  document.querySelectorAll('.cc-disclosure').forEach((disc) => {
    const btn = disc.querySelector('.cc-disc-btn');
    const panel = disc.querySelector('.cc-disc-panel');
    if (!btn || !panel) return;
    btn.addEventListener('click', () => {
      const next = panel.style.display !== 'block';
      panel.style.display = next ? 'block' : 'none';
      btn.setAttribute('aria-expanded', next ? 'true' : 'false');
    });
  });

  document.querySelectorAll('.cc-switch').forEach((sw) => {
    sw.addEventListener('click', () => {
      const next = sw.getAttribute('aria-checked') !== 'true';
      sw.setAttribute('aria-checked', next ? 'true' : 'false');
    });
  });

  document.querySelectorAll('.cc-before-after-wrap').forEach((wrap) => {
    const range = wrap.querySelector('.cc-ba-range');
    const before = wrap.querySelector('.cc-ba-before');
    if (!range || !before) return;
    range.addEventListener('input', () => {
      before.style.clipPath = 'inset(0 ' + (100 - Number(range.value || 50)) + '% 0 0)';
    });
  });

  document.querySelectorAll('.cc-back-to-top').forEach((btn) => {
    btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  });

  document.querySelectorAll('.cc-copy-code').forEach((btn) => {
    btn.addEventListener('click', () => {
      const code = btn.closest('div')?.parentElement?.querySelector('code')?.textContent || '';
      navigator.clipboard?.writeText(code).catch(() => {});
      btn.textContent = 'Copied';
      setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
    });
  });
})();
`;

  return files;
}
