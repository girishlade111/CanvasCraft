"use client";

import { useContext } from 'react';
import { Image as ImageIcon, Plus, X } from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';
import { blockDefs, uid } from '@/lib/editor-data';
import type { AnimationType, HoverEffectType } from '@/lib/editor-types';

function Field({
  label,
  value,
  onChange,
  multiline,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  placeholder?: string;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] text-subtle">{label}</span>
      {multiline ? (
        <textarea
          value={value}
          placeholder={placeholder}
          rows={3}
          onChange={(event) => onChange(event.target.value)}
          className="w-full resize-y rounded-md border border-line bg-surface px-2 py-1.5 text-[12px] outline-none focus:border-brand"
        />
      ) : (
        <input
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          className="h-8 w-full rounded-md border border-line bg-surface px-2 text-[12px] outline-none focus:border-brand"
        />
      )}
    </label>
  );
}

function SegmentedChoice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1">
      <span className="block text-[11px] text-subtle">{label}</span>
      <div className="flex flex-wrap gap-1">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`h-7 rounded border px-2 text-[11px] ${
              value === opt.value
                ? 'border-brand bg-soft font-medium text-brand'
                : 'border-line bg-surface text-subtle hover:text-ink'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ColourRow({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="space-y-1">
      <span className="block text-[11px] text-subtle">{label}</span>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={label}
          value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'}
          onChange={(event) => onChange(event.target.value)}
          className="h-8 w-9 cursor-pointer rounded border border-line bg-surface p-0.5"
        />
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-8 min-w-0 flex-1 rounded-md border border-line bg-surface px-2 text-[12px] outline-none focus:border-brand"
        />
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-rule px-3.5 py-3.5">
      <h3 className="mb-2.5 text-[12px] font-medium text-ink">{title}</h3>
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

function ItemRow({ index, onRemove, children }: { index: number; onRemove: () => void; children: React.ReactNode }) {
  return (
    <div className="relative rounded-md border border-line bg-raised p-2">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[11px] text-subtle">Item {index + 1}</span>
        <button type="button" onClick={onRemove} aria-label={`Remove item ${index + 1}`} className="text-subtle hover:text-negative">
          <X className="h-3.5 w-3.5" />
        </button>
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
  const { selectedBlock: block, device, updateBlock, openMediaLibrary } = context;

  if (!block) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 text-center">
        <p className="text-[13px] leading-[1.5] text-subtle">
          Select a block on the canvas, or switch to Layers / AI Copilot above.
        </p>
      </div>
    );
  }

  const p = block.props;
  const activeStyles =
    device === 'desktop'
      ? block.styles
      : { ...block.styles, ...(block.responsive?.[device] || {}) };

  const setProp = (key: string, value: unknown) => updateBlock(block.id, { props: { ...p, [key]: value } });

  const setStyle = (key: string, value: string) => {
    if (device === 'desktop') {
      updateBlock(block.id, { styles: { ...block.styles, [key]: value } });
    } else {
      const currentResp = block.responsive || {};
      updateBlock(block.id, {
        responsive: {
          ...currentResp,
          [device]: { ...(currentResp[device] || {}), [key]: value },
        },
      });
    }
  };

  const setAnim = (key: string, value: unknown) => {
    updateBlock(block.id, {
      animation: {
        type: block.animation?.type || 'none',
        durationMs: block.animation?.durationMs || 450,
        delayMs: block.animation?.delayMs || 0,
        hover: block.animation?.hover || 'none',
        [key]: value,
      },
    });
  };

  const setItems = (key: string, items: any[]) => setProp(key, items);
  const editItem = (key: string, index: number, field: string, value: any) => {
    const next = [...((p[key] as any[]) || [])];
    next[index] = { ...next[index], [field]: value };
    setItems(key, next);
  };
  const addItem = (key: string, blank: Record<string, any>) => setItems(key, [...((p[key] as any[]) || []), blank]);
  const removeItem = (key: string, index: number) =>
    setItems(
      key,
      ((p[key] as any[]) || []).filter((_, i) => i !== index)
    );

  const imagePickerButton = (onPick: (url: string) => void) => (
    <button
      type="button"
      onClick={() => openMediaLibrary(onPick)}
      className="inline-flex h-7 items-center gap-1.5 rounded border border-line bg-surface px-2 text-[11px] text-ink hover:bg-soft"
    >
      <ImageIcon className="h-3.5 w-3.5 text-brand" /> Media Library
    </button>
  );

  const content = () => {
    switch (block.type) {
      case 'Navbar':
        return (
          <>
            <Field label="Brand" value={p.brand || ''} onChange={(v) => setProp('brand', v)} />
            <label className="flex items-center justify-between text-[12px] text-ink">
              Show Cart Button
              <input type="checkbox" checked={Boolean(p.showCart)} onChange={(e) => setProp('showCart', e.target.checked)} className="h-4 w-4 accent-brand" />
            </label>
            {(p.links as any[] || []).map((link, i) => (
              <ItemRow key={i} index={i} onRemove={() => removeItem('links', i)}>
                <Field label="Label" value={link.label} onChange={(v) => editItem('links', i, 'label', v)} />
                <Field label="Link" value={link.url} onChange={(v) => editItem('links', i, 'url', v)} />
              </ItemRow>
            ))}
            <AddButton label="Add link" onClick={() => addItem('links', { label: 'New link', url: '#' })} />
          </>
        );

      case 'Hero':
        return (
          <>
            <Field label="Headline" value={p.title || ''} onChange={(v) => setProp('title', v)} />
            <Field label="Supporting copy" value={p.subtitle || ''} onChange={(v) => setProp('subtitle', v)} multiline />
            <Field label="Primary button" value={p.buttonLabel || ''} onChange={(v) => setProp('buttonLabel', v)} />
            <Field label="Primary URL" value={p.buttonUrl || ''} onChange={(v) => setProp('buttonUrl', v)} />
            <Field label="Secondary button" value={p.secondaryLabel || ''} onChange={(v) => setProp('secondaryLabel', v)} />
            <Field label="Secondary URL" value={p.secondaryUrl || ''} onChange={(v) => setProp('secondaryUrl', v)} />
            <Field label="Image URL" value={p.image || ''} onChange={(v) => setProp('image', v)} />
            {imagePickerButton((url) => setProp('image', url))}
          </>
        );

      case 'Container':
        return (
          <>
            <Field label="Max width" value={p.maxWidth || '1120px'} onChange={(v) => setProp('maxWidth', v)} />
            <SegmentedChoice
              label="Flex Direction"
              value={p.direction || 'column'}
              options={[
                { value: 'column', label: 'Vertical' },
                { value: 'row', label: 'Horizontal' },
              ]}
              onChange={(v) => setProp('direction', v)}
            />
            <Field label="Gap" value={p.gap || '16px'} onChange={(v) => setProp('gap', v)} />
          </>
        );

      case 'Grid':
        return (
          <>
            <SegmentedChoice
              label="Columns"
              value={String(p.columns || 3)}
              options={[
                { value: '2', label: '2 Cols' },
                { value: '3', label: '3 Cols' },
                { value: '4', label: '4 Cols' },
              ]}
              onChange={(v) => setProp('columns', Number(v))}
            />
            <Field label="Gap" value={p.gap || '20px'} onChange={(v) => setProp('gap', v)} />
          </>
        );

      case 'Columns':
        return (
          <>
            <SegmentedChoice
              label="Split Ratio"
              value={p.ratio || '1:1'}
              options={[
                { value: '1:1', label: '50 / 50' },
                { value: '2:1', label: '66 / 33' },
                { value: '1:2', label: '33 / 66' },
              ]}
              onChange={(v) => setProp('ratio', v)}
            />
            <Field label="Gap" value={p.gap || '24px'} onChange={(v) => setProp('gap', v)} />
          </>
        );

      case 'Heading':
        return (
          <>
            <Field label="Text" value={p.text || ''} onChange={(v) => setProp('text', v)} />
            <SegmentedChoice
              label="Level"
              value={p.level || 'h2'}
              options={[
                { value: 'h1', label: 'H1' },
                { value: 'h2', label: 'H2' },
                { value: 'h3', label: 'H3' },
              ]}
              onChange={(v) => setProp('level', v)}
            />
          </>
        );

      case 'Text':
        return <Field label="Paragraph" value={p.text || ''} onChange={(v) => setProp('text', v)} multiline />;

      case 'RichText':
        return (
          <>
            <div className="flex flex-wrap gap-1">
              <button type="button" onClick={() => setProp('html', `${p.html || ''}<h3>Subheading</h3>`)} className="rounded border border-line px-2 py-0.5 text-[11px]">+ H3</button>
              <button type="button" onClick={() => setProp('html', `${p.html || ''}<p><strong>Bold text</strong></p>`)} className="rounded border border-line px-2 py-0.5 text-[11px]">+ Bold</button>
              <button type="button" onClick={() => setProp('html', `${p.html || ''}<ul><li>List item</li></ul>`)} className="rounded border border-line px-2 py-0.5 text-[11px]">+ List</button>
              <button type="button" onClick={() => setProp('html', `${p.html || ''}<blockquote>Quote</blockquote>`)} className="rounded border border-line px-2 py-0.5 text-[11px]">+ Quote</button>
            </div>
            <Field label="HTML Content" value={p.html || ''} onChange={(v) => setProp('html', v)} multiline />
          </>
        );

      case 'Button':
        return (
          <>
            <Field label="Label" value={p.label || ''} onChange={(v) => setProp('label', v)} />
            <Field label="Link" value={p.url || ''} onChange={(v) => setProp('url', v)} />
            <SegmentedChoice
              label="Style"
              value={p.variant || 'solid'}
              options={[
                { value: 'solid', label: 'Solid' },
                { value: 'outline', label: 'Outline' },
              ]}
              onChange={(v) => setProp('variant', v)}
            />
          </>
        );

      case 'Image':
        return (
          <>
            <Field label="Image URL" value={p.src || ''} onChange={(v) => setProp('src', v)} />
            {imagePickerButton((url) => setProp('src', url))}
            <Field label="Alt text" value={p.alt || ''} onChange={(v) => setProp('alt', v)} />
            <Field label="Caption" value={p.caption || ''} onChange={(v) => setProp('caption', v)} />
          </>
        );

      case 'Gallery':
        return (
          <>
            <Field label="Columns" value={String(p.columns || 3)} onChange={(v) => setProp('columns', Number(v) || 3)} />
            {(p.images as any[] || []).map((image, i) => (
              <ItemRow key={i} index={i} onRemove={() => removeItem('images', i)}>
                <Field label="Image URL" value={image.src} onChange={(v) => editItem('images', i, 'src', v)} />
                {imagePickerButton((url) => editItem('images', i, 'src', url))}
                <Field label="Alt text" value={image.alt} onChange={(v) => editItem('images', i, 'alt', v)} />
              </ItemRow>
            ))}
            <AddButton label="Add image" onClick={() => addItem('images', { src: 'https://picsum.photos/seed/new/800/600', alt: '' })} />
          </>
        );

      case 'Carousel':
        return (
          <>
            {(p.slides as any[] || []).map((slide, i) => (
              <ItemRow key={i} index={i} onRemove={() => removeItem('slides', i)}>
                <Field label="Image URL" value={slide.src} onChange={(v) => editItem('slides', i, 'src', v)} />
                {imagePickerButton((url) => editItem('slides', i, 'src', url))}
                <Field label="Title" value={slide.title} onChange={(v) => editItem('slides', i, 'title', v)} />
                <Field label="Caption" value={slide.caption} onChange={(v) => editItem('slides', i, 'caption', v)} />
              </ItemRow>
            ))}
            <AddButton label="Add slide" onClick={() => addItem('slides', { src: 'https://picsum.photos/seed/slide/800/500', title: 'New slide', caption: '' })} />
          </>
        );

      case 'Tabs':
        return (
          <>
            {(p.tabs as any[] || []).map((t, i) => (
              <ItemRow key={i} index={i} onRemove={() => removeItem('tabs', i)}>
                <Field label="Tab Title" value={t.title} onChange={(v) => editItem('tabs', i, 'title', v)} />
                <Field label="Content" value={t.content} onChange={(v) => editItem('tabs', i, 'content', v)} multiline />
              </ItemRow>
            ))}
            <AddButton label="Add tab" onClick={() => addItem('tabs', { title: 'Tab', content: 'Details here.' })} />
          </>
        );

      case 'Features':
        return (
          <>
            {(p.items as any[] || []).map((item, i) => (
              <ItemRow key={i} index={i} onRemove={() => removeItem('items', i)}>
                <Field label="Title" value={item.title} onChange={(v) => editItem('items', i, 'title', v)} />
                <Field label="Description" value={item.text} onChange={(v) => editItem('items', i, 'text', v)} />
              </ItemRow>
            ))}
            <AddButton label="Add feature" onClick={() => addItem('items', { title: 'New benefit', text: 'What it means.' })} />
          </>
        );

      case 'Pricing':
        return (
          <>
            {(p.plans as any[] || []).map((plan, i) => (
              <ItemRow key={i} index={i} onRemove={() => removeItem('plans', i)}>
                <Field label="Plan" value={plan.name} onChange={(v) => editItem('plans', i, 'name', v)} />
                <Field label="Price" value={plan.price} onChange={(v) => editItem('plans', i, 'price', v)} />
                <Field label="Features (one per line)" value={plan.features} onChange={(v) => editItem('plans', i, 'features', v)} multiline />
                <Field label="Button label" value={plan.cta} onChange={(v) => editItem('plans', i, 'cta', v)} />
                <Field label="Button link" value={plan.url} onChange={(v) => editItem('plans', i, 'url', v)} />
              </ItemRow>
            ))}
            <AddButton label="Add plan" onClick={() => addItem('plans', { name: 'Pro', price: '$29', features: 'Item 1\nItem 2', cta: 'Choose', url: '#' })} />
          </>
        );

      case 'StatsCounter':
        return (
          <>
            {(p.items as any[] || []).map((st, i) => (
              <ItemRow key={i} index={i} onRemove={() => removeItem('items', i)}>
                <Field label="Value" value={st.value} onChange={(v) => editItem('items', i, 'value', v)} />
                <Field label="Label" value={st.label} onChange={(v) => editItem('items', i, 'label', v)} />
              </ItemRow>
            ))}
            <AddButton label="Add stat" onClick={() => addItem('items', { value: '100+', label: 'Happy clients' })} />
          </>
        );

      case 'Countdown':
        return (
          <>
            <Field label="Title" value={p.title || ''} onChange={(v) => setProp('title', v)} />
            <Field label="Target Date (YYYY-MM-DDTHH:mm)" value={p.targetDate || ''} onChange={(v) => setProp('targetDate', v)} />
            <Field label="Expired text" value={p.expiredText || ''} onChange={(v) => setProp('expiredText', v)} />
          </>
        );

      case 'Testimonial':
        return (
          <>
            <Field label="Quote" value={p.quote || ''} onChange={(v) => setProp('quote', v)} multiline />
            <Field label="Author" value={p.author || ''} onChange={(v) => setProp('author', v)} />
            <Field label="Role" value={p.role || ''} onChange={(v) => setProp('role', v)} />
          </>
        );

      case 'Accordion':
      case 'FAQ':
        return (
          <>
            {(p.items as any[] || []).map((item, i) => (
              <ItemRow key={i} index={i} onRemove={() => removeItem('items', i)}>
                <Field label="Question" value={item.question} onChange={(v) => editItem('items', i, 'question', v)} />
                <Field label="Answer" value={item.answer} onChange={(v) => editItem('items', i, 'answer', v)} multiline />
              </ItemRow>
            ))}
            <AddButton label="Add item" onClick={() => addItem('items', { question: 'New question?', answer: 'Clear answer.' })} />
          </>
        );

      case 'Form':
        return (
          <>
            <Field label="Form Title" value={p.title || ''} onChange={(v) => setProp('title', v)} />
            <Field label="Submit Button" value={p.buttonLabel || ''} onChange={(v) => setProp('buttonLabel', v)} />
            <Field label="Alert Email / Webhook" value={p.recipient || ''} onChange={(v) => setProp('recipient', v)} />
            <label className="flex items-center justify-between text-[12px] text-ink">
              Multi-step Wizard
              <input type="checkbox" checked={Boolean(p.multiStep)} onChange={(e) => setProp('multiStep', e.target.checked)} className="h-4 w-4 accent-brand" />
            </label>
            <div className="space-y-2 pt-1">
              <span className="block text-[11px] font-medium text-subtle">Custom Form Fields</span>
              {((p.fields || []) as any[]).map((f, i) => (
                <ItemRow key={f.id || i} index={i} onRemove={() => removeItem('fields', i)}>
                  <Field label="Label" value={f.label} onChange={(v) => editItem('fields', i, 'label', v)} />
                  <SegmentedChoice
                    label="Field Type"
                    value={f.type}
                    options={[
                      { value: 'text', label: 'Text' },
                      { value: 'email', label: 'Email' },
                      { value: 'phone', label: 'Phone' },
                      { value: 'textarea', label: 'Area' },
                      { value: 'select', label: 'Select' },
                      { value: 'checkbox', label: 'Check' },
                      { value: 'radio', label: 'Radio' },
                      { value: 'date', label: 'Date' },
                      { value: 'file', label: 'File' },
                    ]}
                    onChange={(v) => editItem('fields', i, 'type', v)}
                  />
                  {p.multiStep && (
                    <Field label="Step #" value={String(f.step || 1)} onChange={(v) => editItem('fields', i, 'step', Number(v) || 1)} />
                  )}
                </ItemRow>
              ))}
              <AddButton
                label="Add field"
                onClick={() =>
                  addItem('fields', {
                    id: uid('fld'),
                    name: `field_${Date.now().toString(36)}`,
                    label: 'Custom Field',
                    type: 'text',
                    required: false,
                    step: 1,
                  })
                }
              />
            </div>
          </>
        );

      case 'Popup':
        return (
          <>
            <Field label="Trigger button" value={p.triggerLabel || ''} onChange={(v) => setProp('triggerLabel', v)} />
            <Field label="Modal title" value={p.title || ''} onChange={(v) => setProp('title', v)} />
            <Field label="Body" value={p.body || ''} onChange={(v) => setProp('body', v)} multiline />
            <Field label="CTA label" value={p.ctaLabel || ''} onChange={(v) => setProp('ctaLabel', v)} />
            <Field label="CTA URL" value={p.ctaUrl || ''} onChange={(v) => setProp('ctaUrl', v)} />
            <SegmentedChoice
              label="Auto Trigger"
              value={p.autoTrigger || 'none'}
              options={[
                { value: 'none', label: 'Manual' },
                { value: 'delay', label: 'Timed Delay' },
              ]}
              onChange={(v) => setProp('autoTrigger', v)}
            />
          </>
        );

      case 'ProductGrid':
        return (
          <>
            <Field label="Heading" value={p.title || ''} onChange={(v) => setProp('title', v)} />
            <label className="flex items-center justify-between text-[12px] text-ink">
              Show Category Filter
              <input type="checkbox" checked={Boolean(p.showFilter)} onChange={(e) => setProp('showFilter', e.target.checked)} className="h-4 w-4 accent-brand" />
            </label>
          </>
        );

      case 'BlogFeed':
        return (
          <>
            <Field label="Heading" value={p.title || ''} onChange={(v) => setProp('title', v)} />
            <label className="flex items-center justify-between text-[12px] text-ink">
              Show Search Filter
              <input type="checkbox" checked={p.showSearch !== false} onChange={(e) => setProp('showSearch', e.target.checked)} className="h-4 w-4 accent-brand" />
            </label>
            <label className="flex items-center justify-between text-[12px] text-ink">
              Enable Comments
              <input type="checkbox" checked={p.showComments !== false} onChange={(e) => setProp('showComments', e.target.checked)} className="h-4 w-4 accent-brand" />
            </label>
          </>
        );

      case 'Booking':
      case 'Newsletter':
      case 'MemberPortal':
        return (
          <>
            <Field label="Heading" value={p.title || ''} onChange={(v) => setProp('title', v)} />
            <Field label="Subtitle" value={p.subtitle || ''} onChange={(v) => setProp('subtitle', v)} multiline />
            {block.type === 'MemberPortal' && (
              <Field label="Members-Only Content" value={p.protectedContent || ''} onChange={(v) => setProp('protectedContent', v)} multiline />
            )}
          </>
        );

      case 'Map':
        return (
          <>
            <Field label="Address" value={p.address || ''} onChange={(v) => setProp('address', v)} />
            <Field label="Height (px)" value={String(p.height || 320)} onChange={(v) => setProp('height', Number(v) || 320)} />
          </>
        );

      case 'Audio':
        return (
          <>
            <Field label="Track Title" value={p.title || ''} onChange={(v) => setProp('title', v)} />
            <Field label="Artist / Show" value={p.artist || ''} onChange={(v) => setProp('artist', v)} />
            <Field label="Audio MP3 URL" value={p.src || ''} onChange={(v) => setProp('src', v)} />
          </>
        );

      case 'Divider':
        return <Field label="Spacing (px)" value={String(p.spacing || 32)} onChange={(v) => setProp('spacing', Number(v) || 32)} />;
      case 'Spacer':
        return <Field label="Height (px)" value={String(p.height || 48)} onChange={(v) => setProp('height', Number(v) || 48)} />;
      case 'Video':
        return <Field label="Video URL" value={p.url || ''} onChange={(v) => setProp('url', v)} placeholder="YouTube or Vimeo URL" />;
      case 'Embed':
        return <Field label="Custom HTML" value={p.html || ''} onChange={(v) => setProp('html', v)} multiline />;
      case 'Footer':
        return (
          <>
            <Field label="Copyright line" value={p.text || ''} onChange={(v) => setProp('text', v)} />
            {(p.links as any[] || []).map((link, i) => (
              <ItemRow key={i} index={i} onRemove={() => removeItem('links', i)}>
                <Field label="Label" value={link.label} onChange={(v) => editItem('links', i, 'label', v)} />
                <Field label="Link" value={link.url} onChange={(v) => editItem('links', i, 'url', v)} />
              </ItemRow>
            ))}
            <AddButton label="Add link" onClick={() => addItem('links', { label: 'New link', url: '#' })} />
          </>
        );
      default:
        return <p className="text-[12px] text-subtle">Edit this block visually or via styles below.</p>;
    }
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="flex items-center justify-between border-b border-rule px-3.5 py-2.5">
        <span className="text-[13px] font-medium text-ink">
          {blockDefs.find((d) => d.type === block.type)?.label ?? block.type}
        </span>
        <span className="rounded bg-soft px-1.5 py-0.5 text-[10px] font-medium text-brand">
          {device.toUpperCase()}
        </span>
      </div>

      <Section title="Content">{content()}</Section>

      <Section title={`Spacing & Style (${device})`}>
        <Field label="Padding" value={String(activeStyles.padding || '')} onChange={(v) => setStyle('padding', v)} placeholder="48px 24px" />
        <Field label="Margin" value={String(activeStyles.margin || '')} onChange={(v) => setStyle('margin', v)} placeholder="0 auto" />
        <ColourRow label="Background" value={String(activeStyles.background || 'transparent')} onChange={(v) => setStyle('background', v)} />
        <ColourRow label="Text colour" value={String(activeStyles.color || '')} onChange={(v) => setStyle('color', v)} />
        <Field label="Font size" value={String(activeStyles.fontSize || '')} onChange={(v) => setStyle('fontSize', v)} placeholder="16px" />
        <Field label="Border" value={String(activeStyles.border || '')} onChange={(v) => setStyle('border', v)} placeholder="1px solid #e5e7eb" />
        <SegmentedChoice
          label="Alignment"
          value={String(activeStyles.textAlign || 'left')}
          options={[
            { value: 'left', label: 'Left' },
            { value: 'center', label: 'Center' },
            { value: 'right', label: 'Right' },
          ]}
          onChange={(v) => setStyle('textAlign', v)}
        />
        <div className="space-y-1.5 pt-1">
          <label className="flex items-center justify-between text-[12px] text-ink">
            Hide on Desktop
            <input type="checkbox" checked={!!block.hiddenOnDesktop} onChange={(e) => updateBlock(block.id, { hiddenOnDesktop: e.target.checked })} className="h-4 w-4 accent-brand" />
          </label>
          <label className="flex items-center justify-between text-[12px] text-ink">
            Hide on Tablet
            <input type="checkbox" checked={!!block.hiddenOnTablet} onChange={(e) => updateBlock(block.id, { hiddenOnTablet: e.target.checked })} className="h-4 w-4 accent-brand" />
          </label>
          <label className="flex items-center justify-between text-[12px] text-ink">
            Hide on Mobile
            <input type="checkbox" checked={!!block.hiddenOnMobile} onChange={(e) => updateBlock(block.id, { hiddenOnMobile: e.target.checked })} className="h-4 w-4 accent-brand" />
          </label>
        </div>
      </Section>

      <Section title="Animation & Hover">
        <SegmentedChoice
          label="Entrance Motion"
          value={block.animation?.type || 'none'}
          options={[
            { value: 'none', label: 'None' },
            { value: 'fade-in', label: 'Fade' },
            { value: 'fade-up', label: 'Fade Up' },
            { value: 'reveal-scroll', label: 'Scroll Reveal' },
          ]}
          onChange={(v) => setAnim('type', v as AnimationType)}
        />
        <SegmentedChoice
          label="Hover Effect"
          value={block.animation?.hover || 'none'}
          options={[
            { value: 'none', label: 'None' },
            { value: 'lift', label: 'Lift' },
            { value: 'scale', label: 'Scale' },
            { value: 'glow', label: 'Glow' },
          ]}
          onChange={(v) => setAnim('hover', v as HoverEffectType)}
        />
        <Field label="Duration (ms)" value={String(block.animation?.durationMs || 450)} onChange={(v) => setAnim('durationMs', Number(v) || 450)} />
      </Section>
    </div>
  );
}
