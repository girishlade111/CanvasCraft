"use client";

import type React from 'react';
import type {
  ArticleProps,
  AsideProps,
  CardProps,
  MainContentProps,
  ScrollContainerProps,
  SectionProps,
  SidebarLayoutProps,
  SlotProps,
  SplitLayoutProps,
  StackProps,
  StickyContainerProps,
} from '@/lib/editor-types';
import type { TypedBlockRenderProps } from '@/editor/rendering/render-contract';
import { ContainerChildren, splitContainerLayoutStyles } from '@/editor/blocks/shared';
import { sanitizeCssValue } from '@/lib/sanitize';

function wrapContainerDropHandlers(
  blockId: string,
  ctx: TypedBlockRenderProps<unknown>['ctx']
) {
  const isEditorMode = ctx.mode === 'editor';
  return {
    onDragOver: isEditorMode
      ? (e: React.DragEvent) => {
          e.preventDefault();
          e.stopPropagation();
          ctx.onDragOverContainer?.(blockId, e);
        }
      : undefined,
    onDrop: isEditorMode
      ? (e: React.DragEvent) => {
          e.preventDefault();
          e.stopPropagation();
          ctx.onDropInContainer?.(blockId, e);
        }
      : undefined,
  };
}

export function SectionRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<SectionProps>) {
  const { outer, innerLayout } = splitContainerLayoutStyles(resolved.domWrap);
  const maxW = sanitizeCssValue(props.maxWidth || `${ctx.theme.maxWidth}px`, `${ctx.theme.maxWidth}px`);
  return (
    <section
      aria-label={props.ariaLabel || undefined}
      className={resolved.surfaceClassName}
      style={{ ...outer, ...(props.paddingY ? { paddingTop: props.paddingY, paddingBottom: props.paddingY } : {}) }}
      {...wrapContainerDropHandlers(block.id, ctx)}
    >
      <div className="cc-layout-target" style={{ maxWidth: maxW, margin: '0 auto', ...innerLayout }}>
        <ContainerChildren childrenIds={block.children || []} ctx={ctx} />
      </div>
    </section>
  );
}

export function MainContentRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<MainContentProps>) {
  const { outer, innerLayout } = splitContainerLayoutStyles(resolved.domWrap);
  const safeId = (props.idAttr || 'main-content').replace(/[^a-zA-Z0-9_-]/g, '') || 'main-content';
  const maxW = sanitizeCssValue(props.maxWidth || `${ctx.theme.maxWidth}px`, `${ctx.theme.maxWidth}px`);
  return (
    <main
      id={safeId}
      className={resolved.surfaceClassName}
      style={outer}
      {...wrapContainerDropHandlers(block.id, ctx)}
    >
      <div className="cc-layout-target" style={{ maxWidth: maxW, margin: '0 auto', ...innerLayout }}>
        <ContainerChildren childrenIds={block.children || []} ctx={ctx} />
      </div>
    </main>
  );
}

export function ArticleRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<ArticleProps>) {
  const { outer, innerLayout } = splitContainerLayoutStyles(resolved.domWrap);
  const maxW = sanitizeCssValue(props.maxWidth || '760px', '760px');
  return (
    <article
      aria-label={props.ariaLabel || undefined}
      className={resolved.surfaceClassName}
      style={outer}
      {...wrapContainerDropHandlers(block.id, ctx)}
    >
      <div className="cc-layout-target" style={{ maxWidth: maxW, margin: '0 auto', ...innerLayout }}>
        <ContainerChildren childrenIds={block.children || []} ctx={ctx} />
      </div>
    </article>
  );
}

export function AsideRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<AsideProps>) {
  const { outer, innerLayout } = splitContainerLayoutStyles(resolved.domWrap);
  const width = sanitizeCssValue(props.width || '100%', '100%');
  return (
    <aside
      aria-label={props.ariaLabel || undefined}
      className={resolved.surfaceClassName}
      style={{ ...outer, width }}
      {...wrapContainerDropHandlers(block.id, ctx)}
    >
      <div className="cc-layout-target" style={innerLayout}>
        <ContainerChildren childrenIds={block.children || []} ctx={ctx} />
      </div>
    </aside>
  );
}

export function StackRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<StackProps>) {
  const { outer, innerLayout } = splitContainerLayoutStyles(resolved.domWrap);
  const flexDir = props.direction === 'horizontal' ? 'row' : 'column';
  const layout: React.CSSProperties = {
    display: 'flex',
    flexDirection: flexDir,
    gap: sanitizeCssValue(props.gap || '16px', '16px'),
    alignItems: sanitizeCssValue(props.align || 'stretch', 'stretch'),
    justifyContent: sanitizeCssValue(props.justify || 'flex-start', 'flex-start'),
    flexWrap: props.wrap ? 'wrap' : 'nowrap',
    ...innerLayout,
  };
  return (
    <div className={resolved.surfaceClassName} style={outer} {...wrapContainerDropHandlers(block.id, ctx)}>
      <div className="cc-layout-target" style={layout}>
        <ContainerChildren childrenIds={block.children || []} ctx={ctx} />
      </div>
    </div>
  );
}

export function SplitLayoutRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<SplitLayoutProps>) {
  const { outer, innerLayout } = splitContainerLayoutStyles(resolved.domWrap);
  const ratioMap: Record<SplitLayoutProps['ratio'], string> = {
    '30/70': '3fr 7fr',
    '40/60': '4fr 6fr',
    '50/50': '1fr 1fr',
    '60/40': '6fr 4fr',
    '70/30': '7fr 3fr',
  };
  const cols = ratioMap[props.ratio || '40/60'] || '4fr 6fr';
  const gridCols = ctx.device === 'mobile' ? '1fr' : cols;
  const layout: React.CSSProperties = {
    display: 'grid',
    gridTemplateColumns: gridCols,
    gap: sanitizeCssValue(props.gap || '32px', '32px'),
    maxWidth: ctx.theme.maxWidth,
    margin: '0 auto',
    ...innerLayout,
  };
  return (
    <div className={resolved.surfaceClassName} style={outer} {...wrapContainerDropHandlers(block.id, ctx)}>
      <div className="cc-layout-target cc-grid-cols" style={layout}>
        <ContainerChildren childrenIds={block.children || []} ctx={ctx} />
      </div>
    </div>
  );
}

export function SidebarLayoutRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<SidebarLayoutProps>) {
  const { outer, innerLayout } = splitContainerLayoutStyles(resolved.domWrap);
  const sbWidth = sanitizeCssValue(props.sidebarWidth || '260px', '260px');
  const cols =
    ctx.device === 'mobile'
      ? '1fr'
      : props.sidebarPosition === 'right'
        ? `minmax(0, 1fr) ${sbWidth}`
        : `${sbWidth} minmax(0, 1fr)`;
  const layout: React.CSSProperties = {
    display: 'grid',
    gridTemplateColumns: cols,
    gap: sanitizeCssValue(props.gap || '28px', '28px'),
    alignItems: 'start',
    maxWidth: ctx.theme.maxWidth,
    margin: '0 auto',
    ...innerLayout,
  };
  return (
    <div className={resolved.surfaceClassName} style={outer} {...wrapContainerDropHandlers(block.id, ctx)}>
      <div className="cc-layout-target cc-grid-cols" style={layout}>
        <ContainerChildren childrenIds={block.children || []} ctx={ctx} />
      </div>
    </div>
  );
}

export function CardRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<CardProps>) {
  const { outer, innerLayout } = splitContainerLayoutStyles(resolved.domWrap);
  const shadow =
    props.elevation === 'crisp'
      ? '0 8px 24px rgba(15,23,42,0.12)'
      : props.elevation === 'soft'
        ? '0 2px 12px rgba(15,23,42,0.06)'
        : undefined;
  return (
    <div
      className={`${resolved.surfaceClassName} ${props.interactiveHover ? 'cc-hover-lift' : ''}`}
      style={{
        border: props.bordered !== false ? `1px solid ${ctx.theme.border || 'rgba(148,163,184,0.35)'}` : undefined,
        boxShadow: shadow,
        borderRadius: resolved.radius,
        ...outer,
      }}
      {...wrapContainerDropHandlers(block.id, ctx)}
    >
      <div className="cc-layout-target" style={innerLayout}>
        <ContainerChildren childrenIds={block.children || []} ctx={ctx} />
      </div>
    </div>
  );
}

export function StickyContainerRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<StickyContainerProps>) {
  const { outer, innerLayout } = splitContainerLayoutStyles(resolved.domWrap);
  return (
    <div
      className={resolved.surfaceClassName}
      style={{
        position: 'sticky',
        top: Number.isFinite(Number(props.topOffset)) ? Number(props.topOffset) : 24,
        zIndex: Number.isFinite(Number(props.zIndex)) ? Math.min(30, Number(props.zIndex)) : 10,
        ...outer,
      }}
      {...wrapContainerDropHandlers(block.id, ctx)}
    >
      <div className="cc-layout-target" style={innerLayout}>
        <ContainerChildren childrenIds={block.children || []} ctx={ctx} />
      </div>
    </div>
  );
}

export function ScrollContainerRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<ScrollContainerProps>) {
  const { outer, innerLayout } = splitContainerLayoutStyles(resolved.domWrap);
  const horizontal = props.axis === 'horizontal';
  const snap = props.snapType && props.snapType !== 'none'
    ? `${horizontal ? 'x' : 'y'} ${props.snapType}`
    : undefined;
  return (
    <div
      className={resolved.surfaceClassName}
      style={{
        overflowX: horizontal ? 'auto' : 'hidden',
        overflowY: horizontal ? 'hidden' : 'auto',
        maxHeight: horizontal ? undefined : sanitizeCssValue(props.maxHeight || '420px', '420px'),
        scrollSnapType: snap,
        ...outer,
      }}
      {...wrapContainerDropHandlers(block.id, ctx)}
    >
      <div
        className="cc-layout-target"
        style={{
          display: horizontal ? 'flex' : 'block',
          gap: horizontal ? 16 : undefined,
          ...innerLayout,
        }}
      >
        <ContainerChildren childrenIds={block.children || []} ctx={ctx} />
      </div>
    </div>
  );
}

export function SlotRenderer({ block, props, resolved, ctx }: TypedBlockRenderProps<SlotProps>) {
  const isEditorMode = ctx.mode === 'editor';
  const children = block.children || [];
  return (
    <div
      data-cc-slot-id={props.slotId || 'slot-main'}
      className={resolved.surfaceClassName}
      style={{
        ...resolved.domWrap,
        ...(isEditorMode && children.length === 0
          ? {
              border: '1px dashed rgba(27,108,128,0.5)',
              borderRadius: 8,
              padding: 14,
              background: 'rgba(27,108,128,0.04)',
            }
          : {}),
      }}
      {...wrapContainerDropHandlers(block.id, ctx)}
    >
      {isEditorMode && (
        <div style={{ fontSize: 10, fontWeight: 600, opacity: 0.7, marginBottom: children.length ? 8 : 0 }}>
          Slot: {props.name || props.slotId || 'Slot'}
        </div>
      )}
      <ContainerChildren childrenIds={children} ctx={ctx} />
    </div>
  );
}
