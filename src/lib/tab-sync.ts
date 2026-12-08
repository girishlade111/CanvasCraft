import type { SiteProject, TeamRole } from '@/lib/editor-types';

const VALID_ROLES = new Set<TeamRole>(['admin', 'editor', 'designer', 'client']);

export type TabSyncMessage =
  | {
      type: 'presence';
      clientId: string;
      projectId: string;
      name: string;
      role: TeamRole;
      selectedId: string | null;
    }
  | {
      type: 'project_sync';
      clientId: string;
      projectId: string;
      revision: number;
      updatedAt: number;
      project: unknown;
    }
  | {
      type: 'project_deleted';
      clientId: string;
      projectId: string;
    }
  | {
      type: 'project_trashed';
      clientId: string;
      projectId: string;
    }
  | {
      type: 'project_restored';
      clientId: string;
      projectId: string;
    }
  | {
      type: 'project_meta_updated';
      clientId: string;
      projectId: string;
      name?: string;
    };

export function parseTabSyncMessage(
  raw: unknown,
  expectedProjectId: string,
  selfClientId: string
): TabSyncMessage | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const msg = raw as Record<string, unknown>;

  if (typeof msg.clientId !== 'string' || !msg.clientId || msg.clientId === selfClientId) {
    return null;
  }
  if (typeof msg.projectId !== 'string' || msg.projectId !== expectedProjectId) {
    return null;
  }

  if (msg.type === 'presence') {
    if (typeof msg.name !== 'string' || !msg.name.trim()) return null;
    const role = VALID_ROLES.has(msg.role as TeamRole) ? (msg.role as TeamRole) : 'editor';
    const selectedId =
      msg.selectedId === null || typeof msg.selectedId === 'string' ? msg.selectedId : null;
    return {
      type: 'presence',
      clientId: msg.clientId,
      projectId: msg.projectId,
      name: msg.name.slice(0, 120),
      role,
      selectedId,
    };
  }

  if (msg.type === 'project_sync') {
    if (
      typeof msg.revision !== 'number' ||
      !Number.isInteger(msg.revision) ||
      msg.revision < 0 ||
      typeof msg.updatedAt !== 'number' ||
      !Number.isFinite(msg.updatedAt) ||
      !msg.project ||
      typeof msg.project !== 'object'
    ) {
      return null;
    }
    return {
      type: 'project_sync',
      clientId: msg.clientId,
      projectId: msg.projectId,
      revision: msg.revision,
      updatedAt: msg.updatedAt,
      project: msg.project,
    };
  }

  if (msg.type === 'project_deleted') {
    return {
      type: 'project_deleted',
      clientId: msg.clientId,
      projectId: msg.projectId,
    };
  }

  if (msg.type === 'project_trashed') {
    return {
      type: 'project_trashed',
      clientId: msg.clientId,
      projectId: msg.projectId,
    };
  }

  if (msg.type === 'project_restored') {
    return {
      type: 'project_restored',
      clientId: msg.clientId,
      projectId: msg.projectId,
    };
  }

  if (msg.type === 'project_meta_updated') {
    return {
      type: 'project_meta_updated',
      clientId: msg.clientId,
      projectId: msg.projectId,
      name: typeof msg.name === 'string' ? msg.name.slice(0, 120) : undefined,
    };
  }

  return null;
}

export type SyncDecision =
  | { action: 'ignore'; reason: 'project_mismatch' | 'stale' }
  | { action: 'apply'; incoming: SiteProject; incomingRevision: number }
  | { action: 'conflict'; incoming: SiteProject; incomingRevision: number };

export function evaluateSyncConflict(params: {
  localProject: SiteProject;
  localRevision: number;
  localDirty: boolean;
  incomingProject: SiteProject;
  incomingRevision: number;
}): SyncDecision {
  const { localProject, localRevision, localDirty, incomingProject, incomingRevision } = params;

  if (incomingProject.id !== localProject.id) {
    return { action: 'ignore', reason: 'project_mismatch' };
  }

  if (incomingProject.updatedAt < localProject.updatedAt) {
    return { action: 'ignore', reason: 'stale' };
  }
  if (incomingProject.updatedAt === localProject.updatedAt && incomingRevision <= localRevision) {
    return { action: 'ignore', reason: 'stale' };
  }

  if (localDirty) {
    return { action: 'conflict', incoming: incomingProject, incomingRevision };
  }

  return { action: 'apply', incoming: incomingProject, incomingRevision };
}
