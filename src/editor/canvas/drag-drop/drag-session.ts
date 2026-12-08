import type { DragSourcePayload } from './drop-target-engine';

export interface ActiveDragSession {
  source: DragSourcePayload;
  label: string;
  startedAt: number;
}

let currentDragSession: ActiveDragSession | null = null;
const dragListeners = new Set<(session: ActiveDragSession | null) => void>();

export function setActiveDragSession(session: ActiveDragSession | null): void {
  currentDragSession = session;
  for (const listener of dragListeners) {
    listener(session);
  }
}

export function getActiveDragSession(): ActiveDragSession | null {
  return currentDragSession;
}

export function subscribeActiveDragSession(listener: (session: ActiveDragSession | null) => void): () => void {
  dragListeners.add(listener);
  return () => {
    dragListeners.delete(listener);
  };
}
