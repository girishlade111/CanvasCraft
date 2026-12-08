"use client";

import { useContext } from 'react';
import { EditorContext } from '@/contexts/editor-context';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

function Field({ label, value, onChange, placeholder, type = 'text' }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[12px] font-normal text-subtle">{label}</Label>
      <Input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 rounded-md bg-surface text-[13px]"
      />
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-rule px-4 py-4">
      <h3 className="mb-3 text-[13px] font-medium text-ink">{title}</h3>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

export default function StylePanel() {
  const context = useContext(EditorContext);
  if (!context) return null;
  const { selectedComponent, updateComponent } = context;

  if (!selectedComponent) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 text-center">
        <p className="text-[13px] leading-[1.5] text-subtle">Select a block on the canvas to edit its content and style.</p>
      </div>
    );
  }

  const setStyle = (property: string, value: string) =>
    updateComponent(selectedComponent.id, { styles: { ...selectedComponent.styles, [property]: value } });

  const setProp = (property: string, value: string) =>
    updateComponent(selectedComponent.id, { props: { ...selectedComponent.props, [property]: value } });

  const isText = selectedComponent.type === 'Text' || selectedComponent.type === 'Button';

  return (
    <div className="flex-1 overflow-auto">
      <div className="flex items-center justify-between px-4 py-3">
        <span className="text-[13px] font-medium text-ink">{selectedComponent.type}</span>
        <span className="ui-mono max-w-[140px] truncate text-[10px] text-subtle">{selectedComponent.id}</span>
      </div>

      {isText && (
        <Group title="Content">
          <Field label="Text" value={selectedComponent.props.text || ''} onChange={(value) => setProp('text', value)} />
        </Group>
      )}

      {selectedComponent.type === 'Image' && (
        <Group title="Image">
          <Field label="Source URL" value={selectedComponent.props.src || ''} onChange={(value) => setProp('src', value)} />
        </Group>
      )}

      <Group title="Spacing">
        <Field label="Padding" value={selectedComponent.styles.padding?.toString() || ''} placeholder="16px" onChange={(value) => setStyle('padding', value)} />
      </Group>

      {isText && (
        <Group title="Typography">
          <Field label="Font size" value={selectedComponent.styles.fontSize?.toString() || ''} placeholder="16px" onChange={(value) => setStyle('fontSize', value)} />
          <div className="space-y-1.5">
            <Label className="text-[12px] font-normal text-subtle">Colour</Label>
            <input
              type="color"
              aria-label="Text colour"
              value={selectedComponent.styles.color?.toString() || '#131416'}
              onChange={(event) => setStyle('color', event.target.value)}
              className="h-8 w-full cursor-pointer rounded-md border border-line bg-surface p-1"
            />
          </div>
        </Group>
      )}

      <Group title="Background">
        <div className="space-y-1.5">
          <Label className="text-[12px] font-normal text-subtle">Colour</Label>
          <input
            type="color"
            aria-label="Background colour"
            value={selectedComponent.styles.backgroundColor?.toString() || '#ffffff'}
            onChange={(event) => setStyle('backgroundColor', event.target.value)}
            className="h-8 w-full cursor-pointer rounded-md border border-line bg-surface p-1"
          />
        </div>
      </Group>
    </div>
  );
}
