"use client";

import { useState } from 'react';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { parseBoxSides } from '@/editor/styles/validation/style-validator';
import {
  CssUnitField,
  LinkedToggleButton,
} from '@/editor/inspector/style/controls/style-controls';
import { FluidValueEditor } from '@/editor/inspector/responsive/controls/fluid-value-editor';
import type { StyleSectionProps } from '@/editor/inspector/style/types';

type BoxLinkMode = 'independent' | 'axis' | 'all';

export function SpacingBoxModelSection({
  styles,
  tokens,
  viewportWidth,
  measuredRect,
  getSource,
  onChangeStyle,
  onPreviewStyle,
  onCommitPreview,
  onCancelPreview,
  onResetKey,
}: StyleSectionProps) {
  const [marginMode, setMarginMode] = useState<BoxLinkMode>('independent');
  const [paddingMode, setPaddingMode] = useState<BoxLinkMode>('independent');
  const [showFluidSpacing, setShowFluidSpacing] = useState(false);
  const [fluidSpacingTarget, setFluidSpacingTarget] = useState<'padding' | 'margin' | 'gap'>('padding');

  const marginShorthand = parseBoxSides(styles.margin);
  const paddingShorthand = parseBoxSides(styles.padding);

  const mTop = String(styles.marginTop ?? marginShorthand.top ?? '');
  const mRight = String(styles.marginRight ?? marginShorthand.right ?? '');
  const mBottom = String(styles.marginBottom ?? marginShorthand.bottom ?? '');
  const mLeft = String(styles.marginLeft ?? marginShorthand.left ?? '');

  const pTop = String(styles.paddingTop ?? paddingShorthand.top ?? '');
  const pRight = String(styles.paddingRight ?? paddingShorthand.right ?? '');
  const pBottom = String(styles.paddingBottom ?? paddingShorthand.bottom ?? '');
  const pLeft = String(styles.paddingLeft ?? paddingShorthand.left ?? '');

  const buildPatch = (
    kind: 'margin' | 'padding',
    side: 'Top' | 'Right' | 'Bottom' | 'Left',
    val: string,
    mode: BoxLinkMode
  ) => {
    const baseExpand =
      kind === 'margin'
        ? {
            margin: '',
            marginTop: mTop,
            marginRight: mRight,
            marginBottom: mBottom,
            marginLeft: mLeft,
          }
        : {
            padding: '',
            paddingTop: pTop,
            paddingRight: pRight,
            paddingBottom: pBottom,
            paddingLeft: pLeft,
          };

    if (mode === 'all') {
      return {
        ...baseExpand,
        [`${kind}Top`]: val,
        [`${kind}Right`]: val,
        [`${kind}Bottom`]: val,
        [`${kind}Left`]: val,
      };
    }
    if (mode === 'axis') {
      if (side === 'Top' || side === 'Bottom') {
        return { ...baseExpand, [`${kind}Top`]: val, [`${kind}Bottom`]: val };
      }
      return { ...baseExpand, [`${kind}Right`]: val, [`${kind}Left`]: val };
    }
    return { ...baseExpand, [`${kind}${side}`]: val };
  };

  const resetSpacing = (kind: 'margin' | 'padding') => {
    onChangeStyle({
      [kind]: '',
      [`${kind}Top`]: '',
      [`${kind}Right`]: '',
      [`${kind}Bottom`]: '',
      [`${kind}Left`]: '',
    });
  };

  const cycleMode = (curr: BoxLinkMode): BoxLinkMode =>
    curr === 'independent' ? 'axis' : curr === 'axis' ? 'all' : 'independent';

  const borderSummary =
    styles.borderTopWidth || styles.borderWidth || styles.border
      ? String(styles.borderTopWidth || styles.borderWidth || '1px')
      : '0';

  const contentLabel = measuredRect
    ? `${Math.round(measuredRect.width)} x ${Math.round(measuredRect.height)}`
    : 'auto';

  return (
    <div className="space-y-3">
      {/* Interactive Visual Box Model */}
      <div className="rounded-lg border border-line bg-amber-50/40 p-2 text-center">
        <div className="mb-1 flex items-center justify-between px-1">
          <span className="text-[10px] font-medium uppercase tracking-wider text-amber-900/75">
            Margin
          </span>
          <button
            type="button"
            onClick={() => resetSpacing('margin')}
            title="Reset all margins"
            className="inline-flex items-center gap-0.5 text-[10px] text-subtle hover:text-ink"
          >
            <RotateCcw className="h-2.5 w-2.5" /> Reset
          </button>
        </div>

        {/* Margin Top */}
        <div className="mx-auto mb-1.5 w-24">
          <input
            aria-label="Margin Top"
            value={mTop}
            placeholder="0"
            onChange={(e) => onChangeStyle(buildPatch('margin', 'Top', e.target.value, marginMode))}
            className="h-5 w-full rounded border border-amber-200 bg-surface px-1 text-center text-[10px] text-ink outline-none focus:border-brand"
          />
        </div>

        <div className="flex items-center gap-1">
          {/* Margin Left */}
          <input
            aria-label="Margin Left"
            value={mLeft}
            placeholder="0"
            onChange={(e) => onChangeStyle(buildPatch('margin', 'Left', e.target.value, marginMode))}
            className="h-5 w-11 shrink-0 rounded border border-amber-200 bg-surface px-1 text-center text-[10px] text-ink outline-none focus:border-brand"
          />

          {/* Border + Padding Box */}
          <div className="flex-1 rounded border border-line bg-emerald-50/50 p-1.5">
            <div className="mb-1 flex items-center justify-between px-1">
              <span className="text-[9px] font-medium uppercase tracking-wider text-emerald-900/75">
                Padding (b: {borderSummary})
              </span>
              <button
                type="button"
                onClick={() => resetSpacing('padding')}
                title="Reset all padding"
                className="text-[9px] text-subtle hover:text-ink"
              >
                Reset
              </button>
            </div>

            <div className="mx-auto mb-1 w-20">
              <input
                aria-label="Padding Top"
                value={pTop}
                placeholder="0"
                onChange={(e) =>
                  onChangeStyle(buildPatch('padding', 'Top', e.target.value, paddingMode))
                }
                className="h-5 w-full rounded border border-emerald-200 bg-surface px-1 text-center text-[10px] text-ink outline-none focus:border-brand"
              />
            </div>

            <div className="flex items-center gap-1">
              <input
                aria-label="Padding Left"
                value={pLeft}
                placeholder="0"
                onChange={(e) =>
                  onChangeStyle(buildPatch('padding', 'Left', e.target.value, paddingMode))
                }
                className="h-5 w-10 shrink-0 rounded border border-emerald-200 bg-surface px-1 text-center text-[10px] text-ink outline-none focus:border-brand"
              />
              <div className="flex h-7 flex-1 items-center justify-center rounded border border-dashed border-brand/40 bg-surface px-1 text-[10px] font-medium text-brand">
                {contentLabel}
              </div>
              <input
                aria-label="Padding Right"
                value={pRight}
                placeholder="0"
                onChange={(e) =>
                  onChangeStyle(buildPatch('padding', 'Right', e.target.value, paddingMode))
                }
                className="h-5 w-10 shrink-0 rounded border border-emerald-200 bg-surface px-1 text-center text-[10px] text-ink outline-none focus:border-brand"
              />
            </div>

            <div className="mx-auto mt-1 w-20">
              <input
                aria-label="Padding Bottom"
                value={pBottom}
                placeholder="0"
                onChange={(e) =>
                  onChangeStyle(buildPatch('padding', 'Bottom', e.target.value, paddingMode))
                }
                className="h-5 w-full rounded border border-emerald-200 bg-surface px-1 text-center text-[10px] text-ink outline-none focus:border-brand"
              />
            </div>
          </div>

          {/* Margin Right */}
          <input
            aria-label="Margin Right"
            value={mRight}
            placeholder="0"
            onChange={(e) => onChangeStyle(buildPatch('margin', 'Right', e.target.value, marginMode))}
            className="h-5 w-11 shrink-0 rounded border border-amber-200 bg-surface px-1 text-center text-[10px] text-ink outline-none focus:border-brand"
          />
        </div>

        {/* Margin Bottom */}
        <div className="mx-auto mt-1.5 w-24">
          <input
            aria-label="Margin Bottom"
            value={mBottom}
            placeholder="0"
            onChange={(e) => onChangeStyle(buildPatch('margin', 'Bottom', e.target.value, marginMode))}
            className="h-5 w-full rounded border border-amber-200 bg-surface px-1 text-center text-[10px] text-ink outline-none focus:border-brand"
          />
        </div>
      </div>

      {/* Detailed Unit-Aware Margin Controls */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-ink">
            Margin ({marginMode === 'all' ? 'All' : marginMode === 'axis' ? 'X / Y' : '4 sides'})
          </span>
          <LinkedToggleButton
            linked={marginMode !== 'independent'}
            label="Cycle margin link mode"
            onToggle={() => setMarginMode(cycleMode)}
          />
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <CssUnitField
            label="Top"
            propKey="marginTop"
            value={mTop}
            allowedUnits={['px', '%', 'rem', 'em', 'vw', 'vh']}
            allowedKeywords={['auto']}
            allowNegative
            min={-2000}
            max={2000}
            placeholder="0"
            tokens={tokens}
            tokenCategory="spacing"
            source={getSource('marginTop')}
            onChange={(v) => onChangeStyle(buildPatch('margin', 'Top', v, marginMode))}
            onPreview={(v) => onPreviewStyle(buildPatch('margin', 'Top', v, marginMode))}
            onCommitPreview={(v) => onCommitPreview(buildPatch('margin', 'Top', v, marginMode))}
            onCancelPreview={onCancelPreview}
            onReset={() => onResetKey('marginTop')}
          />
          <CssUnitField
            label="Right"
            propKey="marginRight"
            value={mRight}
            allowedUnits={['px', '%', 'rem', 'em', 'vw', 'vh']}
            allowedKeywords={['auto']}
            allowNegative
            min={-2000}
            max={2000}
            placeholder="auto"
            tokens={tokens}
            tokenCategory="spacing"
            source={getSource('marginRight')}
            onChange={(v) => onChangeStyle(buildPatch('margin', 'Right', v, marginMode))}
            onPreview={(v) => onPreviewStyle(buildPatch('margin', 'Right', v, marginMode))}
            onCommitPreview={(v) => onCommitPreview(buildPatch('margin', 'Right', v, marginMode))}
            onCancelPreview={onCancelPreview}
            onReset={() => onResetKey('marginRight')}
          />
          <CssUnitField
            label="Bottom"
            propKey="marginBottom"
            value={mBottom}
            allowedUnits={['px', '%', 'rem', 'em', 'vw', 'vh']}
            allowedKeywords={['auto']}
            allowNegative
            min={-2000}
            max={2000}
            placeholder="0"
            tokens={tokens}
            tokenCategory="spacing"
            source={getSource('marginBottom')}
            onChange={(v) => onChangeStyle(buildPatch('margin', 'Bottom', v, marginMode))}
            onPreview={(v) => onPreviewStyle(buildPatch('margin', 'Bottom', v, marginMode))}
            onCommitPreview={(v) => onCommitPreview(buildPatch('margin', 'Bottom', v, marginMode))}
            onCancelPreview={onCancelPreview}
            onReset={() => onResetKey('marginBottom')}
          />
          <CssUnitField
            label="Left"
            propKey="marginLeft"
            value={mLeft}
            allowedUnits={['px', '%', 'rem', 'em', 'vw', 'vh']}
            allowedKeywords={['auto']}
            allowNegative
            min={-2000}
            max={2000}
            placeholder="auto"
            tokens={tokens}
            tokenCategory="spacing"
            source={getSource('marginLeft')}
            onChange={(v) => onChangeStyle(buildPatch('margin', 'Left', v, marginMode))}
            onPreview={(v) => onPreviewStyle(buildPatch('margin', 'Left', v, marginMode))}
            onCommitPreview={(v) => onCommitPreview(buildPatch('margin', 'Left', v, marginMode))}
            onCancelPreview={onCancelPreview}
            onReset={() => onResetKey('marginLeft')}
          />
        </div>
      </div>

      {/* Detailed Unit-Aware Padding Controls */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-ink">
            Padding ({paddingMode === 'all' ? 'All' : paddingMode === 'axis' ? 'X / Y' : '4 sides'})
          </span>
          <LinkedToggleButton
            linked={paddingMode !== 'independent'}
            label="Cycle padding link mode"
            onToggle={() => setPaddingMode(cycleMode)}
          />
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <CssUnitField
            label="Top"
            propKey="paddingTop"
            value={pTop}
            allowedUnits={['px', '%', 'rem', 'em', 'vw', 'vh']}
            allowedKeywords={[]}
            allowNegative={false}
            min={0}
            max={2000}
            placeholder="0"
            tokens={tokens}
            tokenCategory="spacing"
            source={getSource('paddingTop')}
            onChange={(v) => onChangeStyle(buildPatch('padding', 'Top', v, paddingMode))}
            onPreview={(v) => onPreviewStyle(buildPatch('padding', 'Top', v, paddingMode))}
            onCommitPreview={(v) => onCommitPreview(buildPatch('padding', 'Top', v, paddingMode))}
            onCancelPreview={onCancelPreview}
            onReset={() => onResetKey('paddingTop')}
          />
          <CssUnitField
            label="Right"
            propKey="paddingRight"
            value={pRight}
            allowedUnits={['px', '%', 'rem', 'em', 'vw', 'vh']}
            allowedKeywords={[]}
            allowNegative={false}
            min={0}
            max={2000}
            placeholder="0"
            tokens={tokens}
            tokenCategory="spacing"
            source={getSource('paddingRight')}
            onChange={(v) => onChangeStyle(buildPatch('padding', 'Right', v, paddingMode))}
            onPreview={(v) => onPreviewStyle(buildPatch('padding', 'Right', v, paddingMode))}
            onCommitPreview={(v) => onCommitPreview(buildPatch('padding', 'Right', v, paddingMode))}
            onCancelPreview={onCancelPreview}
            onReset={() => onResetKey('paddingRight')}
          />
          <CssUnitField
            label="Bottom"
            propKey="paddingBottom"
            value={pBottom}
            allowedUnits={['px', '%', 'rem', 'em', 'vw', 'vh']}
            allowedKeywords={[]}
            allowNegative={false}
            min={0}
            max={2000}
            placeholder="0"
            tokens={tokens}
            tokenCategory="spacing"
            source={getSource('paddingBottom')}
            onChange={(v) => onChangeStyle(buildPatch('padding', 'Bottom', v, paddingMode))}
            onPreview={(v) => onPreviewStyle(buildPatch('padding', 'Bottom', v, paddingMode))}
            onCommitPreview={(v) => onCommitPreview(buildPatch('padding', 'Bottom', v, paddingMode))}
            onCancelPreview={onCancelPreview}
            onReset={() => onResetKey('paddingBottom')}
          />
          <CssUnitField
            label="Left"
            propKey="paddingLeft"
            value={pLeft}
            allowedUnits={['px', '%', 'rem', 'em', 'vw', 'vh']}
            allowedKeywords={[]}
            allowNegative={false}
            min={0}
            max={2000}
            placeholder="0"
            tokens={tokens}
            tokenCategory="spacing"
            source={getSource('paddingLeft')}
            onChange={(v) => onChangeStyle(buildPatch('padding', 'Left', v, paddingMode))}
            onPreview={(v) => onPreviewStyle(buildPatch('padding', 'Left', v, paddingMode))}
            onCommitPreview={(v) => onCommitPreview(buildPatch('padding', 'Left', v, paddingMode))}
            onCancelPreview={onCancelPreview}
            onReset={() => onResetKey('paddingLeft')}
          />
        </div>
      </div>

      <div className="space-y-1.5 border-t border-rule pt-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-medium uppercase tracking-wider text-subtle">
            Fluid Spacing
          </span>
          <button
            type="button"
            onClick={() => setShowFluidSpacing((v) => !v)}
            aria-expanded={showFluidSpacing}
            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] ${
              showFluidSpacing ? 'border-brand/50 bg-soft text-brand' : 'border-line text-subtle hover:text-ink'
            }`}
          >
            <SlidersHorizontal className="h-2.5 w-2.5" />
            {showFluidSpacing ? 'Hide' : 'Clamp Generator'}
          </button>
        </div>
        {showFluidSpacing && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1">
              {(['padding', 'margin', 'gap'] as const).map((prop) => (
                <button
                  key={prop}
                  type="button"
                  onClick={() => setFluidSpacingTarget(prop)}
                  className={`flex-1 rounded border py-0.5 text-[10px] ${
                    fluidSpacingTarget === prop
                      ? 'border-brand bg-soft font-medium text-ink'
                      : 'border-line text-subtle hover:text-ink'
                  }`}
                >
                  {prop}
                </button>
              ))}
            </div>
            <FluidValueEditor
              mode="spacing"
              currentValue={String(styles[fluidSpacingTarget] || '')}
              viewportWidth={viewportWidth}
              onApply={(css) => onChangeStyle({ [fluidSpacingTarget]: css })}
              onClear={() => onResetKey(fluidSpacingTarget)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
