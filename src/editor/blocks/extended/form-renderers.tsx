"use client";

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type {
  CheckboxFieldProps,
  DateFieldProps,
  FileFieldProps,
  FormButtonProps,
  FormContainerProps,
  RadioGroupFieldProps,
  RangeFieldProps,
  SelectFieldProps,
  TextFieldProps,
  TextareaFieldProps,
} from '@/lib/editor-types';
import type { TypedBlockRenderProps } from '@/editor/rendering/render-contract';
import { ContainerChildren, splitContainerLayoutStyles } from '@/editor/blocks/shared';

export function FormContainerRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<FormContainerProps>) {
  const { outer, innerLayout } = splitContainerLayoutStyles(resolved.domWrap);
  const [status, setStatus] = useState<string>('');
  const isEditorMode = ctx.mode === 'editor';

  return (
    <div
      className={resolved.surfaceClassName}
      style={outer}
      onDragOver={isEditorMode ? (e) => { e.preventDefault(); e.stopPropagation(); ctx.onDragOverContainer?.(block.id, e); } : undefined}
      onDrop={isEditorMode ? (e) => { e.preventDefault(); e.stopPropagation(); ctx.onDropInContainer?.(block.id, e); } : undefined}
    >
      <form
        className="cc-layout-target"
        style={{ maxWidth: 640, margin: '0 auto', display: 'grid', gap: 12, ...innerLayout }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!(ctx.mode !== 'editor')) return;
          const formEl = e.currentTarget;
          if (!formEl.checkValidity()) {
            formEl.reportValidity();
            return;
          }
          if (ctx.sandbox) {
            setStatus(props.successMessage || 'Preview validated locally (submissions are not persisted in Preview).');
          } else {
            setStatus(props.successMessage || 'Form submitted locally (connect a backend webhook in Phase 10 for server storage).');
          }
          if (props.resetOnSubmit !== false) {
            formEl.reset();
          }
        }}
        onReset={() => setStatus('')}
      >
        {props.title && <h3 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 600 }}>{props.title}</h3>}
        <ContainerChildren childrenIds={block.children || []} ctx={ctx} />
        {status && (
          <p role="status" style={{ margin: '4px 0 0', fontSize: 13, color: ctx.theme.primary }}>
            {status}
          </p>
        )}
      </form>
    </div>
  );
}

export function TextFieldRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<TextFieldProps>) {
  const id = `cc-f-${block.id}`;
  const allowedTypes = new Set(['text', 'email', 'password', 'number', 'tel', 'url']);
  const inputType = allowedTypes.has(props.inputType) ? props.inputType : 'text';
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <label htmlFor={id} style={{ display: 'grid', gap: 6, fontSize: 13 }}>
        <span style={{ fontWeight: 500 }}>
          {props.label || 'Field'} {props.required ? <span aria-hidden style={{ color: '#dc2626' }}>*</span> : null}
        </span>
        <input
          id={id}
          name={props.name || 'field'}
          type={inputType}
          required={Boolean(props.required)}
          placeholder={props.placeholder || ''}
          readOnly={!(ctx.mode !== 'editor')}
          autoComplete="off"
          style={{
            height: 40,
            padding: '0 12px',
            borderRadius: resolved.radius,
            border: `1px solid ${ctx.theme.muted}44`,
            background: ctx.theme.surface,
            color: 'inherit',
            fontSize: 13.5,
          }}
        />
        {props.helpText && <span style={{ fontSize: 11.5, opacity: 0.7 }}>{props.helpText}</span>}
      </label>
    </div>
  );
}

export function TextareaFieldRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<TextareaFieldProps>) {
  const id = `cc-ta-${block.id}`;
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <label htmlFor={id} style={{ display: 'grid', gap: 6, fontSize: 13 }}>
        <span style={{ fontWeight: 500 }}>
          {props.label || 'Message'} {props.required ? <span aria-hidden style={{ color: '#dc2626' }}>*</span> : null}
        </span>
        <textarea
          id={id}
          name={props.name || 'message'}
          rows={Math.max(2, Math.min(12, Number(props.rows) || 4))}
          required={Boolean(props.required)}
          placeholder={props.placeholder || ''}
          readOnly={!(ctx.mode !== 'editor')}
          style={{
            padding: '10px 12px',
            borderRadius: resolved.radius,
            border: `1px solid ${ctx.theme.muted}44`,
            background: ctx.theme.surface,
            color: 'inherit',
            fontSize: 13.5,
            fontFamily: 'inherit',
          }}
        />
        {props.helpText && <span style={{ fontSize: 11.5, opacity: 0.7 }}>{props.helpText}</span>}
      </label>
    </div>
  );
}

export function SelectFieldRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<SelectFieldProps>) {
  const options = Array.isArray(props.options) ? props.options : [];
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const labelId = `cc-sel-lbl-${block.id}`;

  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ position: 'relative', display: 'grid', gap: 6, fontSize: 13 }}>
        <span id={labelId} style={{ fontWeight: 500 }}>
          {props.label || 'Select'} {props.required ? <span aria-hidden style={{ color: '#dc2626' }}>*</span> : null}
        </span>
        <input type="hidden" name={props.name || 'select'} value={value} required={Boolean(props.required)} />
        <button
          type="button"
          aria-labelledby={labelId}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => { if ((ctx.mode !== 'editor')) setOpen((v) => !v); }}
          onKeyDown={(e) => {
            if (!(ctx.mode !== 'editor')) return;
            if (e.key === 'Escape') setOpen(false);
            else if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOpen(true);
              const idx = options.indexOf(value);
              const next = options[Math.min(options.length - 1, idx + 1)];
              if (next) setValue(next);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              const idx = options.indexOf(value);
              const prev = options[Math.max(0, idx - 1)];
              if (prev) setValue(prev);
            }
          }}
          style={{
            height: 40,
            padding: '0 12px',
            borderRadius: resolved.radius,
            border: `1px solid ${ctx.theme.muted}44`,
            background: ctx.theme.surface,
            color: 'inherit',
            fontSize: 13.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          <span style={{ opacity: value ? 1 : 0.6 }}>{value || props.placeholder || 'Select an option'}</span>
          <ChevronDown size={15} />
        </button>
        {open && (
          <div
            role="listbox"
            style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              right: 0,
              marginTop: 4,
              zIndex: 30,
              background: ctx.theme.surface,
              border: `1px solid ${ctx.theme.muted}44`,
              borderRadius: resolved.radius,
              padding: 4,
              boxShadow: '0 8px 20px rgba(0,0,0,0.1)',
            }}
          >
            {options.map((opt) => (
              <button
                key={opt}
                type="button"
                role="option"
                aria-selected={value === opt}
                onClick={() => {
                  setValue(opt);
                  setOpen(false);
                }}
                style={{
                  display: 'block',
                  width: '100%',
                  padding: '8px 10px',
                  border: 0,
                  borderRadius: 6,
                  background: value === opt ? `${ctx.theme.primary}18` : 'transparent',
                  color: 'inherit',
                  fontSize: 13,
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                {opt}
              </button>
            ))}
          </div>
        )}
        {props.helpText && <span style={{ fontSize: 11.5, opacity: 0.7 }}>{props.helpText}</span>}
      </div>
    </div>
  );
}

export function CheckboxFieldRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<CheckboxFieldProps>) {
  const id = `cc-cb-${block.id}`;
  const [checked, setChecked] = useState(Boolean(props.defaultChecked));
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <label htmlFor={id} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, cursor: 'pointer' }}>
        <input
          id={id}
          name={props.name || 'agree'}
          type="checkbox"
          checked={checked}
          required={Boolean(props.required)}
          onChange={(e) => { if ((ctx.mode !== 'editor')) setChecked(e.target.checked); }}
          style={{ width: 16, height: 16, accentColor: ctx.theme.primary }}
        />
        <span>{props.label}</span>
      </label>
      {props.helpText && <div style={{ fontSize: 11.5, opacity: 0.7, marginTop: 4, paddingLeft: 26 }}>{props.helpText}</div>}
    </div>
  );
}

export function RadioGroupFieldRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<RadioGroupFieldProps>) {
  const options = Array.isArray(props.options) ? props.options : [];
  const [value, setValue] = useState(props.defaultValue || options[0] || '');
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <fieldset style={{ border: 0, margin: 0, padding: 0, display: 'grid', gap: 8 }}>
        <legend style={{ fontSize: 13, fontWeight: 500, marginBottom: 4 }}>{props.label}</legend>
        {options.map((opt, idx) => (
          <label key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, cursor: 'pointer' }}>
            <input
              type="radio"
              name={props.name || `rg-${block.id}`}
              value={opt}
              checked={value === opt}
              required={Boolean(props.required)}
              onChange={() => { if ((ctx.mode !== 'editor')) setValue(opt); }}
              style={{ accentColor: ctx.theme.primary }}
            />
            <span>{opt}</span>
          </label>
        ))}
      </fieldset>
    </div>
  );
}

export function RangeFieldRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<RangeFieldProps>) {
  const min = Number.isFinite(Number(props.min)) ? Number(props.min) : 0;
  const max = Number.isFinite(Number(props.max)) ? Number(props.max) : 100;
  const step = Number.isFinite(Number(props.step)) && Number(props.step) > 0 ? Number(props.step) : 1;
  const [val, setVal] = useState(Number.isFinite(Number(props.defaultValue)) ? Number(props.defaultValue) : min);
  const id = `cc-rng-${block.id}`;
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <label htmlFor={id} style={{ display: 'grid', gap: 6, fontSize: 13 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ fontWeight: 500 }}>{props.label}</span>
          <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{val}</span>
        </div>
        <input
          id={id}
          name={props.name || 'range'}
          type="range"
          min={min}
          max={max}
          step={step}
          value={val}
          onChange={(e) => { if ((ctx.mode !== 'editor')) setVal(Number(e.target.value)); }}
          style={{ width: '100%', accentColor: ctx.theme.primary }}
        />
      </label>
    </div>
  );
}

export function DateFieldRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<DateFieldProps>) {
  const id = `cc-dt-${block.id}`;
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <label htmlFor={id} style={{ display: 'grid', gap: 6, fontSize: 13 }}>
        <span style={{ fontWeight: 500 }}>
          {props.label} {props.required ? <span aria-hidden style={{ color: '#dc2626' }}>*</span> : null}
        </span>
        <input
          id={id}
          name={props.name || 'date'}
          type={props.mode === 'time' ? 'time' : 'date'}
          min={props.min || undefined}
          max={props.max || undefined}
          required={Boolean(props.required)}
          readOnly={!(ctx.mode !== 'editor')}
          style={{
            height: 40,
            padding: '0 12px',
            borderRadius: resolved.radius,
            border: `1px solid ${ctx.theme.muted}44`,
            background: ctx.theme.surface,
            color: 'inherit',
            fontSize: 13.5,
          }}
        />
      </label>
    </div>
  );
}

export function FileFieldRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<FileFieldProps>) {
  const id = `cc-file-${block.id}`;
  const [selectedName, setSelectedName] = useState<string>('');
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <label htmlFor={id} style={{ display: 'grid', gap: 6, fontSize: 13 }}>
        <span style={{ fontWeight: 500 }}>{props.label}</span>
        <input
          id={id}
          name={props.name || 'file'}
          type="file"
          accept={props.accept || undefined}
          disabled={!(ctx.mode !== 'editor')}
          onChange={(e) => {
            const f = e.target.files?.[0];
            setSelectedName(f ? `${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB)` : '');
          }}
          style={{ fontSize: 12.5 }}
        />
        {selectedName && <span style={{ fontSize: 12, color: ctx.theme.primary }}>Selected locally: {selectedName}</span>}
        {props.helpText && <span style={{ fontSize: 11.5, opacity: 0.7 }}>{props.helpText}</span>}
      </label>
    </div>
  );
}

export function FormButtonRenderer({ props, resolved, ctx }: TypedBlockRenderProps<FormButtonProps>) {
  const isReset = props.actionType === 'reset';
  const isOutline = props.variant === 'outline' || isReset;
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <button
        type={isReset ? 'reset' : 'submit'}
        className="cc-btn-target"
        onClick={(e) => { if (!(ctx.mode !== 'editor')) e.preventDefault(); }}
        style={{
          height: 40,
          padding: '0 20px',
          borderRadius: resolved.btnRadius,
          border: `1px solid ${isOutline ? `${ctx.theme.muted}55` : ctx.theme.primary}`,
          background: isOutline ? 'transparent' : ctx.theme.primary,
          color: isOutline ? 'inherit' : '#ffffff',
          fontSize: 13.5,
          fontWeight: 500,
          cursor: 'pointer',
        }}
      >
        {props.label || (isReset ? 'Reset' : 'Submit')}
      </button>
    </div>
  );
}
