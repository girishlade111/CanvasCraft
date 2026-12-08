"use client";

import { useRef, useState } from 'react';
import { Download, Maximize2, X } from 'lucide-react';
import type {
  BeforeAfterProps,
  FigureProps,
  FileDownloadProps,
  ImageCardProps,
  ImageLightboxProps,
  LogoGridProps,
  MasonryGalleryProps,
} from '@/lib/editor-types';
import type { TypedBlockRenderProps } from '@/editor/rendering/render-contract';
import { EditableText } from '@/editor/blocks/shared';
import { sanitizeImageUrl, sanitizeLinkUrl } from '@/lib/sanitize';

export function FigureRenderer({ props, resolved, ctx }: TypedBlockRenderProps<FigureProps>) {
  const safeSrc = sanitizeImageUrl(props.src);
  const ratio = props.aspectRatio && props.aspectRatio !== 'auto' ? props.aspectRatio : undefined;
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <figure style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto' }}>
        {safeSrc ? (
          <img
            src={safeSrc}
            alt={props.alt || ''}
            style={{ width: '100%', aspectRatio: ratio, objectFit: ratio ? 'cover' : undefined, borderRadius: resolved.radius, display: 'block' }}
          />
        ) : (
          <div style={{ padding: 32, textAlign: 'center', border: `1px dashed ${ctx.theme.muted}44`, borderRadius: resolved.radius, fontSize: 13, opacity: 0.7 }}>
            No figure image set
          </div>
        )}
        {props.caption && <figcaption style={{ marginTop: 8, fontSize: 13, opacity: 0.75 }}>{props.caption}</figcaption>}
      </figure>
    </div>
  );
}

export function ImageCardRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<ImageCardProps>) {
  const safeSrc = sanitizeImageUrl(props.src);
  const safeUrl = sanitizeLinkUrl(props.ctaUrl || '#');
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', borderRadius: resolved.radius, border: `1px solid ${ctx.theme.muted}33`, background: ctx.theme.surface, overflow: 'hidden' }}>
        {safeSrc && (
          <img src={safeSrc} alt={props.alt || props.title || ''} style={{ width: '100%', height: 220, objectFit: 'cover', display: 'block' }} />
        )}
        <div style={{ padding: 20 }}>
          <h3 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 600 }}>
            <EditableText
              value={props.title || ''}
              editable={ctx.editable}
              onCommit={(next) => ctx.onUpdateBlock?.(block.id, { props: { ...block.props, title: next } })}
            />
          </h3>
          {props.description && (
            <p style={{ margin: '0 0 14px', fontSize: 14, lineHeight: 1.55, opacity: 0.8 }}>
              <EditableText
                value={props.description}
                editable={ctx.editable}
                onCommit={(next) => ctx.onUpdateBlock?.(block.id, { props: { ...block.props, description: next } })}
              />
            </p>
          )}
          {props.ctaLabel && (
            <a
              href={safeUrl}
              onClick={(e) => {
                if (!(ctx.mode !== 'editor') || safeUrl === '#') e.preventDefault();
                else if (ctx.onNavigate && !safeUrl.startsWith('http')) {
                  e.preventDefault();
                  ctx.onNavigate(safeUrl);
                }
              }}
              style={{ fontSize: 13.5, fontWeight: 600, color: ctx.theme.primary, textDecoration: 'none' }}
            >
              {props.ctaLabel} -&gt;
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

export function BeforeAfterRenderer({ props, resolved, ctx }: TypedBlockRenderProps<BeforeAfterProps>) {
  const [pos, setPos] = useState(Math.max(5, Math.min(95, Number(props.initialPosition) || 50)));
  const containerRef = useRef<HTMLDivElement>(null);
  const beforeSrc = sanitizeImageUrl(props.beforeSrc);
  const afterSrc = sanitizeImageUrl(props.afterSrc);

  const updateFromClientX = (clientX: number) => {
    if (!(ctx.mode !== 'editor') || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.max(5, Math.min(95, Math.round(((clientX - rect.left) / rect.width) * 100)));
    setPos(pct);
  };

  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto' }}>
        <div
          ref={containerRef}
          className="cc-before-after"
          onPointerMove={(e) => { if (e.buttons === 1) updateFromClientX(e.clientX); }}
          onClick={(e) => updateFromClientX(e.clientX)}
          style={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', overflow: 'hidden', borderRadius: resolved.radius, userSelect: 'none', background: '#111827' }}
        >
          {afterSrc && <img src={afterSrc} alt={props.afterAlt || 'After'} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
          {beforeSrc && (
            <div style={{ position: 'absolute', inset: 0, clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
              <img src={beforeSrc} alt={props.beforeAlt || 'Before'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          )}
          <div aria-hidden style={{ position: 'absolute', top: 0, bottom: 0, left: `${pos}%`, width: 2, background: '#ffffff', boxShadow: '0 0 8px rgba(0,0,0,0.4)' }} />
          {props.beforeLabel && <span style={{ position: 'absolute', top: 12, left: 12, padding: '3px 8px', borderRadius: 4, background: 'rgba(0,0,0,0.65)', color: '#fff', fontSize: 11 }}>{props.beforeLabel}</span>}
          {props.afterLabel && <span style={{ position: 'absolute', top: 12, right: 12, padding: '3px 8px', borderRadius: 4, background: 'rgba(0,0,0,0.65)', color: '#fff', fontSize: 11 }}>{props.afterLabel}</span>}
        </div>
        <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
          <label style={{ fontSize: 12, opacity: 0.75 }} htmlFor={`ba-${ctx.mode}`}>Comparison ({pos}%)</label>
          <input
            id={`ba-${ctx.mode}`}
            type="range"
            min={5}
            max={95}
            value={pos}
            aria-label="Before and after comparison position"
            onChange={(e) => { if ((ctx.mode !== 'editor')) setPos(Number(e.target.value)); }}
            style={{ flex: 1, accentColor: ctx.theme.primary }}
          />
        </div>
      </div>
    </div>
  );
}

export function ImageLightboxRenderer({ props, resolved, ctx }: TypedBlockRenderProps<ImageLightboxProps>) {
  const [open, setOpen] = useState(false);
  const safeSrc = sanitizeImageUrl(props.src);
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto' }}>
        <button
          type="button"
          onClick={() => { if ((ctx.mode !== 'editor') && safeSrc) setOpen(true); }}
          style={{ position: 'relative', display: 'block', width: '100%', padding: 0, border: 0, background: 'transparent', cursor: 'pointer', textAlign: 'left' }}
        >
          {safeSrc && <img src={safeSrc} alt={props.alt || ''} style={{ width: '100%', borderRadius: resolved.radius, display: 'block' }} />}
          <span style={{ position: 'absolute', bottom: 12, right: 12, display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 6, background: 'rgba(0,0,0,0.72)', color: '#fff', fontSize: 11.5 }}>
            <Maximize2 size={12} /> {props.zoomLabel || 'Expand'}
          </span>
        </button>
        {props.caption && <p style={{ marginTop: 8, fontSize: 13, opacity: 0.75 }}>{props.caption}</p>}
        {open && safeSrc && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={props.alt || 'Expanded image'}
            onClick={() => setOpen(false)}
            onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
            style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
          >
            <div onClick={(e) => e.stopPropagation()} style={{ position: 'relative', maxWidth: 960, width: '100%' }}>
              <button
                type="button"
                aria-label="Close lightbox"
                onClick={() => setOpen(false)}
                style={{ position: 'absolute', top: -38, right: 0, background: 'transparent', border: 0, color: '#fff', cursor: 'pointer' }}
              >
                <X size={22} />
              </button>
              <img src={safeSrc} alt={props.alt || ''} style={{ width: '100%', maxHeight: '80vh', objectFit: 'contain', borderRadius: 8 }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function MasonryGalleryRenderer({ props, resolved, ctx }: TypedBlockRenderProps<MasonryGalleryProps>) {
  const images = Array.isArray(props.images) ? props.images : [];
  const cols = ctx.device === 'mobile' ? 1 : Math.max(1, Math.min(6, Number(props.columns) || 3));
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', columnCount: cols, columnGap: props.gap || '14px' }}>
        {images.map((img, i) => {
          const safe = sanitizeImageUrl(img.src);
          if (!safe) return null;
          return (
            <div key={i} style={{ breakInside: 'avoid', marginBottom: props.gap || '14px' }}>
              <img src={safe} alt={img.alt || ''} style={{ width: '100%', borderRadius: resolved.radius, display: 'block' }} />
              {img.caption && <div style={{ fontSize: 12, opacity: 0.72, marginTop: 4 }}>{img.caption}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LogoGridRenderer({ props, resolved, ctx }: TypedBlockRenderProps<LogoGridProps>) {
  const logos = Array.isArray(props.logos) ? props.logos : [];
  const cols = ctx.device === 'mobile' ? 2 : Math.max(2, Math.min(6, Number(props.columns) || 4));
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto' }}>
        {props.title && <p style={{ margin: '0 0 16px', textAlign: 'center', fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', opacity: 0.65 }}>{props.title}</p>}
        <div className="cc-grid-cols" style={{ display: 'grid', gap: 14, gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {logos.map((logo, idx) => {
            const safeSrc = sanitizeImageUrl(logo.src);
            return (
              <div key={idx} style={{ padding: '14px 16px', borderRadius: resolved.radius, border: `1px solid ${ctx.theme.muted}33`, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 58, fontWeight: 600, fontSize: 14, opacity: 0.82 }}>
                {safeSrc ? <img src={safeSrc} alt={logo.name} style={{ maxHeight: 32, maxWidth: '100%', objectFit: 'contain' }} /> : logo.name}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function FileDownloadRenderer({ props, resolved, ctx }: TypedBlockRenderProps<FileDownloadProps>) {
  const safeHref = sanitizeLinkUrl(props.url || '#');
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', padding: 18, borderRadius: resolved.radius, border: `1px solid ${ctx.theme.muted}44`, background: ctx.theme.surface, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontWeight: 600, fontSize: 15 }}>{props.title}</div>
          {props.description && <p style={{ margin: '4px 0 6px', fontSize: 13, opacity: 0.78 }}>{props.description}</p>}
          <div style={{ fontSize: 12, opacity: 0.65, fontFamily: 'monospace' }}>
            {props.fileName} {props.fileType ? `(${props.fileType})` : ''} {props.fileSize ? `- ${props.fileSize}` : ''}
          </div>
        </div>
        <a
          href={safeHref}
          download={props.fileName || undefined}
          onClick={(e) => { if (!(ctx.mode !== 'editor') || safeHref === '#') e.preventDefault(); }}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 16px', borderRadius: resolved.btnRadius, background: ctx.theme.primary, color: '#ffffff', fontSize: 13, fontWeight: 500, textDecoration: 'none' }}
        >
          <Download size={14} /> Download
        </a>
      </div>
    </div>
  );
}
