"use client";

import {
  CssKeywordSelect,
  CssSegmentedButtons,
  CssUnitField,
} from '@/editor/inspector/style/controls/style-controls';
import type { StyleSectionProps } from '@/editor/inspector/style/types';

const OFFSET_UNITS = ['px', '%', 'rem', 'em', 'vw', 'vh'] as const;

export function PositionOverflowSection({
  styles,
  getSource,
  onChangeStyle,
  onPreviewStyle,
  onCommitPreview,
  onCancelPreview,
  onResetKey,
}: StyleSectionProps) {
  const position = String(styles.position || 'static');
  const isPositioned = position !== 'static';

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <CssKeywordSelect
          label="Position"
          value={position}
          source={getSource('position', 'static')}
          onReset={() => onResetKey('position')}
          options={[
            { value: 'static', label: 'Static (Flow)' },
            { value: 'relative', label: 'Relative' },
            { value: 'absolute', label: 'Absolute' },
            { value: 'fixed', label: 'Fixed' },
            { value: 'sticky', label: 'Sticky' },
          ]}
          onChange={(v) => onChangeStyle({ position: v })}
        />
        <CssUnitField
          label="Z-Index"
          propKey="zIndex"
          value={String(styles.zIndex ?? '')}
          allowedUnits={[]}
          allowedKeywords={['auto']}
          allowNegative
          min={-9999}
          max={9999}
          placeholder="auto"
          source={getSource('zIndex')}
          onChange={(v) => onChangeStyle({ zIndex: v })}
          onReset={() => onResetKey('zIndex')}
        />
      </div>

      {isPositioned && (
        <div className="space-y-2 rounded-md border border-rule p-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-ink">Offsets</span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => onChangeStyle({ top: '0px', right: '0px', bottom: '0px', left: '0px' })}
                className="rounded border border-line px-1.5 py-0.5 text-[10px] text-subtle hover:text-ink"
              >
                Fill
              </button>
              <button
                type="button"
                onClick={() => onChangeStyle({ top: '0px', left: '0px', right: '', bottom: '' })}
                className="rounded border border-line px-1.5 py-0.5 text-[10px] text-subtle hover:text-ink"
              >
                Top Left
              </button>
              <button
                type="button"
                onClick={() => onChangeStyle({ top: '', right: '', bottom: '', left: '' })}
                className="rounded border border-line px-1.5 py-0.5 text-[10px] text-subtle hover:text-ink"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <CssUnitField
              label="Top"
              propKey="top"
              value={String(styles.top || '')}
              allowedUnits={OFFSET_UNITS}
              allowedKeywords={['auto']}
              allowNegative
              min={-5000}
              max={5000}
              placeholder="auto"
              source={getSource('top')}
              onChange={(v) => onChangeStyle({ top: v })}
              onPreview={(v) => onPreviewStyle({ top: v })}
              onCommitPreview={(v) => onCommitPreview({ top: v })}
              onCancelPreview={onCancelPreview}
              onReset={() => onResetKey('top')}
            />
            <CssUnitField
              label="Right"
              propKey="right"
              value={String(styles.right || '')}
              allowedUnits={OFFSET_UNITS}
              allowedKeywords={['auto']}
              allowNegative
              min={-5000}
              max={5000}
              placeholder="auto"
              source={getSource('right')}
              onChange={(v) => onChangeStyle({ right: v })}
              onPreview={(v) => onPreviewStyle({ right: v })}
              onCommitPreview={(v) => onCommitPreview({ right: v })}
              onCancelPreview={onCancelPreview}
              onReset={() => onResetKey('right')}
            />
            <CssUnitField
              label="Bottom"
              propKey="bottom"
              value={String(styles.bottom || '')}
              allowedUnits={OFFSET_UNITS}
              allowedKeywords={['auto']}
              allowNegative
              min={-5000}
              max={5000}
              placeholder="auto"
              source={getSource('bottom')}
              onChange={(v) => onChangeStyle({ bottom: v })}
              onPreview={(v) => onPreviewStyle({ bottom: v })}
              onCommitPreview={(v) => onCommitPreview({ bottom: v })}
              onCancelPreview={onCancelPreview}
              onReset={() => onResetKey('bottom')}
            />
            <CssUnitField
              label="Left"
              propKey="left"
              value={String(styles.left || '')}
              allowedUnits={OFFSET_UNITS}
              allowedKeywords={['auto']}
              allowNegative
              min={-5000}
              max={5000}
              placeholder="auto"
              source={getSource('left')}
              onChange={(v) => onChangeStyle({ left: v })}
              onPreview={(v) => onPreviewStyle({ left: v })}
              onCommitPreview={(v) => onCommitPreview({ left: v })}
              onCancelPreview={onCancelPreview}
              onReset={() => onResetKey('left')}
            />
          </div>

          <p className="text-[10px] text-subtle">
            {position === 'absolute'
              ? 'Positioned relative to nearest positioned ancestor (relative/absolute/fixed/sticky).'
              : position === 'fixed'
              ? 'Fixed to the website viewport (confined to canvas stage in editor).'
              : position === 'sticky'
              ? 'Sticks within its nearest scrolling ancestor using top/bottom offsets.'
              : 'Offset relative to normal document flow.'}
          </p>
        </div>
      )}

      {/* Overflow & Isolation */}
      <div className="space-y-2 border-t border-rule pt-2">
        <CssSegmentedButtons
          label="Overflow"
          value={String(styles.overflow || 'visible')}
          source={getSource('overflow')}
          onReset={() => onResetKey('overflow')}
          options={[
            { value: 'visible', label: 'Visible' },
            { value: 'hidden', label: 'Hidden' },
            { value: 'clip', label: 'Clip' },
            { value: 'scroll', label: 'Scroll' },
            { value: 'auto', label: 'Auto' },
          ]}
          onChange={(v) => onChangeStyle({ overflow: v, overflowX: '', overflowY: '' })}
        />

        <div className="grid grid-cols-2 gap-2">
          <CssKeywordSelect
            label="Overflow X"
            value={String(styles.overflowX || '')}
            source={getSource('overflowX')}
            onReset={() => onResetKey('overflowX')}
            options={[
              { value: 'visible', label: 'Visible' },
              { value: 'hidden', label: 'Hidden' },
              { value: 'clip', label: 'Clip' },
              { value: 'scroll', label: 'Scroll' },
              { value: 'auto', label: 'Auto' },
            ]}
            onChange={(v) => onChangeStyle({ overflowX: v, overflow: '' })}
          />
          <CssKeywordSelect
            label="Overflow Y"
            value={String(styles.overflowY || '')}
            source={getSource('overflowY')}
            onReset={() => onResetKey('overflowY')}
            options={[
              { value: 'visible', label: 'Visible' },
              { value: 'hidden', label: 'Hidden' },
              { value: 'clip', label: 'Clip' },
              { value: 'scroll', label: 'Scroll' },
              { value: 'auto', label: 'Auto' },
            ]}
            onChange={(v) => onChangeStyle({ overflowY: v, overflow: '' })}
          />
        </div>

        <CssSegmentedButtons
          label="Stacking Isolation"
          value={String(styles.isolation || 'auto')}
          source={getSource('isolation')}
          onReset={() => onResetKey('isolation')}
          options={[
            { value: 'auto', label: 'Auto' },
            { value: 'isolate', label: 'Isolate' },
          ]}
          onChange={(v) => onChangeStyle({ isolation: v })}
        />
      </div>
    </div>
  );
}
