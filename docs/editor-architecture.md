# CanvasCraft Editor Architecture (Phase 01)

This document summarizes the modular editor engine introduced in Phase 01 on top of the Phase 00 / 00.1 stabilization baseline.

## Layer Overview

1. **Types & Schemas (`src/lib/editor-types.ts`, `src/editor/schemas/block-prop-schemas.ts`)**
   - `BlockPropsMap` defines typed property interfaces for all 37 registered block types (`Navbar` through `Footer`).
   - `BLOCK_PROP_SCHEMAS` provides per-block Zod validation using `.passthrough()` so custom/legacy keys remain compatible across versions while invalid types or ranges are rejected at edit boundaries.
2. **Centralized Block Registry (`src/editor/registry/`)**
   - `CORE_BLOCK_DEFINITIONS` registers every block's `type`, `displayName`, `tile`, `category`, `defaultProps`, `defaultStyles`, `propsSchema`, `inspector` metadata, and `capabilities` (`isContainer`, `inlineEditableProps`, `renderingModes`, `export`).
   - `blockRegistry` (`BlockRegistry`) is the canonical source consumed by `ComponentLibrary`, `LayersPanel`, `SchemaInspector`, `src/lib/editor-data.ts`, `src/lib/block-tree.ts`, and `src/lib/project-schema.ts`.
   - `blockRegistry.createBlock(type, id)` clones defaults with `structuredClone` so instances never share mutable props/styles.
3. **External Store, Actions, & Selectors (`src/editor/store/`, `src/editor/selectors/`)**
   - `EditorEngineStore` partitions state into `document` (`project`, derived `blockIndex`), `ui` (selection, hover, device, preview, active inspector tab, variant, language, modals), `operational` (save status, conflicts, recovery, versions, peers), and `history` (`past`, `future`).
   - Ephemeral UI changes never dirty the document, record undo history, or trigger `AutosaveCoordinator`.
   - Document mutations pass through `commitDocument`, `insertBlockResult`, `moveBlockResult`, and `validateBlockProps`.
   - `EditorProvider` (`src/contexts/editor-provider.tsx`) wires `EditorEngineStore` to `AutosaveCoordinator`, `BroadcastChannel` tab sync (`src/lib/tab-sync.ts`), and IndexedDB storage (`StorageWriteResult`), while exposing both selective `useSyncExternalStore` hooks and the legacy `EditorContext`.
4. **Shared Style Resolution & Modular Rendering (`src/editor/rendering/`, `src/editor/blocks/`)**
   - `resolveBlockStyle` / `resolveResponsiveStyles` merge desktop -> tablet -> mobile overrides non-destructively and sanitize CSS declarations via `src/lib/sanitize.ts`.
   - Category renderers (`structure-renderers.tsx`, `content-renderers.tsx`, `conversion-renderers.tsx`, `business-renderers.tsx`) isolate per-block React state and side effects behind `RenderRuntimeContext` and `shouldPersistBusinessRecord` (`src/lib/preview-policy.ts`).
   - `BLOCK_RENDERERS` + `ModularBlockRenderer` wrap every block in `BlockErrorBoundary` with a non-destructive `UnsupportedBlockFallback`. `src/components/editor/block-renderer.tsx` delegates to `ModularBlockRenderer`.
5. **Isolated Iframe Canvas & Typed Bridge (`src/editor/canvas/`, `src/editor/bridge/`, `src/app/editor/canvas-frame/`)**
   - `/editor/canvas-frame` mounts `CanvasRuntime` in a dedicated Next.js App Router document isolated from the editor shell chrome and CSS tokens.
   - `CanvasFrameHost` communicates strictly over `postMessage` (`CANVAS_BRIDGE_PROTOCOL`, `version: 1`) verified by Zod schemas, `event.source`, `event.origin`, per-mount `sessionId`, and active `projectId`.
   - Note on security boundaries: `/editor/canvas-frame` provides **same-origin CSS, DOM, and responsive viewport isolation**, not an opaque cross-origin security sandbox (`allow-same-origin` is omitted only when no parent-origin fonts/DnD are needed; script/HTML safety continues to rely on `sanitize.ts` and `preview-policy.ts`).
6. **Export Adapter Foundation (`src/editor/adapters/export-adapter.ts`)**
   - Reuses `resolveExportWrapCss` and `collectResponsiveExportCss` in `src/lib/editor-export.ts`.
   - Reports per-block export parity honestly (`staticHtml: supported`, `nextJs: supported` for 6 core blocks and `partial` placeholder for remaining 31 until Phase 07).

## How to Add a New Website Block

1. Add the new block union key and prop interface in `src/lib/editor-types.ts` (`BlockType`, `BlockPropsMap`).
2. Add its Zod schema in `src/editor/schemas/block-prop-schemas.ts` (`BLOCK_PROP_SCHEMAS`).
3. Register its metadata, defaults, capabilities, and `inspector` fields in `src/editor/registry/definitions.ts`.
4. Implement its typed renderer in the matching `src/editor/blocks/*.tsx` module and register it in `BLOCK_RENDERERS` (`src/editor/rendering/renderer-registry.tsx`).
5. Add custom inspector controls in `src/editor/inspector/custom-editors.tsx` if needed (`type: 'custom'`).
6. Add static/React export support in `src/lib/editor-export.ts` / `src/lib/nextjs-export.ts` and update its `capabilities.export` declaration.
7. Add targeted tests covering defaults, schema validation, style resolution, and export safety under `tests/`.
