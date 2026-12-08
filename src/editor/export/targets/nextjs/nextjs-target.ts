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
import {
  jsxText,
  renderNextJsExportNode,
  type NextJsRenderContext,
} from '../../adapters/nextjs/nextjs-block-exporters';
import type { PackagedAssetsResult } from '../../assets/asset-packager';
import type {
  ExportConfig,
  ExportDocument,
  ExportFileEntry,
} from '../../core/export-types';
import {
  buildSlugToRouteLookup,
  normalizeBasePath,
  rewriteExportUrl,
} from '../../normalization/route-resolution';
import { compileExportStylesheet } from '../../styles/export-stylesheet';
import {
  getNextJsClientComponentModules,
  getNextJsSharedIconModule,
} from './nextjs-runtime-components';

const RTL_LANGS = new Set(['ar', 'he', 'fa', 'ur', 'ps', 'sd']);

function buildClientImportLines(
  usedClientComponents: ReadonlySet<string>,
  hasNextLink: boolean,
  hasSiteIcon: boolean
): string[] {
  const lines: string[] = [];
  if (hasNextLink) lines.push(`import Link from 'next/link';`);
  if (hasSiteIcon) lines.push(`import { SiteIcon } from '@/components/ui/SiteIcon';`);

  const clientImportMap: Array<[string, string, string]> = [
    ['NavbarBlock', 'NavbarBlock', '@/components/interactions/NavbarBlock'],
    ['TabsBlock', 'TabsBlock', '@/components/interactions/TabsBlock'],
    ['CarouselBlock', 'CarouselBlock', '@/components/interactions/CarouselBlock'],
    ['CountdownBlock', 'CountdownBlock', '@/components/interactions/CountdownBlock'],
    ['DisclosureBlock', 'DisclosureBlock', '@/components/interactions/DisclosureBlock'],
    ['TooltipBlock', 'TooltipBlock', '@/components/interactions/TooltipBlock'],
    ['LightboxBlock', 'LightboxBlock', '@/components/interactions/LightboxBlock'],
    ['BeforeAfterBlock', 'BeforeAfterBlock', '@/components/interactions/BeforeAfterBlock'],
    ['ToggleSwitchBlock', 'ToggleSwitchBlock', '@/components/interactions/ToggleSwitchBlock'],
    ['DismissibleBannerBlock', 'DismissibleBannerBlock', '@/components/interactions/DismissibleBannerBlock'],
    ['StepperBlock', 'StepperBlock', '@/components/interactions/StepperBlock'],
    ['DropdownMenuBlock', 'DropdownMenuBlock', '@/components/interactions/DropdownMenuBlock'],
    ['MegaMenuBlock', 'MegaMenuBlock', '@/components/interactions/MegaMenuBlock'],
    ['PaginationBlock', 'PaginationBlock', '@/components/interactions/PaginationBlock'],
    ['CodeBlockClient', 'CodeBlockClient', '@/components/interactions/CodeBlockClient'],
    ['BackToTopBlock', 'BackToTopBlock', '@/components/interactions/BackToTopBlock'],
    ['SocialShareBlock', 'SocialShareBlock', '@/components/interactions/SocialShareBlock'],
    ['SearchBarBlock', 'SearchBarBlock', '@/components/interactions/SearchBarBlock'],
    ['ProductGridBlock', 'ProductGridBlock', '@/components/interactions/ProductGridBlock'],
    ['BlogFeedBlock', 'BlogFeedBlock', '@/components/interactions/BlogFeedBlock'],
  ];

  for (const [key, sym, modPath] of clientImportMap) {
    if (usedClientComponents.has(key)) {
      lines.push(`import { ${sym} } from '${modPath}';`);
    }
  }
  if (usedClientComponents.has('FormControls')) {
    lines.push(
      `import { CustomSelectField, ExportFormWrapper, RangeFieldControl } from '@/components/interactions/FormControls';`
    );
  }
  return lines;
}

export function generateNextJsTargetFiles(
  doc: ExportDocument,
  projectForCss: SiteProject,
  mirrorBlocksByRouteId: Map<string, EditorComponent[]>,
  packagedAssets: PackagedAssetsResult,
  config: ExportConfig
): {
  files: Map<string, ExportFileEntry>;
  cssBytes: number;
  jsBytes: number;
  rawUnoptimizedTextBytes: number;
} {
  const files = new Map<string, ExportFileEntry>();
  let rawUnoptimizedTextBytes = 0;

  const putText = (path: string, content: string, mimeType = 'text/plain;charset=utf-8') => {
    rawUnoptimizedTextBytes += content.length;
    const sizeBytes = new TextEncoder().encode(content).byteLength;
    files.set(path, { path, kind: 'text', mimeType, textContent: content, sizeBytes });
  };

  // 1. Package public binary assets
  for (const asset of packagedAssets.assets) {
    files.set(asset.outputPath, {
      path: asset.outputPath,
      kind: 'binary',
      mimeType: asset.mimeType,
      binaryContent: asset.bytes,
      sizeBytes: asset.sizeBytes,
    });
  }

  // 2. Package config files
  const pkgName = safeSlug(doc.subdomain || doc.projectName || 'canvascraft-nextjs-site', 'canvascraft-nextjs-site');
  putText(
    'package.json',
    JSON.stringify(
      {
        name: pkgName,
        version: '0.1.0',
        private: true,
        scripts: {
          dev: 'next dev',
          build: 'next build',
          start: 'next start',
          typecheck: 'tsc --noEmit',
        },
        dependencies: {
          next: '15.5.29',
          react: '^18.3.1',
          'react-dom': '^18.3.1',
        },
        devDependencies: {
          typescript: '^5',
          '@types/node': '^20',
          '@types/react': '^18',
          '@types/react-dom': '^18',
          tailwindcss: '^3.4.1',
          postcss: '^8',
          autoprefixer: '^10',
        },
      },
      null,
      2
    ),
    'application/json;charset=utf-8'
  );

  putText(
    'tsconfig.json',
    JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2017',
          lib: ['dom', 'dom.iterable', 'esnext'],
          allowJs: true,
          skipLibCheck: true,
          strict: true,
          noEmit: true,
          esModuleInterop: true,
          module: 'esnext',
          moduleResolution: 'bundler',
          resolveJsonModule: true,
          isolatedModules: true,
          jsx: 'preserve',
          incremental: true,
          plugins: [{ name: 'next' }],
          paths: { '@/*': ['./src/*'] },
        },
        include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts'],
        exclude: ['node_modules'],
      },
      null,
      2
    ),
    'application/json;charset=utf-8'
  );

  putText(
    'next-env.d.ts',
    `/// <reference types="next" />\n/// <reference types="next/image-types/global" />\n\n// This file should not be edited.\n`,
    'text/typescript;charset=utf-8'
  );

  putText(
    'postcss.config.mjs',
    `/** @type {import('postcss-load-config').Config} */\nconst config = {\n  plugins: {\n    tailwindcss: {},\n    autoprefixer: {},\n  },\n};\n\nexport default config;\n`,
    'application/javascript;charset=utf-8'
  );

  putText(
    'tailwind.config.ts',
    `import type { Config } from 'tailwindcss';\n\nconst config: Config = {\n  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],\n  theme: { extend: {} },\n  plugins: [],\n};\n\nexport default config;\n`,
    'text/typescript;charset=utf-8'
  );

  const basePath = normalizeBasePath(config.basePath);
  const cleanBasePath = basePath === '/' ? '' : basePath.replace(/\/+$/, '');
  const validRedirects = config.includeRedirects
    ? doc.redirects
        .filter((r) => r.enabled !== false)
        .map((r) => validateRedirectRule(r, doc.redirects))
        .filter((res) => res.ok && res.normalized)
        .map((res) => res.normalized!)
    : [];

  const nextConfigLines: string[] = [
    `/** @type {import('next').NextConfig} */`,
    `const nextConfig = {`,
    `  images: { unoptimized: true },`,
  ];
  if (config.nextjsStaticOutput) {
    nextConfigLines.push(`  output: 'export',`);
    nextConfigLines.push(`  trailingSlash: true,`);
  }
  if (cleanBasePath) {
    nextConfigLines.push(`  basePath: ${JSON.stringify(cleanBasePath)},`);
  }
  if (!config.nextjsStaticOutput && validRedirects.length > 0) {
    nextConfigLines.push(`  async redirects() {`);
    nextConfigLines.push(
      `    return ${JSON.stringify(
        validRedirects.map((r) => ({
          source: r.from,
          destination: r.to,
          permanent: r.code === 301,
        })),
        null,
        6
      ).replace(/\n/g, '\n    ')};`
    );
    nextConfigLines.push(`  },`);
  }
  nextConfigLines.push(`};`);
  nextConfigLines.push(`export default nextConfig;`);
  putText('next.config.mjs', `${nextConfigLines.join('\n')}\n`, 'application/javascript;charset=utf-8');

  // 3. Global CSS
  const allMirrorBlocks = Array.from(mirrorBlocksByRouteId.values()).flat();
  const projectCss = compileExportStylesheet(
    projectForCss,
    doc,
    allMirrorBlocks,
    packagedAssets.fontAssets,
    config,
    {
      includeBaseCss: true,
      includeBoxReset: false,
    }
  );
  putText(
    'src/app/globals.css',
    `@tailwind base;\n@tailwind components;\n@tailwind utilities;\n\n${projectCss}\n`,
    'text/css;charset=utf-8'
  );

  // 4. Optional favicon.svg in public/
  let hasFavicon = false;
  if (doc.theme.logoSvg) {
    const cleanSvg = sanitizeSvg(doc.theme.logoSvg);
    if (cleanSvg) {
      hasFavicon = true;
      putText('public/favicon.svg', cleanSvg, 'image/svg+xml');
    }
  }

  // 5. Render each page route and collect client component imports across project
  const allUsedClientComponents = new Set<string>();
  let anySiteIcon = false;

  const slugLookupByLang = new Map<string, ReturnType<typeof buildSlugToRouteLookup>>();
  for (const lang of doc.enabledLangs) {
    slugLookupByLang.set(lang, buildSlugToRouteLookup(doc.routes, lang, doc.defaultLang));
  }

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

  const excludedSlugSet = new Set<string>();

  for (const page of doc.pages) {
    const route = page.route;
    const lookup = slugLookupByLang.get(route.lang) || new Map();
    const pageUsedClient = new Set<string>();
    const usedNextLink = { value: false };
    const usedSiteIcon = { value: false };

    const ctx: NextJsRenderContext = {
      doc,
      projectForCss,
      usedNextLink,
      usedSiteIcon,
      usedClientComponents: pageUsedClient,
      rewriteUrl: (rawUrl) =>
        rewriteExportUrl(rawUrl, {
          target: 'nextJs',
          currentRoute: route,
          defaultLang: doc.defaultLang,
          basePath: '/', // Next.js <Link> auto-applies basePath when configured in next.config
          routesByPageAndLang: new Map(),
          slugToRouteMap: lookup,
          excludedSlugSet,
        }),
      resolveCmsPostPath: (slug) => `/blog/${slug}/`,
    };

    const bodyJsx = page.nodes.map((n) => renderNextJsExportNode(n, ctx)).join('\n      ');
    for (const c of pageUsedClient) allUsedClientComponents.add(c);
    if (usedSiteIcon.value) anySiteIcon = true;

    const importLines = buildClientImportLines(pageUsedClient, usedNextLink.value, usedSiteIcon.value);

    const ogImg = sanitizeImageUrl(page.ogImage);
    const metaObj: Record<string, unknown> = {
      title: page.title || doc.projectName,
      description: page.description || '',
      ...(page.noIndex || page.noFollow
        ? { robots: { index: !page.noIndex, follow: !page.noFollow } }
        : {}),
      openGraph: {
        title: page.ogTitle || page.title || doc.projectName,
        description: page.ogDescription || page.description || '',
        ...(ogImg ? { images: [{ url: ogImg }] } : {}),
      },
    };
    if (page.canonicalUrl && sanitizeLinkUrl(page.canonicalUrl) !== '#') {
      metaObj.alternates = { canonical: sanitizeLinkUrl(page.canonicalUrl) };
    } else if (publicBaseUrl) {
      metaObj.alternates = { canonical: `${publicBaseUrl}${route.canonicalPath}` };
    }

    const pageCode = `import type { Metadata } from 'next';
${importLines.join('\n')}

export const metadata: Metadata = ${JSON.stringify(metaObj, null, 2)};

export default function Page() {
  return (
    <main className="cc-site-root">
      ${bodyJsx}
    </main>
  );
}
`;
    putText(route.nextjsFilePath, pageCode, 'text/typescript;charset=utf-8');
    if (route.isHomepage && route.isDefaultLang && route.nextjsFilePath !== 'src/app/page.tsx' && !files.has('src/app/page.tsx')) {
      putText('src/app/page.tsx', pageCode, 'text/typescript;charset=utf-8');
    }
  }

  // 6. CMS blog detail routes
  const primaryColor = sanitizeCssColor(doc.theme.primary, '#1b6c80');
  const surfaceColor = sanitizeCssColor(doc.theme.surface, '#ffffff');
  const mutedBorder = `${sanitizeCssColor(doc.theme.muted, '#5d5f60')}44`;
  const radiusPx = Number.isFinite(Number(doc.theme.radius)) ? Math.max(0, Math.min(200, Number(doc.theme.radius))) : 8;

  for (const post of doc.publicCmsItems) {
    const cmsRoute = doc.routes.find((r) => r.kind === 'cms_post' && r.cmsItemId === post.id);
    if (!cmsRoute) continue;
    const cover = sanitizeImageUrl(post.coverImage);
    const cleanContent = sanitizeHtml(post.content);
    const postCode = `import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = ${JSON.stringify(
      {
        title: `${post.title} | ${doc.projectName}`,
        description: post.excerpt || '',
        openGraph: {
          title: post.title,
          description: post.excerpt || '',
          ...(cover ? { images: [{ url: cover }] } : {}),
        },
      },
      null,
      2
    )};

export default function BlogPostPage() {
  return (
    <main className="cc-site-root" style={{ maxWidth: 760, margin: '0 auto', padding: '48px 24px' }}>
      <p style={{ margin: '0 0 18px' }}>
        <Link href="/" style={{ fontSize: 13, color: ${JSON.stringify(primaryColor)}, textDecoration: 'none' }}>
          &lt;- Back to ${jsxText(doc.projectName)}
        </Link>
      </p>
      <article>
        <div style={{ fontSize: 12, fontWeight: 600, color: ${JSON.stringify(primaryColor)}, textTransform: 'uppercase' }}>
          ${jsxText(post.category)}
        </div>
        <h1 style={{ fontSize: 36, lineHeight: 1.15, margin: '8px 0 12px' }}>
          ${jsxText(post.title)}
        </h1>
        <p style={{ fontSize: 13, opacity: 0.7, margin: '0 0 24px' }}>
          By ${jsxText(post.author)}
        </p>
        ${cover ? `<img src=${JSON.stringify(cover)} alt=${JSON.stringify(post.title)} style={{ width: '100%', borderRadius: ${radiusPx}, marginBottom: 24, display: 'block' }} />` : ''}
        <div style={{ fontSize: 16, lineHeight: 1.7 }} dangerouslySetInnerHTML={{ __html: ${JSON.stringify(cleanContent)} }} />
      </article>
    </main>
  );
}
`;
    putText(cmsRoute.nextjsFilePath, postCode, 'text/typescript;charset=utf-8');
  }

  // 7. Emit Client Component & Icon modules actually used
  const hasCart = doc.requiredRuntimeModules.includes('cart');
  const hasCookieBanner = Boolean(doc.cookies?.enabled);
  const searchIndex = [
    ...doc.pages
      .filter((p) => p.route.isDefaultLang)
      .map((p) => ({ kind: 'page' as const, title: p.name, subtitle: p.description, href: p.route.canonicalPath })),
    ...doc.publicCmsItems.map((c) => ({
      kind: 'post' as const,
      title: c.title,
      subtitle: c.category,
      href: `/blog/${safeSlug(c.slug, 'post')}/`,
    })),
    ...doc.publicProducts.map((pr) => ({
      kind: 'product' as const,
      title: pr.title,
      subtitle: `${pr.currency}${pr.price}`,
    })),
  ];

  // Ensure SiteIcon is emitted if any Client Component uses it
  const clientUsesIcon =
    allUsedClientComponents.has('NavbarBlock') ||
    allUsedClientComponents.has('DisclosureBlock') ||
    allUsedClientComponents.has('LightboxBlock') ||
    allUsedClientComponents.has('DismissibleBannerBlock') ||
    allUsedClientComponents.has('DropdownMenuBlock') ||
    allUsedClientComponents.has('MegaMenuBlock') ||
    allUsedClientComponents.has('BackToTopBlock') ||
    allUsedClientComponents.has('SocialShareBlock') ||
    allUsedClientComponents.has('FormControls');

  if (anySiteIcon || clientUsesIcon) {
    const iconMod = getNextJsSharedIconModule();
    putText(iconMod.path, iconMod.content, 'text/typescript;charset=utf-8');
  }

  const clientModules = getNextJsClientComponentModules(allUsedClientComponents, {
    hasCart,
    hasCookieBanner,
    cookieConfig: doc.cookies,
    primaryColor,
    surfaceColor,
    mutedBorder,
    radiusPx,
    searchIndexJson: safeJsonForHtmlScript(searchIndex),
  });
  let clientJsBytes = 0;
  for (const mod of clientModules) {
    putText(mod.path, mod.content, 'text/typescript;charset=utf-8');
    clientJsBytes += new TextEncoder().encode(mod.content).byteLength;
  }

  // 8. Root Layout (Server Component)
  const bgColor = sanitizeCssColor(doc.theme.background, '#f9fbfc');
  const textColor = sanitizeCssColor(doc.theme.text, '#131416');
  const packagedFontFamilies = new Set(packagedAssets.fontAssets.map((f) => f.fontFamily).filter(Boolean));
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

  const layoutImports: string[] = [
    `import type { Metadata } from 'next';`,
    `import './globals.css';`,
  ];
  if (hasCart) layoutImports.push(`import { CartProvider } from '@/components/interactions/CartContext';`);
  if (hasCookieBanner) layoutImports.push(`import { CookieBanner } from '@/components/interactions/CookieBanner';`);

  const wrappedChildren = hasCart
    ? `<CartProvider>{children}${hasCookieBanner ? '<CookieBanner />' : ''}</CartProvider>`
    : hasCookieBanner
      ? `{children}<CookieBanner />`
      : `{children}`;

  const rootDir = RTL_LANGS.has(doc.defaultLang) ? ` dir="rtl"` : '';
  const layoutCode = `${layoutImports.join('\n')}

export const metadata: Metadata = {
  title: ${JSON.stringify(doc.projectName)},
  description: ${JSON.stringify(doc.pages.find((p) => p.isHomepage)?.description || 'Generated with CanvasCraft')},
  ${hasFavicon ? `icons: { icon: '/favicon.svg' },` : ''}
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang=${JSON.stringify(doc.defaultLang)}${rootDir}>
      ${googleFontHref ? `<head><link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="stylesheet" href=${JSON.stringify(googleFontHref)} /></head>` : ''}
      <body style={{ background: ${JSON.stringify(bgColor)}, color: ${JSON.stringify(textColor)}, fontFamily: ${JSON.stringify(`'${bodyFont}', system-ui, sans-serif`)} }}>
        ${wrappedChildren}
      </body>
    </html>
  );
}
`;
  putText('src/app/layout.tsx', layoutCode, 'text/typescript;charset=utf-8');

  // 9. Public SEO files
  if (config.includeSeoFiles && doc.seo.sitemapEnabled) {
    if (publicBaseUrl) {
      const sitemapUrls = doc.routes
        .filter((r) => r.includeInSitemap && !r.noIndex)
        .map((r) => `  <url><loc>${publicBaseUrl}${r.canonicalPath}</loc></url>`)
        .join('\n');
      putText(
        'public/sitemap.xml',
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapUrls}\n</urlset>`,
        'application/xml;charset=utf-8'
      );
    }
    const robotsBody = publicBaseUrl
      ? `${doc.seo.robotsTxt.trim()}\nSitemap: ${publicBaseUrl}/sitemap.xml\n`
      : `${doc.seo.robotsTxt.trim()}\n`;
    putText('public/robots.txt', robotsBody, 'text/plain;charset=utf-8');
  }

  return {
    files,
    cssBytes: files.get('src/app/globals.css')?.sizeBytes ?? 0,
    jsBytes: clientJsBytes,
    rawUnoptimizedTextBytes,
  };
}
