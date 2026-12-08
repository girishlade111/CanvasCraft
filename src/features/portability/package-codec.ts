import JSZip from 'jszip';
import type {
  MediaAsset,
  ProjectMetadataRecord,
  SiteProject,
  SiteVersion,
} from '@/lib/editor-types';
import { starterProject, uid } from '@/lib/editor-data';
import { normalizeProject } from '@/lib/project-schema';
import { sanitizeFileName } from '@/lib/sanitize';
import { storage } from '@/lib/storage/idb';
import { buildProjectMetadata } from '@/features/projects/metadata';
import { sanitizeProjectForDuplication } from '@/features/projects/lifecycle';
import { generateProjectSchematicThumbnail } from '@/features/projects/thumbnail';
import { collectProjectRequiredAssetIds } from '@/features/templates/custom-templates';
import {
  computeSha256Hex,
  sanitizeUploadedSvgText,
  SUPPORTED_UPLOAD_MIME_TYPES,
  verifyMagicSignature,
} from '@/features/assets/upload-pipeline';
import { createProjectVersionSnapshot } from '@/features/versions/version-manager';

export const PORTABLE_PACKAGE_FORMAT_VERSION = 1;
export const MAX_PACKAGE_COMPRESSED_BYTES = 50 * 1024 * 1024;
export const MAX_PACKAGE_EXTRACTED_BYTES = 100 * 1024 * 1024;
export const MAX_PACKAGE_ENTRY_BYTES = 25 * 1024 * 1024;
export const MAX_PACKAGE_ENTRY_COUNT = 500;

export type PortablePackageMode = 'design' | 'backup' | 'template';

export interface PortablePackageAssetEntry {
  assetId: string;
  archivePath: string;
  name: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  checksum: string;
}

export interface PortablePackageManifest {
  kind: 'canvascraft-portable-package';
  formatVersion: 1;
  mode: PortablePackageMode;
  schemaVersion: 2;
  projectId: string;
  projectName: string;
  exportedAt: number;
  includedAssets: PortablePackageAssetEntry[];
  missingAssetIds: string[];
  externalUrls: string[];
  includedVersionIds: string[];
}

export interface PortableExportResult {
  ok: boolean;
  error?: string;
  blob?: Blob;
  manifest?: PortablePackageManifest;
  fileName?: string;
}

export interface PortableImportResult {
  ok: boolean;
  error?: string;
  project?: SiteProject;
  meta?: ProjectMetadataRecord;
  importedAssetsCount: number;
  importedVersionsCount: number;
  warnings: string[];
}

function collectExternalUrlsInProject(project: SiteProject): string[] {
  const urls = new Set<string>();
  const walk = (val: unknown) => {
    if (typeof val === 'string') {
      if (/^https?:\/\//i.test(val)) urls.add(val);
    } else if (Array.isArray(val)) {
      for (const item of val) walk(item);
    } else if (val && typeof val === 'object') {
      for (const v of Object.values(val)) walk(v);
    }
  };
  walk(project.pages);
  walk(project.cmsItems);
  walk(project.products);
  return Array.from(urls).slice(0, 200);
}

function sanitizeJsonForPrototypePollution(rawText: string): unknown {
  return JSON.parse(rawText, (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return undefined;
    }
    return value;
  });
}

function isSafeArchiveEntryPath(entryPath: string): boolean {
  if (!entryPath || entryPath.includes('\0') || entryPath.includes('\\')) return false;
  if (entryPath.startsWith('/') || /^[A-Za-z]:/.test(entryPath)) return false;
  const parts = entryPath.split('/');
  if (parts.some((p) => p === '..' || p === '.')) return false;
  if (/\.(exe|bat|cmd|sh|ps1|dll|so|dylib|zip|tar|gz|html|htm|js|mjs|cjs)$/i.test(entryPath)) {
    return false;
  }
  const allowedTop =
    entryPath === 'manifest.json' ||
    entryPath === 'project.json' ||
    entryPath === 'checksums.json' ||
    entryPath.startsWith('assets/') ||
    entryPath.startsWith('optional-versions/') ||
    entryPath.startsWith('templates/');
  return allowedTop;
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  const match = /^data:([^;,]+)(;base64)?,(.*)$/i.exec(dataUrl);
  if (!match) return null;
  const mime = match[1] || 'application/octet-stream';
  const isBase64 = Boolean(match[2]);
  const payload = match[3] || '';
  try {
    if (isBase64) {
      const bin = atob(payload);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: mime });
    }
    return new Blob([decodeURIComponent(payload)], { type: mime });
  } catch {
    return null;
  }
}

export async function exportPortableProjectPackage(
  project: SiteProject,
  opts?: { mode?: PortablePackageMode; includeVersionIds?: string[] }
): Promise<PortableExportResult> {
  const mode = opts?.mode ?? 'design';
  const sanitizedProject: SiteProject = {
    ...structuredClone(project),
    publishedAt: undefined,
    publishedSnapshot: undefined,
    customDomain: { domain: '', status: 'unverified', sslStatus: 'pending' },
    team: [],
    payments: {
      ...project.payments,
      razorpay: { enabled: false, keyId: '', mode: 'test' },
      stripe: { enabled: false, publishableKey: '', mode: 'test' },
      paypal: { enabled: false, clientId: '', mode: 'sandbox' },
    },
  };

  const zip = new JSZip();
  const projectJson = JSON.stringify(sanitizedProject, null, 2);
  zip.file('project.json', projectJson);

  const checksums: Record<string, string> = {};
  checksums['project.json'] = await computeSha256Hex(new Blob([projectJson], { type: 'application/json' }));

  const requiredAssetIds = collectProjectRequiredAssetIds(sanitizedProject);
  const allMedia = await storage.listMedia();
  const mediaMap = new Map(allMedia.map((m) => [m.id, m]));
  const includedAssets: PortablePackageAssetEntry[] = [];
  const missingAssetIds: string[] = [];

  for (const assetId of requiredAssetIds) {
    const asset = mediaMap.get(assetId);
    if (!asset) {
      missingAssetIds.push(assetId);
      continue;
    }
    let blob: Blob | null = null;
    if (asset.blobRef) {
      const rec = await storage.getAssetBlob(asset.blobRef);
      if (rec?.blob) blob = rec.blob;
    }
    if (!blob && asset.dataUrl) {
      blob = dataUrlToBlob(asset.dataUrl);
    }
    if (!blob) {
      missingAssetIds.push(assetId);
      continue;
    }
    const safeName = sanitizeFileName(asset.name || `${assetId}.bin`);
    const archivePath = `assets/${assetId}-${safeName}`;
    const bytes = await blob.arrayBuffer();
    zip.file(archivePath, bytes);
    const sha = await computeSha256Hex(blob);
    checksums[archivePath] = sha;
    includedAssets.push({
      assetId: asset.id,
      archivePath,
      name: safeName,
      mimeType: asset.mimeType,
      width: asset.width,
      height: asset.height,
      sizeBytes: blob.size,
      checksum: sha,
    });
  }

  const includedVersionIds: string[] = [];
  if (mode === 'backup') {
    const allVersions = await storage.listVersions(project.id);
    const selected = opts?.includeVersionIds?.length
      ? allVersions.filter((v) => opts.includeVersionIds!.includes(v.id))
      : allVersions;
    for (const ver of selected) {
      const vPath = `optional-versions/${ver.id}.json`;
      const vJson = JSON.stringify(ver, null, 2);
      zip.file(vPath, vJson);
      checksums[vPath] = await computeSha256Hex(new Blob([vJson], { type: 'application/json' }));
      includedVersionIds.push(ver.id);
    }
  }

  const manifest: PortablePackageManifest = {
    kind: 'canvascraft-portable-package',
    formatVersion: PORTABLE_PACKAGE_FORMAT_VERSION,
    mode,
    schemaVersion: 2,
    projectId: sanitizedProject.id,
    projectName: sanitizedProject.name,
    exportedAt: Date.now(),
    includedAssets,
    missingAssetIds,
    externalUrls: collectExternalUrlsInProject(sanitizedProject),
    includedVersionIds,
  };

  const manifestJson = JSON.stringify(manifest, null, 2);
  zip.file('manifest.json', manifestJson);
  checksums['manifest.json'] = await computeSha256Hex(new Blob([manifestJson], { type: 'application/json' }));
  zip.file('checksums.json', JSON.stringify(checksums, null, 2));

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  if (blob.size > MAX_PACKAGE_COMPRESSED_BYTES) {
    return {
      ok: false,
      error: `Exported package (${Math.round(blob.size / (1024 * 1024))} MB) exceeds the 50 MB limit.`,
    };
  }

  const fileName = `${sanitizeFileName(sanitizedProject.subdomain || sanitizedProject.name || 'site')}.canvascraft.zip`;
  return { ok: true, blob, manifest, fileName };
}

export async function importPortableProjectPackage(
  input: ArrayBuffer | Uint8Array | Blob,
  opts?: {
    targetMode?: 'new_project' | 'overwrite_existing';
    overwriteProjectId?: string;
    folderId?: string | null;
  }
): Promise<PortableImportResult> {
  const rawBuffer = input instanceof Blob ? await input.arrayBuffer() : input instanceof Uint8Array ? input : input;
  const compressedBytes = rawBuffer.byteLength;
  if (compressedBytes <= 0 || compressedBytes > MAX_PACKAGE_COMPRESSED_BYTES) {
    return {
      ok: false,
      error: 'Package file is empty or exceeds the 50 MB compressed limit.',
      importedAssetsCount: 0,
      importedVersionsCount: 0,
      warnings: [],
    };
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(rawBuffer);
  } catch {
    return {
      ok: false,
      error: 'File is not a valid ZIP archive.',
      importedAssetsCount: 0,
      importedVersionsCount: 0,
      warnings: [],
    };
  }

  const entries = Object.values(zip.files).filter((f) => !f.dir);
  if (entries.length === 0 || entries.length > MAX_PACKAGE_ENTRY_COUNT) {
    return {
      ok: false,
      error: `Archive entry count (${entries.length}) is invalid or exceeds ${MAX_PACKAGE_ENTRY_COUNT} files.`,
      importedAssetsCount: 0,
      importedVersionsCount: 0,
      warnings: [],
    };
  }

  for (const entry of entries) {
    if (!isSafeArchiveEntryPath(entry.name)) {
      return {
        ok: false,
        error: `Rejected unsafe archive entry path: "${entry.name}".`,
        importedAssetsCount: 0,
        importedVersionsCount: 0,
        warnings: [],
      };
    }
  }

  const manifestEntry = zip.file('manifest.json');
  const projectEntry = zip.file('project.json');
  if (!manifestEntry || !projectEntry) {
    return {
      ok: false,
      error: 'Package is missing required manifest.json or project.json.',
      importedAssetsCount: 0,
      importedVersionsCount: 0,
      warnings: [],
    };
  }

  // Stream-bounded decompression across entries to abort ZIP bombs before full buffer allocation
  let totalExtractedBytes = 0;
  const extractedBytesByPath = new Map<string, Uint8Array>();
  for (const entry of entries) {
    let bytes: Uint8Array;
    try {
      bytes = await new Promise<Uint8Array>((resolve, reject) => {
        const chunks: Uint8Array[] = [];
        let entryLen = 0;
        let settled = false;
        type StreamHelper = {
          on(event: 'data', cb: (chunk: Uint8Array) => void): StreamHelper;
          on(event: 'error', cb: (err: unknown) => void): StreamHelper;
          on(event: 'end', cb: () => void): StreamHelper;
          pause(): void;
          resume(): void;
        };
        const streamable = entry as unknown as { internalStream?: (type: 'uint8array') => StreamHelper };
        if (typeof streamable.internalStream !== 'function') {
          entry.async('uint8array').then((buf) => {
            if (buf.byteLength > MAX_PACKAGE_ENTRY_BYTES) reject(new Error(`ENTRY_LIMIT:${entry.name}`));
            else if (totalExtractedBytes + buf.byteLength > MAX_PACKAGE_EXTRACTED_BYTES) reject(new Error('TOTAL_LIMIT'));
            else resolve(buf);
          }, reject);
          return;
        }
        const stream = streamable.internalStream('uint8array');
        stream
          .on('data', (chunk: Uint8Array) => {
            if (settled) return;
            entryLen += chunk.byteLength;
            if (entryLen > MAX_PACKAGE_ENTRY_BYTES) {
              settled = true;
              stream.pause();
              reject(new Error(`ENTRY_LIMIT:${entry.name}`));
              return;
            }
            if (totalExtractedBytes + entryLen > MAX_PACKAGE_EXTRACTED_BYTES) {
              settled = true;
              stream.pause();
              reject(new Error('TOTAL_LIMIT'));
              return;
            }
            chunks.push(chunk);
          })
          .on('error', (err: unknown) => {
            if (settled) return;
            settled = true;
            reject(err);
          })
          .on('end', () => {
            if (settled) return;
            settled = true;
            const merged = new Uint8Array(entryLen);
            let offset = 0;
            for (const c of chunks) {
              merged.set(c, offset);
              offset += c.byteLength;
            }
            resolve(merged);
          })
          .resume();
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('ENTRY_LIMIT:')) {
        return {
          ok: false,
          error: `Entry "${entry.name}" exceeds the 25 MB decompressed limit.`,
          importedAssetsCount: 0,
          importedVersionsCount: 0,
          warnings: [],
        };
      }
      if (msg === 'TOTAL_LIMIT') {
        return {
          ok: false,
          error: 'Total extracted package size exceeds the 100 MB safety limit.',
          importedAssetsCount: 0,
          importedVersionsCount: 0,
          warnings: [],
        };
      }
      return {
        ok: false,
        error: `Failed to read archive entry "${entry.name}".`,
        importedAssetsCount: 0,
        importedVersionsCount: 0,
        warnings: [],
      };
    }
    totalExtractedBytes += bytes.byteLength;
    extractedBytesByPath.set(entry.name, bytes);
  }

  const decoder = new TextDecoder();
  let manifest: PortablePackageManifest;
  try {
    manifest = sanitizeJsonForPrototypePollution(decoder.decode(extractedBytesByPath.get('manifest.json')!)) as PortablePackageManifest;
  } catch {
    return {
      ok: false,
      error: 'manifest.json contains invalid JSON.',
      importedAssetsCount: 0,
      importedVersionsCount: 0,
      warnings: [],
    };
  }

  if (manifest.kind !== 'canvascraft-portable-package' || manifest.formatVersion !== PORTABLE_PACKAGE_FORMAT_VERSION) {
    return {
      ok: false,
      error: `Unsupported package format or version (${String(manifest.formatVersion)}).`,
      importedAssetsCount: 0,
      importedVersionsCount: 0,
      warnings: [],
    };
  }

  // Verify checksums if present
  const checksumEntry = extractedBytesByPath.get('checksums.json');
  if (checksumEntry) {
    let checksumMap: Record<string, string>;
    try {
      checksumMap = sanitizeJsonForPrototypePollution(decoder.decode(checksumEntry)) as Record<string, string>;
    } catch {
      return {
        ok: false,
        error: 'checksums.json is malformed.',
        importedAssetsCount: 0,
        importedVersionsCount: 0,
        warnings: [],
      };
    }
    for (const [path, expectedHash] of Object.entries(checksumMap)) {
      const data = extractedBytesByPath.get(path);
      if (!data) {
        return {
          ok: false,
          error: `Checksum entry "${path}" is missing from archive.`,
          importedAssetsCount: 0,
          importedVersionsCount: 0,
          warnings: [],
        };
      }
      const actualHash = await computeSha256Hex(new Blob([data]));
      if (actualHash !== expectedHash) {
        return {
          ok: false,
          error: `Integrity check failed for "${path}": checksum mismatch.`,
          importedAssetsCount: 0,
          importedVersionsCount: 0,
          warnings: [],
        };
      }
    }
  }

  let parsedProject: unknown;
  try {
    parsedProject = sanitizeJsonForPrototypePollution(decoder.decode(extractedBytesByPath.get('project.json')!));
  } catch {
    return {
      ok: false,
      error: 'project.json contains invalid JSON.',
      importedAssetsCount: 0,
      importedVersionsCount: 0,
      warnings: [],
    };
  }

  const norm = normalizeProject(parsedProject, starterProject(manifest.projectName || 'Imported Site'));
  if (norm.fatal) {
    return {
      ok: false,
      error: `Project validation failed: ${norm.issues[0]?.message || 'invalid project schema'}.`,
      importedAssetsCount: 0,
      importedVersionsCount: 0,
      warnings: [],
    };
  }

  const warnings: string[] = [];
  if (manifest.missingAssetIds?.length) {
    warnings.push(`${manifest.missingAssetIds.length} asset reference(s) were missing when exported.`);
  }

  // Validate embedded assets BEFORE writing anything to storage
  const stagedAssets: Array<{ asset: MediaAsset; blob: Blob }> = [];
  const existingMedia = await storage.listMedia();
  const existingMediaIds = new Set(existingMedia.map((m) => m.id));

  for (const assetMeta of manifest.includedAssets || []) {
    if (!isSafeArchiveEntryPath(assetMeta.archivePath)) {
      return {
        ok: false,
        error: `Invalid asset archive path: "${assetMeta.archivePath}".`,
        importedAssetsCount: 0,
        importedVersionsCount: 0,
        warnings: [],
      };
    }
    const rawBytes = extractedBytesByPath.get(assetMeta.archivePath);
    if (!rawBytes) {
      return {
        ok: false,
        error: `Referenced asset "${assetMeta.archivePath}" is missing from archive.`,
        importedAssetsCount: 0,
        importedVersionsCount: 0,
        warnings: [],
      };
    }
    const spec = SUPPORTED_UPLOAD_MIME_TYPES[assetMeta.mimeType];
    if (!spec) {
      return {
        ok: false,
        error: `Unsupported asset MIME type in package: "${assetMeta.mimeType}".`,
        importedAssetsCount: 0,
        importedVersionsCount: 0,
        warnings: [],
      };
    }

    let assetBlob = new Blob([rawBytes], { type: assetMeta.mimeType });
    if (spec.kind === 'svg') {
      const svgCheck = sanitizeUploadedSvgText(decoder.decode(rawBytes));
      if (!svgCheck.ok) {
        return {
          ok: false,
          error: `Rejected unsafe SVG in package (${assetMeta.name}): ${svgCheck.error}`,
          importedAssetsCount: 0,
          importedVersionsCount: 0,
          warnings: [],
        };
      }
      assetBlob = new Blob([svgCheck.cleanSvg], { type: 'image/svg+xml' });
    } else {
      const sigOk = await verifyMagicSignature(assetBlob, assetMeta.mimeType);
      if (!sigOk) {
        return {
          ok: false,
          error: `Asset "${assetMeta.name}" failed signature verification.`,
          importedAssetsCount: 0,
          importedVersionsCount: 0,
          warnings: [],
        };
      }
    }

    const blobId = uid('blob');
    const now = Date.now();
    // Preserve asset ID if not colliding; otherwise reuse existing if checksum matches
    if (existingMediaIds.has(assetMeta.assetId)) {
      const existing = existingMedia.find((m) => m.id === assetMeta.assetId);
      if (existing && existing.checksum === assetMeta.checksum) {
        continue;
      }
    }

    const dataUrl =
      spec.kind === 'svg'
        ? `data:image/svg+xml;utf8,${encodeURIComponent(await assetBlob.text())}`
        : '';

    stagedAssets.push({
      blob: assetBlob,
      asset: {
        id: assetMeta.assetId,
        name: sanitizeFileName(assetMeta.name),
        folder: 'Imported Package',
        folderId: null,
        mimeType: assetMeta.mimeType,
        assetKind: spec.kind,
        width: assetMeta.width || 0,
        height: assetMeta.height || 0,
        sizeBytes: assetBlob.size,
        dataUrl,
        blobRef: blobId,
        checksum: assetMeta.checksum,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  let targetProject: SiteProject;
  if (opts?.targetMode === 'overwrite_existing' && opts.overwriteProjectId) {
    const existingSite = await storage.getSite(opts.overwriteProjectId);
    if (existingSite) {
      const snapRes = await createProjectVersionSnapshot(existingSite, {
        label: 'Auto-backup before package import',
        snapshotType: 'auto_pre_import',
      });
      if (!snapRes.ok) {
        return {
          ok: false,
          error: 'Could not create safety snapshot before overwriting existing project; import aborted.',
          importedAssetsCount: 0,
          importedVersionsCount: 0,
          warnings: [],
        };
      }
    }
    targetProject = {
      ...norm.project,
      id: opts.overwriteProjectId,
      updatedAt: Date.now(),
    };
  } else {
    targetProject = sanitizeProjectForDuplication(norm.project, norm.project.name);
  }

  for (const item of stagedAssets) {
    if (item.asset.blobRef) {
      await storage.saveAssetBlob({
        id: item.asset.blobRef,
        mimeType: item.asset.mimeType,
        sizeBytes: item.asset.sizeBytes,
        checksum: item.asset.checksum || '',
        blob: item.blob,
        createdAt: item.asset.createdAt,
      });
    }
    await storage.saveMedia(item.asset);
  }

  let importedVersionsCount = 0;
  for (const entry of entries) {
    if (!entry.name.startsWith('optional-versions/') || !entry.name.endsWith('.json')) continue;
    try {
      const verObj = sanitizeJsonForPrototypePollution(decoder.decode(extractedBytesByPath.get(entry.name)!)) as SiteVersion;
      if (verObj && typeof verObj.projectSnapshot === 'string' && typeof verObj.label === 'string') {
        await storage.saveVersion({
          ...verObj,
          id: uid('ver'),
          siteId: targetProject.id,
        });
        importedVersionsCount += 1;
      }
    } catch {
      warnings.push(`Skipped malformed optional version ${entry.name}`);
    }
  }

  const now = Date.now();
  const prevMeta = opts?.targetMode === 'overwrite_existing' ? await storage.getProjectMeta(targetProject.id) : null;
  const meta = buildProjectMetadata(targetProject, {
    ...(prevMeta || {}),
    folderId: opts?.folderId !== undefined ? opts.folderId : (prevMeta?.folderId ?? null),
    updatedAt: now,
    lastOpenedAt: now,
    thumbnail: generateProjectSchematicThumbnail(targetProject),
  });

  const saveRes = await storage.saveSiteWithMeta(targetProject, meta);
  if (!saveRes.ok) {
    return {
      ok: false,
      error: saveRes.error || 'Could not persist imported project.',
      importedAssetsCount: 0,
      importedVersionsCount: 0,
      warnings,
    };
  }

  return {
    ok: true,
    project: targetProject,
    meta,
    importedAssetsCount: stagedAssets.length,
    importedVersionsCount,
    warnings,
  };
}
