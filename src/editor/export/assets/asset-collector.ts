import type { MediaAsset } from '@/lib/editor-types';
import { parseAssetIdFromUri } from '@/features/assets/asset-resolver';
import type {
  ExportAssetDependency,
  ExportConfig,
  ExportDiagnostic,
  ExportDocument,
  ExportNode,
} from '../core/export-types';

const CC_ASSET_GLOBAL_RE = /cc-asset:\/\/([A-Za-z0-9_.:-]+)/g;
const DATA_URL_PREFIX_RE = /^data:/i;
const EXTERNAL_URL_RE = /^https?:\/\//i;
const BLOB_URL_RE = /^blob:/i;

export interface CollectedAssetDependenciesResult {
  dependencies: ExportAssetDependency[];
  localAssetIds: Set<string>;
  externalUrls: string[];
  temporaryBlobUrls: string[];
  fontFamilyNames: Set<string>;
  diagnostics: ExportDiagnostic[];
}

function addDep(
  map: Map<string, ExportAssetDependency>,
  dep: Omit<ExportAssetDependency, 'locations'>,
  loc: ExportAssetDependency['locations'][number]
): void {
  const existing = map.get(dep.id);
  if (existing) {
    existing.locations.push(loc);
    return;
  }
  map.set(dep.id, { ...dep, locations: [loc] });
}

function extractCssUrls(cssVal: string): string[] {
  const out: string[] = [];
  const re = /url\(\s*(['"]?)(.*?)\1\s*\)/gi;
  for (const m of cssVal.matchAll(re)) {
    if (m[2]) out.push(m[2].trim());
  }
  return out;
}

/**
 * Collects all asset, font, data URL, and external resource dependencies referenced
 * strictly by the normalized ExportDocument (never sweeping unrelated browser assets).
 */
export function collectExportAssetDependencies(
  doc: ExportDocument,
  config: ExportConfig,
  availableMedia: readonly MediaAsset[] = []
): CollectedAssetDependenciesResult {
  const map = new Map<string, ExportAssetDependency>();
  const localAssetIds = new Set<string>();
  const externalSet = new Set<string>();
  const blobSet = new Set<string>();
  const fontFamilyNames = new Set<string>();
  const diagnostics: ExportDiagnostic[] = [];

  if (doc.theme.font) fontFamilyNames.add(doc.theme.font);
  if (doc.theme.headingFont) fontFamilyNames.add(doc.theme.headingFont);

  const mediaById = new Map(availableMedia.map((m) => [m.id, m]));

  const inspectValue = (
    raw: unknown,
    loc: ExportAssetDependency['locations'][number],
    allowSrcset = false
  ) => {
    if (typeof raw !== 'string') return;
    const val = raw.trim();
    if (!val) return;

    if (BLOB_URL_RE.test(val)) {
      blobSet.add(val);
      diagnostics.push({
        code: 'ASSET_TEMPORARY_BLOB_URL',
        severity: 'error',
        message: `Temporary blob: URL found at "${loc.fieldPath}"${loc.pageName ? ` on page "${loc.pageName}"` : ''}. Temporary browser object URLs cannot be exported.`,
        affectedPageId: loc.pageId,
        affectedPageName: loc.pageName,
        affectedBlockId: loc.blockId,
        recommendedAction: 'Upload or re-select the media file in Media Library so it is stored as a persistent cc-asset:// reference.',
      });
      return;
    }

    // Check CSS url(...) values
    if (val.includes('url(')) {
      for (const u of extractCssUrls(val)) {
        inspectValue(u, loc, false);
      }
      return;
    }

    // Check srcset comma-separated candidates
    if (allowSrcset && val.includes(',')) {
      for (const candidate of val.split(',')) {
        const firstToken = candidate.trim().split(/\s+/)[0];
        if (firstToken) inspectValue(firstToken, loc, false);
      }
      return;
    }

    const directAssetId = parseAssetIdFromUri(val);
    if (directAssetId) {
      localAssetIds.add(directAssetId);
      addDep(
        map,
        {
          id: `asset:${directAssetId}`,
          kind: 'local_asset',
          rawReference: val,
          assetId: directAssetId,
        },
        loc
      );
      return;
    }

    // Check embedded cc-asset:// inside arbitrary strings (like HTML)
    let matchedEmbedded = false;
    for (const m of val.matchAll(CC_ASSET_GLOBAL_RE)) {
      matchedEmbedded = true;
      const aid = m[1];
      localAssetIds.add(aid);
      addDep(
        map,
        {
          id: `asset:${aid}`,
          kind: 'local_asset',
          rawReference: `cc-asset://${aid}`,
          assetId: aid,
        },
        loc
      );
    }
    if (matchedEmbedded) return;

    if (DATA_URL_PREFIX_RE.test(val)) {
      addDep(
        map,
        {
          id: `data:${val.slice(0, 64)}:${val.length}`,
          kind: 'data_url',
          rawReference: val,
        },
        loc
      );
      return;
    }

    if (EXTERNAL_URL_RE.test(val)) {
      externalSet.add(val);
      addDep(
        map,
        {
          id: `ext:${val}`,
          kind: 'external_url',
          rawReference: val,
        },
        loc
      );
    }
  };

  const scanStyles = (styles: Record<string, unknown> | undefined, locPrefix: string, baseLoc: Omit<ExportAssetDependency['locations'][number], 'fieldPath'>) => {
    if (!styles) return;
    if (typeof styles.fontFamily === 'string' && styles.fontFamily.trim()) {
      for (const fam of styles.fontFamily.split(',')) {
        const clean = fam.trim().replace(/^['"]|['"]$/g, '');
        if (clean) fontFamilyNames.add(clean);
      }
    }
    for (const [k, v] of Object.entries(styles)) {
      if (typeof v === 'string' && (v.includes('cc-asset://') || v.includes('url(') || v.startsWith('data:') || v.startsWith('blob:'))) {
        inspectValue(v, { ...baseLoc, fieldPath: `${locPrefix}.${k}` });
      }
    }
  };

  const scanNode = (node: ExportNode, pageId: string, pageName: string) => {
    const baseLoc = { pageId, pageName, blockId: node.sourceBlockId };

    // Props
    const walkProp = (val: unknown, path: string) => {
      if (typeof val === 'string') {
        const isUrlLikeField =
          /(src|image|avatar|beforeSrc|afterSrc|coverImage|url|html|logoSvg)$/i.test(path) ||
          val.includes('cc-asset://') ||
          val.startsWith('data:') ||
          val.startsWith('blob:');
        if (isUrlLikeField) {
          // Skip navigation link urls unless they are asset/data/blob
          if (/url$/i.test(path) && !val.startsWith('cc-asset://') && !val.startsWith('data:') && !val.startsWith('blob:')) {
            if (node.type === 'Video' && path.endsWith('.url') && EXTERNAL_URL_RE.test(val)) {
              inspectValue(val, { ...baseLoc, fieldPath: path });
            }
            return;
          }
          inspectValue(val, { ...baseLoc, fieldPath: path });
        }
      } else if (Array.isArray(val)) {
        val.forEach((item, idx) => walkProp(item, `${path}[${idx}]`));
      } else if (val && typeof val === 'object') {
        for (const [k, v] of Object.entries(val)) {
          walkProp(v, `${path}.${k}`);
        }
      }
    };
    walkProp(node.props, 'props');

    // Styles & responsive styles
    scanStyles(node.styles as Record<string, unknown>, 'styles', baseLoc);
    if (node.responsive) {
      for (const [bpId, rec] of Object.entries(node.responsive)) {
        scanStyles(rec as Record<string, unknown>, `responsive.${bpId}`, baseLoc);
      }
    }
    if (node.stateStyles) {
      for (const st of ['hover', 'focus', 'focus-visible', 'active', 'disabled'] as const) {
        scanStyles(node.stateStyles[st] as Record<string, unknown>, `stateStyles.${st}`, baseLoc);
      }
    }

    // Responsive media
    if (node.responsiveMedia) {
      for (const [bpId, entry] of Object.entries(node.responsiveMedia)) {
        if (!entry) continue;
        if (entry.src) inspectValue(entry.src, { ...baseLoc, fieldPath: `responsiveMedia.${bpId}.src` });
        if (entry.srcset) inspectValue(entry.srcset, { ...baseLoc, fieldPath: `responsiveMedia.${bpId}.srcset` }, true);
      }
    }

    if (node.type === 'Map') {
      const osmUrl = 'https://www.openstreetmap.org/export/embed.html';
      externalSet.add(osmUrl);
      addDep(map, { id: `ext:${osmUrl}`, kind: 'external_url', rawReference: osmUrl }, { ...baseLoc, fieldPath: 'map.iframe' });
    }

    for (const child of node.children) {
      scanNode(child, pageId, pageName);
    }
  };

  for (const page of doc.pages) {
    if (page.ogImage) {
      inspectValue(page.ogImage, { pageId: page.id, pageName: page.name, fieldPath: 'page.ogImage' });
    }
    for (const node of page.nodes) {
      scanNode(node, page.id, page.name);
    }
  }

  // Stylesheet classes and tokens
  for (const cls of doc.styleClasses) {
    scanStyles(cls.styles as Record<string, unknown>, `styleClass.${cls.name}`, {});
    if (cls.responsive) {
      for (const [bpId, rec] of Object.entries(cls.responsive)) {
        scanStyles(rec as Record<string, unknown>, `styleClass.${cls.name}.${bpId}`, {});
      }
    }
  }
  for (const tok of doc.designTokens) {
    if (tok.category === 'fontFamily' && tok.value) {
      fontFamilyNames.add(tok.value.replace(/^['"]|['"]$/g, ''));
    }
    if (typeof tok.value === 'string' && (tok.value.includes('cc-asset://') || tok.value.startsWith('data:'))) {
      inspectValue(tok.value, { fieldPath: `designToken.${tok.name}` });
    }
  }

  // Public CMS & Products
  for (const post of doc.publicCmsItems) {
    if (post.coverImage) {
      inspectValue(post.coverImage, { fieldPath: `cms.${post.slug}.coverImage` });
    }
  }
  for (const prod of doc.publicProducts) {
    if (prod.image) {
      inspectValue(prod.image, { fieldPath: `product.${prod.slug}.image` });
    }
  }

  // Theme logoSvg
  if (doc.theme.logoSvg) {
    inspectValue(doc.theme.logoSvg, { fieldPath: 'theme.logoSvg' });
  }

  // Collect matching local font assets
  if (config.includeLocalFonts) {
    for (const asset of availableMedia) {
      if (asset.assetKind === 'font' && asset.fontFamily && fontFamilyNames.has(asset.fontFamily)) {
        localAssetIds.add(asset.id);
        addDep(
          map,
          {
            id: `font:${asset.id}`,
            kind: 'font_asset',
            rawReference: `cc-asset://${asset.id}`,
            assetId: asset.id,
            mimeType: asset.mimeType,
            fontFamily: asset.fontFamily,
          },
          { fieldPath: `theme.font(${asset.fontFamily})` }
        );
      }
    }
  }

  // Check responsive asset variants from MediaAsset metadata
  if (config.includeResponsiveVariants) {
    for (const aid of Array.from(localAssetIds)) {
      const asset = mediaById.get(aid);
      if (asset?.variants?.length) {
        for (const v of asset.variants) {
          addDep(
            map,
            {
              id: `variant:${aid}:${v.id}`,
              kind: 'responsive_variant',
              rawReference: `cc-asset://${aid}#variant=${v.id}`,
              assetId: aid,
              variantId: v.id,
              mimeType: v.mimeType,
              width: v.width,
              height: v.height,
            },
            { fieldPath: `mediaAsset.${aid}.variants.${v.width}w` }
          );
        }
      }
    }
  }

  return {
    dependencies: Array.from(map.values()),
    localAssetIds,
    externalUrls: Array.from(externalSet),
    temporaryBlobUrls: Array.from(blobSet),
    fontFamilyNames,
    diagnostics,
  };
}
