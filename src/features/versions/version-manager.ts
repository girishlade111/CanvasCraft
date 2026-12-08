import type {
  EditorComponent,
  ProjectMetadataRecord,
  SiteProject,
  SiteVersion,
  VersionSnapshotType,
} from '@/lib/editor-types';
import { starterProject, uid } from '@/lib/editor-data';
import { normalizeProject } from '@/lib/project-schema';
import { storage } from '@/lib/storage/idb';
import { collectProjectRequiredAssetIds } from '@/features/templates/custom-templates';
import { sanitizeProjectForDuplication } from '@/features/projects/lifecycle';
import { buildProjectMetadata } from '@/features/projects/metadata';
import { generateProjectSchematicThumbnail } from '@/features/projects/thumbnail';

export const MAX_AUTO_SNAPSHOTS_PER_SITE = 10;

export interface VersionDiffSummary {
  settingsChanged: string[];
  homepageChanged: { from: string; to: string } | null;
  addedPages: Array<{ id: string; name: string; slug: string }>;
  removedPages: Array<{ id: string; name: string; slug: string }>;
  modifiedPages: Array<{
    id: string;
    name: string;
    renamedFrom?: string;
    slugChangedFrom?: string;
    addedBlocks: number;
    removedBlocks: number;
    modifiedBlocks: number;
  }>;
  addedComponents: string[];
  removedComponents: string[];
  modifiedComponents: string[];
  addedClasses: string[];
  removedClasses: string[];
  modifiedClasses: string[];
  addedTokens: string[];
  removedTokens: string[];
  modifiedTokens: string[];
  addedBreakpoints: string[];
  removedBreakpoints: string[];
  globalsChanged: boolean;
  addedAssetRefs: string[];
  removedAssetRefs: string[];
  totalChanges: number;
}

export async function createProjectVersionSnapshot(
  project: SiteProject,
  opts: {
    label: string;
    description?: string;
    snapshotType: VersionSnapshotType;
    sourceRevision?: number;
  }
): Promise<{ ok: boolean; error?: string; version?: SiteVersion }> {
  const cleanCopy: SiteProject = {
    ...structuredClone(project),
    team: [],
    payments: {
      ...project.payments,
      razorpay: { enabled: false, keyId: '', mode: 'test' },
      stripe: { enabled: false, publishableKey: '', mode: 'test' },
      paypal: { enabled: false, clientId: '', mode: 'sandbox' },
    },
  };
  let serialized: string;
  try {
    serialized = JSON.stringify(cleanCopy);
  } catch {
    return { ok: false, error: 'Project snapshot could not be serialized.' };
  }

  const assetIds = collectProjectRequiredAssetIds(cleanCopy);
  const snap: SiteVersion = {
    id: uid('ver'),
    siteId: project.id,
    label: opts.label.trim().slice(0, 120) || 'Snapshot',
    description: opts.description?.trim().slice(0, 500),
    snapshotType: opts.snapshotType,
    schemaVersion: project.version,
    sourceRevision: opts.sourceRevision,
    sizeBytes: serialized.length,
    pageCount: project.pages.length,
    assetIds,
    createdAt: Date.now(),
    projectSnapshot: serialized,
  };

  const saveRes = await storage.saveVersion(snap);
  if (!saveRes.ok) {
    return { ok: false, error: saveRes.error || 'Could not persist version snapshot.' };
  }

  // Enforce bounded retention ONLY on automatic snapshots (never purge user-named manual versions)
  if (opts.snapshotType.startsWith('auto_')) {
    const all = await storage.listVersions(project.id);
    const autoSnaps = all
      .filter((v) => v.snapshotType?.startsWith('auto_'))
      .sort((a, b) => b.createdAt - a.createdAt);
    if (autoSnaps.length > MAX_AUTO_SNAPSHOTS_PER_SITE) {
      for (const oldAuto of autoSnaps.slice(MAX_AUTO_SNAPSHOTS_PER_SITE)) {
        await storage.deleteVersion(oldAuto.id);
      }
    }
  }

  return { ok: true, version: snap };
}

function flattenBlockMap(blocks: readonly EditorComponent[], out = new Map<string, EditorComponent>()): Map<string, EditorComponent> {
  for (const b of blocks) {
    out.set(b.id, b);
    if (b.children?.length) flattenBlockMap(b.children, out);
    if (b.componentInstance?.slotContent) {
      for (const sBlocks of Object.values(b.componentInstance.slotContent)) {
        if (Array.isArray(sBlocks)) flattenBlockMap(sBlocks, out);
      }
    }
  }
  return out;
}

function stableJson(val: unknown): string {
  if (val === null || typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) return `[${val.map(stableJson).join(',')}]`;
  const keys = Object.keys(val as Record<string, unknown>).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson((val as Record<string, unknown>)[k])}`).join(',')}}`;
}

export function diffProjectVersions(base: SiteProject, target: SiteProject): VersionDiffSummary {
  const settingsChanged: string[] = [];
  if (base.name !== target.name) settingsChanged.push('Site name');
  if (stableJson(base.theme) !== stableJson(target.theme)) settingsChanged.push('Theme & typography');
  if (stableJson(base.seo) !== stableJson(target.seo)) settingsChanged.push('SEO settings');
  if (stableJson(base.languages) !== stableJson(target.languages)) settingsChanged.push('Languages');

  const baseHome = base.homepagePageId || base.pages[0]?.id || '';
  const targetHome = target.homepagePageId || target.pages[0]?.id || '';
  const homepageChanged =
    baseHome !== targetHome
      ? {
          from: base.pages.find((p) => p.id === baseHome)?.name || baseHome,
          to: target.pages.find((p) => p.id === targetHome)?.name || targetHome,
        }
      : null;

  const basePages = new Map(base.pages.map((p) => [p.id, p]));
  const targetPages = new Map(target.pages.map((p) => [p.id, p]));

  const addedPages = target.pages
    .filter((p) => !basePages.has(p.id))
    .map((p) => ({ id: p.id, name: p.name, slug: p.slug }));
  const removedPages = base.pages
    .filter((p) => !targetPages.has(p.id))
    .map((p) => ({ id: p.id, name: p.name, slug: p.slug }));

  const modifiedPages: VersionDiffSummary['modifiedPages'] = [];
  for (const tp of target.pages) {
    const bp = basePages.get(tp.id);
    if (!bp) continue;
    const bMap = flattenBlockMap(bp.blocks);
    const tMap = flattenBlockMap(tp.blocks);
    let addedBlocks = 0;
    let removedBlocks = 0;
    let modifiedBlocks = 0;

    for (const [bid, tb] of tMap.entries()) {
      const bb = bMap.get(bid);
      if (!bb) addedBlocks += 1;
      else if (stableJson(bb) !== stableJson(tb)) modifiedBlocks += 1;
    }
    for (const bid of bMap.keys()) {
      if (!tMap.has(bid)) removedBlocks += 1;
    }

    const renamed = bp.name !== tp.name;
    const slugChanged = bp.slug !== tp.slug;
    const seoOrMetaChanged =
      bp.title !== tp.title ||
      bp.description !== tp.description ||
      bp.status !== tp.status ||
      bp.noIndex !== tp.noIndex;

    if (renamed || slugChanged || seoOrMetaChanged || addedBlocks || removedBlocks || modifiedBlocks) {
      modifiedPages.push({
        id: tp.id,
        name: tp.name,
        ...(renamed ? { renamedFrom: bp.name } : {}),
        ...(slugChanged ? { slugChangedFrom: bp.slug } : {}),
        addedBlocks,
        removedBlocks,
        modifiedBlocks,
      });
    }
  }

  const diffNamedItems = <T extends { id: string; name: string }>(
    aList: readonly T[] = [],
    bList: readonly T[] = []
  ) => {
    const aMap = new Map(aList.map((i) => [i.id, i]));
    const bMap = new Map(bList.map((i) => [i.id, i]));
    const added = bList.filter((i) => !aMap.has(i.id)).map((i) => i.name);
    const removed = aList.filter((i) => !bMap.has(i.id)).map((i) => i.name);
    const modified = bList
      .filter((i) => aMap.has(i.id) && stableJson(aMap.get(i.id)) !== stableJson(i))
      .map((i) => i.name);
    return { added, removed, modified };
  };

  const comps = diffNamedItems(base.componentDefinitions, target.componentDefinitions);
  const classes = diffNamedItems(base.styleClasses, target.styleClasses);
  const tokens = diffNamedItems(base.designTokens, target.designTokens);
  const bps = diffNamedItems(base.breakpoints, target.breakpoints);

  const globalsChanged = stableJson(base.globals) !== stableJson(target.globals);

  const baseAssets = new Set(collectProjectRequiredAssetIds(base));
  const targetAssets = new Set(collectProjectRequiredAssetIds(target));
  const addedAssetRefs = Array.from(targetAssets).filter((id) => !baseAssets.has(id));
  const removedAssetRefs = Array.from(baseAssets).filter((id) => !targetAssets.has(id));

  const totalChanges =
    settingsChanged.length +
    (homepageChanged ? 1 : 0) +
    addedPages.length +
    removedPages.length +
    modifiedPages.length +
    comps.added.length +
    comps.removed.length +
    comps.modified.length +
    classes.added.length +
    classes.removed.length +
    classes.modified.length +
    tokens.added.length +
    tokens.removed.length +
    tokens.modified.length +
    bps.added.length +
    bps.removed.length +
    (globalsChanged ? 1 : 0) +
    addedAssetRefs.length +
    removedAssetRefs.length;

  return {
    settingsChanged,
    homepageChanged,
    addedPages,
    removedPages,
    modifiedPages,
    addedComponents: comps.added,
    removedComponents: comps.removed,
    modifiedComponents: comps.modified,
    addedClasses: classes.added,
    removedClasses: classes.removed,
    modifiedClasses: classes.modified,
    addedTokens: tokens.added,
    removedTokens: tokens.removed,
    modifiedTokens: tokens.modified,
    addedBreakpoints: bps.added,
    removedBreakpoints: bps.removed,
    globalsChanged,
    addedAssetRefs,
    removedAssetRefs,
    totalChanges,
  };
}

export async function restoreVersionAsNewProject(
  version: SiteVersion,
  newName?: string
): Promise<{ ok: boolean; error?: string; project?: SiteProject; meta?: ProjectMetadataRecord }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(version.projectSnapshot);
  } catch {
    return { ok: false, error: 'Version snapshot contains invalid JSON.' };
  }
  const norm = normalizeProject(parsed, starterProject(newName || 'Restored Site'));
  if (norm.fatal) {
    return { ok: false, error: norm.issues[0]?.message || 'Version snapshot failed schema validation.' };
  }

  const labelName = newName?.trim() || `${norm.project.name} (${version.label})`;
  const fresh = sanitizeProjectForDuplication(norm.project, labelName);
  const now = Date.now();
  const meta = buildProjectMetadata(fresh, {
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    thumbnail: generateProjectSchematicThumbnail(fresh),
  });

  const res = await storage.saveSiteWithMeta(fresh, meta);
  if (!res.ok) {
    return { ok: false, error: res.error || 'Could not save restored project.' };
  }
  return { ok: true, project: fresh, meta };
}
