import type { MediaAsset, ProjectMetadataRecord } from '@/lib/editor-types';
import type { PendingSyncOperation } from '@/lib/cloud-types';
import { clearAllBlobObjectUrls } from '@/features/assets/asset-resolver';

/**
 * Determines whether a locally cached ProjectMetadataRecord is visible for the
 * current signed-in account (or guest session when activeUid is null).
 *
 * Security / Isolation Boundary:
 * - Projects created locally as Guest/legacy (`!meta.ownerId` or `LOCAL_ONLY`) remain visible
 *   to the current browser user explicitly labeled as device-local.
 * - Cloud-backed cached projects belonging to User A (`meta.ownerId === 'userA'`) are strictly
 *   hidden when User B is signed in or when signed out (`activeUid === null`).
 */
export function isProjectVisibleForSession(
  meta: Pick<ProjectMetadataRecord, 'ownerId' | 'storageMode'> | undefined,
  activeUid: string | null
): boolean {
  if (!meta || !meta.ownerId || meta.storageMode === 'LOCAL_ONLY') {
    return true;
  }
  return Boolean(activeUid && meta.ownerId === activeUid);
}

export function isAssetVisibleForSession(
  asset: Pick<MediaAsset, 'ownerId'> | undefined,
  activeUid: string | null
): boolean {
  if (!asset || !asset.ownerId) return true;
  return Boolean(activeUid && asset.ownerId === activeUid);
}

export function filterSyncQueueForAccount(
  ops: readonly PendingSyncOperation[],
  activeUid: string | null
): PendingSyncOperation[] {
  if (!activeUid) return [];
  return ops.filter((op) => op.accountId === activeUid);
}

export function clearAccountEphemeralCache(): void {
  clearAllBlobObjectUrls();
}
