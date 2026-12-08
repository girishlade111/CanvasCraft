"use client";

import { useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, Info, X, AlertTriangle } from 'lucide-react';
import type {
  AlertBannerProps,
  CollapsibleProps,
  DialogProps,
  DrawerProps,
  PopoverProps,
  SegmentedControlProps,
  StepperProps,
  ToggleSwitchProps,
  TooltipProps,
} from '@/lib/editor-types';
import type { TypedBlockRenderProps } from '@/editor/rendering/render-contract';

export function TooltipRenderer({ props, resolved, ctx }: TypedBlockRenderProps<TooltipProps>) {
  const [open, setOpen] = useState(false);
  const posStyle: React.CSSProperties =
    props.placement === 'bottom'
      ? { top: 'calc(100% + 6px)', left: 0 }
      : props.placement === 'right'
        ? { left: 'calc(100% + 8px)', top: 0 }
        : props.placement === 'left'
          ? { right: 'calc(100% + 8px)', top: 0 }
          : { bottom: 'calc(100% + 6px)', left: 0 };

  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', position: 'relative', display: 'inline-block' }}>
        <button
          type="button"
          onMouseEnter={() => { if ((ctx.mode !== 'editor')) setOpen(true); }}
          onMouseLeave={() => setOpen(false)}
          onFocus={() => { if ((ctx.mode !== 'editor')) setOpen(true); }}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
          style={{
            padding: '6px 12px',
            borderRadius: resolved.btnRadius,
            border: `1px solid ${ctx.theme.muted}44`,
            background: ctx.theme.surface,
            color: 'inherit',
            fontSize: 13,
            cursor: 'pointer',
          }}
        >
          {props.triggerLabel || 'Info'}
        </button>
        {(open || ctx.mode === 'editor') && (
          <div
            role="tooltip"
            style={{
              position: ctx.mode === 'editor' ? 'static' : 'absolute',
              marginTop: ctx.mode === 'editor' ? 6 : 0,
              zIndex: 35,
              maxWidth: 260,
              padding: '8px 10px',
              borderRadius: 6,
              background: '#0f172a',
              color: '#f8fafc',
              fontSize: 12,
              lineHeight: 1.4,
              ...(ctx.mode === 'editor' ? {} : posStyle),
            }}
          >
            {props.content}
          </div>
        )}
      </div>
    </div>
  );
}

export function PopoverRenderer({ props, resolved, ctx }: TypedBlockRenderProps<PopoverProps>) {
  const [open, setOpen] = useState(false);
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', position: 'relative', display: 'inline-block' }}>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => { if ((ctx.mode !== 'editor')) setOpen((v) => !v); }}
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
          style={{
            height: 36,
            padding: '0 14px',
            borderRadius: resolved.btnRadius,
            border: `1px solid ${ctx.theme.muted}44`,
            background: ctx.theme.surface,
            color: 'inherit',
            fontSize: 13,
            cursor: 'pointer',
          }}
        >
          {props.triggerLabel || 'Details'}
        </button>
        {open && (
          <div
            role="dialog"
            aria-label={props.title || 'Popover'}
            style={{
              position: 'absolute',
              top: 'calc(100% + 8px)',
              left: 0,
              width: 280,
              zIndex: 40,
              padding: 14,
              borderRadius: resolved.radius,
              border: `1px solid ${ctx.theme.muted}44`,
              background: ctx.theme.surface,
              boxShadow: '0 10px 28px rgba(15,23,42,0.14)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <strong style={{ fontSize: 13.5 }}>{props.title}</strong>
              <button type="button" aria-label="Close popover" onClick={() => setOpen(false)} style={{ background: 'transparent', border: 0, cursor: 'pointer', color: 'inherit' }}>
                <X size={14} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5, opacity: 0.85 }}>{props.body}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export function DialogRenderer({ props, resolved, ctx }: TypedBlockRenderProps<DialogProps>) {
  const [open, setOpen] = useState(false);
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto' }}>
        <button
          type="button"
          className="cc-btn-target"
          onClick={() => { if ((ctx.mode !== 'editor')) setOpen(true); }}
          style={{
            height: 40,
            padding: '0 18px',
            borderRadius: resolved.btnRadius,
            border: `1px solid ${ctx.theme.primary}`,
            background: ctx.theme.primary,
            color: '#ffffff',
            fontSize: 13.5,
            cursor: 'pointer',
          }}
        >
          {props.triggerLabel || 'Open Dialog'}
        </button>
        {open && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={props.title || 'Dialog'}
            onClick={() => setOpen(false)}
            onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
            style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
          >
            <div onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440, width: '100%', padding: 24, borderRadius: resolved.radius, background: ctx.theme.surface, color: ctx.theme.text, border: `1px solid ${ctx.theme.muted}44` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{props.title}</h3>
                <button type="button" aria-label="Close dialog" onClick={() => setOpen(false)} style={{ background: 'transparent', border: 0, cursor: 'pointer', color: 'inherit' }}>
                  <X size={16} />
                </button>
              </div>
              <p style={{ margin: '0 0 18px', fontSize: 14, lineHeight: 1.55, opacity: 0.85 }}>{props.body}</p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                style={{ height: 36, padding: '0 16px', borderRadius: resolved.btnRadius, border: 0, background: ctx.theme.primary, color: '#ffffff', fontSize: 13, cursor: 'pointer' }}
              >
                {props.confirmLabel || 'Close'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function DrawerRenderer({ props, resolved, ctx }: TypedBlockRenderProps<DrawerProps>) {
  const [open, setOpen] = useState(false);
  const isLeft = props.side === 'left';
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto' }}>
        <button
          type="button"
          className="cc-btn-target"
          onClick={() => { if ((ctx.mode !== 'editor')) setOpen(true); }}
          style={{
            height: 38,
            padding: '0 16px',
            borderRadius: resolved.btnRadius,
            border: `1px solid ${ctx.theme.muted}44`,
            background: ctx.theme.surface,
            color: 'inherit',
            fontSize: 13,
            cursor: 'pointer',
          }}
        >
          {props.triggerLabel || 'Open Drawer'}
        </button>
        {open && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={props.title || 'Drawer'}
            onClick={() => setOpen(false)}
            onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
            style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(15,23,42,0.45)', display: 'flex', justifyContent: isLeft ? 'flex-start' : 'flex-end' }}
          >
            <div onClick={(e) => e.stopPropagation()} style={{ width: 320, maxWidth: '88vw', height: '100%', padding: 24, background: ctx.theme.surface, color: ctx.theme.text, borderLeft: isLeft ? undefined : `1px solid ${ctx.theme.muted}44`, borderRight: isLeft ? `1px solid ${ctx.theme.muted}44` : undefined }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <strong style={{ fontSize: 16 }}>{props.title}</strong>
                <button type="button" aria-label="Close drawer" onClick={() => setOpen(false)} style={{ background: 'transparent', border: 0, cursor: 'pointer', color: 'inherit' }}>
                  <X size={16} />
                </button>
              </div>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, opacity: 0.85 }}>{props.body}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function CollapsibleRenderer({ props, resolved, ctx }: TypedBlockRenderProps<CollapsibleProps>) {
  const [open, setOpen] = useState(Boolean(props.defaultOpen));
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', borderRadius: resolved.radius, border: `1px solid ${ctx.theme.muted}33`, background: ctx.theme.surface }}>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => { if ((ctx.mode !== 'editor')) setOpen((v) => !v); }}
          style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'transparent', border: 0, color: 'inherit', fontSize: 14, fontWeight: 500, cursor: 'pointer', textAlign: 'left' }}
        >
          <span>{props.summary}</span>
          <ChevronDown size={16} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms' }} />
        </button>
        {open && (
          <div style={{ padding: '0 16px 14px', fontSize: 13.5, lineHeight: 1.55, opacity: 0.84 }}>
            {props.content}
          </div>
        )}
      </div>
    </div>
  );
}

export function ToggleSwitchRenderer({ props, resolved, ctx }: TypedBlockRenderProps<ToggleSwitchProps>) {
  const [checked, setChecked] = useState(Boolean(props.defaultChecked));
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 500 }}>{props.label}</div>
          {props.description && <div style={{ fontSize: 12.5, opacity: 0.72 }}>{props.description}</div>}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={props.label || 'Toggle'}
          onClick={() => { if ((ctx.mode !== 'editor')) setChecked((v) => !v); }}
          style={{
            width: 44,
            height: 24,
            borderRadius: 999,
            border: 0,
            padding: 2,
            background: checked ? ctx.theme.primary : `${ctx.theme.muted}55`,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: checked ? 'flex-end' : 'flex-start',
          }}
        >
          <span style={{ width: 20, height: 20, borderRadius: '999px', background: '#ffffff', display: 'block' }} />
        </button>
      </div>
    </div>
  );
}

export function SegmentedControlRenderer({ props, resolved, ctx }: TypedBlockRenderProps<SegmentedControlProps>) {
  const options = Array.isArray(props.options) ? props.options : [];
  const [selected, setSelected] = useState(props.defaultValue || options[0]?.value || '');
  const active = options.find((o) => o.value === selected) || options[0];
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto' }}>
        <div role="tablist" style={{ display: 'inline-flex', padding: 4, borderRadius: resolved.radius, border: `1px solid ${ctx.theme.muted}33`, background: `${ctx.theme.muted}14`, gap: 4 }}>
          {options.map((opt) => {
            const isAct = opt.value === active?.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={isAct}
                onClick={() => { if ((ctx.mode !== 'editor')) setSelected(opt.value); }}
                style={{
                  padding: '6px 14px',
                  borderRadius: Math.max(4, resolved.radius - 2),
                  border: 0,
                  background: isAct ? ctx.theme.surface : 'transparent',
                  color: 'inherit',
                  fontWeight: isAct ? 600 : 400,
                  fontSize: 13,
                  cursor: 'pointer',
                  boxShadow: isAct ? '0 1px 4px rgba(0,0,0,0.08)' : undefined,
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        {active?.content && (
          <div role="tabpanel" style={{ marginTop: 12, padding: 14, borderRadius: resolved.radius, border: `1px solid ${ctx.theme.muted}33`, fontSize: 13.5 }}>
            {active.content}
          </div>
        )}
      </div>
    </div>
  );
}

export function AlertBannerRenderer({ props, resolved, ctx }: TypedBlockRenderProps<AlertBannerProps>) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed && ctx.mode !== 'editor') return null;
  const tones: Record<AlertBannerProps['variant'], { bg: string; fg: string; border: string; Icon: typeof Info }> = {
    info: { bg: '#eff6ff', fg: '#1e40af', border: '#bfdbfe', Icon: Info },
    success: { bg: '#ecfdf5', fg: '#065f46', border: '#a7f3d0', Icon: CheckCircle2 },
    warning: { bg: '#fffbeb', fg: '#92400e', border: '#fde68a', Icon: AlertTriangle },
    error: { bg: '#fef2f2', fg: '#991b1b', border: '#fecaca', Icon: AlertCircle },
  };
  const tone = tones[props.variant || 'info'] || tones.info;
  const Icon = tone.Icon;
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div
        role="status"
        style={{
          maxWidth: ctx.theme.maxWidth,
          margin: '0 auto',
          padding: '12px 16px',
          borderRadius: resolved.radius,
          border: `1px solid ${tone.border}`,
          background: tone.bg,
          color: tone.fg,
          display: 'flex',
          alignItems: 'flex-start',
          gap: 12,
        }}
      >
        <Icon size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div style={{ flex: 1 }}>
          {props.title && <div style={{ fontWeight: 600, fontSize: 13.5 }}>{props.title}</div>}
          {props.message && <div style={{ fontSize: 13, marginTop: 2 }}>{props.message}</div>}
        </div>
        {props.dismissible !== false && (
          <button
            type="button"
            aria-label="Dismiss alert"
            onClick={() => { if ((ctx.mode !== 'editor')) setDismissed(true); }}
            style={{ background: 'transparent', border: 0, color: 'inherit', cursor: 'pointer', padding: 2 }}
          >
            <X size={15} />
          </button>
        )}
      </div>
    </div>
  );
}

export function StepperRenderer({ props, resolved, ctx }: TypedBlockRenderProps<StepperProps>) {
  const steps = Array.isArray(props.steps) ? props.steps : [];
  const [step, setStep] = useState(Math.max(0, Math.min(steps.length - 1, (Number(props.initialStep) || 1) - 1)));
  const current = steps[step];
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', padding: 20, borderRadius: resolved.radius, border: `1px solid ${ctx.theme.muted}33`, background: ctx.theme.surface }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
          {steps.map((s, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => { if ((ctx.mode !== 'editor')) setStep(idx); }}
              style={{
                padding: '5px 11px',
                borderRadius: 999,
                border: `1px solid ${idx === step ? ctx.theme.primary : `${ctx.theme.muted}44`}`,
                background: idx === step ? ctx.theme.primary : 'transparent',
                color: idx === step ? '#ffffff' : 'inherit',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              {idx + 1}. {s.title}
            </button>
          ))}
        </div>
        {current && <p style={{ margin: '0 0 14px', fontSize: 14, lineHeight: 1.55 }}>{current.content}</p>}
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            disabled={step <= 0}
            onClick={() => { if ((ctx.mode !== 'editor')) setStep((s) => Math.max(0, s - 1)); }}
            style={{ height: 32, padding: '0 12px', borderRadius: 6, border: `1px solid ${ctx.theme.muted}44`, background: 'transparent', color: 'inherit', fontSize: 12, cursor: 'pointer', opacity: step <= 0 ? 0.4 : 1 }}
          >
            Back
          </button>
          <button
            type="button"
            disabled={step >= steps.length - 1}
            onClick={() => { if ((ctx.mode !== 'editor')) setStep((s) => Math.min(steps.length - 1, s + 1)); }}
            style={{ height: 32, padding: '0 12px', borderRadius: 6, border: 0, background: ctx.theme.primary, color: '#ffffff', fontSize: 12, cursor: 'pointer', opacity: step >= steps.length - 1 ? 0.4 : 1 }}
          >
            Next step
          </button>
        </div>
      </div>
    </div>
  );
}
