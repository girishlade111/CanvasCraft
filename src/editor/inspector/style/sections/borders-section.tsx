"use client";

import { useState } from 'react';
import {
  ColorTokenControl,
  CssKeywordSelect,
  CssSegmentedButtons,
  CssUnitField,
  LinkedToggleButton,
} from '@/editor/inspector/style/controls/style-controls';
import type { StyleSectionProps } from '@/editor/inspector/style/types';

export function BordersSection({
  styles,
  tokens,
  getSource,
  onChangeStyle,
  onPreviewStyle,
  onCommitPreview,
  onCancelPreview,
  onResetKey,
}: StyleSectionProps) {
  const [borderLinked, setBorderLinked] = useState(true);
  const [radiusLinked, setRadiusLinked] = useState(true);
  const [activeSide, setActiveSide] = useState<'Top' | 'Right' | 'Bottom' | 'Left'>('Top');

  const curWidth = String(
    borderLinked
      ? styles.borderWidth || styles.borderTopWidth || ''
      : styles[`border${activeSide}Width`] || styles.borderWidth || ''
  );
  const curStyle = String(
    borderLinked
      ? styles.borderStyle || styles.borderTopStyle || ''
      : styles[`border${activeSide}Style`] || styles.borderStyle || ''
  );
  const curColor = String(
    borderLinked
      ? styles.borderColor || styles.borderTopColor || ''
      : styles[`border${activeSide}Color`] || styles.borderColor || ''
  );

  const setBorderProp = (prop: 'Width' | 'Style' | 'Color', val: string) => {
    if (borderLinked) {
      onChangeStyle({
        border: '',
        borderTopWidth: '',
        borderRightWidth: '',
        borderBottomWidth: '',
        borderLeftWidth: '',
        borderTopStyle: '',
        borderRightStyle: '',
        borderBottomStyle: '',
        borderLeftStyle: '',
        borderTopColor: '',
        borderRightColor: '',
        borderBottomColor: '',
        borderLeftColor: '',
        [`border${prop}`]: val,
      });
    } else {
      onChangeStyle({
        border: '',
        [`border${activeSide}${prop}`]: val,
      });
    }
  };

  return (
    <div className="space-y-3">
      {/* Border Width/Style/Color */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-ink">
            Border ({borderLinked ? 'All Sides' : activeSide})
          </span>
          <LinkedToggleButton
            linked={borderLinked}
            label="Toggle linked border sides"
            onToggle={() => setBorderLinked((l) => !l)}
          />
        </div>

        {!borderLinked && (
          <div className="grid grid-cols-4 gap-1">
            {(['Top', 'Right', 'Bottom', 'Left'] as const).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => setActiveSide(side)}
                className={`h-6 rounded border text-[10px] ${
                  activeSide === side
                    ? 'border-brand bg-soft font-medium text-brand'
                    : 'border-line bg-surface text-subtle hover:text-ink'
                }`}
              >
                {side}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <CssUnitField
            label="Width"
            propKey="borderWidth"
            value={curWidth}
            allowedUnits={['px', 'rem', 'em']}
            allowedKeywords={[]}
            min={0}
            max={100}
            placeholder="0px"
            source={getSource(borderLinked ? 'borderWidth' : `border${activeSide}Width`)}
            onChange={(v) => setBorderProp('Width', v)}
            onReset={() => onResetKey(borderLinked ? 'borderWidth' : `border${activeSide}Width`)}
          />
          <CssKeywordSelect
            label="Style"
            value={curStyle}
            source={getSource(borderLinked ? 'borderStyle' : `border${activeSide}Style`)}
            options={[
              { value: 'none', label: 'None' },
              { value: 'solid', label: 'Solid' },
              { value: 'dashed', label: 'Dashed' },
              { value: 'dotted', label: 'Dotted' },
              { value: 'double', label: 'Double' },
            ]}
            onChange={(v) => setBorderProp('Style', v)}
          />
        </div>

        <ColorTokenControl
          label="Border Color"
          value={curColor}
          placeholder="#e2e6ea"
          tokens={tokens}
          source={getSource(borderLinked ? 'borderColor' : `border${activeSide}Color`)}
          onChange={(v) => setBorderProp('Color', v)}
          onReset={() => onResetKey(borderLinked ? 'borderColor' : `border${activeSide}Color`)}
        />
      </div>

      {/* Corner Radius */}
      <div className="space-y-2 border-t border-rule pt-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-ink">
            Corner Radius ({radiusLinked ? 'All' : 'Per Corner'})
          </span>
          <LinkedToggleButton
            linked={radiusLinked}
            label="Toggle linked corner radius"
            onToggle={() => setRadiusLinked((l) => !l)}
          />
        </div>

        {radiusLinked ? (
          <CssUnitField
            label="Radius"
            propKey="borderRadius"
            value={String(styles.borderRadius || '')}
            allowedUnits={['px', '%', 'rem', 'em']}
            allowedKeywords={[]}
            min={0}
            max={9999}
            placeholder="8px"
            tokens={tokens}
            tokenCategory="radius"
            source={getSource('borderRadius')}
            onChange={(v) =>
              onChangeStyle({
                borderRadius: v,
                borderTopLeftRadius: '',
                borderTopRightRadius: '',
                borderBottomRightRadius: '',
                borderBottomLeftRadius: '',
              })
            }
            onPreview={(v) => onPreviewStyle({ borderRadius: v })}
            onCommitPreview={(v) => onCommitPreview({ borderRadius: v })}
            onCancelPreview={onCancelPreview}
            onReset={() => onResetKey('borderRadius')}
          />
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            <CssUnitField
              label="Top Left"
              propKey="borderTopLeftRadius"
              value={String(styles.borderTopLeftRadius || styles.borderRadius || '')}
              allowedUnits={['px', '%', 'rem', 'em']}
              allowedKeywords={[]}
              min={0}
              max={9999}
              placeholder="0px"
              onChange={(v) => onChangeStyle({ borderRadius: '', borderTopLeftRadius: v })}
            />
            <CssUnitField
              label="Top Right"
              propKey="borderTopRightRadius"
              value={String(styles.borderTopRightRadius || styles.borderRadius || '')}
              allowedUnits={['px', '%', 'rem', 'em']}
              allowedKeywords={[]}
              min={0}
              max={9999}
              placeholder="0px"
              onChange={(v) => onChangeStyle({ borderRadius: '', borderTopRightRadius: v })}
            />
            <CssUnitField
              label="Bottom Left"
              propKey="borderBottomLeftRadius"
              value={String(styles.borderBottomLeftRadius || styles.borderRadius || '')}
              allowedUnits={['px', '%', 'rem', 'em']}
              allowedKeywords={[]}
              min={0}
              max={9999}
              placeholder="0px"
              onChange={(v) => onChangeStyle({ borderRadius: '', borderBottomLeftRadius: v })}
            />
            <CssUnitField
              label="Bottom Right"
              propKey="borderBottomRightRadius"
              value={String(styles.borderBottomRightRadius || styles.borderRadius || '')}
              allowedUnits={['px', '%', 'rem', 'em']}
              allowedKeywords={[]}
              min={0}
              max={9999}
              placeholder="0px"
              onChange={(v) => onChangeStyle({ borderRadius: '', borderBottomRightRadius: v })}
            />
          </div>
        )}
      </div>

      {/* Outline */}
      <details className="rounded border border-rule p-2">
        <summary className="cursor-pointer text-[11px] font-medium text-ink">Outline</summary>
        <div className="mt-2 space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            <CssUnitField
              label="Width"
              propKey="outlineWidth"
              value={String(styles.outlineWidth || '')}
              allowedUnits={['px', 'rem', 'em']}
              allowedKeywords={[]}
              min={0}
              max={64}
              placeholder="0px"
              onChange={(v) => onChangeStyle({ outlineWidth: v })}
            />
            <CssUnitField
              label="Offset"
              propKey="outlineOffset"
              value={String(styles.outlineOffset || '')}
              allowedUnits={['px', 'rem', 'em']}
              allowedKeywords={[]}
              allowNegative
              min={-64}
              max={64}
              placeholder="0px"
              onChange={(v) => onChangeStyle({ outlineOffset: v })}
            />
          </div>
          <CssSegmentedButtons
            label="Outline Style"
            value={String(styles.outlineStyle || 'none')}
            options={[
              { value: 'none', label: 'None' },
              { value: 'solid', label: 'Solid' },
              { value: 'dashed', label: 'Dash' },
              { value: 'dotted', label: 'Dot' },
            ]}
            onChange={(v) => onChangeStyle({ outlineStyle: v })}
          />
          <ColorTokenControl
            label="Outline Color"
            value={String(styles.outlineColor || '')}
            placeholder="#1b6c80"
            tokens={tokens}
            onChange={(v) => onChangeStyle({ outlineColor: v })}
          />
        </div>
      </details>
    </div>
  );
}
