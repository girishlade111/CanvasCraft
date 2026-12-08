"use client";

import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Columns2, RotateCw, X } from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';
import { findPage } from '@/lib/editor-data';
import {
  DEVICE_PRESETS,
  clampViewportHeight,
  clampViewportWidth,
} from '@/editor/responsive/presets/device-presets';
import {
  getProjectBreakpoints,
  resolveActiveBreakpointForWidth,
} from '@/editor/responsive/breakpoints/breakpoint-engine';
import {
  useCanvasViewport,
  useEditorSelector,
} from '@/editor/selectors/use-editor-selectors';

interface CompareSlot {
  id: string;
  label: string;
  width: number;
  height: number;
}

const COMPARE_SLOTS: CompareSlot[] = [
  { id: 'desktop', label: 'Desktop (1280px)', width: 1280, height: 800 },
  { id: 'tablet', label: 'Tablet (768px)', width: 768, height: 1024 },
  { id: 'mobile', label: 'Mobile (390px)', width: 390, height: 844 },
];

export default function Preview() {
  const context = useContext(EditorContext);
  const storeViewport = useCanvasViewport();
  const activeVariant = useEditorSelector((s) => s.ui.activeVariant);

  const [pageId, setPageId] = useState(() => context?.activePage.id ?? '');
  const [width, setWidth] = useState(() => storeViewport.viewportWidth || 1280);
  const [height, setHeight] = useState(() => storeViewport.viewportHeight || 800);
  const [heightMode, setHeightMode] = useState<'auto' | 'fixed'>(storeViewport.viewportHeightMode);
  const [compareMode, setCompareMode] = useState(false);

  const sessionBase = useMemo(
    () => `prev-${Math.random().toString(36).slice(2, 10)}`,
    []
  );
  const iframeRefs = useRef<Map<string, HTMLIFrameElement>>(new Map());
  const readySessionsRef = useRef<Set<string>>(new Set());

  const project = context?.project ?? null;
  const page = project ? findPage(project, pageId) : null;
  const activePageId = page?.id || pageId;
  const activeLang = context?.activeLang || project?.languages?.defaultLang || 'en';

  const breakpoints = useMemo(() => getProjectBreakpoints(project), [project]);
  const detectedBp = useMemo(
    () => resolveActiveBreakpointForWidth(breakpoints, width),
    [breakpoints, width]
  );

  const postSyncToSession = useCallback(
    (sid: string) => {
      if (!project || typeof window === 'undefined') return;
      const frame = iframeRefs.current.get(sid);
      if (!frame?.contentWindow) return;
      frame.contentWindow.postMessage(
        {
          type: 'CC_PREVIEW_SYNC',
          sessionId: sid,
          project,
          pageId: activePageId,
          variant: activeVariant,
          lang: activeLang,
        },
        window.location.origin
      );
    },
    [activeLang, activePageId, activeVariant, project]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; sessionId?: string; pageId?: string } | null;
      if (!data?.sessionId || !data.sessionId.startsWith(sessionBase)) return;
      if (data.type === 'CC_PREVIEW_READY') {
        readySessionsRef.current.add(data.sessionId);
        postSyncToSession(data.sessionId);
      } else if (data.type === 'CC_PREVIEW_PAGE_CHANGE' && data.pageId) {
        setPageId(data.pageId);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [postSyncToSession, sessionBase]);

  useEffect(() => {
    readySessionsRef.current.forEach((sid) => {
      postSyncToSession(sid);
    });
  }, [postSyncToSession, compareMode]);

  if (!context || !project || !page) return null;
  const { setPreview, setActiveLang } = context;

  const setFrameRef = (sid: string) => (el: HTMLIFrameElement | null) => {
    if (el) {
      iframeRefs.current.set(sid, el);
    } else {
      iframeRefs.current.delete(sid);
      readySessionsRef.current.delete(sid);
    }
  };

  const applyClamped = (nextW: number, nextH: number) => {
    setWidth(clampViewportWidth(nextW));
    setHeight(clampViewportHeight(nextH));
  };

  const singleSid = `${sessionBase}-single`;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ground">
      {/* Top Preview Controls */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface px-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setPreview(false)}
            aria-label="Close preview"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-line text-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
          <span className="truncate text-[13px] font-medium text-ink">
            Preview: {project.name}
          </span>
        </div>

        {/* Page Switcher */}
        <div className="flex max-w-[30%] items-center gap-1 overflow-auto">
          {project.pages.map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              onClick={() => setPageId(candidate.id)}
              className={`h-7 shrink-0 rounded-md px-2 text-[11px] ${
                candidate.id === page.id ? 'bg-ink text-white' : 'text-subtle hover:bg-raised'
              }`}
            >
              {candidate.name}
            </button>
          ))}
        </div>

        {/* Viewport & Compare Controls */}
        <div className="flex shrink-0 items-center gap-1.5">
          {project.languages.enabledLangs.length > 1 && (
            <div className="flex items-center rounded-md border border-line bg-raised p-0.5">
              {project.languages.enabledLangs.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setActiveLang(code)}
                  className={`rounded px-2 py-0.5 text-[11px] uppercase ${
                    activeLang === code ? 'bg-surface font-semibold text-ink' : 'text-subtle'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          )}

          {!compareMode && (
            <>
              <select
                aria-label="Preview device preset"
                value={
                  DEVICE_PRESETS.find((p) => p.width === width && p.height === height)?.id || ''
                }
                onChange={(e) => {
                  const found = DEVICE_PRESETS.find((p) => p.id === e.target.value);
                  if (found) applyClamped(found.width, found.height);
                }}
                className="h-7 rounded border border-line bg-surface px-1.5 text-[11px] text-ink"
              >
                <option value="">Custom</option>
                {DEVICE_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name} ({preset.width}x{preset.height})
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 text-[11px]">
                <input
                  aria-label="Preview width"
                  type="number"
                  min={240}
                  max={3840}
                  value={width}
                  onChange={(e) => applyClamped(Number(e.target.value) || width, height)}
                  className="h-7 w-14 rounded border border-line bg-surface px-1.5 text-center font-mono text-[11px] text-ink"
                />
                <span className="text-subtle">x</span>
                <input
                  aria-label="Preview height"
                  type="number"
                  min={240}
                  max={2400}
                  value={height}
                  onChange={(e) => applyClamped(width, Number(e.target.value) || height)}
                  className="h-7 w-14 rounded border border-line bg-surface px-1.5 text-center font-mono text-[11px] text-ink"
                />
              </div>

              <button
                type="button"
                onClick={() => setHeightMode((m) => (m === 'auto' ? 'fixed' : 'auto'))}
                className={`h-7 rounded border px-2 text-[10px] font-medium ${
                  heightMode === 'fixed'
                    ? 'border-brand bg-soft text-brand'
                    : 'border-line text-subtle hover:text-ink'
                }`}
              >
                {heightMode === 'fixed' ? 'Fixed H' : 'Auto H'}
              </button>

              <button
                type="button"
                title="Swap width and height"
                aria-label="Toggle orientation"
                onClick={() => applyClamped(height, width)}
                className="flex h-7 w-7 items-center justify-center rounded border border-line text-subtle hover:text-ink"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>

              <span className="rounded bg-soft px-2 py-0.5 text-[10px] font-medium text-brand">
                {detectedBp.isBase ? 'Desktop (Base)' : detectedBp.breakpoint?.name || detectedBp.id}
              </span>
            </>
          )}

          <button
            type="button"
            onClick={() => setCompareMode((v) => !v)}
            aria-pressed={compareMode}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-medium ${
              compareMode
                ? 'border-brand bg-brand text-white'
                : 'border-line bg-surface text-ink hover:bg-raised'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            Compare Viewports
          </button>
        </div>
      </div>

      {/* Preview Stage */}
      {!compareMode ? (
        <div className="flex-1 overflow-auto p-6">
          <div
            className="mx-auto transition-[width] duration-150"
            style={{ width: `${width}px` }}
          >
            <iframe
              ref={setFrameRef(singleSid)}
              src={`/editor/preview-frame?session=${encodeURIComponent(singleSid)}`}
              title={`Responsive preview (${width}x${height})`}
              onLoad={() => {
                readySessionsRef.current.add(singleSid);
                postSyncToSession(singleSid);
              }}
              className="block w-full rounded-xl bg-white shadow-2xl ring-1 ring-line"
              style={{
                width: `${width}px`,
                height: heightMode === 'fixed' ? `${height}px` : 'calc(100vh - 96px)',
              }}
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-1 gap-4 overflow-auto p-5">
          {COMPARE_SLOTS.map((slot) => {
            const sid = `${sessionBase}-${slot.id}`;
            const bp = resolveActiveBreakpointForWidth(breakpoints, slot.width);
            return (
              <div key={slot.id} className="flex shrink-0 flex-col gap-2">
                <div className="flex items-center justify-between rounded-lg border border-line bg-surface px-3 py-1.5 text-[11px]">
                  <span className="font-medium text-ink">{slot.label}</span>
                  <span className="rounded bg-soft px-1.5 py-0.5 text-[10px] text-brand">
                    {bp.isBase ? 'Desktop Base' : bp.breakpoint?.name || bp.id}
                  </span>
                </div>
                <iframe
                  ref={setFrameRef(sid)}
                  src={`/editor/preview-frame?session=${encodeURIComponent(sid)}`}
                  title={slot.label}
                  onLoad={() => {
                    readySessionsRef.current.add(sid);
                    postSyncToSession(sid);
                  }}
                  className="block rounded-xl bg-white shadow-lg ring-1 ring-line"
                  style={{
                    width: `${slot.width}px`,
                    height: 'calc(100vh - 140px)',
                  }}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
