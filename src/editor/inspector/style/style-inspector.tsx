"use client";

import type React from 'react';
import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Lock,
  RotateCcw,
  Search,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { blockRegistry } from '@/editor/registry';
import { findParentBlockId } from '@/editor/canvas/selection/selection-engine';
import { isBlockLocked, isBlockOrAncestorLocked } from '@/editor/canvas/selection/selection-engine';
import {
  useActiveBlocks,
  useActiveBreakpointId,
  useActiveStyleClassId,
  useActiveStylePseudoState,
  useCanvasViewport,
  useEditingComponentId,
  useEditorActions,
  useEditorSelector,
  useProjectBreakpoints,
  useProjectState,
  useSelectedBlock,
  useSelectedBlockRect,
  useSelectedIds,
} from '@/editor/selectors/use-editor-selectors';
import {
  ComponentInstanceInspector,
  MainComponentModeTools,
  SelectionComponentActionsBar,
} from '@/editor/inspector/components/component-inspector';
import {
  resolveBlockStyleSource,
  resolveResponsiveStyles,
  resolveResponsiveVisibility,
} from '@/editor/rendering/style-resolver';
import { getBlockStyleCapabilities } from '@/editor/styles/registry/css-property-registry';
import { resolveClassStylesForBlock } from '@/editor/styles/classes/style-class-engine';
import {
  copyBlockStylesToClipboard,
  getClipboardStylesMeta,
  hasClipboardStyles,
  resolveClipboardStylesForTarget,
} from '@/editor/canvas/clipboard/block-clipboard';
import {
  getBreakpointWidthRangeLabel,
  isBaseBreakpointId,
} from '@/editor/responsive/breakpoints/breakpoint-engine';
import { BASE_BREAKPOINT_ID } from '@/editor/responsive/types/responsive-types';
import { BreakpointComparisonModal } from '@/editor/inspector/responsive/override-inspector/breakpoint-comparison-modal';
import { ResponsiveVisibilityManager } from '@/editor/inspector/responsive/override-inspector/visibility-manager';
import { ResponsiveLayoutPresetsPanel } from '@/editor/inspector/responsive/responsive-layout/responsive-layout-presets-panel';
import { SchemaInspector } from '@/editor/inspector/schema-inspector';
import {
  ColorTokenControl,
  CssUnitField,
} from '@/editor/inspector/style/controls/style-controls';
import { LayoutSection } from '@/editor/inspector/style/sections/layout-section';
import { SpacingBoxModelSection } from '@/editor/inspector/style/sections/spacing-box-model-section';
import { SizeSection } from '@/editor/inspector/style/sections/size-section';
import { PositionOverflowSection } from '@/editor/inspector/style/sections/position-overflow-section';
import { TypographySection } from '@/editor/inspector/style/sections/typography-section';
import { BackgroundsSection } from '@/editor/inspector/style/sections/backgrounds-section';
import { BordersSection } from '@/editor/inspector/style/sections/borders-section';
import { ShadowsSection } from '@/editor/inspector/style/sections/shadows-section';
import { EffectsSection } from '@/editor/inspector/style/sections/effects-section';
import { TransformsSection } from '@/editor/inspector/style/sections/transforms-section';
import { InteractionsSection } from '@/editor/inspector/style/sections/interactions-section';
import {
  DesignTokensSection,
  StyleClassesSection,
  StylePresetsSection,
} from '@/editor/inspector/style/sections/classes-tokens-presets';
import type {
  StylePseudoState,
  StyleRecord,
  StyleSourceInfo,
} from '@/editor/styles/types/style-types';
import type { StylePatchInput } from '@/editor/inspector/style/types';
import type {
  AnimationType,
  ComponentStyle,
  EditorComponent,
  HoverEffectType,
  PreviewDevice,
} from '@/lib/editor-types';

type TopSubTab = 'style' | 'content' | 'motion' | 'settings';

const PSEUDO_STATES: Array<{ id: StylePseudoState; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'hover', label: 'Hover' },
  { id: 'focus', label: 'Focus' },
  { id: 'focus-visible', label: 'Focus-Vis' },
  { id: 'active', label: 'Active' },
  { id: 'disabled', label: 'Disabled' },
];

function CollapsibleSection({
  title,
  badge,
  open,
  onToggle,
  children,
}: {
  title: string;
  badge?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="border-b border-rule">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full items-center justify-between px-3.5 py-2.5 text-left hover:bg-raised/60"
      >
        <div className="flex items-center gap-1.5">
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 text-subtle" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-subtle" />
          )}
          <span className="text-[12px] font-medium text-ink">{title}</span>
        </div>
        {badge && (
          <span className="rounded bg-soft px-1.5 py-0.5 text-[9px] font-medium text-brand">
            {badge}
          </span>
        )}
      </button>
      {open && <div className="px-3.5 pb-3.5 pt-1">{children}</div>}
    </section>
  );
}

const SECTION_SEARCH_INDEX: Array<{ id: string; title: string; keywords: string }> = [
  { id: 'classes', title: 'Classes & Presets', keywords: 'class style preset card button reusable' },
  { id: 'layout', title: 'Layout (Display / Flex / Grid)', keywords: 'display flex grid direction wrap justify align gap columns rows order grow shrink basis span' },
  { id: 'spacing', title: 'Spacing (Margin & Padding)', keywords: 'margin padding box model spacing top right bottom left' },
  { id: 'size', title: 'Size & Fit', keywords: 'width height min max aspect ratio box sizing object fit position' },
  { id: 'position', title: 'Position & Overflow', keywords: 'position static relative absolute fixed sticky top right bottom left z-index overflow isolation' },
  { id: 'typography', title: 'Typography', keywords: 'font family size weight line height letter spacing word color align transform underline italic text shadow wrap' },
  { id: 'backgrounds', title: 'Backgrounds & Gradients', keywords: 'background color image linear radial conic gradient stops blend' },
  { id: 'borders', title: 'Borders & Radius', keywords: 'border width style color radius corner outline' },
  { id: 'shadows', title: 'Shadows', keywords: 'box shadow inset elevation blur spread' },
  { id: 'effects', title: 'Effects & Filters', keywords: 'opacity blend mode filter blur brightness contrast grayscale saturate sepia hue invert backdrop' },
  { id: 'transforms', title: 'Transforms', keywords: 'transform translate move rotate scale skew perspective origin' },
  { id: 'tokens', title: 'Design Tokens', keywords: 'token variable theme color spacing radius font' },
];

export function StyleInspector() {
  const project = useProjectState();
  const block = useSelectedBlock();
  const selectedIds = useSelectedIds();
  const activeBlocks = useActiveBlocks();
  const blockIndex = useEditorSelector((s) => s.document.blockIndex);
  const activeBreakpointId = useActiveBreakpointId();
  const breakpoints = useProjectBreakpoints();
  const viewport = useCanvasViewport();
  const activeStylePseudoState = useActiveStylePseudoState();
  const activeStyleClassId = useActiveStyleClassId();
  const selectedBlockRect = useSelectedBlockRect();
  const pseudoState = activeStylePseudoState;
  const actions = useEditorActions();
  const editingComponentId = useEditingComponentId();
  const editingDefinition = useMemo(
    () =>
      editingComponentId
        ? (project.componentDefinitions || []).find((d) => d.id === editingComponentId) ?? null
        : null,
    [editingComponentId, project.componentDefinitions]
  );

  const activeBreakpoint = useMemo(
    () => breakpoints.find((bp) => bp.id === activeBreakpointId),
    [activeBreakpointId, breakpoints]
  );
  const breakpointLabel = isBaseBreakpointId(activeBreakpointId)
    ? 'Desktop (Base)'
    : activeBreakpoint?.name || activeBreakpointId;
  const device: PreviewDevice =
    activeBreakpointId === 'mobile' || activeBreakpointId === 'tablet'
      ? activeBreakpointId
      : 'desktop';

  const [subTab, setSubTab] = useState<TopSubTab>('style');
  const [searchQuery, setSearchQuery] = useState('');
  const [pasteFeedback, setPasteFeedback] = useState<string | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [confirmResetBp, setConfirmResetBp] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    classes: true,
    layout: true,
    spacing: true,
    size: true,
    position: false,
    typography: true,
    backgrounds: false,
    borders: false,
    shadows: false,
    effects: false,
    transforms: false,
    tokens: false,
  });

  const toggleSection = (id: string) =>
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));

  // ---------------------------------------------------------------------------
  // Multi-selection View
  // ---------------------------------------------------------------------------
  if (selectedIds.length > 1) {
    const selectedBlocks = selectedIds
      .map((id) => blockIndex.get(id))
      .filter((b): b is EditorComponent => Boolean(b));
    const allLocked = selectedBlocks.length > 0 && selectedBlocks.every((b) => isBlockLocked(b));
    const anyHidden = selectedBlocks.some(
      (b) => resolveResponsiveVisibility(b, activeBreakpointId, project).hidden
    );

    const sharedValue = (key: string): string => {
      if (!selectedBlocks.length) return '';
      const first = String(
        (resolveResponsiveStyles(selectedBlocks[0], activeBreakpointId, project, pseudoState) as StyleRecord)[key] ?? ''
      );
      const same = selectedBlocks.every(
        (b) =>
          String((resolveResponsiveStyles(b, activeBreakpointId, project, pseudoState) as StyleRecord)[key] ?? '') ===
          first
      );
      return same ? first : '';
    };
    const isMixed = (key: string): boolean => {
      if (selectedBlocks.length <= 1) return false;
      const first = String(
        (resolveResponsiveStyles(selectedBlocks[0], activeBreakpointId, project, pseudoState) as StyleRecord)[key] ?? ''
      );
      return selectedBlocks.some(
        (b) =>
          String((resolveResponsiveStyles(b, activeBreakpointId, project, pseudoState) as StyleRecord)[key] ?? '') !==
          first
      );
    };
    const mixedSource = (key: string): StyleSourceInfo | undefined =>
      isMixed(key)
        ? {
            value: undefined,
            authoredValue: undefined,
            source: 'mixed',
            sourceLabel: 'Mixed',
            isLocalOverride: false,
            isDeviceOverride: false,
            isStateOverride: false,
          }
        : undefined;

    const applyBatch = (patch: StylePatchInput) => {
      actions.updateBlocksStylesBatch(
        selectedIds,
        patch as ComponentStyle,
        activeBreakpointId,
        pseudoState
      );
    };

    const classes = project.styleClasses || [];

    return (
      <div className="flex flex-1 flex-col overflow-auto">
        <div className="flex items-center justify-between border-b border-rule px-3.5 py-2.5">
          <div>
            <span className="text-[13px] font-medium text-ink">{selectedBlocks.length} elements selected</span>
            <p className="text-[11px] text-subtle">
              Multi-selection ({breakpointLabel} - {viewport.viewportWidth}px)
            </p>
          </div>
          <button
            type="button"
            onClick={actions.clearSelection}
            className="rounded border border-line px-2 py-0.5 text-[11px] text-subtle hover:text-ink"
          >
            Clear
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 border-b border-rule px-3.5 py-3">
          <button
            type="button"
            onClick={() => actions.duplicateBlocks(selectedIds)}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-2 text-[12px] text-ink hover:bg-raised"
          >
            <Copy className="h-3.5 w-3.5" /> Duplicate
          </button>
          <button
            type="button"
            onClick={() => actions.removeBlocks(selectedIds)}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-2 text-[12px] text-negative hover:bg-raised"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
          <button
            type="button"
            onClick={() => actions.setBlocksLocked(selectedIds, !allLocked)}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-2 text-[12px] text-ink hover:bg-raised"
          >
            {allLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            {allLocked ? 'Unlock all' : 'Lock all'}
          </button>
          <button
            type="button"
            onClick={() =>
              actions.setBlocksResponsiveVisibility(
                selectedIds,
                activeBreakpointId,
                anyHidden ? 'visible' : 'hidden'
              )
            }
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-2 text-[12px] text-ink hover:bg-raised"
          >
            {anyHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            {anyHidden ? `Show (${breakpointLabel})` : `Hide (${breakpointLabel})`}
          </button>
        </div>

        <SelectionComponentActionsBar
          selectedIds={selectedIds}
          defaultName="Group"
          editingComponentId={editingComponentId}
          locked={allLocked}
          actions={actions}
        />

        <div className="space-y-3 border-b border-rule px-3.5 py-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-ink">
              Batch Style ({breakpointLabel})
            </span>
            {!isBaseBreakpointId(activeBreakpointId) && (
              <button
                type="button"
                onClick={() => {
                  actions.beginTransaction();
                  for (const id of selectedIds) {
                    actions.resetBlockBreakpointOverrides(id, activeBreakpointId);
                  }
                  actions.commitTransaction();
                }}
                className="text-[10px] text-amber-700 hover:underline"
              >
                Reset Overrides
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <CssUnitField
              label="Width"
              propKey="width"
              value={sharedValue('width')}
              placeholder={isMixed('width') ? 'Mixed' : 'auto'}
              source={mixedSource('width')}
              onChange={(v) => applyBatch({ width: v })}
            />
            <CssUnitField
              label="Max Width"
              propKey="maxWidth"
              value={sharedValue('maxWidth')}
              placeholder={isMixed('maxWidth') ? 'Mixed' : 'none'}
              source={mixedSource('maxWidth')}
              onChange={(v) => applyBatch({ maxWidth: v })}
            />
            <CssUnitField
              label="Padding"
              propKey="padding"
              value={sharedValue('padding')}
              placeholder={isMixed('padding') ? 'Mixed' : '0px'}
              source={mixedSource('padding')}
              onChange={(v) => applyBatch({ padding: v })}
            />
            <CssUnitField
              label="Margin"
              propKey="margin"
              value={sharedValue('margin')}
              allowNegative
              placeholder={isMixed('margin') ? 'Mixed' : '0px'}
              source={mixedSource('margin')}
              onChange={(v) => applyBatch({ margin: v })}
            />
            <CssUnitField
              label="Font Size"
              propKey="fontSize"
              value={sharedValue('fontSize')}
              placeholder={isMixed('fontSize') ? 'Mixed' : '16px'}
              source={mixedSource('fontSize')}
              onChange={(v) => applyBatch({ fontSize: v })}
            />
            <CssUnitField
              label="Radius"
              propKey="borderRadius"
              value={sharedValue('borderRadius')}
              placeholder={isMixed('borderRadius') ? 'Mixed' : '8px'}
              source={mixedSource('borderRadius')}
              onChange={(v) => applyBatch({ borderRadius: v })}
            />
          </div>

          <ColorTokenControl
            label="Text Color"
            value={sharedValue('color')}
            placeholder={isMixed('color') ? 'Mixed' : 'inherit'}
            tokens={project.designTokens || []}
            source={mixedSource('color')}
            onChange={(v) => applyBatch({ color: v })}
          />
          <ColorTokenControl
            label="Background Color"
            value={sharedValue('backgroundColor')}
            placeholder={isMixed('backgroundColor') ? 'Mixed' : 'transparent'}
            tokens={project.designTokens || []}
            source={mixedSource('backgroundColor')}
            onChange={(v) => applyBatch({ background: '', backgroundColor: v })}
          />

          <div className="grid grid-cols-2 gap-2">
            <CssUnitField
              label="Border Width"
              propKey="borderWidth"
              value={sharedValue('borderWidth')}
              allowedUnits={['px', 'rem']}
              allowedKeywords={[]}
              min={0}
              max={100}
              placeholder={isMixed('borderWidth') ? 'Mixed' : '0px'}
              source={mixedSource('borderWidth')}
              onChange={(v) => applyBatch({ borderWidth: v, borderStyle: v ? 'solid' : '' })}
            />
            <CssUnitField
              label="Opacity (0-1)"
              propKey="opacity"
              value={sharedValue('opacity')}
              allowedUnits={[]}
              allowedKeywords={[]}
              min={0}
              max={1}
              step={0.1}
              placeholder={isMixed('opacity') ? 'Mixed' : '1'}
              source={mixedSource('opacity')}
              onChange={(v) => applyBatch({ opacity: v })}
            />
          </div>

          {classes.length > 0 && (
            <div className="space-y-1 border-t border-rule pt-2">
              <span className="text-[11px] font-medium text-ink">Assign Shared Class</span>
              <div className="flex flex-wrap gap-1">
                {classes.map((cls) => {
                  const allHave = selectedBlocks.every((b) => b.classNames?.includes(cls.id));
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => actions.assignClassToBlocks(selectedIds, cls.id, !allHave)}
                      className={`rounded border px-2 py-0.5 text-[10px] ${
                        allHave
                          ? 'border-brand bg-soft font-medium text-brand'
                          : 'border-line bg-surface text-subtle hover:text-ink'
                      }`}
                    >
                      .{cls.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="px-3.5 py-3">
          <p className="text-[11px] font-medium text-subtle">Selected elements</p>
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

  // ---------------------------------------------------------------------------
  // Empty Selection View
  // ---------------------------------------------------------------------------
  if (!block) {
    return (
      <div className="flex flex-1 flex-col overflow-auto">
        <div className="border-b border-rule px-4 py-6 text-center">
          <p className="text-[13px] leading-[1.5] text-subtle">
            Select a block on the canvas to edit styles, layout, classes, and content.
          </p>
        </div>
        <div className="p-3.5">
          <div className="mb-2 text-[11px] font-medium text-ink">Project Design Tokens</div>
          <DesignTokensSection
            project={project}
            activeBreakpointId={activeBreakpointId}
            activeBreakpointLabel={breakpointLabel}
            onCreateToken={(n, cat, v) => actions.createDesignToken(n, cat, v)}
            onUpdateToken={(id, p) => actions.updateDesignToken(id, p)}
            onUpdateTokenResponsive={(id, bpId, val) =>
              actions.updateDesignTokenResponsiveValue(id, bpId, val ?? '')
            }
            onDeleteToken={(id, mode) => actions.deleteDesignToken(id, mode)}
          />
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Single Block Selected
  // ---------------------------------------------------------------------------
  const editingClass = activeStyleClassId
    ? (project.styleClasses || []).find((c) => c.id === activeStyleClassId) ?? null
    : null;

  const activeStyles: StyleRecord = editingClass
    ? resolveClassStylesForBlock(
        { ...block, classNames: [editingClass.id] },
        new Map([[editingClass.id, editingClass]]),
        activeBreakpointId,
        pseudoState === 'normal' ? undefined : pseudoState,
        breakpoints
      )
    : (resolveResponsiveStyles(block, activeBreakpointId, project, pseudoState) as StyleRecord);

  const parentId = findParentBlockId(activeBlocks, block.id);
  const parentBlock = parentId ? blockIndex.get(parentId) : undefined;
  const parentStyles = parentBlock
    ? (resolveResponsiveStyles(parentBlock, activeBreakpointId, project) as StyleRecord)
    : undefined;
  const parentDisplay = parentBlock
    ? String(
        parentStyles?.display ||
          (parentBlock.type === 'Container'
            ? 'flex'
            : parentBlock.type === 'Grid' || parentBlock.type === 'Columns'
            ? 'grid'
            : 'block')
      )
    : undefined;

  const capabilities = getBlockStyleCapabilities(block.type);
  const blockLabel = blockRegistry.has(block.type)
    ? blockRegistry.require(block.type).displayName
    : block.type;
  const selfLocked = isBlockLocked(block);
  const locked = isBlockOrAncestorLocked(activeBlocks, block.id);

  const handleStyleChange = (patch: StylePatchInput) => {
    if (editingClass) {
      actions.updateStyleClassStyles(
        editingClass.id,
        patch as ComponentStyle,
        activeBreakpointId,
        pseudoState
      );
    } else {
      actions.updateBlockStyles(block.id, patch as ComponentStyle, activeBreakpointId, pseudoState);
    }
  };

  const handleStylePreview = (patch: StylePatchInput) => {
    actions.beginTransaction();
    actions.setLiveStylePreview({
      blockId: block.id,
      device: activeBreakpointId,
      pseudoState,
      classId: editingClass?.id,
      stylePatch: patch as Record<string, string | number>,
    });
  };

  const handleCommitPreview = (patch: StylePatchInput) => {
    actions.setLiveStylePreview(null);
    if (editingClass) {
      actions.updateStyleClassStyles(
        editingClass.id,
        patch as ComponentStyle,
        activeBreakpointId,
        pseudoState
      );
    } else {
      actions.updateBlockStyles(block.id, patch as ComponentStyle, activeBreakpointId, pseudoState);
    }
    actions.commitTransaction();
  };

  const handleCancelPreview = () => {
    actions.setLiveStylePreview(null);
    actions.cancelTransaction();
  };

  const handleResetKey = (propKey: string) => {
    handleStyleChange({ [propKey]: '' });
  };

  const getSource = (propKey: string, themeDefault?: string | number): StyleSourceInfo =>
    resolveBlockStyleSource(block, propKey, activeBreakpointId, project, pseudoState, themeDefault);

  const sectionProps = {
    block,
    styles: activeStyles,
    device,
    breakpointId: activeBreakpointId,
    breakpointLabel,
    viewportWidth: viewport.viewportWidth,
    pseudoState,
    parentDisplay,
    capabilities,
    tokens: project.designTokens || [],
    measuredRect: selectedBlockRect,
    getSource,
    onChangeStyle: handleStyleChange,
    onPreviewStyle: handleStylePreview,
    onCommitPreview: handleCommitPreview,
    onCancelPreview: handleCancelPreview,
    onResetKey: handleResetKey,
    onOpenMedia: actions.openMediaLibrary,
    onUpdateResponsiveMedia: (entry: Parameters<typeof actions.updateBlockResponsiveMedia>[2]) =>
      actions.updateBlockResponsiveMedia(block.id, activeBreakpointId, entry),
  };

  const matchingSections = searchQuery.trim()
    ? new Set(
        SECTION_SEARCH_INDEX.filter(
          (s) =>
            s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            s.keywords.includes(searchQuery.toLowerCase())
        ).map((s) => s.id)
      )
    : null;

  const isSectionVisible = (id: string) => !matchingSections || matchingSections.has(id);
  const isSectionOpen = (id: string) => Boolean(matchingSections ? matchingSections.has(id) : openSections[id]);

  const setLegacyAnim = (patch: Partial<NonNullable<typeof block.animation>>) => {
    actions.updateBlock(block.id, {
      animation: {
        type: block.animation?.type || 'none',
        durationMs: block.animation?.durationMs || 450,
        delayMs: block.animation?.delayMs || 0,
        hover: block.animation?.hover || 'none',
        ...patch,
      },
    });
  };

  const canPasteStyles = hasClipboardStyles();
  const clipboardMeta = getClipboardStylesMeta();
  const breakpointOverrideCount = editingClass
    ? isBaseBreakpointId(activeBreakpointId)
      ? 0
      : Object.keys(editingClass.responsive?.[activeBreakpointId] || {}).length
    : Object.keys(
        ((activeBreakpointId === BASE_BREAKPOINT_ID
          ? block.styles
          : block.responsive?.[activeBreakpointId]) as Record<string, unknown>) || {}
      ).length;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Selected Block Header */}
      <div className="flex items-center justify-between border-b border-rule px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-[13px] font-medium text-ink">{blockLabel}</span>
          {locked && <Lock className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-label="Locked" />}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title="Copy breakpoint overrides (or Alt+Click for resolved styles)"
            onClick={(e) => {
              const mode = e.altKey ? 'resolved' : 'overrides';
              copyBlockStylesToClipboard(block, {
                project,
                breakpointId: activeBreakpointId,
                copyMode: mode,
                pseudoState,
                sourceStylesOverride: mode === 'resolved' ? (activeStyles as ComponentStyle) : undefined,
                includeClasses: true,
              });
              setPasteFeedback(
                mode === 'resolved'
                  ? `Copied resolved (${breakpointLabel})`
                  : `Copied ${breakpointLabel} overrides`
              );
              window.setTimeout(() => setPasteFeedback(null), 1800);
            }}
            className="rounded border border-line p-1 text-subtle hover:text-ink"
          >
            <Copy className="h-3 w-3" />
          </button>
          <button
            type="button"
            title={
              clipboardMeta
                ? `Paste styles from ${clipboardMeta.sourceBreakpointId || 'base'} into ${breakpointLabel}`
                : 'Paste compatible styles'
            }
            disabled={!canPasteStyles || locked}
            onClick={() => {
              const res = resolveClipboardStylesForTarget(block.type, project);
              if (!res) return;
              actions.beginTransaction();
              actions.updateBlockStyles(block.id, res.patch, activeBreakpointId, pseudoState);
              if (res.classNames?.length) {
                actions.setBlockClassNames(block.id, res.classNames);
              }
              actions.commitTransaction();
              setPasteFeedback(
                res.skipped.length
                  ? `Pasted into ${breakpointLabel} (${res.skipped.length} skipped)`
                  : `Pasted into ${breakpointLabel}`
              );
              window.setTimeout(() => setPasteFeedback(null), 2200);
            }}
            className="rounded border border-line p-1 text-subtle hover:text-ink disabled:opacity-35"
          >
            <ClipboardPaste className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => actions.setBlocksLocked([block.id], !selfLocked)}
            title={selfLocked ? 'Unlock block' : 'Lock block'}
            className="rounded border border-line px-1.5 py-0.5 text-[10px] text-subtle hover:text-ink"
          >
            {selfLocked ? 'Unlock' : 'Lock'}
          </button>
          <span
            title={getBreakpointWidthRangeLabel(breakpoints, activeBreakpointId)}
            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
              isBaseBreakpointId(activeBreakpointId)
                ? 'bg-soft text-brand'
                : 'bg-amber-100 text-amber-900'
            }`}
          >
            {breakpointLabel}
          </span>
        </div>
      </div>

      {/* Responsive Context Strip */}
      <div className="flex flex-wrap items-center justify-between gap-1 border-b border-rule bg-raised/40 px-3.5 py-1.5 text-[10px]">
        <div className="flex items-center gap-1.5 text-subtle">
          <span className="font-mono text-ink">
            {viewport.viewportWidth}x{viewport.viewportHeight}px
          </span>
          <span>({getBreakpointWidthRangeLabel(breakpoints, activeBreakpointId)})</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            className="inline-flex items-center gap-1 rounded border border-line bg-surface px-1.5 py-0.5 text-ink hover:border-brand"
          >
            <Layers className="h-2.5 w-2.5" />
            Compare
          </button>
          {!isBaseBreakpointId(activeBreakpointId) && breakpointOverrideCount > 0 && !locked && (
            <button
              type="button"
              onClick={() => {
                if (!confirmResetBp) {
                  setConfirmResetBp(true);
                  window.setTimeout(() => setConfirmResetBp(false), 3000);
                  return;
                }
                setConfirmResetBp(false);
                if (editingClass) {
                  actions.resetStyleClassBreakpointOverrides(editingClass.id, activeBreakpointId);
                } else {
                  actions.resetBlockBreakpointOverrides(block.id, activeBreakpointId);
                }
              }}
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 ${
                confirmResetBp
                  ? 'border-red-300 bg-red-50 font-medium text-red-700'
                  : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
              }`}
              title={`Reset ${breakpointOverrideCount} overrides for ${breakpointLabel}`}
            >
              <RotateCcw className="h-2.5 w-2.5" />
              {confirmResetBp ? 'Confirm Reset' : `Reset (${breakpointOverrideCount})`}
            </button>
          )}
        </div>
      </div>

      {pasteFeedback && (
        <div className="border-b border-rule bg-soft px-3.5 py-1 text-[10px] font-medium text-brand">
          {pasteFeedback}
        </div>
      )}

      {/* Inspector Sub-Tabs */}
      <div className="grid grid-cols-4 border-b border-rule bg-raised/40 px-2 py-1">
        {(
          [
            ['style', 'Style'],
            ['content', 'Content'],
            ['motion', 'Motion'],
            ['settings', 'Settings'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`h-7 rounded text-[11px] font-medium ${
              subTab === id ? 'bg-surface text-ink shadow-sm' : 'text-subtle hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {locked && (
        <div className="border-b border-amber-200 bg-amber-50 px-3.5 py-2 text-[11px] text-amber-950">
          {selfLocked
            ? 'Element locked. Unlock to edit properties or styles.'
            : 'Locked by parent container. Unlock parent to edit.'}
        </div>
      )}

      {!editingComponentId && block.type !== 'ComponentInstance' && (
        <SelectionComponentActionsBar
          selectedIds={[block.id]}
          defaultName={blockLabel}
          editingComponentId={editingComponentId}
          locked={locked}
          actions={actions}
        />
      )}

      <div className={`flex-1 overflow-auto ${locked ? 'pointer-events-none opacity-60' : ''}`}>
        {editingDefinition && (
          <MainComponentModeTools
            definition={editingDefinition}
            selectedNode={block}
            actions={actions}
          />
        )}
        {!editingDefinition && block.type === 'ComponentInstance' && (
          <ComponentInstanceInspector
            project={project}
            block={block}
            breakpointId={activeBreakpointId}
            locked={locked}
            actions={actions}
          />
        )}
        {subTab === 'style' && (
          <div>
            {/* Target Scope & Pseudo-State Bar */}
            <div className="space-y-2 border-b border-rule bg-raised/30 px-3.5 py-2.5">
              {editingClass ? (
                <div className="flex items-center justify-between rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-[10px] text-emerald-950">
                  <span>
                    Editing shared class <strong>.{editingClass.name}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => actions.setActiveStyleClassId(null)}
                    className="font-medium underline"
                  >
                    Exit Class
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between text-[10px] text-subtle">
                  <span>
                    Target: <strong className="text-ink">Local ({breakpointLabel})</strong>
                  </span>
                  {pseudoState !== 'normal' && (
                    <button
                      type="button"
                      onClick={() => actions.setActiveStylePseudoState('normal')}
                      className="font-medium text-purple-700 hover:underline"
                    >
                      :{pseudoState} active (Reset view)
                    </button>
                  )}
                </div>
              )}

              {/* Pseudo-State Selector */}
              <div className="flex flex-wrap gap-1" role="group" aria-label="Pseudo-state selector">
                {PSEUDO_STATES.map((st) => {
                  const active = pseudoState === st.id;
                  const supported =
                    st.id === 'normal' || capabilities.supportsPseudoStates.includes(st.id);
                  if (!supported) return null;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => actions.setActiveStylePseudoState(st.id)}
                      className={`rounded border px-1.5 py-0.5 text-[10px] ${
                        active
                          ? st.id === 'normal'
                            ? 'border-brand bg-soft font-medium text-brand'
                            : 'border-purple-500 bg-purple-50 font-medium text-purple-800'
                          : 'border-line bg-surface text-subtle hover:text-ink'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>

              {/* Property Search */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-2 h-3 w-3 text-subtle" />
                <input
                  aria-label="Search style properties"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search properties (flex, grid, shadow, filter)..."
                  className="h-7 w-full rounded border border-line bg-surface pl-6 pr-6 text-[11px] outline-none focus:border-brand"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear style search"
                    className="absolute right-1.5 top-1.5 text-subtle hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {isSectionVisible('classes') && (
              <CollapsibleSection
                title="Classes & Presets"
                badge={block.classNames?.length ? `${block.classNames.length}` : undefined}
                open={isSectionOpen('classes')}
                onToggle={() => toggleSection('classes')}
              >
                <div className="space-y-3">
                  <StyleClassesSection
                    project={project}
                    block={block}
                    selectedIds={selectedIds}
                    activeStyleClassId={activeStyleClassId}
                    onSelectEditClass={actions.setActiveStyleClassId}
                    onCreateClass={(name, fromLocal) => {
                      const init = fromLocal ? (block.styles as ComponentStyle) : {};
                      const res = actions.createStyleClass(name, init, [block.id]);
                      if (res.classId) actions.setActiveStyleClassId(res.classId);
                    }}
                    onAssignClass={(cid, assign) =>
                      actions.assignClassToBlocks([block.id], cid, assign)
                    }
                    onRenameClass={(cid, name) => actions.renameStyleClass(cid, name)}
                    onDuplicateClass={(cid) => actions.duplicateStyleClass(cid)}
                    onDeleteClass={(cid, mode) => actions.deleteStyleClass(cid, mode)}
                  />
                  <details className="rounded border border-rule p-2">
                    <summary className="cursor-pointer text-[11px] font-medium text-ink">
                      Style Presets
                    </summary>
                    <div className="mt-2">
                      <StylePresetsSection
                        onApplyPreset={(presetStyles) => {
                          actions.beginTransaction();
                          handleStyleChange(presetStyles);
                          actions.commitTransaction();
                        }}
                      />
                    </div>
                  </details>
                </div>
              </CollapsibleSection>
            )}

            {isSectionVisible('layout') && (
              <CollapsibleSection
                title="Layout"
                badge={activeStyles.display ? String(activeStyles.display) : undefined}
                open={isSectionOpen('layout')}
                onToggle={() => toggleSection('layout')}
              >
                <div className="space-y-3">
                  <LayoutSection {...sectionProps} />
                  <ResponsiveLayoutPresetsPanel
                    project={project}
                    block={block}
                    onApplyPreset={(presetId) =>
                      actions.applyResponsiveLayoutPreset(block.id, presetId)
                    }
                  />
                </div>
              </CollapsibleSection>
            )}

            {isSectionVisible('spacing') && (
              <CollapsibleSection
                title="Spacing"
                open={isSectionOpen('spacing')}
                onToggle={() => toggleSection('spacing')}
              >
                <SpacingBoxModelSection {...sectionProps} />
              </CollapsibleSection>
            )}

            {isSectionVisible('size') && (
              <CollapsibleSection
                title="Size"
                open={isSectionOpen('size')}
                onToggle={() => toggleSection('size')}
              >
                <SizeSection {...sectionProps} />
              </CollapsibleSection>
            )}

            {isSectionVisible('position') && (
              <CollapsibleSection
                title="Position & Overflow"
                badge={activeStyles.position && activeStyles.position !== 'static' ? String(activeStyles.position) : undefined}
                open={isSectionOpen('position')}
                onToggle={() => toggleSection('position')}
              >
                <PositionOverflowSection {...sectionProps} />
              </CollapsibleSection>
            )}

            {isSectionVisible('typography') && (
              <CollapsibleSection
                title="Typography"
                open={isSectionOpen('typography')}
                onToggle={() => toggleSection('typography')}
              >
                <TypographySection {...sectionProps} />
              </CollapsibleSection>
            )}

            {isSectionVisible('backgrounds') && (
              <CollapsibleSection
                title="Backgrounds"
                open={isSectionOpen('backgrounds')}
                onToggle={() => toggleSection('backgrounds')}
              >
                <BackgroundsSection {...sectionProps} />
              </CollapsibleSection>
            )}

            {isSectionVisible('borders') && (
              <CollapsibleSection
                title="Borders & Radius"
                open={isSectionOpen('borders')}
                onToggle={() => toggleSection('borders')}
              >
                <BordersSection {...sectionProps} />
              </CollapsibleSection>
            )}

            {isSectionVisible('shadows') && (
              <CollapsibleSection
                title="Shadows"
                open={isSectionOpen('shadows')}
                onToggle={() => toggleSection('shadows')}
              >
                <ShadowsSection {...sectionProps} />
              </CollapsibleSection>
            )}

            {isSectionVisible('effects') && (
              <CollapsibleSection
                title="Effects & Filters"
                open={isSectionOpen('effects')}
                onToggle={() => toggleSection('effects')}
              >
                <EffectsSection {...sectionProps} />
              </CollapsibleSection>
            )}

            {isSectionVisible('transforms') && (
              <CollapsibleSection
                title="Transforms"
                open={isSectionOpen('transforms')}
                onToggle={() => toggleSection('transforms')}
              >
                <TransformsSection {...sectionProps} />
              </CollapsibleSection>
            )}

            {isSectionVisible('tokens') && (
              <CollapsibleSection
                title="Design Tokens"
                badge={project.designTokens?.length ? `${project.designTokens.length}` : undefined}
                open={isSectionOpen('tokens')}
                onToggle={() => toggleSection('tokens')}
              >
                <DesignTokensSection
                  project={project}
                  activeBreakpointId={activeBreakpointId}
                  activeBreakpointLabel={breakpointLabel}
                  onCreateToken={(n, cat, v) => actions.createDesignToken(n, cat, v)}
                  onUpdateToken={(id, p) => actions.updateDesignToken(id, p)}
                  onUpdateTokenResponsive={(id, bpId, val) =>
                    actions.updateDesignTokenResponsiveValue(id, bpId, val ?? '')
                  }
                  onDeleteToken={(id, mode) => actions.deleteDesignToken(id, mode)}
                />
              </CollapsibleSection>
            )}
          </div>
        )}

        {subTab === 'content' && (
          <div className="space-y-3 p-3.5">
            <SchemaInspector
              block={block}
              onChangeProps={(patch) => {
                const res = actions.updateBlockProps(block.id, patch);
                return res.ok;
              }}
              onOpenMedia={actions.openMediaLibrary}
            />
          </div>
        )}

        {subTab === 'motion' && (
          <div className="p-3.5">
            <InteractionsSection
              {...sectionProps}
              onUpdateLegacyAnimation={setLegacyAnim}
              onUpdateCssAnimation={(spec) => actions.updateBlockCssAnimation(block.id, spec)}
              onUpdateResponsiveAnimation={(override) =>
                actions.updateBlockResponsiveAnimation(block.id, activeBreakpointId, override)
              }
            />
          </div>
        )}

        {subTab === 'settings' && (
          <div className="space-y-3 p-3.5">
            <ResponsiveVisibilityManager
              project={project}
              activeBlocks={activeBlocks}
              blocks={[block]}
              activeBreakpointId={activeBreakpointId}
              locked={locked}
              onSetVisibility={actions.setBlocksResponsiveVisibility}
              onSelectBreakpoint={(bpId) => actions.selectBreakpointTarget(bpId)}
            />

            <div className="space-y-1.5 border-t border-rule pt-3">
              <div className="text-[11px] font-medium text-ink">Element Metadata</div>
              <div className="rounded border border-rule bg-raised/50 p-2 text-[11px] text-subtle">
                <div>Type: {block.type}</div>
                <div className="truncate">ID: {block.id}</div>
                <div className="mt-1">{capabilities.styleTargetNote}</div>
              </div>
            </div>
          </div>
        )}
      </div>

      <BreakpointComparisonModal
        open={compareOpen}
        onOpenChange={setCompareOpen}
        project={project}
        block={block}
        activeBreakpointId={activeBreakpointId}
        pseudoState={pseudoState}
        onNavigateBreakpoint={(bpId) => actions.selectBreakpointTarget(bpId)}
        onResetPropertyAtBreakpoint={(propKey, bpId) =>
          actions.updateBlockStyles(block.id, { [propKey]: '' } as ComponentStyle, bpId, pseudoState)
        }
      />
    </div>
  );
}
