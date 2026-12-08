"use client";

import { useContext, useState } from 'react';
import { Search } from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';
import { blockDefs } from '@/lib/editor-data';

const groups = ['Structure', 'Content', 'Conversion', 'Business'];

export default function ComponentLibrary() {
  const context = useContext(EditorContext);
  const [query, setQuery] = useState('');
  if (!context) return null;

  const q = query.trim().toLowerCase();

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="px-3 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search 36+ blocks..."
            aria-label="Search blocks"
            className="h-8 w-full rounded-md border border-line bg-raised pl-8 pr-2 text-[12px] text-ink outline-none focus:border-brand"
          />
        </div>
      </div>

      <div className="flex-1 overflow-auto px-3 pb-4">
        {groups.map((group) => {
          const items = blockDefs.filter(
            (def) =>
              def.group === group &&
              (!q || def.label.toLowerCase().includes(q) || def.note.toLowerCase().includes(q))
          );
          if (!items.length) return null;
          return (
            <div key={group} className="mb-4">
              <h3 className="px-1 pb-1.5 text-[12px] font-medium text-subtle">{group}</h3>
              <div className="space-y-0.5">
                {items.map((definition) => (
                  <button
                    key={definition.type}
                    type="button"
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData('application/x-canvascraft-type', definition.type);
                      event.dataTransfer.effectAllowed = 'copy';
                    }}
                    onClick={() => context.addBlock(definition.type)}
                    title={definition.note}
                    className="flex h-9 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-raised active:bg-active"
                  >
                    <span className="ui-mono flex h-5 w-5 shrink-0 items-center justify-center rounded bg-raised text-[10px] text-subtle">
                      {definition.tile}
                    </span>
                    <span className="truncate text-[13px] text-ink">{definition.label}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        <p className="px-1 text-[11px] leading-[1.5] text-subtle">
          Click to append, or drag into the canvas or inside Container/Grid blocks.
        </p>
      </div>
    </div>
  );
}
