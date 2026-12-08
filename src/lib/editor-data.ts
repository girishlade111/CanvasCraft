import type {
  BlockType,
  EditorComponent,
  SitePage,
  SiteProject,
  SiteTheme,
} from './editor-types';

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

export const defaultProps: Record<BlockType, Record<string, any>> = {
  Navbar: {
    brand: 'North & Co.',
    showCart: true,
    showSearch: false,
    links: [
      { label: 'Work', url: '#work' },
      { label: 'Shop', url: '/shop.html' },
      { label: 'Blog', url: '/blog.html' },
      { label: 'About', url: '/about.html' },
      { label: 'Contact', url: '/contact.html' },
    ],
  },
  Hero: {
    title: 'Objects for daily use',
    subtitle: 'Small-batch ceramics made slowly, meant to be used every day.',
    buttonLabel: 'See the collection',
    buttonUrl: '/shop.html',
    secondaryLabel: 'Read our story',
    secondaryUrl: '/about.html',
    image: pic('hero-clay'),
  },
  Container: {
    maxWidth: '1120px',
    direction: 'column',
    gap: '16px',
    align: 'stretch',
    justify: 'flex-start',
  },
  Grid: {
    columns: 3,
    gap: '20px',
    minColWidth: '240px',
  },
  Columns: {
    ratio: '1:1',
    gap: '24px',
    stackOnMobile: true,
  },
  Heading: { text: 'A heading that says what this is', level: 'h2', align: 'left' },
  Text: { text: 'Write the copy for this section here. Keep it plain, specific and useful.', align: 'left' },
  RichText: {
    html: '<h3>Editorial story</h3><p>Use <strong>Rich Text</strong> for formatted articles, bullet lists, and inline links.</p><ul><li>Structured layout control</li><li>Clean typography scale</li></ul>',
  },
  Button: { label: 'Get in touch', url: '/contact.html', variant: 'solid' },
  Image: { src: pic('studio'), alt: 'The studio', caption: '' },
  Gallery: {
    columns: 3,
    images: [
      { src: pic('gallery-1'), alt: 'Stoneware mug' },
      { src: pic('gallery-2'), alt: 'Ash glaze vase' },
      { src: pic('gallery-3'), alt: 'Salt fired plate' },
      { src: pic('gallery-4'), alt: 'Wheel thrown bowl' },
      { src: pic('gallery-5'), alt: 'Serving dish' },
      { src: pic('gallery-6'), alt: 'Tea set' },
    ],
  },
  Carousel: {
    autoplay: false,
    slides: [
      { src: pic('slide-1'), title: 'Morning ritual', caption: 'Hand-thrown stoneware mugs' },
      { src: pic('slide-2'), title: 'Kiln firing', caption: 'Fired at 1280C in small batches' },
      { src: pic('slide-3'), title: 'Tableware', caption: 'Designed for daily meals' },
    ],
  },
  Tabs: {
    tabs: [
      { title: 'Materials', content: 'Local stoneware clay mixed with wood ash glaze for durability.' },
      { title: 'Care', content: 'Dishwasher safe and microwave safe for everyday kitchen use.' },
      { title: 'Shipping', content: 'Packed in recycled pulp and shipped within 3 business days.' },
    ],
  },
  Accordion: {
    items: [
      { question: 'Wholesale orders', answer: 'We partner with cafes and restaurants for custom table sets.' },
      { question: 'Studio visits', answer: 'Open Saturdays from 10 AM to 4 PM by appointment.' },
    ],
  },
  Table: {
    headers: ['Specification', 'Standard', 'Studio Pro'],
    rows: [
      ['Clay Body', 'White Stoneware', 'Black Basalt'],
      ['Firing Temp', '1260 C', '1300 C'],
      ['Lead Time', '5 days', '10 days'],
    ],
  },
  Map: {
    address: 'Pune, Maharashtra, India',
    zoom: 13,
    height: 320,
  },
  SocialIcons: {
    align: 'left',
    links: [
      { platform: 'Instagram', url: 'https://instagram.com' },
      { platform: 'YouTube', url: 'https://youtube.com' },
      { platform: 'X', url: 'https://x.com' },
      { platform: 'LinkedIn', url: 'https://linkedin.com' },
    ],
  },
  SearchBar: {
    placeholder: 'Search pages, blog posts, or products...',
    scope: 'all',
  },
  Audio: {
    title: 'Studio Podcast Episode 01',
    artist: 'North & Co.',
    src: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
  },
  Features: {
    items: [
      { title: 'Made by hand', text: 'Thrown and finished in small batches.' },
      { title: 'Honest materials', text: 'Stoneware and ash glazes, no shortcuts.' },
      { title: 'Built to last', text: 'Made for daily use, not a shelf.' },
    ],
  },
  Pricing: {
    plans: [
      { name: 'Single piece', price: '$48', features: 'One piece\nGift wrapping', cta: 'Choose a piece', url: '/shop.html', highlighted: false },
      { name: 'Studio set', price: '$180', features: 'Four pieces\nFree shipping\nCare card', cta: 'Order the set', url: '/shop.html', highlighted: true },
    ],
  },
  Testimonial: {
    quote: 'The mug has become the first thing I reach for every morning.',
    author: 'Mira L.',
    role: 'Returning customer',
  },
  StatsCounter: {
    items: [
      { value: '4,200+', label: 'Pieces shipped' },
      { value: '18', label: 'Partner cafes' },
      { value: '99.4%', label: 'Zero-breakage delivery' },
    ],
  },
  Countdown: {
    title: 'Spring Kiln Drop Launches In',
    targetDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16),
    expiredText: 'Drop is now live!',
  },
  FAQ: {
    items: [
      { question: 'How long does an order take?', answer: 'Pieces ship within five working days.' },
      { question: 'Can I commission a piece?', answer: 'Yes. Send us a note with the size and glaze you have in mind.' },
      { question: 'Are pieces dishwasher safe?', answer: 'Yes, though hand washing keeps the glaze brighter.' },
    ],
  },
  Form: {
    title: 'Get in touch',
    recipient: 'owner@northandco.local',
    buttonLabel: 'Send message',
    multiStep: false,
    successMessage: 'Thank you. Your submission is saved in the site inbox.',
    fields: [
      { id: 'f1', name: 'name', label: 'Full Name', type: 'text', required: true, placeholder: 'Your name', step: 1 },
      { id: 'f2', name: 'email', label: 'Email Address', type: 'email', required: true, placeholder: 'you@example.com', step: 1 },
      { id: 'f3', name: 'topic', label: 'Inquiry Type', type: 'select', required: false, options: ['General', 'Custom Order', 'Wholesale'], step: 1 },
      { id: 'f4', name: 'message', label: 'Message', type: 'textarea', required: true, placeholder: 'Tell us what you need...', step: 2 },
    ],
  },
  Newsletter: {
    title: 'Join the studio dispatch',
    subtitle: 'Monthly kiln dates and new collection notes. No spam.',
    buttonLabel: 'Subscribe',
    placeholder: 'you@example.com',
  },
  Booking: {
    title: 'Book a Studio Session',
    subtitle: 'Pick a service, choose a date, and reserve your slot.',
  },
  ProductGrid: {
    title: 'Featured Collection',
    columns: 3,
    showFilter: true,
  },
  BlogFeed: {
    title: 'Journal & Stories',
    collectionId: 'col-blog',
    columns: 3,
    showSearch: true,
    showComments: true,
  },
  MemberPortal: {
    title: 'Member Access',
    subtitle: 'Sign in or register to unlock member-only workshops and guides.',
    protectedContent: 'Welcome to the Inner Circle! Here is your exclusive wheel-throwing guide and studio discount code: MEMBER20.',
  },
  Popup: {
    triggerLabel: 'Claim 10% Welcome Offer',
    title: 'Get 10% off your first order',
    body: 'Use code SAVE10 at checkout or join our newsletter for early kiln access.',
    ctaLabel: 'Shop Now',
    ctaUrl: '/shop.html',
    autoTrigger: 'none', // none | delay | exit
    delaySeconds: 5,
  },
  Divider: { spacing: 32 },
  Spacer: { height: 48 },
  Video: { url: '' },
  Embed: { html: '<div class="cc-note">Your custom HTML goes here.</div>' },
  Footer: {
    text: 'Copyright 2026 North & Co. All rights reserved.',
    links: [
      { label: 'Instagram', url: 'https://instagram.com' },
      { label: 'Privacy', url: '/about.html' },
    ],
  },
};

export const defaultStyles: Record<BlockType, Record<string, string>> = {
  Navbar: { padding: '16px 24px', background: 'var(--surface)' },
  Hero: { padding: '80px 24px', background: 'var(--surface)' },
  Container: { padding: '32px 24px', background: 'transparent' },
  Grid: { padding: '32px 24px', background: 'transparent' },
  Columns: { padding: '32px 24px', background: 'transparent' },
  Heading: { padding: '24px', background: 'transparent' },
  Text: { padding: '16px 24px', background: 'transparent' },
  RichText: { padding: '24px', background: 'transparent' },
  Button: { padding: '16px 24px', background: 'transparent' },
  Image: { padding: '24px', background: 'transparent' },
  Gallery: { padding: '48px 24px', background: 'var(--surface)' },
  Carousel: { padding: '48px 24px', background: 'var(--surface)' },
  Tabs: { padding: '40px 24px', background: 'var(--surface)' },
  Accordion: { padding: '40px 24px', background: 'var(--surface)' },
  Table: { padding: '32px 24px', background: 'var(--surface)' },
  Map: { padding: '32px 24px', background: 'var(--surface)' },
  SocialIcons: { padding: '20px 24px', background: 'transparent' },
  SearchBar: { padding: '24px', background: 'transparent' },
  Audio: { padding: '24px', background: 'var(--surface)' },
  Features: { padding: '64px 24px', background: 'var(--surface)' },
  Pricing: { padding: '64px 24px', background: 'var(--surface)' },
  Testimonial: { padding: '64px 24px', background: 'var(--surface)' },
  StatsCounter: { padding: '48px 24px', background: 'var(--surface)' },
  Countdown: { padding: '48px 24px', background: 'var(--surface)' },
  FAQ: { padding: '64px 24px', background: 'var(--surface)' },
  Form: { padding: '64px 24px', background: 'var(--surface)' },
  Newsletter: { padding: '56px 24px', background: 'var(--surface)' },
  Booking: { padding: '64px 24px', background: 'var(--surface)' },
  ProductGrid: { padding: '64px 24px', background: 'var(--surface)' },
  BlogFeed: { padding: '64px 24px', background: 'var(--surface)' },
  MemberPortal: { padding: '64px 24px', background: 'var(--surface)' },
  Popup: { padding: '24px', background: 'transparent' },
  Divider: { padding: '0 24px', background: 'transparent' },
  Spacer: { padding: '0', background: 'transparent' },
  Video: { padding: '48px 24px', background: 'var(--surface)' },
  Embed: { padding: '24px', background: 'transparent' },
  Footer: { padding: '32px 24px', background: 'var(--surface)' },
};

export const blockDefs: { type: BlockType; label: string; tile: string; group: string; note: string; isContainer?: boolean }[] = [
  { type: 'Navbar', label: 'Navigation', tile: 'Nv', group: 'Structure', note: 'Brand, menu links, and cart' },
  { type: 'Hero', label: 'Hero', tile: 'Hr', group: 'Structure', note: 'Headline and call to action' },
  { type: 'Container', label: 'Container', tile: 'Cn', group: 'Structure', note: 'Nestable flex/stack box', isContainer: true },
  { type: 'Grid', label: 'Grid Layout', tile: 'Gr', group: 'Structure', note: 'Multi-column nestable grid', isContainer: true },
  { type: 'Columns', label: 'Split Columns', tile: 'Cl', group: 'Structure', note: 'Two-column responsive split', isContainer: true },
  { type: 'Footer', label: 'Footer', tile: 'Ft', group: 'Structure', note: 'Closing note and links' },
  { type: 'Divider', label: 'Divider', tile: '--', group: 'Structure', note: 'Horizontal rule' },
  { type: 'Spacer', label: 'Spacer', tile: 'Sp', group: 'Structure', note: 'Vertical breathing room' },
  { type: 'Popup', label: 'Popup Modal', tile: 'Pp', group: 'Structure', note: 'Timed or exit-intent modal' },

  { type: 'Heading', label: 'Heading', tile: 'H1', group: 'Content', note: 'Section title' },
  { type: 'Text', label: 'Paragraph', tile: 'Tx', group: 'Content', note: 'Body copy' },
  { type: 'RichText', label: 'Rich Text', tile: 'RT', group: 'Content', note: 'Formatted HTML copy' },
  { type: 'Image', label: 'Image', tile: 'Im', group: 'Content', note: 'Picture with caption' },
  { type: 'Gallery', label: 'Gallery', tile: 'Gl', group: 'Content', note: 'Image grid' },
  { type: 'Carousel', label: 'Carousel', tile: 'Cr', group: 'Content', note: 'Interactive slide deck' },
  { type: 'Video', label: 'Video', tile: 'Vd', group: 'Content', note: 'YouTube or Vimeo embed' },
  { type: 'Audio', label: 'Audio Player', tile: 'Au', group: 'Content', note: 'Podcast or music player' },
  { type: 'Tabs', label: 'Tabs', tile: 'Tb', group: 'Content', note: 'Tabbed information panels' },
  { type: 'Accordion', label: 'Accordion', tile: 'Ac', group: 'Content', note: 'Collapsible items' },
  { type: 'Table', label: 'Data Table', tile: 'Tl', group: 'Content', note: 'Comparison or specs table' },
  { type: 'Map', label: 'Location Map', tile: 'Mp', group: 'Content', note: 'Interactive map embed' },
  { type: 'SocialIcons', label: 'Social Icons', tile: 'So', group: 'Content', note: 'Social profile links' },
  { type: 'SearchBar', label: 'Search Bar', tile: 'Sr', group: 'Content', note: 'Search site, blog, and shop' },
  { type: 'Embed', label: 'Custom HTML', tile: '<>', group: 'Content', note: 'Custom HTML snippet' },

  { type: 'Button', label: 'Button', tile: 'Bt', group: 'Conversion', note: 'Link or call to action' },
  { type: 'Features', label: 'Feature List', tile: 'Fe', group: 'Conversion', note: 'Value propositions' },
  { type: 'Pricing', label: 'Pricing Table', tile: '$', group: 'Conversion', note: 'Plans and prices' },
  { type: 'Testimonial', label: 'Testimonial', tile: 'Qt', group: 'Conversion', note: 'Customer quote' },
  { type: 'StatsCounter', label: 'Stats Counter', tile: '12', group: 'Conversion', note: 'Key metrics strip' },
  { type: 'Countdown', label: 'Countdown', tile: 'Cd', group: 'Conversion', note: 'Live launch timer' },
  { type: 'FAQ', label: 'FAQ', tile: '?', group: 'Conversion', note: 'Question accordion' },
  { type: 'Form', label: 'Form Builder', tile: 'Fm', group: 'Business', note: 'Multi-step custom fields' },
  { type: 'Newsletter', label: 'Newsletter', tile: 'Nl', group: 'Business', note: 'Email capture bar' },
  { type: 'Booking', label: 'Booking Calendar', tile: 'Bk', group: 'Business', note: 'Appointment scheduler' },
  { type: 'ProductGrid', label: 'Store Products', tile: 'Sh', group: 'Business', note: 'Catalog with cart & checkout' },
  { type: 'BlogFeed', label: 'CMS Blog Feed', tile: 'Bl', group: 'Business', note: 'Dynamic posts & comments' },
  { type: 'MemberPortal', label: 'Member Portal', tile: 'Mb', group: 'Business', note: 'Login & gated content' },
];

export const makeBlock = (type: BlockType): EditorComponent => ({
  id: uid(type.toLowerCase()),
  type,
  props: structuredClone(defaultProps[type]),
  styles: { ...defaultStyles[type] },
  animation: { type: 'none', durationMs: 450, delayMs: 0, hover: 'none' },
  children: type === 'Container' || type === 'Grid' || type === 'Columns' ? [] : undefined,
});

const seedBlock = (id: string, type: BlockType, props: Record<string, any> = {}): EditorComponent => ({
  id,
  type,
  props: { ...structuredClone(defaultProps[type]), ...props },
  styles: { ...defaultStyles[type] },
  animation: { type: 'none', durationMs: 450, delayMs: 0, hover: 'none' },
  children: type === 'Container' || type === 'Grid' || type === 'Columns' ? [] : undefined,
});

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
    theme: { ...defaultTheme },
    globals: {
      syncHeader: true,
      syncFooter: true,
      headerBlock: navBlock,
      footerBlock,
    },
    pages: [
      makePage('page-home', 'Home', 'index', `${name} | Everyday Ceramics`, 'Small-batch stoneware made to be used every day.', [
        structuredClone(navBlock),
        seedBlock('seed-home-hero', 'Hero'),
        seedBlock('seed-home-stats', 'StatsCounter'),
        seedBlock('seed-home-features', 'Features'),
        seedBlock('seed-home-testimonial', 'Testimonial'),
        seedBlock('seed-home-newsletter', 'Newsletter'),
        structuredClone(footerBlock),
      ]),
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
