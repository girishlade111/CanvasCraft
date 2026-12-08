"use client";

import { useContext } from 'react';
import { EditorContext } from '@/contexts/editor-context';
import { blockDefs } from '@/lib/editor-data';

const groups = ['Structure', 'Content', 'Conversion'];

export default function ComponentLibrary() {
  const context = useContext(EditorContext);
  if (!context) return null;

  return (
    <div className="flex-1 overflow-auto px-3 pb-4">
      {groups.map((group) => (
        <div key={group} className="mb-5">
          <h3 className="px-1 pb-2 text-[13px] font-medium text-subtle">{group}</h3>
          <div className="space-y-0.5">
            {blockDefs.filter((definition) => definition.group === group).map((definition) => (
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
                className="flex h-10 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-raised active:bg-active"
              >
                <span className="ui-mono flex h-5 w-5 shrink-0 items-center justify-center rounded bg-raised text-[10px] text-subtle">
                  {definition.tile}
                </span>
                <span className="text-[13px] text-ink">{definition.label}</span>
                <span className="ui-mono ml-auto text-[11px] text-subtle">⠿</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      <p className="px-1 text-[12px] leading-[1.5] text-subtle">Click to append, or drag a block between two sections on the canvas.</p>
    </div>
  );
}
