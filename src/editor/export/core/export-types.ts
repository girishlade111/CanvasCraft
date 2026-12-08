import type {
  BlockType,
  ComponentDefinition,
  DesignToken,
  EditorComponent,
  MediaAsset,
  RedirectRule,
  ResponsiveBreakpoint,
  SitePage,
  SiteProject,
  SiteTheme,
  SiteVersion,
  StyleClassDefinition,
} from '@/lib/editor-types';

export type ExportTarget = 'staticHtml' | 'nextJs';

export type ExportSourceKind = 'draft' | 'published' | 'version';

export type ExportCodeMode = 'readable' | 'optimized';

export type StaticRouteStrategy = 'directory' | 'flat';

export type ExcludedLinkPolicy = 'warn_preserve' | 'include_linked' | 'external_fallback';

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export type ExportProgressStage =
  | 'validate_project'
  | 'resolve_pages'
  | 'expand_components'
  | 'compile_markup'
  | 'compile_styles'
  | 'collect_assets'
  | 'package_assets'
  | 'generate_runtime'
  | 'validate_output'
  | 'generate_zip'
  | 'complete';

export interface ExportProgressEvent {
  stage: ExportProgressStage;
  stageIndex: number;
  totalStages: number;
  label: string;
  detail?: string;
}

export interface ExportConfig {
  target: ExportTarget;
  source: ExportSourceKind;
  versionId?: string;
  includeAllPages: boolean;
  selectedPageIds: string[];
  excludedLinkPolicy: ExcludedLinkPolicy;
  projectName: string;
  baseUrl: string;
  basePath: string;
  packageLocalAssets: boolean;
  includeResponsiveVariants: boolean;
  includeLocalFonts: boolean;
  includeSeoFiles: boolean;
  includeRedirects: boolean;
  includeReadme: boolean;
  includeManifest: boolean;
  includeCmsPages: boolean;
  codeMode: ExportCodeMode;
  staticRouteStrategy: StaticRouteStrategy;
  nextjsStaticOutput: boolean;
  allowDegradedMissingAssets?: boolean;
}

export interface ExportDiagnostic {
  code: string;
  severity: DiagnosticSeverity;
  message: string;
  affectedPageId?: string;
  affectedPageName?: string;
  affectedBlockId?: string;
  affectedBlockType?: string;
  affectedAssetId?: string;
  recommendedAction?: string;
  targetLimitation?: string;
}

export interface ExportSnapshot {
  sourceKind: ExportSourceKind;
  sourceLabel: string;
  sourceVersionId?: string;
  capturedAt: number;
  revisionSignature: string;
  project: SiteProject;
  warnings: ExportDiagnostic[];
}

export interface ExportRoute {
  id: string;
  kind: 'page' | 'localized_page' | 'cms_post';
  pageId: string;
  pageName: string;
  lang: string;
  isHomepage: boolean;
  isDefaultLang: boolean;
  canonicalPath: string;
  staticFilePath: string;
  nextjsFilePath: string;
  cmsItemId?: string;
  noIndex?: boolean;
  includeInSitemap: boolean;
}

export interface ExportNode {
  outputId: string;
  sourceBlockId: string;
  sourceComponentDefId?: string;
  sourceInstanceId?: string;
  sourcePageId?: string;
  type: BlockType;
  props: Record<string, unknown>;
  styles: EditorComponent['styles'];
  responsive?: EditorComponent['responsive'];
  classNames?: string[];
  stateStyles?: EditorComponent['stateStyles'];
  animation?: EditorComponent['animation'];
  cssAnimation?: EditorComponent['cssAnimation'];
  responsiveAnimation?: EditorComponent['responsiveAnimation'];
  responsiveMedia?: EditorComponent['responsiveMedia'];
  responsiveVisibility?: EditorComponent['responsiveVisibility'];
  hiddenOnDesktop?: boolean;
  hiddenOnTablet?: boolean;
  hiddenOnMobile?: boolean;
  children: ExportNode[];
}

export interface ExportPage {
  id: string;
  name: string;
  slug: string;
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  canonicalUrl: string;
  noIndex: boolean;
  noFollow: boolean;
  includeInSitemap: boolean;
  lang: string;
  isHomepage: boolean;
  route: ExportRoute;
  nodes: ExportNode[];
  excludedGlobalRoles: string[];
}

export interface ExportAssetDependency {
  id: string;
  kind: 'local_asset' | 'data_url' | 'external_url' | 'responsive_variant' | 'font_asset' | 'missing_asset';
  rawReference: string;
  assetId?: string;
  variantId?: string;
  mimeType?: string;
  width?: number;
  height?: number;
  fontFamily?: string;
  fontWeight?: string;
  fontStyle?: string;
  locations: Array<{
    pageId?: string;
    pageName?: string;
    blockId?: string;
    fieldPath: string;
  }>;
}

export interface PackagedExportAsset {
  key: string;
  assetId?: string;
  variantId?: string;
  sourceKind: 'local_asset' | 'data_url' | 'font_asset' | 'responsive_variant';
  originalReference: string;
  outputPath: string;
  publicUrlPath: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  width?: number;
  height?: number;
  fontFamily?: string;
  fontWeight?: string;
  fontStyle?: string;
  bytes: Uint8Array;
}

export interface ExportDocument {
  projectId: string;
  projectName: string;
  subdomain: string;
  sourceKind: ExportSourceKind;
  revisionSignature: string;
  theme: SiteTheme;
  breakpoints: ResponsiveBreakpoint[];
  styleClasses: StyleClassDefinition[];
  designTokens: DesignToken[];
  componentDefinitions: ComponentDefinition[];
  defaultLang: string;
  enabledLangs: string[];
  homepagePageId: string;
  pages: ExportPage[];
  routes: ExportRoute[];
  redirects: RedirectRule[];
  seo: {
    sitemapEnabled: boolean;
    robotsTxt: string;
    organizationName: string;
    organizationType: string;
  };
  cookies: SiteProject['cookies'];
  publicProducts: Array<{
    id: string;
    title: string;
    slug: string;
    description: string;
    price: number;
    compareAtPrice?: number;
    currency: string;
    category: string;
    image: string;
    variants: Array<{ id: string; name: string; priceDelta?: number; stock: number }>;
    isDigital?: boolean;
  }>;
  publicCmsItems: Array<{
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
    createdAt: number;
    updatedAt: number;
  }>;
  publicBookingServices: SiteProject['bookingServices'];
  uniformGlobalHeader?: ExportNode[];
  uniformGlobalFooter?: ExportNode[];
  uniformGlobalAnnouncements?: ExportNode[];
  uniformGlobalsCanShareLayout: boolean;
  requiredRuntimeModules: string[];
  expandedNodeCount: number;
  backendDependentBlocks: Array<{ blockId: string; blockType: BlockType; pageId: string; requirement: string }>;
  externalDependencies: string[];
  missingAssets: string[];
}

export type ExportSupportDimension = 'full' | 'partial' | 'unsupported';
export type ExportInteractionDimension = 'none' | 'standalone' | 'client-component' | 'partial' | 'backend-required';
export type BackendRequirementKind =
  | 'none'
  | 'optional-webhook'
  | 'cms-snapshot'
  | 'ecommerce-checkout'
  | 'auth'
  | 'booking'
  | 'comments';

export interface BlockExportAdapterMeta {
  type: BlockType;
  category: string;
  staticMarkup: ExportSupportDimension;
  staticInteraction: 'none' | 'standalone' | 'partial' | 'backend-required';
  nextJsMarkup: ExportSupportDimension;
  nextJsInteraction: 'none' | 'client-component' | 'partial' | 'backend-required';
  responsiveStyles: boolean;
  supportsChildren: boolean;
  supportsAssets: boolean;
  backendRequirement: BackendRequirementKind;
  requiredRuntimeModules: string[];
  notes?: string;
}

export interface ExportFileEntry {
  path: string;
  kind: 'text' | 'binary';
  mimeType: string;
  textContent?: string;
  binaryContent?: Uint8Array;
  sizeBytes: number;
}

export interface ExportManifest {
  format: 'canvascraft-website-export';
  formatVersion: 1;
  canvasCraftVersion: string;
  target: ExportTarget;
  exportedAt: string;
  websiteName: string;
  sourceKind: ExportSourceKind;
  sourceRevision: string;
  baseUrl?: string;
  basePath: string;
  pages: Array<{
    id: string;
    name: string;
    lang: string;
    canonicalPath: string;
    outputFile: string;
    isHomepage: boolean;
  }>;
  routes: string[];
  blockUsage: Record<string, number>;
  packagedAssets: Array<{
    outputPath: string;
    mimeType: string;
    sizeBytes: number;
    sha256: string;
  }>;
  externalResources: string[];
  runtimeModules: string[];
  backendDependencies: Array<{
    blockType: string;
    requirement: string;
    pageId: string;
  }>;
  warnings: ExportDiagnostic[];
  files: Array<{
    path: string;
    kind: 'text' | 'binary';
    sizeBytes: number;
  }>;
}

export interface ExportPreflightResult {
  canExport: boolean;
  diagnostics: ExportDiagnostic[];
  errorCount: number;
  warningCount: number;
  infoCount: number;
  summary: {
    pageCount: number;
    routeCount: number;
    blockCount: number;
    assetCount: number;
    missingAssetCount: number;
    externalDependencyCount: number;
    backendFeatureCount: number;
  };
}

export interface ExportCompilationResult {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
  config: ExportConfig;
  snapshot: ExportSnapshot;
  document?: ExportDocument;
  preflight: ExportPreflightResult;
  files: Map<string, ExportFileEntry>;
  manifest?: ExportManifest;
  zipBlob?: Blob;
  zipFileName?: string;
  metrics: {
    durationMs: number;
    fileCount: number;
    totalBytes: number;
    cssBytes: number;
    jsBytes: number;
    assetBytes: number;
    zipBytes: number;
    rawUnoptimizedTextBytes: number;
  };
}

export interface ExportSourceLoaders {
  mediaAssets?: MediaAsset[];
  assetBlobs?: Map<string, Blob>;
  versions?: SiteVersion[];
  cloudAssetLoader?: (
    assetId: string,
    asset?: MediaAsset
  ) => Promise<{ bytes: Uint8Array; mimeType?: string } | null>;
}

export function createDefaultExportConfig(project?: SiteProject): ExportConfig {
  return {
    target: 'staticHtml',
    source: 'draft',
    includeAllPages: true,
    selectedPageIds: project ? project.pages.map((p) => p.id) : [],
    excludedLinkPolicy: 'warn_preserve',
    projectName: project?.name || 'CanvasCraft Site',
    baseUrl: project?.customDomain?.domain ? `https://${project.customDomain.domain}` : '',
    basePath: '/',
    packageLocalAssets: true,
    includeResponsiveVariants: true,
    includeLocalFonts: true,
    includeSeoFiles: true,
    includeRedirects: true,
    includeReadme: true,
    includeManifest: true,
    includeCmsPages: true,
    codeMode: 'readable',
    staticRouteStrategy: 'directory',
    nextjsStaticOutput: false,
    allowDegradedMissingAssets: false,
  };
}

export type PageLike = Pick<SitePage, 'id' | 'name' | 'slug' | 'isHomepage' | 'excludeFromExport' | 'status'>;
