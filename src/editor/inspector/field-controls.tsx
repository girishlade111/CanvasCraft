"use client";

import type React from 'react';
import { useEffect, useState } from 'react';
import { ChevronDown, Image as ImageIcon, Plus, X } from 'lucide-react';
import type { InspectorFieldOption } from '@/editor/registry';

export function InspectorSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-rule px-3.5 py-3.5">
      <h3 className="mb-2.5 text-[12px] font-medium text-ink">{title}</h3>
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

export function InspectorTextField({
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

/**
 * Preserves intermediate text states (such as "" or "-" while typing)
 * and only commits finite numeric values within [min, max].
 */
export function InspectorNumberField({
  label,
  value,
  onChange,
  min,
  max,
  step,
  placeholder,
}: {
  label: string;
  value: number | undefined;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState(() => (value === undefined || Number.isNaN(value) ? '' : String(value)));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(value === undefined || Number.isNaN(value) ? '' : String(value));
    }
  }, [value, focused]);

  const commitDraft = (raw: string) => {
    if (raw.trim() === '') return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    let clamped = parsed;
    if (typeof min === 'number' && clamped < min) clamped = min;
    if (typeof max === 'number' && clamped > max) clamped = max;
    onChange(clamped);
    setDraft(String(clamped));
  };

  return (
    <label className="block space-y-1">
      <span className="text-[11px] text-subtle">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={draft}
        placeholder={placeholder}
        onFocus={() => setFocused(true)}
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);
          if (next.trim() !== '') {
            const parsed = Number(next);
            if (
              Number.isFinite(parsed) &&
              (min === undefined || parsed >= min) &&
              (max === undefined || parsed <= max)
            ) {
              onChange(parsed);
            }
          }
        }}
        onBlur={() => {
          setFocused(false);
          if (draft.trim() === '') {
            setDraft(value === undefined || Number.isNaN(value) ? '' : String(value));
          } else {
            commitDraft(draft);
          }
        }}
        className="h-8 w-full rounded-md border border-line bg-surface px-2 text-[12px] outline-none focus:border-brand"
      />
    </label>
  );
}

export function InspectorSegmentedField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: InspectorFieldOption[];
  onChange: (value: string) => void;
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

export function InspectorSelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: InspectorFieldOption[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const activeOption = options.find((o) => o.value === value) ?? options[0];

  return (
    <div className="relative space-y-1">
      <span className="block text-[11px] text-subtle">{label}</span>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-8 w-full items-center justify-between rounded-md border border-line bg-surface px-2.5 text-[12px] text-ink outline-none focus:border-brand"
      >
        <span className="truncate">{activeOption?.label ?? value}</span>
        <ChevronDown className="h-3.5 w-3.5 text-subtle" />
      </button>
      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 z-20 mt-1 max-h-48 overflow-auto rounded-md border border-line bg-surface p-1 shadow-sm"
        >
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={opt.value === value}
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
              className={`block w-full rounded px-2 py-1 text-left text-[12px] ${
                opt.value === value ? 'bg-soft font-medium text-brand' : 'text-ink hover:bg-raised'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function InspectorCheckboxField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between text-[12px] text-ink">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-brand"
      />
    </label>
  );
}

export function InspectorColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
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

export function InspectorRangeField({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <div className="flex items-center justify-between text-[11px] text-subtle">
        <span>{label}</span>
        <span className="num">{value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-brand"
      />
    </label>
  );
}

export function InspectorImageField({
  label,
  value,
  onChange,
  onOpenMedia,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onOpenMedia: (onPick: (url: string) => void) => void;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      <InspectorTextField label={label} value={value} onChange={onChange} placeholder={placeholder} />
      <button
        type="button"
        onClick={() => onOpenMedia(onChange)}
        className="inline-flex h-7 items-center gap-1.5 rounded border border-line bg-surface px-2 text-[11px] text-ink hover:bg-soft"
      >
        <ImageIcon className="h-3.5 w-3.5 text-brand" /> Media Library
      </button>
    </div>
  );
}

export function InspectorItemRow({
  title,
  onRemove,
  children,
}: {
  title: string;
  onRemove: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="relative rounded-md border border-line bg-raised p-2">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[11px] text-subtle">{title}</span>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${title}`}
          className="text-subtle hover:text-negative"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

export function InspectorAddButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] text-ink hover:bg-raised"
    >
      <Plus className="h-3.5 w-3.5" /> {label}
    </button>
  );
}
