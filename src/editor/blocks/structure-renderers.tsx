"use client";

import { useEffect, useState } from 'react';
import type {
  ColumnsProps,
  ContainerProps,
  DividerProps,
  FooterProps,
  GridProps,
  HeroProps,
  NavbarProps,
  PopupProps,
  SpacerProps,
} from '@/lib/editor-types';
import { sanitizeImageUrl, sanitizeLinkUrl, sanitizeSvg } from '@/lib/sanitize';
import type { TypedBlockRenderProps } from '@/editor/rendering/render-contract';
import { ContainerChildren, EditableText, LINK_CLASS, SmartLink } from './shared';

export function NavbarRenderer({ block, props: p, resolved, ctx }: TypedBlockRenderProps<NavbarProps>) {
  const { theme, editable, cartCount, onNavigate, onOpenCart, onUpdateBlock } = ctx;
  const editProp = (key: string) => (next: string) =>
    onUpdateBlock?.(block.id, { props: { ...block.props, [key]: next } });

  return (
    <div
      style={{
        maxWidth: theme.maxWidth,
        margin: '0 auto',
        ...resolved.wrap,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {theme.logoSvg && <span dangerouslySetInnerHTML={{ __html: sanitizeSvg(theme.logoSvg) }} />}
        <EditableText
          tag="strong"
          value={p.brand || ''}
          editable={editable}
          onCommit={editProp('brand')}
          style={{ fontSize: 16, letterSpacing: '-0.02em' }}
        />
      </div>
      <nav style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center' }}>
        {(p.links || []).map((item, i) => (
          <SmartLink
            key={i}
            item={item}
            onNavigate={onNavigate}
            className={LINK_CLASS}
            style={{ fontSize: 14, textDecoration: 'none' }}
          />
        ))}
        {p.showCart && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenCart?.();
            }}
            style={{
              height: 32,
              padding: '0 12px',
              borderRadius: resolved.btnRadius,
              border: `1px solid ${theme.muted}44`,
              background: 'transparent',
              color: 'inherit',
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            Cart ({cartCount})
          </button>
        )}
      </nav>
    </div>
  );
}

export function HeroRenderer({ block, props: p, resolved, ctx }: TypedBlockRenderProps<HeroProps>) {
  const { theme, device, editable, onNavigate, onTrackEvent, onUpdateBlock } = ctx;
  const editProp = (key: string) => (next: string) =>
    onUpdateBlock?.(block.id, { props: { ...block.props, [key]: next } });
  const heroImg = sanitizeImageUrl(p.image);

  return (
    <div
      className="cc-hero"
      style={{
        maxWidth: theme.maxWidth,
        margin: '0 auto',
        ...resolved.wrap,
        display: 'grid',
        gap: 40,
        gridTemplateColumns: p.image && device !== 'mobile' ? '1.1fr 0.9fr' : '1fr',
        alignItems: 'center',
      }}
    >
      <div>
        <EditableText
          tag={editable ? 'h2' : 'h1'}
          value={p.title || ''}
          editable={editable}
          onCommit={editProp('title')}
          style={{
            fontSize: device === 'mobile' ? 30 : 'clamp(30px, 4.6vw, 52px)',
            lineHeight: 1.06,
            letterSpacing: '-0.03em',
            fontWeight: 600,
            margin: 0,
            fontFamily: theme.headingFont || theme.font,
          }}
        />
        <EditableText
          tag="p"
          value={p.subtitle || ''}
          editable={editable}
          onCommit={editProp('subtitle')}
          style={{ fontSize: 17, lineHeight: 1.55, opacity: 0.78, maxWidth: '48ch', margin: '20px 0 28px' }}
        />
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {p.buttonLabel && (
            <a
              href={sanitizeLinkUrl(p.buttonUrl || '#')}
              onClick={(event) => {
                const safeBtnUrl = sanitizeLinkUrl(p.buttonUrl || '#');
                onTrackEvent?.('click', p.buttonLabel);
                if (onNavigate && safeBtnUrl !== '#' && !safeBtnUrl.startsWith('http')) {
                  event.preventDefault();
                  onNavigate(safeBtnUrl);
                } else if (!onNavigate || safeBtnUrl === '#') event.preventDefault();
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                height: 42,
                padding: '0 20px',
                borderRadius: resolved.btnRadius,
                background: theme.primary,
                color: '#fff',
                fontSize: 14,
                textDecoration: 'none',
              }}
            >
              {p.buttonLabel}
            </a>
          )}
          {p.secondaryLabel && (
            <a
              href={sanitizeLinkUrl(p.secondaryUrl || '#')}
              onClick={(event) => {
                const safeSecUrl = sanitizeLinkUrl(p.secondaryUrl || '#');
                if (onNavigate && safeSecUrl !== '#' && !safeSecUrl.startsWith('http')) {
                  event.preventDefault();
                  onNavigate(safeSecUrl);
                } else if (!onNavigate || safeSecUrl === '#') event.preventDefault();
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                height: 42,
                padding: '0 20px',
                borderRadius: resolved.btnRadius,
                border: `1px solid ${theme.muted}44`,
                color: 'inherit',
                fontSize: 14,
                textDecoration: 'none',
              }}
            >
              {p.secondaryLabel}
            </a>
          )}
        </div>
      </div>
      {heroImg && (
        <img
          src={heroImg}
          alt={p.title || ''}
          style={{ width: '100%', borderRadius: resolved.radius, display: 'block' }}
        />
      )}
    </div>
  );
}

export function ContainerRenderer({ block, props: p, resolved, ctx }: TypedBlockRenderProps<ContainerProps>) {
  const { theme, device, editable, onDropInContainer } = ctx;
  return (
    <div
      data-cc-container-id={block.id}
      style={resolved.wrap}
      onDragOver={(e) => {
        if (editable) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onDrop={(e) => {
        if (editable && onDropInContainer) {
          e.preventDefault();
          e.stopPropagation();
          onDropInContainer(block.id, e);
        }
      }}
    >
      <div
        style={{
          maxWidth: p.maxWidth || theme.maxWidth,
          margin: '0 auto',
          display: 'flex',
          flexDirection: device === 'mobile' ? 'column' : p.direction || 'column',
          gap: p.gap || '16px',
          alignItems: p.align || 'stretch',
          justifyContent: p.justify || 'flex-start',
        }}
      >
        <ContainerChildren childrenIds={block.children || []} ctx={ctx} />
      </div>
    </div>
  );
}

export function GridRenderer({ block, props: p, resolved, ctx }: TypedBlockRenderProps<GridProps>) {
  const { theme, device, editable, onDropInContainer } = ctx;
  return (
    <div
      data-cc-container-id={block.id}
      style={resolved.wrap}
      onDragOver={(e) => {
        if (editable) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onDrop={(e) => {
        if (editable && onDropInContainer) {
          e.preventDefault();
          e.stopPropagation();
          onDropInContainer(block.id, e);
        }
      }}
    >
      <div
        style={{
          maxWidth: theme.maxWidth,
          margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: device === 'mobile' ? '1fr' : `repeat(${Number(p.columns) || 3}, minmax(0, 1fr))`,
          gap: p.gap || '20px',
        }}
      >
        <ContainerChildren childrenIds={block.children || []} ctx={ctx} />
      </div>
    </div>
  );
}

export function ColumnsRenderer({ block, props: p, resolved, ctx }: TypedBlockRenderProps<ColumnsProps>) {
  const { theme, device, editable, onDropInContainer } = ctx;
  const cols = p.ratio === '2:1' ? '2fr 1fr' : p.ratio === '1:2' ? '1fr 2fr' : '1fr 1fr';
  return (
    <div
      data-cc-container-id={block.id}
      style={resolved.wrap}
      onDragOver={(e) => {
        if (editable) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onDrop={(e) => {
        if (editable && onDropInContainer) {
          e.preventDefault();
          e.stopPropagation();
          onDropInContainer(block.id, e);
        }
      }}
    >
      <div
        style={{
          maxWidth: theme.maxWidth,
          margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: device === 'mobile' && p.stackOnMobile !== false ? '1fr' : cols,
          gap: p.gap || '24px',
        }}
      >
        <ContainerChildren childrenIds={block.children || []} ctx={ctx} />
      </div>
    </div>
  );
}

export function FooterRenderer({ block, props: p, resolved, ctx }: TypedBlockRenderProps<FooterProps>) {
  const { theme, editable, onNavigate, onUpdateBlock } = ctx;
  const editProp = (key: string) => (next: string) =>
    onUpdateBlock?.(block.id, { props: { ...block.props, [key]: next } });

  return (
    <div
      style={{
        maxWidth: theme.maxWidth,
        margin: '0 auto',
        ...resolved.wrap,
        display: 'flex',
        justifyContent: 'space-between',
        gap: 16,
        flexWrap: 'wrap',
        borderTop: `1px solid ${theme.muted}33`,
        paddingTop: 24,
      }}
    >
      <EditableText
        tag="span"
        value={p.text || ''}
        editable={editable}
        onCommit={editProp('text')}
        style={{ fontSize: 13, opacity: 0.7 }}
      />
      <span style={{ display: 'flex', gap: 16 }}>
        {(p.links || []).map((item, i) => (
          <SmartLink key={i} item={item} onNavigate={onNavigate} className={LINK_CLASS} style={{ fontSize: 13 }} />
        ))}
      </span>
    </div>
  );
}

export function DividerRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<DividerProps>) {
  return (
    <div
      style={{
        maxWidth: ctx.theme.maxWidth,
        margin: '0 auto',
        ...resolved.wrap,
        paddingTop: Number(p.spacing) || 16,
        paddingBottom: Number(p.spacing) || 16,
      }}
    >
      <div style={{ height: 1, background: `${ctx.theme.muted}33` }} />
    </div>
  );
}

export function SpacerRenderer({ props: p, resolved }: TypedBlockRenderProps<SpacerProps>) {
  return <div style={{ ...resolved.wrap, height: resolved.wrap.height ?? (Number(p.height) || 48) }} />;
}

export function PopupRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<PopupProps>) {
  const { theme, mode, onNavigate } = ctx;
  const [popupOpen, setPopupOpen] = useState(false);

  useEffect(() => {
    if (mode === 'editor') return;
    if (p.autoTrigger === 'delay') {
      const t = window.setTimeout(() => setPopupOpen(true), (Number(p.delaySeconds) || 5) * 1000);
      return () => window.clearTimeout(t);
    }
  }, [mode, p.autoTrigger, p.delaySeconds]);

  return (
    <div style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.wrap }}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setPopupOpen(true);
        }}
        style={{
          height: 40,
          padding: '0 18px',
          borderRadius: resolved.btnRadius,
          border: 0,
          background: theme.primary,
          color: '#fff',
          cursor: 'pointer',
          fontSize: 14,
        }}
      >
        {p.triggerLabel || 'Open Popup'}
      </button>
      {popupOpen && (
        <div
          onClick={() => setPopupOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 60,
            background: 'rgba(0,0,0,0.45)',
            display: 'grid',
            placeItems: 'center',
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: 420,
              width: '100%',
              background: theme.surface,
              color: theme.text,
              borderRadius: resolved.radius,
              padding: 24,
              border: `1px solid ${theme.muted}33`,
            }}
          >
            <h4 style={{ margin: '0 0 8px', fontSize: 20 }}>{p.title}</h4>
            <p style={{ margin: '0 0 18px', fontSize: 14, opacity: 0.8 }}>{p.body}</p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={() => {
                  setPopupOpen(false);
                  onNavigate?.(p.ctaUrl || '#');
                }}
                style={{
                  height: 36,
                  padding: '0 16px',
                  borderRadius: resolved.btnRadius,
                  border: 0,
                  background: theme.primary,
                  color: '#fff',
                  cursor: 'pointer',
                }}
              >
                {p.ctaLabel}
              </button>
              <button
                type="button"
                onClick={() => setPopupOpen(false)}
                style={{
                  height: 36,
                  padding: '0 14px',
                  borderRadius: resolved.btnRadius,
                  border: `1px solid ${theme.muted}44`,
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
