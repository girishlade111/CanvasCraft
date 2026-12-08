"use client";

import { blockRegistry } from '@/editor/registry';
import {
  useEditorActions,
  useEditorDevice,
  useSelectedBlock,
} from '@/editor/selectors/use-editor-selectors';
import { resolveResponsiveStyles } from '@/editor/rendering/style-resolver';
import {
  InspectorCheckboxField,
  InspectorColorField,
  InspectorNumberField,
  InspectorSection,
  InspectorSegmentedField,
  InspectorTextField,
} from '@/editor/inspector/field-controls';
import { SchemaInspector } from '@/editor/inspector/schema-inspector';
import type { AnimationType, HoverEffectType } from '@/lib/editor-types';

export default function StylePanel() {
  const block = useSelectedBlock();
  const device = useEditorDevice();
  const { updateBlock, updateBlockProps, updateBlockStyles, openMediaLibrary } = useEditorActions();

  if (!block) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 text-center">
        <p className="text-[13px] leading-[1.5] text-subtle">
          Select a block on the canvas, or switch to Layers / AI Copilot above.
        </p>
      </div>
    );
  }

  const activeStyles = resolveResponsiveStyles(block, device);
  const blockLabel = blockRegistry.has(block.type)
    ? blockRegistry.require(block.type).displayName
    : block.type;

  const setAnim = (key: string, value: unknown) => {
    updateBlock(block.id, {
      animation: {
        type: block.animation?.type || 'none',
        durationMs: block.animation?.durationMs || 450,
        delayMs: block.animation?.delayMs || 0,
        hover: block.animation?.hover || 'none',
        [key]: value,
      },
    });
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="flex items-center justify-between border-b border-rule px-3.5 py-2.5">
        <span className="text-[13px] font-medium text-ink">{blockLabel}</span>
        <span className="rounded bg-soft px-1.5 py-0.5 text-[10px] font-medium text-brand">
          {device.toUpperCase()}
        </span>
      </div>

      <InspectorSection title="Content">
        <SchemaInspector
          block={block}
          onChangeProps={(patch) => {
            const res = updateBlockProps(block.id, patch);
            return res.ok;
          }}
          onOpenMedia={openMediaLibrary}
        />
      </InspectorSection>

      <InspectorSection title={`Spacing & Style (${device})`}>
        <InspectorTextField
          label="Padding"
          value={String(activeStyles.padding || '')}
          onChange={(v) => updateBlockStyles(block.id, { padding: v })}
          placeholder="48px 24px"
        />
        <InspectorTextField
          label="Margin"
          value={String(activeStyles.margin || '')}
          onChange={(v) => updateBlockStyles(block.id, { margin: v })}
          placeholder="0 auto"
        />
        <InspectorColorField
          label="Background"
          value={String(activeStyles.background || 'transparent')}
          onChange={(v) => updateBlockStyles(block.id, { background: v })}
        />
        <InspectorColorField
          label="Text colour"
          value={String(activeStyles.color || '')}
          onChange={(v) => updateBlockStyles(block.id, { color: v })}
        />
        <InspectorTextField
          label="Font size"
          value={String(activeStyles.fontSize || '')}
          onChange={(v) => updateBlockStyles(block.id, { fontSize: v })}
          placeholder="16px"
        />
        <InspectorTextField
          label="Border"
          value={String(activeStyles.border || '')}
          onChange={(v) => updateBlockStyles(block.id, { border: v })}
          placeholder="1px solid #e5e7eb"
        />
        <InspectorSegmentedField
          label="Alignment"
          value={String(activeStyles.textAlign || 'left')}
          options={[
            { value: 'left', label: 'Left' },
            { value: 'center', label: 'Center' },
            { value: 'right', label: 'Right' },
          ]}
          onChange={(v) => updateBlockStyles(block.id, { textAlign: v as 'left' | 'center' | 'right' })}
        />
        <div className="space-y-1.5 pt-1">
          <InspectorCheckboxField
            label="Hide on Desktop"
            checked={!!block.hiddenOnDesktop}
            onChange={(checked) => updateBlock(block.id, { hiddenOnDesktop: checked })}
          />
          <InspectorCheckboxField
            label="Hide on Tablet"
            checked={!!block.hiddenOnTablet}
            onChange={(checked) => updateBlock(block.id, { hiddenOnTablet: checked })}
          />
          <InspectorCheckboxField
            label="Hide on Mobile"
            checked={!!block.hiddenOnMobile}
            onChange={(checked) => updateBlock(block.id, { hiddenOnMobile: checked })}
          />
        </div>
      </InspectorSection>

      <InspectorSection title="Animation & Hover">
        <InspectorSegmentedField
          label="Entrance Motion"
          value={block.animation?.type || 'none'}
          options={[
            { value: 'none', label: 'None' },
            { value: 'fade-in', label: 'Fade' },
            { value: 'fade-up', label: 'Fade Up' },
            { value: 'reveal-scroll', label: 'Scroll Reveal' },
          ]}
          onChange={(v) => setAnim('type', v as AnimationType)}
        />
        <InspectorSegmentedField
          label="Hover Effect"
          value={block.animation?.hover || 'none'}
          options={[
            { value: 'none', label: 'None' },
            { value: 'lift', label: 'Lift' },
            { value: 'scale', label: 'Scale' },
            { value: 'glow', label: 'Glow' },
          ]}
          onChange={(v) => setAnim('hover', v as HoverEffectType)}
        />
        <InspectorNumberField
          label="Duration (ms)"
          min={0}
          max={10000}
          step={50}
          value={block.animation?.durationMs || 450}
          onChange={(v) => setAnim('durationMs', v)}
        />
      </InspectorSection>
    </div>
  );
}
