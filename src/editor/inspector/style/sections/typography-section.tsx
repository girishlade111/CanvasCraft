"use client";

import { useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Italic,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Underline,
} from 'lucide-react';
import { FluidValueEditor } from '@/editor/inspector/responsive/controls/fluid-value-editor';
import { fontLibrary } from '@/lib/editor-data';
import {
  parseTextShadows,
  serializeTextShadows,
} from '@/editor/styles/validation/style-validator';
import {
  ColorTokenControl,
  CssKeywordSelect,
  CssSegmentedButtons,
  CssUnitField,
} from '@/editor/inspector/style/controls/style-controls';
import type { StyleSectionProps } from '@/editor/inspector/style/types';

export function TypographySection({
  styles,
  tokens,
  capabilities,
  viewportWidth,
  getSource,
  onChangeStyle,
  onPreviewStyle,
  onCommitPreview,
  onCancelPreview,
  onResetKey,
}: StyleSectionProps) {
  const [showFluidFont, setShowFluidFont] = useState(false);
  if (!capabilities.supportsTypography) {
    return (
      <p className="text-[11px] text-subtle">
        Typography controls are not applicable to this block type.
      </p>
    );
  }

  const fontOptions = [
    ...fontLibrary.map((f) => ({ value: f, label: f })),
    { value: 'system-ui, sans-serif', label: 'System Sans' },
    { value: 'Georgia, serif', label: 'Georgia Serif' },
    { value: 'ui-monospace, monospace', label: 'Monospace' },
    ...tokens
      .filter((t) => t.category === 'font')
      .map((t) => ({ value: `var(--cc-tok-${t.id})`, label: `Token: ${t.name}` })),
  ];

  const textShadows = parseTextShadows(styles.textShadow);

  const resetAllTypography = () => {
    onChangeStyle({
      fontFamily: '',
      fontSize: '',
      fontWeight: '',
      fontStyle: '',
      lineHeight: '',
      letterSpacing: '',
      wordSpacing: '',
      textAlign: '',
      textTransform: '',
      textDecorationLine: '',
      textDecorationStyle: '',
      textDecorationColor: '',
      whiteSpace: '',
      overflowWrap: '',
      wordBreak: '',
      textOverflow: '',
      textIndent: '',
      textShadow: '',
      color: '',
    });
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={resetAllTypography}
          className="inline-flex items-center gap-1 rounded border border-line px-1.5 py-0.5 text-[10px] text-subtle hover:text-ink"
        >
          <RotateCcw className="h-2.5 w-2.5" /> Reset Typography
        </button>
      </div>

      <CssKeywordSelect
        label="Font Family"
        value={String(styles.fontFamily || '')}
        options={fontOptions}
        source={getSource('fontFamily')}
        onChange={(v) => onChangeStyle({ fontFamily: v })}
        onReset={() => onResetKey('fontFamily')}
      />

      <div className="space-y-1.5">
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={() => setShowFluidFont((v) => !v)}
            aria-expanded={showFluidFont}
            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] ${
              showFluidFont || String(styles.fontSize || '').includes('clamp(')
                ? 'border-brand/50 bg-soft text-brand'
                : 'border-line text-subtle hover:text-ink'
            }`}
          >
            <SlidersHorizontal className="h-2.5 w-2.5" />
            Fluid Size
          </button>
        </div>
        {showFluidFont && (
          <FluidValueEditor
            mode="typography"
            currentValue={String(styles.fontSize || '')}
            viewportWidth={viewportWidth}
            onApply={(css) => onChangeStyle({ fontSize: css })}
            onClear={() => onResetKey('fontSize')}
          />
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <CssUnitField
          label="Size"
          propKey="fontSize"
          value={String(styles.fontSize || '')}
          allowedUnits={['px', 'rem', 'em', 'vw', '%']}
          allowedKeywords={[]}
          min={6}
          max={400}
          placeholder="16px"
          tokens={tokens}
          tokenCategory="fontSize"
          source={getSource('fontSize')}
          onChange={(v) => onChangeStyle({ fontSize: v })}
          onPreview={(v) => onPreviewStyle({ fontSize: v })}
          onCommitPreview={(v) => onCommitPreview({ fontSize: v })}
          onCancelPreview={onCancelPreview}
          onReset={() => onResetKey('fontSize')}
        />
        <CssKeywordSelect
          label="Weight"
          value={String(styles.fontWeight || '')}
          source={getSource('fontWeight')}
          onReset={() => onResetKey('fontWeight')}
          options={[
            { value: '300', label: '300 Light' },
            { value: '400', label: '400 Regular' },
            { value: '500', label: '500 Medium' },
            { value: '600', label: '600 SemiBold' },
            { value: '700', label: '700 Bold' },
            { value: '800', label: '800 ExtraBold' },
            { value: '900', label: '900 Black' },
          ]}
          onChange={(v) => onChangeStyle({ fontWeight: v })}
        />
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        <CssUnitField
          label="Line Height"
          propKey="lineHeight"
          value={String(styles.lineHeight || '')}
          allowedUnits={['', 'px', 'em', 'rem', '%']}
          allowedKeywords={['normal']}
          min={0.2}
          max={200}
          step={0.1}
          placeholder="1.5"
          source={getSource('lineHeight')}
          onChange={(v) => onChangeStyle({ lineHeight: v })}
          onPreview={(v) => onPreviewStyle({ lineHeight: v })}
          onCommitPreview={(v) => onCommitPreview({ lineHeight: v })}
          onCancelPreview={onCancelPreview}
          onReset={() => onResetKey('lineHeight')}
        />
        <CssUnitField
          label="Tracking"
          propKey="letterSpacing"
          value={String(styles.letterSpacing || '')}
          allowedUnits={['px', 'em', 'rem']}
          allowedKeywords={['normal']}
          allowNegative
          min={-50}
          max={200}
          step={0.5}
          placeholder="0px"
          source={getSource('letterSpacing')}
          onChange={(v) => onChangeStyle({ letterSpacing: v })}
          onReset={() => onResetKey('letterSpacing')}
        />
        <CssUnitField
          label="Word Space"
          propKey="wordSpacing"
          value={String(styles.wordSpacing || '')}
          allowedUnits={['px', 'em', 'rem']}
          allowedKeywords={['normal']}
          allowNegative
          min={-50}
          max={200}
          placeholder="0px"
          source={getSource('wordSpacing')}
          onChange={(v) => onChangeStyle({ wordSpacing: v })}
          onReset={() => onResetKey('wordSpacing')}
        />
      </div>

      <ColorTokenControl
        label="Text Color"
        value={String(styles.color || '')}
        placeholder="inherit"
        tokens={tokens}
        source={getSource('color')}
        onChange={(v) => onChangeStyle({ color: v })}
        onPreview={(v) => onPreviewStyle({ color: v })}
        onCommitPreview={(v) => onCommitPreview({ color: v })}
        onReset={() => onResetKey('color')}
      />

      <CssSegmentedButtons
        label="Text Align"
        value={String(styles.textAlign || '')}
        source={getSource('textAlign')}
        onReset={() => onResetKey('textAlign')}
        options={[
          { value: 'left', label: '', icon: <AlignLeft className="h-3.5 w-3.5" />, title: 'Left' },
          { value: 'center', label: '', icon: <AlignCenter className="h-3.5 w-3.5" />, title: 'Center' },
          { value: 'right', label: '', icon: <AlignRight className="h-3.5 w-3.5" />, title: 'Right' },
          { value: 'justify', label: '', icon: <AlignJustify className="h-3.5 w-3.5" />, title: 'Justify' },
        ]}
        onChange={(v) => onChangeStyle({ textAlign: v })}
      />

      <div className="grid grid-cols-2 gap-2">
        <CssSegmentedButtons
          label="Style"
          value={String(styles.fontStyle || 'normal')}
          source={getSource('fontStyle')}
          onReset={() => onResetKey('fontStyle')}
          options={[
            { value: 'normal', label: 'Normal' },
            { value: 'italic', label: 'Italic', icon: <Italic className="h-3 w-3" /> },
          ]}
          onChange={(v) => onChangeStyle({ fontStyle: v })}
        />
        <CssSegmentedButtons
          label="Transform"
          value={String(styles.textTransform || 'none')}
          source={getSource('textTransform')}
          onReset={() => onResetKey('textTransform')}
          options={[
            { value: 'none', label: 'Aa' },
            { value: 'uppercase', label: 'AA' },
            { value: 'lowercase', label: 'aa' },
            { value: 'capitalize', label: 'Ab' },
          ]}
          onChange={(v) => onChangeStyle({ textTransform: v })}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <CssSegmentedButtons
          label="Decoration"
          value={String(styles.textDecorationLine || 'none')}
          source={getSource('textDecorationLine')}
          onReset={() => onResetKey('textDecorationLine')}
          options={[
            { value: 'none', label: 'None' },
            { value: 'underline', label: 'U', icon: <Underline className="h-3 w-3" /> },
            { value: 'line-through', label: 'S' },
          ]}
          onChange={(v) => onChangeStyle({ textDecorationLine: v })}
        />
        <CssKeywordSelect
          label="Deco Style"
          value={String(styles.textDecorationStyle || '')}
          source={getSource('textDecorationStyle')}
          onReset={() => onResetKey('textDecorationStyle')}
          options={[
            { value: 'solid', label: 'Solid' },
            { value: 'dashed', label: 'Dashed' },
            { value: 'dotted', label: 'Dotted' },
            { value: 'double', label: 'Double' },
            { value: 'wavy', label: 'Wavy' },
          ]}
          onChange={(v) => onChangeStyle({ textDecorationStyle: v })}
        />
      </div>

      {/* Wrapping & Overflow */}
      <details className="rounded border border-rule p-2">
        <summary className="cursor-pointer text-[11px] font-medium text-ink">
          Wrapping, Indent &amp; Text Shadow
        </summary>
        <div className="mt-2 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <CssKeywordSelect
              label="White Space"
              value={String(styles.whiteSpace || '')}
              options={[
                { value: 'normal', label: 'Normal' },
                { value: 'nowrap', label: 'No Wrap' },
                { value: 'pre-wrap', label: 'Pre Wrap' },
                { value: 'pre-line', label: 'Pre Line' },
              ]}
              onChange={(v) => onChangeStyle({ whiteSpace: v })}
            />
            <CssKeywordSelect
              label="Word Break"
              value={String(styles.wordBreak || '')}
              options={[
                { value: 'normal', label: 'Normal' },
                { value: 'break-word', label: 'Break Word' },
                { value: 'break-all', label: 'Break All' },
                { value: 'keep-all', label: 'Keep All' },
              ]}
              onChange={(v) => onChangeStyle({ wordBreak: v })}
            />
            <CssKeywordSelect
              label="Text Overflow"
              value={String(styles.textOverflow || '')}
              options={[
                { value: 'clip', label: 'Clip' },
                { value: 'ellipsis', label: 'Ellipsis' },
              ]}
              onChange={(v) => onChangeStyle({ textOverflow: v })}
            />
            <CssUnitField
              label="Indent"
              propKey="textIndent"
              value={String(styles.textIndent || '')}
              allowedUnits={['px', 'em', 'rem', '%']}
              allowedKeywords={[]}
              allowNegative
              min={-500}
              max={500}
              placeholder="0px"
              onChange={(v) => onChangeStyle({ textIndent: v })}
            />
          </div>

          <div className="space-y-1.5 border-t border-rule pt-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-ink">Text Shadows ({textShadows.length})</span>
              <button
                type="button"
                onClick={() =>
                  onChangeStyle({
                    textShadow: serializeTextShadows([
                      ...textShadows,
                      { id: `tsh-${Date.now()}`, enabled: true, x: 0, y: 2, blur: 6, color: 'rgba(0,0,0,0.25)' },
                    ]),
                  })
                }
                className="inline-flex h-6 items-center gap-1 rounded border border-line bg-surface px-1.5 text-[10px] text-ink hover:bg-soft"
              >
                <Plus className="h-3 w-3" /> Add
              </button>
            </div>
            {textShadows.map((sh, idx) => (
              <div key={sh.id} className="space-y-1.5 rounded border border-line bg-raised/60 p-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-subtle">Shadow {idx + 1}</span>
                  <button
                    type="button"
                    aria-label={`Remove text shadow ${idx + 1}`}
                    onClick={() =>
                      onChangeStyle({
                        textShadow: serializeTextShadows(textShadows.filter((_, i) => i !== idx)) || '',
                      })
                    }
                    className="text-subtle hover:text-negative"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <input
                    type="number"
                    aria-label="Text shadow X"
                    value={sh.x}
                    onChange={(e) => {
                      const next = textShadows.map((item, i) =>
                        i === idx ? { ...item, x: Number(e.target.value) || 0 } : item
                      );
                      onChangeStyle({ textShadow: serializeTextShadows(next) });
                    }}
                    className="h-6 rounded border border-line bg-surface px-1 text-[10px]"
                  />
                  <input
                    type="number"
                    aria-label="Text shadow Y"
                    value={sh.y}
                    onChange={(e) => {
                      const next = textShadows.map((item, i) =>
                        i === idx ? { ...item, y: Number(e.target.value) || 0 } : item
                      );
                      onChangeStyle({ textShadow: serializeTextShadows(next) });
                    }}
                    className="h-6 rounded border border-line bg-surface px-1 text-[10px]"
                  />
                  <input
                    type="number"
                    min={0}
                    aria-label="Text shadow Blur"
                    value={sh.blur}
                    onChange={(e) => {
                      const next = textShadows.map((item, i) =>
                        i === idx ? { ...item, blur: Math.max(0, Number(e.target.value) || 0) } : item
                      );
                      onChangeStyle({ textShadow: serializeTextShadows(next) });
                    }}
                    className="h-6 rounded border border-line bg-surface px-1 text-[10px]"
                  />
                </div>
                <ColorTokenControl
                  label="Color"
                  value={sh.color}
                  tokens={tokens}
                  onChange={(c) => {
                    const next = textShadows.map((item, i) => (i === idx ? { ...item, color: c } : item));
                    onChangeStyle({ textShadow: serializeTextShadows(next) });
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      </details>
    </div>
  );
}
