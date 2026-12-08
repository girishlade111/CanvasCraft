"use client";

import { useEffect, useState } from 'react';
import {
  parseAssetIdFromUri,
  resolveAssetUrlForRuntime,
} from '@/features/assets/asset-resolver';
import type {
  AccordionProps,
  AudioProps,
  CarouselProps,
  EmbedProps,
  GalleryProps,
  HeadingProps,
  ImageProps,
  MapProps,
  RichTextProps,
  SearchBarProps,
  SocialIconsProps,
  TableProps,
  TabsProps,
  TextProps,
  VideoProps,
} from '@/lib/editor-types';
import {
  safeVideoEmbedUrl,
  sanitizeAudioUrl,
  sanitizeHtml,
  sanitizeImageUrl,
  sanitizeLinkUrl,
} from '@/lib/sanitize';
import type { TypedBlockRenderProps } from '@/editor/rendering/render-contract';
import { getProjectBreakpoints, sortBreakpointsDescending } from '@/editor/responsive/breakpoints/breakpoint-engine';
import { EditableText, pickTypographyStyles } from './shared';

export function HeadingRenderer({ block, props: p, resolved, ctx }: TypedBlockRenderProps<HeadingProps>) {
  const { theme, device, editable, mode, onUpdateBlock } = ctx;
  const editProp = (key: string) => (next: string) =>
    onUpdateBlock?.(block.id, { props: { ...block.props, [key]: next } });
  const Tag = (p.level === 'h1' && mode !== 'editor' ? 'h1' : p.level === 'h3' ? 'h3' : 'h2') as 'h1' | 'h2' | 'h3';
  const size = p.level === 'h1' ? (device === 'mobile' && !ctx.useMediaQueries ? 28 : 42) : p.level === 'h3' ? 20 : 30;
  const typo = pickTypographyStyles(resolved.domWrap);

  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <EditableText
        tag={Tag}
        className="cc-typo-target"
        value={p.text || ''}
        editable={editable}
        onCommit={editProp('text')}
        style={{
          ...(!ctx.useMediaQueries || !resolved.responsiveOverriddenKeys.has('fontSize') ? { fontSize: size } : {}),
          lineHeight: 1.15,
          letterSpacing: '-0.02em',
          fontWeight: 600,
          margin: 0,
          fontFamily: theme.headingFont || theme.font,
          ...typo,
        }}
      />
    </div>
  );
}

export function TextRenderer({ block, props: p, resolved, ctx }: TypedBlockRenderProps<TextProps>) {
  const { theme, editable, onUpdateBlock } = ctx;
  const editProp = (key: string) => (next: string) =>
    onUpdateBlock?.(block.id, { props: { ...block.props, [key]: next } });
  const typo = pickTypographyStyles(resolved.domWrap);

  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <EditableText
        tag="p"
        className="cc-typo-target"
        value={p.text || ''}
        editable={editable}
        onCommit={editProp('text')}
        style={{
          ...(!ctx.useMediaQueries || !resolved.responsiveOverriddenKeys.has('fontSize')
            ? { fontSize: theme.baseFontSize || 16 }
            : {}),
          lineHeight: 1.65,
          maxWidth: '68ch',
          margin: 0,
          ...typo,
        }}
      />
    </div>
  );
}

export function RichTextRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<RichTextProps>) {
  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: sanitizeHtml(p.html) }} />
    </div>
  );
}

export function ImageRenderer({ block, props: p, resolved, ctx }: TypedBlockRenderProps<ImageProps>) {
  const activeBpId = ctx.breakpointId ?? ctx.device;
  const bpMedia = !ctx.useMediaQueries ? block.responsiveMedia?.[activeBpId] : undefined;
  const rawImgSrc = sanitizeImageUrl(bpMedia?.src || p.src);
  const isAssetUri = Boolean(parseAssetIdFromUri(rawImgSrc));
  const [resolvedAssetSrc, setResolvedAssetSrc] = useState<string>(isAssetUri ? '' : rawImgSrc);
  const [assetMissing, setAssetMissing] = useState(false);

  useEffect(() => {
    let active = true;
    if (!parseAssetIdFromUri(rawImgSrc)) {
      setResolvedAssetSrc(rawImgSrc);
      setAssetMissing(false);
      return;
    }
    void resolveAssetUrlForRuntime(rawImgSrc).then((url) => {
      if (!active) return;
      setResolvedAssetSrc(url);
      setAssetMissing(!url);
    });
    return () => {
      active = false;
    };
  }, [rawImgSrc]);

  const imgSrc = resolvedAssetSrc;
  const hasExplicitHeight = Boolean(resolved.wrap.height);

  // Build <picture><source> entries from configured breakpoints (smallest maxWidth first per HTML <picture> matching)
  const pictureSources = (() => {
    if (!block.responsiveMedia || !ctx.useMediaQueries) return [];
    const bps = sortBreakpointsDescending(getProjectBreakpoints(ctx.project))
      .filter((bp) => bp.enabled !== false)
      .slice()
      .reverse();
    const out: Array<{ bpId: string; maxWidth: number; srcSet: string; sizes?: string }> = [];
    for (const bp of bps) {
      const entry = block.responsiveMedia[bp.id];
      if (!entry) continue;
      const safeSrc = entry.src ? sanitizeImageUrl(entry.src) : '';
      const rawSrcset = entry.srcset?.trim();
      const srcSet = rawSrcset || safeSrc;
      if (srcSet) {
        out.push({
          bpId: bp.id,
          maxWidth: Math.round(bp.maxWidth),
          srcSet,
          sizes: entry.sizes?.trim() || undefined,
        });
      }
    }
    return out;
  })();

  const imgEl = assetMissing ? (
    <div
      role="img"
      aria-label={p.alt || 'Missing media asset'}
      style={{
        padding: '28px 16px',
        textAlign: 'center',
        border: `1px dashed ${ctx.theme.muted || '#94a3b8'}`,
        borderRadius: resolved.wrap.borderRadius ?? resolved.radius,
        fontSize: 12,
        opacity: 0.75,
      }}
    >
      Missing local asset ({rawImgSrc}). Re-select or replace in Media Library.
    </div>
  ) : imgSrc ? (
    <img
      src={imgSrc}
      alt={p.alt || ''}
      srcSet={!ctx.useMediaQueries && bpMedia?.srcset ? bpMedia.srcset : undefined}
      sizes={!ctx.useMediaQueries && bpMedia?.sizes ? bpMedia.sizes : undefined}
      className="cc-media-target"
      style={{
        width: '100%',
        height: hasExplicitHeight ? (p.caption ? 'calc(100% - 26px)' : '100%') : undefined,
        aspectRatio: resolved.wrap.aspectRatio,
        objectFit: resolved.wrap.objectFit ?? (hasExplicitHeight || resolved.wrap.aspectRatio ? 'cover' : undefined),
        objectPosition: resolved.wrap.objectPosition,
        borderRadius: resolved.wrap.borderRadius ?? resolved.radius,
        display: 'block',
      }}
    />
  ) : null;

  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      {imgEl && pictureSources.length > 0 ? (
        <picture>
          {pictureSources.map((s) => (
            <source key={s.bpId} media={`(max-width: ${s.maxWidth}px)`} srcSet={s.srcSet} sizes={s.sizes} />
          ))}
          {imgEl}
        </picture>
      ) : (
        imgEl
      )}
      {p.caption && <p style={{ fontSize: 12, opacity: 0.7, marginTop: 10 }}>{p.caption}</p>}
    </div>
  );
}

export function GalleryRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<GalleryProps>) {
  const { theme, device } = ctx;
  return (
    <div id="work" className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <div
        className="cc-gallery"
        style={{
          display: 'grid',
          gridTemplateColumns:
            device === 'mobile' ? 'repeat(2, minmax(0, 1fr))' : `repeat(${Number(p.columns) || 3}, minmax(0, 1fr))`,
          gap: 12,
        }}
      >
        {(p.images || []).map((image, i) => {
          const safeImg = sanitizeImageUrl(image.src);
          return safeImg ? (
            <img
              key={i}
              src={safeImg}
              alt={image.alt || ''}
              style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: resolved.radius }}
            />
          ) : null;
        })}
      </div>
    </div>
  );
}

export function CarouselRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<CarouselProps>) {
  const { theme } = ctx;
  const [slideIdx, setSlideIdx] = useState(0);
  const slides = p.slides || [];
  const current = slides[slideIdx % Math.max(1, slides.length)];
  const currentImg = current ? sanitizeImageUrl(current.src) : '';

  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      {current && (
        <div
          style={{
            borderRadius: resolved.radius,
            overflow: 'hidden',
            border: `1px solid ${theme.muted}33`,
            background: theme.surface,
          }}
        >
          {currentImg && (
            <img src={currentImg} alt={current.title} style={{ width: '100%', maxHeight: 420, objectFit: 'cover', display: 'block' }} />
          )}
          <div style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 15 }}>{current.title}</div>
              <div style={{ fontSize: 13, opacity: 0.75 }}>{current.caption}</div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSlideIdx((n) => (n - 1 + slides.length) % Math.max(1, slides.length));
                }}
                style={{ padding: '6px 12px', borderRadius: resolved.radius, border: `1px solid ${theme.muted}44`, cursor: 'pointer' }}
              >
                Prev
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSlideIdx((n) => (n + 1) % Math.max(1, slides.length));
                }}
                style={{ padding: '6px 12px', borderRadius: resolved.radius, border: `1px solid ${theme.muted}44`, cursor: 'pointer' }}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function VideoRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<VideoProps>) {
  const { theme } = ctx;
  const embed = safeVideoEmbedUrl(String(p.url || ''));
  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      {embed ? (
        <iframe
          src={embed}
          title="Embedded video"
          sandbox="allow-scripts allow-same-origin allow-presentation"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          style={{
            width: '100%',
            height: resolved.wrap.height ? '100%' : undefined,
            aspectRatio: resolved.wrap.height ? undefined : '16 / 9',
            border: 0,
            borderRadius: resolved.radius,
          }}
        />
      ) : (
        <div
          style={{
            height: resolved.wrap.height ? '100%' : undefined,
            aspectRatio: resolved.wrap.height ? undefined : '16 / 9',
            display: 'grid',
            placeItems: 'center',
            borderRadius: resolved.radius,
            border: `1px dashed ${theme.muted}55`,
            fontSize: 13,
            opacity: 0.7,
          }}
        >
          Paste a YouTube or Vimeo URL in the Block tab.
        </div>
      )}
    </div>
  );
}

export function AudioRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<AudioProps>) {
  const { theme } = ctx;
  const audioSrc = sanitizeAudioUrl(p.src);
  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <div style={{ padding: 18, borderRadius: resolved.radius, border: `1px solid ${theme.muted}33`, background: theme.surface }}>
        <div style={{ fontWeight: 600, fontSize: 15 }}>{p.title}</div>
        <div style={{ fontSize: 12, opacity: 0.7, marginBottom: 10 }}>{p.artist}</div>
        {audioSrc ? <audio controls src={audioSrc} style={{ width: '100%' }} /> : <p style={{ fontSize: 12, opacity: 0.65 }}>Provide a valid audio URL.</p>}
      </div>
    </div>
  );
}

export function TabsRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<TabsProps>) {
  const { theme } = ctx;
  const [activeTab, setActiveTab] = useState(0);
  const tabItems = p.tabs || [];

  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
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

export function AccordionRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<AccordionProps>) {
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

export function TableRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<TableProps>) {
  const { theme } = ctx;
  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', overflowX: 'auto', ...resolved.domWrap }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead>
          <tr>
            {(p.headers || []).map((h, i) => (
              <th key={i} style={{ textAlign: 'left', padding: '10px 12px', borderBottom: `2px solid ${theme.muted}33` }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(p.rows || []).map((row, ri) => (
            <tr key={ri}>
              {row.map((cell, ci) => (
                <td key={ci} style={{ padding: '10px 12px', borderBottom: `1px solid ${theme.muted}22` }}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function MapRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<MapProps>) {
  const { theme } = ctx;
  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <iframe
        title="Location map"
        sandbox="allow-scripts allow-same-origin"
        referrerPolicy="strict-origin-when-cross-origin"
        src="https://www.openstreetmap.org/export/embed.html?bbox=73.8,18.48,73.92,18.58&layer=mapnik"
        style={{ width: '100%', height: resolved.wrap.height ? 'calc(100% - 26px)' : (Number(p.height) || 320), border: `1px solid ${theme.muted}33`, borderRadius: resolved.radius }}
      />
      <p style={{ fontSize: 12, opacity: 0.75, marginTop: 8 }}>{p.address}</p>
    </div>
  );
}

export function SocialIconsRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<SocialIconsProps>) {
  const { theme } = ctx;
  return (
    <div
      className={resolved.surfaceClassName}
      style={{
        maxWidth: theme.maxWidth,
        margin: '0 auto',
        display: 'flex',
        gap: 10,
        flexWrap: 'wrap',
        justifyContent: p.align === 'center' ? 'center' : 'flex-start',
        ...resolved.domWrap,
      }}
    >
      {(p.links || []).map((l, idx) => (
        <a
          key={idx}
          href={sanitizeLinkUrl(l.url)}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            padding: '6px 14px',
            borderRadius: resolved.btnRadius,
            border: `1px solid ${theme.muted}44`,
            fontSize: 13,
            textDecoration: 'none',
          }}
        >
          {l.platform}
        </a>
      ))}
    </div>
  );
}

export function SearchBarRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<SearchBarProps>) {
  const { theme, project, onNavigate } = ctx;
  const [searchQuery, setSearchQuery] = useState('');
  const q = searchQuery.trim().toLowerCase();
  const pageMatches =
    q && project ? project.pages.filter((pg) => pg.name.toLowerCase().includes(q) || pg.title.toLowerCase().includes(q)) : [];
  const postMatches =
    q && project
      ? project.cmsItems.filter((cm) => cm.published && (cm.title.toLowerCase().includes(q) || cm.excerpt.toLowerCase().includes(q)))
      : [];
  const prodMatches =
    q && project ? project.products.filter((pr) => pr.active && pr.title.toLowerCase().includes(q)) : [];

  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <input
        type="search"
        value={searchQuery}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder={p.placeholder || 'Search...'}
        style={{
          width: '100%',
          maxWidth: 480,
          height: 42,
          padding: '0 14px',
          borderRadius: resolved.radius,
          border: `1px solid ${theme.muted}44`,
          background: theme.surface,
        }}
      />
      {q && (
        <div
          style={{
            marginTop: 10,
            padding: 12,
            borderRadius: resolved.radius,
            border: `1px solid ${theme.muted}33`,
            background: theme.surface,
            maxWidth: 480,
            fontSize: 13,
          }}
        >
          {pageMatches.length + postMatches.length + prodMatches.length === 0 && (
            <p style={{ margin: 0, opacity: 0.7 }}>No matches for &quot;{searchQuery}&quot;.</p>
          )}
          {pageMatches.map((pg) => (
            <div key={pg.id} style={{ padding: '4px 0' }}>
              <button
                type="button"
                onClick={() => onNavigate?.(`/${pg.slug}.html`)}
                style={{ textDecoration: 'underline', background: 'none', border: 0, cursor: 'pointer', color: theme.primary }}
              >
                Page: {pg.name}
              </button>
            </div>
          ))}
          {postMatches.map((cm) => (
            <div key={cm.id} style={{ padding: '4px 0' }}>
              Post: {cm.title}
            </div>
          ))}
          {prodMatches.map((pr) => (
            <div key={pr.id} style={{ padding: '4px 0' }}>
              Product: {pr.title} ({pr.currency}
              {pr.price})
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function EmbedRenderer({ props: p, resolved }: TypedBlockRenderProps<EmbedProps>) {
  return <div className={resolved.surfaceClassName} style={resolved.domWrap} dangerouslySetInnerHTML={{ __html: sanitizeHtml(p.html) }} />;
}
