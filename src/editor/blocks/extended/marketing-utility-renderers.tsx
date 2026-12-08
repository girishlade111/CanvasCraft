"use client";

import { useState } from 'react';
import { Check, Clock, Mail, MapPin, Phone, Share2, Sparkles, Star, X } from 'lucide-react';
import type {
  AnnouncementBarProps,
  AuthorCardProps,
  BenefitListProps,
  BusinessHoursProps,
  CallToActionProps,
  CaseStudyCardProps,
  ComparisonTableProps,
  CookieNoticeProps,
  EmptyStateProps,
  EventCardProps,
  FeatureCardProps,
  LocationCardProps,
  PricingCardProps,
  RatingStarsProps,
  SkeletonBlockProps,
  SocialShareProps,
  TeamMemberCardProps,
  TimelineProps,
} from '@/lib/editor-types';
import type { TypedBlockRenderProps } from '@/editor/rendering/render-contract';
import { EditableText } from '@/editor/blocks/shared';
import { sanitizeImageUrl, sanitizeLinkUrl } from '@/lib/sanitize';

export function CallToActionRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<CallToActionProps>) {
  const center = props.align === 'center';
  const primaryHref = sanitizeLinkUrl(props.primaryUrl || '#');
  const secondaryHref = sanitizeLinkUrl(props.secondaryUrl || '#');
  return (
    <section className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', textAlign: center ? 'center' : 'left' }}>
        {props.eyebrow && <div style={{ fontSize: 12, fontWeight: 600, color: ctx.theme.primary, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>{props.eyebrow}</div>}
        <h2 style={{ margin: '0 auto', maxWidth: '24ch', fontSize: 32, lineHeight: 1.15, fontWeight: 600 }}>
          <EditableText
            value={props.title || ''}
            editable={ctx.canInlineEdit}
            onCommit={(next) => ctx.onUpdateBlock(block.id, { props: { ...block.props, title: next } })}
          />
        </h2>
        {props.description && (
          <p style={{ margin: center ? '14px auto 24px' : '14px 0 24px', maxWidth: '54ch', fontSize: 15.5, lineHeight: 1.6, opacity: 0.8 }}>
            <EditableText
              value={props.description}
              editable={ctx.canInlineEdit}
              onCommit={(next) => ctx.onUpdateBlock(block.id, { props: { ...block.props, description: next } })}
            />
          </p>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: center ? 'center' : 'flex-start' }}>
          {props.primaryLabel && (
            <a
              href={primaryHref}
              onClick={(e) => { if (!ctx.allowInteractions || primaryHref === '#') e.preventDefault(); else if (ctx.onNavigate && !primaryHref.startsWith('http')) { e.preventDefault(); ctx.onNavigate(primaryHref); } }}
              style={{ display: 'inline-flex', alignItems: 'center', height: 42, padding: '0 20px', borderRadius: resolved.btnRadius, background: ctx.theme.primary, color: '#ffffff', fontSize: 14, fontWeight: 500, textDecoration: 'none' }}
            >
              {props.primaryLabel}
            </a>
          )}
          {props.secondaryLabel && (
            <a
              href={secondaryHref}
              onClick={(e) => { if (!ctx.allowInteractions || secondaryHref === '#') e.preventDefault(); else if (ctx.onNavigate && !secondaryHref.startsWith('http')) { e.preventDefault(); ctx.onNavigate(secondaryHref); } }}
              style={{ display: 'inline-flex', alignItems: 'center', height: 42, padding: '0 20px', borderRadius: resolved.btnRadius, border: `1px solid ${ctx.theme.muted}44`, fontSize: 14, fontWeight: 500, textDecoration: 'none' }}
            >
              {props.secondaryLabel}
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

export function FeatureCardRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<FeatureCardProps>) {
  const safeHref = sanitizeLinkUrl(props.linkUrl || '#');
  return (
    <div className={resolved.surfaceClassName} style={{ border: `1px solid ${ctx.theme.muted}33`, ...resolved.domWrap }}>
      <div style={{ display: 'inline-flex', padding: 8, borderRadius: 8, background: `${ctx.theme.primary}14`, color: ctx.theme.primary, marginBottom: 12 }}>
        <Sparkles size={18} />
      </div>
      <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 600 }}>
        <EditableText
          value={props.title || ''}
          editable={ctx.canInlineEdit}
          onCommit={(next) => ctx.onUpdateBlock(block.id, { props: { ...block.props, title: next } })}
        />
      </h3>
      <p style={{ margin: '0 0 12px', fontSize: 14, lineHeight: 1.55, opacity: 0.8 }}>
        <EditableText
          value={props.description || ''}
          editable={ctx.canInlineEdit}
          onCommit={(next) => ctx.onUpdateBlock(block.id, { props: { ...block.props, description: next } })}
        />
      </p>
      {props.linkLabel && (
        <a
          href={safeHref}
          onClick={(e) => { if (!ctx.allowInteractions || safeHref === '#') e.preventDefault(); else if (ctx.onNavigate && !safeHref.startsWith('http')) { e.preventDefault(); ctx.onNavigate(safeHref); } }}
          style={{ fontSize: 13, fontWeight: 600, color: ctx.theme.primary, textDecoration: 'none' }}
        >
          {props.linkLabel} -&gt;
        </a>
      )}
    </div>
  );
}

export function BenefitListRenderer({ props, resolved, ctx }: TypedBlockRenderProps<BenefitListProps>) {
  const items = Array.isArray(props.items) ? props.items : [];
  const cols = ctx.device === 'mobile' ? 1 : Math.max(1, Math.min(3, Number(props.columns) || 2));
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto' }}>
        {props.title && <h3 style={{ margin: '0 0 14px', fontSize: 18, fontWeight: 600 }}>{props.title}</h3>}
        <ul className="cc-grid-cols" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10, gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {items.map((item, idx) => (
            <li key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <Check size={16} style={{ color: ctx.theme.primary, flexShrink: 0 }} />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function RatingStarsRenderer({ props, resolved, ctx }: TypedBlockRenderProps<RatingStarsProps>) {
  const max = Math.max(1, Math.min(10, Number(props.maxRating) || 5));
  const rating = Math.max(0, Math.min(max, Number(props.rating) || 0));
  const filled = Math.round(rating);
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'inline-flex', gap: 2 }} aria-label={`${rating} out of ${max} stars`}>
          {Array.from({ length: max }, (_, i) => (
            <Star key={i} size={16} fill={i < filled ? '#f59e0b' : 'none'} color={i < filled ? '#f59e0b' : '#94a3b8'} />
          ))}
        </div>
        <strong style={{ fontSize: 14 }}>{rating.toFixed(1)}</strong>
        <span style={{ fontSize: 13, opacity: 0.72 }}>({props.reviewCount ?? 0}) {props.label}</span>
      </div>
    </div>
  );
}

export function PricingCardRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<PricingCardProps>) {
  const features = Array.isArray(props.features) ? props.features : [];
  const safeHref = sanitizeLinkUrl(props.ctaUrl || '#');
  return (
    <div className={resolved.surfaceClassName} style={{ border: `1px solid ${props.highlighted ? ctx.theme.primary : `${ctx.theme.muted}33`}`, ...resolved.domWrap }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <strong style={{ fontSize: 17 }}>
          <EditableText
            value={props.name || ''}
            editable={ctx.canInlineEdit}
            onCommit={(next) => ctx.onUpdateBlock(block.id, { props: { ...block.props, name: next } })}
          />
        </strong>
        {props.badge && <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: `${ctx.theme.primary}18`, color: ctx.theme.primary }}>{props.badge}</span>}
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginBottom: 8 }}>
        <span style={{ fontSize: 30, fontWeight: 700 }}>
          <EditableText
            value={props.price || ''}
            editable={ctx.canInlineEdit}
            onCommit={(next) => ctx.onUpdateBlock(block.id, { props: { ...block.props, price: next } })}
          />
        </span>
        {props.period && <span style={{ fontSize: 13, opacity: 0.7 }}>{props.period}</span>}
      </div>
      {props.description && <p style={{ margin: '0 0 14px', fontSize: 13.5, opacity: 0.8 }}>{props.description}</p>}
      <ul style={{ listStyle: 'none', margin: '0 0 18px', padding: 0, display: 'grid', gap: 7 }}>
        {features.map((f, i) => (
          <li key={i} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13.5 }}>
            <Check size={14} style={{ color: ctx.theme.primary }} />
            <span>{f}</span>
          </li>
        ))}
      </ul>
      {props.ctaLabel && (
        <a
          href={safeHref}
          onClick={(e) => { if (!ctx.allowInteractions || safeHref === '#') e.preventDefault(); else if (ctx.onNavigate && !safeHref.startsWith('http')) { e.preventDefault(); ctx.onNavigate(safeHref); } }}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: 40,
            borderRadius: resolved.btnRadius,
            background: props.highlighted ? ctx.theme.primary : 'transparent',
            border: `1px solid ${props.highlighted ? ctx.theme.primary : `${ctx.theme.muted}44`}`,
            color: props.highlighted ? '#ffffff' : 'inherit',
            fontSize: 13.5,
            fontWeight: 600,
            textDecoration: 'none',
          }}
        >
          {props.ctaLabel}
        </a>
      )}
    </div>
  );
}

export function ComparisonTableRenderer({ props, resolved, ctx }: TypedBlockRenderProps<ComparisonTableProps>) {
  const plans = Array.isArray(props.plans) ? props.plans : [];
  const rows = Array.isArray(props.rows) ? props.rows : [];
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr>
              <th style={{ textAlign: 'left', padding: '12px 10px', borderBottom: `2px solid ${ctx.theme.muted}44` }}>Feature</th>
              {plans.map((p, i) => (
                <th key={i} style={{ textAlign: 'left', padding: '12px 10px', borderBottom: `2px solid ${ctx.theme.muted}44` }}>{p}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={idx}>
                <td style={{ padding: '10px', borderBottom: `1px solid ${ctx.theme.muted}22`, fontWeight: 500 }}>{row.feature}</td>
                {(row.values || []).map((v, j) => (
                  <td key={j} style={{ padding: '10px', borderBottom: `1px solid ${ctx.theme.muted}22`, opacity: 0.85 }}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AnnouncementBarRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<AnnouncementBarProps>) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed && ctx.mode !== 'editor') return null;
  const safeHref = sanitizeLinkUrl(props.linkUrl || '#');
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, flexWrap: 'wrap', fontSize: 13 }}>
        {props.badge && <span style={{ padding: '2px 8px', borderRadius: 999, background: 'rgba(255,255,255,0.2)', fontSize: 11, fontWeight: 600 }}>{props.badge}</span>}
        <span>
          <EditableText
            value={props.message || ''}
            editable={ctx.canInlineEdit}
            onCommit={(next) => ctx.onUpdateBlock(block.id, { props: { ...block.props, message: next } })}
          />
        </span>
        {props.linkLabel && (
          <a
            href={safeHref}
            onClick={(e) => { if (!ctx.allowInteractions || safeHref === '#') e.preventDefault(); else if (ctx.onNavigate && !safeHref.startsWith('http')) { e.preventDefault(); ctx.onNavigate(safeHref); } }}
            style={{ fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 3 }}
          >
            {props.linkLabel}
          </a>
        )}
        {props.dismissible !== false && (
          <button
            type="button"
            aria-label="Dismiss announcement"
            onClick={() => { if (ctx.allowInteractions) setDismissed(true); }}
            style={{ background: 'transparent', border: 0, color: 'inherit', cursor: 'pointer', padding: 2 }}
          >
            <X size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

export function TeamMemberCardRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<TeamMemberCardProps>) {
  const safeAvatar = sanitizeImageUrl(props.avatar);
  const safeUrl = sanitizeLinkUrl(props.linkUrl || '#');
  return (
    <div className={resolved.surfaceClassName} style={{ border: `1px solid ${ctx.theme.muted}33`, ...resolved.domWrap }}>
      {safeAvatar && <img src={safeAvatar} alt={props.name || ''} style={{ width: 64, height: 64, borderRadius: '999px', objectFit: 'cover', marginBottom: 12 }} />}
      <div style={{ fontWeight: 600, fontSize: 16 }}>
        <EditableText value={props.name || ''} editable={ctx.canInlineEdit} onCommit={(next) => ctx.onUpdateBlock(block.id, { props: { ...block.props, name: next } })} />
      </div>
      <div style={{ fontSize: 12.5, color: ctx.theme.primary, marginBottom: 8 }}>
        <EditableText value={props.role || ''} editable={ctx.canInlineEdit} onCommit={(next) => ctx.onUpdateBlock(block.id, { props: { ...block.props, role: next } })} />
      </div>
      <p style={{ margin: '0 0 10px', fontSize: 13.5, lineHeight: 1.5, opacity: 0.8 }}>{props.bio}</p>
      {props.linkUrl && safeUrl !== '#' && (
        <a href={safeUrl} onClick={(e) => { if (!ctx.allowInteractions) e.preventDefault(); else if (ctx.onNavigate && !safeUrl.startsWith('http')) { e.preventDefault(); ctx.onNavigate(safeUrl); } }} style={{ fontSize: 12.5, fontWeight: 500, color: ctx.theme.primary, textDecoration: 'none' }}>
          Profile -&gt;
        </a>
      )}
    </div>
  );
}

export function TimelineRenderer({ props, resolved, ctx }: TypedBlockRenderProps<TimelineProps>) {
  const items = Array.isArray(props.items) ? props.items : [];
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', display: 'grid', gap: 18 }}>
        {items.map((item, idx) => (
          <div key={idx} style={{ display: 'grid', gridTemplateColumns: '28px 1fr', gap: 12, alignItems: 'start' }}>
            <div style={{ width: 26, height: 26, borderRadius: '999px', background: `${ctx.theme.primary}1a`, color: ctx.theme.primary, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700 }}>
              {idx + 1}
            </div>
            <div style={{ paddingBottom: 14, borderBottom: idx < items.length - 1 ? `1px solid ${ctx.theme.muted}22` : undefined }}>
              <div style={{ fontSize: 11.5, fontWeight: 600, color: ctx.theme.primary }}>{item.date}</div>
              <div style={{ fontSize: 15.5, fontWeight: 600, marginTop: 2 }}>{item.title}</div>
              <p style={{ margin: '4px 0 0', fontSize: 13.5, lineHeight: 1.55, opacity: 0.8 }}>{item.description}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CaseStudyCardRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<CaseStudyCardProps>) {
  const safeImg = sanitizeImageUrl(props.image);
  const safeUrl = sanitizeLinkUrl(props.url || '#');
  return (
    <div className={resolved.surfaceClassName} style={{ border: `1px solid ${ctx.theme.muted}33`, ...resolved.domWrap }}>
      {safeImg && <img src={safeImg} alt={props.title || ''} style={{ width: '100%', height: 190, objectFit: 'cover', borderRadius: Math.max(4, resolved.radius - 2), marginBottom: 14 }} />}
      {props.category && <div style={{ fontSize: 11.5, fontWeight: 600, color: ctx.theme.primary, marginBottom: 4 }}>{props.category}</div>}
      <h3 style={{ margin: '0 0 6px', fontSize: 18, fontWeight: 600 }}>
        <EditableText value={props.title || ''} editable={ctx.canInlineEdit} onCommit={(next) => ctx.onUpdateBlock(block.id, { props: { ...block.props, title: next } })} />
      </h3>
      {props.metric && (
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
          <EditableText value={props.metric} editable={ctx.canInlineEdit} onCommit={(next) => ctx.onUpdateBlock(block.id, { props: { ...block.props, metric: next } })} />
        </div>
      )}
      <p style={{ margin: '0 0 12px', fontSize: 13.5, lineHeight: 1.55, opacity: 0.8 }}>{props.summary}</p>
      {safeUrl !== '#' && (
        <a href={safeUrl} onClick={(e) => { if (!ctx.allowInteractions) e.preventDefault(); else if (ctx.onNavigate && !safeUrl.startsWith('http')) { e.preventDefault(); ctx.onNavigate(safeUrl); } }} style={{ fontSize: 13, fontWeight: 600, color: ctx.theme.primary, textDecoration: 'none' }}>
          Read case study -&gt;
        </a>
      )}
    </div>
  );
}

export function SocialShareRenderer({ props, resolved, ctx }: TypedBlockRenderProps<SocialShareProps>) {
  const [copied, setCopied] = useState(false);
  const platforms = Array.isArray(props.platforms) ? props.platforms : ['x', 'linkedin', 'email', 'copy'];
  const shareUrl = props.url || (typeof window !== 'undefined' ? window.location.href : 'https://example.com');
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 500 }}>
          <Share2 size={14} /> {props.title || 'Share'}
        </span>
        {platforms.map((plat) => (
          <button
            key={plat}
            type="button"
            onClick={async () => {
              if (!ctx.allowInteractions) return;
              if (plat === 'copy') {
                try {
                  await navigator.clipboard?.writeText(shareUrl);
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1500);
                } catch {
                  // Ignore clipboard failure
                }
              }
            }}
            style={{
              height: 32,
              padding: '0 12px',
              borderRadius: resolved.btnRadius,
              border: `1px solid ${ctx.theme.muted}44`,
              background: ctx.theme.surface,
              color: 'inherit',
              fontSize: 12,
              textTransform: 'capitalize',
              cursor: 'pointer',
            }}
          >
            {plat === 'copy' ? (copied ? 'Copied!' : 'Copy link') : plat}
          </button>
        ))}
      </div>
    </div>
  );
}

export function AuthorCardRenderer({ props, resolved, ctx }: TypedBlockRenderProps<AuthorCardProps>) {
  const safeAvatar = sanitizeImageUrl(props.avatar);
  const safeUrl = sanitizeLinkUrl(props.url || '#');
  return (
    <div className={resolved.surfaceClassName} style={{ border: `1px solid ${ctx.theme.muted}33`, ...resolved.domWrap }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        {safeAvatar && <img src={safeAvatar} alt={props.name || ''} style={{ width: 52, height: 52, borderRadius: '999px', objectFit: 'cover' }} />}
        <div>
          <div style={{ fontWeight: 600, fontSize: 15 }}>{props.name}</div>
          {props.role && <div style={{ fontSize: 12.5, opacity: 0.72 }}>{props.role}</div>}
        </div>
      </div>
      {props.bio && <p style={{ margin: '10px 0 0', fontSize: 13.5, lineHeight: 1.55, opacity: 0.84 }}>{props.bio}</p>}
      {safeUrl !== '#' && (
        <a href={safeUrl} onClick={(e) => { if (!ctx.allowInteractions) e.preventDefault(); else if (ctx.onNavigate && !safeUrl.startsWith('http')) { e.preventDefault(); ctx.onNavigate(safeUrl); } }} style={{ display: 'inline-block', marginTop: 10, fontSize: 12.5, fontWeight: 500, color: ctx.theme.primary, textDecoration: 'none' }}>
          All articles -&gt;
        </a>
      )}
    </div>
  );
}

export function BusinessHoursRenderer({ props, resolved, ctx }: TypedBlockRenderProps<BusinessHoursProps>) {
  const rows = Array.isArray(props.hours) ? props.hours : [];
  return (
    <div className={resolved.surfaceClassName} style={{ border: `1px solid ${ctx.theme.muted}33`, ...resolved.domWrap }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <strong style={{ fontSize: 15, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Clock size={15} /> {props.title}
        </strong>
        {props.timezone && <span style={{ fontSize: 11.5, opacity: 0.65 }}>{props.timezone}</span>}
      </div>
      <div style={{ display: 'grid', gap: 8 }}>
        {rows.map((r, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, paddingBottom: 6, borderBottom: i < rows.length - 1 ? `1px solid ${ctx.theme.muted}22` : undefined }}>
            <span>{r.day}</span>
            <span style={{ fontWeight: 500, opacity: r.closed ? 0.55 : 1 }}>{r.hours}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LocationCardRenderer({ props, resolved, ctx }: TypedBlockRenderProps<LocationCardProps>) {
  const safeDir = sanitizeLinkUrl(props.directionsUrl || '#');
  return (
    <div className={resolved.surfaceClassName} style={{ border: `1px solid ${ctx.theme.muted}33`, ...resolved.domWrap }}>
      <strong style={{ fontSize: 16, display: 'block', marginBottom: 10 }}>{props.name}</strong>
      <div style={{ display: 'grid', gap: 8, fontSize: 13.5 }}>
        {props.address && <div style={{ display: 'flex', gap: 8 }}><MapPin size={15} style={{ flexShrink: 0, marginTop: 2 }} /> <span>{props.address}</span></div>}
        {props.phone && <div style={{ display: 'flex', gap: 8 }}><Phone size={15} style={{ flexShrink: 0, marginTop: 2 }} /> <span>{props.phone}</span></div>}
        {props.email && <div style={{ display: 'flex', gap: 8 }}><Mail size={15} style={{ flexShrink: 0, marginTop: 2 }} /> <span>{props.email}</span></div>}
      </div>
      {safeDir !== '#' && (
        <a href={safeDir} target="_blank" rel="noopener noreferrer" onClick={(e) => { if (!ctx.allowInteractions) e.preventDefault(); }} style={{ display: 'inline-block', marginTop: 12, fontSize: 13, fontWeight: 600, color: ctx.theme.primary, textDecoration: 'none' }}>
          Get directions -&gt;
        </a>
      )}
    </div>
  );
}

export function EventCardRenderer({ props, resolved, ctx }: TypedBlockRenderProps<EventCardProps>) {
  const safeHref = sanitizeLinkUrl(props.ctaUrl || '#');
  return (
    <div className={resolved.surfaceClassName} style={{ border: `1px solid ${ctx.theme.muted}33`, ...resolved.domWrap }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: ctx.theme.primary, marginBottom: 4 }}>{props.date} {props.time ? `| ${props.time}` : ''}</div>
      <h3 style={{ margin: '0 0 6px', fontSize: 17, fontWeight: 600 }}>{props.title}</h3>
      {props.location && <div style={{ fontSize: 12.5, opacity: 0.72, marginBottom: 8 }}>{props.location}</div>}
      {props.description && <p style={{ margin: '0 0 14px', fontSize: 13.5, lineHeight: 1.55, opacity: 0.84 }}>{props.description}</p>}
      {props.ctaLabel && (
        <a
          href={safeHref}
          onClick={(e) => { if (!ctx.allowInteractions || safeHref === '#') e.preventDefault(); else if (ctx.onNavigate && !safeHref.startsWith('http')) { e.preventDefault(); ctx.onNavigate(safeHref); } }}
          style={{ display: 'inline-flex', alignItems: 'center', height: 36, padding: '0 14px', borderRadius: resolved.btnRadius, background: ctx.theme.primary, color: '#ffffff', fontSize: 13, fontWeight: 500, textDecoration: 'none' }}
        >
          {props.ctaLabel}
        </a>
      )}
    </div>
  );
}

export function CookieNoticeRenderer({ props, resolved, ctx }: TypedBlockRenderProps<CookieNoticeProps>) {
  const [choice, setChoice] = useState<'accepted' | 'declined' | null>(null);
  if (choice && ctx.mode !== 'editor') return null;
  const safePolicy = sanitizeLinkUrl(props.policyUrl || '#');
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', padding: 16, borderRadius: resolved.radius, border: `1px solid ${ctx.theme.muted}44`, background: ctx.theme.surface, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <p style={{ margin: 0, fontSize: 13, flex: 1, minWidth: 220 }}>
          {props.message}{' '}
          {safePolicy !== '#' && (
            <a href={safePolicy} onClick={(e) => { if (!ctx.allowInteractions) e.preventDefault(); }} style={{ color: ctx.theme.primary, textDecoration: 'underline' }}>
              Privacy Policy
            </a>
          )}
        </p>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={() => { if (ctx.allowInteractions) setChoice('declined'); }} style={{ height: 34, padding: '0 12px', borderRadius: resolved.btnRadius, border: `1px solid ${ctx.theme.muted}44`, background: 'transparent', color: 'inherit', fontSize: 12.5, cursor: 'pointer' }}>
            {props.declineLabel || 'Essential only'}
          </button>
          <button type="button" onClick={() => { if (ctx.allowInteractions) setChoice('accepted'); }} style={{ height: 34, padding: '0 14px', borderRadius: resolved.btnRadius, border: 0, background: ctx.theme.primary, color: '#ffffff', fontSize: 12.5, cursor: 'pointer' }}>
            {props.acceptLabel || 'Accept'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function EmptyStateRenderer({ props, resolved, ctx }: TypedBlockRenderProps<EmptyStateProps>) {
  const safeHref = sanitizeLinkUrl(props.ctaUrl || '#');
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: 460, margin: '0 auto', textAlign: 'center', padding: 28, borderRadius: resolved.radius, border: `1px dashed ${ctx.theme.muted}44` }}>
        <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 600 }}>{props.title}</h3>
        {props.description && <p style={{ margin: '0 0 16px', fontSize: 13.5, opacity: 0.75 }}>{props.description}</p>}
        {props.ctaLabel && (
          <a
            href={safeHref}
            onClick={(e) => { if (!ctx.allowInteractions || safeHref === '#') e.preventDefault(); else if (ctx.onNavigate && !safeHref.startsWith('http')) { e.preventDefault(); ctx.onNavigate(safeHref); } }}
            style={{ display: 'inline-flex', alignItems: 'center', height: 36, padding: '0 16px', borderRadius: resolved.btnRadius, background: ctx.theme.primary, color: '#ffffff', fontSize: 13, fontWeight: 500, textDecoration: 'none' }}
          >
            {props.ctaLabel}
          </a>
        )}
      </div>
    </div>
  );
}

export function SkeletonBlockRenderer({ props, resolved, ctx }: TypedBlockRenderProps<SkeletonBlockProps>) {
  const lines = Math.max(1, Math.min(12, Number(props.lines) || 3));
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div aria-busy="true" aria-label="Loading placeholder" style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', display: 'grid', gap: 10 }}>
        {props.variant === 'card' && (
          <div style={{ height: 140, borderRadius: resolved.radius, background: `${ctx.theme.muted}22` }} />
        )}
        {Array.from({ length: lines }, (_, i) => (
          <div
            key={i}
            style={{
              height: 14,
              width: i === lines - 1 ? '65%' : '100%',
              borderRadius: 6,
              background: `${ctx.theme.muted}22`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
