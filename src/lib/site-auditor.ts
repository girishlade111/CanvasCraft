import type { EditorComponent, SitePage, SiteProject } from './editor-types';

export interface AuditIssue {
  id: string;
  severity: 'error' | 'warning' | 'pass';
  category: 'Accessibility' | 'SEO' | 'Links' | 'Mobile' | 'Conversion';
  pageId?: string;
  blockId?: string;
  title: string;
  detail: string;
  autoFixLabel?: string;
}

export interface AuditReport {
  score: number;
  issues: AuditIssue[];
  counts: { error: number; warning: number; pass: number };
  checkedAt: number;
}

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relLuminance([r, g, b]: [number, number, number]): number {
  const toLin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const rgbA = hexToRgb(hexA);
  const rgbB = hexToRgb(hexB);
  if (!rgbA || !rgbB) return 4.5;
  const lumA = relLuminance(rgbA);
  const lumB = relLuminance(rgbB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

function flattenBlocks(blocks: EditorComponent[]): EditorComponent[] {
  const out: EditorComponent[] = [];
  for (const b of blocks) {
    out.push(b);
    if (b.children?.length) out.push(...flattenBlocks(b.children));
  }
  return out;
}

export function runSiteAudit(project: SiteProject): AuditReport {
  const issues: AuditIssue[] = [];
  const validSlugs = new Set(project.pages.map((p) => p.slug));

  // 1. Contrast check
  const textBgContrast = contrastRatio(project.theme.text, project.theme.background);
  if (textBgContrast < 4.5) {
    issues.push({
      id: 'contrast-text-bg',
      severity: 'error',
      category: 'Accessibility',
      title: `Low text contrast (${textBgContrast}:1)`,
      detail: 'Body text vs background needs at least 4.5:1 for WCAG AA readability.',
      autoFixLabel: 'Fix text contrast',
    });
  } else {
    issues.push({
      id: 'contrast-text-bg-ok',
      severity: 'pass',
      category: 'Accessibility',
      title: `Text contrast passes WCAG AA (${textBgContrast}:1)`,
      detail: 'Primary text and background colors meet readability guidelines.',
    });
  }

  const btnContrast = contrastRatio('#ffffff', project.theme.primary);
  if (btnContrast < 3.0) {
    issues.push({
      id: 'contrast-primary',
      severity: 'warning',
      category: 'Accessibility',
      title: `Primary button contrast is ${btnContrast}:1`,
      detail: 'White text on primary brand color is hard to read. Darken primary color.',
      autoFixLabel: 'Darken primary color',
    });
  }

  // 2. Per-page SEO, links, images, forms
  project.pages.forEach((page: SitePage) => {
    const allBlocks = flattenBlocks(page.blocks);

    if (!page.title.trim() || page.title.length < 10) {
      issues.push({
        id: `seo-title-${page.id}`,
        severity: 'warning',
        category: 'SEO',
        pageId: page.id,
        title: `Short or missing title on "${page.name}"`,
        detail: 'Search engines prefer descriptive titles (15 to 60 chars).',
        autoFixLabel: 'Generate SEO title',
      });
    }

    if (!page.description.trim()) {
      issues.push({
        id: `seo-desc-${page.id}`,
        severity: 'warning',
        category: 'SEO',
        pageId: page.id,
        title: `Missing meta description on "${page.name}"`,
        detail: 'Add a summary description so search previews look complete.',
        autoFixLabel: 'Fill meta description',
      });
    }

    const hasHeroOrH1 = allBlocks.some(
      (b) => b.type === 'Hero' || (b.type === 'Heading' && b.props.level === 'h1')
    );
    if (!hasHeroOrH1) {
      issues.push({
        id: `seo-h1-${page.id}`,
        severity: 'warning',
        category: 'SEO',
        pageId: page.id,
        title: `No primary H1 heading on "${page.name}"`,
        detail: 'Every page should have one clear H1 or Hero headline.',
      });
    }

    allBlocks.forEach((block) => {
      if (block.type === 'Image' && !String(block.props.alt || '').trim()) {
        issues.push({
          id: `img-alt-${block.id}`,
          severity: 'error',
          category: 'Accessibility',
          pageId: page.id,
          blockId: block.id,
          title: `Missing alt text on Image in "${page.name}"`,
          detail: 'Screen readers and SEO bots require descriptive image alt text.',
          autoFixLabel: 'Add default alt text',
        });
      }

      if (block.type === 'Gallery') {
        const imgs = (block.props.images || []) as { alt?: string }[];
        const missing = imgs.filter((i) => !String(i.alt || '').trim()).length;
        if (missing > 0) {
          issues.push({
            id: `gal-alt-${block.id}`,
            severity: 'warning',
            category: 'Accessibility',
            pageId: page.id,
            blockId: block.id,
            title: `${missing} gallery image(s) missing alt text`,
            detail: 'Add alt descriptions for gallery photos.',
            autoFixLabel: 'Fill gallery alt text',
          });
        }
      }

      // Link validation
      const checkUrl = (url: string, label: string) => {
        const clean = String(url || '').trim();
        if (!clean || clean === '#') {
          issues.push({
            id: `link-empty-${block.id}-${label}`,
            severity: 'warning',
            category: 'Links',
            pageId: page.id,
            blockId: block.id,
            title: `Unlinked "${label}" on "${page.name}"`,
            detail: 'Link points to "#" or is empty. Connect a page or external URL.',
          });
          return;
        }
        if (clean.startsWith('/') && !clean.startsWith('//')) {
          const slug = clean.replace(/^\//, '').replace(/\.html$/, '').split('#')[0] || 'index';
          if (!validSlugs.has(slug)) {
            issues.push({
              id: `link-broken-${block.id}-${slug}`,
              severity: 'error',
              category: 'Links',
              pageId: page.id,
              blockId: block.id,
              title: `Broken internal link "${clean}" on "${page.name}"`,
              detail: `No page with slug "${slug}" exists in this project.`,
              autoFixLabel: 'Create missing page',
            });
          }
        }
      };

      if (block.type === 'Button') checkUrl(String(block.props.url || ''), String(block.props.label || 'Button'));
      if (block.type === 'Hero' && block.props.buttonLabel) {
        checkUrl(String(block.props.buttonUrl || ''), String(block.props.buttonLabel || ''));
      }
      if (block.type === 'Navbar') {
        ((block.props.links || []) as { label: string; url: string }[]).forEach((l) => checkUrl(l.url, l.label));
      }

      if (block.type === 'Video' && !String(block.props.url || '').trim()) {
        issues.push({
          id: `video-empty-${block.id}`,
          severity: 'warning',
          category: 'Conversion',
          pageId: page.id,
          blockId: block.id,
          title: `Empty Video URL on "${page.name}"`,
          detail: 'Add a YouTube or Vimeo link before publishing.',
        });
      }

      if (block.type === 'Container' || block.type === 'Grid' || block.type === 'Columns') {
        if (!block.children?.length) {
          issues.push({
            id: `empty-container-${block.id}`,
            severity: 'warning',
            category: 'Mobile',
            pageId: page.id,
            blockId: block.id,
            title: `Empty ${block.type} layout block on "${page.name}"`,
            detail: 'Drag blocks inside this layout container or remove it.',
          });
        }
      }
    });
  });

  // 3. Global & Conversion checks
  if (!project.cookies.enabled) {
    issues.push({
      id: 'gdpr-cookie',
      severity: 'warning',
      category: 'Conversion',
      title: 'Cookie consent banner is disabled',
      detail: 'Enable GDPR cookie banner in Site settings for EU/global compliance.',
      autoFixLabel: 'Enable cookie banner',
    });
  } else {
    issues.push({
      id: 'gdpr-cookie-ok',
      severity: 'pass',
      category: 'Conversion',
      title: 'Cookie consent and privacy notice active',
      detail: 'Live visitors will see the configurable cookie banner.',
    });
  }

  if (project.seo.sitemapEnabled) {
    issues.push({
      id: 'seo-sitemap-ok',
      severity: 'pass',
      category: 'SEO',
      title: 'sitemap.xml and robots.txt ready',
      detail: 'Search engine index files are generated automatically.',
    });
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const passCount = issues.filter((i) => i.severity === 'pass').length;
  const rawScore = 100 - errorCount * 14 - warningCount * 5;
  const score = Math.max(12, Math.min(100, rawScore));

  return {
    score,
    issues,
    counts: { error: errorCount, warning: warningCount, pass: passCount },
    checkedAt: Date.now(),
  };
}

export function applyAuditFix(project: SiteProject, issueId: string): SiteProject {
  const next = structuredClone(project);

  if (issueId === 'contrast-text-bg') {
    const bgLum = hexToRgb(next.theme.background);
    const isDark = bgLum ? relLuminance(bgLum) < 0.3 : false;
    next.theme.text = isDark ? '#f8fafc' : '#131416';
    return next;
  }

  if (issueId === 'contrast-primary') {
    next.theme.primary = '#155e75';
    return next;
  }

  if (issueId === 'gdpr-cookie') {
    next.cookies.enabled = true;
    return next;
  }

  if (issueId.startsWith('seo-title-')) {
    const pageId = issueId.replace('seo-title-', '');
    const page = next.pages.find((p) => p.id === pageId);
    if (page) page.title = `${page.name} | ${next.name}`;
    return next;
  }

  if (issueId.startsWith('seo-desc-')) {
    const pageId = issueId.replace('seo-desc-', '');
    const page = next.pages.find((p) => p.id === pageId);
    if (page) page.description = `${page.name} page on ${next.name}. Built with CanvasCraft.`;
    return next;
  }

  if (issueId.startsWith('img-alt-')) {
    const blockId = issueId.replace('img-alt-', '');
    const patchBlocks = (blocks: EditorComponent[]) => {
      for (const b of blocks) {
        if (b.id === blockId) b.props.alt = b.props.caption || `${next.name} image`;
        if (b.children) patchBlocks(b.children);
      }
    };
    next.pages.forEach((p) => patchBlocks(p.blocks));
    return next;
  }

  if (issueId.startsWith('gal-alt-')) {
    const blockId = issueId.replace('gal-alt-', '');
    const patchBlocks = (blocks: EditorComponent[]) => {
      for (const b of blocks) {
        if (b.id === blockId && Array.isArray(b.props.images)) {
          b.props.images = b.props.images.map((img: any, idx: number) => ({
            ...img,
            alt: img.alt?.trim() ? img.alt : `${next.name} gallery item ${idx + 1}`,
          }));
        }
        if (b.children) patchBlocks(b.children);
      }
    };
    next.pages.forEach((p) => patchBlocks(p.blocks));
    return next;
  }

  if (issueId.startsWith('link-broken-')) {
    const slug = issueId.split('-').slice(3).join('-');
    if (slug && !next.pages.some((p) => p.slug === slug)) {
      const title = slug.charAt(0).toUpperCase() + slug.slice(1).replace(/-/g, ' ');
      next.pages.push({
        id: `page-${slug}-${Date.now().toString(36)}`,
        name: title,
        slug,
        title: `${title} | ${next.name}`,
        description: `${title} page on ${next.name}.`,
        blocks: [
          ...(next.globals.headerBlock ? [structuredClone(next.globals.headerBlock)] : []),
          {
            id: `h-${Date.now().toString(36)}`,
            type: 'Heading',
            props: { text: title, level: 'h1', align: 'left' },
            styles: { padding: '48px 24px 16px', background: 'transparent' },
          },
          {
            id: `t-${Date.now().toString(36)}`,
            type: 'Text',
            props: { text: `Add content for ${title} here.`, align: 'left' },
            styles: { padding: '16px 24px 48px', background: 'transparent' },
          },
          ...(next.globals.footerBlock ? [structuredClone(next.globals.footerBlock)] : []),
        ],
      });
    }
    return next;
  }

  return next;
}
