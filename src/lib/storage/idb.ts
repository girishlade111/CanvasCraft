import type {
  AnalyticsEvent,
  AssetBlobRecord,
  AssetFolder,
  BookingRecord,
  CommentItem,
  CustomSiteTemplate,
  FormSubmission,
  MediaAsset,
  NewsletterSubscriber,
  OrderItem,
  PluginDefinition,
  ProjectFolder,
  ProjectMetadataRecord,
  RecoveryRecord,
  SiteMember,
  SiteProject,
  SiteVersion,
  WorkflowLog,
} from '@/lib/editor-types';
import type { PendingSyncOperation } from '@/lib/cloud-types';

export const DB_NAME = 'canvascraft_db_v2';
export const DB_VERSION = 3;

export const STORES = {
  sites: 'sites',
  versions: 'versions',
  media: 'media',
  submissions: 'submissions',
  orders: 'orders',
  bookings: 'bookings',
  comments: 'comments',
  subscribers: 'subscribers',
  analytics: 'analytics',
  members: 'members',
  workflowLogs: 'workflowLogs',
  plugins: 'plugins',
  // Phase 06 management stores (added non-destructively in DB_VERSION 2)
  projectMeta: 'projectMeta',
  projectFolders: 'projectFolders',
  assetFolders: 'assetFolders',
  assetBlobs: 'assetBlobs',
  customTemplates: 'customTemplates',
  recoveryRecords: 'recoveryRecords',
  // Phase 08 v3 store (non-destructive addition)
  cloudSyncQueue: 'cloudSyncQueue',
} as const;

export type StoreName = (typeof STORES)[keyof typeof STORES];

const ACTIVE_SITE_KEY = 'canvascraft:activeSiteId';
const LEGACY_STORAGE_KEY = 'canvascraft:project:v1';

export type StorageErrorCode =
  | 'QUOTA_EXCEEDED'
  | 'SERIALIZATION_ERROR'
  | 'TRANSACTION_ERROR'
  | 'BLOCKED'
  | 'UNAVAILABLE'
  | 'UNKNOWN';

export interface StorageWriteResult {
  ok: boolean;
  backend: 'indexeddb' | 'localstorage' | 'none';
  errorCode?: StorageErrorCode;
  error?: string;
}

const SITE_SCOPED_STORES: StoreName[] = [
  STORES.versions,
  STORES.submissions,
  STORES.orders,
  STORES.bookings,
  STORES.comments,
  STORES.subscribers,
  STORES.analytics,
  STORES.members,
  STORES.workflowLogs,
  STORES.recoveryRecords,
  STORES.cloudSyncQueue,
];

let dbPromise: Promise<IDBDatabase> | null = null;
let activeDbName = DB_NAME;

export function resetStorageCacheForTests(dbNameOverride?: string): void {
  dbPromise = null;
  activeDbName = dbNameOverride || DB_NAME;
}

function classifyError(error: unknown): { code: StorageErrorCode; message: string } {
  if (typeof DOMException !== 'undefined' && error instanceof DOMException) {
    if (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED' || error.code === 22) {
      return {
        code: 'QUOTA_EXCEEDED',
        message: 'Storage is full. Delete media or old versions to free space.',
      };
    }
    if (error.name === 'DataCloneError') {
      return {
        code: 'SERIALIZATION_ERROR',
        message: 'Record contains non-serializable data.',
      };
    }
    return {
      code: 'TRANSACTION_ERROR',
      message: `${error.name}: ${error.message}`,
    };
  }
  if (error instanceof TypeError) {
    return { code: 'SERIALIZATION_ERROR', message: error.message };
  }
  if (error instanceof Error) {
    const lower = error.message.toLowerCase();
    if (lower.includes('blocked')) {
      return { code: 'BLOCKED', message: error.message };
    }
    if (lower.includes('quota')) {
      return {
        code: 'QUOTA_EXCEEDED',
        message: 'Storage is full. Delete media or old versions to free space.',
      };
    }
    if (lower.includes('circular') || lower.includes('serialize') || lower.includes('clone')) {
      return { code: 'SERIALIZATION_ERROR', message: error.message };
    }
    if (lower.includes('unavailable')) {
      return { code: 'UNAVAILABLE', message: error.message };
    }
    return { code: 'UNKNOWN', message: error.message };
  }
  return { code: 'UNKNOWN', message: 'Unknown storage error.' };
}

export function applySchemaUpgrade(db: IDBDatabase, tx?: IDBTransaction | null): void {
  const ensureStore = (name: StoreName, indexes: Array<{ name: string; keyPath: string; unique?: boolean }>) => {
    let store: IDBObjectStore | null = null;
    if (!db.objectStoreNames.contains(name)) {
      store = db.createObjectStore(name, { keyPath: 'id' });
    } else if (tx) {
      try {
        store = tx.objectStore(name);
      } catch {
        store = null;
      }
    }
    if (store) {
      for (const idx of indexes) {
        if (!store.indexNames.contains(idx.name)) {
          store.createIndex(idx.name, idx.keyPath, { unique: Boolean(idx.unique) });
        }
      }
    }
  };

  // Existing v1 stores (preserved non-destructively)
  ensureStore(STORES.sites, []);
  ensureStore(STORES.versions, [{ name: 'siteId', keyPath: 'siteId' }]);
  ensureStore(STORES.media, []);
  ensureStore(STORES.submissions, [{ name: 'siteId', keyPath: 'siteId' }]);
  ensureStore(STORES.orders, [{ name: 'siteId', keyPath: 'siteId' }]);
  ensureStore(STORES.bookings, [{ name: 'siteId', keyPath: 'siteId' }]);
  ensureStore(STORES.comments, [{ name: 'siteId', keyPath: 'siteId' }]);
  ensureStore(STORES.subscribers, [{ name: 'siteId', keyPath: 'siteId' }]);
  ensureStore(STORES.analytics, [{ name: 'siteId', keyPath: 'siteId' }]);
  ensureStore(STORES.members, [{ name: 'siteId', keyPath: 'siteId' }]);
  ensureStore(STORES.workflowLogs, [{ name: 'siteId', keyPath: 'siteId' }]);
  ensureStore(STORES.plugins, []);

  // Phase 06 v2 stores
  ensureStore(STORES.projectMeta, [
    { name: 'folderId', keyPath: 'folderId' },
    { name: 'status', keyPath: 'status' },
    { name: 'updatedAt', keyPath: 'updatedAt' },
    { name: 'lastOpenedAt', keyPath: 'lastOpenedAt' },
  ]);
  ensureStore(STORES.projectFolders, [{ name: 'parentId', keyPath: 'parentId' }]);
  ensureStore(STORES.assetFolders, [{ name: 'parentId', keyPath: 'parentId' }]);
  ensureStore(STORES.assetBlobs, [{ name: 'checksum', keyPath: 'checksum' }]);
  ensureStore(STORES.customTemplates, [
    { name: 'category', keyPath: 'category' },
    { name: 'updatedAt', keyPath: 'updatedAt' },
  ]);
  ensureStore(STORES.recoveryRecords, [
    { name: 'siteId', keyPath: 'siteId' },
    { name: 'createdAt', keyPath: 'createdAt' },
  ]);

  // Phase 08 v3 offline sync queue store
  ensureStore(STORES.cloudSyncQueue, [
    { name: 'siteId', keyPath: 'siteId' },
    { name: 'accountId', keyPath: 'accountId' },
    { name: 'projectId', keyPath: 'projectId' },
    { name: 'status', keyPath: 'status' },
  ]);
}

function openDb(): Promise<IDBDatabase> {
  if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      req = window.indexedDB.open(activeDbName, DB_VERSION);
    } catch (error) {
      dbPromise = null;
      reject(error);
      return;
    }
    req.onupgradeneeded = () => {
      applySchemaUpgrade(req.result, req.transaction);
    };
    req.onblocked = () => {
      dbPromise = null;
      reject(new Error('IndexedDB upgrade blocked by another open tab. Close other CanvasCraft tabs and retry.'));
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open IndexedDB'));
    };
  });

  return dbPromise;
}

async function idbGetAll<T>(storeName: StoreName): Promise<T[]> {
  try {
    const db = await openDb();
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => reject(req.error || new Error('IndexedDB read failed'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    });
  } catch {
    return lsGetAll<T>(storeName);
  }
}

async function idbGetBySite<T extends { siteId: string }>(storeName: StoreName, siteId: string): Promise<T[]> {
  try {
    const db = await openDb();
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      if (store.indexNames.contains('siteId')) {
        const req = store.index('siteId').getAll(siteId);
        req.onsuccess = () => resolve((req.result as T[]) || []);
        req.onerror = () => reject(req.error || new Error('IndexedDB index read failed'));
      } else {
        const req = store.getAll();
        req.onsuccess = () => resolve(((req.result as T[]) || []).filter((item) => item.siteId === siteId));
        req.onerror = () => reject(req.error || new Error('IndexedDB read failed'));
      }
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    });
  } catch {
    return lsGetAll<T>(storeName).filter((item) => item.siteId === siteId);
  }
}

async function idbGet<T>(storeName: StoreName, id: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(id);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error || new Error('IndexedDB get failed'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    });
  } catch {
    const all = lsGetAll<T & { id: string }>(storeName);
    return all.find((x) => x.id === id) ?? null;
  }
}

function lsGetAll<T>(storeName: string): T[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(`cc_idb_fallback:${storeName}`);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function lsSetAll<T>(storeName: string, data: T[]): StorageWriteResult {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ok: false, backend: 'none', errorCode: 'UNAVAILABLE', error: 'Browser storage is unavailable.' };
  }
  let serialized: string;
  try {
    serialized = JSON.stringify(data);
  } catch (error) {
    const classified = classifyError(error);
    return { ok: false, backend: 'none', errorCode: 'SERIALIZATION_ERROR', error: classified.message };
  }
  try {
    window.localStorage.setItem(`cc_idb_fallback:${storeName}`, serialized);
    return { ok: true, backend: 'localstorage' };
  } catch (error) {
    const classified = classifyError(error);
    return { ok: false, backend: 'none', errorCode: classified.code, error: classified.message };
  }
}

function validateSerializable(record: unknown): StorageWriteResult | null {
  try {
    if (typeof structuredClone === 'function') {
      structuredClone(record);
    } else {
      JSON.stringify(record);
    }
    return null;
  } catch (error) {
    const classified = classifyError(error);
    return {
      ok: false,
      backend: 'none',
      errorCode: 'SERIALIZATION_ERROR',
      error: classified.message,
    };
  }
}

async function idbPut<T extends { id: string }>(
  storeName: StoreName,
  record: T,
  opts?: { allowLocalStorageFallback?: boolean }
): Promise<StorageWriteResult> {
  const serErr = validateSerializable(record);
  if (serErr) return serErr;

  let idbFailure: { code: StorageErrorCode; message: string } | null = null;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).put(record);
      req.onerror = () => reject(req.error || new Error('IndexedDB put failed'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    });
    return { ok: true, backend: 'indexeddb' };
  } catch (error) {
    idbFailure = classifyError(error);
    if (idbFailure.code === 'SERIALIZATION_ERROR' || idbFailure.code === 'BLOCKED') {
      return {
        ok: false,
        backend: 'none',
        errorCode: idbFailure.code,
        error: idbFailure.message,
      };
    }
  }

  if (opts?.allowLocalStorageFallback === false) {
    return {
      ok: false,
      backend: 'none',
      errorCode: idbFailure?.code ?? 'UNAVAILABLE',
      error: idbFailure?.message ?? 'IndexedDB binary storage is unavailable in this environment.',
    };
  }

  // IndexedDB unavailable or write failed: attempt localStorage fallback for JSON metadata/records.
  const all = lsGetAll<T>(storeName);
  const next = [...all.filter((item) => item.id !== record.id), record];
  const fallbackResult = lsSetAll(storeName, next);
  if (fallbackResult.ok) {
    return fallbackResult;
  }

  if (idbFailure && fallbackResult.errorCode === 'UNAVAILABLE') {
    return {
      ok: false,
      backend: 'none',
      errorCode: idbFailure.code,
      error: idbFailure.message,
    };
  }
  return fallbackResult;
}

async function idbDelete(
  storeName: StoreName,
  id: string,
  opts?: { allowLocalStorageFallback?: boolean }
): Promise<StorageWriteResult> {
  let idbFailure: { code: StorageErrorCode; message: string } | null = null;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).delete(id);
      req.onerror = () => reject(req.error || new Error('IndexedDB delete failed'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    });
    return { ok: true, backend: 'indexeddb' };
  } catch (error) {
    idbFailure = classifyError(error);
  }

  if (opts?.allowLocalStorageFallback === false) {
    return {
      ok: false,
      backend: 'none',
      errorCode: idbFailure?.code ?? 'UNAVAILABLE',
      error: idbFailure?.message ?? 'IndexedDB is unavailable.',
    };
  }

  const all = lsGetAll<{ id: string }>(storeName);
  const fallbackResult = lsSetAll(
    storeName,
    all.filter((item) => item.id !== id)
  );
  if (fallbackResult.ok) return fallbackResult;
  if (idbFailure && fallbackResult.errorCode === 'UNAVAILABLE') {
    return {
      ok: false,
      backend: 'none',
      errorCode: idbFailure.code,
      error: idbFailure.message,
    };
  }
  return fallbackResult;
}

function deleteBySiteInStore(store: IDBObjectStore, siteId: string): Promise<number> {
  return new Promise((resolve, reject) => {
    let deleted = 0;
    if (store.indexNames.contains('siteId')) {
      const req = store.index('siteId').openKeyCursor(IDBKeyRange.only(siteId));
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          deleted += 1;
          store.delete(cursor.primaryKey);
          cursor.continue();
        } else {
          resolve(deleted);
        }
      };
      req.onerror = () => reject(req.error || new Error('Cursor delete failed'));
    } else {
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const val = cursor.value as { siteId?: string } | undefined;
          if (val?.siteId === siteId) {
            deleted += 1;
            cursor.delete();
          }
          cursor.continue();
        } else {
          resolve(deleted);
        }
      };
      req.onerror = () => reject(req.error || new Error('Cursor scan failed'));
    }
  });
}

export interface PermanentDeleteOutcome extends StorageWriteResult {
  deletedCounts: Record<string, number>;
}

export interface BrowserStorageQuotaEstimate {
  supported: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
  persisted: boolean | null;
}

export const storage = {
  getActiveSiteId(): string | null {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    try {
      return window.localStorage.getItem(ACTIVE_SITE_KEY);
    } catch {
      return null;
    }
  },
  setActiveSiteId(id: string): boolean {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    try {
      window.localStorage.setItem(ACTIVE_SITE_KEY, id);
      return true;
    } catch {
      return false;
    }
  },
  readLegacyProject(): unknown | null {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    try {
      const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  async estimateQuota(): Promise<BrowserStorageQuotaEstimate> {
    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
      return { supported: false, usageBytes: null, quotaBytes: null, persisted: null };
    }
    try {
      const est = await navigator.storage.estimate();
      const persisted = navigator.storage.persisted ? await navigator.storage.persisted().catch(() => null) : null;
      return {
        supported: true,
        usageBytes: typeof est.usage === 'number' ? est.usage : null,
        quotaBytes: typeof est.quota === 'number' ? est.quota : null,
        persisted,
      };
    } catch {
      return { supported: false, usageBytes: null, quotaBytes: null, persisted: null };
    }
  },

  async requestPersistence(): Promise<{ supported: boolean; granted: boolean }> {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
      return { supported: false, granted: false };
    }
    try {
      const granted = await navigator.storage.persist();
      return { supported: true, granted: Boolean(granted) };
    } catch {
      return { supported: false, granted: false };
    }
  },

  listSites: () => idbGetAll<SiteProject>(STORES.sites),
  getSite: (id: string) => idbGet<SiteProject>(STORES.sites, id),
  saveSite: (site: SiteProject) => idbPut<SiteProject>(STORES.sites, site),
  deleteSite: (id: string) => idbDelete(STORES.sites, id),

  listProjectMeta: () => idbGetAll<ProjectMetadataRecord>(STORES.projectMeta),
  getProjectMeta: (id: string) => idbGet<ProjectMetadataRecord>(STORES.projectMeta, id),
  saveProjectMeta: (meta: ProjectMetadataRecord) => idbPut<ProjectMetadataRecord>(STORES.projectMeta, meta),
  deleteProjectMeta: (id: string) => idbDelete(STORES.projectMeta, id),

  listProjectFolders: () => idbGetAll<ProjectFolder>(STORES.projectFolders),
  saveProjectFolder: (folder: ProjectFolder) => idbPut<ProjectFolder>(STORES.projectFolders, folder),
  deleteProjectFolder: (id: string) => idbDelete(STORES.projectFolders, id),

  listAssetFolders: () => idbGetAll<AssetFolder>(STORES.assetFolders),
  saveAssetFolder: (folder: AssetFolder) => idbPut<AssetFolder>(STORES.assetFolders, folder),
  deleteAssetFolder: (id: string) => idbDelete(STORES.assetFolders, id),

  /**
   * Saves both the site document and its dashboard metadata in one atomic IndexedDB transaction.
   */
  async saveSiteWithMeta(site: SiteProject, meta: ProjectMetadataRecord): Promise<StorageWriteResult> {
    const serSite = validateSerializable(site);
    if (serSite) return serSite;
    const serMeta = validateSerializable(meta);
    if (serMeta) return serMeta;

    let idbFailure: { code: StorageErrorCode; message: string } | null = null;
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORES.sites, STORES.projectMeta], 'readwrite');
        tx.objectStore(STORES.sites).put(site);
        tx.objectStore(STORES.projectMeta).put(meta);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Atomic site save failed'));
        tx.onabort = () => reject(tx.error || new Error('Atomic site save aborted'));
      });
      return { ok: true, backend: 'indexeddb' };
    } catch (error) {
      idbFailure = classifyError(error);
      if (idbFailure.code === 'SERIALIZATION_ERROR' || idbFailure.code === 'BLOCKED') {
        return { ok: false, backend: 'none', errorCode: idbFailure.code, error: idbFailure.message };
      }
    }

    const r1 = lsSetAll(STORES.sites, [...lsGetAll<SiteProject>(STORES.sites).filter((s) => s.id !== site.id), site]);
    if (!r1.ok) {
      return idbFailure && r1.errorCode === 'UNAVAILABLE'
        ? { ok: false, backend: 'none', errorCode: idbFailure.code, error: idbFailure.message }
        : r1;
    }
    const r2 = lsSetAll(
      STORES.projectMeta,
      [...lsGetAll<ProjectMetadataRecord>(STORES.projectMeta).filter((m) => m.id !== meta.id), meta]
    );
    return r2;
  },

  /**
   * Atomically permanently deletes a site and all site-scoped records across stores.
   * Never deletes shared media assets (`media`, `assetBlobs`) which are handled via explicit usage checks.
   */
  async deleteSiteAtomically(siteId: string): Promise<PermanentDeleteOutcome> {
    const deletedCounts: Record<string, number> = {};
    const targetStores: StoreName[] = [STORES.sites, STORES.projectMeta, ...SITE_SCOPED_STORES];
    let idbFailure: { code: StorageErrorCode; message: string } | null = null;

    try {
      const db = await openDb();
      const presentStores = targetStores.filter((s) => db.objectStoreNames.contains(s));
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(presentStores, 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Permanent delete transaction failed'));
        tx.onabort = () => reject(tx.error || new Error('Permanent delete transaction aborted'));

        const tasks: Promise<void>[] = [];
        for (const sName of presentStores) {
          const store = tx.objectStore(sName);
          if (sName === STORES.sites || sName === STORES.projectMeta) {
            tasks.push(
              new Promise<void>((res, rej) => {
                const getReq = store.getKey(siteId);
                getReq.onsuccess = () => {
                  const exists = getReq.result !== undefined;
                  deletedCounts[sName] = exists ? 1 : 0;
                  const delReq = store.delete(siteId);
                  delReq.onsuccess = () => res();
                  delReq.onerror = () => rej(delReq.error || new Error(`Delete failed on ${sName}`));
                };
                getReq.onerror = () => rej(getReq.error || new Error(`Lookup failed on ${sName}`));
              })
            );
          } else {
            tasks.push(
              deleteBySiteInStore(store, siteId).then((cnt) => {
                deletedCounts[sName] = cnt;
              })
            );
          }
        }
        Promise.all(tasks).catch((err) => {
          try {
            tx.abort();
          } catch {
            /* ignore abort error */
          }
          reject(err);
        });
      });
      return { ok: true, backend: 'indexeddb', deletedCounts };
    } catch (error) {
      idbFailure = classifyError(error);
      if (idbFailure.code === 'BLOCKED') {
        return { ok: false, backend: 'none', errorCode: idbFailure.code, error: idbFailure.message, deletedCounts };
      }
    }

    // localStorage fallback cleanup when IDB unavailable
    if (typeof window === 'undefined' || !window.localStorage) {
      return {
        ok: false,
        backend: 'none',
        errorCode: idbFailure?.code ?? 'UNAVAILABLE',
        error: idbFailure?.message ?? 'Browser storage is unavailable.',
        deletedCounts,
      };
    }

    for (const sName of targetStores) {
      const items = lsGetAll<{ id: string; siteId?: string }>(sName);
      const filtered = items.filter((item) =>
        sName === STORES.sites || sName === STORES.projectMeta ? item.id !== siteId : item.siteId !== siteId
      );
      deletedCounts[sName] = items.length - filtered.length;
      const wr = lsSetAll(sName, filtered);
      if (!wr.ok) {
        return { ...wr, deletedCounts };
      }
    }
    return { ok: true, backend: 'localstorage', deletedCounts };
  },

  listVersions: (siteId: string) => idbGetBySite<SiteVersion>(STORES.versions, siteId),
  listAllVersions: () => idbGetAll<SiteVersion>(STORES.versions),
  saveVersion: (version: SiteVersion) => idbPut<SiteVersion>(STORES.versions, version),
  deleteVersion: (id: string) => idbDelete(STORES.versions, id),

  listMedia: () => idbGetAll<MediaAsset>(STORES.media),
  getMedia: (id: string) => idbGet<MediaAsset>(STORES.media, id),
  saveMedia: (asset: MediaAsset) => idbPut<MediaAsset>(STORES.media, asset),
  deleteMedia: (id: string) => idbDelete(STORES.media, id),

  listAssetBlobs: () => idbGetAll<AssetBlobRecord>(STORES.assetBlobs),
  getAssetBlob: (id: string) => idbGet<AssetBlobRecord>(STORES.assetBlobs, id),
  saveAssetBlob: (record: AssetBlobRecord) =>
    idbPut<AssetBlobRecord>(STORES.assetBlobs, record, { allowLocalStorageFallback: false }),
  deleteAssetBlob: (id: string) =>
    idbDelete(STORES.assetBlobs, id, { allowLocalStorageFallback: false }),

  listCustomTemplates: () => idbGetAll<CustomSiteTemplate>(STORES.customTemplates),
  getCustomTemplate: (id: string) => idbGet<CustomSiteTemplate>(STORES.customTemplates, id),
  saveCustomTemplate: (tpl: CustomSiteTemplate) => idbPut<CustomSiteTemplate>(STORES.customTemplates, tpl),
  deleteCustomTemplate: (id: string) => idbDelete(STORES.customTemplates, id),

  listRecoveryRecords: () => idbGetAll<RecoveryRecord>(STORES.recoveryRecords),
  saveRecoveryRecord: (rec: RecoveryRecord) => idbPut<RecoveryRecord>(STORES.recoveryRecords, rec),
  deleteRecoveryRecord: (id: string) => idbDelete(STORES.recoveryRecords, id),

  listSubmissions: (siteId: string) => idbGetBySite<FormSubmission>(STORES.submissions, siteId),
  listAllSubmissions: () => idbGetAll<FormSubmission>(STORES.submissions),
  saveSubmission: (item: FormSubmission) => idbPut<FormSubmission>(STORES.submissions, item),
  deleteSubmission: (id: string) => idbDelete(STORES.submissions, id),

  listOrders: (siteId: string) => idbGetBySite<OrderItem>(STORES.orders, siteId),
  listAllOrders: () => idbGetAll<OrderItem>(STORES.orders),
  saveOrder: (order: OrderItem) => idbPut<OrderItem>(STORES.orders, order),

  listBookings: (siteId: string) => idbGetBySite<BookingRecord>(STORES.bookings, siteId),
  listAllBookings: () => idbGetAll<BookingRecord>(STORES.bookings),
  saveBooking: (booking: BookingRecord) => idbPut<BookingRecord>(STORES.bookings, booking),

  listComments: (siteId: string) => idbGetBySite<CommentItem>(STORES.comments, siteId),
  listAllComments: () => idbGetAll<CommentItem>(STORES.comments),
  saveComment: (comment: CommentItem) => idbPut<CommentItem>(STORES.comments, comment),
  deleteComment: (id: string) => idbDelete(STORES.comments, id),

  listSubscribers: (siteId: string) => idbGetBySite<NewsletterSubscriber>(STORES.subscribers, siteId),
  listAllSubscribers: () => idbGetAll<NewsletterSubscriber>(STORES.subscribers),
  saveSubscriber: (sub: NewsletterSubscriber) => idbPut<NewsletterSubscriber>(STORES.subscribers, sub),
  deleteSubscriber: (id: string) => idbDelete(STORES.subscribers, id),

  listAnalytics: (siteId: string) => idbGetBySite<AnalyticsEvent>(STORES.analytics, siteId),
  listAllAnalytics: () => idbGetAll<AnalyticsEvent>(STORES.analytics),
  saveAnalytics: (event: AnalyticsEvent) => idbPut<AnalyticsEvent>(STORES.analytics, event),

  listMembers: (siteId: string) => idbGetBySite<SiteMember>(STORES.members, siteId),
  listAllMembers: () => idbGetAll<SiteMember>(STORES.members),
  saveMember: (member: SiteMember) => idbPut<SiteMember>(STORES.members, member),

  listWorkflowLogs: (siteId: string) => idbGetBySite<WorkflowLog>(STORES.workflowLogs, siteId),
  listAllWorkflowLogs: () => idbGetAll<WorkflowLog>(STORES.workflowLogs),
  saveWorkflowLog: (log: WorkflowLog) => idbPut<WorkflowLog>(STORES.workflowLogs, log),

  listPlugins: () => idbGetAll<PluginDefinition>(STORES.plugins),
  savePlugin: (plugin: PluginDefinition) => idbPut<PluginDefinition>(STORES.plugins, plugin),
  deletePlugin: (id: string) => idbDelete(STORES.plugins, id),

  listCloudSyncOps: () => idbGetAll<PendingSyncOperation>(STORES.cloudSyncQueue),
  saveCloudSyncOp: (op: PendingSyncOperation) =>
    idbPut<PendingSyncOperation>(STORES.cloudSyncQueue, {
      ...op,
      id: op.operationId,
      siteId: op.projectId,
    }),
  deleteCloudSyncOp: (operationId: string) => idbDelete(STORES.cloudSyncQueue, operationId),
};
