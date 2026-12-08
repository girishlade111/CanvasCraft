"use client";

import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { SiteProject } from '@/lib/editor-types';
import type { EditorContextType } from './editor-context';
import { EditorContext } from './editor-context';
import { findPage, starterProject, uid } from '@/lib/editor-data';
import { storage } from '@/lib/storage/idb';
import { runLocalAiCopilot } from '@/lib/ai-architect';
import { useToast } from '@/hooks/use-toast';
import type { NormalizeResult } from '@/lib/project-schema';
import { AutosaveCoordinator } from '@/lib/autosave-coordinator';
import { evaluateSyncConflict, parseTabSyncMessage } from '@/lib/tab-sync';
import { EditorEngineStore, getActivePageBlocks, normalizeIncomingProject } from '@/editor/store/editor-store';
import { recordProjectOpened, buildProjectMetadata } from '@/features/projects/metadata';
import { createProjectVersionSnapshot } from '@/features/versions/version-manager';
import { useOptionalAuth } from '@/features/auth/auth-provider';
import { useOptionalCloudSync } from '@/features/cloud-sync/cloud-sync-context';
import { isProjectVisibleForSession } from '@/features/cloud-sync/account-cache-scope';
import {
  buildStableEditorActions,
  EditorStoreContext,
} from '@/editor/selectors/use-editor-selectors';

export function EditorProvider({
  children,
  initialSiteId,
}: {
  children: React.ReactNode;
  initialSiteId?: string | null;
}) {
  const { toast } = useToast();
  const auth = useOptionalAuth();
  const cloudSync = useOptionalCloudSync();
  const authRef = useRef(auth);
  authRef.current = auth;
  const cloudSyncRef = useRef(cloudSync);
  cloudSyncRef.current = cloudSync;

  const clientIdRef = useRef(uid('tab'));
  const channelRef = useRef<BroadcastChannel | null>(null);
  const conflictNoticeAtRef = useRef(0);
  const mediaCallbackRef = useRef<((url: string) => void) | null>(null);
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const storeRef = useRef<EditorEngineStore | null>(null);
  if (!storeRef.current) {
    storeRef.current = new EditorEngineStore(starterProject('North & Co.', 'site-initial'));
  }
  const store = storeRef.current;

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

  const autosaveRef = useRef<AutosaveCoordinator | null>(null);
  if (!autosaveRef.current) {
    autosaveRef.current = new AutosaveCoordinator({
      debounceMs: 350,
      persist: async (proj) => {
        const res = await storage.saveSite(proj);
        if (res.ok) {
          const prevMeta = await storage.getProjectMeta(proj.id);
          await storage.saveProjectMeta(buildProjectMetadata(proj, prevMeta || undefined));
        }
        return res;
      },
      onStatusChange: (status) => {
        store.setOperationalState({
          saveState: status.saveState,
          saveError: status.saveError,
        });
      },
      onPersisted: (savedProject) => {
        storage.setActiveSiteId(savedProject.id);
        void cloudSyncRef.current?.notifyLocalSaved(savedProject);
      },
    });
  }

  useEffect(() => {
    store.setHooks({
      onNotify: (notice) => toastRef.current(notice),
      onDocumentCommitted: (stamped) => {
        const revision = autosaveRef.current?.markDirty(stamped) ?? 0;
        const op = store.getState().operational;
        if (!op.syncConflict && !op.recoveryState && !op.deletedRemotely) {
          broadcastProject(stamped, revision);
        }
      },
      onUndoRedoApplied: (stamped) => {
        const revision = autosaveRef.current?.markDirty(stamped) ?? 0;
        const op = store.getState().operational;
        if (!op.syncConflict && !op.recoveryState && !op.deletedRemotely) {
          broadcastProject(stamped, revision);
        }
      },
    });
  }, [broadcastProject, store]);

  useEffect(() => {
    const coordinator = autosaveRef.current;
    return () => {
      coordinator?.dispose();
    };
  }, []);

  // Boot load from IndexedDB or legacy storage without overwriting corrupted records.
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

        const activeUid = authRef.current?.user?.uid ?? null;
        if (paramId) {
          const stored = await storage.getSite(paramId);
          const storedMeta = await storage.getProjectMeta(paramId).catch(() => null);
          if (stored && isProjectVisibleForSession(storedMeta || undefined, activeUid)) {
            const result = normalizeIncomingProject(stored);
            if (result.fatal) {
              corruptedRecord = { siteId: paramId, raw: stored, result };
            } else {
              target = result.project;
              if (result.repairs.length) {
                console.warn('[CanvasCraft] Normalized stored project:', result.repairs);
              }
            }
          } else if (activeUid && authRef.current?.envStatus.cloudConfigured) {
            const tok = await authRef.current.getIdToken(false);
            if (tok) {
              const resp = await fetch(`/api/projects/${encodeURIComponent(paramId)}`, {
                headers: { Authorization: `Bearer ${tok}` },
                cache: 'no-store',
              }).catch(() => null);
              if (resp && resp.ok) {
                const remote = (await resp.json()) as {
                  project: { currentRevision: number };
                  document: SiteProject;
                };
                const norm = normalizeIncomingProject(remote.document);
                if (!norm.fatal) {
                  target = norm.project;
                  await storage.saveSiteWithMeta(target, {
                    ...buildProjectMetadata(target),
                    storageMode: 'CLOUD_SYNCED',
                    ownerId: activeUid,
                    workspaceId: authRef.current.workspace?.id ?? null,
                    cloudRevision: remote.project.currentRevision,
                    lastSyncedAt: Date.now(),
                  });
                }
              }
            }
          }
        }

        if (!target && !corruptedRecord) {
          const [allRaw, allMetas] = await Promise.all([
            storage.listSites(),
            storage.listProjectMeta().catch(() => []),
          ]);
          const metaMap = new Map(allMetas.map((m) => [m.id, m]));
          const visibleList = allRaw.filter((s) =>
            isProjectVisibleForSession(metaMap.get(s.id), activeUid)
          );
          if (visibleList.length > 0) {
            visibleList.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
            const firstStored = visibleList[0];
            const result = normalizeIncomingProject(firstStored);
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
          const previewPlaceholder = starterProject('Recovery Mode (Unsaved)', uid('site-recovery'));
          autosaveRef.current?.setPaused(true);
          autosaveRef.current?.loadProject(previewPlaceholder, true);
          store.loadProjectClean(previewPlaceholder);
          store.setOperationalState({
            recoveryState: {
              siteId: corruptedRecord.siteId,
              rawJson: JSON.stringify(corruptedRecord.raw, null, 2),
              issues: corruptedRecord.result.issues,
              requiresRepair: corruptedRecord.result.requiresRepair,
            },
          });
          toastRef.current({
            variant: 'destructive',
            title: 'Stored project failed validation',
            description: 'Your original data was preserved. Export raw JSON or run recovery from the banner.',
          });
          return;
        }

        if (!target) {
          const legacy = storage.readLegacyProject();
          if (legacy) {
            const result = normalizeIncomingProject(legacy);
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
        store.loadProjectClean(target);
        autosaveRef.current?.setPaused(false);
        autosaveRef.current?.loadProject(target, true);
        void cloudSyncRef.current?.bindLoadedProject(target);
        void recordProjectOpened(target.id, target);

        const siteVersions = await storage.listVersions(target.id);
        if (!cancelled) {
          siteVersions.sort((a, b) => b.createdAt - a.createdAt);
          store.setOperationalState({ versions: siteVersions });
        }

        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
          store.setDevice('mobile');
        }
      } catch (error) {
        console.error('[CanvasCraft] Failed to load project:', error);
        if (!cancelled) {
          autosaveRef.current?.setPaused(true);
          toastRef.current({
            variant: 'destructive',
            title: 'Could not load saved site',
            description: 'Autosave is paused so existing stored data is not overwritten.',
          });
        }
      } finally {
        if (!cancelled) store.setOperationalState({ loaded: true });
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [initialSiteId, store]);

  const engineState = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const { project, blockIndex } = engineState.document;
  const {
    selectedId,
    selectedIds,
    device,
    preview,
    inspectorTab,
    activeVariant,
    activeLang,
    isAiGeneratorOpen,
    isMediaOpen,
  } = engineState.ui;
  const {
    saveState,
    saveError,
    syncConflict,
    deletedRemotely,
    recoveryState,
    versions,
    peers,
    loaded,
  } = engineState.operational;

  // Same-browser BroadcastChannel tab sync (depends on active project & loaded/recovery, NOT selection)
  useEffect(() => {
    if (!loaded || recoveryState || typeof window === 'undefined' || !('BroadcastChannel' in window)) return;
    const channel = new BroadcastChannel(`canvascraft-collab:${project.id}`);
    channelRef.current = channel;

    const sendHeartbeat = () => {
      try {
        const s = store.getState();
        channel.postMessage({
          type: 'presence',
          clientId: clientIdRef.current,
          projectId: s.document.project.id,
          name: `${s.document.project.activeRole.toUpperCase()} Tab`,
          role: s.document.project.activeRole,
          selectedId: s.ui.selectedId,
        });
      } catch {
        /* Channel may be closing */
      }
    };

    channel.onmessage = (event) => {
      const snap = store.getState();
      const msg = parseTabSyncMessage(event.data, snap.document.project.id, clientIdRef.current);
      if (!msg) return;

      if (msg.type === 'presence') {
        const now = Date.now();
        const filtered = snap.operational.peers.filter((p) => p.clientId !== msg.clientId && now - p.lastSeen < 12000);
        store.setOperationalState({
          peers: [
            ...filtered,
            { clientId: msg.clientId, name: msg.name, role: msg.role, selectedId: msg.selectedId, lastSeen: now },
          ],
        });
        return;
      }

      if (msg.type === 'project_deleted' || msg.type === 'project_trashed') {
        store.setOperationalState({ deletedRemotely: true });
        autosaveRef.current?.setPaused(true);
        toastRef.current({
          variant: 'destructive',
          title: msg.type === 'project_trashed' ? 'Project moved to trash' : 'Project deleted in another tab',
          description: 'Autosave paused to avoid recreating or overwriting trashed/deleted site. Export JSON to keep a copy.',
        });
        return;
      }

      if (msg.type === 'project_restored') {
        store.setOperationalState({ deletedRemotely: false });
        autosaveRef.current?.setPaused(false);
        toastRef.current({
          title: 'Project restored in another tab',
          description: 'Autosave resumed.',
        });
        return;
      }

      if (msg.type === 'project_meta_updated' && msg.name) {
        const curr = store.project;
        if (curr.name !== msg.name) {
          const nextProj = { ...curr, name: msg.name };
          store.loadProjectClean(nextProj);
          autosaveRef.current?.acceptRemote(nextProj);
        }
        return;
      }

      if (msg.type === 'project_sync') {
        const result = normalizeIncomingProject(msg.project);
        if (result.fatal) {
          console.warn('[CanvasCraft] Ignored invalid cross-tab payload:', result.repairs);
          return;
        }

        const opState = snap.operational;
        const localDirty =
          opState.saveState === 'unsaved' ||
          opState.saveState === 'saving' ||
          opState.saveState === 'error' ||
          opState.syncConflict !== null;

        const decision = evaluateSyncConflict({
          localProject: snap.document.project,
          localRevision: autosaveRef.current?.getStatus().revision ?? 0,
          localDirty,
          incomingProject: result.project,
          incomingRevision: msg.revision,
        });

        if (decision.action === 'ignore') return;

        if (decision.action === 'conflict') {
          autosaveRef.current?.setPaused(true);
          store.setOperationalState({
            syncConflict: {
              incoming: decision.incoming,
              incomingRevision: decision.incomingRevision,
              detectedAt: Date.now(),
            },
          });
          const now = Date.now();
          if (now - conflictNoticeAtRef.current > 8000) {
            conflictNoticeAtRef.current = now;
            toastRef.current({
              variant: 'destructive',
              title: 'Multi-tab conflict detected',
              description: 'Another tab edited this site. Use the conflict bar to keep your changes or load theirs.',
            });
          }
          return;
        }

        store.loadProjectClean(decision.incoming);
        store.setOperationalState({ syncConflict: null });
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
  }, [loaded, project.id, recoveryState, store]);

  // Best-effort flush on visibility change / pagehide and unsaved prompt on beforeunload
  useEffect(() => {
    if (!loaded) return;
    const flushPending = () => {
      const op = store.getState().operational;
      if (op.saveState === 'unsaved' && !op.syncConflict && !op.recoveryState) {
        void autosaveRef.current?.flush();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushPending();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      const op = store.getState().operational;
      if (
        op.saveState === 'unsaved' ||
        op.saveState === 'saving' ||
        op.saveState === 'error' ||
        op.syncConflict !== null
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
  }, [loaded, store]);

  const saveNow = useCallback(async (): Promise<boolean> => {
    const op = store.getState().operational;
    if (op.syncConflict) {
      toastRef.current({
        variant: 'destructive',
        title: 'Resolve tab conflict first',
        description: 'Choose Keep My Changes or Load Other Tab Version before saving.',
      });
      return false;
    }
    if (op.recoveryState) {
      toastRef.current({
        variant: 'destructive',
        title: 'Recovery mode active',
        description: 'Recover or dismiss the invalid project banner before saving.',
      });
      return false;
    }
    if (op.saveState === 'saved') return true;
    autosaveRef.current?.setPaused(false);
    const ok = (await autosaveRef.current?.flush()) ?? false;
    if (!ok) {
      toastRef.current({
        variant: 'destructive',
        title: 'Save failed',
        description: autosaveRef.current?.getStatus().saveError || 'Could not write to browser storage.',
      });
    }
    return ok;
  }, [store]);

  const retrySave = useCallback(async (): Promise<boolean> => saveNow(), [saveNow]);

  const resolveSyncConflict = useCallback(
    (choice: 'keep_local' | 'use_remote') => {
      const conflict = store.getState().operational.syncConflict;
      if (!conflict) return;
      store.setOperationalState({ syncConflict: null });
      if (choice === 'use_remote') {
        store.loadProjectClean(conflict.incoming);
        autosaveRef.current?.setPaused(false);
        autosaveRef.current?.acceptRemote(conflict.incoming);
        void storage.saveSite(conflict.incoming);
        toastRef.current({ title: 'Loaded version from other tab' });
      } else {
        const stamped = { ...store.project, updatedAt: Date.now() };
        store.loadProjectClean(stamped);
        autosaveRef.current?.setPaused(false);
        const rev = autosaveRef.current?.markDirty(stamped) ?? 1;
        void autosaveRef.current?.flush();
        broadcastProject(stamped, rev);
        toastRef.current({ title: 'Kept your local changes' });
      }
    },
    [broadcastProject, store]
  );

  const repairRecoveryProject = useCallback(() => {
    const rec = store.getState().operational.recoveryState;
    if (!rec) return;
    try {
      const res = store.repairFromRawJson(rec.rawJson, rec.siteId);
      if (!res.ok || !res.project) {
        toastRef.current({
          variant: 'destructive',
          title: 'Cannot repair automatically',
          description: res.repairs?.join(' ') || 'Validation failed.',
        });
        return;
      }
      autosaveRef.current?.setPaused(false);
      autosaveRef.current?.loadProject(res.project, false);
      void autosaveRef.current?.flush();
      toastRef.current({
        title: 'Project recovered',
        description: res.repairs?.length
          ? `Applied ${res.repairs.length} explicit repair(s).`
          : 'Loaded project cleanly.',
      });
    } catch {
      toastRef.current({ variant: 'destructive', title: 'Repair failed', description: 'Stored JSON could not be parsed.' });
    }
  }, [store]);

  const dismissRecoveryAsFresh = useCallback(() => {
    const fresh = starterProject();
    store.setOperationalState({ recoveryState: null });
    store.loadProjectClean(fresh);
    autosaveRef.current?.setPaused(false);
    autosaveRef.current?.loadProject(fresh, false);
    void autosaveRef.current?.flush();
  }, [store]);

  const saveVersion = useCallback(
    async (label?: string, description?: string) => {
      const current = store.project;
      const rev = autosaveRef.current?.getStatus().revision ?? 0;
      const result = await createProjectVersionSnapshot(current, {
        label: label || `Snapshot (${new Date().toLocaleTimeString()})`,
        description,
        snapshotType: 'manual',
        sourceRevision: rev,
      });
      if (!result.ok || !result.version) {
        toastRef.current({ variant: 'destructive', title: 'Version not saved', description: result.error || 'Storage write failed.' });
        return;
      }
      const prev = store.getState().operational.versions;
      store.setOperationalState({ versions: [result.version, ...prev] });
      toastRef.current({ title: 'Version saved', description: result.version.label });
    },
    [store]
  );

  const restoreVersion = useCallback(
    (versionId: string) => {
      const found = store.getState().operational.versions.find((v) => v.id === versionId);
      if (!found) return;
      if (store.getState().operational.syncConflict) {
        toastRef.current({
          variant: 'destructive',
          title: 'Resolve tab conflict first',
          description: 'Resolve the active multi-tab conflict before restoring a version.',
        });
        return;
      }
      try {
        const result = normalizeIncomingProject(JSON.parse(found.projectSnapshot));
        if (result.fatal) {
          toastRef.current({
            variant: 'destructive',
            title: 'Rollback failed',
            description: result.issues[0]?.message || 'Snapshot failed validation.',
          });
          return;
        }
        const current = store.project;
        const rev = autosaveRef.current?.getStatus().revision ?? 0;
        void createProjectVersionSnapshot(current, {
          label: `Auto-backup before restoring "${found.label}"`,
          snapshotType: 'auto_pre_restore',
          sourceRevision: rev,
        }).then((autoRes) => {
          if (autoRes.ok && autoRes.version) {
            const list = store.getState().operational.versions;
            store.setOperationalState({ versions: [autoRes.version, ...list] });
          }
        });
        const restored: SiteProject = {
          ...result.project,
          id: current.id,
          publishedAt: current.publishedAt,
          publishedSnapshot: current.publishedSnapshot,
        };
        store.commitDocument(() => restored);
        store.selectBlock(null);
        toastRef.current({ title: 'Version restored', description: `Restored "${found.label}" (auto-backup created).` });
      } catch {
        toastRef.current({ variant: 'destructive', title: 'Rollback failed', description: 'Invalid snapshot JSON.' });
      }
    },
    [store]
  );

  const publishSite = useCallback(async () => {
    if (store.getState().operational.syncConflict) {
      toastRef.current({
        variant: 'destructive',
        title: 'Resolve conflict before publishing',
        description: 'Choose Keep My Changes or Load Other Tab Version first.',
      });
      return;
    }
    const now = Date.now();
    const current = store.project;
    const published: SiteProject = {
      ...current,
      publishedAt: now,
      publishedSnapshot: JSON.stringify(current),
      updatedAt: now,
    };
    store.applyPublishedSnapshot(published);
    const rev = autosaveRef.current?.markDirty(published) ?? 1;
    const saved = (await autosaveRef.current?.flush()) ?? false;
    if (!saved) {
      toastRef.current({
        variant: 'destructive',
        title: 'Local publish failed',
        description: autosaveRef.current?.getStatus().saveError || 'Could not write the published snapshot.',
      });
      return;
    }
    broadcastProject(published, rev);
    await saveVersion(`Published ${new Date(now).toLocaleTimeString()}`);
    toastRef.current({
      title: 'Local snapshot published',
      description: `Stored locally in IndexedDB for /site/${published.id}`,
    });
  }, [broadcastProject, saveVersion, store]);

  const generateWithAi = useCallback(
    async (prompt: string) => {
      try {
        const result = runLocalAiCopilot(store.project, prompt);
        store.commitDocument(() => result.project);
        toastRef.current({ title: 'Local AI updated site', description: result.reply });
      } catch {
        try {
          const mod = await import('@/ai/flows/generate-website-template-from-prompt');
          const fallback = await mod.generateWebsiteTemplateFromPrompt({ prompt });
          store.addBlock('Embed');
          const createdId = store.getState().ui.selectedId;
          if (createdId) {
            store.updateBlockProps(createdId, { html: fallback.websiteStructure });
          }
        } catch (error) {
          console.error('AI generation failed:', error);
          toastRef.current({ variant: 'destructive', title: 'Generation failed', description: 'Could not run AI prompt.' });
        }
      }
    },
    [store]
  );

  const openMediaLibrary = useCallback(
    (onSelect?: (url: string) => void) => {
      mediaCallbackRef.current = onSelect || null;
      store.setIsMediaOpen(true);
    },
    [store]
  );

  const closeMediaLibrary = useCallback(() => {
    mediaCallbackRef.current = null;
    store.setIsMediaOpen(false);
  }, [store]);

  const selectMediaUrl = useCallback(
    (url: string) => {
      if (mediaCallbackRef.current) mediaCallbackRef.current(url);
      mediaCallbackRef.current = null;
      store.setIsMediaOpen(false);
    },
    [store]
  );

  const exportProject = useCallback(() => JSON.stringify(store.project, null, 2), [store]);
  const importProject = useCallback((json: string) => store.importProjectJson(json), [store]);
  const resetProject = useCallback(() => {
    const cur = store.project;
    store.commitDocument(() => starterProject(cur.name, cur.id));
    store.selectBlock(null);
    toastRef.current({ title: 'Project reset', description: 'Starter content restored. Undo brings back your work.' });
  }, [store]);

  const actions = useMemo(
    () => buildStableEditorActions(store, { saveNow, retrySave, openMediaLibrary }),
    [store, saveNow, retrySave, openMediaLibrary]
  );

  const storeContextValue = useMemo(() => ({ store, actions }), [store, actions]);

  const activePage = useMemo(() => findPage(project, project.activePageId), [project]);
  const activeBlocks = useMemo(
    () => getActivePageBlocks(project, activeVariant),
    [project, activeVariant]
  );
  const selectedBlock = selectedId ? blockIndex.get(selectedId) ?? null : null;

  const contextValue = useMemo<EditorContextType>(
    () => ({
      project,
      activePage,
      activeBlocks,
      activeVariant,
      setActiveVariant: store.setActiveVariant,
      activeLang,
      setActiveLang: store.setActiveLang,
      selectedBlock,
      selectedId,
      selectedIds,
      device,
      setDevice: store.setDevice,
      preview,
      setPreview: store.setPreview,
      inspectorTab,
      setInspectorTab: store.setInspectorTab,
      isAiGeneratorOpen,
      setIsAiGeneratorOpen: store.setIsAiGeneratorOpen,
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
      addBlock: actions.addBlock,
      updateBlock: actions.updateBlock,
      removeBlock: actions.removeBlock,
      duplicateBlock: actions.duplicateBlock,
      moveBlock: actions.moveBlock,
      selectBlock: actions.selectBlock,
      addPage: actions.addPage,
      updatePage: actions.updatePage,
      deletePage: actions.deletePage,
      setActivePage: actions.setActivePage,
      reorderPage: actions.reorderPage,
      updateTheme: actions.updateTheme,
      updateProject: actions.updateProject,
      renameProject: actions.renameProject,
      undo: actions.undo,
      redo: actions.redo,
      canUndo: engineState.history.past.length > 0,
      canRedo: engineState.history.future.length > 0,
      generateWithAi,
      exportProject,
      importProject,
      resetProject,
    }),
    [
      actions,
      activeLang,
      activePage,
      activeBlocks,
      activeVariant,
      closeMediaLibrary,
      deletedRemotely,
      device,
      dismissRecoveryAsFresh,
      engineState.history.future.length,
      engineState.history.past.length,
      exportProject,
      generateWithAi,
      importProject,
      inspectorTab,
      isAiGeneratorOpen,
      isMediaOpen,
      openMediaLibrary,
      peers,
      preview,
      project,
      publishSite,
      recoveryState,
      repairRecoveryProject,
      resetProject,
      resolveSyncConflict,
      restoreVersion,
      retrySave,
      saveError,
      saveNow,
      saveState,
      saveVersion,
      selectMediaUrl,
      selectedBlock,
      selectedId,
      selectedIds,
      store,
      syncConflict,
      versions,
    ]
  );

  return (
    <EditorStoreContext.Provider value={storeContextValue}>
      <EditorContext.Provider value={contextValue}>{children}</EditorContext.Provider>
    </EditorStoreContext.Provider>
  );
}
