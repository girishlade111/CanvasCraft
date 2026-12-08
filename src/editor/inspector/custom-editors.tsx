"use client";

import type { FormFieldDef } from '@/lib/editor-types';
import { uid } from '@/lib/editor-data';
import {
  InspectorAddButton,
  InspectorItemRow,
  InspectorNumberField,
  InspectorSegmentedField,
  InspectorTextField,
} from './field-controls';

export function RichTextCustomEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (nextHtml: string) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => onChange(`${value}<h3>Subheading</h3>`)}
          className="rounded border border-line px-2 py-0.5 text-[11px]"
        >
          + H3
        </button>
        <button
          type="button"
          onClick={() => onChange(`${value}<p><strong>Bold text</strong></p>`)}
          className="rounded border border-line px-2 py-0.5 text-[11px]"
        >
          + Bold
        </button>
        <button
          type="button"
          onClick={() => onChange(`${value}<ul><li>List item</li></ul>`)}
          className="rounded border border-line px-2 py-0.5 text-[11px]"
        >
          + List
        </button>
        <button
          type="button"
          onClick={() => onChange(`${value}<blockquote>Quote</blockquote>`)}
          className="rounded border border-line px-2 py-0.5 text-[11px]"
        >
          + Quote
        </button>
      </div>
      <InspectorTextField label="HTML Content" value={value} onChange={onChange} multiline />
    </div>
  );
}

export function FormFieldsCustomEditor({
  fields,
  multiStep,
  onChangeFields,
}: {
  fields: FormFieldDef[];
  multiStep: boolean;
  onChangeFields: (next: FormFieldDef[]) => void;
}) {
  const editField = (index: number, patch: Partial<FormFieldDef>) => {
    const next = [...fields];
    next[index] = { ...next[index], ...patch };
    onChangeFields(next);
  };

  return (
    <div className="space-y-2 pt-1">
      <span className="block text-[11px] font-medium text-subtle">Custom Form Fields</span>
      {fields.map((f, i) => (
        <InspectorItemRow
          key={f.id || i}
          title={`Item ${i + 1}`}
          onRemove={() => onChangeFields(fields.filter((_, idx) => idx !== i))}
        >
          <InspectorTextField
            label="Label"
            value={f.label}
            onChange={(v) => editField(i, { label: v })}
          />
          <InspectorSegmentedField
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
            onChange={(v) => editField(i, { type: v as FormFieldDef['type'] })}
          />
          {multiStep && (
            <InspectorNumberField
              label="Step #"
              min={1}
              max={20}
              value={f.step || 1}
              onChange={(v) => editField(i, { step: v })}
            />
          )}
        </InspectorItemRow>
      ))}
      <InspectorAddButton
        label="Add field"
        onClick={() =>
          onChangeFields([
            ...fields,
            {
              id: uid('fld'),
              name: `field_${Date.now().toString(36)}`,
              label: 'Custom Field',
              type: 'text',
              required: false,
              step: 1,
            },
          ])
        }
      />
    </div>
  );
}

export function TableCustomEditor({
  headers,
  rows,
  onChange,
}: {
  headers: string[];
  rows: string[][];
  onChange: (headers: string[], rows: string[][]) => void;
}) {
  return (
    <div className="space-y-2">
      <InspectorTextField
        label="Headers (comma-separated)"
        value={headers.join(', ')}
        onChange={(raw) => {
          const nextHeaders = raw.split(',').map((s) => s.trim());
          onChange(nextHeaders, rows);
        }}
      />
      <InspectorTextField
        label="Rows (one row per line, cells separated by |)"
        value={rows.map((r) => r.join(' | ')).join('\n')}
        multiline
        onChange={(raw) => {
          const nextRows = raw
            .split('\n')
            .filter((line) => line.trim().length > 0)
            .map((line) => line.split('|').map((c) => c.trim()));
          onChange(headers, nextRows);
        }}
      />
    </div>
  );
}
