"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BlockType, EditorComponent, PreviewDevice, SiteProject } from '@/lib/editor-types';
import { findPage } from '@/lib/editor-data';
import { updateBlock as updateBlockInTree } from '@/lib/block-tree';
import { getActiveEditorBlocks, normalizeIncomingProject } from '@/editor/store/editor-store';
import { sanitizeCssColor, sanitizeCssValue } from '@/lib/sanitize';
import {
  makeBridgeEnvelope,
  parseEditorToCanvasMessage,
} from '@/editor/bridge/canvas-bridge';
import { isEditableEventTarget, matchShortcutAction } from '@/editor/canvas/shortcuts/shortcut-registry';
import type { DragSourcePayload } from '@/editor/canvas/drag-drop/drop-target-engine';
import type { InteractivePseudoState, StylePseudoState, StyleRecord } from '@/editor/styles/types/style-types';
import { isBaseBreakpointId } from '@/editor/responsive/breakpoints/breakpoint-engine';
import { scanRenderedResponsiveDiagnostics } from '@/editor/responsive/diagnostics/responsive-diagnostics';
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

interface PreviewStyleOverride {
  blockId: string;
  device: string;
  pseudoState?: StylePseudoState;
  classId?: string;
  stylePatch: Record<string, string | number>;
}

function applyPreviewOverride(
  blocks: EditorComponent[],
  override: PreviewStyleOverride | null
): EditorComponent[] {
  if (!override) return blocks;
  return updateBlockInTree(blocks, override.blockId, {});
}

export function CanvasRuntime() {
  const [sessionId, setSessionId] = useState<string>('');
  const [project, setProject] = useState<SiteProject | null>(null);
  const [activeVariant, setActiveVariant] = useState<'A' | 'B'>('A');
  const [activeLang, setActiveLang] = useState<string>('en');
  const [device, setDevice] = useState<PreviewDevice>('desktop');
  const [breakpointId, setBreakpointId] = useState<string>('desktop');
  const [useMediaQueries, setUseMediaQueries] = useState<boolean>(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [interactionDisabled, setInteractionDisabled] = useState(false);
  const [activeDragSource, setActiveDragSource] = useState<DragSourcePayload | null>(null);
  const [previewOverride, setPreviewOverride] = useState<PreviewStyleOverride | null>(null);
  const [forcedPseudoState, setForcedPseudoState] = useState<StylePseudoState>('normal');
  const [editingComponentId, setEditingComponentId] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const revisionRef = useRef<number>(-1);
  const sessionRef = useRef<string>('');
  const projectRef = useRef<SiteProject | null>(null);
  projectRef.current = project;
  const activeBlocksRef = useRef<EditorComponent[]>([]);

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

  const postToEditor = useCallback((payload: Record<string, unknown>) => {
    if (typeof window === 'undefined' || !sessionRef.current || !window.parent || window.parent === window) {
      return;
    }
    window.parent.postMessage(
      makeBridgeEnvelope(sessionRef.current, payload),
      window.location.origin
    );
  }, []);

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
          setBreakpointId(msg.breakpointId ?? msg.device);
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
          setPreviewOverride(null);
          setProject(normalized.project);
          setActiveVariant(msg.activeVariant);
          setActiveLang(msg.activeLang);
          setDevice(msg.device);
          if (msg.breakpointId) setBreakpointId(msg.breakpointId);
          setSelectedId(msg.selectedId);
          setSelectedIds(msg.selectedIds ?? (msg.selectedId ? [msg.selectedId] : []));
          setEditingComponentId(msg.editingComponentId ?? null);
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
          setBreakpointId(msg.breakpointId ?? msg.device);
          return;

        case 'UPDATE_VIEWPORT':
          if (projectRef.current?.id !== msg.projectId) return;
          setBreakpointId(msg.breakpointId);
          return;

        case 'UPDATE_BREAKPOINT_CONTEXT':
          if (projectRef.current?.id !== msg.projectId) return;
          setBreakpointId(msg.breakpointId);
          if (msg.useMediaQueries !== undefined) {
            setUseMediaQueries(msg.useMediaQueries);
          }
          return;

        case 'REQUEST_RESPONSIVE_DIAGNOSTICS': {
          if (projectRef.current?.id !== msg.projectId || !rootRef.current) return;
          const report = scanRenderedResponsiveDiagnostics({
            doc: document,
            rootEl: rootRef.current,
            project: projectRef.current,
            blocks: activeBlocksRef.current,
            breakpointId: msg.breakpointId,
            viewportWidth: msg.viewportWidth,
            viewportHeight: msg.viewportHeight,
          });
          postToEditor({
            type: 'RESPONSIVE_DIAGNOSTICS_RESULT',
            projectId: msg.projectId,
            viewportWidth: report.viewportWidth,
            viewportHeight: report.viewportHeight,
            breakpointId: report.breakpointId,
            breakpointName: report.breakpointName,
            documentScrollWidth: report.documentScrollWidth,
            documentClientWidth: report.documentClientWidth,
            hasGlobalOverflow: report.hasGlobalOverflow,
            diagnostics: report.diagnostics,
          });
          return;
        }

        case 'UPDATE_SELECTION':
          setSelectedId(msg.selectedId);
          setSelectedIds(msg.selectedIds ?? (msg.selectedId ? [msg.selectedId] : []));
          setEditingComponentId(msg.editingComponentId ?? null);
          return;

        case 'UPDATE_HOVER':
          return;

        case 'UPDATE_TOOL':
          setInteractionDisabled(Boolean(msg.interactionDisabled || msg.activeTool === 'hand'));
          return;

        case 'UPDATE_ACTIVE_DRAG':
          setActiveDragSource(
            msg.dragSource
              ? msg.dragSource.kind === 'new'
                ? { kind: 'new', blockType: msg.dragSource.blockType as BlockType }
                : { kind: 'existing', blockId: msg.dragSource.blockId }
              : null
          );
          return;

        case 'PREVIEW_BLOCK_STYLE':
          if (projectRef.current?.id !== msg.projectId) return;
          if (!msg.stylePatch) {
            setPreviewOverride(null);
          } else {
            setPreviewOverride({
              blockId: msg.blockId,
              device: msg.device,
              pseudoState: msg.pseudoState,
              classId: msg.classId,
              stylePatch: msg.stylePatch,
            });
          }
          return;

        case 'UPDATE_STYLE_PREVIEW_STATE':
          if (projectRef.current?.id !== msg.projectId) return;
          setSelectedId(msg.selectedId);
          setForcedPseudoState(msg.pseudoState);
          return;

        case 'REQUEST_MEASUREMENTS':
          return;
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [postToEditor, sessionId]);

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
      if (isEditableEventTarget(event.target)) return;

      const shortcut = matchShortcutAction(event);
      if (!shortcut) return;

      const actionMap: Record<string, string> = {
        'edit.undo': 'undo',
        'edit.redo': 'redo',
        'file.save': 'save',
        'edit.escape': 'escape',
        'edit.delete': 'delete',
        'edit.duplicate': 'duplicate',
        'edit.copy': 'copy',
        'edit.paste': 'paste',
        'tool.select': 'tool_select',
        'tool.hand': 'tool_hand',
        'zoom.fit': 'fit',
        'zoom.in': 'zoom_in',
        'zoom.out': 'zoom_out',
        'zoom.reset': 'zoom_reset',
        'edit.moveUp': 'move_up',
        'edit.moveDown': 'move_down',
        'help.shortcuts': 'help',
      };
      const mapped = actionMap[shortcut];
      if (!mapped) return;
      event.preventDefault();
      postToEditor({ type: 'KEY_ACTION', projectId: pid, action: mapped });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [postToEditor, sessionId]);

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
  }, [sessionId, project, device, breakpointId, previewOverride, postToEditor]);

  const activePage = useMemo(
    () => (project ? findPage(project, project.activePageId) : null),
    [project]
  );

  const effectiveProject = useMemo(() => {
    if (!project || !previewOverride?.classId) return project;
    return {
      ...project,
      styleClasses: (project.styleClasses || []).map((cls) => {
        if (cls.id !== previewOverride.classId) return cls;
        const ps = previewOverride.pseudoState || 'normal';
        if (ps === 'normal') {
          if (isBaseBreakpointId(previewOverride.device)) {
            return { ...cls, styles: { ...cls.styles, ...previewOverride.stylePatch } };
          }
          return {
            ...cls,
            responsive: {
              ...(cls.responsive || {}),
              [previewOverride.device]: {
                ...(cls.responsive?.[previewOverride.device] || {}),
                ...previewOverride.stylePatch,
              },
            },
          };
        }
        const st = ps as InteractivePseudoState;
        if (isBaseBreakpointId(previewOverride.device)) {
          return {
            ...cls,
            states: {
              ...(cls.states || {}),
              [st]: { ...(cls.states?.[st] || {}), ...previewOverride.stylePatch },
            },
          };
        }
        return {
          ...cls,
          responsiveStates: {
            ...(cls.responsiveStates || {}),
            [previewOverride.device]: {
              ...(cls.responsiveStates?.[previewOverride.device] || {}),
              [st]: { ...(cls.responsiveStates?.[previewOverride.device]?.[st] || {}), ...previewOverride.stylePatch },
            },
          },
        };
      }),
    };
  }, [project, previewOverride]);

  const activeBlocks = useMemo(() => {
    if (!effectiveProject) return [];
    const base = getActiveEditorBlocks(effectiveProject, { activeVariant, editingComponentId });
    if (!previewOverride || previewOverride.classId) return base;
    const ps = previewOverride.pseudoState || 'normal';
    const patchTree = (list: EditorComponent[]): EditorComponent[] =>
      list.map((item) => {
        if (item.id === previewOverride.blockId) {
          if (ps !== 'normal') {
            const st = ps as InteractivePseudoState;
            const prevStates = item.stateStyles || {};
            if (isBaseBreakpointId(previewOverride.device)) {
              return {
                ...item,
                stateStyles: {
                  ...prevStates,
                  [st]: { ...(prevStates[st] || {}), ...previewOverride.stylePatch } as StyleRecord,
                },
              };
            }
            const devStates = prevStates.responsive?.[previewOverride.device] || {};
            return {
              ...item,
              stateStyles: {
                ...prevStates,
                responsive: {
                  ...(prevStates.responsive || {}),
                  [previewOverride.device]: {
                    ...devStates,
                    [st]: { ...(devStates[st] || {}), ...previewOverride.stylePatch } as StyleRecord,
                  },
                },
              },
            };
          }
          if (isBaseBreakpointId(previewOverride.device)) {
            return { ...item, styles: { ...item.styles, ...previewOverride.stylePatch } };
          }
          const resp = item.responsive || {};
          return {
            ...item,
            responsive: {
              ...resp,
              [previewOverride.device]: {
                ...(resp[previewOverride.device] || {}),
                ...previewOverride.stylePatch,
              },
            },
          };
        }
        if (item.children?.length) {
          return { ...item, children: patchTree(item.children) };
        }
        return item;
      });
    return patchTree(base);
  }, [effectiveProject, activeVariant, editingComponentId, previewOverride]);

  activeBlocksRef.current = activeBlocks;

  const handleStageMeasure = useCallback(
    (stageWidth: number, stageHeight: number, rects: Record<string, { left: number; top: number; right: number; bottom: number; width: number; height: number }>) => {
      const pid = projectRef.current?.id;
      if (!pid) return;
      postToEditor({
        type: 'ELEMENT_GEOMETRY_UPDATE',
        projectId: pid,
        revision: revisionRef.current < 0 ? 0 : revisionRef.current,
        stageWidth,
        stageHeight,
        rects,
      });
    },
    [postToEditor]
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

  // Keep tree helper import used cleanly if needed
  void applyPreviewOverride;

  return (
    <div ref={rootRef} style={themeVars} className="min-h-screen bg-transparent">
      <CanvasRuntimeErrorBoundary
        onErrorReport={(message) => postToEditor({ type: 'RUNTIME_ERROR', message })}
      >
        <CanvasSurface
          project={effectiveProject || project}
          activePage={activePage}
          activeBlocks={activeBlocks}
          activeVariant={activeVariant}
          activeLang={activeLang}
          device={device}
          breakpointId={breakpointId}
          useMediaQueries={useMediaQueries}
          selectedId={selectedId}
          selectedIds={selectedIds}
          forcedPseudoState={forcedPseudoState}
          editingComponentId={editingComponentId}
          showFrameMeta={false}
          useExternalOverlays
          interactionDisabled={interactionDisabled}
          activeDragSource={activeDragSource}
          onSelectBlock={(id, mods) => {
            setSelectedId(id);
            postToEditor({
              type: 'SELECT_ELEMENT',
              projectId: project.id,
              blockId: id,
              shiftKey: mods?.shiftKey,
              ctrlKey: mods?.ctrlKey,
              metaKey: mods?.metaKey,
            });
          }}
          onHoverBlock={(id) => {
            postToEditor({ type: 'HOVER_ELEMENT', projectId: project.id, blockId: id });
          }}
          onContextMenuBlock={(blockId, clientX, clientY) => {
            postToEditor({
              type: 'CONTEXT_MENU_REQUEST',
              projectId: project.id,
              blockId,
              clientX,
              clientY,
            });
          }}
          onDropTargetChange={(target, clientX, clientY) => {
            postToEditor({
              type: 'DROP_TARGET_CHANGED',
              projectId: project.id,
              target,
              clientX,
              clientY,
            });
          }}
          onStageMeasure={handleStageMeasure}
          onInsertBlock={(type, index, parentId) => {
            postToEditor({
              type: 'REQUEST_ELEMENT_INSERT',
              projectId: project.id,
              blockType: type,
              index,
              parentId,
              interactionId: `ins_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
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
              interactionId: `mov_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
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
