import type { EditorComponent, SiteProject } from '@/lib/editor-types';
import {
  safeJsonForHtmlScript,
  safeSlug,
  sanitizeCssColor,
  sanitizeCssValue,
  sanitizeHtml,
  sanitizeImageUrl,
  sanitizeLinkUrl,
  sanitizeSvg,
} from '@/lib/sanitize';
import { validateRedirectRule } from '@/features/pages/slug-validator';
import { escHtml, renderStaticExportNode, type StaticRenderContext } from '../../adapters/html/static-block-exporters';
import type { PackagedAssetsResult } from '../../assets/asset-packager';
import type {
  ExportConfig,
  ExportDocument,
  ExportFileEntry,
  ExportNode,
  ExportRoute,
} from '../../core/export-types';
import {
  buildSlugToRouteLookup,
  computeStaticRelativePath,
  normalizeBasePath,
  rewriteExportUrl,
} from '../../normalization/route-resolution';
import { generateStaticRuntimeJs, type StaticSearchIndexItem } from '../../runtime/static-runtime';
import { compileExportStylesheet } from '../../styles/export-stylesheet';

const RTL_LANGS = new Set(['ar', 'he', 'fa', 'ur', 'ps', 'sd']);

function minifyHtmlSafely(html: string): string {
  // Preserve <pre>, <code>, <textarea>, <script>, <style> whitespace verbatim
  const protectedBlocks: string[] = [];
  const placeholder = (idx: number) => `__CC_PRE_${idx}__`;
  const masked = html.replace(/<(pre|code|textarea|script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, (match) => {
    const id = protectedBlocks.length;
    protectedBlocks.push(match);
    return placeholder(id);
  });
  const collapsed = masked
    .replace(/>\s+</g, '><')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  return collapsed.replace(/__CC_PRE_(\d+)__/g, (_, idx) => protectedBlocks[Number(idx)] ?? '');
}

function buildSearchIndexForPage(
  doc: ExportDocument,
  currentRoute: ExportRoute,
  config: ExportConfig
): StaticSearchIndexItem[] {
  const items: StaticSearchIndexItem[] = [];
  for (const page of doc.pages) {
    if (page.route.lang !== currentRoute.lang) continue;
    items.push({
      kind: 'page',
      title: page.name,
      subtitle: page.description,
      url: computeStaticRelativePath(currentRoute.staticFilePath, page.route.staticFilePath),
    });
  }
  for (const post of doc.publicCmsItems) {
    const slug = safeSlug(post.slug, 'post');
    const postFile =
      config.staticRouteStrategy === 'flat' ? `blog-${slug}.html` : `blog/${slug}/index.html`;
    items.push({
      kind: 'post',
      title: post.title,
      subtitle: post.category,
      url: computeStaticRelativePath(currentRoute.staticFilePath, postFile),
    });
  }
  for (const prod of doc.publicProducts) {
    items.push({
      kind: 'product',
      title: prod.title,
      subtitle: `${prod.currency}${prod.price}`,
    });
  }
  return items;
}

function hasBlockType(nodes: readonly ExportNode[], type: string): boolean {
  for (const n of nodes) {
    if (n.type === type) return true;
    if (n.children.length && hasBlockType(n.children, type)) return true;
  }
  return false;
}

export interface StaticTargetBuildOptions {
  legacyFileLayout?: boolean;
}

export function generateStaticTargetFiles(
  doc: ExportDocument,
  projectForCss: SiteProject,
  mirrorBlocksByRouteId: Map<string, EditorComponent[]>,
  packagedAssets: PackagedAssetsResult,
  config: ExportConfig,
  opts: StaticTargetBuildOptions = {}
): {
  files: Map<string, ExportFileEntry>;
  cssBytes: number;
  jsBytes: number;
  rawUnoptimizedTextBytes: number;
} {
  const files = new Map<string, ExportFileEntry>();
  const legacyLayout = Boolean(opts.legacyFileLayout);
  const cssFilePath = legacyLayout ? 'styles.css' : 'css/styles.css';
  const jsFilePath = legacyLayout ? 'script.js' : 'js/runtime.js';
  const cssRelPrefix = legacyLayout ? '' : '../';
  let rawUnoptimizedTextBytes = 0;

  const putText = (path: string, content: string, mimeType: string, rawLen?: number) => {
    rawUnoptimizedTextBytes += rawLen ?? content.length;
    const sizeBytes = new TextEncoder().encode(content).byteLength;
    files.set(path, { path, kind: 'text', mimeType, textContent: content, sizeBytes });
  };

  // 1. Add packaged binary assets
  for (const asset of packagedAssets.assets) {
    files.set(asset.outputPath, {
      path: asset.outputPath,
      kind: 'binary',
      mimeType: asset.mimeType,
      binaryContent: asset.bytes,
      sizeBytes: asset.sizeBytes,
    });
  }

  // 2. Compile unified stylesheet
  const allMirrorBlocks = Array.from(mirrorBlocksByRouteId.values()).flat();
  const fullStylesheet = compileExportStylesheet(
    projectForCss,
    doc,
    allMirrorBlocks,
    packagedAssets.fontAssets,
    config,
    {
      includeBaseCss: true,
      includeBoxReset: true,
      cssRelativePrefix: cssRelPrefix,
    }
  );
  putText(cssFilePath, fullStylesheet, 'text/css;charset=utf-8');

  // 3. Compile standalone runtime JS (only required modules)
  const runtimeJs = generateStaticRuntimeJs({
    requiredModules: doc.requiredRuntimeModules,
    optimize: config.codeMode === 'optimized',
  });
  if (doc.requiredRuntimeModules.length > 0 || legacyLayout) {
    putText(jsFilePath, runtimeJs, 'application/javascript;charset=utf-8');
  }

  // 4. Optional SVG favicon from theme.logoSvg
  let faviconPath: string | null = null;
  if (doc.theme.logoSvg) {
    const cleanSvg = sanitizeSvg(doc.theme.logoSvg);
    if (cleanSvg) {
      faviconPath = 'assets/images/favicon.svg';
      if (!files.has(faviconPath)) {
        putText(faviconPath, cleanSvg, 'image/svg+xml');
      }
    }
  }

  const basePath = normalizeBasePath(config.basePath);
  const excludedSlugSet = new Set<string>();
  const slugLookupByLang = new Map<string, ReturnType<typeof buildSlugToRouteLookup>>();
  for (const lang of doc.enabledLangs) {
    slugLookupByLang.set(lang, buildSlugToRouteLookup(doc.routes, lang, doc.defaultLang));
  }

  const packagedFontFamilies = new Set(
    packagedAssets.fontAssets.map((f) => f.fontFamily).filter(Boolean)
  );
  const bodyFont = sanitizeCssValue(doc.theme.font, 'Inter').replace(/['"]/g, '');
  const headingFont = sanitizeCssValue(doc.theme.headingFont || doc.theme.font, 'Inter').replace(/['"]/g, '');
  const needsGoogleFont =
    (!packagedFontFamilies.has(bodyFont) && !/^(system-ui|sans-serif|serif|monospace)$/i.test(bodyFont)) ||
    (!packagedFontFamilies.has(headingFont) && !/^(system-ui|sans-serif|serif|monospace)$/i.test(headingFont));
  const googleFontHref = needsGoogleFont
    ? `https://fonts.googleapis.com/css2?family=${encodeURIComponent(bodyFont)}:wght@400;500;600;700${
        headingFont !== bodyFont ? `&family=${encodeURIComponent(headingFont)}:wght@500;600;700` : ''
      }&display=swap`
    : '';

  const publicBaseUrl = (() => {
    const raw = config.baseUrl.trim();
    if (!raw) return '';
    try {
      const u = new URL(raw);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString().replace(/\/+$/, '') : '';
    } catch {
      return '';
    }
  })();

  const theme = doc.theme;
  const primary = sanitizeCssColor(theme.primary, '#1b6c80');
  const surf = sanitizeCssColor(theme.surface, '#ffffff');
  const muted = sanitizeCssColor(theme.muted, '#5d5f60');
  const safeRadius = Number.isFinite(Number(theme.radius)) ? Math.max(0, Math.min(200, Number(theme.radius))) : 8;

  const hasCart = doc.requiredRuntimeModules.includes('cart');
  const cookieHtml = doc.cookies?.enabled
    ? `<div id="cc-cookie-banner" style="position:fixed;bottom:16px;left:16px;right:16px;max-width:540px;z-index:50;background:${surf};border:1px solid ${muted}44;border-radius:${safeRadius}px;padding:16px;display:none;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap"><p style="margin:0;font-size:13px;flex:1">${escHtml(doc.cookies.bannerText)}</p><div style="display:flex;gap:8px"><button type="button" id="cc-cookie-decline" style="padding:6px 12px;border:1px solid ${muted}44;background:transparent;border-radius:6px;cursor:pointer;font-size:12px">${escHtml(doc.cookies.declineLabel)}</button><button type="button" id="cc-cookie-accept" style="padding:6px 12px;border:0;background:${primary};color:#fff;border-radius:6px;cursor:pointer;font-size:12px">${escHtml(doc.cookies.acceptLabel)}</button></div></div>`
    : '';
  const cartDrawerHtml = hasCart
    ? `<div id="cc-cart-drawer" role="dialog" aria-modal="true" aria-label="Shopping cart" style="display:none;position:fixed;inset:0;z-index:60;background:rgba(0,0,0,0.4)"><div style="position:absolute;right:0;top:0;bottom:0;width:min(360px,100%);background:${surf};padding:20px;display:flex;flex-direction:column;gap:12px"><div style="display:flex;justify-content:space-between;align-items:center"><strong>Your Cart</strong><button type="button" id="cc-close-cart" aria-label="Close cart" style="border:0;background:transparent;font-size:18px;cursor:pointer">x</button></div><div id="cc-cart-items" style="flex:1;overflow:auto;font-size:14px"></div><div id="cc-cart-total" style="font-weight:600"></div><button type="button" id="cc-checkout-btn" style="height:40px;border:0;border-radius:${safeRadius}px;background:${primary};color:#fff;cursor:pointer">Checkout (Demo)</button><p id="cc-cart-notice" role="status" style="font-size:12px;opacity:.75;margin:0"></p></div></div>`
    : '';

  // 5. Render each exported page
  for (const page of doc.pages) {
    const route = page.route;
    const lookup = slugLookupByLang.get(route.lang) || new Map();

    const ctx: StaticRenderContext = {
      doc,
      projectForCss,
      rewriteUrl: (rawUrl) =>
        rewriteExportUrl(rawUrl, {
          target: 'staticHtml',
          currentRoute: route,
          defaultLang: doc.defaultLang,
          basePath,
          routesByPageAndLang: new Map(),
          slugToRouteMap: lookup,
          excludedSlugSet,
        }),
      resolveCmsPostUrl: (slug) => {
        const postFile = config.staticRouteStrategy === 'flat' ? `blog-${slug}.html` : `blog/${slug}/index.html`;
        return computeStaticRelativePath(route.staticFilePath, postFile);
      },
    };

    const bodyBlocksHtml = page.nodes.map((node) => renderStaticExportNode(node, ctx)).join('\n');
    const relCssHref = computeStaticRelativePath(route.staticFilePath, cssFilePath);
    const relJsHref = computeStaticRelativePath(route.staticFilePath, jsFilePath);
    const relFaviconHref = faviconPath ? computeStaticRelativePath(route.staticFilePath, faviconPath) : '';

    const robotsDirectives: string[] = [];
    if (page.noIndex) robotsDirectives.push('noindex');
    if (page.noFollow) robotsDirectives.push('nofollow');

    const canonicalHref = (() => {
      if (page.canonicalUrl && sanitizeLinkUrl(page.canonicalUrl) !== '#') {
        return sanitizeLinkUrl(page.canonicalUrl);
      }
      if (publicBaseUrl) {
        return `${publicBaseUrl}${route.canonicalPath}`;
      }
      return '';
    })();

    const ogImg = sanitizeImageUrl(page.ogImage);
    const pageDir = RTL_LANGS.has(page.lang) ? ' dir="rtl"' : '';

    const schemaJson = safeJsonForHtmlScript({
      '@context': 'https://schema.org',
      '@type': doc.seo.organizationType || 'Organization',
      name: doc.seo.organizationName || doc.projectName,
      ...(publicBaseUrl ? { url: publicBaseUrl } : {}),
    });

    const pageHasSearch = hasBlockType(page.nodes, 'SearchBar');
    const searchIndexScript = pageHasSearch
      ? `<script id="cc-search-index" type="application/json">${safeJsonForHtmlScript(
          buildSearchIndexForPage(doc, route, config)
        )}</script>`
      : '';

    const legacyInlineCss = legacyLayout
      ? `<style>${compileExportStylesheet(projectForCss, doc, mirrorBlocksByRouteId.get(route.id) || [], packagedAssets.fontAssets, config, { includeBaseCss: false, includeBoxReset: false, cssRelativePrefix: '' })}</style>`
      : '';

    const altLinksHtml =
      publicBaseUrl && doc.enabledLangs.length > 1
        ? doc.pages
            .filter((other) => other.id === page.id)
            .map(
              (other) =>
                `<link rel="alternate" hreflang="${escHtml(other.lang)}" href="${escHtml(
                  `${publicBaseUrl}${other.route.canonicalPath}`
                )}">`
            )
            .join('\n')
        : '';

    const rawHtml = `<!doctype html>
<html lang="${escHtml(page.lang)}"${pageDir}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escHtml(page.title)}</title>
<meta name="description" content="${escHtml(page.description)}">
${robotsDirectives.length ? `<meta name="robots" content="${robotsDirectives.join(',')}">` : ''}
${canonicalHref ? `<link rel="canonical" href="${escHtml(canonicalHref)}">` : ''}
${altLinksHtml}
<meta property="og:type" content="website">
<meta property="og:title" content="${escHtml(page.ogTitle)}">
<meta property="og:description" content="${escHtml(page.ogDescription)}">
${ogImg ? `<meta property="og:image" content="${escHtml(ogImg)}">` : ''}
<meta name="twitter:card" content="${ogImg ? 'summary_large_image' : 'summary'}">
${relFaviconHref ? `<link rel="icon" type="image/svg+xml" href="${escHtml(relFaviconHref)}">` : ''}
${googleFontHref ? `<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="stylesheet" href="${googleFontHref}">` : ''}
<link rel="stylesheet" href="${escHtml(relCssHref)}">
${legacyInlineCss}
<script type="application/ld+json">${schemaJson}</script>
</head>
<body class="cc-site-root">
${bodyBlocksHtml}
${cartDrawerHtml}
${cookieHtml}
${searchIndexScript}
${files.has(jsFilePath) ? `<script src="${escHtml(relJsHref)}" defer></script>` : ''}
</body>
</html>`;

    const finalHtml = config.codeMode === 'optimized' ? minifyHtmlSafely(rawHtml) : rawHtml;
    putText(route.staticFilePath, finalHtml, 'text/html;charset=utf-8', rawHtml.length);
    if (legacyLayout && route.isHomepage && route.isDefaultLang && route.staticFilePath !== 'index.html' && !files.has('index.html')) {
      putText('index.html', finalHtml, 'text/html;charset=utf-8', rawHtml.length);
    }
  }

  // 6. Render CMS blog post detail pages
  for (const post of doc.publicCmsItems) {
    const cmsRoute = doc.routes.find((r) => r.kind === 'cms_post' && r.cmsItemId === post.id);
    if (!cmsRoute) continue;

    const relCssHref = computeStaticRelativePath(cmsRoute.staticFilePath, cssFilePath);
    const relJsHref = computeStaticRelativePath(cmsRoute.staticFilePath, jsFilePath);
    const homeHref = computeStaticRelativePath(
      cmsRoute.staticFilePath,
      doc.pages.find((p) => p.isHomepage && p.route.isDefaultLang)?.route.staticFilePath || 'index.html'
    );
    const cover = sanitizeImageUrl(post.coverImage);
    const articleHtml = `<!doctype html>
<html lang="${escHtml(doc.defaultLang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escHtml(post.title)} | ${escHtml(doc.projectName)}</title>
<meta name="description" content="${escHtml(post.excerpt)}">
<meta property="og:title" content="${escHtml(post.title)}">
<meta property="og:description" content="${escHtml(post.excerpt)}">
${cover ? `<meta property="og:image" content="${escHtml(cover)}">` : ''}
<link rel="stylesheet" href="${escHtml(relCssHref)}">
</head>
<body class="cc-site-root">
<main style="max-width:760px;margin:0 auto;padding:48px 24px">
<p style="margin:0 0 18px"><a href="${escHtml(homeHref)}" style="font-size:13px;color:${primary};text-decoration:none">&lt;- Back to ${escHtml(doc.projectName)}</a></p>
<article>
<div style="font-size:12px;font-weight:600;color:${primary};text-transform:uppercase">${escHtml(post.category)}</div>
<h1 style="font-size:36px;line-height:1.15;margin:8px 0 12px">${escHtml(post.title)}</h1>
<p style="font-size:13px;opacity:.7;margin:0 0 24px">By ${escHtml(post.author)}</p>
${cover ? `<img src="${escHtml(cover)}" alt="${escHtml(post.title)}" style="width:100%;border-radius:${safeRadius}px;margin-bottom:24px;display:block">` : ''}
<div style="font-size:16px;line-height:1.7">${sanitizeHtml(post.content)}</div>
</article>
</main>
${files.has(jsFilePath) ? `<script src="${escHtml(relJsHref)}" defer></script>` : ''}
</body>
</html>`;
    const finalArticle = config.codeMode === 'optimized' ? minifyHtmlSafely(articleHtml) : articleHtml;
    putText(cmsRoute.staticFilePath, finalArticle, 'text/html;charset=utf-8', articleHtml.length);
  }

  // 7. SEO sitemap.xml & robots.txt
  if (config.includeSeoFiles && doc.seo.sitemapEnabled) {
    if (publicBaseUrl) {
      const sitemapUrls = doc.routes
        .filter((r) => r.includeInSitemap && !r.noIndex)
        .map((r) => `  <url><loc>${escHtml(`${publicBaseUrl}${r.canonicalPath}`)}</loc></url>`)
        .join('\n');
      putText(
        'sitemap.xml',
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapUrls}\n</urlset>`,
        'application/xml;charset=utf-8'
      );
    }
    const robotsBody = publicBaseUrl
      ? `${doc.seo.robotsTxt.trim()}\nSitemap: ${publicBaseUrl}/sitemap.xml\n`
      : `${doc.seo.robotsTxt.trim()}\n`;
    putText('robots.txt', robotsBody, 'text/plain;charset=utf-8');
  }

  // 8. Redirects (_redirects artifact for static hosts that support it, e.g. Netlify/Cloudflare Pages)
  if (config.includeRedirects && doc.redirects.length > 0) {
    const validLines: string[] = [];
    for (const rule of doc.redirects) {
      if (rule.enabled === false) continue;
      const check = validateRedirectRule(rule, doc.redirects);
      if (check.ok && check.normalized) {
        validLines.push(`${check.normalized.from} ${check.normalized.to} ${check.normalized.code}`);
      }
    }
    if (validLines.length > 0) {
      putText('_redirects', `${validLines.join('\n')}\n`, 'text/plain;charset=utf-8');
    }
  }

  return {
    files,
    cssBytes: files.get(cssFilePath)?.sizeBytes ?? 0,
    jsBytes: files.get(jsFilePath)?.sizeBytes ?? 0,
    rawUnoptimizedTextBytes,
  };
}
