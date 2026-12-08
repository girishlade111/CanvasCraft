"use client";

import { useMemo } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import type { BoxShadowItem } from '@/editor/styles/types/style-types';
import {
  parseBoxShadows,
  serializeBoxShadows,
} from '@/editor/styles/validation/style-validator';
import { ColorTokenControl } from '@/editor/inspector/style/controls/style-controls';
import type { StyleSectionProps } from '@/editor/inspector/style/types';

const SHADOW_PRESETS: Array<{ label: string; value: string }> = [
  { label: 'Subtle', value: '0px 1px 3px 0px rgba(0,0,0,0.06)' },
  { label: 'Small', value: '0px 2px 8px 0px rgba(0,0,0,0.08)' },
  { label: 'Medium', value: '0px 8px 20px -2px rgba(0,0,0,0.10)' },
  { label: 'Large', value: '0px 16px 36px -4px rgba(0,0,0,0.14)' },
  { label: 'XL', value: '0px 24px 48px -8px rgba(0,0,0,0.18)' },
  { label: 'Inset', value: 'inset 0px 2px 6px 0px rgba(0,0,0,0.12)' },
];

export function ShadowsSection({
  styles,
  tokens,
  onChangeStyle,
  onPreviewStyle,
}: StyleSectionProps) {
  const shadows = useMemo(() => parseBoxShadows(styles.boxShadow), [styles.boxShadow]);

  const commit = (next: BoxShadowItem[], previewOnly = false) => {
    const serialized = serializeBoxShadows(next);
    if (previewOnly) onPreviewStyle({ boxShadow: serialized || 'none' });
    else onChangeStyle({ boxShadow: serialized });
  };

  const addShadow = () => {
    commit([
      ...shadows,
      {
        id: `sh-${Date.now().toString(36)}`,
        enabled: true,
        inset: false,
        x: 0,
        y: 8,
        blur: 24,
        spread: 0,
        color: 'rgba(15, 23, 42, 0.12)',
      },
    ]);
  };

  const moveShadow = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= shadows.length) return;
    const next = [...shadows];
    [next[idx], next[target]] = [next[target], next[idx]];
    commit(next);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-ink">Box Shadows ({shadows.length})</span>
        <button
          type="button"
          onClick={addShadow}
          className="inline-flex h-6 items-center gap-1 rounded border border-line bg-surface px-1.5 text-[10px] text-ink hover:bg-soft"
        >
          <Plus className="h-3 w-3" /> Add Shadow
        </button>
      </div>

      <div className="flex flex-wrap gap-1">
        {SHADOW_PRESETS.map((sp) => (
          <button
            key={sp.label}
            type="button"
            onClick={() => onChangeStyle({ boxShadow: sp.value })}
            className="rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] text-subtle hover:text-ink"
          >
            {sp.label}
          </button>
        ))}
        {shadows.length > 0 && (
          <button
            type="button"
            onClick={() => onChangeStyle({ boxShadow: '' })}
            className="rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] text-negative hover:bg-raised"
          >
            Clear
          </button>
        )}
      </div>

      {shadows.map((sh, idx) => (
        <div key={sh.id || idx} className="space-y-2 rounded-md border border-line bg-raised/50 p-2">
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink">
              <input
                type="checkbox"
                checked={sh.inset}
                onChange={(e) =>
                  commit(shadows.map((s, i) => (i === idx ? { ...s, inset: e.target.checked } : s)))
                }
                className="h-3.5 w-3.5 accent-brand"
              />
              <span>Inset (#{idx + 1})</span>
            </label>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => moveShadow(idx, -1)}
                className="p-0.5 text-subtle hover:text-ink disabled:opacity-30"
              >
                <ArrowUp className="h-3 w-3" />
              </button>
              <button
                type="button"
                disabled={idx === shadows.length - 1}
                onClick={() => moveShadow(idx, 1)}
                className="p-0.5 text-subtle hover:text-ink disabled:opacity-30"
              >
                <ArrowDown className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() =>
                  commit(shadows.map((s, i) => (i === idx ? { ...s, enabled: !s.enabled } : s)))
                }
                className="p-0.5 text-subtle hover:text-ink"
              >
                {sh.enabled ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={() => commit(shadows.filter((_, i) => i !== idx))}
                className="p-0.5 text-subtle hover:text-negative"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1">
            {(
              [
                ['X', 'x', -200, 200],
                ['Y', 'y', -200, 200],
                ['Blur', 'blur', 0, 300],
                ['Spread', 'spread', -100, 100],
              ] as const
            ).map(([lbl, field, minVal, maxVal]) => (
              <label key={field} className="space-y-0.5">
                <span className="block text-[9px] text-subtle">{lbl}</span>
                <input
                  type="number"
                  min={minVal}
                  max={maxVal}
                  value={sh[field]}
                  onChange={(e) => {
                    const num = Math.max(minVal, Math.min(maxVal, Number(e.target.value) || 0));
                    commit(shadows.map((s, i) => (i === idx ? { ...s, [field]: num } : s)));
                  }}
                  className="h-6 w-full rounded border border-line bg-surface px-1 text-[10px]"
                />
              </label>
            ))}
          </div>

          <ColorTokenControl
            label="Shadow Color"
            value={sh.color}
            tokens={tokens}
            onChange={(c) => commit(shadows.map((s, i) => (i === idx ? { ...s, color: c } : s)))}
            onPreview={(c) =>
              commit(
                shadows.map((s, i) => (i === idx ? { ...s, color: c } : s)),
                true
              )
            }
          />
        </div>
      ))}
    </div>
  );
}
