import type { EditorComponent, MediaAsset } from '@/lib/editor-types';
import { safeSlug, sanitizeFileName, sanitizeSvg } from '@/lib/sanitize';
import { sha256Hex } from '@/lib/crypto-hash';
import { storage } from '@/lib/storage/idb';
import { parseAssetIdFromUri } from '@/features/assets/asset-resolver';
import type {
  ExportConfig,
  ExportDiagnostic,
  ExportDocument,
  ExportNode,
  PackagedExportAsset,
} from '../core/export-types';
import { computeStaticRelativePath, normalizeBasePath } from '../normalization/route-resolution';
import type { CollectedAssetDependenciesResult } from './asset-collector';

const MAX_DECODED_DATA_URL_BYTES = 20 * 1024 * 1024;

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'font/woff2': 'woff2',
  'font/woff': 'woff',
  'application/font-woff': 'woff',
  'application/font-woff2': 'woff2',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
  'audio/aac': 'aac',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'application/pdf': 'pdf',
};

const ALLOWED_EXPORT_DATA_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/svg+xml',
  'font/woff',
  'font/woff2',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/ogg',
  'audio/webm',
  'audio/aac',
]);

export interface ResponsiveVariantRef {
  url: string;
  width: number;
  height: number;
  mimeType: string;
}

export interface PackagedAssetsResult {
  assets: PackagedExportAsset[];
  referenceToOutputPath: Map<string, string>;
  fontAssets: PackagedExportAsset[];
  variantsByAssetId: Map<string, ResponsiveVariantRef[]>;
  missingAssetIds: string[];
  diagnostics: ExportDiagnostic[];
}

async function hashBytesSha256(bytes: Uint8Array): Promise<string> {
  return sha256Hex(bytes);
}

export function decodeValidatedDataUrl(dataUrl: string): {
  ok: boolean;
  mimeType?: string;
  bytes?: Uint8Array;
  reason?: string;
} {
  const match = /^data:([^;,]+)(;charset=[^;,]+)?(;base64)?,([\s\S]*)$/i.exec(dataUrl.trim());
  if (!match) return { ok: false, reason: 'Malformed data URL syntax.' };
  const mimeType = match[1].toLowerCase().trim();
  if (!ALLOWED_EXPORT_DATA_MIME.has(mimeType)) {
    return { ok: false, reason: `Unsupported or unsafe data URL MIME type "${mimeType}".` };
  }
  const isBase64 = Boolean(match[3]);
  const payload = match[4] || '';

  if (payload.length > MAX_DECODED_DATA_URL_BYTES * 1.4) {
    return { ok: false, reason: 'Data URL exceeds maximum allowed export size.' };
  }

  try {
    let rawBytes: Uint8Array;
    if (isBase64) {
      const cleaned = payload.replace(/\s+/g, '');
      if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned)) {
        return { ok: false, reason: 'Invalid base64 payload in data URL.' };
      }
      const bin = atob(cleaned);
      if (bin.length > MAX_DECODED_DATA_URL_BYTES) {
        return { ok: false, reason: 'Decoded data URL exceeds maximum allowed size.' };
      }
      rawBytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) rawBytes[i] = bin.charCodeAt(i);
    } else {
      const decoded = decodeURIComponent(payload);
      rawBytes = new TextEncoder().encode(decoded);
      if (rawBytes.byteLength > MAX_DECODED_DATA_URL_BYTES) {
        return { ok: false, reason: 'Decoded data URL exceeds maximum allowed size.' };
      }
    }

    if (mimeType === 'image/svg+xml') {
      const svgText = new TextDecoder().decode(rawBytes);
      const cleanSvg = sanitizeSvg(svgText);
      if (!cleanSvg) {
        return { ok: false, reason: 'SVG payload failed security sanitization.' };
      }
      rawBytes = new TextEncoder().encode(cleanSvg);
    }

    return { ok: true, mimeType, bytes: rawBytes };
  } catch {
    return { ok: false, reason: 'Failed to decode data URL bytes.' };
  }
}

async function blobToUint8Array(blob: Blob): Promise<Uint8Array> {
  const buf = await blob.arrayBuffer();
  return new Uint8Array(buf);
}

function assetFolderForMime(mimeType: string, isFont: boolean): string {
  if (isFont || mimeType.startsWith('font/') || mimeType.includes('woff')) return 'fonts';
  if (mimeType.startsWith('image/')) return 'images';
  return 'media';
}

function makeAssetFileName(
  rawName: string,
  mimeType: string,
  sha256: string,
  usedPathsLower: Set<string>,
  prefixDir: string
): string {
  const ext = MIME_TO_EXT[mimeType.toLowerCase()] || 'bin';
  const strippedName = sanitizeFileName(rawName, 'asset').replace(/\.[^.]+$/, '');
  const slugBase = safeSlug(strippedName, 'asset').slice(0, 48);
  const shortHash = sha256.slice(0, 8);
  let candidate = `${prefixDir}/${slugBase}-${shortHash}.${ext}`;
  let idx = 2;
  while (usedPathsLower.has(candidate.toLowerCase())) {
    candidate = `${prefixDir}/${slugBase}-${shortHash}-${idx}.${ext}`;
    idx += 1;
  }
  usedPathsLower.add(candidate.toLowerCase());
  return candidate;
}

/**
 * Resolves, validates, deduplicates (by SHA-256), and packages binary assets,
 * responsive image variants, local fonts, and legacy data URLs.
 */
export async function packageExportAssets(
  doc: ExportDocument,
  deps: CollectedAssetDependenciesResult,
  config: ExportConfig,
  opts: {
    mediaAssets?: readonly MediaAsset[];
    assetBlobs?: Map<string, Blob>;
    cloudAssetLoader?: (
      assetId: string,
      asset?: MediaAsset
    ) => Promise<{ bytes: Uint8Array; mimeType?: string } | null>;
  } = {}
): Promise<PackagedAssetsResult> {
  const diagnostics: ExportDiagnostic[] = [];
  const missingAssetIds: string[] = [];
  const assets: PackagedExportAsset[] = [];
  const fontAssets: PackagedExportAsset[] = [];
  const referenceToOutputPath = new Map<string, string>();
  const variantsByAssetId = new Map<string, ResponsiveVariantRef[]>();

  if (!config.packageLocalAssets) {
    if (deps.localAssetIds.size > 0) {
      diagnostics.push({
        code: 'ASSET_PACKAGING_DISABLED',
        severity: 'warning',
        message: `${deps.localAssetIds.size} local cc-asset:// reference(s) exist while "Package local assets" is disabled. Standalone exports cannot resolve cc-asset:// without packaging.`,
        recommendedAction: 'Enable "Package local assets" for standalone exports.',
      });
    }
    return {
      assets,
      referenceToOutputPath,
      fontAssets,
      variantsByAssetId,
      missingAssetIds: Array.from(deps.localAssetIds),
      diagnostics,
    };
  }

  let mediaList = opts.mediaAssets ? [...opts.mediaAssets] : [];
  if (mediaList.length === 0 && (deps.localAssetIds.size > 0 || config.includeLocalFonts)) {
    try {
      mediaList = await storage.listMedia();
    } catch {
      mediaList = [];
    }
  }
  const mediaById = new Map(mediaList.map((m) => [m.id, m]));

  const hashToPackaged = new Map<string, PackagedExportAsset>();
  const usedPathsLower = new Set<string>();
  const isNext = config.target === 'nextJs';
  const baseRoot = isNext ? 'public/assets' : 'assets';
  const cleanBasePath = normalizeBasePath(config.basePath);
  const urlPrefix = isNext
    ? `${cleanBasePath === '/' ? '' : cleanBasePath.replace(/\/+$/, '')}/assets`
    : 'assets';

  const registerBinary = async (params: {
    key: string;
    rawReference: string;
    sourceKind: PackagedExportAsset['sourceKind'];
    name: string;
    mimeType: string;
    bytes: Uint8Array;
    assetId?: string;
    variantId?: string;
    width?: number;
    height?: number;
    fontFamily?: string;
    fontWeight?: string;
    fontStyle?: string;
  }): Promise<PackagedExportAsset> => {
    const sha256 = await hashBytesSha256(params.bytes);
    const dedupKey = `${sha256}:${params.mimeType}`;
    const existing = hashToPackaged.get(dedupKey);
    if (existing) {
      referenceToOutputPath.set(params.rawReference, existing.publicUrlPath);
      if (params.sourceKind === 'font_asset' && !fontAssets.some((f) => f.sha256 === existing.sha256 && f.fontFamily === params.fontFamily)) {
        fontAssets.push({ ...existing, fontFamily: params.fontFamily });
      }
      return existing;
    }

    const folder = assetFolderForMime(params.mimeType, params.sourceKind === 'font_asset');
    const outputPath = makeAssetFileName(
      params.name,
      params.mimeType,
      sha256,
      usedPathsLower,
      `${baseRoot}/${folder}`
    );
    const relativeAssetPath = outputPath.replace(/^public\//, '');
    const publicUrlPath = isNext
      ? `${cleanBasePath === '/' ? '' : cleanBasePath.replace(/\/+$/, '')}/${relativeAssetPath}`
      : relativeAssetPath;

    const packaged: PackagedExportAsset = {
      key: params.key,
      assetId: params.assetId,
      variantId: params.variantId,
      sourceKind: params.sourceKind,
      originalReference: params.rawReference,
      outputPath,
      publicUrlPath,
      mimeType: params.mimeType,
      sizeBytes: params.bytes.byteLength,
      sha256,
      width: params.width,
      height: params.height,
      fontFamily: params.fontFamily,
      fontWeight: params.fontWeight || '400',
      fontStyle: params.fontStyle || 'normal',
      bytes: params.bytes,
    };

    hashToPackaged.set(dedupKey, packaged);
    assets.push(packaged);
    referenceToOutputPath.set(params.rawReference, packaged.publicUrlPath);
    if (params.sourceKind === 'font_asset') {
      fontAssets.push(packaged);
    }
    return packaged;
  };

  // Helper to fetch blob bytes for a MediaAsset or variant
  const loadAssetBytes = async (
    blobRef: string | undefined,
    dataUrl: string | undefined,
    fallbackMime: string
  ): Promise<{ ok: boolean; bytes?: Uint8Array; mimeType?: string; reason?: string }> => {
    if (blobRef) {
      const preloaded = opts.assetBlobs?.get(blobRef);
      if (preloaded) {
        return {
          ok: true,
          bytes: await blobToUint8Array(preloaded),
          mimeType: preloaded.type || fallbackMime,
        };
      }
      try {
        const rec = await storage.getAssetBlob(blobRef);
        if (rec?.blob) {
          return {
            ok: true,
            bytes: await blobToUint8Array(rec.blob),
            mimeType: rec.mimeType || rec.blob.type || fallbackMime,
          };
        }
      } catch {
        /* fallback to dataUrl */
      }
    }
    if (dataUrl && dataUrl.startsWith('data:')) {
      return decodeValidatedDataUrl(dataUrl);
    }
    return { ok: false, reason: 'No binary blob or valid data URL found in local storage.' };
  };

  // 1. Package referenced local cc-asset:// records & their fonts/variants
  const missingSeverity = config.allowDegradedMissingAssets ? 'warning' : 'error';
  for (const assetId of deps.localAssetIds) {
    const asset = mediaById.get(assetId);
    const rawUri = `cc-asset://${assetId}`;
    if (!asset) {
      if (opts.cloudAssetLoader) {
        const cloudLoaded = await opts.cloudAssetLoader(assetId, undefined).catch(() => null);
        if (cloudLoaded?.bytes) {
          await registerBinary({
            key: `asset:${assetId}`,
            rawReference: rawUri,
            sourceKind: 'local_asset',
            name: assetId,
            mimeType: cloudLoaded.mimeType || 'application/octet-stream',
            bytes: cloudLoaded.bytes,
            assetId,
          });
          continue;
        }
      }
      missingAssetIds.push(assetId);
      referenceToOutputPath.set(rawUri, '');
      diagnostics.push({
        code: 'ASSET_MISSING_LOCAL',
        severity: missingSeverity,
        message: `Required asset "${rawUri}" is unavailable locally or from authorized cloud storage.`,
        affectedAssetId: assetId,
        recommendedAction:
          'Restore the missing asset, reconnect cloud storage, or enable "Allow degraded export when assets are missing".',
      });
      continue;
    }

    let loaded = await loadAssetBytes(asset.blobRef, asset.dataUrl, asset.mimeType || 'application/octet-stream');
    if ((!loaded.ok || !loaded.bytes) && opts.cloudAssetLoader) {
      const cloudLoaded = await opts.cloudAssetLoader(assetId, asset).catch(() => null);
      if (cloudLoaded?.bytes) {
        loaded = {
          ok: true,
          bytes: cloudLoaded.bytes,
          mimeType: cloudLoaded.mimeType || asset.mimeType || 'application/octet-stream',
        };
      }
    }
    if (!loaded.ok || !loaded.bytes) {
      missingAssetIds.push(assetId);
      referenceToOutputPath.set(rawUri, '');
      diagnostics.push({
        code: 'ASSET_BINARY_UNREADABLE',
        severity: missingSeverity,
        message: `Asset "${asset.name}" (${rawUri}) binary could not be resolved: ${loaded.reason || 'missing binary data'}.`,
        affectedAssetId: assetId,
        recommendedAction:
          'Re-upload the asset in Media Library, ensure cloud connectivity, or allow degraded export explicitly.',
      });
      continue;
    }

    const isFont = asset.assetKind === 'font';
    await registerBinary({
      key: `asset:${assetId}`,
      rawReference: rawUri,
      sourceKind: isFont ? 'font_asset' : 'local_asset',
      name: asset.name || assetId,
      mimeType: loaded.mimeType || asset.mimeType,
      bytes: loaded.bytes,
      assetId,
      width: asset.width,
      height: asset.height,
      fontFamily: asset.fontFamily,
    });

    // Package responsive derivatives generated in Phase 06
    if (config.includeResponsiveVariants && !isFont && asset.variants?.length) {
      const variantRefs: ResponsiveVariantRef[] = [];
      for (const variant of asset.variants) {
        const vLoaded = await loadAssetBytes(variant.blobRef, variant.dataUrl, variant.mimeType);
        if (!vLoaded.ok || !vLoaded.bytes) continue;
        const pkgVar = await registerBinary({
          key: `variant:${assetId}:${variant.id}`,
          rawReference: `${rawUri}#variant=${variant.id}`,
          sourceKind: 'responsive_variant',
          name: `${asset.name.replace(/\.[^.]+$/, '')}-${variant.width}w`,
          mimeType: vLoaded.mimeType || variant.mimeType,
          bytes: vLoaded.bytes,
          assetId,
          variantId: variant.id,
          width: variant.width,
          height: variant.height,
        });
        variantRefs.push({
          url: pkgVar.publicUrlPath,
          width: variant.width,
          height: variant.height,
          mimeType: pkgVar.mimeType,
        });
      }
      if (variantRefs.length > 0) {
        variantRefs.sort((a, b) => a.width - b.width);
        variantsByAssetId.set(assetId, variantRefs);
      }
    }
  }

  // 2. Normalize and deduplicate legacy embedded data: URLs into binary files
  for (const dep of deps.dependencies) {
    if (dep.kind !== 'data_url') continue;
    const decoded = decodeValidatedDataUrl(dep.rawReference);
    if (!decoded.ok || !decoded.bytes || !decoded.mimeType) {
      diagnostics.push({
        code: 'ASSET_INVALID_DATA_URL',
        severity: 'warning',
        message: `Embedded data URL could not be packaged (${decoded.reason || 'invalid payload'}).`,
        affectedBlockId: dep.locations[0]?.blockId,
        affectedPageName: dep.locations[0]?.pageName,
      });
      continue;
    }
    await registerBinary({
      key: dep.id,
      rawReference: dep.rawReference,
      sourceKind: 'data_url',
      name: 'embedded-media',
      mimeType: decoded.mimeType,
      bytes: decoded.bytes,
    });
  }

  // Keep unused urlPrefix suppression clean
  void urlPrefix;

  return {
    assets,
    referenceToOutputPath,
    fontAssets,
    variantsByAssetId,
    missingAssetIds,
    diagnostics,
  };
}

/**
 * Rewrites asset references (`cc-asset://`, `data:`, CSS `url(...)`, `srcset`)
 * for a specific route or stylesheet context.
 */
export function rewriteAssetStringForContext(
  raw: string,
  packaged: PackagedAssetsResult,
  opts: {
    target: 'staticHtml' | 'nextJs';
    fromStaticFilePath?: string;
    cssRelativePrefix?: string;
  }
): string {
  if (!raw) return raw;

  const resolveOutputUrl = (publicAssetPath: string): string => {
    if (opts.target === 'nextJs') {
      return publicAssetPath.startsWith('/') ? publicAssetPath : `/${publicAssetPath}`;
    }
    if (opts.cssRelativePrefix !== undefined) {
      return `${opts.cssRelativePrefix}${publicAssetPath}`;
    }
    if (opts.fromStaticFilePath) {
      return computeStaticRelativePath(opts.fromStaticFilePath, publicAssetPath);
    }
    return publicAssetPath;
  };

  // Direct match (exact cc-asset:// or data: URL)
  const directMapped = packaged.referenceToOutputPath.get(raw.trim());
  if (directMapped) {
    return resolveOutputUrl(directMapped);
  }

  // Handle CSS url(...) or embedded strings
  let out = raw;
  for (const [origRef, mappedPath] of packaged.referenceToOutputPath.entries()) {
    if (out.includes(origRef)) {
      out = out.split(origRef).join(resolveOutputUrl(mappedPath));
    }
  }
  return out;
}

/**
 * Returns a copy of ExportDocument + expanded EditorComponent mirror with asset references
 * rewritten for Next.js public paths or static asset paths, and injects Phase 06 responsive
 * image variants into `responsiveMedia` when appropriate.
 */
export function rewriteDocumentAssets(
  doc: ExportDocument,
  packaged: PackagedAssetsResult,
  config: ExportConfig
): ExportDocument {
  const rewriteForPage = (val: unknown, staticFilePath: string): unknown => {
    if (typeof val === 'string') {
      return rewriteAssetStringForContext(val, packaged, {
        target: config.target,
        fromStaticFilePath: staticFilePath,
      });
    }
    if (Array.isArray(val)) return val.map((item) => rewriteForPage(item, staticFilePath));
    if (val && typeof val === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val)) {
        out[k] = rewriteForPage(v, staticFilePath);
      }
      return out;
    }
    return val;
  };

  const rewriteNode = (node: ExportNode, staticFilePath: string): ExportNode => {
    // Check if primary image src has packaged responsive variants
    let nextProps = rewriteForPage(node.props, staticFilePath) as Record<string, unknown>;
    const rawSrc = typeof node.props.src === 'string' ? node.props.src : '';
    const primaryAssetId = parseAssetIdFromUri(rawSrc);
    if (primaryAssetId && packaged.variantsByAssetId.has(primaryAssetId) && !nextProps._packagedSrcset) {
      const variants = packaged.variantsByAssetId.get(primaryAssetId)!;
      const srcsetStr = variants
        .map((v) => {
          const url =
            config.target === 'nextJs'
              ? v.url
              : computeStaticRelativePath(staticFilePath, v.url);
          return `${url} ${v.width}w`;
        })
        .join(', ');
      const narrowBp = doc.breakpoints
        .filter((b) => b.enabled !== false)
        .sort((a, b) => a.maxWidth - b.maxWidth)[0];
      nextProps = {
        ...nextProps,
        _packagedSrcset: srcsetStr,
        _packagedSizes: narrowBp ? `(max-width: ${narrowBp.maxWidth}px) 100vw, 1120px` : '100vw',
      };
    }

    return {
      ...node,
      props: nextProps,
      styles: rewriteForPage(node.styles, staticFilePath) as ExportNode['styles'],
      ...(node.responsive ? { responsive: rewriteForPage(node.responsive, staticFilePath) as ExportNode['responsive'] } : {}),
      ...(node.responsiveMedia
        ? { responsiveMedia: rewriteForPage(node.responsiveMedia, staticFilePath) as ExportNode['responsiveMedia'] }
        : {}),
      children: node.children.map((ch) => rewriteNode(ch, staticFilePath)),
    };
  };

  const rewriteCssScope = (val: unknown): unknown => {
    if (typeof val === 'string') {
      return rewriteAssetStringForContext(val, packaged, {
        target: config.target,
        cssRelativePrefix: config.target === 'staticHtml' ? '../' : undefined,
      });
    }
    if (Array.isArray(val)) return val.map(rewriteCssScope);
    if (val && typeof val === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val)) out[k] = rewriteCssScope(v);
      return out;
    }
    return val;
  };

  const assetHomePath = 'index.html';

  return {
    ...doc,
    theme: {
      ...doc.theme,
      logoSvg: doc.theme.logoSvg
        ? String(rewriteForPage(doc.theme.logoSvg, assetHomePath))
        : doc.theme.logoSvg,
    },
    styleClasses: doc.styleClasses.map((c) => rewriteCssScope(c) as typeof c),
    designTokens: doc.designTokens.map((t) => rewriteCssScope(t) as typeof t),
    pages: doc.pages.map((p) => ({
      ...p,
      ogImage: p.ogImage ? String(rewriteForPage(p.ogImage, p.route.staticFilePath)) : '',
      nodes: p.nodes.map((n) => rewriteNode(n, p.route.staticFilePath)),
    })),
    publicProducts: doc.publicProducts.map((pr) => ({
      ...pr,
      image: String(rewriteForPage(pr.image, assetHomePath)),
    })),
    publicCmsItems: doc.publicCmsItems.map((item) => ({
      ...item,
      coverImage: item.coverImage
        ? String(
            rewriteForPage(
              item.coverImage,
              config.staticRouteStrategy === 'flat'
                ? `blog-${safeSlug(item.slug, 'post')}.html`
                : `blog/${safeSlug(item.slug, 'post')}/index.html`
            )
          )
        : undefined,
    })),
  };
}

export function rewriteMirrorBlocksForStylesheet(
  blocks: readonly EditorComponent[],
  packaged: PackagedAssetsResult,
  config: ExportConfig
): EditorComponent[] {
  const cssOpts = {
    target: config.target,
    cssRelativePrefix: config.target === 'staticHtml' ? '../' : undefined,
  } as const;

  const rw = (val: unknown): unknown => {
    if (typeof val === 'string') {
      return rewriteAssetStringForContext(val, packaged, cssOpts);
    }
    if (Array.isArray(val)) return val.map(rw);
    if (val && typeof val === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val)) out[k] = rw(v);
      return out;
    }
    return val;
  };

  return blocks.map((b) => ({
    ...b,
    styles: rw(b.styles) as EditorComponent['styles'],
    ...(b.responsive ? { responsive: rw(b.responsive) as EditorComponent['responsive'] } : {}),
    ...(b.stateStyles ? { stateStyles: rw(b.stateStyles) as EditorComponent['stateStyles'] } : {}),
    ...(b.children?.length ? { children: rewriteMirrorBlocksForStylesheet(b.children, packaged, config) } : {}),
  }));
}
