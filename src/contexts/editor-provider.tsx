"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BlockType, EditorComponent, InspectorTab, PreviewDevice, SitePage, SiteProject, SiteTheme,
} from '@/lib/editor-types';
import type { EditorContextType } from './editor-context';
import { EditorContext } from './editor-context';
import { findPage, makeBlock, slugify, starterProject, uid } from '@/lib/editor-data';
import { generateWebsiteTemplateFromPrompt } from '@/ai/flows/generate-website-template-from-prompt';
import { useToast } from '@/hooks/use-toast';

const STORAGE_KEY = 'canvascraft:project:v1';

function isProject(value: unknown): value is SiteProject {
  if (!value || typeof value !== 'object') return false;
  const project = value as SiteProject;
  return project.version === 1 && Array.isArray(project.pages) && project.pages.length > 0
    && project.pages.every((page) => typeof page.id === 'string' && Array.isArray(page.blocks))
    && !!project.theme;
}

export function EditorProvider({ children }: { children: React.ReactNode }) {
  const { toast } = useToast();
  const [project, setProject] = useState<SiteProject>(starterProject);
  const projectRef = useRef(project);
  const [past, setPast] = useState<SiteProject[]>([]);
  const [future, setFuture] = useState<SiteProject[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [device, setDevice] = useState<PreviewDevice>('desktop');
  const [preview, setPreview] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('block');
  const [isAiGeneratorOpen, setIsAiGeneratorOpen] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (isProject(parsed)) {
          projectRef.current = parsed;
          setProject(parsed);
        }
      }
    } catch {
      // Corrupt or unavailable storage: keep the starter project.
    }
    if (window.innerWidth < 1024) setDevice('mobile');
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    setSaveState('saving');
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
      } catch {
        // Storage may be full or blocked; the editor still works in memory.
      }
      setSaveState('saved');
    }, 400);
    return () => window.clearTimeout(timer);
  }, [project, loaded]);

  const commit = useCallback((produce: (current: SiteProject) => SiteProject) => {
    const current = projectRef.current;
    const next = produce(current);
    if (next === current) return;
    setPast((entries) => [...entries.slice(-49), current]);
    setFuture([]);
    const stamped = { ...next, updatedAt: Date.now() };
    projectRef.current = stamped;
    setProject(stamped);
  }, []);

  const activePage = useMemo(() => findPage(project, project.activePageId), [project]);
  const selectedBlock = useMemo(
    () => activePage.blocks.find((block) => block.id === selectedId) ?? null,
    [activePage, selectedId]
  );

  const mapBlocks = useCallback((projectToEdit: SiteProject, transform: (blocks: EditorComponent[]) => EditorComponent[]) => ({
    ...projectToEdit,
    pages: projectToEdit.pages.map((page) => page.id === projectToEdit.activePageId
      ? { ...page, blocks: transform(page.blocks) }
      : page),
  }), []);

  const addBlock = useCallback((type: BlockType, index?: number) => {
    const block = makeBlock(type);
    commit((current) => mapBlocks(current, (blocks) => {
      const at = index == null ? blocks.length : Math.max(0, Math.min(index, blocks.length));
      return [...blocks.slice(0, at), block, ...blocks.slice(at)];
    }));
    setSelectedId(block.id);
    setInspectorTab('block');
  }, [commit, mapBlocks]);

  const updateBlock = useCallback((id: string, patch: Partial<EditorComponent>) => {
    commit((current) => mapBlocks(current, (blocks) => blocks.map((block) => (
      block.id === id
        ? { ...block, ...patch, props: { ...block.props, ...patch.props }, styles: { ...block.styles, ...patch.styles } }
        : block
    ))));
  }, [commit, mapBlocks]);

  const removeBlock = useCallback((id: string) => {
    commit((current) => mapBlocks(current, (blocks) => blocks.filter((block) => block.id !== id)));
    setSelectedId((current) => (current === id ? null : current));
  }, [commit, mapBlocks]);

  const duplicateBlock = useCallback((id: string) => {
    const copyId = uid();
    commit((current) => mapBlocks(current, (blocks) => {
      const index = blocks.findIndex((block) => block.id === id);
      if (index < 0) return blocks;
      const copy: EditorComponent = {
        ...structuredClone(blocks[index]),
        id: copyId,
      };
      return [...blocks.slice(0, index + 1), copy, ...blocks.slice(index + 1)];
    }));
    setSelectedId(copyId);
  }, [commit, mapBlocks]);

  const moveBlock = useCallback((id: string, toIndex: number) => {
    commit((current) => mapBlocks(current, (blocks) => {
      const from = blocks.findIndex((block) => block.id === id);
      if (from < 0) return blocks;
      const next = [...blocks];
      const [moved] = next.splice(from, 1);
      next.splice(Math.max(0, Math.min(toIndex, next.length)), 0, moved);
      return next;
    }));
  }, [commit, mapBlocks]);

  const selectBlock = useCallback((id: string | null) => {
    setSelectedId(id);
    if (id) setInspectorTab('block');
  }, []);

  const addPage = useCallback(() => {
    const id = uid('page');
    commit((current) => {
      const used = new Set(current.pages.map((page) => page.slug));
      let slug = 'new-page';
      let suffix = 2;
      while (used.has(slug)) slug = `new-page-${suffix++}`;
      const page: SitePage = {
        id,
        name: 'New page',
        slug,
        title: 'New page',
        description: '',
        blocks: [makeBlock('Navbar'), makeBlock('Heading'), makeBlock('Text'), makeBlock('Footer')],
      };
      return { ...current, pages: [...current.pages, page], activePageId: id };
    });
    setSelectedId(null);
    setInspectorTab('page');
  }, [commit]);

  const updatePage = useCallback((id: string, patch: Partial<SitePage>) => {
    commit((current) => ({
      ...current,
      pages: current.pages.map((page) => {
        if (page.id !== id) return page;
        const merged = { ...page, ...patch };
        if (patch.name != null && patch.slug == null) merged.slug = slugify(patch.name);
        return merged;
      }),
    }));
  }, [commit]);

  const deletePage = useCallback((id: string) => {
    commit((current) => {
      if (current.pages.length <= 1) return current;
      const pages = current.pages.filter((page) => page.id !== id);
      return {
        ...current,
        pages,
        activePageId: current.activePageId === id ? pages[0].id : current.activePageId,
      };
    });
    setSelectedId(null);
  }, [commit]);

  const setActivePage = useCallback((id: string) => {
    commit((current) => ({ ...current, activePageId: id }));
    setSelectedId(null);
  }, [commit]);

  const reorderPage = useCallback((id: string, direction: -1 | 1) => {
    commit((current) => {
      const index = current.pages.findIndex((page) => page.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.pages.length) return current;
      const pages = [...current.pages];
      [pages[index], pages[target]] = [pages[target], pages[index]];
      return { ...current, pages };
    });
  }, [commit]);

  const updateTheme = useCallback((patch: Partial<SiteTheme>) => {
    commit((current) => ({ ...current, theme: { ...current.theme, ...patch } }));
  }, [commit]);

  const renameProject = useCallback((name: string) => {
    commit((current) => ({ ...current, name }));
  }, [commit]);

  const undo = useCallback(() => {
    if (!past.length) return;
    const previous = past[past.length - 1];
    setPast((entries) => entries.slice(0, -1));
    setFuture((entries) => [projectRef.current, ...entries]);
    projectRef.current = previous;
    setProject(previous);
    setSelectedId(null);
  }, [past]);

  const redo = useCallback(() => {
    if (!future.length) return;
    const next = future[0];
    setFuture((entries) => entries.slice(1));
    setPast((entries) => [...entries, projectRef.current]);
    projectRef.current = next;
    setProject(next);
    setSelectedId(null);
  }, [future]);

  const generateWithAi = useCallback(async (prompt: string) => {
    try {
      const result = await generateWebsiteTemplateFromPrompt({ prompt });
      const block: EditorComponent = {
        id: uid('ai'),
        type: 'Embed',
        props: { html: result.websiteStructure },
        styles: { padding: '0', background: 'transparent' },
      };
      commit((current) => mapBlocks(current, (blocks) => [...blocks, block]));
      setSelectedId(block.id);
      toast({ title: 'Section generated', description: 'The new section is on the canvas.' });
    } catch (error) {
      console.error('AI generation failed:', error);
      toast({ variant: 'destructive', title: 'Generation failed', description: 'Could not generate a section. Try again.' });
    }
  }, [commit, mapBlocks, toast]);

  const exportProject = useCallback(() => JSON.stringify(projectRef.current, null, 2), []);

  const importProject = useCallback((json: string) => {
    try {
      const parsed = JSON.parse(json);
      if (!isProject(parsed)) throw new Error('bad project');
      commit(() => parsed);
      setSelectedId(null);
      toast({ title: 'Project imported', description: 'Your site is ready to edit.' });
      return true;
    } catch {
      toast({ variant: 'destructive', title: 'Import failed', description: 'That file is not a CanvasCraft project.' });
      return false;
    }
  }, [commit, toast]);

  const resetProject = useCallback(() => {
    commit(() => starterProject());
    setSelectedId(null);
    toast({ title: 'Project reset', description: 'Starter content restored. Undo brings back your work.' });
  }, [commit, toast]);

  const value: EditorContextType = {
    project, activePage, selectedBlock, selectedId,
    device, setDevice, preview, setPreview, inspectorTab, setInspectorTab,
    isAiGeneratorOpen, setIsAiGeneratorOpen, saveState,
    addBlock, updateBlock, removeBlock, duplicateBlock, moveBlock, selectBlock,
    addPage, updatePage, deletePage, setActivePage, reorderPage,
    updateTheme, renameProject, undo, redo,
    canUndo: past.length > 0, canRedo: future.length > 0,
    generateWithAi, exportProject, importProject, resetProject,
  };

  return <EditorContext.Provider value={value}>{children}</EditorContext.Provider>;
}
