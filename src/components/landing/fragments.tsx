"use client";

import { useState } from 'react';
import Link from 'next/link';

const typeTile: Record<string, string> = {
  Text: 'T',
  Button: 'B',
  Image: 'I',
  Navbar: 'N',
  Footer: 'F',
  Form: 'Fm',
  Carousel: 'C',
  RawHTML: '<>',
};

function CanvasRows({ rows, selected = 0 }: { rows: { type: string; value: string }[]; selected?: number }) {
  return (
  <div className="bg-surface ring-1 ring-line rounded-md overflow-hidden">
      {rows.map((row, i) => (
        <div key={`${row.type}-${i}`} className={`flex items-center gap-2 px-2.5 py-2 ${i === selected ? 'bg-soft' : ''}`}>
          <span className="num flex h-5 w-5 shrink-0 items-center justify-center rounded bg-raised text-[10px] text-subtle">
            {typeTile[row.type] ?? '·'}
          </span>
          <span className="text-[12px] font-medium text-ink">{row.type}</span>
          <span className="truncate text-[12px] text-subtle">{row.value}</span>
          <span className="num ml-auto text-[10px] text-subtle">⠿</span>
        </div>
      ))}
    </div>
  );
}

export function HeroInspector() {
  return (
    <div data-ui className="w-full rounded-lg border border-line bg-surface p-4">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-[13px] font-medium text-ink">Styles</span>
        <span className="num rounded bg-raised px-1.5 py-0.5 text-[11px] text-subtle">Text</span>
      </div>
      {[['Padding', '16px'], ['Font size', '18px'], ['Line height', '1.5'], ['Colour', '#131416']].map(([label, value]) => (
        <div key={label} data-ui="" className="flex h-11 items-center justify-between border-b border-rule">
          <span className="text-[13px] text-subtle">{label}</span>
          <span className="num text-[13px] text-ink">{value}</span>
        </div>
      ))}
      <div className="mt-4 flex items-center gap-2">
        <span className="h-7 w-7 rounded bg-raised ring-1 ring-line" />
        <span className="h-7 w-7 rounded bg-soft ring-1 ring-brand" />
        <span className="h-7 w-7 rounded bg-active" />
      </div>
    </div>
  );
}

export function HeroDemo() {
  return (
    <div data-ui className="relative w-full max-w-[368px] rounded-lg border border-line bg-raised p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="num text-[11px] text-subtle">untitled site / canvas</span>
        <span className="num text-[11px] text-subtle">2 blocks</span>
      </div>
      <CanvasRows rows={[
        { type: 'Text', value: 'Type something...' },
        { type: 'Button', value: 'Click me' },
      ]} />
      <svg className="cursor-nudge absolute bottom-3 right-6 h-6 w-6 text-ink" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M5 2.5 19 12l-6.6 1.2L9.4 19 5 2.5Z" />
      </svg>
    </div>
  );
}

type Command = { name: string; detail: string; keys: string[] };

const commands: Command[] = [
  { name: 'Drop a component', detail: 'Pick from nine blocks and place them on the canvas.', keys: ['↑', '↓'] },
  { name: 'Tune every detail', detail: 'Set spacing, type, colour and background in the style panel.', keys: ['↵'] },
  { name: 'Generate with AI', detail: 'Describe a page and get a starting template in seconds.', keys: ['↵'] },
  { name: 'Preview any screen', detail: 'Check desktop, tablet and phone before you publish.', keys: ['↵'] },
  { name: 'Export clean code', detail: 'Download production-ready HTML and CSS as a ZIP.', keys: ['↵'] },
  { name: 'Save your work', detail: 'Sign in to keep your projects in one workspace.', keys: ['↵'] },
  { name: 'Publish a site', detail: 'Put your finished design on a live URL.', keys: ['↵'] },
  { name: 'Add raw HTML', detail: 'Drop in custom markup when you need full control.', keys: ['↵'] },
];

export function CommandList() {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const matches = commands.filter((c) => c.name.toLowerCase().includes(query.toLowerCase()));
  const current = Math.min(active, Math.max(0, matches.length - 1));

  return (
    <div data-ui className="w-full">
      <div className="flex h-[1.9em] min-h-[56px] items-center rounded-md bg-raised px-4">
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActive(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, matches.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          }}
          placeholder="Find a command"
          aria-label="Find a command"
          className="w-full bg-transparent text-[clamp(20px,3vw,44px)] text-ink outline-none placeholder:text-subtle"
        />
      </div>
      <div role="listbox" aria-label="CanvasCraft commands" className="mt-4">
        {matches.length === 0 && <p className="py-6 text-[16px] text-subtle">No command matches that.</p>}
        {matches.map((command, i) => (
          <div key={command.name} role="option" aria-selected={i === current}>
            <button
              type="button"
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onClick={() => setActive(i)}
              className={`group flex w-full items-center gap-4 border-0 py-2 text-left transition-colors duration-150 ${
                i === current ? 'bg-brand px-4 text-white' : 'px-4 text-ink hover:bg-raised'
              }`}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[clamp(30px,4.6vw,76px)] font-medium leading-[1.1] tracking-[-0.02em]">
                  {command.name}
                </span>
                {i === current && (
                  <span className="block pb-4 pt-2 text-[17px] font-normal leading-[1.4] text-white/90">{command.detail}</span>
                )}
              </span>
              <span className="ml-auto hidden shrink-0 gap-1 sm:flex">
                {command.keys.map((key, k) => (
                  <kbd key={k} className="num flex h-[1.9em] w-[1.9em] items-center justify-center rounded bg-raised text-[11px] text-subtle">{key}</kbd>
                ))}
              </span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

type Block = { type: string; text: string };

export function LiveDemo() {
  const [blocks, setBlocks] = useState<Block[]>([
    { type: 'Navbar', text: 'Flint & Clay' },
    { type: 'Text', text: 'Objects for everyday use' },
  ]);
  const [selected, setSelected] = useState(1);
  const [width, setWidth] = useState(320);
  const [padding, setPadding] = useState(16);
  const [radius, setRadius] = useState(8);
  const [accent, setAccent] = useState(true);
  const [more, setMore] = useState(false);

  const add = (type: string) => {
    const text = type === 'Text' ? 'A short line of copy' : type === 'Button' ? 'Shop the collection' : 'Studio photograph';
    setBlocks((b) => [...b, { type, text }]);
    setSelected(blocks.length);
  };

  const control = (label: string, value: string, min: number, max: number, set: (n: number) => void) => (
  <div data-ui="" className="flex h-11 items-center gap-3 border-b border-rule">
      <span className="w-16 shrink-0 text-[13px] text-subtle">{label}</span>
      <input
        type="range" min={min} max={max} value={Number(value.replace(/[^\d]/g, '')) || min}
        onChange={(e) => set(Number(e.target.value))}
        aria-label={label}
        className="h-1 flex-1 cursor-pointer accent-brand"
      />
      <span className="num w-12 text-right text-[12px] text-ink">{value}</span>
    </div>
  );

  return (
    <div data-ui className="flex w-full flex-col overflow-hidden rounded-lg border border-line bg-surface md:h-[480px] md:flex-row">
      <div className="flex min-h-[360px] flex-1 flex-col bg-raised p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-[13px] font-medium text-ink">Untitled site</span>
          <span className="num rounded bg-surface px-1.5 py-0.5 text-[10px] text-subtle">draft</span>
        </div>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {['Text', 'Button', 'Image'].map((type) => (
            <button key={type} type="button" onClick={() => add(type)} className="rounded bg-surface px-2.5 py-1.5 text-[12px] text-ink hover:bg-active">
              + {type}
            </button>
          ))}
        </div>
        <div className="flex flex-1 items-start justify-center overflow-auto">
          <div className="w-full rounded-md bg-surface p-3" style={{ maxWidth: width }}>
            {blocks.map((block, i) => (
              <button
                type="button" key={`${block.type}-${i}`} onClick={() => setSelected(i)}
                className={`mb-2 flex w-full items-center gap-2 rounded border p-2 text-left transition-colors ${i === selected ? 'border-brand bg-soft' : 'border-transparent bg-raised hover:bg-active'}`}
                style={i === selected ? { padding, borderRadius: radius, width: `${Math.min(100, (width / 400) * 100)}%` } : undefined}
              >
                <span className="num flex h-5 w-5 items-center justify-center rounded bg-surface text-[10px] text-subtle">{typeTile[block.type]}</span>
                <span className="truncate text-[13px] text-ink">{block.text}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
{/* taste-skill-ignore */} <div className="w-full shrink-0 border-t border-line p-4 md:w-[38%] md:border-l md:border-t-0">
        <p className="mb-3 text-[13px] font-medium text-ink">Style panel</p>
        {control('Width', `${width}px`, 240, 400, setWidth)}
        {control('Padding', `${padding}px`, 0, 32, setPadding)}
        {control('Radius', `${radius}px`, 0, 16, setRadius)}
  <div data-ui="" className="flex h-11 items-center gap-3 border-b border-rule">
          <span className="w-16 shrink-0 text-[13px] text-subtle">Accent</span>
          <button type="button" role="switch" aria-checked={accent} onClick={() => setAccent(!accent)}
            className={`h-5 w-9 rounded-full p-0.5 transition-colors ${accent ? 'bg-brand' : 'bg-control'}`}>
            <span className={`block h-4 w-4 rounded-full bg-white transition-transform ${accent ? 'translate-x-4' : ''}`} />
          </button>
          <span className="num ml-auto text-[12px] text-ink">{accent ? 'on' : 'off'}</span>
        </div>
        {more && (
          <>
  <div data-ui="" className="flex h-11 items-center gap-3 border-b border-rule">
              <span className="w-16 shrink-0 text-[13px] text-subtle">Type</span>
              <span className="text-[13px] text-ink">IBM Plex Sans</span>
            </div>
  <div data-ui="" className="flex h-11 items-center gap-3 border-b border-rule">
              <span className="w-16 shrink-0 text-[13px] text-subtle">Blocks</span>
              <span className="num text-[12px] text-ink">{blocks.length}</span>
            </div>
          </>
        )}
        <button type="button" onClick={() => setMore(!more)} className="mt-4 text-[13px] text-brand underline underline-offset-4">
          {more ? 'Fewer controls' : 'More controls'}
        </button>
      </div>
    </div>
  );
}

export function PromptCall({ children }: { children: string }) {
  return (
    <div data-ui className="rounded-md bg-raised px-4 py-3">
      <label className="mb-1 block text-[12px] text-subtle">Prompt</label>
      <input readOnly value={children} aria-label="Example prompt" className="w-full bg-transparent text-[14px] text-ink outline-none" />
    </div>
  );
}

export function TemplateResponse() {
  return (
    <div data-ui className="rounded-md border border-line bg-surface p-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="h-1.5 w-1.5 rounded-full bg-positive" />
        <span className="text-[13px] font-medium text-ink">Template ready</span>
        <span className="num ml-auto text-[11px] text-subtle">4 sections</span>
      </div>
      <CanvasRows rows={[
        { type: 'Navbar', value: 'Flint & Clay' },
        { type: 'Text', value: 'Objects for everyday use' },
        { type: 'Image', value: 'Studio photograph' },
        { type: 'Footer', value: 'Contact · © 2026' },
      ]} />
    </div>
  );
}

export function GalleryResponse() {
  return (
    <div data-ui className="rounded-md border border-line bg-surface p-4">
      <div className="mb-3 text-[13px] font-medium text-ink">Gallery · 2 columns</div>
      <div className="grid grid-cols-2 gap-2">
        {['Mug, stoneware', 'Vase, ash glaze', 'Plate, salt fired', 'Bowl, wheel thrown'].map((name, i) => (
          <div key={name} className="rounded bg-raised p-2">
            <div className={`mb-2 h-12 rounded ${i % 2 ? 'bg-active' : 'bg-soft'}`} />
            <div className="truncate text-[12px] text-ink">{name}</div>
          </div>
        ))}
      </div>
      <p className="num mt-3 text-[11px] text-subtle">6 images · captions on</p>
    </div>
  );
}

export function ExportResponse() {
  return (
    <div data-ui className="overflow-hidden rounded-lg border border-line bg-surface">
{/* taste-skill-ignore */} <div className="flex items-center gap-2 border-b border-rule px-4 py-3">
        <span className="text-[13px] font-medium text-ink">flint-and-clay</span>
        <span className="num ml-auto text-[11px] text-subtle">2 files · 3.5 KB</span>
      </div>
      <div className="grid gap-4 p-4 sm:grid-cols-[1fr_1.4fr]">
        <div>
          <div className="mb-3 text-[12px] font-medium text-subtle">Export</div>
          {[['index.html', '2.4 KB'], ['styles.css', '1.1 KB']].map(([file, size]) => (
            <div key={file} data-ui="" className="flex items-center gap-2 border-b border-rule py-2">
              <span className="num text-[12px] text-ink">{file}</span>
              <span className="num ml-auto text-[11px] text-subtle">{size}</span>
            </div>
          ))}
          <p className="mt-3 text-[12px] text-subtle">Clean markup. No framework needed.</p>
        </div>
        <div className="rounded-md bg-raised p-4">
          <div className="mb-4 flex items-center justify-between text-[12px] text-ink">
            <span className="font-medium">Flint &amp; Clay</span>
            <span className="text-subtle">Work · About · Contact</span>
          </div>
          <div className="text-[clamp(20px,2.4vw,32px)] font-medium leading-tight tracking-[-0.02em] text-ink">Objects for everyday use</div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {['Mug', 'Vase', 'Bowl'].map((n, i) => (
              <div key={n} className={`h-16 rounded ${i === 1 ? 'bg-soft' : 'bg-active'}`} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function WorkspaceDialog() {
  const [name, setName] = useState('My first site');
  const [mode, setMode] = useState<'blank' | 'template'>('blank');
  const href = `/editor?name=${encodeURIComponent(name || 'Untitled site')}&mode=${mode}`;

  return (
    <div data-ui className="w-full max-w-[440px] rounded-lg bg-surface p-6 text-ink shadow-[0_12px_32px_rgba(0,0,0,0.18)]">
      <h3 className="text-[18px] font-medium">Name your workspace</h3>
      <p className="mt-1 text-[13px] text-subtle">You can change this later.</p>
      <label htmlFor="workspace-name" className="mt-5 block text-[12px] text-subtle">Workspace name</label>
      <input
        id="workspace-name" value={name} onChange={(e) => setName(e.target.value)}
        className="mt-2 h-10 w-full rounded-md border border-control px-3 text-[14px] outline-none focus:border-brand"
      />
      <div className="mt-4 grid grid-cols-2 gap-2" role="group" aria-label="Starting point">
        {([['blank', 'Blank canvas'], ['template', 'Use a template']] as const).map(([value, label]) => (
          <button key={value} type="button" onClick={() => setMode(value)} aria-pressed={mode === value}
            className={`h-9 rounded-md border text-[13px] ${mode === value ? 'border-brand bg-soft text-ink' : 'border-line text-subtle'}`}>
            {label}
          </button>
        ))}
      </div>
      <Link href={href} className="mt-5 flex h-11 w-full items-center justify-center rounded-md bg-ink text-[14px] font-medium text-white hover:bg-brand">
        Open the editor
      </Link>
    </div>
  );
}
