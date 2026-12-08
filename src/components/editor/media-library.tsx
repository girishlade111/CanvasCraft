"use client";

import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Copy,
  Edit3,
  FileText,
  FlipHorizontal,
  Folder,
  FolderPlus,
  LayoutGrid,
  List,
  Music,
  RefreshCw,
  RotateCw,
  Search,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';
import { storage } from '@/lib/storage/idb';
import { uid } from '@/lib/editor-data';
import { useToast } from '@/hooks/use-toast';
import type {
  AssetFolder,
  AssetKind,
  CustomSiteTemplate,
  MediaAsset,
  ProjectMetadataRecord,
  RecoveryRecord,
  SiteProject,
  SiteVersion,
} from '@/lib/editor-types';
import { Button } from '@/components/ui/button';
import {
  createAssetFolder,
  deleteAssetFolderSafely,
  getAssetFolderBreadcrumbs,
  moveAssetsToFolder,
} from '@/features/assets/asset-folders';
import {
  acquireBlobObjectUrl,
  blobToDataUrl,
  makeAssetUri,
  releaseBlobObjectUrl,
} from '@/features/assets/asset-resolver';
import {
  commitPreparedAssetUpload,
  MAX_BATCH_FILES,
  MAX_BATCH_TOTAL_BYTES,
  prepareValidatedAssetFile,
  UPLOAD_CONCURRENCY,
  type PreparedAssetUpload,
} from '@/features/assets/upload-pipeline';
import {
  replaceAssetReferencesInProject,
  scanAssetUsage,
  type AssetUsageReport,
} from '@/features/assets/usage-tracker';
import {
  buildResponsiveSrcsetFromVariants,
  canvasToBlobAsync,
  generateResponsiveVariantsForAsset,
  optimizeMediaAsset,
  RESPONSIVE_VARIANT_WIDTHS,
  type ImageOptimizationResult,
} from '@/features/assets/image-processor';
import { registerCustomFontAssetInBrowser } from '@/features/assets/font-manager';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function AssetThumbnail({ asset }: { asset: MediaAsset }) {
  const [blobUrl, setBlobUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    let key: string | null = null;
    if (!asset.dataUrl && asset.blobRef && (asset.assetKind === 'image' || asset.assetKind === 'svg' || !asset.assetKind)) {
      key = asset.blobRef;
      void storage.getAssetBlob(asset.blobRef).then((rec) => {
        if (!active || !rec?.blob || !key) return;
        setBlobUrl(acquireBlobObjectUrl(key, rec.blob));
      });
    }
    return () => {
      active = false;
      if (key) releaseBlobObjectUrl(key);
    };
  }, [asset.assetKind, asset.blobRef, asset.dataUrl]);

  const src = asset.dataUrl || blobUrl;
  const kind = asset.assetKind || 'image';

  if ((kind === 'image' || kind === 'svg') && src) {
    return (
      <img
        src={src}
        alt={asset.altText || asset.name}
        loading="lazy"
        className="aspect-[4/3] w-full object-cover"
      />
    );
  }
  if (kind === 'font') {
    return (
      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center bg-raised p-2 text-center">
        <Type className="h-6 w-6 text-brand" />
        <span className="mt-1 text-[13px] font-medium" style={{ fontFamily: asset.fontFamily }}>
          Aa Bb Cc
        </span>
      </div>
    );
  }
  if (kind === 'audio') {
    return (
      <div className="flex aspect-[4/3] w-full items-center justify-center bg-raised">
        <Music className="h-7 w-7 text-brand" />
      </div>
    );
  }
  if (kind === 'video') {
    return (
      <div className="flex aspect-[4/3] w-full items-center justify-center bg-raised">
        <Video className="h-7 w-7 text-brand" />
      </div>
    );
  }
  return (
    <div className="flex aspect-[4/3] w-full items-center justify-center bg-raised">
      <FileText className="h-7 w-7 text-subtle" />
    </div>
  );
}

export function MediaLibraryModal() {
  const context = useContext(EditorContext);
  const { toast } = useToast();

  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [folders, setFolders] = useState<AssetFolder[]>([]);
  const [allSites, setAllSites] = useState<SiteProject[]>([]);
  const [allMetas, setAllMetas] = useState<ProjectMetadataRecord[]>([]);
  const [allVersions, setAllVersions] = useState<SiteVersion[]>([]);
  const [allTemplates, setAllTemplates] = useState<CustomSiteTemplate[]>([]);
  const [allRecoveryRecords, setAllRecoveryRecords] = useState<RecoveryRecord[]>([]);

  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | AssetKind>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'size'>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeAsset, setActiveAsset] = useState<MediaAsset | null>(null);

  // Upload & duplicate states
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const [duplicatePrompt, setDuplicatePrompt] = useState<{
    prepared: PreparedAssetUpload;
    existing: MediaAsset;
  } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Folder UI
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);

  // Safe Delete & Usage
  const [deleteDialog, setDeleteDialog] = useState<{ asset: MediaAsset; usage: AssetUsageReport } | null>(null);

  // Editor / Optimizer / Variants tabs inside detail modal
  const [subTool, setSubTool] = useState<'none' | 'edit' | 'optimize' | 'variants'>('none');
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturate, setSaturate] = useState(100);
  const [grayscale, setGrayscale] = useState(0);
  const [rotation, setRotation] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [cropAspect, setCropAspect] = useState<'original' | '16:9' | '4:3' | '1:1' | '3:2'>('original');
  const [resizeWidth, setResizeWidth] = useState<number>(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Optimization state
  const [optFormat, setOptFormat] = useState<'image/webp' | 'image/jpeg' | 'image/png' | 'image/avif'>('image/webp');
  const [optQuality, setOptQuality] = useState(82);
  const [optMaxWidth, setOptMaxWidth] = useState(1600);
  const [optResult, setOptResult] = useState<ImageOptimizationResult | null>(null);

  // Responsive variants state
  const [selectedVariantWidths, setSelectedVariantWidths] = useState<number[]>([320, 768, 1280]);

  const loadLibrary = useCallback(async () => {
    try {
      const [mediaList, folderList, sitesList, metasList, versionsList, templatesList, recoveryList] = await Promise.all([
        storage.listMedia(),
        storage.listAssetFolders(),
        storage.listSites(),
        storage.listProjectMeta(),
        storage.listAllVersions(),
        storage.listCustomTemplates(),
        storage.listRecoveryRecords(),
      ]);
      mediaList.sort((a, b) => b.createdAt - a.createdAt);
      setAssets(mediaList);
      setFolders(folderList);
      setAllSites(sitesList);
      setAllMetas(metasList);
      setAllVersions(versionsList);
      setAllTemplates(templatesList);
      setAllRecoveryRecords(recoveryList);

      for (const a of mediaList) {
        if (a.assetKind === 'font') {
          void registerCustomFontAssetInBrowser(a);
        }
      }
    } catch {
      setUploadError('Could not load saved media assets from IndexedDB.');
    }
  }, []);

  useEffect(() => {
    if (!context?.isMediaOpen) return;
    void loadLibrary();
  }, [context?.isMediaOpen, loadLibrary]);

  // Draw live edited image preview on canvas
  useEffect(() => {
    if (subTool !== 'edit' || !activeAsset || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    let revokeSrc: (() => void) | undefined;

    const draw = async () => {
      let imgSrc = activeAsset.dataUrl;
      if (!imgSrc && activeAsset.blobRef) {
        const rec = await storage.getAssetBlob(activeAsset.blobRef);
        if (rec?.blob) {
          imgSrc = URL.createObjectURL(rec.blob);
          revokeSrc = () => URL.revokeObjectURL(imgSrc);
        }
      }
      if (!imgSrc || cancelled) return;

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled) return;
        const origW = img.naturalWidth || img.width;
        const origH = img.naturalHeight || img.height;
        if (!origW || !origH) return;

        let cropW = origW;
        let cropH = origH;
        if (cropAspect === '16:9') cropH = Math.min(origH, Math.round((origW * 9) / 16));
        else if (cropAspect === '4:3') cropH = Math.min(origH, Math.round((origW * 3) / 4));
        else if (cropAspect === '3:2') cropH = Math.min(origH, Math.round((origW * 2) / 3));
        else if (cropAspect === '1:1') cropH = Math.min(origW, origH);
        if (cropAspect === '1:1') cropW = cropH;

        const outW = resizeWidth > 0 && resizeWidth < cropW ? resizeWidth : cropW;
        const outH = Math.max(1, Math.round((cropH * outW) / cropW));

        const swap = rotation % 180 !== 0;
        canvas.width = swap ? outH : outW;
        canvas.height = swap ? outW : outH;

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturate}%) grayscale(${grayscale}%)`;
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.scale(flipX ? -1 : 1, 1);

        const srcX = Math.max(0, (origW - cropW) / 2);
        const srcY = Math.max(0, (origH - cropH) / 2);
        ctx.drawImage(img, srcX, srcY, cropW, cropH, -outW / 2, -outH / 2, outW, outH);
        ctx.restore();
      };
      img.onerror = () => {
        if (!cancelled) setUploadError(`Could not decode "${activeAsset.name}" for editing.`);
      };
      img.src = imgSrc;
    };
    void draw();

    return () => {
      cancelled = true;
      revokeSrc?.();
    };
  }, [activeAsset, brightness, contrast, cropAspect, flipX, grayscale, resizeWidth, rotation, saturate, subTool]);

  const activeUsage = useMemo(() => {
    if (!activeAsset || !context) return null;
    const sitesToScan = allSites.some((s) => s.id === context.project.id)
      ? allSites.map((s) => (s.id === context.project.id ? context.project : s))
      : [context.project, ...allSites];
    return scanAssetUsage(activeAsset, {
      projects: sitesToScan,
      metas: allMetas,
      versions: allVersions,
      customTemplates: allTemplates,
      recoveryRecords: allRecoveryRecords,
    });
  }, [activeAsset, allMetas, allRecoveryRecords, allSites, allTemplates, allVersions, context]);

  const breadcrumbs = useMemo(
    () => getAssetFolderBreadcrumbs(folders, currentFolderId),
    [currentFolderId, folders]
  );

  const childFolders = useMemo(
    () => folders.filter((f) => f.parentId === currentFolderId).sort((a, b) => a.name.localeCompare(b.name)),
    [currentFolderId, folders]
  );

  const visibleAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = assets.filter((a) => {
      if (currentFolderId !== null && (a.folderId ?? null) !== currentFolderId) return false;
      const kind = a.assetKind || 'image';
      if (typeFilter !== 'all' && kind !== typeFilter) return false;
      if (q) {
        const hay = `${a.name} ${a.altText || ''} ${a.caption || ''} ${(a.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'size') return (b.sizeBytes || 0) - (a.sizeBytes || 0);
      return b.createdAt - a.createdAt;
    });
  }, [assets, currentFolderId, search, sortBy, typeFilter]);

  if (!context || !context.isMediaOpen) return null;

  const handleUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);

    const files = Array.from(fileList);
    if (files.length > MAX_BATCH_FILES) {
      setUploadError(`Batch limit is ${MAX_BATCH_FILES} files at once.`);
      return;
    }
    const totalBytes = files.reduce((s, f) => s + f.size, 0);
    if (totalBytes > MAX_BATCH_TOTAL_BYTES) {
      setUploadError('Total batch size exceeds 50 MB.');
      return;
    }

    const ctrl = new AbortController();
    uploadAbortRef.current = ctrl;
    setUploadProgress({ done: 0, total: files.length });

    const currentFolder = currentFolderId ? folders.find((f) => f.id === currentFolderId) : null;
    const queue = [...files];
    let done = 0;

    const worker = async () => {
      while (queue.length > 0 && !ctrl.signal.aborted) {
        const file = queue.shift();
        if (!file) break;
        const prep = await prepareValidatedAssetFile(file, assets);
        if (!prep.ok || !prep.prepared) {
          setUploadError(prep.error || `Failed to process "${file.name}".`);
        } else if (prep.prepared.duplicateOf) {
          setDuplicatePrompt({ prepared: prep.prepared, existing: prep.prepared.duplicateOf });
        } else {
          const commit = await commitPreparedAssetUpload(prep.prepared, {
            folderId: currentFolderId,
            folderName: currentFolder?.name || 'Uploads',
          });
          if (!commit.ok || !commit.asset) {
            setUploadError(commit.error || `Could not store "${file.name}".`);
          } else {
            if (commit.asset.assetKind === 'font') {
              void registerCustomFontAssetInBrowser(commit.asset);
            }
            setAssets((prev) => [commit.asset!, ...prev]);
          }
        }
        done += 1;
        setUploadProgress({ done, total: files.length });
      }
    };

    await Promise.all(Array.from({ length: Math.min(UPLOAD_CONCURRENCY, files.length) }, () => worker()));
    setUploadProgress(null);
    uploadAbortRef.current = null;
  };

  const resolveAssetSelectUrl = async (asset: MediaAsset): Promise<string> => {
    if (asset.dataUrl) return asset.dataUrl;
    return makeAssetUri(asset.id);
  };

  const saveEditedImage = async () => {
    if (!activeAsset || !canvasRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas.width || !canvas.height) {
      setUploadError('Edited canvas has invalid dimensions.');
      return;
    }
    const blob = await canvasToBlobAsync(canvas, 'image/webp', 0.88);
    if (!blob) {
      setUploadError('Could not encode edited image.');
      return;
    }
    const dataUrl = blob.size <= 1_500_000 ? await blobToDataUrl(blob) : '';
    const blobId = uid('blob');
    const blobRes = await storage.saveAssetBlob({
      id: blobId,
      mimeType: blob.type || 'image/webp',
      sizeBytes: blob.size,
      checksum: '',
      blob,
      createdAt: Date.now(),
    });
    const now = Date.now();
    const updated: MediaAsset = {
      ...activeAsset,
      id: uid('med'),
      name: `edited-${activeAsset.name.replace(/\.[^.]+$/, '')}.webp`,
      mimeType: blob.type || 'image/webp',
      assetKind: 'image',
      width: canvas.width,
      height: canvas.height,
      sizeBytes: blob.size,
      dataUrl: dataUrl || (await blobToDataUrl(blob)),
      blobRef: blobRes.ok ? blobId : undefined,
      parentAssetId: activeAsset.id,
      isDerivative: true,
      createdAt: now,
      updatedAt: now,
    };
    const saveResult = await storage.saveMedia(updated);
    if (!saveResult.ok) {
      setUploadError(saveResult.error || 'Could not save edited image.');
      return;
    }
    setAssets((prev) => [updated, ...prev]);
    setActiveAsset(updated);
    setSubTool('none');
    toast({ title: 'Edited derivative saved', description: `${updated.width}x${updated.height} (${formatBytes(updated.sizeBytes)})` });
  };

  const handleRunOptimization = async () => {
    if (!activeAsset) return;
    const res = await optimizeMediaAsset(activeAsset, {
      format: optFormat,
      quality: optQuality / 100,
      maxWidth: optMaxWidth,
      maxHeight: optMaxWidth,
    });
    setOptResult(res);
    if (!res.ok) setUploadError(res.error || 'Optimization failed.');
  };

  const handleSaveOptimizedCopy = async () => {
    if (!activeAsset || !optResult?.ok || !optResult.blob) return;
    const ext = optResult.actualMimeType.split('/')[1] || 'webp';
    const blobId = uid('blob');
    const blobRes = await storage.saveAssetBlob({
      id: blobId,
      mimeType: optResult.actualMimeType,
      sizeBytes: optResult.outputBytes,
      checksum: '',
      blob: optResult.blob,
      createdAt: Date.now(),
    });
    const now = Date.now();
    const derived: MediaAsset = {
      ...activeAsset,
      id: uid('med'),
      name: `opt-${activeAsset.name.replace(/\.[^.]+$/, '')}.${ext}`,
      mimeType: optResult.actualMimeType,
      assetKind: 'image',
      width: optResult.width,
      height: optResult.height,
      sizeBytes: optResult.outputBytes,
      dataUrl: optResult.dataUrl || (await blobToDataUrl(optResult.blob)),
      blobRef: blobRes.ok ? blobId : undefined,
      parentAssetId: activeAsset.id,
      isDerivative: true,
      createdAt: now,
      updatedAt: now,
    };
    const res = await storage.saveMedia(derived);
    if (!res.ok) {
      setUploadError(res.error || 'Could not save optimized copy.');
      return;
    }
    setAssets((prev) => [derived, ...prev]);
    setActiveAsset(derived);
    setOptResult(null);
    setSubTool('none');
    toast({
      title: 'Optimized asset saved',
      description: `${formatBytes(optResult.originalBytes)} -> ${formatBytes(optResult.outputBytes)}`,
    });
  };

  const handleGenerateVariants = async () => {
    if (!activeAsset) return;
    const res = await generateResponsiveVariantsForAsset(activeAsset, selectedVariantWidths);
    if (!res.ok) {
      setUploadError(res.error || 'Variant generation failed.');
      return;
    }
    const updated: MediaAsset = {
      ...activeAsset,
      variants: res.variants,
      updatedAt: Date.now(),
    };
    await storage.saveMedia(updated);
    setAssets((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    setActiveAsset(updated);
    toast({
      title: 'Responsive variants generated',
      description: `${res.variants.length} variant(s) created${res.skippedUpscaleWidths.length ? ` (${res.skippedUpscaleWidths.join(', ')}px skipped to prevent upscaling)` : ''}.`,
    });
  };

  const handleRequestDeleteAsset = (asset: MediaAsset) => {
    const sitesToScan = allSites.some((s) => s.id === context.project.id)
      ? allSites.map((s) => (s.id === context.project.id ? context.project : s))
      : [context.project, ...allSites];
    const usage = scanAssetUsage(asset, {
      projects: sitesToScan,
      metas: allMetas,
      versions: allVersions,
      customTemplates: allTemplates,
      recoveryRecords: allRecoveryRecords,
    });
    setDeleteDialog({ asset, usage });
  };

  const confirmDeleteAsset = async () => {
    if (!deleteDialog) return;
    const { asset, usage } = deleteDialog;
    if (usage.hasUnknownRisk) {
      setUploadError('Asset deletion blocked because full dependency coverage could not be verified.');
      setDeleteDialog(null);
      return;
    }
    if (usage.references.some((r) => r.locationType === 'template' || r.locationType === 'recovery' || r.projectId !== context.project.id)) {
      setUploadError('Asset is still referenced by another project, custom template, or recovery record.');
      setDeleteDialog(null);
      return;
    }
    if (asset.blobRef) {
      await storage.deleteAssetBlob(asset.blobRef);
    }
    for (const variant of asset.variants || []) {
      if (variant.blobRef) {
        await storage.deleteAssetBlob(variant.blobRef);
      }
    }
    const res = await storage.deleteMedia(asset.id);
    if (!res.ok) {
      setUploadError(res.error || 'Could not delete asset.');
      return;
    }
    setAssets((prev) => prev.filter((a) => a.id !== asset.id));
    if (activeAsset?.id === asset.id) setActiveAsset(null);
    setDeleteDialog(null);
    toast({ title: 'Asset deleted', description: asset.name });
  };

  const handleReplaceInCurrentProject = async (oldAsset: MediaAsset, replacementFile: File) => {
    const prep = await prepareValidatedAssetFile(replacementFile, assets);
    if (!prep.ok || !prep.prepared) {
      setUploadError(prep.error || 'Replacement file failed validation.');
      return;
    }
    const committed = await commitPreparedAssetUpload(prep.prepared, {
      folderId: oldAsset.folderId ?? null,
      folderName: oldAsset.folder,
      altText: oldAsset.altText,
    });
    if (!committed.ok || !committed.asset) {
      setUploadError(committed.error || 'Could not store replacement asset.');
      return;
    }
    const newUrl = committed.asset.dataUrl || makeAssetUri(committed.asset.id);
    const { project: nextProj, replacedCount } = replaceAssetReferencesInProject(
      context.project,
      oldAsset,
      newUrl
    );
    context.updateProject(() => nextProj);
    setAssets((prev) => [committed.asset!, ...prev]);
    setActiveAsset(committed.asset);
    toast({
      title: 'Asset replaced in current project',
      description: `Updated ${replacedCount} reference(s) (undoable). Original preserved for historical snapshots.`,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4" role="dialog" aria-modal="true">
      <div className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-xl">
        {/* Header */}
        <div className="flex h-13 shrink-0 items-center justify-between border-b border-rule px-4">
          <div className="flex items-center gap-3">
            <strong className="text-[14px] text-ink">
              Media & Asset Library (IndexedDB)
            </strong>
            {uploadProgress && (
              <span className="inline-flex items-center gap-2 rounded-full bg-soft px-2.5 py-0.5 text-[11px] text-brand">
                Uploading {uploadProgress.done}/{uploadProgress.total}
                <button type="button" onClick={() => uploadAbortRef.current?.abort()} className="underline">
                  Cancel
                </button>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml,application/pdf,audio/*,video/mp4,video/webm,.woff2,.woff"
              multiple
              className="hidden"
              onChange={(e) => {
                void handleUpload(e.target.files);
                e.target.value = '';
              }}
            />
            <Button size="sm" variant="outline" onClick={() => setShowNewFolder((v) => !v)} className="h-8 gap-1 text-[12px]">
              <FolderPlus className="h-3.5 w-3.5" /> Folder
            </Button>
            <Button size="sm" onClick={() => fileRef.current?.click()} className="h-8 gap-1.5 bg-brand text-[12px] text-white">
              <Upload className="h-3.5 w-3.5" /> Upload Files
            </Button>
            <button
              type="button"
              onClick={context.closeMediaLibrary}
              aria-label="Close media library"
              className="flex h-8 w-8 items-center justify-center rounded-md text-subtle hover:bg-raised hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {uploadError && (
          <div role="alert" className="flex items-start justify-between gap-3 border-b border-rule bg-amber-50 px-4 py-2 text-[12px] text-amber-900">
            <span>{uploadError}</span>
            <button type="button" onClick={() => setUploadError(null)} className="shrink-0 font-medium underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Filter & Breadcrumb Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-raised/40 px-4 py-2">
          <div className="flex flex-wrap items-center gap-1 text-[11px]">
            <button
              type="button"
              onClick={() => setCurrentFolderId(null)}
              className={`rounded px-2 py-1 ${currentFolderId === null ? 'bg-ink font-medium text-white' : 'text-subtle hover:bg-raised'}`}
            >
              All Assets
            </button>
            {breadcrumbs.map((bc) => (
              <span key={bc.id} className="inline-flex items-center gap-1">
                <ChevronRight className="h-3 w-3 text-subtle" />
                <button
                  type="button"
                  onClick={() => setCurrentFolderId(bc.id)}
                  className={`rounded px-2 py-1 ${currentFolderId === bc.id ? 'bg-ink font-medium text-white' : 'text-subtle hover:bg-raised'}`}
                >
                  {bc.name}
                </button>
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'image', 'svg', 'document', 'audio', 'video', 'font'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setTypeFilter(k)}
                className={`h-7 rounded border px-2 text-[11px] capitalize ${
                  typeFilter === k ? 'border-brand bg-soft font-medium text-brand' : 'border-line bg-surface text-subtle'
                }`}
              >
                {k}
              </button>
            ))}
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-2 h-3 w-3 text-subtle" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search assets..."
                className="h-7 w-40 rounded border border-line bg-surface pl-6 pr-2 text-[11px]"
              />
            </div>
            <div className="flex rounded border border-line bg-surface p-0.5">
              {(['newest', 'name', 'size'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSortBy(s)}
                  className={`rounded px-1.5 py-0.5 text-[10px] capitalize ${sortBy === s ? 'bg-soft text-brand' : 'text-subtle'}`}
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="flex rounded border border-line bg-surface p-0.5">
              <button type="button" aria-label="Grid view" onClick={() => setViewMode('grid')} className={`rounded p-1 ${viewMode === 'grid' ? 'bg-soft text-brand' : 'text-subtle'}`}>
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button type="button" aria-label="List view" onClick={() => setViewMode('list')} className={`rounded p-1 ${viewMode === 'list' ? 'bg-soft text-brand' : 'text-subtle'}`}>
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {showNewFolder && (
          <div className="flex items-center gap-2 border-b border-rule bg-surface px-4 py-2">
            <input
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="New asset folder name..."
              className="h-7 w-64 rounded border border-line bg-raised px-2.5 text-[12px]"
            />
            <Button
              size="sm"
              onClick={async () => {
                const res = await createAssetFolder(newFolderName, currentFolderId, folders);
                if (!res.ok) setUploadError(res.error || 'Could not create folder.');
                else {
                  setNewFolderName('');
                  setShowNewFolder(false);
                  await loadLibrary();
                }
              }}
              className="h-7 bg-brand text-[11px] text-white"
            >
              Create
            </Button>
          </div>
        )}

        {/* Main Split Body */}
        <div className="grid min-h-0 flex-1 md:grid-cols-[1fr_320px]">
          {/* Left Grid / List */}
          <div className="overflow-auto p-4">
            {childFolders.length > 0 && (
              <div className="mb-4 flex flex-wrap gap-2">
                {childFolders.map((fld) => (
                  <div key={fld.id} className="inline-flex items-center gap-1 rounded-lg border border-line bg-raised px-2.5 py-1.5 text-[12px]">
                    <button type="button" onClick={() => setCurrentFolderId(fld.id)} className="inline-flex items-center gap-1.5 font-medium text-ink">
                      <Folder className="h-3.5 w-3.5 text-brand" /> {fld.name}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteAssetFolderSafely(fld.id, 'move-to-parent');
                        await loadLibrary();
                      }}
                      aria-label={`Delete folder ${fld.name}`}
                      className="ml-1 text-subtle hover:text-negative"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {selectedIds.size > 0 && folders.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-brand/30 bg-soft/60 px-3 py-1.5 text-[11px]">
                <span className="font-medium text-ink">{selectedIds.size} selected</span>
                <span className="text-subtle">Move to:</span>
                <button
                  type="button"
                  onClick={async () => {
                    await moveAssetsToFolder(Array.from(selectedIds), null, folders);
                    setSelectedIds(new Set());
                    await loadLibrary();
                  }}
                  className="rounded border border-line bg-surface px-2 py-0.5 text-[10px]"
                >
                  Root
                </button>
                {folders.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={async () => {
                      await moveAssetsToFolder(Array.from(selectedIds), f.id, folders);
                      setSelectedIds(new Set());
                      await loadLibrary();
                    }}
                    className="rounded border border-line bg-surface px-2 py-0.5 text-[10px]"
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            )}

            {visibleAssets.length === 0 ? (
              <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-line text-center">
                <p className="text-[13px] text-subtle">
                  No assets here. Upload PNG, JPEG, WebP, GIF, AVIF, sanitized SVG, PDF, audio/video, or WOFF2/WOFF fonts.
                </p>
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {visibleAssets.map((asset) => {
                  const isActive = activeAsset?.id === asset.id;
                  const isChecked = selectedIds.has(asset.id);
                  return (
                    <div
                      key={asset.id}
                      onClick={() => {
                        setActiveAsset(asset);
                        setResizeWidth(asset.width || 0);
                        setSubTool('none');
                        setOptResult(null);
                      }}
                      className={`group cursor-pointer overflow-hidden rounded-lg border bg-raised transition-colors ${
                        isActive ? 'border-brand ring-1 ring-brand' : 'border-line hover:border-control'
                      }`}
                    >
                      <div className="relative">
                        <AssetThumbnail asset={asset} />
                        <input
                          type="checkbox"
                          checked={isChecked}
                          aria-label={`Select ${asset.name}`}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() =>
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(asset.id)) next.delete(asset.id);
                              else next.add(asset.id);
                              return next;
                            })
                          }
                          className="absolute left-2 top-2 h-3.5 w-3.5 accent-brand"
                        />
                      </div>
                      <div className="p-2">
                        <div className="truncate text-[11px] font-medium text-ink">{asset.name}</div>
                        <div className="flex items-center justify-between text-[10px] text-subtle">
                          <span>{asset.width ? `${asset.width}x${asset.height}` : asset.assetKind || 'file'}</span>
                          <span>{formatBytes(asset.sizeBytes)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="divide-y divide-rule rounded-xl border border-line">
                {visibleAssets.map((asset) => (
                  <div
                    key={asset.id}
                    onClick={() => {
                      setActiveAsset(asset);
                      setSubTool('none');
                    }}
                    className={`flex cursor-pointer items-center justify-between px-3 py-2 text-[12px] ${
                      activeAsset?.id === asset.id ? 'bg-soft' : 'hover:bg-raised'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-ink">{asset.name}</div>
                      <div className="text-[10px] text-subtle">
                        {asset.mimeType} | {asset.width ? `${asset.width}x${asset.height}` : 'n/a'} | {formatBytes(asset.sizeBytes)}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async (e) => {
                        e.stopPropagation();
                        context.selectMediaUrl(await resolveAssetSelectUrl(asset));
                      }}
                      className="h-7 text-[11px]"
                    >
                      Select
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right Inspector / Sub-Tool Drawer */}
          <aside className="flex flex-col overflow-auto border-t border-rule bg-raised/30 p-4 md:border-l md:border-t-0">
            {!activeAsset ? (
              <div className="flex flex-1 items-center justify-center text-center text-[12px] text-subtle">
                Select an asset to view metadata, usage tracking, optimization, responsive variants, or image editing tools.
              </div>
            ) : subTool === 'edit' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <strong className="text-[12px] text-ink">Image Editor</strong>
                  <button type="button" onClick={() => setSubTool('none')} className="text-[11px] text-subtle underline">
                    Back
                  </button>
                </div>
                <div className="flex items-center justify-center rounded-lg border border-line bg-surface p-2">
                  <canvas ref={canvasRef} className="max-h-48 max-w-full rounded" />
                </div>
                <label className="block space-y-0.5 text-[11px]">
                  <span className="text-subtle">Brightness ({brightness}%)</span>
                  <input type="range" min={50} max={150} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="w-full" />
                </label>
                <label className="block space-y-0.5 text-[11px]">
                  <span className="text-subtle">Contrast ({contrast}%)</span>
                  <input type="range" min={50} max={150} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="w-full" />
                </label>
                <label className="block space-y-0.5 text-[11px]">
                  <span className="text-subtle">Saturation ({saturate}%)</span>
                  <input type="range" min={0} max={200} value={saturate} onChange={(e) => setSaturate(Number(e.target.value))} className="w-full" />
                </label>
                <label className="block space-y-0.5 text-[11px]">
                  <span className="text-subtle">Grayscale ({grayscale}%)</span>
                  <input type="range" min={0} max={100} value={grayscale} onChange={(e) => setGrayscale(Number(e.target.value))} className="w-full" />
                </label>
                <div className="grid grid-cols-5 gap-1">
                  {(['original', '16:9', '4:3', '3:2', '1:1'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setCropAspect(r)}
                      className={`h-6 rounded border text-[10px] ${cropAspect === r ? 'border-brand bg-soft text-brand' : 'border-line text-subtle'}`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <label className="block space-y-0.5 text-[11px]">
                  <span className="text-subtle">Resize Width (px, aspect locked)</span>
                  <input
                    type="number"
                    min={16}
                    max={activeAsset.width || 4096}
                    value={resizeWidth || activeAsset.width}
                    onChange={(e) => setResizeWidth(Number(e.target.value) || 0)}
                    className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px]"
                  />
                </label>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => setRotation((r) => (r + 90) % 360)} className="h-7 flex-1 gap-1 text-[11px]">
                    <RotateCw className="h-3 w-3" /> Rotate
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setFlipX((f) => !f)} className="h-7 flex-1 gap-1 text-[11px]">
                    <FlipHorizontal className="h-3 w-3" /> Flip
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setBrightness(100);
                      setContrast(100);
                      setSaturate(100);
                      setGrayscale(0);
                      setRotation(0);
                      setFlipX(false);
                      setCropAspect('original');
                      setResizeWidth(activeAsset.width || 0);
                    }}
                    className="h-7 text-[11px]"
                  >
                    Reset
                  </Button>
                </div>
                <Button size="sm" onClick={() => void saveEditedImage()} className="h-8 w-full bg-brand text-[12px] text-white">
                  Save Edited Derivative
                </Button>
              </div>
            ) : subTool === 'optimize' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <strong className="text-[12px] text-ink">Image Optimizer</strong>
                  <button type="button" onClick={() => setSubTool('none')} className="text-[11px] text-subtle underline">
                    Back
                  </button>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] text-subtle">Target Format</span>
                  <div className="grid grid-cols-4 gap-1">
                    {(['image/webp', 'image/jpeg', 'image/png', 'image/avif'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setOptFormat(fmt)}
                        className={`h-7 rounded border text-[10px] uppercase ${optFormat === fmt ? 'border-brand bg-soft text-brand' : 'border-line bg-surface text-subtle'}`}
                      >
                        {fmt.split('/')[1]}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block space-y-0.5 text-[11px]">
                  <span className="text-subtle">Quality ({optQuality}%)</span>
                  <input type="range" min={20} max={100} value={optQuality} onChange={(e) => setOptQuality(Number(e.target.value))} className="w-full" />
                </label>
                <label className="block space-y-0.5 text-[11px]">
                  <span className="text-subtle">Max Width / Height (px)</span>
                  <input type="number" min={100} max={4096} value={optMaxWidth} onChange={(e) => setOptMaxWidth(Number(e.target.value) || 1600)} className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px]" />
                </label>
                <Button size="sm" onClick={() => void handleRunOptimization()} className="h-8 w-full bg-ink text-[11px] text-white">
                  Measure Optimized Output
                </Button>
                {optResult && optResult.ok && (
                  <div className="space-y-2 rounded-lg border border-line bg-surface p-2.5 text-[11px]">
                    <div>Original: <strong>{formatBytes(optResult.originalBytes)}</strong> ({activeAsset.width}x{activeAsset.height})</div>
                    <div>Output ({optResult.actualMimeType}): <strong>{formatBytes(optResult.outputBytes)}</strong> ({optResult.width}x{optResult.height})</div>
                    {optResult.largerThanOriginal && (
                      <div className="text-amber-700">Output is not smaller than original. Adjust quality or max width.</div>
                    )}
                    <Button size="sm" onClick={() => void handleSaveOptimizedCopy()} className="h-7 w-full bg-brand text-[11px] text-white">
                      Save Optimized Copy
                    </Button>
                  </div>
                )}
              </div>
            ) : subTool === 'variants' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <strong className="text-[12px] text-ink">Responsive Variants</strong>
                  <button type="button" onClick={() => setSubTool('none')} className="text-[11px] text-subtle underline">
                    Back
                  </button>
                </div>
                <p className="text-[11px] text-subtle">
                  Generates downscaled WebP derivatives without upscaling smaller originals ({activeAsset.width}px source).
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {RESPONSIVE_VARIANT_WIDTHS.map((w) => {
                    const disabled = w >= activeAsset.width;
                    const checked = selectedVariantWidths.includes(w);
                    return (
                      <button
                        key={w}
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          setSelectedVariantWidths((prev) =>
                            prev.includes(w) ? prev.filter((x) => x !== w) : [...prev, w]
                          )
                        }
                        className={`rounded border px-2 py-1 text-[11px] disabled:opacity-35 ${
                          checked ? 'border-brand bg-soft text-brand' : 'border-line bg-surface text-subtle'
                        }`}
                      >
                        {w}w
                      </button>
                    );
                  })}
                </div>
                <Button size="sm" onClick={() => void handleGenerateVariants()} className="h-8 w-full bg-brand text-[11px] text-white">
                  Generate Selected Variants
                </Button>
                {(activeAsset.variants || []).length > 0 && (
                  <div className="space-y-1.5 border-t border-rule pt-2 text-[11px]">
                    <div className="font-medium text-ink">Generated Variants</div>
                    {(activeAsset.variants || []).map((v) => (
                      <div key={v.id} className="flex justify-between text-subtle">
                        <span>{v.width}x{v.height} ({v.mimeType.split('/')[1]})</span>
                        <span className="ui-mono">{formatBytes(v.sizeBytes)}</span>
                      </div>
                    ))}
                    <div className="break-all rounded bg-surface p-1.5 ui-mono text-[9px] text-subtle">
                      srcset: {buildResponsiveSrcsetFromVariants(activeAsset.variants || []).slice(0, 140)}...
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3 text-[12px]">
                <div className="overflow-hidden rounded-lg border border-line bg-surface">
                  <AssetThumbnail asset={activeAsset} />
                </div>

                <div>
                  <label className="block space-y-1">
                    <span className="text-[10px] text-subtle">Display Name</span>
                    <input
                      value={activeAsset.name}
                      onChange={async (e) => {
                        const updated = { ...activeAsset, name: e.target.value, updatedAt: Date.now() };
                        setActiveAsset(updated);
                        setAssets((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
                        await storage.saveMedia(updated);
                      }}
                      className="h-7 w-full rounded border border-line bg-surface px-2 text-[12px]"
                    />
                  </label>
                  <div className="mt-1.5 grid grid-cols-2 gap-1 text-[10px] text-subtle">
                    <div>Type: {activeAsset.mimeType}</div>
                    <div>Size: {formatBytes(activeAsset.sizeBytes)}</div>
                    <div>Dimensions: {activeAsset.width ? `${activeAsset.width}x${activeAsset.height}` : 'n/a'}</div>
                    <div>Refs: {activeUsage?.totalReferences ?? 0}</div>
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="text-[10px] text-subtle">Default Alt Text</span>
                  <input
                    value={activeAsset.altText || ''}
                    placeholder="Describe this asset..."
                    onChange={async (e) => {
                      const updated = { ...activeAsset, altText: e.target.value, updatedAt: Date.now() };
                      setActiveAsset(updated);
                      setAssets((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
                      await storage.saveMedia(updated);
                    }}
                    className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[10px] text-subtle">Tags (comma-separated)</span>
                  <input
                    value={(activeAsset.tags || []).join(', ')}
                    onChange={async (e) => {
                      const tags = e.target.value.split(',').map((t) => t.trim()).filter(Boolean);
                      const updated = { ...activeAsset, tags, updatedAt: Date.now() };
                      setActiveAsset(updated);
                      setAssets((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
                      await storage.saveMedia(updated);
                    }}
                    className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px]"
                  />
                </label>

                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    onClick={async () => context.selectMediaUrl(await resolveAssetSelectUrl(activeAsset))}
                    className="h-8 flex-1 bg-brand text-[11px] text-white"
                  >
                    Use Asset
                  </Button>
                  <button
                    type="button"
                    title="Copy asset reference URI"
                    onClick={() => {
                      void navigator.clipboard?.writeText(makeAssetUri(activeAsset.id));
                      toast({ title: 'Copied asset URI', description: makeAssetUri(activeAsset.id) });
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded border border-line bg-surface text-subtle hover:text-ink"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>

                {activeAsset.assetKind === 'font' && activeAsset.fontFamily && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await registerCustomFontAssetInBrowser(activeAsset);
                      context.updateTheme({ font: activeAsset.fontFamily, headingFont: activeAsset.fontFamily });
                      toast({ title: 'Custom font applied to site theme', description: activeAsset.name });
                    }}
                    className="h-8 w-full gap-1.5 text-[11px]"
                  >
                    <Type className="h-3.5 w-3.5" /> Set as Site Theme Font
                  </Button>
                )}

                {(activeAsset.assetKind === 'image' || !activeAsset.assetKind) && (
                  <div className="grid grid-cols-3 gap-1">
                    <Button size="sm" variant="outline" onClick={() => setSubTool('edit')} className="h-7 gap-1 px-1.5 text-[10px]">
                      <Edit3 className="h-3 w-3" /> Edit
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setSubTool('optimize')} className="h-7 gap-1 px-1.5 text-[10px]">
                      <Sliders className="h-3 w-3" /> Optimize
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setSubTool('variants')} className="h-7 gap-1 px-1.5 text-[10px]">
                      <Sparkles className="h-3 w-3" /> Variants
                    </Button>
                  </div>
                )}

                <label className="inline-flex h-7 w-full cursor-pointer items-center justify-center gap-1 rounded border border-line bg-surface text-[11px] text-ink hover:bg-raised">
                  <RefreshCw className="h-3 w-3" /> Replace Across Project
                  <input
                    type="file"
                    accept="image/*,.svg,.pdf,.woff2,.woff"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleReplaceInCurrentProject(activeAsset, f);
                      e.target.value = '';
                    }}
                  />
                </label>

                {activeUsage && activeUsage.references.length > 0 && (
                  <div className="space-y-1 rounded-lg border border-rule bg-surface p-2 text-[10px]">
                    <div className="font-medium text-ink">Tracked Usage ({activeUsage.totalReferences})</div>
                    {activeUsage.references.slice(0, 5).map((r, i) => (
                      <div key={i} className="truncate text-subtle">
                        {r.projectName}: {r.locationLabel} ({r.matchKind})
                      </div>
                    ))}
                  </div>
                )}

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleRequestDeleteAsset(activeAsset)}
                  className="h-8 w-full gap-1.5 text-[11px] text-negative hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete Asset
                </Button>
              </div>
            )}
          </aside>
        </div>
      </div>

      {/* Duplicate Detection Prompt */}
      {duplicatePrompt && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-xl">
            <h3 className="text-[15px] font-semibold text-ink">Duplicate File Content Detected</h3>
            <p className="mt-1.5 text-[12px] text-subtle">
              &quot;{duplicatePrompt.prepared.safeName}&quot; has the exact same SHA-256 content hash as existing asset &quot;{duplicatePrompt.existing.name}&quot;.
            </p>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setDuplicatePrompt(null)} className="h-8 text-[12px]">
                Cancel Upload
              </Button>
              <Button
                variant="outline"
                onClick={async () => {
                  const res = await commitPreparedAssetUpload(duplicatePrompt.prepared, {
                    folderId: currentFolderId,
                  });
                  setDuplicatePrompt(null);
                  if (res.ok && res.asset) setAssets((prev) => [res.asset!, ...prev]);
                }}
                className="h-8 text-[12px]"
              >
                Keep Separate Record
              </Button>
              <Button
                onClick={() => {
                  setActiveAsset(duplicatePrompt.existing);
                  setDuplicatePrompt(null);
                }}
                className="h-8 bg-brand text-[12px] text-white"
              >
                Reuse Existing Asset
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Safe Asset Deletion Dialog */}
      {deleteDialog && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-xl">
            <h3 className="text-[15px] font-semibold text-ink">Delete Asset &quot;{deleteDialog.asset.name}&quot;?</h3>
            {deleteDialog.usage.totalReferences > 0 ? (
              <div className="mt-2 space-y-2 text-[12px]">
                <p className="text-amber-800">
                  Found {deleteDialog.usage.totalReferences} reference(s) ({deleteDialog.usage.liveReferences} live, {deleteDialog.usage.historicalReferences} historical).
                </p>
                <div className="max-h-32 space-y-1 overflow-auto rounded border border-rule bg-raised/50 p-2 text-[11px]">
                  {deleteDialog.usage.references.map((r, i) => (
                    <div key={i}>{r.projectName} | {r.locationLabel}</div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="mt-2 text-[12px] text-subtle">
                Zero live or historical references were found across local projects, versions, and templates.
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeleteDialog(null)} className="h-8 text-[12px]">Cancel</Button>
              <Button variant="destructive" onClick={() => void confirmDeleteAsset()} className="h-8 text-[12px]">
                Confirm Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
