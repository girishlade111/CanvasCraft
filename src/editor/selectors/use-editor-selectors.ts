"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useSyncExternalStore } from 'react';
import type {
  BlockType,
  BreakpointEditingMode,
  CanvasTool,
  CanvasViewportState,
  ComponentDefinition,
  ComponentNodeOverride,
  ComponentPropertyDef,
  ComponentPropertyType,
  ComponentStyle,
  CssAnimationSpec,
  DesignToken,
  EditorComponent,
  GlobalComponentAssignment,
  GlobalComponentRole,
  InspectorTab,
  PreviewDevice,
  ResponsiveAnimationOverride,
  ResponsiveBreakpoint,
  ResponsiveMediaEntry,
  ResponsiveVisibilityState,
  ReusableSectionTemplate,
  SitePage,
  SiteProject,
  SiteTheme,
  ViewportHeightMode,
} from '@/lib/editor-types';
import type { ResponsiveDiagnosticsReport } from '@/editor/responsive/types/responsive-types';
import { getProjectBreakpoints } from '@/editor/responsive/breakpoints/breakpoint-engine';
import type {
  DesignTokenCategory,
  StylePseudoState,
} from '@/editor/styles/types/style-types';
import type {
  EditorEngineState,
  EditorEngineStore,
  LiveStylePreview,
  MutationFeedback,
} from '@/editor/store/editor-store';
import { getActiveEditorBlocks } from '@/editor/store/editor-store';
import { findPage } from '@/lib/editor-data';

export interface EditorActions {
  addBlock: (type: BlockType, index?: number, parentId?: string) => MutationFeedback & { blockId?: string };
  insertBlockTree: (
    block: EditorComponent,
    index?: number,
    parentId?: string
  ) => MutationFeedback & { blockId?: string };
  updateBlock: (id: string, patch: Partial<EditorComponent>) => MutationFeedback;
  updateBlockProps: (id: string, propPatch: Record<string, unknown>) => MutationFeedback;
  updateBlockStyles: (
    id: string,
    stylePatch: ComponentStyle,
    deviceOverride?: string,
    stateOverride?: StylePseudoState
  ) => MutationFeedback;
  updateBlocksStylesBatch: (
    ids: string[],
    stylePatch: ComponentStyle,
    deviceOverride?: string,
    stateOverride?: StylePseudoState
  ) => MutationFeedback & { updatedCount: number; skippedLocked: number };
  updateBlockCssAnimation: (id: string, spec: CssAnimationSpec | undefined) => MutationFeedback;
  setBlockClassNames: (id: string, classNames: string[]) => MutationFeedback;
  assignClassToBlocks: (ids: string[], classId: string, assign: boolean) => MutationFeedback;
  createStyleClass: (
    name: string,
    initialStyles?: ComponentStyle,
    assignToBlockIds?: string[]
  ) => MutationFeedback & { classId?: string };
  renameStyleClass: (classId: string, newName: string) => MutationFeedback;
  duplicateStyleClass: (classId: string) => MutationFeedback & { classId?: string };
  updateStyleClassStyles: (
    classId: string,
    stylePatch: ComponentStyle,
    deviceOverride?: string,
    stateOverride?: StylePseudoState
  ) => MutationFeedback;
  deleteStyleClass: (classId: string, mode?: 'remove' | 'detach') => MutationFeedback;
  createDesignToken: (
    name: string,
    category: DesignTokenCategory,
    value: string
  ) => MutationFeedback & { tokenId?: string };
  updateDesignToken: (
    tokenId: string,
    patch: Partial<Pick<DesignToken, 'name' | 'value'>>
  ) => MutationFeedback;
  deleteDesignToken: (tokenId: string, mode?: 'detach' | 'clear') => MutationFeedback;
  setActiveStylePseudoState: (state: StylePseudoState) => void;
  setActiveStyleClassId: (classId: string | null) => void;
  setLiveStylePreview: (preview: LiveStylePreview | null) => void;
  setSelectedBlockRect: (rect: { width: number; height: number } | null) => void;
  setResponsiveDiagnostics: (report: ResponsiveDiagnosticsReport | null) => void;
  removeBlock: (id: string) => MutationFeedback;
  removeBlocks: (ids: string[]) => MutationFeedback;
  duplicateBlock: (id: string) => MutationFeedback & { copyId?: string | null };
  duplicateBlocks: (ids: string[]) => MutationFeedback & { copyIds: string[] };
  setBlocksLocked: (ids: string[], locked: boolean) => MutationFeedback;
  setBlocksHiddenOnDevice: (ids: string[], device: PreviewDevice | string, hidden: boolean) => MutationFeedback;
  setBlocksResponsiveVisibility: (
    ids: string[],
    breakpointId: string,
    visibility: ResponsiveVisibilityState
  ) => MutationFeedback;
  createBreakpoint: (input: {
    id?: string;
    name: string;
    maxWidth: number;
    previewWidth?: number;
    previewHeight?: number;
    enabled?: boolean;
  }) => MutationFeedback & { breakpointId?: string };
  updateBreakpoint: (
    breakpointId: string,
    patch: Partial<Pick<ResponsiveBreakpoint, 'name' | 'maxWidth' | 'previewWidth' | 'previewHeight' | 'enabled'>>
  ) => MutationFeedback;
  duplicateBreakpoint: (
    breakpointId: string,
    copyOverrides?: boolean
  ) => MutationFeedback & { breakpointId?: string };
  deleteBreakpoint: (
    breakpointId: string,
    options?: {
      mode: 'remove' | 'transfer';
      targetBreakpointId?: string;
      conflictPolicy?: 'keep-target' | 'overwrite-target';
    }
  ) => MutationFeedback;
  resetBlockBreakpointOverrides: (
    blockId: string,
    breakpointId: string,
    opts?: { keys?: string[]; pseudoState?: StylePseudoState }
  ) => MutationFeedback;
  resetStyleClassBreakpointOverrides: (
    classId: string,
    breakpointId: string,
    opts?: { keys?: string[]; pseudoState?: StylePseudoState }
  ) => MutationFeedback;
  updateDesignTokenResponsiveValue: (
    tokenId: string,
    breakpointId: string,
    value: string
  ) => MutationFeedback;
  updateBlockResponsiveMedia: (
    blockId: string,
    breakpointId: string,
    entry: ResponsiveMediaEntry | undefined
  ) => MutationFeedback;
  updateBlockResponsiveAnimation: (
    blockId: string,
    breakpointId: string,
    override: ResponsiveAnimationOverride | undefined
  ) => MutationFeedback;
  applyResponsiveLayoutPreset: (blockId: string, presetId: string) => MutationFeedback;
  setViewportDimensions: (
    width: number,
    height?: number,
    opts?: { presetId?: string | null; orientation?: 'portrait' | 'landscape'; heightMode?: ViewportHeightMode }
  ) => void;
  selectDevicePreset: (presetId: string) => void;
  toggleViewportOrientation: () => void;
  setViewportHeightMode: (mode: ViewportHeightMode) => void;
  selectBreakpointTarget: (breakpointId: string, opts?: { moveViewport?: boolean }) => void;
  setBreakpointEditingMode: (mode: BreakpointEditingMode) => void;
  moveBlock: (id: string, toIndex: number, targetParentId?: string) => MutationFeedback;
  selectBlock: (id: string | null) => void;
  setSelection: (ids: string[], primaryId?: string | null) => void;
  toggleSelectBlock: (id: string, mode?: 'replace' | 'toggle' | 'range') => void;
  clearSelection: () => void;
  setHoveredId: (id: string | null) => void;
  setDevice: (device: PreviewDevice) => void;
  setPreview: (preview: boolean) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  setActiveVariant: (variant: 'A' | 'B') => void;
  setActiveLang: (lang: string) => void;
  setViewport: (patch: Partial<CanvasViewportState>) => void;
  setZoom: (zoom: number) => void;
  setPan: (panX: number, panY: number) => void;
  resetViewport: () => void;
  setActiveTool: (tool: CanvasTool) => void;
  beginTransaction: () => void;
  commitTransaction: () => void;
  cancelTransaction: () => boolean;
  addPage: () => void;
  addPageWithOptions: (opts?: {
    mode?: 'blank' | 'starter' | 'duplicate' | 'section';
    name?: string;
    slug?: string;
    sourcePageId?: string;
    sectionBlocks?: EditorComponent[];
    parentId?: string | null;
    folderId?: string | null;
  }) => MutationFeedback & { pageId?: string };
  duplicatePage: (pageId: string) => MutationFeedback & { pageId?: string };
  setHomepage: (pageId: string) => MutationFeedback;
  updatePageSlugSafely: (
    pageId: string,
    rawSlug: string,
    opts?: { updateInternalLinks?: boolean }
  ) => MutationFeedback & { slug?: string };
  movePageHierarchy: (
    pageId: string,
    targetParentId: string | null,
    targetFolderId?: string | null
  ) => MutationFeedback;
  createPageFolder: (name: string, parentId?: string | null) => MutationFeedback & { folderId?: string };
  renamePageFolder: (folderId: string, name: string) => MutationFeedback;
  deletePageFolder: (folderId: string, strategy?: 'move-to-parent' | 'cancel') => MutationFeedback;
  updatePage: (id: string, patch: Partial<SitePage>) => void;
  deletePage: (id: string) => void;
  deletePageSafely: (
    id: string,
    opts?: {
      childStrategy?: 'promote' | 'delete-children' | 'cancel';
      linkStrategy?: 'clear' | 'retarget';
      replacementPageId?: string;
    }
  ) => MutationFeedback;
  restoreDeletedPage: (snapshotId: string) => MutationFeedback & { pageId?: string };
  setActivePage: (id: string) => void;
  reorderPage: (id: string, direction: -1 | 1) => void;
  updateTheme: (patch: Partial<SiteTheme>) => void;
  updateProject: (produce: (current: SiteProject) => SiteProject) => void;
  renameProject: (name: string) => void;
  undo: () => boolean;
  redo: () => boolean;
  saveNow: () => Promise<boolean>;
  retrySave: () => Promise<boolean>;
  openMediaLibrary: (onSelect?: (url: string) => void) => void;
  insertSectionBlocks: (
    rawBlocks: EditorComponent[],
    index?: number,
    parentId?: string
  ) => MutationFeedback & { insertedIds: string[] };
  saveReusableSection: (
    name: string,
    category?: string,
    blockIds?: string[]
  ) => MutationFeedback & { sectionId?: string };
  renameReusableSection: (sectionId: string, name: string) => MutationFeedback;
  duplicateReusableSection: (sectionId: string) => MutationFeedback & { sectionId?: string };
  deleteReusableSection: (sectionId: string) => MutationFeedback;
  createComponentFromSelection: (
    name: string,
    category?: string,
    blockIds?: string[]
  ) => MutationFeedback & { definitionId?: string; instanceId?: string };
  enterComponentEditMode: (definitionId: string) => boolean;
  exitComponentEditMode: () => void;
  insertComponentInstance: (
    definitionId: string,
    index?: number,
    parentId?: string
  ) => MutationFeedback & { instanceId?: string };
  renameComponentDefinition: (definitionId: string, name: string) => MutationFeedback;
  duplicateComponentDefinition: (definitionId: string) => MutationFeedback & { definitionId?: string };
  deleteComponentDefinition: (definitionId: string, mode?: 'cancel' | 'detach' | 'remove') => MutationFeedback;
  exposeComponentProperty: (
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
  ) => MutationFeedback & { propertyId?: string };
  updateComponentPropertyDef: (
    definitionId: string,
    propertyId: string,
    patch: Partial<Pick<ComponentPropertyDef, 'name' | 'description' | 'defaultValue' | 'options'>>
  ) => MutationFeedback;
  removeComponentProperty: (definitionId: string, propertyId: string) => MutationFeedback;
  createComponentVariant: (
    definitionId: string,
    name: string,
    seedFromVariantId?: string
  ) => MutationFeedback & { variantId?: string };
  renameComponentVariant: (definitionId: string, variantId: string, name: string) => MutationFeedback;
  updateComponentVariantNodeOverride: (
    definitionId: string,
    variantId: string,
    defNodeId: string,
    overridePatch: Partial<ComponentNodeOverride>
  ) => MutationFeedback;
  setDefaultComponentVariant: (definitionId: string, variantId: string) => MutationFeedback;
  deleteComponentVariant: (definitionId: string, variantId: string, reassignToVariantId?: string) => MutationFeedback;
  updateInstanceVariant: (instanceId: string, variantId: string | undefined) => MutationFeedback;
  updateInstancePropertyValue: (
    instanceId: string,
    propertyId: string,
    value: string | number | boolean
  ) => MutationFeedback;
  updateInstanceNodeOverride: (
    instanceId: string,
    defNodeId: string,
    patch: Partial<ComponentNodeOverride>,
    breakpointId?: string
  ) => MutationFeedback;
  resetInstanceOverrides: (
    instanceId: string,
    scope: {
      kind: 'all' | 'property' | 'node' | 'breakpoint' | 'variant' | 'slot';
      key?: string;
      breakpointId?: string;
    }
  ) => MutationFeedback;
  insertBlockIntoSlot: (
    instanceId: string,
    slotId: string,
    blockOrType: BlockType | EditorComponent,
    index?: number
  ) => MutationFeedback & { blockId?: string };
  removeSlotBlock: (instanceId: string, slotId: string, blockId: string) => MutationFeedback;
  resetSlotContent: (instanceId: string, slotId: string) => MutationFeedback;
  detachComponentInstance: (instanceId: string) => MutationFeedback & { detachedIds: string[] };
  assignGlobalComponent: (
    role: GlobalComponentRole,
    componentId: string,
    opts?: { excludedPageIds?: string[]; order?: number }
  ) => MutationFeedback & { assignmentId?: string };
  toggleGlobalAssignment: (assignmentId: string, enabled: boolean) => MutationFeedback;
  toggleGlobalPageExclusion: (assignmentId: string, pageId: string) => MutationFeedback;
  removeGlobalAssignment: (assignmentId: string) => MutationFeedback;
}

export interface EditorStoreProviderValue {
  store: EditorEngineStore;
  actions: EditorActions;
}

export const EditorStoreContext = createContext<EditorStoreProviderValue | null>(null);

export function useEditorStoreContext(): EditorStoreProviderValue {
  const ctx = useContext(EditorStoreContext);
  if (!ctx) {
    throw new Error('useEditorSelector / useEditorActions must be used inside EditorProvider.');
  }
  return ctx;
}

export function useEditorSelector<T>(
  selector: (state: EditorEngineState) => T,
  isEqual: (a: T, b: T) => boolean = Object.is
): T {
  const { store } = useEditorStoreContext();
  const lastRef = useRef<{ hasValue: boolean; value: T }>({ hasValue: false, value: undefined as T });

  const getSnapshot = useCallback(() => {
    const next = selector(store.getState());
    if (lastRef.current.hasValue && isEqual(lastRef.current.value, next)) {
      return lastRef.current.value;
    }
    lastRef.current = { hasValue: true, value: next };
    return next;
  }, [store, selector, isEqual]);

  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot);
}

export function useEditorActions(): EditorActions {
  return useEditorStoreContext().actions;
}

export function useSelectedId(): string | null {
  return useEditorSelector((s) => s.ui.selectedId);
}

export function useSelectedIds(): string[] {
  return useEditorSelector((s) => s.ui.selectedIds);
}

export function useCanvasViewport(): CanvasViewportState {
  return useEditorSelector((s) => s.ui.viewport);
}

export function useActiveTool(): CanvasTool {
  return useEditorSelector((s) => s.ui.viewport.activeTool);
}

export function useHoveredId(): string | null {
  return useEditorSelector((s) => s.ui.hoveredId);
}

export function useSelectedBlock(): EditorComponent | null {
  return useEditorSelector((s) =>
    s.ui.selectedId ? s.document.blockIndex.get(s.ui.selectedId) ?? null : null
  );
}

export function useBlockById(id: string | null): EditorComponent | null {
  return useEditorSelector((s) => (id ? s.document.blockIndex.get(id) ?? null : null));
}

export function useActivePage(): SitePage {
  return useEditorSelector((s) => findPage(s.document.project, s.document.project.activePageId));
}

export function useActiveBlocks(): EditorComponent[] {
  return useEditorSelector((s) => getActiveEditorBlocks(s.document.project, s.ui));
}

export function useEditingComponentId(): string | null {
  return useEditorSelector((s) => s.ui.editingComponentId);
}

export function useComponentDefinitions(): ComponentDefinition[] {
  return useEditorSelector((s) => s.document.project.componentDefinitions || []);
}

export function useReusableSections(): ReusableSectionTemplate[] {
  return useEditorSelector((s) => s.document.project.reusableSections || []);
}

export function useGlobalAssignments(): GlobalComponentAssignment[] {
  return useEditorSelector((s) => s.document.project.globals?.globalAssignments || []);
}

export function useEditorTheme(): SiteTheme {
  return useEditorSelector((s) => s.document.project.theme);
}

export function useEditorDevice(): PreviewDevice {
  return useEditorSelector((s) => s.ui.device);
}

export function useSaveStatus() {
  return useEditorSelector(
    (s) => ({ saveState: s.operational.saveState, saveError: s.operational.saveError }),
    (a, b) => a.saveState === b.saveState && a.saveError === b.saveError
  );
}

export function useHistoryStatus() {
  return useEditorSelector(
    (s) => ({ canUndo: s.history.past.length > 0, canRedo: s.history.future.length > 0 }),
    (a, b) => a.canUndo === b.canUndo && a.canRedo === b.canRedo
  );
}

export function useInspectorTab(): InspectorTab {
  return useEditorSelector((s) => s.ui.inspectorTab);
}

export function useProjectMeta() {
  return useEditorSelector(
    (s) => ({
      id: s.document.project.id,
      name: s.document.project.name,
      subdomain: s.document.project.subdomain,
      activeRole: s.document.project.activeRole,
      updatedAt: s.document.project.updatedAt,
    }),
    (a, b) =>
      a.id === b.id &&
      a.name === b.name &&
      a.subdomain === b.subdomain &&
      a.activeRole === b.activeRole &&
      a.updatedAt === b.updatedAt
  );
}

export function buildStableEditorActions(
  store: EditorEngineStore,
  extra: {
    saveNow: () => Promise<boolean>;
    retrySave: () => Promise<boolean>;
    openMediaLibrary: (onSelect?: (url: string) => void) => void;
  }
): EditorActions {
  return {
    addBlock: store.addBlock,
    insertBlockTree: store.insertBlockTree,
    updateBlock: store.updateBlock,
    updateBlockProps: store.updateBlockProps,
    updateBlockStyles: store.updateBlockStyles,
    updateBlocksStylesBatch: store.updateBlocksStylesBatch,
    updateBlockCssAnimation: store.updateBlockCssAnimation,
    setBlockClassNames: store.setBlockClassNames,
    assignClassToBlocks: store.assignClassToBlocks,
    createStyleClass: store.createStyleClass,
    renameStyleClass: store.renameStyleClass,
    duplicateStyleClass: store.duplicateStyleClass,
    updateStyleClassStyles: store.updateStyleClassStyles,
    deleteStyleClass: store.deleteStyleClass,
    createDesignToken: store.createDesignToken,
    updateDesignToken: store.updateDesignToken,
    deleteDesignToken: store.deleteDesignToken,
    setActiveStylePseudoState: store.setActiveStylePseudoState,
    setActiveStyleClassId: store.setActiveStyleClassId,
    setLiveStylePreview: store.setLiveStylePreview,
    setSelectedBlockRect: store.setSelectedBlockRect,
    setResponsiveDiagnostics: store.setResponsiveDiagnostics,
    removeBlock: store.removeBlock,
    removeBlocks: store.removeBlocks,
    duplicateBlock: store.duplicateBlock,
    duplicateBlocks: store.duplicateBlocks,
    setBlocksLocked: store.setBlocksLocked,
    setBlocksHiddenOnDevice: store.setBlocksHiddenOnDevice,
    setBlocksResponsiveVisibility: store.setBlocksResponsiveVisibility,
    createBreakpoint: store.createBreakpoint,
    updateBreakpoint: store.updateBreakpoint,
    duplicateBreakpoint: store.duplicateBreakpoint,
    deleteBreakpoint: store.deleteBreakpoint,
    resetBlockBreakpointOverrides: store.resetBlockBreakpointOverrides,
    resetStyleClassBreakpointOverrides: store.resetStyleClassBreakpointOverrides,
    updateDesignTokenResponsiveValue: store.updateDesignTokenResponsiveValue,
    updateBlockResponsiveMedia: store.updateBlockResponsiveMedia,
    updateBlockResponsiveAnimation: store.updateBlockResponsiveAnimation,
    applyResponsiveLayoutPreset: store.applyResponsiveLayoutPreset,
    setViewportDimensions: store.setViewportDimensions,
    selectDevicePreset: store.selectDevicePreset,
    toggleViewportOrientation: store.toggleViewportOrientation,
    setViewportHeightMode: store.setViewportHeightMode,
    selectBreakpointTarget: store.selectBreakpointTarget,
    setBreakpointEditingMode: store.setBreakpointEditingMode,
    moveBlock: store.moveBlock,
    selectBlock: store.selectBlock,
    setSelection: store.setSelection,
    toggleSelectBlock: store.toggleSelectBlock,
    clearSelection: store.clearSelection,
    setHoveredId: store.setHoveredId,
    setDevice: store.setDevice,
    setPreview: store.setPreview,
    setInspectorTab: store.setInspectorTab,
    setActiveVariant: store.setActiveVariant,
    setActiveLang: store.setActiveLang,
    setViewport: store.setViewport,
    setZoom: store.setZoom,
    setPan: store.setPan,
    resetViewport: store.resetViewport,
    setActiveTool: store.setActiveTool,
    beginTransaction: () => store.beginTransaction(),
    commitTransaction: () => store.commitTransaction(),
    cancelTransaction: () => store.cancelTransaction(),
    addPage: store.addPage,
    addPageWithOptions: store.addPageWithOptions,
    duplicatePage: store.duplicatePage,
    setHomepage: store.setHomepage,
    updatePageSlugSafely: store.updatePageSlugSafely,
    movePageHierarchy: store.movePageHierarchy,
    createPageFolder: store.createPageFolder,
    renamePageFolder: store.renamePageFolder,
    deletePageFolder: store.deletePageFolder,
    updatePage: store.updatePage,
    deletePage: store.deletePage,
    deletePageSafely: store.deletePageSafely,
    restoreDeletedPage: store.restoreDeletedPage,
    setActivePage: store.setActivePage,
    reorderPage: store.reorderPage,
    updateTheme: store.updateTheme,
    updateProject: (produce) => {
      store.commitDocument(produce);
    },
    renameProject: store.renameProject,
    undo: store.undo,
    redo: store.redo,
    saveNow: extra.saveNow,
    retrySave: extra.retrySave,
    openMediaLibrary: extra.openMediaLibrary,
    insertSectionBlocks: store.insertSectionBlocks,
    saveReusableSection: store.saveReusableSection,
    renameReusableSection: store.renameReusableSection,
    duplicateReusableSection: store.duplicateReusableSection,
    deleteReusableSection: store.deleteReusableSection,
    createComponentFromSelection: store.createComponentFromSelection,
    enterComponentEditMode: store.enterComponentEditMode,
    exitComponentEditMode: store.exitComponentEditMode,
    insertComponentInstance: store.insertComponentInstance,
    renameComponentDefinition: store.renameComponentDefinition,
    duplicateComponentDefinition: store.duplicateComponentDefinition,
    deleteComponentDefinition: store.deleteComponentDefinition,
    exposeComponentProperty: store.exposeComponentProperty,
    updateComponentPropertyDef: store.updateComponentPropertyDef,
    removeComponentProperty: store.removeComponentProperty,
    createComponentVariant: store.createComponentVariant,
    renameComponentVariant: store.renameComponentVariant,
    updateComponentVariantNodeOverride: store.updateComponentVariantNodeOverride,
    setDefaultComponentVariant: store.setDefaultComponentVariant,
    deleteComponentVariant: store.deleteComponentVariant,
    updateInstanceVariant: store.updateInstanceVariant,
    updateInstancePropertyValue: store.updateInstancePropertyValue,
    updateInstanceNodeOverride: store.updateInstanceNodeOverride,
    resetInstanceOverrides: store.resetInstanceOverrides,
    insertBlockIntoSlot: store.insertBlockIntoSlot,
    removeSlotBlock: store.removeSlotBlock,
    resetSlotContent: store.resetSlotContent,
    detachComponentInstance: store.detachComponentInstance,
    assignGlobalComponent: store.assignGlobalComponent,
    toggleGlobalAssignment: store.toggleGlobalAssignment,
    toggleGlobalPageExclusion: store.toggleGlobalPageExclusion,
    removeGlobalAssignment: store.removeGlobalAssignment,
  };
}

export function useProjectState(): SiteProject {
  return useEditorSelector((s) => s.document.project);
}

export function useActiveStylePseudoState(): StylePseudoState {
  return useEditorSelector((s) => s.ui.activeStylePseudoState);
}

export function useActiveStyleClassId(): string | null {
  return useEditorSelector((s) => s.ui.activeStyleClassId);
}

export function useLiveStylePreview(): LiveStylePreview | null {
  return useEditorSelector((s) => s.ui.liveStylePreview);
}

export function useSelectedBlockRect(): { width: number; height: number } | null {
  return useEditorSelector((s) => s.ui.selectedBlockRect);
}

export function useActiveBreakpointId(): string {
  return useEditorSelector((s) => s.ui.viewport.activeBreakpointId || s.ui.device);
}

export function useBreakpointEditingMode(): BreakpointEditingMode {
  return useEditorSelector((s) => s.ui.viewport.breakpointEditingMode);
}

export function useProjectBreakpoints(): ResponsiveBreakpoint[] {
  const project = useProjectState();
  return useMemo(() => getProjectBreakpoints(project), [project]);
}

export function useResponsiveDiagnostics(): ResponsiveDiagnosticsReport | null {
  return useEditorSelector((s) => s.ui.responsiveDiagnostics);
}

export function useOperationalStatus() {
  const peers = useEditorSelector((s) => s.operational.peers);
  const versions = useEditorSelector((s) => s.operational.versions);
  const syncConflict = useEditorSelector((s) => s.operational.syncConflict);
  const deletedRemotely = useEditorSelector((s) => s.operational.deletedRemotely);
  const recoveryState = useEditorSelector((s) => s.operational.recoveryState);
  return useMemo(
    () => ({ peers, versions, syncConflict, deletedRemotely, recoveryState }),
    [peers, versions, syncConflict, deletedRemotely, recoveryState]
  );
}
