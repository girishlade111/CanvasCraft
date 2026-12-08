import { node, type SectionCategory, type SectionTemplate } from './section-types';

const pic = (seed: string) => `https://picsum.photos/seed/${seed}/900/600`;

export const SECTION_CATEGORIES: SectionCategory[] = [
  'Hero',
  'Navigation',
  'Features',
  'About',
  'Services',
  'Pricing',
  'Social Proof',
  'Portfolio',
  'Content',
  'Conversion',
  'Contact',
  'FAQ',
  'Footers',
];

export const SECTION_TEMPLATES: SectionTemplate[] = [
  // =========================================================================
  // HERO SECTIONS (6)
  // =========================================================================
  {
    id: 'sec-hero-centered',
    name: 'Centered Hero',
    category: 'Hero',
    description: 'Badge, centered display heading, lead copy, and primary CTA',
    keywords: ['hero', 'centered', 'landing', 'headline'],
    previewHint: { layout: 'centered', accentLabel: 'Centered Hero' },
    buildBlocks: () => [
      node('Section', { maxWidth: '880px', ariaLabel: 'Hero' }, { padding: '80px 24px', textAlign: 'center' }, {
        children: [
          node('Badge', { text: 'New Collection', variant: 'brand', size: 'sm' }, { padding: '0 0 12px', textAlign: 'center' }),
          node('Heading', { text: 'Thoughtful tools built for daily clarity', level: 'h1', align: 'center' }, { padding: '0 0 16px' }),
          node('Text', { text: 'Design clean digital products with structured layouts, reusable sections, and responsive precision.', align: 'center' }, { padding: '0 0 24px', margin: '0 auto' }),
          node('Stack', { direction: 'horizontal', gap: '12px', align: 'center', justify: 'center', wrap: true }, { padding: '0' }, {
            children: [
              node('Button', { label: 'Get Started', url: '/contact.html', variant: 'solid' }, { padding: '0' }),
              node('Button', { label: 'Explore Work', url: '/shop.html', variant: 'outline' }, { padding: '0' }),
            ],
          }),
        ],
      }),
    ],
  },
  {
    id: 'sec-hero-split',
    name: 'Split Image Hero',
    category: 'Hero',
    description: 'Asymmetric headline and CTA paired with editorial visual',
    keywords: ['hero', 'split', 'image', 'two column'],
    previewHint: { layout: 'split', accentLabel: 'Split Hero' },
    buildBlocks: () => [
      node('SplitLayout', { ratio: '50/50', gap: '40px', reverseOnMobile: false }, { padding: '64px 24px' }, {
        children: [
          node('Stack', { direction: 'vertical', gap: '16px', align: 'flex-start', justify: 'center', wrap: false }, { padding: '0' }, {
            children: [
              node('Badge', { text: 'Studio Craft', variant: 'neutral', size: 'sm' }, { padding: '0' }),
              node('Heading', { text: 'Objects made slowly to last decades', level: 'h1', align: 'left' }, { padding: '0' }),
              node('Text', { text: 'Small-batch stoneware thrown by hand and fired in our local kiln.', align: 'left' }, { padding: '0' }),
              node('Button', { label: 'Browse Catalog', url: '/shop.html', variant: 'solid' }, { padding: '8px 0 0' }),
            ],
          }),
          node('Figure', { src: pic('hero-split'), alt: 'Workshop stoneware', caption: '', aspectRatio: '4/3' }, { padding: '0' }),
        ],
      }),
    ],
  },
  {
    id: 'sec-hero-saas',
    name: 'SaaS Product Hero',
    category: 'Hero',
    description: 'Announcement pill, bold SaaS headline, product frame, and logo strip',
    keywords: ['saas', 'software', 'product', 'startup'],
    previewHint: { layout: 'centered', accentLabel: 'SaaS Hero' },
    buildBlocks: () => [
      node('Section', { maxWidth: '1040px', ariaLabel: 'Product hero' }, { padding: '72px 24px', textAlign: 'center' }, {
        children: [
          node('Badge', { text: 'v2.4 Available Now', variant: 'success', size: 'sm' }, { padding: '0 0 12px' }),
          node('Heading', { text: 'Ship reliable web systems faster', level: 'h1', align: 'center' }, { padding: '0 0 12px' }),
          node('Text', { text: 'Reusable design tokens, responsive breakpoints, and clean static exports in one workspace.', align: 'center' }, { padding: '0 0 24px', margin: '0 auto' }),
          node('Image', { src: pic('saas-dash'), alt: 'Workspace preview', caption: '' }, { padding: '0 0 28px' }),
          node('LogoGrid', { title: 'Used by independent teams', columns: 4, logos: [{ name: 'Northline', src: '' }, { name: 'Kanso', src: '' }, { name: 'Atelier', src: '' }, { name: 'Fieldwork', src: '' }] }, { padding: '16px 0 0' }),
        ],
      }),
    ],
  },
  {
    id: 'sec-hero-portfolio',
    name: 'Minimal Portfolio Hero',
    category: 'Hero',
    description: 'Typography-first studio introduction with availability status',
    keywords: ['portfolio', 'designer', 'minimal', 'agency'],
    previewHint: { layout: 'stack', accentLabel: 'Portfolio Hero' },
    buildBlocks: () => [
      node('Section', { maxWidth: '920px', ariaLabel: 'Portfolio intro' }, { padding: '84px 24px' }, {
        children: [
          node('StatusIndicator', { label: 'Available for Q1 commissions', status: 'online', pulse: true }, { padding: '0 0 16px' }),
          node('Heading', { text: 'Independent design studio crafting enduring digital & physical identities.', level: 'h1', align: 'left' }, { padding: '0 0 20px' }),
          node('TextLink', { label: 'View selected case studies ->', url: '#work', openInNewTab: false, underline: true }, { padding: '0' }),
        ],
      }),
    ],
  },
  {
    id: 'sec-hero-product',
    name: 'Product Showcase Hero',
    category: 'Hero',
    description: 'Feature-rich product spotlight with star rating and specs',
    keywords: ['product', 'ecommerce', 'showcase', 'launch'],
    previewHint: { layout: 'split', accentLabel: 'Product Hero' },
    buildBlocks: () => [
      node('SplitLayout', { ratio: '60/40', gap: '36px', reverseOnMobile: false }, { padding: '64px 24px' }, {
        children: [
          node('ImageLightbox', { src: pic('product-hero'), alt: 'Flagship ceramic set', caption: 'Click to inspect glaze detail', zoomLabel: 'Inspect' }, { padding: '0' }),
          node('Stack', { direction: 'vertical', gap: '14px', align: 'flex-start', justify: 'center', wrap: false }, { padding: '0' }, {
            children: [
              node('RatingStars', { rating: 4.9, maxRating: 5, reviewCount: 84, label: 'Sample feedback' }, { padding: '0' }),
              node('Heading', { text: 'Everyday Pour-Over Vessel', level: 'h1', align: 'left' }, { padding: '0' }),
              node('Text', { text: 'Engineered thermal mass with hand-trimmed drip spout.', align: 'left' }, { padding: '0' }),
              node('Button', { label: 'Order Set - $68', url: '/shop.html', variant: 'solid' }, { padding: '6px 0 0' }),
            ],
          }),
        ],
      }),
    ],
  },
  {
    id: 'sec-hero-video',
    name: 'Video Showcase Hero',
    category: 'Hero',
    description: 'Headline paired with embedded product walkthrough video',
    keywords: ['video', 'hero', 'demo', 'walkthrough'],
    previewHint: { layout: 'centered', accentLabel: 'Video Hero' },
    buildBlocks: () => [
      node('Section', { maxWidth: '960px', ariaLabel: 'Video hero' }, { padding: '64px 24px', textAlign: 'center' }, {
        children: [
          node('Heading', { text: 'See the studio process in action', level: 'h1', align: 'center' }, { padding: '0 0 12px' }),
          node('Text', { text: 'Watch how raw mineral clay becomes vitrified everyday tableware.', align: 'center' }, { padding: '0 0 24px', margin: '0 auto' }),
          node('Video', { url: '' }, { padding: '0' }),
        ],
      }),
    ],
  },

  // =========================================================================
  // NAVIGATION (4)
  // =========================================================================
  {
    id: 'sec-nav-minimal',
    name: 'Minimal Header Bar',
    category: 'Navigation',
    description: 'Clean single-row navigation bar with brand and links',
    keywords: ['navbar', 'header', 'minimal'],
    previewHint: { layout: 'bar', accentLabel: 'Navbar' },
    buildBlocks: () => [node('Navbar', { showCart: false, showSearch: false }, { padding: '16px 24px' })],
  },
  {
    id: 'sec-nav-saas',
    name: 'SaaS Navigation + Dropdown',
    category: 'Navigation',
    description: 'Navigation bar paired with accessible dropdown menu',
    keywords: ['saas', 'dropdown', 'header'],
    previewHint: { layout: 'bar', accentLabel: 'SaaS Nav' },
    buildBlocks: () => [
      node('Section', { maxWidth: '1120px', ariaLabel: 'Header' }, { padding: '12px 24px', background: 'var(--surface)' }, {
        children: [
          node('Stack', { direction: 'horizontal', gap: '16px', align: 'center', justify: 'space-between', wrap: true }, { padding: '0' }, {
            children: [
              node('Heading', { text: 'CanvasCraft', level: 'h3', align: 'left' }, { padding: '0' }),
              node('DropdownMenu', { label: 'Solutions', items: [{ label: 'Design Systems', url: '#features' }, { label: 'Responsive Grid', url: '#pricing' }] }, { padding: '0' }),
              node('Button', { label: 'Start Free', url: '/contact.html', variant: 'solid' }, { padding: '0' }),
            ],
          }),
        ],
      }),
    ],
  },
  {
    id: 'sec-nav-announcement',
    name: 'Header + Announcement Bar',
    category: 'Navigation',
    description: 'Top announcement strip stacked above main site navigation',
    keywords: ['announcement', 'banner', 'header'],
    previewHint: { layout: 'bar', accentLabel: 'Banner + Nav' },
    buildBlocks: () => [
      node('AnnouncementBar', { badge: 'New', message: 'Autumn collection ships worldwide this week.', linkLabel: 'Shop now', linkUrl: '/shop.html', dismissible: true }),
      node('Navbar', { showCart: true }),
    ],
  },
  {
    id: 'sec-nav-mega',
    name: 'Mega Menu Header',
    category: 'Navigation',
    description: 'Multi-column expandable navigation header',
    keywords: ['mega menu', 'directory', 'header'],
    previewHint: { layout: 'bar', accentLabel: 'Mega Menu' },
    buildBlocks: () => [node('MegaMenu', {}, { padding: '16px 24px' })],
  },

  // =========================================================================
  // FEATURES (6)
  // =========================================================================
  {
    id: 'sec-feat-3col',
    name: '3-Column Feature Grid',
    category: 'Features',
    description: 'Section heading above three balanced Feature Cards',
    keywords: ['features', '3 column', 'grid', 'cards'],
    previewHint: { layout: 'grid-3', accentLabel: '3-Col Features' },
    buildBlocks: () => [
      node('Section', { maxWidth: '1120px', ariaLabel: 'Features' }, { padding: '64px 24px' }, {
        children: [
          node('Heading', { text: 'Built for everyday reliability', level: 'h2', align: 'center' }, { padding: '0 0 28px' }),
          node('Grid', { columns: 3, gap: '20px' }, { padding: '0' }, {
            children: [
              node('FeatureCard', { title: 'Durable Material', description: 'High-fired stoneware resists thermal shock and daily wear.' }, { padding: '20px' }),
              node('FeatureCard', { title: 'Modular Stacking', description: 'Balanced rims nest cleanly inside standard kitchen cabinets.' }, { padding: '20px' }),
              node('FeatureCard', { title: 'Mineral Glazes', description: 'Lead-free wood-ash finishes mixed from local raw materials.' }, { padding: '20px' }),
            ],
          }),
        ],
      }),
    ],
  },
  {
    id: 'sec-feat-4col',
    name: '4-Column Feature Grid',
    category: 'Features',
    description: 'Compact 4-column feature showcase for SaaS or product highlights',
    keywords: ['features', '4 column', 'grid'],
    previewHint: { layout: 'grid-4', accentLabel: '4-Col Features' },
    buildBlocks: () => [
      node('Section', { maxWidth: '1120px', ariaLabel: 'Capabilities' }, { padding: '56px 24px' }, {
        children: [
          node('Grid', { columns: 4, gap: '16px' }, { padding: '0' }, {
            children: [
              node('FeatureCard', { title: 'Tokens', description: 'Shared color and spacing tokens.' }, { padding: '18px' }),
              node('FeatureCard', { title: 'Variants', description: 'Multiple component states.' }, { padding: '18px' }),
              node('FeatureCard', { title: 'Slots', description: 'Flexible drop-in content areas.' }, { padding: '18px' }),
              node('FeatureCard', { title: 'Export', description: 'Clean semantic HTML & CSS.' }, { padding: '18px' }),
            ],
          }),
        ],
      }),
    ],
  },
  {
    id: 'sec-feat-alternating',
    name: 'Alternating Feature Split',
    category: 'Features',
    description: 'Two alternating image and copy feature rows',
    keywords: ['alternating', 'split', 'zig-zag', 'features'],
    previewHint: { layout: 'split', accentLabel: 'Alternating' },
    buildBlocks: () => [
      node('SplitLayout', { ratio: '50/50', gap: '36px' }, { padding: '48px 24px' }, {
        children: [
          node('Figure', { src: pic('feat-a'), alt: 'Raw material prep', caption: '', aspectRatio: '4/3' }, { padding: '0' }),
          node('Stack', { direction: 'vertical', gap: '12px', align: 'flex-start', justify: 'center', wrap: false }, { padding: '0' }, {
            children: [
              node('Badge', { text: '01 / Preparation', variant: 'brand', size: 'sm' }, { padding: '0' }),
              node('Heading', { text: 'Locally sourced clay bodies', level: 'h2', align: 'left' }, { padding: '0' }),
              node('Text', { text: 'Every batch is sieved, wedged, and rested before touching the wheel.', align: 'left' }, { padding: '0' }),
            ],
          }),
        ],
      }),
      node('SplitLayout', { ratio: '50/50', gap: '36px' }, { padding: '48px 24px' }, {
        children: [
          node('Stack', { direction: 'vertical', gap: '12px', align: 'flex-start', justify: 'center', wrap: false }, { padding: '0' }, {
            children: [
              node('Badge', { text: '02 / Firing', variant: 'brand', size: 'sm' }, { padding: '0' }),
              node('Heading', { text: 'Reduction kiln atmosphere', level: 'h2', align: 'left' }, { padding: '0' }),
              node('Text', { text: 'Controlled oxygen reduction draws subtle iron speckles across the glaze.', align: 'left' }, { padding: '0' }),
            ],
          }),
          node('Figure', { src: pic('feat-b'), alt: 'Kiln firing', caption: '', aspectRatio: '4/3' }, { padding: '0' }),
        ],
      }),
    ],
  },
  {
    id: 'sec-feat-icons',
    name: 'Icon Feature Highlights',
    category: 'Features',
    description: 'Clean multi-column feature list with subtle accent rules',
    keywords: ['icons', 'highlights', 'benefits'],
    previewHint: { layout: 'grid-3', accentLabel: 'Icon Features' },
    buildBlocks: () => [node('Features', {}, { padding: '56px 24px' })],
  },
  {
    id: 'sec-feat-checklist',
    name: 'Product Benefit Checklist',
    category: 'Features',
    description: 'Split overview paired with multi-column checkmark benefits',
    keywords: ['benefits', 'checklist', 'included'],
    previewHint: { layout: 'split', accentLabel: 'Checklist' },
    buildBlocks: () => [
      node('SplitLayout', { ratio: '40/60', gap: '32px' }, { padding: '56px 24px' }, {
        children: [
          node('Stack', { direction: 'vertical', gap: '12px', align: 'flex-start', justify: 'flex-start', wrap: false }, { padding: '0' }, {
            children: [
              node('Heading', { text: 'Everything included', level: 'h2', align: 'left' }, { padding: '0' }),
              node('Text', { text: 'Transparent quality guarantees on every order.', align: 'left' }, { padding: '0' }),
            ],
          }),
          node('BenefitList', { title: '', columns: 2 }, { padding: '0' }),
        ],
      }),
    ],
  },
  {
    id: 'sec-feat-bento',
    name: 'Bento Feature Grid',
    category: 'Features',
    description: 'Asymmetric card grid highlighting primary and secondary features',
    keywords: ['bento', 'cards', 'grid', 'modern'],
    previewHint: { layout: 'grid-2', accentLabel: 'Bento Grid' },
    buildBlocks: () => [
      node('Section', { maxWidth: '1120px', ariaLabel: 'Bento features' }, { padding: '56px 24px' }, {
        children: [
          node('SplitLayout', { ratio: '60/40', gap: '20px' }, { padding: '0 0 20px' }, {
            children: [
              node('ImageCard', { src: pic('bento-1'), title: 'Composable Architecture', description: 'Nest layouts, slots, and reusable components cleanly.' }, { padding: '0' }),
              node('Card', { elevation: 'soft', bordered: true }, { padding: '24px' }, {
                children: [
                  node('Heading', { text: 'Responsive by default', level: 'h3', align: 'left' }, { padding: '0 0 8px' }),
                  node('Text', { text: 'Adjust breakpoints without breaking desktop layouts.', align: 'left' }, { padding: '0 0 12px' }),
                  node('ProgressBar', { label: 'Accessibility Score Target', value: 98, max: 100, showPercent: true }, { padding: '0' }),
                ],
              }),
            ],
          }),
          node('Grid', { columns: 3, gap: '20px' }, { padding: '0' }, {
            children: [
              node('FeatureCard', { title: 'Design Tokens', description: 'Consistent color & type variables.' }, { padding: '20px' }),
              node('FeatureCard', { title: 'Variants', description: 'Switch styles with one click.' }, { padding: '20px' }),
              node('FeatureCard', { title: 'Static Export', description: 'Portable clean HTML/CSS/JS.' }, { padding: '20px' }),
            ],
          }),
        ],
      }),
    ],
  },

  // =========================================================================
  // ABOUT (4)
  // =========================================================================
  {
    id: 'sec-about-intro',
    name: 'Company Introduction',
    category: 'About',
    description: 'Editorial mission statement and studio overview',
    keywords: ['about', 'company', 'story', 'mission'],
    previewHint: { layout: 'centered', accentLabel: 'About Intro' },
    buildBlocks: () => [
      node('Article', { maxWidth: '760px', ariaLabel: 'About studio' }, { padding: '64px 24px' }, {
        children: [
          node('Badge', { text: 'Our Story', variant: 'neutral', size: 'sm' }, { padding: '0 0 12px' }),
          node('Heading', { text: 'Crafted in Pune since 2019', level: 'h2', align: 'left' }, { padding: '0 0 16px' }),
          node('HighlightText', { prefix: 'We started with one wheel and a belief in ', highlighted: 'honest everyday objects', suffix: ' built to outlast seasonal trends.' }, { padding: '0 0 16px' }),
          node('Text', { text: 'Today our small team throws, glazes, and packs every vessel under one roof.', align: 'left' }, { padding: '0' }),
        ],
      }),
    ],
  },
  {
    id: 'sec-about-founder',
    name: 'Founder Introduction',
    category: 'About',
    description: 'Portrait paired with founder note and pull quote',
    keywords: ['founder', 'bio', 'quote', 'portrait'],
    previewHint: { layout: 'split', accentLabel: 'Founder' },
    buildBlocks: () => [
      node('SplitLayout', { ratio: '40/60', gap: '36px' }, { padding: '64px 24px' }, {
        children: [
          node('Figure', { src: pic('founder'), alt: 'Studio founder at wheel', caption: 'Aarav Kulkarni, Founder', aspectRatio: '4/3' }, { padding: '0' }),
          node('Stack', { direction: 'vertical', gap: '16px', align: 'flex-start', justify: 'center', wrap: false }, { padding: '0' }, {
            children: [
              node('Blockquote', { quote: 'When a mug feels balanced in your hand at 7 AM, the craft did its job.', author: 'Aarav Kulkarni', citation: 'Studio Monograph', citationUrl: '/about.html' }, { padding: '0' }),
              node('Text', { text: 'Trained in mineral glaze chemistry before opening North & Co.', align: 'left' }, { padding: '0' }),
            ],
          }),
        ],
      }),
    ],
  },
  {
    id: 'sec-about-team',
    name: 'Team Grid',
    category: 'About',
    description: 'Three-column team member bio cards',
    keywords: ['team', 'people', 'staff', 'grid'],
    previewHint: { layout: 'grid-3', accentLabel: 'Team Grid' },
    buildBlocks: () => [
      node('Section', { maxWidth: '1120px', ariaLabel: 'Team' }, { padding: '64px 24px' }, {
        children: [
          node('Heading', { text: 'Meet the workshop team', level: 'h2', align: 'center' }, { padding: '0 0 28px' }),
          node('Grid', { columns: 3, gap: '20px' }, { padding: '0' }, {
            children: [
              node('TeamMemberCard', { name: 'Aarav Kulkarni', role: 'Founder & Potter', bio: 'Leads clay formulation and wheel production.' }, { padding: '20px' }),
              node('TeamMemberCard', { name: 'Meera Joshi', role: 'Glaze Chemist', bio: 'Develops wood-ash and iron mineral glazes.' }, { padding: '20px' }),
              node('TeamMemberCard', { name: 'Rohan Deshmukh', role: 'Kiln Operations', bio: 'Oversees reduction firings and packing.' }, { padding: '20px' }),
            ],
          }),
        ],
      }),
    ],
  },
  {
    id: 'sec-about-values',
    name: 'Mission & Specifications',
    category: 'About',
    description: 'Studio values paired with structured specification list',
    keywords: ['mission', 'values', 'specs', 'dl'],
    previewHint: { layout: 'split', accentLabel: 'Values & Specs' },
    buildBlocks: () => [
      node('SplitLayout', { ratio: '50/50', gap: '32px' }, { padding: '56px 24px' }, {
        children: [
          node('Stack', { direction: 'vertical', gap: '12px', align: 'flex-start', justify: 'flex-start', wrap: false }, { padding: '0' }, {
            children: [
              node('Heading', { text: 'Principles behind every piece', level: 'h2', align: 'left' }, { padding: '0' }),
              node('BulletList', { ordered: false, items: ['Zero synthetic colorants', '100% recycled studio clay trimmings', 'Plastic-free molded pulp shipping'] }, { padding: '0' }),
            ],
          }),
          node('DefinitionList', { layout: 'grid' }, { padding: '0' }),
        ],
      }),
    ],
  },

  // =========================================================================
  // SERVICES (4)
  // =========================================================================
  {
    id: 'sec-svc-cards',
    name: 'Service Cards',
    category: 'Services',
    description: 'Three service offerings with descriptions and links',
    keywords: ['services', 'offerings', 'cards'],
    previewHint: { layout: 'grid-3', accentLabel: 'Services' },
    buildBlocks: () => [
      node('Section', { maxWidth: '1120px', ariaLabel: 'Services' }, { padding: '64px 24px' }, {
        children: [
          node('Heading', { text: 'Studio Services', level: 'h2', align: 'center' }, { padding: '0 0 28px' }),
          node('Grid', { columns: 3, gap: '20px' }, { padding: '0' }, {
            children: [
              node('FeatureCard', { title: 'Hospitality Tableware', description: 'Bespoke dinnerware suites for cafes and dining rooms.', linkLabel: 'Inquire', linkUrl: '/contact.html' }, { padding: '20px' }),
              node('FeatureCard', { title: 'Weekend Workshops', description: 'Hands-on wheel throwing and hand-building classes.', linkLabel: 'Schedule', linkUrl: '/about.html' }, { padding: '20px' }),
              node('FeatureCard', { title: 'Custom Glaze Testing', description: 'Tailored mineral surface development for architects.', linkLabel: 'Request swatches', linkUrl: '/contact.html' }, { padding: '20px' }),
            ],
          }),
        ],
      }),
    ],
  },
  {
    id: 'sec-svc-compare',
    name: 'Service Package Comparison',
    category: 'Services',
    description: 'Structured comparison table for service tiers',
    keywords: ['service comparison', 'table', 'packages'],
    previewHint: { layout: 'stack', accentLabel: 'Service Table' },
    buildBlocks: () => [
      node('Section', { maxWidth: '960px', ariaLabel: 'Service comparison' }, { padding: '56px 24px' }, {
        children: [
          node('Heading', { text: 'Compare Commission Packages', level: 'h2', align: 'center' }, { padding: '0 0 20px' }),
          node('ComparisonTable', {}, { padding: '0' }),
        ],
      }),
    ],
  },
  {
    id: 'sec-svc-process',
    name: 'Service Process Steps',
    category: 'Services',
    description: 'Three-step horizontal process navigation strip',
    keywords: ['process', 'workflow', 'steps'],
    previewHint: { layout: 'grid-3', accentLabel: 'Process' },
    buildBlocks: () => [
      node('Section', { maxWidth: '1040px', ariaLabel: 'Process' }, { padding: '56px 24px' }, {
        children: [
          node('Heading', { text: 'How a commission works', level: 'h2', align: 'center' }, { padding: '0 0 20px' }),
          node('StepNav', { activeStep: 1 }, { padding: '0' }),
        ],
      }),
    ],
  },
  {
    id: 'sec-svc-booking',
    name: 'Consultation Booking & Hours',
    category: 'Services',
    description: 'Booking form paired with weekly showroom hours',
    keywords: ['booking', 'consultation', 'hours'],
    previewHint: { layout: 'split', accentLabel: 'Booking + Hours' },
    buildBlocks: () => [
      node('SplitLayout', { ratio: '60/40', gap: '28px' }, { padding: '56px 24px' }, {
        children: [
          node('Booking', {}, { padding: '0' }),
          node('BusinessHours', {}, { padding: '20px' }),
        ],
      }),
    ],
  },

  // =========================================================================
  // PRICING (4)
  // =========================================================================
  {
    id: 'sec-price-3tier',
    name: 'Three-Tier Pricing',
    category: 'Pricing',
    description: 'Three composable Pricing Cards with highlighted middle tier',
    keywords: ['pricing', '3 tier', 'plans'],
    previewHint: { layout: 'grid-3', accentLabel: '3-Tier Pricing' },
    buildBlocks: () => [
      node('Section', { maxWidth: '1120px', ariaLabel: 'Pricing' }, { padding: '64px 24px' }, {
        children: [
          node('Heading', { text: 'Simple studio pricing', level: 'h2', align: 'center' }, { padding: '0 0 28px' }),
          node('Grid', { columns: 3, gap: '20px' }, { padding: '0' }, {
            children: [
              node('PricingCard', { name: 'Starter Set', price: '$68', period: '4 pieces', highlighted: false, badge: '' }, { padding: '24px' }),
              node('PricingCard', { name: 'Studio Set', price: '$180', period: '12 pieces', highlighted: true, badge: 'Popular' }, { padding: '24px' }),
              node('PricingCard', { name: 'Hospitality', price: '$640', period: '48 pieces', highlighted: false, badge: 'Trade' }, { padding: '24px' }),
            ],
          }),
        ],
      }),
    ],
  },
  {
    id: 'sec-price-2tier',
    name: 'Two-Tier Pricing',
    category: 'Pricing',
    description: 'Focused two-column plan comparison',
    keywords: ['pricing', '2 tier', 'plans'],
    previewHint: { layout: 'grid-2', accentLabel: '2-Tier Pricing' },
    buildBlocks: () => [
      node('Section', { maxWidth: '880px', ariaLabel: 'Plans' }, { padding: '64px 24px' }, {
        children: [
          node('Heading', { text: 'Choose your membership', level: 'h2', align: 'center' }, { padding: '0 0 28px' }),
          node('Grid', { columns: 2, gap: '24px' }, { padding: '0' }, {
            children: [
              node('PricingCard', { name: 'Open Studio', price: '$95', period: 'per month', highlighted: false, badge: '' }, { padding: '24px' }),
              node('PricingCard', { name: 'Kiln Unlimited', price: '$165', period: 'per month', highlighted: true, badge: 'Best Value' }, { padding: '24px' }),
            ],
          }),
        ],
      }),
    ],
  },
  {
    id: 'sec-price-matrix',
    name: 'Pricing + Feature Matrix',
    category: 'Pricing',
    description: 'Multi-plan matrix table with full feature breakdown',
    keywords: ['pricing', 'comparison', 'matrix'],
    previewHint: { layout: 'stack', accentLabel: 'Feature Matrix' },
    buildBlocks: () => [
      node('Section', { maxWidth: '1040px', ariaLabel: 'Plan comparison' }, { padding: '56px 24px' }, {
        children: [
          node('Heading', { text: 'Detailed Plan Breakdown', level: 'h2', align: 'center' }, { padding: '0 0 20px' }),
          node('ComparisonTable', {}, { padding: '0' }),
        ],
      }),
    ],
  },
  {
    id: 'sec-price-single',
    name: 'Single-Product Offer',
    category: 'Pricing',
    description: 'Split offer pairing product benefits with a single pricing card',
    keywords: ['single product', 'offer', 'pricing'],
    previewHint: { layout: 'split', accentLabel: 'Single Offer' },
    buildBlocks: () => [
      node('SplitLayout', { ratio: '50/50', gap: '32px' }, { padding: '56px 24px' }, {
        children: [
          node('BenefitList', { title: 'What makes our stoneware different', columns: 1 }, { padding: '0' }),
          node('PricingCard', { name: 'Complete Table Bundle', price: '$220', period: 'one-time', highlighted: true, badge: 'Save 15%' }, { padding: '24px' }),
        ],
      }),
    ],
  },

  // =========================================================================
  // SOCIAL PROOF (4)
  // =========================================================================
  {
    id: 'sec-proof-testimonials',
    name: 'Testimonial Grid',
    category: 'Social Proof',
    description: 'Three sample customer quote cards (clearly editable)',
    keywords: ['testimonials', 'quotes', 'reviews'],
    previewHint: { layout: 'grid-3', accentLabel: 'Testimonials' },
    buildBlocks: () => [
      node('Section', { maxWidth: '1120px', ariaLabel: 'Testimonials' }, { padding: '64px 24px' }, {
        children: [
          node('Heading', { text: 'Notes from our tables (Sample)', level: 'h2', align: 'center' }, { padding: '0 0 24px' }),
          node('Grid', { columns: 3, gap: '20px' }, { padding: '0' }, {
            children: [
              node('Card', { elevation: 'soft', bordered: true }, { padding: '20px' }, {
                children: [node('Blockquote', { quote: 'The matte ash glaze holds up beautifully after hundreds of dishwasher cycles.', author: 'Sample Cafe Owner' }, { padding: '0' })],
              }),
              node('Card', { elevation: 'soft', bordered: true }, { padding: '20px' }, {
                children: [node('Blockquote', { quote: 'Balanced weight and clean stacking in our prep kitchen.', author: 'Sample Head Chef' }, { padding: '0' })],
              }),
              node('Card', { elevation: 'soft', bordered: true }, { padding: '20px' }, {
                children: [node('Blockquote', { quote: 'Warm tactile texture guests comment on every evening.', author: 'Sample Host' }, { padding: '0' })],
              }),
            ],
          }),
        ],
      }),
    ],
  },
  {
    id: 'sec-proof-featured',
    name: 'Featured Editorial Quote',
    category: 'Social Proof',
    description: 'Large single-column pull quote',
    keywords: ['quote', 'featured', 'testimonial'],
    previewHint: { layout: 'centered', accentLabel: 'Featured Quote' },
    buildBlocks: () => [node('Testimonial', {}, { padding: '64px 24px' })],
  },
  {
    id: 'sec-proof-logos',
    name: 'Partner Logo Strip',
    category: 'Social Proof',
    description: 'Minimal partner and stockist logo showcase',
    keywords: ['logos', 'partners', 'clients'],
    previewHint: { layout: 'grid-4', accentLabel: 'Logo Strip' },
    buildBlocks: () => [node('LogoGrid', {}, { padding: '40px 24px' })],
  },
  {
    id: 'sec-proof-stats',
    name: 'Metrics & Impact Band',
    category: 'Social Proof',
    description: 'Key metrics strip highlighting studio scale',
    keywords: ['stats', 'metrics', 'numbers', 'kpi'],
    previewHint: { layout: 'grid-4', accentLabel: 'Metrics Band' },
    buildBlocks: () => [node('StatsCounter', {}, { padding: '48px 24px' })],
  },

  // =========================================================================
  // PORTFOLIO (3)
  // =========================================================================
  {
    id: 'sec-port-grid',
    name: 'Case Study Grid',
    category: 'Portfolio',
    description: 'Three project case study cards in a responsive grid',
    keywords: ['portfolio', 'projects', 'case studies'],
    previewHint: { layout: 'grid-3', accentLabel: 'Case Studies' },
    buildBlocks: () => [
      node('Section', { maxWidth: '1120px', ariaLabel: 'Selected work' }, { padding: '64px 24px' }, {
        children: [
          node('Heading', { text: 'Selected Commissions', level: 'h2', align: 'left' }, { padding: '0 0 24px' }),
          node('Grid', { columns: 3, gap: '20px' }, { padding: '0' }, {
            children: [
              node('CaseStudyCard', { category: 'Hospitality', title: 'Kanso Dining Room', metric: '180 custom pieces' }, { padding: '20px' }),
              node('CaseStudyCard', { category: 'Coffee Roastery', title: 'Terrain Espresso Bar', metric: '90 cupping bowls' }, { padding: '20px' }),
              node('CaseStudyCard', { category: 'Architecture', title: 'Courtyard Residence', metric: '42 wall sconces' }, { padding: '20px' }),
            ],
          }),
        ],
      }),
    ],
  },
  {
    id: 'sec-port-featured',
    name: 'Featured Before / After Study',
    category: 'Portfolio',
    description: 'Interactive bisque-to-glazed comparison with project details',
    keywords: ['before after', 'featured project', 'comparison'],
    previewHint: { layout: 'split', accentLabel: 'Before/After' },
    buildBlocks: () => [
      node('SplitLayout', { ratio: '60/40', gap: '32px' }, { padding: '56px 24px' }, {
        children: [
          node('BeforeAfter', {}, { padding: '0' }),
          node('Stack', { direction: 'vertical', gap: '12px', align: 'flex-start', justify: 'center', wrap: false }, { padding: '0' }, {
            children: [
              node('Badge', { text: 'Surface Study', variant: 'brand', size: 'sm' }, { padding: '0' }),
              node('Heading', { text: 'Raw Bisque to Wood-Ash Finish', level: 'h2', align: 'left' }, { padding: '0' }),
              node('Text', { text: 'Drag the slider to compare unglazed stoneware against our 1,300 C reduction firing.', align: 'left' }, { padding: '0' }),
            ],
          }),
        ],
      }),
    ],
  },
  {
    id: 'sec-port-masonry',
    name: 'Masonry Gallery Showcase',
    category: 'Portfolio',
    description: 'Multi-column editorial masonry photo grid',
    keywords: ['masonry', 'gallery', 'photos'],
    previewHint: { layout: 'grid-3', accentLabel: 'Masonry' },
    buildBlocks: () => [node('MasonryGallery', {}, { padding: '48px 24px' })],
  },

  // =========================================================================
  // CONTENT (4)
  // =========================================================================
  {
    id: 'sec-cnt-blog',
    name: 'Editorial Blog Grid',
    category: 'Content',
    description: 'CMS-backed blog post grid with search and comment toggle',
    keywords: ['blog', 'articles', 'cms', 'journal'],
    previewHint: { layout: 'grid-3', accentLabel: 'Blog Grid' },
    buildBlocks: () => [node('BlogFeed', {}, { padding: '56px 24px' })],
  },
  {
    id: 'sec-cnt-article',
    name: 'Article + Table of Contents',
    category: 'Content',
    description: 'Sidebar Table of Contents paired with Article body & Author Card',
    keywords: ['article', 'docs', 'toc', 'editorial'],
    previewHint: { layout: 'split', accentLabel: 'Article + TOC' },
    buildBlocks: () => [
      node('SidebarLayout', { sidebarPosition: 'left', sidebarWidth: '250px', gap: '32px', stickySidebar: true }, { padding: '48px 24px' }, {
        children: [
          node('TableOfContents', {}, { padding: '0' }),
          node('Article', { maxWidth: '720px' }, { padding: '0' }, {
            children: [
              node('Breadcrumbs', {}, { padding: '0 0 12px' }),
              node('Heading', { text: 'Understanding Mineral Ash Glazes', level: 'h1', align: 'left' }, { padding: '0 0 12px' }),
              node('RichText', {}, { padding: '0 0 20px' }),
              node('CodeBlock', { caption: 'Sample glaze batch ratio' }, { padding: '0 0 20px' }),
              node('AuthorCard', {}, { padding: '16px' }),
            ],
          }),
        ],
      }),
    ],
  },
  {
    id: 'sec-cnt-resources',
    name: 'Resource & Guide Downloads',
    category: 'Content',
    description: 'Downloadable studio guides and care sheets',
    keywords: ['resources', 'downloads', 'pdf', 'guides'],
    previewHint: { layout: 'grid-2', accentLabel: 'Resources' },
    buildBlocks: () => [
      node('Section', { maxWidth: '960px', ariaLabel: 'Resources' }, { padding: '48px 24px' }, {
        children: [
          node('Heading', { text: 'Studio Guides & Spec Sheets', level: 'h2', align: 'left' }, { padding: '0 0 20px' }),
          node('Stack', { direction: 'vertical', gap: '12px', align: 'stretch', justify: 'flex-start', wrap: false }, { padding: '0' }, {
            children: [
              node('FileDownload', { title: 'Stoneware Care & Thermal Limits', fileName: 'care-guide.pdf', fileSize: '1.2 MB' }, { padding: '0' }),
              node('FileDownload', { title: 'Hospitality Dimensions Catalog', fileName: 'hospitality-specs.pdf', fileSize: '2.8 MB' }, { padding: '0' }),
            ],
          }),
        ],
      }),
    ],
  },
  {
    id: 'sec-cnt-timeline',
    name: 'Process Milestone Timeline',
    category: 'Content',
    description: 'Vertical process timeline with section heading',
    keywords: ['timeline', 'milestones', 'history'],
    previewHint: { layout: 'stack', accentLabel: 'Timeline' },
    buildBlocks: () => [
      node('Section', { maxWidth: '820px', ariaLabel: 'Timeline' }, { padding: '56px 24px' }, {
        children: [
          node('Heading', { text: 'From raw earth to table', level: 'h2', align: 'left' }, { padding: '0 0 20px' }),
          node('Timeline', {}, { padding: '0' }),
        ],
      }),
    ],
  },

  // =========================================================================
  // CONVERSION (4)
  // =========================================================================
  {
    id: 'sec-conv-centered',
    name: 'Centered Conversion CTA',
    category: 'Conversion',
    description: 'High-clarity call-to-action band',
    keywords: ['cta', 'conversion', 'banner'],
    previewHint: { layout: 'centered', accentLabel: 'Centered CTA' },
    buildBlocks: () => [node('CallToAction', { align: 'center' }, { padding: '64px 24px' })],
  },
  {
    id: 'sec-conv-split',
    name: 'Split CTA + Image',
    category: 'Conversion',
    description: 'Left-aligned CTA paired with workshop image',
    keywords: ['split cta', 'conversion'],
    previewHint: { layout: 'split', accentLabel: 'Split CTA' },
    buildBlocks: () => [
      node('SplitLayout', { ratio: '60/40', gap: '32px' }, { padding: '56px 24px', background: 'var(--surface)' }, {
        children: [
          node('CallToAction', { align: 'left' }, { padding: '0', background: 'transparent' }),
          node('Figure', { src: pic('cta-split'), alt: 'Custom tableware', caption: '', aspectRatio: '4/3' }, { padding: '0' }),
        ],
      }),
    ],
  },
  {
    id: 'sec-conv-newsletter',
    name: 'Newsletter Signup Strip',
    category: 'Conversion',
    description: 'Email dispatch signup bar',
    keywords: ['newsletter', 'subscribe', 'email'],
    previewHint: { layout: 'bar', accentLabel: 'Newsletter' },
    buildBlocks: () => [node('Newsletter', {}, { padding: '48px 24px' })],
  },
  {
    id: 'sec-conv-countdown',
    name: 'Promotional Countdown Band',
    category: 'Conversion',
    description: 'Launch countdown paired with dismissible alert banner',
    keywords: ['countdown', 'launch', 'promo'],
    previewHint: { layout: 'centered', accentLabel: 'Countdown' },
    buildBlocks: () => [
      node('Section', { maxWidth: '880px', ariaLabel: 'Launch countdown' }, { padding: '48px 24px' }, {
        children: [
          node('AlertBanner', { title: 'Limited Batch Drop', message: 'Next kiln unloading opens to newsletter subscribers 24h early.', variant: 'info', dismissible: true }, { padding: '0 0 16px' }),
          node('Countdown', {}, { padding: '0' }),
        ],
      }),
    ],
  },

  // =========================================================================
  // CONTACT (4)
  // =========================================================================
  {
    id: 'sec-contact-split',
    name: 'Split Contact Form & Details',
    category: 'Contact',
    description: 'Location details and hours alongside validated Form Container',
    keywords: ['contact', 'form', 'address'],
    previewHint: { layout: 'split', accentLabel: 'Contact Split' },
    buildBlocks: () => [
      node('SplitLayout', { ratio: '40/60', gap: '32px' }, { padding: '64px 24px' }, {
        children: [
          node('Stack', { direction: 'vertical', gap: '16px', align: 'stretch', justify: 'flex-start', wrap: false }, { padding: '0' }, {
            children: [
              node('LocationCard', {}, { padding: '20px' }),
              node('BusinessHours', {}, { padding: '20px' }),
            ],
          }),
          node('FormContainer', { title: 'Send us a message' }, { padding: '24px' }, {
            children: [
              node('TextField', { name: 'name', label: 'Your Name', inputType: 'text', required: true }),
              node('TextField', { name: 'email', label: 'Email Address', inputType: 'email', required: true }),
              node('SelectField', { name: 'topic', label: 'Inquiry Type', options: ['General Question', 'Custom Order', 'Wholesale'] }),
              node('TextareaField', { name: 'message', label: 'Message', required: true }),
              node('FormButton', { label: 'Send Inquiry', actionType: 'submit', variant: 'solid' }),
            ],
          }),
        ],
      }),
    ],
  },
  {
    id: 'sec-contact-hours',
    name: 'Hours, Location & Events',
    category: 'Contact',
    description: 'Three-column local business information strip',
    keywords: ['hours', 'location', 'events', 'local'],
    previewHint: { layout: 'grid-3', accentLabel: 'Local Info' },
    buildBlocks: () => [
      node('Section', { maxWidth: '1120px', ariaLabel: 'Visit us' }, { padding: '56px 24px' }, {
        children: [
          node('Grid', { columns: 3, gap: '20px' }, { padding: '0' }, {
            children: [
              node('LocationCard', {}, { padding: '20px' }),
              node('BusinessHours', {}, { padding: '20px' }),
              node('EventCard', {}, { padding: '20px' }),
            ],
          }),
        ],
      }),
    ],
  },
  {
    id: 'sec-contact-form',
    name: 'Full Contact Form',
    category: 'Contact',
    description: 'Multi-step built-in contact form builder',
    keywords: ['form', 'contact', 'wizard'],
    previewHint: { layout: 'stack', accentLabel: 'Form Builder' },
    buildBlocks: () => [node('Form', {}, { padding: '56px 24px' })],
  },
  {
    id: 'sec-contact-map',
    name: 'Location Card + Map',
    category: 'Contact',
    description: 'Interactive map paired with address card',
    keywords: ['map', 'directions', 'location'],
    previewHint: { layout: 'split', accentLabel: 'Map + Address' },
    buildBlocks: () => [
      node('SplitLayout', { ratio: '40/60', gap: '28px' }, { padding: '48px 24px' }, {
        children: [
          node('LocationCard', {}, { padding: '24px' }),
          node('Map', {}, { padding: '0' }),
        ],
      }),
    ],
  },

  // =========================================================================
  // FAQ (2)
  // =========================================================================
  {
    id: 'sec-faq-simple',
    name: 'Simple FAQ Accordion',
    category: 'FAQ',
    description: 'Centered heading with expandable FAQ items',
    keywords: ['faq', 'questions', 'accordion'],
    previewHint: { layout: 'stack', accentLabel: 'Simple FAQ' },
    buildBlocks: () => [
      node('Section', { maxWidth: '820px', ariaLabel: 'FAQ' }, { padding: '56px 24px' }, {
        children: [
          node('Heading', { text: 'Frequently Asked Questions', level: 'h2', align: 'center' }, { padding: '0 0 20px' }),
          node('FAQ', {}, { padding: '0' }),
        ],
      }),
    ],
  },
  {
    id: 'sec-faq-2col',
    name: 'Two-Column FAQ + Help Card',
    category: 'FAQ',
    description: 'FAQ accordion paired with direct support card',
    keywords: ['faq', 'two column', 'support'],
    previewHint: { layout: 'split', accentLabel: '2-Col FAQ' },
    buildBlocks: () => [
      node('SplitLayout', { ratio: '40/60', gap: '32px' }, { padding: '56px 24px' }, {
        children: [
          node('Stack', { direction: 'vertical', gap: '12px', align: 'flex-start', justify: 'flex-start', wrap: false }, { padding: '0' }, {
            children: [
              node('Heading', { text: 'Common Questions', level: 'h2', align: 'left' }, { padding: '0' }),
              node('Text', { text: 'Need help with a wholesale or custom glaze inquiry? Reach out directly.', align: 'left' }, { padding: '0' }),
              node('Button', { label: 'Contact Studio', url: '/contact.html', variant: 'outline' }, { padding: '4px 0 0' }),
            ],
          }),
          node('FAQ', {}, { padding: '0' }),
        ],
      }),
    ],
  },

  // =========================================================================
  // FOOTERS (3)
  // =========================================================================
  {
    id: 'sec-foot-minimal',
    name: 'Minimal Footer',
    category: 'Footers',
    description: 'Single-row copyright and essential links',
    keywords: ['footer', 'minimal', 'copyright'],
    previewHint: { layout: 'bar', accentLabel: 'Minimal Footer' },
    buildBlocks: () => [node('Footer', {}, { padding: '32px 24px' })],
  },
  {
    id: 'sec-foot-multi',
    name: 'Multi-Column Directory Footer',
    category: 'Footers',
    description: 'Brand summary alongside two link columns and closing bar',
    keywords: ['footer', 'columns', 'directory'],
    previewHint: { layout: 'grid-3', accentLabel: 'Multi-Col Footer' },
    buildBlocks: () => [
      node('Section', { maxWidth: '1120px', ariaLabel: 'Site footer' }, { padding: '48px 24px', background: 'var(--surface)' }, {
        children: [
          node('Grid', { columns: 3, gap: '28px' }, { padding: '0 0 24px' }, {
            children: [
              node('Stack', { direction: 'vertical', gap: '8px', align: 'flex-start', justify: 'flex-start', wrap: false }, { padding: '0' }, {
                children: [
                  node('Heading', { text: 'North & Co.', level: 'h3', align: 'left' }, { padding: '0' }),
                  node('Text', { text: 'Small-batch stoneware crafted in Pune.', align: 'left' }, { padding: '0' }),
                  node('SocialIcons', {}, { padding: '4px 0 0' }),
                ],
              }),
              node('VerticalNav', { title: 'Shop', links: [{ label: 'All Ceramics', url: '/shop.html' }, { label: 'Tableware', url: '/shop.html' }, { label: 'Gift Cards', url: '/shop.html' }] }, { padding: '0' }),
              node('VerticalNav', { title: 'Studio', links: [{ label: 'About Us', url: '/about.html' }, { label: 'Journal', url: '/blog.html' }, { label: 'Contact', url: '/contact.html' }] }, { padding: '0' }),
            ],
          }),
          node('Footer', {}, { padding: '0' }),
        ],
      }),
    ],
  },
  {
    id: 'sec-foot-newsletter',
    name: 'Newsletter & Social Footer',
    category: 'Footers',
    description: 'Newsletter dispatch signup paired with social links and footer',
    keywords: ['footer', 'newsletter', 'social'],
    previewHint: { layout: 'stack', accentLabel: 'Newsletter Footer' },
    buildBlocks: () => [
      node('Section', { maxWidth: '1120px', ariaLabel: 'Newsletter footer' }, { padding: '48px 24px', background: 'var(--surface)' }, {
        children: [
          node('Newsletter', {}, { padding: '0 0 24px' }),
          node('Footer', {}, { padding: '0' }),
        ],
      }),
    ],
  },
];
