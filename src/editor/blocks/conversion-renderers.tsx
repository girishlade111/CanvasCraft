"use client";

import { useEffect, useState } from 'react';
import type {
  ButtonProps,
  CountdownProps,
  FaqProps,
  FeaturesProps,
  PricingProps,
  StatsCounterProps,
  TestimonialProps,
} from '@/lib/editor-types';
import { sanitizeLinkUrl } from '@/lib/sanitize';
import type { TypedBlockRenderProps } from '@/editor/rendering/render-contract';
import { EditableText, SmartLink, splitButtonTargetStyles } from './shared';

export function ButtonRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<ButtonProps>) {
  const { theme, onNavigate, onTrackEvent } = ctx;
  const btnHref = sanitizeLinkUrl(p.url || '#');
  const { outer, target } = splitButtonTargetStyles(resolved.domWrap);

  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...outer }}>
      <a
        href={btnHref}
        className="cc-btn-target"
        onClick={(event) => {
          onTrackEvent?.('click', p.label || 'Button');
          if (onNavigate && btnHref !== '#' && !btnHref.startsWith('http')) {
            event.preventDefault();
            onNavigate(btnHref);
          } else if (!onNavigate || btnHref === '#') event.preventDefault();
        }}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          height: 42,
          padding: '0 20px',
          borderRadius: resolved.btnRadius,
          background: p.variant === 'outline' || theme.buttonStyle === 'outline' ? 'transparent' : theme.primary,
          color: p.variant === 'outline' || theme.buttonStyle === 'outline' ? theme.primary : '#fff',
          border: `1px solid ${theme.primary}`,
          fontSize: 14,
          textDecoration: 'none',
          ...target,
        }}
      >
        {p.label}
      </a>
    </div>
  );
}

export function FeaturesRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<FeaturesProps>) {
  const { theme } = ctx;
  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 32 }}>
        {(p.items || []).map((item, i) => (
          <div key={i}>
            <div style={{ width: 28, height: 2, background: theme.primary, marginBottom: 16 }} />
            <h3 style={{ fontSize: 18, fontWeight: 500, margin: '0 0 8px' }}>{item.title}</h3>
            <p style={{ fontSize: 14, lineHeight: 1.6, opacity: 0.75, margin: 0 }}>{item.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PricingRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<PricingProps>) {
  const { theme, onNavigate } = ctx;
  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
        {(p.plans || []).map((plan, i) => (
          <div
            key={i}
            style={{
              border: `1px solid ${plan.highlighted ? theme.primary : `${theme.muted}33`}`,
              borderRadius: resolved.radius,
              padding: 24,
              background: theme.surface,
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 600 }}>{plan.name}</div>
            <div style={{ fontSize: 34, fontWeight: 600, letterSpacing: '-0.03em', margin: '12px 0 20px' }}>{plan.price}</div>
            <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 24px', fontSize: 14, lineHeight: 1.9 }}>
              {String(plan.features || '')
                .split('\n')
                .filter(Boolean)
                .map((feature, k) => (
                  <li key={k}>{feature}</li>
                ))}
            </ul>
            <SmartLink
              item={{ label: plan.cta, url: plan.url }}
              onNavigate={onNavigate}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                height: 38,
                padding: '0 16px',
                borderRadius: resolved.btnRadius,
                background: theme.primary,
                color: '#fff',
                fontSize: 13,
                textDecoration: 'none',
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export function TestimonialRenderer({ block, props: p, resolved, ctx }: TypedBlockRenderProps<TestimonialProps>) {
  const { theme, editable, onUpdateBlock } = ctx;
  const editProp = (key: string) => (next: string) =>
    onUpdateBlock?.(block.id, { props: { ...block.props, [key]: next } });

  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <EditableText
        tag="blockquote"
        value={p.quote || ''}
        editable={editable}
        onCommit={editProp('quote')}
        style={{ margin: 0, fontSize: 22, lineHeight: 1.4, letterSpacing: '-0.02em', maxWidth: '44ch' }}
      />
      <p style={{ fontSize: 13, opacity: 0.7, marginTop: 20 }}>
        {p.author}
        {p.role ? ` | ${p.role}` : ''}
      </p>
    </div>
  );
}

export function StatsCounterRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<StatsCounterProps>) {
  const { theme } = ctx;
  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 20 }}>
        {(p.items || []).map((st, idx) => (
          <div
            key={idx}
            style={{ padding: 20, borderRadius: resolved.radius, border: `1px solid ${theme.muted}33`, background: theme.surface }}
          >
            <div style={{ fontSize: 32, fontWeight: 600, color: theme.primary }}>{st.value}</div>
            <div style={{ fontSize: 13, opacity: 0.75, marginTop: 4 }}>{st.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CountdownRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<CountdownProps>) {
  const { theme } = ctx;
  const [countdownText, setCountdownText] = useState('00d : 00h : 00m : 00s');

  useEffect(() => {
    const tick = () => {
      const target = new Date(String(p.targetDate || '')).getTime();
      if (isNaN(target)) return;
      const diff = target - Date.now();
      if (diff <= 0) {
        setCountdownText(p.expiredText || 'Live now');
        return;
      }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const sec = Math.floor((diff % 60000) / 1000);
      setCountdownText(`${d}d : ${h}h : ${m}m : ${sec}s`);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [p.expiredText, p.targetDate]);

  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <div
        style={{
          padding: 24,
          borderRadius: resolved.radius,
          border: `1px solid ${theme.muted}33`,
          textAlign: 'center',
          background: theme.surface,
        }}
      >
        <div style={{ fontSize: 18, fontWeight: 500, marginBottom: 10 }}>{p.title}</div>
        <div className="num" style={{ fontSize: 28, fontWeight: 600, color: theme.primary }}>
          {countdownText}
        </div>
      </div>
    </div>
  );
}

export function FaqRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<FaqProps>) {
  const { theme } = ctx;
  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      {(p.items || []).map((item, i) => (
        <details key={i} style={{ borderBottom: `1px solid ${theme.muted}33`, padding: '16px 0' }}>
          <summary style={{ cursor: 'pointer', fontSize: 15, fontWeight: 500 }}>{item.question}</summary>
          <p style={{ fontSize: 14, lineHeight: 1.6, opacity: 0.75, margin: '12px 0 0' }}>{item.answer}</p>
        </details>
      ))}
    </div>
  );
}
