"use client";

import { useEffect, useState } from 'react';
import { Image as ImageIcon, RotateCcw } from 'lucide-react';
import type { EditorComponent, ResponsiveMediaEntry } from '@/lib/editor-types';
import { isBaseBreakpointId } from '@/editor/responsive/breakpoints/breakpoint-engine';

export function ResponsiveMediaControls({
  block,
  breakpointId,
  breakpointLabel,
  onChangeMedia,
  onOpenMedia,
}: {
  block: EditorComponent;
  breakpointId: string;
  breakpointLabel: string;
  onChangeMedia: (entry: ResponsiveMediaEntry | undefined) => { ok: boolean; reason?: string };
  onOpenMedia: (onPick: (url: string) => void) => void;
}) {
  const existing = block.responsiveMedia?.[breakpointId];
  const [src, setSrc] = useState(existing?.src || '');
  const [srcset, setSrcset] = useState(existing?.srcset || '');
  const [sizes, setSizes] = useState(existing?.sizes || '');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSrc(existing?.src || '');
    setSrcset(existing?.srcset || '');
    setSizes(existing?.sizes || '');
    setError(null);
  }, [existing, breakpointId, block.id]);

  if (block.type !== 'Image' || isBaseBreakpointId(breakpointId)) {
    return null;
  }

  const commit = (nextSrc = src, nextSrcset = srcset, nextSizes = sizes) => {
    const res = onChangeMedia(
      !nextSrc.trim() && !nextSrcset.trim() && !nextSizes.trim()
        ? undefined
        : {
            src: nextSrc.trim() || undefined,
            srcset: nextSrcset.trim() || undefined,
            sizes: nextSizes.trim() || undefined,
          }
    );
    setError(res.ok ? null : res.reason || 'Invalid media configuration.');
  };

  return (
    <div className="space-y-2 rounded-lg border border-rule bg-raised/50 p-2.5 text-[11px]">
      <div className="flex items-center justify-between">
        <span className="font-medium text-ink">Responsive Image ({breakpointLabel})</span>
        {existing && (
          <button
            type="button"
            onClick={() => {
              setSrc('');
              setSrcset('');
              setSizes('');
              onChangeMedia(undefined);
              setError(null);
            }}
            className="inline-flex items-center gap-1 text-[10px] text-subtle hover:text-ink"
          >
            <RotateCcw className="h-2.5 w-2.5" /> Reset
          </button>
        )}
      </div>

      <div className="space-y-1">
        <span className="text-[10px] text-subtle">Breakpoint Image Source URL</span>
        <div className="flex gap-1">
          <input
            value={src}
            onChange={(e) => setSrc(e.target.value)}
            onBlur={() => commit()}
            placeholder="Inherits base image src"
            className="h-7 min-w-0 flex-1 rounded border border-line bg-surface px-2 text-[11px]"
          />
          <button
            type="button"
            onClick={() =>
              onOpenMedia((url) => {
                setSrc(url);
                commit(url, srcset, sizes);
              })
            }
            title="Pick from Media Library"
            className="inline-flex h-7 items-center gap-1 rounded border border-line bg-surface px-2 text-[10px] text-ink hover:bg-soft"
          >
            <ImageIcon className="h-3 w-3" /> Pick
          </button>
        </div>
      </div>

      <label className="block space-y-1">
        <span className="text-[10px] text-subtle">Validated srcset (optional, user-provided URLs)</span>
        <input
          value={srcset}
          onChange={(e) => setSrcset(e.target.value)}
          onBlur={() => commit()}
          placeholder="https://.../img-400.jpg 400w, https://.../img-800.jpg 800w"
          className="h-7 w-full rounded border border-line bg-surface px-2 text-[10px]"
        />
      </label>

      <label className="block space-y-1">
        <span className="text-[10px] text-subtle">sizes attribute (optional)</span>
        <input
          value={sizes}
          onChange={(e) => setSizes(e.target.value)}
          onBlur={() => commit()}
          placeholder="(max-width: 720px) 100vw, 50vw"
          className="h-7 w-full rounded border border-line bg-surface px-2 text-[10px]"
        />
      </label>

      {error && <p className="text-[10px] text-negative">{error}</p>}
    </div>
  );
}
