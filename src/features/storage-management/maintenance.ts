import type { MediaAsset } from '@/lib/editor-types';
import { storage, type BrowserStorageQuotaEstimate } from '@/lib/storage/idb';
import { scanAssetUsage } from '@/features/assets/usage-tracker';

export interface MaintenanceCandidate {
  id: string;
  kind: 'orphaned_submission' | 'orphaned_analytics' | 'orphaned_version' | 'orphaned_recovery' | 'unused_asset';
  label: string;
  reason: string;
  estimatedBytes: number;
  knownReferences: number;
}

export interface StorageHealthReport {
  scannedAt: number;
  quota: BrowserStorageQuotaEstimate;
  counts: {
    activeProjects: number;
    archivedProjects: number;
    trashedProjects: number;
    assets: number;
    assetBlobs: number;
    versions: number;
    customTemplates: number;
    recoveryRecords: number;
  };
  measuredBytes: {
    projects: number;
    assets: number;
    versions: number;
    templates: number;
  };
  duplicateAssetGroups: Array<{
    checksum: string;
    assetIds: string[];
    names: string[];
    reclaimableBytes: number;
  }>;
  candidates: MaintenanceCandidate[];
}

export async function inspectStorageHealth(): Promise<StorageHealthReport> {
  const [
    quota,
    sites,
    metas,
    media,
    blobs,
    versions,
    customTemplates,
    recoveryRecords,
    submissions,
    analytics,
  ] = await Promise.all([
    storage.estimateQuota(),
    storage.listSites(),
    storage.listProjectMeta(),
    storage.listMedia(),
    storage.listAssetBlobs(),
    storage.listAllVersions(),
    storage.listCustomTemplates(),
    storage.listRecoveryRecords(),
    storage.listAllSubmissions(),
    storage.listAllAnalytics(),
  ]);

  const siteIds = new Set(sites.map((s) => s.id));
  const metaMap = new Map(metas.map((m) => [m.id, m]));

  let activeProjects = 0;
  let archivedProjects = 0;
  let trashedProjects = 0;
  let projectsBytes = 0;
  for (const s of sites) {
    const st = metaMap.get(s.id)?.status ?? 'active';
    if (st === 'archived') archivedProjects += 1;
    else if (st === 'trashed') trashedProjects += 1;
    else activeProjects += 1;
    projectsBytes += metaMap.get(s.id)?.estimatedSizeBytes ?? JSON.stringify(s).length;
  }

  const assetsBytes = media.reduce((sum, a) => sum + (a.sizeBytes || a.dataUrl.length || 0), 0);
  const versionsBytes = versions.reduce((sum, v) => sum + (v.sizeBytes || v.projectSnapshot.length || 0), 0);
  const templatesBytes = customTemplates.reduce((sum, t) => sum + (t.projectBlueprint.length || 0), 0);

  const candidates: MaintenanceCandidate[] = [];

  for (const sub of submissions) {
    if (!siteIds.has(sub.siteId)) {
      candidates.push({
        id: sub.id,
        kind: 'orphaned_submission',
        label: `Form Submission (${sub.formTitle})`,
        reason: `References non-existent site ${sub.siteId}`,
        estimatedBytes: JSON.stringify(sub).length,
        knownReferences: 0,
      });
    }
  }

  for (const ev of analytics) {
    if (!siteIds.has(ev.siteId)) {
      candidates.push({
        id: ev.id,
        kind: 'orphaned_analytics',
        label: `Analytics Event (${ev.path})`,
        reason: `References non-existent site ${ev.siteId}`,
        estimatedBytes: 256,
        knownReferences: 0,
      });
    }
  }

  for (const ver of versions) {
    if (!siteIds.has(ver.siteId)) {
      candidates.push({
        id: ver.id,
        kind: 'orphaned_version',
        label: `Orphaned Version (${ver.label})`,
        reason: `References non-existent site ${ver.siteId}`,
        estimatedBytes: ver.sizeBytes || ver.projectSnapshot.length,
        knownReferences: 0,
      });
    }
  }

  for (const rec of recoveryRecords) {
    if (!siteIds.has(rec.siteId)) {
      candidates.push({
        id: rec.id,
        kind: 'orphaned_recovery',
        label: `Recovery Record (${rec.siteId})`,
        reason: `Site ${rec.siteId} no longer exists`,
        estimatedBytes: rec.rawPayload.length,
        knownReferences: 0,
      });
    }
  }

  // Duplicate detection by SHA-256 checksum
  const byChecksum = new Map<string, MediaAsset[]>();
  for (const a of media) {
    if (!a.checksum) continue;
    const list = byChecksum.get(a.checksum) || [];
    list.push(a);
    byChecksum.set(a.checksum, list);
  }
  const duplicateAssetGroups = Array.from(byChecksum.entries())
    .filter(([, group]) => group.length > 1)
    .map(([checksum, group]) => ({
      checksum,
      assetIds: group.map((a) => a.id),
      names: group.map((a) => a.name),
      reclaimableBytes: group.slice(1).reduce((sum, a) => sum + (a.sizeBytes || 0), 0),
    }));

  // Conservative unused asset check across all projects (active/archived/trashed), versions, custom templates, and recovery records
  for (const asset of media) {
    const usage = scanAssetUsage(asset, { projects: sites, metas, versions, customTemplates, recoveryRecords });
    if (usage.safeToDelete && !usage.hasUnknownRisk) {
      candidates.push({
        id: asset.id,
        kind: 'unused_asset',
        label: `Unused Asset (${asset.name})`,
        reason: 'Zero references found across all projects, versions, published snapshots, and custom templates.',
        estimatedBytes: asset.sizeBytes || asset.dataUrl.length,
        knownReferences: 0,
      });
    }
  }

  return {
    scannedAt: Date.now(),
    quota,
    counts: {
      activeProjects,
      archivedProjects,
      trashedProjects,
      assets: media.length,
      assetBlobs: blobs.length,
      versions: versions.length,
      customTemplates: customTemplates.length,
      recoveryRecords: recoveryRecords.length,
    },
    measuredBytes: {
      projects: projectsBytes,
      assets: assetsBytes,
      versions: versionsBytes,
      templates: templatesBytes,
    },
    duplicateAssetGroups,
    candidates,
  };
}

export async function executeMaintenanceCleanup(
  selected: readonly MaintenanceCandidate[]
): Promise<{ deletedCount: number; freedBytes: number }> {
  let deletedCount = 0;
  let freedBytes = 0;
  for (const item of selected) {
    if (item.kind === 'orphaned_submission') {
      const res = await storage.deleteSubmission(item.id);
      if (res.ok) {
        deletedCount += 1;
        freedBytes += item.estimatedBytes;
      }
    } else if (item.kind === 'orphaned_version') {
      const res = await storage.deleteVersion(item.id);
      if (res.ok) {
        deletedCount += 1;
        freedBytes += item.estimatedBytes;
      }
    } else if (item.kind === 'orphaned_recovery') {
      const res = await storage.deleteRecoveryRecord(item.id);
      if (res.ok) {
        deletedCount += 1;
        freedBytes += item.estimatedBytes;
      }
    } else if (item.kind === 'unused_asset') {
      const asset = await storage.getMedia(item.id);
      if (asset?.blobRef) {
        await storage.deleteAssetBlob(asset.blobRef);
      }
      for (const variant of asset?.variants || []) {
        if (variant.blobRef) {
          await storage.deleteAssetBlob(variant.blobRef);
        }
      }
      const res = await storage.deleteMedia(item.id);
      if (res.ok) {
        deletedCount += 1;
        freedBytes += item.estimatedBytes;
      }
    }
  }
  return { deletedCount, freedBytes };
}
