"use client";

import { useEffect, useRef, useState } from 'react';
import type {
  BlockType,
  CommentItem,
  EditorComponent,
  FaqItem,
  FeatureItem,
  ImageItem,
  LinkItem,
  PlanItem,
  PreviewDevice,
  ProductItem,
  SiteMember,
  SiteProject,
  SiteTheme,
} from '@/lib/editor-types';
import { uid } from '@/lib/editor-data';
import { storage } from '@/lib/storage/idb';
import { runWorkflowsForTrigger } from '@/lib/workflow-engine';
import { applyLanguageToBlock } from '@/lib/translator';
import {
  safeVideoEmbedUrl,
  sanitizeAudioUrl,
  sanitizeCssValue,
  sanitizeHtml,
  sanitizeImageUrl,
  sanitizeLinkUrl,
  sanitizeSvg,
} from '@/lib/sanitize';
import { hashPassword, needsRehash, verifyPassword } from '@/lib/member-auth';
import { shouldPersistBusinessRecord } from '@/lib/preview-policy';

function SmartLink({
  item,
  onNavigate,
  className,
  style,
}: {
  item: LinkItem;
  onNavigate?: (url: string) => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const safeHref = sanitizeLinkUrl(item.url || '#');
  return (
    <a
      href={safeHref}
      rel={safeHref.startsWith('http://') || safeHref.startsWith('https://') ? 'noopener noreferrer' : undefined}
      className={className}
      style={style}
      onClick={(event) => {
        if (onNavigate && safeHref !== '#' && !safeHref.startsWith('http') && !safeHref.startsWith('mailto:') && !safeHref.startsWith('tel:')) {
          event.preventDefault();
          onNavigate(safeHref);
        } else if (!onNavigate || safeHref === '#') {
          event.preventDefault();
        }
      }}
    >
      {item.label}
    </a>
  );
}

function EditableText({
  value,
  editable,
  onCommit,
  tag = 'span',
  style,
  className,
}: {
  value: string;
  editable: boolean;
  onCommit?: (next: string) => void;
  tag?: 'h1' | 'h2' | 'h3' | 'p' | 'span' | 'strong' | 'blockquote';
  style?: React.CSSProperties;
  className?: string;
}) {
  const Tag = tag;
  if (!editable || !onCommit) {
    return (
      <Tag className={className} style={style}>
        {value}
      </Tag>
    );
  }
  return (
    <Tag
      contentEditable
      suppressContentEditableWarning
      className={`${className || ''} outline-none focus:ring-1 focus:ring-brand/50 rounded-sm`}
      style={style}
      onClick={(e) => e.stopPropagation()}
      onBlur={(e) => {
        const next = e.currentTarget.textContent ?? '';
        if (next !== value) onCommit(next);
      }}
    >
      {value}
    </Tag>
  );
}

export interface BlockRendererProps {
  block: EditorComponent;
  theme: SiteTheme;
  project?: SiteProject;
  device?: PreviewDevice;
  lang?: string;
  mode?: 'editor' | 'site';
  /** Preview mode: run interactions but never persist or trigger workflows. */
  sandbox?: boolean;
  selectedId?: string | null;
  onSelectBlock?: (id: string) => void;
  onUpdateBlock?: (id: string, patch: Partial<EditorComponent>) => void;
  onDropInContainer?: (parentId: string, event: React.DragEvent) => void;
  onNavigate?: (url: string) => void;
  onAddToCart?: (product: ProductItem, variantName?: string) => void;
  onOpenCart?: () => void;
  cartCount?: number;
  onTrackEvent?: (type: 'click' | 'conversion', label: string) => void;
  memberSession?: SiteMember | null;
  onMemberAuth?: (member: SiteMember | null) => void;
}

export default function BlockRenderer({
  block: rawBlock,
  theme,
  project,
  device = 'desktop',
  lang = 'en',
  mode = 'site',
  sandbox = false,
  selectedId,
  onSelectBlock,
  onUpdateBlock,
  onDropInContainer,
  onNavigate,
  onAddToCart,
  onOpenCart,
  cartCount = 0,
  onTrackEvent,
  memberSession,
  onMemberAuth,
}: BlockRendererProps) {
  const block = project ? applyLanguageToBlock(rawBlock, project, lang) : rawBlock;
  const p = block.props;
  const baseStyles = block.styles || {};
  const deviceOverride =
    device === 'tablet'
      ? block.responsive?.tablet || {}
      : device === 'mobile'
      ? { ...(block.responsive?.tablet || {}), ...(block.responsive?.mobile || {}) }
      : {};
  const s = { ...baseStyles, ...deviceOverride };

  const [sent, setSent] = useState(false);
  const [formStep, setFormStep] = useState(1);
  const [formValues, setFormValues] = useState<Record<string, any>>({});
  const [activeTab, setActiveTab] = useState(0);
  const [slideIdx, setSlideIdx] = useState(0);
  const [countdownText, setCountdownText] = useState('00d : 00h : 00m : 00s');
  const [popupOpen, setPopupOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [blogSearch, setBlogSearch] = useState('');
  const [blogCat, setBlogCat] = useState('All');
  const [openPostId, setOpenPostId] = useState<string | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentAuthor, setCommentAuthor] = useState('');
  const [commentEmail, setCommentEmail] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [shopCat, setShopCat] = useState('All');
  const [bookingServiceId, setBookingServiceId] = useState(project?.bookingServices[0]?.id || '');
  const [bookingDate, setBookingDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [bookingSlot, setBookingSlot] = useState('10:00 AM');
  const [bookingDone, setBookingDone] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authMsg, setAuthMsg] = useState('');
  const [isVisible, setIsVisible] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);

  const editable = mode === 'editor';
  const canPersist = shouldPersistBusinessRecord({ mode, sandbox });
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Scroll-reveal observer
  useEffect(() => {
    const animType = block.animation?.type;
    if (mode === 'editor' || animType !== 'reveal-scroll' || !rootRef.current) {
      setIsVisible(true);
      return;
    }
    setIsVisible(false);
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setIsVisible(true);
        });
      },
      { threshold: 0.1 }
    );
    io.observe(rootRef.current);
    return () => io.disconnect();
  }, [block.animation?.type, mode]);

  // Countdown tick
  useEffect(() => {
    if (block.type !== 'Countdown') return;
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
  }, [block.type, p.expiredText, p.targetDate]);

  // Popup timed trigger in site mode
  useEffect(() => {
    if (block.type !== 'Popup' || mode !== 'site') return;
    if (p.autoTrigger === 'delay') {
      const t = window.setTimeout(() => setPopupOpen(true), (Number(p.delaySeconds) || 5) * 1000);
      return () => window.clearTimeout(t);
    }
  }, [block.type, mode, p.autoTrigger, p.delaySeconds]);

  // Load comments when viewing a post
  useEffect(() => {
    if (!openPostId || !project) return;
    storage.listComments(project.id).then((list) => {
      setComments(list.filter((c) => c.itemId === openPostId && (mode === 'editor' || c.status === 'approved')));
    });
  }, [openPostId, project, mode]);

  const shadowValue =
    theme.shadowDepth === 'crisp'
      ? '0 4px 12px rgba(0,0,0,0.08)'
      : theme.shadowDepth === 'soft'
      ? '0 10px 30px rgba(0,0,0,0.07)'
      : undefined;

  const btnRadius = theme.buttonStyle === 'pill' ? 999 : Number(s.borderRadius) || theme.radius;
  const radius = Number(s.borderRadius) || theme.radius;

  const animType = block.animation?.type || 'none';
  const hoverType = block.animation?.hover || 'none';
  const animCss: React.CSSProperties =
    mode === 'site' && animType !== 'none'
      ? {
          transition: `opacity ${block.animation?.durationMs || 450}ms ease, transform ${block.animation?.durationMs || 450}ms ease`,
          transitionDelay: `${block.animation?.delayMs || 0}ms`,
          opacity: animType === 'reveal-scroll' && !isVisible ? 0 : 1,
          transform: animType === 'reveal-scroll' && !isVisible ? 'translateY(18px)' : 'none',
        }
      : {};

  const hoverClass =
    hoverType === 'lift'
      ? 'transition-transform duration-200 hover:-translate-y-1'
      : hoverType === 'scale'
      ? 'transition-transform duration-200 hover:scale-[1.015]'
      : hoverType === 'glow'
      ? 'transition-shadow duration-200 hover:shadow-lg'
      : hoverType === 'border-accent'
      ? 'transition-colors duration-200 hover:ring-1 hover:ring-brand'
      : '';

  const wrap: React.CSSProperties = {
    padding: sanitizeCssValue(s.padding, '') || undefined,
    margin: sanitizeCssValue(s.margin, '') || undefined,
    background: sanitizeCssValue(s.background, '') || undefined,
    color: sanitizeCssValue(s.color, '') || theme.text,
    textAlign: s.textAlign as React.CSSProperties['textAlign'],
    fontSize: sanitizeCssValue(s.fontSize, '') || undefined,
    border: sanitizeCssValue(s.border, '') || undefined,
    borderRadius: sanitizeCssValue(s.borderRadius, '') || undefined,
    boxShadow: sanitizeCssValue(s.boxShadow, '') || shadowValue,
    fontFamily: theme.font,
    ...animCss,
  };

  const linkClass = 'underline-offset-4 hover:opacity-70';
  const editProp = (key: string) => (next: string) => onUpdateBlock?.(block.id, { props: { [key]: next } });

  const renderNestedChildren = () => (
    <>
      {(block.children || []).map((child) => (
        <div
          key={child.id}
          onClick={(e) => {
            if (editable && onSelectBlock) {
              e.stopPropagation();
              onSelectBlock(child.id);
            }
          }}
          className={
            editable
              ? `relative rounded-md ${selectedId === child.id ? 'ring-2 ring-brand' : 'hover:ring-1 hover:ring-control'}`
              : ''
          }
        >
          <BlockRenderer
            block={child}
            theme={theme}
            project={project}
            device={device}
            lang={lang}
            mode={mode}
            sandbox={sandbox}
            selectedId={selectedId}
            onSelectBlock={onSelectBlock}
            onUpdateBlock={onUpdateBlock}
            onDropInContainer={onDropInContainer}
            onNavigate={onNavigate}
            onAddToCart={onAddToCart}
            onOpenCart={onOpenCart}
            cartCount={cartCount}
            onTrackEvent={onTrackEvent}
            memberSession={memberSession}
            onMemberAuth={onMemberAuth}
          />
        </div>
      ))}
      {editable && (!block.children || block.children.length === 0) && (
        <div className="col-span-full flex min-h-[72px] items-center justify-center rounded-lg border border-dashed border-control px-4 py-3 text-center text-[12px] text-subtle">
          Drop blocks here inside {block.type}
        </div>
      )}
    </>
  );

  const content = () => {
    switch (block.type) {
      case 'Navbar':
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {theme.logoSvg && <span dangerouslySetInnerHTML={{ __html: sanitizeSvg(theme.logoSvg) }} />}
              <EditableText tag="strong" value={p.brand || ''} editable={editable} onCommit={editProp('brand')} style={{ fontSize: 16, letterSpacing: '-0.02em' }} />
            </div>
            <nav style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center' }}>
              {(p.links as LinkItem[] || []).map((item, i) => (
                <SmartLink key={i} item={item} onNavigate={onNavigate} className={linkClass} style={{ fontSize: 14, textDecoration: 'none' }} />
              ))}
              {p.showCart && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenCart?.();
                  }}
                  style={{ height: 32, padding: '0 12px', borderRadius: btnRadius, border: `1px solid ${theme.muted}44`, background: 'transparent', color: 'inherit', fontSize: 13, cursor: 'pointer' }}
                >
                  Cart ({cartCount})
                </button>
              )}
            </nav>
          </div>
        );

      case 'Hero':
        return (
          <div
            className="cc-hero"
            style={{
              ...wrap,
              maxWidth: theme.maxWidth,
              margin: '0 auto',
              display: 'grid',
              gap: 40,
              gridTemplateColumns: p.image && device !== 'mobile' ? '1.1fr 0.9fr' : '1fr',
              alignItems: 'center',
            }}
          >
            <div>
              <EditableText
                tag={mode === 'editor' ? 'h2' : 'h1'}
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
                      borderRadius: btnRadius,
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
                      borderRadius: btnRadius,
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
            {sanitizeImageUrl(p.image) && (
              <img src={sanitizeImageUrl(p.image)} alt={p.title || ''} style={{ width: '100%', borderRadius: radius, display: 'block' }} />
            )}
          </div>
        );

      case 'Container':
        return (
          <div
            style={wrap}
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
              {renderNestedChildren()}
            </div>
          </div>
        );

      case 'Grid':
        return (
          <div
            style={wrap}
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
              {renderNestedChildren()}
            </div>
          </div>
        );

      case 'Columns': {
        const cols = p.ratio === '2:1' ? '2fr 1fr' : p.ratio === '1:2' ? '1fr 2fr' : '1fr 1fr';
        return (
          <div
            style={wrap}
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
              {renderNestedChildren()}
            </div>
          </div>
        );
      }

      case 'Heading': {
        const Tag = (p.level === 'h1' && mode === 'site' ? 'h1' : p.level === 'h3' ? 'h3' : 'h2') as 'h1' | 'h2' | 'h3';
        const size = p.level === 'h1' ? (device === 'mobile' ? 28 : 42) : p.level === 'h3' ? 20 : 30;
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <EditableText
              tag={Tag}
              value={p.text || ''}
              editable={editable}
              onCommit={editProp('text')}
              style={{ fontSize: size, lineHeight: 1.15, letterSpacing: '-0.02em', fontWeight: 600, margin: 0, fontFamily: theme.headingFont || theme.font }}
            />
          </div>
        );
      }

      case 'Text':
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <EditableText
              tag="p"
              value={p.text || ''}
              editable={editable}
              onCommit={editProp('text')}
              style={{ fontSize: theme.baseFontSize || 16, lineHeight: 1.65, maxWidth: '68ch', margin: 0 }}
            />
          </div>
        );

      case 'RichText':
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: sanitizeHtml(p.html) }} />
          </div>
        );

      case 'Button': {
        const btnHref = sanitizeLinkUrl(p.url || '#');
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <a
              href={btnHref}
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
                borderRadius: btnRadius,
                background: p.variant === 'outline' || theme.buttonStyle === 'outline' ? 'transparent' : theme.primary,
                color: p.variant === 'outline' || theme.buttonStyle === 'outline' ? theme.primary : '#fff',
                border: `1px solid ${theme.primary}`,
                fontSize: 14,
                textDecoration: 'none',
              }}
            >
              {p.label}
            </a>
          </div>
        );
      }

      case 'Image': {
        const imgSrc = sanitizeImageUrl(p.src);
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            {imgSrc && <img src={imgSrc} alt={p.alt || ''} style={{ width: '100%', borderRadius: radius, display: 'block' }} />}
            {p.caption && <p style={{ fontSize: 12, opacity: 0.7, marginTop: 10 }}>{p.caption}</p>}
          </div>
        );
      }

      case 'Gallery':
        return (
          <div id="work" style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <div
              className="cc-gallery"
              style={{
                display: 'grid',
                gridTemplateColumns: device === 'mobile' ? 'repeat(2, minmax(0, 1fr))' : `repeat(${Number(p.columns) || 3}, minmax(0, 1fr))`,
                gap: 12,
              }}
            >
              {(p.images as ImageItem[] || []).map((image, i) => {
                const safeImg = sanitizeImageUrl(image.src);
                return safeImg ? (
                  <img key={i} src={safeImg} alt={image.alt || ''} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: radius }} />
                ) : null;
              })}
            </div>
          </div>
        );

      case 'Carousel': {
        const slides = (p.slides || []) as { src: string; title: string; caption: string }[];
        const current = slides[slideIdx % Math.max(1, slides.length)];
        const currentImg = current ? sanitizeImageUrl(current.src) : '';
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            {current && (
              <div style={{ borderRadius: radius, overflow: 'hidden', border: `1px solid ${theme.muted}33`, background: theme.surface }}>
                {currentImg && <img src={currentImg} alt={current.title} style={{ width: '100%', maxHeight: 420, objectFit: 'cover', display: 'block' }} />}
                <div style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 15 }}>{current.title}</div>
                    <div style={{ fontSize: 13, opacity: 0.75 }}>{current.caption}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" onClick={(e) => { e.stopPropagation(); setSlideIdx((n) => (n - 1 + slides.length) % slides.length); }} style={{ padding: '6px 12px', borderRadius: radius, border: `1px solid ${theme.muted}44`, cursor: 'pointer' }}>Prev</button>
                    <button type="button" onClick={(e) => { e.stopPropagation(); setSlideIdx((n) => (n + 1) % slides.length); }} style={{ padding: '6px 12px', borderRadius: radius, border: `1px solid ${theme.muted}44`, cursor: 'pointer' }}>Next</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      }

      case 'Tabs': {
        const tabItems = (p.tabs || []) as { title: string; content: string }[];
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <div style={{ display: 'flex', gap: 8, borderBottom: `1px solid ${theme.muted}33`, marginBottom: 16, flexWrap: 'wrap' }}>
              {tabItems.map((tab, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveTab(idx);
                  }}
                  style={{
                    padding: '8px 14px',
                    border: 0,
                    borderBottom: `2px solid ${activeTab === idx ? theme.primary : 'transparent'}`,
                    background: 'transparent',
                    fontWeight: activeTab === idx ? 600 : 400,
                    cursor: 'pointer',
                  }}
                >
                  {tab.title}
                </button>
              ))}
            </div>
            <p style={{ fontSize: 15, lineHeight: 1.6, margin: 0 }}>{tabItems[activeTab]?.content || ''}</p>
          </div>
        );
      }

      case 'Accordion':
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

      case 'Table':
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr>
                  {(p.headers as string[] || []).map((h, i) => (
                    <th key={i} style={{ textAlign: 'left', padding: '10px 12px', borderBottom: `2px solid ${theme.muted}33` }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(p.rows as string[][] || []).map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td key={ci} style={{ padding: '10px 12px', borderBottom: `1px solid ${theme.muted}22` }}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      case 'Map':
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <iframe
              title="Location map"
              sandbox="allow-scripts allow-same-origin"
              referrerPolicy="strict-origin-when-cross-origin"
              src="https://www.openstreetmap.org/export/embed.html?bbox=73.8,18.48,73.92,18.58&layer=mapnik"
              style={{ width: '100%', height: Number(p.height) || 320, border: `1px solid ${theme.muted}33`, borderRadius: radius }}
            />
            <p style={{ fontSize: 12, opacity: 0.75, marginTop: 8 }}>{p.address}</p>
          </div>
        );

      case 'SocialIcons':
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto', display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: p.align === 'center' ? 'center' : 'flex-start' }}>
            {((p.links || []) as { platform: string; url: string }[]).map((l, idx) => (
              <a key={idx} href={sanitizeLinkUrl(l.url)} target="_blank" rel="noopener noreferrer" style={{ padding: '6px 14px', borderRadius: btnRadius, border: `1px solid ${theme.muted}44`, fontSize: 13, textDecoration: 'none' }}>
                {l.platform}
              </a>
            ))}
          </div>
        );

      case 'SearchBar': {
        const q = searchQuery.trim().toLowerCase();
        const pageMatches = q && project ? project.pages.filter((pg) => pg.name.toLowerCase().includes(q) || pg.title.toLowerCase().includes(q)) : [];
        const postMatches = q && project ? project.cmsItems.filter((cm) => cm.published && (cm.title.toLowerCase().includes(q) || cm.excerpt.toLowerCase().includes(q))) : [];
        const prodMatches = q && project ? project.products.filter((pr) => pr.active && pr.title.toLowerCase().includes(q)) : [];
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <input
              type="search"
              value={searchQuery}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={p.placeholder || 'Search...'}
              style={{ width: '100%', maxWidth: 480, height: 42, padding: '0 14px', borderRadius: radius, border: `1px solid ${theme.muted}44`, background: theme.surface }}
            />
            {q && (
              <div style={{ marginTop: 10, padding: 12, borderRadius: radius, border: `1px solid ${theme.muted}33`, background: theme.surface, maxWidth: 480, fontSize: 13 }}>
                {pageMatches.length + postMatches.length + prodMatches.length === 0 && <p style={{ margin: 0, opacity: 0.7 }}>No matches for &quot;{searchQuery}&quot;.</p>}
                {pageMatches.map((pg) => (
                  <div key={pg.id} style={{ padding: '4px 0' }}>
                    <button type="button" onClick={() => onNavigate?.(`/${pg.slug}.html`)} style={{ textDecoration: 'underline', background: 'none', border: 0, cursor: 'pointer', color: theme.primary }}>Page: {pg.name}</button>
                  </div>
                ))}
                {postMatches.map((cm) => (
                  <div key={cm.id} style={{ padding: '4px 0' }}>Post: {cm.title}</div>
                ))}
                {prodMatches.map((pr) => (
                  <div key={pr.id} style={{ padding: '4px 0' }}>Product: {pr.title} ({pr.currency}{pr.price})</div>
                ))}
              </div>
            )}
          </div>
        );
      }

      case 'Audio': {
        const audioSrc = sanitizeAudioUrl(p.src);
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <div style={{ padding: 18, borderRadius: radius, border: `1px solid ${theme.muted}33`, background: theme.surface }}>
              <div style={{ fontWeight: 600, fontSize: 15 }}>{p.title}</div>
              <div style={{ fontSize: 12, opacity: 0.7, marginBottom: 10 }}>{p.artist}</div>
              {audioSrc ? <audio controls src={audioSrc} style={{ width: '100%' }} /> : <p style={{ fontSize: 12, opacity: 0.65 }}>Provide a valid audio URL.</p>}
            </div>
          </div>
        );
      }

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
                <div key={i} style={{ border: `1px solid ${plan.highlighted ? theme.primary : `${theme.muted}33`}`, borderRadius: radius, padding: 24, background: theme.surface }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{plan.name}</div>
                  <div style={{ fontSize: 34, fontWeight: 600, letterSpacing: '-0.03em', margin: '12px 0 20px' }}>{plan.price}</div>
                  <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 24px', fontSize: 14, lineHeight: 1.9 }}>
                    {String(plan.features).split('\n').filter(Boolean).map((feature, k) => <li key={k}>{feature}</li>)}
                  </ul>
                  <SmartLink item={{ label: plan.cta, url: plan.url }} onNavigate={onNavigate} style={{ display: 'inline-flex', alignItems: 'center', height: 38, padding: '0 16px', borderRadius: btnRadius, background: theme.primary, color: '#fff', fontSize: 13, textDecoration: 'none' }} />
                </div>
              ))}
            </div>
          </div>
        );

      case 'Testimonial':
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <EditableText tag="blockquote" value={p.quote || ''} editable={editable} onCommit={editProp('quote')} style={{ margin: 0, fontSize: 22, lineHeight: 1.4, letterSpacing: '-0.02em', maxWidth: '44ch' }} />
            <p style={{ fontSize: 13, opacity: 0.7, marginTop: 20 }}>{p.author}{p.role ? ` | ${p.role}` : ''}</p>
          </div>
        );

      case 'StatsCounter':
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 20 }}>
              {((p.items || []) as { value: string; label: string }[]).map((st, idx) => (
                <div key={idx} style={{ padding: 20, borderRadius: radius, border: `1px solid ${theme.muted}33`, background: theme.surface }}>
                  <div style={{ fontSize: 32, fontWeight: 600, color: theme.primary }}>{st.value}</div>
                  <div style={{ fontSize: 13, opacity: 0.75, marginTop: 4 }}>{st.label}</div>
                </div>
              ))}
            </div>
          </div>
        );

      case 'Countdown':
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <div style={{ padding: 24, borderRadius: radius, border: `1px solid ${theme.muted}33`, textAlign: 'center', background: theme.surface }}>
              <div style={{ fontSize: 18, fontWeight: 500, marginBottom: 10 }}>{p.title}</div>
              <div className="num" style={{ fontSize: 28, fontWeight: 600, color: theme.primary }}>{countdownText}</div>
            </div>
          </div>
        );

      case 'Form': {
        const fields = (p.fields || [
          { id: '1', name: 'name', label: 'Name', type: 'text', required: true, step: 1 },
          { id: '2', name: 'email', label: 'Email', type: 'email', required: true, step: 1 },
          { id: '3', name: 'message', label: 'Message', type: 'textarea', required: true, step: 1 },
        ]) as any[];
        const isMulti = Boolean(p.multiStep);
        const maxStep = isMulti ? Math.max(...fields.map((f) => Number(f.step) || 1), 1) : 1;
        const visibleFields = isMulti ? fields.filter((f) => (Number(f.step) || 1) === formStep) : fields;

        const handleFormSubmit = async (event: React.FormEvent) => {
          event.preventDefault();
          if (editable) return;
          setSubmitError(null);
          if (isMulti && formStep < maxStep) {
            setFormStep((s) => s + 1);
            return;
          }
          if (project && canPersist) {
            const res = await storage.saveSubmission({
              id: uid('subm'),
              siteId: project.id,
              formId: block.id,
              formTitle: p.title || 'Contact Form',
              data: formValues,
              alertEmail: p.recipient || undefined,
              alertSentSimulated: Boolean(p.recipient),
              createdAt: Date.now(),
            });
            if (!res.ok) {
              setSubmitError(res.error || 'Could not save submission.');
              return;
            }
            await runWorkflowsForTrigger(project, 'form_submit', formValues, { sandbox });
            onTrackEvent?.('conversion', `Form: ${p.title}`);
          }
          setSent(true);
          setFormValues({});
          setFormStep(1);
        };

        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <h3 style={{ fontSize: 26, fontWeight: 500, margin: '0 0 18px' }}>{p.title}</h3>
            {isMulti && (
              <div style={{ fontSize: 12, opacity: 0.7, marginBottom: 12 }}>Step {formStep} of {maxStep}</div>
            )}
            <form onSubmit={handleFormSubmit} style={{ display: 'grid', gap: 12, maxWidth: 500 }}>
              {visibleFields.map((f) => (
                <label key={f.id || f.name} style={{ display: 'grid', gap: 5, fontSize: 13 }}>
                  <span>{f.label}{f.required ? ' *' : ''}</span>
                  {f.type === 'textarea' ? (
                    <textarea
                      required={mode === 'site' && f.required}
                      rows={3}
                      value={formValues[f.name] || ''}
                      onChange={(e) => setFormValues((v) => ({ ...v, [f.name]: e.target.value }))}
                      placeholder={f.placeholder || ''}
                      style={{ padding: 10, borderRadius: radius, border: `1px solid ${theme.muted}44`, background: 'transparent' }}
                    />
                  ) : f.type === 'select' ? (
                    <select
                      value={formValues[f.name] || f.options?.[0] || ''}
                      onChange={(e) => setFormValues((v) => ({ ...v, [f.name]: e.target.value }))}
                      style={{ height: 40, padding: '0 12px', borderRadius: radius, border: `1px solid ${theme.muted}44`, background: theme.surface }}
                    >
                      {(f.options || []).map((opt: string) => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                  ) : f.type === 'radio' ? (
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                      {(f.options || ['Option A', 'Option B']).map((opt: string) => (
                        <label key={opt} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <input type="radio" name={f.name} value={opt} checked={formValues[f.name] === opt} onChange={() => setFormValues((v) => ({ ...v, [f.name]: opt }))} />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  ) : f.type === 'checkbox' ? (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <input type="checkbox" checked={Boolean(formValues[f.name])} onChange={(e) => setFormValues((v) => ({ ...v, [f.name]: e.target.checked }))} />
                      <span>{f.placeholder || 'Yes'}</span>
                    </div>
                  ) : f.type === 'file' ? (
                    <input
                      type="file"
                      onChange={(e) => setFormValues((v) => ({ ...v, [f.name]: e.target.files?.[0]?.name || '' }))}
                      style={{ fontSize: 13 }}
                    />
                  ) : (
                    <input
                      type={f.type || 'text'}
                      required={mode === 'site' && f.required}
                      value={formValues[f.name] || ''}
                      onChange={(e) => setFormValues((v) => ({ ...v, [f.name]: e.target.value }))}
                      placeholder={f.placeholder || ''}
                      style={{ height: 40, padding: '0 12px', borderRadius: radius, border: `1px solid ${theme.muted}44`, background: 'transparent' }}
                    />
                  )}
                </label>
              ))}
              <div style={{ display: 'flex', gap: 8 }}>
                {isMulti && formStep > 1 && (
                  <button type="button" onClick={() => setFormStep((s) => s - 1)} style={{ height: 40, padding: '0 16px', borderRadius: btnRadius, border: `1px solid ${theme.muted}44` }}>Back</button>
                )}
                <button type="submit" style={{ height: 40, padding: '0 20px', borderRadius: btnRadius, border: 0, background: theme.primary, color: '#fff', fontSize: 14, cursor: 'pointer' }}>
                  {isMulti && formStep < maxStep ? 'Next Step' : p.buttonLabel || 'Send'}
                </button>
              </div>
              {sent && <p style={{ fontSize: 13, color: theme.primary }}>{sandbox ? 'Local preview: form submission simulated (not saved).' : (p.successMessage || 'Submission saved to site inbox.')}</p>}
              {submitError && <p role="alert" style={{ fontSize: 12, color: '#c4242a' }}>{submitError}</p>}
            </form>
          </div>
        );
      }

      case 'Newsletter':
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <div style={{ padding: 28, borderRadius: radius, border: `1px solid ${theme.muted}33`, background: theme.surface }}>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>{p.title}</h3>
              <p style={{ margin: '0 0 16px', fontSize: 14, opacity: 0.75 }}>{p.subtitle}</p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (editable || !project) return;
                  setSubmitError(null);
                  const email = String(formValues.newsletterEmail || '').trim();
                  if (!email) return;
                  if (canPersist) {
                    const res = await storage.saveSubscriber({
                      id: uid('sub'),
                      siteId: project.id,
                      email,
                      source: 'newsletter-block',
                      createdAt: Date.now(),
                    });
                    if (!res.ok) {
                      setSubmitError(res.error || 'Could not save subscription.');
                      return;
                    }
                    await runWorkflowsForTrigger(project, 'newsletter_subscribe', { email }, { sandbox });
                    onTrackEvent?.('conversion', 'Newsletter Subscribe');
                  }
                  setSent(true);
                  setFormValues((v) => ({ ...v, newsletterEmail: '' }));
                }}
                style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}
              >
                <input
                  type="email"
                  required={mode === 'site'}
                  value={formValues.newsletterEmail || ''}
                  onChange={(e) => setFormValues((v) => ({ ...v, newsletterEmail: e.target.value }))}
                  placeholder={p.placeholder}
                  style={{ flex: 1, minWidth: 210, height: 40, padding: '0 12px', borderRadius: radius, border: `1px solid ${theme.muted}44`, background: 'transparent' }}
                />
                <button type="submit" style={{ height: 40, padding: '0 18px', borderRadius: btnRadius, border: 0, background: theme.primary, color: '#fff', cursor: 'pointer', fontSize: 14 }}>
                  {p.buttonLabel}
                </button>
              </form>
              {sent && <p style={{ fontSize: 13, color: theme.primary, marginTop: 10 }}>{sandbox ? 'Local preview: subscription simulated.' : 'Subscribed!'}</p>}
              {submitError && <p role="alert" style={{ fontSize: 12, color: '#c4242a', marginTop: 8 }}>{submitError}</p>}
            </div>
          </div>
        );

      case 'ProductGrid': {
        const products = (project?.products || []).filter((pr) => pr.active);
        const categories = ['All', ...Array.from(new Set(products.map((pr) => pr.category)))];
        const visible = shopCat === 'All' ? products : products.filter((pr) => pr.category === shopCat);
        return (
          <div id="shop" style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 26 }}>{p.title}</h3>
              {p.showFilter && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {categories.map((cat) => (
                    <button key={cat} type="button" onClick={(e) => { e.stopPropagation(); setShopCat(cat); }} style={{ padding: '5px 12px', borderRadius: 999, border: `1px solid ${shopCat === cat ? theme.primary : `${theme.muted}33`}`, background: shopCat === cat ? theme.primary : 'transparent', color: shopCat === cat ? '#fff' : 'inherit', fontSize: 12, cursor: 'pointer' }}>
                      {cat}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(230px, 1fr))`, gap: 20 }}>
              {visible.map((pr) => {
                const prImg = sanitizeImageUrl(pr.image);
                return (
                <div key={pr.id} style={{ border: `1px solid ${theme.muted}33`, borderRadius: radius, overflow: 'hidden', background: theme.surface }}>
                  {prImg && <img src={prImg} alt={pr.title} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', display: 'block' }} />}
                  <div style={{ padding: 16 }}>
                    <div style={{ fontSize: 11, opacity: 0.65 }}>{pr.category} {pr.isDigital ? '| Digital' : ''}</div>
                    <div style={{ fontWeight: 600, fontSize: 16, marginTop: 4 }}>{pr.title}</div>
                    <p style={{ fontSize: 13, opacity: 0.75, margin: '6px 0 14px' }}>{pr.description}</p>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div>
                        <strong style={{ fontSize: 16 }}>{pr.currency}{pr.price}</strong>
                        {pr.compareAtPrice && <span style={{ marginLeft: 6, textDecoration: 'line-through', opacity: 0.5, fontSize: 13 }}>{pr.currency}{pr.compareAtPrice}</span>}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (editable) return;
                          onAddToCart?.(pr, pr.variants[0]?.name);
                          onTrackEvent?.('click', `Add to Cart: ${pr.title}`);
                        }}
                        style={{ height: 34, padding: '0 14px', borderRadius: btnRadius, border: 0, background: theme.primary, color: '#fff', fontSize: 13, cursor: 'pointer' }}
                      >
                        Add to cart
                      </button>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        );
      }

      case 'BlogFeed': {
        const posts = (project?.cmsItems || []).filter((item) => item.published && (!p.collectionId || item.collectionId === p.collectionId));
        const cats = ['All', ...Array.from(new Set(posts.map((i) => i.category)))];
        const filtered = posts.filter(
          (item) =>
            (blogCat === 'All' || item.category === blogCat) &&
            (!blogSearch.trim() || item.title.toLowerCase().includes(blogSearch.toLowerCase()) || item.tags.some((t) => t.toLowerCase().includes(blogSearch.toLowerCase())))
        );
        const activePost = openPostId ? posts.find((x) => x.id === openPostId) : null;

        if (activePost) {
          return (
            <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
              <button type="button" onClick={() => setOpenPostId(null)} style={{ marginBottom: 16, padding: '6px 12px', borderRadius: radius, border: `1px solid ${theme.muted}44`, cursor: 'pointer', fontSize: 13 }}>
                Back to all posts
              </button>
              <article style={{ maxWidth: 740 }}>
                <div style={{ fontSize: 12, color: theme.primary, fontWeight: 600 }}>{activePost.category}</div>
                <h2 style={{ fontSize: 32, margin: '8px 0' }}>{activePost.title}</h2>
                <div style={{ fontSize: 13, opacity: 0.7, marginBottom: 20 }}>By {activePost.author} | {activePost.tags.map((t) => `#${t}`).join(' ')}</div>
                {sanitizeImageUrl(activePost.coverImage) && <img src={sanitizeImageUrl(activePost.coverImage)} alt={activePost.title} style={{ width: '100%', borderRadius: radius, marginBottom: 20 }} />}
                <div style={{ lineHeight: 1.7 }} dangerouslySetInnerHTML={{ __html: sanitizeHtml(activePost.content) }} />
              </article>

              {p.showComments !== false && project && (
                <div style={{ marginTop: 40, paddingTop: 24, borderTop: `1px solid ${theme.muted}33`, maxWidth: 640 }}>
                  <h4 style={{ margin: '0 0 14px' }}>Comments ({comments.length})</h4>
                  <div style={{ display: 'grid', gap: 10, marginBottom: 20 }}>
                    {comments.map((cm) => (
                      <div key={cm.id} style={{ padding: 12, borderRadius: radius, border: `1px solid ${theme.muted}22`, background: theme.surface }}>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{cm.authorName}</div>
                        <p style={{ margin: '4px 0 0', fontSize: 13 }}>{cm.body}</p>
                      </div>
                    ))}
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!commentBody.trim()) return;
                      const c: CommentItem = {
                        id: uid('cmt'),
                        siteId: project.id,
                        itemId: activePost.id,
                        itemTitle: activePost.title,
                        authorName: commentAuthor || 'Guest',
                        authorEmail: commentEmail,
                        body: commentBody,
                        status: 'approved',
                        createdAt: Date.now(),
                      };
                      if (canPersist) {
                        const res = await storage.saveComment(c);
                        if (!res.ok) {
                          setSubmitError(res.error || 'Could not save comment.');
                          return;
                        }
                      }
                      setSubmitError(null);
                      setComments((prev) => [...prev, c]);
                      setCommentBody('');
                    }}
                    style={{ display: 'grid', gap: 8 }}
                  >
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <input required placeholder="Your name" value={commentAuthor} onChange={(e) => setCommentAuthor(e.target.value)} style={{ height: 36, padding: '0 10px', borderRadius: radius, border: `1px solid ${theme.muted}44` }} />
                      <input type="email" placeholder="Email (optional)" value={commentEmail} onChange={(e) => setCommentEmail(e.target.value)} style={{ height: 36, padding: '0 10px', borderRadius: radius, border: `1px solid ${theme.muted}44` }} />
                    </div>
                    <textarea required rows={3} placeholder="Write a comment..." value={commentBody} onChange={(e) => setCommentBody(e.target.value)} style={{ padding: 10, borderRadius: radius, border: `1px solid ${theme.muted}44` }} />
                    <button type="submit" style={{ width: 'fit-content', height: 36, padding: '0 16px', borderRadius: btnRadius, border: 0, background: theme.primary, color: '#fff', cursor: 'pointer', fontSize: 13 }}>Post Comment</button>
                  </form>
                </div>
              )}
            </div>
          );
        }

        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 26 }}>{p.title}</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {p.showSearch !== false && (
                  <input value={blogSearch} onChange={(e) => setBlogSearch(e.target.value)} placeholder="Filter posts..." style={{ height: 34, padding: '0 10px', borderRadius: radius, border: `1px solid ${theme.muted}44`, fontSize: 13 }} />
                )}
                {cats.map((c) => (
                  <button key={c} type="button" onClick={(e) => { e.stopPropagation(); setBlogCat(c); }} style={{ padding: '4px 12px', borderRadius: 999, border: `1px solid ${blogCat === c ? theme.primary : `${theme.muted}33`}`, background: blogCat === c ? theme.primary : 'transparent', color: blogCat === c ? '#fff' : 'inherit', fontSize: 12, cursor: 'pointer' }}>
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(250px, 1fr))`, gap: 22 }}>
              {filtered.map((post) => {
                const cover = sanitizeImageUrl(post.coverImage);
                return (
                <article key={post.id} style={{ border: `1px solid ${theme.muted}33`, borderRadius: radius, overflow: 'hidden', background: theme.surface }}>
                  {cover && <img src={cover} alt={post.title} style={{ width: '100%', aspectRatio: '16 / 10', objectFit: 'cover', display: 'block' }} />}
                  <div style={{ padding: 16 }}>
                    <span style={{ fontSize: 11, fontWeight: 600, color: theme.primary }}>{post.category}</span>
                    <h4 style={{ margin: '6px 0 8px', fontSize: 18 }}>
                      <button type="button" onClick={(e) => { e.stopPropagation(); if (!editable) setOpenPostId(post.id); }} style={{ textAlign: 'left', background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit', fontWeight: 600 }}>
                        {post.title}
                      </button>
                    </h4>
                    <p style={{ margin: 0, fontSize: 13, opacity: 0.75, lineHeight: 1.5 }}>{post.excerpt}</p>
                  </div>
                </article>
                );
              })}
            </div>
          </div>
        );
      }

      case 'Booking': {
        const services = project?.bookingServices || [];
        const slots = ['09:30 AM', '11:00 AM', '02:00 PM', '04:30 PM'];
        return (
          <div id="booking" style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <div style={{ padding: 24, borderRadius: radius, border: `1px solid ${theme.muted}33`, background: theme.surface }}>
              <h3 style={{ margin: '0 0 6px', fontSize: 24 }}>{p.title}</h3>
              <p style={{ margin: '0 0 18px', fontSize: 14, opacity: 0.75 }}>{p.subtitle}</p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (editable || !project) return;
                  setSubmitError(null);
                  const srv = services.find((sv) => sv.id === bookingServiceId) || services[0];
                  if (canPersist) {
                    const res = await storage.saveBooking({
                      id: uid('bk'),
                      siteId: project.id,
                      serviceId: srv?.id || 'default',
                      serviceName: srv?.name || 'Session',
                      date: bookingDate,
                      timeSlot: bookingSlot,
                      customerName: String(formValues.bkName || 'Guest'),
                      customerEmail: String(formValues.bkEmail || ''),
                      status: 'confirmed',
                      createdAt: Date.now(),
                    });
                    if (!res.ok) {
                      setSubmitError(res.error || 'Could not save booking.');
                      return;
                    }
                    await runWorkflowsForTrigger(project, 'booking_created', {
                      service: srv?.name,
                      date: bookingDate,
                      timeSlot: bookingSlot,
                      name: formValues.bkName,
                      email: formValues.bkEmail,
                    }, { sandbox });
                    onTrackEvent?.('conversion', `Booking: ${srv?.name}`);
                  }
                  setBookingDone(true);
                }}
                style={{ display: 'grid', gap: 12, maxWidth: 500 }}
              >
                <select value={bookingServiceId} onChange={(e) => setBookingServiceId(e.target.value)} style={{ height: 40, padding: '0 12px', borderRadius: radius, border: `1px solid ${theme.muted}44`, background: theme.surface }}>
                  {services.map((sv) => (
                    <option key={sv.id} value={sv.id}>{sv.name} ({sv.durationMin}m {sv.price > 0 ? `- $${sv.price}` : '- Free'})</option>
                  ))}
                </select>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <input type="date" value={bookingDate} onChange={(e) => setBookingDate(e.target.value)} style={{ height: 40, padding: '0 10px', borderRadius: radius, border: `1px solid ${theme.muted}44` }} />
                  <select value={bookingSlot} onChange={(e) => setBookingSlot(e.target.value)} style={{ height: 40, padding: '0 10px', borderRadius: radius, border: `1px solid ${theme.muted}44`, background: theme.surface }}>
                    {slots.map((sl) => <option key={sl} value={sl}>{sl}</option>)}
                  </select>
                </div>
                <input required={mode === 'site'} placeholder="Your full name" value={formValues.bkName || ''} onChange={(e) => setFormValues((v) => ({ ...v, bkName: e.target.value }))} style={{ height: 40, padding: '0 12px', borderRadius: radius, border: `1px solid ${theme.muted}44` }} />
                <input required={mode === 'site'} type="email" placeholder="Your email" value={formValues.bkEmail || ''} onChange={(e) => setFormValues((v) => ({ ...v, bkEmail: e.target.value }))} style={{ height: 40, padding: '0 12px', borderRadius: radius, border: `1px solid ${theme.muted}44` }} />
                <button type="submit" style={{ height: 40, borderRadius: btnRadius, border: 0, background: theme.primary, color: '#fff', cursor: 'pointer', fontSize: 14 }}>Confirm Appointment</button>
                {bookingDone && <p style={{ fontSize: 13, color: theme.primary }}>Booking confirmed for {bookingDate} at {bookingSlot}.</p>}
              </form>
            </div>
          </div>
        );
      }

      case 'MemberPortal':
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <div style={{ padding: 24, borderRadius: radius, border: `1px solid ${theme.muted}33`, background: theme.surface, maxWidth: 520 }}>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>{p.title}</h3>
              <p style={{ margin: '0 0 16px', fontSize: 14, opacity: 0.75 }}>{p.subtitle}</p>
              {memberSession ? (
                <div>
                  <div style={{ padding: 14, borderRadius: radius, background: `${theme.primary}15`, marginBottom: 12, fontSize: 14 }}>
                    <strong>Signed in as {memberSession.name} ({memberSession.tier.toUpperCase()})</strong>
                    <p style={{ margin: '8px 0 0' }}>{p.protectedContent}</p>
                  </div>
                  <button type="button" onClick={() => onMemberAuth?.(null)} style={{ height: 36, padding: '0 14px', borderRadius: btnRadius, border: `1px solid ${theme.muted}44`, cursor: 'pointer', fontSize: 13 }}>Sign out</button>
                </div>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (editable || !project) return;
                    const email = String(formValues.memEmail || '').trim().toLowerCase();
                    const pass = String(formValues.memPass || '');
                    if (!email || !pass) {
                      setAuthMsg('Email and password are required.');
                      return;
                    }
                    try {
                      const list = await storage.listMembers(project.id);
                      if (authMode === 'login') {
                        let matched: SiteMember | null = null;
                        for (const candidate of list) {
                          if (candidate.email.toLowerCase() !== email) continue;
                          const check = await verifyPassword(pass, candidate.passwordHash);
                          if (!check.ok) continue;
                          matched = candidate;
                          // Upgrade legacy plaintext or weaker hashes on login.
                          if (canPersist && (check.legacy || needsRehash(candidate.passwordHash))) {
                            try {
                              const upgraded: SiteMember = { ...candidate, passwordHash: await hashPassword(pass) };
                              const upgradeRes = await storage.saveMember(upgraded);
                              if (upgradeRes.ok) {
                                matched = upgraded;
                              } else {
                                console.warn('[CanvasCraft] Member credential rehash did not persist:', upgradeRes.error);
                              }
                            } catch {
                              /* Keep the working credential if upgrade fails. */
                            }
                          }
                          break;
                        }
                        if (matched) {
                          onMemberAuth?.(matched);
                          setAuthMsg('');
                        } else {
                          setAuthMsg('Invalid credentials. Switch to Create account to register.');
                        }
                      } else {
                        if (pass.length < 6) {
                          setAuthMsg('Password must be at least 6 characters.');
                          return;
                        }
                        if (list.some((m) => m.email.toLowerCase() === email)) {
                          setAuthMsg('An account with this email already exists. Sign in instead.');
                          return;
                        }
                        const created: SiteMember = {
                          id: uid('mem'),
                          siteId: project.id,
                          name: String(formValues.memName || email.split('@')[0]),
                          email,
                          passwordHash: await hashPassword(pass),
                          tier: 'free',
                          active: true,
                          createdAt: Date.now(),
                        };
                        if (canPersist) {
                          const createRes = await storage.saveMember(created);
                          if (!createRes.ok) {
                            setAuthMsg(createRes.error || 'Could not save member account.');
                            return;
                          }
                          await runWorkflowsForTrigger(project, 'member_signup', { name: created.name, email: created.email }, { sandbox });
                        }
                        onMemberAuth?.(created);
                        setAuthMsg('');
                      }
                    } catch (error) {
                      console.error('[CanvasCraft] Member auth failed:', error);
                      setAuthMsg('Member storage is unavailable in this browser.');
                    }
                  }}
                  style={{ display: 'grid', gap: 10 }}
                >
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" onClick={() => setAuthMode('login')} style={{ padding: '4px 12px', borderRadius: 999, border: `1px solid ${authMode === 'login' ? theme.primary : `${theme.muted}33`}`, fontSize: 12 }}>Sign in</button>
                    <button type="button" onClick={() => setAuthMode('signup')} style={{ padding: '4px 12px', borderRadius: 999, border: `1px solid ${authMode === 'signup' ? theme.primary : `${theme.muted}33`}`, fontSize: 12 }}>Create account</button>
                  </div>
                  {authMode === 'signup' && (
                    <input required placeholder="Full Name" value={formValues.memName || ''} onChange={(e) => setFormValues((v) => ({ ...v, memName: e.target.value }))} style={{ height: 38, padding: '0 12px', borderRadius: radius, border: `1px solid ${theme.muted}44` }} />
                  )}
                  <input required type="email" placeholder="Email" value={formValues.memEmail || ''} onChange={(e) => setFormValues((v) => ({ ...v, memEmail: e.target.value }))} style={{ height: 38, padding: '0 12px', borderRadius: radius, border: `1px solid ${theme.muted}44` }} />
                  <input required minLength={6} type="password" placeholder="Password" value={formValues.memPass || ''} onChange={(e) => setFormValues((v) => ({ ...v, memPass: e.target.value }))} style={{ height: 38, padding: '0 12px', borderRadius: radius, border: `1px solid ${theme.muted}44` }} />
                  <button type="submit" style={{ height: 38, borderRadius: btnRadius, border: 0, background: theme.primary, color: '#fff', cursor: 'pointer', fontSize: 13 }}>{authMode === 'login' ? 'Sign in' : 'Register'}</button>
                  <p style={{ fontSize: 11, opacity: 0.65, margin: 0 }}>Demo mode: local browser storage only (not production authentication).</p>
                  {authMsg && <p style={{ fontSize: 12, color: '#c4242a', margin: 0 }}>{authMsg}</p>}
                </form>
              )}
            </div>
          </div>
        );

      case 'Popup':
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            <button type="button" onClick={(e) => { e.stopPropagation(); setPopupOpen(true); }} style={{ height: 40, padding: '0 18px', borderRadius: btnRadius, border: 0, background: theme.primary, color: '#fff', cursor: 'pointer', fontSize: 14 }}>
              {p.triggerLabel || 'Open Popup'}
            </button>
            {popupOpen && (
              <div onClick={() => setPopupOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.45)', display: 'grid', placeItems: 'center', padding: 20 }}>
                <div onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420, width: '100%', background: theme.surface, color: theme.text, borderRadius: radius, padding: 24, border: `1px solid ${theme.muted}33` }}>
                  <h4 style={{ margin: '0 0 8px', fontSize: 20 }}>{p.title}</h4>
                  <p style={{ margin: '0 0 18px', fontSize: 14, opacity: 0.8 }}>{p.body}</p>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button type="button" onClick={() => { setPopupOpen(false); onNavigate?.(p.ctaUrl || '#'); }} style={{ height: 36, padding: '0 16px', borderRadius: btnRadius, border: 0, background: theme.primary, color: '#fff', cursor: 'pointer' }}>{p.ctaLabel}</button>
                    <button type="button" onClick={() => setPopupOpen(false)} style={{ height: 36, padding: '0 14px', borderRadius: btnRadius, border: `1px solid ${theme.muted}44`, cursor: 'pointer' }}>Close</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );

      case 'Divider':
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto', paddingTop: Number(p.spacing) || 16, paddingBottom: Number(p.spacing) || 16 }}>
            <div style={{ height: 1, background: `${theme.muted}33` }} />
          </div>
        );

      case 'Spacer':
        return <div style={{ ...wrap, height: Number(p.height) || 48 }} />;

      case 'Video': {
        const embed = safeVideoEmbedUrl(String(p.url || ''));
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto' }}>
            {embed ? (
              <iframe
                src={embed}
                title="Embedded video"
                sandbox="allow-scripts allow-same-origin allow-presentation"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                style={{ width: '100%', aspectRatio: '16 / 9', border: 0, borderRadius: radius }}
              />
            ) : (
              <div style={{ aspectRatio: '16 / 9', display: 'grid', placeItems: 'center', borderRadius: radius, border: `1px dashed ${theme.muted}55`, fontSize: 13, opacity: 0.7 }}>
                Paste a YouTube or Vimeo URL in the Block tab.
              </div>
            )}
          </div>
        );
      }

      case 'Embed':
        return <div style={wrap} dangerouslySetInnerHTML={{ __html: sanitizeHtml(p.html) }} />;

      case 'Footer':
        return (
          <div style={{ ...wrap, maxWidth: theme.maxWidth, margin: '0 auto', display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', borderTop: `1px solid ${theme.muted}33`, paddingTop: 24 }}>
            <EditableText tag="span" value={p.text || ''} editable={editable} onCommit={editProp('text')} style={{ fontSize: 13, opacity: 0.7 }} />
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
  };

  return (
    <div ref={rootRef} className={mode === 'site' ? hoverClass : ''}>
      {content()}
    </div>
  );
}
