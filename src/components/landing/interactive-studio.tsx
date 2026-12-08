"use client";

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Code2,
  Copy,
  Layers,
  Monitor,
  Plus,
  RotateCcw,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
} from 'lucide-react';

/* -------------------------------------------------------------------------- */
/* Bento Tile C: Interactive Responsive Breakpoint Preview                    */
/* -------------------------------------------------------------------------- */

const BREAKPOINTS = [
  { id: 'desktop', label: '1280px', icon: Monitor, cols: 3, widthClass: 'w-full' },
  { id: 'tablet', label: '768px', icon: Tablet, cols: 2, widthClass: 'w-[78%]' },
  { id: 'mobile', label: '390px', icon: Smartphone, cols: 1, widthClass: 'w-[48%]' },
] as const;

export function ResponsiveBreakpointTile() {
  const [bp, setBp] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const current = BREAKPOINTS.find((item) => item.id === bp) ?? BREAKPOINTS[0];

  return (
    <div data-ui className="mt-5 flex flex-col gap-3">
      <div className="inline-flex w-fit rounded-lg border border-line bg-raised p-1" role="group" aria-label="Viewport width">
        {BREAKPOINTS.map((item) => {
          const Icon = item.icon;
          const active = bp === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setBp(item.id)}
              aria-pressed={active}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors ${
                active
                  ? 'bg-surface text-ink shadow-sm ring-1 ring-line'
                  : 'text-subtle hover:text-ink'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="num">{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex h-[132px] items-center justify-center rounded-lg border border-line bg-raised p-3">
        <div
          className={`${current.widthClass} rounded-md border border-line bg-surface p-2.5 transition-all duration-200`}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="h-2 w-12 rounded-full bg-ink/80" />
            <span className="h-2 w-6 rounded-full bg-brand/70" />
          </div>
          <div
            className={`grid gap-1.5 ${
              current.cols === 3 ? 'grid-cols-3' : current.cols === 2 ? 'grid-cols-2' : 'grid-cols-1'
            }`}
          >
            <div className="h-9 rounded bg-soft" />
            <div className="h-9 rounded bg-raised" />
            {current.cols !== 1 && <div className="h-9 rounded bg-raised" />}
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Bento Tile D: Interactive Theme Preset Switcher                            */
/* -------------------------------------------------------------------------- */

const PRESET_THEMES = [
  {
    id: 'editorial',
    name: 'Editorial',
    bg: '#f9fbfc',
    surface: '#ffffff',
    ink: '#131416',
    accent: '#1b6c80',
    border: '#e2e6ea',
  },
  {
    id: 'obsidian',
    name: 'Obsidian',
    bg: '#0b0f14',
    surface: '#121821',
    ink: '#f1f5f9',
    accent: '#38bdf8',
    border: '#1e293b',
  },
  {
    id: 'atelier',
    name: 'Atelier',
    bg: '#faf7f2',
    surface: '#ffffff',
    ink: '#1c1917',
    accent: '#9a3412',
    border: '#e7e5e4',
  },
  {
    id: 'emerald',
    name: 'Emerald',
    bg: '#f8fafc',
    surface: '#ffffff',
    ink: '#0f172a',
    accent: '#059669',
    border: '#e2e8f0',
  },
] as const;

export function ThemePresetTile() {
  const [selectedId, setSelectedId] = useState<(typeof PRESET_THEMES)[number]['id']>('editorial');
  const active = PRESET_THEMES.find((t) => t.id === selectedId) ?? PRESET_THEMES[0];

  return (
    <div data-ui className="mt-5 flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Site theme presets">
        {PRESET_THEMES.map((preset) => {
          const isSelected = preset.id === selectedId;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => setSelectedId(preset.id)}
              aria-pressed={isSelected}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors ${
                isSelected
                  ? 'border-brand bg-soft text-ink'
                  : 'border-line bg-surface text-subtle hover:bg-raised hover:text-ink'
              }`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full border border-black/15"
                style={{ backgroundColor: preset.accent }}
                aria-hidden="true"
              />
              <span>{preset.name}</span>
            </button>
          );
        })}
      </div>

      <div
        className="flex h-[132px] flex-col justify-between rounded-lg p-3.5 transition-colors duration-200"
        style={{
          backgroundColor: active.bg,
          border: `1px solid ${active.border}`,
          color: active.ink,
        }}
      >
        <div className="flex items-center justify-between text-[11px] font-medium opacity-80">
          <span>Flint &amp; Clay</span>
          <span>Work / Shop</span>
        </div>
        <div>
          <div className="text-[15px] font-semibold leading-tight tracking-tight">
            Wheel-thrown stoneware
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span
              className="inline-flex h-6 items-center rounded px-2.5 text-[11px] font-medium text-white"
              style={{ backgroundColor: active.accent }}
            >
              Browse objects
            </span>
            <span
              className="inline-flex h-6 items-center rounded px-2 text-[11px]"
              style={{ backgroundColor: active.surface, border: `1px solid ${active.border}` }}
            >
              Studio notes
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Section 3: Interactive Live Studio                                         */
/* -------------------------------------------------------------------------- */

type StudioBlockType = 'Navbar' | 'Text' | 'Button' | 'Image' | 'Pricing';

interface StudioBlock {
  id: string;
  type: StudioBlockType;
  text: string;
  subtext?: string;
}

const INITIAL_BLOCKS: StudioBlock[] = [
  { id: 'blk-nav', type: 'Navbar', text: 'Flint & Clay', subtext: 'Work, Studio, Contact' },
  { id: 'blk-text', type: 'Text', text: 'Objects for everyday use', subtext: 'Small-batch ceramics fired in Pune.' },
  { id: 'blk-btn', type: 'Button', text: 'Explore the collection' },
];

const BLOCK_TILE: Record<StudioBlockType, string> = {
  Navbar: 'N',
  Text: 'T',
  Button: 'B',
  Image: 'I',
  Pricing: 'Pr',
};

export function LiveStudio() {
  const [blocks, setBlocks] = useState<StudioBlock[]>(INITIAL_BLOCKS);
  const [selectedId, setSelectedId] = useState<string>('blk-text');
  const [width, setWidth] = useState(520);
  const [padding, setPadding] = useState(16);
  const [radius, setRadius] = useState(8);
  const [fontSize, setFontSize] = useState(22);
  const [accent, setAccent] = useState(true);
  const [align, setAlign] = useState<'left' | 'center'>('left');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');

  const selectedBlock = blocks.find((b) => b.id === selectedId) ?? blocks[0] ?? null;
  const selectedIndex = selectedBlock ? blocks.findIndex((b) => b.id === selectedBlock.id) : -1;

  const addBlock = (type: Exclude<StudioBlockType, 'Navbar'>) => {
    const id = `blk-${Date.now().toString(36)}`;
    const defaults: Record<Exclude<StudioBlockType, 'Navbar'>, Omit<StudioBlock, 'id'>> = {
      Text: { type: 'Text', text: 'Fired in small runs', subtext: 'Natural ash glaze on stoneware clay.' },
      Button: { type: 'Button', text: 'Reserve a piece' },
      Image: { type: 'Image', text: 'Kiln shelf photograph', subtext: '4:3 studio frame' },
      Pricing: { type: 'Pricing', text: 'Workshop Session', subtext: '2 hours, clay and glazing included' },
    };
    setBlocks((prev) => [...prev, { id, ...defaults[type] }]);
    setSelectedId(id);
  };

  const updateSelectedText = (value: string) => {
    if (!selectedBlock) return;
    setBlocks((prev) => prev.map((b) => (b.id === selectedBlock.id ? { ...b, text: value } : b)));
  };

  const moveBlock = (direction: -1 | 1) => {
    if (selectedIndex < 0) return;
    const nextIndex = selectedIndex + direction;
    if (nextIndex < 0 || nextIndex >= blocks.length) return;
    setBlocks((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(selectedIndex, 1);
      copy.splice(nextIndex, 0, moved);
      return copy;
    });
  };

  const deleteSelected = () => {
    if (!selectedBlock || blocks.length <= 1) return;
    const nextBlocks = blocks.filter((b) => b.id !== selectedBlock.id);
    setBlocks(nextBlocks);
    setSelectedId(nextBlocks[Math.max(0, selectedIndex - 1)].id);
  };

  const resetStudio = () => {
    setBlocks(INITIAL_BLOCKS);
    setSelectedId('blk-text');
    setWidth(520);
    setPadding(16);
    setRadius(8);
    setFontSize(22);
    setAccent(true);
    setAlign('left');
    setDevice('desktop');
  };

  const effectiveWidth = device === 'mobile' ? Math.min(width, 350) : width;

  return (
    <div data-ui className="overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_12px_36px_-18px_rgba(19,20,22,0.12)]">
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="text-[13px] font-semibold text-ink">Flint &amp; Clay</span>
          <span className="ui-mono rounded bg-raised px-2 py-0.5 text-[11px] text-subtle">
            {blocks.length} blocks
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['Text', 'Button', 'Image', 'Pricing'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => addBlock(type)}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-line bg-raised px-2.5 text-[12px] font-medium text-ink transition-colors hover:border-control hover:bg-active active:scale-[0.98]"
            >
              <Plus className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
              <span>{type}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-line bg-raised p-0.5" role="group" aria-label="Canvas device width">
            <button
              type="button"
              onClick={() => setDevice('desktop')}
              aria-label="Desktop canvas preview"
              aria-pressed={device === 'desktop'}
              className={`inline-flex h-7 w-8 items-center justify-center rounded transition-colors ${
                device === 'desktop' ? 'bg-surface text-ink shadow-sm' : 'text-subtle hover:text-ink'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setDevice('mobile')}
              aria-label="Mobile canvas preview"
              aria-pressed={device === 'mobile'}
              className={`inline-flex h-7 w-8 items-center justify-center rounded transition-colors ${
                device === 'mobile' ? 'bg-surface text-ink shadow-sm' : 'text-subtle hover:text-ink'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            onClick={resetStudio}
            aria-label="Reset studio canvas"
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12px] text-subtle transition-colors hover:bg-raised hover:text-ink"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px]">
        {/* Interactive Canvas Area */}
        <div className="studio-grid-bg flex min-h-[380px] items-start justify-center overflow-x-auto p-5 sm:p-8">
          <div
            className="w-full rounded-xl border border-line bg-surface p-4 transition-all duration-200"
            style={{ maxWidth: effectiveWidth }}
          >
            <div className="flex flex-col gap-2.5">
              {blocks.map((block) => {
                const isSelected = selectedBlock?.id === block.id;
                return (
                  <button
                    key={block.id}
                    type="button"
                    onClick={() => setSelectedId(block.id)}
                    aria-pressed={isSelected}
                    className={`group relative w-full text-left transition-all duration-150 ${
                      isSelected
                        ? 'ring-2 ring-brand ring-offset-2 ring-offset-surface'
                        : 'hover:ring-1 hover:ring-control'
                    }`}
                    style={{
                      padding: block.type === 'Navbar' ? '10px 12px' : `${padding}px`,
                      borderRadius: `${radius}px`,
                      backgroundColor:
                        block.type === 'Navbar'
                          ? '#f7f9fa'
                          : isSelected
                          ? '#f8fbfc'
                          : '#ffffff',
                      textAlign: align,
                    }}
                  >
                    {isSelected && (
                      <span className="ui-mono absolute -top-2.5 left-2 rounded bg-brand px-1.5 py-0.5 text-[10px] font-medium text-white">
                        {block.type}
                      </span>
                    )}

                    {block.type === 'Navbar' && (
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-[13px] font-semibold text-ink">{block.text}</span>
                        <span className="text-[12px] text-subtle">{block.subtext}</span>
                      </div>
                    )}

                    {block.type === 'Text' && (
                      <div>
                        <div
                          className="font-semibold leading-tight tracking-tight text-ink transition-all"
                          style={{ fontSize: `${fontSize}px` }}
                        >
                          {block.text || 'Empty heading'}
                        </div>
                        {block.subtext && (
                          <p className="mt-1.5 text-[13px] leading-relaxed text-subtle">{block.subtext}</p>
                        )}
                      </div>
                    )}

                    {block.type === 'Button' && (
                      <div className={align === 'center' ? 'flex justify-center' : 'flex justify-start'}>
                        <span
                          className="inline-flex h-10 items-center px-4 text-[13px] font-medium text-white transition-colors"
                          style={{
                            borderRadius: `${Math.max(4, radius - 2)}px`,
                            backgroundColor: accent ? '#1b6c80' : '#131416',
                          }}
                        >
                          {block.text || 'Button'}
                        </span>
                      </div>
                    )}

                    {block.type === 'Image' && (
                      <div
                        className="flex h-24 w-full flex-col items-center justify-center border border-line bg-raised text-center"
                        style={{ borderRadius: `${Math.max(4, radius - 2)}px` }}
                      >
                        <span className="text-[12px] font-medium text-ink">{block.text}</span>
                        <span className="ui-mono mt-0.5 text-[10.5px] text-subtle">{block.subtext}</span>
                      </div>
                    )}

                    {block.type === 'Pricing' && (
                      <div className="flex flex-wrap items-center justify-between gap-3 border border-line bg-raised/60 p-3" style={{ borderRadius: `${Math.max(4, radius - 2)}px` }}>
                        <div>
                          <div className="text-[13px] font-semibold text-ink">{block.text}</div>
                          <div className="text-[11.5px] text-subtle">{block.subtext}</div>
                        </div>
                        <span
                          className="inline-flex h-7 items-center px-2.5 text-[11.5px] font-medium text-white"
                          style={{
                            borderRadius: `${Math.max(4, radius - 2)}px`,
                            backgroundColor: accent ? '#1b6c80' : '#131416',
                          }}
                        >
                          Book spot
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Style Inspector */}
        <div className="flex flex-col justify-between border-t border-line bg-surface p-5 lg:border-l lg:border-t-0">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-rule">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold text-ink">Style Inspector</span>
                {selectedBlock && (
                  <span className="ui-mono rounded bg-soft px-1.5 py-0.5 text-[11px] font-medium text-brand">
                    {BLOCK_TILE[selectedBlock.type]} {selectedBlock.type}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => moveBlock(-1)}
                  disabled={selectedIndex <= 0}
                  aria-label="Move block up"
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-line text-subtle transition-colors hover:bg-raised hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => moveBlock(1)}
                  disabled={selectedIndex < 0 || selectedIndex >= blocks.length - 1}
                  aria-label="Move block down"
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-line text-subtle transition-colors hover:bg-raised hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {selectedBlock && (
              <div className="mt-4">
                <label htmlFor="studio-block-text" className="block text-[12px] font-medium text-subtle">
                  Block label
                </label>
                <input
                  id="studio-block-text"
                  type="text"
                  value={selectedBlock.text}
                  onChange={(e) => updateSelectedText(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-md border border-control bg-surface px-3 text-[13px] text-ink outline-none transition-colors focus:border-brand"
                />
              </div>
            )}

            <div className="mt-4 divide-y divide-rule">
              <div className="flex h-11 items-center gap-3">
                <label htmlFor="ctrl-width" className="w-16 shrink-0 text-[12.5px] text-subtle">
                  Width
                </label>
                <input
                  id="ctrl-width"
                  type="range"
                  min={320}
                  max={620}
                  value={width}
                  onChange={(e) => setWidth(Number(e.target.value))}
                  className="h-1.5 flex-1 cursor-pointer accent-brand"
                />
                <span className="num w-12 text-right text-[12px] font-medium text-ink">{width}px</span>
              </div>

              <div className="flex h-11 items-center gap-3">
                <label htmlFor="ctrl-padding" className="w-16 shrink-0 text-[12.5px] text-subtle">
                  Padding
                </label>
                <input
                  id="ctrl-padding"
                  type="range"
                  min={8}
                  max={32}
                  value={padding}
                  onChange={(e) => setPadding(Number(e.target.value))}
                  className="h-1.5 flex-1 cursor-pointer accent-brand"
                />
                <span className="num w-12 text-right text-[12px] font-medium text-ink">{padding}px</span>
              </div>

              <div className="flex h-11 items-center gap-3">
                <label htmlFor="ctrl-radius" className="w-16 shrink-0 text-[12.5px] text-subtle">
                  Radius
                </label>
                <input
                  id="ctrl-radius"
                  type="range"
                  min={0}
                  max={18}
                  value={radius}
                  onChange={(e) => setRadius(Number(e.target.value))}
                  className="h-1.5 flex-1 cursor-pointer accent-brand"
                />
                <span className="num w-12 text-right text-[12px] font-medium text-ink">{radius}px</span>
              </div>

              <div className="flex h-11 items-center gap-3">
                <label htmlFor="ctrl-fontsize" className="w-16 shrink-0 text-[12.5px] text-subtle">
                  Type
                </label>
                <input
                  id="ctrl-fontsize"
                  type="range"
                  min={16}
                  max={30}
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="h-1.5 flex-1 cursor-pointer accent-brand"
                />
                <span className="num w-12 text-right text-[12px] font-medium text-ink">{fontSize}px</span>
              </div>

              <div className="flex h-11 items-center justify-between">
                <span className="text-[12.5px] text-subtle">Align</span>
                <div className="inline-flex rounded border border-line bg-raised p-0.5" role="group" aria-label="Text alignment">
                  {(['left', 'center'] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => setAlign(dir)}
                      aria-pressed={align === dir}
                      className={`h-6 rounded px-2 text-[11.5px] font-medium capitalize transition-colors ${
                        align === dir ? 'bg-surface text-ink shadow-sm' : 'text-subtle hover:text-ink'
                      }`}
                    >
                      {dir}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex h-11 items-center justify-between">
                <span className="text-[12.5px] text-subtle">Brand accent</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={accent}
                  aria-label="Toggle brand accent color"
                  onClick={() => setAccent((v) => !v)}
                  className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                    accent ? 'bg-brand' : 'bg-control'
                  }`}
                >
                  <span
                    className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                      accent ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between gap-2 pt-3 border-t border-rule">
            <button
              type="button"
              onClick={deleteSelected}
              disabled={blocks.length <= 1}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-transparent px-2.5 text-[12px] font-medium text-[var(--negative)] transition-colors hover:bg-[var(--negative-soft)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Remove</span>
            </button>
            <Link
              href="/editor"
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-ink px-3.5 text-[12.5px] font-medium text-white transition-colors hover:bg-brand"
            >
              <span>Open full editor</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Section 4: Workflow Showcase (Dark Obsidian Studio Band)                   */
/* -------------------------------------------------------------------------- */

const PROMPTS = [
  {
    id: 'ceramic',
    prompt: 'A calm portfolio for a ceramic studio with a two-column gallery',
    sections: [
      { type: 'Navbar', detail: 'Flint & Clay, 3 navigation links' },
      { type: 'Hero', detail: 'Objects for everyday use' },
      { type: 'Gallery', detail: '2-column stoneware showcase, 6 captions' },
      { type: 'Footer', detail: 'Studio hours and contact form' },
    ],
  },
  {
    id: 'saas',
    prompt: 'A developer analytics landing page with pricing tiers and FAQ',
    sections: [
      { type: 'Navbar', detail: 'MetricPulse, Sign in and Start CTA' },
      { type: 'Hero', detail: 'Split layout with live event log preview' },
      { type: 'Pricing', detail: '3 transparent tiers with monthly toggle' },
      { type: 'FAQ', detail: '5 expandable technical questions' },
    ],
  },
  {
    id: 'bakery',
    prompt: 'A neighborhood sourdough bakery menu with pickup booking',
    sections: [
      { type: 'Navbar', detail: 'Hearth & Grain, Daily Bake schedule' },
      { type: 'Hero', detail: 'Morning bake times and location badge' },
      { type: 'Table', detail: 'Loaf schedule, hydration and availability' },
      { type: 'Booking', detail: 'Weekend pickup reservation form' },
    ],
  },
] as const;

const EXPORT_FILES = {
  html: {
    name: 'index.html',
    code: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Flint &amp; Clay</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <header class="site-nav">
    <strong>Flint &amp; Clay</strong>
    <nav><a href="#work">Work</a><a href="#contact">Contact</a></nav>
  </header>
  <main class="cc-hero">
    <h1>Objects for everyday use</h1>
    <a class="cc-btn" href="#work">Browse collection</a>
  </main>
</body>
</html>`,
  },
  css: {
    name: 'styles.css',
    code: `:root {
  --bg: #f9fbfc;
  --ink: #131416;
  --accent: #1b6c80;
  --radius: 8px;
}

body {
  margin: 0;
  font-family: "IBM Plex Sans", sans-serif;
  background: var(--bg);
  color: var(--ink);
}

.cc-btn {
  display: inline-flex;
  padding: 10px 18px;
  border-radius: var(--radius);
  background: var(--accent);
  color: #ffffff;
  text-decoration: none;
}`,
  },
  nextjs: {
    name: 'app/page.tsx',
    code: `export default function HomePage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-20">
      <h1 className="text-4xl font-semibold tracking-tight">
        Objects for everyday use
      </h1>
      <p className="mt-4 text-neutral-600">
        Small-batch stoneware fired weekly.
      </p>
      <a
        href="#collection"
        className="mt-6 inline-flex rounded-md bg-[#1b6c80] px-5 py-2.5 text-white"
      >
        Browse collection
      </a>
    </main>
  );
}`,
  },
} as const;

export function WorkflowShowcase() {
  const [step, setStep] = useState<'prompt' | 'refine' | 'export'>('prompt');
  const [promptIdx, setPromptIdx] = useState(0);
  const [selectedLayer, setSelectedLayer] = useState(1);
  const [exportTab, setExportTab] = useState<'html' | 'css' | 'nextjs'>('html');
  const [copied, setCopied] = useState(false);

  const activePrompt = PROMPTS[promptIdx];
  const activeFile = EXPORT_FILES[exportTab];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[360px_1fr] lg:items-start">
      {/* Left 3-Step Selector */}
      <div className="flex flex-col gap-3" role="tablist" aria-label="Website builder workflow">
        {[
          {
            id: 'prompt' as const,
            icon: Sparkles,
            title: 'Start with a prompt or blank canvas',
            desc: 'Describe the page you need and CanvasCraft generates structured, editable blocks in seconds.',
          },
          {
            id: 'refine' as const,
            icon: Layers,
            title: 'Refine layers and breakpoints',
            desc: 'Inspect nested containers, tweak spacing and type tokens, and preview desktop, tablet, and mobile.',
          },
          {
            id: 'export' as const,
            icon: Code2,
            title: 'Export clean code or publish',
            desc: 'Download standalone HTML/CSS or a Next.js App Router project as a ZIP with zero vendor lock-in.',
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = step === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStep(item.id)}
              className={`flex items-start gap-3.5 rounded-xl border p-4 text-left transition-colors ${
                active
                  ? 'border-[#3898b0] bg-[#161d24] text-[#f4f6f8]'
                  : 'border-[#222c37] bg-transparent text-[#9aa5b1] hover:border-[#303d4c] hover:bg-[#131920] hover:text-[#f4f6f8]'
              }`}
            >
              <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                  active
                    ? 'border-[#3898b0]/50 bg-[#1b6c80]/25 text-[#67c3d9]'
                    : 'border-[#27323f] bg-[#161d24] text-[#9aa5b1]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-[15px] font-semibold leading-snug text-[#f4f6f8]">
                  {item.title}
                </span>
                <span className="mt-1.5 block text-[13.5px] leading-relaxed text-[#9aa5b1]">
                  {item.desc}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Right Interactive Stage */}
      <div
        role="tabpanel"
        className="min-h-[380px] rounded-2xl border border-[#27323f] bg-[#161d24] p-5 sm:p-6"
      >
        {step === 'prompt' && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#27323f]">
              <span className="text-[13px] font-medium text-[#f4f6f8]">AI Template Generator</span>
              <div className="flex flex-wrap gap-1.5">
                {PROMPTS.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPromptIdx(idx)}
                    className={`h-7 rounded-md px-2.5 text-[12px] font-medium capitalize transition-colors ${
                      promptIdx === idx
                        ? 'bg-[#1b6c80] text-white'
                        : 'bg-[#1d2630] text-[#9aa5b1] hover:text-white'
                    }`}
                  >
                    {p.id}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-[#27323f] bg-[#0f1419] px-4 py-3">
              <div className="text-[11px] font-medium text-[#9aa5b1]">Prompt</div>
              <div className="mt-1 text-[14px] text-[#f4f6f8]">{activePrompt.prompt}</div>
            </div>

            <div className="mt-5">
              <div className="mb-2.5 flex items-center justify-between text-[12px] text-[#9aa5b1]">
                <span>Generated page sections</span>
                <span className="ui-mono">4 blocks ready</span>
              </div>
              <div className="space-y-2">
                {activePrompt.sections.map((sec) => (
                  <div
                    key={sec.type}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[#27323f] bg-[#1d2630] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-3">
                      <span className="ui-mono rounded bg-[#0f1419] px-2 py-0.5 text-[11px] font-medium text-[#67c3d9]">
                        {sec.type}
                      </span>
                      <span className="text-[13px] text-[#f4f6f8]">{sec.detail}</span>
                    </div>
                    <Check className="h-4 w-4 shrink-0 text-[#4ade80]" aria-hidden="true" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 'refine' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[#27323f] bg-[#0f1419] p-4">
              <div className="mb-3 text-[12px] font-medium text-[#9aa5b1]">Layer Tree</div>
              <div className="space-y-1.5">
                {[
                  { name: 'Navbar', depth: 0, meta: 'Sticky, 64px' },
                  { name: 'Hero Section', depth: 0, meta: '2-column grid' },
                  { name: 'Heading', depth: 1, meta: '48px, -0.03em' },
                  { name: 'Action Button', depth: 1, meta: 'Brand fill' },
                  { name: 'Pricing Grid', depth: 0, meta: '3 columns' },
                ].map((layer, idx) => (
                  <button
                    key={layer.name}
                    type="button"
                    onClick={() => setSelectedLayer(idx)}
                    style={{ paddingLeft: `${12 + layer.depth * 18}px` }}
                    className={`flex w-full items-center justify-between rounded-md py-2 pr-3 text-left text-[12.5px] transition-colors ${
                      selectedLayer === idx
                        ? 'bg-[#1b6c80] text-white'
                        : 'text-[#d1d7de] hover:bg-[#161d24]'
                    }`}
                  >
                    <span className="font-medium">{layer.name}</span>
                    <span className="ui-mono text-[10.5px] opacity-80">{layer.meta}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[#27323f] bg-[#0f1419] p-4">
              <div className="mb-3 text-[12px] font-medium text-[#9aa5b1]">Responsive Overrides</div>
              <div className="space-y-3">
                {[
                  ['Desktop (1280px)', '12 columns, 48px gutter'],
                  ['Tablet (768px)', '2 columns, stacked hero'],
                  ['Mobile (390px)', '1 column, 44px touch targets'],
                ].map(([label, spec]) => (
                  <div key={label} className="rounded-lg border border-[#27323f] bg-[#161d24] p-3">
                    <div className="text-[12.5px] font-medium text-[#f4f6f8]">{label}</div>
                    <div className="ui-mono mt-1 text-[11px] text-[#9aa5b1]">{spec}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 'export' && (
          <div id="export">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#27323f]">
              <div className="flex items-center gap-1" role="tablist" aria-label="Exported source files">
                {(['html', 'css', 'nextjs'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={exportTab === tab}
                    onClick={() => setExportTab(tab)}
                    className={`ui-mono h-8 rounded-md px-3 text-[12px] font-medium transition-colors ${
                      exportTab === tab
                        ? 'bg-[#1b6c80] text-white'
                        : 'text-[#9aa5b1] hover:bg-[#1d2630] hover:text-white'
                    }`}
                  >
                    {EXPORT_FILES[tab].name}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#27323f] bg-[#0f1419] px-3 text-[12px] font-medium text-[#f4f6f8] transition-colors hover:border-[#3898b0]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#4ade80]" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-[#9aa5b1]" aria-hidden="true" />
                    <span>Copy code</span>
                  </>
                )}
              </button>
            </div>

            <pre className="ui-mono mt-4 max-h-[270px] overflow-auto rounded-xl border border-[#27323f] bg-[#0b0f14] p-4 text-[12.5px] leading-relaxed text-[#e2e8f0]">
              <code>{activeFile.code}</code>
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Section 5: Workspace Dialog CTA                                            */
/* -------------------------------------------------------------------------- */

export function WorkspaceDialog() {
  const [name, setName] = useState('My studio site');
  const [mode, setMode] = useState<'blank' | 'template'>('blank');
  const href = `/editor?name=${encodeURIComponent(name.trim() || 'Untitled site')}&mode=${mode}`;

  return (
    <div
      data-ui
      className="w-full max-w-[440px] rounded-2xl border border-white/15 bg-surface p-6 text-ink shadow-[0_24px_48px_-16px_rgba(0,0,0,0.35)] sm:p-7"
    >
      <h3 className="text-[20px] font-semibold tracking-tight text-ink">Name your workspace</h3>
      <p className="mt-1 text-[13.5px] text-subtle">You can rename or export it anytime inside the editor.</p>

      <label htmlFor="workspace-name" className="mt-5 block text-[12.5px] font-medium text-ink">
        Workspace name
      </label>
      <input
        id="workspace-name"
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Untitled site"
        className="mt-1.5 h-11 w-full rounded-lg border border-control bg-surface px-3.5 text-[14px] text-ink outline-none transition-colors focus:border-brand"
      />

      <div className="mt-4">
        <span className="block text-[12.5px] font-medium text-ink">Starting point</span>
        <div className="mt-1.5 grid grid-cols-2 gap-2" role="group" aria-label="Starting point">
          {(
            [
              ['blank', 'Blank canvas'],
              ['template', 'AI template'],
            ] as const
          ).map(([value, label]) => {
            const active = mode === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => setMode(value)}
                aria-pressed={active}
                className={`h-10 rounded-lg border text-[13px] font-medium transition-colors ${
                  active
                    ? 'border-brand bg-soft text-ink'
                    : 'border-line bg-surface text-subtle hover:bg-raised hover:text-ink'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <Link
        href={href}
        className="mt-6 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-ink text-[14px] font-medium text-white transition-colors hover:bg-brand"
      >
        <span>Open the editor</span>
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  );
}
