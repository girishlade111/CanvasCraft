import type { BlockType, EditorComponent, SitePage, SiteProject, SiteTheme } from './editor-types';

export const uid = (prefix = 'b') => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const slugify = (value: string) =>
  value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'page';

export const defaultTheme: SiteTheme = {
  primary: '#1b6c80',
  background: '#f9fbfc',
  surface: '#ffffff',
  text: '#131416',
  muted: '#5d5f60',
  radius: 8,
  maxWidth: 1120,
  font: 'IBM Plex Sans',
};

const pic = (seed: string) => `https://picsum.photos/seed/${seed}/800/600`;

export const defaultProps: Record<BlockType, Record<string, any>> = {
  Navbar: {
    brand: 'North & Co.',
    links: [
      { label: 'Work', url: '#work' },
      { label: 'About', url: '/about.html' },
      { label: 'Contact', url: '/contact.html' },
    ],
  },
  Hero: {
    title: 'Objects for everyday use',
    subtitle: 'Small-batch ceramics made slowly, meant to be used every day.',
    buttonLabel: 'See the collection',
    buttonUrl: '#work',
    image: pic('hero-clay'),
  },
  Heading: { text: 'A heading that says what this is', level: 'h2', align: 'left' },
  Text: { text: 'Write the copy for this section here. Keep it plain, specific and useful.', align: 'left' },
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
  Features: {
    items: [
      { title: 'Made by hand', text: 'Thrown and finished in small batches.' },
      { title: 'Honest materials', text: 'Stoneware and ash glazes, no shortcuts.' },
      { title: 'Built to last', text: 'Made for daily use, not a shelf.' },
    ],
  },
  Pricing: {
    plans: [
      { name: 'Single piece', price: '$48', features: 'One piece\nGift wrapping', cta: 'Choose a piece', url: '/contact.html' },
      { name: 'Studio set', price: '$180', features: 'Four pieces\nFree shipping', cta: 'Order the set', url: '/contact.html' },
    ],
  },
  Testimonial: {
    quote: 'The mug has become the first thing I reach for every morning.',
    author: 'Mira L.',
    role: 'Returning customer',
  },
  FAQ: {
    items: [
      { question: 'How long does an order take?', answer: 'Pieces ship within five working days.' },
      { question: 'Can I commission a piece?', answer: 'Yes. Send us a note with the size and glaze you have in mind.' },
      { question: 'Are pieces dishwasher safe?', answer: 'Yes, though hand washing keeps the glaze brighter.' },
    ],
  },
  Form: { title: 'Get in touch', recipient: '', buttonLabel: 'Send message' },
  Divider: { spacing: 32 },
  Spacer: { height: 48 },
  Video: { url: '' },
  Embed: { html: '<div class="cc-note">Your custom HTML goes here.</div>' },
  Footer: {
    text: '© 2026 North & Co. All rights reserved.',
    links: [{ label: 'Instagram', url: 'https://instagram.com' }],
  },
};

export const defaultStyles: Record<BlockType, Record<string, string>> = {
  Navbar: { padding: '16px 24px', background: 'var(--surface)' },
  Hero: { padding: '96px 24px', background: 'var(--surface)' },
  Heading: { padding: '24px', background: 'transparent' },
  Text: { padding: '16px 24px', background: 'transparent' },
  Button: { padding: '16px 24px', background: 'transparent' },
  Image: { padding: '24px', background: 'transparent' },
  Gallery: { padding: '48px 24px', background: 'var(--surface)' },
  Features: { padding: '72px 24px', background: 'var(--surface)' },
  Pricing: { padding: '72px 24px', background: 'var(--surface)' },
  Testimonial: { padding: '72px 24px', background: 'var(--surface)' },
  FAQ: { padding: '72px 24px', background: 'var(--surface)' },
  Form: { padding: '72px 24px', background: 'var(--surface)' },
  Divider: { padding: '0 24px', background: 'transparent' },
  Spacer: { padding: '0', background: 'transparent' },
  Video: { padding: '48px 24px', background: 'var(--surface)' },
  Embed: { padding: '24px', background: 'transparent' },
  Footer: { padding: '32px 24px', background: 'var(--surface)' },
};

export const blockDefs: { type: BlockType; label: string; tile: string; group: string; note: string }[] = [
  { type: 'Navbar', label: 'Navigation', tile: 'N', group: 'Structure', note: 'Brand and menu links' },
  { type: 'Hero', label: 'Hero', tile: 'H', group: 'Structure', note: 'Headline and call to action' },
  { type: 'Footer', label: 'Footer', tile: 'F', group: 'Structure', note: 'Closing note and links' },
  { type: 'Divider', label: 'Divider', tile: '—', group: 'Structure', note: 'A quiet rule' },
  { type: 'Spacer', label: 'Spacer', tile: '↕', group: 'Structure', note: 'Vertical breathing room' },
  { type: 'Heading', label: 'Heading', tile: 'H', group: 'Content', note: 'Section title' },
  { type: 'Text', label: 'Paragraph', tile: 'T', group: 'Content', note: 'Body copy' },
  { type: 'Image', label: 'Image', tile: 'I', group: 'Content', note: 'Picture with caption' },
  { type: 'Gallery', label: 'Gallery', tile: 'G', group: 'Content', note: 'Image grid' },
  { type: 'Video', label: 'Video', tile: 'V', group: 'Content', note: 'YouTube or Vimeo embed' },
  { type: 'Embed', label: 'Custom HTML', tile: '</>', group: 'Content', note: 'Your own markup' },
  { type: 'Button', label: 'Button', tile: 'B', group: 'Conversion', note: 'Link or call to action' },
  { type: 'Features', label: 'Feature list', tile: 'F', group: 'Conversion', note: 'Three clear benefits' },
  { type: 'Pricing', label: 'Pricing', tile: '$', group: 'Conversion', note: 'Plans and prices' },
  { type: 'Testimonial', label: 'Testimonial', tile: 'Q', group: 'Conversion', note: 'One customer quote' },
  { type: 'FAQ', label: 'FAQ', tile: '?', group: 'Conversion', note: 'Accordion questions' },
  { type: 'Form', label: 'Contact form', tile: 'Fm', group: 'Conversion', note: 'Name, email and message' },
];

export const makeBlock = (type: BlockType): EditorComponent => ({
  id: uid(type.toLowerCase()),
  type,
  props: structuredClone(defaultProps[type]),
  styles: { ...defaultStyles[type] },
});

const seedBlock = (id: string, type: BlockType, props: Record<string, any> = {}): EditorComponent => ({
  id,
  type,
  props: { ...defaultProps[type], ...props },
  styles: { ...defaultStyles[type] },
});

const makePage = (id: string, name: string, slug: string, title: string, description: string, blocks: EditorComponent[]): SitePage =>
  ({ id, name, slug, title, description, blocks });

export const starterProject = (): SiteProject => ({
  version: 1,
  name: 'North & Co.',
  activePageId: 'page-home',
  theme: { ...defaultTheme },
  updatedAt: Date.now(),
  pages: [
    makePage('page-home', 'Home', 'index', 'North & Co. — ceramics for everyday use', 'Small-batch stoneware made to be used every day.', [
      seedBlock('seed-home-nav', 'Navbar'),
      seedBlock('seed-home-hero', 'Hero'),
      seedBlock('seed-home-features', 'Features', { text: undefined }),
      seedBlock('seed-home-testimonial', 'Testimonial'),
      seedBlock('seed-home-footer', 'Footer'),
    ]),
    makePage('page-about', 'About', 'about', 'About North & Co.', 'How and why we make our ceramics.', [
      seedBlock('seed-about-nav', 'Navbar'),
      seedBlock('seed-about-heading', 'Heading', { text: 'Made slowly, on purpose' }),
      seedBlock('seed-about-text', 'Text', { text: 'We throw every piece by hand in small batches. Nothing is rushed, and nothing is made to be thrown away.' }),
      seedBlock('seed-about-image', 'Image'),
      seedBlock('seed-about-footer', 'Footer'),
    ]),
    makePage('page-contact', 'Contact', 'contact', 'Contact North & Co.', 'Ask about a piece or commission.', [
      seedBlock('seed-contact-nav', 'Navbar'),
      seedBlock('seed-contact-heading', 'Heading', { text: 'Get in touch' }),
      seedBlock('seed-contact-form', 'Form'),
      seedBlock('seed-contact-footer', 'Footer'),
    ]),
  ],
});

export const findPage = (project: SiteProject, id: string) => project.pages.find((page) => page.id === id) ?? project.pages[0];
