import type { EditorComponent, SiteProject, SiteTheme } from '@/lib/editor-types';
import type { ExportDiagnostic } from './export-types';
import {
  createDefaultExportConfig,
  type ExportCompilationResult,
  type ExportConfig,
  type ExportDocument,
  type ExportFileEntry,
  type ExportPreflightResult,
  type ExportProgressEvent,
  type ExportProgressStage,
  type ExportSourceLoaders,
} from './export-types';
import { createImmutableExportSnapshot } from './export-snapshot';
import { runExportPreflight } from './export-preflight';
import { buildExportDocument } from '../normalization/export-document';
import { collectExportAssetDependencies } from '../assets/asset-collector';
import {
  packageExportAssets,
  rewriteDocumentAssets,
  rewriteMirrorBlocksForStylesheet,
  type PackagedAssetsResult,
} from '../assets/asset-packager';
import { generateStaticTargetFiles } from '../targets/static/static-target';
import { generateNextJsTargetFiles } from '../targets/nextjs/nextjs-target';
import { buildExportManifest } from '../packaging/export-manifest';
import { buildExportReadme } from '../packaging/export-readme';
import { validateOutputFileTree } from '../packaging/output-file-tree';
import { packageExportFilesAsZip } from '../packaging/zip-packager';

const STAGE_ORDER: Array<{ stage: ExportProgressStage; label: string }> = [
  { stage: 'validate_project', label: 'Validating project snapshot' },
  { stage: 'resolve_pages', label: 'Resolving pages and routes' },
  { stage: 'expand_components', label: 'Expanding reusable and global components' },
  { stage: 'compile_markup', label: 'Compiling target markup' },
  { stage: 'compile_styles', label: 'Compiling responsive stylesheet and tokens' },
  { stage: 'collect_assets', label: 'Collecting media and font dependencies' },
  { stage: 'package_assets', label: 'Packaging binary assets and variants' },
  { stage: 'generate_runtime', label: 'Generating standalone interactive runtime' },
  { stage: 'validate_output', label: 'Validating output file tree and paths' },
  { stage: 'generate_zip', label: 'Packaging downloadable ZIP archive' },
  { stage: 'complete', label: 'Export complete' },
];

function emitStage(
  stage: ExportProgressStage,
  detail: string | undefined,
  onProgress?: (event: ExportProgressEvent) => void
): void {
  if (!onProgress) return;
  const idx = STAGE_ORDER.findIndex((s) => s.stage === stage);
  const entry = STAGE_ORDER[idx] || { stage, label: stage };
  onProgress({
    stage,
    stageIndex: idx >= 0 ? idx + 1 : 1,
    totalStages: STAGE_ORDER.length,
    label: entry.label,
    detail,
  });
}

function assertNotCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new Error('EXPORT_CANCELLED');
  }
}

async function yieldToEventLoop(): Promise<void> {
  await Promise.resolve();
}

function createEmptyPackagedAssets(): PackagedAssetsResult {
  return {
    assets: [],
    referenceToOutputPath: new Map(),
    fontAssets: [],
    variantsByAssetId: new Map(),
    missingAssetIds: [],
    diagnostics: [],
  };
}

function buildEmptyPreflight(diagnostics: ExportDiagnostic[]): ExportPreflightResult {
  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = diagnostics.filter((d) => d.severity === 'warning').length;
  const infoCount = diagnostics.filter((d) => d.severity === 'info').length;
  return {
    canExport: errorCount === 0,
    diagnostics,
    errorCount,
    warningCount,
    infoCount,
    summary: {
      pageCount: 0,
      routeCount: 0,
      blockCount: 0,
      assetCount: 0,
      missingAssetCount: 0,
      externalDependencyCount: 0,
      backendFeatureCount: 0,
    },
  };
}

function createThemeFallbackProject(project: SiteProject, doc: ExportDocument): SiteProject {
  // Construct an isolated read-only facade solely for existing CSS helpers (style classes, breakpoints, tokens, theme)
  return {
    ...project,
    name: doc.projectName,
    subdomain: doc.subdomain,
    theme: doc.theme as SiteTheme,
    breakpoints: doc.breakpoints,
    styleClasses: doc.styleClasses,
    designTokens: doc.designTokens,
  };
}

/**
 * Runs non-destructive export preflight analysis without packaging binary ZIP output.
 */
export async function runExportPreflightPipeline(
  currentProject: SiteProject,
  partialConfig: Partial<ExportConfig> = {},
  loaders: ExportSourceLoaders = {}
): Promise<{
  ok: boolean;
  error?: string;
  config: ExportConfig;
  preflight: ExportPreflightResult;
  document?: ExportDocument;
}> {
  const config: ExportConfig = {
    ...createDefaultExportConfig(currentProject),
    ...partialConfig,
  };

  const snapRes = createImmutableExportSnapshot(currentProject, {
    sourceKind: config.source,
    versionId: config.versionId,
    versions: loaders.versions,
  });

  if (!snapRes.ok || !snapRes.snapshot) {
    const diag: ExportDiagnostic = {
      code: 'SNAPSHOT_ERROR',
      severity: 'error',
      message: snapRes.error || 'Failed to create immutable export snapshot.',
    };
    return {
      ok: false,
      error: diag.message,
      config,
      preflight: buildEmptyPreflight([diag]),
    };
  }

  const built = buildExportDocument(snapRes.snapshot, config);
  const deps = collectExportAssetDependencies(built.document, config, loaders.mediaAssets);
  const preflight = runExportPreflight(built.document, config, built.diagnostics, deps);

  return {
    ok: preflight.canExport,
    config,
    preflight,
    document: built.document,
  };
}

export interface CompileWebsiteExportOptions {
  loaders?: ExportSourceLoaders;
  onProgress?: (event: ExportProgressEvent) => void;
  signal?: AbortSignal;
  generateZip?: boolean;
}

/**
 * Unified async Website Export Compiler:
 * 1. Snapshot -> 2. Routes & Normalization -> 3. Component Expansion ->
 * 4. Collect & Package Assets/Fonts -> 5. Target Output (Static HTML or Next.js) ->
 * 6. Manifest + README + File Tree Validation -> 7. Optional ZIP Archive.
 * Never mutates the active editor project.
 */
export async function compileWebsiteExport(
  currentProject: SiteProject,
  partialConfig: Partial<ExportConfig> = {},
  options: CompileWebsiteExportOptions = {}
): Promise<ExportCompilationResult> {
  const startedAt = Date.now();
  const loaders = options.loaders || {};
  const config: ExportConfig = {
    ...createDefaultExportConfig(currentProject),
    ...partialConfig,
  };

  const emptyMetrics = {
    durationMs: 0,
    fileCount: 0,
    totalBytes: 0,
    cssBytes: 0,
    jsBytes: 0,
    assetBytes: 0,
    zipBytes: 0,
    rawUnoptimizedTextBytes: 0,
  };

  try {
    // Stage 1: Validate & Snapshot
    assertNotCancelled(options.signal);
    emitStage('validate_project', `Source: ${config.source}`, options.onProgress);
    await yieldToEventLoop();

    const snapRes = createImmutableExportSnapshot(currentProject, {
      sourceKind: config.source,
      versionId: config.versionId,
      versions: loaders.versions,
    });
    if (!snapRes.ok || !snapRes.snapshot) {
      const diag: ExportDiagnostic = {
        code: 'SNAPSHOT_ERROR',
        severity: 'error',
        message: snapRes.error || 'Unable to capture export snapshot.',
      };
      return {
        ok: false,
        error: diag.message,
        config,
        snapshot: {
          sourceKind: config.source,
          sourceLabel: config.source,
          capturedAt: Date.now(),
          revisionSignature: 'invalid',
          project: currentProject,
          warnings: [diag],
        },
        preflight: buildEmptyPreflight([diag]),
        files: new Map(),
        metrics: { ...emptyMetrics, durationMs: Date.now() - startedAt },
      };
    }
    const snapshot = snapRes.snapshot;

    // Stage 2 & 3: Routes & Component Expansion
    assertNotCancelled(options.signal);
    emitStage('resolve_pages', `Target: ${config.target}`, options.onProgress);
    await yieldToEventLoop();

    assertNotCancelled(options.signal);
    emitStage('expand_components', `${snapshot.project.pages.length} page(s) in project`, options.onProgress);
    const built = buildExportDocument(snapshot, config);
    await yieldToEventLoop();

    // Stage 6 & 7: Collect & Package Binary Assets / Variants / Local Fonts
    assertNotCancelled(options.signal);
    emitStage('collect_assets', 'Scanning nodes, styles, tokens, and fonts', options.onProgress);
    const assetDeps = collectExportAssetDependencies(built.document, config, loaders.mediaAssets);
    await yieldToEventLoop();

    assertNotCancelled(options.signal);
    emitStage('package_assets', `${assetDeps.localAssetIds.size} local asset(s) detected`, options.onProgress);
    const packagedAssets = await packageExportAssets(built.document, assetDeps, config, {
      mediaAssets: loaders.mediaAssets,
      assetBlobs: loaders.assetBlobs,
      cloudAssetLoader: loaders.cloudAssetLoader,
    });
    await yieldToEventLoop();

    // Rewrite IR references to packaged relative/public paths
    const rewrittenDoc = rewriteDocumentAssets(built.document, packagedAssets, config);
    const rewrittenMirrors = new Map<string, EditorComponent[]>();
    for (const [routeId, blocks] of built.expandedMirrorByPageRouteId.entries()) {
      rewrittenMirrors.set(routeId, rewriteMirrorBlocksForStylesheet(blocks, packagedAssets, config));
    }

    // Run preflight over complete rewritten document + packaged assets
    const preflight = runExportPreflight(
      rewrittenDoc,
      config,
      built.diagnostics,
      assetDeps,
      packagedAssets
    );

    if (!preflight.canExport) {
      return {
        ok: false,
        error: preflight.diagnostics.find((d) => d.severity === 'error')?.message || 'Export preflight failed.',
        config,
        snapshot,
        document: rewrittenDoc,
        preflight,
        files: new Map(),
        metrics: { ...emptyMetrics, durationMs: Date.now() - startedAt },
      };
    }

    // Stage 4, 5 & 8: Target compilation (markup, styles, runtime)
    assertNotCancelled(options.signal);
    emitStage(
      'compile_markup',
      `${rewrittenDoc.routes.length} route(s), ${rewrittenDoc.expandedNodeCount} expanded node(s)`,
      options.onProgress
    );
    await yieldToEventLoop();

    assertNotCancelled(options.signal);
    emitStage('compile_styles', `${rewrittenDoc.breakpoints.length} breakpoint(s), ${rewrittenDoc.styleClasses.length} class(es)`, options.onProgress);
    await yieldToEventLoop();

    assertNotCancelled(options.signal);
    emitStage('generate_runtime', `${rewrittenDoc.requiredRuntimeModules.length} runtime module(s)`, options.onProgress);

    const projectForCss = createThemeFallbackProject(snapshot.project, rewrittenDoc);
    const targetOut =
      config.target === 'nextJs'
        ? generateNextJsTargetFiles(rewrittenDoc, projectForCss, rewrittenMirrors, packagedAssets, config)
        : generateStaticTargetFiles(rewrittenDoc, projectForCss, rewrittenMirrors, packagedAssets, config);

    const files = targetOut.files;
    await yieldToEventLoop();

    // Build Manifest & README (manifest includes file inventory excluding itself first, then written cleanly)
    const warningsList = preflight.diagnostics.filter((d) => d.severity !== 'info');
    if (config.includeReadme) {
      const readmeText = buildExportReadme({
        doc: rewrittenDoc,
        config,
        packagedAssets,
        externalUrls: assetDeps.externalUrls,
      });
      files.set('README.md', {
        path: 'README.md',
        kind: 'text',
        mimeType: 'text/markdown;charset=utf-8',
        textContent: readmeText,
        sizeBytes: new TextEncoder().encode(readmeText).byteLength,
      });
    }

    let manifest = buildExportManifest({
      doc: rewrittenDoc,
      config,
      packagedAssets,
      externalUrls: assetDeps.externalUrls,
      warnings: warningsList,
      files,
    });

    if (config.includeManifest) {
      const placeholderSize = new TextEncoder().encode(JSON.stringify(manifest, null, 2)).byteLength;
      manifest = {
        ...manifest,
        files: [
          ...manifest.files,
          { path: 'export-manifest.json', kind: 'text', sizeBytes: placeholderSize },
        ],
      };
      const manifestText = JSON.stringify(manifest, null, 2);
      files.set('export-manifest.json', {
        path: 'export-manifest.json',
        kind: 'text',
        mimeType: 'application/json;charset=utf-8',
        textContent: manifestText,
        sizeBytes: new TextEncoder().encode(manifestText).byteLength,
      });
    }

    // Stage 9: Validate Virtual File Tree
    assertNotCancelled(options.signal);
    emitStage('validate_output', `${files.size} file(s) generated`, options.onProgress);
    const treeCheck = validateOutputFileTree(files, config);
    if (!treeCheck.ok) {
      const combinedDiagnostics = [...preflight.diagnostics, ...treeCheck.diagnostics];
      const errCount = combinedDiagnostics.filter((d) => d.severity === 'error').length;
      const warnCount = combinedDiagnostics.filter((d) => d.severity === 'warning').length;
      return {
        ok: false,
        error: treeCheck.diagnostics.find((d) => d.severity === 'error')?.message || 'Output tree validation failed.',
        config,
        snapshot,
        document: rewrittenDoc,
        preflight: {
          ...preflight,
          canExport: false,
          diagnostics: combinedDiagnostics,
          errorCount: errCount,
          warningCount: warnCount,
        },
        files,
        manifest,
        metrics: { ...emptyMetrics, durationMs: Date.now() - startedAt },
      };
    }
    await yieldToEventLoop();

    // Stage 10: Package ZIP if requested
    let zipBlob: Blob | undefined;
    let zipFileName: string | undefined;
    let zipBytes = 0;

    if (options.generateZip !== false) {
      assertNotCancelled(options.signal);
      emitStage('generate_zip', 'Compressing files and assets', options.onProgress);
      const zipRes = await packageExportFilesAsZip(files, config);
      if (!zipRes.ok) {
        return {
          ok: false,
          error: zipRes.error || 'Failed to package ZIP archive.',
          config,
          snapshot,
          document: rewrittenDoc,
          preflight,
          files,
          manifest,
          metrics: { ...emptyMetrics, durationMs: Date.now() - startedAt },
        };
      }
      zipBlob = zipRes.blob;
      zipFileName = zipRes.fileName;
      zipBytes = zipRes.zipBytes;
    }

    assertNotCancelled(options.signal);
    emitStage('complete', zipFileName || `${files.size} files ready`, options.onProgress);

    const assetBytes = packagedAssets.assets.reduce((acc, a) => acc + a.sizeBytes, 0);
    return {
      ok: true,
      config,
      snapshot,
      document: rewrittenDoc,
      preflight,
      files,
      manifest,
      zipBlob,
      zipFileName,
      metrics: {
        durationMs: Date.now() - startedAt,
        fileCount: treeCheck.fileCount,
        totalBytes: treeCheck.totalBytes,
        cssBytes: targetOut.cssBytes,
        jsBytes: targetOut.jsBytes,
        assetBytes,
        zipBytes,
        rawUnoptimizedTextBytes: targetOut.rawUnoptimizedTextBytes,
      },
    };
  } catch (err) {
    const cancelled = err instanceof Error && err.message === 'EXPORT_CANCELLED';
    return {
      ok: false,
      cancelled,
      error: cancelled
        ? 'Export was cancelled.'
        : err instanceof Error
          ? err.message
          : 'Unexpected export failure.',
      config,
      snapshot: {
        sourceKind: config.source,
        sourceLabel: config.source,
        capturedAt: Date.now(),
        revisionSignature: 'error',
        project: currentProject,
        warnings: [],
      },
      preflight: buildEmptyPreflight([]),
      files: new Map(),
      metrics: { ...emptyMetrics, durationMs: Date.now() - startedAt },
    };
  }
}

/**
 * Synchronous text-only compatibility export for existing `generateSite(project)` callers and tests.
 * Uses the unified snapshot -> ExportDocument -> HTML/CSS/JS compiler with legacy flat file naming.
 */
export function compileStaticSiteLegacy(currentProject: SiteProject): Record<string, string> {
  const config: ExportConfig = {
    ...createDefaultExportConfig(currentProject),
    target: 'staticHtml',
    staticRouteStrategy: 'flat',
    packageLocalAssets: false,
    includeLocalFonts: false,
    includeRedirects: false,
    includeReadme: false,
    includeManifest: false,
    codeMode: 'readable',
  };

  const snapRes = createImmutableExportSnapshot(currentProject, { sourceKind: 'draft' });
  if (!snapRes.ok || !snapRes.snapshot) {
    throw new Error(snapRes.error || 'Failed to capture export snapshot.');
  }
  const built = buildExportDocument(snapRes.snapshot, config, { legacyFlatSlugAlias: true });
  const emptyPackaged = createEmptyPackagedAssets();
  const projectForCss = createThemeFallbackProject(snapRes.snapshot.project, built.document);
  const targetOut = generateStaticTargetFiles(
    built.document,
    projectForCss,
    built.expandedMirrorByPageRouteId,
    emptyPackaged,
    config,
    { legacyFileLayout: true }
  );

  const out: Record<string, string> = {};
  for (const [path, entry] of targetOut.files.entries()) {
    if (entry.kind === 'text' && entry.textContent !== undefined) {
      out[path] = entry.textContent;
    }
  }
  return out;
}

/**
 * Synchronous text-only compatibility export for existing `generateNextJsProject(project)` callers and tests.
 * Uses the unified snapshot -> ExportDocument -> Next.js App Router TSX compiler.
 */
export function compileNextJsSiteLegacy(currentProject: SiteProject): Record<string, string> {
  const config: ExportConfig = {
    ...createDefaultExportConfig(currentProject),
    target: 'nextJs',
    packageLocalAssets: false,
    includeLocalFonts: false,
    includeReadme: false,
    includeManifest: false,
    codeMode: 'readable',
  };

  const snapRes = createImmutableExportSnapshot(currentProject, { sourceKind: 'draft' });
  if (!snapRes.ok || !snapRes.snapshot) {
    throw new Error(snapRes.error || 'Failed to capture export snapshot.');
  }
  const built = buildExportDocument(snapRes.snapshot, config, { legacyFlatSlugAlias: true });
  const emptyPackaged = createEmptyPackagedAssets();
  const projectForCss = createThemeFallbackProject(snapRes.snapshot.project, built.document);
  const targetOut = generateNextJsTargetFiles(
    built.document,
    projectForCss,
    built.expandedMirrorByPageRouteId,
    emptyPackaged,
    config
  );

  const out: Record<string, string> = {};
  for (const [path, entry] of targetOut.files.entries()) {
    if (entry.kind === 'text' && entry.textContent !== undefined) {
      out[path] = entry.textContent;
    }
  }
  return out;
}
