import { z } from 'zod';
import type { PreviewDevice, SiteProject, SiteTheme } from '@/lib/editor-types';
import { blockRegistry } from '@/editor/registry';
import {
  VIEWPORT_HEIGHT_MAX,
  VIEWPORT_HEIGHT_MIN,
  VIEWPORT_WIDTH_MAX,
  VIEWPORT_WIDTH_MIN,
} from '@/editor/responsive/types/responsive-types';

export const CANVAS_BRIDGE_PROTOCOL = 'canvascraft-canvas-bridge' as const;
export const CANVAS_BRIDGE_VERSION = 1 as const;

const SafeIdSchema = z.string().min(1).max(200);
const BreakpointIdSchema = z.string().min(2).max(40).regex(/^[a-z0-9][a-z0-9_-]{1,39}$/);
const DeviceSchema = z.enum(['desktop', 'tablet', 'mobile']);
const ViewportWidthSchema = z.number().finite().min(VIEWPORT_WIDTH_MIN).max(VIEWPORT_WIDTH_MAX);
const ViewportHeightSchema = z.number().finite().min(VIEWPORT_HEIGHT_MIN).max(VIEWPORT_HEIGHT_MAX);
const FiniteCoordSchema = z.number().finite().min(-100_000).max(100_000);
const FiniteDimSchema = z.number().finite().min(0).max(100_000);

export const BridgeResponsiveDiagnosticSchema = z.object({
  id: SafeIdSchema,
  severity: z.enum(['error', 'warning', 'info']),
  category: z.enum(['overflow', 'clipping', 'grid', 'visibility', 'accessibility', 'layout']),
  breakpointId: BreakpointIdSchema,
  breakpointName: z.string().min(1).max(80),
  viewportWidth: ViewportWidthSchema,
  blockId: SafeIdSchema.optional(),
  blockLabel: z.string().max(120).optional(),
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(500),
  evidence: z.string().max(500),
  suggestion: z.string().max(500),
  classification: z.enum(['measured', 'heuristic']),
});

export const BridgeRectSchema = z.object({
  left: FiniteCoordSchema,
  top: FiniteCoordSchema,
  right: FiniteCoordSchema,
  bottom: FiniteCoordSchema,
  width: FiniteDimSchema,
  height: FiniteDimSchema,
});

const RectsMapSchema = z
  .record(SafeIdSchema, BridgeRectSchema)
  .refine((obj) => Object.keys(obj).length <= 2000, 'Too many geometry entries');

export const BridgeDragSourceSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('new'),
    blockType: z.string().refine((val) => blockRegistry.has(val), 'Unknown block type'),
  }),
  z.object({
    kind: z.literal('existing'),
    blockId: SafeIdSchema,
  }),
]);

export const BridgeDropTargetSchema = z.object({
  valid: z.boolean(),
  kind: z.enum(['before', 'after', 'inside-empty', 'inside-append', 'invalid']),
  parentId: SafeIdSchema.optional(),
  index: z.number().int().min(0).max(5000),
  orientation: z.enum(['horizontal', 'vertical']),
  indicatorRect: BridgeRectSchema.optional(),
  containerRect: BridgeRectSchema.optional(),
  targetBlockId: SafeIdSchema.optional(),
  reason: z.string().max(300).optional(),
});

const BaseEnvelope = z.object({
  protocol: z.literal(CANVAS_BRIDGE_PROTOCOL),
  version: z.literal(CANVAS_BRIDGE_VERSION),
  sessionId: z.string().min(8).max(200),
});

export const EditorToCanvasMessageSchema = z.discriminatedUnion('type', [
  BaseEnvelope.extend({
    type: z.literal('INITIALIZE_RUNTIME'),
    projectId: SafeIdSchema,
    device: DeviceSchema,
    breakpointId: BreakpointIdSchema.optional(),
    viewportWidth: ViewportWidthSchema.optional(),
    viewportHeight: ViewportHeightSchema.optional(),
    viewportHeightMode: z.enum(['auto', 'fixed']).optional(),
  }),
  BaseEnvelope.extend({
    type: z.literal('LOAD_DOCUMENT'),
    projectId: SafeIdSchema,
    revision: z.number().int().min(0),
    project: z.unknown(),
    activeVariant: z.enum(['A', 'B']),
    activeLang: z.string().min(1).max(20),
    device: DeviceSchema,
    breakpointId: BreakpointIdSchema.optional(),
    selectedId: SafeIdSchema.nullable(),
    selectedIds: z.array(SafeIdSchema).max(500).optional(),
    editingComponentId: SafeIdSchema.nullable().optional(),
  }),
  BaseEnvelope.extend({
    type: z.literal('UPDATE_THEME'),
    projectId: SafeIdSchema,
    theme: z.unknown(),
  }),
  BaseEnvelope.extend({
    type: z.literal('UPDATE_DEVICE'),
    device: DeviceSchema,
    breakpointId: BreakpointIdSchema.optional(),
  }),
  BaseEnvelope.extend({
    type: z.literal('UPDATE_VIEWPORT'),
    projectId: SafeIdSchema,
    width: ViewportWidthSchema,
    height: ViewportHeightSchema,
    heightMode: z.enum(['auto', 'fixed']),
    breakpointId: BreakpointIdSchema,
  }),
  BaseEnvelope.extend({
    type: z.literal('UPDATE_BREAKPOINT_CONTEXT'),
    projectId: SafeIdSchema,
    breakpointId: BreakpointIdSchema,
    useMediaQueries: z.boolean().optional(),
  }),
  BaseEnvelope.extend({
    type: z.literal('UPDATE_SELECTION'),
    selectedId: SafeIdSchema.nullable(),
    selectedIds: z.array(SafeIdSchema).max(500).optional(),
  }),
  BaseEnvelope.extend({
    type: z.literal('UPDATE_HOVER'),
    hoveredId: SafeIdSchema.nullable(),
  }),
  BaseEnvelope.extend({
    type: z.literal('UPDATE_TOOL'),
    activeTool: z.enum(['select', 'hand']),
    interactionDisabled: z.boolean().optional(),
  }),
  BaseEnvelope.extend({
    type: z.literal('UPDATE_ACTIVE_DRAG'),
    dragSource: BridgeDragSourceSchema.nullable(),
    label: z.string().max(120).optional(),
  }),
  BaseEnvelope.extend({
    type: z.literal('PREVIEW_BLOCK_STYLE'),
    projectId: SafeIdSchema,
    blockId: SafeIdSchema,
    device: BreakpointIdSchema,
    pseudoState: z.enum(['normal', 'hover', 'focus', 'focus-visible', 'active', 'disabled']).optional(),
    classId: SafeIdSchema.optional(),
    stylePatch: z.record(z.string(), z.union([z.string().max(2000), z.number().finite()])).nullable(),
  }),
  BaseEnvelope.extend({
    type: z.literal('UPDATE_STYLE_PREVIEW_STATE'),
    projectId: SafeIdSchema,
    selectedId: SafeIdSchema.nullable(),
    pseudoState: z.enum(['normal', 'hover', 'focus', 'focus-visible', 'active', 'disabled']),
  }),
  BaseEnvelope.extend({
    type: z.literal('REQUEST_MEASUREMENTS'),
    projectId: SafeIdSchema,
  }),
  BaseEnvelope.extend({
    type: z.literal('REQUEST_RESPONSIVE_DIAGNOSTICS'),
    projectId: SafeIdSchema,
    breakpointId: BreakpointIdSchema,
    viewportWidth: ViewportWidthSchema,
    viewportHeight: ViewportHeightSchema,
  }),
]);

export const CanvasToEditorMessageSchema = z.discriminatedUnion('type', [
  BaseEnvelope.extend({
    type: z.literal('RUNTIME_READY'),
  }),
  BaseEnvelope.extend({
    type: z.literal('RUNTIME_ERROR'),
    message: z.string().max(2000),
    blockId: SafeIdSchema.optional(),
  }),
  BaseEnvelope.extend({
    type: z.literal('SELECT_ELEMENT'),
    projectId: SafeIdSchema,
    blockId: SafeIdSchema.nullable(),
    shiftKey: z.boolean().optional(),
    metaKey: z.boolean().optional(),
    ctrlKey: z.boolean().optional(),
  }),
  BaseEnvelope.extend({
    type: z.literal('HOVER_ELEMENT'),
    projectId: SafeIdSchema,
    blockId: SafeIdSchema.nullable(),
  }),
  BaseEnvelope.extend({
    type: z.literal('UPDATE_ELEMENT_CONTENT'),
    projectId: SafeIdSchema,
    blockId: SafeIdSchema,
    propKey: z.string().min(1).max(100),
    value: z.string().max(100_000),
    revision: z.number().int().min(0),
  }),
  BaseEnvelope.extend({
    type: z.literal('REQUEST_ELEMENT_INSERT'),
    projectId: SafeIdSchema,
    blockType: z.string().refine((val) => blockRegistry.has(val), 'Unknown block type'),
    index: z.number().int().min(0).max(5000).optional(),
    parentId: SafeIdSchema.optional(),
    interactionId: z.string().max(120).optional(),
  }),
  BaseEnvelope.extend({
    type: z.literal('REQUEST_ELEMENT_MOVE'),
    projectId: SafeIdSchema,
    blockId: SafeIdSchema,
    toIndex: z.number().int().min(0).max(5000),
    targetParentId: SafeIdSchema.optional(),
    interactionId: z.string().max(120).optional(),
  }),
  BaseEnvelope.extend({
    type: z.literal('REQUEST_ELEMENT_DELETE'),
    projectId: SafeIdSchema,
    blockId: SafeIdSchema,
  }),
  BaseEnvelope.extend({
    type: z.literal('REQUEST_ELEMENT_DUPLICATE'),
    projectId: SafeIdSchema,
    blockId: SafeIdSchema,
  }),
  BaseEnvelope.extend({
    type: z.literal('KEY_ACTION'),
    projectId: SafeIdSchema,
    action: z.enum([
      'undo',
      'redo',
      'save',
      'escape',
      'delete',
      'duplicate',
      'copy',
      'paste',
      'tool_select',
      'tool_hand',
      'fit',
      'zoom_in',
      'zoom_out',
      'zoom_reset',
      'move_up',
      'move_down',
      'help',
    ]),
  }),
  BaseEnvelope.extend({
    type: z.literal('CONTENT_SIZE_CHANGED'),
    height: FiniteDimSchema,
  }),
  BaseEnvelope.extend({
    type: z.literal('ELEMENT_GEOMETRY_UPDATE'),
    projectId: SafeIdSchema,
    revision: z.number().int().min(0),
    stageWidth: FiniteDimSchema,
    stageHeight: FiniteDimSchema,
    rects: RectsMapSchema,
  }),
  BaseEnvelope.extend({
    type: z.literal('CONTEXT_MENU_REQUEST'),
    projectId: SafeIdSchema,
    blockId: SafeIdSchema.nullable(),
    clientX: FiniteCoordSchema,
    clientY: FiniteCoordSchema,
  }),
  BaseEnvelope.extend({
    type: z.literal('DROP_TARGET_CHANGED'),
    projectId: SafeIdSchema,
    target: BridgeDropTargetSchema.nullable(),
    clientX: FiniteCoordSchema.optional(),
    clientY: FiniteCoordSchema.optional(),
    dragLabel: z.string().max(120).optional(),
  }),
  BaseEnvelope.extend({
    type: z.literal('RESPONSIVE_DIAGNOSTICS_RESULT'),
    projectId: SafeIdSchema,
    viewportWidth: ViewportWidthSchema,
    viewportHeight: ViewportHeightSchema,
    breakpointId: BreakpointIdSchema,
    breakpointName: z.string().min(1).max(80),
    documentScrollWidth: FiniteDimSchema,
    documentClientWidth: FiniteDimSchema,
    hasGlobalOverflow: z.boolean(),
    diagnostics: z.array(BridgeResponsiveDiagnosticSchema).max(100),
  }),
]);

export type EditorToCanvasMessage =
    | {
        protocol: typeof CANVAS_BRIDGE_PROTOCOL;
        version: typeof CANVAS_BRIDGE_VERSION;
        sessionId: string;
        type: 'INITIALIZE_RUNTIME';
        projectId: string;
        device: PreviewDevice;
        breakpointId?: string;
        viewportWidth?: number;
        viewportHeight?: number;
        viewportHeightMode?: 'auto' | 'fixed';
      }
    | {
        protocol: typeof CANVAS_BRIDGE_PROTOCOL;
        version: typeof CANVAS_BRIDGE_VERSION;
        sessionId: string;
        type: 'LOAD_DOCUMENT';
        projectId: string;
        revision: number;
        project: SiteProject;
        activeVariant: 'A' | 'B';
        activeLang: string;
        device: PreviewDevice;
        breakpointId?: string;
        selectedId: string | null;
        selectedIds?: string[];
        editingComponentId?: string | null;
      }
    | {
        protocol: typeof CANVAS_BRIDGE_PROTOCOL;
        version: typeof CANVAS_BRIDGE_VERSION;
        sessionId: string;
        type: 'UPDATE_THEME';
        projectId: string;
        theme: SiteTheme;
      }
    | {
        protocol: typeof CANVAS_BRIDGE_PROTOCOL;
        version: typeof CANVAS_BRIDGE_VERSION;
        sessionId: string;
        type: 'UPDATE_DEVICE';
        device: PreviewDevice;
        breakpointId?: string;
      }
    | {
        protocol: typeof CANVAS_BRIDGE_PROTOCOL;
        version: typeof CANVAS_BRIDGE_VERSION;
        sessionId: string;
        type: 'UPDATE_VIEWPORT';
        projectId: string;
        width: number;
        height: number;
        heightMode: 'auto' | 'fixed';
        breakpointId: string;
      }
    | {
        protocol: typeof CANVAS_BRIDGE_PROTOCOL;
        version: typeof CANVAS_BRIDGE_VERSION;
        sessionId: string;
        type: 'UPDATE_BREAKPOINT_CONTEXT';
        projectId: string;
        breakpointId: string;
        useMediaQueries?: boolean;
      }
  | {
      protocol: typeof CANVAS_BRIDGE_PROTOCOL;
      version: typeof CANVAS_BRIDGE_VERSION;
      sessionId: string;
      type: 'UPDATE_SELECTION';
      selectedId: string | null;
      selectedIds?: string[];
    }
  | {
      protocol: typeof CANVAS_BRIDGE_PROTOCOL;
      version: typeof CANVAS_BRIDGE_VERSION;
      sessionId: string;
      type: 'UPDATE_HOVER';
      hoveredId: string | null;
    }
  | {
      protocol: typeof CANVAS_BRIDGE_PROTOCOL;
      version: typeof CANVAS_BRIDGE_VERSION;
      sessionId: string;
      type: 'UPDATE_TOOL';
      activeTool: 'select' | 'hand';
      interactionDisabled?: boolean;
    }
  | {
      protocol: typeof CANVAS_BRIDGE_PROTOCOL;
      version: typeof CANVAS_BRIDGE_VERSION;
      sessionId: string;
      type: 'UPDATE_ACTIVE_DRAG';
      dragSource: z.infer<typeof BridgeDragSourceSchema> | null;
      label?: string;
    }
  | {
      protocol: typeof CANVAS_BRIDGE_PROTOCOL;
      version: typeof CANVAS_BRIDGE_VERSION;
      sessionId: string;
      type: 'PREVIEW_BLOCK_STYLE';
      projectId: string;
      blockId: string;
      device: string;
      pseudoState?: 'normal' | 'hover' | 'focus' | 'focus-visible' | 'active' | 'disabled';
      classId?: string;
      stylePatch: Record<string, string | number> | null;
    }
  | {
      protocol: typeof CANVAS_BRIDGE_PROTOCOL;
      version: typeof CANVAS_BRIDGE_VERSION;
      sessionId: string;
      type: 'UPDATE_STYLE_PREVIEW_STATE';
      projectId: string;
      selectedId: string | null;
      pseudoState: 'normal' | 'hover' | 'focus' | 'focus-visible' | 'active' | 'disabled';
    }
  | {
      protocol: typeof CANVAS_BRIDGE_PROTOCOL;
      version: typeof CANVAS_BRIDGE_VERSION;
      sessionId: string;
      type: 'REQUEST_MEASUREMENTS';
      projectId: string;
    }
  | {
      protocol: typeof CANVAS_BRIDGE_PROTOCOL;
      version: typeof CANVAS_BRIDGE_VERSION;
      sessionId: string;
      type: 'REQUEST_RESPONSIVE_DIAGNOSTICS';
      projectId: string;
      breakpointId: string;
      viewportWidth: number;
      viewportHeight: number;
    };

export type CanvasToEditorMessage = z.infer<typeof CanvasToEditorMessageSchema>;

export function createBridgeSessionToken(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `sess_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
}

export function makeBridgeEnvelope<T extends Record<string, unknown>>(
  sessionId: string,
  payload: T
): { protocol: typeof CANVAS_BRIDGE_PROTOCOL; version: typeof CANVAS_BRIDGE_VERSION; sessionId: string } & T {
  return {
    protocol: CANVAS_BRIDGE_PROTOCOL,
    version: CANVAS_BRIDGE_VERSION,
    sessionId,
    ...payload,
  };
}

export interface BridgeVerifyOptions {
  expectedSessionId: string;
  expectedOrigin: string;
  expectedSource?: MessageEventSource | null;
  expectedProjectId?: string;
}

export function parseCanvasToEditorMessage(
  event: Pick<MessageEvent, 'data' | 'origin' | 'source'>,
  opts: BridgeVerifyOptions
): CanvasToEditorMessage | null {
  if (opts.expectedOrigin && event.origin !== opts.expectedOrigin) {
    return null;
  }
  if (opts.expectedSource !== undefined && event.source !== opts.expectedSource) {
    return null;
  }
  const parsed = CanvasToEditorMessageSchema.safeParse(event.data);
  if (!parsed.success) return null;
  if (parsed.data.sessionId !== opts.expectedSessionId) return null;
  if (
    opts.expectedProjectId &&
    'projectId' in parsed.data &&
    parsed.data.projectId !== opts.expectedProjectId
  ) {
    return null;
  }
  return parsed.data;
}

export function parseEditorToCanvasMessage(
  event: Pick<MessageEvent, 'data' | 'origin' | 'source'>,
  opts: BridgeVerifyOptions
): EditorToCanvasMessage | null {
  if (opts.expectedOrigin && event.origin !== opts.expectedOrigin) {
    return null;
  }
  if (opts.expectedSource !== undefined && event.source !== opts.expectedSource) {
    return null;
  }
  const parsed = EditorToCanvasMessageSchema.safeParse(event.data);
  if (!parsed.success) return null;
  if (parsed.data.sessionId !== opts.expectedSessionId) return null;
  return parsed.data as EditorToCanvasMessage;
}
