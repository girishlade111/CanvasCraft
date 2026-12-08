import type { EditorComponent, SitePage, SiteProject, SiteTheme } from './editor-types';
import { defaultTheme, makeBlock, slugify, themePresets, uid } from './editor-data';
import { sanitizeCssColor, sanitizeSvg } from './sanitize';

export interface AiCopilotResult {
  reply: string;
  project: SiteProject;
  summaryActions: string[];
}

export function generateBrandKit(businessName: string, industry: string): {
  theme: Partial<SiteTheme>;
  logoSvg: string;
  tagline: string;
} {
  const lower = industry.toLowerCase();
  let preset = themePresets[0];
  if (lower.includes('tech') || lower.includes('saas') || lower.includes('ai')) preset = themePresets[3];
  else if (lower.includes('dark') || lower.includes('agency') || lower.includes('studio')) preset = themePresets[1];
  else if (lower.includes('food') || lower.includes('cafe') || lower.includes('craft')) preset = themePresets[2];
  else if (lower.includes('fashion') || lower.includes('arch')) preset = themePresets[4];

  const initial = (businessName.trim()[0] || 'C').replace(/[^A-Za-z0-9]/g, 'C').toUpperCase();
  const primary = sanitizeCssColor(preset.theme.primary || '#1b6c80', '#1b6c80');
  const rawLogoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="32" height="32" fill="none"><rect width="40" height="40" rx="10" fill="${primary}"/><text x="20" y="26" text-anchor="middle" font-family="system-ui,sans-serif" font-size="18" font-weight="600" fill="#ffffff">${initial}</text></svg>`;
  const logoSvg = sanitizeSvg(rawLogoSvg) || rawLogoSvg;

  return {
    theme: { ...preset.theme, logoSvg },
    logoSvg,
    tagline: `${businessName} | Crafted for modern ${industry || 'teams'}`,
  };
}

export function generateSvgVisualDataUrl(title: string, primaryColor: string): string {
  const safe = title.replace(/[<>&"']/g, '').slice(0, 28);
  const safeColor = sanitizeCssColor(primaryColor, '#1b6c80');
  const rawSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${safeColor}" stop-opacity="0.18"/><stop offset="100%" stop-color="${safeColor}" stop-opacity="0.04"/></linearGradient></defs><rect width="800" height="520" rx="20" fill="#f8fafc"/><rect width="800" height="520" rx="20" fill="url(#g)"/><circle cx="620" cy="140" r="110" fill="${safeColor}" fill-opacity="0.16"/><rect x="64" y="130" width="380" height="240" rx="14" fill="#ffffff" stroke="${safeColor}" stroke-opacity="0.25" stroke-width="2"/><rect x="92" y="168" width="140" height="14" rx="7" fill="${safeColor}"/><rect x="92" y="198" width="290" height="10" rx="5" fill="#cbd5e1"/><rect x="92" y="220" width="240" height="10" rx="5" fill="#e2e8f0"/><rect x="92" y="270" width="120" height="36" rx="8" fill="${safeColor}"/><text x="92" y="428" font-family="system-ui,sans-serif" font-size="22" font-weight="600" fill="#0f172a">${safe}</text></svg>`;
  const svg = sanitizeSvg(rawSvg) || rawSvg;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function runLocalAiCopilot(project: SiteProject, instruction: string): AiCopilotResult {
  const text = instruction.trim();
  const lower = text.toLowerCase();
  const next = structuredClone(project);
  const actions: string[] = [];
  const activePage = next.pages.find((p) => p.id === next.activePageId) ?? next.pages[0];

  // 1. Theme / Dark / Light / Color commands
  if (lower.includes('dark')) {
    next.theme = { ...next.theme, ...themePresets[1].theme };
    actions.push('Applied Obsidian Dark theme');
  } else if (lower.includes('emerald') || lower.includes('green')) {
    next.theme = { ...next.theme, ...themePresets[3].theme };
    actions.push('Applied Emerald SaaS theme');
  } else if (lower.includes('warm') || lower.includes('bakery') || lower.includes('cafe')) {
    next.theme = { ...next.theme, ...themePresets[2].theme };
    actions.push('Applied Warm Atelier theme');
  }

  // 2. Full site build intent
  if (lower.includes('full site') || lower.includes('build a website') || lower.includes('create a site') || lower.includes('website for') || lower.includes('generate site')) {
    const topic = text.replace(/build a website for|create a site for|website for|generate site for|full site/gi, '').trim() || 'Modern Studio';
    const brand = topic.split(' ').slice(0, 3).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    const kit = generateBrandKit(brand, topic);
    next.name = brand;
    next.subdomain = slugify(brand);
    next.theme = { ...defaultTheme, ...kit.theme };
    const heroImg = generateSvgVisualDataUrl(brand, next.theme.primary);

    const nav = makeBlock('Navbar');
    nav.props.brand = brand;
    const footer = makeBlock('Footer');
    footer.props.text = `Copyright 2026 ${brand}. All rights reserved.`;
    next.globals = { ...next.globals, headerBlock: nav, footerBlock: footer };

    const homeBlocks: EditorComponent[] = [
      structuredClone(nav),
      { ...makeBlock('Hero'), props: { title: `${brand}: Built for modern customers`, subtitle: `Professional solutions for ${topic}. Ready to launch and customize.`, buttonLabel: 'Get started', buttonUrl: '/contact.html', image: heroImg }, animation: { type: 'fade-up', durationMs: 500, hover: 'none' } },
      { ...makeBlock('StatsCounter'), animation: { type: 'reveal-scroll', durationMs: 500 } },
      { ...makeBlock('Features'), animation: { type: 'reveal-scroll', durationMs: 500 } },
      { ...makeBlock('Pricing'), animation: { type: 'reveal-scroll', durationMs: 500 } },
      { ...makeBlock('FAQ'), animation: { type: 'reveal-scroll', durationMs: 500 } },
      { ...makeBlock('Newsletter') },
      structuredClone(footer),
    ];

    const aboutPage: SitePage = {
      id: uid('page'),
      name: 'About',
      slug: 'about',
      title: `About | ${brand}`,
      description: `Learn more about ${brand}.`,
      blocks: [
        structuredClone(nav),
        { ...makeBlock('Heading'), props: { text: `About ${brand}`, level: 'h1', align: 'left' } },
        { ...makeBlock('Text'), props: { text: `${brand} focuses on quality, speed, and transparent customer service in ${topic}.`, align: 'left' } },
        { ...makeBlock('Booking') },
        structuredClone(footer),
      ],
    };

    const contactPage: SitePage = {
      id: uid('page'),
      name: 'Contact',
      slug: 'contact',
      title: `Contact | ${brand}`,
      description: `Reach out to ${brand}.`,
      blocks: [
        structuredClone(nav),
        { ...makeBlock('Form'), props: { ...makeBlock('Form').props, title: `Contact ${brand}` } },
        { ...makeBlock('Map') },
        structuredClone(footer),
      ],
    };

    next.pages = [
      { id: 'page-home', name: 'Home', slug: 'index', title: `${brand} | Home`, description: kit.tagline, blocks: homeBlocks },
      aboutPage,
      contactPage,
    ];
    next.activePageId = 'page-home';
    actions.push(`Architected 3-page website for "${brand}" with theme & brand logo`);
    return {
      reply: `Built complete multi-page site for "${brand}". Pages: Home, About, Contact. Brand theme and SVG mark applied.`,
      project: next,
      summaryActions: actions,
    };
  }

  // 3. Add specific blocks by natural command
  const addTargets: [string[], EditorComponent['type'], string][] = [
    [['pricing', 'plan', 'plans'], 'Pricing', 'Pricing table'],
    [['faq', 'question'], 'FAQ', 'FAQ accordion'],
    [['form', 'contact'], 'Form', 'Custom Form Builder'],
    [['shop', 'product', 'store', 'ecommerce'], 'ProductGrid', 'Product catalog grid'],
    [['blog', 'post', 'article', 'cms'], 'BlogFeed', 'CMS Blog Feed'],
    [['book', 'appointment', 'calendar'], 'Booking', 'Booking Calendar'],
    [['testimonial', 'review', 'quote'], 'Testimonial', 'Testimonial'],
    [['stat', 'counter', 'metric'], 'StatsCounter', 'Stats Counter'],
    [['countdown', 'timer', 'launch'], 'Countdown', 'Countdown timer'],
    [['newsletter', 'subscribe', 'email'], 'Newsletter', 'Newsletter bar'],
    [['member', 'login', 'portal'], 'MemberPortal', 'Member Portal'],
    [['popup', 'modal', 'offer'], 'Popup', 'Popup Modal'],
    [['map', 'location'], 'Map', 'Location Map'],
    [['gallery', 'photo'], 'Gallery', 'Image Gallery'],
    [['carousel', 'slider'], 'Carousel', 'Carousel'],
    [['tab'], 'Tabs', 'Tabs block'],
    [['table', 'compare'], 'Table', 'Data Table'],
    [['hero'], 'Hero', 'Hero section'],
    [['feature', 'benefit'], 'Features', 'Features grid'],
  ];

  for (const [keywords, blockType, label] of addTargets) {
    if (keywords.some((k) => lower.includes(k))) {
      const b = makeBlock(blockType);
      b.animation = { type: 'fade-up', durationMs: 450, hover: 'none' };
      // Insert before Footer if present
      const footerIdx = activePage.blocks.findIndex((blk) => blk.type === 'Footer');
      if (footerIdx >= 0) activePage.blocks.splice(footerIdx, 0, b);
      else activePage.blocks.push(b);
      actions.push(`Added ${label} to "${activePage.name}"`);
    }
  }

  if (lower.includes('animate') || lower.includes('animation') || lower.includes('motion')) {
    activePage.blocks.forEach((b, i) => {
      if (b.type !== 'Navbar' && b.type !== 'Footer') {
        b.animation = { type: i < 2 ? 'fade-up' : 'reveal-scroll', durationMs: 500, delayMs: i * 40, hover: 'lift' };
      }
    });
    actions.push('Added scroll-reveal animations and hover lift across page');
  }

  if (actions.length === 0) {
    const heroBlock = makeBlock('Features');
    heroBlock.props.items = [
      { title: 'Tailored section', text: `Generated from your prompt: "${text.slice(0, 80)}"` },
      { title: 'Editable blocks', text: 'Click any item on the canvas to customize text and layout.' },
      { title: 'Ready to test', text: 'Run the Readiness Tester to validate links, contrast, and SEO.' },
    ];
    activePage.blocks.push(heroBlock);
    actions.push('Added tailored Feature section from prompt');
  }

  return {
    reply: `Done: ${actions.join(', ')}.`,
    project: next,
    summaryActions: actions,
  };
}
