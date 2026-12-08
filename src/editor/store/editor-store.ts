import type {
  BlockStateStyles,
  BlockType,
  CanvasTool,
  CanvasViewportState,
  ComponentStyle,
  CssAnimationSpec,
  DesignToken,
  EditorComponent,
  InspectorTab,
  PreviewDevice,
  SitePage,
  SiteProject,
  SiteTheme,
  SiteVersion,
  StyleClassDefinition,
} from '@/lib/editor-types';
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
  device: PreviewDevice;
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
    const nextIndex = buildBlockIndex(getActivePageBlocks(baseline, this.state.ui.activeVariant));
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
    const nextIndex = buildBlockIndex(getActivePageBlocks(stamped, this.state.ui.activeVariant));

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
    const activeBlocks = getActivePageBlocks(this.state.document.project, this.state.ui.activeVariant);
    return isBlockOrAncestorLocked(activeBlocks, id);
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

    let rejectionReason: string | undefined;

    const res = this.commitDocument(
      (current) =>
        mapActivePageBlocks(current, this.state.ui.activeVariant, (blocks) => {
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
      mapActivePageBlocks(current, this.state.ui.activeVariant, (blocks) => updateBlockInTree(blocks, id, patch))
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
    targetDevice: PreviewDevice,
    pseudoState: StylePseudoState
  ): Partial<EditorComponent> {
    if (pseudoState === 'normal') {
      if (targetDevice === 'desktop') {
        const nextDesktop = this.applyCleanStylePatch(existing.styles as StyleRecord, clean, clearedKeys);
        for (const k of clearedKeys) {
          nextDesktop[k] = undefined;
        }
        return {
          styles: nextDesktop as ComponentStyle,
        };
      }
      const currentResp = existing.responsive || {};
      return {
        responsive: {
          ...currentResp,
          [targetDevice]: this.applyCleanStylePatch(
            currentResp[targetDevice] as StyleRecord,
            clean,
            clearedKeys
          ) as ComponentStyle,
        },
      };
    }

    const st = pseudoState as InteractivePseudoState;
    const prevStates: BlockStateStyles = existing.stateStyles || {};
    if (targetDevice === 'desktop') {
      return {
        stateStyles: {
          ...prevStates,
          [st]: this.applyCleanStylePatch(prevStates[st], clean, clearedKeys),
        },
      };
    }
    const devStates = prevStates[targetDevice] || {};
    return {
      stateStyles: {
        ...prevStates,
        [targetDevice]: {
          ...devStates,
          [st]: this.applyCleanStylePatch(devStates[st], clean, clearedKeys),
        },
      },
    };
  }

  updateBlockStyles = (
    id: string,
    stylePatch: ComponentStyle,
    deviceOverride?: PreviewDevice,
    stateOverride?: StylePseudoState
  ): MutationFeedback => {
    const existing = this.state.document.blockIndex.get(id);
    if (!existing) return { ok: false, reason: `Block "${id}" not found.` };
    const { clean, clearedKeys, rejected } = validateStylePatch(stylePatch as Record<string, unknown>);
    if (Object.keys(clean).length === 0 && clearedKeys.length === 0) {
      return { ok: false, reason: rejected[0]?.reason || 'No valid style changes provided.' };
    }
    const targetDevice = deviceOverride ?? this.state.ui.device;
    const targetState = stateOverride ?? 'normal';
    const patch = this.buildPatchedBlockStyleFields(existing, clean, clearedKeys, targetDevice, targetState);
    return this.updateBlock(id, patch);
  };

  updateBlocksStylesBatch = (
    ids: string[],
    stylePatch: ComponentStyle,
    deviceOverride?: PreviewDevice,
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
    const activeBlocks = getActivePageBlocks(this.state.document.project, this.state.ui.activeVariant);
    const uniqueIds = Array.from(new Set(ids)).filter((id) => this.state.document.blockIndex.has(id));
    if (uniqueIds.length === 0) {
      return { ok: false, reason: 'No valid blocks selected.', updatedCount: 0, skippedLocked: 0 };
    }
    const unlockedIds = uniqueIds.filter((id) => !isBlockOrAncestorLocked(activeBlocks, id));
    const skippedLocked = uniqueIds.length - unlockedIds.length;
    if (unlockedIds.length === 0) {
      return { ...this.notifyLocked('edited'), updatedCount: 0, skippedLocked };
    }

    const targetDevice = deviceOverride ?? this.state.ui.device;
    const targetState = stateOverride ?? 'normal';
    const res = this.commitDocument((current) =>
      mapActivePageBlocks(current, this.state.ui.activeVariant, (blocks) => {
        let next = blocks;
        for (const id of unlockedIds) {
          const blk = findBlock(next, id);
          if (!blk) continue;
          const patch = this.buildPatchedBlockStyleFields(blk, clean, clearedKeys, targetDevice, targetState);
          next = updateBlockInTree(next, id, patch);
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
    deviceOverride?: PreviewDevice,
    stateOverride?: StylePseudoState
  ): MutationFeedback => {
    const { clean, clearedKeys, rejected } = validateStylePatch(stylePatch as Record<string, unknown>);
    if (Object.keys(clean).length === 0 && clearedKeys.length === 0) {
      return { ok: false, reason: rejected[0]?.reason || 'No valid style changes provided.' };
    }
    const targetDevice = deviceOverride ?? this.state.ui.device;
    const targetState = stateOverride ?? 'normal';
    return this.commitDocument((current) => {
      const classes = current.styleClasses || [];
      if (!classes.some((c) => c.id === classId)) return current;
      return {
        ...current,
        styleClasses: classes.map((cls) => {
          if (cls.id !== classId) return cls;
          if (targetState === 'normal') {
            if (targetDevice === 'desktop') {
              return {
                ...cls,
                styles: this.applyCleanStylePatch(cls.styles, clean, clearedKeys),
                updatedAt: Date.now(),
              };
            }
            return {
              ...cls,
              responsive: {
                ...(cls.responsive || {}),
                [targetDevice]: this.applyCleanStylePatch(cls.responsive?.[targetDevice], clean, clearedKeys),
              },
              updatedAt: Date.now(),
            };
          }
          const st = targetState as InteractivePseudoState;
          if (targetDevice === 'desktop') {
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
          return {
            ...cls,
            responsiveStates: {
              ...prevRespStates,
              [targetDevice]: {
                ...(prevRespStates[targetDevice] || {}),
                [st]: this.applyCleanStylePatch(prevRespStates[targetDevice]?.[st], clean, clearedKeys),
              },
            },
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
      mapActivePageBlocks(current, this.state.ui.activeVariant, (blocks) => removeBlockFromTree(blocks, id))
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
      mapActivePageBlocks(current, this.state.ui.activeVariant, (blocks) => {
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
        mapActivePageBlocks(current, this.state.ui.activeVariant, (blocks) => {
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

  setBlocksHiddenOnDevice = (ids: string[], device: PreviewDevice, hidden: boolean): MutationFeedback => {
    if (!this.canEditContent) return { ok: false, reason: 'Current role cannot edit block visibility.' };
    const activeBlocks = getActivePageBlocks(this.state.document.project, this.state.ui.activeVariant);
    const validIds = Array.from(new Set(ids)).filter(
      (id) => this.state.document.blockIndex.has(id) && !isBlockOrAncestorLocked(activeBlocks, id)
    );
    if (validIds.length === 0) {
      const anyValid = ids.some((id) => this.state.document.blockIndex.has(id));
      return anyValid ? this.notifyLocked('edited') : { ok: false, reason: 'No valid blocks selected.' };
    }
    const patch: Partial<EditorComponent> =
      device === 'mobile'
        ? { hiddenOnMobile: hidden }
        : device === 'tablet'
          ? { hiddenOnTablet: hidden }
          : { hiddenOnDesktop: hidden };

    return this.commitDocument((current) =>
      mapActivePageBlocks(current, this.state.ui.activeVariant, (blocks) => {
        let next = blocks;
        for (const id of validIds) {
          next = updateBlockInTree(next, id, patch);
        }
        return next;
      })
    );
  };

  // -------------------------------------------------------------------------
  // Page & Theme & Project Actions
  // -------------------------------------------------------------------------
  addPage = (): void => {
    if (!this.canEditStructure) return;
    const id = uid('page');
    const res = this.commitDocument((current) => {
      const used = new Set(current.pages.map((page) => page.slug));
      let slug = 'new-page';
      let suffix = 2;
      while (used.has(slug)) slug = `new-page-${suffix++}`;
      const nav = current.globals?.headerBlock ? structuredClone(current.globals.headerBlock) : makeBlock('Navbar');
      nav.id = uid('navbar');
      const footer = current.globals?.footerBlock ? structuredClone(current.globals.footerBlock) : makeBlock('Footer');
      footer.id = uid('footer');
      const page: SitePage = {
        id,
        name: 'New page',
        slug,
        title: `New page | ${current.name}`,
        description: '',
        blocks: [nav, makeBlock('Heading'), makeBlock('Text'), footer],
      };
      return { ...current, pages: [...current.pages, page], activePageId: id };
    });
    if (res.ok) {
      this.setState((prev) => ({
        ...prev,
        ui: { ...prev.ui, selectedId: null, selectedIds: [], inspectorTab: 'page' },
      }));
    }
  };

  updatePage = (id: string, patch: Partial<SitePage>): void => {
    this.commitDocument((current) => ({
      ...current,
      pages: current.pages.map((page) => {
        if (page.id !== id) return page;
        const merged = { ...page, ...patch };
        if (patch.name != null && patch.slug == null) merged.slug = slugify(patch.name);
        return merged;
      }),
    }));
  };

  deletePage = (id: string): void => {
    if (!this.canEditStructure) return;
    const res = this.commitDocument((current) => {
      if (current.pages.length <= 1) return current;
      const pages = current.pages.filter((page) => page.id !== id);
      return {
        ...current,
        pages,
        activePageId: current.activePageId === id ? pages[0].id : current.activePageId,
      };
    });
    if (res.ok) {
      this.setState((prev) => ({ ...prev, ui: { ...prev.ui, selectedId: null, selectedIds: [] } }));
    }
  };

  setActivePage = (id: string): void => {
    if (!this.state.document.project.pages.some((p) => p.id === id)) return;
    this.activeTransactionBaseline = null;
    this.setState((prev) => ({
      ...prev,
      ui: {
        ...prev.ui,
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
    this.commitDocument((current) => ({ ...current, name, subdomain: slugify(name) }));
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
    const nextIndex = buildBlockIndex(getActivePageBlocks(stamped, this.state.ui.activeVariant));

    this.setState((prev) => {
      const nextSelectedIds = prev.ui.selectedIds.filter((id) => nextIndex.has(id));
      const nextSelectedId =
        prev.ui.selectedId && nextIndex.has(prev.ui.selectedId)
          ? prev.ui.selectedId
          : (nextSelectedIds[nextSelectedIds.length - 1] ?? null);
      return {
        ...prev,
        document: { project: stamped, blockIndex: nextIndex },
        ui: {
          ...prev.ui,
          selectedId: nextSelectedId,
          selectedIds: nextSelectedIds,
          hoveredId: null,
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
    const nextIndex = buildBlockIndex(getActivePageBlocks(stamped, this.state.ui.activeVariant));

    this.setState((prev) => {
      const nextSelectedIds = prev.ui.selectedIds.filter((id) => nextIndex.has(id));
      const nextSelectedId =
        prev.ui.selectedId && nextIndex.has(prev.ui.selectedId)
          ? prev.ui.selectedId
          : (nextSelectedIds[nextSelectedIds.length - 1] ?? null);
      return {
        ...prev,
        document: { project: stamped, blockIndex: nextIndex },
        ui: {
          ...prev.ui,
          selectedId: nextSelectedId,
          selectedIds: nextSelectedIds,
          hoveredId: null,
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
    this.activeTransactionBaseline = null;
    this.setState((prev) => ({
      ...prev,
      document: { project, blockIndex: nextIndex },
      ui: {
        ...prev.ui,
        selectedId: null,
        selectedIds: [],
        hoveredId: null,
        activeStyleClassId: null,
        liveStylePreview: null,
        activeStylePseudoState: 'normal',
        activeLang: project.languages?.defaultLang || 'en',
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
      const found = findBlock(getActivePageBlocks(this.state.document.project, this.state.ui.activeVariant), id);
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
      const next: CanvasViewportState = {
        ...curr,
        ...patch,
        zoom: patch.zoom !== undefined ? clampZoom(patch.zoom) : curr.zoom,
        panX: patch.panX !== undefined ? clampPan(patch.panX) : curr.panX,
        panY: patch.panY !== undefined ? clampPan(patch.panY) : curr.panY,
      };
      if (
        next.zoom === curr.zoom &&
        next.panX === curr.panX &&
        next.panY === curr.panY &&
        next.activeTool === curr.activeTool &&
        next.showGrid === curr.showGrid &&
        next.showGuides === curr.showGuides &&
        next.showDimensions === curr.showDimensions &&
        next.snappingEnabled === curr.snappingEnabled
      ) {
        return prev;
      }
      if (
        next.showGrid !== curr.showGrid ||
        next.showGuides !== curr.showGuides ||
        next.showDimensions !== curr.showDimensions ||
        next.snappingEnabled !== curr.snappingEnabled
      ) {
        saveCanvasPreferences({
          showGrid: next.showGrid,
          showGuides: next.showGuides,
          showDimensions: next.showDimensions,
          snappingEnabled: next.snappingEnabled,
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
    this.setViewport({ zoom: 1, panX: 0, panY: 0 });
  };

  setActiveTool = (activeTool: CanvasTool): void => {
    this.setViewport({ activeTool });
  };

  setHoveredId = (id: string | null): void => {
    this.setState((prev) =>
      prev.ui.hoveredId === id ? prev : { ...prev, ui: { ...prev.ui, hoveredId: id } }
    );
  };

  setDevice = (device: PreviewDevice): void => {
    this.setState((prev) =>
      prev.ui.device === device
        ? prev
        : { ...prev, ui: { ...prev.ui, device, liveStylePreview: null } }
    );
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

  // -------------------------------------------------------------------------
  // Operational State Setters
  // -------------------------------------------------------------------------
  setOperationalState = (patch: Partial<OperationalState>): void => {
    this.setState((prev) => ({
      ...prev,
      operational: { ...prev.operational, ...patch },
    }));
  };
}
