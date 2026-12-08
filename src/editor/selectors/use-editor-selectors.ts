"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useSyncExternalStore } from 'react';
import type {
  BlockType,
  ComponentStyle,
  EditorComponent,
  InspectorTab,
  PreviewDevice,
  SitePage,
  SiteProject,
  SiteTheme,
} from '@/lib/editor-types';
import type {
  EditorEngineState,
  EditorEngineStore,
  MutationFeedback,
} from '@/editor/store/editor-store';
import { getActivePageBlocks } from '@/editor/store/editor-store';
import { findPage } from '@/lib/editor-data';

export interface EditorActions {
  addBlock: (type: BlockType, index?: number, parentId?: string) => MutationFeedback & { blockId?: string };
  updateBlock: (id: string, patch: Partial<EditorComponent>) => MutationFeedback;
  updateBlockProps: (id: string, propPatch: Record<string, unknown>) => MutationFeedback;
  updateBlockStyles: (id: string, stylePatch: ComponentStyle, deviceOverride?: PreviewDevice) => MutationFeedback;
  removeBlock: (id: string) => MutationFeedback;
  duplicateBlock: (id: string) => MutationFeedback & { copyId?: string | null };
  moveBlock: (id: string, toIndex: number, targetParentId?: string) => MutationFeedback;
  selectBlock: (id: string | null) => void;
  setHoveredId: (id: string | null) => void;
  setDevice: (device: PreviewDevice) => void;
  setPreview: (preview: boolean) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  setActiveVariant: (variant: 'A' | 'B') => void;
  setActiveLang: (lang: string) => void;
  addPage: () => void;
  updatePage: (id: string, patch: Partial<SitePage>) => void;
  deletePage: (id: string) => void;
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
  return useEditorSelector((s) => getActivePageBlocks(s.document.project, s.ui.activeVariant));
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
    updateBlock: store.updateBlock,
    updateBlockProps: store.updateBlockProps,
    updateBlockStyles: store.updateBlockStyles,
    removeBlock: store.removeBlock,
    duplicateBlock: store.duplicateBlock,
    moveBlock: store.moveBlock,
    selectBlock: store.selectBlock,
    setHoveredId: store.setHoveredId,
    setDevice: store.setDevice,
    setPreview: store.setPreview,
    setInspectorTab: store.setInspectorTab,
    setActiveVariant: store.setActiveVariant,
    setActiveLang: store.setActiveLang,
    addPage: store.addPage,
    updatePage: store.updatePage,
    deletePage: store.deletePage,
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
  };
}

export function useProjectState(): SiteProject {
  return useEditorSelector((s) => s.document.project);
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
