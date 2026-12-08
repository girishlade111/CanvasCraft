"use client";

import {
  CssKeywordSelect,
  CssSegmentedButtons,
  CssUnitField,
} from '@/editor/inspector/style/controls/style-controls';
import type { StyleSectionProps } from '@/editor/inspector/style/types';

const SIZE_UNITS = ['px', '%', 'rem', 'em', 'vw', 'vh', 'ch', 'svh', 'lvh', 'dvh'] as const;

export function SizeSection({
  styles,
  capabilities,
  tokens,
  getSource,
  onChangeStyle,
  onPreviewStyle,
  onCommitPreview,
  onCancelPreview,
  onResetKey,
}: StyleSectionProps) {
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2">
        <CssUnitField
          label="Width"
          propKey="width"
          value={String(styles.width || '')}
          allowedUnits={SIZE_UNITS}
          allowedKeywords={['auto', 'min-content', 'max-content', 'fit-content']}
          min={0}
          max={10000}
          placeholder="auto"
          tokens={tokens}
          source={getSource('width')}
          onChange={(v) => onChangeStyle({ width: v })}
          onPreview={(v) => onPreviewStyle({ width: v })}
          onCommitPreview={(v) => onCommitPreview({ width: v })}
          onCancelPreview={onCancelPreview}
          onReset={() => onResetKey('width')}
        />
        <CssUnitField
          label="Height"
          propKey="height"
          value={String(styles.height || '')}
          allowedUnits={SIZE_UNITS}
          allowedKeywords={['auto', 'min-content', 'max-content', 'fit-content']}
          min={0}
          max={10000}
          placeholder="auto"
          tokens={tokens}
          source={getSource('height')}
          onChange={(v) => onChangeStyle({ height: v })}
          onPreview={(v) => onPreviewStyle({ height: v })}
          onCommitPreview={(v) => onCommitPreview({ height: v })}
          onCancelPreview={onCancelPreview}
          onReset={() => onResetKey('height')}
        />
        <CssUnitField
          label="Min Width"
          propKey="minWidth"
          value={String(styles.minWidth || '')}
          allowedUnits={SIZE_UNITS}
          allowedKeywords={['auto', 'min-content', 'max-content', 'fit-content']}
          min={0}
          max={10000}
          placeholder="0"
          source={getSource('minWidth')}
          onChange={(v) => onChangeStyle({ minWidth: v })}
          onReset={() => onResetKey('minWidth')}
        />
        <CssUnitField
          label="Max Width"
          propKey="maxWidth"
          value={String(styles.maxWidth || '')}
          allowedUnits={SIZE_UNITS}
          allowedKeywords={['none', 'min-content', 'max-content', 'fit-content']}
          min={0}
          max={10000}
          placeholder="none"
          source={getSource('maxWidth')}
          onChange={(v) => onChangeStyle({ maxWidth: v })}
          onPreview={(v) => onPreviewStyle({ maxWidth: v })}
          onCommitPreview={(v) => onCommitPreview({ maxWidth: v })}
          onCancelPreview={onCancelPreview}
          onReset={() => onResetKey('maxWidth')}
        />
        <CssUnitField
          label="Min Height"
          propKey="minHeight"
          value={String(styles.minHeight || '')}
          allowedUnits={SIZE_UNITS}
          allowedKeywords={['auto', 'min-content', 'max-content', 'fit-content']}
          min={0}
          max={10000}
          placeholder="0"
          source={getSource('minHeight')}
          onChange={(v) => onChangeStyle({ minHeight: v })}
          onPreview={(v) => onPreviewStyle({ minHeight: v })}
          onCommitPreview={(v) => onCommitPreview({ minHeight: v })}
          onCancelPreview={onCancelPreview}
          onReset={() => onResetKey('minHeight')}
        />
        <CssUnitField
          label="Max Height"
          propKey="maxHeight"
          value={String(styles.maxHeight || '')}
          allowedUnits={SIZE_UNITS}
          allowedKeywords={['none', 'min-content', 'max-content', 'fit-content']}
          min={0}
          max={10000}
          placeholder="none"
          source={getSource('maxHeight')}
          onChange={(v) => onChangeStyle({ maxHeight: v })}
          onReset={() => onResetKey('maxHeight')}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <CssKeywordSelect
          label="Aspect Ratio"
          value={String(styles.aspectRatio || '')}
          source={getSource('aspectRatio')}
          onReset={() => onResetKey('aspectRatio')}
          options={[
            { value: 'auto', label: 'Auto' },
            { value: '1 / 1', label: '1 : 1 (Square)' },
            { value: '4 / 3', label: '4 : 3' },
            { value: '16 / 9', label: '16 : 9' },
            { value: '3 / 2', label: '3 : 2' },
            { value: '21 / 9', label: '21 : 9' },
          ]}
          onChange={(v) => onChangeStyle({ aspectRatio: v })}
        />
        <CssSegmentedButtons
          label="Box Sizing"
          value={String(styles.boxSizing || 'border-box')}
          source={getSource('boxSizing')}
          onReset={() => onResetKey('boxSizing')}
          options={[
            { value: 'border-box', label: 'Border' },
            { value: 'content-box', label: 'Content' },
          ]}
          onChange={(v) => onChangeStyle({ boxSizing: v })}
        />
      </div>

      {capabilities.supportsMediaFit && (
        <div className="grid grid-cols-2 gap-2 border-t border-rule pt-2">
          <CssKeywordSelect
            label="Object Fit"
            value={String(styles.objectFit || '')}
            source={getSource('objectFit')}
            onReset={() => onResetKey('objectFit')}
            options={[
              { value: 'cover', label: 'Cover' },
              { value: 'contain', label: 'Contain' },
              { value: 'fill', label: 'Fill' },
              { value: 'none', label: 'None' },
              { value: 'scale-down', label: 'Scale Down' },
            ]}
            onChange={(v) => onChangeStyle({ objectFit: v })}
          />
          <CssKeywordSelect
            label="Object Position"
            value={String(styles.objectPosition || '')}
            source={getSource('objectPosition')}
            onReset={() => onResetKey('objectPosition')}
            options={[
              { value: 'center', label: 'Center' },
              { value: 'top', label: 'Top' },
              { value: 'bottom', label: 'Bottom' },
              { value: 'left', label: 'Left' },
              { value: 'right', label: 'Right' },
              { value: 'top left', label: 'Top Left' },
              { value: 'top right', label: 'Top Right' },
              { value: 'bottom left', label: 'Bottom Left' },
              { value: 'bottom right', label: 'Bottom Right' },
            ]}
            onChange={(v) => onChangeStyle({ objectPosition: v })}
          />
        </div>
      )}
    </div>
  );
}
