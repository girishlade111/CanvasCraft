"use client";

import { useMemo } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Plus,
  Trash2,
} from 'lucide-react';
import type { BackgroundLayer } from '@/editor/styles/types/style-types';
import {
  parseBackgroundLayers,
  serializeBackgroundLayers,
} from '@/editor/styles/validation/style-validator';
import { sanitizeImageUrl } from '@/lib/sanitize';
import {
  ColorTokenControl,
  CssKeywordSelect,
  CssSegmentedButtons,
} from '@/editor/inspector/style/controls/style-controls';
import type { StyleSectionProps } from '@/editor/inspector/style/types';

const GRADIENT_PRESETS: Array<{ label: string; css: string }> = [
  { label: 'Ocean', css: 'linear-gradient(135deg, #0f172a 0%, #1b6c80 100%)' },
  { label: 'Sunset', css: 'linear-gradient(135deg, #f97316 0%, #db2777 100%)' },
  { label: 'Emerald', css: 'linear-gradient(135deg, #065f46 0%, #10b981 100%)' },
  { label: 'Radial Glow', css: 'radial-gradient(circle at center, rgba(27,108,128,0.22) 0%, rgba(27,108,128,0) 70%)' },
];

export function BackgroundsSection({
  styles,
  tokens,
  getSource,
  onChangeStyle,
  onPreviewStyle,
  onCommitPreview,
  onResetKey,
  onOpenMedia,
}: StyleSectionProps) {
  const baseBgColor = String(styles.backgroundColor || (styles.background && !String(styles.background).includes('gradient') && !String(styles.background).includes('url(') ? styles.background : '') || '');
  const bgImgRaw = String(styles.backgroundImage || (styles.background && (String(styles.background).includes('gradient') || String(styles.background).includes('url(')) ? styles.background : '') || '');

  const layers = useMemo(() => parseBackgroundLayers(bgImgRaw), [bgImgRaw]);

  const commitLayers = (next: BackgroundLayer[], previewOnly = false) => {
    const serialized = serializeBackgroundLayers(next);
    const patch = { background: '', backgroundImage: serialized || '' };
    if (previewOnly) onPreviewStyle(patch);
    else onChangeStyle(patch);
  };

  const addLayer = (type: 'linear-gradient' | 'radial-gradient' | 'conic-gradient' | 'image') => {
    const id = `bg-${Date.now().toString(36)}`;
    let created: BackgroundLayer;
    if (type === 'image') {
      created = {
        id,
        type: 'image',
        enabled: true,
        imageUrl: 'https://picsum.photos/seed/bg-layer/1200/800',
      };
    } else {
      created = {
        id,
        type,
        enabled: true,
        angle: type === 'linear-gradient' ? 135 : 0,
        radialShape: 'circle',
        radialPosition: 'center',
        stops: [
          { id: 's1', color: '#1b6c80', position: 0 },
          { id: 's2', color: '#0f172a', position: 100 },
        ],
      };
    }
    commitLayers([created, ...layers]);
  };

  const moveLayer = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= layers.length) return;
    const next = [...layers];
    [next[idx], next[target]] = [next[target], next[idx]];
    commitLayers(next);
  };

  const hasImageLayer = layers.some((l) => l.type === 'image' && l.enabled);

  return (
    <div className="space-y-3">
      <ColorTokenControl
        label="Base Background Color"
        value={baseBgColor}
        placeholder="transparent"
        tokens={tokens}
        source={getSource('backgroundColor')}
        onChange={(v) => onChangeStyle({ background: '', backgroundColor: v })}
        onPreview={(v) => onPreviewStyle({ background: '', backgroundColor: v })}
        onCommitPreview={(v) => onCommitPreview({ background: '', backgroundColor: v })}
        onReset={() => onResetKey('backgroundColor')}
      />

      {/* Layer Controls */}
      <div className="space-y-2 border-t border-rule pt-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-ink">Layers ({layers.length})</span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => addLayer('linear-gradient')}
              className="inline-flex h-6 items-center gap-1 rounded border border-line bg-surface px-1.5 text-[10px] text-ink hover:bg-soft"
            >
              <Plus className="h-3 w-3" /> Linear
            </button>
            <button
              type="button"
              onClick={() => addLayer('radial-gradient')}
              className="inline-flex h-6 items-center gap-1 rounded border border-line bg-surface px-1.5 text-[10px] text-ink hover:bg-soft"
            >
              <Plus className="h-3 w-3" /> Radial
            </button>
            <button
              type="button"
              onClick={() => addLayer('image')}
              className="inline-flex h-6 items-center gap-1 rounded border border-line bg-surface px-1.5 text-[10px] text-ink hover:bg-soft"
            >
              <ImageIcon className="h-3 w-3" /> Image
            </button>
          </div>
        </div>

        {/* Gradient Presets */}
        <div className="flex flex-wrap gap-1">
          {GRADIENT_PRESETS.map((gp) => (
            <button
              key={gp.label}
              type="button"
              onClick={() => onChangeStyle({ background: '', backgroundImage: gp.css })}
              className="inline-flex items-center gap-1 rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] text-subtle hover:text-ink"
            >
              <span className="h-2.5 w-2.5 rounded-sm border border-line" style={{ backgroundImage: gp.css }} />
              {gp.label}
            </button>
          ))}
        </div>

        {layers.map((layer, idx) => (
          <div key={layer.id} className="space-y-2 rounded-md border border-line bg-raised/50 p-2">
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1.5">
                <span
                  className="h-4 w-4 rounded border border-line"
                  style={{
                    backgroundImage: serializeBackgroundLayers([{ ...layer, enabled: true }]),
                  }}
                />
                <span className="text-[11px] font-medium text-ink">
                  {layer.type === 'image'
                    ? 'Image Layer'
                    : layer.type === 'radial-gradient'
                    ? 'Radial Gradient'
                    : layer.type === 'conic-gradient'
                    ? 'Conic Gradient'
                    : 'Linear Gradient'}
                </span>
              </div>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  title="Move layer up"
                  disabled={idx === 0}
                  onClick={() => moveLayer(idx, -1)}
                  className="p-0.5 text-subtle hover:text-ink disabled:opacity-30"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title="Move layer down"
                  disabled={idx === layers.length - 1}
                  onClick={() => moveLayer(idx, 1)}
                  className="p-0.5 text-subtle hover:text-ink disabled:opacity-30"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title={layer.enabled ? 'Disable layer' : 'Enable layer'}
                  onClick={() =>
                    commitLayers(layers.map((l, i) => (i === idx ? { ...l, enabled: !l.enabled } : l)))
                  }
                  className="p-0.5 text-subtle hover:text-ink"
                >
                  {layer.enabled ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  title="Remove layer"
                  onClick={() => commitLayers(layers.filter((_, i) => i !== idx))}
                  className="p-0.5 text-subtle hover:text-negative"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>

            {layer.type === 'image' ? (
              <div className="space-y-1.5">
                <div className="flex gap-1">
                  <input
                    aria-label="Background Image URL"
                    value={layer.imageUrl || ''}
                    placeholder="https://..."
                    onChange={(e) => {
                      const clean = sanitizeImageUrl(e.target.value);
                      if (!clean && e.target.value) return;
                      commitLayers(
                        layers.map((l, i) => (i === idx ? { ...l, imageUrl: clean } : l))
                      );
                    }}
                    className="h-7 min-w-0 flex-1 rounded border border-line bg-surface px-2 text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onOpenMedia((url) => {
                        const clean = sanitizeImageUrl(url);
                        if (!clean) return;
                        commitLayers(
                          layers.map((l, i) => (i === idx ? { ...l, imageUrl: clean } : l))
                        );
                      })
                    }
                    className="h-7 rounded border border-line bg-surface px-2 text-[10px] text-ink hover:bg-soft"
                  >
                    Media
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div
                  className="h-5 w-full rounded border border-line"
                  style={{ backgroundImage: serializeBackgroundLayers([{ ...layer, enabled: true }]) }}
                />

                {layer.type === 'linear-gradient' && (
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-subtle">Angle</span>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      value={layer.angle ?? 180}
                      onInput={(e) => {
                        const angle = Number((e.target as HTMLInputElement).value);
                        commitLayers(
                          layers.map((l, i) => (i === idx ? { ...l, angle } : l)),
                          true
                        );
                      }}
                      onChange={(e) => {
                        const angle = Number(e.target.value);
                        commitLayers(layers.map((l, i) => (i === idx ? { ...l, angle } : l)));
                      }}
                      className="flex-1 accent-brand"
                    />
                    <span className="w-9 text-right text-[10px] text-ink">{layer.angle ?? 180}deg</span>
                    <button
                      type="button"
                      title="Reverse gradient stops"
                      onClick={() => {
                        const stops = (layer.stops || [])
                          .map((s) => ({ ...s, position: 100 - s.position }))
                          .reverse();
                        commitLayers(layers.map((l, i) => (i === idx ? { ...l, stops } : l)));
                      }}
                      className="rounded border border-line bg-surface p-1 text-subtle hover:text-ink"
                    >
                      <ArrowLeftRight className="h-3 w-3" />
                    </button>
                  </div>
                )}

                {layer.type === 'radial-gradient' && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <CssSegmentedButtons
                      label="Shape"
                      value={layer.radialShape || 'ellipse'}
                      options={[
                        { value: 'circle', label: 'Circle' },
                        { value: 'ellipse', label: 'Ellipse' },
                      ]}
                      onChange={(shape) =>
                        commitLayers(
                          layers.map((l, i) =>
                            i === idx ? { ...l, radialShape: shape as 'circle' | 'ellipse' } : l
                          )
                        )
                      }
                    />
                    <CssKeywordSelect
                      label="Center"
                      value={layer.radialPosition || 'center'}
                      options={[
                        { value: 'center', label: 'Center' },
                        { value: 'top', label: 'Top' },
                        { value: 'bottom', label: 'Bottom' },
                        { value: 'left', label: 'Left' },
                        { value: 'right', label: 'Right' },
                      ]}
                      onChange={(pos) =>
                        commitLayers(
                          layers.map((l, i) => (i === idx ? { ...l, radialPosition: pos } : l))
                        )
                      }
                    />
                  </div>
                )}

                {/* Color Stops */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-subtle">Color Stops</span>
                    <button
                      type="button"
                      onClick={() => {
                        const stops = [
                          ...(layer.stops || []),
                          { id: `st-${Date.now()}`, color: '#38bdf8', position: 50 },
                        ];
                        commitLayers(layers.map((l, i) => (i === idx ? { ...l, stops } : l)));
                      }}
                      className="rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] text-ink hover:bg-soft"
                    >
                      + Stop
                    </button>
                  </div>
                  {(layer.stops || []).map((st, sIdx) => (
                    <div key={st.id || sIdx} className="flex items-center gap-1">
                      <input
                        type="color"
                        value={/^#[0-9a-f]{6}$/i.test(st.color) ? st.color : '#1b6c80'}
                        onChange={(e) => {
                          const stops = (layer.stops || []).map((item, j) =>
                            j === sIdx ? { ...item, color: e.target.value } : item
                          );
                          commitLayers(layers.map((l, i) => (i === idx ? { ...l, stops } : l)));
                        }}
                        className="h-6 w-6 cursor-pointer rounded border border-line bg-surface p-0.5"
                      />
                      <input
                        value={st.color}
                        onChange={(e) => {
                          const stops = (layer.stops || []).map((item, j) =>
                            j === sIdx ? { ...item, color: e.target.value } : item
                          );
                          commitLayers(layers.map((l, i) => (i === idx ? { ...l, stops } : l)));
                        }}
                        className="h-6 min-w-0 flex-1 rounded border border-line bg-surface px-1.5 text-[10px]"
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={st.position}
                        aria-label={`Stop ${sIdx + 1} position %`}
                        onChange={(e) => {
                          const pos = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                          const stops = (layer.stops || []).map((item, j) =>
                            j === sIdx ? { ...item, position: pos } : item
                          );
                          commitLayers(layers.map((l, i) => (i === idx ? { ...l, stops } : l)));
                        }}
                        className="h-6 w-12 rounded border border-line bg-surface px-1 text-[10px]"
                      />
                      <span className="text-[10px] text-subtle">%</span>
                      {(layer.stops || []).length > 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            const stops = (layer.stops || []).filter((_, j) => j !== sIdx);
                            commitLayers(layers.map((l, i) => (i === idx ? { ...l, stops } : l)));
                          }}
                          className="p-0.5 text-subtle hover:text-negative"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Background Image Properties */}
      {(hasImageLayer || layers.length > 0) && (
        <div className="space-y-2 border-t border-rule pt-2">
          <div className="grid grid-cols-2 gap-2">
            <CssKeywordSelect
              label="Size"
              value={String(styles.backgroundSize || '')}
              options={[
                { value: 'cover', label: 'Cover' },
                { value: 'contain', label: 'Contain' },
                { value: 'auto', label: 'Auto' },
              ]}
              onChange={(v) => onChangeStyle({ backgroundSize: v })}
            />
            <CssKeywordSelect
              label="Position"
              value={String(styles.backgroundPosition || '')}
              options={[
                { value: 'center', label: 'Center' },
                { value: 'top left', label: 'Top Left' },
                { value: 'top center', label: 'Top Center' },
                { value: 'top right', label: 'Top Right' },
                { value: 'center left', label: 'Center Left' },
                { value: 'center right', label: 'Center Right' },
                { value: 'bottom left', label: 'Bottom Left' },
                { value: 'bottom center', label: 'Bottom Center' },
                { value: 'bottom right', label: 'Bottom Right' },
              ]}
              onChange={(v) => onChangeStyle({ backgroundPosition: v })}
            />
            <CssKeywordSelect
              label="Repeat"
              value={String(styles.backgroundRepeat || '')}
              options={[
                { value: 'no-repeat', label: 'No Repeat' },
                { value: 'repeat', label: 'Repeat' },
                { value: 'repeat-x', label: 'Repeat X' },
                { value: 'repeat-y', label: 'Repeat Y' },
              ]}
              onChange={(v) => onChangeStyle({ backgroundRepeat: v })}
            />
            <CssKeywordSelect
              label="Attachment"
              value={String(styles.backgroundAttachment || '')}
              options={[
                { value: 'scroll', label: 'Scroll' },
                { value: 'fixed', label: 'Fixed' },
                { value: 'local', label: 'Local' },
              ]}
              onChange={(v) => onChangeStyle({ backgroundAttachment: v })}
            />
          </div>
          <CssKeywordSelect
            label="Background Blend Mode"
            value={String(styles.backgroundBlendMode || '')}
            options={[
              { value: 'normal', label: 'Normal' },
              { value: 'multiply', label: 'Multiply' },
              { value: 'screen', label: 'Screen' },
              { value: 'overlay', label: 'Overlay' },
              { value: 'darken', label: 'Darken' },
              { value: 'lighten', label: 'Lighten' },
            ]}
            onChange={(v) => onChangeStyle({ backgroundBlendMode: v })}
          />
        </div>
      )}
    </div>
  );
}
