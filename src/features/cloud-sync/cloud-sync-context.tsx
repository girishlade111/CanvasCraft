'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { SiteProject } from '@/lib/editor-types';
import { storage } from '@/lib/storage/idb';
import { duplicateProjectSafely } from '@/features/projects/lifecycle';
import { buildProjectMetadata } from '@/features/projects/metadata';
import { createProjectVersionSnapshot } from '@/features/versions/version-manager';
import { useOptionalAuth } from '@/features/auth/auth-provider';
import {
  CloudSyncCoordinator,
  type CloudSyncStatusSnapshot,
} from './cloud-sync-coordinator';
import type { ConflictResolutionChoice } from './conflict-dialog';

export interface CloudSyncContextValue {
  cloudStatus: CloudSyncStatusSnapshot;
  bindLoadedProject: (project: SiteProject) => Promise<void>;
  notifyLocalSaved: (project: SiteProject) => Promise<void>;
  retryCloudSync: () => Promise<boolean>;
  resolveConflict: (project: SiteProject, choice: ConflictResolutionChoice, reloadProject: (p: SiteProject) => void) => Promise<void>;
  markProjectSynced: (project: SiteProject, revision: number) => Promise<void>;
}

const DEFAULT_STATUS: CloudSyncStatusSnapshot = {
  storageMode: 'LOCAL_ONLY',
  cloudRevision: 0,
  lastSyncedAt: null,
  pendingCount: 0,
  lastError: null,
  conflict: null,
  isOnlineHint: true,
};

const CloudSyncContext = createContext<CloudSyncContextValue | null>(null);

export function CloudSyncProvider({ children }: { children: React.ReactNode }) {
  const auth = useOptionalAuth();
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatusSnapshot>(DEFAULT_STATUS);
  const authRef = useRef(auth);
  authRef.current = auth;

  const coordinatorRef = useRef<CloudSyncCoordinator | null>(null);
  if (!coordinatorRef.current) {
    coordinatorRef.current = new CloudSyncCoordinator({
      debounceMs: 1200,
      getAuthContext: () => ({
        uid: authRef.current?.user?.uid ?? null,
        workspaceId: authRef.current?.workspace?.id ?? null,
        cloudConfigured: Boolean(authRef.current?.envStatus.cloudConfigured),
        getIdToken: async (force) => (authRef.current ? authRef.current.getIdToken(force) : null),
      }),
      onStatusChange: (snap) => setCloudStatus(snap),
    });
  }

  useEffect(() => {
    const onOnline = () => {
      void coordinatorRef.current?.flushQueue();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('online', onOnline);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline);
      }
      coordinatorRef.current?.dispose();
    };
  }, []);

  const bindLoadedProject = useCallback(async (project: SiteProject) => {
    const meta = await storage.getProjectMeta(project.id).catch(() => null);
    coordinatorRef.current?.bindProject(project, meta);
  }, []);

  const notifyLocalSaved = useCallback(async (project: SiteProject) => {
    await coordinatorRef.current?.enqueueSave(project);
  }, []);

  const retryCloudSync = useCallback(async () => {
    return (await coordinatorRef.current?.flushQueue()) ?? false;
  }, []);

  const markProjectSynced = useCallback(async (project: SiteProject, revision: number) => {
    const meta = await storage.getProjectMeta(project.id).catch(() => null);
    if (meta) {
      await storage.saveProjectMeta({
        ...meta,
        storageMode: 'CLOUD_SYNCED',
        cloudRevision: revision,
        lastSyncedAt: Date.now(),
        syncError: null,
        conflictDetected: false,
      });
    }
    const freshMeta = await storage.getProjectMeta(project.id).catch(() => null);
    coordinatorRef.current?.bindProject(project, freshMeta);
  }, []);

  const resolveConflict = useCallback(
    async (project: SiteProject, choice: ConflictResolutionChoice, reloadProject: (p: SiteProject) => void) => {
      const conflict = coordinatorRef.current?.getStatus().conflict;
      if (!conflict) return;

      if (choice === 'keep_local_copy') {
        await duplicateProjectSafely(project.id, {
          newName: `${project.name} (Local Conflict Copy)`,
        });
        if (conflict.serverProjectJson) {
          const remoteDoc = JSON.parse(conflict.serverProjectJson) as SiteProject;
          const prevMeta = await storage.getProjectMeta(project.id);
          await storage.saveSiteWithMeta(remoteDoc, {
            ...buildProjectMetadata(remoteDoc, prevMeta || undefined),
            storageMode: 'CLOUD_SYNCED',
            cloudRevision: conflict.serverRevision,
            lastSyncedAt: Date.now(),
            conflictDetected: false,
            syncError: null,
          });
          reloadProject(remoteDoc);
        }
        const ops = await storage.listCloudSyncOps();
        for (const o of ops) {
          if (o.projectId === project.id) await storage.deleteCloudSyncOp(o.operationId);
        }
        const meta = await storage.getProjectMeta(project.id);
        coordinatorRef.current?.bindProject(project, meta);
        return;
      }

      if (choice === 'load_cloud_version' && conflict.serverProjectJson) {
        await createProjectVersionSnapshot(project, {
          label: `Pre-conflict backup (r${conflict.localRevision})`,
          snapshotType: 'auto_pre_restore',
        });
        const remoteDoc = JSON.parse(conflict.serverProjectJson) as SiteProject;
        const prevMeta = await storage.getProjectMeta(project.id);
        await storage.saveSiteWithMeta(remoteDoc, {
          ...buildProjectMetadata(remoteDoc, prevMeta || undefined),
          storageMode: 'CLOUD_SYNCED',
          cloudRevision: conflict.serverRevision,
          lastSyncedAt: Date.now(),
          conflictDetected: false,
          syncError: null,
        });
        const ops = await storage.listCloudSyncOps();
        for (const o of ops) {
          if (o.projectId === project.id) await storage.deleteCloudSyncOp(o.operationId);
        }
        reloadProject(remoteDoc);
        const freshMeta = await storage.getProjectMeta(remoteDoc.id);
        coordinatorRef.current?.bindProject(remoteDoc, freshMeta);
        return;
      }

      if (choice === 'overwrite_cloud') {
        await coordinatorRef.current?.flushQueue({ forceOverwrite: true });
        return;
      }

      // stay_local
      const prevMeta = await storage.getProjectMeta(project.id);
      if (prevMeta) {
        await storage.saveProjectMeta({
          ...prevMeta,
          storageMode: 'LOCAL_ONLY',
          conflictDetected: false,
          syncError: null,
        });
      }
      const ops = await storage.listCloudSyncOps();
      for (const o of ops) {
        if (o.projectId === project.id) await storage.deleteCloudSyncOp(o.operationId);
      }
      const updatedMeta = await storage.getProjectMeta(project.id);
      coordinatorRef.current?.bindProject(project, updatedMeta);
    },
    []
  );

  const value = useMemo<CloudSyncContextValue>(
    () => ({
      cloudStatus,
      bindLoadedProject,
      notifyLocalSaved,
      retryCloudSync,
      resolveConflict,
      markProjectSynced,
    }),
    [cloudStatus, bindLoadedProject, notifyLocalSaved, retryCloudSync, resolveConflict, markProjectSynced]
  );

  return <CloudSyncContext.Provider value={value}>{children}</CloudSyncContext.Provider>;
}

export function useOptionalCloudSync(): CloudSyncContextValue | null {
  return useContext(CloudSyncContext);
}
