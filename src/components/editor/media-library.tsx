"use client";

import { useContext, useEffect, useRef, useState } from 'react';
import { FlipHorizontal, RotateCw, Sliders, Trash2, Upload, X } from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';
import { storage } from '@/lib/storage/idb';
import { uid } from '@/lib/editor-data';
import { sanitizeFileName } from '@/lib/sanitize';
import type { MediaAsset } from '@/lib/editor-types';
import { Button } from '@/components/ui/button';

/**
 * Upload guardrails. SVG is intentionally excluded: an uploaded SVG can carry
 * script when served as a document, and the library only needs raster images.
 */
const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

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
    storage.listMedia().then((list) => {
      list.sort((a, b) => b.createdAt - a.createdAt);
      setAssets(list);
    });
  }, [context?.isMediaOpen]);

  // Draw live edited image preview on canvas
  useEffect(() => {
    if (!editing || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const targetW = img.width;
      let targetH = img.height;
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

      const srcY = Math.max(0, (img.height - targetH) / 2);
      const srcH = Math.min(img.height, targetH);
      ctx.drawImage(img, 0, srcY, img.width, srcH, -targetW / 2, -targetH / 2, targetW, targetH);
      ctx.restore();
    };
    img.src = editing.dataUrl;
  }, [editing, brightness, contrast, saturate, rotation, flipX, cropAspect]);

  if (!context || !context.isMediaOpen) return null;

  const handleUpload = async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        setUploadError(`"${sanitizeFileName(file.name)}" is not a supported image type (PNG, JPEG, WebP, GIF, AVIF).`);
        continue;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        setUploadError(`"${sanitizeFileName(file.name)}" is larger than the 10 MB limit.`);
        continue;
      }
      if (file.size === 0) {
        setUploadError(`"${sanitizeFileName(file.name)}" is empty.`);
        continue;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(reader.error || new Error('read failed'));
        reader.readAsDataURL(file);
      }).catch(() => '');
      if (!dataUrl.startsWith('data:image/')) {
        setUploadError(`Could not read "${sanitizeFileName(file.name)}".`);
        continue;
      }
      const asset: MediaAsset = {
        id: uid('med'),
        name: sanitizeFileName(file.name),
        folder: folder === 'All' ? 'Uploads' : folder,
        mimeType: file.type,
        width: 800,
        height: 600,
        sizeBytes: file.size,
        dataUrl,
        createdAt: Date.now(),
      };
      await storage.saveMedia(asset);
      setAssets((prev) => [asset, ...prev]);
    }
  };

  const saveEditedImage = async () => {
    if (!editing || !canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL('image/webp', 0.88);
    const updated: MediaAsset = {
      ...editing,
      id: uid('med'),
      name: `edited-${editing.name.replace(/\.\w+$/, '')}.webp`,
      mimeType: 'image/webp',
      width: canvasRef.current.width,
      height: canvasRef.current.height,
      sizeBytes: Math.round((dataUrl.length * 3) / 4),
      dataUrl,
      createdAt: Date.now(),
    };
    await storage.saveMedia(updated);
    setAssets((prev) => [updated, ...prev]);
    setEditing(null);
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
                  onChange={(e) => handleUpload(e.target.files)}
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
              <Button size="sm" onClick={saveEditedImage} className="w-full bg-brand text-white">
                Save Compressed WebP Copy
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
                  <p className="text-[13px] text-subtle">No uploaded images yet. Upload photos to store them locally and edit.</p>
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
                        <span className="truncate text-[11px] text-ink">{asset.name}</span>
                        <div className="flex items-center gap-1">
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
                            onClick={async () => {
                              await storage.deleteMedia(asset.id);
                              setAssets((prev) => prev.filter((x) => x.id !== asset.id));
                            }}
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
