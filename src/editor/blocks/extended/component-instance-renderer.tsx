"use client";

import type { ComponentInstanceProps } from '@/lib/editor-types';
import type { TypedBlockRenderProps } from '@/editor/rendering/render-contract';
import { resolveComponentInstance } from '@/editor/components/component-resolver';
import { resolveBlockStyle } from '@/editor/rendering/style-resolver';

export function ComponentInstanceRenderer({
  block,
  resolved,
  ctx,
}: TypedBlockRenderProps<ComponentInstanceProps>) {
  const project = ctx.project;
  const ref = block.componentInstance;
  if (!project || !ref) {
    return (
      <div className={resolved.surfaceClassName} style={resolved.domWrap}>
        <div style={{ padding: 14, border: '1px dashed rgba(100,116,139,0.45)', borderRadius: 8, fontSize: 12, opacity: 0.75 }}>
          Empty component instance (no definition linked).
        </div>
      </div>
    );
  }

  const res = resolveComponentInstance(project, block);
  if (!res.ok || res.missingDefinition || res.cycleDetected) {
    return (
      <div className={resolved.surfaceClassName} style={resolved.domWrap} role="status">
        <div style={{ padding: 14, border: '1px dashed rgba(217,119,6,0.6)', borderRadius: 8, background: 'rgba(254,243,199,0.35)', fontSize: 12 }}>
          {res.cycleDetected
            ? `Circular component reference prevented (${ref.definitionId}).`
            : res.depthExceeded
              ? `Component nesting limit reached (${ref.definitionId}).`
              : `Missing component definition (${ref.definitionId}). Original instance data preserved.`}
        </div>
      </div>
    );
  }

  return (
    <div
      className={resolved.surfaceClassName}
      data-cc-component-instance={block.id}
      data-cc-component-def={res.definitionId}
      style={resolved.domWrap}
    >
      {ctx.mode === 'editor' && res.definition && (
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '2px 8px',
            marginBottom: 4,
            borderRadius: 4,
            background: 'rgba(139, 92, 246, 0.1)',
            color: '#6d28d9',
            fontSize: 10,
            fontWeight: 600,
          }}
        >
          <span>Component: {res.definition.name}</span>
          {res.activeVariant && <span>({res.activeVariant.name})</span>}
        </div>
      )}
      {res.blocks.map((resolvedChild) => {
        const childResolved = resolveBlockStyle({
          block: resolvedChild,
          theme: ctx.theme,
          project: ctx.project,
          device: ctx.device,
          mode: ctx.mode,
          forcedState: 'normal',
          inlineFallback: ctx.inlineFallback,
        });
        if (ctx.mode !== 'editor' && (childResolved.hidden || childResolved.wrap.display === 'none')) {
          return null;
        }
        return (
          <div key={resolvedChild.id} style={childResolved.itemWrap}>
            {ctx.renderChild(resolvedChild)}
          </div>
        );
      })}
    </div>
  );
}
