import { z } from 'zod';
import type { BlockType, ComponentDefinition, EditorComponent, SitePage, SiteProject } from '@/lib/editor-types';
import { MAX_TREE_DEPTH } from '@/lib/block-tree';
import { migrateProjectStrict, uid, slugify } from '@/lib/editor-data';
import { blockRegistry } from '@/editor/registry';
import { getProjectBreakpoints } from '@/editor/responsive/breakpoints/breakpoint-engine';
import { migrateResponsiveProjectData } from '@/editor/responsive/migration/responsive-migration';
import { isSafePropertyBinding } from '@/editor/components/component-security';
import { wouldCreateComponentCycle } from '@/editor/components/dependency-graph';

/**
 * Boundary validation, non-destructive normalization, and explicit recovery
 * for untrusted project JSON (imports, version restores, IndexedDB boot loads,
 * and BroadcastChannel sync payloads).
 *
 * Design rules:
 * 1. Runtime validation (`validateProject`) inspects without modifying data.
 * 2. Compatible schema migration (`migrateProjectStrict`) only upgrades
 *    supported versions (v1 and v2). Unsupported versions are rejected.
 * 3. Non-destructive normalization (`normalizeProject`) never silently drops
 *    unknown block types, excessively deep subtrees, or malformed pages.
 * 4. Explicit recovery (`repairProject`) runs only on explicit user confirmation
 *    and reports every affected path.
 */

export const BLOCK_TYPES: BlockType[] = blockRegistry.listTypes();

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

const StateStylesSchema = z
  .object({
    hover: StyleRecord.optional(),
    focus: StyleRecord.optional(),
    'focus-visible': StyleRecord.optional(),
    active: StyleRecord.optional(),
    disabled: StyleRecord.optional(),
    tablet: z.record(z.string(), StyleRecord).optional(),
    mobile: z.record(z.string(), StyleRecord).optional(),
    responsive: z.record(z.string(), z.record(z.string(), StyleRecord)).optional(),
  })
  .passthrough();

const DesignTokenSchema = z
  .object({
    id: IdSchema,
    name: z.string().min(1).max(120),
    category: z.enum(['color', 'font', 'fontSize', 'spacing', 'radius', 'shadow']),
    value: z.string().max(1000),
    cssVar: z.string().max(120),
    description: z.string().max(500).optional(),
    responsiveValues: z.record(z.string(), z.string().max(1000)).optional(),
  })
  .passthrough();

const ResponsiveBreakpointSchema = z
  .object({
    id: z.string().min(2).max(40).regex(/^[a-z0-9][a-z0-9_-]{1,39}$/),
    name: z.string().min(1).max(60),
    maxWidth: z.number().finite().min(240).max(3840),
    previewWidth: z.number().finite().min(240).max(3840),
    previewHeight: z.number().finite().min(240).max(2400).optional(),
    enabled: z.boolean().optional(),
  })
  .passthrough();

const StyleClassSchema = z
  .object({
    id: IdSchema,
    name: z.string().min(1).max(120),
    styles: StyleRecord,
    responsive: z.record(z.string(), StyleRecord).optional(),
    states: z.record(z.string(), StyleRecord).optional(),
    responsiveStates: z.record(z.string(), z.record(z.string(), StyleRecord)).optional(),
    description: z.string().max(500).optional(),
    updatedAt: z.number().optional(),
  })
  .passthrough();

const CssAnimationSpecSchema = z
  .object({
    id: z.string().min(1).max(120),
    name: z.string().max(120).catch('Animation'),
    preset: z.enum([
      'none', 'fade-in', 'fade-out', 'slide-up', 'slide-down', 'slide-left', 'slide-right',
      'scale-in', 'scale-out', 'rotate', 'pulse', 'bounce', 'custom',
    ]).catch('none'),
    durationMs: z.number().finite().min(0).max(60_000).catch(500),
    delayMs: z.number().finite().min(0).max(60_000).catch(0),
    iterationCount: z.union([z.number().finite().min(1).max(100), z.literal('infinite')]).catch(1),
    direction: z.enum(['normal', 'reverse', 'alternate', 'alternate-reverse']).catch('normal'),
    fillMode: z.enum(['none', 'forwards', 'backwards', 'both']).catch('both'),
    timingFunction: z.string().max(120).catch('ease'),
    playState: z.enum(['running', 'paused']).optional(),
    keyframes: z.array(z.record(z.string(), z.any())).max(24).optional(),
  })
  .passthrough();

export const EditorComponentSchema: z.ZodType<EditorComponent> = z.lazy(() =>
  z
    .object({
      id: IdSchema,
      type: z.string().refine((value) => BLOCK_TYPE_SET.has(value), 'unknown block type'),
      props: z.record(z.string(), z.any()).catch({}),
      styles: StyleRecord,
      responsive: z.record(z.string(), StyleRecord).catch({}),
      classNames: z.array(z.string().max(200)).max(50).optional(),
      stateStyles: StateStylesSchema.optional(),
      animation: AnimationSchema.optional(),
      cssAnimation: CssAnimationSpecSchema.optional(),
      responsiveVisibility: z
        .record(z.string(), z.enum(['inherit', 'visible', 'hidden']))
        .optional(),
      responsiveMedia: z
        .record(
          z.string(),
          z.object({
            src: z.string().max(2_000_000).optional(),
            srcset: z.string().max(5000).optional(),
            sizes: z.string().max(500).optional(),
          })
        )
        .optional(),
      responsiveAnimation: z
        .record(
          z.string(),
          z.object({
            enabled: z.boolean().optional(),
            durationMs: z.number().finite().min(0).max(60_000).optional(),
            delayMs: z.number().finite().min(0).max(60_000).optional(),
            preset: z.string().max(60).optional(),
          })
        )
        .optional(),
      children: z.array(EditorComponentSchema).optional(),
      hiddenOnDesktop: z.boolean().optional(),
      hiddenOnTablet: z.boolean().optional(),
      hiddenOnMobile: z.boolean().optional(),
      locked: z.boolean().optional(),
      lockedBy: z.string().max(200).optional(),
    })
    .passthrough()
) as unknown as z.ZodType<EditorComponent>;

export const SitePageSchema = z
  .object({
    id: IdSchema,
    name: z.string().max(500).catch('Page'),
    slug: z.string().max(500).catch('page'),
    title: z.string().max(500).catch('Page'),
    description: z.string().max(5000).catch(''),
    ogTitle: z.string().max(500).optional(),
    ogDescription: z.string().max(5000).optional(),
    ogImage: z.string().max(2_000_000).optional(),
    canonicalUrl: z.string().max(2000).optional(),
    noIndex: z.boolean().optional(),
    noFollow: z.boolean().optional(),
    includeInSitemap: z.boolean().optional(),
    lang: z.string().max(20).optional(),
    parentId: z.string().max(200).nullable().optional(),
    folderId: z.string().max(200).nullable().optional(),
    isHomepage: z.boolean().optional(),
    status: z.enum(['draft', 'active', 'hidden', 'excluded']).optional(),
    hideFromNav: z.boolean().optional(),
    excludeFromExport: z.boolean().optional(),
    createdAt: z.number().optional(),
    updatedAt: z.number().optional(),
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
    version: z.literal(2),
    name: z.string().max(500).catch('Untitled Site'),
    description: z.string().max(2000).optional(),
    category: z.string().max(120).optional(),
    tags: z.array(z.string().max(60)).max(30).optional(),
    subdomain: z.string().max(200).catch('site'),
    pages: z.array(SitePageSchema).min(1),
    activePageId: z.string().min(1),
    homepagePageId: z.string().min(1).optional(),
    pageFolders: z.array(z.object({
      id: IdSchema,
      name: z.string().min(1).max(120),
      parentId: z.string().max(200).nullable(),
      sortOrder: z.number().finite(),
      createdAt: z.number().finite(),
      updatedAt: z.number().finite(),
    }).passthrough()).max(100).optional(),
    theme: SiteThemeSchema,
    breakpoints: z.array(ResponsiveBreakpointSchema).max(16).optional(),
    styleClasses: z.array(StyleClassSchema).max(500).optional(),
    designTokens: z.array(DesignTokenSchema).max(500).optional(),
  })
  .passthrough();

export type ProjectIssueCode =
  | 'INVALID_PROJECT_OBJECT'
  | 'UNSUPPORTED_VERSION'
  | 'MISSING_PAGES'
  | 'MALFORMED_PAGE'
  | 'INVALID_BLOCKS_ARRAY'
  | 'MALFORMED_BLOCK'
  | 'UNKNOWN_BLOCK_TYPE'
  | 'DEPTH_LIMIT_EXCEEDED'
  | 'INVALID_ID'
  | 'DUPLICATE_ID'
  | 'MISSING_ACTIVE_PAGE'
  | 'INVALID_THEME';

export interface ProjectValidationIssue {
  path: string;
  code: ProjectIssueCode;
  message: string;
  repairable: boolean;
}

export interface ProjectValidationResult {
  valid: boolean;
  fatal: boolean;
  requiresRepair: boolean;
  detectedVersion: unknown;
  issues: ProjectValidationIssue[];
}

export interface NormalizeResult {
  project: SiteProject;
  originalRaw: unknown;
  repairs: string[];
  issues: ProjectValidationIssue[];
  /** Fatal problems or destructive-content errors that refuse silent normalization. */
  fatal: boolean;
  /** True when explicit destructive repair (`repairProject`) can recover partial data. */
  requiresRepair: boolean;
}

function inspectBlocks(
  input: unknown,
  path: string,
  issues: ProjectValidationIssue[],
  seenIds: Set<string>,
  depth: number
): void {
  if (!Array.isArray(input)) {
    issues.push({
      path,
      code: 'INVALID_BLOCKS_ARRAY',
      message: `${path} must be an array of blocks.`,
      repairable: true,
    });
    return;
  }

  if (depth > MAX_TREE_DEPTH) {
    issues.push({
      path,
      code: 'DEPTH_LIMIT_EXCEEDED',
      message: `${path} exceeds max block depth (${MAX_TREE_DEPTH}).`,
      repairable: true,
    });
    return;
  }

  for (let i = 0; i < input.length; i += 1) {
    const candidate = input[i];
    const itemPath = `${path}[${i}]`;
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      issues.push({
        path: itemPath,
        code: 'MALFORMED_BLOCK',
        message: `${itemPath} is not a valid block object.`,
        repairable: true,
      });
      continue;
    }
    const raw = candidate as Record<string, any>;
    const type = String(raw.type ?? '');
    if (!BLOCK_TYPE_SET.has(type)) {
      issues.push({
        path: `${itemPath}.type`,
        code: 'UNKNOWN_BLOCK_TYPE',
        message: `${itemPath} has unsupported block type "${type}".`,
        repairable: true,
      });
    }

    if (typeof raw.id !== 'string' || !IdSchema.safeParse(raw.id).success) {
      issues.push({
        path: `${itemPath}.id`,
        code: 'INVALID_ID',
        message: `${itemPath} has an invalid block id.`,
        repairable: true,
      });
    } else if (seenIds.has(raw.id)) {
      issues.push({
        path: `${itemPath}.id`,
        code: 'DUPLICATE_ID',
        message: `${itemPath} has duplicate block id "${raw.id}".`,
        repairable: true,
      });
    } else {
      seenIds.add(raw.id);
    }

    if (raw.children !== undefined) {
      inspectBlocks(raw.children, `${itemPath}.children`, issues, seenIds, depth + 1);
    }
  }
}

/**
 * Pure structural & schema validation. Never modifies or drops user data.
 */
export function validateProject(raw: unknown): ProjectValidationResult {
  const issues: ProjectValidationIssue[] = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    issues.push({
      path: '',
      code: 'INVALID_PROJECT_OBJECT',
      message: 'Project payload is not an object.',
      repairable: false,
    });
    return { valid: false, fatal: true, requiresRepair: false, detectedVersion: undefined, issues };
  }

  const input = raw as Record<string, any>;
  const detectedVersion = input.version;

  if (detectedVersion !== undefined && detectedVersion !== 1 && detectedVersion !== 2) {
    issues.push({
      path: 'version',
      code: 'UNSUPPORTED_VERSION',
      message: `Unsupported project schema version "${String(detectedVersion)}".`,
      repairable: false,
    });
  }

  if (!Array.isArray(input.pages) || input.pages.length === 0) {
    issues.push({
      path: 'pages',
      code: 'MISSING_PAGES',
      message: 'Project has no valid pages array.',
      repairable: false,
    });
    return { valid: false, fatal: true, requiresRepair: false, detectedVersion, issues };
  }

  const pageIds = new Set<string>();
  for (let i = 0; i < input.pages.length; i += 1) {
    const p = input.pages[i];
    const pagePath = `pages[${i}]`;
    if (!p || typeof p !== 'object' || Array.isArray(p)) {
      issues.push({
        path: pagePath,
        code: 'MALFORMED_PAGE',
        message: `${pagePath} is not a valid page object.`,
        repairable: true,
      });
      continue;
    }

    const pageObj = p as Record<string, any>;
    if (typeof pageObj.id !== 'string' || !IdSchema.safeParse(pageObj.id).success) {
      issues.push({
        path: `${pagePath}.id`,
        code: 'INVALID_ID',
        message: `${pagePath} has an invalid page id.`,
        repairable: true,
      });
    } else if (pageIds.has(pageObj.id)) {
      issues.push({
        path: `${pagePath}.id`,
        code: 'DUPLICATE_ID',
        message: `${pagePath} has duplicate page id "${pageObj.id}".`,
        repairable: true,
      });
    } else {
      pageIds.add(pageObj.id);
    }

    inspectBlocks(pageObj.blocks, `${pagePath}.blocks`, issues, new Set<string>(), 0);

    if (pageObj.abTest && typeof pageObj.abTest === 'object' && pageObj.abTest.blocksB !== undefined) {
      inspectBlocks(pageObj.abTest.blocksB, `${pagePath}.abTest.blocksB`, issues, new Set<string>(), 0);
    }
  }

  if (input.globals && typeof input.globals === 'object') {
    const globalSeen = new Set<string>();
    if (input.globals.headerBlock !== undefined) {
      inspectBlocks([input.globals.headerBlock], 'globals.headerBlock', issues, globalSeen, 0);
    }
    if (input.globals.footerBlock !== undefined) {
      inspectBlocks([input.globals.footerBlock], 'globals.footerBlock', issues, globalSeen, 0);
    }
  }

  if (Array.isArray(input.componentDefinitions)) {
    const defIds = new Set<string>();
    const validDefs: any[] = [];
    for (let i = 0; i < input.componentDefinitions.length; i += 1) {
      const def = input.componentDefinitions[i];
      const defPath = `componentDefinitions[${i}]`;
      if (!def || typeof def !== 'object' || Array.isArray(def)) {
        issues.push({ path: defPath, code: 'MALFORMED_BLOCK', message: `${defPath} is not a valid component definition.`, repairable: true });
        continue;
      }
      if (typeof def.id !== 'string' || !IdSchema.safeParse(def.id).success) {
        issues.push({ path: `${defPath}.id`, code: 'INVALID_ID', message: `${defPath} has an invalid component id.`, repairable: true });
      } else if (defIds.has(def.id)) {
        issues.push({ path: `${defPath}.id`, code: 'DUPLICATE_ID', message: `${defPath} has duplicate component id "${def.id}".`, repairable: true });
      } else {
        defIds.add(def.id);
        validDefs.push(def);
      }
      if (Array.isArray(def.rootTree)) {
        inspectBlocks(def.rootTree, `${defPath}.rootTree`, issues, new Set<string>(), 0);
      }
      if (Array.isArray(def.properties)) {
        for (let pi = 0; pi < def.properties.length; pi += 1) {
          const prop = def.properties[pi];
          if (prop && typeof prop.targetField === 'string' && !isSafePropertyBinding(prop.targetField)) {
            issues.push({
              path: `${defPath}.properties[${pi}].targetField`,
              code: 'MALFORMED_BLOCK',
              message: `Unsafe property binding path "${prop.targetField}".`,
              repairable: true,
            });
          }
        }
      }
    }
    for (const def of validDefs) {
      const refs = new Set<string>();
      const walkRefs = (list: any[]) => {
        for (const b of list || []) {
          if (b?.type === 'ComponentInstance' && b?.componentInstance?.definitionId) {
            refs.add(String(b.componentInstance.definitionId));
          }
          if (Array.isArray(b?.children)) walkRefs(b.children);
        }
      };
      walkRefs(def.rootTree || []);
      for (const refId of refs) {
        if (wouldCreateComponentCycle(validDefs, def.id, refId)) {
          issues.push({
            path: `componentDefinitions`,
            code: 'MALFORMED_BLOCK',
            message: `Circular component reference detected involving "${def.id}" and "${refId}".`,
            repairable: true,
          });
          break;
        }
      }
    }
  }

  if (Array.isArray(input.reusableSections)) {
    for (let i = 0; i < input.reusableSections.length; i += 1) {
      const sec = input.reusableSections[i];
      if (sec && Array.isArray(sec.blocks)) {
        inspectBlocks(sec.blocks, `reusableSections[${i}].blocks`, issues, new Set<string>(), 0);
      }
    }
  }

  const destructiveOrFatalCodes = new Set<ProjectIssueCode>([
    'INVALID_PROJECT_OBJECT',
    'UNSUPPORTED_VERSION',
    'MISSING_PAGES',
    'MALFORMED_PAGE',
    'INVALID_BLOCKS_ARRAY',
    'MALFORMED_BLOCK',
    'UNKNOWN_BLOCK_TYPE',
    'DEPTH_LIMIT_EXCEEDED',
  ]);

  const hasDestructiveIssue = issues.some((issue) => destructiveOrFatalCodes.has(issue.code));
  const hasUnrepairableFatal = issues.some((issue) => !issue.repairable);
  const canExplicitRepair =
    hasDestructiveIssue &&
    !hasUnrepairableFatal &&
    issues.every((issue) => issue.repairable);

  return {
    valid: issues.length === 0,
    fatal: hasDestructiveIssue,
    requiresRepair: canExplicitRepair,
    detectedVersion,
    issues,
  };
}

function remapTranslationKeys(
  project: SiteProject,
  idRemaps: Array<{ oldId: string; newId: string; occurrencesBefore: number }>
): void {
  if (!idRemaps.length || !project.languages?.translations) return;
  for (const langMap of Object.values(project.languages.translations)) {
    if (!langMap || typeof langMap !== 'object') continue;
    for (const { oldId, newId } of idRemaps) {
      const prefix = `${oldId}:`;
      for (const [key, val] of Object.entries(langMap)) {
        if (key.startsWith(prefix)) {
          const propKey = key.slice(prefix.length);
          const nextKey = `${newId}:${propKey}`;
          if (!(nextKey in langMap)) {
            langMap[nextKey] = val;
          }
        }
      }
    }
  }
}

function processBlocks(
  input: unknown,
  repairs: string[],
  seen: Set<string>,
  depth: number,
  allowDestructive: boolean,
  idRemaps: Array<{ oldId: string; newId: string; occurrencesBefore: number }>
): EditorComponent[] {
  if (!Array.isArray(input)) {
    if (allowDestructive && input != null) {
      repairs.push('blocks was not an array; replaced with []');
    }
    return [];
  }
  if (depth > MAX_TREE_DEPTH) {
    if (allowDestructive) {
      repairs.push(`block tree exceeded max depth (${MAX_TREE_DEPTH}); deeper children dropped`);
    }
    return [];
  }

  const output: EditorComponent[] = [];
  for (const candidate of input) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      if (allowDestructive) repairs.push('dropped a non-object block');
      continue;
    }
    const raw = candidate as Record<string, any>;
    const type = String(raw.type ?? '');
    if (!BLOCK_TYPE_SET.has(type)) {
      if (allowDestructive) {
        repairs.push(`dropped block with unknown type "${type}"`);
      }
      continue;
    }

    let id = typeof raw.id === 'string' && IdSchema.safeParse(raw.id).success ? raw.id : '';
    if (!id) {
      id = uid(type.toLowerCase());
      repairs.push(`block of type ${type} had an invalid id; reassigned to "${id}"`);
    }
    if (seen.has(id)) {
      const original = id;
      id = uid(type.toLowerCase());
      idRemaps.push({ oldId: original, newId: id, occurrencesBefore: 1 });
      repairs.push(`duplicate block id "${original}" reassigned to "${id}"`);
    }
    seen.add(id);

    const block: EditorComponent = {
      id,
      type: type as BlockType,
      props: raw.props && typeof raw.props === 'object' && !Array.isArray(raw.props) ? { ...raw.props } : {},
      styles: raw.styles && typeof raw.styles === 'object' && !Array.isArray(raw.styles) ? { ...raw.styles } : {},
    };
    if (raw.responsive && typeof raw.responsive === 'object') block.responsive = raw.responsive;
    if (Array.isArray(raw.classNames)) {
      block.classNames = raw.classNames.filter((c: unknown): c is string => typeof c === 'string' && c.length > 0).slice(0, 50);
    }
    if (raw.stateStyles && typeof raw.stateStyles === 'object' && !Array.isArray(raw.stateStyles)) {
      block.stateStyles = raw.stateStyles;
    }
    if (raw.animation && typeof raw.animation === 'object') block.animation = raw.animation;
    if (raw.cssAnimation && typeof raw.cssAnimation === 'object') block.cssAnimation = raw.cssAnimation;
    if (typeof raw.hiddenOnDesktop === 'boolean') block.hiddenOnDesktop = raw.hiddenOnDesktop;
    if (typeof raw.hiddenOnTablet === 'boolean') block.hiddenOnTablet = raw.hiddenOnTablet;
    if (typeof raw.hiddenOnMobile === 'boolean') block.hiddenOnMobile = raw.hiddenOnMobile;
    if (typeof raw.locked === 'boolean') block.locked = raw.locked;
    if (typeof raw.lockedBy === 'string') block.lockedBy = raw.lockedBy;

    // Unknown props are preserved deliberately (forward compatibility).
    for (const [key, value] of Object.entries(raw)) {
      if (!(key in block)) (block as Record<string, any>)[key] = value;
    }

    if (Array.isArray(raw.children) && raw.children.length > 0) {
      block.children = processBlocks(raw.children, repairs, seen, depth + 1, allowDestructive, idRemaps);
    } else if (Array.isArray(raw.children)) {
      block.children = [];
    }
    if (raw.componentInstance && typeof raw.componentInstance === 'object' && !Array.isArray(raw.componentInstance)) {
      const ci = { ...raw.componentInstance };
      if (ci.slotContent && typeof ci.slotContent === 'object' && !Array.isArray(ci.slotContent)) {
        const cleanSlots: Record<string, EditorComponent[]> = {};
        for (const [sid, sBlocks] of Object.entries(ci.slotContent)) {
          if (sid === '__proto__' || sid === 'constructor' || sid === 'prototype') continue;
          if (Array.isArray(sBlocks)) {
            cleanSlots[sid] = processBlocks(sBlocks, repairs, seen, depth + 1, allowDestructive, idRemaps);
          }
        }
        ci.slotContent = cleanSlots;
      }
      block.componentInstance = ci;
    }
    output.push(block);
  }
  return output;
}

function processPages(
  input: unknown,
  repairs: string[],
  seen: Set<string>,
  allowDestructive: boolean,
  idRemaps: Array<{ oldId: string; newId: string; occurrencesBefore: number }>
): { pages: SitePage[]; pageIdRemap: Map<string, string> } {
  const pageIdRemap = new Map<string, string>();
  if (!Array.isArray(input)) return { pages: [], pageIdRemap };
  const pages: SitePage[] = [];
  for (const candidate of input) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      if (allowDestructive) repairs.push('dropped a non-object page');
      continue;
    }
    const raw = candidate as Record<string, any>;
    const originalId = typeof raw.id === 'string' ? raw.id : '';
    let id = originalId && IdSchema.safeParse(originalId).success ? originalId : '';
    if (!id) {
      id = uid('page');
      repairs.push(`page had an invalid id; reassigned to "${id}"`);
    }
    if (seen.has(id)) {
      const dup = id;
      id = uid('page');
      repairs.push(`duplicate page id "${dup}" reassigned to "${id}"`);
    } else if (originalId && originalId !== id) {
      pageIdRemap.set(originalId, id);
    }
    seen.add(id);

    const rawSlugInput = typeof raw.slug === 'string' ? raw.slug : raw.name || 'page';
    const normalizedPageSlug = rawSlugInput.includes('/')
      ? rawSlugInput
          .split('/')
          .filter((seg: string) => seg && seg !== '.' && seg !== '..')
          .map((seg: string) => slugify(seg))
          .filter(Boolean)
          .join('/') || 'page'
      : slugify(rawSlugInput);
    const page: SitePage = {
      id,
      name: typeof raw.name === 'string' ? raw.name : 'Page',
      slug: normalizedPageSlug,
      title: typeof raw.title === 'string' ? raw.title : typeof raw.name === 'string' ? raw.name : 'Page',
      description: typeof raw.description === 'string' ? raw.description : '',
      blocks: processBlocks(raw.blocks, repairs, new Set(), 0, allowDestructive, idRemaps),
    };
    if (typeof raw.ogTitle === 'string') page.ogTitle = raw.ogTitle;
    if (typeof raw.ogDescription === 'string') page.ogDescription = raw.ogDescription;
    if (typeof raw.ogImage === 'string') page.ogImage = raw.ogImage;
    if (typeof raw.canonicalUrl === 'string') page.canonicalUrl = raw.canonicalUrl;
    if (typeof raw.noIndex === 'boolean') page.noIndex = raw.noIndex;
    if (typeof raw.noFollow === 'boolean') page.noFollow = raw.noFollow;
    if (typeof raw.includeInSitemap === 'boolean') page.includeInSitemap = raw.includeInSitemap;
    if (typeof raw.lang === 'string') page.lang = raw.lang;
    if (typeof raw.parentId === 'string' || raw.parentId === null) page.parentId = raw.parentId;
    if (typeof raw.folderId === 'string' || raw.folderId === null) page.folderId = raw.folderId;
    if (typeof raw.isHomepage === 'boolean') page.isHomepage = raw.isHomepage;
    if (raw.status === 'draft' || raw.status === 'active' || raw.status === 'hidden' || raw.status === 'excluded') {
      page.status = raw.status;
    }
    if (typeof raw.hideFromNav === 'boolean') page.hideFromNav = raw.hideFromNav;
    if (typeof raw.excludeFromExport === 'boolean') page.excludeFromExport = raw.excludeFromExport;
    if (typeof raw.createdAt === 'number') page.createdAt = raw.createdAt;
    if (typeof raw.updatedAt === 'number') page.updatedAt = raw.updatedAt;
    if (typeof raw.isDynamic === 'boolean') page.isDynamic = raw.isDynamic;
    if (typeof raw.collectionId === 'string') page.collectionId = raw.collectionId;
    if (typeof raw.requiresAuth === 'boolean') page.requiresAuth = raw.requiresAuth;
    if (Array.isArray(raw.allowedTiers)) page.allowedTiers = raw.allowedTiers.filter((t: unknown) => typeof t === 'string');
    if (raw.abTest && typeof raw.abTest === 'object') {
      page.abTest = {
        enabled: Boolean(raw.abTest.enabled),
        variantBName: typeof raw.abTest.variantBName === 'string' ? raw.abTest.variantBName : 'Variant B',
        trafficSplit: Number.isFinite(raw.abTest.trafficSplit) ? Math.min(100, Math.max(0, raw.abTest.trafficSplit)) : 50,
        blocksB: processBlocks(raw.abTest.blocksB ?? [], repairs, new Set(), 0, allowDestructive, idRemaps),
      };
    }
    pages.push(page);
  }
  return { pages, pageIdRemap };
}

function finalizeProject(
  migrated: Record<string, any>,
  fallback: SiteProject,
  repairs: string[],
  issues: ProjectValidationIssue[],
  allowDestructive: boolean,
  originalRaw: unknown
): NormalizeResult {
  const idRemaps: Array<{ oldId: string; newId: string; occurrencesBefore: number }> = [];
  const { pages, pageIdRemap } = processPages(migrated.pages, repairs, new Set(), allowDestructive, idRemaps);
  if (pages.length === 0) {
    return {
      project: fallback,
      originalRaw,
      repairs: [...repairs, 'project had no valid pages'],
      issues,
      fatal: true,
      requiresRepair: false,
    };
  }

  const requestedActive = typeof migrated.activePageId === 'string'
    ? (pageIdRemap.get(migrated.activePageId) ?? migrated.activePageId)
    : '';
  const activePageExists = pages.some((page) => page.id === requestedActive);
  if (!activePageExists) repairs.push('activePageId pointed at a missing page; reset to first page');

  const requestedHomepage = typeof migrated.homepagePageId === 'string'
    ? (pageIdRemap.get(migrated.homepagePageId) ?? migrated.homepagePageId)
    : '';
  const explicitHomepage = pages.find((p) => p.id === requestedHomepage)
    ?? pages.find((p) => p.isHomepage)
    ?? pages.find((p) => p.slug === 'index')
    ?? pages[0];
  const normalizedPages = pages.map((p) => ({
    ...p,
    isHomepage: p.id === explicitHomepage.id,
  }));

  const themeParsed = SiteThemeSchema.safeParse(migrated.theme ?? {});
  if (!themeParsed.success) repairs.push('theme was invalid; defaults applied');

  const merged: SiteProject = {
    ...fallback,
    ...migrated,
    version: 2,
    id: typeof migrated.id === 'string' && migrated.id ? migrated.id : fallback.id,
    name: typeof migrated.name === 'string' && migrated.name ? migrated.name : fallback.name,
    subdomain: typeof migrated.subdomain === 'string' ? migrated.subdomain : fallback.subdomain,
    pages: normalizedPages,
    activePageId: activePageExists ? requestedActive : normalizedPages[0].id,
    homepagePageId: explicitHomepage.id,
    theme: { ...fallback.theme, ...(themeParsed.success ? themeParsed.data : {}) },
    breakpoints: getProjectBreakpoints(migrated as SiteProject),
    styleClasses: Array.isArray(migrated.styleClasses)
      ? migrated.styleClasses.filter((c: unknown) => Boolean(c && typeof c === 'object'))
      : fallback.styleClasses,
    designTokens: Array.isArray(migrated.designTokens)
      ? migrated.designTokens.filter((t: unknown) => Boolean(t && typeof t === 'object'))
      : fallback.designTokens,
    componentDefinitions: Array.isArray(migrated.componentDefinitions)
      ? migrated.componentDefinitions
          .filter((d: unknown): d is Record<string, unknown> => Boolean(d && typeof d === 'object' && !Array.isArray(d)))
          .map((d, idx) => ({
            ...(d as Record<string, unknown>),
            id: typeof d.id === 'string' && d.id ? d.id : `comp-${idx + 1}`,
            name: typeof d.name === 'string' && d.name ? d.name : `Component ${idx + 1}`,
            category: typeof d.category === 'string' && d.category ? d.category : 'Custom',
            rootTree: processBlocks((d.rootTree as unknown[]) ?? [], repairs, new Set(), 0, allowDestructive, idRemaps),
            properties: Array.isArray(d.properties)
              ? d.properties.filter(
                  (p: unknown): p is ComponentDefinition['properties'][number] =>
                    Boolean(p && typeof p === 'object' && typeof (p as { targetField?: unknown }).targetField === 'string' && isSafePropertyBinding((p as { targetField: unknown }).targetField))
                )
              : [],
            variants: Array.isArray(d.variants) ? (d.variants as ComponentDefinition['variants']) : [],
            slots: Array.isArray(d.slots) ? (d.slots as ComponentDefinition['slots']) : [],
            createdAt: typeof d.createdAt === 'number' ? d.createdAt : Date.now(),
            updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : Date.now(),
          }))
      : fallback.componentDefinitions,
    reusableSections: Array.isArray(migrated.reusableSections)
      ? migrated.reusableSections
          .filter((s: unknown): s is Record<string, unknown> => Boolean(s && typeof s === 'object' && !Array.isArray(s)))
          .map((s, idx) => ({
            ...(s as Record<string, unknown>),
            id: typeof s.id === 'string' && s.id ? s.id : `rsec-${idx + 1}`,
            name: typeof s.name === 'string' && s.name ? s.name : `Saved Section ${idx + 1}`,
            category: typeof s.category === 'string' && s.category ? s.category : 'Custom',
            blocks: processBlocks((s.blocks as unknown[]) ?? [], repairs, new Set(), 0, allowDestructive, idRemaps),
            createdAt: typeof s.createdAt === 'number' ? s.createdAt : Date.now(),
            updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : Date.now(),
          }))
      : fallback.reusableSections,
    globals: { ...fallback.globals, ...(migrated.globals && typeof migrated.globals === 'object' ? migrated.globals : {}) },
    payments: { ...fallback.payments, ...(migrated.payments && typeof migrated.payments === 'object' ? migrated.payments : {}) },
    seo: { ...fallback.seo, ...(migrated.seo && typeof migrated.seo === 'object' ? migrated.seo : {}) },
    cookies: { ...fallback.cookies, ...(migrated.cookies && typeof migrated.cookies === 'object' ? migrated.cookies : {}) },
    languages: {
      ...fallback.languages,
      ...(migrated.languages && typeof migrated.languages === 'object' ? structuredClone(migrated.languages) : {}),
    },
    customDomain: { ...fallback.customDomain, ...(migrated.customDomain && typeof migrated.customDomain === 'object' ? migrated.customDomain : {}) },
    collections: Array.isArray(migrated.collections) ? migrated.collections : fallback.collections,
    cmsItems: Array.isArray(migrated.cmsItems) ? migrated.cmsItems : fallback.cmsItems,
    products: Array.isArray(migrated.products) ? migrated.products : fallback.products,
    coupons: Array.isArray(migrated.coupons) ? migrated.coupons : fallback.coupons,
    bookingServices: Array.isArray(migrated.bookingServices) ? migrated.bookingServices : fallback.bookingServices,
    workflows: Array.isArray(migrated.workflows) ? migrated.workflows : fallback.workflows,
    team: Array.isArray(migrated.team) ? migrated.team : fallback.team,
    enabledPluginIds: Array.isArray(migrated.enabledPluginIds)
      ? migrated.enabledPluginIds.filter((id: unknown) => typeof id === 'string')
      : fallback.enabledPluginIds,
    updatedAt: Number.isFinite(migrated.updatedAt) ? migrated.updatedAt : Date.now(),
  };

  const globalSeen = new Set<string>();
  if (merged.globals?.headerBlock) {
    const normalized = processBlocks([merged.globals.headerBlock], repairs, globalSeen, 0, allowDestructive, idRemaps);
    merged.globals = { ...merged.globals, headerBlock: normalized[0] };
  }
  if (merged.globals?.footerBlock) {
    const normalized = processBlocks([merged.globals.footerBlock], repairs, globalSeen, 0, allowDestructive, idRemaps);
    merged.globals = { ...merged.globals, footerBlock: normalized[0] };
  }

  remapTranslationKeys(merged, idRemaps);

  const responsiveMigrated = migrateResponsiveProjectData(merged);

  return { project: responsiveMigrated, originalRaw, repairs, issues, fatal: false, requiresRepair: false };
}

/**
 * Non-destructive normalization: migrates supported versions (v1/v2) and
 * fills safe optional defaults without dropping unknown blocks, deep subtrees,
 * or malformed pages. Any condition that would require dropping content fails
 * safely (`fatal: true`) while preserving `originalRaw`.
 */
export function normalizeProject(raw: unknown, fallback: SiteProject): NormalizeResult {
  const validation = validateProject(raw);
  if (validation.fatal) {
    return {
      project: fallback,
      originalRaw: raw,
      repairs: validation.issues.map((i) => i.message),
      issues: validation.issues,
      fatal: true,
      requiresRepair: validation.requiresRepair,
    };
  }

  const migrated = migrateProjectStrict(raw);
  if (!migrated.ok) {
    const issue: ProjectValidationIssue = {
      path: migrated.path,
      code: migrated.code as ProjectIssueCode,
      message: migrated.error,
      repairable: false,
    };
    return {
      project: fallback,
      originalRaw: raw,
      repairs: [migrated.error],
      issues: [issue],
      fatal: true,
      requiresRepair: false,
    };
  }

  const repairs: string[] = [];
  if (migrated.migratedFrom === 1) {
    repairs.push('Migrated v1 project schema to v2.');
  }
  return finalizeProject(migrated.project, fallback, repairs, validation.issues, false, raw);
}

/**
 * Explicit destructive recovery: drops unknown block types, truncates trees
 * deeper than MAX_TREE_DEPTH, and removes malformed pages/blocks so a user
 * can explicitly recover partial content after inspecting validation issues.
 */
export function repairProject(raw: unknown, fallback: SiteProject): NormalizeResult {
  const validation = validateProject(raw);
  const migrated = migrateProjectStrict(raw);
  if (!migrated.ok) {
    return {
      project: fallback,
      originalRaw: raw,
      repairs: [migrated.error],
      issues: validation.issues,
      fatal: true,
      requiresRepair: false,
    };
  }

  const repairs: string[] = [];
  if (migrated.migratedFrom === 1) {
    repairs.push('Migrated v1 project schema to v2.');
  }
  return finalizeProject(migrated.project, fallback, repairs, validation.issues, true, raw);
}
