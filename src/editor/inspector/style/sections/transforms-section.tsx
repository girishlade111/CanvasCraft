"use client";

import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  parseTransformConfig,
  serializeTransformConfig,
} from '@/editor/styles/validation/style-validator';
import {
  CssKeywordSelect,
  CssUnitField,
  LinkedToggleButton,
} from '@/editor/inspector/style/controls/style-controls';
import type { StyleSectionProps } from '@/editor/inspector/style/types';

export function TransformsSection({
  styles,
  onChangeStyle,
  onPreviewStyle,
  onCommitPreview,
  onCancelPreview,
}: StyleSectionProps) {
  const [scaleLinked, setScaleLinked] = useState(true);
  const cfg = useMemo(
    () => parseTransformConfig(styles.transform, String(styles.transformOrigin || 'center')),
    [styles.transform, styles.transformOrigin]
  );

  const applyTransform = (patch: Partial<typeof cfg>, mode: 'change' | 'preview' | 'commit' = 'change') => {
    const next = { ...cfg, ...patch };
    const serialized = serializeTransformConfig(next);
    const stylePatch = { transform: serialized || '' };
    if (mode === 'preview') onPreviewStyle({ transform: serialized || 'none' });
    else if (mode === 'commit') onCommitPreview(stylePatch);
    else onChangeStyle(stylePatch);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-ink">2D / 3D Transforms</span>
        <button
          type="button"
          onClick={() => onChangeStyle({ transform: '', transformOrigin: '' })}
          className="inline-flex items-center gap-1 rounded border border-line px-1.5 py-0.5 text-[10px] text-subtle hover:text-ink"
        >
          <RotateCcw className="h-2.5 w-2.5" /> Reset
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <CssUnitField
          label="Move X"
          propKey="left"
          value={cfg.translateX}
          allowedUnits={['px', '%', 'rem', 'em', 'vw']}
          allowedKeywords={[]}
          allowNegative
          min={-5000}
          max={5000}
          onChange={(v) => applyTransform({ translateX: v || '0px' })}
          onPreview={(v) => applyTransform({ translateX: v || '0px' }, 'preview')}
          onCommitPreview={(v) => applyTransform({ translateX: v || '0px' }, 'commit')}
          onCancelPreview={onCancelPreview}
        />
        <CssUnitField
          label="Move Y"
          propKey="top"
          value={cfg.translateY}
          allowedUnits={['px', '%', 'rem', 'em', 'vh']}
          allowedKeywords={[]}
          allowNegative
          min={-5000}
          max={5000}
          onChange={(v) => applyTransform({ translateY: v || '0px' })}
          onPreview={(v) => applyTransform({ translateY: v || '0px' }, 'preview')}
          onCommitPreview={(v) => applyTransform({ translateY: v || '0px' }, 'commit')}
          onCancelPreview={onCancelPreview}
        />
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <CssUnitField
          label="Rotate Z"
          propKey="transform"
          value={cfg.rotate}
          allowedUnits={['deg']}
          allowedKeywords={[]}
          allowNegative
          min={-360}
          max={360}
          customValidator={(raw) => {
            const m = /^(-?\d+(?:\.\d+)?)\s*(deg)?$/i.exec(raw.trim());
            if (!m) return { ok: false, reason: 'Expects angle in deg' };
            const clamped = Math.max(-3600, Math.min(3600, Number(m[1])));
            return { ok: true, value: `${clamped}deg` };
          }}
          onChange={(v) => applyTransform({ rotate: v || '0deg' })}
          onPreview={(v) => applyTransform({ rotate: v || '0deg' }, 'preview')}
          onCommitPreview={(v) => applyTransform({ rotate: v || '0deg' }, 'commit')}
          onCancelPreview={onCancelPreview}
        />
        <CssKeywordSelect
          label="Origin"
          value={cfg.origin}
          options={[
            { value: 'center', label: 'Center' },
            { value: 'top left', label: 'Top Left' },
            { value: 'top center', label: 'Top Center' },
            { value: 'top right', label: 'Top Right' },
            { value: 'center left', label: 'Center Left' },
            { value: 'center right', label: 'Center Right' },
            { value: 'bottom left', label: 'Bottom Left' },
            { value: 'bottom center', label: 'Bottom Center' },
            { value: 'bottom right', label: 'Bottom Right' },
          ]}
          onChange={(origin) => onChangeStyle({ transformOrigin: origin })}
        />
      </div>

      {/* Scale */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-subtle">Scale</span>
          <LinkedToggleButton
            linked={scaleLinked}
            label="Link scale X and Y"
            onToggle={() => setScaleLinked((l) => !l)}
          />
        </div>
        {scaleLinked ? (
          <div className="flex items-center gap-2">
            <input
              type="range"
              aria-label="Scale"
              min={0.1}
              max={2.5}
              step={0.05}
              value={cfg.scaleX}
              onInput={(e) => {
                const s = Number((e.target as HTMLInputElement).value);
                applyTransform({ scaleX: s, scaleY: s }, 'preview');
              }}
              onChange={(e) => {
                const s = Number(e.target.value);
                applyTransform({ scaleX: s, scaleY: s }, 'commit');
              }}
              className="flex-1 accent-brand"
            />
            <span className="w-10 text-right text-[10px] text-ink">{cfg.scaleX}x</span>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            <label className="space-y-0.5">
              <span className="text-[10px] text-subtle">Scale X</span>
              <input
                type="number"
                step={0.05}
                min={0.1}
                max={5}
                value={cfg.scaleX}
                onChange={(e) => applyTransform({ scaleX: Number(e.target.value) || 1 })}
                className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px]"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-subtle">Scale Y</span>
              <input
                type="number"
                step={0.05}
                min={0.1}
                max={5}
                value={cfg.scaleY}
                onChange={(e) => applyTransform({ scaleY: Number(e.target.value) || 1 })}
                className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px]"
              />
            </label>
          </div>
        )}
      </div>

      {/* Skew & 3D */}
      <details className="rounded border border-rule p-2">
        <summary className="cursor-pointer text-[11px] font-medium text-ink">
          Skew &amp; 3D Perspective
        </summary>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <label className="space-y-0.5">
            <span className="text-[10px] text-subtle">Skew X (deg)</span>
            <input
              type="number"
              min={-85}
              max={85}
              value={parseFloat(cfg.skewX) || 0}
              onChange={(e) => applyTransform({ skewX: `${Number(e.target.value) || 0}deg` })}
              className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px]"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] text-subtle">Skew Y (deg)</span>
            <input
              type="number"
              min={-85}
              max={85}
              value={parseFloat(cfg.skewY) || 0}
              onChange={(e) => applyTransform({ skewY: `${Number(e.target.value) || 0}deg` })}
              className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px]"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] text-subtle">Rotate X (deg)</span>
            <input
              type="number"
              min={-180}
              max={180}
              value={parseFloat(cfg.rotateX) || 0}
              onChange={(e) => applyTransform({ rotateX: `${Number(e.target.value) || 0}deg` })}
              className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px]"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] text-subtle">Rotate Y (deg)</span>
            <input
              type="number"
              min={-180}
              max={180}
              value={parseFloat(cfg.rotateY) || 0}
              onChange={(e) => applyTransform({ rotateY: `${Number(e.target.value) || 0}deg` })}
              className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px]"
            />
          </label>
          <label className="col-span-2 space-y-0.5">
            <span className="text-[10px] text-subtle">Perspective (px)</span>
            <input
              type="number"
              min={0}
              max={5000}
              step={50}
              value={parseFloat(cfg.perspective) || 0}
              onChange={(e) =>
                applyTransform({
                  perspective: Number(e.target.value) > 0 ? `${Number(e.target.value)}px` : '',
                })
              }
              className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px]"
            />
          </label>
        </div>
      </details>

      {styles.transform && (
        <p className="text-[10px] text-subtle">
          Transforms alter visual rendering without changing document-flow dimensions.
        </p>
      )}
    </div>
  );
}
