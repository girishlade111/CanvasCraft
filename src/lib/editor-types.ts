import type { CSSProperties } from 'react';
import type {
  BlockStateStyles,
  CssAnimationSpec,
  DesignToken,
  StyleClassDefinition,
} from '@/editor/styles/types/style-types';
import type {
  BreakpointEditingMode,
  ResponsiveAnimationOverride,
  ResponsiveBreakpoint,
  ResponsiveMediaEntry,
  ResponsiveVisibilityState,
  ViewportHeightMode,
  ViewportOrientation,
} from '@/editor/responsive/types/responsive-types';

export type {
  BlockStateStyles,
  BreakpointEditingMode,
  CssAnimationSpec,
  DesignToken,
  ResponsiveAnimationOverride,
  ResponsiveBreakpoint,
  ResponsiveMediaEntry,
  ResponsiveVisibilityState,
  StyleClassDefinition,
  ViewportHeightMode,
  ViewportOrientation,
};

export type BlockType =
  | 'Navbar'
  | 'Hero'
  | 'Container'
  | 'Grid'
  | 'Columns'
  | 'Heading'
  | 'Text'
  | 'RichText'
  | 'Button'
  | 'Image'
  | 'Gallery'
  | 'Carousel'
  | 'Tabs'
  | 'Accordion'
  | 'Table'
  | 'Map'
  | 'SocialIcons'
  | 'SearchBar'
  | 'Audio'
  | 'Features'
  | 'Pricing'
  | 'Testimonial'
  | 'StatsCounter'
  | 'Countdown'
  | 'FAQ'
  | 'Form'
  | 'Newsletter'
  | 'Booking'
  | 'ProductGrid'
  | 'BlogFeed'
  | 'MemberPortal'
  | 'Popup'
  | 'Divider'
  | 'Spacer'
  | 'Video'
  | 'Embed'
  | 'Footer';

/** Backwards-compatible alias used by older imports. */
export type ComponentType = BlockType;
export type ComponentStyle = CSSProperties;

export type AnimationType =
  | 'none'
  | 'fade-in'
  | 'fade-up'
  | 'slide-left'
  | 'slide-right'
  | 'zoom-in'
  | 'reveal-scroll';

export type HoverEffectType = 'none' | 'lift' | 'scale' | 'glow' | 'border-accent';

export interface BlockAnimation {
  type: AnimationType;
  durationMs?: number;
  delayMs?: number;
  hover?: HoverEffectType;
}

export type ResponsiveStyles = Record<string, ComponentStyle | undefined>;

export interface EditorComponent<T extends BlockType = BlockType> {
  id: string;
  type: T;
  props: [T] extends [keyof BlockPropsMap]
    ? BlockType extends T
      ? Record<string, unknown>
      : Partial<BlockPropsMap[T]> & Record<string, unknown>
    : Record<string, unknown>;
  styles: ComponentStyle;
  responsive?: ResponsiveStyles;
  classNames?: string[];
  stateStyles?: BlockStateStyles;
  animation?: BlockAnimation;
  cssAnimation?: CssAnimationSpec;
  responsiveAnimation?: Record<string, ResponsiveAnimationOverride | undefined>;
  responsiveMedia?: Record<string, ResponsiveMediaEntry | undefined>;
  responsiveVisibility?: Record<string, ResponsiveVisibilityState | undefined>;
  children?: EditorComponent[];
  hiddenOnDesktop?: boolean;
  hiddenOnTablet?: boolean;
  hiddenOnMobile?: boolean;
  locked?: boolean;
  lockedBy?: string;
}

export type CanvasTool = 'select' | 'hand';

export interface CanvasViewportState {
  zoom: number;
  panX: number;
  panY: number;
  activeTool: CanvasTool;
  showGrid: boolean;
  showGuides: boolean;
  showDimensions: boolean;
  snappingEnabled: boolean;
  viewportWidth: number;
  viewportHeight: number;
  viewportHeightMode: ViewportHeightMode;
  selectedDevicePresetId: string | null;
  activeBreakpointId: string;
  breakpointEditingMode: BreakpointEditingMode;
  orientation: ViewportOrientation;
  showRuler: boolean;
  showBreakpointMarkers: boolean;
}

export type TypedEditorComponent<T extends BlockType = BlockType> = {
  [K in T]: EditorComponent<K>;
}[T];

export type RenderMode = 'editor' | 'preview' | 'staging' | 'local-live' | 'export';

export interface SitePage {
  id: string;
  name: string;
  slug: string;
  title: string;
  description: string;
  ogImage?: string;
  canonicalUrl?: string;
  noIndex?: boolean;
  isDynamic?: boolean;
  collectionId?: string;
  requiresAuth?: boolean;
  allowedTiers?: string[];
  abTest?: {
    enabled: boolean;
    variantBName: string;
    trafficSplit: number; // 0-100 percentage for variant B
    blocksB: EditorComponent[];
  };
  blocks: EditorComponent[];
}

export interface SiteTheme {
  primary: string;
  secondary?: string;
  accent?: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
  border?: string;
  radius: number;
  maxWidth: number;
  font: string;
  headingFont?: string;
  baseFontSize?: number;
  buttonStyle?: 'solid' | 'outline' | 'pill';
  shadowDepth?: 'flat' | 'soft' | 'crisp';
  logoSvg?: string;
}

export interface CmsFieldDef {
  id: string;
  key: string;
  label: string;
  type: 'text' | 'richtext' | 'image' | 'number' | 'boolean' | 'date';
  required?: boolean;
}

export interface CmsCollection {
  id: string;
  name: string;
  slug: string;
  fields: CmsFieldDef[];
}

export interface CmsItem {
  id: string;
  collectionId: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  coverImage?: string;
  category: string;
  tags: string[];
  author: string;
  published: boolean;
  createdAt: number;
  updatedAt: number;
  customFields?: Record<string, any>;
}

export interface CommentItem {
  id: string;
  siteId: string;
  itemId: string;
  itemTitle: string;
  authorName: string;
  authorEmail: string;
  body: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
}

export interface ProductVariant {
  id: string;
  name: string;
  priceDelta?: number;
  stock: number;
}

export interface ProductItem {
  id: string;
  title: string;
  slug: string;
  description: string;
  price: number;
  compareAtPrice?: number;
  currency: string;
  sku: string;
  stock: number;
  category: string;
  image: string;
  variants: ProductVariant[];
  isDigital?: boolean;
  digitalFileName?: string;
  digitalFileContent?: string;
  active: boolean;
}

export interface CouponCode {
  code: string;
  percentOff: number;
  active: boolean;
}

export interface PaymentGatewayConfig {
  razorpay: { enabled: boolean; keyId: string; mode: 'test' | 'live' };
  stripe: { enabled: boolean; publishableKey: string; mode: 'test' | 'live' };
  paypal: { enabled: boolean; clientId: string; mode: 'sandbox' | 'live' };
  taxPercent: number;
  shippingFlat: number;
  currency: string;
}

export interface OrderItem {
  id: string;
  siteId: string;
  customerName: string;
  customerEmail: string;
  shippingAddress: string;
  items: { productId: string; title: string; variant?: string; qty: number; price: number; isDigital?: boolean; digitalFileName?: string; digitalFileContent?: string }[];
  subtotal: number;
  discount: number;
  tax: number;
  shipping: number;
  total: number;
  couponCode?: string;
  gateway: 'razorpay' | 'stripe' | 'paypal' | 'cod';
  paymentId: string;
  status: 'pending' | 'paid' | 'shipped' | 'delivered' | 'refunded';
  createdAt: number;
}

export interface FormFieldDef {
  id: string;
  name: string;
  label: string;
  type: 'text' | 'email' | 'phone' | 'textarea' | 'select' | 'checkbox' | 'radio' | 'date' | 'file';
  required?: boolean;
  placeholder?: string;
  options?: string[];
  step?: number;
}

export interface FormSubmission {
  id: string;
  siteId: string;
  formId: string;
  formTitle: string;
  data: Record<string, any>;
  alertEmail?: string;
  alertSentSimulated?: boolean;
  createdAt: number;
}

export interface BookingService {
  id: string;
  name: string;
  durationMin: number;
  price: number;
  description: string;
}

export interface BookingRecord {
  id: string;
  siteId: string;
  serviceId: string;
  serviceName: string;
  date: string;
  timeSlot: string;
  customerName: string;
  customerEmail: string;
  notes?: string;
  status: 'confirmed' | 'pending' | 'cancelled';
  createdAt: number;
}

export interface SiteMember {
  id: string;
  siteId: string;
  name: string;
  email: string;
  passwordHash: string;
  tier: 'free' | 'pro' | 'vip';
  active: boolean;
  createdAt: number;
}

export interface NewsletterSubscriber {
  id: string;
  siteId: string;
  email: string;
  name?: string;
  source: string;
  createdAt: number;
}

export interface WorkflowRule {
  id: string;
  name: string;
  enabled: boolean;
  trigger: 'form_submit' | 'order_paid' | 'booking_created' | 'member_signup' | 'newsletter_subscribe';
  conditionField?: string;
  conditionValue?: string;
  actionType: 'webhook' | 'whatsapp_alert' | 'google_sheet' | 'email_alert' | 'add_subscriber';
  actionTarget: string;
  payloadTemplate?: string;
}

export interface WorkflowLog {
  id: string;
  siteId: string;
  ruleId: string;
  ruleName: string;
  trigger: string;
  actionType: string;
  status: 'success' | 'failed';
  detail: string;
  createdAt: number;
}

export interface RedirectRule {
  id: string;
  from: string;
  to: string;
  code: 301 | 302;
}

export interface SeoSettings {
  sitemapEnabled: boolean;
  robotsTxt: string;
  organizationName: string;
  organizationType: 'Organization' | 'LocalBusiness' | 'Person' | 'Store';
  redirects: RedirectRule[];
}

export interface CookieConfig {
  enabled: boolean;
  bannerText: string;
  acceptLabel: string;
  declineLabel: string;
  privacyEmail: string;
  companyName: string;
}

export interface LanguageConfig {
  defaultLang: string;
  enabledLangs: string[];
  translations: Record<string, Record<string, string>>; // lang -> key(blockId:propKey) -> translatedText
}

export type TeamRole = 'admin' | 'editor' | 'designer' | 'client';

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: TeamRole;
}

export interface CustomDomainConfig {
  domain: string;
  status: 'unverified' | 'pending_dns' | 'ready_for_backend';
  sslStatus: 'pending';
}

export interface SiteGlobals {
  syncHeader: boolean;
  syncFooter: boolean;
  headerBlock?: EditorComponent;
  footerBlock?: EditorComponent;
}

export interface SiteVersion {
  id: string;
  siteId: string;
  label: string;
  createdAt: number;
  projectSnapshot: string;
}

export interface MediaAsset {
  id: string;
  name: string;
  folder: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  dataUrl: string;
  createdAt: number;
}

export interface AnalyticsEvent {
  id: string;
  siteId: string;
  type: 'pageview' | 'click' | 'conversion' | 'ab_view' | 'ab_convert';
  path: string;
  label?: string;
  device: PreviewDevice;
  variant?: 'A' | 'B';
  createdAt: number;
}

export interface PluginDefinition {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  category: 'UI' | 'Marketing' | 'Commerce' | 'Utility' | 'Custom';
  enabled: boolean;
  blockType?: BlockType;
  htmlTemplate: string;
  cssTemplate?: string;
  defaultProps: Record<string, any>;
}

export interface SiteProject {
  id: string;
  version: 2;
  name: string;
  subdomain: string;
  publishedAt?: number;
  publishedSnapshot?: string;
  pages: SitePage[];
  activePageId: string;
  theme: SiteTheme;
  breakpoints?: ResponsiveBreakpoint[];
  styleClasses?: StyleClassDefinition[];
  designTokens?: DesignToken[];
  globals: SiteGlobals;
  collections: CmsCollection[];
  cmsItems: CmsItem[];
  products: ProductItem[];
  coupons: CouponCode[];
  payments: PaymentGatewayConfig;
  bookingServices: BookingService[];
  workflows: WorkflowRule[];
  seo: SeoSettings;
  cookies: CookieConfig;
  languages: LanguageConfig;
  team: TeamMember[];
  activeRole: TeamRole;
  customDomain: CustomDomainConfig;
  enabledPluginIds: string[];
  updatedAt: number;
}

export type PreviewDevice = 'desktop' | 'tablet' | 'mobile';
export type InspectorTab = 'block' | 'layers' | 'ai' | 'page' | 'site' | 'tester';

export interface LinkItem { label: string; url: string }
export interface ImageItem { src: string; alt: string }
export interface SlideItem { src: string; title: string; caption: string }
export interface SocialLinkItem { platform: string; url: string }
export interface FeatureItem { title: string; text: string }
export interface PlanItem { name: string; price: string; features: string; cta: string; url: string; highlighted?: boolean }
export interface FaqItem { question: string; answer: string }
export interface TabItem { title: string; content: string }
export interface StatItem { value: string; label: string }

export interface NavbarProps {
  brand: string;
  showCart: boolean;
  showSearch: boolean;
  links: LinkItem[];
}
export interface HeroProps {
  title: string;
  subtitle: string;
  buttonLabel: string;
  buttonUrl: string;
  secondaryLabel: string;
  secondaryUrl: string;
  image: string;
}
export interface ContainerProps {
  maxWidth: string;
  direction: 'column' | 'row';
  gap: string;
  align: string;
  justify: string;
}
export interface GridProps {
  columns: number;
  gap: string;
  minColWidth: string;
}
export interface ColumnsProps {
  ratio: '1:1' | '2:1' | '1:2';
  gap: string;
  stackOnMobile: boolean;
}
export interface FooterProps {
  text: string;
  links: LinkItem[];
}
export interface DividerProps {
  spacing: number;
}
export interface SpacerProps {
  height: number;
}
export interface PopupProps {
  triggerLabel: string;
  title: string;
  body: string;
  ctaLabel: string;
  ctaUrl: string;
  autoTrigger: 'none' | 'delay' | 'exit';
  delaySeconds: number;
}
export interface HeadingProps {
  text: string;
  level: 'h1' | 'h2' | 'h3';
  align: 'left' | 'center' | 'right';
}
export interface TextProps {
  text: string;
  align: 'left' | 'center' | 'right';
}
export interface RichTextProps {
  html: string;
}
export interface ImageProps {
  src: string;
  alt: string;
  caption: string;
}
export interface GalleryProps {
  columns: number;
  images: ImageItem[];
}
export interface CarouselProps {
  autoplay: boolean;
  slides: SlideItem[];
}
export interface VideoProps {
  url: string;
}
export interface AudioProps {
  title: string;
  artist: string;
  src: string;
}
export interface TabsProps {
  tabs: TabItem[];
}
export interface AccordionProps {
  items: FaqItem[];
}
export interface TableProps {
  headers: string[];
  rows: string[][];
}
export interface MapProps {
  address: string;
  zoom: number;
  height: number;
}
export interface SocialIconsProps {
  align: 'left' | 'center';
  links: SocialLinkItem[];
}
export interface SearchBarProps {
  placeholder: string;
  scope: 'all' | 'pages' | 'blog' | 'shop';
}
export interface EmbedProps {
  html: string;
}
export interface ButtonProps {
  label: string;
  url: string;
  variant: 'solid' | 'outline';
}
export interface FeaturesProps {
  items: FeatureItem[];
}
export interface PricingProps {
  plans: PlanItem[];
}
export interface TestimonialProps {
  quote: string;
  author: string;
  role: string;
}
export interface StatsCounterProps {
  items: StatItem[];
}
export interface CountdownProps {
  title: string;
  targetDate: string;
  expiredText: string;
}
export interface FaqProps {
  items: FaqItem[];
}
export interface FormProps {
  title: string;
  recipient: string;
  buttonLabel: string;
  multiStep: boolean;
  successMessage: string;
  fields: FormFieldDef[];
}
export interface NewsletterProps {
  title: string;
  subtitle: string;
  buttonLabel: string;
  placeholder: string;
}
export interface BookingProps {
  title: string;
  subtitle: string;
}
export interface ProductGridProps {
  title: string;
  columns: number;
  showFilter: boolean;
}
export interface BlogFeedProps {
  title: string;
  collectionId: string;
  columns: number;
  showSearch: boolean;
  showComments: boolean;
}
export interface MemberPortalProps {
  title: string;
  subtitle: string;
  protectedContent: string;
}

export interface BlockPropsMap {
  Navbar: NavbarProps;
  Hero: HeroProps;
  Container: ContainerProps;
  Grid: GridProps;
  Columns: ColumnsProps;
  Footer: FooterProps;
  Divider: DividerProps;
  Spacer: SpacerProps;
  Popup: PopupProps;
  Heading: HeadingProps;
  Text: TextProps;
  RichText: RichTextProps;
  Image: ImageProps;
  Gallery: GalleryProps;
  Carousel: CarouselProps;
  Video: VideoProps;
  Audio: AudioProps;
  Tabs: TabsProps;
  Accordion: AccordionProps;
  Table: TableProps;
  Map: MapProps;
  SocialIcons: SocialIconsProps;
  SearchBar: SearchBarProps;
  Embed: EmbedProps;
  Button: ButtonProps;
  Features: FeaturesProps;
  Pricing: PricingProps;
  Testimonial: TestimonialProps;
  StatsCounter: StatsCounterProps;
  Countdown: CountdownProps;
  FAQ: FaqProps;
  Form: FormProps;
  Newsletter: NewsletterProps;
  Booking: BookingProps;
  ProductGrid: ProductGridProps;
  BlogFeed: BlogFeedProps;
  MemberPortal: MemberPortalProps;
}

export type AnyBlockProps = BlockPropsMap[BlockType];
