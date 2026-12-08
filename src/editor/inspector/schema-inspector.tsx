"use client";

import { useState } from 'react';
import type { EditorComponent, FormFieldDef } from '@/lib/editor-types';
import { blockRegistry, type InspectorFieldDef, type InspectorSubFieldDef } from '@/editor/registry';
import {
  InspectorAddButton,
  InspectorCheckboxField,
  InspectorColorField,
  InspectorImageField,
  InspectorItemRow,
  InspectorNumberField,
  InspectorRangeField,
  InspectorSegmentedField,
  InspectorSelectField,
  InspectorTextField,
} from './field-controls';
import { FormFieldsCustomEditor, RichTextCustomEditor, TableCustomEditor } from './custom-editors';

function renderSubField({
  sub,
  value,
  onChange,
  onOpenMedia,
}: {
  sub: InspectorSubFieldDef;
  value: unknown;
  onChange: (nextVal: unknown) => void;
  onOpenMedia: (onPick: (url: string) => void) => void;
}) {
  switch (sub.type) {
    case 'textarea':
      return (
        <InspectorTextField
          label={sub.label}
          value={String(value ?? '')}
          onChange={onChange}
          placeholder={sub.placeholder}
          multiline
        />
      );
    case 'number':
      return (
        <InspectorNumberField
          label={sub.label}
          value={typeof value === 'number' ? value : Number(value) || 0}
          min={sub.min}
          max={sub.max}
          step={sub.step}
          placeholder={sub.placeholder}
          onChange={onChange}
        />
      );
    case 'segmented':
      return (
        <InspectorSegmentedField
          label={sub.label}
          value={String(value ?? '')}
          options={sub.options || []}
          onChange={onChange}
        />
      );
    case 'select':
      return (
        <InspectorSelectField
          label={sub.label}
          value={String(value ?? '')}
          options={sub.options || []}
          onChange={onChange}
        />
      );
    case 'checkbox':
    case 'toggle':
      return (
        <InspectorCheckboxField
          label={sub.label}
          checked={Boolean(value)}
          onChange={onChange}
        />
      );
    case 'color':
      return (
        <InspectorColorField
          label={sub.label}
          value={String(value ?? '')}
          onChange={onChange}
        />
      );
    case 'image':
      return (
        <InspectorImageField
          label={sub.label}
          value={String(value ?? '')}
          onChange={onChange}
          onOpenMedia={onOpenMedia}
          placeholder={sub.placeholder}
        />
      );
    default:
      return (
        <InspectorTextField
          label={sub.label}
          value={String(value ?? '')}
          onChange={onChange}
          placeholder={sub.placeholder}
        />
      );
  }
}

export function SchemaInspector({
  block,
  onChangeProps,
  onOpenMedia,
}: {
  block: EditorComponent;
  onChangeProps: (patch: Record<string, unknown>) => boolean | void;
  onOpenMedia: (onPick: (url: string) => void) => void;
}) {
  const [fieldError, setFieldError] = useState<string | null>(null);
  const def = blockRegistry.has(block.type) ? blockRegistry.require(block.type) : null;
  const p = block.props as Record<string, unknown>;

  if (!def) {
    return (
      <p className="text-[12px] text-subtle">
        Unsupported block type &quot;{String(block.type)}&quot;. Original data preserved.
      </p>
    );
  }

  const setProp = (key: string, value: unknown) => {
    const nextCandidate = { ...p, [key]: value };
    const parsed = def.propsSchema.safeParse(nextCandidate);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setFieldError(issue ? `${issue.path.join('.') || key}: ${issue.message}` : `Invalid value for ${key}`);
      return;
    }
    setFieldError(null);
    onChangeProps({ [key]: value });
  };

  const renderField = (field: InspectorFieldDef) => {
    if (field.visibleWhen && p[field.visibleWhen.key] !== field.visibleWhen.equals) {
      return null;
    }

    const rawVal = p[field.key];

    if (field.type === 'custom') {
      if (field.customEditorId === 'rich-text-editor') {
        return (
          <RichTextCustomEditor
            key={field.key}
            value={String(rawVal ?? '')}
            onChange={(html) => setProp('html', html)}
          />
        );
      }
      if (field.customEditorId === 'form-fields-editor') {
        return (
          <FormFieldsCustomEditor
            key={field.key}
            fields={Array.isArray(p.fields) ? (p.fields as FormFieldDef[]) : []}
            multiStep={Boolean(p.multiStep)}
            onChangeFields={(fields) => setProp('fields', fields)}
          />
        );
      }
      if (field.customEditorId === 'table-editor') {
        return (
          <TableCustomEditor
            key={field.key}
            headers={Array.isArray(p.headers) ? (p.headers as string[]) : []}
            rows={Array.isArray(p.rows) ? (p.rows as string[][]) : []}
            onChange={(headers, rows) => {
              const nextCandidate = { ...p, headers, rows };
              const parsed = def.propsSchema.safeParse(nextCandidate);
              if (!parsed.success) {
                setFieldError(parsed.error.issues[0]?.message || 'Invalid table values.');
                return;
              }
              setFieldError(null);
              onChangeProps({ headers, rows });
            }}
          />
        );
      }
    }

    if (field.type === 'repeater') {
      const items = Array.isArray(rawVal) ? (rawVal as Record<string, unknown>[]) : [];
      const updateItem = (idx: number, subKey: string, subVal: unknown) => {
        const next = [...items];
        next[idx] = { ...next[idx], [subKey]: subVal };
        setProp(field.key, next);
      };
      const removeItem = (idx: number) => {
        setProp(
          field.key,
          items.filter((_, i) => i !== idx)
        );
      };
      const addItem = () => {
        const tpl = structuredClone(field.newItemTemplate || {});
        setProp(field.key, [...items, tpl]);
      };

      return (
        <div key={field.key} className="space-y-2 pt-1">
          {items.map((item, idx) => (
            <InspectorItemRow
              key={idx}
              title={`Item ${idx + 1}`}
              onRemove={() => removeItem(idx)}
            >
              {(field.itemFields || []).map((sub) => (
                <div key={sub.key}>
                  {renderSubField({
                    sub,
                    value: item[sub.key],
                    onChange: (nextVal) => updateItem(idx, sub.key, nextVal),
                    onOpenMedia,
                  })}
                </div>
              ))}
            </InspectorItemRow>
          ))}
          <InspectorAddButton
            label={field.addButtonLabel || 'Add item'}
            onClick={addItem}
          />
        </div>
      );
    }

    switch (field.type) {
      case 'textarea':
        return (
          <InspectorTextField
            key={field.key}
            label={field.label}
            value={String(rawVal ?? '')}
            onChange={(v) => setProp(field.key, v)}
            placeholder={field.placeholder}
            multiline
          />
        );
      case 'number':
        return (
          <InspectorNumberField
            key={field.key}
            label={field.label}
            value={typeof rawVal === 'number' ? rawVal : Number(rawVal)}
            min={field.min}
            max={field.max}
            step={field.step}
            placeholder={field.placeholder}
            onChange={(v) => setProp(field.key, v)}
          />
        );
      case 'range':
        return (
          <InspectorRangeField
            key={field.key}
            label={field.label}
            value={Number(rawVal) || 0}
            min={field.min}
            max={field.max}
            step={field.step}
            onChange={(v) => setProp(field.key, v)}
          />
        );
      case 'segmented':
        return (
          <InspectorSegmentedField
            key={field.key}
            label={field.label}
            value={String(rawVal ?? '')}
            options={field.options || []}
            onChange={(v) => {
              const numericDefault = typeof def.defaultProps[field.key as keyof typeof def.defaultProps] === 'number';
              setProp(field.key, numericDefault ? Number(v) : v);
            }}
          />
        );
      case 'select':
        return (
          <InspectorSelectField
            key={field.key}
            label={field.label}
            value={String(rawVal ?? '')}
            options={field.options || []}
            onChange={(v) => setProp(field.key, v)}
          />
        );
      case 'checkbox':
      case 'toggle':
        return (
          <InspectorCheckboxField
            key={field.key}
            label={field.label}
            checked={Boolean(rawVal)}
            onChange={(checked) => setProp(field.key, checked)}
          />
        );
      case 'color':
        return (
          <InspectorColorField
            key={field.key}
            label={field.label}
            value={String(rawVal ?? '')}
            onChange={(v) => setProp(field.key, v)}
          />
        );
      case 'image':
      case 'media':
        return (
          <InspectorImageField
            key={field.key}
            label={field.label}
            value={String(rawVal ?? '')}
            onChange={(v) => setProp(field.key, v)}
            onOpenMedia={onOpenMedia}
            placeholder={field.placeholder}
          />
        );
      default:
        return (
          <InspectorTextField
            key={field.key}
            label={field.label}
            value={String(rawVal ?? '')}
            onChange={(v) => setProp(field.key, v)}
            placeholder={field.placeholder}
          />
        );
    }
  };

  if (def.inspector.length === 0) {
    return (
      <p className="text-[12px] text-subtle">Edit this block visually or via styles below.</p>
    );
  }

  return (
    <div className="space-y-2.5">
      {fieldError && (
        <p role="alert" className="rounded border border-red-300 bg-red-50 px-2 py-1 text-[11px] text-red-800">
          {fieldError}
        </p>
      )}
      {def.inspector.map(renderField)}
    </div>
  );
}
