'use client';

import type { CloudProjectMetadata } from '@/lib/cloud-types';
import type { ProjectMetadataRecord, SiteProject } from '@/lib/editor-types';
import { validateProject } from '@/lib/project-schema';
import { storage } from '@/lib/storage/idb';
import { buildProjectMetadata } from '@/features/projects/metadata';
import { collectProjectAssetIds, uploadProjectAssetsToCloud } from '@/features/cloud-assets/cloud-asset-client';

export interface CloudMigrationPreflight {
  validSchema: boolean;
  validationError?: string;
  assetCount: number;
  missingLocalAssetIds: string[];
  estimatedUploadBytes: number;
  excludedCategories: string[];
}

export async function inspectLocalProjectForCloudMigration(
  project: SiteProject
): Promise<CloudMigrationPreflight> {
  const val = validateProject(project);
  if (val.fatal) {
    return {
      validSchema: false,
      validationError: val.issues[0]?.message || 'Schema validation failed.',
      assetCount: 0,
      missingLocalAssetIds: [],
      estimatedUploadBytes: 0,
      excludedCategories: [],
    };
  }

  const assetIds = collectProjectAssetIds(project);
  const missingLocalAssetIds: string[] = [];
  let assetBytes = 0;

  for (const id of assetIds) {
    const media = await storage.getMedia(id);
    if (!media) {
      missingLocalAssetIds.push(id);
    } else {
      assetBytes += media.sizeBytes || 0;
    }
  }

  const excludedCategories: string[] = [];
  if (project.payments?.razorpay?.keyId || project.payments?.stripe?.publishableKey || project.payments?.paypal?.clientId) {
    excludedCategories.push('Payment gateway keys (stay device-local)');
  }
  if (project.workflows?.length) {
    excludedCategories.push(`${project.workflows.length} workflow rule(s) with alert targets`);
  }
  if (project.deletedPages?.length) {
    excludedCategories.push(`${project.deletedPages.length} local deleted page recovery item(s)`);
  }

  const docBytes = new TextEncoder().encode(JSON.stringify(project)).byteLength;

  return {
    validSchema: true,
    assetCount: assetIds.length,
    missingLocalAssetIds,
    estimatedUploadBytes: docBytes + assetBytes,
    excludedCategories,
  };
}

export async function migrateLocalProjectToCloud(params: {
  project: SiteProject;
  mode: 'enable_sync' | 'upload_copy';
  token: string;
  ownerId: string;
  workspaceId: string;
  copyName?: string;
}): Promise<{
  ok: boolean;
  cloudMetadata?: CloudProjectMetadata;
  revision?: number;
  excludedCategories?: string[];
  error?: string;
}> {
  const { project, mode, token, ownerId, workspaceId, copyName } = params;
  const targetId =
    mode === 'upload_copy'
      ? `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
      : project.id;

  const targetDoc: SiteProject =
    mode === 'upload_copy'
      ? {
          ...structuredClone(project),
          id: targetId,
          name: copyName?.trim() || `${project.name} (Cloud)`,
          publishedSnapshot: undefined,
          publishedAt: undefined,
          updatedAt: Date.now(),
        }
      : structuredClone(project);

  // 1. Upload required binary assets first (keeps original local project completely safe if step fails)
  const assetRes = await uploadProjectAssetsToCloud({
    project: targetDoc,
    targetCloudProjectId: targetId,
    token,
    ownerId,
    workspaceId,
  });
  if (assetRes.failedAssetIds.length > 0) {
    return {
      ok: false,
      error: `Failed to upload ${assetRes.failedAssetIds.length} asset(s). Original local project was preserved unchanged.`,
    };
  }

  // 2. Create project on cloud with deterministic idempotency key so retries never create duplicates
  const opId = `mig_${targetId}_${targetDoc.updatedAt}`;
  const resp = await fetch('/api/projects', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      id: targetId,
      operationId: opId,
      name: targetDoc.name,
      description: targetDoc.description || '',
      category: targetDoc.category || 'General',
      document: targetDoc,
    }),
  });

  if (!resp.ok) {
    const err = (await resp.json().catch(() => null)) as { error?: { message?: string } } | null;
    return {
      ok: false,
      error: err?.error?.message || `Cloud upload rejected (${resp.status}). Local project preserved unchanged.`,
    };
  }

  const data = (await resp.json()) as {
    project: CloudProjectMetadata;
    revision: number;
    excludedCategories?: string[];
  };

  // 3. Only associate local & cloud identity after server commits cleanly
  const prevMeta = await storage.getProjectMeta(targetId);
  const nextMeta: ProjectMetadataRecord = {
    ...buildProjectMetadata(targetDoc, prevMeta || undefined),
    storageMode: 'CLOUD_SYNCED',
    ownerId,
    workspaceId,
    cloudRevision: data.revision,
    lastSyncedAt: Date.now(),
    syncError: null,
    conflictDetected: false,
  };
  await storage.saveSiteWithMeta(targetDoc, nextMeta);

  return {
    ok: true,
    cloudMetadata: data.project,
    revision: data.revision,
    excludedCategories: data.excludedCategories,
  };
}
