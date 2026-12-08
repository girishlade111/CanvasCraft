import { describe, expect, it } from 'vitest';
import { AutosaveCoordinator } from '@/lib/autosave-coordinator';
import { evaluateSyncConflict, parseTabSyncMessage } from '@/lib/tab-sync';
import { starterProject } from '@/lib/editor-data';
import type { SiteProject } from '@/lib/editor-types';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('AutosaveCoordinator', () => {
  it('completes a successful save and updates status to saved', async () => {
    const saved: string[] = [];
    const coord = new AutosaveCoordinator({
      debounceMs: 10,
      persist: async (p) => {
        saved.push(p.name);
        return { ok: true, backend: 'indexeddb' };
      },
    });

    const proj = starterProject('Alpha', 's-1');
    coord.loadProject(proj, true);
    coord.markDirty({ ...proj, name: 'Alpha 2' });
    expect(coord.getStatus().saveState).toBe('unsaved');

    const ok = await coord.flush();
    expect(ok).toBe(true);
    expect(saved).toEqual(['Alpha 2']);
    expect(coord.getStatus().saveState).toBe('saved');
  });

  it('preserves dirty state and supports manual retry after a failed write', async () => {
    let fail = true;
    const coord = new AutosaveCoordinator({
      debounceMs: 1000,
      persist: async () =>
        fail
          ? { ok: false, backend: 'none', errorCode: 'QUOTA_EXCEEDED', error: 'Disk full' }
          : { ok: true, backend: 'indexeddb' },
    });

    const proj = starterProject('Retry Site', 's-2');
    coord.loadProject(proj, true);
    coord.markDirty({ ...proj, name: 'Edited' });

    const firstTry = await coord.flush();
    expect(firstTry).toBe(false);
    expect(coord.getStatus().saveState).toBe('error');
    expect(coord.getStatus().saveError).toBe('Disk full');

    fail = false;
    const retryOk = await coord.retry();
    expect(retryOk).toBe(true);
    expect(coord.getStatus().saveState).toBe('saved');
  });

  it('keeps newer edits dirty when they arrive during an in-flight save and serializes writes', async () => {
    const firstGate = deferred<{ ok: boolean; backend: 'indexeddb' }>();
    const persistedNames: string[] = [];
    let call = 0;

    const coord = new AutosaveCoordinator({
      debounceMs: 1000,
      persist: async (p) => {
        call += 1;
        persistedNames.push(p.name);
        if (call === 1) return firstGate.promise;
        return { ok: true, backend: 'indexeddb' };
      },
    });

    const proj = starterProject('V1', 's-3');
    coord.loadProject(proj, true);
    coord.markDirty({ ...proj, name: 'V2' });

    const flushPromise = coord.flush();
    expect(coord.getStatus().saveState).toBe('saving');

    // Edit arrives while V2 is still writing.
    coord.markDirty({ ...proj, name: 'V3' });
    expect(coord.getStatus().saveState).toBe('unsaved');

    firstGate.resolve({ ok: true, backend: 'indexeddb' });
    await flushPromise;

    expect(persistedNames).toEqual(['V2', 'V3']);
    expect(coord.getStatus().saveState).toBe('saved');
  });

  it('flushes pending edits of the previous project when switching projects', async () => {
    const savedIds: string[] = [];
    const coord = new AutosaveCoordinator({
      debounceMs: 1000,
      persist: async (p) => {
        savedIds.push(`${p.id}:${p.name}`);
        return { ok: true, backend: 'indexeddb' };
      },
    });

    const p1 = starterProject('Site One', 'site-1');
    const p2 = starterProject('Site Two', 'site-2');
    coord.loadProject(p1, true);
    coord.markDirty({ ...p1, name: 'Site One Edited' });

    coord.loadProject(p2, true);
    await new Promise((r) => setTimeout(r, 15));

    expect(savedIds).toContain('site-1:Site One Edited');
    expect(coord.getStatus().saveState).toBe('saved');
  });
});

describe('multi-tab conflict protection', () => {
  it('rejects malformed, self-originated, and cross-project messages', () => {
    expect(parseTabSyncMessage(null, 'site-1', 'tab-a')).toBeNull();
    expect(parseTabSyncMessage({ type: 'presence', clientId: 'tab-a', projectId: 'site-1', name: 'A', role: 'admin', selectedId: null }, 'site-1', 'tab-a')).toBeNull();
    expect(parseTabSyncMessage({ type: 'project_sync', clientId: 'tab-b', projectId: 'other-site', revision: 1, updatedAt: 100, project: {} }, 'site-1', 'tab-a')).toBeNull();
    expect(parseTabSyncMessage({ type: 'project_sync', clientId: 'tab-b', projectId: 'site-1', revision: -1, updatedAt: 100, project: {} }, 'site-1', 'tab-a')).toBeNull();
  });

  it('ignores stale updates and flags genuine conflicts when local edits are dirty', () => {
    const local: SiteProject = { ...starterProject('Local', 'site-1'), updatedAt: 2000 };
    const stale: SiteProject = { ...local, updatedAt: 1500 };
    const newer: SiteProject = { ...local, name: 'Remote Edit', updatedAt: 3000 };

    expect(
      evaluateSyncConflict({
        localProject: local,
        localRevision: 2,
        localDirty: false,
        incomingProject: stale,
        incomingRevision: 1,
      })
    ).toEqual({ action: 'ignore', reason: 'stale' });

    expect(
      evaluateSyncConflict({
        localProject: local,
        localRevision: 2,
        localDirty: false,
        incomingProject: newer,
        incomingRevision: 3,
      }).action
    ).toBe('apply');

    expect(
      evaluateSyncConflict({
        localProject: local,
        localRevision: 2,
        localDirty: true,
        incomingProject: newer,
        incomingRevision: 3,
      }).action
    ).toBe('conflict');
  });
});
