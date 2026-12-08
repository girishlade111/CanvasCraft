import type { EditorComponent, SitePage, SiteProject } from '@/lib/editor-types';
import { safeSlug, sanitizeLinkUrl } from '@/lib/sanitize';
import { getProjectBreakpoints } from '@/editor/responsive/breakpoints/breakpoint-engine';
import { getBlockExportAdapterMeta } from '../adapters/adapter-registry';
import type {
  ExportConfig,
  ExportDiagnostic,
  ExportDocument,
  ExportNode,
  ExportPage,
  ExportSnapshot,
} from '../core/export-types';
import {
  areGlobalAssignmentsUniform,
  expandPageTreeForExport,
  MAX_EXPORT_EXPANDED_NODES,
} from './component-expansion';
import {
  buildSlugToRouteLookup,
  normalizeBasePath,
  resolveExportRoutes,
} from './route-resolution';

export interface BuildExportDocumentResult {
  document: ExportDocument;
  expandedMirrorByPageRouteId: Map<string, EditorComponent[]>;
  diagnostics: ExportDiagnostic[];
}

function collectNodeRuntimeRequirements(
  nodes: readonly ExportNode[],
  modules: Set<string>,
  backendBlocks: ExportDocument['backendDependentBlocks'],
  pageId: string,
  unknownBlockTypes: Set<string>
): void {
  for (const node of nodes) {
    if (node.animation?.type && node.animation.type !== 'none') {
      if (node.animation.type === 'reveal-scroll') {
        modules.add('scrollReveal');
      }
    }
    const meta = getBlockExportAdapterMeta(node.type);
    if (!meta) {
      unknownBlockTypes.add(node.type);
    } else {
      for (const m of meta.requiredRuntimeModules) {
        modules.add(m);
      }
      if (node.type === 'Navbar' && !node.props.showCart) {
        // Navbar only needs cart module if showCart is true; navigation still needed
      }
      if (meta.backendRequirement !== 'none') {
        backendBlocks.push({
          blockId: node.sourceBlockId,
          blockType: node.type,
          pageId,
          requirement: meta.backendRequirement,
        });
      }
    }
    if (node.children.length > 0) {
      collectNodeRuntimeRequirements(node.children, modules, backendBlocks, pageId, unknownBlockTypes);
    }
  }
}

/**
 * Normalizes an immutable ExportSnapshot into a clean, public-only ExportDocument IR.
 * Strips private operational/auth/payment data while preserving authored pages, routes,
 * expanded components, styles, tokens, breakpoints, SEO, localization, and CMS snapshot.
 */
export function buildExportDocument(
  snapshot: ExportSnapshot,
  config: ExportConfig,
  opts: { legacyFlatSlugAlias?: boolean } = {}
): BuildExportDocumentResult {
  const project = snapshot.project;
  const diagnostics: ExportDiagnostic[] = [...snapshot.warnings];

  let effectiveConfig = config;

  // First pass route resolution to inspect included pages and optional dependency closure
  let routeRes = resolveExportRoutes(project, effectiveConfig, opts);
  diagnostics.push(...routeRes.diagnostics);

  if (!effectiveConfig.includeAllPages && effectiveConfig.excludedLinkPolicy === 'include_linked') {
    const includedIds = new Set(routeRes.includedPages.map((p) => p.id));
    const slugToPage = new Map<string, SitePage>();
    for (const p of project.pages) {
      if (p.excludeFromExport || p.status === 'excluded') continue;
      slugToPage.set(p.slug.replace(/^\/+|\/+$/g, '').toLowerCase(), p);
    }

    const findLinkedIds = (blocks: readonly EditorComponent[], out: Set<string>) => {
      const scanVal = (v: unknown) => {
        if (typeof v === 'string') {
          const safe = sanitizeLinkUrl(v);
          if (safe.startsWith('/') || (!safe.includes(':') && !safe.startsWith('#'))) {
            const clean = safe.replace(/^\/+/, '').replace(/\.html$/i, '').split(/[?#]/)[0].toLowerCase();
            const target = slugToPage.get(clean) || slugToPage.get(clean.replace(/-/g, '/'));
            if (target && !includedIds.has(target.id)) out.add(target.id);
          }
        } else if (Array.isArray(v)) {
          for (const item of v) scanVal(item);
        } else if (v && typeof v === 'object') {
          for (const nested of Object.values(v)) scanVal(nested);
        }
      };
      for (const b of blocks) {
        scanVal(b.props);
        if (b.children?.length) findLinkedIds(b.children, out);
      }
    };

    const extraIds = new Set<string>();
    for (const p of routeRes.includedPages) {
      findLinkedIds(p.blocks, extraIds);
    }
    if (extraIds.size > 0) {
      effectiveConfig = {
        ...effectiveConfig,
        selectedPageIds: Array.from(new Set([...effectiveConfig.selectedPageIds, ...extraIds])),
      };
      routeRes = resolveExportRoutes(project, effectiveConfig);
      diagnostics.push({
        code: 'ROUTE_DEPENDENCY_CLOSURE_ADDED',
        severity: 'info',
        message: `Included ${extraIds.size} linked page(s) to preserve internal navigation during partial export.`,
      });
    }
  }

  const defaultLang = safeSlug(project.languages?.defaultLang || 'en', 'en');
  const rawLangs = project.languages?.enabledLangs?.length ? project.languages.enabledLangs : [defaultLang];
  const enabledLangs = Array.from(new Set(rawLangs.map((l) => safeSlug(l, defaultLang))));
  if (!enabledLangs.includes(defaultLang)) enabledLangs.unshift(defaultLang);

  const sharedNodeCounter = { count: 0 };
  const pages: ExportPage[] = [];
  const expandedMirrorByPageRouteId = new Map<string, EditorComponent[]>();
  const runtimeModules = new Set<string>();
  const backendDependentBlocks: ExportDocument['backendDependentBlocks'] = [];
  const unknownBlockTypes = new Set<string>();

  if (project.cookies?.enabled) {
    runtimeModules.add('cookie');
  }

  for (const route of routeRes.routes) {
    if (route.kind === 'cms_post') continue;
    const srcPage = routeRes.includedPages.find((p) => p.id === route.pageId);
    if (!srcPage) continue;

    const expanded = expandPageTreeForExport(project, srcPage, route.lang, { sharedNodeCounter });
    diagnostics.push(...expanded.diagnostics);

    collectNodeRuntimeRequirements(
      expanded.nodes,
      runtimeModules,
      backendDependentBlocks,
      srcPage.id,
      unknownBlockTypes
    );

    expandedMirrorByPageRouteId.set(route.id, expanded.expandedEditorBlocks);

    pages.push({
      id: srcPage.id,
      name: srcPage.name,
      slug: srcPage.slug,
      title: srcPage.title || project.name,
      description: srcPage.description || '',
      ogTitle: srcPage.ogTitle || srcPage.title || project.name,
      ogDescription: srcPage.ogDescription || srcPage.description || '',
      ogImage: srcPage.ogImage || '',
      canonicalUrl: srcPage.canonicalUrl || '',
      noIndex: Boolean(srcPage.noIndex),
      noFollow: Boolean(srcPage.noFollow),
      includeInSitemap: srcPage.includeInSitemap !== false,
      lang: safeSlug(srcPage.lang || route.lang, route.lang),
      isHomepage: route.isHomepage,
      route,
      nodes: expanded.nodes,
      excludedGlobalRoles: expanded.excludedGlobalRoles,
    });
  }

  for (const unknownType of unknownBlockTypes) {
    diagnostics.push({
      code: 'BLOCK_UNREGISTERED_TYPE',
      severity: 'error',
      message: `Block type "${unknownType}" is not registered in the canonical BlockRegistry and has no export adapter.`,
      recommendedAction: 'Replace or remove the unrecognized block before exporting.',
    });
  }

  // Check if Navbar actually has showCart disabled and no ProductGrid exists
  const hasCartFeature = (() => {
    let found = false;
    const scan = (nodes: readonly ExportNode[]) => {
      for (const n of nodes) {
        if (n.type === 'ProductGrid' || (n.type === 'Navbar' && Boolean(n.props.showCart))) {
          found = true;
          return;
        }
        if (n.children.length) scan(n.children);
      }
    };
    for (const p of pages) scan(p.nodes);
    return found;
  })();
  if (!hasCartFeature) {
    runtimeModules.delete('cart');
  }

  // Check internal links across pages for excluded/unresolved warnings
  const excludedSlugSet = new Set(
    routeRes.excludedPages.map((p) => p.slug.replace(/^\/+|\/+$/g, '').toLowerCase())
  );
  const slugLookupByLang = new Map<string, ReturnType<typeof buildSlugToRouteLookup>>();
  for (const lang of enabledLangs) {
    slugLookupByLang.set(lang, buildSlugToRouteLookup(routeRes.routes, lang, defaultLang));
  }
  const basePath = normalizeBasePath(effectiveConfig.basePath);

  const checkNodeLinks = (nodes: readonly ExportNode[], page: ExportPage) => {
    const lookup = slugLookupByLang.get(page.route.lang) || new Map();
    const inspectUrl = (raw: unknown) => {
      if (typeof raw !== 'string' || !raw.trim()) return;
      const safe = sanitizeLinkUrl(raw);
      if (!safe || safe === '#' || safe.startsWith('#') || /^(https?:|mailto:|tel:)/i.test(safe)) return;
      const stripped = safe
        .replace(/^\.\//, '')
        .replace(/^\/+/, '')
        .replace(/\/index\.html$/i, '')
        .replace(/\.html$/i, '')
        .split(/[?#]/)[0]
        .replace(/\/+$/, '')
        .toLowerCase();
      if (!stripped || stripped.startsWith('blog-') || stripped.startsWith('blog/') || stripped.startsWith('assets/')) return;
      if (lookup.has(stripped) || lookup.has(stripped.replace(/\//g, '-'))) return;
      if (excludedSlugSet.has(stripped) || excludedSlugSet.has(stripped.replace(/\//g, '-'))) {
        diagnostics.push({
          code: 'LINK_TARGET_EXCLUDED_PAGE',
          severity: 'warning',
          message: `Link "${raw}" on page "${page.name}" targets excluded page "/${stripped}".`,
          affectedPageId: page.id,
          affectedPageName: page.name,
          recommendedAction: 'Include the target page in the export or update the link destination.',
        });
      }
    };

    for (const n of nodes) {
      const scanProps = (val: unknown) => {
        if (typeof val === 'string') return;
        if (Array.isArray(val)) {
          for (const item of val) scanProps(item);
        } else if (val && typeof val === 'object') {
          const obj = val as Record<string, unknown>;
          for (const [k, v] of Object.entries(obj)) {
            if ((k === 'url' || k === 'buttonUrl' || k === 'secondaryUrl' || k === 'ctaUrl' || k === 'primaryUrl' || k === 'linkUrl' || k === 'policyUrl') && typeof v === 'string') {
              inspectUrl(v);
            } else if (typeof v === 'object') {
              scanProps(v);
            }
          }
        }
      };
      scanProps(n.props);
      if (n.children.length) checkNodeLinks(n.children, page);
    }
  };
  for (const page of pages) {
    checkNodeLinks(page.nodes, page);
  }

  // Public-only allowlisted projection (explicitly excludes team, payment keys, workflows, deletedPages, publishedSnapshot)
  const publicProducts = (project.products || [])
    .filter((pr) => pr.active)
    .map((pr) => ({
      id: pr.id,
      title: pr.title,
      slug: pr.slug,
      description: pr.description,
      price: Number(pr.price) || 0,
      compareAtPrice: pr.compareAtPrice,
      currency: pr.currency || '$',
      category: pr.category || 'General',
      image: pr.image || '',
      variants: (pr.variants || []).map((v) => ({
        id: v.id,
        name: v.name,
        priceDelta: v.priceDelta,
        stock: v.stock,
      })),
      isDigital: Boolean(pr.isDigital),
    }));

  const publicCmsItems = effectiveConfig.includeCmsPages
    ? (project.cmsItems || [])
        .filter((item) => item.published)
        .map((item) => ({
          id: item.id,
          collectionId: item.collectionId,
          slug: item.slug,
          title: item.title,
          excerpt: item.excerpt,
          content: item.content,
          coverImage: item.coverImage,
          category: item.category,
          tags: [...(item.tags || [])],
          author: item.author,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
        }))
    : [];

  const uniformGlobalsCanShareLayout = areGlobalAssignmentsUniform(
    project.globals?.globalAssignments || [],
    routeRes.includedPages.map((p) => p.id)
  );

  const document: ExportDocument = {
    projectId: project.id,
    projectName: effectiveConfig.projectName.trim() || project.name,
    subdomain: project.subdomain,
    sourceKind: snapshot.sourceKind,
    revisionSignature: snapshot.revisionSignature,
    theme: structuredClone(project.theme),
    breakpoints: structuredClone(getProjectBreakpoints(project)),
    styleClasses: structuredClone(project.styleClasses || []),
    designTokens: structuredClone(project.designTokens || []),
    componentDefinitions: structuredClone(project.componentDefinitions || []),
    defaultLang,
    enabledLangs,
    homepagePageId: routeRes.homepageId,
    pages,
    routes: routeRes.routes,
    redirects: structuredClone(project.seo?.redirects || []),
    seo: {
      sitemapEnabled: Boolean(project.seo?.sitemapEnabled),
      robotsTxt: project.seo?.robotsTxt || 'User-agent: *\nAllow: /',
      organizationName: project.seo?.organizationName || project.name,
      organizationType: project.seo?.organizationType || 'Organization',
    },
    cookies: structuredClone(project.cookies),
    publicProducts,
    publicCmsItems,
    publicBookingServices: structuredClone(project.bookingServices || []),
    uniformGlobalsCanShareLayout,
    requiredRuntimeModules: Array.from(runtimeModules).sort(),
    expandedNodeCount: Math.min(sharedNodeCounter.count, MAX_EXPORT_EXPANDED_NODES),
    backendDependentBlocks,
    externalDependencies: [],
    missingAssets: [],
  };

  if (basePath !== '/' && effectiveConfig.target === 'staticHtml') {
    diagnostics.push({
      code: 'STATIC_SUBDIRECTORY_BASE_PATH',
      severity: 'info',
      message: `Static export uses relative navigation paths so output works cleanly under subdirectory "${basePath}".`,
    });
  }

  return {
    document,
    expandedMirrorByPageRouteId,
    diagnostics,
  };
}
