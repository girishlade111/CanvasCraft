"use client";

import { useMemo } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  EyeOff,
  Plus,
  Trash2,
} from 'lucide-react';
import type { GridTrackSpec } from '@/editor/styles/types/style-types';
import {
  parseGridTracks,
  serializeGridTracks,
} from '@/editor/styles/validation/style-validator';
import {
  CssKeywordSelect,
  CssSegmentedButtons,
  CssUnitField,
} from '@/editor/inspector/style/controls/style-controls';
import type { StyleSectionProps } from '@/editor/inspector/style/types';

const GRID_PRESETS: Array<{ label: string; cols: string }> = [
  { label: '2 Col', cols: '1fr 1fr' },
  { label: '3 Col', cols: '1fr 1fr 1fr' },
  { label: '4 Col', cols: '1fr 1fr 1fr 1fr' },
  { label: 'Sidebar L', cols: '240px 1fr' },
  { label: 'Sidebar R', cols: '1fr 240px' },
  { label: 'Auto-fit', cols: 'repeat(auto-fit, minmax(220px, 1fr))' },
];

export function LayoutSection({
  block,
  styles,
  parentDisplay,
  capabilities,
  tokens,
  getSource,
  onChangeStyle,
  onPreviewStyle,
  onCommitPreview,
  onCancelPreview,
  onResetKey,
}: StyleSectionProps) {
  const defaultDisplay =
    block.type === 'Container'
      ? 'flex'
      : block.type === 'Grid' || block.type === 'Columns'
      ? 'grid'
      : 'block';

  const currentDisplay = String(styles.display || defaultDisplay);
  const isFlexParent = currentDisplay === 'flex' || currentDisplay === 'inline-flex';
  const isGridParent = currentDisplay === 'grid' || currentDisplay === 'inline-grid';
  const isFlexChild = parentDisplay === 'flex' || parentDisplay === 'inline-flex';
  const isGridChild = parentDisplay === 'grid' || parentDisplay === 'inline-grid';

  const flexDir = String(styles.flexDirection || (block.type === 'Container' && block.props.direction === 'row' ? 'row' : 'column'));
  const justifyVal = String(styles.justifyContent || 'flex-start');
  const alignVal = String(styles.alignItems || 'stretch');

  const colTracks = useMemo(
    () => parseGridTracks(styles.gridTemplateColumns || ''),
    [styles.gridTemplateColumns]
  );
  const rowTracks = useMemo(
    () => parseGridTracks(styles.gridTemplateRows || ''),
    [styles.gridTemplateRows]
  );

  const displayOptions = useMemo(() => {
    const base = [
      { value: 'block', label: 'Block' },
      { value: 'inline-block', label: 'Inline Block' },
      { value: 'inline', label: 'Inline' },
      { value: 'flex', label: 'Flex' },
      { value: 'inline-flex', label: 'Inline Flex' },
      { value: 'grid', label: 'Grid' },
      { value: 'inline-grid', label: 'Inline Grid' },
      { value: 'none', label: 'None (Hidden)' },
    ];
    if (capabilities.supportsContentsDisplay) {
      base.push({ value: 'contents', label: 'Contents' });
    }
    return base;
  }, [capabilities.supportsContentsDisplay]);

  const updateTracks = (key: 'gridTemplateColumns' | 'gridTemplateRows', next: GridTrackSpec[]) => {
    onChangeStyle({ [key]: next.length ? serializeGridTracks(next) : '' });
  };

  const renderTrackEditor = (
    title: string,
    propKey: 'gridTemplateColumns' | 'gridTemplateRows',
    tracks: GridTrackSpec[]
  ) => (
    <div className="space-y-1.5 rounded-md border border-rule bg-raised/50 p-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-ink">{title} ({tracks.length})</span>
        <button
          type="button"
          onClick={() =>
            updateTracks(propKey, [
              ...tracks,
              { id: `tr-${Date.now()}`, kind: 'fr', value: 1 },
            ])
          }
          className="inline-flex h-6 items-center gap-1 rounded border border-line bg-surface px-1.5 text-[10px] text-ink hover:bg-soft"
        >
          <Plus className="h-3 w-3" /> Add
        </button>
      </div>
      {tracks.length > 0 && (
        <div className="space-y-1">
          {tracks.map((tr, idx) => (
            <div key={tr.id || idx} className="flex items-center gap-1">
              <span className="w-4 text-[10px] text-subtle">{idx + 1}</span>
              <CssKeywordSelect
                label=""
                value={tr.kind}
                options={[
                  { value: 'fr', label: 'fr' },
                  { value: 'px', label: 'px' },
                  { value: '%', label: '%' },
                  { value: 'auto', label: 'auto' },
                  { value: 'min-content', label: 'min' },
                  { value: 'max-content', label: 'max' },
                  { value: 'minmax', label: 'minmax' },
                ]}
                onChange={(kind) => {
                  const next = tracks.map((t, i) =>
                    i === idx
                      ? {
                          ...t,
                          kind: kind as GridTrackSpec['kind'],
                          value: t.value ?? (kind === 'px' ? 200 : kind === '%' ? 50 : 1),
                          min: t.min || '120px',
                          max: t.max || '1fr',
                        }
                      : t
                  );
                  updateTracks(propKey, next);
                }}
              />
              {(tr.kind === 'fr' || tr.kind === 'px' || tr.kind === '%') && (
                <input
                  type="number"
                  min={0}
                  max={5000}
                  value={tr.value ?? 1}
                  aria-label={`${title} track ${idx + 1} value`}
                  onChange={(e) => {
                    const num = Math.max(0, Number(e.target.value) || 0);
                    updateTracks(
                      propKey,
                      tracks.map((t, i) => (i === idx ? { ...t, value: num } : t))
                    );
                  }}
                  className="h-7 w-14 rounded border border-line bg-surface px-1.5 text-[11px] text-ink"
                />
              )}
              {tr.kind === 'minmax' && (
                <div className="flex flex-1 items-center gap-1">
                  <input
                    value={tr.min || '120px'}
                    aria-label={`${title} track ${idx + 1} min`}
                    onChange={(e) =>
                      updateTracks(
                        propKey,
                        tracks.map((t, i) => (i === idx ? { ...t, min: e.target.value } : t))
                      )
                    }
                    className="h-7 min-w-0 flex-1 rounded border border-line bg-surface px-1.5 text-[10px]"
                  />
                  <input
                    value={tr.max || '1fr'}
                    aria-label={`${title} track ${idx + 1} max`}
                    onChange={(e) =>
                      updateTracks(
                        propKey,
                        tracks.map((t, i) => (i === idx ? { ...t, max: e.target.value } : t))
                      )
                    }
                    className="h-7 min-w-0 flex-1 rounded border border-line bg-surface px-1.5 text-[10px]"
                  />
                </div>
              )}
              <button
                type="button"
                aria-label={`Remove ${title} track ${idx + 1}`}
                onClick={() => updateTracks(propKey, tracks.filter((_, i) => i !== idx))}
                className="ml-auto rounded p-1 text-subtle hover:text-negative"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  // Alignment matrix for Flexbox
  const alignMatrixPoints: Array<{ justify: string; align: string; label: string }> = [
    { justify: 'flex-start', align: 'flex-start', label: 'Start / Start' },
    { justify: 'center', align: 'flex-start', label: 'Center / Start' },
    { justify: 'flex-end', align: 'flex-start', label: 'End / Start' },
    { justify: 'flex-start', align: 'center', label: 'Start / Center' },
    { justify: 'center', align: 'center', label: 'Center / Center' },
    { justify: 'flex-end', align: 'center', label: 'End / Center' },
    { justify: 'flex-start', align: 'flex-end', label: 'Start / End' },
    { justify: 'center', align: 'flex-end', label: 'Center / End' },
    { justify: 'flex-end', align: 'flex-end', label: 'End / End' },
  ];

  return (
    <div className="space-y-3">
      {capabilities.supportsDisplay ? (
        <CssKeywordSelect
          label="Display"
          value={String(styles.display || '')}
          options={displayOptions}
          source={getSource('display', defaultDisplay)}
          onChange={(v) => onChangeStyle({ display: v })}
          onReset={() => onResetKey('display')}
        />
      ) : (
        <p className="rounded border border-rule bg-raised px-2 py-1.5 text-[10px] text-subtle">
          {capabilities.styleTargetNote}
        </p>
      )}

      {currentDisplay === 'none' && (
        <div className="flex items-center justify-between rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-950">
          <span className="flex items-center gap-1.5">
            <EyeOff className="h-3.5 w-3.5" /> Hidden via display:none
          </span>
          <button
            type="button"
            onClick={() => onResetKey('display')}
            className="rounded border border-amber-300 bg-white px-2 py-0.5 text-[10px] font-medium hover:bg-amber-100"
          >
            Reveal
          </button>
        </div>
      )}

      {isFlexParent && (
        <div className="space-y-2.5 rounded-md border border-rule p-2.5">
          <div className="text-[11px] font-medium text-ink">Flexbox Container</div>
          <CssSegmentedButtons
            label="Direction"
            value={flexDir}
            source={getSource('flexDirection')}
            onReset={() => onResetKey('flexDirection')}
            options={[
              { value: 'row', label: 'Row', icon: <ArrowRight className="h-3 w-3" /> },
              { value: 'row-reverse', label: 'Rev', icon: <ArrowLeft className="h-3 w-3" /> },
              { value: 'column', label: 'Col', icon: <ArrowDown className="h-3 w-3" /> },
              { value: 'column-reverse', label: 'Rev', icon: <ArrowUp className="h-3 w-3" /> },
            ]}
            onChange={(v) => onChangeStyle({ flexDirection: v })}
          />

          <div className="grid grid-cols-2 gap-2">
            <CssSegmentedButtons
              label="Wrap"
              value={String(styles.flexWrap || 'nowrap')}
              source={getSource('flexWrap')}
              onReset={() => onResetKey('flexWrap')}
              options={[
                { value: 'nowrap', label: 'No' },
                { value: 'wrap', label: 'Wrap' },
                { value: 'wrap-reverse', label: 'Rev' },
              ]}
              onChange={(v) => onChangeStyle({ flexWrap: v })}
            />
            <div className="space-y-1">
              <span className="block text-[11px] text-subtle">Quick Align</span>
              <div
                className="grid grid-cols-3 gap-0.5 rounded border border-line bg-raised p-1"
                role="group"
                aria-label="Flex alignment matrix"
              >
                {alignMatrixPoints.map((pt) => {
                  const active = justifyVal === pt.justify && alignVal === pt.align;
                  return (
                    <button
                      key={`${pt.justify}-${pt.align}`}
                      type="button"
                      title={pt.label}
                      aria-label={pt.label}
                      onClick={() =>
                        onChangeStyle({ justifyContent: pt.justify, alignItems: pt.align })
                      }
                      className={`flex h-4 items-center justify-center rounded-sm ${
                        active ? 'bg-brand text-white' : 'hover:bg-surface'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-white' : 'bg-subtle/60'}`} />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <CssKeywordSelect
              label="Justify"
              value={String(styles.justifyContent || '')}
              source={getSource('justifyContent')}
              onReset={() => onResetKey('justifyContent')}
              options={[
                { value: 'flex-start', label: 'Start' },
                { value: 'center', label: 'Center' },
                { value: 'flex-end', label: 'End' },
                { value: 'space-between', label: 'Space Between' },
                { value: 'space-around', label: 'Space Around' },
                { value: 'space-evenly', label: 'Space Evenly' },
              ]}
              onChange={(v) => onChangeStyle({ justifyContent: v })}
            />
            <CssKeywordSelect
              label="Align Items"
              value={String(styles.alignItems || '')}
              source={getSource('alignItems')}
              onReset={() => onResetKey('alignItems')}
              options={[
                { value: 'stretch', label: 'Stretch' },
                { value: 'flex-start', label: 'Start' },
                { value: 'center', label: 'Center' },
                { value: 'flex-end', label: 'End' },
                { value: 'baseline', label: 'Baseline' },
              ]}
              onChange={(v) => onChangeStyle({ alignItems: v })}
            />
          </div>

          <CssKeywordSelect
            label="Align Content"
            value={String(styles.alignContent || '')}
            source={getSource('alignContent')}
            onReset={() => onResetKey('alignContent')}
            options={[
              { value: 'stretch', label: 'Stretch' },
              { value: 'flex-start', label: 'Start' },
              { value: 'center', label: 'Center' },
              { value: 'flex-end', label: 'End' },
              { value: 'space-between', label: 'Space Between' },
              { value: 'space-around', label: 'Space Around' },
            ]}
            onChange={(v) => onChangeStyle({ alignContent: v })}
          />

          <div className="grid grid-cols-3 gap-1.5">
            <CssUnitField
              label="Gap"
              propKey="gap"
              value={String(styles.gap || '')}
              allowedUnits={['px', 'rem', 'em', '%']}
              allowedKeywords={['normal']}
              min={0}
              max={500}
              placeholder="16px"
              tokens={tokens}
              tokenCategory="spacing"
              source={getSource('gap')}
              onChange={(v) => onChangeStyle({ gap: v, rowGap: '', columnGap: '' })}
              onPreview={(v) => onPreviewStyle({ gap: v })}
              onCommitPreview={(v) => onCommitPreview({ gap: v, rowGap: '', columnGap: '' })}
              onCancelPreview={onCancelPreview}
              onReset={() => onResetKey('gap')}
            />
            <CssUnitField
              label="Row Gap"
              propKey="rowGap"
              value={String(styles.rowGap || '')}
              allowedUnits={['px', 'rem', 'em', '%']}
              min={0}
              max={500}
              placeholder="auto"
              tokens={tokens}
              tokenCategory="spacing"
              source={getSource('rowGap')}
              onChange={(v) => onChangeStyle({ rowGap: v })}
              onReset={() => onResetKey('rowGap')}
            />
            <CssUnitField
              label="Col Gap"
              propKey="columnGap"
              value={String(styles.columnGap || '')}
              allowedUnits={['px', 'rem', 'em', '%']}
              min={0}
              max={500}
              placeholder="auto"
              tokens={tokens}
              tokenCategory="spacing"
              source={getSource('columnGap')}
              onChange={(v) => onChangeStyle({ columnGap: v })}
              onReset={() => onResetKey('columnGap')}
            />
          </div>
        </div>
      )}

      {isGridParent && (
        <div className="space-y-2.5 rounded-md border border-rule p-2.5">
          <div className="text-[11px] font-medium text-ink">CSS Grid Container</div>
          <div className="flex flex-wrap gap-1">
            {GRID_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onChangeStyle({ gridTemplateColumns: preset.cols })}
                className={`rounded border px-1.5 py-0.5 text-[10px] ${
                  styles.gridTemplateColumns === preset.cols
                    ? 'border-brand bg-soft font-medium text-brand'
                    : 'border-line bg-surface text-subtle hover:text-ink'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {renderTrackEditor('Columns', 'gridTemplateColumns', colTracks)}
          {renderTrackEditor('Rows', 'gridTemplateRows', rowTracks)}

          {colTracks.length > 0 && (
            <div
              className="grid gap-1 rounded border border-dashed border-control bg-surface p-1.5"
              style={{ gridTemplateColumns: serializeGridTracks(colTracks) }}
            >
              {colTracks.map((tr, i) => (
                <div
                  key={tr.id || i}
                  className="truncate rounded bg-soft py-1 text-center text-[9px] font-medium text-brand"
                >
                  {tr.kind === 'minmax' ? `${tr.min}-${tr.max}` : `${tr.value ?? ''}${tr.kind}`}
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <CssKeywordSelect
              label="Auto Flow"
              value={String(styles.gridAutoFlow || '')}
              source={getSource('gridAutoFlow')}
              onReset={() => onResetKey('gridAutoFlow')}
              options={[
                { value: 'row', label: 'Row' },
                { value: 'column', label: 'Column' },
                { value: 'dense', label: 'Dense' },
                { value: 'row dense', label: 'Row Dense' },
                { value: 'column dense', label: 'Col Dense' },
              ]}
              onChange={(v) => onChangeStyle({ gridAutoFlow: v })}
            />
            <CssKeywordSelect
              label="Justify Items"
              value={String(styles.justifyItems || '')}
              source={getSource('justifyItems')}
              onReset={() => onResetKey('justifyItems')}
              options={[
                { value: 'stretch', label: 'Stretch' },
                { value: 'start', label: 'Start' },
                { value: 'center', label: 'Center' },
                { value: 'end', label: 'End' },
              ]}
              onChange={(v) => onChangeStyle({ justifyItems: v })}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <CssUnitField
              label="Row Gap"
              propKey="rowGap"
              value={String(styles.rowGap || styles.gap || '')}
              allowedUnits={['px', 'rem', 'em', '%']}
              min={0}
              max={500}
              placeholder="20px"
              source={getSource('rowGap')}
              onChange={(v) => onChangeStyle({ rowGap: v })}
              onReset={() => onResetKey('rowGap')}
            />
            <CssUnitField
              label="Col Gap"
              propKey="columnGap"
              value={String(styles.columnGap || styles.gap || '')}
              allowedUnits={['px', 'rem', 'em', '%']}
              min={0}
              max={500}
              placeholder="20px"
              source={getSource('columnGap')}
              onChange={(v) => onChangeStyle({ columnGap: v })}
              onReset={() => onResetKey('columnGap')}
            />
          </div>
        </div>
      )}

      {isFlexChild && (
        <div className="space-y-2 rounded-md border border-rule p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-ink">Flex Child</span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => onChangeStyle({ flexGrow: '0', flexShrink: '1', flexBasis: 'auto' })}
                className="rounded border border-line px-1.5 py-0.5 text-[10px] text-subtle hover:text-ink"
              >
                Auto
              </button>
              <button
                type="button"
                onClick={() => onChangeStyle({ flexGrow: '1', flexShrink: '1', flexBasis: '0%' })}
                className="rounded border border-line px-1.5 py-0.5 text-[10px] text-subtle hover:text-ink"
              >
                Fill
              </button>
              <button
                type="button"
                onClick={() => onChangeStyle({ flexGrow: '0', flexShrink: '0' })}
                className="rounded border border-line px-1.5 py-0.5 text-[10px] text-subtle hover:text-ink"
              >
                No Shrink
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <CssUnitField
              label="Grow"
              propKey="flexGrow"
              value={String(styles.flexGrow ?? '')}
              allowedUnits={[]}
              allowedKeywords={[]}
              min={0}
              max={100}
              placeholder="0"
              source={getSource('flexGrow')}
              onChange={(v) => onChangeStyle({ flexGrow: v })}
              onReset={() => onResetKey('flexGrow')}
            />
            <CssUnitField
              label="Shrink"
              propKey="flexShrink"
              value={String(styles.flexShrink ?? '')}
              allowedUnits={[]}
              allowedKeywords={[]}
              min={0}
              max={100}
              placeholder="1"
              source={getSource('flexShrink')}
              onChange={(v) => onChangeStyle({ flexShrink: v })}
              onReset={() => onResetKey('flexShrink')}
            />
            <CssUnitField
              label="Order"
              propKey="order"
              value={String(styles.order ?? '')}
              allowedUnits={[]}
              allowedKeywords={[]}
              min={-100}
              max={100}
              allowNegative
              placeholder="0"
              source={getSource('order')}
              onChange={(v) => onChangeStyle({ order: v })}
              onReset={() => onResetKey('order')}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <CssUnitField
              label="Basis"
              propKey="flexBasis"
              value={String(styles.flexBasis || '')}
              allowedUnits={['px', '%', 'rem', 'em', 'vw']}
              allowedKeywords={['auto', 'content', 'min-content', 'max-content', 'fit-content']}
              min={0}
              max={5000}
              placeholder="auto"
              source={getSource('flexBasis')}
              onChange={(v) => onChangeStyle({ flexBasis: v })}
              onReset={() => onResetKey('flexBasis')}
            />
            <CssKeywordSelect
              label="Align Self"
              value={String(styles.alignSelf || '')}
              source={getSource('alignSelf')}
              onReset={() => onResetKey('alignSelf')}
              options={[
                { value: 'auto', label: 'Auto' },
                { value: 'stretch', label: 'Stretch' },
                { value: 'flex-start', label: 'Start' },
                { value: 'center', label: 'Center' },
                { value: 'flex-end', label: 'End' },
                { value: 'baseline', label: 'Baseline' },
              ]}
              onChange={(v) => onChangeStyle({ alignSelf: v })}
            />
          </div>
          <p className="text-[10px] text-subtle">
            CSS order changes visual placement only; document &amp; Layers order stays intact.
          </p>
        </div>
      )}

      {isGridChild && (
        <div className="space-y-2 rounded-md border border-rule p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-ink">Grid Child Placement</span>
            <button
              type="button"
              onClick={() =>
                onChangeStyle({
                  gridColumnStart: '',
                  gridColumnEnd: '',
                  gridRowStart: '',
                  gridRowEnd: '',
                  justifySelf: '',
                  alignSelf: '',
                })
              }
              className="rounded border border-line px-1.5 py-0.5 text-[10px] text-subtle hover:text-ink"
            >
              Reset Auto
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <CssUnitField
              label="Col Start"
              propKey="gridColumnStart"
              value={String(styles.gridColumnStart || '')}
              allowedUnits={[]}
              allowedKeywords={['auto', 'span 2', 'span 3', 'span 4']}
              min={1}
              max={24}
              placeholder="auto"
              source={getSource('gridColumnStart')}
              onChange={(v) => onChangeStyle({ gridColumnStart: v })}
              onReset={() => onResetKey('gridColumnStart')}
            />
            <CssUnitField
              label="Col Span / End"
              propKey="gridColumnEnd"
              value={String(styles.gridColumnEnd || '')}
              allowedUnits={[]}
              allowedKeywords={['auto', 'span 2', 'span 3', 'span 4']}
              min={1}
              max={25}
              placeholder="auto"
              source={getSource('gridColumnEnd')}
              onChange={(v) => onChangeStyle({ gridColumnEnd: v })}
              onReset={() => onResetKey('gridColumnEnd')}
            />
            <CssUnitField
              label="Row Start"
              propKey="gridRowStart"
              value={String(styles.gridRowStart || '')}
              allowedUnits={[]}
              allowedKeywords={['auto', 'span 2', 'span 3']}
              min={1}
              max={24}
              placeholder="auto"
              source={getSource('gridRowStart')}
              onChange={(v) => onChangeStyle({ gridRowStart: v })}
              onReset={() => onResetKey('gridRowStart')}
            />
            <CssUnitField
              label="Row Span / End"
              propKey="gridRowEnd"
              value={String(styles.gridRowEnd || '')}
              allowedUnits={[]}
              allowedKeywords={['auto', 'span 2', 'span 3']}
              min={1}
              max={25}
              placeholder="auto"
              source={getSource('gridRowEnd')}
              onChange={(v) => onChangeStyle({ gridRowEnd: v })}
              onReset={() => onResetKey('gridRowEnd')}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <CssKeywordSelect
              label="Justify Self"
              value={String(styles.justifySelf || '')}
              source={getSource('justifySelf')}
              onReset={() => onResetKey('justifySelf')}
              options={[
                { value: 'auto', label: 'Auto' },
                { value: 'stretch', label: 'Stretch' },
                { value: 'start', label: 'Start' },
                { value: 'center', label: 'Center' },
                { value: 'end', label: 'End' },
              ]}
              onChange={(v) => onChangeStyle({ justifySelf: v })}
            />
            <CssKeywordSelect
              label="Align Self"
              value={String(styles.alignSelf || '')}
              source={getSource('alignSelf')}
              onReset={() => onResetKey('alignSelf')}
              options={[
                { value: 'auto', label: 'Auto' },
                { value: 'stretch', label: 'Stretch' },
                { value: 'start', label: 'Start' },
                { value: 'center', label: 'Center' },
                { value: 'end', label: 'End' },
              ]}
              onChange={(v) => onChangeStyle({ alignSelf: v })}
            />
          </div>
        </div>
      )}
    </div>
  );
}
