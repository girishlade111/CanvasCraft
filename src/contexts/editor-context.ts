import { createContext } from 'react';
import type {
  BlockType,
  EditorComponent,
  InspectorTab,
  PreviewDevice,
  SitePage,
  SiteProject,
  SiteTheme,
  SiteVersion,
  TeamRole,
} from '@/lib/editor-types';
import type { ProjectValidationIssue } from '@/lib/project-schema';

export type { PreviewDevice } from '@/lib/editor-types';

export interface MultiplayerPeer {
  clientId: string;
  name: string;
  role: TeamRole;
  selectedId: string | null;
  lastSeen: number;
}

export interface SyncConflictState {
  incoming: SiteProject;
  incomingRevision: number;
  detectedAt: number;
}

export interface ProjectRecoveryState {
  siteId: string;
  rawJson: string;
  issues: ProjectValidationIssue[];
  requiresRepair: boolean;
}

export interface EditorContextType {
  project: SiteProject;
  activePage: SitePage;
  activeBlocks: EditorComponent[];
  activeVariant: 'A' | 'B';
  setActiveVariant: (variant: 'A' | 'B') => void;
  activeLang: string;
  setActiveLang: (lang: string) => void;
  selectedBlock: EditorComponent | null;
  selectedId: string | null;
  selectedIds: string[];
  device: PreviewDevice;
  setDevice: (device: PreviewDevice) => void;
  preview: boolean;
  setPreview: (preview: boolean) => void;
  inspectorTab: InspectorTab;
  setInspectorTab: (tab: InspectorTab) => void;
  isAiGeneratorOpen: boolean;
  setIsAiGeneratorOpen: (open: boolean) => void;
  isMediaOpen: boolean;
  openMediaLibrary: (onSelect?: (url: string) => void) => void;
  closeMediaLibrary: () => void;
  selectMediaUrl: (url: string) => void;
  saveState: 'saved' | 'saving' | 'unsaved' | 'error';
  saveError: string | null;
  saveNow: () => Promise<boolean>;
  retrySave: () => Promise<boolean>;
  syncConflict: SyncConflictState | null;
  resolveSyncConflict: (choice: 'keep_local' | 'use_remote') => void;
  deletedRemotely: boolean;
  recoveryState: ProjectRecoveryState | null;
  repairRecoveryProject: () => void;
  dismissRecoveryAsFresh: () => void;
  versions: SiteVersion[];
  saveVersion: (label?: string, description?: string) => Promise<void>;
  restoreVersion: (versionId: string) => void;
  publishSite: () => Promise<void>;
  peers: MultiplayerPeer[];
  addBlock: (type: BlockType, index?: number, parentId?: string) => void;
  updateBlock: (id: string, patch: Partial<EditorComponent>) => void;
  removeBlock: (id: string) => void;
  duplicateBlock: (id: string) => void;
  moveBlock: (id: string, toIndex: number, targetParentId?: string) => void;
  selectBlock: (id: string | null) => void;
  addPage: () => void;
  updatePage: (id: string, patch: Partial<SitePage>) => void;
  deletePage: (id: string) => void;
  setActivePage: (id: string) => void;
  reorderPage: (id: string, direction: -1 | 1) => void;
  updateTheme: (patch: Partial<SiteTheme>) => void;
  updateProject: (produce: (current: SiteProject) => SiteProject) => void;
  renameProject: (name: string) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  generateWithAi: (prompt: string) => Promise<void>;
  exportProject: () => string;
  importProject: (json: string) => boolean;
  resetProject: () => void;
}

export const EditorContext = createContext<EditorContextType | null>(null);
