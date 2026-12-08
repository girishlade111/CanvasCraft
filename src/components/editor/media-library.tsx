"use client";

import { useContext, useEffect, useRef, useState } from 'react';
import { FlipHorizontal, RotateCw, Sliders, Trash2, Upload, X } from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';
import { storage } from '@/lib/storage/idb';
import { uid } from '@/lib/editor-data';
import {
  decodeImageDimensions,
  estimateDataUrlBytes,
  extractDataUrlMimeType,
  validateImageFileMeta,
} from '@/lib/media-validation';
import type { MediaAsset } from '@/lib/editor-types';
import { Button } from '@/components/ui/button';

export function MediaLibraryModal() {
  const context = useContext(EditorContext);
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [folder, setFolder] = useState('All');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<MediaAsset | null>(null);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturate, setSaturate] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [cropAspect, setCropAspect] = useState<'original' | '16:9' | '4:3' | '1:1'>('original');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!context?.isMediaOpen) return;
    let cancelled = false;
    storage.listMedia().then((list) => {
      if (cancelled) return;
      list.sort((a, b) => b.createdAt - a.createdAt);
      setAssets(list);
    }).catch(() => {
      if (!cancelled) setUploadError('Could not load saved media assets.');
    });
    return () => {
      cancelled = true;
    };
  }, [context?.isMediaOpen]);

  // Draw live edited image preview on canvas
  useEffect(() => {
    if (!editing || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const targetW = img.naturalWidth || img.width;
      let targetH = img.naturalHeight || img.height;
      if (!targetW || !targetH) {
        setUploadError('Could not decode image for editing.');
        return;
      }
      if (cropAspect === '16:9') targetH = Math.round((targetW * 9) / 16);
      else if (cropAspect === '4:3') targetH = Math.round((targetW * 3) / 4);
      else if (cropAspect === '1:1') targetH = targetW;

      const swap = rotation % 180 !== 0;
      canvas.width = swap ? targetH : targetW;
      canvas.height = swap ? targetW : targetH;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturate}%)`;
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(flipX ? -1 : 1, 1);

      const imgH = img.naturalHeight || img.height;
      const imgW = img.naturalWidth || img.width;
      const srcY = Math.max(0, (imgH - targetH) / 2);
      const srcH = Math.min(imgH, targetH);
      ctx.drawImage(img, 0, srcY, imgW, srcH, -targetW / 2, -targetH / 2, targetW, targetH);
      ctx.restore();
    };
    img.onerror = () => {
      if (!cancelled) setUploadError(`Could not decode "${editing.name}" for editing.`);
    };
    img.src = editing.dataUrl;
    return () => {
      cancelled = true;
    };
  }, [editing, brightness, contrast, saturate, rotation, flipX, cropAspect]);

  if (!context || !context.isMediaOpen) return null;

  const handleUpload = async (files: FileList | null) => {
    if (!files) return;
    setUploadError(null);
    for (const file of Array.from(files)) {
      const meta = validateImageFileMeta(file);
      if (!meta.ok) {
        setUploadError(meta.error || 'Invalid image file.');
        continue;
      }

      const decoded = await decodeImageDimensions(file, meta.safeName);
      if (!decoded.ok) {
        setUploadError(decoded.error || `Could not decode "${meta.safeName}".`);
        continue;
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(reader.error || new Error('read failed'));
        reader.readAsDataURL(file);
      }).catch(() => '');

      if (!dataUrl.startsWith('data:image/') || dataUrl.startsWith('data:image/svg+xml')) {
        setUploadError(`Could not read "${meta.safeName}" as a supported raster image.`);
        continue;
      }

      const asset: MediaAsset = {
        id: uid('med'),
        name: meta.safeName,
        folder: folder === 'All' ? 'Uploads' : folder,
        mimeType: file.type,
        width: decoded.width,
        height: decoded.height,
        sizeBytes: file.size,
        dataUrl,
        createdAt: Date.now(),
      };
      const saveResult = await storage.saveMedia(asset);
      if (!saveResult.ok) {
        setUploadError(saveResult.error || `Could not store "${meta.safeName}".`);
        continue;
      }
      setAssets((prev) => [asset, ...prev]);
    }
  };

  const saveEditedImage = async () => {
    if (!editing || !canvasRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas.width || !canvas.height) {
      setUploadError('Edited canvas has invalid dimensions.');
      return;
    }
    const dataUrl = canvas.toDataURL('image/webp', 0.88);
    const actualMime = extractDataUrlMimeType(dataUrl, 'image/webp');
    const ext = actualMime.split('/')[1] || 'webp';
    const updated: MediaAsset = {
      ...editing,
      id: uid('med'),
      name: `edited-${editing.name.replace(/\.[^.]+$/, '')}.${ext}`,
      mimeType: actualMime,
      width: canvas.width,
      height: canvas.height,
      sizeBytes: estimateDataUrlBytes(dataUrl),
      dataUrl,
      createdAt: Date.now(),
    };
    const saveResult = await storage.saveMedia(updated);
    if (!saveResult.ok) {
      setUploadError(saveResult.error || 'Could not save edited image.');
      return;
    }
    setAssets((prev) => [updated, ...prev]);
    setEditing(null);
  };

  const deleteAsset = async (asset: MediaAsset) => {
    // Blocks embed `asset.dataUrl` directly when selected; check if any block or item references it.
    const serialized = JSON.stringify(context.project);
    const isUsedInProject = serialized.includes(asset.dataUrl);
    const res = await storage.deleteMedia(asset.id);
    if (!res.ok) {
      setUploadError(res.error || `Could not delete "${asset.name}".`);
      return;
    }
    setAssets((prev) => prev.filter((x) => x.id !== asset.id));
    if (isUsedInProject) {
      setUploadError(
        `Removed "${asset.name}" from the Media Library. Blocks already using it retain their embedded copy.`
      );
    }
  };

  const folders = ['All', ...Array.from(new Set(assets.map((a) => a.folder)))];
  const visible = assets.filter(
    (a) =>
      (folder === 'All' || a.folder === folder) &&
      (!search.trim() || a.name.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-rule px-4">
          <strong className="text-[14px] text-ink">
            {editing ? `Image Editor: ${editing.name}` : 'Media Library (IndexedDB)'}
          </strong>
          <div className="flex items-center gap-2">
            {!editing && (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void handleUpload(e.target.files);
                    e.target.value = '';
                  }}
                />
                <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} className="h-8 gap-1.5 text-[12px]">
                  <Upload className="h-3.5 w-3.5" /> Upload Image
                </Button>
              </>
            )}
            <button
              type="button"
              onClick={() => (editing ? setEditing(null) : context.closeMediaLibrary())}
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

        {editing ? (
          <div className="grid flex-1 gap-4 overflow-auto p-4 md:grid-cols-[1fr_260px]">
            <div className="flex items-center justify-center rounded-xl border border-line bg-raised p-4">
              <canvas ref={canvasRef} className="max-h-[420px] max-w-full rounded-md object-contain" />
            </div>
            <div className="space-y-4">
              <label className="block space-y-1 text-[12px]">
                <span className="text-subtle">Brightness ({brightness}%)</span>
                <input type="range" min={50} max={150} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="w-full" />
              </label>
              <label className="block space-y-1 text-[12px]">
                <span className="text-subtle">Contrast ({contrast}%)</span>
                <input type="range" min={50} max={150} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="w-full" />
              </label>
              <label className="block space-y-1 text-[12px]">
                <span className="text-subtle">Saturation ({saturate}%)</span>
                <input type="range" min={0} max={200} value={saturate} onChange={(e) => setSaturate(Number(e.target.value))} className="w-full" />
              </label>
              <div className="space-y-1.5">
                <span className="text-[12px] text-subtle">Crop Ratio</span>
                <div className="grid grid-cols-4 gap-1">
                  {(['original', '16:9', '4:3', '1:1'] as const).map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => setCropAspect(ratio)}
                      className={`h-7 rounded border text-[11px] ${cropAspect === ratio ? 'border-brand bg-soft text-brand' : 'border-line text-subtle'}`}
                    >
                      {ratio}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setRotation((r) => (r + 90) % 360)} className="flex-1 gap-1 text-[12px]">
                  <RotateCw className="h-3.5 w-3.5" /> Rotate
                </Button>
                <Button size="sm" variant="outline" onClick={() => setFlipX((f) => !f)} className="flex-1 gap-1 text-[12px]">
                  <FlipHorizontal className="h-3.5 w-3.5" /> Flip
                </Button>
              </div>
              <Button size="sm" onClick={() => void saveEditedImage()} className="w-full bg-brand text-white">
                Save Compressed Copy
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-2.5">
              <div className="flex gap-1">
                {folders.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFolder(f)}
                    className={`h-7 rounded-md px-2.5 text-[12px] ${folder === f ? 'bg-ink text-white' : 'text-subtle hover:bg-raised'}`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search media..."
                className="h-8 w-48 rounded-md border border-line bg-surface px-2.5 text-[12px] outline-none focus:border-brand"
              />
            </div>

            <div className="flex-1 overflow-auto p-4">
              {visible.length === 0 ? (
                <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-line text-center">
                  <p className="text-[13px] text-subtle">No uploaded images yet. Upload PNG, JPEG, WebP, GIF, or AVIF photos.</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {visible.map((asset) => (
                    <div key={asset.id} className="group overflow-hidden rounded-lg border border-line bg-raised">
                      <button
                        type="button"
                        onClick={() => context.selectMediaUrl(asset.dataUrl)}
                        className="block w-full overflow-hidden"
                      >
                        <img src={asset.dataUrl} alt={asset.name} className="aspect-[4/3] w-full object-cover" />
                      </button>
                      <div className="flex items-center justify-between gap-1 p-2">
                        <div className="min-w-0">
                          <div className="truncate text-[11px] text-ink">{asset.name}</div>
                          <div className="text-[10px] text-subtle">{asset.width}x{asset.height}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            title="Edit image"
                            onClick={() => {
                              setBrightness(100);
                              setContrast(100);
                              setSaturate(100);
                              setRotation(0);
                              setFlipX(false);
                              setCropAspect('original');
                              setEditing(asset);
                            }}
                            className="p-1 text-subtle hover:text-brand"
                          >
                            <Sliders className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete asset"
                            onClick={() => void deleteAsset(asset)}
                            className="p-1 text-subtle hover:text-negative"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
