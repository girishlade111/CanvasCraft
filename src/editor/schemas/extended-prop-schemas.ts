import { z } from 'zod';

const MAX_STR = 50_000;
const MAX_URL = 2_000_000;
const str = (max = MAX_STR) => z.string().max(max);

const linkSchema = z.object({ label: str(500).default('Link'), url: str(MAX_URL).default('#') }).passthrough();
const stringList = (maxItems = 100, itemMax = 1000) => z.array(str(itemMax)).max(maxItems).optional();

export const EXTENDED_PROP_SCHEMAS = {
  // Layout & Structure
  Section: z.object({ maxWidth: str(100).optional(), paddingY: str(100).optional(), ariaLabel: str(300).optional() }).passthrough(),
  MainContent: z.object({ idAttr: str(100).optional(), maxWidth: str(100).optional() }).passthrough(),
  Article: z.object({ maxWidth: str(100).optional(), ariaLabel: str(300).optional() }).passthrough(),
  Aside: z.object({ ariaLabel: str(300).optional(), width: str(100).optional() }).passthrough(),
  Stack: z.object({
    direction: z.enum(['vertical', 'horizontal']).optional(),
    gap: str(100).optional(),
    align: str(100).optional(),
    justify: str(100).optional(),
    wrap: z.boolean().optional(),
  }).passthrough(),
  SplitLayout: z.object({
    ratio: z.enum(['30/70', '40/60', '50/50', '60/40', '70/30']).optional(),
    gap: str(100).optional(),
    reverseOnMobile: z.boolean().optional(),
  }).passthrough(),
  SidebarLayout: z.object({
    sidebarPosition: z.enum(['left', 'right']).optional(),
    sidebarWidth: str(100).optional(),
    gap: str(100).optional(),
    stickySidebar: z.boolean().optional(),
  }).passthrough(),
  Card: z.object({
    elevation: z.enum(['flat', 'soft', 'crisp']).optional(),
    bordered: z.boolean().optional(),
    interactiveHover: z.boolean().optional(),
  }).passthrough(),
  StickyContainer: z.object({
    topOffset: z.number().finite().min(0).max(500).optional(),
    zIndex: z.number().int().min(0).max(100).optional(),
  }).passthrough(),
  ScrollContainer: z.object({
    axis: z.enum(['vertical', 'horizontal']).optional(),
    maxHeight: str(100).optional(),
    snapType: z.enum(['none', 'proximity', 'mandatory']).optional(),
  }).passthrough(),

  // Typography & Basic
  Icon: z.object({
    name: str(100).optional(),
    size: z.number().finite().min(8).max(256).optional(),
    color: str(100).optional(),
    strokeWidth: z.number().finite().min(0.5).max(5).optional(),
    label: str(300).optional(),
  }).passthrough(),
  Badge: z.object({
    text: str(200).optional(),
    variant: z.enum(['neutral', 'brand', 'success', 'warning', 'danger']).optional(),
    size: z.enum(['sm', 'md']).optional(),
  }).passthrough(),
  TagList: z.object({
    tags: stringList(50, 200),
    variant: z.enum(['outline', 'soft']).optional(),
    gap: str(50).optional(),
  }).passthrough(),
  Avatar: z.object({
    src: str(MAX_URL).optional(),
    alt: str(500).optional(),
    name: str(200).optional(),
    size: z.number().finite().min(16).max(320).optional(),
    shape: z.enum(['circle', 'rounded']).optional(),
  }).passthrough(),
  Blockquote: z.object({
    quote: str(5000).optional(),
    author: str(300).optional(),
    citation: str(500).optional(),
    citationUrl: str(MAX_URL).optional(),
  }).passthrough(),
  HighlightText: z.object({
    prefix: str(2000).optional(),
    highlighted: str(1000).optional(),
    suffix: str(2000).optional(),
    highlightColor: str(100).optional(),
  }).passthrough(),
  CodeBlock: z.object({
    code: str(100_000).optional(),
    language: str(60).optional(),
    showLineNumbers: z.boolean().optional(),
    showCopyButton: z.boolean().optional(),
    caption: str(500).optional(),
  }).passthrough(),
  InlineCode: z.object({ code: str(500).optional(), label: str(300).optional() }).passthrough(),
  BulletList: z.object({
    ordered: z.boolean().optional(),
    items: stringList(100, 2000),
    spacing: str(50).optional(),
  }).passthrough(),
  DefinitionList: z.object({
    items: z.array(z.object({ term: str(500).default(''), description: str(5000).default('') }).passthrough()).max(100).optional(),
    layout: z.enum(['stacked', 'grid']).optional(),
  }).passthrough(),
  TextLink: z.object({
    label: str(500).optional(),
    url: str(MAX_URL).optional(),
    openInNewTab: z.boolean().optional(),
    underline: z.boolean().optional(),
  }).passthrough(),
  StatusIndicator: z.object({
    label: str(300).optional(),
    status: z.enum(['online', 'busy', 'offline', 'maintenance']).optional(),
    pulse: z.boolean().optional(),
  }).passthrough(),
  ProgressBar: z.object({
    label: str(300).optional(),
    value: z.number().finite().min(0).max(10000).optional(),
    max: z.number().finite().min(1).max(10000).optional(),
    showPercent: z.boolean().optional(),
  }).passthrough(),

  // Media
  Figure: z.object({
    src: str(MAX_URL).optional(),
    alt: str(1000).optional(),
    caption: str(2000).optional(),
    aspectRatio: z.enum(['auto', '16/9', '4/3', '1/1']).optional(),
  }).passthrough(),
  ImageCard: z.object({
    src: str(MAX_URL).optional(),
    alt: str(1000).optional(),
    title: str(500).optional(),
    description: str(2000).optional(),
    ctaLabel: str(300).optional(),
    ctaUrl: str(MAX_URL).optional(),
  }).passthrough(),
  BeforeAfter: z.object({
    beforeSrc: str(MAX_URL).optional(),
    beforeAlt: str(1000).optional(),
    beforeLabel: str(200).optional(),
    afterSrc: str(MAX_URL).optional(),
    afterAlt: str(1000).optional(),
    afterLabel: str(200).optional(),
    initialPosition: z.number().finite().min(5).max(95).optional(),
  }).passthrough(),
  ImageLightbox: z.object({
    src: str(MAX_URL).optional(),
    alt: str(1000).optional(),
    caption: str(2000).optional(),
    zoomLabel: str(200).optional(),
  }).passthrough(),
  MasonryGallery: z.object({
    columns: z.number().int().min(1).max(6).optional(),
    gap: str(50).optional(),
    images: z.array(z.object({ src: str(MAX_URL).default(''), alt: str(1000).default(''), caption: str(500).optional() }).passthrough()).max(100).optional(),
  }).passthrough(),
  LogoGrid: z.object({
    title: str(500).optional(),
    columns: z.number().int().min(2).max(8).optional(),
    logos: z.array(z.object({ name: str(200).default(''), src: str(MAX_URL).default(''), url: str(MAX_URL).optional() }).passthrough()).max(50).optional(),
  }).passthrough(),
  FileDownload: z.object({
    title: str(500).optional(),
    fileName: str(300).optional(),
    fileSize: str(100).optional(),
    fileType: str(100).optional(),
    url: str(MAX_URL).optional(),
    description: str(2000).optional(),
  }).passthrough(),

  // Navigation
  Breadcrumbs: z.object({
    items: z.array(linkSchema).max(20).optional(),
    separator: z.enum(['/', '>', '|']).optional(),
  }).passthrough(),
  VerticalNav: z.object({
    title: str(300).optional(),
    links: z.array(z.object({ label: str(300).default(''), url: str(MAX_URL).default('#'), badge: str(100).optional() }).passthrough()).max(50).optional(),
  }).passthrough(),
  DropdownMenu: z.object({
    label: str(300).optional(),
    items: z.array(z.object({ label: str(300).default(''), url: str(MAX_URL).default('#'), description: str(500).optional() }).passthrough()).max(30).optional(),
  }).passthrough(),
  MegaMenu: z.object({
    brand: str(300).optional(),
    groups: z.array(z.object({ title: str(300).default(''), links: z.array(linkSchema).max(20).default([]) }).passthrough()).max(8).optional(),
  }).passthrough(),
  Pagination: z.object({
    currentPage: z.number().int().min(1).max(1000).optional(),
    totalPages: z.number().int().min(1).max(1000).optional(),
    baseUrl: str(MAX_URL).optional(),
    showLabels: z.boolean().optional(),
  }).passthrough(),
  StepNav: z.object({
    steps: z.array(z.object({ title: str(300).default(''), description: str(500).default(''), url: str(MAX_URL).optional() }).passthrough()).max(20).optional(),
    activeStep: z.number().int().min(1).max(20).optional(),
  }).passthrough(),
  TableOfContents: z.object({
    title: str(300).optional(),
    items: z.array(z.object({ label: str(300).default(''), anchorId: str(200).default(''), level: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(2) }).passthrough()).max(50).optional(),
  }).passthrough(),
  BackToTop: z.object({
    label: str(200).optional(),
    variant: z.enum(['solid', 'outline']).optional(),
    align: z.enum(['left', 'center', 'right']).optional(),
  }).passthrough(),
  SkipLink: z.object({
    label: str(300).optional(),
    targetId: str(200).optional(),
  }).passthrough(),

  // Interactive
  Tooltip: z.object({
    triggerLabel: str(300).optional(),
    content: str(1000).optional(),
    placement: z.enum(['top', 'bottom', 'left', 'right']).optional(),
  }).passthrough(),
  Popover: z.object({
    triggerLabel: str(300).optional(),
    title: str(300).optional(),
    body: str(5000).optional(),
  }).passthrough(),
  Dialog: z.object({
    triggerLabel: str(300).optional(),
    title: str(300).optional(),
    body: str(10_000).optional(),
    confirmLabel: str(300).optional(),
  }).passthrough(),
  Drawer: z.object({
    triggerLabel: str(300).optional(),
    title: str(300).optional(),
    body: str(10_000).optional(),
    side: z.enum(['left', 'right']).optional(),
  }).passthrough(),
  Collapsible: z.object({
    summary: str(500).optional(),
    content: str(10_000).optional(),
    defaultOpen: z.boolean().optional(),
  }).passthrough(),
  ToggleSwitch: z.object({
    label: str(300).optional(),
    description: str(1000).optional(),
    defaultChecked: z.boolean().optional(),
  }).passthrough(),
  SegmentedControl: z.object({
    options: z.array(z.object({ label: str(200).default(''), value: str(200).default(''), content: str(5000).optional() }).passthrough()).max(12).optional(),
    defaultValue: str(200).optional(),
  }).passthrough(),
  AlertBanner: z.object({
    title: str(300).optional(),
    message: str(2000).optional(),
    variant: z.enum(['info', 'success', 'warning', 'error']).optional(),
    dismissible: z.boolean().optional(),
  }).passthrough(),
  Stepper: z.object({
    steps: z.array(z.object({ title: str(300).default(''), content: str(5000).default('') }).passthrough()).max(15).optional(),
    initialStep: z.number().int().min(1).max(15).optional(),
  }).passthrough(),

  // Marketing & Conversion
  CallToAction: z.object({
    eyebrow: str(200).optional(),
    title: str(500).optional(),
    description: str(3000).optional(),
    primaryLabel: str(300).optional(),
    primaryUrl: str(MAX_URL).optional(),
    secondaryLabel: str(300).optional(),
    secondaryUrl: str(MAX_URL).optional(),
    align: z.enum(['left', 'center']).optional(),
  }).passthrough(),
  FeatureCard: z.object({
    icon: str(100).optional(),
    title: str(300).optional(),
    description: str(2000).optional(),
    linkLabel: str(200).optional(),
    linkUrl: str(MAX_URL).optional(),
  }).passthrough(),
  BenefitList: z.object({
    title: str(300).optional(),
    items: stringList(50, 500),
    columns: z.number().int().min(1).max(4).optional(),
  }).passthrough(),
  RatingStars: z.object({
    rating: z.number().finite().min(0).max(10).optional(),
    maxRating: z.number().int().min(1).max(10).optional(),
    reviewCount: z.number().int().min(0).max(1_000_000).optional(),
    label: str(300).optional(),
  }).passthrough(),
  PricingCard: z.object({
    name: str(300).optional(),
    price: str(100).optional(),
    period: str(100).optional(),
    description: str(1000).optional(),
    features: stringList(50, 500),
    ctaLabel: str(300).optional(),
    ctaUrl: str(MAX_URL).optional(),
    highlighted: z.boolean().optional(),
    badge: str(100).optional(),
  }).passthrough(),
  ComparisonTable: z.object({
    plans: stringList(8, 200),
    rows: z.array(z.object({ feature: str(500).default(''), values: z.array(str(300)).max(8).default([]) }).passthrough()).max(100).optional(),
  }).passthrough(),
  AnnouncementBar: z.object({
    badge: str(100).optional(),
    message: str(500).optional(),
    linkLabel: str(200).optional(),
    linkUrl: str(MAX_URL).optional(),
    dismissible: z.boolean().optional(),
  }).passthrough(),
  TeamMemberCard: z.object({
    name: str(300).optional(),
    role: str(300).optional(),
    bio: str(2000).optional(),
    avatar: str(MAX_URL).optional(),
    linkUrl: str(MAX_URL).optional(),
  }).passthrough(),
  Timeline: z.object({
    items: z.array(z.object({ date: str(200).default(''), title: str(300).default(''), description: str(2000).default('') }).passthrough()).max(50).optional(),
  }).passthrough(),
  CaseStudyCard: z.object({
    category: str(200).optional(),
    title: str(500).optional(),
    metric: str(200).optional(),
    summary: str(2000).optional(),
    image: str(MAX_URL).optional(),
    url: str(MAX_URL).optional(),
  }).passthrough(),

  // Forms & Inputs
  FormContainer: z.object({
    title: str(300).optional(),
    successMessage: str(1000).optional(),
    submitUrl: str(MAX_URL).optional(),
    resetOnSubmit: z.boolean().optional(),
  }).passthrough(),
  TextField: z.object({
    name: str(200).optional(),
    label: str(300).optional(),
    inputType: z.enum(['text', 'email', 'password', 'number', 'tel', 'url']).optional(),
    placeholder: str(300).optional(),
    required: z.boolean().optional(),
    helpText: str(500).optional(),
  }).passthrough(),
  TextareaField: z.object({
    name: str(200).optional(),
    label: str(300).optional(),
    placeholder: str(300).optional(),
    rows: z.number().int().min(2).max(20).optional(),
    required: z.boolean().optional(),
    helpText: str(500).optional(),
  }).passthrough(),
  SelectField: z.object({
    name: str(200).optional(),
    label: str(300).optional(),
    placeholder: str(300).optional(),
    options: stringList(100, 300),
    required: z.boolean().optional(),
    helpText: str(500).optional(),
  }).passthrough(),
  CheckboxField: z.object({
    name: str(200).optional(),
    label: str(500).optional(),
    defaultChecked: z.boolean().optional(),
    required: z.boolean().optional(),
    helpText: str(500).optional(),
  }).passthrough(),
  RadioGroupField: z.object({
    name: str(200).optional(),
    label: str(300).optional(),
    options: stringList(50, 300),
    defaultValue: str(300).optional(),
    required: z.boolean().optional(),
  }).passthrough(),
  RangeField: z.object({
    name: str(200).optional(),
    label: str(300).optional(),
    min: z.number().finite().min(-10000).max(10000).optional(),
    max: z.number().finite().min(-10000).max(10000).optional(),
    step: z.number().finite().min(0.01).max(1000).optional(),
    defaultValue: z.number().finite().optional(),
  }).passthrough(),
  DateField: z.object({
    name: str(200).optional(),
    label: str(300).optional(),
    mode: z.enum(['date', 'time']).optional(),
    min: str(50).optional(),
    max: str(50).optional(),
    required: z.boolean().optional(),
  }).passthrough(),
  FileField: z.object({
    name: str(200).optional(),
    label: str(300).optional(),
    accept: str(300).optional(),
    maxSizeMb: z.number().finite().min(1).max(500).optional(),
    helpText: str(500).optional(),
  }).passthrough(),
  FormButton: z.object({
    label: str(300).optional(),
    actionType: z.enum(['submit', 'reset']).optional(),
    variant: z.enum(['solid', 'outline']).optional(),
  }).passthrough(),

  // Social, Business & Utility
  SocialShare: z.object({
    title: str(300).optional(),
    url: str(MAX_URL).optional(),
    platforms: z.array(z.enum(['x', 'linkedin', 'email', 'copy'])).max(10).optional(),
  }).passthrough(),
  BusinessHours: z.object({
    title: str(300).optional(),
    timezone: str(100).optional(),
    hours: z.array(z.object({ day: str(100).default(''), hours: str(100).default(''), closed: z.boolean().optional() }).passthrough()).max(14).optional(),
  }).passthrough(),
  LocationCard: z.object({
    name: str(300).optional(),
    address: str(500).optional(),
    phone: str(100).optional(),
    email: str(200).optional(),
    directionsUrl: str(MAX_URL).optional(),
  }).passthrough(),
  CookieNotice: z.object({
    message: str(1000).optional(),
    acceptLabel: str(200).optional(),
    declineLabel: str(200).optional(),
    policyUrl: str(MAX_URL).optional(),
  }).passthrough(),
  EmptyState: z.object({
    title: str(300).optional(),
    description: str(1000).optional(),
    ctaLabel: str(200).optional(),
    ctaUrl: str(MAX_URL).optional(),
  }).passthrough(),
  SkeletonBlock: z.object({
    variant: z.enum(['card', 'list', 'text']).optional(),
    lines: z.number().int().min(1).max(12).optional(),
  }).passthrough(),
  EventCard: z.object({
    title: str(300).optional(),
    date: str(100).optional(),
    time: str(100).optional(),
    location: str(300).optional(),
    description: str(2000).optional(),
    ctaLabel: str(200).optional(),
    ctaUrl: str(MAX_URL).optional(),
  }).passthrough(),
  AuthorCard: z.object({
    name: str(300).optional(),
    role: str(300).optional(),
    bio: str(2000).optional(),
    avatar: str(MAX_URL).optional(),
    url: str(MAX_URL).optional(),
  }).passthrough(),

  // Components
  Slot: z.object({
    slotId: str(200).optional(),
    name: str(300).optional(),
    description: str(1000).optional(),
    allowedChildTypes: stringList(50, 100),
  }).passthrough(),
  ComponentInstance: z.object({
    label: str(300).optional(),
  }).passthrough(),
};
