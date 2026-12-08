import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetStorageCacheForTests, storage } from '@/lib/storage/idb';
import { starterProject } from '@/lib/editor-data';

function installMockLocalStorage(opts?: { throwOnSet?: Error }) {
  const store = new Map<string, string>();
  const localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (opts?.throwOnSet) throw opts.throwOnSet;
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
  vi.stubGlobal('window', { localStorage });
  return store;
}

describe('storage error contract', () => {
  afterEach(() => {
    resetStorageCacheForTests();
    vi.unstubAllGlobals();
  });

  it('returns independent StorageWriteResult per operation and isolates concurrent failures', async () => {
    let failFirst = true;
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          if (failFirst) {
            failFirst = false;
            throw new DOMException('Quota exceeded', 'QuotaExceededError');
          }
          store.set(k, v);
        },
      },
    });

    const p1 = starterProject('Fail First', 'site-a');
    const p2 = starterProject('Succeed Second', 'site-b');
    const [r1, r2] = await Promise.all([storage.saveSite(p1), storage.saveSite(p2)]);

    expect(r1.ok).toBe(false);
    expect(r1.errorCode).toBe('QUOTA_EXCEEDED');
    expect(r2.ok).toBe(true);
    expect(r2.backend).toBe('localstorage');
  });

  it('reports IndexedDB transaction errors and falls back cleanly when localStorage works', async () => {
    const store = new Map<string, string>();
    const fakeDb = {
      transaction: () => {
        const tx: any = {
          objectStore: () => ({
            put: () => {
              const req: any = {};
              queueMicrotask(() => {
                tx.error = new DOMException('Abort', 'AbortError');
                tx.onabort?.();
              });
              return req;
            },
          }),
        };
        return tx;
      },
    };
    const indexedDB = {
      open: () => {
        const req: any = { result: fakeDb };
        queueMicrotask(() => req.onsuccess?.());
        return req;
      },
    };
    vi.stubGlobal('window', {
      indexedDB,
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
    });

    const res = await storage.saveSite(starterProject('Fallback Test', 'site-fb'));
    expect(res.ok).toBe(true);
    expect(res.backend).toBe('localstorage');
  });

  it('classifies localStorage quota errors when IndexedDB is unavailable', async () => {
    installMockLocalStorage({ throwOnSet: new DOMException('Quota exceeded', 'QuotaExceededError') });
    const res = await storage.saveSite(starterProject('Quota Site', 'site-q'));
    expect(res.ok).toBe(false);
    expect(res.backend).toBe('none');
    expect(res.errorCode).toBe('QUOTA_EXCEEDED');
  });

  it('reports non-serializable payloads instead of crashing', async () => {
    installMockLocalStorage();
    const bad: any = starterProject('Bad', 'site-bad');
    bad.self = bad;
    const res = await storage.saveSite(bad);
    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe('SERIALIZATION_ERROR');
  });
});
