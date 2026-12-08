import type {
  CustomSiteTemplate,
  ProjectMetadataRecord,
  SiteProject,
} from '@/lib/editor-types';
import { starterProject, uid } from '@/lib/editor-data';
import { normalizeProject } from '@/lib/project-schema';
import { storage } from '@/lib/storage/idb';
import { buildProjectMetadata } from '@/features/projects/metadata';
import { sanitizeProjectForDuplication } from '@/features/projects/lifecycle';
import { generateProjectSchematicThumbnail } from '@/features/projects/thumbnail';
import { collectBlockDependencies } from '@/features/portability/dependency-transfer';
import { findFullSiteTemplate } from './template-catalog';

export interface TemplateActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

export function sanitizeProjectForTemplateBlueprint(
  source: SiteProject,
  opts?: { includeCms?: boolean; includeProducts?: boolean }
): SiteProject {
  const clean = sanitizeProjectForDuplication(source, source.name);
  if (!opts?.includeCms) {
    clean.cmsItems = [];
  }
  if (!opts?.includeProducts) {
    clean.products = [];
    clean.coupons = [];
  }
  clean.workflows = [];
  clean.bookingServices = source.bookingServices ? structuredClone(source.bookingServices) : [];
  clean.deletedPages = [];
  return clean;
}

export function collectProjectRequiredAssetIds(project: SiteProject): string[] {
  const allBlocks = [
    ...project.pages.flatMap((p) => p.blocks),
    ...(project.globals?.headerBlock ? [project.globals.headerBlock] : []),
    ...(project.globals?.footerBlock ? [project.globals.footerBlock] : []),
  ];
  const deps = collectBlockDependencies(allBlocks, {
    projectId: project.id,
    componentDefinitions: project.componentDefinitions,
    styleClasses: project.styleClasses,
    designTokens: project.designTokens,
  });
  return deps.assetIds;
}

export async function saveProjectAsCustomTemplate(
  source: SiteProject,
  input: {
    name: string;
    description?: string;
    category?: string;
    tags?: string[];
    includeCms?: boolean;
    includeProducts?: boolean;
  }
): Promise<TemplateActionResult<CustomSiteTemplate>> {
  const cleanName = input.name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120);
  if (!cleanName) return { ok: false, error: 'Template name is required.' };

  const blueprintProject = sanitizeProjectForTemplateBlueprint(source, {
    includeCms: input.includeCms,
    includeProducts: input.includeProducts,
  });
  const now = Date.now();
  const tpl: CustomSiteTemplate = {
    id: uid('ctpl'),
    name: cleanName,
    description: input.description?.trim().slice(0, 500) || `Reusable template created from ${source.name}.`,
    category: input.category?.trim() || source.category || 'Custom',
    tags: input.tags?.length ? input.tags : ['custom'],
    version: '1.0.0',
    sourceProjectId: source.id,
    pageCount: blueprintProject.pages.length,
    thumbnail: generateProjectSchematicThumbnail(blueprintProject),
    projectBlueprint: JSON.stringify(blueprintProject),
    requiredAssetIds: collectProjectRequiredAssetIds(blueprintProject),
    createdAt: now,
    updatedAt: now,
  };

  const res = await storage.saveCustomTemplate(tpl);
  if (!res.ok) return { ok: false, error: res.error || 'Could not save custom template.' };
  return { ok: true, data: tpl };
}

export async function instantiateBuiltInTemplate(
  templateId: string,
  opts?: { name?: string; description?: string; folderId?: string | null }
): Promise<TemplateActionResult<{ project: SiteProject; meta: ProjectMetadataRecord }>> {
  const tpl = findFullSiteTemplate(templateId);
  if (!tpl) return { ok: false, error: 'Template not found.' };

  const built = tpl.build();
  const finalName = opts?.name?.trim() || tpl.name;
  const fresh = sanitizeProjectForDuplication(built, finalName);
  fresh.category = tpl.category;
  fresh.description = opts?.description?.trim() ?? tpl.description;

  const norm = normalizeProject(fresh, starterProject(finalName, fresh.id));
  if (norm.fatal) {
    return { ok: false, error: 'Built-in template failed schema validation.' };
  }

  const now = Date.now();
  const meta = buildProjectMetadata(norm.project, {
    folderId: opts?.folderId ?? null,
    category: tpl.category,
    description: norm.project.description || tpl.description,
    tags: [...tpl.tags],
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    thumbnail: generateProjectSchematicThumbnail(norm.project),
  });

  const saveRes = await storage.saveSiteWithMeta(norm.project, meta);
  if (!saveRes.ok) {
    return { ok: false, error: saveRes.error || 'Could not save instantiated website.' };
  }
  return { ok: true, data: { project: norm.project, meta } };
}

export async function instantiateCustomTemplate(
  templateId: string,
  opts?: { name?: string; description?: string; folderId?: string | null }
): Promise<TemplateActionResult<{ project: SiteProject; meta: ProjectMetadataRecord }>> {
  const tpl = await storage.getCustomTemplate(templateId);
  if (!tpl) return { ok: false, error: 'Custom template not found.' };

  let parsed: unknown;
  try {
    parsed = JSON.parse(tpl.projectBlueprint);
  } catch {
    return { ok: false, error: 'Custom template JSON is corrupted.' };
  }

  const finalName = opts?.name?.trim() || tpl.name;
  const norm = normalizeProject(parsed, starterProject(finalName));
  if (norm.fatal) {
    return { ok: false, error: 'Custom template failed schema validation.' };
  }

  const fresh = sanitizeProjectForDuplication(norm.project, finalName);
  fresh.category = tpl.category;
  fresh.description = opts?.description?.trim() ?? tpl.description;

  const now = Date.now();
  const meta = buildProjectMetadata(fresh, {
    folderId: opts?.folderId ?? null,
    category: tpl.category,
    description: fresh.description || tpl.description,
    tags: [...(tpl.tags || [])],
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    thumbnail: generateProjectSchematicThumbnail(fresh),
  });

  const saveRes = await storage.saveSiteWithMeta(fresh, meta);
  if (!saveRes.ok) {
    return { ok: false, error: saveRes.error || 'Could not create site from custom template.' };
  }
  return { ok: true, data: { project: fresh, meta } };
}

export function exportCustomTemplateJson(tpl: CustomSiteTemplate): string {
  return JSON.stringify(
    {
      kind: 'canvascraft-site-template',
      formatVersion: 1,
      template: tpl,
    },
    null,
    2
  );
}

export async function importCustomTemplateJson(rawJson: string): Promise<TemplateActionResult<CustomSiteTemplate>> {
  if (!rawJson || rawJson.length > 15 * 1024 * 1024) {
    return { ok: false, error: 'Template file is empty or exceeds size limit.' };
  }
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    return { ok: false, error: 'Invalid JSON template file.' };
  }
  if (parsed.kind !== 'canvascraft-site-template' || !parsed.template || typeof parsed.template !== 'object') {
    return { ok: false, error: 'Not a valid CanvasCraft template package.' };
  }
  const rawTpl = parsed.template as Record<string, unknown>;
  if (typeof rawTpl.name !== 'string' || typeof rawTpl.projectBlueprint !== 'string') {
    return { ok: false, error: 'Template is missing required name or blueprint.' };
  }

  let blueprintObj: unknown;
  try {
    blueprintObj = JSON.parse(rawTpl.projectBlueprint);
  } catch {
    return { ok: false, error: 'Template blueprint JSON is invalid.' };
  }
  const norm = normalizeProject(blueprintObj, starterProject(rawTpl.name));
  if (norm.fatal) {
    return { ok: false, error: `Template blueprint failed validation: ${norm.issues[0]?.message || 'invalid schema'}` };
  }

  const sanitizedBlueprint = sanitizeProjectForTemplateBlueprint(norm.project, { includeCms: true, includeProducts: true });
  const now = Date.now();
  const imported: CustomSiteTemplate = {
    id: uid('ctpl'),
    name: rawTpl.name.trim().slice(0, 120) || 'Imported Template',
    description: typeof rawTpl.description === 'string' ? rawTpl.description.slice(0, 500) : '',
    category: typeof rawTpl.category === 'string' ? rawTpl.category.slice(0, 80) : 'Custom',
    tags: Array.isArray(rawTpl.tags) ? rawTpl.tags.filter((t): t is string => typeof t === 'string').slice(0, 20) : ['imported'],
    version: typeof rawTpl.version === 'string' ? rawTpl.version : '1.0.0',
    pageCount: sanitizedBlueprint.pages.length,
    thumbnail: generateProjectSchematicThumbnail(sanitizedBlueprint),
    projectBlueprint: JSON.stringify(sanitizedBlueprint),
    requiredAssetIds: collectProjectRequiredAssetIds(sanitizedBlueprint),
    createdAt: now,
    updatedAt: now,
  };

  const res = await storage.saveCustomTemplate(imported);
  if (!res.ok) return { ok: false, error: res.error || 'Could not save imported template.' };
  return { ok: true, data: imported };
}
