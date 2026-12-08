import type {
  BlockType,
  ComponentDefinition,
  EditorComponent,
  GlobalComponentAssignment,
  SitePage,
  SiteProject,
  SiteTheme,
} from '@/lib/editor-types';
import { blockRegistry } from '@/editor/registry';
import { cloneDefaultBreakpoints } from '@/editor/responsive/breakpoints/breakpoint-engine';
import { defaultTheme, slugify, templatesLibrary, uid } from '@/lib/editor-data';

export type FullSiteTemplateCategory =
  | 'Personal & Portfolio'
  | 'Business'
  | 'SaaS & Technology'
  | 'Agency'
  | 'Blog & Content'
  | 'Local Services'
  | 'Commerce Demonstration'
  | 'Event & Community';

export interface FullSiteTemplateEntry {
  id: string;
  name: string;
  category: FullSiteTemplateCategory;
  legacyCategory?: string;
  description: string;
  tags: string[];
  version: string;
  pageNames: string[];
  features: string[];
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  headingFont: string;
  bodyFont: string;
  build: () => SiteProject;
}

const blk = (type: BlockType, props: Record<string, unknown> = {}, styles: Record<string, string | number> = {}): EditorComponent => {
  const created = blockRegistry.createBlock(type, uid(type.toLowerCase()), props);
  created.styles = { ...created.styles, ...styles };
  return created;
};

interface BlueprintPageSpec {
  idKey: string;
  name: string;
  slug: string;
  title: string;
  description: string;
  isHomepage?: boolean;
  blocks: EditorComponent[];
}

interface BlueprintSpec {
  siteName: string;
  category: FullSiteTemplateCategory;
  description: string;
  theme: Partial<SiteTheme>;
  navBrand: string;
  navLinks: Array<{ label: string; url: string }>;
  footerText: string;
  footerLinks: Array<{ label: string; url: string }>;
  showCart?: boolean;
  pages: BlueprintPageSpec[];
  bookingServices?: SiteProject['bookingServices'];
  products?: SiteProject['products'];
  cmsItems?: SiteProject['cmsItems'];
}

function buildBlueprintProject(spec: BlueprintSpec): SiteProject {
  const siteId = uid('site');
  const now = Date.now();
  const theme: SiteTheme = { ...defaultTheme, ...spec.theme };

  const headerCompId = uid('comp');
  const footerCompId = uid('comp');
  const navBlock = blk('Navbar', {
    brand: spec.navBrand,
    showCart: Boolean(spec.showCart),
    showSearch: false,
    links: spec.navLinks,
  });
  const footerBlock = blk('Footer', {
    text: spec.footerText,
    links: spec.footerLinks,
  });

  const componentDefinitions: ComponentDefinition[] = [
    {
      id: headerCompId,
      name: `${spec.navBrand} Global Header`,
      category: 'Navigation',
      rootTree: [structuredClone(navBlock)],
      properties: [],
      variants: [],
      slots: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: footerCompId,
      name: `${spec.navBrand} Global Footer`,
      category: 'Navigation',
      rootTree: [structuredClone(footerBlock)],
      properties: [],
      variants: [],
      slots: [],
      createdAt: now,
      updatedAt: now,
    },
  ];

  const globalAssignments: GlobalComponentAssignment[] = [
    { id: uid('gcomp'), role: 'header', componentId: headerCompId, enabled: true, order: 0 },
    { id: uid('gcomp'), role: 'footer', componentId: footerCompId, enabled: true, order: 1 },
  ];

  const pages: SitePage[] = spec.pages.map((p, idx) => ({
    id: `page-${p.idKey}-${uid('p')}`,
    name: p.name,
    slug: p.slug,
    title: p.title,
    description: p.description,
    isHomepage: p.isHomepage ?? idx === 0,
    status: 'active',
    createdAt: now,
    updatedAt: now,
    blocks: p.blocks,
  }));

  const homePage = pages.find((p) => p.isHomepage) || pages[0];

  return {
    id: siteId,
    version: 2,
    name: spec.siteName,
    description: spec.description,
    category: spec.category,
    subdomain: slugify(spec.siteName),
    activePageId: homePage.id,
    homepagePageId: homePage.id,
    theme,
    breakpoints: cloneDefaultBreakpoints(),
    componentDefinitions,
    globals: {
      syncHeader: true,
      syncFooter: true,
      headerBlock: navBlock,
      footerBlock,
      globalAssignments,
    },
    pages,
    collections: spec.cmsItems?.length
      ? [
          {
            id: 'col-blog',
            name: 'Articles',
            slug: 'blog',
            fields: [
              { id: 'cf-1', key: 'readTime', label: 'Read Time', type: 'text' },
            ],
          },
        ]
      : [],
    cmsItems: spec.cmsItems || [],
    products: spec.products || [],
    coupons: spec.products?.length ? [{ code: 'WELCOME10', percentOff: 10, active: true }] : [],
    payments: {
      razorpay: { enabled: false, keyId: '', mode: 'test' },
      stripe: { enabled: false, publishableKey: '', mode: 'test' },
      paypal: { enabled: false, clientId: '', mode: 'sandbox' },
      taxPercent: 0,
      shippingFlat: 0,
      currency: '$',
    },
    bookingServices: spec.bookingServices || [],
    workflows: [],
    seo: {
      sitemapEnabled: true,
      robotsTxt: 'User-agent: *\nAllow: /',
      organizationName: spec.siteName,
      organizationType: 'Organization',
      redirects: [],
    },
    cookies: {
      enabled: false,
      bannerText: 'We use essential cookies to keep this site responsive.',
      acceptLabel: 'Accept',
      declineLabel: 'Essential only',
      privacyEmail: 'privacy@example.com',
      companyName: spec.siteName,
    },
    languages: {
      defaultLang: 'en',
      enabledLangs: ['en'],
      translations: {},
    },
    team: [],
    activeRole: 'admin',
    customDomain: { domain: '', status: 'unverified', sslStatus: 'pending' },
    enabledPluginIds: [],
    updatedAt: now,
  };
}

const mapLegacyCategory = (cat: string): FullSiteTemplateCategory => {
  switch (cat) {
    case 'SaaS':
      return 'SaaS & Technology';
    case 'E-Commerce':
      return 'Commerce Demonstration';
    case 'Portfolio':
      return 'Personal & Portfolio';
    case 'Booking':
    case 'Restaurant':
      return 'Local Services';
    default:
      return 'Business';
  }
};

const PRESERVED_EXISTING_TEMPLATES: FullSiteTemplateEntry[] = templatesLibrary.map((tpl) => {
  const sample = tpl.build();
  return {
    id: tpl.id,
    name: tpl.name,
    category: mapLegacyCategory(tpl.category),
    legacyCategory: tpl.category,
    description: tpl.description,
    tags: [tpl.category.toLowerCase(), 'multi-page', 'starter'],
    version: '1.0.0',
    pageNames: sample.pages.map((p) => p.name),
    features: ['Global Navigation', 'Responsive Layouts', 'Multi-page Routing'],
    accentColor: sample.theme.primary,
    backgroundColor: sample.theme.background,
    surfaceColor: sample.theme.surface,
    textColor: sample.theme.text,
    headingFont: sample.theme.headingFont || sample.theme.font,
    bodyFont: sample.theme.font,
    build: tpl.build,
  };
});

const NEW_FULL_SITE_TEMPLATES: FullSiteTemplateEntry[] = [
  // 1. Developer Portfolio
  {
    id: 'tpl-dev-portfolio',
    name: 'Kiran Rao — Systems Engineer',
    category: 'Personal & Portfolio',
    description: 'Minimalist software engineer portfolio with architecture case studies, stack timeline, writing, and contact.',
    tags: ['developer', 'engineer', 'portfolio', 'minimal'],
    version: '1.0.0',
    pageNames: ['Home', 'Projects', 'Writing', 'Contact'],
    features: ['Code Showcase', 'Case Study Cards', 'Global Header & Footer'],
    accentColor: '#0f766e',
    backgroundColor: '#f8fafc',
    surfaceColor: '#ffffff',
    textColor: '#0f172a',
    headingFont: 'Space Grotesk',
    bodyFont: 'IBM Plex Sans',
    build: () =>
      buildBlueprintProject({
        siteName: 'Kiran Rao Engineering',
        category: 'Personal & Portfolio',
        description: 'Systems engineer and distributed storage architect portfolio.',
        theme: {
          primary: '#0f766e',
          background: '#f8fafc',
          surface: '#ffffff',
          text: '#0f172a',
          muted: '#475569',
          radius: 6,
          font: 'IBM Plex Sans',
          headingFont: 'Space Grotesk',
        },
        navBrand: 'kiran.dev',
        navLinks: [
          { label: 'Home', url: '/' },
          { label: 'Projects', url: '/projects.html' },
          { label: 'Writing', url: '/writing.html' },
          { label: 'Contact', url: '/contact.html' },
        ],
        footerText: 'Built by Kiran Rao. Available for advisory engagements.',
        footerLinks: [
          { label: 'Projects', url: '/projects.html' },
          { label: 'Contact', url: '/contact.html' },
        ],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'Kiran Rao — Systems Engineer',
            description: 'Distributed systems, storage engines, and developer infrastructure.',
            isHomepage: true,
            blocks: [
              blk('Hero', {
                title: 'Designing resilient storage and developer tools',
                subtitle: 'Staff Systems Engineer focused on consensus protocols, WebAssembly runtimes, and deterministic build tooling.',
                buttonLabel: 'Explore Projects',
                buttonUrl: '/projects.html',
                secondaryLabel: 'Read Notes',
                secondaryUrl: '/writing.html',
                image: 'https://picsum.photos/seed/dev-desk/800/600',
              }),
              blk('StatsCounter', {
                items: [
                  { value: '9 yrs', label: 'Production systems' },
                  { value: '42', label: 'Open-source releases' },
                  { value: '99.995%', label: 'Cluster uptime' },
                ],
              }),
              blk('Timeline', {
                title: 'Engineering Experience',
                items: [
                  { year: '2024', title: 'Principal Engineer, MeshKV', description: 'Led Raft replication engine and zero-copy compaction.' },
                  { year: '2021', title: 'Senior Engineer, CloudBuild', description: 'Built remote artifact caching for 18k repositories.' },
                  { year: '2018', title: 'Systems Developer, FinLedger', description: 'Implemented deterministic double-entry settlement pipeline.' },
                ],
              }),
            ],
          },
          {
            idKey: 'projects',
            name: 'Projects',
            slug: 'projects',
            title: 'Selected Projects | Kiran Rao',
            description: 'Open-source systems and architectural benchmarks.',
            blocks: [
              blk('Heading', { text: 'Selected Systems Work', level: 'h1' }),
              blk('CaseStudyCard', {
                title: 'RaftLog: Embedded Write-Ahead Storage',
                metric: '1.2M ops/sec',
                summary: 'Zero-allocation WAL implementation in Rust with deterministic crash recovery tests.',
                ctaLabel: 'Discuss Architecture',
                ctaUrl: '/contact.html',
              }),
              blk('CodeBlock', {
                language: 'typescript',
                code: 'const engine = await StorageEngine.open({ walSync: "fdatasync", segmentMb: 64 });\nawait engine.appendBatch(entries);',
              }),
            ],
          },
          {
            idKey: 'writing',
            name: 'Writing',
            slug: 'writing',
            title: 'Engineering Notes | Kiran Rao',
            description: 'Deep dives into storage reliability and latency debugging.',
            blocks: [
              blk('Heading', { text: 'Technical Writing', level: 'h1' }),
              blk('Article', {
                title: 'Tail Latency in Browser Storage Engines',
                subtitle: 'Why transaction boundaries matter more than raw throughput.',
                body: 'Measuring IndexedDB commit latency under concurrent tab workloads reveals why bounded write batches prevent UI stalls.',
              }),
              blk('Newsletter', { title: 'Monthly Systems Dispatch', subtitle: 'One architecture essay per month. No spam.' }),
            ],
          },
          {
            idKey: 'contact',
            name: 'Contact',
            slug: 'contact',
            title: 'Contact | Kiran Rao',
            description: 'Get in touch for architecture reviews.',
            blocks: [
              blk('Heading', { text: 'Start a Conversation', level: 'h1' }),
              blk('Form', { title: 'Send an Inquiry', buttonLabel: 'Send Note' }),
            ],
          },
        ],
      }),
  },

  // 2. UI/UX Designer Portfolio
  {
    id: 'tpl-ux-portfolio',
    name: 'Maya Sen — Product Designer',
    category: 'Personal & Portfolio',
    description: 'Editorial UI/UX designer portfolio with design system showcase, process steps, gallery, and inquiry page.',
    tags: ['ui', 'ux', 'designer', 'product', 'editorial'],
    version: '1.0.0',
    pageNames: ['Home', 'Case Studies', 'Process', 'Contact'],
    features: ['Editorial Typography', 'Design Process Steps', 'Gallery Grid'],
    accentColor: '#7c2d12',
    backgroundColor: '#faf7f2',
    surfaceColor: '#ffffff',
    textColor: '#1c1917',
    headingFont: 'Playfair Display',
    bodyFont: 'DM Sans',
    build: () =>
      buildBlueprintProject({
        siteName: 'Maya Sen Design',
        category: 'Personal & Portfolio',
        description: 'Product design & design systems portfolio.',
        theme: {
          primary: '#7c2d12',
          background: '#faf7f2',
          surface: '#ffffff',
          text: '#1c1917',
          muted: '#78716c',
          radius: 4,
          font: 'DM Sans',
          headingFont: 'Playfair Display',
        },
        navBrand: 'Maya Sen',
        navLinks: [
          { label: 'Work', url: '/' },
          { label: 'Case Studies', url: '/case-studies.html' },
          { label: 'Process', url: '/process.html' },
          { label: 'Contact', url: '/contact.html' },
        ],
        footerText: 'Maya Sen — Product Designer & Design Systems Lead.',
        footerLinks: [{ label: 'Case Studies', url: '/case-studies.html' }, { label: 'Contact', url: '/contact.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'Maya Sen — Product Designer',
            description: 'Human-centered workflows for fintech and creative software.',
            isHomepage: true,
            blocks: [
              blk('Hero', {
                title: 'Interfaces built with calm precision',
                subtitle: 'I partner with product teams to untangle complex workflows into clear, accessible interfaces.',
                buttonLabel: 'Read Case Studies',
                buttonUrl: '/case-studies.html',
                image: 'https://picsum.photos/seed/ux-studio/800/600',
              }),
              blk('LogoGrid', { title: 'Teams I Have Partnered With' }),
              blk('Testimonial', { quote: 'Maya transformed our onboarding conversion by simplifying a 9-step form into a 2-minute flow.', author: 'Nikhil Verma', role: 'VP Product, KoraPay' }),
            ],
          },
          {
            idKey: 'cases',
            name: 'Case Studies',
            slug: 'case-studies',
            title: 'Case Studies | Maya Sen',
            description: 'Selected UX research and design system transformations.',
            blocks: [
              blk('Heading', { text: 'Selected Case Studies', level: 'h1' }),
              blk('CaseStudyCard', { title: 'LedgerFlow Multi-Currency Checkout', metric: '+31% completion', summary: 'Redesigned invoice settlement and FX transparency.' }),
              blk('Gallery', { columns: 3 }),
            ],
          },
          {
            idKey: 'process',
            name: 'Process',
            slug: 'process',
            title: 'Design Process | Maya Sen',
            description: 'Research, tokens, prototyping, and accessibility audits.',
            blocks: [
              blk('Heading', { text: 'How I Work', level: 'h1' }),
              blk('Stepper', { title: 'Four-Phase Engagement' }),
              blk('FAQ'),
            ],
          },
          {
            idKey: 'contact',
            name: 'Contact',
            slug: 'contact',
            title: 'Contact | Maya Sen',
            description: 'Book a discovery call.',
            blocks: [
              blk('Heading', { text: 'Book a Design Review', level: 'h1' }),
              blk('Form', { title: 'Project Inquiry' }),
            ],
          },
        ],
      }),
  },

  // 3. Photographer Portfolio
  {
    id: 'tpl-photo-portfolio',
    name: 'Lens & Light Studio',
    category: 'Personal & Portfolio',
    description: 'Visual photography portfolio with masonry galleries, print showcase, and session booking.',
    tags: ['photography', 'visual', 'masonry', 'gallery'],
    version: '1.0.0',
    pageNames: ['Home', 'Collections', 'About', 'Book Shoot'],
    features: ['Masonry Gallery', 'Before/After Grading', 'Session Booking'],
    accentColor: '#1e293b',
    backgroundColor: '#f5f5f4',
    surfaceColor: '#ffffff',
    textColor: '#111827',
    headingFont: 'Playfair Display',
    bodyFont: 'Inter',
    build: () =>
      buildBlueprintProject({
        siteName: 'Lens & Light Studio',
        category: 'Personal & Portfolio',
        description: 'Editorial portrait and architectural photography.',
        theme: { primary: '#1e293b', background: '#f5f5f4', surface: '#ffffff', text: '#111827', muted: '#525252', radius: 2, font: 'Inter', headingFont: 'Playfair Display' },
        navBrand: 'LENS & LIGHT',
        navLinks: [
          { label: 'Portfolio', url: '/' },
          { label: 'Collections', url: '/collections.html' },
          { label: 'About', url: '/about.html' },
          { label: 'Book', url: '/book.html' },
        ],
        footerText: 'Lens & Light Architectural & Editorial Photography.',
        footerLinks: [{ label: 'Collections', url: '/collections.html' }, { label: 'Book Shoot', url: '/book.html' }],
        bookingServices: [
          { id: 'ph-1', name: 'Half-Day Editorial Shoot', durationMin: 240, price: 450, description: 'On-location architectural or portrait coverage.' },
        ],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'Lens & Light Photography',
            description: 'Architectural light, honest portraits, and archival prints.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Natural light and quiet geometry', subtitle: 'Documenting spaces, makers, and architectural craft across South Asia.', buttonLabel: 'View Collections', buttonUrl: '/collections.html', image: 'https://picsum.photos/seed/photo-arch/800/600' }),
              blk('MasonryGallery', { title: 'Recent Commissions' }),
            ],
          },
          {
            idKey: 'collections',
            name: 'Collections',
            slug: 'collections',
            title: 'Collections | Lens & Light',
            description: 'Curated architectural and portrait series.',
            blocks: [
              blk('Heading', { text: 'Curated Series', level: 'h1' }),
              blk('Gallery', { columns: 3 }),
              blk('BeforeAfter', { title: 'RAW vs Print Grade' }),
            ],
          },
          {
            idKey: 'about',
            name: 'About',
            slug: 'about',
            title: 'About | Lens & Light',
            description: 'Studio philosophy and gear.',
            blocks: [
              blk('Heading', { text: 'Behind the Camera', level: 'h1' }),
              blk('AuthorCard', { name: 'Riya Deshmukh', role: 'Principal Photographer', bio: 'Twelve years shooting daylight architecture and artisan monographs.' }),
            ],
          },
          {
            idKey: 'book',
            name: 'Book Shoot',
            slug: 'book',
            title: 'Book a Session | Lens & Light',
            description: 'Schedule a photography commission.',
            blocks: [blk('Heading', { text: 'Schedule a Commission', level: 'h1' }), blk('Booking', { title: 'Available Dates' })],
          },
        ],
      }),
  },

  // 4. Personal Resume Website
  {
    id: 'tpl-resume',
    name: 'Aarav Mehta — Executive CV',
    category: 'Personal & Portfolio',
    description: 'Clean single-to-multi-page resume website with timeline, skill progress bars, recommendations, and downloadable CV.',
    tags: ['resume', 'cv', 'career', 'personal'],
    version: '1.0.0',
    pageNames: ['Overview', 'Experience', 'Contact'],
    features: ['Timeline', 'Skill Bars', 'File Download Block'],
    accentColor: '#1d4ed8',
    backgroundColor: '#f8fafc',
    surfaceColor: '#ffffff',
    textColor: '#0f172a',
    headingFont: 'Plus Jakarta Sans',
    bodyFont: 'Inter',
    build: () =>
      buildBlueprintProject({
        siteName: 'Aarav Mehta CV',
        category: 'Personal & Portfolio',
        description: 'Operations & product leadership resume.',
        theme: { primary: '#1d4ed8', background: '#f8fafc', surface: '#ffffff', text: '#0f172a', muted: '#64748b', radius: 8, font: 'Inter', headingFont: 'Plus Jakarta Sans' },
        navBrand: 'Aarav Mehta',
        navLinks: [
          { label: 'Overview', url: '/' },
          { label: 'Experience', url: '/experience.html' },
          { label: 'Contact', url: '/contact.html' },
        ],
        footerText: 'Aarav Mehta — Product Operations & Strategy.',
        footerLinks: [{ label: 'Experience', url: '/experience.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Overview',
            slug: 'index',
            title: 'Aarav Mehta — Resume',
            description: 'Product Operations Director.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Scaling product operations from Seed to Series C', subtitle: '10+ years leading cross-functional execution, pricing architecture, and customer operations.', buttonLabel: 'View Experience', buttonUrl: '/experience.html', image: 'https://picsum.photos/seed/exec-cv/800/600' }),
              blk('BenefitList', { title: 'Core Competencies' }),
              blk('FileDownload', { title: 'Download Full PDF Resume', fileName: 'Aarav-Mehta-CV.pdf', fileSize: '420 KB' }),
            ],
          },
          {
            idKey: 'exp',
            name: 'Experience',
            slug: 'experience',
            title: 'Experience | Aarav Mehta',
            description: 'Work history and measurable outcomes.',
            blocks: [blk('Heading', { text: 'Career Timeline', level: 'h1' }), blk('Timeline', { title: 'Roles & Milestones' })],
          },
          {
            idKey: 'contact',
            name: 'Contact',
            slug: 'contact',
            title: 'Contact | Aarav Mehta',
            description: 'Reach out directly.',
            blocks: [blk('Heading', { text: 'Get in Touch', level: 'h1' }), blk('Form', { title: 'Direct Message' })],
          },
        ],
      }),
  },

  // 5. Corporate Website
  {
    id: 'tpl-corporate',
    name: 'Vanguard Horizon Group',
    category: 'Business',
    description: 'Enterprise corporate website with leadership team, global offices, investor metrics, and contact.',
    tags: ['corporate', 'enterprise', 'b2b', 'company'],
    version: '1.0.0',
    pageNames: ['Home', 'Solutions', 'Leadership', 'Offices', 'Contact'],
    features: ['Multi-office Locations', 'Executive Team Cards', 'Comparison Table'],
    accentColor: '#0f172a',
    backgroundColor: '#f8fafc',
    surfaceColor: '#ffffff',
    textColor: '#0f172a',
    headingFont: 'IBM Plex Sans',
    bodyFont: 'IBM Plex Sans',
    build: () =>
      buildBlueprintProject({
        siteName: 'Vanguard Horizon',
        category: 'Business',
        description: 'Industrial supply chain and clean energy infrastructure.',
        theme: { primary: '#0f172a', accent: '#0284c7', background: '#f8fafc', surface: '#ffffff', text: '#0f172a', muted: '#475569', radius: 6, font: 'IBM Plex Sans', headingFont: 'IBM Plex Sans' },
        navBrand: 'VANGUARD',
        navLinks: [
          { label: 'Home', url: '/' },
          { label: 'Solutions', url: '/solutions.html' },
          { label: 'Leadership', url: '/leadership.html' },
          { label: 'Offices', url: '/offices.html' },
          { label: 'Contact', url: '/contact.html' },
        ],
        footerText: 'Vanguard Horizon Group. All rights reserved.',
        footerLinks: [{ label: 'Solutions', url: '/solutions.html' }, { label: 'Contact', url: '/contact.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'Vanguard Horizon Group',
            description: 'Clean logistics and grid infrastructure across 14 regions.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Infrastructure built for resilient supply chains', subtitle: 'Connecting regional ports, automated warehousing, and solar microgrids.', buttonLabel: 'Our Solutions', buttonUrl: '/solutions.html', image: 'https://picsum.photos/seed/corp-grid/800/600' }),
              blk('StatsCounter', { items: [{ value: '14', label: 'Regional hubs' }, { value: '2.4M', label: 'Tons shipped annually' }, { value: '48%', label: 'Scope-2 reduction' }] }),
              blk('CallToAction', { title: 'Partner with our infrastructure division', buttonLabel: 'Request Briefing', buttonUrl: '/contact.html' }),
            ],
          },
          {
            idKey: 'solutions',
            name: 'Solutions',
            slug: 'solutions',
            title: 'Solutions | Vanguard Horizon',
            description: 'Enterprise logistics and energy systems.',
            blocks: [blk('Heading', { text: 'Enterprise Capabilities', level: 'h1' }), blk('Features'), blk('ComparisonTable', { title: 'Service Tiers' })],
          },
          {
            idKey: 'leadership',
            name: 'Leadership',
            slug: 'leadership',
            title: 'Leadership | Vanguard Horizon',
            description: 'Executive governance.',
            blocks: [
              blk('Heading', { text: 'Executive Leadership', level: 'h1' }),
              blk('Grid', { columns: 2 }, {}),
              blk('TeamMemberCard', { name: 'Dr. Kavita Rao', role: 'Chief Executive Officer' }),
              blk('TeamMemberCard', { name: 'Siddharth Nair', role: 'Chief Operations Officer' }),
            ],
          },
          {
            idKey: 'offices',
            name: 'Offices',
            slug: 'offices',
            title: 'Global Offices | Vanguard Horizon',
            description: 'Regional headquarters and hours.',
            blocks: [blk('Heading', { text: 'Regional Offices', level: 'h1' }), blk('LocationCard'), blk('BusinessHours')],
          },
          {
            idKey: 'contact',
            name: 'Contact',
            slug: 'contact',
            title: 'Contact | Vanguard Horizon',
            description: 'Enterprise inquiries.',
            blocks: [blk('Heading', { text: 'Enterprise Inquiries', level: 'h1' }), blk('Form')],
          },
        ],
      }),
  },

  // 6. Consulting Company
  {
    id: 'tpl-consulting',
    name: 'Meridian Advisory Partners',
    category: 'Business',
    description: 'Management and strategy consulting firm with practice areas, case outcomes, FAQ, and consultation booking.',
    tags: ['consulting', 'advisory', 'strategy', 'b2b'],
    version: '1.0.0',
    pageNames: ['Home', 'Practices', 'Insights', 'Consultation'],
    features: ['Practice Areas', 'Client Outcomes', 'Consultation Booking'],
    accentColor: '#1e3a8a',
    backgroundColor: '#f9fafb',
    surfaceColor: '#ffffff',
    textColor: '#111827',
    headingFont: 'Merriweather',
    bodyFont: 'IBM Plex Sans',
    build: () =>
      buildBlueprintProject({
        siteName: 'Meridian Advisory',
        category: 'Business',
        description: 'Financial and operational advisory for mid-market leaders.',
        theme: { primary: '#1e3a8a', background: '#f9fafb', surface: '#ffffff', text: '#111827', muted: '#4b5563', radius: 6, font: 'IBM Plex Sans', headingFont: 'Merriweather' },
        navBrand: 'MERIDIAN',
        navLinks: [
          { label: 'Home', url: '/' },
          { label: 'Practices', url: '/practices.html' },
          { label: 'Insights', url: '/insights.html' },
          { label: 'Book Call', url: '/consultation.html' },
        ],
        footerText: 'Meridian Advisory Partners.',
        footerLinks: [{ label: 'Practices', url: '/practices.html' }, { label: 'Book Call', url: '/consultation.html' }],
        bookingServices: [
          { id: 'c-1', name: 'Executive Discovery Call', durationMin: 45, price: 0, description: 'Assess operational bottlenecks and growth readiness.' },
        ],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'Meridian Advisory Partners',
            description: 'Pragmatic strategy and operational turnarounds.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Clarity when decisions carry weight', subtitle: 'We help leadership teams navigate expansion, unit economics, and post-merger integration.', buttonLabel: 'Book Consultation', buttonUrl: '/consultation.html', image: 'https://picsum.photos/seed/consult-meet/800/600' }),
              blk('Features'),
              blk('Testimonial'),
            ],
          },
          {
            idKey: 'practices',
            name: 'Practices',
            slug: 'practices',
            title: 'Advisory Practices | Meridian',
            description: 'Core consulting capabilities.',
            blocks: [blk('Heading', { text: 'Practice Areas', level: 'h1' }), blk('Accordion'), blk('Pricing')],
          },
          {
            idKey: 'insights',
            name: 'Insights',
            slug: 'insights',
            title: 'Insights | Meridian',
            description: 'Quarterly market briefings.',
            blocks: [blk('Heading', { text: 'Research & Briefings', level: 'h1' }), blk('Newsletter')],
          },
          {
            idKey: 'consult',
            name: 'Consultation',
            slug: 'consultation',
            title: 'Schedule Consultation | Meridian',
            description: 'Reserve a partner review.',
            blocks: [blk('Heading', { text: 'Schedule a Partner Review', level: 'h1' }), blk('Booking')],
          },
        ],
      }),
  },

  // 7. Startup Website
  {
    id: 'tpl-startup',
    name: 'KiteGrid Energy',
    category: 'Business',
    description: 'Clean-tech venture website with mission story, technology breakdown, roadmap, and early-access waitlist.',
    tags: ['startup', 'venture', 'climate', 'launch'],
    version: '1.0.0',
    pageNames: ['Home', 'Technology', 'Roadmap', 'Waitlist'],
    features: ['Announcement Bar', 'Tech Tabs', 'Waitlist Form'],
    accentColor: '#047857',
    backgroundColor: '#f0fdf4',
    surfaceColor: '#ffffff',
    textColor: '#064e3b',
    headingFont: 'Space Grotesk',
    bodyFont: 'Plus Jakarta Sans',
    build: () =>
      buildBlueprintProject({
        siteName: 'KiteGrid',
        category: 'Business',
        description: 'Modular battery storage for commercial rooftops.',
        theme: { primary: '#047857', background: '#f0fdf4', surface: '#ffffff', text: '#064e3b', muted: '#065f46', radius: 10, font: 'Plus Jakarta Sans', headingFont: 'Space Grotesk' },
        navBrand: 'KiteGrid',
        navLinks: [
          { label: 'Overview', url: '/' },
          { label: 'Technology', url: '/technology.html' },
          { label: 'Roadmap', url: '/roadmap.html' },
          { label: 'Join Waitlist', url: '/waitlist.html' },
        ],
        footerText: 'KiteGrid Clean Storage Systems.',
        footerLinks: [{ label: 'Technology', url: '/technology.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'KiteGrid — Modular Commercial Storage',
            description: 'Cut peak demand charges by up to 40%.',
            isHomepage: true,
            blocks: [
              blk('AnnouncementBar', { text: 'Pilot deployments opening for Q3 commercial sites' }),
              blk('Hero', { title: 'Turn commercial roofs into dispatchable power', subtitle: 'Drop-in LFP battery cabinets with automated tariff optimization.', buttonLabel: 'Join Pilot Waitlist', buttonUrl: '/waitlist.html', image: 'https://picsum.photos/seed/solar-grid/800/600' }),
              blk('StatsCounter'),
            ],
          },
          {
            idKey: 'tech',
            name: 'Technology',
            slug: 'technology',
            title: 'Technology | KiteGrid',
            description: 'Hardware and thermal safety.',
            blocks: [blk('Heading', { text: 'Hardware Architecture', level: 'h1' }), blk('Tabs'), blk('FAQ')],
          },
          {
            idKey: 'roadmap',
            name: 'Roadmap',
            slug: 'roadmap',
            title: 'Roadmap | KiteGrid',
            description: 'Deployment milestones.',
            blocks: [blk('Heading', { text: 'Deployment Milestones', level: 'h1' }), blk('Timeline')],
          },
          {
            idKey: 'waitlist',
            name: 'Waitlist',
            slug: 'waitlist',
            title: 'Pilot Waitlist | KiteGrid',
            description: 'Apply for commercial pilot.',
            blocks: [blk('Heading', { text: 'Apply for a Pilot Site', level: 'h1' }), blk('Form')],
          },
        ],
      }),
  },

  // 8. Local Services Company
  {
    id: 'tpl-local-services',
    name: 'Sahyadri HomeCraft',
    category: 'Business',
    description: 'Home renovation and carpentry company with service packages, before/after showcase, hours, and quote request.',
    tags: ['local', 'trades', 'renovation', 'services'],
    version: '1.0.0',
    pageNames: ['Home', 'Services', 'Work', 'Get Quote'],
    features: ['Before/After Gallery', 'Service Hours', 'Quote Request Form'],
    accentColor: '#b45309',
    backgroundColor: '#fffbeb',
    surfaceColor: '#ffffff',
    textColor: '#1c1917',
    headingFont: 'Plus Jakarta Sans',
    bodyFont: 'Inter',
    build: () =>
      buildBlueprintProject({
        siteName: 'Sahyadri HomeCraft',
        category: 'Business',
        description: 'Custom cabinetry, flooring, and residential remodeling.',
        theme: { primary: '#b45309', background: '#fffbeb', surface: '#ffffff', text: '#1c1917', muted: '#57534e', radius: 8, font: 'Inter', headingFont: 'Plus Jakarta Sans' },
        navBrand: 'Sahyadri HomeCraft',
        navLinks: [
          { label: 'Home', url: '/' },
          { label: 'Services', url: '/services.html' },
          { label: 'Work', url: '/work.html' },
          { label: 'Get Quote', url: '/quote.html' },
        ],
        footerText: 'Sahyadri HomeCraft — Licensed Residential Builders.',
        footerLinks: [{ label: 'Services', url: '/services.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'Sahyadri HomeCraft',
            description: 'Dependable interior carpentry and remodeling.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Thoughtful home renovations, built on schedule', subtitle: 'Bespoke kitchens, solid-wood joinery, and full apartment refreshes.', buttonLabel: 'Request Estimate', buttonUrl: '/quote.html', image: 'https://picsum.photos/seed/wood-home/800/600' }),
              blk('RatingStars', { rating: 4.9, label: '4.9/5 across 140 completed homes' }),
              blk('LocationCard'),
            ],
          },
          {
            idKey: 'services',
            name: 'Services',
            slug: 'services',
            title: 'Services | Sahyadri HomeCraft',
            description: 'Renovation packages and hours.',
            blocks: [blk('Heading', { text: 'Our Craft Services', level: 'h1' }), blk('Features'), blk('BusinessHours')],
          },
          {
            idKey: 'work',
            name: 'Work',
            slug: 'work',
            title: 'Completed Homes | Sahyadri HomeCraft',
            description: 'Before and after transformations.',
            blocks: [blk('Heading', { text: 'Transformations', level: 'h1' }), blk('BeforeAfter'), blk('Gallery')],
          },
          {
            idKey: 'quote',
            name: 'Get Quote',
            slug: 'quote',
            title: 'Request Quote | Sahyadri HomeCraft',
            description: 'Book an on-site measurement.',
            blocks: [blk('Heading', { text: 'Request an On-Site Estimate', level: 'h1' }), blk('Form')],
          },
        ],
      }),
  },

  // 9. Developer Tools Website
  {
    id: 'tpl-devtools',
    name: 'TraceKit CLI & SDK',
    category: 'SaaS & Technology',
    description: 'Developer tools product site with CLI code snippets, docs layout, benchmark table, and pricing.',
    tags: ['devtools', 'cli', 'sdk', 'api', 'docs'],
    version: '1.0.0',
    pageNames: ['Home', 'Docs', 'Changelog', 'Pricing'],
    features: ['Code Blocks', 'Comparison Table', 'Developer Pricing'],
    accentColor: '#38bdf8',
    backgroundColor: '#0b0f14',
    surfaceColor: '#121821',
    textColor: '#f1f5f9',
    headingFont: 'Space Grotesk',
    bodyFont: 'IBM Plex Sans',
    build: () =>
      buildBlueprintProject({
        siteName: 'TraceKit',
        category: 'SaaS & Technology',
        description: 'Zero-overhead OpenTelemetry profiling CLI.',
        theme: { primary: '#38bdf8', background: '#0b0f14', surface: '#121821', text: '#f1f5f9', muted: '#94a3b8', border: '#1e293b', radius: 8, font: 'IBM Plex Sans', headingFont: 'Space Grotesk' },
        navBrand: 'TraceKit',
        navLinks: [
          { label: 'Overview', url: '/' },
          { label: 'Docs', url: '/docs.html' },
          { label: 'Changelog', url: '/changelog.html' },
          { label: 'Pricing', url: '/pricing.html' },
        ],
        footerText: 'TraceKit OpenTelemetry Tooling.',
        footerLinks: [{ label: 'Docs', url: '/docs.html' }, { label: 'Pricing', url: '/pricing.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'TraceKit — Local & CI Profiling CLI',
            description: 'Catch latency regressions in pull requests.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Profile every commit before it hits production', subtitle: 'Single static binary for flamegraphs, heap diffs, and CI latency budgets.', buttonLabel: 'Read Docs', buttonUrl: '/docs.html', image: 'https://picsum.photos/seed/code-dark/800/600' }),
              blk('CodeBlock', { language: 'bash', code: 'npx tracekit bench --budget-ms 45 ./dist/server.js' }),
              blk('Features'),
            ],
          },
          {
            idKey: 'docs',
            name: 'Docs',
            slug: 'docs',
            title: 'Documentation | TraceKit',
            description: 'CLI commands and SDK setup.',
            blocks: [blk('Heading', { text: 'Quickstart Guide', level: 'h1' }), blk('TableOfContents'), blk('CodeBlock')],
          },
          {
            idKey: 'changelog',
            name: 'Changelog',
            slug: 'changelog',
            title: 'Changelog | TraceKit',
            description: 'Release notes.',
            blocks: [blk('Heading', { text: 'Release History', level: 'h1' }), blk('Timeline')],
          },
          {
            idKey: 'pricing',
            name: 'Pricing',
            slug: 'pricing',
            title: 'Pricing | TraceKit',
            description: 'Free OSS CLI and team cloud plans.',
            blocks: [blk('Heading', { text: 'Simple Developer Pricing', level: 'h1' }), blk('Pricing'), blk('FAQ')],
          },
        ],
      }),
  },

  // 10. AI Product Landing Website
  {
    id: 'tpl-ai-product',
    name: 'SynthDocs Copilot',
    category: 'SaaS & Technology',
    description: 'Modern AI product marketing site with interactive feature tabs, security guarantees, pricing, and demo request.',
    tags: ['ai', 'product', 'saas', 'documentation'],
    version: '1.0.0',
    pageNames: ['Home', 'Capabilities', 'Security', 'Pricing'],
    features: ['Feature Tabs', 'Security Checklist', 'Pricing Tiers'],
    accentColor: '#4f46e5',
    backgroundColor: '#f8fafc',
    surfaceColor: '#ffffff',
    textColor: '#0f172a',
    headingFont: 'Plus Jakarta Sans',
    bodyFont: 'Inter',
    build: () =>
      buildBlueprintProject({
        siteName: 'SynthDocs',
        category: 'SaaS & Technology',
        description: 'Automated technical documentation verification.',
        theme: { primary: '#4f46e5', background: '#f8fafc', surface: '#ffffff', text: '#0f172a', muted: '#64748b', radius: 12, font: 'Inter', headingFont: 'Plus Jakarta Sans', buttonStyle: 'pill' },
        navBrand: 'SynthDocs',
        navLinks: [
          { label: 'Home', url: '/' },
          { label: 'Capabilities', url: '/capabilities.html' },
          { label: 'Security', url: '/security.html' },
          { label: 'Pricing', url: '/pricing.html' },
        ],
        footerText: 'SynthDocs Platform.',
        footerLinks: [{ label: 'Security', url: '/security.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'SynthDocs — Living Documentation',
            description: 'Keep API docs synchronized with code merges.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Docs that stay truthful as your API evolves', subtitle: 'Validates OpenAPI schemas, code examples, and breaking changes automatically in CI.', buttonLabel: 'See Capabilities', buttonUrl: '/capabilities.html', image: 'https://picsum.photos/seed/ai-docs/800/600' }),
              blk('Tabs'),
              blk('StatsCounter'),
            ],
          },
          {
            idKey: 'caps',
            name: 'Capabilities',
            slug: 'capabilities',
            title: 'Capabilities | SynthDocs',
            description: 'Diffs, SDK examples, and changelog checks.',
            blocks: [blk('Heading', { text: 'Platform Capabilities', level: 'h1' }), blk('Features'), blk('ComparisonTable')],
          },
          {
            idKey: 'sec',
            name: 'Security',
            slug: 'security',
            title: 'Security | SynthDocs',
            description: 'Zero-retention inference and SOC2 controls.',
            blocks: [blk('Heading', { text: 'Security & Data Handling', level: 'h1' }), blk('BenefitList'), blk('FAQ')],
          },
          {
            idKey: 'pricing',
            name: 'Pricing',
            slug: 'pricing',
            title: 'Pricing | SynthDocs',
            description: 'Plans for teams.',
            blocks: [blk('Heading', { text: 'Plans', level: 'h1' }), blk('Pricing')],
          },
        ],
      }),
  },

  // 11. Software Company Website
  {
    id: 'tpl-software-co',
    name: 'Gridline Systems',
    category: 'SaaS & Technology',
    description: 'B2B enterprise software company website with product suite, customer stories, careers, and contact.',
    tags: ['software', 'b2b', 'platform', 'enterprise'],
    version: '1.0.0',
    pageNames: ['Home', 'Platform', 'Customers', 'Contact'],
    features: ['Product Suite Cards', 'Customer Proof', 'Demo Request'],
    accentColor: '#0284c7',
    backgroundColor: '#f8fafc',
    surfaceColor: '#ffffff',
    textColor: '#0f172a',
    headingFont: 'Inter',
    bodyFont: 'Inter',
    build: () =>
      buildBlueprintProject({
        siteName: 'Gridline Systems',
        category: 'SaaS & Technology',
        description: 'Workflow automation software for finance teams.',
        theme: { primary: '#0284c7', background: '#f8fafc', surface: '#ffffff', text: '#0f172a', muted: '#475569', radius: 8, font: 'Inter', headingFont: 'Inter' },
        navBrand: 'Gridline',
        navLinks: [
          { label: 'Home', url: '/' },
          { label: 'Platform', url: '/platform.html' },
          { label: 'Customers', url: '/customers.html' },
          { label: 'Contact', url: '/contact.html' },
        ],
        footerText: 'Gridline Systems Inc.',
        footerLinks: [{ label: 'Platform', url: '/platform.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'Gridline Systems',
            description: 'Automated close management for finance teams.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Close the books in three days, not three weeks', subtitle: 'Automated reconciliations, audit trails, and approval routing for modern controllers.', buttonLabel: 'Explore Platform', buttonUrl: '/platform.html', image: 'https://picsum.photos/seed/fin-soft/800/600' }),
              blk('LogoGrid'),
              blk('Features'),
            ],
          },
          {
            idKey: 'platform',
            name: 'Platform',
            slug: 'platform',
            title: 'Platform | Gridline',
            description: 'Modules and integrations.',
            blocks: [blk('Heading', { text: 'Unified Finance Stack', level: 'h1' }), blk('FeatureCard'), blk('Accordion')],
          },
          {
            idKey: 'customers',
            name: 'Customers',
            slug: 'customers',
            title: 'Customer Stories | Gridline',
            description: 'Case studies.',
            blocks: [blk('Heading', { text: 'Customer Outcomes', level: 'h1' }), blk('CaseStudyCard'), blk('Testimonial')],
          },
          {
            idKey: 'contact',
            name: 'Contact',
            slug: 'contact',
            title: 'Book Demo | Gridline',
            description: 'Schedule a walkthrough.',
            blocks: [blk('Heading', { text: 'Request a Walkthrough', level: 'h1' }), blk('Form')],
          },
        ],
      }),
  },

  // 12. Creative Agency
  {
    id: 'tpl-creative-agency',
    name: 'Studio Kinetik',
    category: 'Agency',
    description: 'Bold creative direction and motion agency site with reel showcase, capabilities, studio team, and brief form.',
    tags: ['creative', 'agency', 'branding', 'motion'],
    version: '1.0.0',
    pageNames: ['Home', 'Work', 'Studio', 'Start Project'],
    features: ['Bold Editorial Hero', 'Project Gallery', 'Project Brief Form'],
    accentColor: '#dc2626',
    backgroundColor: '#111827',
    surfaceColor: '#1f2937',
    textColor: '#f9fafb',
    headingFont: 'Space Grotesk',
    bodyFont: 'DM Sans',
    build: () =>
      buildBlueprintProject({
        siteName: 'Studio Kinetik',
        category: 'Agency',
        description: 'Brand identity, spatial design, and interactive campaigns.',
        theme: { primary: '#dc2626', background: '#111827', surface: '#1f2937', text: '#f9fafb', muted: '#9ca3af', border: '#374151', radius: 4, font: 'DM Sans', headingFont: 'Space Grotesk' },
        navBrand: 'KINETIK',
        navLinks: [
          { label: 'Home', url: '/' },
          { label: 'Work', url: '/work.html' },
          { label: 'Studio', url: '/studio.html' },
          { label: 'Brief', url: '/brief.html' },
        ],
        footerText: 'Studio Kinetik — Independent Brand & Motion Practice.',
        footerLinks: [{ label: 'Work', url: '/work.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'Studio Kinetik',
            description: 'Identity systems and interactive experiences.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Brands engineered to move', subtitle: 'We build visual identities, typography systems, and launch films for category-defining startups.', buttonLabel: 'Selected Work', buttonUrl: '/work.html', image: 'https://picsum.photos/seed/kinetik/800/600' }),
              blk('Gallery', { columns: 3 }),
            ],
          },
          {
            idKey: 'work',
            name: 'Work',
            slug: 'work',
            title: 'Work | Studio Kinetik',
            description: 'Recent brand launches.',
            blocks: [blk('Heading', { text: 'Archive of Launches', level: 'h1' }), blk('CaseStudyCard'), blk('MasonryGallery')],
          },
          {
            idKey: 'studio',
            name: 'Studio',
            slug: 'studio',
            title: 'Studio | Studio Kinetik',
            description: 'Partners and disciplines.',
            blocks: [blk('Heading', { text: 'The Studio', level: 'h1' }), blk('TeamMemberCard'), blk('Features')],
          },
          {
            idKey: 'brief',
            name: 'Start Project',
            slug: 'brief',
            title: 'Project Brief | Studio Kinetik',
            description: 'Share your launch timeline.',
            blocks: [blk('Heading', { text: 'Send a Creative Brief', level: 'h1' }), blk('Form')],
          },
        ],
      }),
  },

  // 13. Digital Marketing Agency
  {
    id: 'tpl-marketing-agency',
    name: 'Signal & Funnel',
    category: 'Agency',
    description: 'Performance marketing & SEO agency site with attribution stats, retainer packages, and audit request.',
    tags: ['marketing', 'seo', 'growth', 'agency'],
    version: '1.0.0',
    pageNames: ['Home', 'Services', 'Results', 'Free Audit'],
    features: ['ROI Metrics', 'Retainer Pricing', 'Audit Request Form'],
    accentColor: '#059669',
    backgroundColor: '#f8fafc',
    surfaceColor: '#ffffff',
    textColor: '#0f172a',
    headingFont: 'Plus Jakarta Sans',
    bodyFont: 'Inter',
    build: () =>
      buildBlueprintProject({
        siteName: 'Signal & Funnel',
        category: 'Agency',
        description: 'B2B demand generation and technical SEO.',
        theme: { primary: '#059669', background: '#f8fafc', surface: '#ffffff', text: '#0f172a', muted: '#64748b', radius: 10, font: 'Inter', headingFont: 'Plus Jakarta Sans' },
        navBrand: 'Signal & Funnel',
        navLinks: [
          { label: 'Home', url: '/' },
          { label: 'Services', url: '/services.html' },
          { label: 'Results', url: '/results.html' },
          { label: 'Request Audit', url: '/audit.html' },
        ],
        footerText: 'Signal & Funnel Growth Partners.',
        footerLinks: [{ label: 'Services', url: '/services.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'Signal & Funnel — B2B Growth',
            description: 'Measurable pipeline without vanity clicks.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Pipeline growth backed by clean attribution', subtitle: 'Technical SEO, lifecycle email, and paid acquisition for SaaS companies.', buttonLabel: 'Request Free Audit', buttonUrl: '/audit.html', image: 'https://picsum.photos/seed/growth-chart/800/600' }),
              blk('StatsCounter'),
              blk('Pricing'),
            ],
          },
          {
            idKey: 'services',
            name: 'Services',
            slug: 'services',
            title: 'Services | Signal & Funnel',
            description: 'SEO, content, and conversion optimization.',
            blocks: [blk('Heading', { text: 'Growth Programs', level: 'h1' }), blk('Features'), blk('FAQ')],
          },
          {
            idKey: 'results',
            name: 'Results',
            slug: 'results',
            title: 'Client Results | Signal & Funnel',
            description: 'Verified client benchmarks.',
            blocks: [blk('Heading', { text: 'Client Outcomes', level: 'h1' }), blk('CaseStudyCard'), blk('Testimonial')],
          },
          {
            idKey: 'audit',
            name: 'Free Audit',
            slug: 'audit',
            title: 'Growth Audit | Signal & Funnel',
            description: 'Book a technical SEO audit.',
            blocks: [blk('Heading', { text: 'Request Your Growth Audit', level: 'h1' }), blk('Form')],
          },
        ],
      }),
  },

  // 14. Design Studio
  {
    id: 'tpl-design-studio',
    name: 'Atelier Form',
    category: 'Agency',
    description: 'Industrial & digital design studio with tactile portfolio, design sprint pricing, and contact.',
    tags: ['design', 'studio', 'industrial', 'product'],
    version: '1.0.0',
    pageNames: ['Home', 'Portfolio', 'Sprints', 'Contact'],
    features: ['Sprint Pricing', 'Carousel Showcase', 'Studio Team'],
    accentColor: '#9a3412',
    backgroundColor: '#faf7f2',
    surfaceColor: '#ffffff',
    textColor: '#1c1917',
    headingFont: 'Playfair Display',
    bodyFont: 'IBM Plex Sans',
    build: () =>
      buildBlueprintProject({
        siteName: 'Atelier Form',
        category: 'Agency',
        description: 'Physical + digital product design studio.',
        theme: { primary: '#9a3412', background: '#faf7f2', surface: '#ffffff', text: '#1c1917', muted: '#78716c', radius: 4, font: 'IBM Plex Sans', headingFont: 'Playfair Display' },
        navBrand: 'Atelier Form',
        navLinks: [
          { label: 'Home', url: '/' },
          { label: 'Portfolio', url: '/portfolio.html' },
          { label: 'Sprints', url: '/sprints.html' },
          { label: 'Contact', url: '/contact.html' },
        ],
        footerText: 'Atelier Form Design Studio.',
        footerLinks: [{ label: 'Portfolio', url: '/portfolio.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'Atelier Form — Design Studio',
            description: 'Hardware enclosures and companion software.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Where industrial craft meets software', subtitle: 'End-to-end prototyping for connected instruments, audio hardware, and interfaces.', buttonLabel: 'See Portfolio', buttonUrl: '/portfolio.html', image: 'https://picsum.photos/seed/atelier/800/600' }),
              blk('Carousel'),
            ],
          },
          {
            idKey: 'portfolio',
            name: 'Portfolio',
            slug: 'portfolio',
            title: 'Portfolio | Atelier Form',
            description: 'Shipped hardware & interfaces.',
            blocks: [blk('Heading', { text: 'Shipped Products', level: 'h1' }), blk('Gallery')],
          },
          {
            idKey: 'sprints',
            name: 'Sprints',
            slug: 'sprints',
            title: 'Design Sprints | Atelier Form',
            description: 'Fixed-scope engagements.',
            blocks: [blk('Heading', { text: 'Studio Sprints', level: 'h1' }), blk('Pricing')],
          },
          {
            idKey: 'contact',
            name: 'Contact',
            slug: 'contact',
            title: 'Contact | Atelier Form',
            description: 'Start a sprint.',
            blocks: [blk('Heading', { text: 'Start a Conversation', level: 'h1' }), blk('Form')],
          },
        ],
      }),
  },

  // 15. Personal Blog
  {
    id: 'tpl-personal-blog',
    name: 'Fieldnotes Journal',
    category: 'Blog & Content',
    description: 'Reader-first personal blog with CMS feed, reading TOC, author card, and newsletter.',
    tags: ['blog', 'journal', 'writing', 'cms'],
    version: '1.0.0',
    pageNames: ['Home', 'Archive', 'About', 'Subscribe'],
    features: ['CMS Blog Feed', 'Author Bio Card', 'Newsletter Signup'],
    accentColor: '#1b6c80',
    backgroundColor: '#f9fbfc',
    surfaceColor: '#ffffff',
    textColor: '#131416',
    headingFont: 'Lora',
    bodyFont: 'IBM Plex Sans',
    cmsItems: [
      {
        id: 'fn-1',
        collectionId: 'col-blog',
        slug: 'slow-web-craft',
        title: 'Notes on building calm tools for the web',
        excerpt: 'Why fast local persistence beats heavy cloud round-trips for creative tools.',
        content: '<p>Creative software feels responsive when edits land locally first without waiting on remote locks.</p>',
        coverImage: 'https://picsum.photos/seed/journal-1/800/600',
        category: 'Essays',
        tags: ['software', 'craft'],
        author: 'Rohan Kale',
        published: true,
        createdAt: Date.now() - 86400000 * 3,
        updatedAt: Date.now() - 86400000 * 3,
      },
      {
        id: 'fn-2',
        collectionId: 'col-blog',
        slug: 'typography-scale',
        title: 'Choosing a readable modular type scale',
        excerpt: 'Practical ratios for long-form essays on mobile and desktop.',
        content: '<p>A 1.25 major-third scale balances hierarchy without forcing awkward line breaks on 390px screens.</p>',
        coverImage: 'https://picsum.photos/seed/journal-2/800/600',
        category: 'Design',
        tags: ['typography'],
        author: 'Rohan Kale',
        published: true,
        createdAt: Date.now() - 86400000,
        updatedAt: Date.now() - 86400000,
      },
    ],
    build: () =>
      buildBlueprintProject({
        siteName: 'Fieldnotes Journal',
        category: 'Blog & Content',
        description: 'Essays on software, craft, and urban sketching.',
        theme: { primary: '#1b6c80', background: '#f9fbfc', surface: '#ffffff', text: '#131416', muted: '#5d5f60', radius: 8, font: 'IBM Plex Sans', headingFont: 'Lora' },
        navBrand: 'Fieldnotes',
        navLinks: [
          { label: 'Latest', url: '/' },
          { label: 'Archive', url: '/archive.html' },
          { label: 'About', url: '/about.html' },
          { label: 'Subscribe', url: '/subscribe.html' },
        ],
        footerText: 'Fieldnotes — Independent Essays.',
        footerLinks: [{ label: 'Archive', url: '/archive.html' }],
        cmsItems: [
          {
            id: 'fn-1',
            collectionId: 'col-blog',
            slug: 'slow-web-craft',
            title: 'Notes on building calm tools for the web',
            excerpt: 'Why fast local persistence beats heavy cloud round-trips for creative tools.',
            content: '<p>Creative software feels responsive when edits land locally first without waiting on remote locks.</p>',
            coverImage: 'https://picsum.photos/seed/journal-1/800/600',
            category: 'Essays',
            tags: ['software', 'craft'],
            author: 'Rohan Kale',
            published: true,
            createdAt: Date.now() - 86400000 * 3,
            updatedAt: Date.now() - 86400000 * 3,
          },
          {
            id: 'fn-2',
            collectionId: 'col-blog',
            slug: 'typography-scale',
            title: 'Choosing a readable modular type scale',
            excerpt: 'Practical ratios for long-form essays on mobile and desktop.',
            content: '<p>A 1.25 major-third scale balances hierarchy without forcing awkward line breaks on 390px screens.</p>',
            coverImage: 'https://picsum.photos/seed/journal-2/800/600',
            category: 'Design',
            tags: ['typography'],
            author: 'Rohan Kale',
            published: true,
            createdAt: Date.now() - 86400000,
            updatedAt: Date.now() - 86400000,
          },
        ],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'Fieldnotes Journal',
            description: 'Weekly essays on technology and design.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Fieldnotes on design, systems, and slow craft', subtitle: 'Long-form essays and working notebooks published every Sunday.', buttonLabel: 'Browse Archive', buttonUrl: '/archive.html', image: 'https://picsum.photos/seed/notebook/800/600' }),
              blk('BlogFeed', { title: 'Recent Essays', columns: 2 }),
              blk('Newsletter'),
            ],
          },
          {
            idKey: 'archive',
            name: 'Archive',
            slug: 'archive',
            title: 'Archive | Fieldnotes',
            description: 'All published essays.',
            blocks: [blk('Heading', { text: 'Essay Archive', level: 'h1' }), blk('SearchBar', { placeholder: 'Search essays...' }), blk('BlogFeed')],
          },
          {
            idKey: 'about',
            name: 'About',
            slug: 'about',
            title: 'About | Fieldnotes',
            description: 'About the author.',
            blocks: [blk('Heading', { text: 'About the Author', level: 'h1' }), blk('AuthorCard', { name: 'Rohan Kale', role: 'Writer & Engineer', bio: 'Writing about local-first software and calm interfaces.' })],
          },
          {
            idKey: 'sub',
            name: 'Subscribe',
            slug: 'subscribe',
            title: 'Subscribe | Fieldnotes',
            description: 'Join the Sunday mailing list.',
            blocks: [blk('Heading', { text: 'Get Sunday Essays by Email', level: 'h1' }), blk('Newsletter')],
          },
        ],
      }),
  },

  // 16. Technology Magazine
  {
    id: 'tpl-tech-magazine',
    name: 'Packet & Print',
    category: 'Blog & Content',
    description: 'Multi-topic technology publication with search, editorial columns, contributor roster, and membership.',
    tags: ['magazine', 'editorial', 'tech', 'news'],
    version: '1.0.0',
    pageNames: ['Front Page', 'Hardware', 'AI & Systems', 'Membership'],
    features: ['Editorial Layout', 'Search Bar', 'Member Portal'],
    accentColor: '#be123c',
    backgroundColor: '#fffdfb',
    surfaceColor: '#ffffff',
    textColor: '#111827',
    headingFont: 'Playfair Display',
    bodyFont: 'IBM Plex Sans',
    build: () =>
      buildBlueprintProject({
        siteName: 'Packet & Print',
        category: 'Blog & Content',
        description: 'Independent reporting on computing hardware and software.',
        theme: { primary: '#be123c', background: '#fffdfb', surface: '#ffffff', text: '#111827', muted: '#4b5563', radius: 4, font: 'IBM Plex Sans', headingFont: 'Playfair Display' },
        navBrand: 'PACKET & PRINT',
        navLinks: [
          { label: 'Front Page', url: '/' },
          { label: 'Hardware', url: '/hardware.html' },
          { label: 'Systems', url: '/systems.html' },
          { label: 'Membership', url: '/membership.html' },
        ],
        footerText: 'Packet & Print Independent Computing Publication.',
        footerLinks: [{ label: 'Membership', url: '/membership.html' }],
        cmsItems: [
          {
            id: 'pp-1',
            collectionId: 'col-blog',
            slug: 'risc-v-workstations',
            title: 'Inside the new wave of open silicon workstations',
            excerpt: 'Benchmarks and thermal tradeoffs from three developer boards.',
            content: '<p>Open ISA boards are finally reaching usable desktop compilation speeds.</p>',
            coverImage: 'https://picsum.photos/seed/silicon/800/600',
            category: 'Hardware',
            tags: ['silicon', 'hardware'],
            author: 'Devika Joshi',
            published: true,
            createdAt: Date.now() - 86400000 * 2,
            updatedAt: Date.now() - 86400000 * 2,
          },
        ],
        pages: [
          {
            idKey: 'home',
            name: 'Front Page',
            slug: 'index',
            title: 'Packet & Print — Computing Magazine',
            description: 'Deep reporting on hardware and open software.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Independent journalism for builders', subtitle: 'In-depth hardware teardowns, systems interviews, and zero clickbait.', buttonLabel: 'Become a Member', buttonUrl: '/membership.html', image: 'https://picsum.photos/seed/mag-cover/800/600' }),
              blk('BlogFeed', { title: 'Top Stories', columns: 2 }),
              blk('Newsletter'),
            ],
          },
          {
            idKey: 'hw',
            name: 'Hardware',
            slug: 'hardware',
            title: 'Hardware | Packet & Print',
            description: 'Silicon and hardware engineering.',
            blocks: [blk('Heading', { text: 'Hardware Desk', level: 'h1' }), blk('BlogFeed')],
          },
          {
            idKey: 'sys',
            name: 'AI & Systems',
            slug: 'systems',
            title: 'Systems | Packet & Print',
            description: 'Distributed systems coverage.',
            blocks: [blk('Heading', { text: 'Systems & Runtime', level: 'h1' }), blk('Article'), blk('Blockquote')],
          },
          {
            idKey: 'member',
            name: 'Membership',
            slug: 'membership',
            title: 'Reader Membership | Packet & Print',
            description: 'Support independent tech reporting.',
            blocks: [blk('Heading', { text: 'Reader-Supported Publishing', level: 'h1' }), blk('Pricing'), blk('MemberPortal')],
          },
        ],
      }),
  },

  // 17. Newsletter Website
  {
    id: 'tpl-newsletter',
    name: 'Monday Briefings',
    category: 'Blog & Content',
    description: 'Focused newsletter publication site with issue archive, sponsor slots, testimonials, and signup form.',
    tags: ['newsletter', 'email', 'digest', 'media'],
    version: '1.0.0',
    pageNames: ['Home', 'Past Issues', 'Sponsor'],
    features: ['Conversion Signup', 'Past Issues Feed', 'Sponsor Table'],
    accentColor: '#7c3aed',
    backgroundColor: '#faf5ff',
    surfaceColor: '#ffffff',
    textColor: '#1e1b4b',
    headingFont: 'Plus Jakarta Sans',
    bodyFont: 'Inter',
    build: () =>
      buildBlueprintProject({
        siteName: 'Monday Briefings',
        category: 'Blog & Content',
        description: '5-minute weekly digest for product builders.',
        theme: { primary: '#7c3aed', background: '#faf5ff', surface: '#ffffff', text: '#1e1b4b', muted: '#4c1d95', radius: 10, font: 'Inter', headingFont: 'Plus Jakarta Sans' },
        navBrand: 'Monday Briefings',
        navLinks: [
          { label: 'Subscribe', url: '/' },
          { label: 'Past Issues', url: '/issues.html' },
          { label: 'Sponsor', url: '/sponsor.html' },
        ],
        footerText: 'Monday Briefings — Sent every Monday at 7am.',
        footerLinks: [{ label: 'Past Issues', url: '/issues.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'Monday Briefings Newsletter',
            description: 'Read by 24,000 product engineers every week.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Five sharp product lessons every Monday morning', subtitle: 'Curated tear-downs, design metrics, and release notes in a 5-minute read.', buttonLabel: 'Read Past Issues', buttonUrl: '/issues.html', image: 'https://picsum.photos/seed/newsletter/800/600' }),
              blk('Newsletter'),
              blk('Testimonial'),
            ],
          },
          {
            idKey: 'issues',
            name: 'Past Issues',
            slug: 'issues',
            title: 'Past Issues | Monday Briefings',
            description: 'Browse recent editions.',
            blocks: [blk('Heading', { text: 'Recent Editions', level: 'h1' }), blk('Accordion')],
          },
          {
            idKey: 'sponsor',
            name: 'Sponsor',
            slug: 'sponsor',
            title: 'Sponsor | Monday Briefings',
            description: 'Reach 24k product builders.',
            blocks: [blk('Heading', { text: 'Sponsor an Issue', level: 'h1' }), blk('StatsCounter'), blk('Form')],
          },
        ],
      }),
  },

  // 18. Hotel or Accommodation
  {
    id: 'tpl-hotel',
    name: 'Deccan Courtyard Retreat',
    category: 'Local Services',
    description: 'Boutique hotel & homestay website with room suites, amenities, photo carousel, and reservation booking.',
    tags: ['hotel', 'hospitality', 'retreat', 'booking'],
    version: '1.0.0',
    pageNames: ['Home', 'Suites', 'Dining & Spa', 'Reserve'],
    features: ['Room Carousel', 'Reservation Calendar', 'Location & Hours'],
    accentColor: '#78350f',
    backgroundColor: '#faf7f2',
    surfaceColor: '#ffffff',
    textColor: '#1c1917',
    headingFont: 'Playfair Display',
    bodyFont: 'DM Sans',
    build: () =>
      buildBlueprintProject({
        siteName: 'Deccan Courtyard',
        category: 'Local Services',
        description: 'Boutique stone-courtyard hotel in Mahabaleshwar.',
        theme: { primary: '#78350f', background: '#faf7f2', surface: '#ffffff', text: '#1c1917', muted: '#78716c', radius: 6, font: 'DM Sans', headingFont: 'Playfair Display' },
        navBrand: 'Deccan Courtyard',
        navLinks: [
          { label: 'Home', url: '/' },
          { label: 'Suites', url: '/suites.html' },
          { label: 'Dining', url: '/dining.html' },
          { label: 'Reserve', url: '/reserve.html' },
        ],
        footerText: 'Deccan Courtyard Boutique Retreat.',
        footerLinks: [{ label: 'Suites', url: '/suites.html' }, { label: 'Reserve', url: '/reserve.html' }],
        bookingServices: [
          { id: 'ht-1', name: 'Garden Veranda Suite (1 Night)', durationMin: 1440, price: 160, description: 'King bed, private terrace, breakfast included.' },
          { id: 'ht-2', name: 'Hillview Stone Villa (1 Night)', durationMin: 1440, price: 240, description: 'Two bedrooms, courtyard plunge pool.' },
        ],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'Deccan Courtyard Retreat',
            description: 'Quiet stone architecture surrounded by misty hills.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Slow mornings in the Western Ghats', subtitle: 'Twelve stone-built suites overlooking valley orchards, farm-to-table dining, and cedar spa.', buttonLabel: 'Reserve Your Stay', buttonUrl: '/reserve.html', image: 'https://picsum.photos/seed/hotel-courtyard/800/600' }),
              blk('Carousel'),
              blk('LocationCard'),
            ],
          },
          {
            idKey: 'suites',
            name: 'Suites',
            slug: 'suites',
            title: 'Suites | Deccan Courtyard',
            description: 'Suite categories and amenities.',
            blocks: [blk('Heading', { text: 'Suites & Villas', level: 'h1' }), blk('Gallery'), blk('ComparisonTable')],
          },
          {
            idKey: 'dining',
            name: 'Dining & Spa',
            slug: 'dining',
            title: 'Dining & Wellness | Deccan Courtyard',
            description: 'Seasonal dining and spa.',
            blocks: [blk('Heading', { text: 'Orchard Kitchen & Spa', level: 'h1' }), blk('Table'), blk('BusinessHours')],
          },
          {
            idKey: 'reserve',
            name: 'Reserve',
            slug: 'reserve',
            title: 'Reserve Stay | Deccan Courtyard',
            description: 'Book dates online.',
            blocks: [blk('Heading', { text: 'Check Availability', level: 'h1' }), blk('Booking'), blk('Map')],
          },
        ],
      }),
  },

  // 19. Fitness Studio
  {
    id: 'tpl-fitness',
    name: 'PulseForm Movement Lab',
    category: 'Local Services',
    description: 'Strength, pilates, and conditioning studio with class timetable, membership passes, coaches, and trial booking.',
    tags: ['fitness', 'gym', 'pilates', 'studio'],
    version: '1.0.0',
    pageNames: ['Home', 'Schedule', 'Coaches', 'Memberships'],
    features: ['Class Schedule Table', 'Trial Class Booking', 'Membership Tiers'],
    accentColor: '#ea580c',
    backgroundColor: '#0f172a',
    surfaceColor: '#1e293b',
    textColor: '#f8fafc',
    headingFont: 'Space Grotesk',
    bodyFont: 'Inter',
    build: () =>
      buildBlueprintProject({
        siteName: 'PulseForm Lab',
        category: 'Local Services',
        description: 'Small-group strength and mobility coaching.',
        theme: { primary: '#ea580c', background: '#0f172a', surface: '#1e293b', text: '#f8fafc', muted: '#94a3b8', border: '#334155', radius: 8, font: 'Inter', headingFont: 'Space Grotesk' },
        navBrand: 'PULSEFORM',
        navLinks: [
          { label: 'Home', url: '/' },
          { label: 'Schedule', url: '/schedule.html' },
          { label: 'Coaches', url: '/coaches.html' },
          { label: 'Memberships', url: '/memberships.html' },
        ],
        footerText: 'PulseForm Movement Lab.',
        footerLinks: [{ label: 'Schedule', url: '/schedule.html' }],
        bookingServices: [
          { id: 'fit-1', name: 'Intro Strength Assessment', durationMin: 60, price: 20, description: '1-on-1 mobility screen and barbell basics.' },
        ],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'PulseForm Movement Lab',
            description: 'Coached strength and longevity training.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Train with intent, move without pain', subtitle: 'Capped 10-person coaching sessions for kettlebells, Olympic lifting, and mobility.', buttonLabel: 'Book Trial Class', buttonUrl: '/memberships.html', image: 'https://picsum.photos/seed/gym-fit/800/600' }),
              blk('StatsCounter'),
              blk('Features'),
            ],
          },
          {
            idKey: 'schedule',
            name: 'Schedule',
            slug: 'schedule',
            title: 'Class Schedule | PulseForm',
            description: 'Weekly timetable.',
            blocks: [blk('Heading', { text: 'Weekly Class Timetable', level: 'h1' }), blk('Table', { headers: ['Time', 'Mon/Wed/Fri', 'Tue/Thu'], rows: [['07:00', 'Strength Foundations', 'Mobility & Core'], ['18:30', 'Kettlebell Conditioning', 'Barbell Technique']] })],
          },
          {
            idKey: 'coaches',
            name: 'Coaches',
            slug: 'coaches',
            title: 'Coaches | PulseForm',
            description: 'Certified trainers.',
            blocks: [blk('Heading', { text: 'Coaching Team', level: 'h1' }), blk('TeamMemberCard'), blk('RatingStars')],
          },
          {
            idKey: 'memberships',
            name: 'Memberships',
            slug: 'memberships',
            title: 'Memberships | PulseForm',
            description: 'Passes and intro booking.',
            blocks: [blk('Heading', { text: 'Passes & Trial Booking', level: 'h1' }), blk('Pricing'), blk('Booking')],
          },
        ],
      }),
  },

  // 20. Education Institute
  {
    id: 'tpl-education',
    name: 'Nalanda Design Academy',
    category: 'Local Services',
    description: 'Education institute and cohort school with curriculum syllabus, faculty, student portal, and admissions form.',
    tags: ['education', 'school', 'academy', 'courses'],
    version: '1.0.0',
    pageNames: ['Home', 'Programs', 'Faculty', 'Admissions'],
    features: ['Curriculum Accordion', 'Admissions Stepper', 'Student Portal'],
    accentColor: '#0369a1',
    backgroundColor: '#f8fafc',
    surfaceColor: '#ffffff',
    textColor: '#0f172a',
    headingFont: 'Merriweather',
    bodyFont: 'Plus Jakarta Sans',
    build: () =>
      buildBlueprintProject({
        siteName: 'Nalanda Academy',
        category: 'Local Services',
        description: 'Cohort-based courses in architecture, design, and coding.',
        theme: { primary: '#0369a1', background: '#f8fafc', surface: '#ffffff', text: '#0f172a', muted: '#475569', radius: 8, font: 'Plus Jakarta Sans', headingFont: 'Merriweather' },
        navBrand: 'Nalanda Academy',
        navLinks: [
          { label: 'Home', url: '/' },
          { label: 'Programs', url: '/programs.html' },
          { label: 'Faculty', url: '/faculty.html' },
          { label: 'Admissions', url: '/admissions.html' },
        ],
        footerText: 'Nalanda Design & Computing Academy.',
        footerLinks: [{ label: 'Programs', url: '/programs.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'Nalanda Design Academy',
            description: 'Studio-based cohorts for practicing designers and engineers.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Learn by shipping real studio projects', subtitle: '12-week mentor-led cohorts combining critique, systems thinking, and live demos.', buttonLabel: 'View Programs', buttonUrl: '/programs.html', image: 'https://picsum.photos/seed/academy/800/600' }),
              blk('StatsCounter'),
              blk('Testimonial'),
            ],
          },
          {
            idKey: 'programs',
            name: 'Programs',
            slug: 'programs',
            title: 'Programs | Nalanda Academy',
            description: 'Syllabi and tuition.',
            blocks: [blk('Heading', { text: 'Cohort Syllabi', level: 'h1' }), blk('Accordion'), blk('Pricing')],
          },
          {
            idKey: 'faculty',
            name: 'Faculty',
            slug: 'faculty',
            title: 'Faculty | Nalanda Academy',
            description: 'Visiting practitioners.',
            blocks: [blk('Heading', { text: 'Faculty & Mentors', level: 'h1' }), blk('TeamMemberCard'), blk('MemberPortal')],
          },
          {
            idKey: 'admissions',
            name: 'Admissions',
            slug: 'admissions',
            title: 'Admissions | Nalanda Academy',
            description: 'Apply for next intake.',
            blocks: [blk('Heading', { text: 'Cohort Admissions', level: 'h1' }), blk('Stepper'), blk('Form')],
          },
        ],
      }),
  },

  // 21. Fashion Store (Commerce Demo)
  {
    id: 'tpl-fashion-store',
    name: 'Vastra Linen Atelier',
    category: 'Commerce Demonstration',
    description: 'Apparel storefront demo with lookbook gallery, product catalog grid, sizing FAQ, and cart drawer.',
    tags: ['fashion', 'apparel', 'ecommerce', 'storefront'],
    version: '1.0.0',
    pageNames: ['Shop', 'Lookbook', 'Care Guide', 'Contact'],
    features: ['Product Catalog Demo', 'Lookbook Grid', 'Local Cart Drawer'],
    accentColor: '#292524',
    backgroundColor: '#fafaf9',
    surfaceColor: '#ffffff',
    textColor: '#1c1917',
    headingFont: 'Playfair Display',
    bodyFont: 'DM Sans',
    build: () =>
      buildBlueprintProject({
        siteName: 'Vastra Linen',
        category: 'Commerce Demonstration',
        description: 'Handloomed linen apparel demonstration storefront.',
        showCart: true,
        theme: { primary: '#292524', background: '#fafaf9', surface: '#ffffff', text: '#1c1917', muted: '#78716c', radius: 2, font: 'DM Sans', headingFont: 'Playfair Display' },
        navBrand: 'VASTRA',
        navLinks: [
          { label: 'Shop', url: '/' },
          { label: 'Lookbook', url: '/lookbook.html' },
          { label: 'Care Guide', url: '/care.html' },
          { label: 'Contact', url: '/contact.html' },
        ],
        footerText: 'Vastra Linen Atelier (Local Storefront Demonstration).',
        footerLinks: [{ label: 'Care Guide', url: '/care.html' }],
        products: [
          { id: 'vs-1', title: 'Oversized Indigo Shirt', slug: 'indigo-shirt', description: '100% breathable European flax linen.', price: 94, currency: '$', sku: 'VS-IND-01', stock: 16, category: 'Shirts', image: 'https://picsum.photos/seed/linen-shirt/800/600', variants: [{ id: 's', name: 'S', stock: 5 }, { id: 'm', name: 'M', stock: 11 }], active: true },
          { id: 'vs-2', title: 'Pleated Wide Trouser', slug: 'pleated-trouser', description: 'Relaxed drape in undyed oat linen.', price: 118, currency: '$', sku: 'VS-TRS-02', stock: 10, category: 'Trousers', image: 'https://picsum.photos/seed/linen-pant/800/600', variants: [{ id: 'm', name: 'M', stock: 10 }], active: true },
        ],
        pages: [
          {
            idKey: 'home',
            name: 'Shop',
            slug: 'index',
            title: 'Vastra Linen Atelier',
            description: 'Small-batch handloomed linen essentials.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Breathable linen for warm seasons', subtitle: 'Natural dyes, French seams, and timeless silhouettes.', buttonLabel: 'Browse Catalog', buttonUrl: '#shop', image: 'https://picsum.photos/seed/linen-hero/800/600' }),
              blk('ProductGrid', { title: 'New Arrivals', columns: 3 }),
              blk('Newsletter'),
            ],
          },
          {
            idKey: 'lookbook',
            name: 'Lookbook',
            slug: 'lookbook',
            title: 'Lookbook | Vastra Linen',
            description: 'Monsoon collection imagery.',
            blocks: [blk('Heading', { text: 'Seasonal Lookbook', level: 'h1' }), blk('MasonryGallery')],
          },
          {
            idKey: 'care',
            name: 'Care Guide',
            slug: 'care',
            title: 'Garment Care | Vastra Linen',
            description: 'Washing and sizing guidance.',
            blocks: [blk('Heading', { text: 'Fabric Care & Sizing', level: 'h1' }), blk('Table'), blk('FAQ')],
          },
          {
            idKey: 'contact',
            name: 'Contact',
            slug: 'contact',
            title: 'Contact | Vastra Linen',
            description: 'Showroom inquiries.',
            blocks: [blk('Heading', { text: 'Showroom & Orders', level: 'h1' }), blk('Form')],
          },
        ],
      }),
  },

  // 22. Product Showcase (Hardware)
  {
    id: 'tpl-product-showcase',
    name: 'Monochrome Audio M1',
    category: 'Commerce Demonstration',
    description: 'Single-flagship hardware product showcase with technical specs, acoustic gallery, comparison, and pre-order.',
    tags: ['hardware', 'product', 'audio', 'showcase'],
    version: '1.0.0',
    pageNames: ['Overview', 'Specs', 'Reviews', 'Order'],
    features: ['Flagship Product Hero', 'Spec Comparison', 'Demo Cart'],
    accentColor: '#18181b',
    backgroundColor: '#f4f4f5',
    surfaceColor: '#ffffff',
    textColor: '#18181b',
    headingFont: 'Space Grotesk',
    bodyFont: 'Inter',
    build: () =>
      buildBlueprintProject({
        siteName: 'Monochrome Audio',
        category: 'Commerce Demonstration',
        description: 'Reference desktop studio monitor showcase.',
        showCart: true,
        theme: { primary: '#18181b', accent: '#ef4444', background: '#f4f4f5', surface: '#ffffff', text: '#18181b', muted: '#52525b', radius: 6, font: 'Inter', headingFont: 'Space Grotesk' },
        navBrand: 'MONOCHROME',
        navLinks: [
          { label: 'M1 Monitor', url: '/' },
          { label: 'Specs', url: '/specs.html' },
          { label: 'Reviews', url: '/reviews.html' },
          { label: 'Order', url: '/order.html' },
        ],
        footerText: 'Monochrome Audio Instruments.',
        footerLinks: [{ label: 'Specs', url: '/specs.html' }],
        products: [
          { id: 'ma-1', title: 'M1 Nearfield Monitor (Pair)', slug: 'm1-monitor', description: 'CNC aluminum enclosure with class-D bi-amplification.', price: 690, currency: '$', sku: 'MA-M1-PR', stock: 15, category: 'Audio', image: 'https://picsum.photos/seed/speaker-m1/800/600', variants: [{ id: 'blk', name: 'Anodized Black', stock: 15 }], active: true },
        ],
        pages: [
          {
            idKey: 'home',
            name: 'Overview',
            slug: 'index',
            title: 'Monochrome Audio M1',
            description: 'Flat response studio monitors machined from solid aluminum.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Reference acoustics on any desk', subtitle: '42Hz to 28kHz linear response inside a compact CNC-milled unibody.', buttonLabel: 'Configure & Order', buttonUrl: '/order.html', image: 'https://picsum.photos/seed/audio-hero/800/600' }),
              blk('StatsCounter'),
              blk('Gallery'),
            ],
          },
          {
            idKey: 'specs',
            name: 'Specs',
            slug: 'specs',
            title: 'Technical Specs | Monochrome M1',
            description: 'Driver, DSP, and I/O specifications.',
            blocks: [blk('Heading', { text: 'Acoustic Specifications', level: 'h1' }), blk('Table'), blk('ComparisonTable')],
          },
          {
            idKey: 'reviews',
            name: 'Reviews',
            slug: 'reviews',
            title: 'Reviews | Monochrome M1',
            description: 'Engineer impressions.',
            blocks: [blk('Heading', { text: 'Mastering Engineer Notes', level: 'h1' }), blk('RatingStars'), blk('Testimonial')],
          },
          {
            idKey: 'order',
            name: 'Order',
            slug: 'order',
            title: 'Order M1 | Monochrome Audio',
            description: 'Demo product purchase.',
            blocks: [blk('Heading', { text: 'Order M1 Monitor', level: 'h1' }), blk('ProductGrid')],
          },
        ],
      }),
  },

  // 23. Digital Product Website
  {
    id: 'tpl-digital-product',
    name: 'GridSystem UI Kit',
    category: 'Commerce Demonstration',
    description: 'Digital product & design-kit storefront with live component preview, license tiers, and instant demo download.',
    tags: ['digital', 'uikit', 'download', 'templates'],
    version: '1.0.0',
    pageNames: ['Home', 'Inside Kit', 'Licensing', 'FAQ'],
    features: ['Digital Product Catalog', 'License Tiers', 'Interactive Tabs'],
    accentColor: '#2563eb',
    backgroundColor: '#f8fafc',
    surfaceColor: '#ffffff',
    textColor: '#0f172a',
    headingFont: 'Plus Jakarta Sans',
    bodyFont: 'Inter',
    build: () =>
      buildBlueprintProject({
        siteName: 'GridSystem UI Kit',
        category: 'Commerce Demonstration',
        description: '400+ accessible tokens and React primitives.',
        showCart: true,
        theme: { primary: '#2563eb', background: '#f8fafc', surface: '#ffffff', text: '#0f172a', muted: '#64748b', radius: 10, font: 'Inter', headingFont: 'Plus Jakarta Sans' },
        navBrand: 'GridSystem',
        navLinks: [
          { label: 'Overview', url: '/' },
          { label: 'Inside Kit', url: '/inside.html' },
          { label: 'Licensing', url: '/licensing.html' },
          { label: 'FAQ', url: '/faq.html' },
        ],
        footerText: 'GridSystem Design Engineering Assets.',
        footerLinks: [{ label: 'Licensing', url: '/licensing.html' }],
        products: [
          { id: 'dg-1', title: 'GridSystem Pro License (ZIP)', slug: 'gridsystem-pro', description: 'Figma variables + TypeScript token compiler.', price: 79, currency: '$', sku: 'GS-PRO', stock: 999, category: 'Digital', image: 'https://picsum.photos/seed/uikit/800/600', variants: [], isDigital: true, digitalFileName: 'gridsystem-tokens.json', digitalFileContent: '{"tokens":{"radius":8}}', active: true },
        ],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'GridSystem UI Kit',
            description: 'Production-tested design tokens and components.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Ship consistent interfaces in half the time', subtitle: 'Semantic tokens, WCAG-checked palettes, and keyboard-complete primitives.', buttonLabel: 'Get the Kit', buttonUrl: '/licensing.html', image: 'https://picsum.photos/seed/uikit-hero/800/600' }),
              blk('ProductGrid'),
            ],
          },
          {
            idKey: 'inside',
            name: 'Inside Kit',
            slug: 'inside',
            title: 'What Is Inside | GridSystem',
            description: 'Token and component inventory.',
            blocks: [blk('Heading', { text: 'Included Libraries', level: 'h1' }), blk('Tabs'), blk('Gallery')],
          },
          {
            idKey: 'licensing',
            name: 'Licensing',
            slug: 'licensing',
            title: 'Licensing | GridSystem',
            description: 'Solo and team licenses.',
            blocks: [blk('Heading', { text: 'Team & Solo Licensing', level: 'h1' }), blk('Pricing')],
          },
          {
            idKey: 'faq',
            name: 'FAQ',
            slug: 'faq',
            title: 'FAQ | GridSystem',
            description: 'Common licensing questions.',
            blocks: [blk('Heading', { text: 'Frequently Asked Questions', level: 'h1' }), blk('FAQ')],
          },
        ],
      }),
  },

  // 24. Event Website
  {
    id: 'tpl-event',
    name: 'CraftConf 2026',
    category: 'Event & Community',
    description: 'Multi-track tech & design conference site with countdown timer, speaker cards, schedule table, and ticket tiers.',
    tags: ['event', 'conference', 'summit', 'tickets'],
    version: '1.0.0',
    pageNames: ['Home', 'Speakers', 'Schedule', 'Tickets'],
    features: ['Event Countdown', 'Speaker Roster', 'Track Schedule'],
    accentColor: '#9333ea',
    backgroundColor: '#0f0a1a',
    surfaceColor: '#1a122b',
    textColor: '#f8fafc',
    headingFont: 'Space Grotesk',
    bodyFont: 'Plus Jakarta Sans',
    build: () =>
      buildBlueprintProject({
        siteName: 'CraftConf 2026',
        category: 'Event & Community',
        description: 'Two-day conference on web craft and local-first software.',
        theme: { primary: '#9333ea', background: '#0f0a1a', surface: '#1a122b', text: '#f8fafc', muted: '#c4b5fd', border: '#2e1f4d', radius: 10, font: 'Plus Jakarta Sans', headingFont: 'Space Grotesk' },
        navBrand: 'CRAFTCONF 26',
        navLinks: [
          { label: 'Overview', url: '/' },
          { label: 'Speakers', url: '/speakers.html' },
          { label: 'Schedule', url: '/schedule.html' },
          { label: 'Tickets', url: '/tickets.html' },
        ],
        footerText: 'CraftConf 2026 — Pune & Livestream.',
        footerLinks: [{ label: 'Schedule', url: '/schedule.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'CraftConf 2026',
            description: 'November 14-15, 2026.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'CraftConf 2026: Local-First & Visual Tools', subtitle: 'Two days of engineering talks, live studio critiques, and hands-on workshops.', buttonLabel: 'Reserve Tickets', buttonUrl: '/tickets.html', image: 'https://picsum.photos/seed/conf-stage/800/600' }),
              blk('Countdown', { title: 'Doors Open In' }),
              blk('EventCard'),
            ],
          },
          {
            idKey: 'speakers',
            name: 'Speakers',
            slug: 'speakers',
            title: 'Speakers | CraftConf',
            description: 'Keynote and workshop speakers.',
            blocks: [blk('Heading', { text: 'Featured Speakers', level: 'h1' }), blk('TeamMemberCard')],
          },
          {
            idKey: 'schedule',
            name: 'Schedule',
            slug: 'schedule',
            title: 'Schedule | CraftConf',
            description: 'Two-day agenda.',
            blocks: [blk('Heading', { text: 'Conference Agenda', level: 'h1' }), blk('Table')],
          },
          {
            idKey: 'tickets',
            name: 'Tickets',
            slug: 'tickets',
            title: 'Tickets | CraftConf',
            description: 'Individual and group passes.',
            blocks: [blk('Heading', { text: 'Passes & Workshops', level: 'h1' }), blk('Pricing'), blk('Form')],
          },
        ],
      }),
  },

  // 25. Nonprofit Website
  {
    id: 'tpl-nonprofit',
    name: 'Sahyadri Watershed Trust',
    category: 'Event & Community',
    description: 'Environmental nonprofit website with impact counters, annual reports download, volunteer signup, and field updates.',
    tags: ['nonprofit', 'ngo', 'impact', 'volunteer'],
    version: '1.0.0',
    pageNames: ['Home', 'Programs', 'Impact Reports', 'Volunteer'],
    features: ['Impact Metrics', 'Annual Report Download', 'Volunteer Form'],
    accentColor: '#15803d',
    backgroundColor: '#f7fee7',
    surfaceColor: '#ffffff',
    textColor: '#14532d',
    headingFont: 'Merriweather',
    bodyFont: 'IBM Plex Sans',
    build: () =>
      buildBlueprintProject({
        siteName: 'Sahyadri Watershed Trust',
        category: 'Event & Community',
        description: 'Community-led rainwater harvesting and native reforestation.',
        theme: { primary: '#15803d', background: '#f7fee7', surface: '#ffffff', text: '#14532d', muted: '#3f6212', radius: 8, font: 'IBM Plex Sans', headingFont: 'Merriweather' },
        navBrand: 'Watershed Trust',
        navLinks: [
          { label: 'Mission', url: '/' },
          { label: 'Programs', url: '/programs.html' },
          { label: 'Reports', url: '/reports.html' },
          { label: 'Volunteer', url: '/volunteer.html' },
        ],
        footerText: 'Sahyadri Watershed Trust — Registered Public Charitable Trust.',
        footerLinks: [{ label: 'Reports', url: '/reports.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'Sahyadri Watershed Trust',
            description: 'Restoring seasonal streams with village gram sabhas.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Restoring village watersheds through community stewardship', subtitle: 'Check dams, native tree belts, and farmer water budgeting across 64 villages.', buttonLabel: 'Join Field Work', buttonUrl: '/volunteer.html', image: 'https://picsum.photos/seed/forest-water/800/600' }),
              blk('StatsCounter', { items: [{ value: '64', label: 'Partner villages' }, { value: '180k', label: 'Native saplings' }, { value: '100%', label: 'Public audited accounts' }] }),
            ],
          },
          {
            idKey: 'programs',
            name: 'Programs',
            slug: 'programs',
            title: 'Field Programs | Watershed Trust',
            description: 'Water and soil restoration.',
            blocks: [blk('Heading', { text: 'Field Programs', level: 'h1' }), blk('Features'), blk('Timeline')],
          },
          {
            idKey: 'reports',
            name: 'Impact Reports',
            slug: 'reports',
            title: 'Impact Reports | Watershed Trust',
            description: 'Audited financials and ecological data.',
            blocks: [blk('Heading', { text: 'Annual Transparency Reports', level: 'h1' }), blk('FileDownload'), blk('ProgressBar')],
          },
          {
            idKey: 'volunteer',
            name: 'Volunteer',
            slug: 'volunteer',
            title: 'Volunteer | Watershed Trust',
            description: 'Sign up for weekend ecological surveys.',
            blocks: [blk('Heading', { text: 'Volunteer With Our Field Team', level: 'h1' }), blk('Form')],
          },
        ],
      }),
  },

  // 26. Community Website
  {
    id: 'tpl-community',
    name: 'Local Makers Guild',
    category: 'Event & Community',
    description: 'Open workshop & member community hub with events calendar, workshop safety FAQ, member portal, and join form.',
    tags: ['community', 'makerspace', 'guild', 'club'],
    version: '1.0.0',
    pageNames: ['Home', 'Events', 'Member Hub', 'Join'],
    features: ['Member Portal', 'Event Cards', 'Community Rules FAQ'],
    accentColor: '#0d9488',
    backgroundColor: '#f0fdfa',
    surfaceColor: '#ffffff',
    textColor: '#134e4a',
    headingFont: 'Space Grotesk',
    bodyFont: 'DM Sans',
    build: () =>
      buildBlueprintProject({
        siteName: 'Local Makers Guild',
        category: 'Event & Community',
        description: 'Shared woodworking, electronics, and printmaking space.',
        theme: { primary: '#0d9488', background: '#f0fdfa', surface: '#ffffff', text: '#134e4a', muted: '#115e59', radius: 10, font: 'DM Sans', headingFont: 'Space Grotesk' },
        navBrand: 'Makers Guild',
        navLinks: [
          { label: 'Home', url: '/' },
          { label: 'Events', url: '/events.html' },
          { label: 'Member Hub', url: '/members.html' },
          { label: 'Join', url: '/join.html' },
        ],
        footerText: 'Local Makers Guild Cooperative.',
        footerLinks: [{ label: 'Events', url: '/events.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'Local Makers Guild',
            description: 'Shared tools, weekend repair cafes, and peer workshops.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'A shared workshop for curious hands', subtitle: 'Access CNC routers, soldering benches, screen-printing presses, and weekly repair nights.', buttonLabel: 'Upcoming Events', buttonUrl: '/events.html', image: 'https://picsum.photos/seed/makerspace/800/600' }),
              blk('Features'),
            ],
          },
          {
            idKey: 'events',
            name: 'Events',
            slug: 'events',
            title: 'Events | Local Makers Guild',
            description: 'Workshops and repair cafes.',
            blocks: [blk('Heading', { text: 'Upcoming Guild Nights', level: 'h1' }), blk('EventCard'), blk('BusinessHours')],
          },
          {
            idKey: 'members',
            name: 'Member Hub',
            slug: 'members',
            title: 'Member Hub | Local Makers Guild',
            description: 'Member directory and safety orientation.',
            blocks: [blk('Heading', { text: 'Member Portal', level: 'h1' }), blk('MemberPortal'), blk('FAQ')],
          },
          {
            idKey: 'join',
            name: 'Join',
            slug: 'join',
            title: 'Join Guild | Local Makers Guild',
            description: 'Apply for workshop access.',
            blocks: [blk('Heading', { text: 'Become a Guild Member', level: 'h1' }), blk('Pricing'), blk('Form')],
          },
        ],
      }),
  },

  // 27. Legal / Law Practice
  {
    id: 'tpl-legal',
    name: 'Desai & Associates Legal',
    category: 'Business',
    description: 'Boutique corporate and IP law practice website with practice areas, partner profiles, disclaimers, and consultation.',
    tags: ['legal', 'law', 'advisory', 'b2b'],
    version: '1.0.0',
    pageNames: ['Home', 'Practice Areas', 'Attorneys', 'Contact'],
    features: ['Structured Practice List', 'Attorney Profiles', 'Consultation Booking'],
    accentColor: '#1e293b',
    backgroundColor: '#f8fafc',
    surfaceColor: '#ffffff',
    textColor: '#0f172a',
    headingFont: 'Merriweather',
    bodyFont: 'IBM Plex Sans',
    build: () =>
      buildBlueprintProject({
        siteName: 'Desai & Associates',
        category: 'Business',
        description: 'Technology contracts, privacy compliance, and IP counsel.',
        theme: { primary: '#1e293b', background: '#f8fafc', surface: '#ffffff', text: '#0f172a', muted: '#475569', radius: 4, font: 'IBM Plex Sans', headingFont: 'Merriweather' },
        navBrand: 'Desai & Associates',
        navLinks: [
          { label: 'Home', url: '/' },
          { label: 'Practices', url: '/practices.html' },
          { label: 'Attorneys', url: '/attorneys.html' },
          { label: 'Contact', url: '/contact.html' },
        ],
        footerText: 'Desai & Associates — Informational only; not legal advice.',
        footerLinks: [{ label: 'Practices', url: '/practices.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'Desai & Associates — Tech & IP Counsel',
            description: 'Practical legal counsel for software teams.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Clear counsel for technology and intellectual property', subtitle: 'Commercial SaaS agreements, open-source compliance, and cross-border privacy.', buttonLabel: 'Practice Areas', buttonUrl: '/practices.html', image: 'https://picsum.photos/seed/legal-books/800/600' }),
              blk('BenefitList'),
            ],
          },
          {
            idKey: 'practices',
            name: 'Practice Areas',
            slug: 'practices',
            title: 'Practice Areas | Desai & Associates',
            description: 'Core legal disciplines.',
            blocks: [blk('Heading', { text: 'Practice Areas', level: 'h1' }), blk('Accordion')],
          },
          {
            idKey: 'attorneys',
            name: 'Attorneys',
            slug: 'attorneys',
            title: 'Attorneys | Desai & Associates',
            description: 'Partners and counsel.',
            blocks: [blk('Heading', { text: 'Partners', level: 'h1' }), blk('TeamMemberCard')],
          },
          {
            idKey: 'contact',
            name: 'Contact',
            slug: 'contact',
            title: 'Contact | Desai & Associates',
            description: 'Schedule an intake call.',
            blocks: [blk('Heading', { text: 'Initial Intake', level: 'h1' }), blk('AlertBanner'), blk('Form')],
          },
        ],
      }),
  },

  // 28. Architecture Practice
  {
    id: 'tpl-architecture',
    name: 'KalaVastu Architects',
    category: 'Agency',
    description: 'Contemporary architectural studio with spatial monograph pages, material studies, awards, and studio contact.',
    tags: ['architecture', 'spatial', 'studio', 'design'],
    version: '1.0.0',
    pageNames: ['Home', 'Monographs', 'Studio', 'Contact'],
    features: ['Architectural Grid', 'Material Studies', 'Studio Map'],
    accentColor: '#3f3f46',
    backgroundColor: '#f4f4f5',
    surfaceColor: '#ffffff',
    textColor: '#18181b',
    headingFont: 'Space Grotesk',
    bodyFont: 'IBM Plex Sans',
    build: () =>
      buildBlueprintProject({
        siteName: 'KalaVastu Architects',
        category: 'Agency',
        description: 'Passive-cooling residential and civic architecture.',
        theme: { primary: '#3f3f46', background: '#f4f4f5', surface: '#ffffff', text: '#18181b', muted: '#52525b', radius: 0, font: 'IBM Plex Sans', headingFont: 'Space Grotesk' },
        navBrand: 'KALAVASTU',
        navLinks: [
          { label: 'Works', url: '/' },
          { label: 'Monographs', url: '/monographs.html' },
          { label: 'Studio', url: '/studio.html' },
          { label: 'Contact', url: '/contact.html' },
        ],
        footerText: 'KalaVastu Architecture & Urbanism.',
        footerLinks: [{ label: 'Monographs', url: '/monographs.html' }],
        pages: [
          {
            idKey: 'home',
            name: 'Home',
            slug: 'index',
            title: 'KalaVastu Architects',
            description: 'Climate-responsive civic and residential buildings.',
            isHomepage: true,
            blocks: [
              blk('Hero', { title: 'Architecture shaped by climate and local stone', subtitle: 'Passive thermal mass, shaded courtyards, and enduring civic spaces.', buttonLabel: 'View Monographs', buttonUrl: '/monographs.html', image: 'https://picsum.photos/seed/arch-stone/800/600' }),
              blk('Gallery', { columns: 3 }),
            ],
          },
          {
            idKey: 'mono',
            name: 'Monographs',
            slug: 'monographs',
            title: 'Monographs | KalaVastu',
            description: 'Built works.',
            blocks: [blk('Heading', { text: 'Built Works', level: 'h1' }), blk('CaseStudyCard'), blk('MasonryGallery')],
          },
          {
            idKey: 'studio',
            name: 'Studio',
            slug: 'studio',
            title: 'Studio | KalaVastu',
            description: 'Ethos and team.',
            blocks: [blk('Heading', { text: 'Practice & Ethos', level: 'h1' }), blk('Timeline'), blk('LocationCard')],
          },
          {
            idKey: 'contact',
            name: 'Contact',
            slug: 'contact',
            title: 'Contact | KalaVastu',
            description: 'Commission inquiries.',
            blocks: [blk('Heading', { text: 'Commission a Project', level: 'h1' }), blk('Form'), blk('Map')],
          },
        ],
      }),
  },
];

export const FULL_SITE_TEMPLATES: FullSiteTemplateEntry[] = [
  ...PRESERVED_EXISTING_TEMPLATES,
  ...NEW_FULL_SITE_TEMPLATES,
];

export const FULL_SITE_TEMPLATE_CATEGORIES: Array<'All' | FullSiteTemplateCategory> = [
  'All',
  'Personal & Portfolio',
  'Business',
  'SaaS & Technology',
  'Agency',
  'Blog & Content',
  'Local Services',
  'Commerce Demonstration',
  'Event & Community',
];

export function findFullSiteTemplate(templateId: string): FullSiteTemplateEntry | undefined {
  return FULL_SITE_TEMPLATES.find((t) => t.id === templateId);
}
