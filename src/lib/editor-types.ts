import type { CSSProperties } from 'react';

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

export interface ResponsiveStyles {
  tablet?: ComponentStyle;
  mobile?: ComponentStyle;
}

export interface EditorComponent {
  id: string;
  type: BlockType;
  props: Record<string, any>;
  styles: ComponentStyle;
  responsive?: ResponsiveStyles;
  animation?: BlockAnimation;
  children?: EditorComponent[];
  hiddenOnDesktop?: boolean;
  hiddenOnTablet?: boolean;
  hiddenOnMobile?: boolean;
  lockedBy?: string;
}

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
export interface FeatureItem { title: string; text: string }
export interface PlanItem { name: string; price: string; features: string; cta: string; url: string; highlighted?: boolean }
export interface FaqItem { question: string; answer: string }
export interface TabItem { title: string; content: string }
export interface StatItem { value: string; label: string }
