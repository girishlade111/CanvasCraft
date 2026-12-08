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
  | 'Section'
  | 'MainContent'
  | 'Article'
  | 'Aside'
  | 'Stack'
  | 'SplitLayout'
  | 'SidebarLayout'
  | 'Card'
  | 'StickyContainer'
  | 'ScrollContainer'
  | 'Heading'
  | 'Text'
  | 'RichText'
  | 'Icon'
  | 'Badge'
  | 'TagList'
  | 'Avatar'
  | 'Blockquote'
  | 'HighlightText'
  | 'CodeBlock'
  | 'InlineCode'
  | 'BulletList'
  | 'DefinitionList'
  | 'TextLink'
  | 'StatusIndicator'
  | 'ProgressBar'
  | 'Button'
  | 'Image'
  | 'Gallery'
  | 'Carousel'
  | 'Figure'
  | 'ImageCard'
  | 'BeforeAfter'
  | 'ImageLightbox'
  | 'MasonryGallery'
  | 'LogoGrid'
  | 'FileDownload'
  | 'Tabs'
  | 'Accordion'
  | 'Table'
  | 'Map'
  | 'SocialIcons'
  | 'SocialShare'
  | 'SearchBar'
  | 'Audio'
  | 'Breadcrumbs'
  | 'VerticalNav'
  | 'DropdownMenu'
  | 'MegaMenu'
  | 'Pagination'
  | 'StepNav'
  | 'TableOfContents'
  | 'BackToTop'
  | 'SkipLink'
  | 'Tooltip'
  | 'Popover'
  | 'Dialog'
  | 'Drawer'
  | 'Collapsible'
  | 'ToggleSwitch'
  | 'SegmentedControl'
  | 'AlertBanner'
  | 'Stepper'
  | 'Features'
  | 'Pricing'
  | 'Testimonial'
  | 'StatsCounter'
  | 'Countdown'
  | 'FAQ'
  | 'CallToAction'
  | 'FeatureCard'
  | 'BenefitList'
  | 'RatingStars'
  | 'PricingCard'
  | 'ComparisonTable'
  | 'AnnouncementBar'
  | 'TeamMemberCard'
  | 'Timeline'
  | 'CaseStudyCard'
  | 'Form'
  | 'FormContainer'
  | 'TextField'
  | 'TextareaField'
  | 'SelectField'
  | 'CheckboxField'
  | 'RadioGroupField'
  | 'RangeField'
  | 'DateField'
  | 'FileField'
  | 'FormButton'
  | 'Newsletter'
  | 'Booking'
  | 'ProductGrid'
  | 'BlogFeed'
  | 'MemberPortal'
  | 'BusinessHours'
  | 'LocationCard'
  | 'CookieNotice'
  | 'EmptyState'
  | 'SkeletonBlock'
  | 'EventCard'
  | 'AuthorCard'
  | 'Popup'
  | 'Divider'
  | 'Spacer'
  | 'Video'
  | 'Embed'
  | 'Footer'
  | 'Slot'
  | 'ComponentInstance';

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
  componentInstance?: ComponentInstanceRef;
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

export type PageLifecycleStatus = 'draft' | 'active' | 'hidden' | 'excluded';

export interface PageFolder {
  id: string;
  name: string;
  parentId: string | null;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export interface DeletedPageSnapshot {
  id: string;
  deletedAt: number;
  page: SitePage;
  index: number;
}

export interface SitePage {
  id: string;
  name: string;
  slug: string;
  title: string;
  description: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  canonicalUrl?: string;
  noIndex?: boolean;
  noFollow?: boolean;
  includeInSitemap?: boolean;
  lang?: string;
  parentId?: string | null;
  folderId?: string | null;
  isHomepage?: boolean;
  status?: PageLifecycleStatus;
  hideFromNav?: boolean;
  excludeFromExport?: boolean;
  createdAt?: number;
  updatedAt?: number;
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
  enabled?: boolean;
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

export type GlobalComponentRole = 'header' | 'footer' | 'announcement' | 'section';

export interface GlobalComponentAssignment {
  id: string;
  role: GlobalComponentRole;
  componentId: string;
  enabled: boolean;
  excludedPageIds?: string[];
  order?: number;
}

export interface SiteGlobals {
  syncHeader: boolean;
  syncFooter: boolean;
  headerBlock?: EditorComponent;
  footerBlock?: EditorComponent;
  globalAssignments?: GlobalComponentAssignment[];
}

export type VersionSnapshotType =
  | 'manual'
  | 'auto_pre_restore'
  | 'auto_pre_import'
  | 'auto_pre_bulk'
  | 'publish';

export interface SiteVersion {
  id: string;
  siteId: string;
  label: string;
  description?: string;
  snapshotType?: VersionSnapshotType;
  schemaVersion?: number;
  sourceRevision?: number;
  sizeBytes?: number;
  pageCount?: number;
  assetIds?: string[];
  createdAt: number;
  projectSnapshot: string;
}

export type AssetKind = 'image' | 'svg' | 'document' | 'audio' | 'video' | 'font';

export interface ResponsiveAssetVariant {
  id: string;
  width: number;
  height: number;
  mimeType: string;
  sizeBytes: number;
  blobRef?: string;
  dataUrl?: string;
  createdAt: number;
}

export interface MediaAsset {
  id: string;
  name: string;
  folder: string;
  folderId?: string | null;
  mimeType: string;
  assetKind?: AssetKind;
  width: number;
  height: number;
  sizeBytes: number;
  dataUrl: string;
  blobRef?: string;
  checksum?: string;
  altText?: string;
  caption?: string;
  description?: string;
  tags?: string[];
  attribution?: string;
  variants?: ResponsiveAssetVariant[];
  parentAssetId?: string;
  isDerivative?: boolean;
  fontFamily?: string;
  trashedAt?: number;
  updatedAt?: number;
  createdAt: number;
  // Phase 08 cloud metadata extensions (optional, backward-compatible)
  ownerId?: string | null;
  workspaceId?: string | null;
  storageObjectPath?: string;
  cloudVersion?: number;
  sha256?: string;
  cloudSynced?: boolean;
}

export interface AssetFolder {
  id: string;
  name: string;
  parentId: string | null;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export interface AssetBlobRecord {
  id: string;
  mimeType: string;
  sizeBytes: number;
  checksum: string;
  blob: Blob;
  createdAt: number;
}

export type ProjectLifecycleStatus = 'active' | 'archived' | 'trashed';

export interface ProjectThumbnailRecord {
  kind: 'schematic' | 'snapshot';
  dataUrl: string;
  updatedAt: number;
  width: number;
  height: number;
}

export interface ProjectMetadataRecord {
  id: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  folderId: string | null;
  favorite: boolean;
  status: ProjectLifecycleStatus;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt: number;
  archivedAt?: number;
  deletedAt?: number;
  originalFolderId?: string | null;
  pageCount: number;
  subdomain: string;
  publishedAt?: number;
  estimatedSizeBytes: number;
  thumbnail?: ProjectThumbnailRecord;
  // Phase 08 account ownership & cloud sync tracking (optional)
  storageMode?: 'LOCAL_ONLY' | 'CLOUD_SYNCED' | 'CLOUD_PENDING' | 'CLOUD_SYNC_ERROR' | 'CLOUD_CONFLICT' | 'CLOUD_UNAVAILABLE';
  ownerId?: string | null;
  workspaceId?: string | null;
  cloudRevision?: number;
  lastSyncedAt?: number;
  syncError?: string | null;
  conflictDetected?: boolean;
  deletedRemotely?: boolean;
}

export interface ProjectFolder {
  id: string;
  name: string;
  parentId: string | null;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export interface CustomSiteTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  version: string;
  sourceProjectId?: string;
  pageCount: number;
  thumbnail?: ProjectThumbnailRecord;
  projectBlueprint: string;
  requiredAssetIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface RecoveryRecord {
  id: string;
  siteId: string;
  reason: 'corrupted_document' | 'interrupted_import' | 'interrupted_duplication' | 'migration_failure' | 'quota_failure';
  rawPayload: string;
  issues: string[];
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
  description?: string;
  category?: string;
  tags?: string[];
  subdomain: string;
  publishedAt?: number;
  publishedSnapshot?: string;
  pages: SitePage[];
  activePageId: string;
  homepagePageId?: string;
  pageFolders?: PageFolder[];
  deletedPages?: DeletedPageSnapshot[];
  theme: SiteTheme;
  breakpoints?: ResponsiveBreakpoint[];
  styleClasses?: StyleClassDefinition[];
  designTokens?: DesignToken[];
  componentDefinitions?: ComponentDefinition[];
  reusableSections?: ReusableSectionTemplate[];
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

export type ComponentPropertyType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'boolean'
  | 'color'
  | 'token'
  | 'image'
  | 'url'
  | 'enum'
  | 'visibility';

export interface ComponentPropertyOption {
  label: string;
  value: string;
}

export interface ComponentPropertyDef {
  id: string;
  name: string;
  description?: string;
  type: ComponentPropertyType;
  defaultValue: string | number | boolean;
  options?: ComponentPropertyOption[];
  targetNodeId: string;
  targetField: string;
  min?: number;
  max?: number;
}

export interface ComponentNodeOverride {
  props?: Record<string, unknown>;
  styles?: ComponentStyle;
  responsive?: ResponsiveStyles;
  stateStyles?: BlockStateStyles;
  classNames?: string[];
  responsiveVisibility?: Record<string, ResponsiveVisibilityState | undefined>;
  hidden?: boolean;
}

export interface ComponentVariantDef {
  id: string;
  name: string;
  description?: string;
  propertyValues?: Record<string, string | number | boolean>;
  nodeOverrides?: Record<string, ComponentNodeOverride>;
}

export interface ComponentSlotDef {
  id: string;
  name: string;
  description?: string;
  allowedChildTypes?: BlockType[];
}

export interface ComponentDefinition {
  id: string;
  name: string;
  description?: string;
  category: string;
  rootTree: EditorComponent[];
  properties: ComponentPropertyDef[];
  variants: ComponentVariantDef[];
  defaultVariantId?: string;
  slots: ComponentSlotDef[];
  createdAt: number;
  updatedAt: number;
}

export interface ComponentInstanceRef {
  definitionId: string;
  selectedVariantId?: string;
  propertyValues?: Record<string, string | number | boolean>;
  nodeOverrides?: Record<string, ComponentNodeOverride>;
  slotContent?: Record<string, EditorComponent[]>;
}

export interface ReusableSectionTemplate {
  id: string;
  name: string;
  description?: string;
  category: string;
  keywords?: string[];
  blocks: EditorComponent[];
  createdAt: number;
  updatedAt: number;
}

export interface SectionProps {
  maxWidth: string;
  paddingY: string;
  ariaLabel: string;
}
export interface MainContentProps {
  idAttr: string;
  maxWidth: string;
}
export interface ArticleProps {
  maxWidth: string;
  ariaLabel: string;
}
export interface AsideProps {
  ariaLabel: string;
  width: string;
}
export interface StackProps {
  direction: 'vertical' | 'horizontal';
  gap: string;
  align: string;
  justify: string;
  wrap: boolean;
}
export interface SplitLayoutProps {
  ratio: '30/70' | '40/60' | '50/50' | '60/40' | '70/30';
  gap: string;
  reverseOnMobile: boolean;
}
export interface SidebarLayoutProps {
  sidebarPosition: 'left' | 'right';
  sidebarWidth: string;
  gap: string;
  stickySidebar: boolean;
}
export interface CardProps {
  elevation: 'flat' | 'soft' | 'crisp';
  bordered: boolean;
  interactiveHover: boolean;
}
export interface StickyContainerProps {
  topOffset: number;
  zIndex: number;
}
export interface ScrollContainerProps {
  axis: 'vertical' | 'horizontal';
  maxHeight: string;
  snapType: 'none' | 'proximity' | 'mandatory';
}
export interface IconProps {
  name: string;
  size: number;
  color: string;
  strokeWidth: number;
  label: string;
}
export interface BadgeProps {
  text: string;
  variant: 'neutral' | 'brand' | 'success' | 'warning' | 'danger';
  size: 'sm' | 'md';
}
export interface TagListProps {
  tags: string[];
  variant: 'outline' | 'soft';
  gap: string;
}
export interface AvatarProps {
  src: string;
  alt: string;
  name: string;
  size: number;
  shape: 'circle' | 'rounded';
}
export interface BlockquoteProps {
  quote: string;
  author: string;
  citation: string;
  citationUrl: string;
}
export interface HighlightTextProps {
  prefix: string;
  highlighted: string;
  suffix: string;
  highlightColor: string;
}
export interface CodeBlockProps {
  code: string;
  language: string;
  showLineNumbers: boolean;
  showCopyButton: boolean;
  caption: string;
}
export interface InlineCodeProps {
  code: string;
  label: string;
}
export interface BulletListProps {
  ordered: boolean;
  items: string[];
  spacing: string;
}
export interface DefinitionListProps {
  items: { term: string; description: string }[];
  layout: 'stacked' | 'grid';
}
export interface TextLinkProps {
  label: string;
  url: string;
  openInNewTab: boolean;
  underline: boolean;
}
export interface StatusIndicatorProps {
  label: string;
  status: 'online' | 'busy' | 'offline' | 'maintenance';
  pulse: boolean;
}
export interface ProgressBarProps {
  label: string;
  value: number;
  max: number;
  showPercent: boolean;
}
export interface FigureProps {
  src: string;
  alt: string;
  caption: string;
  aspectRatio: 'auto' | '16/9' | '4/3' | '1/1';
}
export interface ImageCardProps {
  src: string;
  alt: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaUrl: string;
}
export interface BeforeAfterProps {
  beforeSrc: string;
  beforeAlt: string;
  beforeLabel: string;
  afterSrc: string;
  afterAlt: string;
  afterLabel: string;
  initialPosition: number;
}
export interface ImageLightboxProps {
  src: string;
  alt: string;
  caption: string;
  zoomLabel: string;
}
export interface MasonryGalleryProps {
  columns: number;
  gap: string;
  images: { src: string; alt: string; caption?: string }[];
}
export interface LogoGridProps {
  title: string;
  columns: number;
  logos: { name: string; src: string; url?: string }[];
}
export interface FileDownloadProps {
  title: string;
  fileName: string;
  fileSize: string;
  fileType: string;
  url: string;
  description: string;
}
export interface BreadcrumbsProps {
  items: LinkItem[];
  separator: '/' | '>' | '|';
}
export interface VerticalNavProps {
  title: string;
  links: { label: string; url: string; badge?: string }[];
}
export interface DropdownMenuProps {
  label: string;
  items: { label: string; url: string; description?: string }[];
}
export interface MegaMenuProps {
  brand: string;
  groups: { title: string; links: LinkItem[] }[];
}
export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  baseUrl: string;
  showLabels: boolean;
}
export interface StepNavProps {
  steps: { title: string; description: string; url?: string }[];
  activeStep: number;
}
export interface TableOfContentsProps {
  title: string;
  items: { label: string; anchorId: string; level: 1 | 2 | 3 }[];
}
export interface BackToTopProps {
  label: string;
  variant: 'solid' | 'outline';
  align: 'left' | 'center' | 'right';
}
export interface SkipLinkProps {
  label: string;
  targetId: string;
}
export interface TooltipProps {
  triggerLabel: string;
  content: string;
  placement: 'top' | 'bottom' | 'left' | 'right';
}
export interface PopoverProps {
  triggerLabel: string;
  title: string;
  body: string;
}
export interface DialogProps {
  triggerLabel: string;
  title: string;
  body: string;
  confirmLabel: string;
}
export interface DrawerProps {
  triggerLabel: string;
  title: string;
  body: string;
  side: 'left' | 'right';
}
export interface CollapsibleProps {
  summary: string;
  content: string;
  defaultOpen: boolean;
}
export interface ToggleSwitchProps {
  label: string;
  description: string;
  defaultChecked: boolean;
}
export interface SegmentedControlProps {
  options: { label: string; value: string; content?: string }[];
  defaultValue: string;
}
export interface AlertBannerProps {
  title: string;
  message: string;
  variant: 'info' | 'success' | 'warning' | 'error';
  dismissible: boolean;
}
export interface StepperProps {
  steps: { title: string; content: string }[];
  initialStep: number;
}
export interface CallToActionProps {
  eyebrow: string;
  title: string;
  description: string;
  primaryLabel: string;
  primaryUrl: string;
  secondaryLabel: string;
  secondaryUrl: string;
  align: 'left' | 'center';
}
export interface FeatureCardProps {
  icon: string;
  title: string;
  description: string;
  linkLabel: string;
  linkUrl: string;
}
export interface BenefitListProps {
  title: string;
  items: string[];
  columns: number;
}
export interface RatingStarsProps {
  rating: number;
  maxRating: number;
  reviewCount: number;
  label: string;
}
export interface PricingCardProps {
  name: string;
  price: string;
  period: string;
  description: string;
  features: string[];
  ctaLabel: string;
  ctaUrl: string;
  highlighted: boolean;
  badge: string;
}
export interface ComparisonTableProps {
  plans: string[];
  rows: { feature: string; values: string[] }[];
}
export interface AnnouncementBarProps {
  badge: string;
  message: string;
  linkLabel: string;
  linkUrl: string;
  dismissible: boolean;
}
export interface TeamMemberCardProps {
  name: string;
  role: string;
  bio: string;
  avatar: string;
  linkUrl: string;
}
export interface TimelineProps {
  items: { date: string; title: string; description: string }[];
}
export interface CaseStudyCardProps {
  category: string;
  title: string;
  metric: string;
  summary: string;
  image: string;
  url: string;
}
export interface FormContainerProps {
  title: string;
  successMessage: string;
  submitUrl: string;
  resetOnSubmit: boolean;
}
export interface TextFieldProps {
  name: string;
  label: string;
  inputType: 'text' | 'email' | 'password' | 'number' | 'tel' | 'url';
  placeholder: string;
  required: boolean;
  helpText: string;
}
export interface TextareaFieldProps {
  name: string;
  label: string;
  placeholder: string;
  rows: number;
  required: boolean;
  helpText: string;
}
export interface SelectFieldProps {
  name: string;
  label: string;
  placeholder: string;
  options: string[];
  required: boolean;
  helpText: string;
}
export interface CheckboxFieldProps {
  name: string;
  label: string;
  defaultChecked: boolean;
  required: boolean;
  helpText: string;
}
export interface RadioGroupFieldProps {
  name: string;
  label: string;
  options: string[];
  defaultValue: string;
  required: boolean;
}
export interface RangeFieldProps {
  name: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}
export interface DateFieldProps {
  name: string;
  label: string;
  mode: 'date' | 'time';
  min: string;
  max: string;
  required: boolean;
}
export interface FileFieldProps {
  name: string;
  label: string;
  accept: string;
  maxSizeMb: number;
  helpText: string;
}
export interface FormButtonProps {
  label: string;
  actionType: 'submit' | 'reset';
  variant: 'solid' | 'outline';
}
export interface SocialShareProps {
  title: string;
  url: string;
  platforms: ('x' | 'linkedin' | 'email' | 'copy')[];
}
export interface BusinessHoursProps {
  title: string;
  timezone: string;
  hours: { day: string; hours: string; closed?: boolean }[];
}
export interface LocationCardProps {
  name: string;
  address: string;
  phone: string;
  email: string;
  directionsUrl: string;
}
export interface CookieNoticeProps {
  message: string;
  acceptLabel: string;
  declineLabel: string;
  policyUrl: string;
}
export interface EmptyStateProps {
  title: string;
  description: string;
  ctaLabel: string;
  ctaUrl: string;
}
export interface SkeletonBlockProps {
  variant: 'card' | 'list' | 'text';
  lines: number;
}
export interface EventCardProps {
  title: string;
  date: string;
  time: string;
  location: string;
  description: string;
  ctaLabel: string;
  ctaUrl: string;
}
export interface AuthorCardProps {
  name: string;
  role: string;
  bio: string;
  avatar: string;
  url: string;
}
export interface SlotProps {
  slotId: string;
  name: string;
  description: string;
  allowedChildTypes?: string[];
}
export interface ComponentInstanceProps {
  label: string;
}

export interface BlockPropsMap {
  Navbar: NavbarProps;
  Hero: HeroProps;
  Container: ContainerProps;
  Grid: GridProps;
  Columns: ColumnsProps;
  Section: SectionProps;
  MainContent: MainContentProps;
  Article: ArticleProps;
  Aside: AsideProps;
  Stack: StackProps;
  SplitLayout: SplitLayoutProps;
  SidebarLayout: SidebarLayoutProps;
  Card: CardProps;
  StickyContainer: StickyContainerProps;
  ScrollContainer: ScrollContainerProps;
  Footer: FooterProps;
  Divider: DividerProps;
  Spacer: SpacerProps;
  Popup: PopupProps;
  Heading: HeadingProps;
  Text: TextProps;
  RichText: RichTextProps;
  Icon: IconProps;
  Badge: BadgeProps;
  TagList: TagListProps;
  Avatar: AvatarProps;
  Blockquote: BlockquoteProps;
  HighlightText: HighlightTextProps;
  CodeBlock: CodeBlockProps;
  InlineCode: InlineCodeProps;
  BulletList: BulletListProps;
  DefinitionList: DefinitionListProps;
  TextLink: TextLinkProps;
  StatusIndicator: StatusIndicatorProps;
  ProgressBar: ProgressBarProps;
  Image: ImageProps;
  Gallery: GalleryProps;
  Carousel: CarouselProps;
  Figure: FigureProps;
  ImageCard: ImageCardProps;
  BeforeAfter: BeforeAfterProps;
  ImageLightbox: ImageLightboxProps;
  MasonryGallery: MasonryGalleryProps;
  LogoGrid: LogoGridProps;
  FileDownload: FileDownloadProps;
  Video: VideoProps;
  Audio: AudioProps;
  Tabs: TabsProps;
  Accordion: AccordionProps;
  Table: TableProps;
  Map: MapProps;
  SocialIcons: SocialIconsProps;
  SocialShare: SocialShareProps;
  SearchBar: SearchBarProps;
  Embed: EmbedProps;
  Breadcrumbs: BreadcrumbsProps;
  VerticalNav: VerticalNavProps;
  DropdownMenu: DropdownMenuProps;
  MegaMenu: MegaMenuProps;
  Pagination: PaginationProps;
  StepNav: StepNavProps;
  TableOfContents: TableOfContentsProps;
  BackToTop: BackToTopProps;
  SkipLink: SkipLinkProps;
  Tooltip: TooltipProps;
  Popover: PopoverProps;
  Dialog: DialogProps;
  Drawer: DrawerProps;
  Collapsible: CollapsibleProps;
  ToggleSwitch: ToggleSwitchProps;
  SegmentedControl: SegmentedControlProps;
  AlertBanner: AlertBannerProps;
  Stepper: StepperProps;
  Button: ButtonProps;
  Features: FeaturesProps;
  Pricing: PricingProps;
  Testimonial: TestimonialProps;
  StatsCounter: StatsCounterProps;
  Countdown: CountdownProps;
  FAQ: FaqProps;
  CallToAction: CallToActionProps;
  FeatureCard: FeatureCardProps;
  BenefitList: BenefitListProps;
  RatingStars: RatingStarsProps;
  PricingCard: PricingCardProps;
  ComparisonTable: ComparisonTableProps;
  AnnouncementBar: AnnouncementBarProps;
  TeamMemberCard: TeamMemberCardProps;
  Timeline: TimelineProps;
  CaseStudyCard: CaseStudyCardProps;
  Form: FormProps;
  FormContainer: FormContainerProps;
  TextField: TextFieldProps;
  TextareaField: TextareaFieldProps;
  SelectField: SelectFieldProps;
  CheckboxField: CheckboxFieldProps;
  RadioGroupField: RadioGroupFieldProps;
  RangeField: RangeFieldProps;
  DateField: DateFieldProps;
  FileField: FileFieldProps;
  FormButton: FormButtonProps;
  Newsletter: NewsletterProps;
  Booking: BookingProps;
  ProductGrid: ProductGridProps;
  BlogFeed: BlogFeedProps;
  MemberPortal: MemberPortalProps;
  BusinessHours: BusinessHoursProps;
  LocationCard: LocationCardProps;
  CookieNotice: CookieNoticeProps;
  EmptyState: EmptyStateProps;
  SkeletonBlock: SkeletonBlockProps;
  EventCard: EventCardProps;
  AuthorCard: AuthorCardProps;
  Slot: SlotProps;
  ComponentInstance: ComponentInstanceProps;
}

export type AnyBlockProps = BlockPropsMap[BlockType];
