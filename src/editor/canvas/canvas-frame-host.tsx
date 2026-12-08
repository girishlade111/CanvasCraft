"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw, Shield } from 'lucide-react';
import {
  createBridgeSessionToken,
  makeBridgeEnvelope,
  parseCanvasToEditorMessage,
} from '@/editor/bridge/canvas-bridge';
import {
  useActiveBlocks,
  useActivePage,
  useEditorActions,
  useEditorDevice,
  useEditorSelector,
  useProjectState,
  useSelectedId,
} from '@/editor/selectors/use-editor-selectors';
import type { BlockType } from '@/lib/editor-types';
import { CanvasSurface } from './canvas-surface';

export function CanvasFrameHost() {
  const project = useProjectState();
  const activePage = useActivePage();
  const activeBlocks = useActiveBlocks();
  const device = useEditorDevice();
  const selectedId = useSelectedId();
  const activeVariant = useEditorSelector((s) => s.ui.activeVariant);
  const activeLang = useEditorSelector((s) => s.ui.activeLang);
  const actions = useEditorActions();

  const [sessionId, setSessionId] = useState<string>('');
  const [runtimeReady, setRuntimeReady] = useState(false);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [compatibilityFallback, setCompatibilityFallback] = useState(false);
  const [frameHeight, setFrameHeight] = useState(640);

  useEffect(() => {
    setSessionId(createBridgeSessionToken());
  }, []);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const revisionRef = useRef(0);
  const selectedIdRef = useRef<string | null>(selectedId);
  selectedIdRef.current = selectedId;

  const projectIdRef = useRef(project.id);
  projectIdRef.current = project.id;

  const postToCanvas = useCallback(
    (payload: Record<string, unknown>) => {
      if (!sessionId) return;
      const win = iframeRef.current?.contentWindow;
      if (!win || typeof window === 'undefined') return;
      win.postMessage(makeBridgeEnvelope(sessionId, payload), window.location.origin);
    },
    [sessionId]
  );

  // Handshake timeout safety: if isolated iframe fails to reply, allow instant recovery
  useEffect(() => {
    if (!sessionId || compatibilityFallback || runtimeReady) return;
    const timer = window.setTimeout(() => {
      setRuntimeError('Isolated canvas runtime timed out waiting for handshake.');
    }, 12000);
    return () => window.clearTimeout(timer);
  }, [compatibilityFallback, runtimeReady, sessionId]);

  // Listen for Canvas -> Editor messages via strict source/origin/session validation
  useEffect(() => {
    if (!sessionId || compatibilityFallback || typeof window === 'undefined') return;

    const onMessage = (event: MessageEvent) => {
      const iframeWindow = iframeRef.current?.contentWindow;
      const msg = parseCanvasToEditorMessage(event, {
        expectedSessionId: sessionId,
        expectedOrigin: window.location.origin,
        expectedSource: iframeWindow,
        expectedProjectId: projectIdRef.current,
      });
      if (!msg) return;

      switch (msg.type) {
        case 'RUNTIME_READY':
          setRuntimeReady(true);
          setRuntimeError(null);
          return;

        case 'RUNTIME_ERROR':
          setRuntimeError(msg.message);
          return;

        case 'CONTENT_SIZE_CHANGED':
          setFrameHeight(Math.max(540, Math.min(20_000, Math.ceil(msg.height))));
          return;

        case 'SELECT_ELEMENT':
          actions.selectBlock(msg.blockId);
          return;

        case 'HOVER_ELEMENT':
          actions.setHoveredId(msg.blockId);
          return;

        case 'UPDATE_ELEMENT_CONTENT':
          actions.updateBlockProps(msg.blockId, { [msg.propKey]: msg.value });
          return;

        case 'REQUEST_ELEMENT_INSERT':
          actions.addBlock(msg.blockType as BlockType, msg.index, msg.parentId);
          return;

        case 'REQUEST_ELEMENT_MOVE':
          actions.moveBlock(msg.blockId, msg.toIndex, msg.targetParentId);
          return;

        case 'REQUEST_ELEMENT_DELETE':
          actions.removeBlock(msg.blockId);
          return;

        case 'REQUEST_ELEMENT_DUPLICATE':
          actions.duplicateBlock(msg.blockId);
          return;

        case 'KEY_ACTION':
          if (msg.action === 'save') void actions.saveNow();
          else if (msg.action === 'undo') actions.undo();
          else if (msg.action === 'redo') actions.redo();
          else if (msg.action === 'escape') actions.selectBlock(null);
          else if (msg.action === 'delete' && selectedIdRef.current) {
            actions.removeBlock(selectedIdRef.current);
          }
          return;
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [actions, compatibilityFallback, sessionId]);

  // Synchronize document snapshots ONLY after runtime is ready
  useEffect(() => {
    if (compatibilityFallback || !runtimeReady) return;
    revisionRef.current += 1;
    postToCanvas({
      type: 'LOAD_DOCUMENT',
      projectId: project.id,
      revision: revisionRef.current,
      project,
      activeVariant,
      activeLang,
      device,
      selectedId: selectedIdRef.current,
    });
  }, [activeLang, activeVariant, compatibilityFallback, device, postToCanvas, project, runtimeReady]);

  // Synchronize focused UI-only selection updates without retransmitting the entire document
  useEffect(() => {
    if (compatibilityFallback || !runtimeReady) return;
    postToCanvas({ type: 'UPDATE_SELECTION', selectedId });
  }, [compatibilityFallback, postToCanvas, runtimeReady, selectedId]);

  useEffect(() => {
    if (compatibilityFallback || !runtimeReady) return;
    postToCanvas({ type: 'UPDATE_DEVICE', device });
  }, [compatibilityFallback, device, postToCanvas, runtimeReady]);

  const reloadIsolatedCanvas = () => {
    setRuntimeReady(false);
    setRuntimeError(null);
    setCompatibilityFallback(false);
    setSessionId(createBridgeSessionToken());
  };

  const width = device === 'desktop' ? undefined : device === 'tablet' ? 768 : 390;
  const frameSrc = useMemo(
    () => (sessionId ? `/editor/canvas-frame?session=${encodeURIComponent(sessionId)}` : ''),
    [sessionId]
  );

  return (
    <div className="min-h-full px-4 py-5">
      <div className="mx-auto w-full" style={{ maxWidth: width }}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="ui-mono text-[11px] text-subtle">
            site / {activePage.slug} {activePage.abTest?.enabled ? `(Variant ${activeVariant})` : ''} [
            {activeLang.toUpperCase()}]
          </span>
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1 rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] text-subtle"
              title="Isolated CSS/DOM viewport via dedicated canvas runtime route and typed postMessage bridge (same-origin workspace compatibility)"
            >
              <Shield className="h-3 w-3 text-brand" />
              {compatibilityFallback ? 'Compatibility Canvas' : runtimeReady ? 'Isolated Viewport' : 'Connecting...'}
            </span>
            <button
              type="button"
              onClick={() => setCompatibilityFallback((prev) => !prev)}
              className="rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] text-subtle hover:text-ink"
              title="Toggle between isolated iframe canvas and inline compatibility fallback"
            >
              {compatibilityFallback ? 'Use Isolated Frame' : 'Inline Fallback'}
            </button>
            <span className="ui-mono num text-[11px] text-subtle">
              {activeBlocks.length} blocks | {device} | Double-click text to edit
            </span>
          </div>
        </div>

        {runtimeError && !compatibilityFallback && (
          <div
            role="alert"
            className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] text-amber-950"
          >
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {runtimeError}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={reloadIsolatedCanvas}
                className="inline-flex items-center gap-1 rounded border border-amber-400 bg-white px-2 py-1 text-[11px] font-medium hover:bg-amber-100"
              >
                <RefreshCw className="h-3 w-3" /> Reload Canvas
              </button>
              <button
                type="button"
                onClick={() => setCompatibilityFallback(true)}
                className="rounded border border-amber-400 bg-amber-700 px-2 py-1 text-[11px] font-medium text-white hover:bg-amber-800"
              >
                Use Inline Compatibility Mode
              </button>
            </div>
          </div>
        )}

        {compatibilityFallback ? (
          <div>
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={reloadIsolatedCanvas}
                className="text-[11px] text-brand underline"
              >
                Restore isolated iframe viewport
              </button>
            </div>
            <CanvasSurface
              project={project}
              activePage={activePage}
              activeBlocks={activeBlocks}
              activeVariant={activeVariant}
              activeLang={activeLang}
              device={device}
              selectedId={selectedId}
              showFrameMeta={false}
              onSelectBlock={actions.selectBlock}
              onInsertBlock={actions.addBlock}
              onUpdateBlockProp={actions.updateBlock}
              onMoveBlock={actions.moveBlock}
              onDuplicateBlock={actions.duplicateBlock}
              onRemoveBlock={actions.removeBlock}
            />
          </div>
        ) : !frameSrc ? (
          <div className="flex min-h-[540px] items-center justify-center rounded-xl border border-line/70 bg-surface text-[13px] text-subtle">
            Initializing isolated canvas viewport...
          </div>
        ) : (
          <iframe
            ref={iframeRef}
            key={sessionId}
            src={frameSrc}
            title="CanvasCraft Isolated Canvas"
            onLoad={() =>
              postToCanvas({
                type: 'INITIALIZE_RUNTIME',
                projectId: projectIdRef.current,
                device,
              })
            }
            style={{ width: '100%', height: frameHeight, minHeight: 540 }}
            className="block w-full rounded-xl border border-line/70 bg-transparent transition-[max-width] duration-150"
          />
        )}
      </div>
    </div>
  );
}
