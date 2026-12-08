import type {
  BlockStateStyles,
  BlockType,
  BreakpointEditingMode,
  CanvasTool,
  CanvasViewportState,
  ComponentDefinition,
  ComponentNodeOverride,
  ComponentPropertyDef,
  ComponentPropertyType,
  ComponentStyle,
  ComponentVariantDef,
  CssAnimationSpec,
  DeletedPageSnapshot,
  DesignToken,
  EditorComponent,
  GlobalComponentAssignment,
  GlobalComponentRole,
  InspectorTab,
  PageFolder,
  PreviewDevice,
  ResponsiveAnimationOverride,
  ResponsiveBreakpoint,
  ResponsiveMediaEntry,
  ResponsiveVisibilityState,
  ReusableSectionTemplate,
  SitePage,
  SiteProject,
  SiteTheme,
  SiteVersion,
  StyleClassDefinition,
  ViewportHeightMode,
} from '@/lib/editor-types';
import {
  suggestUniqueSlug,
  validatePageSlug,
} from '@/features/pages/slug-validator';
import {
  retargetOrClearInternalPageLinks,
  rewriteInternalPageLinks,
} from '@/features/pages/link-tracker';
import {
  duplicatePageRecord,
  getPageDepth,
  getProjectHomepage,
  MAX_PAGE_HIERARCHY_DEPTH,
  wouldCreatePageCycle,
  wouldCreatePageFolderCycle,
} from '@/features/pages/page-hierarchy';
import {
  BASE_BREAKPOINT_ID,
  DEFAULT_DESKTOP_VIEWPORT_HEIGHT,
  DEFAULT_DESKTOP_VIEWPORT_WIDTH,
  type ResponsiveDiagnosticsReport,
} from '@/editor/responsive/types/responsive-types';
import {
  cloneDefaultBreakpoints,
  deleteBreakpointFromProject,
  getBreakpointCascadeChain,
  getProjectBreakpoints,
  getRecommendedViewportWidthForBreakpoint,
  isBaseBreakpointId,
  resolveActiveBreakpointForWidth,
  sortBreakpointsDescending,
  validateBreakpointInput,
} from '@/editor/responsive/breakpoints/breakpoint-engine';
import {
  clampViewportHeight,
  clampViewportWidth,
  detectDevicePresetForDimensions,
  getDevicePresetById,
  inferOrientation,
} from '@/editor/responsive/presets/device-presets';
import {
  isPresetApplicableToBlock,
  previewResponsiveLayoutPreset,
} from '@/editor/responsive/presets/layout-presets';
import {
  sanitizeImageUrl,
} from '@/lib/sanitize';
import {
  cloneBlocksForSection,
  createComponentDefinitionFromBlocks,
  duplicateComponentDefinitionPure,
  extractSlotsFromTree,
  findBlockIncludingSlots,
  isBlockOrAncestorLockedIncludingSlots,
  removeBlockIncludingSlots,
  updateBlockIncludingSlots,
} from '@/editor/components/component-store-helpers';
import {
  detachComponentInstanceToBlocks,
} from '@/editor/components/component-resolver';
import {
  getComponentUsageSummary,
  wouldCreateComponentCycle,
} from '@/editor/components/dependency-graph';
import {
  isValidComponentId,
  validatePropertyDef,
} from '@/editor/components/component-security';
import type {
  DesignTokenCategory,
  InteractivePseudoState,
  StylePseudoState,
  StyleRecord,
} from '@/editor/styles/types/style-types';
import { validateStylePatch } from '@/editor/rendering/style-resolver';
import {
  buildTokenLookup,
  createDesignToken as makeDesignToken,
  removeDesignTokenFromProject,
  wouldCreateTokenCycle,
} from '@/editor/styles/tokens/token-resolver';
import {
  createStyleClass as makeStyleClassDef,
  deleteStyleClassFromProject,
} from '@/editor/styles/classes/style-class-engine';
import type {
  MultiplayerPeer,
  ProjectRecoveryState,
  SyncConflictState,
} from '@/contexts/editor-context';
import type { SaveState } from '@/lib/autosave-coordinator';
import { findPage, makeBlock, slugify, starterProject, uid } from '@/lib/editor-data';
import {
  duplicateBlock as duplicateBlockInTree,
  findBlock,
  insertBlockResult,
  moveBlockResult,
  removeBlock as removeBlockFromTree,
  updateBlock as updateBlockInTree,
} from '@/lib/block-tree';
import { validateBlockProps } from '@/editor/schemas/block-prop-schemas';
import { normalizeProject, repairProject, type NormalizeResult } from '@/lib/project-schema';
import {
  clampPan,
  clampZoom,
  createDefaultViewportState,
  loadCanvasPreferences,
  saveCanvasPreferences,
} from '@/editor/canvas/viewport/viewport-state';
import {
  isBlockOrAncestorLocked,
  normalizeSelectionIds,
  pruneSelectedDescendants,
  selectRangeIds,
  toggleSelectionId,
} from '@/editor/canvas/selection/selection-engine';

export const MAX_HISTORY_ENTRIES = 50;

export interface DocumentState {
  project: SiteProject;
  /** Derived O(1) lookup index synchronized with activePage + activeVariant blocks. */
  blockIndex: Map<string, EditorComponent>;
}

export interface LiveStylePreview {
  blockId: string;
  device: string;
  pseudoState: StylePseudoState;
  classId?: string;
  stylePatch: Record<string, string | number>;
}

export interface EditorUiState {
  selectedId: string | null;
  selectedIds: string[];
  hoveredId: string | null;
  device: PreviewDevice;
  preview: boolean;
  inspectorTab: InspectorTab;
  activeVariant: 'A' | 'B';
  activeLang: string;
  isAiGeneratorOpen: boolean;
  isMediaOpen: boolean;
  viewport: CanvasViewportState;
  activeStylePseudoState: StylePseudoState;
  activeStyleClassId: string | null;
  liveStylePreview: LiveStylePreview | null;
  selectedBlockRect: { width: number; height: number } | null;
  responsiveDiagnostics: ResponsiveDiagnosticsReport | null;
  editingComponentId: string | null;
}

export interface OperationalState {
  saveState: SaveState;
  saveError: string | null;
  syncConflict: SyncConflictState | null;
  deletedRemotely: boolean;
  recoveryState: ProjectRecoveryState | null;
  versions: SiteVersion[];
  peers: MultiplayerPeer[];
  loaded: boolean;
}

export interface HistoryState {
  past: SiteProject[];
  future: SiteProject[];
}

export interface EditorEngineState {
  document: DocumentState;
  ui: EditorUiState;
  operational: OperationalState;
  history: HistoryState;
}

export interface MutationFeedback {
  ok: boolean;
  reason?: string;
}

export interface EditorStoreHooks {
  onDocumentCommitted?: (stamped: SiteProject) => void;
  onUndoRedoApplied?: (stamped: SiteProject) => void;
  onNotify?: (notice: { variant?: 'default' | 'destructive'; title: string; description?: string }) => void;
}

export function buildBlockIndex(blocks: EditorComponent[]): Map<string, EditorComponent> {
  const index = new Map<string, EditorComponent>();
  const walk = (list: EditorComponent[]) => {
    for (const item of list) {
      index.set(item.id, item);
      if (item.componentInstance?.slotContent) {
        for (const slotBlocks of Object.values(item.componentInstance.slotContent)) {
          if (Array.isArray(slotBlocks)) walk(slotBlocks);
        }
      }
      if (item.children?.length) walk(item.children);
    }
  };
  walk(blocks);
  return index;
}

export function getActivePageBlocks(project: SiteProject, variant: 'A' | 'B'): EditorComponent[] {
  const page = findPage(project, project.activePageId);
  if (variant === 'B' && page.abTest?.enabled) {
    return page.abTest.blocksB;
  }
  return page.blocks;
}

export function getActiveEditorBlocks(
  project: SiteProject,
  ui: Pick<EditorUiState, 'activeVariant' | 'editingComponentId'>
): EditorComponent[] {
  if (ui.editingComponentId) {
    const def = (project.componentDefinitions || []).find((d) => d.id === ui.editingComponentId);
    if (def) return def.rootTree;
  }
  return getActivePageBlocks(project, ui.activeVariant);
}

export function normalizeIncomingProject(raw: unknown): NormalizeResult {
  const rawObj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  const fallbackName = typeof rawObj?.name === 'string' && rawObj.name ? rawObj.name : 'Untitled Site';
  const fallbackId = typeof rawObj?.id === 'string' && rawObj.id ? rawObj.id : uid('site');
  return normalizeProject(raw, starterProject(fallbackName, fallbackId));
}

function mapActivePageBlocks(
  projectToEdit: SiteProject,
  activeVariant: 'A' | 'B',
  transform: (blocks: EditorComponent[]) => EditorComponent[]
): SiteProject {
  let changed = false;
  const nextPages = projectToEdit.pages.map((page) => {
    if (page.id !== projectToEdit.activePageId) return page;
    if (activeVariant === 'B' && page.abTest?.enabled) {
      const nextB = transform(page.abTest.blocksB);
      if (nextB === page.abTest.blocksB) return page;
      changed = true;
      return { ...page, abTest: { ...page.abTest, blocksB: nextB } };
    }
    const nextBlocks = transform(page.blocks);
    if (nextBlocks === page.blocks) return page;
    changed = true;
    return { ...page, blocks: nextBlocks };
  });

  if (!changed) return projectToEdit;

  let nextProject: SiteProject = { ...projectToEdit, pages: nextPages };

  const editedPage = findPage(nextProject, nextProject.activePageId);
  if (nextProject.globals?.syncHeader) {
    const header = editedPage.blocks.find((b) => b.type === 'Navbar');
    if (header) {
      nextProject.globals = { ...nextProject.globals, headerBlock: structuredClone(header) };
      nextProject = {
        ...nextProject,
        pages: nextProject.pages.map((p) =>
          p.id === editedPage.id
            ? p
            : {
                ...p,
                blocks: p.blocks.map((b) => (b.type === 'Navbar' ? { ...structuredClone(header), id: b.id } : b)),
              }
        ),
      };
    }
  }
  if (nextProject.globals?.syncFooter) {
    const footer = editedPage.blocks.find((b) => b.type === 'Footer');
    if (footer) {
      nextProject.globals = { ...nextProject.globals, footerBlock: structuredClone(footer) };
      nextProject = {
        ...nextProject,
        pages: nextProject.pages.map((p) =>
          p.id === editedPage.id
            ? p
            : {
                ...p,
                blocks: p.blocks.map((b) => (b.type === 'Footer' ? { ...structuredClone(footer), id: b.id } : b)),
              }
        ),
      };
    }
  }
  return nextProject;
}

function mapActiveEditorBlocks(
  projectToEdit: SiteProject,
  ui: Pick<EditorUiState, 'activeVariant' | 'editingComponentId'>,
  transform: (blocks: EditorComponent[]) => EditorComponent[]
): SiteProject {
  if (ui.editingComponentId) {
    const defs = projectToEdit.componentDefinitions || [];
    const targetIdx = defs.findIndex((d) => d.id === ui.editingComponentId);
    if (targetIdx !== -1) {
      const targetDef = defs[targetIdx];
      const nextTree = transform(targetDef.rootTree);
      if (nextTree === targetDef.rootTree) return projectToEdit;
      const nextDef: ComponentDefinition = {
        ...targetDef,
        rootTree: nextTree,
        slots: extractSlotsFromTree(nextTree),
        updatedAt: Date.now(),
      };
      const nextDefs = [...defs];
      nextDefs[targetIdx] = nextDef;
      return { ...projectToEdit, componentDefinitions: nextDefs };
    }
  }
  return mapActivePageBlocks(projectToEdit, ui.activeVariant, transform);
}

/**
 * Pure, testable external editor store supporting selective `useSyncExternalStore`
 * subscriptions, partitioned Document / UI / Operational / History slices, and
 * consistent validation-gated mutation boundaries.
 */
export class EditorEngineStore {
  private state: EditorEngineState;
  private listeners = new Set<() => void>();
  private hooks: EditorStoreHooks;
  private activeTransactionBaseline: SiteProject | null = null;

  constructor(initialProject?: SiteProject, hooks: EditorStoreHooks = {}) {
    const project = initialProject ?? starterProject();
    this.hooks = hooks;
    this.state = {
      document: {
        project,
        blockIndex: buildBlockIndex(getActivePageBlocks(project, 'A')),
      },
      ui: {
        selectedId: null,
        selectedIds: [],
        hoveredId: null,
        device: 'desktop',
        preview: false,
        inspectorTab: 'block',
        activeVariant: 'A',
        activeLang: project.languages?.defaultLang || 'en',
        isAiGeneratorOpen: false,
        isMediaOpen: false,
        viewport: createDefaultViewportState(loadCanvasPreferences()),
        activeStylePseudoState: 'normal',
        activeStyleClassId: null,
        liveStylePreview: null,
        selectedBlockRect: null,
        responsiveDiagnostics: null,
        editingComponentId: null,
      },
      operational: {
        saveState: 'saved',
        saveError: null,
        syncConflict: null,
        deletedRemotely: false,
        recoveryState: null,
        versions: [],
        peers: [],
        loaded: false,
      },
      history: {
        past: [],
        future: [],
      },
    };
  }

  setHooks(hooks: EditorStoreHooks): void {
    this.hooks = hooks;
  }

  getState = (): EditorEngineState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private setState(updater: (prev: EditorEngineState) => EditorEngineState): void {
    const next = updater(this.state);
    if (next === this.state) return;
    this.state = next;
    this.emit();
  }

  get project(): SiteProject {
    return this.state.document.project;
  }

  get canEditStructure(): boolean {
    return this.state.document.project.activeRole !== 'client';
  }

  get canEditContent(): boolean {
    const role = this.state.document.project.activeRole;
    return role === 'admin' || role === 'editor' || role === 'designer';
  }

  // -------------------------------------------------------------------------
  // Transaction boundaries for compound future edits
  // -------------------------------------------------------------------------
  beginTransaction(): void {
    if (!this.activeTransactionBaseline) {
      this.activeTransactionBaseline = this.state.document.project;
    }
  }

  commitTransaction(): void {
    const baseline = this.activeTransactionBaseline;
    this.activeTransactionBaseline = null;
    if (!baseline || baseline === this.state.document.project) return;
    this.setState((prev) => ({
      ...prev,
      history: {
        past: [...prev.history.past.slice(-(MAX_HISTORY_ENTRIES - 1)), baseline],
        future: [],
      },
    }));
  }

  cancelTransaction(): boolean {
    const baseline = this.activeTransactionBaseline;
    this.activeTransactionBaseline = null;
    if (!baseline || baseline === this.state.document.project) return false;
    const nextIndex = buildBlockIndex(getActiveEditorBlocks(baseline, this.state.ui));
    this.setState((prev) => {
      const nextSelectedIds = prev.ui.selectedIds.filter((id) => nextIndex.has(id));
      const nextSelectedId =
        prev.ui.selectedId && nextIndex.has(prev.ui.selectedId)
          ? prev.ui.selectedId
          : (nextSelectedIds[nextSelectedIds.length - 1] ?? null);
      return {
        ...prev,
        document: { project: baseline, blockIndex: nextIndex },
        ui: { ...prev.ui, selectedId: nextSelectedId, selectedIds: nextSelectedIds },
      };
    });
    return true;
  }

  // -------------------------------------------------------------------------
  // Persistent Document Mutation Boundary
  // -------------------------------------------------------------------------
  commitDocument(produce: (current: SiteProject) => SiteProject, opts?: { notifyOnReject?: boolean }): MutationFeedback {
    if (!this.canEditContent) {
      if (opts?.notifyOnReject !== false) {
        this.hooks.onNotify?.({
          variant: 'destructive',
          title: 'Read-only role',
          description: 'Client role cannot modify site blocks.',
        });
      }
      return { ok: false, reason: 'Current role is read-only.' };
    }

    const current = this.state.document.project;
    let next: SiteProject;
    try {
      next = produce(current);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'The change could not be applied.';
      if (opts?.notifyOnReject !== false) {
        this.hooks.onNotify?.({ variant: 'destructive', title: 'Edit failed', description: reason });
      }
      return { ok: false, reason };
    }

    if (next === current) {
      return { ok: false, reason: 'No changes made.' };
    }

    const stamped: SiteProject = { ...next, updatedAt: Date.now() };
    const nextIndex = buildBlockIndex(getActiveEditorBlocks(stamped, this.state.ui));

    this.setState((prev) => {
      const nextSelectedIds = prev.ui.selectedIds.filter((id) => nextIndex.has(id));
      const nextSelectedId =
        prev.ui.selectedId && nextIndex.has(prev.ui.selectedId)
          ? prev.ui.selectedId
          : (nextSelectedIds[nextSelectedIds.length - 1] ?? null);
      const nextHoveredId =
        prev.ui.hoveredId && nextIndex.has(prev.ui.hoveredId) ? prev.ui.hoveredId : null;
      const selectionSame =
        nextSelectedId === prev.ui.selectedId &&
        nextSelectedIds.length === prev.ui.selectedIds.length &&
        nextHoveredId === prev.ui.hoveredId;

      return {
        ...prev,
        document: {
          project: stamped,
          blockIndex: nextIndex,
        },
        ui: selectionSame
          ? prev.ui
          : { ...prev.ui, selectedId: nextSelectedId, selectedIds: nextSelectedIds, hoveredId: nextHoveredId },
        history: this.activeTransactionBaseline
          ? prev.history
          : {
              past: [...prev.history.past.slice(-(MAX_HISTORY_ENTRIES - 1)), current],
              future: [],
            },
      };
    });

    this.hooks.onDocumentCommitted?.(stamped);
    return { ok: true };
  }

  private isTargetLocked(id: string): boolean {
    const activeBlocks = getActiveEditorBlocks(this.state.document.project, this.state.ui);
    return isBlockOrAncestorLockedIncludingSlots(activeBlocks, id);
  }

  private notifyLocked(actionLabel: string): MutationFeedback {
    const reason = `Block is locked and cannot be ${actionLabel}. Unlock it first.`;
    this.hooks.onNotify?.({
      variant: 'destructive',
      title: 'Element is locked',
      description: reason,
    });
    return { ok: false, reason };
  }

  // -------------------------------------------------------------------------
  // Block Actions
  // -------------------------------------------------------------------------
  addBlock = (type: BlockType, index?: number, parentId?: string): MutationFeedback & { blockId?: string } => {
    if (!this.canEditStructure) {
      this.hooks.onNotify?.({
        variant: 'destructive',
        title: 'Restricted',
        description: 'Current role cannot add blocks.',
      });
      return { ok: false, reason: 'Current role cannot add blocks.' };
    }
    if (parentId && this.isTargetLocked(parentId)) {
      return this.notifyLocked('modified');
    }

    const block = makeBlock(type);
    return this.insertBlockTree(block, index, parentId);
  };

  insertBlockTree = (
    block: EditorComponent,
    index?: number,
    parentId?: string
  ): MutationFeedback & { blockId?: string } => {
    if (!this.canEditStructure) {
      return { ok: false, reason: 'Current role cannot add blocks.' };
    }
    if (parentId && this.isTargetLocked(parentId)) {
      return this.notifyLocked('modified');
    }
    if (
      this.state.ui.editingComponentId &&
      block.type === 'ComponentInstance' &&
      block.componentInstance?.definitionId
    ) {
      const defs = this.state.document.project.componentDefinitions || [];
      if (wouldCreateComponentCycle(defs, this.state.ui.editingComponentId, block.componentInstance.definitionId)) {
        const reason = 'Circular component reference is not allowed.';
        this.hooks.onNotify?.({ variant: 'destructive', title: 'Circular reference rejected', description: reason });
        return { ok: false, reason };
      }
    }

    let rejectionReason: string | undefined;

    const res = this.commitDocument(
      (current) =>
        mapActiveEditorBlocks(current, this.state.ui, (blocks) => {
          const result = insertBlockResult(blocks, block, index, parentId);
          if (result.status !== 'SUCCESS') {
            rejectionReason = result.reason;
            return blocks;
          }
          return result.blocks;
        }),
      { notifyOnReject: false }
    );

    if (!res.ok) {
      const reason = rejectionReason || res.reason;
      if (rejectionReason) {
        this.hooks.onNotify?.({
          variant: 'destructive',
          title: 'Cannot insert block',
          description: rejectionReason,
        });
      }
      return { ok: false, reason };
    }

    this.setState((prev) => ({
      ...prev,
      ui: { ...prev.ui, selectedId: block.id, selectedIds: [block.id], inspectorTab: 'block' },
    }));
    return { ok: true, blockId: block.id };
  };

  updateBlock = (id: string, patch: Partial<EditorComponent>): MutationFeedback => {
    let validationError: string | undefined;
    const existing = this.state.document.blockIndex.get(id);
    const isUnlockOnly =
      patch.locked === false &&
      Object.keys(patch).every((k) => k === 'locked');

    if (existing && !isUnlockOnly && this.isTargetLocked(id)) {
      return this.notifyLocked('edited');
    }

    if (patch.props !== undefined && existing) {
      const mergedProps = { ...existing.props, ...patch.props };
      const checked = validateBlockProps(existing.type, mergedProps);
      if (!checked.ok) {
        validationError = checked.error;
        this.hooks.onNotify?.({
          variant: 'destructive',
          title: 'Invalid property value',
          description: checked.error,
        });
        return { ok: false, reason: validationError };
      }
      patch = { ...patch, props: checked.value as EditorComponent['props'] };
    }

    return this.commitDocument((current) =>
      mapActiveEditorBlocks(current, this.state.ui, (blocks) => updateBlockIncludingSlots(blocks, id, patch))
    );
  };

  updateBlockProps = (id: string, propPatch: Record<string, unknown>): MutationFeedback => {
    const existing = this.state.document.blockIndex.get(id);
    if (!existing) return { ok: false, reason: `Block "${id}" not found.` };
    return this.updateBlock(id, { props: { ...existing.props, ...propPatch } as EditorComponent['props'] });
  };

  private applyCleanStylePatch(
    base: StyleRecord | undefined,
    clean: ComponentStyle,
    clearedKeys: string[]
  ): StyleRecord {
    const next: StyleRecord = { ...(base || {}), ...(clean as StyleRecord) };
    for (const k of clearedKeys) {
      delete next[k];
    }
    return next;
  }

  private buildPatchedBlockStyleFields(
    existing: EditorComponent,
    clean: ComponentStyle,
    clearedKeys: string[],
    targetBreakpointId: string,
    pseudoState: StylePseudoState
  ): Partial<EditorComponent> {
    const isBase = isBaseBreakpointId(targetBreakpointId);
    if (pseudoState === 'normal') {
      if (isBase) {
        const nextDesktop = this.applyCleanStylePatch(existing.styles as StyleRecord, clean, clearedKeys);
        for (const k of clearedKeys) {
          nextDesktop[k] = undefined;
        }
        return {
          styles: nextDesktop as ComponentStyle,
        };
      }
      const currentResp = existing.responsive || {};
      const nextBucket = this.applyCleanStylePatch(
        currentResp[targetBreakpointId] as StyleRecord,
        clean,
        clearedKeys
      ) as ComponentStyle;
      const nextResponsive: Record<string, ComponentStyle | undefined> = { ...currentResp };
      if (Object.keys(nextBucket).length > 0) {
        nextResponsive[targetBreakpointId] = nextBucket;
      } else {
        delete nextResponsive[targetBreakpointId];
      }
      return {
        responsive: nextResponsive,
      };
    }

    const st = pseudoState as InteractivePseudoState;
    const prevStates: BlockStateStyles = existing.stateStyles || {};
    if (isBase) {
      return {
        stateStyles: {
          ...prevStates,
          [st]: this.applyCleanStylePatch(prevStates[st], clean, clearedKeys),
        },
      };
    }
    const prevResp = prevStates.responsive || {};
    const legacyBucket =
      targetBreakpointId === 'tablet'
        ? prevStates.tablet
        : targetBreakpointId === 'mobile'
          ? prevStates.mobile
          : undefined;
    const devStates = prevResp[targetBreakpointId] || legacyBucket || {};
    const nextStBucket = this.applyCleanStylePatch(devStates[st], clean, clearedKeys);
    const nextDevStates = { ...devStates };
    if (Object.keys(nextStBucket).length > 0) nextDevStates[st] = nextStBucket;
    else delete nextDevStates[st];

    const nextRespStates = { ...prevResp };
    if (Object.keys(nextDevStates).length > 0) nextRespStates[targetBreakpointId] = nextDevStates;
    else delete nextRespStates[targetBreakpointId];

    const nextStateStyles: BlockStateStyles = {
      ...prevStates,
      responsive: nextRespStates,
    };
    if (targetBreakpointId === 'tablet') delete nextStateStyles.tablet;
    if (targetBreakpointId === 'mobile') delete nextStateStyles.mobile;
    return { stateStyles: nextStateStyles };
  }

  updateBlockStyles = (
    id: string,
    stylePatch: ComponentStyle,
    deviceOverride?: string,
    stateOverride?: StylePseudoState
  ): MutationFeedback => {
    const existing = this.state.document.blockIndex.get(id);
    if (!existing) return { ok: false, reason: `Block "${id}" not found.` };
    const { clean, clearedKeys, rejected } = validateStylePatch(stylePatch as Record<string, unknown>);
    if (Object.keys(clean).length === 0 && clearedKeys.length === 0) {
      return { ok: false, reason: rejected[0]?.reason || 'No valid style changes provided.' };
    }
    const targetDevice = deviceOverride ?? this.state.ui.viewport.activeBreakpointId ?? this.state.ui.device;
    const targetState = stateOverride ?? 'normal';
    const patch = this.buildPatchedBlockStyleFields(existing, clean, clearedKeys, targetDevice, targetState);
    return this.updateBlock(id, patch);
  };

  updateBlocksStylesBatch = (
    ids: string[],
    stylePatch: ComponentStyle,
    deviceOverride?: string,
    stateOverride?: StylePseudoState
  ): MutationFeedback & { updatedCount: number; skippedLocked: number } => {
    if (!this.canEditContent) {
      return { ok: false, reason: 'Current role is read-only.', updatedCount: 0, skippedLocked: 0 };
    }
    const { clean, clearedKeys, rejected } = validateStylePatch(stylePatch as Record<string, unknown>);
    if (Object.keys(clean).length === 0 && clearedKeys.length === 0) {
      return {
        ok: false,
        reason: rejected[0]?.reason || 'No valid style changes provided.',
        updatedCount: 0,
        skippedLocked: 0,
      };
    }
    const activeBlocks = getActiveEditorBlocks(this.state.document.project, this.state.ui);
    const uniqueIds = Array.from(new Set(ids)).filter((id) => this.state.document.blockIndex.has(id));
    if (uniqueIds.length === 0) {
      return { ok: false, reason: 'No valid blocks selected.', updatedCount: 0, skippedLocked: 0 };
    }
    const unlockedIds = uniqueIds.filter((id) => !isBlockOrAncestorLockedIncludingSlots(activeBlocks, id));
    const skippedLocked = uniqueIds.length - unlockedIds.length;
    if (unlockedIds.length === 0) {
      return { ...this.notifyLocked('edited'), updatedCount: 0, skippedLocked };
    }

    const targetDevice = deviceOverride ?? this.state.ui.viewport.activeBreakpointId ?? this.state.ui.device;
    const targetState = stateOverride ?? 'normal';
    const res = this.commitDocument((current) =>
      mapActiveEditorBlocks(current, this.state.ui, (blocks) => {
        let next = blocks;
        for (const id of unlockedIds) {
          const blk = findBlockIncludingSlots(next, id);
          if (!blk) continue;
          const patch = this.buildPatchedBlockStyleFields(blk, clean, clearedKeys, targetDevice, targetState);
          next = updateBlockIncludingSlots(next, id, patch);
        }
        return next;
      })
    );
    return { ...res, updatedCount: res.ok ? unlockedIds.length : 0, skippedLocked };
  };

  updateBlockCssAnimation = (id: string, spec: CssAnimationSpec | undefined): MutationFeedback => {
    return this.updateBlock(id, { cssAnimation: spec });
  };

  setBlockClassNames = (id: string, classNames: string[]): MutationFeedback => {
    const validIds = new Set((this.state.document.project.styleClasses || []).map((c) => c.id));
    const filtered = Array.from(new Set(classNames)).filter((cid) => validIds.has(cid));
    return this.updateBlock(id, { classNames: filtered });
  };

  assignClassToBlocks = (ids: string[], classId: string, assign: boolean): MutationFeedback => {
    if (!this.canEditContent) return { ok: false, reason: 'Current role is read-only.' };
    if (!(this.state.document.project.styleClasses || []).some((c) => c.id === classId)) {
      return { ok: false, reason: 'Style class not found.' };
    }
    const activeBlocks = getActivePageBlocks(this.state.document.project, this.state.ui.activeVariant);
    const unlockedIds = Array.from(new Set(ids)).filter(
      (id) => this.state.document.blockIndex.has(id) && !isBlockOrAncestorLocked(activeBlocks, id)
    );
    if (unlockedIds.length === 0) return this.notifyLocked('edited');

    return this.commitDocument((current) =>
      mapActivePageBlocks(current, this.state.ui.activeVariant, (blocks) => {
        let next = blocks;
        for (const id of unlockedIds) {
          const blk = findBlock(next, id);
          if (!blk) continue;
          const prev = blk.classNames || [];
          const updated = assign
            ? Array.from(new Set([...prev, classId]))
            : prev.filter((c) => c !== classId);
          next = updateBlockInTree(next, id, { classNames: updated });
        }
        return next;
      })
    );
  };

  // -------------------------------------------------------------------------
  // Style Class Actions
  // -------------------------------------------------------------------------
  createStyleClass = (
    name: string,
    initialStyles: ComponentStyle = {},
    assignToBlockIds: string[] = []
  ): MutationFeedback & { classId?: string } => {
    if (!this.canEditContent) return { ok: false, reason: 'Current role is read-only.' };
    const created = makeStyleClassDef(name, initialStyles as StyleRecord);
    const activeBlocks = getActivePageBlocks(this.state.document.project, this.state.ui.activeVariant);
    const unlockedAssign = assignToBlockIds.filter(
      (id) => this.state.document.blockIndex.has(id) && !isBlockOrAncestorLocked(activeBlocks, id)
    );

    const res = this.commitDocument((current) => {
      const withClass: SiteProject = {
        ...current,
        styleClasses: [...(current.styleClasses || []), created],
      };
      if (unlockedAssign.length === 0) return withClass;
      return mapActivePageBlocks(withClass, this.state.ui.activeVariant, (blocks) => {
        let next = blocks;
        for (const id of unlockedAssign) {
          const blk = findBlock(next, id);
          if (!blk) continue;
          next = updateBlockInTree(next, id, {
            classNames: Array.from(new Set([...(blk.classNames || []), created.id])),
          });
        }
        return next;
      });
    });
    return { ...res, classId: res.ok ? created.id : undefined };
  };

  renameStyleClass = (classId: string, newName: string): MutationFeedback => {
    const trimmed = newName.trim().slice(0, 60);
    if (!trimmed) return { ok: false, reason: 'Class name cannot be empty.' };
    return this.commitDocument((current) => ({
      ...current,
      styleClasses: (current.styleClasses || []).map((c) =>
        c.id === classId ? { ...c, name: trimmed, updatedAt: Date.now() } : c
      ),
    }));
  };

  duplicateStyleClass = (classId: string): MutationFeedback & { classId?: string } => {
    const existing = (this.state.document.project.styleClasses || []).find((c) => c.id === classId);
    if (!existing) return { ok: false, reason: 'Style class not found.' };
    const copy: StyleClassDefinition = {
      ...structuredClone(existing),
      id: uid('cls'),
      name: `${existing.name}-copy`,
      updatedAt: Date.now(),
    };
    const res = this.commitDocument((current) => ({
      ...current,
      styleClasses: [...(current.styleClasses || []), copy],
    }));
    return { ...res, classId: res.ok ? copy.id : undefined };
  };

  updateStyleClassStyles = (
    classId: string,
    stylePatch: ComponentStyle,
    deviceOverride?: string,
    stateOverride?: StylePseudoState
  ): MutationFeedback => {
    const { clean, clearedKeys, rejected } = validateStylePatch(stylePatch as Record<string, unknown>);
    if (Object.keys(clean).length === 0 && clearedKeys.length === 0) {
      return { ok: false, reason: rejected[0]?.reason || 'No valid style changes provided.' };
    }
    const targetDevice = deviceOverride ?? this.state.ui.viewport.activeBreakpointId ?? this.state.ui.device;
    const targetState = stateOverride ?? 'normal';
    const isBase = isBaseBreakpointId(targetDevice);
    return this.commitDocument((current) => {
      const classes = current.styleClasses || [];
      if (!classes.some((c) => c.id === classId)) return current;
      return {
        ...current,
        styleClasses: classes.map((cls) => {
          if (cls.id !== classId) return cls;
          if (targetState === 'normal') {
            if (isBase) {
              return {
                ...cls,
                styles: this.applyCleanStylePatch(cls.styles, clean, clearedKeys),
                updatedAt: Date.now(),
              };
            }
            const nextBucket = this.applyCleanStylePatch(cls.responsive?.[targetDevice], clean, clearedKeys);
            const nextResp = { ...(cls.responsive || {}) };
            if (Object.keys(nextBucket).length > 0) nextResp[targetDevice] = nextBucket;
            else delete nextResp[targetDevice];
            return {
              ...cls,
              responsive: nextResp,
              updatedAt: Date.now(),
            };
          }
          const st = targetState as InteractivePseudoState;
          if (isBase) {
            return {
              ...cls,
              states: {
                ...(cls.states || {}),
                [st]: this.applyCleanStylePatch(cls.states?.[st], clean, clearedKeys),
              },
              updatedAt: Date.now(),
            };
          }
          const prevRespStates = cls.responsiveStates || {};
          const prevBucket = { ...(prevRespStates[targetDevice] || {}) };
          const nextSt = this.applyCleanStylePatch(prevBucket[st], clean, clearedKeys);
          if (Object.keys(nextSt).length > 0) prevBucket[st] = nextSt;
          else delete prevBucket[st];
          const nextRespStates = { ...prevRespStates };
          if (Object.keys(prevBucket).length > 0) nextRespStates[targetDevice] = prevBucket;
          else delete nextRespStates[targetDevice];
          return {
            ...cls,
            responsiveStates: nextRespStates,
            updatedAt: Date.now(),
          };
        }),
      };
    });
  };

  deleteStyleClass = (classId: string, mode: 'remove' | 'detach' = 'remove'): MutationFeedback => {
    const res = this.commitDocument((current) => deleteStyleClassFromProject(current, classId, mode));
    if (res.ok && this.state.ui.activeStyleClassId === classId) {
      this.setState((prev) => ({ ...prev, ui: { ...prev.ui, activeStyleClassId: null } }));
    }
    return res;
  };

  // -------------------------------------------------------------------------
  // Design Token Actions
  // -------------------------------------------------------------------------
  createDesignToken = (
    name: string,
    category: DesignTokenCategory,
    value: string
  ): MutationFeedback & { tokenId?: string } => {
    if (!this.canEditContent) return { ok: false, reason: 'Current role is read-only.' };
    const token = makeDesignToken(name, category, value);
    const res = this.commitDocument((current) => ({
      ...current,
      designTokens: [...(current.designTokens || []), token],
    }));
    return { ...res, tokenId: res.ok ? token.id : undefined };
  };

  updateDesignToken = (
    tokenId: string,
    patch: Partial<Pick<DesignToken, 'name' | 'value'>>
  ): MutationFeedback => {
    const currentTokens = this.state.document.project.designTokens || [];
    const target = currentTokens.find((t) => t.id === tokenId);
    if (!target) return { ok: false, reason: 'Design token not found.' };
    if (patch.value !== undefined) {
      const map = buildTokenLookup(this.state.document.project);
      if (wouldCreateTokenCycle(tokenId, patch.value, map)) {
        return { ok: false, reason: 'Circular token reference is not allowed.' };
      }
    }
    return this.commitDocument((current) => ({
      ...current,
      designTokens: (current.designTokens || []).map((t) =>
        t.id === tokenId
          ? {
              ...t,
              name: patch.name !== undefined ? patch.name.trim().slice(0, 60) || t.name : t.name,
              value: patch.value !== undefined ? patch.value.trim() : t.value,
            }
          : t
      ),
    }));
  };

  deleteDesignToken = (tokenId: string, mode: 'detach' | 'clear' = 'detach'): MutationFeedback => {
    return this.commitDocument((current) => removeDesignTokenFromProject(current, tokenId, mode));
  };

  removeBlock = (id: string): MutationFeedback => {
    if (!this.canEditStructure) return { ok: false, reason: 'Current role cannot delete blocks.' };
    if (this.isTargetLocked(id)) return this.notifyLocked('deleted');
    const res = this.commitDocument((current) =>
      mapActiveEditorBlocks(current, this.state.ui, (blocks) => removeBlockIncludingSlots(blocks, id))
    );
    if (res.ok) {
      this.setState((prev) => {
        const nextIds = prev.ui.selectedIds.filter((s) => s !== id && prev.document.blockIndex.has(s));
        const nextPrimary = prev.ui.selectedId === id ? (nextIds[nextIds.length - 1] ?? null) : prev.ui.selectedId;
        return { ...prev, ui: { ...prev.ui, selectedId: nextPrimary, selectedIds: nextIds } };
      });
    }
    return res;
  };

  duplicateBlock = (id: string): MutationFeedback & { copyId?: string | null } => {
    if (!this.canEditStructure) return { ok: false, reason: 'Current role cannot duplicate blocks.' };
    if (this.isTargetLocked(id)) return { ...this.notifyLocked('duplicated'), copyId: null };
    let createdId: string | null = null;
    const res = this.commitDocument((current) =>
      mapActiveEditorBlocks(current, this.state.ui, (blocks) => {
        const result = duplicateBlockInTree(blocks, id);
        createdId = result.copyId;
        return result.next;
      })
    );
    if (res.ok && createdId) {
      this.setState((prev) => ({
        ...prev,
        ui: { ...prev.ui, selectedId: createdId, selectedIds: createdId ? [createdId] : [] },
      }));
    }
    return { ...res, copyId: createdId };
  };

  moveBlock = (id: string, toIndex: number, targetParentId?: string): MutationFeedback => {
    if (!this.canEditStructure) return { ok: false, reason: 'Current role cannot move blocks.' };
    if (this.isTargetLocked(id)) return this.notifyLocked('moved');
    if (targetParentId && this.isTargetLocked(targetParentId)) return this.notifyLocked('modified');
    let rejectionReason: string | undefined;
    const res = this.commitDocument(
      (current) =>
        mapActiveEditorBlocks(current, this.state.ui, (blocks) => {
          const result = moveBlockResult(blocks, id, toIndex, targetParentId);
          if (result.status !== 'SUCCESS') {
            rejectionReason = result.reason;
            return blocks;
          }
          return result.blocks;
        }),
      { notifyOnReject: false }
    );
    if (!res.ok && rejectionReason) {
      this.hooks.onNotify?.({
        variant: 'destructive',
        title: 'Invalid move',
        description: rejectionReason,
      });
      return { ok: false, reason: rejectionReason };
    }
    return res;
  };

  // -------------------------------------------------------------------------
  // Atomic Batch Multi-Selection Actions
  // -------------------------------------------------------------------------
  removeBlocks = (ids: string[]): MutationFeedback => {
    if (!this.canEditStructure) return { ok: false, reason: 'Current role cannot delete blocks.' };
    const activeBlocks = getActivePageBlocks(this.state.document.project, this.state.ui.activeVariant);
    const roots = pruneSelectedDescendants(
      ids.filter((id) => this.state.document.blockIndex.has(id)),
      activeBlocks
    );
    if (roots.length === 0) return { ok: false, reason: 'No valid blocks selected.' };
    const unlocked = roots.filter((id) => !isBlockOrAncestorLocked(activeBlocks, id));
    if (unlocked.length === 0) return this.notifyLocked('deleted');

    const res = this.commitDocument((current) =>
      mapActivePageBlocks(current, this.state.ui.activeVariant, (blocks) => {
        let next = blocks;
        for (const id of unlocked) {
          next = removeBlockFromTree(next, id);
        }
        return next;
      })
    );
    if (res.ok && unlocked.length < roots.length) {
      this.hooks.onNotify?.({
        title: 'Locked blocks preserved',
        description: `${roots.length - unlocked.length} locked block(s) were skipped.`,
      });
    }
    return res;
  };

  duplicateBlocks = (ids: string[]): MutationFeedback & { copyIds: string[] } => {
    if (!this.canEditStructure) return { ok: false, reason: 'Current role cannot duplicate blocks.', copyIds: [] };
    const activeBlocks = getActivePageBlocks(this.state.document.project, this.state.ui.activeVariant);
    const roots = pruneSelectedDescendants(
      ids.filter((id) => this.state.document.blockIndex.has(id)),
      activeBlocks
    );
    if (roots.length === 0) return { ok: false, reason: 'No valid blocks selected.', copyIds: [] };
    const unlocked = roots.filter((id) => !isBlockOrAncestorLocked(activeBlocks, id));
    if (unlocked.length === 0) return { ...this.notifyLocked('duplicated'), copyIds: [] };

    const copyIds: string[] = [];
    const res = this.commitDocument((current) =>
      mapActivePageBlocks(current, this.state.ui.activeVariant, (blocks) => {
        let next = blocks;
        for (const id of unlocked) {
          const result = duplicateBlockInTree(next, id);
          next = result.next;
          if (result.copyId) copyIds.push(result.copyId);
        }
        return next;
      })
    );
    if (res.ok && copyIds.length > 0) {
      this.setState((prev) => ({
        ...prev,
        ui: {
          ...prev.ui,
          selectedIds: copyIds,
          selectedId: copyIds[copyIds.length - 1] ?? null,
        },
      }));
    }
    return { ...res, copyIds };
  };

  setBlocksLocked = (ids: string[], locked: boolean): MutationFeedback => {
    if (!this.canEditContent) return { ok: false, reason: 'Current role cannot lock or unlock blocks.' };
    const validIds = Array.from(new Set(ids)).filter((id) => this.state.document.blockIndex.has(id));
    if (validIds.length === 0) return { ok: false, reason: 'No valid blocks selected.' };

    return this.commitDocument((current) =>
      mapActivePageBlocks(current, this.state.ui.activeVariant, (blocks) => {
        let next = blocks;
        for (const id of validIds) {
          next = updateBlockInTree(next, id, { locked });
        }
        return next;
      })
    );
  };

  setBlocksHiddenOnDevice = (ids: string[], device: PreviewDevice | string, hidden: boolean): MutationFeedback => {
    return this.setBlocksResponsiveVisibility(ids, device, hidden ? 'hidden' : 'inherit');
  };

  setBlocksResponsiveVisibility = (
    ids: string[],
    breakpointId: string,
    visibility: ResponsiveVisibilityState
  ): MutationFeedback => {
    if (!this.canEditContent) return { ok: false, reason: 'Current role cannot edit block visibility.' };
    const activeBlocks = getActivePageBlocks(this.state.document.project, this.state.ui.activeVariant);
    const validIds = Array.from(new Set(ids)).filter(
      (id) => this.state.document.blockIndex.has(id) && !isBlockOrAncestorLocked(activeBlocks, id)
    );
    if (validIds.length === 0) {
      const anyValid = ids.some((id) => this.state.document.blockIndex.has(id));
      return anyValid ? this.notifyLocked('edited') : { ok: false, reason: 'No valid blocks selected.' };
    }

    const bpKey = isBaseBreakpointId(breakpointId) ? BASE_BREAKPOINT_ID : breakpointId;

    return this.commitDocument((current) =>
      mapActivePageBlocks(current, this.state.ui.activeVariant, (blocks) => {
        let next = blocks;
        for (const id of validIds) {
          const blk = findBlock(next, id);
          if (!blk) continue;
          const nextVis = { ...(blk.responsiveVisibility || {}) };
          if (visibility === 'inherit') delete nextVis[bpKey];
          else nextVis[bpKey] = visibility;
          const patch: Partial<EditorComponent> = {
            responsiveVisibility: Object.keys(nextVis).length > 0 ? nextVis : undefined,
          };
          if (bpKey === 'desktop') patch.hiddenOnDesktop = visibility === 'hidden';
          else if (bpKey === 'tablet') patch.hiddenOnTablet = visibility === 'hidden';
          else if (bpKey === 'mobile') patch.hiddenOnMobile = visibility === 'hidden';
          next = updateBlockInTree(next, id, patch);
        }
        return next;
      })
    );
  };

  // -------------------------------------------------------------------------
  // Responsive Breakpoint Management Actions
  // -------------------------------------------------------------------------
  createBreakpoint = (input: {
    id?: string;
    name: string;
    maxWidth: number;
    previewWidth?: number;
    previewHeight?: number;
    enabled?: boolean;
  }): MutationFeedback & { breakpointId?: string } => {
    if (!this.canEditContent) return { ok: false, reason: 'Current role cannot edit breakpoints.' };
    const currentBps = getProjectBreakpoints(this.state.document.project);
    const check = validateBreakpointInput(input, currentBps);
    if (!check.ok || !check.normalized) {
      return { ok: false, reason: check.error || 'Invalid breakpoint configuration.' };
    }
    const created = check.normalized;
    const nextBps = sortBreakpointsDescending([...currentBps, created]);
    const res = this.commitDocument((current) => ({
      ...current,
      breakpoints: nextBps,
    }));
    return { ...res, breakpointId: res.ok ? created.id : undefined };
  };

  updateBreakpoint = (
    breakpointId: string,
    patch: Partial<Pick<ResponsiveBreakpoint, 'name' | 'maxWidth' | 'previewWidth' | 'previewHeight' | 'enabled'>>
  ): MutationFeedback => {
    if (!this.canEditContent) return { ok: false, reason: 'Current role cannot edit breakpoints.' };
    if (isBaseBreakpointId(breakpointId)) {
      return { ok: false, reason: 'Desktop Base cannot be modified.' };
    }
    const currentBps = getProjectBreakpoints(this.state.document.project);
    const existing = currentBps.find((bp) => bp.id === breakpointId);
    if (!existing) return { ok: false, reason: `Breakpoint "${breakpointId}" not found.` };

    const check = validateBreakpointInput(
      {
        id: existing.id,
        name: patch.name ?? existing.name,
        maxWidth: patch.maxWidth ?? existing.maxWidth,
        previewWidth: patch.previewWidth ?? existing.previewWidth,
        previewHeight: patch.previewHeight !== undefined ? patch.previewHeight : existing.previewHeight,
        enabled: patch.enabled !== undefined ? patch.enabled : existing.enabled,
      },
      currentBps,
      existing.id
    );
    if (!check.ok || !check.normalized) {
      return { ok: false, reason: check.error || 'Invalid breakpoint update.' };
    }
    const updated = check.normalized;
    const nextBps = sortBreakpointsDescending(
      currentBps.map((bp) => (bp.id === breakpointId ? updated : bp))
    );
    const res = this.commitDocument((current) => ({
      ...current,
      breakpoints: nextBps,
    }));
    if (res.ok && this.state.ui.viewport.breakpointEditingMode === 'auto') {
      const detected = resolveActiveBreakpointForWidth(nextBps, this.state.ui.viewport.viewportWidth);
      this.setViewport({ activeBreakpointId: detected.id });
    }
    return res;
  };

  duplicateBreakpoint = (
    breakpointId: string,
    copyOverrides = true
  ): MutationFeedback & { breakpointId?: string } => {
    if (!this.canEditContent) return { ok: false, reason: 'Current role cannot duplicate breakpoints.' };
    if (isBaseBreakpointId(breakpointId)) {
      return { ok: false, reason: 'Desktop Base cannot be duplicated.' };
    }
    const currentBps = getProjectBreakpoints(this.state.document.project);
    const source = currentBps.find((bp) => bp.id === breakpointId);
    if (!source) return { ok: false, reason: `Breakpoint "${breakpointId}" not found.` };

    const usedWidths = new Set(currentBps.map((b) => b.maxWidth));
    let candidateWidth = source.maxWidth - 1;
    while (candidateWidth >= 240 && usedWidths.has(candidateWidth)) candidateWidth -= 1;
    if (candidateWidth < 240) {
      candidateWidth = source.maxWidth + 1;
      while (candidateWidth <= 3840 && usedWidths.has(candidateWidth)) candidateWidth += 1;
    }
    const check = validateBreakpointInput(
      {
        name: `${source.name} Copy`,
        maxWidth: candidateWidth,
        previewWidth: Math.min(source.previewWidth, candidateWidth),
        previewHeight: source.previewHeight,
        enabled: source.enabled,
      },
      currentBps
    );
    if (!check.ok || !check.normalized) {
      return { ok: false, reason: check.error || 'Could not duplicate breakpoint.' };
    }
    const created = check.normalized;
    const nextBps = sortBreakpointsDescending([...currentBps, created]);

    const cloneBlockOverrides = (blocks: EditorComponent[]): EditorComponent[] =>
      blocks.map((b) => {
        const nextChildren = b.children?.length ? cloneBlockOverrides(b.children) : b.children;
        const srcResp = b.responsive?.[breakpointId];
        const nextResp = srcResp
          ? { ...(b.responsive || {}), [created.id]: structuredClone(srcResp) }
          : b.responsive;
        const srcVis = b.responsiveVisibility?.[breakpointId];
        const nextVis = srcVis
          ? { ...(b.responsiveVisibility || {}), [created.id]: srcVis }
          : b.responsiveVisibility;
        const srcState = b.stateStyles?.responsive?.[breakpointId];
        const nextStateStyles = srcState
          ? {
              ...b.stateStyles,
              responsive: {
                ...(b.stateStyles?.responsive || {}),
                [created.id]: structuredClone(srcState),
              },
            }
          : b.stateStyles;
        return {
          ...b,
          ...(nextResp ? { responsive: nextResp } : {}),
          ...(nextVis ? { responsiveVisibility: nextVis } : {}),
          ...(nextStateStyles ? { stateStyles: nextStateStyles } : {}),
          children: nextChildren,
        };
      });

    const res = this.commitDocument((current) => ({
      ...current,
      breakpoints: nextBps,
      ...(copyOverrides
        ? {
            styleClasses: (current.styleClasses || []).map((cls) => ({
              ...cls,
              responsive: cls.responsive?.[breakpointId]
                ? { ...(cls.responsive || {}), [created.id]: structuredClone(cls.responsive[breakpointId]) }
                : cls.responsive,
              responsiveStates: cls.responsiveStates?.[breakpointId]
                ? {
                    ...(cls.responsiveStates || {}),
                    [created.id]: structuredClone(cls.responsiveStates[breakpointId]),
                  }
                : cls.responsiveStates,
            })),
            pages: current.pages.map((p) => ({
              ...p,
              blocks: cloneBlockOverrides(p.blocks),
              abTest: p.abTest ? { ...p.abTest, blocksB: cloneBlockOverrides(p.abTest.blocksB) } : p.abTest,
            })),
          }
        : {}),
    }));
    return { ...res, breakpointId: res.ok ? created.id : undefined };
  };

  deleteBreakpoint = (
    breakpointId: string,
    options: {
      mode: 'remove' | 'transfer';
      targetBreakpointId?: string;
      conflictPolicy?: 'keep-target' | 'overwrite-target';
    } = { mode: 'remove' }
  ): MutationFeedback => {
    if (!this.canEditContent) return { ok: false, reason: 'Current role cannot delete breakpoints.' };
    let errorReason: string | undefined;
    const res = this.commitDocument(
      (current) => {
        const result = deleteBreakpointFromProject(current, breakpointId, options);
        if (!result.ok) {
          errorReason = result.reason;
          return current;
        }
        return result.project;
      },
      { notifyOnReject: false }
    );
    if (!res.ok) {
      const reason = errorReason || res.reason;
      if (errorReason) {
        this.hooks.onNotify?.({ variant: 'destructive', title: 'Cannot delete breakpoint', description: reason });
      }
      return { ok: false, reason };
    }
    // Revalidate activeBreakpointId so UI never points at deleted breakpoint
    const nextBps = getProjectBreakpoints(this.state.document.project);
    const detected = resolveActiveBreakpointForWidth(nextBps, this.state.ui.viewport.viewportWidth);
    if (this.state.ui.viewport.activeBreakpointId === breakpointId) {
      this.setViewport({
        activeBreakpointId: detected.id,
        breakpointEditingMode: 'auto',
      });
    }
    return res;
  };

  resetBlockBreakpointOverrides = (
    blockId: string,
    breakpointId: string,
    opts?: { keys?: string[]; pseudoState?: StylePseudoState }
  ): MutationFeedback => {
    const existing = this.state.document.blockIndex.get(blockId);
    if (!existing) return { ok: false, reason: `Block "${blockId}" not found.` };
    if (this.isTargetLocked(blockId)) return this.notifyLocked('edited');

    const keys = opts?.keys;
    const pseudoState = opts?.pseudoState ?? 'normal';
    const isBase = isBaseBreakpointId(breakpointId);

    if (pseudoState === 'normal') {
      if (isBase) {
        if (!keys || keys.length === 0) {
          return this.updateBlock(blockId, { styles: {} });
        }
        const nextStyles: StyleRecord = { ...(existing.styles as StyleRecord) };
        for (const k of keys) delete nextStyles[k];
        return this.updateBlock(blockId, { styles: nextStyles as ComponentStyle });
      }
      const nextResp = { ...(existing.responsive || {}) };
      const currBucket = nextResp[breakpointId];
      if (!currBucket) return { ok: true };
      if (!keys || keys.length === 0) {
        delete nextResp[breakpointId];
      } else {
        const nextBucket: StyleRecord = { ...(currBucket as StyleRecord) };
        for (const k of keys) delete nextBucket[k];
        if (Object.keys(nextBucket).length > 0) nextResp[breakpointId] = nextBucket as ComponentStyle;
        else delete nextResp[breakpointId];
      }
      return this.updateBlock(blockId, {
        responsive: Object.keys(nextResp).length > 0 ? nextResp : undefined,
      });
    }

    const st = pseudoState as InteractivePseudoState;
    const prevStates: BlockStateStyles = { ...(existing.stateStyles || {}) };
    if (isBase) {
      const curr = prevStates[st];
      if (!curr) return { ok: true };
      if (!keys || keys.length === 0) {
        delete prevStates[st];
      } else {
        const nextSt = { ...curr };
        for (const k of keys) delete nextSt[k];
        if (Object.keys(nextSt).length > 0) prevStates[st] = nextSt;
        else delete prevStates[st];
      }
      return this.updateBlock(blockId, { stateStyles: prevStates });
    }
    const respMap = { ...(prevStates.responsive || {}) };
    const bucket = { ...(respMap[breakpointId] || {}) };
    const stBucket = bucket[st];
    if (!stBucket) return { ok: true };
    if (!keys || keys.length === 0) {
      delete bucket[st];
    } else {
      const nextSt = { ...stBucket };
      for (const k of keys) delete nextSt[k];
      if (Object.keys(nextSt).length > 0) bucket[st] = nextSt;
      else delete bucket[st];
    }
    if (Object.keys(bucket).length > 0) respMap[breakpointId] = bucket;
    else delete respMap[breakpointId];
    prevStates.responsive = respMap;
    if (breakpointId === 'tablet') delete prevStates.tablet;
    if (breakpointId === 'mobile') delete prevStates.mobile;
    return this.updateBlock(blockId, { stateStyles: prevStates });
  };

  resetStyleClassBreakpointOverrides = (
    classId: string,
    breakpointId: string,
    opts?: { keys?: string[]; pseudoState?: StylePseudoState }
  ): MutationFeedback => {
    if (!this.canEditContent) return { ok: false, reason: 'Current role is read-only.' };
    const isBase = isBaseBreakpointId(breakpointId);
    const keys = opts?.keys;
    const pseudoState = opts?.pseudoState ?? 'normal';
    return this.commitDocument((current) => ({
      ...current,
      styleClasses: (current.styleClasses || []).map((cls) => {
        if (cls.id !== classId) return cls;
        if (pseudoState === 'normal') {
          if (isBase) {
            if (!keys?.length) return { ...cls, styles: {}, updatedAt: Date.now() };
            const next = { ...cls.styles };
            for (const k of keys) delete next[k];
            return { ...cls, styles: next, updatedAt: Date.now() };
          }
          const nextResp = { ...(cls.responsive || {}) };
          if (!keys?.length) {
            delete nextResp[breakpointId];
          } else if (nextResp[breakpointId]) {
            const nextBucket = { ...nextResp[breakpointId]! };
            for (const k of keys) delete nextBucket[k];
            if (Object.keys(nextBucket).length > 0) nextResp[breakpointId] = nextBucket;
            else delete nextResp[breakpointId];
          }
          return {
            ...cls,
            responsive: Object.keys(nextResp).length > 0 ? nextResp : undefined,
            updatedAt: Date.now(),
          };
        }
        const st = pseudoState as InteractivePseudoState;
        if (isBase) {
          const nextStates = { ...(cls.states || {}) };
          if (!keys?.length) delete nextStates[st];
          else if (nextStates[st]) {
            const nextSt = { ...nextStates[st]! };
            for (const k of keys) delete nextSt[k];
            if (Object.keys(nextSt).length > 0) nextStates[st] = nextSt;
            else delete nextStates[st];
          }
          return { ...cls, states: nextStates, updatedAt: Date.now() };
        }
        const nextRespStates = { ...(cls.responsiveStates || {}) };
        const bucket = { ...(nextRespStates[breakpointId] || {}) };
        if (!keys?.length) delete bucket[st];
        else if (bucket[st]) {
          const nextSt = { ...bucket[st]! };
          for (const k of keys) delete nextSt[k];
          if (Object.keys(nextSt).length > 0) bucket[st] = nextSt;
          else delete bucket[st];
        }
        if (Object.keys(bucket).length > 0) nextRespStates[breakpointId] = bucket;
        else delete nextRespStates[breakpointId];
        return {
          ...cls,
          responsiveStates: Object.keys(nextRespStates).length > 0 ? nextRespStates : undefined,
          updatedAt: Date.now(),
        };
      }),
    }));
  };

  updateDesignTokenResponsiveValue = (
    tokenId: string,
    breakpointId: string,
    value: string
  ): MutationFeedback => {
    if (isBaseBreakpointId(breakpointId)) {
      return this.updateDesignToken(tokenId, { value });
    }
    const currentTokens = this.state.document.project.designTokens || [];
    const target = currentTokens.find((t) => t.id === tokenId);
    if (!target) return { ok: false, reason: 'Design token not found.' };
    const trimmed = value.trim();
    if (trimmed) {
      const map = buildTokenLookup(this.state.document.project);
      if (wouldCreateTokenCycle(tokenId, trimmed, map)) {
        return { ok: false, reason: 'Circular token reference is not allowed.' };
      }
    }
    return this.commitDocument((current) => ({
      ...current,
      designTokens: (current.designTokens || []).map((t) => {
        if (t.id !== tokenId) return t;
        const nextVals = { ...(t.responsiveValues || {}) };
        if (!trimmed) delete nextVals[breakpointId];
        else nextVals[breakpointId] = trimmed;
        return {
          ...t,
          responsiveValues: Object.keys(nextVals).length > 0 ? nextVals : undefined,
        };
      }),
    }));
  };

  updateBlockResponsiveMedia = (
    blockId: string,
    breakpointId: string,
    entry: ResponsiveMediaEntry | undefined
  ): MutationFeedback => {
    const existing = this.state.document.blockIndex.get(blockId);
    if (!existing) return { ok: false, reason: `Block "${blockId}" not found.` };
    if (this.isTargetLocked(blockId)) return this.notifyLocked('edited');
    if (isBaseBreakpointId(breakpointId)) {
      if (entry?.src) return this.updateBlockProps(blockId, { src: sanitizeImageUrl(entry.src) });
      return { ok: false, reason: 'Base media uses block src property.' };
    }

    const nextMedia = { ...(existing.responsiveMedia || {}) };
    if (!entry || (!entry.src && !entry.srcset && !entry.sizes)) {
      delete nextMedia[breakpointId];
    } else {
      const cleanSrc = entry.src ? sanitizeImageUrl(entry.src) : undefined;
      if (entry.src && !cleanSrc) {
        return { ok: false, reason: 'Responsive image URL is invalid or unsafe.' };
      }
      // Validate each srcset candidate URL
      let cleanSrcset: string | undefined;
      if (entry.srcset && entry.srcset.trim()) {
        const candidates = entry.srcset
          .split(',')
          .map((part) => part.trim())
          .filter(Boolean);
        const safeParts: string[] = [];
        for (const cand of candidates.slice(0, 8)) {
          const [url, desc] = cand.split(/\s+/);
          const safeUrl = sanitizeImageUrl(url);
          if (!safeUrl) {
            return { ok: false, reason: `Invalid URL in srcset: "${url}".` };
          }
          if (desc && !/^\d+(?:w|x)$/i.test(desc)) {
            return { ok: false, reason: `Invalid srcset descriptor "${desc}". Expected e.g. 800w or 2x.` };
          }
          safeParts.push(desc ? `${safeUrl} ${desc}` : safeUrl);
        }
        cleanSrcset = safeParts.join(', ');
      }
      const cleanSizes = entry.sizes ? entry.sizes.replace(/[<>;"`{}]/g, '').trim().slice(0, 200) : undefined;
      nextMedia[breakpointId] = {
        ...(cleanSrc ? { src: cleanSrc } : {}),
        ...(cleanSrcset ? { srcset: cleanSrcset } : {}),
        ...(cleanSizes ? { sizes: cleanSizes } : {}),
      };
    }

    return this.updateBlock(blockId, {
      responsiveMedia: Object.keys(nextMedia).length > 0 ? nextMedia : undefined,
    });
  };

  updateBlockResponsiveAnimation = (
    blockId: string,
    breakpointId: string,
    override: ResponsiveAnimationOverride | undefined
  ): MutationFeedback => {
    const existing = this.state.document.blockIndex.get(blockId);
    if (!existing) return { ok: false, reason: `Block "${blockId}" not found.` };
    if (this.isTargetLocked(blockId)) return this.notifyLocked('edited');
    if (isBaseBreakpointId(breakpointId)) {
      return { ok: false, reason: 'Base animation uses cssAnimation directly.' };
    }
    const nextMap = { ...(existing.responsiveAnimation || {}) };
    if (!override) {
      delete nextMap[breakpointId];
    } else {
      const clean: ResponsiveAnimationOverride = {};
      if (override.enabled !== undefined) clean.enabled = Boolean(override.enabled);
      if (override.durationMs !== undefined && Number.isFinite(override.durationMs)) {
        clean.durationMs = Math.max(0, Math.min(60_000, Math.round(override.durationMs)));
      }
      if (override.delayMs !== undefined && Number.isFinite(override.delayMs)) {
        clean.delayMs = Math.max(0, Math.min(60_000, Math.round(override.delayMs)));
      }
      if (Object.keys(clean).length > 0) nextMap[breakpointId] = clean;
      else delete nextMap[breakpointId];
    }
    return this.updateBlock(blockId, {
      responsiveAnimation: Object.keys(nextMap).length > 0 ? nextMap : undefined,
    });
  };

  applyResponsiveLayoutPreset = (blockId: string, presetId: string): MutationFeedback => {
    const existing = this.state.document.blockIndex.get(blockId);
    if (!existing) return { ok: false, reason: `Block "${blockId}" not found.` };
    if (this.isTargetLocked(blockId)) return this.notifyLocked('edited');

    const { preset, changes } = previewResponsiveLayoutPreset(this.state.document.project, presetId);
    if (!preset) return { ok: false, reason: `Unknown responsive preset "${presetId}".` };
    if (!isPresetApplicableToBlock(preset, existing.type)) {
      return { ok: false, reason: `${preset.name} is not applicable to ${existing.type} blocks.` };
    }

    this.beginTransaction();
    for (const ch of changes) {
      const res = this.updateBlockStyles(blockId, ch.styles, ch.breakpointId, 'normal');
      if (!res.ok) {
        this.cancelTransaction();
        return res;
      }
    }
    this.commitTransaction();
    return { ok: true };
  };

  // -------------------------------------------------------------------------
  // Page & Theme & Project Actions
  // -------------------------------------------------------------------------
  addPage = (): void => {
    this.addPageWithOptions({ mode: 'starter' });
  };

  addPageWithOptions = (opts?: {
    mode?: 'blank' | 'starter' | 'duplicate' | 'section';
    name?: string;
    slug?: string;
    sourcePageId?: string;
    sectionBlocks?: EditorComponent[];
    parentId?: string | null;
    folderId?: string | null;
  }): MutationFeedback & { pageId?: string } => {
    if (!this.canEditStructure) return { ok: false, reason: 'Current role cannot add pages.' };
    if (opts?.mode === 'duplicate' && opts.sourcePageId) {
      return this.duplicatePage(opts.sourcePageId);
    }

    const id = uid('page');
    const res = this.commitDocument((current) => {
      const pageName = opts?.name?.trim().slice(0, 120) || 'New page';
      const candidateSlug = opts?.slug ? opts.slug : pageName === 'New page' ? 'new-page' : pageName;
      const slug = suggestUniqueSlug(candidateSlug, current.pages);
      const now = Date.now();
      let blocks: EditorComponent[] = [];
      if (opts?.mode === 'section' && opts.sectionBlocks?.length) {
        blocks = cloneBlocksForSection(opts.sectionBlocks);
      } else if (opts?.mode !== 'blank') {
        const hasGlobalHeader = (current.globals?.globalAssignments || []).some(
          (a) => a.enabled && a.role === 'header'
        );
        const hasGlobalFooter = (current.globals?.globalAssignments || []).some(
          (a) => a.enabled && a.role === 'footer'
        );
        if (!hasGlobalHeader) {
          const nav = current.globals?.headerBlock ? structuredClone(current.globals.headerBlock) : makeBlock('Navbar');
          nav.id = uid('navbar');
          blocks.push(nav);
        }
        blocks.push(makeBlock('Heading'), makeBlock('Text'));
        if (!hasGlobalFooter) {
          const footer = current.globals?.footerBlock ? structuredClone(current.globals.footerBlock) : makeBlock('Footer');
          footer.id = uid('footer');
          blocks.push(footer);
        }
      }
      const page: SitePage = {
        id,
        name: pageName,
        slug,
        title: `${pageName} | ${current.name}`,
        description: '',
        status: 'active',
        isHomepage: false,
        parentId: opts?.parentId ?? null,
        folderId: opts?.folderId ?? null,
        createdAt: now,
        updatedAt: now,
        blocks,
      };
      return { ...current, pages: [...current.pages, page], activePageId: id };
    });
    if (res.ok) {
      this.setState((prev) => ({
        ...prev,
        ui: { ...prev.ui, selectedId: null, selectedIds: [], inspectorTab: 'page' },
      }));
    }
    return { ...res, pageId: res.ok ? id : undefined };
  };

  duplicatePage = (pageId: string): MutationFeedback & { pageId?: string } => {
    if (!this.canEditStructure) return { ok: false, reason: 'Current role cannot duplicate pages.' };
    const copy = duplicatePageRecord(this.state.document.project, pageId);
    if (!copy) return { ok: false, reason: 'Source page not found.' };
    const res = this.commitDocument((current) => {
      const idx = current.pages.findIndex((p) => p.id === pageId);
      const nextPages = [...current.pages];
      if (idx >= 0) nextPages.splice(idx + 1, 0, copy);
      else nextPages.push(copy);
      return { ...current, pages: nextPages, activePageId: copy.id };
    });
    if (res.ok) {
      this.setState((prev) => ({
        ...prev,
        ui: { ...prev.ui, selectedId: null, selectedIds: [], inspectorTab: 'page' },
      }));
    }
    return { ...res, pageId: res.ok ? copy.id : undefined };
  };

  setHomepage = (pageId: string): MutationFeedback => {
    if (!this.canEditStructure) return { ok: false, reason: 'Current role cannot change homepage.' };
    if (!this.state.document.project.pages.some((p) => p.id === pageId)) {
      return { ok: false, reason: 'Page not found.' };
    }
    return this.commitDocument((current) => ({
      ...current,
      homepagePageId: pageId,
      pages: current.pages.map((p) => ({
        ...p,
        isHomepage: p.id === pageId,
        status: p.id === pageId && p.status === 'draft' ? 'active' : p.status,
      })),
    }));
  };

  updatePageSlugSafely = (
    pageId: string,
    rawSlug: string,
    opts?: { updateInternalLinks?: boolean }
  ): MutationFeedback & { slug?: string } => {
    const pages = this.state.document.project.pages;
    const target = pages.find((p) => p.id === pageId);
    if (!target) return { ok: false, reason: 'Page not found.' };
    const check = validatePageSlug(rawSlug, pages, pageId);
    if (!check.ok) {
      return { ok: false, reason: check.error || 'Invalid URL slug.' };
    }
    const oldSlug = target.slug;
    const newSlug = check.normalized;
    const res = this.commitDocument((current) => {
      let next: SiteProject = {
        ...current,
        pages: current.pages.map((p) =>
          p.id === pageId ? { ...p, slug: newSlug, updatedAt: Date.now() } : p
        ),
      };
      if (opts?.updateInternalLinks) {
        next = rewriteInternalPageLinks(next, pageId, oldSlug, newSlug);
      }
      return next;
    });
    return { ...res, slug: res.ok ? newSlug : undefined };
  };

  movePageHierarchy = (
    pageId: string,
    targetParentId: string | null,
    targetFolderId?: string | null
  ): MutationFeedback => {
    if (!this.canEditStructure) return { ok: false, reason: 'Current role cannot reorganize pages.' };
    const pages = this.state.document.project.pages;
    if (!pages.some((p) => p.id === pageId)) return { ok: false, reason: 'Page not found.' };
    if (targetParentId !== null) {
      if (!pages.some((p) => p.id === targetParentId)) {
        return { ok: false, reason: 'Target parent page not found.' };
      }
      if (wouldCreatePageCycle(pages, pageId, targetParentId)) {
        return { ok: false, reason: 'Cannot nest a page inside itself or its child.' };
      }
      if (getPageDepth(pages, targetParentId) + 1 >= MAX_PAGE_HIERARCHY_DEPTH) {
        return { ok: false, reason: `Maximum page nesting depth (${MAX_PAGE_HIERARCHY_DEPTH}) reached.` };
      }
    }
    return this.commitDocument((current) => ({
      ...current,
      pages: current.pages.map((p) =>
        p.id === pageId
          ? {
              ...p,
              parentId: targetParentId,
              ...(targetFolderId !== undefined ? { folderId: targetFolderId } : {}),
              updatedAt: Date.now(),
            }
          : p
      ),
    }));
  };

  createPageFolder = (name: string, parentId: string | null = null): MutationFeedback & { folderId?: string } => {
    if (!this.canEditStructure) return { ok: false, reason: 'Current role cannot create page folders.' };
    const clean = name.trim().slice(0, 80);
    if (!clean) return { ok: false, reason: 'Folder name cannot be empty.' };
    const now = Date.now();
    const folder: PageFolder = {
      id: uid('pgfld'),
      name: clean,
      parentId,
      sortOrder: (this.state.document.project.pageFolders || []).length,
      createdAt: now,
      updatedAt: now,
    };
    const res = this.commitDocument((current) => ({
      ...current,
      pageFolders: [...(current.pageFolders || []), folder],
    }));
    return { ...res, folderId: res.ok ? folder.id : undefined };
  };

  renamePageFolder = (folderId: string, name: string): MutationFeedback => {
    const clean = name.trim().slice(0, 80);
    if (!clean) return { ok: false, reason: 'Folder name cannot be empty.' };
    return this.commitDocument((current) => ({
      ...current,
      pageFolders: (current.pageFolders || []).map((f) =>
        f.id === folderId ? { ...f, name: clean, updatedAt: Date.now() } : f
      ),
    }));
  };

  deletePageFolder = (folderId: string, strategy: 'move-to-parent' | 'cancel' = 'move-to-parent'): MutationFeedback => {
    if (strategy === 'cancel') return { ok: false, reason: 'Cancelled.' };
    const folders = this.state.document.project.pageFolders || [];
    const target = folders.find((f) => f.id === folderId);
    if (!target) return { ok: false, reason: 'Page folder not found.' };
    return this.commitDocument((current) => ({
      ...current,
      pageFolders: (current.pageFolders || [])
        .filter((f) => f.id !== folderId)
        .map((f) => (f.parentId === folderId && !wouldCreatePageFolderCycle(folders, f.id, target.parentId) ? { ...f, parentId: target.parentId } : f)),
      pages: current.pages.map((p) => (p.folderId === folderId ? { ...p, folderId: target.parentId } : p)),
    }));
  };

  updatePage = (id: string, patch: Partial<SitePage>): void => {
    this.commitDocument((current) => {
      const nextPages = current.pages.map((page) => {
        if (page.id !== id) return page;
        const merged: SitePage = { ...page, ...patch, updatedAt: Date.now() };
        if (patch.slug !== undefined) {
          const check = validatePageSlug(patch.slug, current.pages, id);
          merged.slug = check.ok ? check.normalized : page.slug;
        }
        return merged;
      });
      return { ...current, pages: nextPages };
    });
  };

  deletePageSafely = (
    id: string,
    opts?: {
      childStrategy?: 'promote' | 'delete-children' | 'cancel';
      linkStrategy?: 'clear' | 'retarget';
      replacementPageId?: string;
    }
  ): MutationFeedback => {
    if (!this.canEditStructure) return { ok: false, reason: 'Current role cannot delete pages.' };
    if (opts?.childStrategy === 'cancel') return { ok: false, reason: 'Cancelled.' };
    const proj = this.state.document.project;
    if (proj.pages.length <= 1) {
      return { ok: false, reason: 'A website must keep at least one active page.' };
    }
    const target = proj.pages.find((p) => p.id === id);
    if (!target) return { ok: false, reason: 'Page not found.' };

    const home = getProjectHomepage(proj);
    if (home.id === id) {
      return { ok: false, reason: 'Set another page as Homepage before deleting the current homepage.' };
    }

    const res = this.commitDocument((current) => {
      const idx = current.pages.findIndex((p) => p.id === id);
      const tgt = current.pages[idx];
      if (!tgt || current.pages.length <= 1) return current;

      const toDeleteIds = new Set<string>([id]);
      if (opts?.childStrategy === 'delete-children') {
        let added = true;
        while (added) {
          added = false;
          for (const candidate of current.pages) {
            if (candidate.parentId && toDeleteIds.has(candidate.parentId) && !toDeleteIds.has(candidate.id)) {
              if (candidate.id === getProjectHomepage(current).id) {
                continue;
              }
              toDeleteIds.add(candidate.id);
              added = true;
            }
          }
        }
      }

      const remaining = current.pages
        .filter((p) => !toDeleteIds.has(p.id))
        .map((p) => (p.parentId && toDeleteIds.has(p.parentId) ? { ...p, parentId: tgt.parentId ?? null } : p));
      if (remaining.length === 0) return current;

      const snapshot: DeletedPageSnapshot = {
        id: uid('delpg'),
        deletedAt: Date.now(),
        page: structuredClone(tgt),
        index: idx,
      };
      const prevDeleted = current.deletedPages || [];
      const nextDeleted = [snapshot, ...prevDeleted].slice(0, 15);

      const replacement = opts?.replacementPageId
        ? remaining.find((p) => p.id === opts.replacementPageId) || null
        : null;

      let nextProj: SiteProject = {
        ...current,
        pages: remaining,
        activePageId: toDeleteIds.has(current.activePageId) ? remaining[0].id : current.activePageId,
        deletedPages: nextDeleted,
        globals: {
          ...current.globals,
          globalAssignments: current.globals?.globalAssignments?.map((a) => ({
            ...a,
            excludedPageIds: a.excludedPageIds?.filter((pid) => !toDeleteIds.has(pid)),
          })),
        },
      };

      if (opts?.linkStrategy === 'retarget' || opts?.linkStrategy === 'clear') {
        nextProj = retargetOrClearInternalPageLinks(nextProj, tgt, replacement);
      }
      return nextProj;
    });

    if (res.ok) {
      this.setState((prev) => ({ ...prev, ui: { ...prev.ui, selectedId: null, selectedIds: [] } }));
    }
    return res;
  };

  deletePage = (id: string): void => {
    const proj = this.state.document.project;
    if (proj.pages.length <= 1) return;
    const home = getProjectHomepage(proj);
    if (home.id === id) {
      this.hooks.onNotify?.({
        variant: 'destructive',
        title: 'Cannot delete homepage',
        description: 'Assign another page as Homepage first before deleting this page.',
      });
      return;
    }
    this.deletePageSafely(id, { childStrategy: 'promote', linkStrategy: 'clear' });
  };

  restoreDeletedPage = (snapshotId: string): MutationFeedback & { pageId?: string } => {
    if (!this.canEditStructure) return { ok: false, reason: 'Current role cannot restore pages.' };
    const snap = (this.state.document.project.deletedPages || []).find((d) => d.id === snapshotId);
    if (!snap) return { ok: false, reason: 'Deleted page snapshot not found.' };

    let restoredId = snap.page.id;
    const res = this.commitDocument((current) => {
      const restored = structuredClone(snap.page);
      if (current.pages.some((p) => p.id === restored.id)) {
        restored.id = uid('page');
      }
      restoredId = restored.id;
      restored.isHomepage = false;
      restored.slug = suggestUniqueSlug(restored.slug || restored.name, current.pages);
      restored.updatedAt = Date.now();
      const at = Math.max(0, Math.min(snap.index, current.pages.length));
      const nextPages = [...current.pages.slice(0, at), restored, ...current.pages.slice(at)];
      return {
        ...current,
        pages: nextPages,
        activePageId: restored.id,
        deletedPages: (current.deletedPages || []).filter((d) => d.id !== snapshotId),
      };
    });
    return { ...res, pageId: res.ok ? restoredId : undefined };
  };

  setActivePage = (id: string): void => {
    if (!this.state.document.project.pages.some((p) => p.id === id)) return;
    this.activeTransactionBaseline = null;
    this.setState((prev) => ({
      ...prev,
      ui: {
        ...prev.ui,
        editingComponentId: null,
        activeVariant: 'A',
        selectedId: null,
        selectedIds: [],
        hoveredId: null,
        activeStyleClassId: null,
        liveStylePreview: null,
      },
    }));
    this.commitDocument((current) => (current.activePageId === id ? current : { ...current, activePageId: id }));
  };

  reorderPage = (id: string, direction: -1 | 1): void => {
    this.commitDocument((current) => {
      const index = current.pages.findIndex((page) => page.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.pages.length) return current;
      const pages = [...current.pages];
      [pages[index], pages[target]] = [pages[target], pages[index]];
      return { ...current, pages };
    });
  };

  updateTheme = (patch: Partial<SiteTheme>): void => {
    this.commitDocument((current) => ({ ...current, theme: { ...current.theme, ...patch } }));
  };

  renameProject = (name: string): void => {
    const clean = name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120);
    if (!clean) return;
    this.commitDocument((current) => ({ ...current, name: clean }));
  };

  // -------------------------------------------------------------------------
  // History Actions
  // -------------------------------------------------------------------------
  undo = (): boolean => {
    const { past, future } = this.state.history;
    if (past.length === 0) return false;
    const previous = past[past.length - 1];
    const current = this.state.document.project;
    const stamped: SiteProject = { ...previous, updatedAt: Date.now() };
    const nextIndex = buildBlockIndex(getActiveEditorBlocks(stamped, this.state.ui));
    const nextBps = getProjectBreakpoints(stamped);

    this.setState((prev) => {
      const nextSelectedIds = prev.ui.selectedIds.filter((id) => nextIndex.has(id));
      const nextSelectedId =
        prev.ui.selectedId && nextIndex.has(prev.ui.selectedId)
          ? prev.ui.selectedId
          : (nextSelectedIds[nextSelectedIds.length - 1] ?? null);
      const currBp = prev.ui.viewport.activeBreakpointId;
      const bpStillExists = isBaseBreakpointId(currBp) || nextBps.some((b) => b.id === currBp);
      const nextBp = bpStillExists
        ? currBp
        : resolveActiveBreakpointForWidth(nextBps, prev.ui.viewport.viewportWidth).id;
      return {
        ...prev,
        document: { project: stamped, blockIndex: nextIndex },
        ui: {
          ...prev.ui,
          selectedId: nextSelectedId,
          selectedIds: nextSelectedIds,
          hoveredId: null,
          viewport: nextBp === currBp ? prev.ui.viewport : { ...prev.ui.viewport, activeBreakpointId: nextBp },
        },
        history: {
          past: prev.history.past.slice(0, -1),
          future: [current, ...future],
        },
      };
    });

    this.hooks.onUndoRedoApplied?.(stamped);
    return true;
  };

  redo = (): boolean => {
    const { past, future } = this.state.history;
    if (future.length === 0) return false;
    const next = future[0];
    const current = this.state.document.project;
    const stamped: SiteProject = { ...next, updatedAt: Date.now() };
    const nextIndex = buildBlockIndex(getActiveEditorBlocks(stamped, this.state.ui));
    const nextBps = getProjectBreakpoints(stamped);

    this.setState((prev) => {
      const nextSelectedIds = prev.ui.selectedIds.filter((id) => nextIndex.has(id));
      const nextSelectedId =
        prev.ui.selectedId && nextIndex.has(prev.ui.selectedId)
          ? prev.ui.selectedId
          : (nextSelectedIds[nextSelectedIds.length - 1] ?? null);
      const currBp = prev.ui.viewport.activeBreakpointId;
      const bpStillExists = isBaseBreakpointId(currBp) || nextBps.some((b) => b.id === currBp);
      const nextBp = bpStillExists
        ? currBp
        : resolveActiveBreakpointForWidth(nextBps, prev.ui.viewport.viewportWidth).id;
      return {
        ...prev,
        document: { project: stamped, blockIndex: nextIndex },
        ui: {
          ...prev.ui,
          selectedId: nextSelectedId,
          selectedIds: nextSelectedIds,
          hoveredId: null,
          viewport: nextBp === currBp ? prev.ui.viewport : { ...prev.ui.viewport, activeBreakpointId: nextBp },
        },
        history: {
          past: [...past.slice(-(MAX_HISTORY_ENTRIES - 1)), current],
          future: prev.history.future.slice(1),
        },
      };
    });

    this.hooks.onUndoRedoApplied?.(stamped);
    return true;
  };

  // -------------------------------------------------------------------------
  // Project Load / Import / Reset / Recovery
  // -------------------------------------------------------------------------
  applyPublishedSnapshot = (published: SiteProject): void => {
    const nextIndex = buildBlockIndex(getActivePageBlocks(published, this.state.ui.activeVariant));
    this.setState((prev) => ({
      ...prev,
      document: { project: published, blockIndex: nextIndex },
    }));
  };

  loadProjectClean = (project: SiteProject): void => {
    const variant = this.state.ui.activeVariant;
    const nextIndex = buildBlockIndex(getActivePageBlocks(project, variant));
    const nextBps = getProjectBreakpoints(project);
    this.activeTransactionBaseline = null;
    this.setState((prev) => ({
      ...prev,
      document: { project, blockIndex: nextIndex },
      ui: {
        ...prev.ui,
        editingComponentId: null,
        selectedId: null,
        selectedIds: [],
        hoveredId: null,
        activeStyleClassId: null,
        liveStylePreview: null,
        activeStylePseudoState: 'normal',
        activeLang: project.languages?.defaultLang || 'en',
        viewport: {
          ...prev.ui.viewport,
          activeBreakpointId: resolveActiveBreakpointForWidth(nextBps, prev.ui.viewport.viewportWidth).id,
        },
      },
      history: { past: [], future: [] },
    }));
  };

  importProjectJson = (json: string, maxBytes = 15 * 1024 * 1024): boolean => {
    if (typeof json !== 'string' || json.length === 0) {
      this.hooks.onNotify?.({ variant: 'destructive', title: 'Import failed', description: 'File was empty.' });
      return false;
    }
    if (json.length > maxBytes) {
      this.hooks.onNotify?.({ variant: 'destructive', title: 'Import failed', description: 'Project file is too large.' });
      return false;
    }
    try {
      const parsed = JSON.parse(json);
      const result = normalizeIncomingProject(parsed);
      if (result.fatal) {
        const firstIssue = result.issues[0];
        const detail = firstIssue ? `${firstIssue.path || 'root'}: ${firstIssue.message}` : 'Invalid project data.';
        this.hooks.onNotify?.({
          variant: 'destructive',
          title: 'Import rejected (project unchanged)',
          description: detail,
        });
        return false;
      }
      this.commitDocument(() => result.project);
      // Clear history across unrelated project import so undo doesn't mix projects
      this.setState((prev) => ({
        ...prev,
        ui: { ...prev.ui, selectedId: null, selectedIds: [], hoveredId: null },
        history: { past: [], future: [] },
      }));
      this.hooks.onNotify?.({
        title: 'Project imported',
        description: result.repairs.length
          ? `Imported with ${result.repairs.length} non-destructive update${result.repairs.length === 1 ? '' : 's'}.`
          : 'Your site is ready to edit.',
      });
      return true;
    } catch {
      this.hooks.onNotify?.({ variant: 'destructive', title: 'Import failed', description: 'Invalid CanvasCraft project JSON.' });
      return false;
    }
  };

  repairFromRawJson = (rawJson: string, siteId: string): { ok: boolean; project?: SiteProject; repairs?: string[] } => {
    const parsed = JSON.parse(rawJson);
    const fallback = starterProject('Recovered Site', siteId);
    const repaired = repairProject(parsed, fallback);
    if (repaired.fatal) {
      return { ok: false, repairs: repaired.repairs };
    }
    this.loadProjectClean(repaired.project);
    this.setOperationalState({ recoveryState: null });
    return { ok: true, project: repaired.project, repairs: repaired.repairs };
  };

  // -------------------------------------------------------------------------
  // Ephemeral UI State Actions (NEVER modify document, history, or autosave!)
  // -------------------------------------------------------------------------
  selectBlock = (id: string | null): void => {
    if (id !== null && !this.state.document.blockIndex.has(id)) {
      const found = findBlockIncludingSlots(getActiveEditorBlocks(this.state.document.project, this.state.ui), id);
      if (!found) id = null;
    }
    this.setState((prev) => {
      const nextIds = id ? [id] : [];
      const nextTab = id ? 'block' : prev.ui.inspectorTab;
      if (
        prev.ui.selectedId === id &&
        prev.ui.selectedIds.length === nextIds.length &&
        prev.ui.selectedIds[0] === nextIds[0] &&
        prev.ui.inspectorTab === nextTab
      ) {
        return prev;
      }
      return {
        ...prev,
        ui: {
          ...prev.ui,
          selectedId: id,
          selectedIds: nextIds,
          inspectorTab: nextTab,
          activeStyleClassId: null,
          liveStylePreview: null,
        },
      };
    });
  };

  setSelection = (ids: string[], primaryId?: string | null): void => {
    const normalized = normalizeSelectionIds(ids, this.state.document.blockIndex);
    const nextPrimary =
      primaryId && normalized.includes(primaryId)
        ? primaryId
        : (normalized[normalized.length - 1] ?? null);
    this.setState((prev) => {
      const nextTab = nextPrimary ? 'block' : prev.ui.inspectorTab;
      const same =
        prev.ui.selectedId === nextPrimary &&
        prev.ui.inspectorTab === nextTab &&
        prev.ui.selectedIds.length === normalized.length &&
        prev.ui.selectedIds.every((val, i) => val === normalized[i]);
      if (same) return prev;
      return {
        ...prev,
        ui: {
          ...prev.ui,
          selectedId: nextPrimary,
          selectedIds: normalized,
          inspectorTab: nextTab,
          activeStyleClassId: null,
          liveStylePreview: null,
        },
      };
    });
  };

  toggleSelectBlock = (id: string, mode: 'replace' | 'toggle' | 'range' = 'toggle'): void => {
    if (!this.state.document.blockIndex.has(id)) return;
    if (mode === 'replace') {
      this.selectBlock(id);
      return;
    }
    if (mode === 'range') {
      const blocks = getActivePageBlocks(this.state.document.project, this.state.ui.activeVariant);
      const anchor = this.state.ui.selectedId;
      const range = selectRangeIds(blocks, anchor, id);
      this.setSelection(range, id);
      return;
    }
    const nextIds = toggleSelectionId(this.state.ui.selectedIds, id, this.state.document.blockIndex);
    const nextPrimary = nextIds.includes(id) ? id : (nextIds[nextIds.length - 1] ?? null);
    this.setSelection(nextIds, nextPrimary);
  };

  clearSelection = (): void => {
    this.selectBlock(null);
  };

  setViewport = (patch: Partial<CanvasViewportState>): void => {
    this.setState((prev) => {
      const curr = prev.ui.viewport;
      const nextWidth =
        patch.viewportWidth !== undefined ? clampViewportWidth(patch.viewportWidth) : curr.viewportWidth;
      const nextHeight =
        patch.viewportHeight !== undefined ? clampViewportHeight(patch.viewportHeight) : curr.viewportHeight;
      const next: CanvasViewportState = {
        ...curr,
        ...patch,
        zoom: patch.zoom !== undefined ? clampZoom(patch.zoom) : curr.zoom,
        panX: patch.panX !== undefined ? clampPan(patch.panX) : curr.panX,
        panY: patch.panY !== undefined ? clampPan(patch.panY) : curr.panY,
        viewportWidth: nextWidth,
        viewportHeight: nextHeight,
      };
      const changed = (Object.keys(next) as Array<keyof CanvasViewportState>).some(
        (k) => next[k] !== curr[k]
      );
      if (!changed) {
        return prev;
      }
      if (
        next.showGrid !== curr.showGrid ||
        next.showGuides !== curr.showGuides ||
        next.showDimensions !== curr.showDimensions ||
        next.snappingEnabled !== curr.snappingEnabled ||
        next.showRuler !== curr.showRuler ||
        next.showBreakpointMarkers !== curr.showBreakpointMarkers
      ) {
        saveCanvasPreferences({
          showGrid: next.showGrid,
          showGuides: next.showGuides,
          showDimensions: next.showDimensions,
          snappingEnabled: next.snappingEnabled,
          showRuler: next.showRuler,
          showBreakpointMarkers: next.showBreakpointMarkers,
        });
      }
      return { ...prev, ui: { ...prev.ui, viewport: next } };
    });
  };

  setZoom = (zoom: number): void => {
    this.setViewport({ zoom });
  };

  setPan = (panX: number, panY: number): void => {
    this.setViewport({ panX, panY });
  };

  resetViewport = (): void => {
    const bps = getProjectBreakpoints(this.state.document.project);
    const detected = resolveActiveBreakpointForWidth(bps, DEFAULT_DESKTOP_VIEWPORT_WIDTH);
    this.setState((prev) => ({
      ...prev,
      ui: {
        ...prev.ui,
        device: 'desktop',
        viewport: {
          ...prev.ui.viewport,
          zoom: 1,
          panX: 0,
          panY: 0,
          viewportWidth: DEFAULT_DESKTOP_VIEWPORT_WIDTH,
          viewportHeight: DEFAULT_DESKTOP_VIEWPORT_HEIGHT,
          viewportHeightMode: 'auto',
          selectedDevicePresetId: 'laptop',
          orientation: 'landscape',
          activeBreakpointId:
            prev.ui.viewport.breakpointEditingMode === 'auto'
              ? detected.id
              : prev.ui.viewport.activeBreakpointId,
        },
      },
    }));
  };

  setActiveTool = (activeTool: CanvasTool): void => {
    this.setViewport({ activeTool });
  };

  private inferLegacyDevice(viewportWidth: number, activeBreakpointId: string): PreviewDevice {
    if (activeBreakpointId === 'mobile' || viewportWidth <= 720) return 'mobile';
    if (activeBreakpointId === 'tablet' || viewportWidth <= 1024) return 'tablet';
    return 'desktop';
  }

  setViewportDimensions = (
    width: number,
    height?: number,
    opts?: { presetId?: string | null; orientation?: 'portrait' | 'landscape'; heightMode?: ViewportHeightMode }
  ): void => {
    const cleanW = clampViewportWidth(width);
    const cleanH = height !== undefined ? clampViewportHeight(height) : this.state.ui.viewport.viewportHeight;
    const bps = getProjectBreakpoints(this.state.document.project);
    const detected = resolveActiveBreakpointForWidth(bps, cleanW);
    const matchedPreset =
      opts?.presetId !== undefined ? opts.presetId : detectDevicePresetForDimensions(cleanW, cleanH)?.id ?? null;

    this.setState((prev) => {
      const nextBp =
        prev.ui.viewport.breakpointEditingMode === 'auto'
          ? detected.id
          : prev.ui.viewport.activeBreakpointId;
      return {
        ...prev,
        ui: {
          ...prev.ui,
          device: this.inferLegacyDevice(cleanW, nextBp),
          viewport: {
            ...prev.ui.viewport,
            viewportWidth: cleanW,
            viewportHeight: cleanH,
            viewportHeightMode: opts?.heightMode ?? prev.ui.viewport.viewportHeightMode,
            selectedDevicePresetId: matchedPreset,
            orientation: opts?.orientation ?? inferOrientation(cleanW, cleanH),
            activeBreakpointId: nextBp,
          },
        },
      };
    });
  };

  selectDevicePreset = (presetId: string): void => {
    const preset = getDevicePresetById(presetId);
    if (!preset) return;
    this.setViewportDimensions(preset.width, preset.height, {
      presetId: preset.id,
      orientation: inferOrientation(preset.width, preset.height),
    });
  };

  toggleViewportOrientation = (): void => {
    const curr = this.state.ui.viewport;
    const nextOrientation = curr.orientation === 'portrait' ? 'landscape' : 'portrait';
    this.setViewportDimensions(curr.viewportHeight, curr.viewportWidth, {
      presetId: curr.selectedDevicePresetId,
      orientation: nextOrientation,
    });
  };

  setViewportHeightMode = (viewportHeightMode: ViewportHeightMode): void => {
    this.setViewport({ viewportHeightMode });
  };

  setBreakpointEditingMode = (breakpointEditingMode: BreakpointEditingMode): void => {
    const bps = getProjectBreakpoints(this.state.document.project);
    const detected = resolveActiveBreakpointForWidth(bps, this.state.ui.viewport.viewportWidth);
    this.setViewport({
      breakpointEditingMode,
      ...(breakpointEditingMode === 'auto' ? { activeBreakpointId: detected.id } : {}),
    });
  };

  selectBreakpointTarget = (
    breakpointId: string,
    opts: { moveViewport?: boolean } = { moveViewport: true }
  ): void => {
    const bps = getProjectBreakpoints(this.state.document.project);
    const isBase = isBaseBreakpointId(breakpointId);
    const bp = isBase ? null : bps.find((b) => b.id === breakpointId) ?? null;
    if (!isBase && !bp) return;
    const targetId = isBase ? BASE_BREAKPOINT_ID : bp!.id;

    if (opts.moveViewport !== false) {
      const targetWidth = getRecommendedViewportWidthForBreakpoint(bps, targetId);
      const targetHeight = bp?.previewHeight ?? (targetWidth <= 720 ? 844 : targetWidth <= 1024 ? 1024 : 800);
      this.setState((prev) => ({
        ...prev,
        ui: {
          ...prev.ui,
          device: this.inferLegacyDevice(targetWidth, targetId),
          liveStylePreview: null,
          viewport: {
            ...prev.ui.viewport,
            viewportWidth: targetWidth,
            viewportHeight: clampViewportHeight(targetHeight),
            selectedDevicePresetId: detectDevicePresetForDimensions(targetWidth, targetHeight)?.id ?? null,
            orientation: inferOrientation(targetWidth, targetHeight),
            activeBreakpointId: targetId,
          },
        },
      }));
      return;
    }

    this.setState((prev) => ({
      ...prev,
      ui: {
        ...prev.ui,
        liveStylePreview: null,
        viewport: {
          ...prev.ui.viewport,
          breakpointEditingMode: 'pinned',
          activeBreakpointId: targetId,
        },
      },
    }));
  };

  setHoveredId = (id: string | null): void => {
    this.setState((prev) =>
      prev.ui.hoveredId === id ? prev : { ...prev, ui: { ...prev.ui, hoveredId: id } }
    );
  };

  setDevice = (device: PreviewDevice): void => {
    const bps = getProjectBreakpoints(this.state.document.project);
    const presetWidth = device === 'mobile' ? 390 : device === 'tablet' ? 768 : DEFAULT_DESKTOP_VIEWPORT_WIDTH;
    const presetHeight = device === 'mobile' ? 844 : device === 'tablet' ? 1024 : DEFAULT_DESKTOP_VIEWPORT_HEIGHT;
    const presetId = device === 'mobile' ? 'mobile' : device === 'tablet' ? 'tablet' : 'laptop';
    const hasExactBp = device === 'desktop' ? true : bps.some((b) => b.id === device);
    const targetBp = hasExactBp
      ? device
      : resolveActiveBreakpointForWidth(bps, presetWidth).id;
    this.setState((prev) => ({
      ...prev,
      ui: {
        ...prev.ui,
        device,
        liveStylePreview: null,
        viewport: {
          ...prev.ui.viewport,
          viewportWidth: presetWidth,
          viewportHeight: presetHeight,
          selectedDevicePresetId: presetId,
          orientation: inferOrientation(presetWidth, presetHeight),
          activeBreakpointId: targetBp,
        },
      },
    }));
  };

  setPreview = (preview: boolean): void => {
    this.setState((prev) => (prev.ui.preview === preview ? prev : { ...prev, ui: { ...prev.ui, preview } }));
  };

  setInspectorTab = (inspectorTab: InspectorTab): void => {
    this.setState((prev) =>
      prev.ui.inspectorTab === inspectorTab ? prev : { ...prev, ui: { ...prev.ui, inspectorTab } }
    );
  };

  setActiveVariant = (activeVariant: 'A' | 'B'): void => {
    this.setState((prev) => {
      if (prev.ui.activeVariant === activeVariant) return prev;
      const nextIndex = buildBlockIndex(getActivePageBlocks(prev.document.project, activeVariant));
      return {
        ...prev,
        document: { ...prev.document, blockIndex: nextIndex },
        ui: { ...prev.ui, activeVariant, selectedId: null, selectedIds: [], hoveredId: null },
      };
    });
  };

  setActiveLang = (activeLang: string): void => {
    this.setState((prev) =>
      prev.ui.activeLang === activeLang ? prev : { ...prev, ui: { ...prev.ui, activeLang } }
    );
  };

  setIsAiGeneratorOpen = (isAiGeneratorOpen: boolean): void => {
    this.setState((prev) =>
      prev.ui.isAiGeneratorOpen === isAiGeneratorOpen
        ? prev
        : { ...prev, ui: { ...prev.ui, isAiGeneratorOpen } }
    );
  };

  setIsMediaOpen = (isMediaOpen: boolean): void => {
    this.setState((prev) =>
      prev.ui.isMediaOpen === isMediaOpen ? prev : { ...prev, ui: { ...prev.ui, isMediaOpen } }
    );
  };

  setActiveStylePseudoState = (activeStylePseudoState: StylePseudoState): void => {
    this.setState((prev) =>
      prev.ui.activeStylePseudoState === activeStylePseudoState
        ? prev
        : { ...prev, ui: { ...prev.ui, activeStylePseudoState } }
    );
  };

  setActiveStyleClassId = (activeStyleClassId: string | null): void => {
    this.setState((prev) =>
      prev.ui.activeStyleClassId === activeStyleClassId
        ? prev
        : { ...prev, ui: { ...prev.ui, activeStyleClassId } }
    );
  };

  setLiveStylePreview = (liveStylePreview: LiveStylePreview | null): void => {
    this.setState((prev) =>
      prev.ui.liveStylePreview === liveStylePreview
        ? prev
        : { ...prev, ui: { ...prev.ui, liveStylePreview } }
    );
  };

  setSelectedBlockRect = (rect: { width: number; height: number } | null): void => {
    this.setState((prev) => {
      const curr = prev.ui.selectedBlockRect;
      if (curr === null && rect === null) return prev;
      if (curr && rect && Math.abs(curr.width - rect.width) < 0.5 && Math.abs(curr.height - rect.height) < 0.5) {
        return prev;
      }
      return { ...prev, ui: { ...prev.ui, selectedBlockRect: rect } };
    });
  };

  setResponsiveDiagnostics = (responsiveDiagnostics: ResponsiveDiagnosticsReport | null): void => {
    this.setState((prev) => ({
      ...prev,
      ui: { ...prev.ui, responsiveDiagnostics },
    }));
  };

  // -------------------------------------------------------------------------
  // Operational State Setters
  // -------------------------------------------------------------------------
  setOperationalState = (patch: Partial<OperationalState>): void => {
    this.setState((prev) => ({
      ...prev,
      operational: { ...prev.operational, ...patch },
    }));
  };

  // -------------------------------------------------------------------------
  // Phase 05: Section Templates & User-Created Reusable Sections
  // -------------------------------------------------------------------------
  insertSectionBlocks = (
    rawBlocks: EditorComponent[],
    index?: number,
    parentId?: string
  ): MutationFeedback & { insertedIds: string[] } => {
    if (!this.canEditStructure) {
      return { ok: false, reason: 'Current role cannot insert sections.', insertedIds: [] };
    }
    if (!Array.isArray(rawBlocks) || rawBlocks.length === 0) {
      return { ok: false, reason: 'Section contains no blocks.', insertedIds: [] };
    }
    if (parentId && this.isTargetLocked(parentId)) {
      return { ...this.notifyLocked('modified'), insertedIds: [] };
    }

    const existingIds = new Set(Array.from(this.state.document.blockIndex.keys()));
    const freshBlocks: EditorComponent[] = [];
    for (const raw of rawBlocks) {
      const cloned = cloneBlocksForSection([raw])[0];
      const ensureUnique = (b: EditorComponent) => {
        while (existingIds.has(b.id)) b.id = uid(b.type.toLowerCase());
        existingIds.add(b.id);
        if (b.children?.length) b.children.forEach(ensureUnique);
      };
      ensureUnique(cloned);
      freshBlocks.push(cloned);
    }

    let rejectionReason: string | undefined;
    const res = this.commitDocument(
      (current) =>
        mapActiveEditorBlocks(current, this.state.ui, (blocks) => {
          let next = blocks;
          const baseIdx = index !== undefined ? index : next.length;
          for (let i = 0; i < freshBlocks.length; i += 1) {
            const ins = insertBlockResult(next, freshBlocks[i], parentId ? undefined : baseIdx + i, parentId);
            if (ins.status !== 'SUCCESS') {
              rejectionReason = ins.reason;
              return blocks;
            }
            next = ins.blocks;
          }
          return next;
        }),
      { notifyOnReject: false }
    );

    if (!res.ok) {
      return { ok: false, reason: rejectionReason || res.reason, insertedIds: [] };
    }
    const insertedIds = freshBlocks.map((b) => b.id);
    this.setState((prev) => ({
      ...prev,
      ui: {
        ...prev.ui,
        selectedId: insertedIds[0] ?? null,
        selectedIds: insertedIds,
        inspectorTab: 'block',
      },
    }));
    return { ok: true, insertedIds };
  };

  saveReusableSection = (
    name: string,
    category = 'Custom',
    blockIds?: string[]
  ): MutationFeedback & { sectionId?: string } => {
    if (!this.canEditContent) return { ok: false, reason: 'Current role is read-only.' };
    const cleanName = name.trim().slice(0, 80);
    if (!cleanName) return { ok: false, reason: 'Section name cannot be empty.' };
    const targetIds = blockIds?.length ? blockIds : this.state.ui.selectedIds;
    if (!targetIds.length) return { ok: false, reason: 'Select at least one block to save.' };

    const activeBlocks = getActiveEditorBlocks(this.state.document.project, this.state.ui);
    const chosen = targetIds
      .map((id) => findBlock(activeBlocks, id))
      .filter((b): b is EditorComponent => Boolean(b));
    if (chosen.length === 0) return { ok: false, reason: 'Selected blocks could not be found.' };

    const now = Date.now();
    const template: ReusableSectionTemplate = {
      id: uid('rsec'),
      name: cleanName,
      category: category.trim().slice(0, 60) || 'Custom',
      blocks: cloneBlocksForSection(chosen),
      createdAt: now,
      updatedAt: now,
    };
    const res = this.commitDocument((current) => ({
      ...current,
      reusableSections: [...(current.reusableSections || []), template],
    }));
    return { ...res, sectionId: res.ok ? template.id : undefined };
  };

  renameReusableSection = (sectionId: string, name: string): MutationFeedback => {
    const clean = name.trim().slice(0, 80);
    if (!clean) return { ok: false, reason: 'Section name cannot be empty.' };
    return this.commitDocument((current) => ({
      ...current,
      reusableSections: (current.reusableSections || []).map((s) =>
        s.id === sectionId ? { ...s, name: clean, updatedAt: Date.now() } : s
      ),
    }));
  };

  duplicateReusableSection = (sectionId: string): MutationFeedback & { sectionId?: string } => {
    const existing = (this.state.document.project.reusableSections || []).find((s) => s.id === sectionId);
    if (!existing) return { ok: false, reason: 'Saved section not found.' };
    const now = Date.now();
    const copy: ReusableSectionTemplate = {
      ...structuredClone(existing),
      id: uid('rsec'),
      name: `${existing.name} Copy`,
      blocks: cloneBlocksForSection(existing.blocks),
      createdAt: now,
      updatedAt: now,
    };
    const res = this.commitDocument((current) => ({
      ...current,
      reusableSections: [...(current.reusableSections || []), copy],
    }));
    return { ...res, sectionId: res.ok ? copy.id : undefined };
  };

  deleteReusableSection = (sectionId: string): MutationFeedback => {
    return this.commitDocument((current) => ({
      ...current,
      reusableSections: (current.reusableSections || []).filter((s) => s.id !== sectionId),
    }));
  };

  // -------------------------------------------------------------------------
  // Phase 05: Reusable Component Definitions, Main Editing & Linked Instances
  // -------------------------------------------------------------------------
  createComponentFromSelection = (
    name: string,
    category = 'Custom',
    blockIds?: string[]
  ): MutationFeedback & { definitionId?: string; instanceId?: string } => {
    if (!this.canEditStructure) return { ok: false, reason: 'Current role cannot create components.' };
    const cleanName = name.trim().slice(0, 80);
    if (!cleanName) return { ok: false, reason: 'Component name is required.' };

    const targetIds = blockIds?.length ? blockIds : this.state.ui.selectedIds;
    if (!targetIds.length) return { ok: false, reason: 'Select a block or group of sibling blocks first.' };

    const activeBlocks = getActiveEditorBlocks(this.state.document.project, this.state.ui);
    for (const tid of targetIds) {
      if (isBlockOrAncestorLockedIncludingSlots(activeBlocks, tid)) {
        return this.notifyLocked('converted into a component');
      }
    }

    // Verify contiguous or single-parent sibling context
    const findParentAndIndex = (
      list: EditorComponent[],
      id: string,
      parentId: string | null = null
    ): { parentId: string | null; index: number; block: EditorComponent } | null => {
      for (let i = 0; i < list.length; i += 1) {
        if (list[i].id === id) return { parentId, index: i, block: list[i] };
        if (list[i].children?.length) {
          const found = findParentAndIndex(list[i].children!, id, list[i].id);
          if (found) return found;
        }
      }
      return null;
    };

    const locs = targetIds
      .map((id) => findParentAndIndex(activeBlocks, id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (locs.length !== targetIds.length) {
      return { ok: false, reason: 'Selected blocks must be inside the active tree (not inside nested read-only nodes).' };
    }
    const parentId = locs[0].parentId;
    if (locs.some((l) => l.parentId !== parentId)) {
      return { ok: false, reason: 'Multi-selected blocks must share the same parent container to create a component.' };
    }

    locs.sort((a, b) => a.index - b.index);
    for (let i = 1; i < locs.length; i += 1) {
      if (locs[i].index !== locs[i - 1].index + 1) {
        return { ok: false, reason: 'Multi-selected sibling blocks must be contiguous.' };
      }
    }

    const sourceBlocks = locs.map((l) => l.block);
    const definition = createComponentDefinitionFromBlocks(cleanName, category, sourceBlocks);
    if (this.state.ui.editingComponentId) {
      const defs = this.state.document.project.componentDefinitions || [];
      if (wouldCreateComponentCycle([...defs, definition], this.state.ui.editingComponentId, definition.id)) {
        return { ok: false, reason: 'Circular component reference is not allowed.' };
      }
    }

    const instanceBlock: EditorComponent = {
      id: uid('inst'),
      type: 'ComponentInstance',
      props: { label: definition.name },
      styles: {},
      componentInstance: {
        definitionId: definition.id,
      },
    };

    const selectedSet = new Set(targetIds);
    const firstIdx = locs[0].index;

    const res = this.commitDocument((current) => {
      const withDef: SiteProject = {
        ...current,
        componentDefinitions: [...(current.componentDefinitions || []), definition],
      };
      return mapActiveEditorBlocks(withDef, this.state.ui, (blocks) => {
        const replaceInList = (list: EditorComponent[]): EditorComponent[] => {
          if (parentId === null) {
            const before = list.slice(0, firstIdx).filter((b) => !selectedSet.has(b.id));
            const after = list.slice(firstIdx).filter((b) => !selectedSet.has(b.id));
            return [...before, instanceBlock, ...after];
          }
          return list.map((b) => {
            if (b.id === parentId && b.children) {
              const before = b.children.slice(0, firstIdx).filter((c) => !selectedSet.has(c.id));
              const after = b.children.slice(firstIdx).filter((c) => !selectedSet.has(c.id));
              return { ...b, children: [...before, instanceBlock, ...after] };
            }
            if (b.children?.length) {
              return { ...b, children: replaceInList(b.children) };
            }
            return b;
          });
        };
        return replaceInList(blocks);
      });
    });

    if (res.ok) {
      this.setState((prev) => ({
        ...prev,
        ui: {
          ...prev.ui,
          selectedId: instanceBlock.id,
          selectedIds: [instanceBlock.id],
          inspectorTab: 'block',
        },
      }));
    }
    return {
      ...res,
      definitionId: res.ok ? definition.id : undefined,
      instanceId: res.ok ? instanceBlock.id : undefined,
    };
  };

  enterComponentEditMode = (definitionId: string): boolean => {
    const def = (this.state.document.project.componentDefinitions || []).find((d) => d.id === definitionId);
    if (!def) return false;
    this.activeTransactionBaseline = null;
    const nextIndex = buildBlockIndex(def.rootTree);
    this.setState((prev) => ({
      ...prev,
      document: { ...prev.document, blockIndex: nextIndex },
      ui: {
        ...prev.ui,
        editingComponentId: def.id,
        selectedId: def.rootTree[0]?.id ?? null,
        selectedIds: def.rootTree[0] ? [def.rootTree[0].id] : [],
        hoveredId: null,
        activeStyleClassId: null,
        liveStylePreview: null,
      },
    }));
    return true;
  };

  exitComponentEditMode = (): void => {
    this.activeTransactionBaseline = null;
    const pageBlocks = getActivePageBlocks(this.state.document.project, this.state.ui.activeVariant);
    const nextIndex = buildBlockIndex(pageBlocks);
    this.setState((prev) => ({
      ...prev,
      document: { ...prev.document, blockIndex: nextIndex },
      ui: {
        ...prev.ui,
        editingComponentId: null,
        selectedId: null,
        selectedIds: [],
        hoveredId: null,
        activeStyleClassId: null,
        liveStylePreview: null,
      },
    }));
  };

  insertComponentInstance = (
    definitionId: string,
    index?: number,
    parentId?: string
  ): MutationFeedback & { instanceId?: string } => {
    const defs = this.state.document.project.componentDefinitions || [];
    const def = defs.find((d) => d.id === definitionId);
    if (!def) return { ok: false, reason: 'Component definition not found.' };

    if (this.state.ui.editingComponentId) {
      if (wouldCreateComponentCycle(defs, this.state.ui.editingComponentId, definitionId)) {
        const reason = `Cannot nest "${def.name}" inside itself or create a circular dependency.`;
        this.hooks.onNotify?.({ variant: 'destructive', title: 'Circular component reference', description: reason });
        return { ok: false, reason };
      }
    }

    const instanceBlock: EditorComponent = {
      id: uid('inst'),
      type: 'ComponentInstance',
      props: { label: def.name },
      styles: {},
      componentInstance: {
        definitionId: def.id,
        ...(def.defaultVariantId ? { selectedVariantId: def.defaultVariantId } : {}),
      },
    };
    const res = this.insertBlockTree(instanceBlock, index, parentId);
    return { ...res, instanceId: res.ok ? instanceBlock.id : undefined };
  };

  renameComponentDefinition = (definitionId: string, name: string): MutationFeedback => {
    const clean = name.trim().slice(0, 80);
    if (!clean) return { ok: false, reason: 'Component name cannot be empty.' };
    return this.commitDocument((current) => ({
      ...current,
      componentDefinitions: (current.componentDefinitions || []).map((d) =>
        d.id === definitionId ? { ...d, name: clean, updatedAt: Date.now() } : d
      ),
    }));
  };

  duplicateComponentDefinition = (definitionId: string): MutationFeedback & { definitionId?: string } => {
    const existing = (this.state.document.project.componentDefinitions || []).find((d) => d.id === definitionId);
    if (!existing) return { ok: false, reason: 'Component definition not found.' };
    const copy = duplicateComponentDefinitionPure(existing);
    const res = this.commitDocument((current) => ({
      ...current,
      componentDefinitions: [...(current.componentDefinitions || []), copy],
    }));
    return { ...res, definitionId: res.ok ? copy.id : undefined };
  };

  deleteComponentDefinition = (
    definitionId: string,
    mode: 'cancel' | 'detach' | 'remove' = 'cancel'
  ): MutationFeedback => {
    if (mode === 'cancel') return { ok: false, reason: 'Cancelled.' };
    const project = this.state.document.project;
    const def = (project.componentDefinitions || []).find((d) => d.id === definitionId);
    if (!def) return { ok: false, reason: 'Component definition not found.' };

    const usage = getComponentUsageSummary(project, definitionId);
    if (mode === 'detach' && usage.referencingDefinitionIds.length > 0) {
      // Detach nested instances inside referencing definitions as well
    }

    const res = this.commitDocument((current) => {
      const transformBlocks = (blocks: EditorComponent[], usedIds: Set<string>): EditorComponent[] => {
        const out: EditorComponent[] = [];
        for (const b of blocks) {
          if (b.type === 'ComponentInstance' && b.componentInstance?.definitionId === definitionId) {
            if (mode === 'detach') {
              out.push(...detachComponentInstanceToBlocks(current, b, usedIds));
            }
            continue;
          }
          let nextB = b;
          if (b.componentInstance?.slotContent) {
            const nextSlots: Record<string, EditorComponent[]> = {};
            for (const [sid, sBlocks] of Object.entries(b.componentInstance.slotContent)) {
              nextSlots[sid] = Array.isArray(sBlocks) ? transformBlocks(sBlocks, usedIds) : sBlocks;
            }
            nextB = { ...nextB, componentInstance: { ...b.componentInstance, slotContent: nextSlots } };
          }
          if (nextB.children?.length) {
            nextB = { ...nextB, children: transformBlocks(nextB.children, usedIds) };
          }
          out.push(nextB);
        }
        return out;
      };

      const nextPages = current.pages.map((p) => ({
        ...p,
        blocks: transformBlocks(p.blocks, new Set()),
        abTest: p.abTest
          ? { ...p.abTest, blocksB: transformBlocks(p.abTest.blocksB, new Set()) }
          : p.abTest,
      }));

      const nextDefs = (current.componentDefinitions || [])
        .filter((d) => d.id !== definitionId)
        .map((d) => ({
          ...d,
          rootTree: transformBlocks(d.rootTree, new Set()),
        }));

      const nextGlobals = current.globals?.globalAssignments
        ? {
            ...current.globals,
            globalAssignments: current.globals.globalAssignments.filter((a) => a.componentId !== definitionId),
          }
        : current.globals;

      return {
        ...current,
        componentDefinitions: nextDefs,
        pages: nextPages,
        globals: nextGlobals,
      };
    });

    if (res.ok && this.state.ui.editingComponentId === definitionId) {
      this.exitComponentEditMode();
    }
    return res;
  };

  exposeComponentProperty = (
    definitionId: string,
    input: {
      name: string;
      type: ComponentPropertyType;
      targetNodeId: string;
      targetField: string;
      defaultValue?: string | number | boolean;
      description?: string;
      options?: Array<{ label: string; value: string }>;
    }
  ): MutationFeedback & { propertyId?: string } => {
    const def = (this.state.document.project.componentDefinitions || []).find((d) => d.id === definitionId);
    if (!def) return { ok: false, reason: 'Component definition not found.' };
    if (!findBlock(def.rootTree, input.targetNodeId)) {
      return { ok: false, reason: 'Target node was not found inside this component.' };
    }

    const propDef: ComponentPropertyDef = {
      id: uid('prop'),
      name: input.name.trim().slice(0, 120),
      description: input.description,
      type: input.type,
      defaultValue: input.defaultValue ?? '',
      options: input.options,
      targetNodeId: input.targetNodeId,
      targetField: input.targetField,
    };

    const check = validatePropertyDef(propDef);
    if (!check.ok) {
      return { ok: false, reason: check.error };
    }

    const res = this.commitDocument((current) => ({
      ...current,
      componentDefinitions: (current.componentDefinitions || []).map((d) =>
        d.id === definitionId
          ? { ...d, properties: [...(d.properties || []), propDef], updatedAt: Date.now() }
          : d
      ),
    }));
    return { ...res, propertyId: res.ok ? propDef.id : undefined };
  };

  updateComponentPropertyDef = (
    definitionId: string,
    propertyId: string,
    patch: Partial<Pick<ComponentPropertyDef, 'name' | 'description' | 'defaultValue' | 'options'>>
  ): MutationFeedback => {
    return this.commitDocument((current) => ({
      ...current,
      componentDefinitions: (current.componentDefinitions || []).map((d) => {
        if (d.id !== definitionId) return d;
        return {
          ...d,
          properties: (d.properties || []).map((p) => (p.id === propertyId ? { ...p, ...patch } : p)),
          updatedAt: Date.now(),
        };
      }),
    }));
  };

  removeComponentProperty = (definitionId: string, propertyId: string): MutationFeedback => {
    return this.commitDocument((current) => ({
      ...current,
      componentDefinitions: (current.componentDefinitions || []).map((d) =>
        d.id === definitionId
          ? {
              ...d,
              properties: (d.properties || []).filter((p) => p.id !== propertyId),
              updatedAt: Date.now(),
            }
          : d
      ),
    }));
  };

  createComponentVariant = (
    definitionId: string,
    name: string,
    seedFromVariantId?: string
  ): MutationFeedback & { variantId?: string } => {
    const def = (this.state.document.project.componentDefinitions || []).find((d) => d.id === definitionId);
    if (!def) return { ok: false, reason: 'Component definition not found.' };
    const clean = name.trim().slice(0, 60);
    if (!clean) return { ok: false, reason: 'Variant name cannot be empty.' };

    const seed = seedFromVariantId ? def.variants.find((v) => v.id === seedFromVariantId) : undefined;
    const variant: ComponentVariantDef = {
      id: uid('var'),
      name: clean,
      propertyValues: seed?.propertyValues ? structuredClone(seed.propertyValues) : undefined,
      nodeOverrides: seed?.nodeOverrides ? structuredClone(seed.nodeOverrides) : undefined,
    };

    const res = this.commitDocument((current) => ({
      ...current,
      componentDefinitions: (current.componentDefinitions || []).map((d) =>
        d.id === definitionId
          ? {
              ...d,
              variants: [...(d.variants || []), variant],
              defaultVariantId: d.defaultVariantId || variant.id,
              updatedAt: Date.now(),
            }
          : d
      ),
    }));
    return { ...res, variantId: res.ok ? variant.id : undefined };
  };

  renameComponentVariant = (definitionId: string, variantId: string, name: string): MutationFeedback => {
    const clean = name.trim().slice(0, 60);
    if (!clean) return { ok: false, reason: 'Variant name cannot be empty.' };
    return this.commitDocument((current) => ({
      ...current,
      componentDefinitions: (current.componentDefinitions || []).map((d) =>
        d.id === definitionId
          ? {
              ...d,
              variants: (d.variants || []).map((v) => (v.id === variantId ? { ...v, name: clean } : v)),
              updatedAt: Date.now(),
            }
          : d
      ),
    }));
  };

  updateComponentVariantNodeOverride = (
    definitionId: string,
    variantId: string,
    defNodeId: string,
    overridePatch: Partial<ComponentNodeOverride>
  ): MutationFeedback => {
    return this.commitDocument((current) => ({
      ...current,
      componentDefinitions: (current.componentDefinitions || []).map((d) => {
        if (d.id !== definitionId) return d;
        return {
          ...d,
          variants: (d.variants || []).map((v) => {
            if (v.id !== variantId) return v;
            const prev = v.nodeOverrides?.[defNodeId] || {};
            return {
              ...v,
              nodeOverrides: {
                ...(v.nodeOverrides || {}),
                [defNodeId]: {
                  ...prev,
                  ...(overridePatch.props ? { props: { ...(prev.props || {}), ...overridePatch.props } } : {}),
                  ...(overridePatch.styles ? { styles: { ...(prev.styles || {}), ...overridePatch.styles } } : {}),
                  ...(overridePatch.responsive ? { responsive: { ...(prev.responsive || {}), ...overridePatch.responsive } } : {}),
                  ...(overridePatch.hidden !== undefined ? { hidden: overridePatch.hidden } : {}),
                },
              },
            };
          }),
          updatedAt: Date.now(),
        };
      }),
    }));
  };

  setDefaultComponentVariant = (definitionId: string, variantId: string): MutationFeedback => {
    return this.commitDocument((current) => ({
      ...current,
      componentDefinitions: (current.componentDefinitions || []).map((d) =>
        d.id === definitionId && d.variants.some((v) => v.id === variantId)
          ? { ...d, defaultVariantId: variantId, updatedAt: Date.now() }
          : d
      ),
    }));
  };

  deleteComponentVariant = (
    definitionId: string,
    variantId: string,
    reassignToVariantId?: string
  ): MutationFeedback => {
    return this.commitDocument((current) => {
      const def = (current.componentDefinitions || []).find((d) => d.id === definitionId);
      if (!def) return current;
      const remaining = (def.variants || []).filter((v) => v.id !== variantId);
      const fallbackVarId =
        reassignToVariantId && remaining.some((v) => v.id === reassignToVariantId)
          ? reassignToVariantId
          : remaining[0]?.id;

      const remapInstances = (blocks: EditorComponent[]): EditorComponent[] =>
        blocks.map((b) => {
          let next = b;
          if (
            b.type === 'ComponentInstance' &&
            b.componentInstance?.definitionId === definitionId &&
            b.componentInstance.selectedVariantId === variantId
          ) {
            next = {
              ...b,
              componentInstance: {
                ...b.componentInstance,
                selectedVariantId: fallbackVarId,
              },
            };
          }
          if (next.children?.length) {
            next = { ...next, children: remapInstances(next.children) };
          }
          return next;
        });

      return {
        ...current,
        componentDefinitions: (current.componentDefinitions || []).map((d) =>
          d.id === definitionId
            ? {
                ...d,
                variants: remaining,
                defaultVariantId: d.defaultVariantId === variantId ? fallbackVarId : d.defaultVariantId,
                updatedAt: Date.now(),
              }
            : d
        ),
        pages: current.pages.map((p) => ({
          ...p,
          blocks: remapInstances(p.blocks),
          abTest: p.abTest ? { ...p.abTest, blocksB: remapInstances(p.abTest.blocksB) } : p.abTest,
        })),
      };
    });
  };

  updateInstanceVariant = (instanceId: string, variantId: string | undefined): MutationFeedback => {
    const instance = this.state.document.blockIndex.get(instanceId);
    if (!instance || instance.type !== 'ComponentInstance' || !instance.componentInstance) {
      return { ok: false, reason: 'Component instance not found.' };
    }
    if (this.isTargetLocked(instanceId)) return this.notifyLocked('edited');
    const def = (this.state.document.project.componentDefinitions || []).find(
      (d) => d.id === instance.componentInstance!.definitionId
    );
    if (variantId && def && !def.variants.some((v) => v.id === variantId)) {
      return { ok: false, reason: 'Selected variant does not exist on component definition.' };
    }
    return this.updateBlock(instanceId, {
      componentInstance: {
        ...instance.componentInstance,
        selectedVariantId: variantId,
      },
    });
  };

  updateInstancePropertyValue = (
    instanceId: string,
    propertyId: string,
    value: string | number | boolean
  ): MutationFeedback => {
    const instance = this.state.document.blockIndex.get(instanceId);
    if (!instance || instance.type !== 'ComponentInstance' || !instance.componentInstance) {
      return { ok: false, reason: 'Component instance not found.' };
    }
    if (this.isTargetLocked(instanceId)) return this.notifyLocked('edited');
    if (!isValidComponentId(propertyId)) return { ok: false, reason: 'Invalid property id.' };

    return this.updateBlock(instanceId, {
      componentInstance: {
        ...instance.componentInstance,
        propertyValues: {
          ...(instance.componentInstance.propertyValues || {}),
          [propertyId]: value,
        },
      },
    });
  };

  updateInstanceNodeOverride = (
    instanceId: string,
    defNodeId: string,
    patch: Partial<ComponentNodeOverride>,
    breakpointId?: string
  ): MutationFeedback => {
    const instance = this.state.document.blockIndex.get(instanceId);
    if (!instance || instance.type !== 'ComponentInstance' || !instance.componentInstance) {
      return { ok: false, reason: 'Component instance not found.' };
    }
    if (this.isTargetLocked(instanceId)) return this.notifyLocked('edited');
    if (!isValidComponentId(defNodeId)) return { ok: false, reason: 'Invalid definition node id.' };

    const prevNodeOv = instance.componentInstance.nodeOverrides?.[defNodeId] || {};
    const nextNodeOv: ComponentNodeOverride = { ...prevNodeOv };

    if (patch.props) {
      nextNodeOv.props = { ...(prevNodeOv.props || {}), ...patch.props };
    }
    if (patch.styles) {
      const { clean, clearedKeys } = validateStylePatch(patch.styles as Record<string, unknown>);
      if (breakpointId && !isBaseBreakpointId(breakpointId)) {
        const resp = { ...(prevNodeOv.responsive || {}) };
        const bucket = this.applyCleanStylePatch(resp[breakpointId] as StyleRecord, clean, clearedKeys);
        if (Object.keys(bucket).length > 0) resp[breakpointId] = bucket as ComponentStyle;
        else delete resp[breakpointId];
        nextNodeOv.responsive = resp;
      } else {
        nextNodeOv.styles = this.applyCleanStylePatch(prevNodeOv.styles as StyleRecord, clean, clearedKeys) as ComponentStyle;
      }
    }
    if (patch.hidden !== undefined) {
      nextNodeOv.hidden = patch.hidden;
    }

    return this.updateBlock(instanceId, {
      componentInstance: {
        ...instance.componentInstance,
        nodeOverrides: {
          ...(instance.componentInstance.nodeOverrides || {}),
          [defNodeId]: nextNodeOv,
        },
      },
    });
  };

  resetInstanceOverrides = (
    instanceId: string,
    scope: {
      kind: 'all' | 'property' | 'node' | 'breakpoint' | 'variant' | 'slot';
      key?: string;
      breakpointId?: string;
    }
  ): MutationFeedback => {
    const instance = this.state.document.blockIndex.get(instanceId);
    if (!instance || instance.type !== 'ComponentInstance' || !instance.componentInstance) {
      return { ok: false, reason: 'Component instance not found.' };
    }
    if (this.isTargetLocked(instanceId)) return this.notifyLocked('reset');

    const ref = structuredClone(instance.componentInstance);
    const patch: Partial<EditorComponent> = {};

    switch (scope.kind) {
      case 'all':
        delete ref.propertyValues;
        delete ref.nodeOverrides;
        delete ref.slotContent;
        delete ref.selectedVariantId;
        patch.styles = {};
        patch.responsive = undefined;
        break;
      case 'property':
        if (scope.key && ref.propertyValues) {
          delete ref.propertyValues[scope.key];
          if (Object.keys(ref.propertyValues).length === 0) delete ref.propertyValues;
        }
        break;
      case 'node':
        if (scope.key && ref.nodeOverrides) {
          delete ref.nodeOverrides[scope.key];
          if (Object.keys(ref.nodeOverrides).length === 0) delete ref.nodeOverrides;
        }
        break;
      case 'variant':
        delete ref.selectedVariantId;
        break;
      case 'slot':
        if (scope.key && ref.slotContent) {
          delete ref.slotContent[scope.key];
          if (Object.keys(ref.slotContent).length === 0) delete ref.slotContent;
        }
        break;
      case 'breakpoint':
        if (scope.breakpointId) {
          if (instance.responsive?.[scope.breakpointId]) {
            const nextResp = { ...(instance.responsive || {}) };
            delete nextResp[scope.breakpointId];
            patch.responsive = Object.keys(nextResp).length ? nextResp : undefined;
          }
          if (ref.nodeOverrides) {
            for (const ov of Object.values(ref.nodeOverrides)) {
              if (ov.responsive) delete ov.responsive[scope.breakpointId];
            }
          }
        }
        break;
    }

    patch.componentInstance = ref;
    return this.updateBlock(instanceId, patch);
  };

  insertBlockIntoSlot = (
    instanceId: string,
    slotId: string,
    blockOrType: BlockType | EditorComponent,
    index?: number
  ): MutationFeedback & { blockId?: string } => {
    const instance = this.state.document.blockIndex.get(instanceId);
    if (!instance || instance.type !== 'ComponentInstance' || !instance.componentInstance) {
      return { ok: false, reason: 'Component instance not found.' };
    }
    if (this.isTargetLocked(instanceId)) return this.notifyLocked('modified');

    const def = (this.state.document.project.componentDefinitions || []).find(
      (d) => d.id === instance.componentInstance!.definitionId
    );
    const slotDef = def?.slots.find((s) => s.id === slotId);
    if (def && !slotDef) {
      return { ok: false, reason: `Slot "${slotId}" does not exist on this component.` };
    }

    const newBlock = typeof blockOrType === 'string' ? makeBlock(blockOrType) : structuredClone(blockOrType);
    if (
      slotDef?.allowedChildTypes?.length &&
      !slotDef.allowedChildTypes.includes(newBlock.type)
    ) {
      return {
        ok: false,
        reason: `Block type "${newBlock.type}" is not allowed in slot "${slotDef.name}".`,
      };
    }

    if (
      this.state.ui.editingComponentId &&
      newBlock.type === 'ComponentInstance' &&
      newBlock.componentInstance?.definitionId
    ) {
      const defs = this.state.document.project.componentDefinitions || [];
      if (wouldCreateComponentCycle(defs, this.state.ui.editingComponentId, newBlock.componentInstance.definitionId)) {
        return { ok: false, reason: 'Circular component reference is not allowed.' };
      }
    }

    const currentSlotBlocks = instance.componentInstance.slotContent?.[slotId] || [];
    const at = index === undefined ? currentSlotBlocks.length : Math.max(0, Math.min(index, currentSlotBlocks.length));
    const nextSlotBlocks = [...currentSlotBlocks.slice(0, at), newBlock, ...currentSlotBlocks.slice(at)];

    const res = this.updateBlock(instanceId, {
      componentInstance: {
        ...instance.componentInstance,
        slotContent: {
          ...(instance.componentInstance.slotContent || {}),
          [slotId]: nextSlotBlocks,
        },
      },
    });
    return { ...res, blockId: res.ok ? newBlock.id : undefined };
  };

  removeSlotBlock = (instanceId: string, slotId: string, blockId: string): MutationFeedback => {
    const instance = this.state.document.blockIndex.get(instanceId);
    if (!instance || instance.type !== 'ComponentInstance' || !instance.componentInstance) {
      return { ok: false, reason: 'Component instance not found.' };
    }
    if (this.isTargetLocked(instanceId)) return this.notifyLocked('modified');
    const prev = instance.componentInstance.slotContent?.[slotId];
    if (!Array.isArray(prev)) return { ok: false, reason: 'Slot has no instance override.' };

    return this.updateBlock(instanceId, {
      componentInstance: {
        ...instance.componentInstance,
        slotContent: {
          ...(instance.componentInstance.slotContent || {}),
          [slotId]: prev.filter((b) => b.id !== blockId),
        },
      },
    });
  };

  resetSlotContent = (instanceId: string, slotId: string): MutationFeedback => {
    return this.resetInstanceOverrides(instanceId, { kind: 'slot', key: slotId });
  };

  detachComponentInstance = (instanceId: string): MutationFeedback & { detachedIds: string[] } => {
    if (!this.canEditStructure) {
      return { ok: false, reason: 'Current role cannot detach components.', detachedIds: [] };
    }
    const instance = this.state.document.blockIndex.get(instanceId);
    if (!instance || instance.type !== 'ComponentInstance' || !instance.componentInstance) {
      return { ok: false, reason: 'Selected block is not a component instance.', detachedIds: [] };
    }
    if (this.isTargetLocked(instanceId)) {
      return { ...this.notifyLocked('detached'), detachedIds: [] };
    }

    const existingIds = new Set(Array.from(this.state.document.blockIndex.keys()));
    const detached = detachComponentInstanceToBlocks(this.state.document.project, instance, existingIds);
    if (detached.length === 0) {
      return { ok: false, reason: 'Cannot detach instance because its component definition is missing.', detachedIds: [] };
    }

    const res = this.commitDocument((current) =>
      mapActiveEditorBlocks(current, this.state.ui, (blocks) => {
        const replace = (list: EditorComponent[]): EditorComponent[] => {
          const out: EditorComponent[] = [];
          for (const b of list) {
            if (b.id === instanceId) {
              out.push(...detached);
            } else if (b.children?.length) {
              out.push({ ...b, children: replace(b.children) });
            } else {
              out.push(b);
            }
          }
          return out;
        };
        return replace(blocks);
      })
    );

    const detachedIds = detached.map((b) => b.id);
    if (res.ok) {
      this.setState((prev) => ({
        ...prev,
        ui: {
          ...prev.ui,
          selectedId: detachedIds[0] ?? null,
          selectedIds: detachedIds,
        },
      }));
    }
    return { ...res, detachedIds };
  };

  // -------------------------------------------------------------------------
  // Phase 05: Global Component Assignments
  // -------------------------------------------------------------------------
  assignGlobalComponent = (
    role: GlobalComponentRole,
    componentId: string,
    opts?: { excludedPageIds?: string[]; order?: number }
  ): MutationFeedback & { assignmentId?: string } => {
    if (!this.canEditStructure) return { ok: false, reason: 'Current role cannot assign global components.' };
    const def = (this.state.document.project.componentDefinitions || []).find((d) => d.id === componentId);
    if (!def) return { ok: false, reason: 'Component definition not found.' };

    const assignment: GlobalComponentAssignment = {
      id: uid('gcomp'),
      role,
      componentId,
      enabled: true,
      excludedPageIds: opts?.excludedPageIds,
      order: opts?.order ?? 0,
    };

    const res = this.commitDocument((current) => {
      const prevAssigns = current.globals?.globalAssignments || [];
      // For header/footer/announcement singleton roles, replace existing assignment of same role
      const filtered =
        role === 'section'
          ? prevAssigns
          : prevAssigns.filter((a) => a.role !== role);
      return {
        ...current,
        globals: {
          ...current.globals,
          globalAssignments: [...filtered, assignment],
        },
      };
    });
    return { ...res, assignmentId: res.ok ? assignment.id : undefined };
  };

  toggleGlobalAssignment = (assignmentId: string, enabled: boolean): MutationFeedback => {
    return this.commitDocument((current) => ({
      ...current,
      globals: {
        ...current.globals,
        globalAssignments: (current.globals?.globalAssignments || []).map((a) =>
          a.id === assignmentId ? { ...a, enabled } : a
        ),
      },
    }));
  };

  toggleGlobalPageExclusion = (assignmentId: string, pageId: string): MutationFeedback => {
    return this.commitDocument((current) => ({
      ...current,
      globals: {
        ...current.globals,
        globalAssignments: (current.globals?.globalAssignments || []).map((a) => {
          if (a.id !== assignmentId) return a;
          const prevEx = a.excludedPageIds || [];
          const nextEx = prevEx.includes(pageId)
            ? prevEx.filter((id) => id !== pageId)
            : [...prevEx, pageId];
          return { ...a, excludedPageIds: nextEx };
        }),
      },
    }));
  };

  removeGlobalAssignment = (assignmentId: string): MutationFeedback => {
    return this.commitDocument((current) => ({
      ...current,
      globals: {
        ...current.globals,
        globalAssignments: (current.globals?.globalAssignments || []).filter((a) => a.id !== assignmentId),
      },
    }));
  };
}
