"use client";

import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BlockType, EditorComponent, PreviewDevice } from '@/lib/editor-types';
import { useToast } from '@/hooks/use-toast';
import {
  createBridgeSessionToken,
  makeBridgeEnvelope,
  parseCanvasToEditorMessage,
} from '@/editor/bridge/canvas-bridge';
import {
  useActiveBlocks,
  useActiveBreakpointId,
  useActivePage,
  useActiveStylePseudoState,
  useCanvasViewport,
  useEditorActions,
  useEditorDevice,
  useEditorSelector,
  useHoveredId,
  useLiveStylePreview,
  useProjectBreakpoints,
  useProjectState,
  useSelectedId,
  useSelectedIds,
} from '@/editor/selectors/use-editor-selectors';
import {
  getBreakpointLabel,
  isBaseBreakpointId,
} from '@/editor/responsive/breakpoints/breakpoint-engine';
import {
  clampViewportHeight,
  clampViewportWidth,
} from '@/editor/responsive/presets/device-presets';
import { ResponsiveRuler } from './viewport/responsive-ruler';
import { BreakpointManagerDialog } from '@/editor/inspector/responsive/breakpoint-manager/breakpoint-manager-dialog';
import { findBlock, updateBlock as updateBlockInTree } from '@/lib/block-tree';
import { blockRegistry } from '@/editor/registry';
import {
  clientPointToWorkspace,
  normalizeRect,
  rectFromPoints,
  scaleDeltaByZoom,
  stageRectToWorkspaceRect,
  workspaceRectToStageRect,
  type Point,
  type Rect,
} from './geometry/canvas-geometry';
import {
  clampPan,
  computeFitToScreen,
  computeStageLogicalWidth,
  stepZoom,
  zoomAtPoint,
} from './viewport/viewport-state';
import {
  collectMarqueeMatches,
  findParentBlockId,
  isBlockLocked,
  isBlockOrAncestorLocked,
} from './selection/selection-engine';
import {
  getEffectiveResizeCapability,
  type BlockResizeCapability,
  type ResizeHandle,
} from './resize/resize-capabilities';
import { buildResizeStylePatch, computeResizedDimensions } from './resize/resize-engine';
import {
  computeResizeSnap,
  computeSpacingMeasurements,
  type GuideLine,
  type SpacingMeasurement,
} from './snapping/snap-engine';
import {
  resolveDropTarget,
  type DropTargetDescriptor,
} from './drag-drop/drop-target-engine';
import {
  getActiveDragSession,
  setActiveDragSession,
  subscribeActiveDragSession,
  type ActiveDragSession,
} from './drag-drop/drag-session';
import {
  copyBlocksToClipboard,
  copyBlockStylesToClipboard,
  hasClipboardBlocks,
  hasClipboardStyles,
  resolveClipboardBlocksPaste,
  resolveClipboardStylesForTarget,
} from './clipboard/block-clipboard';
import {
  isEditableEventTarget,
  matchShortcutAction,
  type EditorShortcutId,
} from './shortcuts/shortcut-registry';
import { CanvasSurface } from './canvas-surface';
import { CanvasToolbar, RuntimeErrorBanner } from './toolbar/canvas-toolbar';
import { FloatingElementToolbar } from './toolbar/floating-element-toolbar';
import { CanvasOverlays, type ActiveResizeVisual } from './overlays/canvas-overlays';
import { ElementContextMenu, type ElementContextMenuState } from './overlays/element-context-menu';

interface ResizeSessionState {
  blockId: string;
  handle: ResizeHandle;
  startClientX: number;
  startClientY: number;
  startRect: Rect;
  parentRect: Rect | null;
  siblingRects: Rect[];
  capability: BlockResizeCapability;
  breakpointId: string;
  projectId: string;
  pageId: string;
}

interface ViewportResizeSessionState {
  edge: 'left' | 'right' | 'bottom';
  startClientX: number;
  startClientY: number;
  startWidth: number;
  startHeight: number;
}

function getSiblingsAndIndex(
  blocks: EditorComponent[],
  targetId: string,
  parentId: string | null = null
): { parentId: string | null; siblings: EditorComponent[]; index: number } | null {
  for (let i = 0; i < blocks.length; i += 1) {
    if (blocks[i].id === targetId) {
      return { parentId, siblings: blocks, index: i };
    }
    if (blocks[i].children?.length) {
      const nested = getSiblingsAndIndex(blocks[i].children!, targetId, blocks[i].id);
      if (nested) return nested;
    }
  }
  return null;
}

export function CanvasFrameHost() {
  const project = useProjectState();
  const activePage = useActivePage();
  const activeBlocks = useActiveBlocks();
  const blockIndex = useEditorSelector((s) => s.document.blockIndex);
  const device = useEditorDevice();
  const activeBreakpointId = useActiveBreakpointId();
  const breakpoints = useProjectBreakpoints();
  const selectedId = useSelectedId();
  const selectedIds = useSelectedIds();
  const hoveredId = useHoveredId();
  const viewport = useCanvasViewport();
  const activeVariant = useEditorSelector((s) => s.ui.activeVariant);
  const activeLang = useEditorSelector((s) => s.ui.activeLang);
  const editingComponentId = useEditorSelector((s) => s.ui.editingComponentId ?? null);
  const activeStylePseudoState = useActiveStylePseudoState();
  const liveStylePreview = useLiveStylePreview();
  const actions = useEditorActions();
  const { toast } = useToast();

  const [sessionId, setSessionId] = useState<string>('');
  const [runtimeReady, setRuntimeReady] = useState(false);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [compatibilityFallback, setCompatibilityFallback] = useState(false);
  const [frameHeight, setFrameHeight] = useState(640);
  const [stageWidth, setStageWidth] = useState(960);
  const [rectsById, setRectsById] = useState<Record<string, Rect>>({});
  const [workspaceSize, setWorkspaceSize] = useState<{ width: number; height: number }>({
    width: 960,
    height: 680,
  });

  const [spaceHeld, setSpaceHeld] = useState(false);
  const [altHeld, setAltHeld] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [breakpointManagerOpen, setBreakpointManagerOpen] = useState(false);
  const [viewportResizing, setViewportResizing] = useState<{ width: number; height: number } | null>(null);
  const [contextMenu, setContextMenu] = useState<ElementContextMenuState | null>(null);
  const [activeResize, setActiveResize] = useState<ActiveResizeVisual | null>(null);
  const [activeGuides, setActiveGuides] = useState<GuideLine[]>([]);
  const [dropTarget, setDropTarget] = useState<DropTargetDescriptor | null>(null);
  const [dragSession, setDragSession] = useState<ActiveDragSession | null>(() => getActiveDragSession());
  const [dragPointer, setDragPointer] = useState<Point | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<Rect | null>(null);
  const [inlinePreviewStyle, setInlinePreviewStyle] = useState<{
    blockId: string;
    device: string;
    stylePatch: Record<string, string | number>;
  } | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const stageSlotRef = useRef<HTMLDivElement | null>(null);
  const revisionRef = useRef(0);
  const processedInteractionIdsRef = useRef<Set<string>>(new Set());
  const panStartRef = useRef<{ clientX: number; clientY: number; panX: number; panY: number } | null>(null);
  const resizeSessionRef = useRef<ResizeSessionState | null>(null);
  const resizeRafRef = useRef<number | null>(null);
  const viewportResizeRef = useRef<ViewportResizeSessionState | null>(null);
  const viewportResizeRafRef = useRef<number | null>(null);
  const marqueeStartRef = useRef<{ startPt: Point; shiftKey: boolean } | null>(null);
  const autoScrollRafRef = useRef<number | null>(null);
  const lastDragClientRef = useRef<Point | null>(null);

  const selectedIdRef = useRef<string | null>(selectedId);
  selectedIdRef.current = selectedId;
  const selectedIdsRef = useRef<string[]>(selectedIds);
  selectedIdsRef.current = selectedIds;
  const projectIdRef = useRef(project.id);
  projectIdRef.current = project.id;
  const activeBlocksRef = useRef(activeBlocks);
  activeBlocksRef.current = activeBlocks;
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const rectsByIdRef = useRef(rectsById);
  rectsByIdRef.current = rectsById;
  const deviceRef = useRef(device);
  deviceRef.current = device;
  const activeBreakpointIdRef = useRef(activeBreakpointId);
  activeBreakpointIdRef.current = activeBreakpointId;
  const activePageIdRef = useRef(activePage.id);
  activePageIdRef.current = activePage.id;

  useEffect(() => {
    setSessionId(createBridgeSessionToken());
  }, []);

  useEffect(() => subscribeActiveDragSession(setDragSession), []);

  // Measure available workspace container dimensions
  useEffect(() => {
    const el = workspaceRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const r = el.getBoundingClientRect();
      setWorkspaceSize({ width: Math.max(320, r.width), height: Math.max(240, r.height) });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const postToCanvas = useCallback(
    (payload: Record<string, unknown>) => {
      if (!sessionId) return;
      const win = iframeRef.current?.contentWindow;
      if (!win || typeof window === 'undefined') return;
      win.postMessage(makeBridgeEnvelope(sessionId, payload), window.location.origin);
    },
    [sessionId]
  );

  // Handshake timeout safety
  useEffect(() => {
    if (!sessionId || compatibilityFallback || runtimeReady) return;
    const timer = window.setTimeout(() => {
      setRuntimeError('Isolated canvas runtime timed out waiting for handshake.');
    }, 12000);
    return () => window.clearTimeout(timer);
  }, [compatibilityFallback, runtimeReady, sessionId]);

  const stageLogicalWidth = viewport.viewportWidth;
  const stageLogicalHeight =
    viewport.viewportHeightMode === 'fixed'
      ? viewport.viewportHeight
      : Math.max(viewport.viewportHeight, frameHeight);

  const handleFitToScreen = useCallback(() => {
    actions.setViewport(
      computeFitToScreen({
        workspaceWidth: workspaceSize.width,
        workspaceHeight: workspaceSize.height,
        contentWidth: stageLogicalWidth,
        contentHeight: stageLogicalHeight,
      })
    );
  }, [actions, stageLogicalHeight, stageLogicalWidth, workspaceSize.height, workspaceSize.width]);

  const executeShortcutAction = useCallback(
    (shortcut: EditorShortcutId) => {
      const currSelectedIds = selectedIdsRef.current;
      const currSelectedId = selectedIdRef.current;
      const blocks = activeBlocksRef.current;

      switch (shortcut) {
        case 'tool.select':
          actions.setActiveTool('select');
          return;
        case 'tool.hand':
          actions.setActiveTool('hand');
          return;
        case 'zoom.in':
          actions.setZoom(stepZoom(viewportRef.current.zoom, 1));
          return;
        case 'zoom.out':
          actions.setZoom(stepZoom(viewportRef.current.zoom, -1));
          return;
        case 'zoom.reset':
          actions.resetViewport();
          return;
        case 'zoom.fit':
          handleFitToScreen();
          return;
        case 'help.shortcuts':
          setShortcutsOpen((prev) => !prev);
          return;
        case 'edit.undo':
          actions.undo();
          return;
        case 'edit.redo':
          actions.redo();
          return;
        case 'file.save':
          void actions.saveNow();
          return;
        case 'edit.duplicate':
          if (currSelectedIds.length > 1) actions.duplicateBlocks(currSelectedIds);
          else if (currSelectedId) actions.duplicateBlock(currSelectedId);
          return;
        case 'edit.copy': {
          const targets = currSelectedIds.length
            ? currSelectedIds.map((id) => findBlock(blocks, id)).filter((b): b is EditorComponent => Boolean(b))
            : [];
          if (targets.length) copyBlocksToClipboard(targets, project);
          return;
        }
        case 'edit.paste': {
          const existingIds = new Set(Array.from(blockIndex.keys()));
          const resolution = resolveClipboardBlocksPaste(existingIds, project, { mode: 'transfer' });
          if (!resolution.ok) {
            if (resolution.reason && hasClipboardBlocks()) {
              toast({
                variant: 'destructive',
                title: 'Paste blocked to prevent content loss',
                description: resolution.reason,
              });
            }
            return;
          }
          const copies = resolution.blocks;
          if (!copies.length) return;
          actions.beginTransaction();
          if (resolution.nextProject && resolution.transferredDefinitionsCount > 0) {
            actions.updateProject((curr) => ({
              ...curr,
              componentDefinitions: resolution.nextProject!.componentDefinitions,
              styleClasses: resolution.nextProject!.styleClasses,
              designTokens: resolution.nextProject!.designTokens,
            }));
          }
          const anchorId = currSelectedId;
          let targetParentId: string | undefined;
          let insertIdx = blocks.length;
          if (anchorId) {
            const loc = getSiblingsAndIndex(blocks, anchorId);
            if (loc) {
              targetParentId = loc.parentId ?? undefined;
              insertIdx = loc.index + 1;
            }
          }
          for (let i = 0; i < copies.length; i += 1) {
            actions.insertBlockTree(copies[i], insertIdx + i, targetParentId);
          }
          actions.commitTransaction();
          return;
        }
        case 'edit.delete':
          if (currSelectedIds.length > 1) actions.removeBlocks(currSelectedIds);
          else if (currSelectedId) actions.removeBlock(currSelectedId);
          return;
        case 'edit.moveUp':
          if (currSelectedId) {
            const loc = getSiblingsAndIndex(blocks, currSelectedId);
            if (loc && loc.index > 0) {
              actions.moveBlock(currSelectedId, loc.index - 1, loc.parentId ?? undefined);
            }
          }
          return;
        case 'edit.moveDown':
          if (currSelectedId) {
            const loc = getSiblingsAndIndex(blocks, currSelectedId);
            if (loc && loc.index < loc.siblings.length - 1) {
              actions.moveBlock(currSelectedId, loc.index + 1, loc.parentId ?? undefined);
            }
          }
          return;
        case 'edit.escape':
          if (viewportResizeRef.current) {
            const orig = viewportResizeRef.current;
            viewportResizeRef.current = null;
            if (viewportResizeRafRef.current !== null) {
              window.cancelAnimationFrame(viewportResizeRafRef.current);
              viewportResizeRafRef.current = null;
            }
            setViewportResizing(null);
            actions.setViewportDimensions(orig.startWidth, orig.startHeight);
            return;
          }
          if (resizeSessionRef.current) {
            resizeSessionRef.current = null;
            setActiveResize(null);
            setActiveGuides([]);
            setInlinePreviewStyle(null);
            postToCanvas({
              type: 'PREVIEW_BLOCK_STYLE',
              projectId: projectIdRef.current,
              blockId: currSelectedId || 'none',
              device: activeBreakpointIdRef.current,
              stylePatch: null,
            });
            actions.cancelTransaction();
            return;
          }
          if (marqueeStartRef.current) {
            marqueeStartRef.current = null;
            setMarqueeRect(null);
            return;
          }
          if (contextMenu) {
            setContextMenu(null);
            return;
          }
          actions.clearSelection();
          return;
      }
    },
    [actions, blockIndex, contextMenu, handleFitToScreen, postToCanvas, project, toast]
  );

  // Centralized parent keyboard shortcut handler + Space/Alt tracking
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Alt') setAltHeld(true);
      if (event.code === 'Space' && !isEditableEventTarget(event.target)) {
        event.preventDefault();
        setSpaceHeld(true);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        executeShortcutAction('file.save');
        return;
      }
      if (isEditableEventTarget(event.target)) return;
      const matched = matchShortcutAction(event);
      if (!matched) return;
      event.preventDefault();
      executeShortcutAction(matched);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === 'Alt') setAltHeld(false);
      if (event.code === 'Space') setSpaceHeld(false);
    };

    const onWindowBlur = () => {
      setSpaceHeld(false);
      setAltHeld(false);
      setIsPanning(false);
      panStartRef.current = null;
      if (resizeSessionRef.current) {
        resizeSessionRef.current = null;
        setActiveResize(null);
        setActiveGuides([]);
        setInlinePreviewStyle(null);
        actions.cancelTransaction();
      }
      if (viewportResizeRef.current) {
        viewportResizeRef.current = null;
        setViewportResizing(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [actions, executeShortcutAction]);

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

        case 'ELEMENT_GEOMETRY_UPDATE':
          setStageWidth(msg.stageWidth);
          setFrameHeight((prev) => Math.max(prev, Math.ceil(msg.stageHeight)));
          setRectsById(msg.rects);
          return;

        case 'RESPONSIVE_DIAGNOSTICS_RESULT':
          actions.setResponsiveDiagnostics({
            scannedAt: Date.now(),
            viewportWidth: msg.viewportWidth,
            viewportHeight: msg.viewportHeight,
            breakpointId: msg.breakpointId,
            breakpointName: msg.breakpointName,
            documentScrollWidth: msg.documentScrollWidth,
            documentClientWidth: msg.documentClientWidth,
            hasGlobalOverflow: msg.hasGlobalOverflow,
            diagnostics: msg.diagnostics,
            counts: {
              error: msg.diagnostics.filter((d) => d.severity === 'error').length,
              warning: msg.diagnostics.filter((d) => d.severity === 'warning').length,
              info: msg.diagnostics.filter((d) => d.severity === 'info').length,
            },
          });
          return;

        case 'SELECT_ELEMENT':
          if (!msg.blockId) {
            actions.clearSelection();
          } else if (msg.shiftKey) {
            actions.toggleSelectBlock(msg.blockId, 'range');
          } else if (msg.ctrlKey || msg.metaKey) {
            actions.toggleSelectBlock(msg.blockId, 'toggle');
          } else {
            actions.selectBlock(msg.blockId);
          }
          return;

        case 'HOVER_ELEMENT':
          actions.setHoveredId(msg.blockId);
          return;

        case 'CONTEXT_MENU_REQUEST': {
          const iframeEl = iframeRef.current;
          if (!iframeEl) return;
          const ir = iframeEl.getBoundingClientRect();
          const z = viewportRef.current.zoom || 1;
          if (msg.blockId && !selectedIdsRef.current.includes(msg.blockId)) {
            actions.selectBlock(msg.blockId);
          }
          if (msg.blockId) {
            setContextMenu({
              blockId: msg.blockId,
              x: ir.left + msg.clientX * z,
              y: ir.top + msg.clientY * z,
            });
          } else {
            setContextMenu(null);
          }
          return;
        }

        case 'DROP_TARGET_CHANGED':
          setDropTarget(msg.target);
          if (typeof msg.clientX === 'number' && typeof msg.clientY === 'number' && iframeRef.current) {
            const ir = iframeRef.current.getBoundingClientRect();
            const z = viewportRef.current.zoom || 1;
            setDragPointer({ x: ir.left + msg.clientX * z, y: ir.top + msg.clientY * z });
          } else if (!msg.target) {
            setDragPointer(null);
          }
          return;

        case 'UPDATE_ELEMENT_CONTENT':
          actions.updateBlockProps(msg.blockId, { [msg.propKey]: msg.value });
          return;

        case 'REQUEST_ELEMENT_INSERT':
          if (msg.interactionId) {
            if (processedInteractionIdsRef.current.has(msg.interactionId)) return;
            processedInteractionIdsRef.current.add(msg.interactionId);
            if (processedInteractionIdsRef.current.size > 200) processedInteractionIdsRef.current.clear();
          }
          setDropTarget(null);
          setActiveDragSession(null);
          actions.addBlock(msg.blockType as BlockType, msg.index, msg.parentId);
          return;

        case 'REQUEST_ELEMENT_MOVE':
          if (msg.interactionId) {
            if (processedInteractionIdsRef.current.has(msg.interactionId)) return;
            processedInteractionIdsRef.current.add(msg.interactionId);
            if (processedInteractionIdsRef.current.size > 200) processedInteractionIdsRef.current.clear();
          }
          setDropTarget(null);
          setActiveDragSession(null);
          actions.moveBlock(msg.blockId, msg.toIndex, msg.targetParentId);
          return;

        case 'REQUEST_ELEMENT_DELETE':
          actions.removeBlock(msg.blockId);
          return;

        case 'REQUEST_ELEMENT_DUPLICATE':
          actions.duplicateBlock(msg.blockId);
          return;

        case 'KEY_ACTION': {
          const map: Record<string, EditorShortcutId> = {
            undo: 'edit.undo',
            redo: 'edit.redo',
            save: 'file.save',
            escape: 'edit.escape',
            delete: 'edit.delete',
            duplicate: 'edit.duplicate',
            copy: 'edit.copy',
            paste: 'edit.paste',
            tool_select: 'tool.select',
            tool_hand: 'tool.hand',
            fit: 'zoom.fit',
            zoom_in: 'zoom.in',
            zoom_out: 'zoom.out',
            zoom_reset: 'zoom.reset',
            move_up: 'edit.moveUp',
            move_down: 'edit.moveDown',
            help: 'help.shortcuts',
          };
          const mapped = map[msg.action];
          if (mapped) executeShortcutAction(mapped);
          return;
        }
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [actions, compatibilityFallback, executeShortcutAction, sessionId]);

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
      breakpointId: activeBreakpointIdRef.current,
      editingComponentId,
      selectedId: selectedIdRef.current,
      selectedIds: selectedIdsRef.current,
    });
  }, [activeLang, activeVariant, compatibilityFallback, device, editingComponentId, postToCanvas, project, runtimeReady]);

  // Synchronize focused UI-only selection updates without retransmitting the entire document
  useEffect(() => {
    if (compatibilityFallback || !runtimeReady) return;
    postToCanvas({ type: 'UPDATE_SELECTION', selectedId, selectedIds });
  }, [compatibilityFallback, postToCanvas, runtimeReady, selectedId, selectedIds]);

  useEffect(() => {
    if (!selectedId || !rectsById[selectedId]) {
      actions.setSelectedBlockRect(null);
      return;
    }
    const r = rectsById[selectedId];
    actions.setSelectedBlockRect({ width: r.width, height: r.height });
  }, [actions, rectsById, selectedId]);

  useEffect(() => {
    if (compatibilityFallback || !runtimeReady) return;
    postToCanvas({ type: 'UPDATE_DEVICE', device, breakpointId: activeBreakpointId });
  }, [activeBreakpointId, compatibilityFallback, device, postToCanvas, runtimeReady]);

  useEffect(() => {
    if (compatibilityFallback || !runtimeReady) return;
    postToCanvas({
      type: 'UPDATE_VIEWPORT',
      projectId: project.id,
      width: viewport.viewportWidth,
      height: viewport.viewportHeight,
      heightMode: viewport.viewportHeightMode,
      breakpointId: activeBreakpointId,
    });
  }, [
    activeBreakpointId,
    compatibilityFallback,
    postToCanvas,
    project.id,
    runtimeReady,
    viewport.viewportHeight,
    viewport.viewportHeightMode,
    viewport.viewportWidth,
  ]);

  useEffect(() => {
    if (compatibilityFallback || !runtimeReady) return;
    postToCanvas({
      type: 'UPDATE_BREAKPOINT_CONTEXT',
      projectId: project.id,
      breakpointId: activeBreakpointId,
      useMediaQueries: false,
    });
  }, [activeBreakpointId, compatibilityFallback, postToCanvas, project.id, runtimeReady]);

  const requestDiagnosticsScan = useCallback(() => {
    if (compatibilityFallback || !runtimeReady) return;
    postToCanvas({
      type: 'REQUEST_RESPONSIVE_DIAGNOSTICS',
      projectId: project.id,
      breakpointId: activeBreakpointId,
      viewportWidth: viewport.viewportWidth,
      viewportHeight: viewport.viewportHeight,
    });
  }, [
    activeBreakpointId,
    compatibilityFallback,
    postToCanvas,
    project.id,
    runtimeReady,
    viewport.viewportHeight,
    viewport.viewportWidth,
  ]);

  useEffect(() => {
    const onReq = () => requestDiagnosticsScan();
    window.addEventListener('canvascraft:request-diagnostics', onReq);
    return () => window.removeEventListener('canvascraft:request-diagnostics', onReq);
  }, [requestDiagnosticsScan]);

  // Cancel active resize if project, page, or active breakpoint changes mid-gesture
  useEffect(() => {
    const active = resizeSessionRef.current;
    if (
      active &&
      (active.projectId !== project.id ||
        active.pageId !== activePage.id ||
        active.breakpointId !== activeBreakpointId)
    ) {
      resizeSessionRef.current = null;
      setActiveResize(null);
      setActiveGuides([]);
      setInlinePreviewStyle(null);
      actions.cancelTransaction();
    }
  }, [actions, activeBreakpointId, activePage.id, project.id]);

  useEffect(() => {
    if (compatibilityFallback || !runtimeReady) return;
    postToCanvas({
      type: 'UPDATE_STYLE_PREVIEW_STATE',
      projectId: project.id,
      selectedId,
      pseudoState: activeStylePseudoState,
    });
  }, [activeStylePseudoState, compatibilityFallback, postToCanvas, project.id, runtimeReady, selectedId]);

  useEffect(() => {
    if (compatibilityFallback || !runtimeReady) return;
    if (!liveStylePreview) {
      if (selectedId) {
        postToCanvas({
          type: 'PREVIEW_BLOCK_STYLE',
          projectId: project.id,
          blockId: selectedId,
          device,
          stylePatch: null,
        });
      }
      return;
    }
    postToCanvas({
      type: 'PREVIEW_BLOCK_STYLE',
      projectId: project.id,
      blockId: liveStylePreview.blockId,
      device: liveStylePreview.device,
      pseudoState: liveStylePreview.pseudoState,
      classId: liveStylePreview.classId,
      stylePatch: liveStylePreview.stylePatch,
    });
  }, [compatibilityFallback, device, liveStylePreview, postToCanvas, project.id, runtimeReady, selectedId]);

  useEffect(() => {
    if (compatibilityFallback || !runtimeReady) return;
    postToCanvas({
      type: 'UPDATE_TOOL',
      activeTool: viewport.activeTool,
      interactionDisabled: viewport.activeTool === 'hand' || spaceHeld,
    });
  }, [compatibilityFallback, postToCanvas, runtimeReady, spaceHeld, viewport.activeTool]);

  useEffect(() => {
    if (compatibilityFallback || !runtimeReady) return;
    postToCanvas({
      type: 'UPDATE_ACTIVE_DRAG',
      dragSource: dragSession ? dragSession.source : null,
      label: dragSession?.label,
    });
    if (!dragSession) {
      setDropTarget(null);
      setDragPointer(null);
    }
  }, [compatibilityFallback, dragSession, postToCanvas, runtimeReady]);

  // Drag auto-scroll near workspace viewport edges
  useEffect(() => {
    if (!dragSession) {
      if (autoScrollRafRef.current !== null) {
        window.cancelAnimationFrame(autoScrollRafRef.current);
        autoScrollRafRef.current = null;
      }
      return;
    }

    const stepAutoScroll = () => {
      const el = workspaceRef.current;
      const pt = lastDragClientRef.current;
      if (el && pt) {
        const r = el.getBoundingClientRect();
        const edge = 48;
        let dx = 0;
        let dy = 0;
        if (pt.y - r.top < edge && pt.y >= r.top) {
          dy = -Math.ceil(((edge - (pt.y - r.top)) / edge) * 14);
        } else if (r.bottom - pt.y < edge && pt.y <= r.bottom) {
          dy = Math.ceil(((edge - (r.bottom - pt.y)) / edge) * 14);
        }
        if (pt.x - r.left < edge && pt.x >= r.left) {
          dx = -Math.ceil(((edge - (pt.x - r.left)) / edge) * 12);
        } else if (r.right - pt.x < edge && pt.x <= r.right) {
          dx = Math.ceil(((edge - (r.right - pt.x)) / edge) * 12);
        }
        if (dx !== 0) el.scrollLeft += dx;
        if (dy !== 0) el.scrollTop += dy;
      }
      autoScrollRafRef.current = window.requestAnimationFrame(stepAutoScroll);
    };

    const onWindowDragOver = (e: DragEvent) => {
      lastDragClientRef.current = { x: e.clientX, y: e.clientY };
      setDragPointer({ x: e.clientX, y: e.clientY });
    };
    const onWindowDragEnd = () => {
      lastDragClientRef.current = null;
      setDragPointer(null);
      setDropTarget(null);
      setActiveDragSession(null);
    };

    window.addEventListener('dragover', onWindowDragOver);
    window.addEventListener('dragend', onWindowDragEnd);
    window.addEventListener('drop', onWindowDragEnd);
    autoScrollRafRef.current = window.requestAnimationFrame(stepAutoScroll);

    return () => {
      window.removeEventListener('dragover', onWindowDragOver);
      window.removeEventListener('dragend', onWindowDragEnd);
      window.removeEventListener('drop', onWindowDragEnd);
      if (autoScrollRafRef.current !== null) {
        window.cancelAnimationFrame(autoScrollRafRef.current);
        autoScrollRafRef.current = null;
      }
    };
  }, [dragSession]);

  // Ctrl/Cmd + Wheel pointer-centered zoom
  useEffect(() => {
    const el = workspaceRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const wsRect = el.getBoundingClientRect();
      const focal = clientPointToWorkspace(
        { x: event.clientX, y: event.clientY },
        wsRect,
        { x: el.scrollLeft, y: el.scrollTop }
      );
      const factor = event.deltaY < 0 ? 1.1 : 0.9;
      const next = zoomAtPoint(viewportRef.current, viewportRef.current.zoom * factor, focal.x, focal.y);
      actions.setViewport(next);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [actions]);

  // Visual resize gesture lifecycle
  const startResize = useCallback(
    (handle: ResizeHandle, event: React.PointerEvent) => {
      if (!selectedId) return;
      const block = blockIndex.get(selectedId);
      const startRect = rectsById[selectedId];
      if (!block || !startRect || isBlockOrAncestorLocked(activeBlocks, selectedId)) return;

      const parentId = findParentBlockId(activeBlocks, selectedId) ?? null;
      const parentBlock = parentId ? blockIndex.get(parentId) ?? null : null;
      const capability = getEffectiveResizeCapability(block, parentBlock);
      if (!capability.resizable || !capability.handles.includes(handle)) return;

      try {
        (event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId);
      } catch {
        /* Synthetic events without active pointerId */
      }

      const parentRect = parentId ? rectsById[parentId] ?? null : normalizeRect(0, 0, stageWidth, frameHeight);
      const siblingList = parentBlock?.children ?? activeBlocks;
      const siblingRects = siblingList
        .filter((s) => s.id !== selectedId && rectsById[s.id])
        .map((s) => rectsById[s.id]);

      actions.beginTransaction();
      resizeSessionRef.current = {
        blockId: selectedId,
        handle,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startRect,
        parentRect,
        siblingRects,
        capability,
        breakpointId: activeBreakpointIdRef.current,
        projectId: projectIdRef.current,
        pageId: activePageIdRef.current,
      };
      setActiveResize({
        blockId: selectedId,
        width: Math.round(startRect.width),
        height: Math.round(startRect.height),
        snapped: false,
        aspectLocked: event.shiftKey && capability.supportsAspectRatio,
      });
    },
    [actions, activeBlocks, blockIndex, frameHeight, rectsById, selectedId, stageWidth]
  );

  const startViewportResize = useCallback(
    (edge: 'left' | 'right' | 'bottom', event: React.PointerEvent) => {
      event.preventDefault();
      event.stopPropagation();
      try {
        (event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId);
      } catch {
        /* Ignore synthetic pointer capture error */
      }
      viewportResizeRef.current = {
        edge,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startWidth: viewportRef.current.viewportWidth,
        startHeight: viewportRef.current.viewportHeight,
      };
      setViewportResizing({
        width: viewportRef.current.viewportWidth,
        height: viewportRef.current.viewportHeight,
      });
    },
    []
  );

  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      // Viewport resize gesture
      if (viewportResizeRef.current) {
        const clientX = event.clientX;
        const clientY = event.clientY;
        if (viewportResizeRafRef.current !== null) return;
        viewportResizeRafRef.current = window.requestAnimationFrame(() => {
          viewportResizeRafRef.current = null;
          const vr = viewportResizeRef.current;
          if (!vr) return;
          const z = viewportRef.current.zoom || 1;
          if (vr.edge === 'bottom') {
            const dy = (clientY - vr.startClientY) / z;
            const nextH = clampViewportHeight(vr.startHeight + dy);
            setViewportResizing({ width: viewportRef.current.viewportWidth, height: nextH });
            actions.setViewportDimensions(viewportRef.current.viewportWidth, nextH, { heightMode: 'fixed' });
          } else {
            const sign = vr.edge === 'right' ? 1 : -1;
            const dx = ((clientX - vr.startClientX) * sign * 2) / z;
            const nextW = clampViewportWidth(vr.startWidth + dx);
            setViewportResizing({ width: nextW, height: viewportRef.current.viewportHeight });
            actions.setViewportDimensions(nextW, undefined);
          }
        });
        return;
      }

      // Panning
      if (panStartRef.current) {
        const dx = event.clientX - panStartRef.current.clientX;
        const dy = event.clientY - panStartRef.current.clientY;
        actions.setPan(
          clampPan(panStartRef.current.panX + dx),
          clampPan(panStartRef.current.panY + dy)
        );
        return;
      }

      // Marquee selection
      if (marqueeStartRef.current && stageSlotRef.current) {
        const slotRect = stageSlotRef.current.getBoundingClientRect();
        const currentPt: Point = {
          x: event.clientX - slotRect.left,
          y: event.clientY - slotRect.top,
        };
        setMarqueeRect(rectFromPoints(marqueeStartRef.current.startPt, currentPt));
        return;
      }

      // Active resize
      const session = resizeSessionRef.current;
      if (!session) return;
      const clientX = event.clientX;
      const clientY = event.clientY;
      const shiftKey = event.shiftKey;
      const altKey = event.altKey;

      if (resizeRafRef.current !== null) return;
      resizeRafRef.current = window.requestAnimationFrame(() => {
        resizeRafRef.current = null;
        const active = resizeSessionRef.current;
        if (!active) return;

        const z = viewportRef.current.zoom || 1;
        const raw = computeResizedDimensions({
          startRect: active.startRect,
          handle: active.handle,
          deltaWorkspaceX: clientX - active.startClientX,
          deltaWorkspaceY: clientY - active.startClientY,
          zoom: z,
          capability: active.capability,
          parentRect: active.parentRect,
          shiftKey,
        });

        const touchesW = active.handle.includes('e') || active.handle.includes('w');
        const touchesH = active.handle.includes('n') || active.handle.includes('s');
        const snapped = computeResizeSnap({
          targetRect: active.startRect,
          proposedWidth: raw.width,
          proposedHeight: raw.height,
          changedWidth: touchesW,
          changedHeight: touchesH,
          parentRect: active.parentRect,
          siblingRects: active.siblingRects,
          zoom: z,
          snappingEnabled: viewportRef.current.snappingEnabled,
          bypassSnap: altKey,
        });

        const previewPatch = buildResizeStylePatch(
          snapped.width,
          snapped.height,
          active.capability,
          touchesW,
          touchesH
        );

        setActiveResize({
          blockId: active.blockId,
          width: snapped.width,
          height: snapped.height,
          snapped: snapped.snappedWidth || snapped.snappedHeight,
          aspectLocked: shiftKey && active.capability.supportsAspectRatio,
        });
        setActiveGuides(snapped.guides);

        if (compatibilityFallback) {
          setInlinePreviewStyle({
            blockId: active.blockId,
            device: active.breakpointId,
            stylePatch: previewPatch as Record<string, string | number>,
          });
        } else {
          postToCanvas({
            type: 'PREVIEW_BLOCK_STYLE',
            projectId: projectIdRef.current,
            blockId: active.blockId,
            device: active.breakpointId,
            stylePatch: previewPatch as Record<string, string | number>,
          });
        }
      });
    };

    const onPointerUp = (event: PointerEvent) => {
      if (viewportResizeRef.current) {
        viewportResizeRef.current = null;
        if (viewportResizeRafRef.current !== null) {
          window.cancelAnimationFrame(viewportResizeRafRef.current);
          viewportResizeRafRef.current = null;
        }
        setViewportResizing(null);
      }

      if (panStartRef.current) {
        panStartRef.current = null;
        setIsPanning(false);
      }

      if (marqueeStartRef.current && stageSlotRef.current) {
        const slotRect = stageSlotRef.current.getBoundingClientRect();
        const endPt: Point = {
          x: event.clientX - slotRect.left,
          y: event.clientY - slotRect.top,
        };
        const box = rectFromPoints(marqueeStartRef.current.startPt, endPt);
        const shift = marqueeStartRef.current.shiftKey;
        marqueeStartRef.current = null;
        setMarqueeRect(null);

        if (box.width >= 6 || box.height >= 6) {
          const stageBox = workspaceRectToStageRect(box, { x: 0, y: 0 }, viewportRef.current.zoom);
          const hits = collectMarqueeMatches({
            marqueeRect: stageBox,
            blocks: activeBlocksRef.current,
            blockIndex,
            rectsById: rectsByIdRef.current,
            device: deviceRef.current,
          });
          if (shift) {
            const combined = Array.from(new Set([...selectedIdsRef.current, ...hits]));
            actions.setSelection(combined);
          } else {
            actions.setSelection(hits);
          }
        }
      }

      const session = resizeSessionRef.current;
      if (session) {
        resizeSessionRef.current = null;
        if (resizeRafRef.current !== null) {
          window.cancelAnimationFrame(resizeRafRef.current);
          resizeRafRef.current = null;
        }
        const z = viewportRef.current.zoom || 1;
        const raw = computeResizedDimensions({
          startRect: session.startRect,
          handle: session.handle,
          deltaWorkspaceX: event.clientX - session.startClientX,
          deltaWorkspaceY: event.clientY - session.startClientY,
          zoom: z,
          capability: session.capability,
          parentRect: session.parentRect,
          shiftKey: event.shiftKey,
        });
        const touchesW = session.handle.includes('e') || session.handle.includes('w');
        const touchesH = session.handle.includes('n') || session.handle.includes('s');
        const snapped = computeResizeSnap({
          targetRect: session.startRect,
          proposedWidth: raw.width,
          proposedHeight: raw.height,
          changedWidth: touchesW,
          changedHeight: touchesH,
          parentRect: session.parentRect,
          siblingRects: session.siblingRects,
          zoom: z,
          snappingEnabled: viewportRef.current.snappingEnabled,
          bypassSnap: event.altKey,
        });
        const finalPatch = buildResizeStylePatch(
          snapped.width,
          snapped.height,
          session.capability,
          touchesW,
          touchesH
        );

        setActiveResize(null);
        setActiveGuides([]);
        setInlinePreviewStyle(null);
        if (!compatibilityFallback) {
          postToCanvas({
            type: 'PREVIEW_BLOCK_STYLE',
            projectId: projectIdRef.current,
            blockId: session.blockId,
            device: session.breakpointId,
            stylePatch: null,
          });
        }
        if (
          Object.keys(finalPatch).length > 0 &&
          session.projectId === projectIdRef.current &&
          session.pageId === activePageIdRef.current
        ) {
          actions.updateBlockStyles(session.blockId, finalPatch, session.breakpointId);
        }
        actions.commitTransaction();
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [actions, blockIndex, compatibilityFallback, postToCanvas]);

  const reloadIsolatedCanvas = () => {
    setRuntimeReady(false);
    setRuntimeError(null);
    setCompatibilityFallback(false);
    setSessionId(createBridgeSessionToken());
  };

  const frameSrc = useMemo(
    () => (sessionId ? `/editor/canvas-frame?session=${encodeURIComponent(sessionId)}` : ''),
    [sessionId]
  );

  const effectiveInlineBlocks = useMemo(() => {
    if (!compatibilityFallback) return activeBlocks;
    const activePatch = inlinePreviewStyle ?? (liveStylePreview && !liveStylePreview.classId ? liveStylePreview : null);
    if (!activePatch) return activeBlocks;
    const target = findBlock(activeBlocks, activePatch.blockId);
    if (!target) return activeBlocks;
    if (isBaseBreakpointId(activePatch.device)) {
      return updateBlockInTree(activeBlocks, activePatch.blockId, {
        styles: { ...target.styles, ...activePatch.stylePatch },
      });
    }
    const resp = target.responsive || {};
    return updateBlockInTree(activeBlocks, activePatch.blockId, {
      responsive: {
        ...resp,
        [activePatch.device]: {
          ...(resp[activePatch.device] || {}),
          ...activePatch.stylePatch,
        },
      },
    });
  }, [activeBlocks, compatibilityFallback, inlinePreviewStyle, liveStylePreview]);

  const lockedMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const id of selectedIds) {
      map[id] = isBlockOrAncestorLocked(activeBlocks, id);
    }
    return map;
  }, [activeBlocks, selectedIds]);

  const primaryBlock = selectedId ? blockIndex.get(selectedId) ?? null : null;
  const primaryParentId = selectedId ? findParentBlockId(activeBlocks, selectedId) ?? null : null;
  const primaryParentBlock = primaryParentId ? blockIndex.get(primaryParentId) ?? null : null;
  const primaryResizeCap = useMemo(
    () => (primaryBlock ? getEffectiveResizeCapability(primaryBlock, primaryParentBlock) : null),
    [primaryBlock, primaryParentBlock]
  );

  const spacingMeasurements = useMemo<SpacingMeasurement[]>(() => {
    if (!selectedId || (!altHeld && !activeResize)) return [];
    const selRect = rectsById[selectedId];
    if (!selRect) return [];
    const parentId = findParentBlockId(activeBlocks, selectedId) ?? null;
    const parentRect = parentId ? rectsById[parentId] ?? null : normalizeRect(0, 0, stageWidth, frameHeight);
    const parentBlock = parentId ? blockIndex.get(parentId) ?? null : null;
    const siblingList = parentBlock?.children ?? activeBlocks;
    const siblingRects = siblingList
      .filter((s) => s.id !== selectedId && rectsById[s.id])
      .map((s) => rectsById[s.id]);
    return computeSpacingMeasurements({ selectedRect: selRect, parentRect, siblingRects });
  }, [activeBlocks, activeResize, altHeld, blockIndex, frameHeight, rectsById, selectedId, stageWidth]);

  const primaryLoc = useMemo(
    () => (selectedId ? getSiblingsAndIndex(activeBlocks, selectedId) : null),
    [activeBlocks, selectedId]
  );

  const primaryWorkspaceRect = useMemo(() => {
    if (!selectedId || !rectsById[selectedId]) return null;
    return stageRectToWorkspaceRect(rectsById[selectedId], { x: 0, y: 0 }, viewport.zoom);
  }, [rectsById, selectedId, viewport.zoom]);

  const handActive = viewport.activeTool === 'hand' || spaceHeld;
  const scaledWidth = Math.round(stageLogicalWidth * viewport.zoom);
  const scaledHeight = Math.round(stageLogicalHeight * viewport.zoom);

  // Unused helper reference preserved for pure delta scaling consistency
  void scaleDeltaByZoom;

  const contextMenuBlock = contextMenu ? blockIndex.get(contextMenu.blockId) ?? null : null;
  const contextMenuLoc = contextMenu ? getSiblingsAndIndex(activeBlocks, contextMenu.blockId) : null;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <CanvasToolbar
        viewport={viewport}
        device={device}
        breakpoints={breakpoints}
        blockCount={activeBlocks.length}
        pageSlug={activePage.slug}
        variantLabel={activePage.abTest?.enabled ? `Variant ${activeVariant}` : undefined}
        lang={activeLang}
        runtimeReady={runtimeReady}
        compatibilityFallback={compatibilityFallback}
        onSetTool={actions.setActiveTool}
        onSetZoom={actions.setZoom}
        onFitToScreen={handleFitToScreen}
        onResetViewport={actions.resetViewport}
        onTogglePreference={(key) => actions.setViewport({ [key]: !viewport[key] })}
        onToggleFallback={() => {
          if (compatibilityFallback) {
            reloadIsolatedCanvas();
          } else {
            setRuntimeReady(false);
            setRuntimeError(null);
            setCompatibilityFallback(true);
          }
        }}
        onSetViewportDimensions={(w, h) => actions.setViewportDimensions(w, h)}
        onSelectDevicePreset={actions.selectDevicePreset}
        onToggleOrientation={actions.toggleViewportOrientation}
        onSetHeightMode={actions.setViewportHeightMode}
        onSelectBreakpointTarget={actions.selectBreakpointTarget}
        onSetBreakpointEditingMode={actions.setBreakpointEditingMode}
        onOpenBreakpointManager={() => setBreakpointManagerOpen(true)}
        onRunViewportDiagnostics={() => {
          requestDiagnosticsScan();
          actions.setInspectorTab('tester');
        }}
        shortcutsOpen={shortcutsOpen}
        onOpenShortcutsChange={setShortcutsOpen}
      />

      {editingComponentId && (
        <div
          data-cc-component-editor-banner="true"
          className="flex items-center justify-between border-b border-brand/30 bg-soft px-3.5 py-1.5 text-[12px] text-ink"
        >
          <div className="flex items-center gap-2">
            <span className="rounded bg-brand px-1.5 py-0.5 text-[10px] font-semibold text-white">
              COMPONENT EDITOR
            </span>
            <span className="font-medium">
              Editing Main Component:{' '}
              {project.componentDefinitions?.find((d) => d.id === editingComponentId)?.name || 'Component'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => actions.exitComponentEditMode()}
            className="rounded-md border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-raised"
          >
            Exit Component Editor
          </button>
        </div>
      )}

      {runtimeError && !compatibilityFallback && (
        <RuntimeErrorBanner
          message={runtimeError}
          onReload={reloadIsolatedCanvas}
          onFallback={() => setCompatibilityFallback(true)}
        />
      )}

      <div
        ref={workspaceRef}
        data-cc-canvas-workspace="true"
        onPointerDown={(event) => {
          setContextMenu(null);
          const isMiddle = event.button === 1;
          const shouldPan = isMiddle || (handActive && event.button === 0);
          if (shouldPan) {
            event.preventDefault();
            setIsPanning(true);
            panStartRef.current = {
              clientX: event.clientX,
              clientY: event.clientY,
              panX: viewport.panX,
              panY: viewport.panY,
            };
            return;
          }
          // Marquee selection from empty workspace margins around stage
          if (
            event.button === 0 &&
            stageSlotRef.current &&
            (event.target === workspaceRef.current || event.target === event.currentTarget)
          ) {
            const slotRect = stageSlotRef.current.getBoundingClientRect();
            marqueeStartRef.current = {
              startPt: { x: event.clientX - slotRect.left, y: event.clientY - slotRect.top },
              shiftKey: event.shiftKey,
            };
            if (!event.shiftKey) actions.clearSelection();
          }
        }}
        onDragOver={(event) => {
          if (dragSession) event.preventDefault();
        }}
        onDrop={(event) => {
          const type = event.dataTransfer.getData('application/x-canvascraft-type') as BlockType;
          const id = event.dataTransfer.getData('application/x-canvascraft-id');
          setActiveDragSession(null);
          setDropTarget(null);
          setDragPointer(null);
          if (type || id) {
            event.preventDefault();
            if (event.target === workspaceRef.current) {
              if (type) actions.addBlock(type, activeBlocks.length);
              else if (id) actions.moveBlock(id, activeBlocks.length);
            }
          }
        }}
        className={`relative min-h-0 flex-1 overflow-auto p-4 ${
          viewport.showGrid ? 'studio-grid-bg' : 'bg-raised'
        } ${isPanning ? 'cursor-grabbing' : handActive ? 'cursor-grab' : ''}`}
      >
        <div
          className="mx-auto flex flex-col items-center"
          style={{
            minWidth: scaledWidth + 40,
            minHeight: scaledHeight + 48,
            transform: `translate(${viewport.panX}px, ${viewport.panY}px)`,
          }}
        >
          {viewport.showRuler && (
            <div style={{ width: scaledWidth }} className="overflow-visible">
              <ResponsiveRuler
                viewportWidth={stageLogicalWidth}
                zoom={viewport.zoom}
                breakpoints={breakpoints}
                activeBreakpointId={activeBreakpointId}
                showBreakpointMarkers={viewport.showBreakpointMarkers}
                onSelectBreakpoint={(bpId) => actions.selectBreakpointTarget(bpId, { moveViewport: true })}
                onSelectWidth={(w) => actions.setViewportDimensions(w, undefined)}
              />
            </div>
          )}

          <div
            ref={stageSlotRef}
            data-cc-stage-slot="true"
            style={{ width: scaledWidth, height: scaledHeight }}
            className="relative shrink-0"
          >
            {/* Scaled viewport wrapper: website CSS width stays at `stageLogicalWidth` while visually zoomed */}
            <div
              style={{
                width: stageLogicalWidth,
                height: stageLogicalHeight,
                transform: `scale(${viewport.zoom})`,
                transformOrigin: 'top left',
              }}
              className="relative"
            >
              {compatibilityFallback ? (
                <div className="min-h-full rounded-xl ring-1 ring-line/70 bg-surface">
                  <CanvasSurface
                    project={project}
                    activePage={activePage}
                    activeBlocks={effectiveInlineBlocks}
                    activeVariant={activeVariant}
                    activeLang={activeLang}
                    device={device}
                    breakpointId={activeBreakpointId}
                    editingComponentId={editingComponentId}
                    selectedId={selectedId}
                    selectedIds={selectedIds}
                    showFrameMeta={false}
                    useExternalOverlays
                    inlineFallback
                    forcedPseudoState={activeStylePseudoState}
                    interactionDisabled={handActive}
                    zoomScale={viewport.zoom}
                    onSelectBlock={(id, mods) => {
                      if (!id) actions.clearSelection();
                      else if (mods?.shiftKey) actions.toggleSelectBlock(id, 'range');
                      else if (mods?.ctrlKey || mods?.metaKey) actions.toggleSelectBlock(id, 'toggle');
                      else actions.selectBlock(id);
                    }}
                    onHoverBlock={actions.setHoveredId}
                    onContextMenuBlock={(blockId, clientX, clientY) => {
                      if (blockId && !selectedIds.includes(blockId)) actions.selectBlock(blockId);
                      if (blockId) setContextMenu({ blockId, x: clientX, y: clientY });
                      else setContextMenu(null);
                    }}
                    onDropTargetChange={(target, clientX, clientY) => {
                      setDropTarget(target);
                      if (typeof clientX === 'number' && typeof clientY === 'number') {
                        setDragPointer({ x: clientX, y: clientY });
                      } else if (!target) {
                        setDragPointer(null);
                      }
                    }}
                    onStageMeasure={(w, h, rects) => {
                      setStageWidth(w);
                      setFrameHeight((prev) => Math.max(prev, Math.ceil(h)));
                      setRectsById(rects);
                    }}
                    onInsertBlock={actions.addBlock}
                    onUpdateBlockProp={actions.updateBlock}
                    onMoveBlock={actions.moveBlock}
                    onDuplicateBlock={actions.duplicateBlock}
                    onRemoveBlock={actions.removeBlock}
                  />
                </div>
              ) : !frameSrc ? (
                <div className="flex min-h-[540px] items-center justify-center rounded-xl ring-1 ring-line/70 bg-surface text-[13px] text-subtle">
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
                      breakpointId: activeBreakpointIdRef.current,
                      viewportWidth: stageLogicalWidth,
                      viewportHeight: stageLogicalHeight,
                      viewportHeightMode: viewport.viewportHeightMode,
                    })
                  }
                  style={{ width: stageLogicalWidth, height: stageLogicalHeight }}
                  className={`block rounded-xl ring-1 ring-line/70 bg-transparent ${
                    handActive || Boolean(activeResize) || Boolean(marqueeRect) || Boolean(viewportResizing)
                      ? 'pointer-events-none'
                      : ''
                  }`}
                />
              )}
            </div>

            {/* Distinct Outer Viewport Resize Handles (never mutates block styles) */}
            <button
              type="button"
              aria-label="Resize viewport left edge"
              data-cc-viewport-handle="left"
              title="Drag to preview arbitrary viewport width (Escape to cancel)"
              onPointerDown={(e) => startViewportResize('left', e)}
              className="absolute -left-3 top-1/2 z-20 flex h-14 w-2.5 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full border border-line bg-surface shadow-sm hover:border-brand hover:bg-soft"
            >
              <span className="h-6 w-0.5 rounded-full bg-subtle" />
            </button>
            <button
              type="button"
              aria-label="Resize viewport right edge"
              data-cc-viewport-handle="right"
              title="Drag to preview arbitrary viewport width (Escape to cancel)"
              onPointerDown={(e) => startViewportResize('right', e)}
              className="absolute -right-3 top-1/2 z-20 flex h-14 w-2.5 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full border border-line bg-surface shadow-sm hover:border-brand hover:bg-soft"
            >
              <span className="h-6 w-0.5 rounded-full bg-subtle" />
            </button>
            <button
              type="button"
              aria-label="Resize viewport bottom edge"
              data-cc-viewport-handle="bottom"
              title="Drag to set fixed viewport height (switches to Fixed H mode)"
              onPointerDown={(e) => startViewportResize('bottom', e)}
              className="absolute -bottom-3 left-1/2 z-20 flex h-2.5 w-14 -translate-x-1/2 cursor-ns-resize items-center justify-center rounded-full border border-line bg-surface shadow-sm hover:border-brand hover:bg-soft"
            >
              <span className="h-0.5 w-6 rounded-full bg-subtle" />
            </button>

            {viewportResizing && (
              <div
                data-cc-viewport-resize-badge="true"
                className="pointer-events-none absolute -top-7 right-0 z-30 rounded bg-brand px-2 py-0.5 text-[11px] font-medium text-white shadow"
              >
                {viewportResizing.width} x {viewportResizing.height}px ({getBreakpointLabel(breakpoints, activeBreakpointId)})
              </div>
            )}

            {/* Unscaled crisp workspace overlay layer */}
            <CanvasOverlays
              zoom={viewport.zoom}
              rectsById={rectsById}
              blockIndex={blockIndex}
              selectedIds={selectedIds}
              primarySelectedId={selectedId}
              hoveredId={hoveredId}
              lockedMap={lockedMap}
              resizeCapability={primaryResizeCap}
              activeResize={activeResize}
              showDimensions={viewport.showDimensions}
              showGuides={viewport.showGuides}
              guides={activeGuides}
              spacings={spacingMeasurements}
              marqueeWorkspaceRect={marqueeRect}
              dropTarget={dropTarget}
              onStartResize={startResize}
              floatingToolbar={
                primaryBlock && primaryWorkspaceRect && primaryLoc && !handActive && !activeResize ? (
                  <FloatingElementToolbar
                    block={primaryBlock}
                    rectInWorkspace={primaryWorkspaceRect}
                    stageWidth={stageWidth * viewport.zoom}
                    parentId={primaryLoc.parentId}
                    siblingIndex={primaryLoc.index}
                    siblingCount={primaryLoc.siblings.length}
                    locked={isBlockOrAncestorLocked(activeBlocks, primaryBlock.id)}
                    selfLocked={isBlockLocked(primaryBlock)}
                    multiCount={selectedIds.length}
                    onSelectParent={() => {
                      if (primaryLoc.parentId) actions.selectBlock(primaryLoc.parentId);
                    }}
                    onMoveUp={() =>
                      actions.moveBlock(
                        primaryBlock.id,
                        primaryLoc.index - 1,
                        primaryLoc.parentId ?? undefined
                      )
                    }
                    onMoveDown={() =>
                      actions.moveBlock(
                        primaryBlock.id,
                        primaryLoc.index + 1,
                        primaryLoc.parentId ?? undefined
                      )
                    }
                    onDuplicate={() =>
                      selectedIds.length > 1
                        ? actions.duplicateBlocks(selectedIds)
                        : actions.duplicateBlock(primaryBlock.id)
                    }
                    onToggleLock={() =>
                      actions.setBlocksLocked(
                        selectedIds.length > 1 ? selectedIds : [primaryBlock.id],
                        !isBlockLocked(primaryBlock)
                      )
                    }
                    onDelete={() =>
                      selectedIds.length > 1
                        ? actions.removeBlocks(selectedIds)
                        : actions.removeBlock(primaryBlock.id)
                    }
                    onOpenContextMenu={(x, y) =>
                      setContextMenu({ blockId: primaryBlock.id, x, y })
                    }
                  />
                ) : null
              }
            />
          </div>
        </div>
      </div>

      {/* Floating drag preview ghost */}
      {dragSession && dragPointer && (
        <div
          data-cc-drag-preview="true"
          style={{
            left: dragPointer.x + 14,
            top: dragPointer.y + 14,
          }}
          className={`pointer-events-none fixed z-50 flex items-center gap-2 rounded-md border px-2.5 py-1 text-[11px] font-medium shadow-md ${
            dropTarget && !dropTarget.valid
              ? 'border-red-300 bg-red-600 text-white'
              : 'border-brand/40 bg-surface text-ink'
          }`}
        >
          <span>{dragSession.label}</span>
          {dropTarget && (
            <span className={dropTarget.valid ? 'text-brand' : 'text-red-100'}>
              {dropTarget.valid
                ? dropTarget.parentId
                  ? `-> Inside ${blockRegistry.has(blockIndex.get(dropTarget.parentId)?.type || '') ? blockRegistry.require(blockIndex.get(dropTarget.parentId)!.type).displayName : 'Container'}`
                  : dropTarget.kind === 'before'
                    ? '-> Insert before'
                    : dropTarget.kind === 'after'
                      ? '-> Insert after'
                      : '-> Drop on page'
                : dropTarget.reason || 'Invalid target'}
            </span>
          )}
        </div>
      )}

      {/* Element right-click context menu */}
      {contextMenu && contextMenuBlock && contextMenuLoc && (
        <ElementContextMenu
          menu={contextMenu}
          block={contextMenuBlock}
          parentId={contextMenuLoc.parentId}
          siblingIndex={contextMenuLoc.index}
          siblingCount={contextMenuLoc.siblings.length}
          device={device}
          locked={isBlockOrAncestorLocked(activeBlocks, contextMenuBlock.id)}
          selfLocked={isBlockLocked(contextMenuBlock)}
          canPasteBlocks={hasClipboardBlocks()}
          canPasteStyles={hasClipboardStyles()}
          onClose={() => setContextMenu(null)}
          onSelectParent={() => {
            if (contextMenuLoc.parentId) actions.selectBlock(contextMenuLoc.parentId);
          }}
          onDuplicate={() =>
            selectedIds.length > 1
              ? actions.duplicateBlocks(selectedIds)
              : actions.duplicateBlock(contextMenuBlock.id)
          }
          onCopy={() => {
            const list = selectedIds.length > 1
              ? selectedIds.map((id) => blockIndex.get(id)).filter((b): b is EditorComponent => Boolean(b))
              : [contextMenuBlock];
            copyBlocksToClipboard(list, project);
          }}
          onPaste={() => executeShortcutAction('edit.paste')}
          onCopyStyles={() =>
            copyBlockStylesToClipboard(contextMenuBlock, { project, includeClasses: true })
          }
          onPasteStyles={() => {
            const res = resolveClipboardStylesForTarget(contextMenuBlock.type, project);
            if (!res) return;
            actions.beginTransaction();
            actions.updateBlockStyles(contextMenuBlock.id, res.patch, activeBreakpointId);
            if (res.classNames?.length) actions.setBlockClassNames(contextMenuBlock.id, res.classNames);
            actions.commitTransaction();
          }}
          onMoveUp={() =>
            actions.moveBlock(
              contextMenuBlock.id,
              contextMenuLoc.index - 1,
              contextMenuLoc.parentId ?? undefined
            )
          }
          onMoveDown={() =>
            actions.moveBlock(
              contextMenuBlock.id,
              contextMenuLoc.index + 1,
              contextMenuLoc.parentId ?? undefined
            )
          }
          onMoveToStart={() =>
            actions.moveBlock(contextMenuBlock.id, 0, contextMenuLoc.parentId ?? undefined)
          }
          onMoveToEnd={() =>
            actions.moveBlock(
              contextMenuBlock.id,
              contextMenuLoc.siblings.length,
              contextMenuLoc.parentId ?? undefined
            )
          }
          onToggleLock={() =>
            actions.setBlocksLocked(
              selectedIds.length > 1 ? selectedIds : [contextMenuBlock.id],
              !isBlockLocked(contextMenuBlock)
            )
          }
          onToggleVisibility={() => {
            const isHidden = isBaseBreakpointId(activeBreakpointId)
              ? Boolean(contextMenuBlock.hiddenOnDesktop)
              : contextMenuBlock.responsiveVisibility?.[activeBreakpointId] === 'hidden' ||
                (activeBreakpointId === 'tablet' && Boolean(contextMenuBlock.hiddenOnTablet)) ||
                (activeBreakpointId === 'mobile' && Boolean(contextMenuBlock.hiddenOnMobile));
            actions.setBlocksResponsiveVisibility(
              [contextMenuBlock.id],
              activeBreakpointId,
              isHidden ? 'inherit' : 'hidden'
            );
          }}
          onCreateComponent={
            !editingComponentId && contextMenuBlock.type !== 'ComponentInstance'
              ? () => {
                  const label = blockRegistry.has(contextMenuBlock.type)
                    ? blockRegistry.require(contextMenuBlock.type).displayName
                    : contextMenuBlock.type;
                  actions.createComponentFromSelection(
                    `${label} Component`,
                    'Custom',
                    selectedIds.length > 1 ? selectedIds : [contextMenuBlock.id]
                  );
                }
              : undefined
          }
          onSaveSection={
            !editingComponentId
              ? () => {
                  const label = blockRegistry.has(contextMenuBlock.type)
                    ? blockRegistry.require(contextMenuBlock.type).displayName
                    : contextMenuBlock.type;
                  actions.saveReusableSection(
                    `${label} Section`,
                    'Custom',
                    selectedIds.length > 1 ? selectedIds : [contextMenuBlock.id]
                  );
                }
              : undefined
          }
          onEditMainComponent={
            contextMenuBlock.type === 'ComponentInstance' && contextMenuBlock.componentInstance?.definitionId
              ? () => actions.enterComponentEditMode(contextMenuBlock.componentInstance!.definitionId)
              : undefined
          }
          onResetOverrides={
            contextMenuBlock.type === 'ComponentInstance'
              ? () => actions.resetInstanceOverrides(contextMenuBlock.id, { kind: 'all' })
              : undefined
          }
          onDetachInstance={
            contextMenuBlock.type === 'ComponentInstance'
              ? () => actions.detachComponentInstance(contextMenuBlock.id)
              : undefined
          }
          onDelete={() =>
            selectedIds.length > 1
              ? actions.removeBlocks(selectedIds)
              : actions.removeBlock(contextMenuBlock.id)
          }
        />
      )}

      {breakpointManagerOpen && (
        <BreakpointManagerDialog
          open={breakpointManagerOpen}
          onOpenChange={setBreakpointManagerOpen}
          project={project}
          activeBreakpointId={activeBreakpointId}
          onSelectBreakpoint={(bpId) => {
            actions.selectBreakpointTarget(bpId, { moveViewport: true });
          }}
          onCreateBreakpoint={actions.createBreakpoint}
          onUpdateBreakpoint={actions.updateBreakpoint}
          onDuplicateBreakpoint={actions.duplicateBreakpoint}
          onDeleteBreakpoint={actions.deleteBreakpoint}
        />
      )}
    </div>
  );
}
