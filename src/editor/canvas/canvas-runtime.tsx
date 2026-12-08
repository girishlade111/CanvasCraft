"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PreviewDevice, SiteProject } from '@/lib/editor-types';
import { findPage } from '@/lib/editor-data';
import { getActivePageBlocks, normalizeIncomingProject } from '@/editor/store/editor-store';
import { sanitizeCssColor, sanitizeCssValue } from '@/lib/sanitize';
import {
  makeBridgeEnvelope,
  parseEditorToCanvasMessage,
} from '@/editor/bridge/canvas-bridge';
import { CanvasSurface } from './canvas-surface';

class CanvasRuntimeErrorBoundary extends React.Component<
  { onErrorReport: (message: string) => void; children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error };
  }

  componentDidCatch(error: Error): void {
    this.props.onErrorReport(error.message || 'Canvas rendering error');
  }

  render() {
    if (this.state.error) {
      return (
        <div role="alert" className="m-6 rounded-xl border border-red-300 bg-red-50 p-4 text-[13px] text-red-900">
          <strong>Canvas runtime error:</strong> {this.state.error.message}
        </div>
      );
    }
    return this.props.children;
  }
}

export function CanvasRuntime() {
  const [sessionId, setSessionId] = useState<string>('');
  const [project, setProject] = useState<SiteProject | null>(null);
  const [activeVariant, setActiveVariant] = useState<'A' | 'B'>('A');
  const [activeLang, setActiveLang] = useState<string>('en');
  const [device, setDevice] = useState<PreviewDevice>('desktop');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const revisionRef = useRef<number>(-1);
  const sessionRef = useRef<string>('');
  const projectRef = useRef<SiteProject | null>(null);
  projectRef.current = project;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const token = new URLSearchParams(window.location.search).get('session') || '';
    sessionRef.current = token;
    setSessionId(token);

    if (token && window.parent && window.parent !== window) {
      window.parent.postMessage(
        makeBridgeEnvelope(token, { type: 'RUNTIME_READY' }),
        window.location.origin
      );
    }
  }, []);

  const postToEditor = (payload: Record<string, unknown>) => {
    if (typeof window === 'undefined' || !sessionRef.current || !window.parent || window.parent === window) {
      return;
    }
    window.parent.postMessage(
      makeBridgeEnvelope(sessionRef.current, payload),
      window.location.origin
    );
  };

  useEffect(() => {
    if (!sessionId || typeof window === 'undefined') return;

    const onMessage = (event: MessageEvent) => {
      const msg = parseEditorToCanvasMessage(event, {
        expectedSessionId: sessionId,
        expectedOrigin: window.location.origin,
        expectedSource: window.parent,
      });
      if (!msg) return;

      switch (msg.type) {
        case 'INITIALIZE_RUNTIME':
          setDevice(msg.device);
          postToEditor({ type: 'RUNTIME_READY' });
          return;

        case 'LOAD_DOCUMENT': {
          if (msg.revision < revisionRef.current && projectRef.current?.id === msg.projectId) {
            return;
          }
          const normalized = normalizeIncomingProject(msg.project);
          if (normalized.fatal) {
            postToEditor({
              type: 'RUNTIME_ERROR',
              message: normalized.issues[0]?.message || 'Rejected invalid project snapshot in canvas runtime.',
            });
            return;
          }
          revisionRef.current = msg.revision;
          setProject(normalized.project);
          setActiveVariant(msg.activeVariant);
          setActiveLang(msg.activeLang);
          setDevice(msg.device);
          setSelectedId(msg.selectedId);
          return;
        }

        case 'UPDATE_THEME':
          setProject((prev) => {
            if (!prev || prev.id !== msg.projectId) return prev;
            return { ...prev, theme: { ...prev.theme, ...(msg.theme as SiteProject['theme']) } };
          });
          return;

        case 'UPDATE_DEVICE':
          setDevice(msg.device);
          return;

        case 'UPDATE_SELECTION':
          setSelectedId(msg.selectedId);
          return;

        case 'UPDATE_HOVER':
          return;
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      const pid = projectRef.current?.id;
      if (!pid) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        postToEditor({ type: 'KEY_ACTION', projectId: pid, action: 'save' });
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target && (target.matches('input, textarea, select') || target.isContentEditable)) {
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        postToEditor({ type: 'KEY_ACTION', projectId: pid, action: event.shiftKey ? 'redo' : 'undo' });
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        postToEditor({ type: 'KEY_ACTION', projectId: pid, action: 'delete' });
        return;
      }
      if (event.key === 'Escape') {
        postToEditor({ type: 'KEY_ACTION', projectId: pid, action: 'escape' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sessionId]);

  // Report natural canvas document height to host
  useEffect(() => {
    if (!rootRef.current || !sessionId || typeof ResizeObserver === 'undefined') return;
    const el = rootRef.current;
    const notifyHeight = () => {
      const h = Math.max(480, Math.ceil(el.scrollHeight));
      postToEditor({ type: 'CONTENT_SIZE_CHANGED', height: h });
    };
    notifyHeight();
    const ro = new ResizeObserver(notifyHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sessionId, project, device]);

  const activePage = useMemo(
    () => (project ? findPage(project, project.activePageId) : null),
    [project]
  );
  const activeBlocks = useMemo(
    () => (project ? getActivePageBlocks(project, activeVariant) : []),
    [project, activeVariant]
  );

  if (!project || !activePage) {
    return (
      <div className="flex min-h-[320px] items-center justify-center p-6 text-[13px] text-subtle">
        Connecting isolated canvas viewport...
      </div>
    );
  }

  const themeVars = {
    '--surface': sanitizeCssColor(project.theme.surface, '#ffffff'),
    '--background': sanitizeCssColor(project.theme.background, '#f9fbfc'),
    '--primary': sanitizeCssColor(project.theme.primary, '#1b6c80'),
    '--text': sanitizeCssColor(project.theme.text, '#131416'),
    '--muted': sanitizeCssColor(project.theme.muted, '#5d5f60'),
    fontFamily: sanitizeCssValue(project.theme.font, 'IBM Plex Sans'),
  } as React.CSSProperties;

  return (
    <div ref={rootRef} style={themeVars} className="min-h-screen bg-transparent">
      <CanvasRuntimeErrorBoundary
        onErrorReport={(message) => postToEditor({ type: 'RUNTIME_ERROR', message })}
      >
        <CanvasSurface
          project={project}
          activePage={activePage}
          activeBlocks={activeBlocks}
          activeVariant={activeVariant}
          activeLang={activeLang}
          device={device}
          selectedId={selectedId}
          showFrameMeta={false}
          onSelectBlock={(id) => {
            setSelectedId(id);
            postToEditor({ type: 'SELECT_ELEMENT', projectId: project.id, blockId: id });
          }}
          onInsertBlock={(type, index, parentId) => {
            postToEditor({
              type: 'REQUEST_ELEMENT_INSERT',
              projectId: project.id,
              blockType: type,
              index,
              parentId,
            });
          }}
          onUpdateBlockProp={(id, patch) => {
            const propsPatch = patch.props as Record<string, unknown> | undefined;
            if (!propsPatch) return;
            for (const [propKey, value] of Object.entries(propsPatch)) {
              if (typeof value === 'string') {
                postToEditor({
                  type: 'UPDATE_ELEMENT_CONTENT',
                  projectId: project.id,
                  blockId: id,
                  propKey,
                  value,
                  revision: revisionRef.current < 0 ? 0 : revisionRef.current,
                });
              }
            }
          }}
          onMoveBlock={(id, toIndex, targetParentId) => {
            postToEditor({
              type: 'REQUEST_ELEMENT_MOVE',
              projectId: project.id,
              blockId: id,
              toIndex,
              targetParentId,
            });
          }}
          onDuplicateBlock={(id) => {
            postToEditor({ type: 'REQUEST_ELEMENT_DUPLICATE', projectId: project.id, blockId: id });
          }}
          onRemoveBlock={(id) => {
            postToEditor({ type: 'REQUEST_ELEMENT_DELETE', projectId: project.id, blockId: id });
          }}
        />
      </CanvasRuntimeErrorBoundary>
    </div>
  );
}
