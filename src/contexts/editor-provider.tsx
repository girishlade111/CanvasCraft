"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BlockType,
  EditorComponent,
  InspectorTab,
  PreviewDevice,
  SitePage,
  SiteProject,
  SiteTheme,
  SiteVersion,
} from '@/lib/editor-types';
import type { EditorContextType, MultiplayerPeer } from './editor-context';
import { EditorContext } from './editor-context';
import { findPage, makeBlock, migrateProject, slugify, starterProject, uid } from '@/lib/editor-data';
import { storage } from '@/lib/storage/idb';
import { runLocalAiCopilot } from '@/lib/ai-architect';
import { useToast } from '@/hooks/use-toast';
import {
  duplicateBlock as duplicateBlockInTree,
  findBlock,
  insertBlock,
  moveBlock as moveBlockInTree,
  removeBlock as removeBlockFromTree,
  updateBlock as updateBlockInTree,
} from '@/lib/block-tree';
import { normalizeProject } from '@/lib/project-schema';

type SaveState = 'saved' | 'saving' | 'unsaved' | 'error';

const MAX_IMPORT_BYTES = 15 * 1024 * 1024;

/**
 * Every untrusted project source (IndexedDB boot, version restore, import,
 * cross-tab sync) runs through migrate + normalize. Old v1 projects still get
 * their automatic upgrade, then structural validation runs on the result.
 */
function normalizeIncoming(raw: unknown): { project: SiteProject; repairs: string[]; fatal: boolean } {
  const migrated = migrateProject(raw);
  const fallback = starterProject(migrated.name || 'Untitled Site', migrated.id || uid('site'));
  return normalizeProject(migrated, fallback);
}

export function EditorProvider({
  children,
  initialSiteId,
}: {
  children: React.ReactNode;
  initialSiteId?: string | null;
}) {
  const { toast } = useToast();
  const [project, setProject] = useState<SiteProject>(() => starterProject());
  const projectRef = useRef(project);
  const [past, setPast] = useState<SiteProject[]>([]);
  const [future, setFuture] = useState<SiteProject[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [device, setDevice] = useState<PreviewDevice>('desktop');
  const [preview, setPreview] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('block');
  const [activeVariant, setActiveVariant] = useState<'A' | 'B'>('A');
  const [activeLang, setActiveLang] = useState<string>('en');
  const [isAiGeneratorOpen, setIsAiGeneratorOpen] = useState(false);
  const [isMediaOpen, setIsMediaOpen] = useState(false);
  const mediaCallbackRef = useRef<((url: string) => void) | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const saveStateRef = useRef<SaveState>('saved');
  const [versions, setVersions] = useState<SiteVersion[]>([]);
  const [peers, setPeers] = useState<MultiplayerPeer[]>([]);
  const [loaded, setLoaded] = useState(false);
  const clientIdRef = useRef(uid('tab'));
  const channelRef = useRef<BroadcastChannel | null>(null);
  const conflictNoticeAtRef = useRef(0);

  useEffect(() => {
    saveStateRef.current = saveState;
  }, [saveState]);

  // Load project from IndexedDB or migrate legacy v1 localStorage
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const paramId =
          initialSiteId ||
          (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('site') : null) ||
          storage.getActiveSiteId();

        let target: SiteProject | null = null;
        if (paramId) {
          const stored = await storage.getSite(paramId);
          if (stored) {
            const result = normalizeIncoming(stored);
            target = result.project;
            if (result.repairs.length) {
              console.warn('[CanvasCraft] Repaired stored project:', result.repairs);
            }
          }
        }
        if (!target) {
          const all = await storage.listSites();
          if (all.length > 0) {
            all.sort((a, b) => b.updatedAt - a.updatedAt);
            const result = normalizeIncoming(all[0]);
            target = result.project;
            if (result.repairs.length) {
              console.warn('[CanvasCraft] Repaired most recent project:', result.repairs);
            }
          }
        }
        if (!target) {
          const legacy = storage.readLegacyProject();
          const result = legacy ? normalizeIncoming(legacy) : { project: starterProject(), repairs: [], fatal: false };
          target = result.project;
          await storage.saveSite(target);
        }

        if (cancelled) return;
        storage.setActiveSiteId(target.id);
        projectRef.current = target;
        setProject(target);
        setActiveLang(target.languages?.defaultLang || 'en');

        const siteVersions = await storage.listVersions(target.id);
        if (!cancelled) {
          siteVersions.sort((a, b) => b.createdAt - a.createdAt);
          setVersions(siteVersions);
        }

        if (typeof window !== 'undefined' && window.innerWidth < 1024) setDevice('mobile');
      } catch (error) {
        console.error('[CanvasCraft] Failed to load project:', error);
        if (!cancelled) {
          toast({
            variant: 'destructive',
            title: 'Could not load saved site',
            description: 'Starting from a fresh project. Your stored data was left untouched.',
          });
        }
      } finally {
        if (!cancelled) setLoaded(true);
      }
    }
    boot();
    return () => {
      cancelled = true;
    };
  }, [initialSiteId, toast]);

  // Real-time Multiplayer BroadcastChannel sync across browser tabs
  useEffect(() => {
    if (!loaded || typeof window === 'undefined' || !('BroadcastChannel' in window)) return;
    const channel = new BroadcastChannel(`canvascraft-collab:${project.id}`);
    channelRef.current = channel;

    const sendHeartbeat = () => {
      channel.postMessage({
        type: 'presence',
        clientId: clientIdRef.current,
        name: `${projectRef.current.activeRole.toUpperCase()} Tab`,
        role: projectRef.current.activeRole,
        selectedId,
      });
    };

    channel.onmessage = (event) => {
      const msg = event.data;
      if (!msg || msg.clientId === clientIdRef.current) return;
      if (msg.type === 'presence') {
        setPeers((prev) => {
          const now = Date.now();
          const filtered = prev.filter((p) => p.clientId !== msg.clientId && now - p.lastSeen < 12000);
          return [
            ...filtered,
            { clientId: msg.clientId, name: msg.name, role: msg.role, selectedId: msg.selectedId, lastSeen: now },
          ];
        });
      } else if (msg.type === 'project_sync' && msg.project) {
        const result = normalizeIncoming(msg.project);
        if (result.fatal) {
          console.warn('[CanvasCraft] Ignored invalid cross-tab payload:', result.repairs);
          return;
        }
        const incoming = result.project;
        if (incoming.updatedAt <= projectRef.current.updatedAt) return;

        // Never silently discard local edits that have not been persisted yet.
        if (saveStateRef.current === 'unsaved' || saveStateRef.current === 'saving') {
          const now = Date.now();
          if (now - conflictNoticeAtRef.current > 8000) {
            conflictNoticeAtRef.current = now;
            toast({
              title: 'Another tab changed this site',
              description: 'Your unsaved edits were kept. Reload to pull the other tab’s version.',
            });
          }
          return;
        }

        projectRef.current = incoming;
        setProject(incoming);
        setPast([]);
        setFuture([]);
        setSelectedId(null);
        setSaveState('saved');
        setSaveError(null);
      }
    };

    sendHeartbeat();
    const timer = window.setInterval(sendHeartbeat, 4000);
    return () => {
      window.clearInterval(timer);
      channel.close();
      channelRef.current = null;
    };
  }, [loaded, project.id, selectedId, toast]);

  // Autosave to IndexedDB with explicit unsaved / saving / saved / error states
  useEffect(() => {
    if (!loaded) return;
    setSaveState('unsaved');
    const timer = window.setTimeout(async () => {
      setSaveState('saving');
      try {
        await storage.saveSite(project);
        storage.setActiveSiteId(project.id);
        const writeError = storage.consumeWriteError();
        if (writeError) {
          setSaveState('error');
          setSaveError(writeError);
        } else {
          setSaveState('saved');
          setSaveError(null);
        }
      } catch (error) {
        setSaveState('error');
        setSaveError(error instanceof Error ? error.message : 'Could not save this project.');
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [project, loaded]);

  // Best-effort flush when the tab is backgrounded or closed.
  useEffect(() => {
    if (!loaded) return;
    const flush = () => {
      void storage.saveSite(projectRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [loaded]);

  const canEditStructure = project.activeRole !== 'client';
  const canEditContent = project.activeRole === 'admin' || project.activeRole === 'editor' || project.activeRole === 'designer';

  const commit = useCallback(
    (produce: (current: SiteProject) => SiteProject) => {
      if (!canEditContent) {
        toast({ variant: 'destructive', title: 'Read-only role', description: 'Client role cannot modify site blocks.' });
        return;
      }
      const current = projectRef.current;
      let next: SiteProject;
      try {
        next = produce(current);
      } catch (error) {
        console.error('[CanvasCraft] Edit failed:', error);
        toast({ variant: 'destructive', title: 'Edit failed', description: 'The change could not be applied.' });
        return;
      }
      if (next === current) return;
      setPast((entries) => [...entries.slice(-49), current]);
      setFuture([]);
      const stamped = { ...next, updatedAt: Date.now() };
      projectRef.current = stamped;
      setProject(stamped);
      channelRef.current?.postMessage({
        type: 'project_sync',
        clientId: clientIdRef.current,
        project: stamped,
      });
    },
    [canEditContent, toast]
  );

  const activePage = useMemo(() => findPage(project, project.activePageId), [project]);
  const activeBlocks = useMemo(() => {
    if (activeVariant === 'B' && activePage.abTest?.enabled) {
      return activePage.abTest.blocksB;
    }
    return activePage.blocks;
  }, [activePage, activeVariant]);

  const selectedBlock = useMemo(() => findBlock(activeBlocks, selectedId), [activeBlocks, selectedId]);

  const mapBlocks = useCallback(
    (projectToEdit: SiteProject, transform: (blocks: EditorComponent[]) => EditorComponent[]): SiteProject => {
      let nextProject = {
        ...projectToEdit,
        pages: projectToEdit.pages.map((page) => {
          if (page.id !== projectToEdit.activePageId) return page;
          if (activeVariant === 'B' && page.abTest?.enabled) {
            return { ...page, abTest: { ...page.abTest, blocksB: transform(page.abTest.blocksB) } };
          }
          return { ...page, blocks: transform(page.blocks) };
        }),
      };

      // Sync global Header & Footer across all pages if enabled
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
    },
    [activeVariant]
  );

  const addBlock = useCallback(
    (type: BlockType, index?: number, parentId?: string) => {
      if (!canEditStructure) {
        toast({ variant: 'destructive', title: 'Restricted', description: 'Current role cannot add blocks.' });
        return;
      }
      const block = makeBlock(type);
      commit((current) => mapBlocks(current, (blocks) => insertBlock(blocks, block, index, parentId)));
      setSelectedId(block.id);
      setInspectorTab('block');
    },
    [canEditStructure, commit, mapBlocks, toast]
  );

  const updateBlock = useCallback(
    (id: string, patch: Partial<EditorComponent>) => {
      commit((current) => mapBlocks(current, (blocks) => updateBlockInTree(blocks, id, patch)));
    },
    [commit, mapBlocks]
  );

  const removeBlock = useCallback(
    (id: string) => {
      if (!canEditStructure) return;
      commit((current) => mapBlocks(current, (blocks) => removeBlockFromTree(blocks, id)));
      setSelectedId((current) => (current === id ? null : current));
    },
    [canEditStructure, commit, mapBlocks]
  );

  const duplicateBlock = useCallback(
    (id: string) => {
      if (!canEditStructure) return;
      let createdId: string | null = null;
      commit((current) =>
        mapBlocks(current, (blocks) => {
          let copyId: string | null = null;
          const next = duplicateBlockInTree(blocks, id);
          copyId = next.copyId;
          createdId = copyId;
          return next.next;
        })
      );
      if (createdId) setSelectedId(createdId);
    },
    [canEditStructure, commit, mapBlocks]
  );

  const moveBlock = useCallback(
    (id: string, toIndex: number, targetParentId?: string) => {
      if (!canEditStructure) return;
      commit((current) => mapBlocks(current, (blocks) => moveBlockInTree(blocks, id, toIndex, targetParentId)));
    },
    [canEditStructure, commit, mapBlocks]
  );

  const selectBlock = useCallback((id: string | null) => {
    setSelectedId(id);
    if (id) setInspectorTab('block');
  }, []);

  const addPage = useCallback(() => {
    if (!canEditStructure) return;
    const id = uid('page');
    commit((current) => {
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
    setSelectedId(null);
    setInspectorTab('page');
  }, [canEditStructure, commit]);

  const updatePage = useCallback(
    (id: string, patch: Partial<SitePage>) => {
      commit((current) => ({
        ...current,
        pages: current.pages.map((page) => {
          if (page.id !== id) return page;
          const merged = { ...page, ...patch };
          if (patch.name != null && patch.slug == null) merged.slug = slugify(patch.name);
          return merged;
        }),
      }));
    },
    [commit]
  );

  const deletePage = useCallback(
    (id: string) => {
      if (!canEditStructure) return;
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
    },
    [canEditStructure, commit]
  );

  const setActivePage = useCallback(
    (id: string) => {
      setActiveVariant('A');
      commit((current) => ({ ...current, activePageId: id }));
      setSelectedId(null);
    },
    [commit]
  );

  const reorderPage = useCallback(
    (id: string, direction: -1 | 1) => {
      commit((current) => {
        const index = current.pages.findIndex((page) => page.id === id);
        const target = index + direction;
        if (index < 0 || target < 0 || target >= current.pages.length) return current;
        const pages = [...current.pages];
        [pages[index], pages[target]] = [pages[target], pages[index]];
        return { ...current, pages };
      });
    },
    [commit]
  );

  const updateTheme = useCallback(
    (patch: Partial<SiteTheme>) => {
      commit((current) => ({ ...current, theme: { ...current.theme, ...patch } }));
    },
    [commit]
  );

  const renameProject = useCallback(
    (name: string) => {
      commit((current) => ({ ...current, name, subdomain: slugify(name) }));
    },
    [commit]
  );

  const undo = useCallback(() => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setPast((entries) => entries.slice(0, -1));
    setFuture((entries) => [projectRef.current, ...entries]);
    projectRef.current = previous;
    setProject(previous);
    setSelectedId(null);
  }, [past]);

  const redo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((entries) => entries.slice(1));
    setPast((entries) => [...entries.slice(-49), projectRef.current]);
    projectRef.current = next;
    setProject(next);
    setSelectedId(null);
  }, [future]);

  const saveVersion = useCallback(
    async (label?: string) => {
      const snap: SiteVersion = {
        id: uid('ver'),
        siteId: projectRef.current.id,
        label: label || `Snapshot (${new Date().toLocaleTimeString()})`,
        createdAt: Date.now(),
        projectSnapshot: JSON.stringify(projectRef.current),
      };
      try {
        await storage.saveVersion(snap);
        const writeError = storage.consumeWriteError();
        if (writeError) {
          toast({ variant: 'destructive', title: 'Version not saved', description: writeError });
          return;
        }
        setVersions((prev) => [snap, ...prev]);
        toast({ title: 'Version saved', description: snap.label });
      } catch (error) {
        toast({
          variant: 'destructive',
          title: 'Version not saved',
          description: error instanceof Error ? error.message : 'Storage write failed.',
        });
      }
    },
    [toast]
  );

  const restoreVersion = useCallback(
    (versionId: string) => {
      const found = versions.find((v) => v.id === versionId);
      if (!found) return;
      try {
        const result = normalizeIncoming(JSON.parse(found.projectSnapshot));
        if (result.fatal) {
          toast({ variant: 'destructive', title: 'Rollback failed', description: 'Snapshot has no valid pages.' });
          return;
        }
        if (result.repairs.length) {
          console.warn('[CanvasCraft] Repaired snapshot:', result.repairs);
        }
        commit(() => result.project);
        setSelectedId(null);
        toast({ title: 'Rolled back', description: `Restored "${found.label}".` });
      } catch {
        toast({ variant: 'destructive', title: 'Rollback failed', description: 'Invalid snapshot data.' });
      }
    },
    [commit, toast, versions]
  );

  const publishSite = useCallback(async () => {
    const now = Date.now();
    const published: SiteProject = {
      ...projectRef.current,
      publishedAt: now,
      publishedSnapshot: JSON.stringify(projectRef.current),
      updatedAt: now,
    };
    projectRef.current = published;
    setProject(published);
    setSaveState('saving');
    try {
      await storage.saveSite(published);
      const writeError = storage.consumeWriteError();
      if (writeError) {
        setSaveState('error');
        setSaveError(writeError);
        toast({ variant: 'destructive', title: 'Publish incomplete', description: writeError });
        return;
      }
      setSaveState('saved');
      await saveVersion(`Published ${new Date(now).toLocaleTimeString()}`);
      toast({ title: 'Site published', description: `Live at /site/${published.id}` });
    } catch (error) {
      setSaveState('error');
      setSaveError(error instanceof Error ? error.message : 'Publish failed.');
      toast({ variant: 'destructive', title: 'Publish failed', description: 'Could not write the published site.' });
    }
  }, [saveVersion, toast]);

  const generateWithAi = useCallback(
    async (prompt: string) => {
      try {
        const result = runLocalAiCopilot(projectRef.current, prompt);
        commit(() => result.project);
        toast({ title: 'AI Copilot updated site', description: result.reply });
      } catch {
        try {
          // Loaded on demand: Genkit must not sit in the editor's initial bundle.
          const mod = await import('@/ai/flows/generate-website-template-from-prompt');
          const fallback = await mod.generateWebsiteTemplateFromPrompt({ prompt });
          const block: EditorComponent = {
            id: uid('ai'),
            type: 'Embed',
            props: { html: fallback.websiteStructure },
            styles: { padding: '0', background: 'transparent' },
          };
          commit((current) => mapBlocks(current, (blocks) => [...blocks, block]));
          setSelectedId(block.id);
        } catch (error) {
          console.error('AI generation failed:', error);
          toast({ variant: 'destructive', title: 'Generation failed', description: 'Could not run AI prompt.' });
        }
      }
    },
    [commit, mapBlocks, toast]
  );

  const openMediaLibrary = useCallback((onSelect?: (url: string) => void) => {
    mediaCallbackRef.current = onSelect || null;
    setIsMediaOpen(true);
  }, []);

  const closeMediaLibrary = useCallback(() => {
    mediaCallbackRef.current = null;
    setIsMediaOpen(false);
  }, []);

  const selectMediaUrl = useCallback((url: string) => {
    if (mediaCallbackRef.current) mediaCallbackRef.current(url);
    mediaCallbackRef.current = null;
    setIsMediaOpen(false);
  }, []);

  const exportProject = useCallback(() => JSON.stringify(projectRef.current, null, 2), []);

  const importProject = useCallback(
    (json: string) => {
      if (typeof json !== 'string' || json.length === 0) {
        toast({ variant: 'destructive', title: 'Import failed', description: 'File was empty.' });
        return false;
      }
      if (json.length > MAX_IMPORT_BYTES) {
        toast({ variant: 'destructive', title: 'Import failed', description: 'Project file is too large.' });
        return false;
      }
      try {
        const result = normalizeIncoming(JSON.parse(json));
        if (result.fatal) {
          toast({
            variant: 'destructive',
            title: 'Import failed',
            description: 'No valid pages were found in this project file.',
          });
          return false;
        }
        if (result.repairs.length) {
          console.warn('[CanvasCraft] Repaired imported project:', result.repairs);
        }
        commit(() => result.project);
        setSelectedId(null);
        toast({
          title: 'Project imported',
          description: result.repairs.length
            ? `Imported with ${result.repairs.length} repair${result.repairs.length === 1 ? '' : 's'}.`
            : 'Your site is ready to edit.',
        });
        return true;
      } catch {
        toast({ variant: 'destructive', title: 'Import failed', description: 'Invalid CanvasCraft project JSON.' });
        return false;
      }
    },
    [commit, toast]
  );

  const resetProject = useCallback(() => {
    commit(() => starterProject(projectRef.current.name, projectRef.current.id));
    setSelectedId(null);
    toast({ title: 'Project reset', description: 'Starter content restored. Undo brings back your work.' });
  }, [commit, toast]);

  const value: EditorContextType = {
    project,
    activePage,
    activeBlocks,
    activeVariant,
    setActiveVariant,
    activeLang,
    setActiveLang,
    selectedBlock,
    selectedId,
    device,
    setDevice,
    preview,
    setPreview,
    inspectorTab,
    setInspectorTab,
    isAiGeneratorOpen,
    setIsAiGeneratorOpen,
    isMediaOpen,
    openMediaLibrary,
    closeMediaLibrary,
    selectMediaUrl,
    saveState,
    saveError,
    versions,
    saveVersion,
    restoreVersion,
    publishSite,
    peers,
    addBlock,
    updateBlock,
    removeBlock,
    duplicateBlock,
    moveBlock,
    selectBlock,
    addPage,
    updatePage,
    deletePage,
    setActivePage,
    reorderPage,
    updateTheme,
    updateProject: commit,
    renameProject,
    undo,
    redo,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    generateWithAi,
    exportProject,
    importProject,
    resetProject,
  };

  return <EditorContext.Provider value={value}>{children}</EditorContext.Provider>;
}
