import type {
  AnalyticsEvent,
  BookingRecord,
  CommentItem,
  FormSubmission,
  MediaAsset,
  NewsletterSubscriber,
  OrderItem,
  PluginDefinition,
  SiteMember,
  SiteProject,
  SiteVersion,
  WorkflowLog,
} from '@/lib/editor-types';

const DB_NAME = 'canvascraft_db_v2';
const DB_VERSION = 1;

const STORES = {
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
} as const;

type StoreName = (typeof STORES)[keyof typeof STORES];

const ACTIVE_SITE_KEY = 'canvascraft:activeSiteId';
const LEGACY_STORAGE_KEY = 'canvascraft:project:v1';

export type StorageErrorCode =
  | 'QUOTA_EXCEEDED'
  | 'SERIALIZATION_ERROR'
  | 'TRANSACTION_ERROR'
  | 'UNAVAILABLE'
  | 'UNKNOWN';

export interface StorageWriteResult {
  ok: boolean;
  backend: 'indexeddb' | 'localstorage' | 'none';
  errorCode?: StorageErrorCode;
  error?: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

export function resetStorageCacheForTests(): void {
  dbPromise = null;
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

function openDb(): Promise<IDBDatabase> {
  if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      req = window.indexedDB.open(DB_NAME, DB_VERSION);
    } catch (error) {
      dbPromise = null;
      reject(error);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      (Object.values(STORES) as StoreName[]).forEach((storeName) => {
        if (!db.objectStoreNames.contains(storeName)) {
          const store = db.createObjectStore(storeName, { keyPath: 'id' });
          if (storeName !== 'sites' && storeName !== 'media' && storeName !== 'plugins') {
            store.createIndex('siteId', 'siteId', { unique: false });
          }
        }
      });
    };
    req.onsuccess = () => resolve(req.result);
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

async function idbPut<T extends { id: string }>(storeName: StoreName, record: T): Promise<StorageWriteResult> {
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
    if (idbFailure.code === 'SERIALIZATION_ERROR') {
      return {
        ok: false,
        backend: 'none',
        errorCode: idbFailure.code,
        error: idbFailure.message,
      };
    }
  }

  // IndexedDB unavailable or write failed: attempt localStorage fallback.
  const all = lsGetAll<T>(storeName);
  const next = [...all.filter((item) => item.id !== record.id), record];
  const fallbackResult = lsSetAll(storeName, next);
  if (fallbackResult.ok) {
    return fallbackResult;
  }

  // Prefer the specific quota/transaction error from IDB if fallback also failed due to unavailability.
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

async function idbDelete(storeName: StoreName, id: string): Promise<StorageWriteResult> {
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

  listSites: () => idbGetAll<SiteProject>(STORES.sites),
  getSite: (id: string) => idbGet<SiteProject>(STORES.sites, id),
  saveSite: (site: SiteProject) => idbPut<SiteProject>(STORES.sites, site),
  deleteSite: (id: string) => idbDelete(STORES.sites, id),

  listVersions: (siteId: string) => idbGetBySite<SiteVersion>(STORES.versions, siteId),
  saveVersion: (version: SiteVersion) => idbPut<SiteVersion>(STORES.versions, version),
  deleteVersion: (id: string) => idbDelete(STORES.versions, id),

  listMedia: () => idbGetAll<MediaAsset>(STORES.media),
  saveMedia: (asset: MediaAsset) => idbPut<MediaAsset>(STORES.media, asset),
  deleteMedia: (id: string) => idbDelete(STORES.media, id),

  listSubmissions: (siteId: string) => idbGetBySite<FormSubmission>(STORES.submissions, siteId),
  saveSubmission: (item: FormSubmission) => idbPut<FormSubmission>(STORES.submissions, item),
  deleteSubmission: (id: string) => idbDelete(STORES.submissions, id),

  listOrders: (siteId: string) => idbGetBySite<OrderItem>(STORES.orders, siteId),
  saveOrder: (order: OrderItem) => idbPut<OrderItem>(STORES.orders, order),

  listBookings: (siteId: string) => idbGetBySite<BookingRecord>(STORES.bookings, siteId),
  saveBooking: (booking: BookingRecord) => idbPut<BookingRecord>(STORES.bookings, booking),

  listComments: (siteId: string) => idbGetBySite<CommentItem>(STORES.comments, siteId),
  saveComment: (comment: CommentItem) => idbPut<CommentItem>(STORES.comments, comment),
  deleteComment: (id: string) => idbDelete(STORES.comments, id),

  listSubscribers: (siteId: string) => idbGetBySite<NewsletterSubscriber>(STORES.subscribers, siteId),
  saveSubscriber: (sub: NewsletterSubscriber) => idbPut<NewsletterSubscriber>(STORES.subscribers, sub),
  deleteSubscriber: (id: string) => idbDelete(STORES.subscribers, id),

  listAnalytics: (siteId: string) => idbGetBySite<AnalyticsEvent>(STORES.analytics, siteId),
  saveAnalytics: (event: AnalyticsEvent) => idbPut<AnalyticsEvent>(STORES.analytics, event),

  listMembers: (siteId: string) => idbGetBySite<SiteMember>(STORES.members, siteId),
  saveMember: (member: SiteMember) => idbPut<SiteMember>(STORES.members, member),

  listWorkflowLogs: (siteId: string) => idbGetBySite<WorkflowLog>(STORES.workflowLogs, siteId),
  saveWorkflowLog: (log: WorkflowLog) => idbPut<WorkflowLog>(STORES.workflowLogs, log),

  listPlugins: () => idbGetAll<PluginDefinition>(STORES.plugins),
  savePlugin: (plugin: PluginDefinition) => idbPut<PluginDefinition>(STORES.plugins, plugin),
  deletePlugin: (id: string) => idbDelete(STORES.plugins, id),
};
