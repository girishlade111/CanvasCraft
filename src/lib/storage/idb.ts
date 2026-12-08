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

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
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
      reject(req.error);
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
      req.onerror = () => reject(req.error);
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
        req.onerror = () => reject(req.error);
      } else {
        const req = store.getAll();
        req.onsuccess = () => resolve(((req.result as T[]) || []).filter((item) => item.siteId === siteId));
        req.onerror = () => reject(req.error);
      }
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
      req.onerror = () => reject(req.error);
    });
  } catch {
    const all = lsGetAll<T & { id: string }>(storeName);
    return all.find((x) => x.id === id) ?? null;
  }
}

async function idbPut<T extends { id: string }>(storeName: StoreName, record: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const all = lsGetAll<T>(storeName);
    const next = [...all.filter((item) => item.id !== record.id), record];
    lsSetAll(storeName, next);
  }
}

async function idbDelete(storeName: StoreName, id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const all = lsGetAll<{ id: string }>(storeName);
    lsSetAll(storeName, all.filter((item) => item.id !== id));
  }
}

function lsGetAll<T>(storeName: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`cc_idb_fallback:${storeName}`);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function lsSetAll<T>(storeName: string, data: T[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`cc_idb_fallback:${storeName}`, JSON.stringify(data));
  } catch {
    // Storage quota exceeded
  }
}

export const storage = {
  getActiveSiteId(): string | null {
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage.getItem(ACTIVE_SITE_KEY);
    } catch {
      return null;
    }
  },
  setActiveSiteId(id: string): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(ACTIVE_SITE_KEY, id);
    } catch {
      // Ignore
    }
  },
  readLegacyProject(): unknown | null {
    if (typeof window === 'undefined') return null;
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
