import { z } from 'zod';
import type { BlockType, EditorComponent, SitePage, SiteProject } from '@/lib/editor-types';
import { MAX_TREE_DEPTH } from '@/lib/block-tree';
import { uid, slugify } from '@/lib/editor-data';

/**
 * Boundary validation for untrusted project JSON: imports, version restores,
 * IndexedDB boot loads, and BroadcastChannel sync payloads.
 *
 * Design rules:
 * - Validate structure, ids, and block types. Preserve unknown props so future
 *   block features do not get stripped by an older build.
 * - Never throw for a recoverable project. Return a sanitized clone plus the
 *   list of repairs, so the caller can log or toast.
 */

export const BLOCK_TYPES: BlockType[] = [
  'Navbar', 'Hero', 'Container', 'Grid', 'Columns', 'Heading', 'Text',
  'RichText', 'Button', 'Image', 'Gallery', 'Carousel', 'Tabs', 'Accordion',
  'Table', 'Map', 'SocialIcons', 'SearchBar', 'Audio', 'Features', 'Pricing',
  'Testimonial', 'StatsCounter', 'Countdown', 'FAQ', 'Form', 'Newsletter',
  'Booking', 'ProductGrid', 'BlogFeed', 'MemberPortal', 'Popup', 'Divider',
  'Spacer', 'Video', 'Embed', 'Footer',
];

const BLOCK_TYPE_SET = new Set<string>(BLOCK_TYPES);

const IdSchema = z.string().min(1).max(200).regex(/^[A-Za-z0-9_.:-]+$/, 'invalid id');

const AnimationSchema = z
  .object({
    type: z.enum([
      'none', 'fade-in', 'fade-up', 'slide-left', 'slide-right', 'zoom-in', 'reveal-scroll',
    ]).catch('none'),
    durationMs: z.number().finite().min(0).max(60_000).optional().catch(undefined),
    delayMs: z.number().finite().min(0).max(60_000).optional().catch(undefined),
    hover: z.enum(['none', 'lift', 'scale', 'glow', 'border-accent']).optional().catch(undefined),
  })
  .partial()
  .passthrough();

const StyleRecord = z.record(z.string(), z.any()).catch({});

/** Recursive component schema. Depth is capped by normalizeBlockTree below. */
export const EditorComponentSchema: z.ZodType<EditorComponent> = z.lazy(() =>
  z
    .object({
      id: IdSchema,
      type: z.string().refine((value) => BLOCK_TYPE_SET.has(value), 'unknown block type'),
      props: z.record(z.string(), z.any()).catch({}),
      styles: StyleRecord,
      responsive: z
        .object({
          tablet: StyleRecord.optional(),
          mobile: StyleRecord.optional(),
        })
        .passthrough()
        .catch({}),
      animation: AnimationSchema.optional(),
      children: z.array(EditorComponentSchema).optional(),
      hiddenOnDesktop: z.boolean().optional(),
      hiddenOnTablet: z.boolean().optional(),
      hiddenOnMobile: z.boolean().optional(),
      lockedBy: z.string().max(200).optional(),
    })
    .passthrough()
) as z.ZodType<EditorComponent>;

export const SitePageSchema = z
  .object({
    id: IdSchema,
    name: z.string().max(500).catch('Page'),
    slug: z.string().max(500).catch('page'),
    title: z.string().max(500).catch('Page'),
    description: z.string().max(5000).catch(''),
    ogImage: z.string().max(2_000_000).optional(),
    canonicalUrl: z.string().max(2000).optional(),
    noIndex: z.boolean().optional(),
    isDynamic: z.boolean().optional(),
    collectionId: z.string().optional(),
    requiresAuth: z.boolean().optional(),
    allowedTiers: z.array(z.string()).optional(),
    abTest: z
      .object({
        enabled: z.boolean().catch(false),
        variantBName: z.string().max(200).catch('Variant B'),
        trafficSplit: z.number().min(0).max(100).catch(50),
        blocksB: z.array(EditorComponentSchema).catch([]),
      })
      .passthrough()
      .optional(),
    blocks: z.array(EditorComponentSchema).catch([]),
  })
  .passthrough();

export const SiteThemeSchema = z
  .object({
    primary: z.string().catch('#1b6c80'),
    secondary: z.string().optional(),
    accent: z.string().optional(),
    background: z.string().catch('#f9fbfc'),
    surface: z.string().catch('#ffffff'),
    text: z.string().catch('#131416'),
    muted: z.string().catch('#5d5f60'),
    border: z.string().optional(),
    radius: z.number().finite().min(0).max(200).catch(8),
    maxWidth: z.number().finite().min(200).max(4000).catch(1120),
    font: z.string().max(200).catch('Inter'),
    headingFont: z.string().max(200).optional(),
    baseFontSize: z.number().finite().min(8).max(48).optional(),
    buttonStyle: z.enum(['solid', 'outline', 'pill']).optional(),
    shadowDepth: z.enum(['flat', 'soft', 'crisp']).optional(),
    logoSvg: z.string().max(200_000).optional(),
  })
  .passthrough();

export const SiteProjectSchema = z
  .object({
    id: z.string().min(1).max(200),
    version: z.literal(2).catch(2),
    name: z.string().max(500).catch('Untitled Site'),
    subdomain: z.string().max(200).catch('site'),
    pages: z.array(SitePageSchema).min(1),
    activePageId: z.string().min(1),
    theme: SiteThemeSchema,
  })
  .passthrough();

export interface NormalizeResult {
  project: SiteProject;
  repairs: string[];
  /** Fatal problems that prevent trusting the data at all. */
  fatal: boolean;
}

function normalizeBlocks(
  input: unknown,
  repairs: string[],
  seen: Set<string>,
  depth: number
): EditorComponent[] {
  if (!Array.isArray(input)) {
    if (input != null) repairs.push('blocks was not an array; replaced with []');
    return [];
  }
  if (depth > MAX_TREE_DEPTH) {
    repairs.push('block tree exceeded max depth; deeper children dropped');
    return [];
  }

  const output: EditorComponent[] = [];
  for (const candidate of input) {
    if (!candidate || typeof candidate !== 'object') {
      repairs.push('dropped a non-object block');
      continue;
    }
    const raw = candidate as Record<string, any>;
    const type = String(raw.type ?? '');
    if (!BLOCK_TYPE_SET.has(type)) {
      repairs.push(`dropped block with unknown type "${type}"`);
      continue;
    }

    let id = typeof raw.id === 'string' && IdSchema.safeParse(raw.id).success ? raw.id : '';
    if (!id) {
      id = uid(type.toLowerCase());
      repairs.push(`block of type ${type} had an invalid id; reassigned`);
    }
    if (seen.has(id)) {
      const original = id;
      id = uid(type.toLowerCase());
      repairs.push(`duplicate block id "${original}" reassigned to "${id}"`);
    }
    seen.add(id);

    const block: EditorComponent = {
      id,
      type: type as BlockType,
      props: raw.props && typeof raw.props === 'object' && !Array.isArray(raw.props) ? raw.props : {},
      styles: raw.styles && typeof raw.styles === 'object' && !Array.isArray(raw.styles) ? raw.styles : {},
    };
    if (raw.responsive && typeof raw.responsive === 'object') block.responsive = raw.responsive;
    if (raw.animation && typeof raw.animation === 'object') block.animation = raw.animation;
    if (typeof raw.hiddenOnDesktop === 'boolean') block.hiddenOnDesktop = raw.hiddenOnDesktop;
    if (typeof raw.hiddenOnTablet === 'boolean') block.hiddenOnTablet = raw.hiddenOnTablet;
    if (typeof raw.hiddenOnMobile === 'boolean') block.hiddenOnMobile = raw.hiddenOnMobile;
    if (typeof raw.lockedBy === 'string') block.lockedBy = raw.lockedBy;

    // Unknown props are preserved deliberately (forward compatibility).
    for (const [key, value] of Object.entries(raw)) {
      if (!(key in block)) (block as Record<string, any>)[key] = value;
    }

    if (Array.isArray(raw.children) && raw.children.length > 0) {
      block.children = normalizeBlocks(raw.children, repairs, seen, depth + 1);
    }
    output.push(block);
  }
  return output;
}

function normalizePages(input: unknown, repairs: string[], seen: Set<string>): SitePage[] {
  if (!Array.isArray(input)) return [];
  const pages: SitePage[] = [];
  for (const candidate of input) {
    if (!candidate || typeof candidate !== 'object') {
      repairs.push('dropped a non-object page');
      continue;
    }
    const raw = candidate as Record<string, any>;
    let id = typeof raw.id === 'string' && IdSchema.safeParse(raw.id).success ? raw.id : '';
    if (!id) {
      id = uid('page');
      repairs.push('page had an invalid id; reassigned');
    }
    if (seen.has(id)) {
      id = uid('page');
      repairs.push('duplicate page id reassigned');
    }
    seen.add(id);

    const page: SitePage = {
      id,
      name: typeof raw.name === 'string' ? raw.name : 'Page',
      slug: slugify(typeof raw.slug === 'string' ? raw.slug : raw.name || 'page'),
      title: typeof raw.title === 'string' ? raw.title : typeof raw.name === 'string' ? raw.name : 'Page',
      description: typeof raw.description === 'string' ? raw.description : '',
      blocks: normalizeBlocks(raw.blocks, repairs, new Set(), 0),
    };
    if (typeof raw.ogImage === 'string') page.ogImage = raw.ogImage;
    if (typeof raw.canonicalUrl === 'string') page.canonicalUrl = raw.canonicalUrl;
    if (typeof raw.noIndex === 'boolean') page.noIndex = raw.noIndex;
    if (typeof raw.isDynamic === 'boolean') page.isDynamic = raw.isDynamic;
    if (typeof raw.collectionId === 'string') page.collectionId = raw.collectionId;
    if (typeof raw.requiresAuth === 'boolean') page.requiresAuth = raw.requiresAuth;
    if (Array.isArray(raw.allowedTiers)) page.allowedTiers = raw.allowedTiers.filter((t: unknown) => typeof t === 'string');
    if (raw.abTest && typeof raw.abTest === 'object') {
      page.abTest = {
        enabled: Boolean(raw.abTest.enabled),
        variantBName: typeof raw.abTest.variantBName === 'string' ? raw.abTest.variantBName : 'Variant B',
        trafficSplit: Number.isFinite(raw.abTest.trafficSplit) ? Math.min(100, Math.max(0, raw.abTest.trafficSplit)) : 50,
        blocksB: normalizeBlocks(raw.abTest.blocksB, repairs, new Set(), 0),
      };
    }
    pages.push(page);
  }
  return pages;
}

/**
 * Validate and repair a project object. The fallback project is supplied by
 * the caller (normally `starterProject`) so this module has no circular import.
 */
export function normalizeProject(raw: unknown, fallback: SiteProject): NormalizeResult {
  const repairs: string[] = [];

  if (!raw || typeof raw !== 'object') {
    return { project: fallback, repairs: ['project was not an object'], fatal: true };
  }

  const input = raw as Record<string, any>;
  const pages = normalizePages(input.pages, repairs, new Set());
  if (pages.length === 0) {
    return { project: fallback, repairs: [...repairs, 'project had no valid pages'], fatal: true };
  }

  const activePageExists = pages.some((page) => page.id === input.activePageId);
  if (!activePageExists) repairs.push('activePageId pointed at a missing page; reset to first page');

  const themeParsed = SiteThemeSchema.safeParse(input.theme ?? {});
  if (!themeParsed.success) repairs.push('theme was invalid; defaults applied');

  const merged: SiteProject = {
    ...fallback,
    ...input,
    version: 2,
    id: typeof input.id === 'string' && input.id ? input.id : fallback.id,
    name: typeof input.name === 'string' && input.name ? input.name : fallback.name,
    subdomain: typeof input.subdomain === 'string' ? input.subdomain : fallback.subdomain,
    pages,
    activePageId: activePageExists ? input.activePageId : pages[0].id,
    theme: { ...fallback.theme, ...(themeParsed.success ? themeParsed.data : {}) },
    globals: { ...fallback.globals, ...(input.globals && typeof input.globals === 'object' ? input.globals : {}) },
    payments: { ...fallback.payments, ...(input.payments && typeof input.payments === 'object' ? input.payments : {}) },
    seo: { ...fallback.seo, ...(input.seo && typeof input.seo === 'object' ? input.seo : {}) },
    cookies: { ...fallback.cookies, ...(input.cookies && typeof input.cookies === 'object' ? input.cookies : {}) },
    languages: { ...fallback.languages, ...(input.languages && typeof input.languages === 'object' ? input.languages : {}) },
    customDomain: { ...fallback.customDomain, ...(input.customDomain && typeof input.customDomain === 'object' ? input.customDomain : {}) },
    collections: Array.isArray(input.collections) ? input.collections : fallback.collections,
    cmsItems: Array.isArray(input.cmsItems) ? input.cmsItems : fallback.cmsItems,
    products: Array.isArray(input.products) ? input.products : fallback.products,
    coupons: Array.isArray(input.coupons) ? input.coupons : fallback.coupons,
    bookingServices: Array.isArray(input.bookingServices) ? input.bookingServices : fallback.bookingServices,
    workflows: Array.isArray(input.workflows) ? input.workflows : fallback.workflows,
    team: Array.isArray(input.team) ? input.team : fallback.team,
    enabledPluginIds: Array.isArray(input.enabledPluginIds)
      ? input.enabledPluginIds.filter((id: unknown) => typeof id === 'string')
      : fallback.enabledPluginIds,
    updatedAt: Number.isFinite(input.updatedAt) ? input.updatedAt : Date.now(),
  };

  // Globals header/footer blocks go through the same tree validation.
  const globalSeen = new Set<string>();
  if (merged.globals?.headerBlock) {
    const normalized = normalizeBlocks([merged.globals.headerBlock], repairs, globalSeen, 0);
    merged.globals = { ...merged.globals, headerBlock: normalized[0] };
  }
  if (merged.globals?.footerBlock) {
    const normalized = normalizeBlocks([merged.globals.footerBlock], repairs, globalSeen, 0);
    merged.globals = { ...merged.globals, footerBlock: normalized[0] };
  }

  return { project: merged, repairs, fatal: false };
}
