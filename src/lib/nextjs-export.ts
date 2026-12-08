import type { EditorComponent, SiteProject } from './editor-types';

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

function toJsxBlock(block: EditorComponent): string {
  const p = block.props;
  switch (block.type) {
    case 'Navbar':
      return `<header className="border-b px-6 py-4 flex items-center justify-between"><span className="font-semibold">${jsxText(p.brand || 'Brand')}</span><nav className="flex gap-5 text-sm">${(p.links || []).map((l: any) => `<a href="${jsxAttr(l.url === '/index.html' ? '/' : l.url?.replace('.html', '') || '#')}">${jsxText(l.label)}</a>`).join('')}</nav></header>`;
    case 'Hero':
      return `<section className="mx-auto max-w-6xl px-6 py-16 grid gap-10 md:grid-cols-2 items-center"><div><h1 className="text-4xl font-semibold tracking-tight">${jsxText(p.title || '')}</h1><p className="mt-4 text-neutral-600">${jsxText(p.subtitle || '')}</p>${p.buttonLabel ? `<a href="${jsxAttr(p.buttonUrl || '#')}" className="mt-6 inline-block rounded-lg px-5 py-2.5 text-sm text-white" style={{ backgroundColor: '#1b6c80' }}>${jsxText(p.buttonLabel)}</a>` : ''}</div>${p.image ? `<img src="${jsxAttr(p.image)}" alt="" className="w-full rounded-xl" />` : ''}</section>`;
    case 'Heading':
      return `<div className="mx-auto max-w-6xl px-6 py-4"><h2 className="text-2xl font-semibold">${jsxText(p.text || '')}</h2></div>`;
    case 'Text':
      return `<div className="mx-auto max-w-6xl px-6 py-3"><p className="max-w-prose text-neutral-700">${jsxText(p.text || '')}</p></div>`;
    case 'Features':
      return `<section className="mx-auto max-w-6xl px-6 py-12 grid gap-6 md:grid-cols-3">${(p.items || []).map((i: any) => `<div className="rounded-xl border p-5"><h3 className="font-medium">${jsxText(i.title)}</h3><p className="mt-2 text-sm text-neutral-600">${jsxText(i.text)}</p></div>`).join('')}</section>`;
    case 'Footer':
      return `<footer className="border-t px-6 py-8 text-sm text-neutral-500 flex justify-between"><span>${jsxText(p.text || '')}</span></footer>`;
    default:
      return `<section className="mx-auto max-w-6xl px-6 py-6" data-block="${jsxAttr(block.type)}"><!-- ${jsxText(block.type)} block --></section>`;
  }
}

export function generateNextJsProject(project: SiteProject): Record<string, string> {
  const files: Record<string, string> = {};

  files['package.json'] = JSON.stringify(
    {
      name: project.subdomain || 'canvascraft-nextjs-site',
      version: '0.1.0',
      private: true,
      scripts: {
        dev: 'next dev',
        build: 'next build',
        start: 'next start',
      },
      dependencies: {
        next: '15.3.3',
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

  files['src/app/layout.tsx'] = `import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '${jsxAttr(project.name.replace(/'/g, ''))}',
  description: 'Exported from CanvasCraft to Next.js + Tailwind CSS',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="${jsxAttr(project.languages.defaultLang || 'en')}">
      <body style={{ background: '${jsxAttr(project.theme.background)}', color: '${jsxAttr(project.theme.text)}' }}>{children}</body>
    </html>
  );
}
`;

  files['src/app/globals.css'] = `@tailwind base;\n@tailwind components;\n@tailwind utilities;\n`;

  project.pages.forEach((page) => {
    const routePath = page.slug === 'index' ? 'src/app/page.tsx' : `src/app/${page.slug}/page.tsx`;
    const body = page.blocks.map(toJsxBlock).join('\n      ');
    files[routePath] = `export default function Page() {
  return (
    <main>
      ${body}
    </main>
  );
}
`;
  });

  files['canvascraft.project.json'] = JSON.stringify(project, null, 2);
  files['README.md'] = `# ${jsxText(project.name)}\n\nGenerated with CanvasCraft Multi-Format Exporter.\n\n\`\`\`bash\nnpm install\nnpm run dev\n\`\`\`\n`;

  return files;
}
