import type { PackagedAssetsResult } from '../assets/asset-packager';
import type {
  ExportConfig,
  ExportDiagnostic,
  ExportDocument,
  ExportFileEntry,
  ExportManifest,
  ExportNode,
} from '../core/export-types';

export const EXPORT_FORMAT_VERSION = 1;
export const CANVASCRAFT_APP_VERSION = '0.1.0';

function countBlockUsage(doc: ExportDocument): Record<string, number> {
  const counts: Record<string, number> = {};
  const walk = (nodes: readonly ExportNode[]) => {
    for (const n of nodes) {
      counts[n.type] = (counts[n.type] || 0) + 1;
      if (n.children.length) walk(n.children);
    }
  };
  for (const p of doc.pages) walk(p.nodes);
  return counts;
}

export function buildExportManifest(params: {
  doc: ExportDocument;
  config: ExportConfig;
  packagedAssets: PackagedAssetsResult;
  externalUrls: readonly string[];
  warnings: readonly ExportDiagnostic[];
  files: Map<string, ExportFileEntry>;
}): ExportManifest {
  const { doc, config, packagedAssets, externalUrls, warnings, files } = params;
  const publicBaseUrl = (() => {
    const raw = config.baseUrl.trim();
    if (!raw) return undefined;
    try {
      const u = new URL(raw);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString().replace(/\/+$/, '') : undefined;
    } catch {
      return undefined;
    }
  })();

  const fileList = Array.from(files.values()).map((f) => ({
    path: f.path,
    kind: f.kind,
    sizeBytes: f.sizeBytes,
  }));

  return {
    format: 'canvascraft-website-export',
    formatVersion: EXPORT_FORMAT_VERSION,
    canvasCraftVersion: CANVASCRAFT_APP_VERSION,
    target: config.target,
    exportedAt: new Date().toISOString(),
    websiteName: doc.projectName,
    sourceKind: doc.sourceKind,
    sourceRevision: doc.revisionSignature,
    ...(publicBaseUrl ? { baseUrl: publicBaseUrl } : {}),
    basePath: config.basePath || '/',
    pages: doc.pages.map((p) => ({
      id: p.id,
      name: p.name,
      lang: p.lang,
      canonicalPath: p.route.canonicalPath,
      outputFile: config.target === 'nextJs' ? p.route.nextjsFilePath : p.route.staticFilePath,
      isHomepage: p.isHomepage,
    })),
    routes: doc.routes.map((r) => r.canonicalPath),
    blockUsage: countBlockUsage(doc),
    packagedAssets: packagedAssets.assets.map((a) => ({
      outputPath: a.outputPath,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      sha256: a.sha256,
    })),
    externalResources: [...externalUrls],
    runtimeModules: [...doc.requiredRuntimeModules],
    backendDependencies: doc.backendDependentBlocks.map((b) => ({
      blockType: b.blockType,
      requirement: b.requirement,
      pageId: b.pageId,
    })),
    warnings: warnings.filter((w) => w.severity !== 'info'),
    files: fileList,
  };
}
