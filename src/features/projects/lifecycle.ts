import type {
  CustomSiteTemplate,
  ProjectMetadataRecord,
  SiteProject,
} from '@/lib/editor-types';
import { defaultTheme, slugify, starterProject, uid } from '@/lib/editor-data';
import { normalizeProject } from '@/lib/project-schema';
import { storage } from '@/lib/storage/idb';
import { buildProjectMetadata } from './metadata';
import { generateProjectSchematicThumbnail } from './thumbnail';
import { cloneDefaultBreakpoints } from '@/editor/responsive/breakpoints/breakpoint-engine';

export interface LifecycleResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface PermanentDeleteImpact {
  siteId: string;
  name: string;
  pageCount: number;
  versionCount: number;
  submissionCount: number;
  orderCount: number;
  bookingCount: number;
  commentCount: number;
  subscriberCount: number;
  analyticsCount: number;
  memberCount: number;
  workflowLogCount: number;
  estimatedSiteBytes: number;
}

export function broadcastSiteLifecycleEvent(
  siteId: string,
  type: 'project_deleted' | 'project_trashed' | 'project_restored' | 'project_meta_updated',
  extra?: Record<string, unknown>
): void {
  if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return;
  try {
    const ch = new BroadcastChannel(`canvascraft-collab:${siteId}`);
    ch.postMessage({ type, clientId: 'dashboard', projectId: siteId, ...extra });
    ch.close();
  } catch {
    /* ignore broadcast channel close errors */
  }
}

export function createBlankWebsiteProject(name: string, opts?: { category?: string; description?: string }): SiteProject {
  const cleanName = name.trim().slice(0, 120) || 'Untitled Website';
  const id = uid('site');
  const homeId = uid('page');
  return {
    id,
    version: 2,
    name: cleanName,
    description: opts?.description?.trim() || '',
    category: opts?.category || 'Blank',
    subdomain: slugify(cleanName),
    activePageId: homeId,
    homepagePageId: homeId,
    theme: { ...defaultTheme },
    breakpoints: cloneDefaultBreakpoints(),
    globals: { syncHeader: false, syncFooter: false },
    pages: [
      {
        id: homeId,
        name: 'Home',
        slug: 'index',
        title: `${cleanName} | Home`,
        description: opts?.description?.trim() || '',
        isHomepage: true,
        status: 'active',
        blocks: [],
      },
    ],
    collections: [],
    cmsItems: [],
    products: [],
    coupons: [],
    payments: {
      razorpay: { enabled: false, keyId: '', mode: 'test' },
      stripe: { enabled: false, publishableKey: '', mode: 'test' },
      paypal: { enabled: false, clientId: '', mode: 'sandbox' },
      taxPercent: 0,
      shippingFlat: 0,
      currency: '$',
    },
    bookingServices: [],
    workflows: [],
    seo: {
      sitemapEnabled: true,
      robotsTxt: 'User-agent: *\nAllow: /',
      organizationName: cleanName,
      organizationType: 'Organization',
      redirects: [],
    },
    cookies: {
      enabled: false,
      bannerText: 'We use essential cookies to keep this site working.',
      acceptLabel: 'Accept',
      declineLabel: 'Decline',
      privacyEmail: 'privacy@example.com',
      companyName: cleanName,
    },
    languages: {
      defaultLang: 'en',
      enabledLangs: ['en'],
      translations: {},
    },
    team: [],
    activeRole: 'admin',
    customDomain: { domain: '', status: 'unverified', sslStatus: 'pending' },
    enabledPluginIds: [],
    updatedAt: Date.now(),
  };
}

export async function createProjectAndPersist(params: {
  mode: 'blank' | 'starter' | 'custom_template';
  name: string;
  description?: string;
  category?: string;
  folderId?: string | null;
  customTemplate?: CustomSiteTemplate;
}): Promise<LifecycleResult<{ project: SiteProject; meta: ProjectMetadataRecord }>> {
  const cleanName = params.name.trim().slice(0, 120);
  if (!cleanName) return { ok: false, error: 'Website name is required.' };

  let project: SiteProject;
  if (params.mode === 'blank') {
    project = createBlankWebsiteProject(cleanName, {
      category: params.category || 'Website',
      description: params.description,
    });
  } else if (params.mode === 'custom_template' && params.customTemplate) {
    try {
      const parsed = JSON.parse(params.customTemplate.projectBlueprint);
      const norm = normalizeProject(parsed, starterProject(cleanName));
      if (norm.fatal) {
        return { ok: false, error: 'Custom template blueprint failed validation.' };
      }
      project = sanitizeProjectForDuplication(norm.project, cleanName);
      project.category = params.category || params.customTemplate.category;
      project.description = params.description?.trim() ?? params.customTemplate.description;
    } catch {
      return { ok: false, error: 'Could not parse custom template blueprint.' };
    }
  } else {
    project = starterProject(cleanName);
    project.category = params.category || 'Business';
    project.description = params.description?.trim() || '';
  }

  const now = Date.now();
  const meta = buildProjectMetadata(project, {
    folderId: params.folderId ?? null,
    category: project.category || params.category || 'Website',
    description: project.description || params.description || '',
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
  });

  const saveRes = await storage.saveSiteWithMeta(project, meta);
  if (!saveRes.ok) {
    return { ok: false, error: saveRes.error || 'Could not create project in browser storage.' };
  }
  return { ok: true, data: { project, meta } };
}

/**
 * Produces an independent, sanitized clone of a SiteProject with a new ID,
 * stripping publication state, custom domain claims, team credentials,
 * and private operational business records.
 */
export function sanitizeProjectForDuplication(source: SiteProject, newName?: string): SiteProject {
  const clone = structuredClone(source);
  const now = Date.now();
  const name = (newName?.trim() || `${source.name} Copy`).slice(0, 120);
  return {
    ...clone,
    id: uid('site'),
    name,
    subdomain: slugify(name),
    publishedAt: undefined,
    publishedSnapshot: undefined,
    customDomain: {
      domain: '',
      status: 'unverified',
      sslStatus: 'pending',
    },
    team: [],
    activeRole: 'admin',
    payments: {
      ...clone.payments,
      razorpay: { enabled: false, keyId: '', mode: 'test' },
      stripe: { enabled: false, publishableKey: '', mode: 'test' },
      paypal: { enabled: false, clientId: '', mode: 'sandbox' },
    },
    updatedAt: now,
  };
}

export async function duplicateProjectSafely(
  sourceId: string,
  opts?: { targetFolderId?: string | null; newName?: string }
): Promise<LifecycleResult<{ project: SiteProject; meta: ProjectMetadataRecord }>> {
  const source = await storage.getSite(sourceId);
  if (!source) return { ok: false, error: 'Source project not found.' };
  const norm = normalizeProject(source, starterProject(source.name || 'Copy', source.id));
  if (norm.fatal) {
    return { ok: false, error: 'Source project failed validation and cannot be duplicated safely.' };
  }

  const sourceMeta = await storage.getProjectMeta(sourceId);
  const duplicate = sanitizeProjectForDuplication(norm.project, opts?.newName);
  const now = Date.now();
  const meta = buildProjectMetadata(duplicate, {
    folderId: opts?.targetFolderId !== undefined ? opts.targetFolderId : (sourceMeta?.folderId ?? null),
    category: sourceMeta?.category ?? duplicate.category ?? 'Website',
    description: sourceMeta?.description ?? duplicate.description ?? '',
    tags: sourceMeta?.tags ? [...sourceMeta.tags] : [],
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    thumbnail: generateProjectSchematicThumbnail(duplicate),
  });

  const saveRes = await storage.saveSiteWithMeta(duplicate, meta);
  if (!saveRes.ok) {
    return { ok: false, error: saveRes.error || 'Could not persist duplicated project.' };
  }
  return { ok: true, data: { project: duplicate, meta } };
}

export async function renameProjectSafely(
  siteId: string,
  newName: string
): Promise<LifecycleResult<ProjectMetadataRecord>> {
  const clean = newName.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120);
  if (!clean) return { ok: false, error: 'Project name cannot be empty.' };

  const site = await storage.getSite(siteId);
  const prevMeta = await storage.getProjectMeta(siteId);
  if (!site && !prevMeta) return { ok: false, error: 'Project not found.' };

  if (site) {
    const updatedSite: SiteProject = { ...site, name: clean, updatedAt: Date.now() };
    const nextMeta = buildProjectMetadata(updatedSite, { ...(prevMeta || {}), name: clean });
    const res = await storage.saveSiteWithMeta(updatedSite, nextMeta);
    if (!res.ok) return { ok: false, error: res.error || 'Could not rename project.' };
    broadcastSiteLifecycleEvent(siteId, 'project_meta_updated', { name: clean });
    return { ok: true, data: nextMeta };
  }

  const updatedMeta: ProjectMetadataRecord = { ...prevMeta!, name: clean, updatedAt: Date.now() };
  const res = await storage.saveProjectMeta(updatedMeta);
  if (!res.ok) return { ok: false, error: res.error || 'Could not rename project.' };
  broadcastSiteLifecycleEvent(siteId, 'project_meta_updated', { name: clean });
  return { ok: true, data: updatedMeta };
}

export async function toggleFavoriteProject(siteId: string): Promise<LifecycleResult<ProjectMetadataRecord>> {
  const meta = await storage.getProjectMeta(siteId);
  if (!meta) return { ok: false, error: 'Project metadata not found.' };
  const next: ProjectMetadataRecord = { ...meta, favorite: !meta.favorite };
  const res = await storage.saveProjectMeta(next);
  if (!res.ok) return { ok: false, error: res.error || 'Could not update favorite status.' };
  return { ok: true, data: next };
}

export async function setProjectArchiveStatus(
  siteId: string,
  archived: boolean
): Promise<LifecycleResult<ProjectMetadataRecord>> {
  const meta = await storage.getProjectMeta(siteId);
  if (!meta) return { ok: false, error: 'Project metadata not found.' };
  const next: ProjectMetadataRecord = {
    ...meta,
    status: archived ? 'archived' : 'active',
    archivedAt: archived ? Date.now() : undefined,
  };
  const res = await storage.saveProjectMeta(next);
  if (!res.ok) return { ok: false, error: res.error || 'Could not update archive status.' };
  broadcastSiteLifecycleEvent(siteId, 'project_meta_updated', { status: next.status });
  return { ok: true, data: next };
}

export async function moveProjectToTrash(siteId: string): Promise<LifecycleResult<ProjectMetadataRecord>> {
  const meta = await storage.getProjectMeta(siteId);
  if (!meta) return { ok: false, error: 'Project metadata not found.' };
  const next: ProjectMetadataRecord = {
    ...meta,
    status: 'trashed',
    originalFolderId: meta.folderId,
    deletedAt: Date.now(),
  };
  const res = await storage.saveProjectMeta(next);
  if (!res.ok) return { ok: false, error: res.error || 'Could not move project to trash.' };
  broadcastSiteLifecycleEvent(siteId, 'project_trashed');
  return { ok: true, data: next };
}

export async function restoreProjectFromTrash(siteId: string): Promise<LifecycleResult<ProjectMetadataRecord>> {
  const meta = await storage.getProjectMeta(siteId);
  if (!meta) return { ok: false, error: 'Project metadata not found.' };
  const folders = await storage.listProjectFolders();
  const desiredFolder = meta.originalFolderId ?? meta.folderId ?? null;
  const validFolder = desiredFolder && folders.some((f) => f.id === desiredFolder) ? desiredFolder : null;

  const next: ProjectMetadataRecord = {
    ...meta,
    status: 'active',
    folderId: validFolder,
    originalFolderId: undefined,
    deletedAt: undefined,
  };
  const res = await storage.saveProjectMeta(next);
  if (!res.ok) return { ok: false, error: res.error || 'Could not restore project.' };
  broadcastSiteLifecycleEvent(siteId, 'project_restored');
  return { ok: true, data: next };
}

export async function inspectPermanentDeletionImpact(siteId: string): Promise<PermanentDeleteImpact | null> {
  const [
    site,
    meta,
    versions,
    submissions,
    orders,
    bookings,
    comments,
    subscribers,
    analytics,
    members,
    workflowLogs,
  ] = await Promise.all([
    storage.getSite(siteId),
    storage.getProjectMeta(siteId),
    storage.listVersions(siteId),
    storage.listSubmissions(siteId),
    storage.listOrders(siteId),
    storage.listBookings(siteId),
    storage.listComments(siteId),
    storage.listSubscribers(siteId),
    storage.listAnalytics(siteId),
    storage.listMembers(siteId),
    storage.listWorkflowLogs(siteId),
  ]);

  if (!site && !meta) return null;
  return {
    siteId,
    name: meta?.name || site?.name || siteId,
    pageCount: site?.pages?.length ?? meta?.pageCount ?? 0,
    versionCount: versions.length,
    submissionCount: submissions.length,
    orderCount: orders.length,
    bookingCount: bookings.length,
    commentCount: comments.length,
    subscriberCount: subscribers.length,
    analyticsCount: analytics.length,
    memberCount: members.length,
    workflowLogCount: workflowLogs.length,
    estimatedSiteBytes: meta?.estimatedSizeBytes ?? (site ? JSON.stringify(site).length : 0),
  };
}

export async function permanentlyDeleteProject(
  siteId: string
): Promise<LifecycleResult<{ deletedCounts: Record<string, number> }>> {
  const outcome = await storage.deleteSiteAtomically(siteId);
  if (!outcome.ok) {
    return { ok: false, error: outcome.error || 'Permanent deletion failed.' };
  }
  if (storage.getActiveSiteId() === siteId && typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem('canvascraft:activeSiteId');
    } catch {
      /* ignore localStorage clear errors */
    }
  }
  broadcastSiteLifecycleEvent(siteId, 'project_deleted');
  return { ok: true, data: { deletedCounts: outcome.deletedCounts } };
}
