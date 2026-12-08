import type { EditorComponent, SiteProject } from './editor-types';
import {
  safeSlug,
  sanitizeCssColor,
  sanitizeImageUrl,
  sanitizeLinkUrl,
} from './sanitize';
import { validateStylePropertyValue } from '@/editor/styles/validation/style-validator';
import { generateProjectStylesheet } from '@/editor/styles/css-generation/css-generator';
import {
  expandBlockTreeForExport,
  getEffectivePageBlocks,
  resolveComponentInstance,
} from '@/editor/components/component-resolver';

/**
 * Escape user content before it is interpolated into generated JSX.
 * JSX text needs & < > and brace escaping; attributes also need quotes.
 */
function jsxText(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\{/g, '&#123;')
    .replace(/\}/g, '&#125;');
}

function jsxAttr(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\{/g, '&#123;')
    .replace(/\}/g, '&#125;');
}

function safeInternalOrExternalHref(raw: unknown): string {
  const safe = sanitizeLinkUrl(raw);
  if (safe === '/index.html') return '/';
  if (safe.startsWith('/') && safe.endsWith('.html')) {
    return `/${safeSlug(safe.slice(1, -5), 'page')}`;
  }
  return safe;
}

const NEXTJS_STYLE_KEYS = [
  'width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight', 'aspectRatio',
  'padding', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'margin', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft',
  'backgroundColor', 'color', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing',
  'textAlign', 'borderRadius', 'borderWidth', 'borderStyle', 'borderColor',
  'boxShadow', 'opacity', 'display', 'flexDirection', 'justifyContent', 'alignItems', 'gap',
] as const;

function inlineDimAttr(block: EditorComponent): string {
  const s = (block.styles || {}) as Record<string, unknown>;
  const entries: Record<string, string> = {};
  for (const key of NEXTJS_STYLE_KEYS) {
    const val = s[key];
    if (val === undefined || val === null || val === '') continue;
    const check = validateStylePropertyValue(key, val);
    if (check.ok && check.value) entries[key] = check.value;
  }
  return Object.keys(entries).length > 0 ? ` style={${JSON.stringify(entries)}}` : '';
}

function toJsxBlock(block: EditorComponent, project?: SiteProject): string {
  const p = block.props as Record<string, unknown>;
  const dim = inlineDimAttr(block);
  switch (block.type) {
    case 'ComponentInstance': {
      if (!project) return '';
      const res = resolveComponentInstance(project, block);
      return res.blocks.map((child) => toJsxBlock(child, project)).join('\n      ');
    }
    case 'Section': {
      const children = (block.children || []).map((c) => toJsxBlock(c, project)).join('\n        ');
      return `<section${dim} className="mx-auto max-w-6xl px-6 py-12">\n        ${children}\n      </section>`;
    }
    case 'MainContent': {
      const children = (block.children || []).map((c) => toJsxBlock(c, project)).join('\n        ');
      return `<main id="main-content"${dim} className="mx-auto max-w-6xl px-6">\n        ${children}\n      </main>`;
    }
    case 'Navbar':
      return `<header${dim} className="border-b px-6 py-4 flex items-center justify-between"><span className="font-semibold">${jsxText(p.brand || 'Brand')}</span><nav className="flex gap-5 text-sm">${((p.links || []) as { label?: string; url?: string }[]).map((l) => `<a href="${jsxAttr(safeInternalOrExternalHref(l.url))}">${jsxText(l.label)}</a>`).join('')}</nav></header>`;
    case 'Hero': {
      const heroImg = sanitizeImageUrl(p.image);
      return `<section${dim} className="mx-auto max-w-6xl px-6 py-16 grid gap-10 md:grid-cols-2 items-center"><div><h1 className="text-4xl font-semibold tracking-tight">${jsxText(p.title || '')}</h1><p className="mt-4 text-neutral-600">${jsxText(p.subtitle || '')}</p>${p.buttonLabel ? `<a href="${jsxAttr(safeInternalOrExternalHref(p.buttonUrl || '#'))}" className="mt-6 inline-block rounded-lg px-5 py-2.5 text-sm text-white" style={{ backgroundColor: '#1b6c80' }}>${jsxText(p.buttonLabel)}</a>` : ''}</div>${heroImg ? `<img src="${jsxAttr(heroImg)}" alt="" className="w-full rounded-xl" />` : ''}</section>`;
    }
    case 'Heading':
      return `<div${dim} className="mx-auto max-w-6xl px-6 py-4"><h2 className="text-2xl font-semibold">${jsxText(p.text || '')}</h2></div>`;
    case 'Text':
      return `<div${dim} className="mx-auto max-w-6xl px-6 py-3"><p className="max-w-prose text-neutral-700">${jsxText(p.text || '')}</p></div>`;
    case 'Features':
      return `<section${dim} className="mx-auto max-w-6xl px-6 py-12 grid gap-6 md:grid-cols-3">${((p.items || []) as { title?: string; text?: string }[]).map((i) => `<div className="rounded-xl border p-5"><h3 className="font-medium">${jsxText(i.title)}</h3><p className="mt-2 text-sm text-neutral-600">${jsxText(i.text)}</p></div>`).join('')}</section>`;
    case 'Footer':
      return `<footer${dim} className="border-t px-6 py-8 text-sm text-neutral-500 flex justify-between"><span>${jsxText(p.text || '')}</span></footer>`;
    default:
      return `<section className="mx-auto max-w-6xl px-6 py-6" data-block="${jsxAttr(block.type)}">{/* ${jsxText(String(block.type).replace(/\*\//g, ''))} block */}</section>`;
  }
}

export function generateNextJsProject(project: SiteProject): Record<string, string> {
  const files: Record<string, string> = {};
  const pkgName = safeSlug(project.subdomain || 'canvascraft-nextjs-site', 'canvascraft-nextjs-site');

  files['package.json'] = JSON.stringify(
    {
      name: pkgName,
      version: '0.1.0',
      private: true,
      scripts: {
        dev: 'next dev',
        build: 'next build',
        start: 'next start',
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
        tailwindcss: '^3.4.1',
        postcss: '^8',
        autoprefixer: '^10',
      },
    },
    null,
    2
  );

  const bgColor = sanitizeCssColor(project.theme.background, '#f9fbfc');
  const textColor = sanitizeCssColor(project.theme.text, '#131416');
  const defaultLang = safeSlug(project.languages.defaultLang || 'en', 'en');

  files['src/app/layout.tsx'] = `import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: ${JSON.stringify(String(project.name || 'CanvasCraft Site'))},
  description: 'Exported from CanvasCraft to Next.js + Tailwind CSS',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang=${JSON.stringify(defaultLang)}>
      <body style={{ background: ${JSON.stringify(bgColor)}, color: ${JSON.stringify(textColor)} }}>{children}</body>
    </html>
  );
}
`;

  const allEffectiveBlocks = project.pages.flatMap((p) =>
    expandBlockTreeForExport(project, getEffectivePageBlocks(project, p, 'A'))
  );
  const projectCss = generateProjectStylesheet(project, allEffectiveBlocks, {
    scopeSelector: '.cc-site-root',
    includeForcedStates: false,
  });
  files['src/app/globals.css'] = `@tailwind base;\n@tailwind components;\n@tailwind utilities;\n${projectCss ? `\n${projectCss}\n` : ''}`;

  const homepageId =
    project.pages.find((p) => p.id === project.homepagePageId)?.id ||
    project.pages.find((p) => p.isHomepage)?.id ||
    project.pages.find((p) => p.slug === 'index')?.id ||
    project.pages[0]?.id;

  const exportablePages = project.pages.filter(
    (page) => page.id === homepageId || (!page.excludeFromExport && page.status !== 'excluded')
  );
  const orderedPages = [
    ...exportablePages.filter((p) => p.id === homepageId),
    ...exportablePages.filter((p) => p.id !== homepageId),
  ];

  const usedRoutes = new Set<string>();
  orderedPages.forEach((page) => {
    const cleanSlug = safeSlug(page.slug, 'page');
    const isHome = page.id === homepageId;
    let routePath = isHome || cleanSlug === 'index' ? 'src/app/page.tsx' : `src/app/${cleanSlug}/page.tsx`;
    let suffix = 2;
    while (usedRoutes.has(routePath)) {
      routePath = `src/app/${cleanSlug}-${suffix}/page.tsx`;
      suffix += 1;
    }
    usedRoutes.add(routePath);
    const effective = getEffectivePageBlocks(project, page, 'A');
    const body = effective.map((b) => toJsxBlock(b, project)).join('\n      ');
    files[routePath] = `export default function Page() {
  return (
    <main className="cc-site-root">
      ${body}
    </main>
  );
}
`;
  });

  files['canvascraft.project.json'] = JSON.stringify(project, null, 2);
  const safeReadmeTitle = String(project.name || 'CanvasCraft Site').replace(/[\r\n]/g, ' ');
  files['README.md'] = `# ${safeReadmeTitle}\n\nGenerated with CanvasCraft Multi-Format Exporter.\n\n\`\`\`bash\nnpm install\nnpm run dev\n\`\`\`\n`;

  return files;
}
