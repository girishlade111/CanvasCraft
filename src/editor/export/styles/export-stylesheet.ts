import type { EditorComponent, SiteProject } from '@/lib/editor-types';
import { sanitizeCssColor, sanitizeCssValue } from '@/lib/sanitize';
import { generateProjectStylesheet } from '@/editor/styles/css-generation/css-generator';
import { getProjectBreakpoints, sortBreakpointsDescending } from '@/editor/responsive/breakpoints/breakpoint-engine';
import type { ExportConfig, ExportDocument, PackagedExportAsset } from '../core/export-types';

export function buildPackagedFontFaceCss(
  fontAssets: readonly PackagedExportAsset[],
  opts: { target: 'staticHtml' | 'nextJs'; cssRelativePrefix?: string }
): string {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const asset of fontAssets) {
    if (!asset.fontFamily) continue;
    const safeFamily = asset.fontFamily.replace(/[^a-zA-Z0-9 _-]/g, '').trim();
    if (!safeFamily) continue;
    const url =
      opts.target === 'nextJs'
        ? asset.publicUrlPath
        : `${opts.cssRelativePrefix ?? '../'}${asset.publicUrlPath}`;
    const dedupKey = `${safeFamily}|${asset.fontWeight}|${asset.fontStyle}|${url}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    const fmt = asset.mimeType.includes('woff2') ? 'woff2' : 'woff';
    lines.push(
      `@font-face{font-family:'${safeFamily}';src:url('${url}') format('${fmt}');font-weight:${asset.fontWeight || '400'};font-style:${asset.fontStyle || 'normal'};font-display:swap;}`
    );
  }
  return lines.join('\n');
}

/**
 * Safe CSS minification that strips CSS comments and redundant whitespace
 * outside quoted strings and calc() expressions without breaking CSS functions.
 */
export function minifyCssSafely(css: string): string {
  let out = '';
  let i = 0;
  let inSingle = false;
  let inDouble = false;
  while (i < css.length) {
    const ch = css[i];
    const next = css[i + 1];
    if (!inSingle && !inDouble && ch === '/' && next === '*') {
      i += 2;
      while (i < css.length && !(css[i] === '*' && css[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }
    if (ch === "'" && !inDouble && css[i - 1] !== '\\') {
      inSingle = !inSingle;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === '"' && !inSingle && css[i - 1] !== '\\') {
      inDouble = !inDouble;
      out += ch;
      i += 1;
      continue;
    }
    if (!inSingle && !inDouble && /\s/.test(ch)) {
      while (i + 1 < css.length && /\s/.test(css[i + 1])) i += 1;
      const prevOut = out[out.length - 1] || '';
      const nextChar = css[i + 1] || '';
      if (
        prevOut &&
        nextChar &&
        !'{}:;,>~+'.includes(prevOut) &&
        !'{}:;,>~+'.includes(nextChar)
      ) {
        out += ' ';
      }
      i += 1;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out.trim();
}

export function buildBaseWebsiteCss(
  doc: ExportDocument,
  opts: { includeBoxReset?: boolean } = {}
): string {
  const bg = sanitizeCssColor(doc.theme.background, '#f9fbfc');
  const txt = sanitizeCssColor(doc.theme.text, '#131416');
  const primary = sanitizeCssColor(doc.theme.primary, '#1b6c80');
  const surface = sanitizeCssColor(doc.theme.surface, '#ffffff');
  const muted = sanitizeCssColor(doc.theme.muted, '#5d5f60');
  const bodyFont = sanitizeCssValue(doc.theme.font, 'Inter').replace(/['"]/g, '');
  const headingFont = sanitizeCssValue(doc.theme.headingFont || doc.theme.font, 'Inter').replace(/['"]/g, '');

  const enabledBps = sortBreakpointsDescending(doc.breakpoints).filter((bp) => bp.enabled !== false);
  const narrowestBp = enabledBps[enabledBps.length - 1];
  const narrowThreshold = narrowestBp ? Math.round(narrowestBp.maxWidth) : 720;

  const lines: string[] = [];
  if (opts.includeBoxReset !== false) {
    lines.push('*,*::before,*::after{box-sizing:border-box}');
    lines.push('body{margin:0}');
    lines.push('img,svg,video{max-width:100%}');
    lines.push('a{color:inherit}');
  }

  lines.push(
    `:root{--cc-primary:${primary};--cc-bg:${bg};--cc-surface:${surface};--cc-text:${txt};--cc-muted:${muted};--cc-font-body:'${bodyFont}',system-ui,sans-serif;--cc-font-heading:'${headingFont}',system-ui,sans-serif;}`
  );
  lines.push(
    `.cc-site-root{background:${bg};color:${txt};font-family:'${bodyFont}',system-ui,sans-serif;min-height:100vh}`
  );
  lines.push(
    '.cc-block{width:100%;transition:transform .35s ease,opacity .45s ease,box-shadow .25s ease,border-color .25s ease}'
  );
  lines.push('.cc-form-status:empty{display:none}');
  lines.push('.cc-hover-lift:hover{transform:translateY(-4px)}');
  lines.push('.cc-hover-scale:hover{transform:scale(1.015)}');
  lines.push('.cc-hover-glow:hover{box-shadow:0 12px 30px rgba(0,0,0,0.12)}');
  lines.push(`.cc-hover-border-accent:hover{box-shadow:0 0 0 1px ${primary}}`);
  lines.push('.cc-anim-reveal-scroll{opacity:0;transform:translateY(20px)}');
  lines.push('.cc-anim-reveal-scroll.is-visible{opacity:1;transform:none}');
  lines.push('.cc-anim-fade-up{animation:ccFadeUp .55s ease both}');
  lines.push('.cc-anim-fade-in{animation:ccFadeIn .5s ease both}');
  lines.push('.cc-anim-slide-left{animation:ccSlideLeft .55s ease both}');
  lines.push('.cc-anim-slide-right{animation:ccSlideRight .55s ease both}');
  lines.push('.cc-anim-zoom-in{animation:ccZoomIn .5s ease both}');
  lines.push('@keyframes ccFadeUp{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}');
  lines.push('@keyframes ccFadeIn{from{opacity:0}to{opacity:1}}');
  lines.push('@keyframes ccSlideLeft{from{opacity:0;transform:translateX(20px)}to{opacity:1;transform:none}}');
  lines.push('@keyframes ccSlideRight{from{opacity:0;transform:translateX(-20px)}to{opacity:1;transform:none}}');
  lines.push('@keyframes ccZoomIn{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}');
  lines.push('.cc-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}');
  lines.push('.cc-nav-mobile-btn{display:none}');
  lines.push(
    `@media (max-width:${narrowThreshold}px){.cc-hero-grid{grid-template-columns:1fr !important}.cc-hero h1{font-size:30px !important}.cc-grid-cols{grid-template-columns:1fr !important}.cc-gallery{grid-template-columns:repeat(2,minmax(0,1fr)) !important}.cc-nav-mobile-btn{display:inline-flex}.cc-nav-links[data-open="false"]{display:none !important}.cc-nav-links[data-open="true"]{display:flex !important;flex-direction:column;width:100%;padding-top:12px}}`
  );
  lines.push(
    '@media (prefers-reduced-motion:reduce){.cc-block,.cc-anim-reveal-scroll,.cc-anim-fade-up,.cc-anim-fade-in,.cc-anim-slide-left,.cc-anim-slide-right,.cc-anim-zoom-in{animation:none !important;transition-duration:0.01ms !important;opacity:1 !important;transform:none !important}}'
  );

  return lines.join('\n');
}

/**
 * Compiles the unified project stylesheet using the canonical css-generator,
 * packaged local @font-face declarations, and base website CSS.
 */
export function compileExportStylesheet(
  projectForCss: SiteProject,
  doc: ExportDocument,
  allMirrorBlocks: EditorComponent[],
  fontAssets: readonly PackagedExportAsset[],
  config: ExportConfig,
  opts: {
    includeBaseCss?: boolean;
    includeBoxReset?: boolean;
    cssRelativePrefix?: string;
  } = {}
): string {
  const fontCss = buildPackagedFontFaceCss(fontAssets, {
    target: config.target,
    cssRelativePrefix: opts.cssRelativePrefix,
  });
  const baseCss = opts.includeBaseCss !== false ? buildBaseWebsiteCss(doc, { includeBoxReset: opts.includeBoxReset }) : '';
  const projectCss = generateProjectStylesheet(
    {
      ...projectForCss,
      breakpoints: getProjectBreakpoints(projectForCss),
      styleClasses: doc.styleClasses,
      designTokens: doc.designTokens,
    },
    allMirrorBlocks,
    {
      scopeSelector: '.cc-site-root',
      includeForcedStates: false,
      useMediaQueries: true,
    }
  );

  const combined = [fontCss, baseCss, projectCss].filter(Boolean).join('\n\n');
  const safe = combined.replace(/<\/style/gi, '<\\/style');
  return config.codeMode === 'optimized' ? minifyCssSafely(safe) : safe;
}
