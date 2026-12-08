import type { SiteProject, SiteVersion } from '@/lib/editor-types';
import { starterProject } from '@/lib/editor-data';
import { normalizeProject } from '@/lib/project-schema';
import type { ExportDiagnostic, ExportSnapshot, ExportSourceKind } from './export-types';

function computeRevisionSignature(project: SiteProject): string {
  const summary = {
    id: project.id,
    version: project.version,
    updatedAt: project.updatedAt,
    homepagePageId: project.homepagePageId,
    pages: project.pages.map((p) => ({
      id: p.id,
      slug: p.slug,
      updatedAt: p.updatedAt,
      blockCount: p.blocks.length,
    })),
    componentCount: project.componentDefinitions?.length ?? 0,
    classCount: project.styleClasses?.length ?? 0,
    tokenCount: project.designTokens?.length ?? 0,
    breakpointCount: project.breakpoints?.length ?? 0,
  };
  const raw = JSON.stringify(summary);
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `rev-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function deepFreeze<T>(obj: T, seen = new WeakSet<object>()): T {
  if (!obj || typeof obj !== 'object') return obj;
  if (seen.has(obj as object)) return obj;
  seen.add(obj as object);
  if (Array.isArray(obj)) {
    for (const item of obj) deepFreeze(item, seen);
  } else {
    for (const val of Object.values(obj as Record<string, unknown>)) {
      deepFreeze(val, seen);
    }
  }
  return Object.freeze(obj);
}

/**
 * Creates an immutable, normalized SiteProject snapshot for export compilation
 * without mutating the active editor document, history, dirty state, or published snapshot.
 */
export function createImmutableExportSnapshot(
  currentProject: SiteProject,
  opts: {
    sourceKind?: ExportSourceKind;
    versionId?: string;
    versions?: readonly SiteVersion[];
  } = {}
): { ok: boolean; error?: string; snapshot?: ExportSnapshot } {
  const sourceKind = opts.sourceKind ?? 'draft';
  const warnings: ExportDiagnostic[] = [];
  let rawCandidate: unknown;
  let sourceLabel = 'Current Draft';
  let sourceVersionId: string | undefined;

  if (sourceKind === 'published') {
    if (!currentProject.publishedSnapshot) {
      return {
        ok: false,
        error: 'No local published snapshot exists yet. Publish the site or export the current draft.',
      };
    }
    try {
      rawCandidate = JSON.parse(currentProject.publishedSnapshot);
      sourceLabel = currentProject.publishedAt
        ? `Published Snapshot (${new Date(currentProject.publishedAt).toISOString()})`
        : 'Published Snapshot';
    } catch {
      return {
        ok: false,
        error: 'Saved published snapshot is corrupted JSON and cannot be exported.',
      };
    }
  } else if (sourceKind === 'version') {
    if (!opts.versionId) {
      return { ok: false, error: 'A version ID must be selected when exporting a historical version.' };
    }
    const found = (opts.versions || []).find((v) => v.id === opts.versionId && v.siteId === currentProject.id);
    if (!found) {
      return {
        ok: false,
        error: `Historical version "${opts.versionId}" was not found for this project.`,
      };
    }
    try {
      rawCandidate = JSON.parse(found.projectSnapshot);
      sourceVersionId = found.id;
      sourceLabel = `Historical Version: ${found.label}`;
    } catch {
      return {
        ok: false,
        error: `Historical version "${found.label}" contains invalid JSON.`,
      };
    }
  } else {
    rawCandidate = structuredClone(currentProject);
  }

  const fallback = starterProject(currentProject.name || 'CanvasCraft Site', currentProject.id);
  const normalized = normalizeProject(rawCandidate, fallback);
  if (normalized.fatal) {
    return {
      ok: false,
      error: normalized.issues[0]?.message || 'Project schema validation failed during export snapshot creation.',
    };
  }

  for (const issue of normalized.issues) {
    warnings.push({
      code: `SNAPSHOT_${issue.code || 'NORMALIZED'}`,
      severity: issue.severity === 'error' ? 'warning' : 'info',
      message: issue.message,
      recommendedAction: 'Review the normalized field in the editor if output differs from expectations.',
    });
  }

  const cloned = structuredClone(normalized.project);
  const revisionSignature = computeRevisionSignature(cloned);
  deepFreeze(cloned);

  return {
    ok: true,
    snapshot: {
      sourceKind,
      sourceLabel,
      sourceVersionId,
      capturedAt: Date.now(),
      revisionSignature,
      project: cloned,
      warnings,
    },
  };
}
