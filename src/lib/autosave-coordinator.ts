import type { SiteProject } from '@/lib/editor-types';
import type { StorageWriteResult } from '@/lib/storage/idb';

export type SaveState = 'saved' | 'saving' | 'unsaved' | 'error';

export interface SaveStatusSnapshot {
  saveState: SaveState;
  saveError: string | null;
  revision: number;
  persistedRevision: number;
}

export interface AutosaveCoordinatorOptions {
  debounceMs?: number;
  persist: (project: SiteProject) => Promise<StorageWriteResult>;
  onStatusChange?: (status: SaveStatusSnapshot) => void;
  onPersisted?: (project: SiteProject, revision: number) => void;
}

/**
 * Single-flight, revision-tracked autosave coordinator.
 * Guarantees at most one storage write in flight, preserves dirty state when
 * new edits arrive during a pending write, and supports manual retry and
 * project switching without losing pending edits.
 */
export class AutosaveCoordinator {
  private readonly debounceMs: number;
  private readonly persist: (project: SiteProject) => Promise<StorageWriteResult>;
  private readonly onStatusChange?: (status: SaveStatusSnapshot) => void;
  private readonly onPersisted?: (project: SiteProject, revision: number) => void;

  private activeProjectId = '';
  private latestRevision = 0;
  private persistedRevisions = new Map<string, number>();
  private pendingForActive: { project: SiteProject; revision: number } | null = null;
  private detachedQueue: Array<{ project: SiteProject; revision: number }> = [];
  private inFlight: Promise<boolean> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private paused = false;
  private saveState: SaveState = 'saved';
  private saveError: string | null = null;

  constructor(options: AutosaveCoordinatorOptions) {
    this.debounceMs = options.debounceMs ?? 350;
    this.persist = options.persist;
    this.onStatusChange = options.onStatusChange;
    this.onPersisted = options.onPersisted;
  }

  getStatus(): SaveStatusSnapshot {
    return {
      saveState: this.saveState,
      saveError: this.saveError,
      revision: this.latestRevision,
      persistedRevision: this.persistedRevisions.get(this.activeProjectId) ?? 0,
    };
  }

  private emit(): void {
    this.onStatusChange?.(this.getStatus());
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.clearTimer();
    }
  }

  /**
   * Initialize or switch to a project. If the previous project has unpersisted
   * edits, they are moved into the detached queue so they still persist under
   * their own projectId without blocking or overwriting the new project.
   */
  loadProject(project: SiteProject, markSaved = true): void {
    this.clearTimer();
    if (this.activeProjectId && this.activeProjectId !== project.id && this.pendingForActive) {
      this.detachedQueue.push(this.pendingForActive);
      this.pendingForActive = null;
      void this.flushDetached();
    }
    this.activeProjectId = project.id;
    this.latestRevision = 0;
    if (markSaved) {
      this.persistedRevisions.set(project.id, 0);
      this.pendingForActive = null;
      this.saveState = 'saved';
      this.saveError = null;
    } else {
      this.latestRevision = 1;
      this.pendingForActive = { project, revision: 1 };
      this.saveState = 'unsaved';
      this.saveError = null;
    }
    this.emit();
  }

  /** Record a new local edit revision and schedule a debounced save. */
  markDirty(project: SiteProject): number {
    if (this.activeProjectId && this.activeProjectId !== project.id && this.pendingForActive) {
      this.detachedQueue.push(this.pendingForActive);
      this.pendingForActive = null;
    }
    this.activeProjectId = project.id;
    this.latestRevision += 1;
    const rev = this.latestRevision;
    this.pendingForActive = { project, revision: rev };
    this.saveState = 'unsaved';
    this.saveError = null;
    this.emit();

    this.clearTimer();
    if (!this.paused) {
      this.timer = setTimeout(() => {
        this.timer = null;
        void this.flush();
      }, this.debounceMs);
    }
    return rev;
  }

  /** Mark the current state as saved from an authoritative external source (e.g. tab sync). */
  acceptRemote(project: SiteProject): void {
    this.clearTimer();
    this.activeProjectId = project.id;
    this.latestRevision += 1;
    this.persistedRevisions.set(project.id, this.latestRevision);
    this.pendingForActive = null;
    this.saveState = 'saved';
    this.saveError = null;
    this.emit();
  }

  private async flushDetached(): Promise<void> {
    if (this.inFlight) {
      await this.inFlight;
      return;
    }
    await this.runLoop(false);
  }

  /** Flush any pending edits immediately (including manual Ctrl/Cmd+S or retry). */
  async flush(): Promise<boolean> {
    this.clearTimer();
    if (this.paused) {
      return false;
    }
    if (this.inFlight) {
      await this.inFlight;
      // If new edits arrived while waiting, run another pass.
      if (!this.pendingForActive && this.detachedQueue.length === 0) {
        return this.saveState === 'saved';
      }
    }
    return this.runLoop(true);
  }

  async retry(): Promise<boolean> {
    return this.flush();
  }

  private runLoop(includeActive: boolean): Promise<boolean> {
    if (this.inFlight) return this.inFlight;

    const promise = (async (): Promise<boolean> => {
      let allSucceeded = true;

      while (true) {
        if (this.detachedQueue.length > 0) {
          const detached = this.detachedQueue.shift()!;
          try {
            const res = await this.persist(detached.project);
            if (res.ok) {
              const prev = this.persistedRevisions.get(detached.project.id) ?? 0;
              this.persistedRevisions.set(detached.project.id, Math.max(prev, detached.revision));
              this.onPersisted?.(detached.project, detached.revision);
            } else {
              allSucceeded = false;
            }
          } catch {
            allSucceeded = false;
          }
          continue;
        }

        if (!includeActive || this.paused || !this.pendingForActive) {
          break;
        }

        const target = this.pendingForActive;
        this.pendingForActive = null;
        this.saveState = 'saving';
        this.saveError = null;
        this.emit();

        let result: StorageWriteResult;
        try {
          result = await this.persist(target.project);
        } catch (error) {
          result = {
            ok: false,
            backend: 'none',
            errorCode: 'UNKNOWN',
            error: error instanceof Error ? error.message : 'Could not save this project.',
          };
        }

        if (!result.ok) {
          // Restore target only if a newer edit did not supersede it while saving.
          if (!this.pendingForActive && target.project.id === this.activeProjectId) {
            this.pendingForActive = target;
          }
          this.saveState = 'error';
          this.saveError = result.error || 'Could not save this project.';
          this.emit();
          allSucceeded = false;
          break;
        }

        const prevPersisted = this.persistedRevisions.get(target.project.id) ?? 0;
        this.persistedRevisions.set(target.project.id, Math.max(prevPersisted, target.revision));
        this.onPersisted?.(target.project, target.revision);

        // If newer edits arrived for the active project, stay dirty/saving until flushed.
        if (this.pendingForActive) {
          this.saveState = 'unsaved';
          this.emit();
          continue;
        }

        if (target.project.id === this.activeProjectId && target.revision === this.latestRevision) {
          this.saveState = 'saved';
          this.saveError = null;
          this.emit();
        }
        break;
      }

      return allSucceeded;
    })();

    this.inFlight = promise.finally(() => {
      this.inFlight = null;
    });

    return this.inFlight;
  }

  dispose(): void {
    this.clearTimer();
  }
}
