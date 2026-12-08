"use client";

import { useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import {
  evaluateFluidClampPx,
  generateFluidClamp,
} from '@/editor/styles/validation/fluid-css';

const FLUID_TYPOGRAPHY_PRESETS = [
  { label: 'Hero Display (30 -> 54px)', minSize: 30, maxSize: 54, minVp: 390, maxVp: 1440 },
  { label: 'Section H2 (24 -> 38px)', minSize: 24, maxSize: 38, minVp: 390, maxVp: 1280 },
  { label: 'Lead Copy (16 -> 20px)', minSize: 16, maxSize: 20, minVp: 390, maxVp: 1280 },
];

const FLUID_SPACING_PRESETS = [
  { label: 'Section Pad (32 -> 88px)', minSize: 32, maxSize: 88, minVp: 390, maxVp: 1440 },
  { label: 'Card Pad (16 -> 32px)', minSize: 16, maxSize: 32, minVp: 390, maxVp: 1280 },
  { label: 'Grid Gap (16 -> 32px)', minSize: 16, maxSize: 32, minVp: 390, maxVp: 1440 },
  { label: 'Container W (320 -> 1120px)', minSize: 320, maxSize: 1120, minVp: 390, maxVp: 1440 },
];

export function FluidValueEditor({
  mode = 'typography',
  currentValue,
  viewportWidth = 1280,
  onApply,
  onClear,
}: {
  mode?: 'typography' | 'spacing';
  currentValue?: string;
  viewportWidth?: number;
  onApply: (clampCss: string) => void;
  onClear?: () => void;
}) {
  const [minSize, setMinSize] = useState(mode === 'typography' ? '24' : '16');
  const [maxSize, setMaxSize] = useState(mode === 'typography' ? '48' : '48');
  const [minVp, setMinVp] = useState('390');
  const [maxVp, setMaxVp] = useState('1440');
  const [unit, setUnit] = useState<'px' | 'rem'>('px');
  const [rootPx, setRootPx] = useState('16');

  const computed = useMemo(
    () =>
      generateFluidClamp({
        minSize: Number(minSize),
        maxSize: Number(maxSize),
        minViewport: Number(minVp),
        maxViewport: Number(maxVp),
        unit,
        rootFontSizePx: Number(rootPx) || 16,
      }),
    [maxSize, maxVp, minSize, minVp, rootPx, unit]
  );

  const previewAtViewport = useMemo(() => {
    if (!computed.ok || !computed.css) return null;
    return evaluateFluidClampPx(computed.css, viewportWidth, Number(rootPx) || 16);
  }, [computed, rootPx, viewportWidth]);

  const presets = mode === 'typography' ? FLUID_TYPOGRAPHY_PRESETS : FLUID_SPACING_PRESETS;

  return (
    <div className="space-y-2 rounded-lg border border-line bg-raised/60 p-2.5 text-[11px]">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1 font-medium text-ink">
          <Sparkles className="h-3 w-3 text-brand" />
          Fluid clamp() {mode === 'typography' ? 'Typography' : 'Sizing'}
        </span>
        <div className="flex items-center gap-1">
          {(['px', 'rem'] as const).map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => {
                if (u === unit) return;
                const basis = Number(rootPx) || 16;
                if (u === 'rem') {
                  setMinSize(String(Math.round((Number(minSize) / basis) * 1000) / 1000));
                  setMaxSize(String(Math.round((Number(maxSize) / basis) * 1000) / 1000));
                } else {
                  setMinSize(String(Math.round(Number(minSize) * basis)));
                  setMaxSize(String(Math.round(Number(maxSize) * basis)));
                }
                setUnit(u);
              }}
              className={`rounded px-1.5 py-0.5 text-[10px] ${
                unit === u ? 'bg-brand text-white' : 'border border-line bg-surface text-subtle'
              }`}
            >
              {u}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-1">
        {presets.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setUnit('px');
              setMinSize(String(p.minSize));
              setMaxSize(String(p.maxSize));
              setMinVp(String(p.minVp));
              setMaxVp(String(p.maxVp));
            }}
            className="rounded border border-line bg-surface px-1.5 py-0.5 text-[9px] text-subtle hover:border-brand hover:text-ink"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <label className="space-y-0.5">
          <span className="text-[9px] text-subtle">Min Size ({unit})</span>
          <input
            type="number"
            step={unit === 'rem' ? '0.125' : '1'}
            value={minSize}
            onChange={(e) => setMinSize(e.target.value)}
            className="ui-mono num h-6 w-full rounded border border-line bg-surface px-1.5 text-[11px]"
          />
        </label>
        <label className="space-y-0.5">
          <span className="text-[9px] text-subtle">Max Size ({unit})</span>
          <input
            type="number"
            step={unit === 'rem' ? '0.125' : '1'}
            value={maxSize}
            onChange={(e) => setMaxSize(e.target.value)}
            className="ui-mono num h-6 w-full rounded border border-line bg-surface px-1.5 text-[11px]"
          />
        </label>
        <label className="space-y-0.5">
          <span className="text-[9px] text-subtle">Min Viewport (px)</span>
          <input
            type="number"
            value={minVp}
            onChange={(e) => setMinVp(e.target.value)}
            className="ui-mono num h-6 w-full rounded border border-line bg-surface px-1.5 text-[11px]"
          />
        </label>
        <label className="space-y-0.5">
          <span className="text-[9px] text-subtle">Max Viewport (px)</span>
          <input
            type="number"
            value={maxVp}
            onChange={(e) => setMaxVp(e.target.value)}
            className="ui-mono num h-6 w-full rounded border border-line bg-surface px-1.5 text-[11px]"
          />
        </label>
      </div>

      {unit === 'rem' && (
        <label className="flex items-center justify-between gap-2 text-[10px]">
          <span className="text-subtle">Root Font Basis (px)</span>
          <input
            type="number"
            min={8}
            max={48}
            value={rootPx}
            onChange={(e) => setRootPx(e.target.value)}
            className="ui-mono num h-6 w-16 rounded border border-line bg-surface px-1.5 text-[10px]"
          />
        </label>
      )}

      {computed.ok && computed.css ? (
        <div className="space-y-1 rounded border border-rule bg-surface p-1.5">
          <code className="block break-all text-[10px] text-ink">{computed.css}</code>
          {previewAtViewport !== null && (
            <div className="text-[9px] text-subtle">
              At {viewportWidth}px viewport: <strong className="text-brand">{Math.round(previewAtViewport * 100) / 100}px</strong>
            </div>
          )}
        </div>
      ) : (
        <p className="text-[10px] text-negative">{computed.reason}</p>
      )}

      {currentValue && currentValue.includes('clamp(') && (
        <div className="text-[9px] text-subtle">
          Current: <code className="text-ink">{currentValue}</code>
        </div>
      )}

      <div className="flex justify-end gap-1.5">
        {onClear && currentValue && (
          <button
            type="button"
            onClick={onClear}
            className="rounded border border-line bg-surface px-2 py-1 text-[10px] text-subtle hover:text-ink"
          >
            Reset
          </button>
        )}
        <button
          type="button"
          disabled={!computed.ok || !computed.css}
          onClick={() => computed.css && onApply(computed.css)}
          className="rounded bg-brand px-2.5 py-1 text-[10px] font-medium text-white disabled:opacity-40"
        >
          Apply Fluid Value
        </button>
      </div>
    </div>
  );
}
