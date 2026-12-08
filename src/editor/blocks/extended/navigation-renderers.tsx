"use client";

import { useState } from 'react';
import { ArrowUp, ChevronDown } from 'lucide-react';
import type {
  BackToTopProps,
  BreadcrumbsProps,
  DropdownMenuProps,
  MegaMenuProps,
  PaginationProps,
  SkipLinkProps,
  StepNavProps,
  TableOfContentsProps,
  VerticalNavProps,
} from '@/lib/editor-types';
import type { TypedBlockRenderProps } from '@/editor/rendering/render-contract';
import { SmartLink } from '@/editor/blocks/shared';
import { sanitizeLinkUrl } from '@/lib/sanitize';

export function BreadcrumbsRenderer({ props, resolved, ctx }: TypedBlockRenderProps<BreadcrumbsProps>) {
  const items = Array.isArray(props.items) ? props.items : [];
  const sep = props.separator || '/';
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <nav aria-label="Breadcrumb" style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto' }}>
        <ol style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, listStyle: 'none', margin: 0, padding: 0, fontSize: 13 }}>
          {items.map((item, idx) => {
            const isLast = idx === items.length - 1;
            return (
              <li key={idx} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                {isLast ? (
                  <span aria-current="page" style={{ fontWeight: 600 }}>{item.label}</span>
                ) : (
                  <SmartLink item={item} onNavigate={(ctx.mode !== 'editor') ? ctx.onNavigate : undefined} style={{ opacity: 0.78, textDecoration: 'none' }} />
                )}
                {!isLast && <span aria-hidden style={{ opacity: 0.45 }}>{sep}</span>}
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
  );
}

export function VerticalNavRenderer({ props, resolved, ctx }: TypedBlockRenderProps<VerticalNavProps>) {
  const links = Array.isArray(props.links) ? props.links : [];
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <nav aria-label={props.title || 'Vertical navigation'} style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto' }}>
        {props.title && <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', opacity: 0.65, marginBottom: 10 }}>{props.title}</div>}
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 4 }}>
          {links.map((link, idx) => (
            <li key={idx}>
              <a
                href={sanitizeLinkUrl(link.url || '#')}
                onClick={(e) => {
                  if (!(ctx.mode !== 'editor')) {
                    e.preventDefault();
                    return;
                  }
                  const safe = sanitizeLinkUrl(link.url || '#');
                  if (ctx.onNavigate && safe !== '#' && !safe.startsWith('http')) {
                    e.preventDefault();
                    ctx.onNavigate(safe);
                  }
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  borderRadius: 6,
                  fontSize: 13.5,
                  textDecoration: 'none',
                }}
              >
                <span>{link.label}</span>
                {link.badge && (
                  <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 6px', borderRadius: 999, background: `${ctx.theme.primary}1a`, color: ctx.theme.primary }}>
                    {link.badge}
                  </span>
                )}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

export function DropdownMenuRenderer({ props, resolved, ctx }: TypedBlockRenderProps<DropdownMenuProps>) {
  const [open, setOpen] = useState(false);
  const items = Array.isArray(props.items) ? props.items : [];
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', position: 'relative', display: 'inline-block' }}>
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="menu"
          onClick={() => { if ((ctx.mode !== 'editor')) setOpen((v) => !v); }}
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            height: 38,
            padding: '0 14px',
            borderRadius: resolved.btnRadius,
            border: `1px solid ${ctx.theme.muted}44`,
            background: ctx.theme.surface,
            color: 'inherit',
            fontSize: 13.5,
            cursor: 'pointer',
          }}
        >
          <span>{props.label || 'Menu'}</span>
          <ChevronDown size={14} />
        </button>
        {open && (
          <div
            role="menu"
            style={{
              position: 'absolute',
              top: 'calc(100% + 6px)',
              left: 0,
              minWidth: 230,
              zIndex: 30,
              background: ctx.theme.surface,
              border: `1px solid ${ctx.theme.muted}44`,
              borderRadius: resolved.radius,
              padding: 6,
              boxShadow: '0 10px 28px rgba(15,23,42,0.12)',
            }}
          >
            {items.map((item, idx) => (
              <a
                key={idx}
                role="menuitem"
                href={sanitizeLinkUrl(item.url || '#')}
                onClick={(e) => {
                  setOpen(false);
                  const safe = sanitizeLinkUrl(item.url || '#');
                  if (!(ctx.mode !== 'editor') || safe === '#') e.preventDefault();
                  else if (ctx.onNavigate && !safe.startsWith('http')) {
                    e.preventDefault();
                    ctx.onNavigate(safe);
                  }
                }}
                style={{ display: 'block', padding: '8px 10px', borderRadius: 6, textDecoration: 'none', fontSize: 13 }}
              >
                <div style={{ fontWeight: 500 }}>{item.label}</div>
                {item.description && <div style={{ fontSize: 11.5, opacity: 0.7 }}>{item.description}</div>}
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function MegaMenuRenderer({ props, resolved, ctx }: TypedBlockRenderProps<MegaMenuProps>) {
  const [open, setOpen] = useState(false);
  const groups = Array.isArray(props.groups) ? props.groups : [];
  return (
    <header className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <strong style={{ fontSize: 16 }}>{props.brand || 'Brand'}</strong>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => { if ((ctx.mode !== 'editor')) setOpen((v) => !v); }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 12px',
              borderRadius: resolved.btnRadius,
              border: `1px solid ${ctx.theme.muted}44`,
              background: 'transparent',
              color: 'inherit',
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            <span>Browse All</span>
            <ChevronDown size={14} />
          </button>
        </div>
        {(open || ctx.mode === 'editor') && groups.length > 0 && (
          <div style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${ctx.theme.muted}22`, display: 'grid', gap: 20, gridTemplateColumns: `repeat(${Math.min(4, groups.length)}, minmax(0, 1fr))` }}>
            {groups.map((grp, i) => (
              <div key={i}>
                <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.7, marginBottom: 8 }}>{grp.title}</div>
                <div style={{ display: 'grid', gap: 6 }}>
                  {(grp.links || []).map((link, j) => (
                    <SmartLink key={j} item={link} onNavigate={(ctx.mode !== 'editor') ? ctx.onNavigate : undefined} style={{ fontSize: 13.5, textDecoration: 'none' }} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </header>
  );
}

export function PaginationRenderer({ props, resolved, ctx }: TypedBlockRenderProps<PaginationProps>) {
  const total = Math.max(1, Math.min(20, Number(props.totalPages) || 5));
  const [page, setPage] = useState(Math.max(1, Math.min(total, Number(props.currentPage) || 1)));
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <nav aria-label="Pagination" style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        {props.showLabels !== false && (
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => { if ((ctx.mode !== 'editor')) setPage((p) => Math.max(1, p - 1)); }}
            style={{ height: 34, padding: '0 12px', borderRadius: 6, border: `1px solid ${ctx.theme.muted}44`, background: 'transparent', color: 'inherit', fontSize: 12.5, cursor: 'pointer', opacity: page <= 1 ? 0.4 : 1 }}
          >
            Previous
          </button>
        )}
        {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            aria-current={page === n ? 'page' : undefined}
            onClick={() => { if ((ctx.mode !== 'editor')) setPage(n); }}
            style={{
              height: 34,
              minWidth: 34,
              padding: '0 10px',
              borderRadius: 6,
              border: `1px solid ${page === n ? ctx.theme.primary : `${ctx.theme.muted}44`}`,
              background: page === n ? ctx.theme.primary : 'transparent',
              color: page === n ? '#ffffff' : 'inherit',
              fontSize: 12.5,
              cursor: 'pointer',
            }}
          >
            {n}
          </button>
        ))}
        {props.showLabels !== false && (
          <button
            type="button"
            disabled={page >= total}
            onClick={() => { if ((ctx.mode !== 'editor')) setPage((p) => Math.min(total, p + 1)); }}
            style={{ height: 34, padding: '0 12px', borderRadius: 6, border: `1px solid ${ctx.theme.muted}44`, background: 'transparent', color: 'inherit', fontSize: 12.5, cursor: 'pointer', opacity: page >= total ? 0.4 : 1 }}
          >
            Next
          </button>
        )}
      </nav>
    </div>
  );
}

export function StepNavRenderer({ props, resolved, ctx }: TypedBlockRenderProps<StepNavProps>) {
  const steps = Array.isArray(props.steps) ? props.steps : [];
  const active = Math.max(1, Number(props.activeStep) || 1);
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <nav aria-label="Progress steps" style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', display: 'grid', gap: 12, gridTemplateColumns: ctx.device === 'mobile' ? '1fr' : `repeat(${Math.max(1, Math.min(4, steps.length))}, minmax(0, 1fr))` }}>
        {steps.map((s, idx) => {
          const num = idx + 1;
          const isCurrent = num === active;
          const isDone = num < active;
          return (
            <div key={idx} style={{ padding: 12, borderRadius: resolved.radius, border: `1px solid ${isCurrent ? ctx.theme.primary : `${ctx.theme.muted}44`}`, background: isCurrent ? `${ctx.theme.primary}0e` : 'transparent' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <span style={{ width: 22, height: 22, borderRadius: '999px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 600, background: isCurrent || isDone ? ctx.theme.primary : `${ctx.theme.muted}33`, color: isCurrent || isDone ? '#ffffff' : 'inherit' }}>
                  {num}
                </span>
                <strong style={{ fontSize: 13.5 }}>{s.title}</strong>
              </div>
              {s.description && <p style={{ margin: 0, fontSize: 12.5, opacity: 0.78 }}>{s.description}</p>}
            </div>
          );
        })}
      </nav>
    </div>
  );
}

export function TableOfContentsRenderer({ props, resolved, ctx }: TypedBlockRenderProps<TableOfContentsProps>) {
  const items = Array.isArray(props.items) ? props.items : [];
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <nav aria-label={props.title || 'Table of contents'} style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', padding: 16, borderRadius: resolved.radius, border: `1px solid ${ctx.theme.muted}33` }}>
        {props.title && <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>{props.title}</div>}
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
          {items.map((item, idx) => (
            <li key={idx} style={{ paddingLeft: ((item.level || 2) - 1) * 12 }}>
              <a
                href={`#${String(item.anchorId || '').replace(/[^a-zA-Z0-9_-]/g, '')}`}
                onClick={(e) => {
                  if (!(ctx.mode !== 'editor')) {
                    e.preventDefault();
                    return;
                  }
                  const targetId = String(item.anchorId || '').replace(/[^a-zA-Z0-9_-]/g, '');
                  if (targetId && ctx.onNavigate) {
                    e.preventDefault();
                    ctx.onNavigate(`#${targetId}`);
                  }
                }}
                style={{ fontSize: 13, textDecoration: 'none', color: ctx.theme.primary }}
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

export function BackToTopRenderer({ props, resolved, ctx }: TypedBlockRenderProps<BackToTopProps>) {
  const justify = props.align === 'right' ? 'flex-end' : props.align === 'center' ? 'center' : 'flex-start';
  const solid = props.variant === 'solid';
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto', display: 'flex', justifyContent: justify }}>
        <button
          type="button"
          className="cc-btn-target"
          onClick={() => {
            if ((ctx.mode !== 'editor') && typeof window !== 'undefined') {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            height: 36,
            padding: '0 14px',
            borderRadius: resolved.btnRadius,
            border: `1px solid ${solid ? ctx.theme.primary : `${ctx.theme.muted}44`}`,
            background: solid ? ctx.theme.primary : 'transparent',
            color: solid ? '#ffffff' : 'inherit',
            fontSize: 13,
            cursor: 'pointer',
          }}
        >
          <ArrowUp size={14} />
          <span>{props.label || 'Back to top'}</span>
        </button>
      </div>
    </div>
  );
}

export function SkipLinkRenderer({ props, resolved, ctx }: TypedBlockRenderProps<SkipLinkProps>) {
  const targetId = String(props.targetId || 'main-content').replace(/[^a-zA-Z0-9_-]/g, '') || 'main-content';
  return (
    <div className={resolved.surfaceClassName} style={resolved.domWrap}>
      <div style={{ maxWidth: ctx.theme.maxWidth, margin: '0 auto' }}>
        <a
          href={`#${targetId}`}
          onClick={(e) => {
            if (!(ctx.mode !== 'editor')) {
              e.preventDefault();
            } else if (ctx.onNavigate) {
              e.preventDefault();
              ctx.onNavigate(`#${targetId}`);
            }
          }}
          style={{
            display: 'inline-block',
            padding: '6px 12px',
            borderRadius: 6,
            border: `1px solid ${ctx.theme.primary}`,
            fontSize: 12.5,
            color: ctx.theme.primary,
            textDecoration: 'none',
          }}
        >
          {props.label || 'Skip to main content'}
        </a>
      </div>
    </div>
  );
}
