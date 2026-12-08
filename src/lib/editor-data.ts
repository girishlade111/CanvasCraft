import type {
  BlockType,
  ComponentStyle,
  EditorComponent,
  SitePage,
  SiteProject,
  SiteTheme,
} from './editor-types';
import { blockRegistry } from '@/editor/registry';
import { cloneDefaultBreakpoints } from '@/editor/responsive/breakpoints/breakpoint-engine';

export const uid = (prefix = 'b') =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'page';

export const fontLibrary = [
  'IBM Plex Sans',
  'Inter',
  'Plus Jakarta Sans',
  'DM Sans',
  'Space Grotesk',
  'Playfair Display',
  'Lora',
  'Merriweather',
  'JetBrains Mono',
  'Noto Sans Devanagari',
];

export const themePresets: { id: string; name: string; theme: Partial<SiteTheme> }[] = [
  {
    id: 'editorial-light',
    name: 'Editorial Light',
    theme: {
      primary: '#1b6c80',
      secondary: '#374151',
      accent: '#0f766e',
      background: '#f9fbfc',
      surface: '#ffffff',
      text: '#131416',
      muted: '#5d5f60',
      border: '#e5e7eb',
      radius: 8,
      font: 'IBM Plex Sans',
      headingFont: 'IBM Plex Sans',
      buttonStyle: 'solid',
      shadowDepth: 'flat',
    },
  },
  {
    id: 'obsidian-dark',
    name: 'Obsidian Dark',
    theme: {
      primary: '#38bdf8',
      secondary: '#94a3b8',
      accent: '#22d3ee',
      background: '#0b0f14',
      surface: '#121821',
      text: '#f1f5f9',
      muted: '#94a3b8',
      border: '#1e293b',
      radius: 10,
      font: 'Inter',
      headingFont: 'Space Grotesk',
      buttonStyle: 'solid',
      shadowDepth: 'soft',
    },
  },
  {
    id: 'warm-atelier',
    name: 'Warm Atelier',
    theme: {
      primary: '#9a3412',
      secondary: '#78350f',
      accent: '#c2410c',
      background: '#faf7f2',
      surface: '#ffffff',
      text: '#1c1917',
      muted: '#78716c',
      border: '#e7e5e4',
      radius: 4,
      font: 'DM Sans',
      headingFont: 'Playfair Display',
      buttonStyle: 'solid',
      shadowDepth: 'flat',
    },
  },
  {
    id: 'emerald-saas',
    name: 'Emerald SaaS',
    theme: {
      primary: '#059669',
      secondary: '#065f46',
      accent: '#10b981',
      background: '#f8fafc',
      surface: '#ffffff',
      text: '#0f172a',
      muted: '#64748b',
      border: '#e2e8f0',
      radius: 12,
      font: 'Plus Jakarta Sans',
      headingFont: 'Plus Jakarta Sans',
      buttonStyle: 'pill',
      shadowDepth: 'crisp',
    },
  },
  {
    id: 'brutalist-mono',
    name: 'Mono Studio',
    theme: {
      primary: '#111827',
      secondary: '#4b5563',
      accent: '#dc2626',
      background: '#f5f5f4',
      surface: '#ffffff',
      text: '#111827',
      muted: '#525252',
      border: '#111827',
      radius: 0,
      font: 'IBM Plex Sans',
      headingFont: 'Space Grotesk',
      buttonStyle: 'outline',
      shadowDepth: 'flat',
    },
  },
];

export const defaultTheme: SiteTheme = {
  primary: '#1b6c80',
  secondary: '#374151',
  accent: '#0f766e',
  background: '#f9fbfc',
  surface: '#ffffff',
  text: '#131416',
  muted: '#5d5f60',
  border: '#e5e7eb',
  radius: 8,
  maxWidth: 1120,
  font: 'IBM Plex Sans',
  headingFont: 'IBM Plex Sans',
  baseFontSize: 16,
  buttonStyle: 'solid',
  shadowDepth: 'flat',
};

const pic = (seed: string) => `https://picsum.photos/seed/${seed}/800/600`;

/** Backwards-compatible derived lookup tables backed by canonical blockRegistry. */
export const defaultProps: Record<BlockType, Record<string, unknown>> = Object.fromEntries(
  blockRegistry.list().map((def) => [def.type, def.defaultProps as unknown as Record<string, unknown>])
) as Record<BlockType, Record<string, unknown>>;

export const defaultStyles: Record<BlockType, ComponentStyle> = Object.fromEntries(
  blockRegistry.list().map((def) => [def.type, def.defaultStyles])
) as Record<BlockType, ComponentStyle>;

export const blockDefs: {
  type: BlockType;
  label: string;
  tile: string;
  group: string;
  note: string;
  isContainer?: boolean;
}[] = blockRegistry.list().map((def) => ({
  type: def.type,
  label: def.displayName,
  tile: def.tile,
  group: def.category,
  note: def.description,
  ...(def.capabilities.isContainer ? { isContainer: true } : {}),
}));

export const makeBlock = (type: BlockType): EditorComponent => blockRegistry.createBlock(type, uid(type.toLowerCase()));

const seedBlock = (id: string, type: BlockType, props: Record<string, unknown> = {}): EditorComponent =>
  blockRegistry.createBlock(type, id, props);

const makePage = (
  id: string,
  name: string,
  slug: string,
  title: string,
  description: string,
  blocks: EditorComponent[]
): SitePage => ({ id, name, slug, title, description, blocks });

export const starterProject = (name = 'North & Co.', id = uid('site')): SiteProject => {
  const navBlock = seedBlock('seed-global-nav', 'Navbar');
  const footerBlock = seedBlock('seed-global-footer', 'Footer');

  return {
    id,
    version: 2,
    name,
    subdomain: slugify(name),
    activePageId: 'page-home',
    homepagePageId: 'page-home',
    theme: { ...defaultTheme },
    breakpoints: cloneDefaultBreakpoints(),
    globals: {
      syncHeader: true,
      syncFooter: true,
      headerBlock: navBlock,
      footerBlock,
    },
    pages: [
      { ...makePage('page-home', 'Home', 'index', `${name} | Everyday Ceramics`, 'Small-batch stoneware made to be used every day.', [
        structuredClone(navBlock),
        seedBlock('seed-home-hero', 'Hero'),
        seedBlock('seed-home-stats', 'StatsCounter'),
        seedBlock('seed-home-features', 'Features'),
        seedBlock('seed-home-testimonial', 'Testimonial'),
        seedBlock('seed-home-newsletter', 'Newsletter'),
        structuredClone(footerBlock),
      ]), isHomepage: true },
      makePage('page-shop', 'Shop', 'shop', `Shop | ${name}`, 'Browse ceramics and studio sets.', [
        structuredClone(navBlock),
        seedBlock('seed-shop-heading', 'Heading', { text: 'Studio Shop', level: 'h1' }),
        seedBlock('seed-shop-grid', 'ProductGrid'),
        structuredClone(footerBlock),
      ]),
      makePage('page-blog', 'Blog', 'blog', `Journal | ${name}`, 'Notes from the kiln and workshop.', [
        structuredClone(navBlock),
        seedBlock('seed-blog-heading', 'Heading', { text: 'Studio Journal', level: 'h1' }),
        seedBlock('seed-blog-feed', 'BlogFeed'),
        structuredClone(footerBlock),
      ]),
      makePage('page-about', 'About', 'about', `About | ${name}`, 'How and why we make our ceramics.', [
        structuredClone(navBlock),
        seedBlock('seed-about-heading', 'Heading', { text: 'Made slowly, on purpose', level: 'h1' }),
        seedBlock('seed-about-text', 'Text', { text: 'We throw every piece by hand in small batches. Nothing is rushed, and nothing is made to be thrown away.' }),
        seedBlock('seed-about-image', 'Image'),
        seedBlock('seed-about-booking', 'Booking'),
        structuredClone(footerBlock),
      ]),
      makePage('page-contact', 'Contact', 'contact', `Contact | ${name}`, 'Ask about a piece or commission.', [
        structuredClone(navBlock),
        seedBlock('seed-contact-heading', 'Heading', { text: 'Get in touch', level: 'h1' }),
        seedBlock('seed-contact-form', 'Form'),
        seedBlock('seed-contact-map', 'Map'),
        structuredClone(footerBlock),
      ]),
    ],
    collections: [
      {
        id: 'col-blog',
        name: 'Blog Posts',
        slug: 'blog',
        fields: [
          { id: 'cf-1', key: 'readTime', label: 'Read Time', type: 'text' },
          { id: 'cf-2', key: 'featured', label: 'Featured', type: 'boolean' },
        ],
      },
    ],
    cmsItems: [
      {
        id: 'post-1',
        collectionId: 'col-blog',
        slug: 'wood-ash-glazes',
        title: 'Why we glaze with local wood ash',
        excerpt: 'Exploring mineral variation and matte textures from reclaimed orchard wood.',
        content: '<p>Wood ash brings natural silica and iron speckles to stoneware. Every firing produces subtle warmth across rims and handles.</p><p>We wash and sieve oak ash three times before mixing our base glaze.</p>',
        coverImage: pic('ash-glaze'),
        category: 'Craft',
        tags: ['glaze', 'kiln', 'craft'],
        author: 'Aarav Kulkarni',
        published: true,
        createdAt: Date.now() - 86400000 * 5,
        updatedAt: Date.now() - 86400000 * 5,
      },
      {
        id: 'post-2',
        collectionId: 'col-blog',
        slug: 'wheel-throwing-basics',
        title: 'Centering clay without fighting it',
        excerpt: 'Three posture habits that make taller cylinders effortless.',
        content: '<p>Good wheel throwing begins with elbow anchorage and steady breath. Keep water minimal so the clay retains structural memory.</p>',
        coverImage: pic('wheel-clay'),
        category: 'Guides',
        tags: ['tutorial', 'studio'],
        author: 'Meera Joshi',
        published: true,
        createdAt: Date.now() - 86400000 * 2,
        updatedAt: Date.now() - 86400000 * 2,
      },
    ],
    products: [
      {
        id: 'prod-1',
        title: 'Daily Stoneware Mug',
        slug: 'daily-stoneware-mug',
        description: '320ml wheel-thrown mug with warm ash glaze.',
        price: 48,
        compareAtPrice: 58,
        currency: '$',
        sku: 'NC-MUG-01',
        stock: 24,
        category: 'Drinkware',
        image: pic('mug-1'),
        variants: [
          { id: 'v1', name: 'Sandstone', stock: 12, priceDelta: 0 },
          { id: 'v2', name: 'Slate Blue', stock: 12, priceDelta: 4 },
        ],
        active: true,
      },
      {
        id: 'prod-2',
        title: 'Studio Dinner Set (4 pcs)',
        slug: 'studio-dinner-set',
        description: 'Two bowls and two wide rimmed plates.',
        price: 180,
        currency: '$',
        sku: 'NC-SET-04',
        stock: 9,
        category: 'Tableware',
        image: pic('plate-set'),
        variants: [{ id: 'v3', name: 'Natural Ash', stock: 9, priceDelta: 0 }],
        active: true,
      },
      {
        id: 'prod-3',
        title: 'Kiln Glaze Formula Guide (PDF)',
        slug: 'kiln-glaze-guide',
        description: 'Digital recipe handbook with 18 cone-10 glaze formulas.',
        price: 24,
        currency: '$',
        sku: 'NC-DIG-01',
        stock: 999,
        category: 'Digital',
        image: pic('ebook-glaze'),
        variants: [],
        isDigital: true,
        digitalFileName: 'north-co-glaze-formulas.txt',
        digitalFileContent: 'North & Co. Cone 10 Glaze Handbook\n\n1. Warm Ash Glaze: 40% Feldspar, 30% Wood Ash, 20% Silica, 10% Ball Clay.\n2. Matte Satin: 45% Nepheline Syenite, 25% Whiting, 20% Kaolin, 10% Silica.\n',
        active: true,
      },
    ],
    coupons: [{ code: 'SAVE10', percentOff: 10, active: true }],
    payments: {
      razorpay: { enabled: true, keyId: 'rzp_test_demo_key', mode: 'test' },
      stripe: { enabled: true, publishableKey: 'pk_test_demo_key', mode: 'test' },
      paypal: { enabled: true, clientId: 'sb_demo_client', mode: 'sandbox' },
      taxPercent: 8,
      shippingFlat: 10,
      currency: '$',
    },
    bookingServices: [
      { id: 'srv-1', name: 'Intro Pottery Wheel Session', durationMin: 90, price: 65, description: 'Hands-on beginner wheel session with clay included.' },
      { id: 'srv-2', name: 'Private Studio Tour & Consultation', durationMin: 45, price: 0, description: 'Discuss custom restaurant tableware commissions.' },
    ],
    workflows: [
      {
        id: 'wf-1',
        name: 'Add Form Leads to Newsletter',
        enabled: true,
        trigger: 'form_submit',
        actionType: 'add_subscriber',
        actionTarget: 'default-list',
      },
      {
        id: 'wf-2',
        name: 'WhatsApp Alert on Paid Order',
        enabled: true,
        trigger: 'order_paid',
        actionType: 'whatsapp_alert',
        actionTarget: '+91-98000-00000',
        payloadTemplate: 'New order received for {{total}}',
      },
    ],
    seo: {
      sitemapEnabled: true,
      robotsTxt: 'User-agent: *\nAllow: /\nSitemap: /sitemap.xml',
      organizationName: name,
      organizationType: 'LocalBusiness',
      redirects: [],
    },
    cookies: {
      enabled: true,
      bannerText: 'We use essential cookies and local storage to remember your cart and language.',
      acceptLabel: 'Accept all',
      declineLabel: 'Essential only',
      privacyEmail: 'privacy@northandco.local',
      companyName: name,
    },
    languages: {
      defaultLang: 'en',
      enabledLangs: ['en', 'mr'],
      translations: {},
    },
    team: [
      { id: 'tm-1', name: 'Girish (Owner)', email: 'owner@canvascraft.local', role: 'admin' },
      { id: 'tm-2', name: 'Asha (Content)', email: 'editor@canvascraft.local', role: 'editor' },
      { id: 'tm-3', name: 'Rohan (Design)', email: 'design@canvascraft.local', role: 'designer' },
    ],
    activeRole: 'admin',
    customDomain: {
      domain: '',
      status: 'unverified',
      sslStatus: 'pending',
    },
    enabledPluginIds: ['plg-announcement', 'plg-whatsapp'],
    updatedAt: Date.now(),
  };
};

export interface SiteTemplateDef {
  id: string;
  name: string;
  category: 'Business' | 'SaaS' | 'E-Commerce' | 'Portfolio' | 'Booking' | 'Restaurant';
  description: string;
  build: () => SiteProject;
}

export const templatesLibrary: SiteTemplateDef[] = [
  {
    id: 'tpl-ceramics',
    name: 'North & Co. Studio',
    category: 'Business',
    description: 'Editorial craft studio with Shop, Blog, Booking, and Contact pages.',
    build: () => starterProject('North & Co.'),
  },
  {
    id: 'tpl-saas',
    name: 'PulseMetrics SaaS',
    category: 'SaaS',
    description: 'High-conversion SaaS landing page with Pricing, Stats, Tabs, FAQ, and Member Portal.',
    build: () => {
      const base = starterProject('PulseMetrics');
      base.theme = { ...defaultTheme, ...themePresets[3].theme } as SiteTheme;
      base.pages[0].blocks = [
        seedBlock(uid(), 'Navbar', { brand: 'PulseMetrics', showCart: false, links: [{ label: 'Features', url: '#features' }, { label: 'Pricing', url: '#pricing' }, { label: 'Portal', url: '/portal.html' }] }),
        seedBlock(uid(), 'Hero', { title: 'Ship faster with live product telemetry', subtitle: 'Real-time funnels, retention cohorts, and session insights without heavy SDKs.', buttonLabel: 'Start free trial', buttonUrl: '#pricing', image: pic('saas-dash') }),
        seedBlock(uid(), 'StatsCounter', { items: [{ value: '12,000+', label: 'Active teams' }, { value: '99.99%', label: 'Uptime SLA' }, { value: '18ms', label: 'Query latency' }] }),
        seedBlock(uid(), 'Features', { items: [{ title: 'Zero-config events', text: 'Track clicks and conversions automatically.' }, { title: 'Instant SQL & API', text: 'Export clean metrics to your warehouse.' }, { title: 'Privacy first', text: 'GDPR compliant cookieless mode.' }] }),
        seedBlock(uid(), 'Pricing', { plans: [{ name: 'Starter', price: '$0', features: '10k events/mo\n1 team seat\nEmail support', cta: 'Start free', url: '/portal.html', highlighted: false }, { name: 'Growth', price: '$49', features: '500k events/mo\nUnlimited seats\nA/B Testing', cta: 'Choose Growth', url: '/portal.html', highlighted: true }, { name: 'Scale', price: '$199', features: '5M events/mo\nSSO & SLA\nDedicated engineer', cta: 'Contact sales', url: '/contact.html', highlighted: false }] }),
        seedBlock(uid(), 'FAQ'),
        seedBlock(uid(), 'Footer', { text: 'Copyright 2026 PulseMetrics Inc.', links: [{ label: 'Docs', url: '/blog.html' }] }),
      ];
      base.pages.push(makePage('page-portal', 'Member Portal', 'portal', 'Customer Portal | PulseMetrics', 'Access your workspace.', [
        seedBlock(uid(), 'Navbar', { brand: 'PulseMetrics', showCart: false }),
        seedBlock(uid(), 'MemberPortal'),
        seedBlock(uid(), 'Footer'),
      ]));
      return base;
    },
  },
  {
    id: 'tpl-store',
    name: 'Kala Craft Store',
    category: 'E-Commerce',
    description: 'Modern storefront with Carousel, Product Catalog, Cart, Countdown, and Newsletter.',
    build: () => {
      const base = starterProject('Kala Craft Store');
      base.theme = { ...defaultTheme, ...themePresets[2].theme } as SiteTheme;
      base.pages[0].blocks = [
        seedBlock(uid(), 'Navbar', { brand: 'Kala Craft', showCart: true, showSearch: true }),
        seedBlock(uid(), 'Hero', { title: 'Handwoven goods for warm homes', subtitle: 'Ethically sourced textiles, brassware, and stoneware shipped worldwide.', buttonLabel: 'Shop collection', buttonUrl: '#shop', image: pic('craft-store') }),
        seedBlock(uid(), 'Countdown', { title: 'Festive Artisan Drop Ends In' }),
        seedBlock(uid(), 'ProductGrid', { title: 'Bestsellers', columns: 3, showFilter: true }),
        seedBlock(uid(), 'Popup'),
        seedBlock(uid(), 'Newsletter'),
        seedBlock(uid(), 'Footer'),
      ];
      return base;
    },
  },
  {
    id: 'tpl-agency',
    name: 'Monolith Creative',
    category: 'Portfolio',
    description: 'Dark-mode studio portfolio with Gallery, Case Studies Blog, and Lead Form.',
    build: () => {
      const base = starterProject('Monolith Creative');
      base.theme = { ...defaultTheme, ...themePresets[1].theme } as SiteTheme;
      base.pages[0].blocks = [
        seedBlock(uid(), 'Navbar', { brand: 'MONOLITH', showCart: false }),
        seedBlock(uid(), 'Hero', { title: 'Digital products with sharp craft', subtitle: 'Strategy, brand systems, and web engineering for ambitious founders.', buttonLabel: 'View work', buttonUrl: '#work', image: pic('dark-studio') }),
        seedBlock(uid(), 'Gallery', { columns: 3 }),
        seedBlock(uid(), 'BlogFeed', { title: 'Case Studies & Notes', columns: 2 }),
        seedBlock(uid(), 'Form', { title: 'Start a project' }),
        seedBlock(uid(), 'Footer'),
      ];
      return base;
    },
  },
  {
    id: 'tpl-clinic',
    name: 'Swasthya Care Clinic',
    category: 'Booking',
    description: 'Healthcare & wellness site with Appointment Booking Calendar, Services, and Map.',
    build: () => {
      const base = starterProject('Swasthya Care');
      base.bookingServices = [
        { id: 'bs-1', name: 'General Health Consultation', durationMin: 30, price: 40, description: 'In-clinic or video consultation with senior physician.' },
        { id: 'bs-2', name: 'Physiotherapy Session', durationMin: 45, price: 55, description: 'Personalized mobility and posture recovery.' },
      ];
      base.pages[0].blocks = [
        seedBlock(uid(), 'Navbar', { brand: 'Swasthya Care', showCart: false }),
        seedBlock(uid(), 'Hero', { title: 'Thoughtful care, scheduled in seconds', subtitle: 'Trusted family medicine, diagnostics, and physiotherapy under one roof.', buttonLabel: 'Book appointment', buttonUrl: '#booking', image: pic('clinic-care') }),
        seedBlock(uid(), 'Features', { items: [{ title: 'Same-day slots', text: 'Online calendar booking with instant confirmation.' }, { title: 'Digital records', text: 'Download reports from your member portal.' }, { title: 'Holistic plans', text: 'Preventive care tailored to your lifestyle.' }] }),
        seedBlock(uid(), 'Booking', { title: 'Reserve your appointment' }),
        seedBlock(uid(), 'Map', { address: 'FC Road, Pune, India' }),
        seedBlock(uid(), 'Footer'),
      ];
      return base;
    },
  },
  {
    id: 'tpl-restaurant',
    name: 'Saffron & Stone',
    category: 'Restaurant',
    description: 'Restaurant site with Menu Table, Carousel, Table Reservation Booking, and Map.',
    build: () => {
      const base = starterProject('Saffron & Stone');
      base.theme = { ...defaultTheme, ...themePresets[2].theme } as SiteTheme;
      base.bookingServices = [
        { id: 'rs-1', name: 'Dinner Table (2-4 Guests)', durationMin: 90, price: 0, description: 'Main dining room tasting menu.' },
        { id: 'rs-2', name: 'Chef Counter Experience', durationMin: 120, price: 75, description: 'Seven-course open-fire kitchen seating.' },
      ];
      base.pages[0].blocks = [
        seedBlock(uid(), 'Navbar', { brand: 'Saffron & Stone', showCart: false }),
        seedBlock(uid(), 'Hero', { title: 'Wood-fired seasonal dining', subtitle: 'Heirloom grains, coastal spices, and open-hearth cooking every evening.', buttonLabel: 'Reserve a table', buttonUrl: '#booking', image: pic('restaurant-fire') }),
        seedBlock(uid(), 'Table', { headers: ['Course', 'Dish', 'Price'], rows: [['Starter', 'Charred Corn & Curry Leaf', '$14'], ['Main', 'Smoked Paneer & Millet Flatbread', '$26'], ['Dessert', 'Cardamom Jaggery Tart', '$12']] }),
        seedBlock(uid(), 'Carousel'),
        seedBlock(uid(), 'Booking', { title: 'Book a table' }),
        seedBlock(uid(), 'Footer'),
      ];
      return base;
    },
  },
];

export type StrictMigrationResult =
  | { ok: true; project: Record<string, any>; migratedFrom: 1 | 2 }
  | { ok: false; path: string; code: string; error: string };

/**
 * Strict, non-destructive migration from supported schema versions (v1 or v2)
 * to v2. Rejects non-objects, unsupported schema versions, and missing/empty
 * pages instead of silently replacing them with starter content.
 */
export function migrateProjectStrict(raw: unknown): StrictMigrationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ok: false,
      path: '',
      code: 'INVALID_PROJECT_OBJECT',
      error: 'Project data must be a JSON object.',
    };
  }

  const input = raw as Record<string, any>;
  if (input.version !== undefined && input.version !== 1 && input.version !== 2) {
    return {
      ok: false,
      path: 'version',
      code: 'UNSUPPORTED_VERSION',
      error: `Unsupported project schema version "${String(input.version)}". Only versions 1 and 2 are supported.`,
    };
  }

  if (!Array.isArray(input.pages) || input.pages.length === 0) {
    return {
      ok: false,
      path: 'pages',
      code: 'MISSING_PAGES',
      error: 'Project must contain a non-empty pages array.',
    };
  }

  if (input.version === 2) {
    const base = starterProject(
      typeof input.name === 'string' && input.name ? input.name : 'Untitled Site',
      typeof input.id === 'string' && input.id ? input.id : uid('site')
    );
    return {
      ok: true,
      migratedFrom: 2,
      project: {
        ...base,
        ...input,
        version: 2,
        theme: input.theme && typeof input.theme === 'object' && !Array.isArray(input.theme)
          ? { ...base.theme, ...input.theme }
          : base.theme,
        globals: input.globals && typeof input.globals === 'object' && !Array.isArray(input.globals)
          ? { ...base.globals, ...input.globals }
          : base.globals,
        payments: input.payments && typeof input.payments === 'object' && !Array.isArray(input.payments)
          ? { ...base.payments, ...input.payments }
          : base.payments,
        seo: input.seo && typeof input.seo === 'object' && !Array.isArray(input.seo)
          ? { ...base.seo, ...input.seo }
          : base.seo,
        cookies: input.cookies && typeof input.cookies === 'object' && !Array.isArray(input.cookies)
          ? { ...base.cookies, ...input.cookies }
          : base.cookies,
        languages: input.languages && typeof input.languages === 'object' && !Array.isArray(input.languages)
          ? { ...base.languages, ...input.languages }
          : base.languages,
        customDomain: input.customDomain && typeof input.customDomain === 'object' && !Array.isArray(input.customDomain)
          ? { ...base.customDomain, ...input.customDomain }
          : base.customDomain,
      },
    };
  }

  // Upgrade supported v1 / unversioned legacy project to v2 without discarding block data.
  const fresh = starterProject(
    typeof input.name === 'string' && input.name ? input.name : 'Migrated Site',
    typeof input.id === 'string' && input.id ? input.id : uid('site')
  );
  const migratedPages = input.pages.map((p: any, idx: number) => {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return p;
    return {
      ...p,
      id: typeof p.id === 'string' && p.id ? p.id : uid(`page-${idx}`),
      name: typeof p.name === 'string' ? p.name : 'Page',
      slug: typeof p.slug === 'string' ? p.slug : 'page',
      title: typeof p.title === 'string' ? p.title : (typeof p.name === 'string' ? p.name : 'Page'),
      description: typeof p.description === 'string' ? p.description : '',
      blocks: p.blocks,
    };
  });
  fresh.pages = migratedPages;
  fresh.activePageId =
    typeof input.activePageId === 'string' && input.activePageId
      ? input.activePageId
      : (migratedPages[0]?.id ?? 'page-home');
  if (input.theme && typeof input.theme === 'object' && !Array.isArray(input.theme)) {
    fresh.theme = { ...fresh.theme, ...input.theme };
  }
  fresh.updatedAt = Number.isFinite(input.updatedAt) ? input.updatedAt : Date.now();
  return { ok: true, migratedFrom: 1, project: fresh };
}

export function migrateProject(raw: any): SiteProject {
  const result = migrateProjectStrict(raw);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.project as SiteProject;
}

export const findPage = (project: SiteProject, id: string) =>
  project.pages.find((page) => page.id === id) ?? project.pages[0];
