import { createContext } from 'react';
import type {
  BlockType, EditorComponent, InspectorTab, PreviewDevice, SitePage, SiteProject, SiteTheme,
} from '@/lib/editor-types';

export type { PreviewDevice } from '@/lib/editor-types';

export interface EditorContextType {
  project: SiteProject;
  activePage: SitePage;
  selectedBlock: EditorComponent | null;
  selectedId: string | null;
  device: PreviewDevice;
  setDevice: (device: PreviewDevice) => void;
  preview: boolean;
  setPreview: (preview: boolean) => void;
  inspectorTab: InspectorTab;
  setInspectorTab: (tab: InspectorTab) => void;
  isAiGeneratorOpen: boolean;
  setIsAiGeneratorOpen: (open: boolean) => void;
  saveState: 'saved' | 'saving';
  addBlock: (type: BlockType, index?: number) => void;
  updateBlock: (id: string, patch: Partial<EditorComponent>) => void;
  removeBlock: (id: string) => void;
  duplicateBlock: (id: string) => void;
  moveBlock: (id: string, toIndex: number) => void;
  selectBlock: (id: string | null) => void;
  addPage: () => void;
  updatePage: (id: string, patch: Partial<SitePage>) => void;
  deletePage: (id: string) => void;
  setActivePage: (id: string) => void;
  reorderPage: (id: string, direction: -1 | 1) => void;
  updateTheme: (patch: Partial<SiteTheme>) => void;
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
