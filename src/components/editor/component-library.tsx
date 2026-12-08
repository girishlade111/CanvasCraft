"use client";

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { blockRegistry, type BlockCategory } from '@/editor/registry';
import { useEditorActions } from '@/editor/selectors/use-editor-selectors';
import { setActiveDragSession } from '@/editor/canvas/drag-drop/drag-session';

const groups: BlockCategory[] = ['Structure', 'Content', 'Conversion', 'Business'];

export default function ComponentLibrary() {
  const { addBlock } = useEditorActions();
  const [query, setQuery] = useState('');
  const allDefinitions = useMemo(() => blockRegistry.list(), []);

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
            placeholder={`Search ${allDefinitions.length} blocks...`}
            aria-label="Search blocks"
            className="h-8 w-full rounded-md border border-line bg-raised pl-8 pr-2 text-[12px] text-ink outline-none focus:border-brand"
          />
        </div>
      </div>

      <div className="flex-1 overflow-auto px-3 pb-4">
        {groups.map((group) => {
          const items = allDefinitions.filter(
            (def) =>
              def.category === group &&
              (!q || def.displayName.toLowerCase().includes(q) || def.description.toLowerCase().includes(q))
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
                      setActiveDragSession({
                        source: { kind: 'new', blockType: definition.type },
                        label: definition.displayName,
                        startedAt: Date.now(),
                      });
                    }}
                    onDragEnd={() => setActiveDragSession(null)}
                    onClick={() => addBlock(definition.type)}
                    title={definition.description}
                    className="flex h-9 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-raised active:bg-active"
                  >
                    <span className="ui-mono flex h-5 w-5 shrink-0 items-center justify-center rounded bg-raised text-[10px] text-subtle">
                      {definition.tile}
                    </span>
                    <span className="truncate text-[13px] text-ink">{definition.displayName}</span>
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
