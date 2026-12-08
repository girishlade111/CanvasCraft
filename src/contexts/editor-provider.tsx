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
import { generateWebsiteTemplateFromPrompt } from '@/ai/flows/generate-website-template-from-prompt';
import { useToast } from '@/hooks/use-toast';

function findBlockRecursive(blocks: EditorComponent[], id: string | null): EditorComponent | null {
  if (!id) return null;
  for (const b of blocks) {
    if (b.id === id) return b;
    if (b.children?.length) {
      const found = findBlockRecursive(b.children, id);
      if (found) return found;
    }
  }
  return null;
}

function updateBlockRecursive(
  blocks: EditorComponent[],
  id: string,
  patch: Partial<EditorComponent>
): EditorComponent[] {
  return blocks.map((b) => {
    if (b.id === id) {
      return {
        ...b,
        ...patch,
        props: patch.props ? { ...b.props, ...patch.props } : b.props,
        styles: patch.styles ? { ...b.styles, ...patch.styles } : b.styles,
        responsive: patch.responsive ? { ...b.responsive, ...patch.responsive } : b.responsive,
        animation: patch.animation ? { ...b.animation, ...patch.animation } : b.animation,
      };
    }
    if (b.children?.length) {
      return { ...b, children: updateBlockRecursive(b.children, id, patch) };
    }
    return b;
  });
}

function removeBlockRecursive(blocks: EditorComponent[], id: string): EditorComponent[] {
  return blocks
    .filter((b) => b.id !== id)
    .map((b) => (b.children?.length ? { ...b, children: removeBlockRecursive(b.children, id) } : b));
}

function cloneWithNewIds(block: EditorComponent): EditorComponent {
  return {
    ...structuredClone(block),
    id: uid(block.type.toLowerCase()),
    children: block.children?.map(cloneWithNewIds),
  };
}

function duplicateBlockRecursive(
  blocks: EditorComponent[],
  id: string
): { next: EditorComponent[]; copyId: string | null } {
  const index = blocks.findIndex((b) => b.id === id);
  if (index >= 0) {
    const copy = cloneWithNewIds(blocks[index]);
    return {
      next: [...blocks.slice(0, index + 1), copy, ...blocks.slice(index + 1)],
      copyId: copy.id,
    };
  }
  let foundCopyId: string | null = null;
  const next = blocks.map((b) => {
    if (b.children?.length && !foundCopyId) {
      const res = duplicateBlockRecursive(b.children, id);
      if (res.copyId) {
        foundCopyId = res.copyId;
        return { ...b, children: res.next };
      }
    }
    return b;
  });
  return { next, copyId: foundCopyId };
}

function insertBlockIntoTree(
  blocks: EditorComponent[],
  block: EditorComponent,
  index?: number,
  parentId?: string
): EditorComponent[] {
  if (!parentId) {
    const at = index == null ? blocks.length : Math.max(0, Math.min(index, blocks.length));
    return [...blocks.slice(0, at), block, ...blocks.slice(at)];
  }
  return blocks.map((b) => {
    if (b.id === parentId) {
      const children = b.children || [];
      const at = index == null ? children.length : Math.max(0, Math.min(index, children.length));
      return { ...b, children: [...children.slice(0, at), block, ...children.slice(at)] };
    }
    if (b.children?.length) {
      return { ...b, children: insertBlockIntoTree(b.children, block, index, parentId) };
    }
    return b;
  });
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
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [versions, setVersions] = useState<SiteVersion[]>([]);
  const [peers, setPeers] = useState<MultiplayerPeer[]>([]);
  const [loaded, setLoaded] = useState(false);
  const clientIdRef = useRef(uid('tab'));
  const channelRef = useRef<BroadcastChannel | null>(null);

  // Load project from IndexedDB or migrate legacy v1 localStorage
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      const paramId =
        initialSiteId ||
        (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('site') : null) ||
        storage.getActiveSiteId();

      let target: SiteProject | null = null;
      if (paramId) {
        const stored = await storage.getSite(paramId);
        if (stored) target = migrateProject(stored);
      }
      if (!target) {
        const all = await storage.listSites();
        if (all.length > 0) {
          all.sort((a, b) => b.updatedAt - a.updatedAt);
          target = migrateProject(all[0]);
        }
      }
      if (!target) {
        const legacy = storage.readLegacyProject();
        target = legacy ? migrateProject(legacy) : starterProject();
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
      setLoaded(true);
    }
    boot();
    return () => {
      cancelled = true;
    };
  }, [initialSiteId]);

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
        const incoming = migrateProject(msg.project);
        if (incoming.updatedAt > projectRef.current.updatedAt) {
          projectRef.current = incoming;
          setProject(incoming);
        }
      }
    };

    sendHeartbeat();
    const timer = window.setInterval(sendHeartbeat, 4000);
    return () => {
      window.clearInterval(timer);
      channel.close();
      channelRef.current = null;
    };
  }, [loaded, project.id, selectedId]);

  // Autosave to IndexedDB
  useEffect(() => {
    if (!loaded) return;
    setSaveState('saving');
    const timer = window.setTimeout(async () => {
      await storage.saveSite(project);
      storage.setActiveSiteId(project.id);
      setSaveState('saved');
    }, 350);
    return () => window.clearTimeout(timer);
  }, [project, loaded]);

  const canEditStructure = project.activeRole !== 'client';
  const canEditContent = project.activeRole === 'admin' || project.activeRole === 'editor' || project.activeRole === 'designer';

  const commit = useCallback(
    (produce: (current: SiteProject) => SiteProject) => {
      if (!canEditContent) {
        toast({ variant: 'destructive', title: 'Read-only role', description: 'Client role cannot modify site blocks.' });
        return;
      }
      const current = projectRef.current;
      const next = produce(current);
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

  const selectedBlock = useMemo(() => findBlockRecursive(activeBlocks, selectedId), [activeBlocks, selectedId]);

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
      commit((current) => mapBlocks(current, (blocks) => insertBlockIntoTree(blocks, block, index, parentId)));
      setSelectedId(block.id);
      setInspectorTab('block');
    },
    [canEditStructure, commit, mapBlocks, toast]
  );

  const updateBlock = useCallback(
    (id: string, patch: Partial<EditorComponent>) => {
      commit((current) => mapBlocks(current, (blocks) => updateBlockRecursive(blocks, id, patch)));
    },
    [commit, mapBlocks]
  );

  const removeBlock = useCallback(
    (id: string) => {
      if (!canEditStructure) return;
      commit((current) => mapBlocks(current, (blocks) => removeBlockRecursive(blocks, id)));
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
          const res = duplicateBlockRecursive(blocks, id);
          createdId = res.copyId;
          return res.next;
        })
      );
      if (createdId) setSelectedId(createdId);
    },
    [canEditStructure, commit, mapBlocks]
  );

  const moveBlock = useCallback(
    (id: string, toIndex: number, targetParentId?: string) => {
      if (!canEditStructure) return;
      commit((current) =>
        mapBlocks(current, (blocks) => {
          const target = findBlockRecursive(blocks, id);
          if (!target || target.id === targetParentId) return blocks;
          const stripped = removeBlockRecursive(blocks, id);
          return insertBlockIntoTree(stripped, target, toIndex, targetParentId);
        })
      );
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

  const saveVersion = useCallback(
    async (label?: string) => {
      const snap: SiteVersion = {
        id: uid('ver'),
        siteId: projectRef.current.id,
        label: label || `Snapshot (${new Date().toLocaleTimeString()})`,
        createdAt: Date.now(),
        projectSnapshot: JSON.stringify(projectRef.current),
      };
      await storage.saveVersion(snap);
      setVersions((prev) => [snap, ...prev]);
      toast({ title: 'Version saved', description: snap.label });
    },
    [toast]
  );

  const restoreVersion = useCallback(
    (versionId: string) => {
      const found = versions.find((v) => v.id === versionId);
      if (!found) return;
      try {
        const parsed = migrateProject(JSON.parse(found.projectSnapshot));
        commit(() => parsed);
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
    await storage.saveSite(published);
    await saveVersion(`Published ${new Date(now).toLocaleTimeString()}`);
    toast({ title: 'Site published', description: `Live at /site/${published.id}` });
  }, [saveVersion, toast]);

  const generateWithAi = useCallback(
    async (prompt: string) => {
      try {
        const result = runLocalAiCopilot(projectRef.current, prompt);
        commit(() => result.project);
        toast({ title: 'AI Copilot updated site', description: result.reply });
      } catch {
        try {
          const fallback = await generateWebsiteTemplateFromPrompt({ prompt });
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
      try {
        const parsed = migrateProject(JSON.parse(json));
        commit(() => parsed);
        setSelectedId(null);
        toast({ title: 'Project imported', description: 'Your site is ready to edit.' });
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
