import type { SitePage, SiteProject } from '@/lib/editor-types';
import { safeSlug, sanitizeLinkUrl } from '@/lib/sanitize';
import { getProjectHomepage } from '@/features/pages/page-hierarchy';
import type {
  ExportConfig,
  ExportDiagnostic,
  ExportRoute,
  StaticRouteStrategy,
} from '../core/export-types';

const RESERVED_TOP_SEGMENTS = new Set([
  'assets',
  '_next',
  'api',
  'css',
  'js',
  'favicon.ico',
  'robots.txt',
  'sitemap.xml',
  '_redirects',
  'export-manifest.json',
  'readme.md',
]);

const WINDOWS_RESERVED_BASENAMES = new Set([
  'con', 'prn', 'aux', 'nul',
  'com1', 'com2', 'com3', 'com4', 'com5', 'com6', 'com7', 'com8', 'com9',
  'lpt1', 'lpt2', 'lpt3', 'lpt4', 'lpt5', 'lpt6', 'lpt7', 'lpt8', 'lpt9',
]);

export interface RouteResolutionResult {
  homepageId: string;
  includedPages: SitePage[];
  excludedPages: SitePage[];
  routes: ExportRoute[];
  pageRouteByPageAndLang: Map<string, ExportRoute>;
  cmsRouteByItemId: Map<string, ExportRoute>;
  slugToCanonicalPath: Map<string, string>;
  diagnostics: ExportDiagnostic[];
}

export function normalizeBasePath(raw: string | undefined): string {
  const trimmed = String(raw || '/').trim();
  if (!trimmed || trimmed === '/') return '/';
  const cleaned = trimmed
    .replace(/\\+/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .map((seg) => safeSlug(seg, 'app'))
    .join('/');
  return cleaned ? `/${cleaned}/` : '/';
}

export function normalizeRouteSegments(rawSlug: string, fallback = 'page'): {
  segments: string[];
  hasUnsafeInput: boolean;
} {
  const raw = String(rawSlug || '').trim();
  if (!raw) return { segments: [fallback], hasUnsafeInput: false };
  const hasUnsafeInput =
    raw.includes('..') ||
    raw.includes('\\') ||
    /%2e/i.test(raw) ||
    /^[A-Za-z]:/.test(raw) ||
    raw.startsWith('//');

  const trimmed = raw.replace(/^\/+|\/+$/g, '').replace(/\.html?$/i, '');
  if (!trimmed || trimmed === 'index') {
    return { segments: ['index'], hasUnsafeInput };
  }

  const rawParts = trimmed.split(/[\\/]+/).filter(Boolean);
  const segments: string[] = [];
  for (const part of rawParts) {
    if (part === '.' || part === '..') continue;
    let clean = safeSlug(part, '');
    if (!clean) continue;
    if (WINDOWS_RESERVED_BASENAMES.has(clean.toLowerCase())) {
      clean = `${clean}-page`;
    }
    segments.push(clean);
  }
  if (segments.length === 0) {
    return { segments: [fallback], hasUnsafeInput: true };
  }
  return { segments, hasUnsafeInput };
}

function makeStaticFilePath(
  segments: string[],
  isHomepage: boolean,
  langPrefix: string | null,
  strategy: StaticRouteStrategy
): string {
  const prefix = langPrefix ? `${langPrefix}/` : '';
  if (isHomepage || (segments.length === 1 && segments[0] === 'index')) {
    return `${prefix}index.html`;
  }
  if (strategy === 'flat') {
    return `${prefix}${segments.join('-')}.html`;
  }
  return `${prefix}${segments.join('/')}/index.html`;
}

function makeNextJsFilePath(
  segments: string[],
  isHomepage: boolean,
  langPrefix: string | null
): string {
  const prefix = langPrefix ? `${langPrefix}/` : '';
  if (isHomepage || (segments.length === 1 && segments[0] === 'index')) {
    return `src/app/${prefix}page.tsx`;
  }
  return `src/app/${prefix}${segments.join('/')}/page.tsx`;
}

function makeCanonicalPath(
  segments: string[],
  isHomepage: boolean,
  langPrefix: string | null
): string {
  const langSeg = langPrefix ? `/${langPrefix}` : '';
  if (isHomepage || (segments.length === 1 && segments[0] === 'index')) {
    return langSeg ? `${langSeg}/` : '/';
  }
  return `${langSeg}/${segments.join('/')}/`;
}

/**
 * Resolves all page, localized, and CMS routes for export and validates collisions,
 * reserved path names, homepage configuration, and traversal safety.
 */
export function resolveExportRoutes(
  project: SiteProject,
  config: ExportConfig,
  opts: { legacyFlatSlugAlias?: boolean } = {}
): RouteResolutionResult {
  const diagnostics: ExportDiagnostic[] = [];
  const homepage = getProjectHomepage(project);
  const homepageId = homepage?.id || '';

  if (!homepage) {
    diagnostics.push({
      code: 'ROUTE_NO_HOMEPAGE',
      severity: 'error',
      message: 'Project has no pages. Add at least one page before exporting.',
      recommendedAction: 'Create a page in the Pages panel and mark it as the homepage.',
    });
    return {
      homepageId: '',
      includedPages: [],
      excludedPages: [],
      routes: [],
      pageRouteByPageAndLang: new Map(),
      cmsRouteByItemId: new Map(),
      slugToCanonicalPath: new Map(),
      diagnostics,
    };
  }

  const defaultLang = safeSlug(project.languages?.defaultLang || 'en', 'en');
  const rawLangs = project.languages?.enabledLangs?.length ? project.languages.enabledLangs : [defaultLang];
  const enabledLangs = Array.from(new Set(rawLangs.map((l) => safeSlug(l, defaultLang))));
  if (!enabledLangs.includes(defaultLang)) {
    enabledLangs.unshift(defaultLang);
  }

  const selectedSet = new Set(config.selectedPageIds);
  const includedPages: SitePage[] = [];
  const excludedPages: SitePage[] = [];

  for (const page of project.pages) {
    const isExcludedByPage = page.id !== homepageId && (Boolean(page.excludeFromExport) || page.status === 'excluded');
    const isSelected = config.includeAllPages || selectedSet.has(page.id);
    if (!isExcludedByPage && isSelected) {
      includedPages.push(page);
    } else {
      excludedPages.push(page);
    }
  }

  if (includedPages.length === 0) {
    diagnostics.push({
      code: 'ROUTE_NO_SELECTED_PAGES',
      severity: 'error',
      message: 'No exportable pages are selected.',
      recommendedAction: 'Select at least one active page or choose Entire Website.',
    });
  }

  if (!config.includeAllPages && !includedPages.some((p) => p.id === homepageId)) {
    diagnostics.push({
      code: 'ROUTE_HOMEPAGE_OMITTED_PARTIAL',
      severity: 'warning',
      message: `Partial export omits the configured homepage "${homepage.name}". Root "/" entry will not be generated unless the homepage is included.`,
      affectedPageId: homepage.id,
      affectedPageName: homepage.name,
      recommendedAction: 'Include the homepage when exporting a standalone root website.',
    });
  }

  const routes: ExportRoute[] = [];
  const pageRouteByPageAndLang = new Map<string, ExportRoute>();
  const cmsRouteByItemId = new Map<string, ExportRoute>();
  const slugToCanonicalPath = new Map<string, string>();

  const usedStaticLower = new Set<string>();
  const usedNextLower = new Set<string>();
  const usedCanonicalLower = new Set<string>();

  const claimRoutePaths = (
    baseSegments: string[],
    isHome: boolean,
    lang: string,
    page: SitePage,
    kind: ExportRoute['kind'],
    cmsItemId?: string
  ): ExportRoute => {
    const isDefaultLang = lang === defaultLang;
    const langPrefix = isDefaultLang ? null : lang;

    if (!isHome && RESERVED_TOP_SEGMENTS.has(baseSegments[0]?.toLowerCase() || '')) {
      diagnostics.push({
        code: 'ROUTE_RESERVED_SEGMENT',
        severity: 'warning',
        message: `Page "${page.name}" uses reserved segment "${baseSegments[0]}". Export remapped it to avoid collisions with build artifacts.`,
        affectedPageId: page.id,
        affectedPageName: page.name,
        recommendedAction: 'Rename the page URL slug in Page Settings.',
      });
      baseSegments = [`${baseSegments[0]}-page`, ...baseSegments.slice(1)];
    }

    let candidateSegs = [...baseSegments];
    let suffix = 2;
    let collided = false;
    while (suffix < 500) {
      const useRootAlias = opts.legacyFlatSlugAlias ? (isHome && candidateSegs[0] === 'index') : isHome;
      const staticPath = makeStaticFilePath(candidateSegs, useRootAlias, langPrefix, config.staticRouteStrategy);
      const nextPath = makeNextJsFilePath(candidateSegs, useRootAlias, langPrefix);
      const canonical = makeCanonicalPath(candidateSegs, isHome, langPrefix);

      const conflict =
        usedStaticLower.has(staticPath.toLowerCase()) ||
        usedNextLower.has(nextPath.toLowerCase()) ||
        usedCanonicalLower.has(canonical.toLowerCase());

      if (!conflict) {
        usedStaticLower.add(staticPath.toLowerCase());
        usedNextLower.add(nextPath.toLowerCase());
        usedCanonicalLower.add(canonical.toLowerCase());

        if (collided) {
          diagnostics.push({
            code: 'ROUTE_COLLISION_RESOLVED',
            severity: 'warning',
            message: `Route collision detected for "${page.name}" (${lang}). Assigned unique route "${canonical}".`,
            affectedPageId: page.id,
            affectedPageName: page.name,
            recommendedAction: 'Assign distinct URL slugs to every page.',
          });
        }

        return {
          id: cmsItemId ? `cms:${cmsItemId}:${lang}` : `${page.id}:${lang}`,
          kind,
          pageId: page.id,
          pageName: page.name,
          lang,
          isHomepage: isHome,
          isDefaultLang,
          canonicalPath: canonical,
          staticFilePath: staticPath,
          nextjsFilePath: nextPath,
          cmsItemId,
          noIndex: Boolean(page.noIndex),
          includeInSitemap: !page.noIndex && page.includeInSitemap !== false && page.status !== 'draft',
        };
      }

      collided = true;
      const last = baseSegments[baseSegments.length - 1] || 'page';
      candidateSegs = [...baseSegments.slice(0, -1), `${last}-${suffix}`];
      suffix += 1;
    }

    // Unreachable under normal page counts
    const fallbackSegs = [`${baseSegments[0] || 'page'}-${Date.now()}`];
    return {
      id: `${page.id}:${lang}`,
      kind,
      pageId: page.id,
      pageName: page.name,
      lang,
      isHomepage: isHome,
      isDefaultLang,
      canonicalPath: makeCanonicalPath(fallbackSegs, false, langPrefix),
      staticFilePath: makeStaticFilePath(fallbackSegs, false, langPrefix, config.staticRouteStrategy),
      nextjsFilePath: makeNextJsFilePath(fallbackSegs, false, langPrefix),
      cmsItemId,
      noIndex: Boolean(page.noIndex),
      includeInSitemap: false,
    };
  };

  for (const page of includedPages) {
    const isHome = page.id === homepageId;
    const normSegs = normalizeRouteSegments(page.slug, 'page');
    const resolvedSegments =
      opts.legacyFlatSlugAlias && (normSegs.hasUnsafeInput || config.staticRouteStrategy === 'flat')
        ? [safeSlug(page.slug, 'page')]
        : normSegs.segments;
    if (normSegs.hasUnsafeInput) {
      diagnostics.push({
        code: 'ROUTE_UNSAFE_SLUG_SANITIZED',
        severity: 'warning',
        message: `Page "${page.name}" had unsafe path characters in slug "${page.slug}". Sanitized for export.`,
        affectedPageId: page.id,
        affectedPageName: page.name,
        recommendedAction: 'Update the page slug in Page Settings.',
      });
    }

    for (const lang of enabledLangs) {
      const route = claimRoutePaths(
        resolvedSegments,
        isHome,
        lang,
        page,
        lang === defaultLang ? 'page' : 'localized_page'
      );
      routes.push(route);
      pageRouteByPageAndLang.set(`${page.id}:${lang}`, route);
      if (lang === defaultLang) {
        const cleanSlugKey = normSegs.segments.join('/').toLowerCase();
        slugToCanonicalPath.set(cleanSlugKey, route.canonicalPath);
        if (isHome) {
          slugToCanonicalPath.set('index', '/');
          slugToCanonicalPath.set('', '/');
        }
      }
    }
  }

  // Published CMS blog post detail routes (only in default language)
  if (config.includeCmsPages) {
    const publishedPosts = (project.cmsItems || []).filter((item) => item.published);
    for (const item of publishedPosts) {
      const postSlug = safeSlug(item.slug, 'post');
      const segs = config.staticRouteStrategy === 'flat' ? [`blog-${postSlug}`] : ['blog', postSlug];
      const pseudoPage: SitePage = {
        id: `cms-${item.id}`,
        name: item.title,
        slug: segs.join('/'),
        title: item.title,
        description: item.excerpt,
        blocks: [],
      };
      const route = claimRoutePaths(segs, false, defaultLang, pseudoPage, 'cms_post', item.id);
      routes.push(route);
      cmsRouteByItemId.set(item.id, route);
    }
  }

  return {
    homepageId,
    includedPages,
    excludedPages,
    routes,
    pageRouteByPageAndLang,
    cmsRouteByItemId,
    slugToCanonicalPath,
    diagnostics,
  };
}

/**
 * Computes a relative path from `fromStaticFilePath` (e.g. `services/design/index.html`)
 * to `toStaticFilePath` (e.g. `about/index.html` or `assets/images/hero.png`).
 */
export function computeStaticRelativePath(fromStaticFilePath: string, toStaticFilePath: string): string {
  const fromParts = fromStaticFilePath.split('/').slice(0, -1);
  const toParts = toStaticFilePath.split('/');

  let common = 0;
  while (
    common < fromParts.length &&
    common < toParts.length &&
    fromParts[common] === toParts[common]
  ) {
    common += 1;
  }

  const ups = Array.from({ length: fromParts.length - common }, () => '..');
  const rest = toParts.slice(common);
  const joined = [...ups, ...rest].join('/');
  return joined || './';
}

export interface LinkRewriteContext {
  target: 'staticHtml' | 'nextJs';
  currentRoute: ExportRoute;
  defaultLang: string;
  basePath: string;
  routesByPageAndLang: Map<string, ExportRoute>;
  slugToRouteMap: Map<string, ExportRoute>;
  excludedSlugSet: Set<string>;
  onExcludedLink?: (rawUrl: string, targetSlug: string) => void;
  onUnresolvedLink?: (rawUrl: string) => void;
}

/**
 * Builds a lookup from normalized slug/path candidates (e.g. `about`, `services/design`, `services-design`)
 * to their resolved ExportRoute for a specific language.
 */
export function buildSlugToRouteLookup(
  routes: readonly ExportRoute[],
  lang: string,
  defaultLang: string
): Map<string, ExportRoute> {
  const map = new Map<string, ExportRoute>();
  for (const r of routes) {
    if (r.kind === 'cms_post') continue;
    if (r.lang !== lang) continue;
    if (r.isHomepage) {
      map.set('', r);
      map.set('index', r);
    }
    const noLangCanonical =
      !r.isDefaultLang && r.canonicalPath.startsWith(`/${r.lang}/`)
        ? r.canonicalPath.slice(r.lang.length + 1)
        : r.canonicalPath;
    const clean = noLangCanonical.replace(/^\/+|\/+$/g, '').toLowerCase();
    if (clean) {
      map.set(clean, r);
      map.set(clean.replace(/\//g, '-'), r);
    }
  }
  // Fallback to default lang if localized route absent
  if (lang !== defaultLang) {
    for (const r of routes) {
      if (r.kind === 'cms_post' || r.lang !== defaultLang) continue;
      const clean = r.canonicalPath.replace(/^\/+|\/+$/g, '').toLowerCase();
      if (clean && !map.has(clean)) map.set(clean, r);
    }
  }
  return map;
}

/**
 * Target-aware internal link rewriter supporting static nested relative URLs,
 * Next.js App Router paths, basePath deployment prefixes, query strings, and hash fragments.
 */
export function rewriteExportUrl(rawUrl: unknown, ctx: LinkRewriteContext): string {
  const safe = sanitizeLinkUrl(rawUrl || '#');
  if (!safe || safe === '#') return '#';
  if (safe.startsWith('#')) return safe;
  if (/^(https?:|mailto:|tel:)/i.test(safe)) return safe;

  // Separate query & hash fragment
  let pathPart = safe;
  let hashPart = '';
  let queryPart = '';
  const hashIdx = pathPart.indexOf('#');
  if (hashIdx !== -1) {
    hashPart = pathPart.slice(hashIdx);
    pathPart = pathPart.slice(0, hashIdx);
  }
  const queryIdx = pathPart.indexOf('?');
  if (queryIdx !== -1) {
    queryPart = pathPart.slice(queryIdx);
    pathPart = pathPart.slice(0, queryIdx);
  }

  // Strip leading ./ or / and trailing .html or /
  const stripped = pathPart
    .replace(/^\.\//, '')
    .replace(/^\/+/, '')
    .replace(/\/index\.html$/i, '')
    .replace(/\.html$/i, '')
    .replace(/\/+$/, '')
    .toLowerCase();

  // Check if path points to a CMS post (e.g. /blog-my-post.html or /blog/my-post)
  if (stripped.startsWith('blog-') || stripped.startsWith('blog/')) {
    const cleanBase = ctx.basePath === '/' ? '' : ctx.basePath.replace(/\/+$/, '');
    if (ctx.target === 'nextJs') {
      const postSeg = stripped.startsWith('blog-') ? `blog/${stripped.slice(5)}` : stripped;
      return `${cleanBase}/${postSeg}/${queryPart}${hashPart}`;
    }
    const postFile =
      ctx.currentRoute.staticFilePath.endsWith('index.html') && !stripped.includes('/') && stripped.startsWith('blog-')
        ? `${stripped}.html`
        : stripped.startsWith('blog/')
          ? `${stripped}/index.html`
          : `${stripped}.html`;
    const rel = computeStaticRelativePath(ctx.currentRoute.staticFilePath, postFile);
    return `${rel}${queryPart}${hashPart}`;
  }

  const matchedRoute =
    ctx.slugToRouteMap.get(stripped) ||
    ctx.slugToRouteMap.get(stripped.replace(/\//g, '-'));

  if (matchedRoute) {
    if (ctx.target === 'nextJs') {
      const cleanBase = ctx.basePath === '/' ? '' : ctx.basePath.replace(/\/+$/, '');
      const baseRoute = matchedRoute.canonicalPath === '/' ? '/' : matchedRoute.canonicalPath;
      return `${cleanBase}${baseRoute}${queryPart}${hashPart}`.replace(/\/{2,}/g, '/');
    }
    const rel = computeStaticRelativePath(ctx.currentRoute.staticFilePath, matchedRoute.staticFilePath);
    return `${rel}${queryPart}${hashPart}`;
  }

  // Check if it targets an excluded page
  if (ctx.excludedSlugSet.has(stripped) || ctx.excludedSlugSet.has(stripped.replace(/\//g, '-'))) {
    ctx.onExcludedLink?.(safe, stripped);
    return safe;
  }

  // Check if it's a relative asset path like assets/...
  if (stripped.startsWith('assets/')) {
    if (ctx.target === 'staticHtml') {
      return `${computeStaticRelativePath(ctx.currentRoute.staticFilePath, stripped)}${queryPart}${hashPart}`;
    }
    const cleanBase = ctx.basePath === '/' ? '' : ctx.basePath.replace(/\/+$/, '');
    return `${cleanBase}/${stripped}${queryPart}${hashPart}`;
  }

  ctx.onUnresolvedLink?.(safe);
  return safe;
}
