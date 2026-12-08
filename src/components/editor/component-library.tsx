"use client";

import { useContext } from 'react';
import { EditorContext } from '@/contexts/editor-context';
import type { ComponentType } from '@/lib/editor-types';

const tiles: Record<ComponentType, string> = {
  Text: 'T',
  Button: 'B',
  Section: 'S',
  Image: 'I',
  Navbar: 'N',
  Footer: 'F',
  Form: 'Fm',
  Carousel: 'C',
  RawHTML: '<>',
};

const groups: { label: string; items: ComponentType[] }[] = [
  { label: 'Layout', items: ['Section', 'Navbar', 'Footer'] },
  { label: 'Content', items: ['Text', 'Image', 'Button', 'Form', 'Carousel'] },
  { label: 'Advanced', items: ['RawHTML'] },
];

export default function ComponentLibrary() {
  const context = useContext(EditorContext);
  if (!context) return null;

  return (
    <div className="flex-1 overflow-auto px-3 pb-4">
      {groups.map((group) => (
        <div key={group.label} className="mb-5">
          <h3 className="px-1 pb-2 text-[13px] font-medium text-subtle">{group.label}</h3>
          <div className="space-y-0.5">
            {group.items.map((type) => (
              <button
                key={type}
                type="button"
                draggable
                onDragStart={(event) => event.dataTransfer.setData('componentType', type)}
                onClick={() => context.addComponent(type)}
                className="flex h-10 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-raised active:bg-active"
              >
                <span className="ui-mono flex h-5 w-5 shrink-0 items-center justify-center rounded bg-raised text-[10px] text-subtle">
                  {tiles[type]}
                </span>
                <span className="text-[13px] text-ink">{type}</span>
                <span className="ui-mono ml-auto text-[11px] text-subtle">⠿</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      <p className="px-1 text-[12px] leading-[1.5] text-subtle">Click to add, or drag onto the canvas.</p>
    </div>
  );
}
