"use client";

import type React from 'react';
import { useEffect, useRef } from 'react';
import type { LinkItem } from '@/lib/editor-types';
import { sanitizeLinkUrl } from '@/lib/sanitize';
import type { RenderRuntimeContext } from '@/editor/rendering/render-contract';
import { resolveBlockStyle } from '@/editor/rendering/style-resolver';

export const LINK_CLASS = 'underline-offset-4 hover:opacity-70';

const CONTAINER_LAYOUT_KEYS = new Set([
  'display',
  'flexDirection',
  'flexWrap',
  'justifyContent',
  'alignItems',
  'alignContent',
  'justifyItems',
  'gap',
  'rowGap',
  'columnGap',
  'gridTemplateColumns',
  'gridTemplateRows',
  'gridAutoColumns',
  'gridAutoRows',
  'gridAutoFlow',
]);

export function splitContainerLayoutStyles(domWrap: React.CSSProperties): {
  outer: React.CSSProperties;
  innerLayout: React.CSSProperties;
} {
  const outer: Record<string, unknown> = {};
  const innerLayout: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(domWrap)) {
    if (CONTAINER_LAYOUT_KEYS.has(k)) {
      if (k === 'display' && (v === 'none' || v === 'contents')) outer[k] = v;
      else innerLayout[k] = v;
    } else {
      outer[k] = v;
    }
  }
  return {
    outer: outer as React.CSSProperties,
    innerLayout: innerLayout as React.CSSProperties,
  };
}

const TYPOGRAPHY_KEYS = new Set([
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'lineHeight',
  'letterSpacing',
  'wordSpacing',
  'textAlign',
  'textTransform',
  'textDecorationLine',
  'textDecorationStyle',
  'textDecorationColor',
  'whiteSpace',
  'overflowWrap',
  'wordBreak',
  'textOverflow',
  'textIndent',
  'textShadow',
  'color',
]);

export function pickTypographyStyles(wrap: React.CSSProperties): React.CSSProperties {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(wrap)) {
    if (TYPOGRAPHY_KEYS.has(k) && v !== undefined) out[k] = v;
  }
  return out as React.CSSProperties;
}

const BUTTON_TARGET_STYLE_KEYS = new Set([
  'background', 'backgroundColor', 'backgroundImage', 'backgroundSize', 'backgroundPosition',
  'backgroundRepeat', 'color', 'border', 'borderWidth', 'borderStyle', 'borderColor',
  'borderTopWidth', 'borderTopStyle', 'borderTopColor', 'borderRightWidth', 'borderRightStyle',
  'borderRightColor', 'borderBottomWidth', 'borderBottomStyle', 'borderBottomColor',
  'borderLeftWidth', 'borderLeftStyle', 'borderLeftColor', 'borderRadius',
  'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius',
  'boxShadow', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing',
  'textTransform', 'textDecorationLine', 'padding', 'paddingTop', 'paddingRight', 'paddingBottom',
  'paddingLeft', 'opacity', 'transform', 'transition', 'filter', 'cursor',
]);

export function splitButtonTargetStyles(domWrap: React.CSSProperties): {
  outer: React.CSSProperties;
  target: React.CSSProperties;
} {
  const outer: Record<string, unknown> = {};
  const target: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(domWrap)) {
    if (BUTTON_TARGET_STYLE_KEYS.has(k)) target[k] = v;
    else outer[k] = v;
  }
  return {
    outer: outer as React.CSSProperties,
    target: target as React.CSSProperties,
  };
}

export function SmartLink({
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
        if (
          onNavigate &&
          safeHref !== '#' &&
          !safeHref.startsWith('http') &&
          !safeHref.startsWith('mailto:') &&
          !safeHref.startsWith('tel:')
        ) {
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

export function EditableText({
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
  const elRef = useRef<HTMLElement | null>(null);
  const focusedRef = useRef(false);

  // Sync external updates only when user is not actively typing in this node
  // so cursor selection is never jumped.
  useEffect(() => {
    const el = elRef.current;
    if (!el || !editable || focusedRef.current) return;
    if (el.textContent !== value) {
      el.textContent = value;
    }
  }, [value, editable]);

  if (!editable || !onCommit) {
    return (
      <Tag className={className} style={style}>
        {value}
      </Tag>
    );
  }

  return (
    <Tag
      ref={elRef as React.RefObject<never>}
      contentEditable
      suppressContentEditableWarning
      className={`${className || ''} rounded-sm outline-none focus:ring-1 focus:ring-brand/50`}
      style={style}
      onClick={(e) => e.stopPropagation()}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          if (elRef.current) elRef.current.textContent = value;
          e.currentTarget.blur();
          return;
        }
        if (e.key === 'Enter' && tag !== 'p' && tag !== 'blockquote') {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => {
        focusedRef.current = false;
        const next = e.currentTarget.textContent ?? '';
        if (next !== value) onCommit(next);
      }}
    >
      {value}
    </Tag>
  );
}

export function ContainerChildren({
  childrenIds,
  ctx,
}: {
  childrenIds: RenderRuntimeContext['renderChild'] extends (c: infer C) => unknown ? C[] : never;
  ctx: RenderRuntimeContext;
}) {
  const isEditorMode = ctx.mode === 'editor';
  if (childrenIds.length === 0) {
    if (!isEditorMode) return null;
    return (
      <div
        style={{
          border: '1px dashed rgba(100,116,139,0.4)',
          borderRadius: 6,
          padding: '18px 12px',
          textAlign: 'center',
          fontSize: 12,
          opacity: 0.7,
        }}
      >
        Drop child blocks here
      </div>
    );
  }

  return (
    <>
      {childrenIds.map((child) => {
        const isChildSelected = Boolean(
          ctx.selectedId === child.id || ctx.selectedIds?.includes(child.id)
        );
        const childLocked = Boolean(child.locked || child.lockedBy);
        const canDragChild = isEditorMode && !ctx.interactionDisabled && !childLocked;
        const childResolved = resolveBlockStyle({
          block: child,
          theme: ctx.theme,
          project: ctx.project,
          device: ctx.device,
          mode: ctx.mode,
          forcedState: isEditorMode && ctx.selectedId === child.id ? ctx.forcedPseudoState : 'normal',
          inlineFallback: ctx.inlineFallback,
        });
        if (!isEditorMode && (childResolved.hidden || childResolved.wrap.display === 'none')) {
          return null;
        }
        return (
          <div
            key={child.id}
            data-cc-block-id={child.id}
            data-cc-selected={isChildSelected ? 'true' : undefined}
            style={childResolved.itemWrap}
            draggable={canDragChild}
            onDragStart={(e) => {
              if (!canDragChild) {
                e.preventDefault();
                return;
              }
              e.stopPropagation();
              ctx.onDragStartBlock?.(child.id, e);
            }}
            onDragEnd={() => ctx.onDragEndBlock?.()}
            onClick={(e) => {
              if (isEditorMode && !ctx.interactionDisabled && ctx.onSelectBlock) {
                e.stopPropagation();
                ctx.onSelectBlock(child.id, {
                  shiftKey: e.shiftKey,
                  ctrlKey: e.ctrlKey,
                  metaKey: e.metaKey,
                });
              }
            }}
            onContextMenu={(e) => {
              if (isEditorMode && !ctx.interactionDisabled && ctx.onContextMenuBlock) {
                e.preventDefault();
                e.stopPropagation();
                ctx.onContextMenuBlock(child.id, e);
              }
            }}
            className={
              isEditorMode
                ? `relative rounded-md ${
                    !ctx.useExternalOverlays
                      ? isChildSelected
                        ? 'ring-2 ring-brand'
                        : 'hover:ring-1 hover:ring-control'
                      : ''
                  }`
                : ''
            }
          >
            {ctx.renderChild(child)}
          </div>
        );
      })}
    </>
  );
}
