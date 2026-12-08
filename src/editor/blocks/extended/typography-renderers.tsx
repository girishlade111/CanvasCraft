"use client";

import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Check,
  Compass,
  Copy,
  Globe,
  Heart,
  Layers,
  Mail,
  Phone,
  Shield,
  Sparkles,
  Star,
  Zap,
} from 'lucide-react';
import type {
  AvatarProps,
  BadgeProps,
  BlockquoteProps,
  BulletListProps,
  CodeBlockProps,
  DefinitionListProps,
  HighlightTextProps,
  IconProps,
  InlineCodeProps,
  ProgressBarProps,
  StatusIndicatorProps,
  TagListProps,
  TextLinkProps,
} from '@/lib/editor-types';
import type { TypedBlockRenderProps } from '@/editor/rendering/render-contract';
import { EditableText } from '@/editor/blocks/shared';
import { sanitizeCssColor, sanitizeImageUrl, sanitizeLinkUrl } from '@/lib/sanitize';

const ICON_MAP: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number; color?: string; 'aria-hidden'?: boolean }>> = {
  sparkles: Sparkles,
  check: Check,
  star: Star,
  zap: Zap,
  shield: Shield,
  globe: Globe,
  heart: Heart,
  mail: Mail,
  phone: Phone,
  'arrow-right': ArrowRight,
  layers: Layers,
  compass: Compass,
  activity: Activity,
};

export function IconRenderer({ props, resolved, ctx }: TypedBlockRenderProps<IconProps>) {
  const IconComp = ICON_MAP[String(props.name || 'sparkles').toLowerCase()] || Sparkles;
  const size = Math.max(12, Math.min(200, Number(props.size) || 28));
  const strokeWidth = Math.max(0.5, Math.min(5, Number(props.strokeWidth) || 2));
  const color = sanitizeCssColor(props.color || ctx.theme.primary, ctx.theme.primary);
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', display: 'inline-flex', alignItems: 'center' }} role="img" aria-label={props.label || props.name || 'Icon'}>
        <IconComp size={size} strokeWidth={strokeWidth} color={color} aria-hidden />
      </div>
    </div>
  );
}

export function BadgeRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<BadgeProps>) {
  const palette: Record<BadgeProps['variant'], { bg: string; fg: string; border: string }> = {
    neutral: { bg: 'rgba(100,116,139,0.12)', fg: ctx.theme.text, border: 'rgba(100,116,139,0.28)' },
    brand: { bg: `${ctx.theme.primary}18`, fg: ctx.theme.primary, border: `${ctx.theme.primary}44` },
    success: { bg: '#ecfdf5', fg: '#047857', border: '#a7f3d0' },
    warning: { bg: '#fffbeb', fg: '#b45309', border: '#fde68a' },
    danger: { bg: '#fef2f2', fg: '#b91c1c', border: '#fecaca' },
  };
  const colors = palette[props.variant || 'brand'] || palette.brand;
  const pad = props.size === 'sm' ? '3px 9px' : '5px 12px';
  const fontSize = props.size === 'sm' ? 11 : 12;
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto' }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: pad,
            borderRadius: 999,
            background: colors.bg,
            color: colors.fg,
            border: `1px solid ${colors.border}`,
            fontSize,
            fontWeight: 600,
          }}
        >
          <EditableText
            value={props.text || 'Badge'}
            editable={ctx.canInlineEdit}
            onCommit={(next) => ctx.onUpdateBlock(block.id, { props: { ...block.props, text: next } })}
          />
        </span>
      </div>
    </div>
  );
}

export function TagListRenderer({ props, resolved, ctx }: TypedBlockRenderProps<TagListProps>) {
  const tags = Array.isArray(props.tags) ? props.tags : [];
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', display: 'flex', flexWrap: 'wrap', gap: props.gap || '8px' }}>
        {tags.map((tag, i) => (
          <span
            key={i}
            style={{
              padding: '4px 10px',
              borderRadius: 6,
              fontSize: 12,
              background: props.variant === 'outline' ? 'transparent' : `${ctx.theme.muted}1a`,
              border: `1px solid ${ctx.theme.muted}44`,
            }}
          >
            {tag}
          </span>
        ))}
      </div>
    </div>
  );
}

export function AvatarRenderer({ props, resolved, ctx }: TypedBlockRenderProps<AvatarProps>) {
  const size = Math.max(20, Math.min(240, Number(props.size) || 56));
  const safeSrc = sanitizeImageUrl(props.src);
  const initials = (props.name || 'CC')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', display: 'inline-flex', alignItems: 'center', gap: 10 }}>
        {safeSrc ? (
          <img
            src={safeSrc}
            alt={props.alt || props.name || 'Avatar'}
            style={{
              width: size,
              height: size,
              objectFit: 'cover',
              borderRadius: props.shape === 'rounded' ? Math.max(6, resolved.radius) : '999px',
              display: 'block',
            }}
          />
        ) : (
          <div
            aria-label={props.alt || props.name || 'Avatar'}
            style={{
              width: size,
              height: size,
              borderRadius: props.shape === 'rounded' ? Math.max(6, resolved.radius) : '999px',
              background: `${ctx.theme.primary}22`,
              color: ctx.theme.primary,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 600,
              fontSize: Math.max(12, Math.round(size * 0.34)),
            }}
          >
            {initials || 'A'}
          </div>
        )}
      </div>
    </div>
  );
}

export function BlockquoteRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<BlockquoteProps>) {
  const safeUrl = props.citationUrl ? sanitizeLinkUrl(props.citationUrl) : '';
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <figure style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto' }}>
        <blockquote style={{ margin: 0, fontSize: 20, lineHeight: 1.45, fontStyle: 'italic', maxWidth: '58ch' }}>
          &ldquo;
          <EditableText
            value={props.quote || ''}
            editable={ctx.canInlineEdit}
            onCommit={(next) => ctx.onUpdateBlock(block.id, { props: { ...block.props, quote: next } })}
          />
          &rdquo;
        </blockquote>
        {(props.author || props.citation) && (
          <figcaption style={{ marginTop: 10, fontSize: 13, opacity: 0.78 }}>
            {props.author && (
              <EditableText
                tag="strong"
                value={props.author}
                editable={ctx.canInlineEdit}
                onCommit={(next) => ctx.onUpdateBlock(block.id, { props: { ...block.props, author: next } })}
              />
            )}
            {props.citation && (
              <span>
                {props.author ? ' — ' : ''}
                {safeUrl && safeUrl !== '#' ? (
                  <a href={safeUrl} rel={safeUrl.startsWith('http') ? 'noopener noreferrer' : undefined} style={{ textDecoration: 'underline' }}>
                    {props.citation}
                  </a>
                ) : (
                  props.citation
                )}
              </span>
            )}
          </figcaption>
        )}
      </figure>
    </div>
  );
}

export function HighlightTextRenderer({ props, resolved, ctx }: TypedBlockRenderProps<HighlightTextProps>) {
  const bg = sanitizeCssColor(props.highlightColor || '#fef08a', '#fef08a');
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <p style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', fontSize: 16, lineHeight: 1.65 }}>
        {props.prefix}
        <mark style={{ background: bg, color: '#111827', padding: '1px 5px', borderRadius: 4 }}>
          {props.highlighted}
        </mark>
        {props.suffix}
      </p>
    </div>
  );
}

export function CodeBlockRenderer({ props, resolved, ctx }: TypedBlockRenderProps<CodeBlockProps>) {
  const [copied, setCopied] = useState(false);
  const lines = String(props.code ?? '').split('\n');
  const handleCopy = async () => {
    if (!ctx.allowInteractions) return;
    try {
      await navigator.clipboard?.writeText(String(props.code ?? ''));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', borderRadius: resolved.radius, border: `1px solid ${ctx.theme.muted}44`, overflow: 'hidden', background: '#0f172a', color: '#e2e8f0' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderBottom: '1px solid rgba(255,255,255,0.1)', fontSize: 11 }}>
          <span style={{ fontFamily: 'monospace', textTransform: 'uppercase', opacity: 0.75 }}>{props.language || 'text'}</span>
          {props.showCopyButton !== false && (
            <button
              type="button"
              onClick={handleCopy}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: 'rgba(255,255,255,0.08)', color: '#f8fafc', border: 0, borderRadius: 4, padding: '3px 8px', cursor: 'pointer', fontSize: 11 }}
            >
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          )}
        </div>
        <pre style={{ margin: 0, padding: '12px 14px', overflowX: 'auto', fontSize: 12.5, lineHeight: 1.55, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
          <code>
            {lines.map((line, i) => (
              <div key={i} style={{ display: 'flex', gap: 12 }}>
                {props.showLineNumbers && (
                  <span style={{ userSelect: 'none', opacity: 0.4, minWidth: 22, textAlign: 'right' }}>{i + 1}</span>
                )}
                <span>{line || ' '}</span>
              </div>
            ))}
          </code>
        </pre>
        {props.caption && (
          <div style={{ padding: '6px 12px', borderTop: '1px solid rgba(255,255,255,0.08)', fontSize: 11, opacity: 0.7 }}>
            {props.caption}
          </div>
        )}
      </div>
    </div>
  );
}

export function InlineCodeRenderer({ props, resolved, ctx }: TypedBlockRenderProps<InlineCodeProps>) {
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
        {props.label && <span style={{ opacity: 0.75 }}>{props.label}</span>}
        <code style={{ padding: '3px 8px', borderRadius: 5, background: `${ctx.theme.muted}1a`, border: `1px solid ${ctx.theme.muted}44`, fontFamily: 'ui-monospace, monospace', fontSize: 12 }}>
          {props.code}
        </code>
      </div>
    </div>
  );
}

export function BulletListRenderer({ props, resolved, ctx }: TypedBlockRenderProps<BulletListProps>) {
  const Tag = props.ordered ? 'ol' : 'ul';
  const items = Array.isArray(props.items) ? props.items : [];
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <Tag style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', paddingLeft: 20, display: 'grid', gap: props.spacing || '8px', listStyleType: props.ordered ? 'decimal' : 'disc' }}>
        {items.map((item, idx) => (
          <li key={idx} style={{ fontSize: 15, lineHeight: 1.55 }}>{item}</li>
        ))}
      </Tag>
    </div>
  );
}

export function DefinitionListRenderer({ props, resolved, ctx }: TypedBlockRenderProps<DefinitionListProps>) {
  const items = Array.isArray(props.items) ? props.items : [];
  const isGrid = props.layout !== 'stacked';
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <dl style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', display: 'grid', gap: 12 }}>
        {items.map((item, idx) => (
          <div
            key={idx}
            style={{
              display: isGrid ? 'grid' : 'block',
              gridTemplateColumns: isGrid ? 'minmax(120px, 220px) 1fr' : undefined,
              gap: 8,
              paddingBottom: 10,
              borderBottom: `1px solid ${ctx.theme.muted}22`,
            }}
          >
            <dt style={{ fontWeight: 600, fontSize: 14 }}>{item.term}</dt>
            <dd style={{ margin: 0, fontSize: 14, opacity: 0.85 }}>{item.description}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function TextLinkRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<TextLinkProps>) {
  const safeHref = sanitizeLinkUrl(props.url || '#');
  const isExt = props.openInNewTab || safeHref.startsWith('http://') || safeHref.startsWith('https://');
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto' }}>
        <a
          href={safeHref}
          target={props.openInNewTab ? '_blank' : undefined}
          rel={isExt ? 'noopener noreferrer' : undefined}
          onClick={(e) => {
            if (!ctx.allowInteractions || safeHref === '#') {
              e.preventDefault();
            } else if (ctx.onNavigate && !safeHref.startsWith('http') && !safeHref.startsWith('mailto:') && !safeHref.startsWith('tel:')) {
              e.preventDefault();
              ctx.onNavigate(safeHref);
            }
          }}
          style={{
            color: ctx.theme.primary,
            textDecoration: props.underline !== false ? 'underline' : 'none',
            textUnderlineOffset: 4,
            fontSize: 15,
            fontWeight: 500,
          }}
        >
          <EditableText
            value={props.label || 'Link'}
            editable={ctx.canInlineEdit}
            onCommit={(next) => ctx.onUpdateBlock(block.id, { props: { ...block.props, label: next } })}
          />
        </a>
      </div>
    </div>
  );
}

export function StatusIndicatorRenderer({ props, resolved, ctx }: TypedBlockRenderProps<StatusIndicatorProps>) {
  const dotColors: Record<StatusIndicatorProps['status'], string> = {
    online: '#10b981',
    busy: '#f59e0b',
    maintenance: '#3b82f6',
    offline: '#6b7280',
  };
  const dot = dotColors[props.status || 'online'] || '#10b981';
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
        <span aria-hidden style={{ width: 9, height: 9, borderRadius: '999px', background: dot, display: 'inline-block' }} />
        <span>{props.label}</span>
      </div>
    </div>
  );
}

export function ProgressBarRenderer({ props, resolved, ctx }: TypedBlockRenderProps<ProgressBarProps>) {
  const max = Math.max(1, Number(props.max) || 100);
  const val = Math.max(0, Math.min(max, Number(props.value) || 0));
  const pct = Math.round((val / max) * 100);
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
          <span>{props.label}</span>
          {props.showPercent !== false && <span style={{ fontWeight: 600 }}>{pct}%</span>}
        </div>
        <div
          role="progressbar"
          aria-label={props.label || 'Progress'}
          aria-valuenow={val}
          aria-valuemin={0}
          aria-valuemax={max}
          style={{ width: '100%', height: 10, borderRadius: 999, background: `${ctx.theme.muted}24`, overflow: 'hidden' }}
        >
          <div style={{ width: `${pct}%`, height: '100%', background: ctx.theme.primary, borderRadius: 999 }} />
        </div>
      </div>
    </div>
  );
}
