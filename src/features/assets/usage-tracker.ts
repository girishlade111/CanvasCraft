import type {
  CustomSiteTemplate,
  EditorComponent,
  MediaAsset,
  ProjectMetadataRecord,
  RecoveryRecord,
  SiteProject,
  SiteVersion,
} from '@/lib/editor-types';
import { makeAssetUri, parseAssetIdFromUri } from './asset-resolver';

export type AssetMatchKind =
  | 'direct_asset_id'
  | 'data_url_match'
  | 'historical_snapshot'
  | 'custom_template';

export interface AssetUsageReference {
  matchKind: AssetMatchKind;
  projectId: string;
  projectName: string;
  projectStatus?: 'active' | 'archived' | 'trashed';
  locationType: 'page' | 'deletedPage' | 'component' | 'section' | 'global' | 'styleClass' | 'token' | 'cms' | 'product' | 'seo' | 'version' | 'template' | 'recovery';
  locationId: string;
  locationLabel: string;
  blockId?: string;
}

export interface AssetUsageReport {
  assetId: string;
  references: AssetUsageReference[];
  totalReferences: number;
  liveReferences: number;
  historicalReferences: number;
  referencingProjectIds: string[];
  hasUnknownRisk: boolean;
  safeToDelete: boolean;
}

const ASSET_URI_GLOBAL_RE = /cc-asset:\/\/([A-Za-z0-9_.:-]+)/g;

function matchAssetValue(val: unknown, asset: MediaAsset): 'direct_asset_id' | 'data_url_match' | null {
  if (typeof val !== 'string' || !val) return null;
  const parsedId = parseAssetIdFromUri(val);
  if (parsedId === asset.id) return 'direct_asset_id';
  for (const m of val.matchAll(ASSET_URI_GLOBAL_RE)) {
    if (m[1] === asset.id) return 'direct_asset_id';
  }
  if (asset.dataUrl && (val === asset.dataUrl || val.includes(asset.dataUrl))) return 'data_url_match';
  if (asset.fontFamily && val.includes(asset.fontFamily)) return 'direct_asset_id';
  if (asset.variants?.some((v) => (v.dataUrl && val.includes(v.dataUrl)) || (v.id && val.includes(v.id)))) {
    return 'data_url_match';
  }
  return null;
}

function scanObjectForAsset(
  obj: unknown,
  asset: MediaAsset,
  onHit: (kind: 'direct_asset_id' | 'data_url_match') => void
): void {
  if (!obj) return;
  if (typeof obj === 'string') {
    const hit = matchAssetValue(obj, asset);
    if (hit) onHit(hit);
    return;
  }
  if (Array.isArray(obj)) {
    for (const item of obj) scanObjectForAsset(item, asset, onHit);
    return;
  }
  if (typeof obj === 'object') {
    for (const val of Object.values(obj)) scanObjectForAsset(val, asset, onHit);
  }
}

function scanBlocksForAsset(
  blocks: readonly EditorComponent[],
  asset: MediaAsset,
  projectId: string,
  projectName: string,
  projectStatus: AssetUsageReference['projectStatus'],
  locationType: AssetUsageReference['locationType'],
  locationId: string,
  locationLabel: string,
  out: AssetUsageReference[],
  depth = 0
): void {
  if (depth > 40) return;
  for (const b of blocks) {
    let hitKind: 'direct_asset_id' | 'data_url_match' | null = null;
    scanObjectForAsset(b.props, asset, (k) => {
      if (!hitKind || k === 'direct_asset_id') hitKind = k;
    });
    scanObjectForAsset(b.styles, asset, (k) => {
      if (!hitKind || k === 'direct_asset_id') hitKind = k;
    });
    if (b.responsiveMedia) {
      scanObjectForAsset(b.responsiveMedia, asset, (k) => {
        if (!hitKind || k === 'direct_asset_id') hitKind = k;
      });
    }
    if (b.componentInstance?.nodeOverrides) {
      scanObjectForAsset(b.componentInstance.nodeOverrides, asset, (k) => {
        if (!hitKind || k === 'direct_asset_id') hitKind = k;
      });
    }
    if (hitKind) {
      out.push({
        matchKind: hitKind,
        projectId,
        projectName,
        projectStatus,
        locationType,
        locationId,
        locationLabel,
        blockId: b.id,
      });
    }
    if (b.componentInstance?.slotContent) {
      for (const sBlocks of Object.values(b.componentInstance.slotContent)) {
        if (Array.isArray(sBlocks)) {
          scanBlocksForAsset(sBlocks, asset, projectId, projectName, projectStatus, locationType, locationId, locationLabel, out, depth + 1);
        }
      }
    }
    if (b.children?.length) {
      scanBlocksForAsset(b.children, asset, projectId, projectName, projectStatus, locationType, locationId, locationLabel, out, depth + 1);
    }
  }
}

export function scanProjectForAsset(
  project: SiteProject,
  asset: MediaAsset,
  projectStatus: AssetUsageReference['projectStatus'] = 'active'
): AssetUsageReference[] {
  const refs: AssetUsageReference[] = [];
  for (const page of project.pages || []) {
    if (page.ogImage) {
      const m = matchAssetValue(page.ogImage, asset);
      if (m) {
        refs.push({
          matchKind: m,
          projectId: project.id,
          projectName: project.name,
          projectStatus,
          locationType: 'seo',
          locationId: page.id,
          locationLabel: `Page SEO: ${page.name}`,
        });
      }
    }
    scanBlocksForAsset(page.blocks || [], asset, project.id, project.name, projectStatus, 'page', page.id, `Page: ${page.name}`, refs);
    if (page.abTest?.blocksB?.length) {
      scanBlocksForAsset(page.abTest.blocksB, asset, project.id, project.name, projectStatus, 'page', page.id, `Page: ${page.name} (Variant B)`, refs);
    }
  }

  for (const dp of project.deletedPages || []) {
    if (dp.page) {
      scanBlocksForAsset(dp.page.blocks || [], asset, project.id, project.name, projectStatus, 'deletedPage', dp.id, `Deleted Page: ${dp.page.name}`, refs);
      if (dp.page.ogImage && matchAssetValue(dp.page.ogImage, asset)) {
        refs.push({
          matchKind: 'direct_asset_id',
          projectId: project.id,
          projectName: project.name,
          projectStatus,
          locationType: 'deletedPage',
          locationId: dp.id,
          locationLabel: `Deleted Page SEO: ${dp.page.name}`,
        });
      }
    }
  }

  for (const def of project.componentDefinitions || []) {
    scanBlocksForAsset(def.rootTree || [], asset, project.id, project.name, projectStatus, 'component', def.id, `Component: ${def.name}`, refs);
    for (const variant of def.variants || []) {
      scanObjectForAsset(variant.nodeOverrides, asset, (k) => {
        refs.push({
          matchKind: k,
          projectId: project.id,
          projectName: project.name,
          projectStatus,
          locationType: 'component',
          locationId: def.id,
          locationLabel: `Component Variant (${variant.name}): ${def.name}`,
        });
      });
    }
  }
  for (const sec of project.reusableSections || []) {
    scanBlocksForAsset(sec.blocks || [], asset, project.id, project.name, projectStatus, 'section', sec.id, `Saved Section: ${sec.name}`, refs);
  }
  if (project.globals?.headerBlock) {
    scanBlocksForAsset([project.globals.headerBlock], asset, project.id, project.name, projectStatus, 'global', 'header', 'Global Header', refs);
  }
  if (project.globals?.footerBlock) {
    scanBlocksForAsset([project.globals.footerBlock], asset, project.id, project.name, projectStatus, 'global', 'footer', 'Global Footer', refs);
  }
  for (const cls of project.styleClasses || []) {
    scanObjectForAsset(cls.styles, asset, (k) => {
      refs.push({ matchKind: k, projectId: project.id, projectName: project.name, projectStatus, locationType: 'styleClass', locationId: cls.id, locationLabel: `Style Class: ${cls.name}` });
    });
  }
  for (const tok of project.designTokens || []) {
    scanObjectForAsset(tok.value, asset, (k) => {
      refs.push({ matchKind: k, projectId: project.id, projectName: project.name, projectStatus, locationType: 'token', locationId: tok.id, locationLabel: `Token: ${tok.name}` });
    });
  }
  if (asset.fontFamily && (project.theme?.font === asset.fontFamily || project.theme?.headingFont === asset.fontFamily)) {
    refs.push({
      matchKind: 'direct_asset_id',
      projectId: project.id,
      projectName: project.name,
      projectStatus,
      locationType: 'seo',
      locationId: 'theme',
      locationLabel: 'Site Theme Typography',
    });
  }
  if (project.theme?.logoSvg && matchAssetValue(project.theme.logoSvg, asset)) {
    refs.push({
      matchKind: 'direct_asset_id',
      projectId: project.id,
      projectName: project.name,
      projectStatus,
      locationType: 'seo',
      locationId: 'theme-logo',
      locationLabel: 'Site Theme Logo',
    });
  }
  for (const item of project.cmsItems || []) {
    if (matchAssetValue(item.coverImage, asset)) {
      refs.push({ matchKind: 'direct_asset_id', projectId: project.id, projectName: project.name, projectStatus, locationType: 'cms', locationId: item.id, locationLabel: `CMS: ${item.title}` });
    }
  }
  for (const prod of project.products || []) {
    if (matchAssetValue(prod.image, asset)) {
      refs.push({ matchKind: 'direct_asset_id', projectId: project.id, projectName: project.name, projectStatus, locationType: 'product', locationId: prod.id, locationLabel: `Product: ${prod.title}` });
    }
  }
  return refs;
}

export function scanAssetUsage(
  asset: MediaAsset,
  context: {
    projects: readonly SiteProject[];
    metas?: readonly ProjectMetadataRecord[];
    versions?: readonly SiteVersion[];
    customTemplates?: readonly CustomSiteTemplate[];
    recoveryRecords?: readonly RecoveryRecord[];
  }
): AssetUsageReport {
  const metaMap = new Map((context.metas || []).map((m) => [m.id, m]));
  const projectMap = new Map(context.projects.map((p) => [p.id, p]));
  const references: AssetUsageReference[] = [];

  for (const proj of context.projects) {
    const status = metaMap.get(proj.id)?.status ?? 'active';
    references.push(...scanProjectForAsset(proj, asset, status));
    if (proj.publishedSnapshot) {
      const uri = makeAssetUri(asset.id);
      if (proj.publishedSnapshot.includes(uri) || (asset.dataUrl && proj.publishedSnapshot.includes(asset.dataUrl))) {
        references.push({
          matchKind: 'historical_snapshot',
          projectId: proj.id,
          projectName: proj.name,
          projectStatus: status,
          locationType: 'version',
          locationId: `${proj.id}-published`,
          locationLabel: 'Published Snapshot',
        });
      }
    }
  }

  for (const ver of context.versions || []) {
    const uri = makeAssetUri(asset.id);
    const hasRef =
      ver.assetIds?.includes(asset.id) ||
      ver.projectSnapshot.includes(uri) ||
      (asset.dataUrl && ver.projectSnapshot.includes(asset.dataUrl));
    if (hasRef) {
      const proj = projectMap.get(ver.siteId);
      references.push({
        matchKind: 'historical_snapshot',
        projectId: ver.siteId,
        projectName: proj?.name || ver.siteId,
        locationType: 'version',
        locationId: ver.id,
        locationLabel: `Version: ${ver.label}`,
      });
    }
  }

  for (const tpl of context.customTemplates || []) {
    const uri = makeAssetUri(asset.id);
    if (
      tpl.requiredAssetIds.includes(asset.id) ||
      tpl.projectBlueprint.includes(uri) ||
      (asset.dataUrl && tpl.projectBlueprint.includes(asset.dataUrl))
    ) {
      references.push({
        matchKind: 'custom_template',
        projectId: tpl.sourceProjectId || tpl.id,
        projectName: tpl.name,
        locationType: 'template',
        locationId: tpl.id,
        locationLabel: `Custom Template: ${tpl.name}`,
      });
    }
  }

  for (const rec of context.recoveryRecords || []) {
    const uri = makeAssetUri(asset.id);
    if (
      rec.rawPayload.includes(uri) ||
      (asset.dataUrl && rec.rawPayload.includes(asset.dataUrl)) ||
      (asset.fontFamily && rec.rawPayload.includes(asset.fontFamily))
    ) {
      const proj = projectMap.get(rec.siteId);
      references.push({
        matchKind: 'historical_snapshot',
        projectId: rec.siteId,
        projectName: proj?.name || rec.siteId,
        locationType: 'recovery',
        locationId: rec.id,
        locationLabel: `Recovery Record (${rec.reason})`,
      });
    }
  }

  const liveReferences = references.filter((r) => r.matchKind === 'direct_asset_id' || r.matchKind === 'data_url_match').length;
  const historicalReferences = references.length - liveReferences;
  const referencingProjectIds = Array.from(new Set(references.map((r) => r.projectId)));
  const hasUnknownRisk =
    context.versions === undefined ||
    context.customTemplates === undefined ||
    context.recoveryRecords === undefined;

  return {
    assetId: asset.id,
    references,
    totalReferences: references.length,
    liveReferences,
    historicalReferences,
    referencingProjectIds,
    hasUnknownRisk,
    safeToDelete: references.length === 0 && !hasUnknownRisk,
  };
}

export function replaceAssetReferencesInProject(
  project: SiteProject,
  oldAsset: Pick<MediaAsset, 'id' | 'dataUrl'>,
  newUrlOrUri: string,
  opts?: { targetBlockId?: string }
): { project: SiteProject; replacedCount: number } {
  let replacedCount = 0;
  const oldUri = makeAssetUri(oldAsset.id);

  const replaceStr = (val: unknown): unknown => {
    if (typeof val !== 'string') return val;
    if (val === oldUri || (oldAsset.dataUrl && val === oldAsset.dataUrl)) {
      replacedCount += 1;
      return newUrlOrUri;
    }
    return val;
  };

  const walkValue = (val: unknown): unknown => {
    if (typeof val === 'string') return replaceStr(val);
    if (Array.isArray(val)) return val.map(walkValue);
    if (val && typeof val === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val)) out[k] = walkValue(v);
      return out;
    }
    return val;
  };

  const mapBlocks = (blocks: readonly EditorComponent[]): EditorComponent[] =>
    blocks.map((b) => {
      const shouldUpdateThis = !opts?.targetBlockId || b.id === opts.targetBlockId;
      let next = b;
      if (shouldUpdateThis) {
        next = {
          ...b,
          props: walkValue(b.props) as EditorComponent['props'],
          styles: walkValue(b.styles) as EditorComponent['styles'],
          ...(b.responsiveMedia ? { responsiveMedia: walkValue(b.responsiveMedia) as EditorComponent['responsiveMedia'] } : {}),
        };
      }
      if (next.children?.length) {
        next = { ...next, children: mapBlocks(next.children) };
      }
      return next;
    });

  const nextProject: SiteProject = {
    ...project,
    pages: project.pages.map((p) => ({
      ...p,
      ...(!opts?.targetBlockId && p.ogImage ? { ogImage: String(replaceStr(p.ogImage)) } : {}),
      blocks: mapBlocks(p.blocks),
      abTest: p.abTest ? { ...p.abTest, blocksB: mapBlocks(p.abTest.blocksB) } : p.abTest,
    })),
    ...(!opts?.targetBlockId
      ? {
          componentDefinitions: project.componentDefinitions?.map((d) => ({
            ...d,
            rootTree: mapBlocks(d.rootTree),
          })),
          reusableSections: project.reusableSections?.map((s) => ({
            ...s,
            blocks: mapBlocks(s.blocks),
          })),
          globals: {
            ...project.globals,
            headerBlock: project.globals.headerBlock ? mapBlocks([project.globals.headerBlock])[0] : undefined,
            footerBlock: project.globals.footerBlock ? mapBlocks([project.globals.footerBlock])[0] : undefined,
          },
        }
      : {}),
  };

  return { project: nextProject, replacedCount };
}
