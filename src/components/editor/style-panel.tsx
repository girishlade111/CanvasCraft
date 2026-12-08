"use client";

import { useContext } from 'react';
import { Plus, X } from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';
import { blockDefs } from '@/lib/editor-data';

function Field({ label, value, onChange, multiline, placeholder }: {
  label: string; value: string; onChange: (value: string) => void; multiline?: boolean; placeholder?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[12px] text-subtle">{label}</span>
      {multiline ? (
        <textarea value={value} placeholder={placeholder} rows={3} onChange={(event) => onChange(event.target.value)}
          className="w-full resize-y rounded-md border border-line bg-surface px-2 py-1.5 text-[13px] outline-none focus:border-brand" />
      ) : (
        <input value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)}
          className="h-8 w-full rounded-md border border-line bg-surface px-2 text-[13px] outline-none focus:border-brand" />
      )}
    </label>
  );
}

function ColourRow({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="space-y-1.5">
      <span className="block text-[12px] text-subtle">{label}</span>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={label} value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'}
          onChange={(event) => onChange(event.target.value)} className="h-8 w-10 cursor-pointer rounded border border-line bg-surface p-0.5" />
        <input value={value} onChange={(event) => onChange(event.target.value)} className="h-8 min-w-0 flex-1 rounded-md border border-line bg-surface px-2 text-[12px] outline-none focus:border-brand" />
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-rule px-4 py-4">
      <h3 className="mb-3 text-[13px] font-medium text-ink">{title}</h3>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function ItemRow({ index, onRemove, children }: { index: number; onRemove: () => void; children: React.ReactNode }) {
  return (
    <div className="relative rounded-md border border-line bg-raised p-2">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[11px] text-subtle">Item {index + 1}</span>
        <button type="button" onClick={onRemove} aria-label={`Remove item ${index + 1}`} className="text-subtle hover:text-negative"><X className="h-3.5 w-3.5" /></button>
      </div>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

const AddButton = ({ onClick, label }: { onClick: () => void; label: string }) => (
  <button type="button" onClick={onClick} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] text-ink hover:bg-raised">
    <Plus className="h-3.5 w-3.5" /> {label}
  </button>
);

export default function StylePanel() {
  const context = useContext(EditorContext);
  if (!context) return null;
  const { selectedBlock: block, updateBlock } = context;

  if (!block) {
    return <div className="flex flex-1 items-center justify-center px-6 text-center"><p className="text-[13px] leading-[1.5] text-subtle">Select a block on the canvas, or open Layers to edit the page order.</p></div>;
  }

  const p = block.props;
  const s = block.styles;
  const setProp = (key: string, value: unknown) => updateBlock(block.id, { props: { ...p, [key]: value } });
  const setStyle = (key: string, value: string) => updateBlock(block.id, { styles: { ...s, [key]: value } });
  const setItems = (key: string, items: any[]) => setProp(key, items);
  const editItem = (key: string, index: number, field: string, value: string) => {
    const next = [...(p[key] as any[])];
    next[index] = { ...next[index], [field]: value };
    setItems(key, next);
  };
  const addItem = (key: string, blank: Record<string, string>) => setItems(key, [...(p[key] as any[] || []), blank]);
  const removeItem = (key: string, index: number) => setItems(key, (p[key] as any[]).filter((_, i) => i !== index));

  const content = () => {
    switch (block.type) {
      case 'Navbar':
        return <>
          <Field label="Brand" value={p.brand || ''} onChange={(v) => setProp('brand', v)} />
          {(p.links as any[] || []).map((link, i) => (
            <ItemRow key={i} index={i} onRemove={() => removeItem('links', i)}>
              <Field label="Label" value={link.label} onChange={(v) => editItem('links', i, 'label', v)} />
              <Field label="Link" value={link.url} onChange={(v) => editItem('links', i, 'url', v)} placeholder="/about.html or #work" />
            </ItemRow>
          ))}
          <AddButton label="Add link" onClick={() => addItem('links', { label: 'New link', url: '#' })} />
        </>;
      case 'Hero':
        return <>
          <Field label="Headline" value={p.title || ''} onChange={(v) => setProp('title', v)} />
          <Field label="Supporting sentence" value={p.subtitle || ''} onChange={(v) => setProp('subtitle', v)} multiline />
          <Field label="Button label" value={p.buttonLabel || ''} onChange={(v) => setProp('buttonLabel', v)} />
          <Field label="Button link" value={p.buttonUrl || ''} onChange={(v) => setProp('buttonUrl', v)} />
          <Field label="Image URL" value={p.image || ''} onChange={(v) => setProp('image', v)} />
        </>;
      case 'Heading':
        return <>
          <Field label="Text" value={p.text || ''} onChange={(v) => setProp('text', v)} />
          <label className="block space-y-1.5"><span className="text-[12px] text-subtle">Level</span>
            <select value={p.level} onChange={(e) => setProp('level', e.target.value)} className="h-8 w-full rounded-md border border-line bg-surface px-2 text-[13px]">
              <option value="h1">H1</option><option value="h2">H2</option><option value="h3">H3</option>
            </select>
          </label>
        </>;
      case 'Text':
        return <Field label="Paragraph" value={p.text || ''} onChange={(v) => setProp('text', v)} multiline />;
      case 'Button':
        return <>
          <Field label="Label" value={p.label || ''} onChange={(v) => setProp('label', v)} />
          <Field label="Link" value={p.url || ''} onChange={(v) => setProp('url', v)} />
          <label className="block space-y-1.5"><span className="text-[12px] text-subtle">Style</span>
            <select value={p.variant} onChange={(e) => setProp('variant', e.target.value)} className="h-8 w-full rounded-md border border-line bg-surface px-2 text-[13px]">
              <option value="solid">Solid</option><option value="outline">Outline</option>
            </select>
          </label>
        </>;
      case 'Image':
        return <>
          <Field label="Image URL" value={p.src || ''} onChange={(v) => setProp('src', v)} />
          <Field label="Alt text" value={p.alt || ''} onChange={(v) => setProp('alt', v)} />
          <Field label="Caption" value={p.caption || ''} onChange={(v) => setProp('caption', v)} />
        </>;
      case 'Gallery':
        return <>
          <Field label="Columns" value={String(p.columns || 3)} onChange={(v) => setProp('columns', Number(v) || 3)} />
          {(p.images as any[] || []).map((image, i) => (
            <ItemRow key={i} index={i} onRemove={() => removeItem('images', i)}>
              <Field label="Image URL" value={image.src} onChange={(v) => editItem('images', i, 'src', v)} />
              <Field label="Alt text" value={image.alt} onChange={(v) => editItem('images', i, 'alt', v)} />
            </ItemRow>
          ))}
          <AddButton label="Add image" onClick={() => addItem('images', { src: 'https://picsum.photos/seed/new/800/600', alt: '' })} />
        </>;
      case 'Features':
        return <>
          {(p.items as any[] || []).map((item, i) => (
            <ItemRow key={i} index={i} onRemove={() => removeItem('items', i)}>
              <Field label="Title" value={item.title} onChange={(v) => editItem('items', i, 'title', v)} />
              <Field label="Description" value={item.text} onChange={(v) => editItem('items', i, 'text', v)} />
            </ItemRow>
          ))}
          <AddButton label="Add feature" onClick={() => addItem('items', { title: 'New benefit', text: 'What it means for the visitor.' })} />
        </>;
      case 'Pricing':
        return <>
          {(p.plans as any[] || []).map((plan, i) => (
            <ItemRow key={i} index={i} onRemove={() => removeItem('plans', i)}>
              <Field label="Plan" value={plan.name} onChange={(v) => editItem('plans', i, 'name', v)} />
              <Field label="Price" value={plan.price} onChange={(v) => editItem('plans', i, 'price', v)} />
              <Field label="Features (one per line)" value={plan.features} onChange={(v) => editItem('plans', i, 'features', v)} multiline />
              <Field label="Button label" value={plan.cta} onChange={(v) => editItem('plans', i, 'cta', v)} />
              <Field label="Button link" value={plan.url} onChange={(v) => editItem('plans', i, 'url', v)} />
            </ItemRow>
          ))}
          <AddButton label="Add plan" onClick={() => addItem('plans', { name: 'New plan', price: '$0', features: 'One included item', cta: 'Choose', url: '#' })} />
        </>;
      case 'Testimonial':
        return <>
          <Field label="Quote" value={p.quote || ''} onChange={(v) => setProp('quote', v)} multiline />
          <Field label="Name" value={p.author || ''} onChange={(v) => setProp('author', v)} />
          <Field label="Role" value={p.role || ''} onChange={(v) => setProp('role', v)} />
        </>;
      case 'FAQ':
        return <>
          {(p.items as any[] || []).map((item, i) => (
            <ItemRow key={i} index={i} onRemove={() => removeItem('items', i)}>
              <Field label="Question" value={item.question} onChange={(v) => editItem('items', i, 'question', v)} />
              <Field label="Answer" value={item.answer} onChange={(v) => editItem('items', i, 'answer', v)} multiline />
            </ItemRow>
          ))}
          <AddButton label="Add question" onClick={() => addItem('items', { question: 'A question', answer: 'A clear answer.' })} />
        </>;
      case 'Form':
        return <>
          <Field label="Heading" value={p.title || ''} onChange={(v) => setProp('title', v)} />
          <Field label="Button label" value={p.buttonLabel || ''} onChange={(v) => setProp('buttonLabel', v)} />
          <Field label="Form endpoint" value={p.recipient || ''} onChange={(v) => setProp('recipient', v)} placeholder="https://… or mailto:hello@northandco.com" />
          <p className="text-[12px] leading-[1.5] text-subtle">Leave empty to preview without a backend. The export connects real forms to your endpoint.</p>
        </>;
      case 'Divider':
        return <Field label="Space below" value={String(p.spacing || 32)} onChange={(v) => setProp('spacing', Number(v) || 32)} />;
      case 'Spacer':
        return <Field label="Height in pixels" value={String(p.height || 48)} onChange={(v) => setProp('height', Number(v) || 48)} />;
      case 'Video':
        return <Field label="Video URL" value={p.url || ''} onChange={(v) => setProp('url', v)} placeholder="YouTube or Vimeo" />;
      case 'Embed':
        return <Field label="HTML" value={p.html || ''} onChange={(v) => setProp('html', v)} multiline />;
      case 'Footer':
        return <>
          <Field label="Copyright line" value={p.text || ''} onChange={(v) => setProp('text', v)} />
          {(p.links as any[] || []).map((link, i) => (
            <ItemRow key={i} index={i} onRemove={() => removeItem('links', i)}>
              <Field label="Label" value={link.label} onChange={(v) => editItem('links', i, 'label', v)} />
              <Field label="Link" value={link.url} onChange={(v) => editItem('links', i, 'url', v)} />
            </ItemRow>
          ))}
          <AddButton label="Add link" onClick={() => addItem('links', { label: 'New link', url: '#' })} />
        </>;
      default:
        return null;
    }
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="flex items-center justify-between px-4 py-3">
        <span className="text-[13px] font-medium text-ink">{blockDefs.find((d) => d.type === block.type)?.label ?? block.type}</span>
        <span className="ui-mono max-w-[120px] truncate text-[10px] text-subtle">{block.id}</span>
      </div>
      <Section title="Content">{content()}</Section>
      <Section title="Layout">
        <Field label="Padding" value={String(s.padding || '')} onChange={(v) => setStyle('padding', v)} placeholder="48px 24px" />
        <ColourRow label="Background" value={String(s.background || 'transparent')} onChange={(v) => setStyle('background', v)} />
        <ColourRow label="Text colour" value={String(s.color || '')} onChange={(v) => setStyle('color', v)} />
        <Field label="Font size" value={String(s.fontSize || '')} onChange={(v) => setStyle('fontSize', v)} placeholder="16px" />
        <label className="block space-y-1.5"><span className="text-[12px] text-subtle">Alignment</span>
          <select value={String(s.textAlign || 'left')} onChange={(e) => setStyle('textAlign', e.target.value)} className="h-8 w-full rounded-md border border-line bg-surface px-2 text-[13px]">
            <option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option>
          </select>
        </label>
        <label className="flex items-center justify-between pt-1 text-[12px] text-ink">
          Hide on phone
          <input type="checkbox" checked={!!block.hiddenOnMobile} onChange={(e) => updateBlock(block.id, { hiddenOnMobile: e.target.checked })} className="h-4 w-4 accent-brand" />
        </label>
      </Section>
    </div>
  );
}
