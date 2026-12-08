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

## Phase 03 — Advanced Styling & Layout System

Phase 03 replaces the flat style section with a modular Webflow/Framer-inspired visual CSS engine integrated into the canonical `SiteProject` v2 schema, `EditorEngineStore`, `ModularBlockRenderer`, `CanvasFrameHost`, `Preview`, `LiveSiteRunner`, and static/Next.js exporters.

### Style Architecture Layers

1. **Style Types (`src/editor/styles/types/style-types.ts`, `src/lib/editor-types.ts`)**
   - `StyleClassDefinition`, `DesignToken`, `BlockStateStyles`, `CssAnimationSpec`, `BackgroundLayer`, `BoxShadowItem`, `TextShadowItem`, `FilterItem`, `TransformConfig`, `TransitionItem`, `GridTrackSpec`.
   - Backward-compatible optional fields on `SiteProject` v2 (`styleClasses`, `designTokens`) and `EditorComponent` (`classNames`, `stateStyles`, `cssAnimation`).

2. **Canonical CSS Property Registry (`src/editor/styles/registry/css-property-registry.ts`)**
   - Centralized metadata for all supported CSS properties (`id`, `cssName`, `label`, `category`, `valueType`, `allowedUnits`, `allowedKeywords`, `min`/`max`, `allowNegative`, `responsive`, `pseudoState`, `inheritable`, `applicableContext`, `tokenCategory`, `exportSupport`).
   - `getBlockStyleCapabilities(blockType)` distinguishes block-specific style targets (`Navbar`/`Footer`, `Container`/`Grid`/`Columns`, `Button`/`Popup`, `Image`/`Video`/`Hero`).

3. **Property-Aware Validation & Structured Parsers (`src/editor/styles/validation/style-validator.ts`, `src/lib/sanitize.ts`)**
   - `validateStylePropertyValue` rejects unsupported property keys, invalid units, negative padding, excessive bounds, CSS declaration breakouts (`;`, `{`, `}`, `</style`), `expression()`, `@import`, `filter: url()`, and unsafe image protocols.
   - `sanitizeBackgroundImageCss` validates comma-separated background layers and routes `url(...)` strictly through `sanitizeImageUrl`.

4. **Design Tokens, Style Classes, Presets, & Animations**
   - **Tokens (`src/editor/styles/tokens/token-resolver.ts`)**: Project-scoped `--cc-tok-<safeId>` variables with cycle detection (`wouldCreateTokenCycle`) and safe delete (`detach` to resolved values or `clear`).
   - **Classes (`src/editor/styles/classes/style-class-engine.ts`)**: Create, rename, duplicate, assign multiple classes, shared edit propagation, local override clearing, and delete (`remove` or `detach` into local declarations).
   - **Presets (`src/editor/styles/presets/style-presets.ts`)**: 12 curated presets applied atomically as one history entry.
   - **Animations (`src/editor/styles/animation/animation-presets.ts`)**: 12 CSS keyframe presets + custom keyframe step editor generating collision-safe `@keyframes cc-kf-<blockId>-<animId>` with `prefers-reduced-motion` support.

5. **Shared Cascade & Scoped Stylesheet (`src/editor/rendering/style-resolver.ts`, `src/editor/styles/css-generation/css-generator.ts`)**
   - Precedence: Block/Theme defaults -> Design Tokens -> Reusable Classes (in assignment order) -> Block Local Styles -> Tablet Overrides -> Mobile Overrides -> Interactive Pseudo-States (`:hover`, `:focus`, `:focus-visible`, `:active`, `:disabled`) -> Ephemeral `liveStylePreview`.
   - Inline styles omit properties overridden by pseudo-states (`domWrap`) so native `:hover`/`:focus` CSS rules in `.cc-site-root` win without `!important` hacks.
   - `inlineFallback` confines `fixed` -> `sticky` and clamps `zIndex` to `[-20, 20]` without mutating persisted block data.

6. **Modular Style Inspector (`src/editor/inspector/style/`)**
   - Tabbed (`Style` / `Content` / `Motion` / `Settings`), searchable sections (`Classes & Presets`, `Layout` with Flex matrix & structured Grid track editor & Flex/Grid child placement, `Spacing` interactive visual box-model with real canvas dimensions, `Size`, `Position & Overflow`, `Typography`, `Backgrounds & Gradients`, `Borders & Radius`, `Shadows`, `Effects & Filters`, `Transforms`, `Design Tokens`).
   - Unit-aware controls (`CssUnitField`, `ColorTokenControl`, `CssKeywordSelect`, `CssSegmentedButtons`) with draft input protection, source indicators, and live slider previews via `beginTransaction`/`PREVIEW_BLOCK_STYLE`/`commitTransaction`/`cancelTransaction`.

### How to Add a New CSS Property

1. **Register metadata** in `src/editor/styles/registry/css-property-registry.ts`:
   ```ts
   caretColor: def('caretColor', 'Caret Color', 'typography', 'color', {
     tokenCategory: 'color',
     applicableContext: 'text',
   }),
   ```
2. **Verify validation** in `src/editor/styles/validation/style-validator.ts` (`validateStylePropertyValue` automatically handles `color`, `length`, `keyword`, `number`, `integer` from registry metadata; add custom branch only for compound CSS grammars).
3. **Verify block/layout capability gating** in `getBlockStyleCapabilities` / `isPropertyApplicableToContext`.
4. **Add or reuse an inspector control** in the matching section under `src/editor/inspector/style/sections/` (e.g., `ColorTokenControl` or `CssUnitField` wired to `onChangeStyle` / `onResetKey`).
5. **Confirm style resolution & renderer routing**: `resolveBlockStyle` and `generateProjectStylesheet` automatically include every registered property; if the property targets an inner semantic element (like `Heading` text or `Button` link), add it to `pickTypographyStyles` or `BUTTON_TARGET_STYLE_KEYS` in `src/editor/blocks/shared.tsx` and `css-generator.ts`.
6. **Confirm static/Next.js export** in `src/lib/editor-export.ts` (and `NEXTJS_STYLE_KEYS` in `src/lib/nextjs-export.ts` if applicable).
7. **Add regression tests** in `tests/phase03-style-system.test.ts` covering validation, cascade, and export output.

## Phase 04 — Advanced Responsive Website Builder

Phase 04 generalizes CanvasCraft from 3 fixed device buckets into a dynamic, desktop-first cascading `max-width` breakpoint engine while preserving `SiteProject` version 2 backward compatibility.

### Responsive Architecture Layers

1. **Responsive Types, Presets, & Breakpoint Engine (`src/editor/responsive/`)**
   - `BASE_BREAKPOINT_ID = 'desktop'` anchors all desktop-first base styles, classes, tokens, and visibility.
   - `project.breakpoints` stores custom/editable `ResponsiveBreakpoint` rules (`maxWidth`, `previewWidth`, optional `previewHeight`, `enabled`) sorted descending by `maxWidth` so CSS cascade specificity runs largest -> smallest.
   - `DEVICE_PRESETS` (10 logical CSS viewport presets from 320x568 to 2560x1080) remain strictly decoupled from CSS breakpoint thresholds (`maxWidth`).
   - `resolveActiveBreakpointForWidth(breakpoints, width)` resolves the narrowest enabled `maxWidth >= width` rule (exact boundary inclusive); `getBreakpointCascadeChain` builds ordered `[largest .. target]` override chains.

2. **Migration & Backward Compatibility (`src/editor/responsive/migration/responsive-migration.ts`)**
   - `migrateResponsiveProjectData` runs idempotently inside `finalizeProject` / store normalization, converting legacy `hiddenOnDesktop`/`hiddenOnTablet`/`hiddenOnMobile` to `responsiveVisibility` (while keeping legacy flags in sync for older readers) and `stateStyles.tablet`/`mobile` to `stateStyles.responsive`.
   - Breakpoint keys use arbitrary IDs (`Record<string, ...>`) with safe deletion (`deleteBreakpointFromProject` blocks accidental deletion when referenced unless explicit `'transfer'` with `'keep-target'` / `'overwrite-target'` or `'remove'` is chosen).

3. **Ephemeral Viewport & Canvas Workspace (`src/editor/canvas/viewport/`)**
   - `CanvasViewportState` tracks arbitrary `viewportWidth` (`240–3840`), `viewportHeight` (`240–2400`), `viewportHeightMode` (`'auto' | 'fixed'`), `orientation`, `breakpointEditingMode` (`'auto' | 'pinned'`), `activeBreakpointId`, and `rulerUnit`.
   - Workspace zoom (`10%–400%`) scales the outer stage transform while preserving true 1:1 CSS layout width inside `canvas-frame-host.tsx` (using `ring-1` rather than border to prevent pixel subtraction on `contentWindow.innerWidth`).
   - `ResponsiveRuler` renders zoom-aware ticks with `0px` aligned to the stage left edge plus clickable breakpoint markers; left/right/bottom stage handles resize the live viewport via `rAF` without creating undo entries.

4. **Fluid CSS Math, Responsive Cascade, & Dynamic `@media` CSS**
   - `src/editor/styles/validation/fluid-css.ts` provides a recursive-descent validator for `min()`, `max()`, `clamp()`, and `calc()` with dimension/operator checks, nesting depth limit (`4`), and linear `generateFluidClamp` calculation.
   - `token-resolver.ts` adds breakpoint-specific CSS variable overrides (`--cc-tok-*`) for `fontSize`, `spacing`, and `radius` tokens.
   - `style-resolver.ts` and `css-generator.ts` omit inline responsive-overridden properties (`domWrap` / `collectResponsiveOverriddenKeys`) when `useMediaQueries: true` so descending `@media (max-width: <maxWidth>px)` rules target `.cc-b-<id>`, `.cc-layout-target`, `.cc-typo-target`, `.cc-btn-target`, and visibility restoration (`display: <resolved> !important`) accurately across true preview (`/editor/preview-frame`), Multi-Device Comparison, Live Site Runner, static HTML export (including `<picture><source>` media switching), and Next.js export.

5. **Responsive Diagnostics & Bridge (`src/editor/responsive/diagnostics/`, `src/editor/bridge/canvas-bridge.ts`)**
   - `scanRenderedResponsiveDiagnostics` evaluates real iframe DOM geometry for horizontal overflow, clipped containers, Grid child track conflicts at the active breakpoint, missing image `alt`, small tap-target heuristics, and fixed-height risks.
   - Typed Zod-validated bridge messages (`UPDATE_VIEWPORT`, `UPDATE_BREAKPOINT_CONTEXT`, `REQUEST_RESPONSIVE_DIAGNOSTICS`, `RESPONSIVE_DIAGNOSTICS_RESULT`) synchronize viewport state and diagnostics across the same-origin frame boundary.

### How to Add a Responsive-Capable Feature

1. **Extend persistent data** on `EditorComponent`, `StyleClassDefinition`, or `DesignToken` (using `Record<string, ...>` keyed by breakpoint ID, optional in Zod schemas in `src/lib/project-schema.ts`).
2. **Update migration & breakpoint lifecycle** in `responsive-migration.ts` and `breakpoint-engine.ts` (`countBreakpointReferences`, `deleteBreakpointFromProject`) so breakpoint transfer, duplication, and reference counting remain atomic and undoable.
3. **Resolve cascade order via `getBreakpointCascadeChain`** in `style-resolver.ts` / `css-generator.ts` rather than hardcoding `'tablet'` or `'mobile'` checks; ensure inline styles omit responsive-overridden keys when `@media` mode is active.
4. **Gate mutations through `EditorEngineStore`** with `isTargetLocked` enforcement and atomic `commitDocument` transactions.
5. **Verify parity across exports & isolated preview** (`src/lib/editor-export.ts`, `src/lib/nextjs-export.ts`, `/editor/preview-frame`) and add deterministic unit/regression tests in `tests/phase04-responsive-system.test.ts`.

## Phase 05 — Advanced Elements & Reusable Components

Phase 05 expands CanvasCraft into a modular component-driven website builder while preserving `SiteProject` version 2 backward compatibility, single-store authority in `EditorEngineStore`, and zero-overhead preview/export isolation.

### Phase 05 Architecture Layers

1. **Expanded Canonical Block Registry (`src/editor/registry/`, `src/editor/schemas/`, `src/editor/blocks/extended/`)**
   - Expands registered website blocks from 37 to **115** genuine block types across Structure, Content, Navigation, Media, Interactive, Forms, Social/Trust, Business, Conversion, Utility, and Components (`ComponentInstance`, `Slot`, `Section`, `MainContent`, etc.).
   - Every block type has typed TypeScript props (`src/lib/editor-types.ts`), Zod runtime schema validation (`extended-prop-schemas.ts`), default props/styles (`extended-definitions.ts`), modular React renderer (`src/editor/blocks/extended/`), layout-aware resize rules (`resize-capabilities.ts`), and static HTML/CSS/JS exporter (`src/editor/adapters/static-block-exporters.ts`).
   - `BlockRegistry` provides weighted search (`blockRegistry.search`), library visibility filtering (`listVisibleInLibrary`), category metadata (`listCategories`), and container child constraints (`canContainChild`).

2. **Element Library, Pre-Designed Sections, Favorites & Recent History (`src/components/editor/component-library.tsx`, `src/editor/sections/`)**
   - Five library views: `Elements`, `Sections`, `Comps`, `Favs`, `Recent`.
   - `SECTION_TEMPLATES` provides **52** pre-designed editable compositions across 13 categories (`Hero` through `Footers`), inserting fresh trees with collision-free block IDs (`insertSectionBlocks`).
   - Users can save page selections as persistent `ReusableSectionTemplate` items (`project.reusableSections`) with rename, duplicate, insert, and delete actions.
   - Favorites and Recently Used element lists persist in ephemeral `localStorage` (`cc_library_prefs_v1`) outside `SiteProject` undo history.

3. **Reusable Components, Main Component Editing, Overrides, Variants, & Slots (`src/editor/components/`)**
   - **`ComponentDefinition` (`project.componentDefinitions`)**: Stores canonical `rootTree`, `properties` (`ComponentPropertyDef`), `variants` (`ComponentVariantDef`), and extracted `slots` (`ComponentSlotDef`).
   - **Main Component Edit Mode (`ui.editingComponentId`)**: Switches `getActiveEditorBlocks`, `buildBlockIndex`, `mapActiveEditorBlocks`, and the isolated iframe `LOAD_DOCUMENT` runtime to edit `def.rootTree` directly while edits synchronize automatically to every linked instance.
   - **Instance Resolution (`resolveComponentInstance`)**: Merges layers deterministically: base definition node -> active variant node overrides -> exposed property bindings (instance > variant > default) -> instance node overrides -> instance root styles/classes. Non-slot nodes receive deterministic runtime IDs (`${instanceId}__${defNodeId}`), while `Slot` children stored in `slotContent[slotId]` preserve persistent IDs for direct canvas and Layers selection.
   - **Dependency Safety & Security (`dependency-graph.ts`, `component-security.ts`)**: Enforces bounded recursion (`MAX_COMPONENT_DEPTH = 8`, `MAX_RESOLVED_NODES = 500`), blocks direct/indirect component cycles (`wouldCreateComponentCycle`), validates safe two-segment property bindings (`props.<key>`, `styles.<key>`, `visible` rejecting `__proto__`/`constructor`/`prototype`), and supports `reconcileInstanceOverrides`, `detachComponentInstanceToBlocks`, and safe deletion (`cancel` / `detach` / `remove`).

4. **Global Website Components & Parity (`getEffectivePageBlocks`, `SitePanel`, Exporters)**
   - `project.globals.globalAssignments` binds reusable components to `announcement`, `header`, `footer`, and `section` roles across all pages without duplicating blocks into `page.blocks`, honoring per-page `excludedPageIds`.
   - Canvas, Layers, Preview, Staging, Live Site Runner, `ProjectStylesheet`, `export-adapter.ts`, `generateSite`, and `generateNextJsProject` resolve `getEffectivePageBlocks` + `expandBlockTreeForExport` consistently.

### Developer Extension Examples

- **Add a new Block Type**: Define props in `src/lib/editor-types.ts`, add Zod schema in `extended-prop-schemas.ts`, register definition in `extended-definitions.ts`, map React renderer in `src/editor/blocks/extended/` + `renderer-registry.tsx`, configure resize capability in `resize-capabilities.ts`, and add static HTML/JS output in `static-block-exporters.ts`.
- **Add a Section Template**: Append a `SectionTemplate` entry using `node()` in `src/editor/sections/section-library.ts` with `previewHint` metadata and responsive container layouts.
- **Create Component / Expose Property / Variant / Slot / Global**: Call `EditorEngineStore` actions `createComponentFromSelection`, `exposeComponentProperty` (targeting safe `props.<field>`, `styles.<field>`, or `visible`), `createComponentVariant`, `insertBlockIntoSlot`, and `assignGlobalComponent`.

## Phase 06 — Advanced Project, Page, Template & Asset Management

Phase 06 upgrades CanvasCraft's dashboard, project lifecycle, page hierarchy, full-site templates, asset library, version history, portable `.canvascraft.zip` packaging, recovery workflows, and storage maintenance on top of `SiteProject` version 2 and IndexedDB (`canvascraft_db_v2`, schema version 2).

### Phase 06 Architecture Layers

1. **Storage Schema & Atomic Persistence (`src/lib/storage/idb.ts`)**
   - Non-destructive IndexedDB upgrade from `DB_VERSION = 1` to `DB_VERSION = 2`, preserving all 12 v1 stores (`sites`, `versions`, `media`, `submissions`, `orders`, `bookings`, `comments`, `subscribers`, `analytics`, `members`, `workflowLogs`, `plugins`) and adding 6 management stores: `projectMeta`, `projectFolders`, `assetFolders`, `assetBlobs`, `customTemplates`, and `recoveryRecords`.
   - Handles `onblocked`, `QuotaExceededError`, `DataCloneError`, and transaction aborts via operation-scoped `StorageWriteResult`. Binary `Blob` records (`assetBlobs`) never falsely claim `localStorage` fallback support.
   - `saveSiteWithMeta` and `deleteSiteAtomically` execute multi-store `readwrite` transactions atomically while protecting shared `media` / `assetBlobs` referenced by other projects, versions, or templates.

2. **Project Metadata, Folders, Thumbnails, & Lifecycle (`src/features/projects/`, `src/features/dashboard/`)**
   - `ProjectMetadataRecord` decouples dashboard state (folders, favorites, archive/trash lifecycle, `lastOpenedAt`, estimated byte size, schematic thumbnail) from full `SiteProject` documents so opening, favoriting, or moving projects never mutates document revision history.
   - `generateProjectSchematicThumbnail` generates deterministic, privacy-safe SVG layout schematics (`kind: 'schematic'`) without mounting live iframes or executing scripts.
   - `ProjectsWorkspace`, `ProjectWizardModal`, `TemplateGalleryView`, and `StorageMaintenancePanel` provide grid/list views, search, multi-filter, sort, nested folders (cycle/depth guarded + safe non-empty folder relocation), duplication (stripping credentials/orders/submissions/publication state), archive/unarchive, trash/restore, and impact-verified permanent deletion.

3. **Advanced Page Management (`src/features/pages/`, `EditorEngineStore`)**
   - `SitePage` and `SiteProject` add backward-compatible `homepagePageId`, `isHomepage`, `parentId`, `folderId`, `pageFolders`, `status` (`active | draft | hidden | excluded`), `excludeFromExport`, `ogTitle`, `ogDescription`, `noFollow`, `includeInSitemap`, and bounded `deletedPages` recovery snapshots.
   - `validatePageSlug` rejects empty, reserved, traversal, extension-conflicting, and duplicate slugs; `validateRedirectRule` prevents circular and >3-hop redirect chains; `scanPageInternalReferences` + `rewriteInternalPageLinks` track and safely update internal links across pages, components, sections, and globals.

4. **Full-Site Templates & Cross-Project Dependency Transfer (`src/features/templates/`, `src/features/portability/dependency-transfer.ts`)**
   - Expands full-site templates from 6 to **34** multi-page blueprints (`FULL_SITE_TEMPLATES`) across 8 categories plus custom local templates (`customTemplates` store, JSON export/import).
   - `collectBlockDependencies` and `transferDependenciesToProject` resolve transitive component definitions, style classes, design tokens, breakpoints, and `cc-asset://` references with deterministic ID remapping and cycle validation. Cross-project clipboard paste (`resolveClipboardBlocksPaste`) uses this pipeline rather than silently stripping component instances.

5. **Digital Asset Management (`src/features/assets/`, `src/components/editor/media-library.tsx`)**
   - Separates binary blobs (`assetBlobs`) from lightweight `MediaAsset` metadata while preserving legacy embedded `dataUrl` compatibility and `cc-asset://<id>` resolution across editor renderers and portable exports (`resolveProjectAssetsForPortableExport`).
   - Supports nested asset folders, multi-file upload with magic-byte verification, SHA-256 duplicate detection, SVG sanitization (`sanitizeUploadedSvgText`), comprehensive usage scanning (`scanAssetUsage`), block/project-wide replacement, safe deletion protection, canvas image editing, measured JPEG/WebP/PNG/AVIF optimization, downscale-only responsive variants (`320`–`1920`px), and local WOFF2/WOFF font registration.

6. **Versions, Portable Packages, Recovery & Storage Maintenance (`src/features/versions/`, `src/features/portability/`, `src/features/storage-management/`)**
   - Extends `SiteVersion` with `snapshotType` (`manual`, `auto_pre_restore`, `auto_pre_import`, `auto_pre_bulk`, `publish`), bounded automatic snapshot retention (`MAX_AUTO_SNAPSHOTS_PER_SITE = 10`, preserving manual versions), `diffProjectVersions` structural diffing, and `restoreVersionAsNewProject`.
   - `package-codec.ts` exports and validates `.canvascraft.zip` archives (`manifest.json`, `project.json`, `assets/`, `optional-versions/`, `checksums.json`) with path-traversal, extension, prototype-pollution, entry-count, actual decompressed byte-limit, and SHA-256 checksum checks.
   - `inspectStorageHealth` provides conservative maintenance inspection using `navigator.storage.estimate()` (explicitly labeled origin-wide) alongside measured store totals.

### Phase 06 Developer Extension Guidance

1. **Adding a Full-Site Template**: Append a `FullSiteTemplateEntry` to `NEW_FULL_SITE_TEMPLATES` in `src/features/templates/template-catalog.ts` using `buildBlueprintProject` so every template includes global header/footer components, multi-page navigation, responsive defaults, and passes `validateProject`.
2. **Introducing a New Asset Reference Type**: Register its MIME type & byte limit in `SUPPORTED_UPLOAD_MIME_TYPES` and `verifyMagicSignature` in `src/features/assets/upload-pipeline.ts`, add runtime resolution in `src/features/assets/asset-resolver.ts`, and add export packaging support in `resolveProjectAssetsForPortableExport`.
3. **Adding a New Asset Dependency Scanner**: Extend `scanProjectForAsset` and `replaceAssetReferencesInProject` in `src/features/assets/usage-tracker.ts` so deletion safety and project-wide replacement cover the new structure.
4. **Extending Portable Project Packages**: Update `PortablePackageManifest` and `isSafeArchiveEntryPath` allowlists in `src/features/portability/package-codec.ts`, include SHA-256 checksums in `checksums.json`, and validate extracted entries before committing to storage.
5. **Implementing a Compatible Storage Migration**: Increment `DB_VERSION` in `src/lib/storage/idb.ts` and add non-destructive store/index creation inside `applySchemaUpgrade` (`if (!db.objectStoreNames.contains(...))`) without deleting or truncating existing user records.

## Phase 07 — Professional Code Export Engine

Phase 07 introduces a unified, non-destructive website export compiler (`src/editor/export/`) that converts `SiteProject` v2 websites into standalone deployable Pure HTML/CSS/JS bundles and independent Next.js 15 App Router + React 18 + TypeScript projects without mutating the editor project or depending on CanvasCraft at runtime.

### Phase 07 Architecture Layers

1. **Snapshot, Normalization & Route Resolution (`src/editor/export/core/`, `src/editor/export/normalization/`)**
   - `createImmutableExportSnapshot`: Captures deep-frozen read-only snapshots of `draft`, `published`, or historical `SiteVersion` records validated via `normalizeProject`, emitting deterministic revision signatures (`rev-...`).
   - `resolveExportRoutes` & `normalizeRouteSegments`: Resolves page hierarchies, clean folder routes (`/about/index.html`, `/services/design/index.html`, `src/app/services/design/page.tsx`) or flat `.html` routes, homepage mapping (`/`), localized routes with RTL/hreflang awareness, CMS detail pages, collision disambiguation, reserved-segment avoidance, and Windows-reserved basename guards.
   - `expandPageTreeForExport`: Deterministically expands reusable `ComponentInstance` nodes, variants, property bindings, slot content, global components (`header`, `footer`, `announcement`, `section`), and cycle/node limits (`MAX_EXPORT_EXPANDED_NODES = 15000`).
   - `buildExportDocument`: Projects `ExportSnapshot` onto a public-only `ExportDocument` allowlist (excluding private workflow actions, credentials, team metadata, deleted pages, payment keys, and internal editor snapshots), computes dependency closure when `excludedLinkPolicy === 'include_linked'`, and collects only required runtime modules.

2. **Canonical Adapter Registry & Target Exporters (`src/editor/export/adapters/`, `src/editor/export/targets/`)**
   - `adapter-registry.ts`: Explicit metadata coverage across all **115** registered `BlockType` entries tracking static markup/interaction, Next.js markup/interaction, child containers, assets, required runtime modules, and backend boundaries.
   - `static-block-exporters.ts` & `static-target.ts`: Semantic escaped HTML5 rendering for all 115 blocks, custom ARIA listbox controls (no native `<select>`), inline SVG icons, `<picture><source>` + `srcset`/`sizes`, minimal CSS stylesheet (`compileExportStylesheet`), modular plain-JS runtime (`generateStaticRuntimeJs`), `sitemap.xml` (when valid `baseUrl` is configured), `robots.txt`, and `_redirects`.
   - `nextjs-block-exporters.ts`, `nextjs-runtime-components.ts` & `nextjs-target.ts`: Genuine Server JSX and modular `'use client'` Client Components for all 115 blocks, App Router pages with `Metadata`, `RootLayout`, `globals.css`, `package.json`, `tsconfig.json`, `next.config.mjs` (redirects, basePath, optional `output: 'export'`), and Tailwind v3 config.

3. **Asset Collector, Binary Packager, Preflight & Virtual Output Guard (`src/editor/export/assets/`, `src/editor/export/packaging/`)**
   - `collectExportAssetDependencies` & `packageExportAssets`: Resolves local `cc-asset://<id>` binary records from IndexedDB `assetBlobs`, decodes/validates legacy `data:` URLs (with SVG sanitization), packages downscale responsive variants and local WOFF2/WOFF font files into `@font-face`, deduplicates binary files by SHA-256 content digest, flags missing assets, and rewrites HTML/JSX/CSS references safely.
   - `runExportPreflight` & `validateOutputFileTree`: Validates unknown adapters, missing assets, invalid breakpoints/tokens/styles, redirect chains, public `baseUrl`, leaked internal `cc-asset://` or `blob:` URIs, Windows reserved names, case-insensitive path collisions, and path traversal before ZIP compression (`packageExportFilesAsZip`, capped at 100 MB).
   - `ExportDialog` & `CodePreview` (`src/editor/export/ui/`): Lazy-loaded from `EditorHeader` (`next/dynamic`) with target selection, snapshot source picker, selected-page scope, preflight diagnostics, 11-stage progress with cancellation (`AbortController`), virtual code preview, and clear separation between deployable code exports and editable `.canvascraft.zip` / `.json` backups.

### Phase 07 Developer Guides

1. **Registering & Updating a Block Export Adapter**: Add explicit metadata in `ADAPTER_SPEC_MAP` (`src/editor/export/adapters/adapter-registry.ts`), add semantic HTML rendering in `src/editor/export/adapters/html/static-block-exporters.ts` + runtime hook in `src/editor/export/runtime/static-runtime.ts` if interactive, add genuine JSX or `'use client'` component mapping in `src/editor/export/adapters/nextjs/nextjs-block-exporters.ts`, and update `capabilities.export` in `src/editor/registry/`.
2. **Adding a New Target Exporter**: Create a target generator under `src/editor/export/targets/<target>/` consuming `ExportDocument`, `PackagedAssetsResult`, and `compileExportStylesheet`, register target file requirements in `validateOutputFileTree`, and wire it into `compileWebsiteExport` in `src/editor/export/core/export-compiler.ts`.
3. **Extending Export Asset & Font Packaging**: Add dependency scanning in `collectExportAssetDependencies` (`src/editor/export/assets/asset-collector.ts`), binary decoding/naming in `packageExportAssets` (`src/editor/export/assets/asset-packager.ts`), and path rewriting inside `rewriteDocumentAssets` and `rewriteMirrorBlocksForStylesheet`.
4. **Adding Interactive Behavior to Static & Next.js Exports**: Register a module name in `requiredRuntimeModules` (`adapter-registry.ts`), implement an idempotent modular initializer under `RUNTIME_MODULE_SCRIPTS` in `src/editor/export/runtime/static-runtime.ts`, and create a matching `'use client'` React component in `src/editor/export/targets/nextjs/nextjs-runtime-components.ts`.
5. **Adding a Preflight Check**: Append typed `ExportDiagnostic` checks (`PREFLIGHT_*`) in `runExportPreflight` (`src/editor/export/core/export-preflight.ts`) with severity (`error` | `warning` | `info`), affected page/block/asset context, and a clear `recommendedAction`.
6. **Testing Export Parity & Running Independent Build Verification**: Add block/template/security/packaging assertions in `tests/phase07-export-engine.test.ts`, serve generated static ZIP bundles over HTTP with headless Chrome verification, and extract generated Next.js projects to verify independent `npm install`, `npm run typecheck`, `npm run build`, and `npm run start`.

## Phase 08 — Backend, Authentication & Cloud Storage

Phase 08 adds an optional, local-first multi-tenant cloud SaaS foundation on top of Firebase Authentication (client), Next.js App Router API routes (`src/app/api/`), Firebase Admin SDK verification (`src/server/auth/`), Firestore + private Cloud Storage repositories (`src/server/repositories/`), and IndexedDB v3 (`cloudSyncQueue`) without disabling offline/guest editing or altering canonical `SiteProject` document ownership.

### Phase 08 Architecture Layers

1. **Environment & Security Boundaries (`src/lib/env/client-env.ts`, `src/server/config/server-env.ts`, `firestore.rules`, `storage.rules`)**
   - Separates browser-safe `NEXT_PUBLIC_FIREBASE_*` keys (`LOCAL_ONLY` vs `CLOUD_CONFIGURED`) from `server-only` Admin credentials (`FIREBASE_SERVICE_ACCOUNT_KEY` / `GOOGLE_APPLICATION_CREDENTIALS`). Missing credentials fail closed with `503 PROVIDER_UNAVAILABLE` on cloud API routes while keeping Guest/local editing operational.
   - `firestore.rules` and `storage.rules` lock down direct client reads and writes (`allow read, write: if false;`), routing all persistence, quota accounting, and revision concurrency through authenticated server API endpoints.

2. **Authentication, Verification & Workspace Authorization (`src/features/auth/`, `src/server/auth/`, `src/server/authorization/`)**
   - `AuthProvider` (`auth-provider.tsx`) manages Firebase Auth state (`loading`, `unauthenticated`, `authenticated`, `verificationRequired`, `configurationUnavailable`, `authenticationError`), token refresh, verification/password-reset flows (`/login`, `/signup`, `/forgot-password`, `/verify-email`, `/account`), multi-tab logout sync (`canvascraft_account_events`), and guest fallback.
   - `verifyAuthenticatedCaller` verifies `Authorization: Bearer <token>` via Firebase Admin `verifyIdToken` (rejecting query-string tokens and client-supplied owner claims); `authorizeWorkspaceOperation` & `authorizeProjectAccess` enforce workspace membership roles (`owner`, `admin`, `editor`, `viewer`) and cross-tenant isolation.

3. **Cloud Projects, Revisions, Private Assets & Local-First Sync (`src/app/api/`, `src/server/repositories/`, `src/features/cloud-sync/`, `src/features/migration/`)**
   - Server-mediated API endpoints (`/api/account`, `/api/workspaces`, `/api/projects`, `/api/projects/[id]/revisions`, `/duplicate`, `/archive`, `/trash`, `/restore`, `/versions`, `/versions/[vid]/restore`, `/api/folders`, `/api/assets`, `/api/assets/upload`, `/api/assets/[id]`, `/content`) enforce Zod allowlist schemas, request body bounds, magic-byte + SVG signature verification, RFC 6234 SHA-256 checksums (`src/lib/crypto-hash.ts`), workspace quota enforcement, and atomic Firestore CAS revision transactions (storing payloads > 400 KB in private Cloud Storage).
   - `CloudSyncCoordinator` works beside `AutosaveCoordinator`, persisting queued mutations in IDB v3 `cloudSyncQueue` scoped per `(accountId, projectId)` with idempotent `operationId` retries, offline survival, `409 REVISION_CONFLICT` detection (`CloudConflictDialog`), account cache isolation (`isProjectVisibleForSession`), explicit migration (`CloudMigrationDialog`), and cloud-aware export asset loading (`buildCloudAssetLoader`).

### Phase 08 Developer Guides

1. **Adding a Protected Backend Endpoint**: Create a route under `src/app/api/.../route.ts`, call `assertSameOriginForMutation` + `verifyAuthenticatedCaller` + `enforceRateLimit` + `authorizeWorkspaceOperation` (+ `authorizeProjectAccess` for project-scoped paths), validate payloads with `.strict()` Zod schemas (`src/server/validation/cloud-schemas.ts`), and return `jsonOk`/`jsonError` with `PRIVATE_SECURITY_HEADERS`.
2. **Adding an Authorized Repository Operation**: Declare the typed method on `CloudBackendRepositories` (`src/server/repositories/contracts.ts`) and implement both `FirestoreCloudRepositories` (enforcing workspace path scoping and transactions) and `MemoryTestRepositories` (`VITEST` test runtime only).
3. **Adding a Cloud Asset Type**: Register its MIME type & size cap in `ALLOWED_CLOUD_ASSET_MIME` and magic-byte header check in `checkBinaryMagicBytes` (`src/server/assets/server-asset-validation.ts`), keeping server object paths strictly generated as `workspaces/<wsId>/assets/<assetId>/...`.
4. **Adding a Synchronized Document Operation**: Extend `PendingSyncOperation['operationType']` in `src/lib/cloud-types.ts`, persist queued entries cleanly via `storage.saveCloudSyncOp` inside `CloudSyncCoordinator` (`src/features/cloud-sync/cloud-sync-coordinator.ts`), and include deterministic `operationId` keys for idempotent server replay.
5. **Testing Ownership Isolation**: Invoke route handlers directly inside Vitest with `setTestTokenVerifierForTests` and `MemoryTestRepositories` using distinct accounts (`acct-a`, `acct-b`), asserting cross-tenant `403`/`404` rejections across reads, writes, deletes, assets, folders, and versions.
6. **Configuring Firebase Provider Safely**: Copy `.env.example` to `.env.local` (never commit secrets or real service account keys), configure Firebase Auth (Email/Password and optional Google), create Firestore & private Cloud Storage buckets matching `FIREBASE_PROJECT_ID` / `FIREBASE_STORAGE_BUCKET`, and review `firestore.rules` + `storage.rules` prior to any manual deployment.




