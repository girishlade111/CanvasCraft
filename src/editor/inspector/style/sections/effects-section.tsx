"use client";

import { useMemo } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { CssFilterFunctionName, FilterItem } from '@/editor/styles/types/style-types';
import {
  parseFilters,
  serializeFilters,
} from '@/editor/styles/validation/style-validator';
import {
  CssKeywordSelect,
  StyleSourceBadge,
} from '@/editor/inspector/style/controls/style-controls';
import type { StyleSectionProps } from '@/editor/inspector/style/types';

const BLEND_MODES = [
  'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten',
  'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference',
  'exclusion', 'hue', 'saturation', 'color', 'luminosity',
].map((m) => ({ value: m, label: m.replace(/-/g, ' ') }));

const FILTER_OPTIONS: Array<{ fn: CssFilterFunctionName; label: string; min: number; max: number; unit: string; def: number }> = [
  { fn: 'blur', label: 'Blur', min: 0, max: 60, unit: 'px', def: 6 },
  { fn: 'brightness', label: 'Brightness', min: 0, max: 300, unit: '%', def: 115 },
  { fn: 'contrast', label: 'Contrast', min: 0, max: 300, unit: '%', def: 120 },
  { fn: 'grayscale', label: 'Grayscale', min: 0, max: 100, unit: '%', def: 100 },
  { fn: 'saturate', label: 'Saturate', min: 0, max: 300, unit: '%', def: 150 },
  { fn: 'sepia', label: 'Sepia', min: 0, max: 100, unit: '%', def: 80 },
  { fn: 'hue-rotate', label: 'Hue Rotate', min: -360, max: 360, unit: 'deg', def: 45 },
  { fn: 'invert', label: 'Invert', min: 0, max: 100, unit: '%', def: 100 },
  { fn: 'opacity', label: 'Opacity', min: 0, max: 100, unit: '%', def: 80 },
  { fn: 'drop-shadow', label: 'Drop Shadow', min: 0, max: 100, unit: 'px', def: 8 },
];

export function EffectsSection({
  styles,
  getSource,
  onChangeStyle,
  onPreviewStyle,
  onCommitPreview,
  onResetKey,
}: StyleSectionProps) {
  const opacityNum = styles.opacity !== undefined && styles.opacity !== '' ? Number(styles.opacity) : 1;
  const opacityPct = Number.isFinite(opacityNum) ? Math.round(Math.max(0, Math.min(1, opacityNum)) * 100) : 100;

  const filters = useMemo(() => parseFilters(styles.filter), [styles.filter]);
  const backdropFilters = useMemo(() => parseFilters(styles.backdropFilter), [styles.backdropFilter]);

  const renderFilterList = (
    title: string,
    propKey: 'filter' | 'backdropFilter',
    items: FilterItem[],
    allowDropShadow: boolean
  ) => {
    const commit = (next: FilterItem[], previewOnly = false) => {
      const serialized = serializeFilters(next);
      if (previewOnly) onPreviewStyle({ [propKey]: serialized || 'none' });
      else onChangeStyle({ [propKey]: serialized });
    };

    const move = (idx: number, dir: -1 | 1) => {
      const target = idx + dir;
      if (target < 0 || target >= items.length) return;
      const next = [...items];
      [next[idx], next[target]] = [next[target], next[idx]];
      commit(next);
    };

    const choices = allowDropShadow ? FILTER_OPTIONS : FILTER_OPTIONS.filter((o) => o.fn !== 'drop-shadow');

    return (
      <div className="space-y-2 border-t border-rule pt-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-ink">{title} ({items.length})</span>
          <div className="flex items-center gap-1">
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => onChangeStyle({ [propKey]: '' })}
                className="rounded border border-line px-1.5 py-0.5 text-[10px] text-subtle hover:text-ink"
              >
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                commit([
                  ...items,
                  {
                    id: `flt-${Date.now().toString(36)}`,
                    enabled: true,
                    fn: 'blur',
                    value: 6,
                    unit: 'px',
                  },
                ])
              }
              className="inline-flex h-6 items-center gap-1 rounded border border-line bg-surface px-1.5 text-[10px] text-ink hover:bg-soft"
            >
              <Plus className="h-3 w-3" /> Add
            </button>
          </div>
        </div>

        {items.map((flt, idx) => {
          const meta = FILTER_OPTIONS.find((o) => o.fn === flt.fn) || FILTER_OPTIONS[0];
          return (
            <div key={flt.id || idx} className="space-y-1.5 rounded-md border border-line bg-raised/50 p-2">
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                  <CssKeywordSelect
                    label=""
                    value={flt.fn}
                    options={choices.map((c) => ({ value: c.fn, label: c.label }))}
                    onChange={(fn) => {
                      const nextMeta = FILTER_OPTIONS.find((o) => o.fn === fn) || FILTER_OPTIONS[0];
                      commit(
                        items.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                fn: nextMeta.fn,
                                value: nextMeta.def,
                                unit: nextMeta.unit,
                                dropShadow:
                                  nextMeta.fn === 'drop-shadow'
                                    ? { x: 0, y: 4, blur: 8, color: 'rgba(0,0,0,0.25)' }
                                    : undefined,
                              }
                            : item
                        )
                      );
                    }}
                  />
                </div>
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => move(idx, -1)}
                  className="p-1 text-subtle hover:text-ink disabled:opacity-30"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === items.length - 1}
                  onClick={() => move(idx, 1)}
                  className="p-1 text-subtle hover:text-ink disabled:opacity-30"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    commit(items.map((item, i) => (i === idx ? { ...item, enabled: !item.enabled } : item)))
                  }
                  className="p-1 text-subtle hover:text-ink"
                >
                  {flt.enabled ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => commit(items.filter((_, i) => i !== idx))}
                  className="p-1 text-subtle hover:text-negative"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>

              {flt.fn === 'drop-shadow' ? (
                <div className="grid grid-cols-3 gap-1">
                  <input
                    type="number"
                    value={flt.dropShadow?.x ?? 0}
                    onChange={(e) => {
                      const ds = flt.dropShadow || { x: 0, y: 4, blur: 8, color: 'rgba(0,0,0,0.25)' };
                      commit(
                        items.map((item, i) =>
                          i === idx ? { ...item, dropShadow: { ...ds, x: Number(e.target.value) || 0 } } : item
                        )
                      );
                    }}
                    className="h-6 rounded border border-line bg-surface px-1 text-[10px]"
                  />
                  <input
                    type="number"
                    value={flt.dropShadow?.y ?? 4}
                    onChange={(e) => {
                      const ds = flt.dropShadow || { x: 0, y: 4, blur: 8, color: 'rgba(0,0,0,0.25)' };
                      commit(
                        items.map((item, i) =>
                          i === idx ? { ...item, dropShadow: { ...ds, y: Number(e.target.value) || 0 } } : item
                        )
                      );
                    }}
                    className="h-6 rounded border border-line bg-surface px-1 text-[10px]"
                  />
                  <input
                    type="number"
                    min={0}
                    value={flt.dropShadow?.blur ?? 8}
                    onChange={(e) => {
                      const ds = flt.dropShadow || { x: 0, y: 4, blur: 8, color: 'rgba(0,0,0,0.25)' };
                      commit(
                        items.map((item, i) =>
                          i === idx
                            ? { ...item, dropShadow: { ...ds, blur: Math.max(0, Number(e.target.value) || 0) } }
                            : item
                        )
                      );
                    }}
                    className="h-6 rounded border border-line bg-surface px-1 text-[10px]"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={meta.min}
                    max={meta.max}
                    value={flt.value}
                    onInput={(e) => {
                      const val = Number((e.target as HTMLInputElement).value);
                      commit(
                        items.map((item, i) => (i === idx ? { ...item, value: val } : item)),
                        true
                      );
                    }}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      commit(items.map((item, i) => (i === idx ? { ...item, value: val } : item)));
                    }}
                    className="flex-1 accent-brand"
                  />
                  <span className="w-11 text-right text-[10px] text-ink">
                    {flt.value}{flt.unit}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Opacity */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-subtle">Opacity</span>
          <div className="flex items-center gap-1.5">
            <span className="num text-[11px] font-medium text-ink">{opacityPct}%</span>
            <StyleSourceBadge source={getSource('opacity')} onReset={() => onResetKey('opacity')} />
            {styles.opacity !== undefined && (
              <button
                type="button"
                onClick={() => onResetKey('opacity')}
                title="Reset opacity"
                className="rounded p-0.5 text-subtle hover:text-ink"
              >
                <RotateCcw className="h-2.5 w-2.5" />
              </button>
            )}
          </div>
        </div>
        <input
          type="range"
          aria-label="Opacity"
          min={0}
          max={100}
          value={opacityPct}
          onInput={(e) => {
            const val = String(Math.round(Number((e.target as HTMLInputElement).value)) / 100);
            onPreviewStyle({ opacity: val });
          }}
          onChange={(e) => {
            const val = String(Math.round(Number(e.target.value)) / 100);
            onCommitPreview({ opacity: val });
          }}
          className="w-full accent-brand"
        />
      </div>

      {/* Blend Mode */}
      <CssKeywordSelect
        label="Mix Blend Mode"
        value={String(styles.mixBlendMode || '')}
        options={BLEND_MODES}
        source={getSource('mixBlendMode')}
        onChange={(v) => onChangeStyle({ mixBlendMode: v })}
        onReset={() => onResetKey('mixBlendMode')}
      />

      {renderFilterList('CSS Filters', 'filter', filters, true)}
      {renderFilterList('Backdrop Filters', 'backdropFilter', backdropFilters, false)}
    </div>
  );
}
