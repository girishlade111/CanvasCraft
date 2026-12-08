# CanvasCraft Editor Architecture (Phase 01 + Phase 02)

This document summarizes the modular editor engine (Phase 01) and professional canvas & drag-and-drop architecture (Phase 02) built on top of the Phase 00 / 00.1 stabilization baseline.

## Layer Overview

1. **Types & Schemas (`src/lib/editor-types.ts`, `src/lib/project-schema.ts`, `src/editor/schemas/block-prop-schemas.ts`)**
   - `BlockPropsMap` defines typed property interfaces for all 37 registered block types (`Navbar` through `Footer`).
   - `BLOCK_PROP_SCHEMAS` provides per-block Zod validation using `.passthrough()`.
   - `EditorComponent.locked?: boolean` provides persistent local element locking distinct from the reserved collaboration `lockedBy` metadata.
   - `SiteProject` remains at `version: 2`; viewport, zoom, pan, grid, guide, and snap preferences remain strictly outside `SiteProject`.

2. **Centralized Block Registry (`src/editor/registry/`)**
   - `CORE_BLOCK_DEFINITIONS` registers all 37 blocks (`Structure: 9`, `Content: 15`, `Conversion: 7`, `Business: 6`).
   - `blockRegistry.createBlock(type, id)` clones defaults with `structuredClone`.

3. **External Store, Multi-Selection, Locking, & Transactions (`src/editor/store/`, `src/editor/selectors/`)**
   - `EditorEngineStore` partitions state into `document`, `ui` (including `selectedIds`, `selectedId`, `viewport`), `operational`, and `history`.
   - Ephemeral UI changes (`setZoom`, `setPan`, `setViewport`, `setActiveTool`, `setSelection`, `toggleSelectBlock`, `clearSelection`) never dirty the document, record undo history, or trigger `AutosaveCoordinator`.
   - Visual preferences (`showGrid`, `showGuides`, `showDimensions`, `snappingEnabled`) persist independently in `localStorage`.
   - `beginTransaction()`, `commitTransaction()`, and `cancelTransaction()` group continuous visual gestures (such as resize) into a single atomic history entry or cleanly restore the pre-gesture baseline on Escape/cancel.
   - Atomic batch operations (`removeBlocks`, `duplicateBlocks`, `setBlocksLocked`, `setBlocksHiddenOnDevice`) prune selected descendants so nested blocks are never double-processed and enforce ancestor/self lock policy across canvas, Layers, shortcuts, and bridge messages.

4. **Canvas Workspace, Viewport, & Geometry (`src/editor/canvas/`)**
   - **Viewport (`src/editor/canvas/viewport/viewport-state.ts`)**: Zoom range `10%–400%` (`ZOOM_MIN = 0.1`, `ZOOM_MAX = 4.0`), presets (`25%–400%`), pointer-centered `zoomAtPoint`, `computeFitToScreen`, and bounded pan (`[-4000, 4000]`). Visual zoom scales the stage container via `transform: scale(zoom)` without altering internal device CSS widths (`desktop` flexible / `>=1024px` when zoomed, `tablet: 768px`, `mobile: 390px`).
   - **Pan & Hand Tool (`src/editor/canvas/canvas-frame-host.tsx`)**: Hand tool (`H`), `Space + drag` (suppressed in inputs/contentEditable), and middle-mouse drag pan the outer workspace cleanly with window-blur/Escape cleanup.
   - **Geometry Engine (`src/editor/canvas/geometry/canvas-geometry.ts`)**: Canonical conversions across browser client points, workspace coordinates, scaled workspace coordinates, iframe-local viewport coordinates, and 1:1 website stage CSS coordinates.

5. **Selection, Marquee, Overlays, Context Menus & Shortcuts**
   - **Selection Engine (`src/editor/canvas/selection/selection-engine.ts`)**: Single click, `Shift` range/extend, `Ctrl/Cmd` toggle, marquee intersection (`collectMarqueeMatches` excluding locked/hidden blocks), and ancestor-descendant pruning.
   - **Overlay Layer (`src/editor/canvas/overlays/canvas-overlays.tsx`, `src/editor/canvas/toolbar/floating-element-toolbar.tsx`)**: Rendered in the editor workspace outside website DOM/export; displays unscaled selection boxes, hover outlines, dimension badges, resize handles, snap/alignment guides, Alt-key spacing measurements, drop indicators, marquee boxes, and the floating element toolbar.
   - **Context Menus & Clipboard (`src/editor/canvas/overlays/element-context-menu.tsx`, `src/editor/canvas/clipboard/block-clipboard.ts`)**: Right-click menu for Select Parent, Duplicate, Copy/Paste (fresh IDs), Copy/Paste Compatible Styles, Reorder, Lock/Unlock, Device Visibility, and Delete.
   - **Shortcuts (`src/editor/canvas/shortcuts/shortcut-registry.ts`)**: Centralized bindings (`V`, `H`, `F`, `Space+drag`, `Ctrl/Cmd +/-/0`, `Ctrl/Cmd+Z/Shift+Z/Y/S/D/C/V`, `Alt+ArrowUp/Down`, `Delete/Backspace`, `Escape`, `?`) with shared dialog and editable-target guards.

6. **Layout-Aware Resize, Snapping, & Export**
   - **Capabilities & Engine (`src/editor/canvas/resize/resize-capabilities.ts`, `resize-engine.ts`)**: Exposes handles appropriate to document-flow blocks (8-way + `Shift` aspect-ratio lock for `Image`/`Video`/`Map`, vertical for `Spacer`, width/minHeight for containers/grids/columns/cards, horizontal `maxWidth` for content blocks, disabled for full-bleed `Navbar`/`Footer` and grid-track-constrained widths).
   - **Snapping (`src/editor/canvas/snapping/snap-engine.ts`)**: Zoom-aware snap thresholds (`thresholdPx / zoom`), sibling width/height matching, parent edge/center snapping, 8px increments, and `Alt` bypass.
   - **Style Resolution & Export (`src/editor/rendering/style-resolver.ts`, `src/lib/editor-export.ts`, `src/lib/nextjs-export.ts`)**: Resolves `width`, `height`, `minWidth`, `maxWidth`, `minHeight`, `maxHeight`, and `aspectRatio` per breakpoint (`desktop` -> `tablet` -> `mobile`) while omitting all editor overlays and `locked` metadata from preview and exports.

7. **Advanced Drag-and-Drop & Cross-Frame Bridge**
   - **Drop Target Engine (`src/editor/canvas/drag-drop/drop-target-engine.ts`, `drag-session.ts`)**: Deterministic nested hit-testing supporting root, empty containers, flex-row/grid horizontal orientation, cross-container moves, cycle/depth/lock rejection without silent root fallback, and workspace/Layers edge auto-scrolling.
   - **Typed Bridge (`src/editor/bridge/canvas-bridge.ts`)**: Extends `canvascraft-canvas-bridge` (`version: 1`) with `UPDATE_TOOL`, `UPDATE_ACTIVE_DRAG`, `PREVIEW_BLOCK_STYLE`, `ELEMENT_GEOMETRY_UPDATE`, `CONTEXT_MENU_REQUEST`, and `DROP_TARGET_CHANGED`, validated by Zod, `origin`, `source`, `sessionId`, `projectId`, and `interactionId` deduplication.

## Phase 03 Readiness (Advanced Styling & Layout System)

- Phase 03 should extend `resolveBlockStyle` / `resolveExportWrapCss` (`src/editor/rendering/style-resolver.ts`) and `StylePanel` (`src/components/editor/style-panel.tsx`) with full box-model, typography, flex/grid, positioning, shadows, gradients, filters, transforms, and style classes, reusing `EditorEngineStore.updateBlockStyles`, `beginTransaction`/`commitTransaction`/`cancelTransaction`, and `PREVIEW_BLOCK_STYLE` for smooth live slider/drag previews without intermediate history bloat.
