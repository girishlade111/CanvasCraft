"use client";

import { useMemo } from 'react';
import { Pause, Play, Plus, RotateCw, Trash2 } from 'lucide-react';
import type {
  AnimationType,
  CssAnimationSpec,
  HoverEffectType,
} from '@/lib/editor-types';
import type {
  CssAnimationPreset,
  TransitionItem,
} from '@/editor/styles/types/style-types';
import {
  CSS_ANIMATION_PRESETS,
  getPresetKeyframes,
} from '@/editor/styles/animation/animation-presets';
import {
  parseTransitions,
  serializeTransitions,
} from '@/editor/styles/validation/style-validator';
import {
  CssKeywordSelect,
  CssSegmentedButtons,
} from '@/editor/inspector/style/controls/style-controls';
import type { StyleSectionProps } from '@/editor/inspector/style/types';

const TRANSITION_PROPERTIES = [
  { value: 'all', label: 'All Properties' },
  { value: 'opacity', label: 'Opacity' },
  { value: 'transform', label: 'Transform' },
  { value: 'background-color', label: 'Background Color' },
  { value: 'color', label: 'Text Color' },
  { value: 'border-color', label: 'Border Color' },
  { value: 'border-radius', label: 'Border Radius' },
  { value: 'box-shadow', label: 'Box Shadow' },
  { value: 'filter', label: 'Filter' },
];

const TIMING_OPTIONS = [
  { value: 'ease', label: 'Ease' },
  { value: 'linear', label: 'Linear' },
  { value: 'ease-in', label: 'Ease In' },
  { value: 'ease-out', label: 'Ease Out' },
  { value: 'ease-in-out', label: 'Ease In Out' },
  { value: 'cubic-bezier(0.2, 0.7, 0.3, 1)', label: 'Studio Crisp' },
];

export function InteractionsSection({
  block,
  styles,
  breakpointId,
  breakpointLabel,
  onChangeStyle,
  onUpdateLegacyAnimation,
  onUpdateCssAnimation,
  onUpdateResponsiveAnimation,
}: StyleSectionProps & {
  onUpdateLegacyAnimation: (patch: Partial<NonNullable<typeof block.animation>>) => void;
  onUpdateCssAnimation: (spec: CssAnimationSpec | undefined) => void;
  onUpdateResponsiveAnimation?: (
    override: { enabled?: boolean; durationMs?: number; delayMs?: number } | undefined
  ) => void;
}) {
  const transitions = useMemo(() => parseTransitions(styles.transition), [styles.transition]);

  const commitTransitions = (next: TransitionItem[]) => {
    onChangeStyle({ transition: serializeTransitions(next) });
  };

  const cssAnim: CssAnimationSpec = block.cssAnimation || {
    id: `anim-${block.id}`,
    name: 'Animation',
    preset: 'none',
    durationMs: 500,
    delayMs: 0,
    iterationCount: 1,
    direction: 'normal',
    fillMode: 'both',
    timingFunction: 'ease',
    playState: 'running',
  };

  const updateAnim = (patch: Partial<CssAnimationSpec>) => {
    onUpdateCssAnimation({ ...cssAnim, ...patch });
  };

  const replayAnimation = () => {
    const nextId = `anim-${Date.now().toString(36)}`;
    onUpdateCssAnimation({ ...cssAnim, id: nextId, playState: 'running' });
  };

  return (
    <div className="space-y-3">
      {/* CSS Transitions */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-ink">
            CSS Transitions ({transitions.length})
          </span>
          <button
            type="button"
            onClick={() =>
              commitTransitions([
                ...transitions,
                {
                  id: `tr-${Date.now().toString(36)}`,
                  property: 'all',
                  durationMs: 220,
                  delayMs: 0,
                  timing: 'ease',
                },
              ])
            }
            className="inline-flex h-6 items-center gap-1 rounded border border-line bg-surface px-1.5 text-[10px] text-ink hover:bg-soft"
          >
            <Plus className="h-3 w-3" /> Add
          </button>
        </div>

        {transitions.map((tr, idx) => (
          <div key={tr.id || idx} className="space-y-1.5 rounded-md border border-line bg-raised/50 p-2">
            <div className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
                <CssKeywordSelect
                  label=""
                  value={tr.property}
                  options={TRANSITION_PROPERTIES}
                  onChange={(property) =>
                    commitTransitions(transitions.map((t, i) => (i === idx ? { ...t, property } : t)))
                  }
                />
              </div>
              <button
                type="button"
                aria-label={`Remove transition ${idx + 1}`}
                onClick={() => commitTransitions(transitions.filter((_, i) => i !== idx))}
                className="p-1 text-subtle hover:text-negative"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1">
              <label className="space-y-0.5">
                <span className="text-[9px] text-subtle">Duration (ms)</span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  step={20}
                  value={tr.durationMs}
                  onChange={(e) =>
                    commitTransitions(
                      transitions.map((t, i) =>
                        i === idx ? { ...t, durationMs: Math.max(0, Number(e.target.value) || 0) } : t
                      )
                    )
                  }
                  className="h-6 w-full rounded border border-line bg-surface px-1 text-[10px]"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[9px] text-subtle">Delay (ms)</span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  step={20}
                  value={tr.delayMs}
                  onChange={(e) =>
                    commitTransitions(
                      transitions.map((t, i) =>
                        i === idx ? { ...t, delayMs: Math.max(0, Number(e.target.value) || 0) } : t
                      )
                    )
                  }
                  className="h-6 w-full rounded border border-line bg-surface px-1 text-[10px]"
                />
              </label>
              <CssKeywordSelect
                label="Timing"
                value={tr.timing}
                options={TIMING_OPTIONS}
                onChange={(timing) =>
                  commitTransitions(transitions.map((t, i) => (i === idx ? { ...t, timing } : t)))
                }
              />
            </div>
          </div>
        ))}
      </div>

      {/* Keyframe CSS Animations */}
      <div className="space-y-2 border-t border-rule pt-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-ink">CSS Keyframe Animation</span>
          {cssAnim.preset !== 'none' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                title={cssAnim.playState === 'paused' ? 'Play' : 'Pause'}
                onClick={() =>
                  updateAnim({ playState: cssAnim.playState === 'paused' ? 'running' : 'paused' })
                }
                className="rounded border border-line bg-surface p-1 text-subtle hover:text-ink"
              >
                {cssAnim.playState === 'paused' ? (
                  <Play className="h-3 w-3" />
                ) : (
                  <Pause className="h-3 w-3" />
                )}
              </button>
              <button
                type="button"
                title="Replay animation"
                onClick={replayAnimation}
                className="rounded border border-line bg-surface p-1 text-subtle hover:text-ink"
              >
                <RotateCw className="h-3 w-3" />
              </button>
              <button
                type="button"
                title="Remove animation"
                onClick={() => onUpdateCssAnimation(undefined)}
                className="rounded border border-line bg-surface p-1 text-subtle hover:text-negative"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        <CssKeywordSelect
          label="Animation Preset"
          value={cssAnim.preset}
          options={[
            ...CSS_ANIMATION_PRESETS.map((p) => ({ value: p.id, label: p.label })),
            { value: 'custom', label: 'Custom Keyframes' },
          ]}
          onChange={(preset) => {
            const p = preset as CssAnimationPreset;
            if (p === 'none') {
              onUpdateCssAnimation(undefined);
              return;
            }
            const found = CSS_ANIMATION_PRESETS.find((item) => item.id === p);
            updateAnim({
              preset: p,
              durationMs: found?.defaultDurationMs ?? cssAnim.durationMs,
              keyframes: p === 'custom' ? (cssAnim.keyframes?.length ? cssAnim.keyframes : getPresetKeyframes('fade-in')) : undefined,
            });
          }}
        />

        {cssAnim.preset !== 'none' && (
          <div className="space-y-2 rounded-md border border-rule bg-raised/40 p-2">
            <div className="grid grid-cols-2 gap-1.5">
              <label className="space-y-0.5">
                <span className="text-[10px] text-subtle">Duration (ms)</span>
                <input
                  type="number"
                  min={50}
                  max={60000}
                  step={50}
                  value={cssAnim.durationMs}
                  onChange={(e) => updateAnim({ durationMs: Math.max(50, Number(e.target.value) || 500) })}
                  className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px]"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-subtle">Delay (ms)</span>
                <input
                  type="number"
                  min={0}
                  max={60000}
                  step={50}
                  value={cssAnim.delayMs}
                  onChange={(e) => updateAnim({ delayMs: Math.max(0, Number(e.target.value) || 0) })}
                  className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <div className="space-y-0.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-subtle">Iterations</span>
                  <label className="inline-flex items-center gap-1 text-[10px] text-ink">
                    <input
                      type="checkbox"
                      checked={cssAnim.iterationCount === 'infinite'}
                      onChange={(e) => updateAnim({ iterationCount: e.target.checked ? 'infinite' : 1 })}
                      className="h-3 w-3 accent-brand"
                    />
                    Loop
                  </label>
                </div>
                {cssAnim.iterationCount !== 'infinite' && (
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={cssAnim.iterationCount}
                    onChange={(e) => updateAnim({ iterationCount: Math.max(1, Number(e.target.value) || 1) })}
                    className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px]"
                  />
                )}
              </div>
              <CssKeywordSelect
                label="Timing"
                value={cssAnim.timingFunction}
                options={TIMING_OPTIONS}
                onChange={(timingFunction) => updateAnim({ timingFunction })}
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <CssKeywordSelect
                label="Direction"
                value={cssAnim.direction}
                options={[
                  { value: 'normal', label: 'Normal' },
                  { value: 'reverse', label: 'Reverse' },
                  { value: 'alternate', label: 'Alternate' },
                  { value: 'alternate-reverse', label: 'Alt Reverse' },
                ]}
                onChange={(direction) =>
                  updateAnim({ direction: direction as CssAnimationSpec['direction'] })
                }
              />
              <CssKeywordSelect
                label="Fill Mode"
                value={cssAnim.fillMode}
                options={[
                  { value: 'both', label: 'Both' },
                  { value: 'forwards', label: 'Forwards' },
                  { value: 'backwards', label: 'Backwards' },
                  { value: 'none', label: 'None' },
                ]}
                onChange={(fillMode) =>
                  updateAnim({ fillMode: fillMode as CssAnimationSpec['fillMode'] })
                }
              />
            </div>

            {cssAnim.preset === 'custom' && (
              <div className="space-y-1.5 border-t border-rule pt-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-medium text-ink">Keyframes</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateAnim({
                        keyframes: [
                          ...(cssAnim.keyframes || []),
                          { offset: 50, opacity: 0.7, translateY: '8px', scale: 1 },
                        ],
                      })
                    }
                    className="rounded border border-line bg-surface px-1.5 py-0.5 text-[10px]"
                  >
                    + Step
                  </button>
                </div>
                {(cssAnim.keyframes || []).map((kf, kIdx) => (
                  <div key={kIdx} className="grid grid-cols-4 gap-1 rounded border border-line bg-surface p-1">
                    <label className="space-y-0.5">
                      <span className="text-[9px] text-subtle">%</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={kf.offset}
                        onChange={(e) => {
                          const steps = (cssAnim.keyframes || []).map((s, i) =>
                            i === kIdx ? { ...s, offset: Math.max(0, Math.min(100, Number(e.target.value) || 0)) } : s
                          );
                          updateAnim({ keyframes: steps });
                        }}
                        className="h-6 w-full rounded border border-line px-1 text-[10px]"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[9px] text-subtle">Opacity</span>
                      <input
                        type="number"
                        min={0}
                        max={1}
                        step={0.1}
                        value={kf.opacity ?? 1}
                        onChange={(e) => {
                          const steps = (cssAnim.keyframes || []).map((s, i) =>
                            i === kIdx ? { ...s, opacity: Math.max(0, Math.min(1, Number(e.target.value))) } : s
                          );
                          updateAnim({ keyframes: steps });
                        }}
                        className="h-6 w-full rounded border border-line px-1 text-[10px]"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[9px] text-subtle">Y</span>
                      <input
                        value={kf.translateY ?? '0px'}
                        onChange={(e) => {
                          const steps = (cssAnim.keyframes || []).map((s, i) =>
                            i === kIdx ? { ...s, translateY: e.target.value } : s
                          );
                          updateAnim({ keyframes: steps });
                        }}
                        className="h-6 w-full rounded border border-line px-1 text-[10px]"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[9px] text-subtle">Scale</span>
                      <input
                        type="number"
                        step={0.05}
                        min={0}
                        max={3}
                        value={kf.scale ?? 1}
                        onChange={(e) => {
                          const steps = (cssAnim.keyframes || []).map((s, i) =>
                            i === kIdx ? { ...s, scale: Number(e.target.value) || 1 } : s
                          );
                          updateAnim({ keyframes: steps });
                        }}
                        className="h-6 w-full rounded border border-line px-1 text-[10px]"
                      />
                    </label>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {breakpointId && breakpointId !== 'desktop' && onUpdateResponsiveAnimation && (
          <div className="space-y-1.5 border-t border-rule pt-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-medium text-ink">
                Breakpoint Override ({breakpointLabel || breakpointId})
              </span>
              {block.responsiveAnimation?.[breakpointId] && (
                <button
                  type="button"
                  onClick={() => onUpdateResponsiveAnimation(undefined)}
                  className="text-[10px] text-subtle hover:text-ink"
                >
                  Reset
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'inherit', label: 'Inherit' },
                  { id: 'enable', label: 'Enable' },
                  { id: 'disable', label: 'Disable' },
                ] as const
              ).map((opt) => {
                const curr = block.responsiveAnimation?.[breakpointId]?.enabled;
                const active =
                  (opt.id === 'inherit' && curr === undefined) ||
                  (opt.id === 'enable' && curr === true) ||
                  (opt.id === 'disable' && curr === false);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      const prev = block.responsiveAnimation?.[breakpointId] || {};
                      if (opt.id === 'inherit') {
                        const { enabled: _ignored, ...rest } = prev;
                        onUpdateResponsiveAnimation(
                          Object.keys(rest).length > 0 ? rest : undefined
                        );
                      } else {
                        onUpdateResponsiveAnimation({
                          ...prev,
                          enabled: opt.id === 'enable',
                        });
                      }
                    }}
                    className={`rounded border py-1 text-[10px] ${
                      active
                        ? 'border-brand bg-soft font-medium text-ink'
                        : 'border-line text-subtle hover:text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <label className="space-y-0.5 text-[10px] text-subtle">
                <span>Duration (ms)</span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={block.responsiveAnimation?.[breakpointId]?.durationMs ?? ''}
                  placeholder="Inherit"
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    const prev = block.responsiveAnimation?.[breakpointId] || {};
                    if (!raw) {
                      const { durationMs: _d, ...rest } = prev;
                      onUpdateResponsiveAnimation(
                        Object.keys(rest).length > 0 ? rest : undefined
                      );
                    } else {
                      const num = Math.max(0, Math.min(10000, Number(raw) || 0));
                      onUpdateResponsiveAnimation({ ...prev, durationMs: num });
                    }
                  }}
                  className="h-6 w-full rounded border border-line bg-surface px-1.5 text-[10px] text-ink"
                />
              </label>
              <label className="space-y-0.5 text-[10px] text-subtle">
                <span>Delay (ms)</span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={block.responsiveAnimation?.[breakpointId]?.delayMs ?? ''}
                  placeholder="Inherit"
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    const prev = block.responsiveAnimation?.[breakpointId] || {};
                    if (!raw) {
                      const { delayMs: _dl, ...rest } = prev;
                      onUpdateResponsiveAnimation(
                        Object.keys(rest).length > 0 ? rest : undefined
                      );
                    } else {
                      const num = Math.max(0, Math.min(10000, Number(raw) || 0));
                      onUpdateResponsiveAnimation({ ...prev, delayMs: num });
                    }
                  }}
                  className="h-6 w-full rounded border border-line bg-surface px-1.5 text-[10px] text-ink"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Scroll / Entrance Legacy Compatibility */}
      <details className="rounded border border-rule p-2">
        <summary className="cursor-pointer text-[11px] font-medium text-ink">
          Scroll Reveal &amp; Quick Hover
        </summary>
        <div className="mt-2 space-y-2">
          <CssSegmentedButtons
            label="Entrance Motion"
            value={block.animation?.type || 'none'}
            options={[
              { value: 'none', label: 'None' },
              { value: 'fade-in', label: 'Fade' },
              { value: 'fade-up', label: 'Fade Up' },
              { value: 'reveal-scroll', label: 'Scroll Reveal' },
            ]}
            onChange={(v) => onUpdateLegacyAnimation({ type: v as AnimationType })}
          />
          <CssSegmentedButtons
            label="Quick Hover"
            value={block.animation?.hover || 'none'}
            options={[
              { value: 'none', label: 'None' },
              { value: 'lift', label: 'Lift' },
              { value: 'scale', label: 'Scale' },
              { value: 'glow', label: 'Glow' },
            ]}
            onChange={(v) => onUpdateLegacyAnimation({ hover: v as HoverEffectType })}
          />
        </div>
      </details>

      {/* Cursor */}
      <CssKeywordSelect
        label="Cursor"
        value={String(styles.cursor || '')}
        options={[
          { value: 'auto', label: 'Auto' },
          { value: 'default', label: 'Default' },
          { value: 'pointer', label: 'Pointer' },
          { value: 'text', label: 'Text' },
          { value: 'grab', label: 'Grab' },
          { value: 'not-allowed', label: 'Not Allowed' },
        ]}
        onChange={(v) => onChangeStyle({ cursor: v })}
      />
    </div>
  );
}
