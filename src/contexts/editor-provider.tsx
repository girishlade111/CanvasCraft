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
import type {
  EditorContextType,
  MultiplayerPeer,
  ProjectRecoveryState,
  SyncConflictState,
} from './editor-context';
import { EditorContext } from './editor-context';
import { findPage, makeBlock, slugify, starterProject, uid } from '@/lib/editor-data';
import { storage } from '@/lib/storage/idb';
import { runLocalAiCopilot } from '@/lib/ai-architect';
import { useToast } from '@/hooks/use-toast';
import {
  duplicateBlock as duplicateBlockInTree,
  findBlock,
  insertBlockResult,
  moveBlockResult,
  removeBlock as removeBlockFromTree,
  updateBlock as updateBlockInTree,
} from '@/lib/block-tree';
import {
  normalizeProject,
  repairProject,
  type NormalizeResult,
} from '@/lib/project-schema';
import { AutosaveCoordinator, type SaveState } from '@/lib/autosave-coordinator';
import { evaluateSyncConflict, parseTabSyncMessage } from '@/lib/tab-sync';

const MAX_IMPORT_BYTES = 15 * 1024 * 1024;

function normalizeIncoming(raw: unknown): NormalizeResult {
  const rawObj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  const fallbackName = typeof rawObj?.name === 'string' && rawObj.name ? rawObj.name : 'Untitled Site';
  const fallbackId = typeof rawObj?.id === 'string' && rawObj.id ? rawObj.id : uid('site');
  const fallback = starterProject(fallbackName, fallbackId);
  return normalizeProject(raw, fallback);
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
  const selectedIdRef = useRef<string | null>(null);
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
  const [syncConflict, setSyncConflict] = useState<SyncConflictState | null>(null);
  const syncConflictRef = useRef<SyncConflictState | null>(null);
  const [deletedRemotely, setDeletedRemotely] = useState(false);
  const [recoveryState, setRecoveryState] = useState<ProjectRecoveryState | null>(null);
  const [versions, setVersions] = useState<SiteVersion[]>([]);
  const [peers, setPeers] = useState<MultiplayerPeer[]>([]);
  const [loaded, setLoaded] = useState(false);
  const clientIdRef = useRef(uid('tab'));
  const channelRef = useRef<BroadcastChannel | null>(null);
  const conflictNoticeAtRef = useRef(0);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    saveStateRef.current = saveState;
  }, [saveState]);

  useEffect(() => {
    syncConflictRef.current = syncConflict;
  }, [syncConflict]);

  const autosaveRef = useRef<AutosaveCoordinator | null>(null);
  if (!autosaveRef.current) {
    autosaveRef.current = new AutosaveCoordinator({
      debounceMs: 350,
      persist: (proj) => storage.saveSite(proj),
      onStatusChange: (status) => {
        saveStateRef.current = status.saveState;
        setSaveState(status.saveState);
        setSaveError(status.saveError);
      },
      onPersisted: (savedProject) => {
        storage.setActiveSiteId(savedProject.id);
      },
    });
  }

  useEffect(() => {
    const coordinator = autosaveRef.current;
    return () => {
      coordinator?.dispose();
    };
  }, []);

  // Load project from IndexedDB or migrate legacy v1 localStorage without
  // silently overwriting corrupted records.
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const paramId =
          initialSiteId ||
          (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('site') : null) ||
          storage.getActiveSiteId();

        let target: SiteProject | null = null;
        let corruptedRecord: { siteId: string; raw: unknown; result: NormalizeResult } | null = null;

        if (paramId) {
          const stored = await storage.getSite(paramId);
          if (stored) {
            const result = normalizeIncoming(stored);
            if (result.fatal) {
              corruptedRecord = { siteId: paramId, raw: stored, result };
            } else {
              target = result.project;
              if (result.repairs.length) {
                console.warn('[CanvasCraft] Normalized stored project:', result.repairs);
              }
            }
          }
        }

        if (!target && !corruptedRecord) {
          const all = await storage.listSites();
          if (all.length > 0) {
            all.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
            const firstStored = all[0];
            const result = normalizeIncoming(firstStored);
            if (result.fatal) {
              corruptedRecord = { siteId: firstStored.id || paramId || 'unknown', raw: firstStored, result };
            } else {
              target = result.project;
              if (result.repairs.length) {
                console.warn('[CanvasCraft] Normalized most recent project:', result.repairs);
              }
            }
          }
        }

        if (corruptedRecord) {
          if (cancelled) return;
          // Preserve the original stored project in IndexedDB; do NOT overwrite it.
          const previewPlaceholder = starterProject('Recovery Mode (Unsaved)', uid('site-recovery'));
          autosaveRef.current?.setPaused(true);
          autosaveRef.current?.loadProject(previewPlaceholder, true);
          projectRef.current = previewPlaceholder;
          setProject(previewPlaceholder);
          setRecoveryState({
            siteId: corruptedRecord.siteId,
            rawJson: JSON.stringify(corruptedRecord.raw, null, 2),
            issues: corruptedRecord.result.issues,
            requiresRepair: corruptedRecord.result.requiresRepair,
          });
          toast({
            variant: 'destructive',
            title: 'Stored project failed validation',
            description: 'Your original data was preserved. Export raw JSON or run recovery from the banner.',
          });
          return;
        }

        if (!target) {
          const legacy = storage.readLegacyProject();
          if (legacy) {
            const result = normalizeIncoming(legacy);
            if (!result.fatal) {
              target = result.project;
              const saveRes = await storage.saveSite(target);
              if (!saveRes.ok) {
                console.warn('[CanvasCraft] Failed to persist migrated legacy site:', saveRes.error);
              }
            } else {
              console.warn('[CanvasCraft] Ignored invalid legacy project during boot:', result.repairs);
            }
          }
          if (!target) {
            target = starterProject();
            const saveRes = await storage.saveSite(target);
            if (!saveRes.ok) {
              console.warn('[CanvasCraft] Failed to persist initial starter site:', saveRes.error);
            }
          }
        }

        if (cancelled) return;
        storage.setActiveSiteId(target.id);
        projectRef.current = target;
        setProject(target);
        setActiveLang(target.languages?.defaultLang || 'en');
        autosaveRef.current?.setPaused(false);
        autosaveRef.current?.loadProject(target, true);

        const siteVersions = await storage.listVersions(target.id);
        if (!cancelled) {
          siteVersions.sort((a, b) => b.createdAt - a.createdAt);
          setVersions(siteVersions);
        }

        if (typeof window !== 'undefined' && window.innerWidth < 1024) setDevice('mobile');
      } catch (error) {
        console.error('[CanvasCraft] Failed to load project:', error);
        if (!cancelled) {
          autosaveRef.current?.setPaused(true);
          toast({
            variant: 'destructive',
            title: 'Could not load saved site',
            description: 'Autosave is paused so existing stored data is not overwritten.',
          });
        }
      } finally {
        if (!cancelled) setLoaded(true);
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [initialSiteId, toast]);

  // Same-browser BroadcastChannel sync across tabs (not remote collaboration)
  useEffect(() => {
    if (!loaded || recoveryState || typeof window === 'undefined' || !('BroadcastChannel' in window)) return;
    const channel = new BroadcastChannel(`canvascraft-collab:${project.id}`);
    channelRef.current = channel;

    const sendHeartbeat = () => {
      try {
        channel.postMessage({
          type: 'presence',
          clientId: clientIdRef.current,
          projectId: projectRef.current.id,
          name: `${projectRef.current.activeRole.toUpperCase()} Tab`,
          role: projectRef.current.activeRole,
          selectedId: selectedIdRef.current,
        });
      } catch {
        /* Channel may be closing */
      }
    };

    channel.onmessage = (event) => {
      const msg = parseTabSyncMessage(event.data, projectRef.current.id, clientIdRef.current);
      if (!msg) return;

      if (msg.type === 'presence') {
        setPeers((prev) => {
          const now = Date.now();
          const filtered = prev.filter((p) => p.clientId !== msg.clientId && now - p.lastSeen < 12000);
          return [
            ...filtered,
            { clientId: msg.clientId, name: msg.name, role: msg.role, selectedId: msg.selectedId, lastSeen: now },
          ];
        });
        return;
      }

      if (msg.type === 'project_deleted') {
        setDeletedRemotely(true);
        autosaveRef.current?.setPaused(true);
        toast({
          variant: 'destructive',
          title: 'Project deleted in another tab',
          description: 'Autosave paused to avoid recreating a deleted site. Export JSON to keep a copy.',
        });
        return;
      }

      if (msg.type === 'project_sync') {
        const result = normalizeIncoming(msg.project);
        if (result.fatal) {
          console.warn('[CanvasCraft] Ignored invalid cross-tab payload:', result.repairs);
          return;
        }

        const localDirty =
          saveStateRef.current === 'unsaved' ||
          saveStateRef.current === 'saving' ||
          saveStateRef.current === 'error' ||
          syncConflictRef.current !== null;

        const decision = evaluateSyncConflict({
          localProject: projectRef.current,
          localRevision: autosaveRef.current?.getStatus().revision ?? 0,
          localDirty,
          incomingProject: result.project,
          incomingRevision: msg.revision,
        });

        if (decision.action === 'ignore') return;

        if (decision.action === 'conflict') {
          // Pause autosave so local dirty state does not overwrite the newer tab's changes.
          autosaveRef.current?.setPaused(true);
          setSyncConflict({
            incoming: decision.incoming,
            incomingRevision: decision.incomingRevision,
            detectedAt: Date.now(),
          });
          const now = Date.now();
          if (now - conflictNoticeAtRef.current > 8000) {
            conflictNoticeAtRef.current = now;
            toast({
              variant: 'destructive',
              title: 'Multi-tab conflict detected',
              description: 'Another tab edited this site. Use the conflict bar to keep your changes or load theirs.',
            });
          }
          return;
        }

        projectRef.current = decision.incoming;
        setProject(decision.incoming);
        setPast([]);
        setFuture([]);
        setSelectedId(null);
        setSyncConflict(null);
        autosaveRef.current?.acceptRemote(decision.incoming);
      }
    };

    sendHeartbeat();
    const timer = window.setInterval(sendHeartbeat, 4000);
    return () => {
      window.clearInterval(timer);
      channel.close();
      channelRef.current = null;
    };
  }, [loaded, project.id, recoveryState, toast]);

  // Best-effort flush on visibility change / pagehide and unsaved warning on beforeunload.
  // Note: browsers do not guarantee asynchronous IndexedDB transactions complete during pagehide/beforeunload.
  useEffect(() => {
    if (!loaded) return;
    const flushPending = () => {
      if (saveStateRef.current === 'unsaved' && !syncConflictRef.current && !recoveryState) {
        void autosaveRef.current?.flush();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushPending();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (
        saveStateRef.current === 'unsaved' ||
        saveStateRef.current === 'saving' ||
        saveStateRef.current === 'error' ||
        syncConflictRef.current !== null
      ) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('pagehide', flushPending);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('pagehide', flushPending);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [loaded, recoveryState]);

  const canEditStructure = project.activeRole !== 'client';
  const canEditContent =
    project.activeRole === 'admin' || project.activeRole === 'editor' || project.activeRole === 'designer';

  const broadcastProject = useCallback((stamped: SiteProject, revision: number) => {
    try {
      channelRef.current?.postMessage({
        type: 'project_sync',
        clientId: clientIdRef.current,
        projectId: stamped.id,
        revision,
        updatedAt: stamped.updatedAt,
        project: stamped,
      });
    } catch {
      /* Ignore closed channel */
    }
  }, []);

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

      const revision = autosaveRef.current?.markDirty(stamped) ?? 0;
      if (!syncConflictRef.current && !recoveryState) {
        broadcastProject(stamped, revision);
      }
    },
    [broadcastProject, canEditContent, recoveryState, toast]
  );

  const saveNow = useCallback(async (): Promise<boolean> => {
    if (syncConflictRef.current) {
      toast({
        variant: 'destructive',
        title: 'Resolve tab conflict first',
        description: 'Choose Keep My Changes or Load Other Tab Version before saving.',
      });
      return false;
    }
    if (recoveryState) {
      toast({
        variant: 'destructive',
        title: 'Recovery mode active',
        description: 'Recover or dismiss the invalid project banner before saving.',
      });
      return false;
    }
    if (saveStateRef.current === 'saved') return true;
    autosaveRef.current?.setPaused(false);
    const ok = (await autosaveRef.current?.flush()) ?? false;
    if (!ok) {
      toast({
        variant: 'destructive',
        title: 'Save failed',
        description: autosaveRef.current?.getStatus().saveError || 'Could not write to browser storage.',
      });
    }
    return ok;
  }, [recoveryState, toast]);

  const retrySave = useCallback(async (): Promise<boolean> => {
    return saveNow();
  }, [saveNow]);

  const resolveSyncConflict = useCallback(
    (choice: 'keep_local' | 'use_remote') => {
      const conflict = syncConflictRef.current;
      if (!conflict) return;
      setSyncConflict(null);
      if (choice === 'use_remote') {
        projectRef.current = conflict.incoming;
        setProject(conflict.incoming);
        setPast([]);
        setFuture([]);
        setSelectedId(null);
        autosaveRef.current?.setPaused(false);
        autosaveRef.current?.acceptRemote(conflict.incoming);
        void storage.saveSite(conflict.incoming);
        toast({ title: 'Loaded version from other tab' });
      } else {
        const stamped = { ...projectRef.current, updatedAt: Date.now() };
        projectRef.current = stamped;
        setProject(stamped);
        autosaveRef.current?.setPaused(false);
        const rev = autosaveRef.current?.markDirty(stamped) ?? 1;
        void autosaveRef.current?.flush();
        broadcastProject(stamped, rev);
        toast({ title: 'Kept your local changes' });
      }
    },
    [broadcastProject, toast]
  );

  const repairRecoveryProject = useCallback(() => {
    if (!recoveryState) return;
    try {
      const parsed = JSON.parse(recoveryState.rawJson);
      const fallback = starterProject('Recovered Site', recoveryState.siteId);
      const repaired = repairProject(parsed, fallback);
      if (repaired.fatal) {
        toast({
          variant: 'destructive',
          title: 'Cannot repair automatically',
          description: repaired.repairs.join(' '),
        });
        return;
      }
      setRecoveryState(null);
      autosaveRef.current?.setPaused(false);
      projectRef.current = repaired.project;
      setProject(repaired.project);
      setActiveLang(repaired.project.languages?.defaultLang || 'en');
      autosaveRef.current?.loadProject(repaired.project, false);
      void autosaveRef.current?.flush();
      toast({
        title: 'Project recovered',
        description: repaired.repairs.length
          ? `Applied ${repaired.repairs.length} explicit repair(s).`
          : 'Loaded project cleanly.',
      });
    } catch {
      toast({ variant: 'destructive', title: 'Repair failed', description: 'Stored JSON could not be parsed.' });
    }
  }, [recoveryState, toast]);

  const dismissRecoveryAsFresh = useCallback(() => {
    const fresh = starterProject();
    setRecoveryState(null);
    autosaveRef.current?.setPaused(false);
    projectRef.current = fresh;
    setProject(fresh);
    setActiveLang(fresh.languages?.defaultLang || 'en');
    autosaveRef.current?.loadProject(fresh, false);
    void autosaveRef.current?.flush();
  }, []);

  const activePage = useMemo(() => findPage(project, project.activePageId), [project]);
  const activeBlocks = useMemo(() => {
    if (activeVariant === 'B' && activePage.abTest?.enabled) {
      return activePage.abTest.blocksB;
    }
    return activePage.blocks;
  }, [activePage, activeVariant]);

  const selectedBlock = useMemo(() => findBlock(activeBlocks, selectedId), [activeBlocks, selectedId]);

  // Clear stale selection if the selected block no longer exists in the active page.
  useEffect(() => {
    if (selectedId && !selectedBlock) {
      setSelectedId(null);
    }
  }, [selectedId, selectedBlock]);

  const mapBlocks = useCallback(
    (projectToEdit: SiteProject, transform: (blocks: EditorComponent[]) => EditorComponent[]): SiteProject => {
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
      let inserted = false;
      let rejectionReason: string | undefined;

      commit((current) =>
        mapBlocks(current, (blocks) => {
          const result = insertBlockResult(blocks, block, index, parentId);
          if (result.status !== 'SUCCESS') {
            rejectionReason = result.reason;
            return blocks;
          }
          inserted = true;
          return result.blocks;
        })
      );

      if (inserted) {
        setSelectedId(block.id);
        setInspectorTab('block');
      } else if (rejectionReason) {
        toast({ variant: 'destructive', title: 'Cannot insert block', description: rejectionReason });
      }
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
          const result = duplicateBlockInTree(blocks, id);
          createdId = result.copyId;
          return result.next;
        })
      );
      if (createdId) setSelectedId(createdId);
    },
    [canEditStructure, commit, mapBlocks]
  );

  const moveBlock = useCallback(
    (id: string, toIndex: number, targetParentId?: string) => {
      if (!canEditStructure) return;
      let rejectionReason: string | undefined;
      commit((current) =>
        mapBlocks(current, (blocks) => {
          const result = moveBlockResult(blocks, id, toIndex, targetParentId);
          if (result.status !== 'SUCCESS') {
            rejectionReason = result.reason;
            return blocks;
          }
          return result.blocks;
        })
      );
      if (rejectionReason) {
        toast({ variant: 'destructive', title: 'Invalid move', description: rejectionReason });
      }
    },
    [canEditStructure, commit, mapBlocks, toast]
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
    const stamped = { ...previous, updatedAt: Date.now() };
    projectRef.current = stamped;
    setProject(stamped);
    setSelectedId(null);
    const rev = autosaveRef.current?.markDirty(stamped) ?? 0;
    if (!syncConflictRef.current && !recoveryState) {
      broadcastProject(stamped, rev);
    }
  }, [broadcastProject, past, recoveryState]);

  const redo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((entries) => entries.slice(1));
    setPast((entries) => [...entries.slice(-49), projectRef.current]);
    const stamped = { ...next, updatedAt: Date.now() };
    projectRef.current = stamped;
    setProject(stamped);
    setSelectedId(null);
    const rev = autosaveRef.current?.markDirty(stamped) ?? 0;
    if (!syncConflictRef.current && !recoveryState) {
      broadcastProject(stamped, rev);
    }
  }, [broadcastProject, future, recoveryState]);

  const saveVersion = useCallback(
    async (label?: string) => {
      const snap: SiteVersion = {
        id: uid('ver'),
        siteId: projectRef.current.id,
        label: label || `Snapshot (${new Date().toLocaleTimeString()})`,
        createdAt: Date.now(),
        projectSnapshot: JSON.stringify(projectRef.current),
      };
      const result = await storage.saveVersion(snap);
      if (!result.ok) {
        toast({ variant: 'destructive', title: 'Version not saved', description: result.error || 'Storage write failed.' });
        return;
      }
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
        const result = normalizeIncoming(JSON.parse(found.projectSnapshot));
        if (result.fatal) {
          toast({
            variant: 'destructive',
            title: 'Rollback failed',
            description: result.issues[0]?.message || 'Snapshot failed validation.',
          });
          return;
        }
        commit(() => result.project);
        setSelectedId(null);
        toast({ title: 'Rolled back', description: `Restored "${found.label}".` });
      } catch {
        toast({ variant: 'destructive', title: 'Rollback failed', description: 'Invalid snapshot JSON.' });
      }
    },
    [commit, toast, versions]
  );

  const publishSite = useCallback(async () => {
    if (syncConflictRef.current) {
      toast({
        variant: 'destructive',
        title: 'Resolve conflict before publishing',
        description: 'Choose Keep My Changes or Load Other Tab Version first.',
      });
      return;
    }
    const now = Date.now();
    const published: SiteProject = {
      ...projectRef.current,
      publishedAt: now,
      publishedSnapshot: JSON.stringify(projectRef.current),
      updatedAt: now,
    };
    projectRef.current = published;
    setProject(published);
    const rev = autosaveRef.current?.markDirty(published) ?? 1;
    const saved = (await autosaveRef.current?.flush()) ?? false;
    if (!saved) {
      toast({
        variant: 'destructive',
        title: 'Local publish failed',
        description: autosaveRef.current?.getStatus().saveError || 'Could not write the published snapshot.',
      });
      return;
    }
    broadcastProject(published, rev);
    await saveVersion(`Published ${new Date(now).toLocaleTimeString()}`);
    toast({
      title: 'Local snapshot published',
      description: `Stored locally in IndexedDB for /site/${published.id}`,
    });
  }, [broadcastProject, saveVersion, toast]);

  const generateWithAi = useCallback(
    async (prompt: string) => {
      try {
        const result = runLocalAiCopilot(projectRef.current, prompt);
        commit(() => result.project);
        toast({ title: 'Local AI updated site', description: result.reply });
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
        const parsed = JSON.parse(json);
        const result = normalizeIncoming(parsed);
        if (result.fatal) {
          const firstIssue = result.issues[0];
          const detail = firstIssue ? `${firstIssue.path || 'root'}: ${firstIssue.message}` : 'Invalid project data.';
          toast({
            variant: 'destructive',
            title: 'Import rejected (project unchanged)',
            description: detail,
          });
          return false;
        }
        if (result.repairs.length) {
          console.warn('[CanvasCraft] Normalized imported project:', result.repairs);
        }
        commit(() => result.project);
        setSelectedId(null);
        toast({
          title: 'Project imported',
          description: result.repairs.length
            ? `Imported with ${result.repairs.length} non-destructive update${result.repairs.length === 1 ? '' : 's'}.`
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
    saveNow,
    retrySave,
    syncConflict,
    resolveSyncConflict,
    deletedRemotely,
    recoveryState,
    repairRecoveryProject,
    dismissRecoveryAsFresh,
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
