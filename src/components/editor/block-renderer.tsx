"use client";

import { useState } from 'react';
import type { EditorComponent, SiteTheme, LinkItem, ImageItem, FeatureItem, PlanItem, FaqItem } from '@/lib/editor-types';

function videoEmbed(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === 'youtu.be') return `https://www.youtube.com/embed/${parsed.pathname.slice(1)}`;
    if (parsed.hostname.includes('youtube.com')) {
      const id = parsed.searchParams.get('v');
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (parsed.hostname.includes('vimeo.com')) {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id ? `https://player.vimeo.com/video/${id}` : null;
    }
  } catch { /* not a URL */ }
  return null;
}

function SmartLink({ item, onNavigate, className, style }: {
  item: LinkItem;
  onNavigate?: (url: string) => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <a
      href={item.url || '#'}
      className={className}
      style={style}
      onClick={(event) => {
        if (onNavigate && !item.url.startsWith('http') && !item.url.startsWith('mailto:')) {
          event.preventDefault();
          onNavigate(item.url);
        } else if (!onNavigate) {
          event.preventDefault();
        }
      }}
    >
      {item.label}
    </a>
  );
}

export default function BlockRenderer({ block, theme, onNavigate, mode = 'site' }: {
  block: EditorComponent;
  theme: SiteTheme;
  onNavigate?: (url: string) => void;
  /** In the editor canvas, headings step down one level so the shell keeps the only h1. */
  mode?: 'editor' | 'site';
}) {
  const [sent, setSent] = useState(false);
  const p = block.props;
  const s = block.styles;
  const wrap: React.CSSProperties = {
    padding: s.padding as string | undefined,
    background: s.background as string | undefined,
    color: (s.color as string | undefined) || theme.text,
    textAlign: s.textAlign as React.CSSProperties['textAlign'],
    fontSize: s.fontSize as string | undefined,
    fontFamily: theme.font,
  };
  const radius = Number(s.borderRadius) || theme.radius;
  const linkClass = 'underline underline-offset-4 hover:opacity-70';

  switch (block.type) {
    case 'Navbar':
      return (
        <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <strong style={{ fontSize: 16, letterSpacing: '-0.02em' }}>{p.brand}</strong>
          <nav style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
            {(p.links as LinkItem[] || []).map((item, i) => (
              <SmartLink key={i} item={item} onNavigate={onNavigate} className={linkClass} style={{ fontSize: 14 }} />
            ))}
          </nav>
        </div>
      );

    case 'Hero':
      return (
        <div className="cc-hero" style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto', display: 'grid', gap: 40, gridTemplateColumns: p.image ? '1.1fr 0.9fr' : '1fr', alignItems: 'center' }}>
          <div>
            {mode === 'editor'
              ? <h2 style={{ fontSize: 'clamp(26px, 4.6vw, 52px)', lineHeight: 1.08, letterSpacing: '-0.03em', fontWeight: 500, margin: 0 }}>{p.title}</h2>
              : <h1 style={{ fontSize: 'clamp(34px, 5vw, 52px)', lineHeight: 1.05, letterSpacing: '-0.03em', fontWeight: 500, margin: 0 }}>{p.title}</h1>}
            <p style={{ fontSize: 17, lineHeight: 1.55, opacity: 0.78, maxWidth: '48ch', margin: '20px 0 28px' }}>{p.subtitle}</p>
            {p.buttonLabel && (
              <a
                href={p.buttonUrl || '#'}
                onClick={(event) => {
                  if (onNavigate && !String(p.buttonUrl).startsWith('http')) { event.preventDefault(); onNavigate(String(p.buttonUrl)); }
                  else if (!onNavigate) event.preventDefault();
                }}
                style={{ display: 'inline-flex', alignItems: 'center', height: 42, padding: '0 20px', borderRadius: radius, background: theme.primary, color: '#fff', fontSize: 14, textDecoration: 'none' }}
              >
                {p.buttonLabel}
              </a>
            )}
          </div>
          {p.image && <img src={p.image} alt="" style={{ width: '100%', borderRadius: radius, display: 'block' }} />}
        </div>
      );

    case 'Heading': {
      const Tag = (p.level === 'h1' && mode === 'site' ? 'h1' : p.level === 'h3' ? 'h3' : 'h2') as 'h1' | 'h2' | 'h3';
      const size = p.level === 'h1' ? 'clamp(30px, 4vw, 44px)' : p.level === 'h3' ? 20 : 30;
      return <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}><Tag style={{ fontSize: size, lineHeight: 1.15, letterSpacing: '-0.02em', fontWeight: 500, margin: 0 }}>{p.text}</Tag></div>;
    }

    case 'Text':
      return <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}><p style={{ fontSize: 16, lineHeight: 1.65, maxWidth: '68ch', margin: 0 }}>{p.text}</p></div>;

    case 'Button':
      return (
        <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
          <a
            href={p.url || '#'}
            onClick={(event) => {
              if (onNavigate && !String(p.url).startsWith('http')) { event.preventDefault(); onNavigate(String(p.url)); }
              else if (!onNavigate) event.preventDefault();
            }}
            style={{ display: 'inline-flex', alignItems: 'center', height: 42, padding: '0 20px', borderRadius: radius, background: p.variant === 'outline' ? 'transparent' : theme.primary, color: p.variant === 'outline' ? theme.primary : '#fff', border: `1px solid ${theme.primary}`, fontSize: 14, textDecoration: 'none' }}
          >
            {p.label}
          </a>
        </div>
      );

    case 'Image':
      return (
        <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
          <img src={p.src} alt={p.alt || ''} style={{ width: '100%', borderRadius: radius, display: 'block' }} />
          {p.caption && <p style={{ fontSize: 12, opacity: 0.7, marginTop: 10 }}>{p.caption}</p>}
        </div>
      );

    case 'Gallery':
      return (
        <div id="work" style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
          <div className="cc-gallery" style={{ display: 'grid', gridTemplateColumns: `repeat(${Number(p.columns) || 3}, minmax(0, 1fr))`, gap: 12 }}>
            {(p.images as ImageItem[] || []).map((image, i) => (
              <img key={i} src={image.src} alt={image.alt || ''} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: radius }} />
            ))}
          </div>
        </div>
      );

    case 'Features':
      return (
        <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 32 }}>
            {(p.items as FeatureItem[] || []).map((item, i) => (
              <div key={i}>
                <div style={{ width: 28, height: 2, background: theme.primary, marginBottom: 16 }} />
                <h3 style={{ fontSize: 18, fontWeight: 500, margin: '0 0 8px' }}>{item.title}</h3>
                <p style={{ fontSize: 14, lineHeight: 1.6, opacity: 0.75, margin: 0 }}>{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      );

    case 'Pricing':
      return (
        <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
            {(p.plans as PlanItem[] || []).map((plan, i) => (
              <div key={i} style={{ border: `1px solid ${theme.muted}33`, borderRadius: radius, padding: 24, background: theme.surface }}>
                <div style={{ fontSize: 14, fontWeight: 500 }}>{plan.name}</div>
                <div style={{ fontSize: 34, fontWeight: 500, letterSpacing: '-0.03em', margin: '12px 0 20px' }}>{plan.price}</div>
                <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 24px', fontSize: 14, lineHeight: 1.9 }}>
                  {String(plan.features).split('\n').filter(Boolean).map((feature, k) => <li key={k}>{feature}</li>)}
                </ul>
                <SmartLink item={{ label: plan.cta, url: plan.url }} onNavigate={onNavigate} style={{ display: 'inline-flex', alignItems: 'center', height: 38, padding: '0 16px', borderRadius: radius, background: theme.primary, color: '#fff', fontSize: 13, textDecoration: 'none' }} />
              </div>
            ))}
          </div>
        </div>
      );

    case 'Testimonial':
      return (
        <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
          <blockquote style={{ margin: 0, fontSize: 22, lineHeight: 1.4, letterSpacing: '-0.02em', maxWidth: '44ch' }}>
            “{p.quote}”
          </blockquote>
          <p style={{ fontSize: 13, opacity: 0.7, marginTop: 20 }}>{p.author}{p.role ? ` · ${p.role}` : ''}</p>
        </div>
      );

    case 'FAQ':
      return (
        <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
          {(p.items as FaqItem[] || []).map((item, i) => (
            <details key={i} style={{ borderBottom: `1px solid ${theme.muted}33`, padding: '16px 0' }}>
              <summary style={{ cursor: 'pointer', fontSize: 15, fontWeight: 500 }}>{item.question}</summary>
              <p style={{ fontSize: 14, lineHeight: 1.6, opacity: 0.75, margin: '12px 0 0' }}>{item.answer}</p>
            </details>
          ))}
        </div>
      );

    case 'Form':
      return (
        <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
          <h2 style={{ fontSize: 28, fontWeight: 500, margin: '0 0 24px' }}>{p.title}</h2>
          <form
            onSubmit={(event) => { event.preventDefault(); setSent(true); }}
            style={{ display: 'grid', gap: 12, maxWidth: 480 }}
          >
            <input required placeholder="Name" aria-label="Name" style={{ height: 40, padding: '0 12px', borderRadius: radius, border: `1px solid ${theme.muted}55`, background: 'transparent', color: 'inherit' }} />
            <input required type="email" placeholder="Email" aria-label="Email" style={{ height: 40, padding: '0 12px', borderRadius: radius, border: `1px solid ${theme.muted}55`, background: 'transparent', color: 'inherit' }} />
            <textarea required placeholder="Message" aria-label="Message" rows={4} style={{ padding: 12, borderRadius: radius, border: `1px solid ${theme.muted}55`, background: 'transparent', color: 'inherit', fontFamily: 'inherit' }} />
            <button type="submit" style={{ height: 40, borderRadius: radius, border: 0, background: theme.primary, color: '#fff', fontSize: 14, cursor: 'pointer' }}>{p.buttonLabel}</button>
            {sent && <p role="status" style={{ fontSize: 13 }}>Message ready. Connect a form endpoint in the block settings to receive it.</p>}
          </form>
        </div>
      );

    case 'Divider':
      return <div style={wrap}><div style={{ maxWidth: theme.maxWidth, margin: '0 auto', height: 1, background: `${theme.muted}33` }} /></div>;

    case 'Spacer':
      return <div style={{ ...wrap, height: Number(p.height) || 48 }} />;

    case 'Video': {
      const embed = videoEmbed(String(p.url || ''));
      return (
        <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
          {embed ? (
            <iframe src={embed} title="Embedded video" allowFullScreen style={{ width: '100%', aspectRatio: '16 / 9', border: 0, borderRadius: radius }} />
          ) : (
            <div style={{ aspectRatio: '16 / 9', display: 'grid', placeItems: 'center', border: `1px dashed ${theme.muted}66`, borderRadius: radius, fontSize: 14, opacity: 0.7 }}>
              Paste a YouTube or Vimeo URL in the block settings.
            </div>
          )}
        </div>
      );
    }

    case 'Embed':
      return <div style={wrap} dangerouslySetInnerHTML={{ __html: String(p.html || '') }} />;

    case 'Footer':
      return (
        <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto', display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', borderTop: `1px solid ${theme.muted}33` }}>
          <span style={{ fontSize: 13, opacity: 0.7 }}>{p.text}</span>
          <span style={{ display: 'flex', gap: 16 }}>
            {(p.links as LinkItem[] || []).map((item, i) => (
              <SmartLink key={i} item={item} onNavigate={onNavigate} className={linkClass} style={{ fontSize: 13 }} />
            ))}
          </span>
        </div>
      );

    default:
      return null;
  }
}
