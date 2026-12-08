"use client";

import { Copy, Eye, EyeOff, Lock, Trash2, Unlock } from 'lucide-react';
import { blockRegistry } from '@/editor/registry';
import {
  useActiveBlocks,
  useEditorActions,
  useEditorDevice,
  useEditorSelector,
  useSelectedBlock,
  useSelectedIds,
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
import { getBlockResizeCapability } from '@/editor/canvas/resize/resize-capabilities';
import { isBlockLocked, isBlockOrAncestorLocked } from '@/editor/canvas/selection/selection-engine';
import type { AnimationType, EditorComponent, HoverEffectType } from '@/lib/editor-types';

export default function StylePanel() {
  const block = useSelectedBlock();
  const selectedIds = useSelectedIds();
  const activeBlocks = useActiveBlocks();
  const blockIndex = useEditorSelector((s) => s.document.blockIndex);
  const device = useEditorDevice();
  const {
    updateBlock,
    updateBlockProps,
    updateBlockStyles,
    openMediaLibrary,
    removeBlocks,
    duplicateBlocks,
    setBlocksLocked,
    setBlocksHiddenOnDevice,
    clearSelection,
  } = useEditorActions();

  if (selectedIds.length > 1) {
    const selectedBlocks = selectedIds
      .map((id) => blockIndex.get(id))
      .filter((b): b is EditorComponent => Boolean(b));
    const allLocked = selectedBlocks.length > 0 && selectedBlocks.every((b) => isBlockLocked(b));
    const anyHidden = selectedBlocks.some((b) =>
      device === 'mobile' ? b.hiddenOnMobile : device === 'tablet' ? b.hiddenOnTablet : b.hiddenOnDesktop
    );

    const sharedValue = (pick: (b: EditorComponent) => unknown): string => {
      if (!selectedBlocks.length) return '';
      const first = String(pick(selectedBlocks[0]) ?? '');
      const same = selectedBlocks.every((b) => String(pick(b) ?? '') === first);
      return same ? first : '';
    };
    const sharedPlaceholder = (pick: (b: EditorComponent) => unknown, fallback: string): string => {
      if (!selectedBlocks.length) return fallback;
      const first = String(pick(selectedBlocks[0]) ?? '');
      const same = selectedBlocks.every((b) => String(pick(b) ?? '') === first);
      return same ? fallback : 'Mixed values';
    };

    const applyBatchStyle = (patch: Record<string, string>) => {
      for (const b of selectedBlocks) {
        if (!isBlockOrAncestorLocked(activeBlocks, b.id)) {
          updateBlockStyles(b.id, patch);
        }
      }
    };

    return (
      <div className="flex-1 overflow-auto">
        <div className="flex items-center justify-between border-b border-rule px-3.5 py-2.5">
          <div>
            <span className="text-[13px] font-medium text-ink">{selectedBlocks.length} elements selected</span>
            <p className="text-[11px] text-subtle">Multi-selection ({device.toUpperCase()})</p>
          </div>
          <button
            type="button"
            onClick={clearSelection}
            className="rounded border border-line px-2 py-0.5 text-[11px] text-subtle hover:text-ink"
          >
            Clear
          </button>
        </div>

        <InspectorSection title="Selection Actions">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => duplicateBlocks(selectedIds)}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-2 text-[12px] text-ink hover:bg-raised"
            >
              <Copy className="h-3.5 w-3.5" /> Duplicate
            </button>
            <button
              type="button"
              onClick={() => removeBlocks(selectedIds)}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-2 text-[12px] text-negative hover:bg-raised"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
            <button
              type="button"
              onClick={() => setBlocksLocked(selectedIds, !allLocked)}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-2 text-[12px] text-ink hover:bg-raised"
            >
              {allLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              {allLocked ? 'Unlock all' : 'Lock all'}
            </button>
            <button
              type="button"
              onClick={() => setBlocksHiddenOnDevice(selectedIds, device, !anyHidden)}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-2 text-[12px] text-ink hover:bg-raised"
            >
              {anyHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              {anyHidden ? `Show (${device})` : `Hide (${device})`}
            </button>
          </div>
        </InspectorSection>

        <InspectorSection title={`Shared Style (${device})`}>
          <InspectorTextField
            label="Padding"
            value={sharedValue((b) => resolveResponsiveStyles(b, device).padding)}
            placeholder={sharedPlaceholder((b) => resolveResponsiveStyles(b, device).padding, '24px')}
            onChange={(v) => applyBatchStyle({ padding: v })}
          />
          <InspectorTextField
            label="Max Width"
            value={sharedValue((b) => resolveResponsiveStyles(b, device).maxWidth)}
            placeholder={sharedPlaceholder((b) => resolveResponsiveStyles(b, device).maxWidth, 'auto')}
            onChange={(v) => applyBatchStyle({ maxWidth: v })}
          />
        </InspectorSection>

        <div className="px-3.5 py-3">
          <p className="text-[11px] font-medium text-subtle">Selected types</p>
          <ul className="mt-1.5 space-y-1">
            {selectedBlocks.map((b) => (
              <li key={b.id} className="flex items-center justify-between text-[11px] text-ink">
                <span>{blockRegistry.has(b.type) ? blockRegistry.require(b.type).displayName : b.type}</span>
                {isBlockLocked(b) && <Lock className="h-3 w-3 text-amber-600" />}
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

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
  const selfLocked = isBlockLocked(block);
  const locked = isBlockOrAncestorLocked(activeBlocks, block.id);
  const resizeCap = getBlockResizeCapability(block.type);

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
        <div className="flex items-center gap-1.5">
          <span className="text-[13px] font-medium text-ink">{blockLabel}</span>
          {locked && <Lock className="h-3.5 w-3.5 text-amber-600" aria-label="Locked" />}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setBlocksLocked([block.id], !selfLocked)}
            title={selfLocked ? 'Unlock block' : 'Lock block'}
            className="rounded border border-line px-1.5 py-0.5 text-[10px] text-subtle hover:text-ink"
          >
            {selfLocked ? 'Unlock' : 'Lock'}
          </button>
          <span className="rounded bg-soft px-1.5 py-0.5 text-[10px] font-medium text-brand">
            {device.toUpperCase()}
          </span>
        </div>
      </div>

      {locked && (
        <div className="border-b border-amber-200 bg-amber-50 px-3.5 py-2 text-[11px] text-amber-950">
          {selfLocked
            ? 'This element is locked. Unlock it to edit properties, resize, or move.'
            : 'Locked by a parent container. Unlock the parent container to edit.'}
        </div>
      )}

      <div className={locked ? 'pointer-events-none opacity-60' : ''}>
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

        {resizeCap.resizable && (
          <InspectorSection title={`Dimensions (${device})`}>
            {resizeCap.supportsWidth && resizeCap.widthStyleKey && (
              <InspectorTextField
                label={resizeCap.widthStyleKey === 'maxWidth' ? 'Max Width' : 'Width'}
                value={String(activeStyles[resizeCap.widthStyleKey] || '')}
                onChange={(v) => updateBlockStyles(block.id, { [resizeCap.widthStyleKey!]: v })}
                placeholder="auto"
              />
            )}
            {resizeCap.supportsHeight && resizeCap.heightStyleKey && (
              <InspectorTextField
                label={resizeCap.heightStyleKey === 'minHeight' ? 'Min Height' : 'Height'}
                value={String(activeStyles[resizeCap.heightStyleKey] || '')}
                onChange={(v) => updateBlockStyles(block.id, { [resizeCap.heightStyleKey!]: v })}
                placeholder="auto"
              />
            )}
          </InspectorSection>
        )}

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
    </div>
  );
}
