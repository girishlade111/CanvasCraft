import { describe, expect, it } from 'vitest';
import {
  BASE_BREAKPOINT_ID,
  MAX_BREAKPOINT_WIDTH,
  MIN_BREAKPOINT_WIDTH,
} from '@/editor/responsive/types/responsive-types';
import {
  DEVICE_PRESETS,
  clampViewportHeight,
  clampViewportWidth,
  getOrientedDimensions,
} from '@/editor/responsive/presets/device-presets';
import {
  DEFAULT_BREAKPOINTS,
  countBreakpointReferences,
  deleteBreakpointFromProject,
  getBreakpointCascadeChain,
  getBreakpointWidthRangeLabel,
  getProjectBreakpoints,
  resolveActiveBreakpointForWidth,
  sortBreakpointsDescending,
  validateBreakpointInput,
} from '@/editor/responsive/breakpoints/breakpoint-engine';
import { migrateResponsiveProjectData } from '@/editor/responsive/migration/responsive-migration';
import {
  evaluateFluidClampPx,
  generateFluidClamp,
} from '@/editor/styles/validation/fluid-css';
import { validateStylePropertyValue } from '@/editor/styles/validation/style-validator';
import {
  collectResponsiveOverriddenKeys,
  resolveBlockStyle,
  resolveBlockStyleSource,
  resolveResponsiveStyles,
  resolveResponsiveVisibility,
} from '@/editor/rendering/style-resolver';
import { generateProjectStylesheet } from '@/editor/styles/css-generation/css-generator';
import {
  buildTokenLookup,
  createDesignToken,
  getTokenAuthoredValueForBreakpoint,
  resolveTokenValue,
} from '@/editor/styles/tokens/token-resolver';
import {
  createStyleClass,
  deleteStyleClassFromProject,
  resolveClassStylesForBlock,
} from '@/editor/styles/classes/style-class-engine';
import {
  parseCanvasToEditorMessage,
  parseEditorToCanvasMessage,
} from '@/editor/bridge/canvas-bridge';
import { scanRenderedResponsiveDiagnostics } from '@/editor/responsive/diagnostics/responsive-diagnostics';
import { EditorEngineStore } from '@/editor/store/editor-store';
import { starterProject } from '@/lib/editor-data';
import { generateSite } from '@/lib/editor-export';
import { generateNextJsProject } from '@/lib/nextjs-export';
import { normalizeProject } from '@/lib/project-schema';
import type { EditorComponent, SiteProject } from '@/lib/editor-types';

describe('Phase 04 — A. Breakpoint Model & Validation', () => {
  it('separates canonical breakpoint maxWidth thresholds from logical device preset widths', () => {
    expect(DEFAULT_BREAKPOINTS.map((b) => [b.id, b.maxWidth, b.previewWidth])).toEqual([
      ['tablet', 1024, 768],
      ['mobile', 720, 390],
    ]);
    expect(DEVICE_PRESETS.length).toBeGreaterThanOrEqual(8);
  });

  it('sorts breakpoints descending and computes unambiguous range labels', () => {
    const custom = [
      ...DEFAULT_BREAKPOINTS,
      { id: 'sm-laptop', name: 'Small Laptop', maxWidth: 1200, previewWidth: 1100, enabled: true },
    ];
    const sorted = sortBreakpointsDescending(custom);
    expect(sorted.map((b) => b.id)).toEqual(['sm-laptop', 'tablet', 'mobile']);
    expect(getBreakpointWidthRangeLabel(custom, BASE_BREAKPOINT_ID)).toContain('>= 1201px');
    expect(getBreakpointWidthRangeLabel(custom, 'tablet')).toContain('721px - 1024px');
    expect(getBreakpointWidthRangeLabel(custom, 'mobile')).toContain('<= 720px');
  });

  it('rejects duplicate maxWidth, out-of-range thresholds, reserved IDs, and excess breakpoints', () => {
    expect(
      validateBreakpointInput({ name: 'Dup Tablet', maxWidth: 1024 }, DEFAULT_BREAKPOINTS).ok
    ).toBe(false);
    expect(
      validateBreakpointInput({ name: 'Too Narrow', maxWidth: MIN_BREAKPOINT_WIDTH - 1 }, DEFAULT_BREAKPOINTS).ok
    ).toBe(false);
    expect(
      validateBreakpointInput({ name: 'Too Wide', maxWidth: MAX_BREAKPOINT_WIDTH + 1 }, DEFAULT_BREAKPOINTS).ok
    ).toBe(false);
    expect(
      validateBreakpointInput({ id: 'desktop', name: 'Desktop', maxWidth: 900 }, DEFAULT_BREAKPOINTS).ok
    ).toBe(false);
    const full = Array.from({ length: 16 }, (_, i) => ({
      id: `bp-${i}`,
      name: `BP ${i}`,
      maxWidth: 300 + i * 20,
      previewWidth: 300 + i * 20,
      enabled: true,
    }));
    expect(validateBreakpointInput({ name: 'Extra', maxWidth: 950 }, full).ok).toBe(false);
  });
});

describe('Phase 04 — B. Legacy Migration & Idempotency', () => {
  it('migrates legacy visibility and stateStyles deterministically and is idempotent', () => {
    const project = starterProject('Migration Test', 'mig-1');
    const block: EditorComponent = {
      id: 'legacy-hero',
      type: 'Heading',
      props: { text: 'Legacy', level: 'h1' },
      styles: { fontSize: '48px' },
      responsive: {
        tablet: { fontSize: '36px' },
        mobile: { fontSize: '24px' },
      },
      hiddenOnTablet: true,
      hiddenOnDesktop: false,
      stateStyles: {
        tablet: { hover: { color: '#ff0000' } },
        mobile: { focus: { opacity: '0.8' } },
      },
    };
    project.pages[0].blocks = [block];

    const first = migrateResponsiveProjectData(project);
    const second = migrateResponsiveProjectData(first);

    expect(second).toEqual(first);
    const migrated = first.pages[0].blocks[0];
    expect(migrated.hiddenOnTablet).toBe(true);
    expect(migrated.responsiveVisibility?.tablet).toBe('hidden');
    expect(migrated.stateStyles?.responsive?.tablet?.hover?.color).toBe('#ff0000');
    expect(migrated.stateStyles?.responsive?.mobile?.focus?.opacity).toBe('0.8');
  });

  it('survives schema finalizeProject with custom breakpoints and class responsive overrides', () => {
    const project = starterProject('Schema Roundtrip', 'sch-1');
    project.breakpoints = [
      { id: 'tablet', name: 'Tablet', maxWidth: 1024, previewWidth: 768, enabled: true },
      { id: 'phablet', name: 'Phablet', maxWidth: 820, previewWidth: 680, enabled: true },
      { id: 'mobile', name: 'Mobile', maxWidth: 720, previewWidth: 390, enabled: true },
    ];
    const finalized = normalizeProject(project, starterProject(project.name, project.id));
    expect(getProjectBreakpoints(finalized.project).map((b) => b.id)).toEqual(['tablet', 'phablet', 'mobile']);
  });
});

describe('Phase 04 — C. Desktop-First Cascade, Exact Boundaries, Visibility, Attribution', () => {
  it('resolves exact max-width boundary transitions across default and custom breakpoints', () => {
    const bps = [
      { id: 'tablet', name: 'Tablet', maxWidth: 1024, previewWidth: 768, enabled: true },
      { id: 'wide-mob', name: 'Wide Mobile', maxWidth: 820, previewWidth: 640, enabled: true },
      { id: 'mobile', name: 'Mobile', maxWidth: 720, previewWidth: 390, enabled: true },
    ];
    expect(resolveActiveBreakpointForWidth(bps, 1025).id).toBe(BASE_BREAKPOINT_ID);
    expect(resolveActiveBreakpointForWidth(bps, 1024).id).toBe('tablet');
    expect(resolveActiveBreakpointForWidth(bps, 821).id).toBe('tablet');
    expect(resolveActiveBreakpointForWidth(bps, 820).id).toBe('wide-mob');
    expect(resolveActiveBreakpointForWidth(bps, 721).id).toBe('wide-mob');
    expect(resolveActiveBreakpointForWidth(bps, 720).id).toBe('mobile');
    expect(getBreakpointCascadeChain(bps, 'mobile')).toEqual(['tablet', 'wide-mob', 'mobile']);
  });

  it('cascades class -> block -> inherited breakpoint -> direct breakpoint -> state and restores visibility', () => {
    const project = starterProject('Cascade Test', 'cas-1');
    project.breakpoints = [
      { id: 'tablet', name: 'Tablet', maxWidth: 1024, previewWidth: 768, enabled: true },
      { id: 'phablet', name: 'Phablet', maxWidth: 840, previewWidth: 640, enabled: true },
      { id: 'mobile', name: 'Mobile', maxWidth: 720, previewWidth: 390, enabled: true },
    ];
    const cls = createStyleClass('btn-base', { padding: '16px', fontSize: '18px' }, 'cls_btn');
    cls.responsive = {
      tablet: { fontSize: '16px' },
    };
    project.styleClasses = [cls];

    const blk: EditorComponent = {
      id: 'b_cas',
      type: 'Button',
      props: { label: 'Go', url: '#' },
      classNames: [cls.id],
      styles: { color: '#111111' },
      responsive: {
        tablet: { padding: '12px' },
        mobile: { color: '#ffffff' },
      },
      responsiveVisibility: {
        tablet: 'hidden',
        mobile: 'visible',
      },
    };
    project.pages[0].blocks = [blk];

    const atPhablet = resolveResponsiveStyles(blk, 'phablet', project);
    expect(atPhablet.padding).toBe('12px'); // inherited from tablet local override
    expect(atPhablet.fontSize).toBe('16px'); // inherited from tablet class override
    expect(atPhablet.color).toBe('#111111'); // inherited from desktop local

    const srcPadding = resolveBlockStyleSource(blk, 'padding', 'phablet', project, 'normal');
    expect(srcPadding.inheritedFrom).toBe('Tablet');
    expect(srcPadding.isDeviceOverride).toBe(false);

    const atMobile = resolveResponsiveStyles(blk, 'mobile', project);
    expect(atMobile.color).toBe('#ffffff');
    const srcColorMob = resolveBlockStyleSource(blk, 'color', 'mobile', project, 'normal');
    expect(srcColorMob.isDeviceOverride).toBe(true);
    expect(srcColorMob.sourceLabel).toBe('Mobile');

    expect(resolveResponsiveVisibility(blk, BASE_BREAKPOINT_ID, project).hidden).toBe(false);
    expect(resolveResponsiveVisibility(blk, 'tablet', project).hidden).toBe(true);
    expect(resolveResponsiveVisibility(blk, 'phablet', project).hidden).toBe(true);
    expect(resolveResponsiveVisibility(blk, 'mobile', project).hidden).toBe(false); // explicitly restored!
  });

  it('skips disabled breakpoints in cascade and auto-detection', () => {
    const bps = [
      { id: 'tablet', name: 'Tablet', maxWidth: 1024, previewWidth: 768, enabled: false },
      { id: 'mobile', name: 'Mobile', maxWidth: 720, previewWidth: 390, enabled: true },
    ];
    expect(resolveActiveBreakpointForWidth(bps, 900).id).toBe(BASE_BREAKPOINT_ID);
    expect(getBreakpointCascadeChain(bps, 'mobile')).toEqual(['mobile']);
  });
});

describe('Phase 04 — D. Viewport State Isolation & Persistence Purity', () => {
  it('keeps viewport size, presets, orientation, and editing mode out of undo history and dirty hooks', () => {
    let commits = 0;
    const store = new EditorEngineStore(starterProject('VP Purity', 'vp-1'), {
      onDocumentCommitted: () => {
        commits += 1;
      },
    });

    store.selectDevicePreset('mobile');
    expect(store.getState().ui.viewport.viewportWidth).toBe(390);
    expect(store.getState().ui.viewport.activeBreakpointId).toBe('mobile');

    store.setViewportDimensions(888, 666);
    expect(store.getState().ui.viewport.viewportWidth).toBe(888);
    expect(store.getState().ui.viewport.activeBreakpointId).toBe('tablet');

    store.setBreakpointEditingMode('pinned');
    store.selectBreakpointTarget('mobile');
    store.setViewportDimensions(1400, 900);
    expect(store.getState().ui.viewport.activeBreakpointId).toBe('mobile');

    store.toggleViewportOrientation();
    store.setViewportHeightMode('fixed');

    expect(commits).toBe(0);
    expect(store.getState().history.past.length).toBe(0);
    expect(clampViewportWidth(10)).toBe(240);
    expect(clampViewportHeight(99999)).toBe(2400);
    expect(getOrientedDimensions(768, 1024, 'landscape')).toEqual({ width: 1024, height: 768 });
  });
});

describe('Phase 04 — E. Breakpoint Operations, Safe Deletion, Undo, & Locks', () => {
  it('supports create, duplicate, reference count, transfer delete, undo restore, and lock guards', () => {
    const store = new EditorEngineStore(starterProject('BP Ops', 'bp-ops'));
    const blocks = store.getState().document.project.pages[0].blocks;
    const target = blocks.find((b) => b.type !== 'Navbar' && b.type !== 'Footer') || blocks[1] || blocks[0];
    expect(target).toBeDefined();

    const created = store.createBreakpoint({ name: 'Laptop Small', maxWidth: 1180, previewWidth: 1100 });
    expect(created.ok).toBe(true);
    const bpId = created.breakpointId!;

    store.updateBlockStyles(target.id, { paddingTop: '28px' }, bpId);
    const dup = store.duplicateBreakpoint(bpId, true);
    expect(dup.ok).toBe(true);
    const dupId = dup.breakpointId!;

    const refs = countBreakpointReferences(store.getState().document.project, dupId);
    expect(refs.totalReferences).toBe(1);

    // Verify transfer preserves overrides and is undoable
    store.updateBlockStyles(target.id, { marginBottom: '12px' }, dupId);
    const delFail = store.deleteBreakpoint(dupId, { mode: 'transfer', targetBreakpointId: dupId });
    expect(delFail.ok).toBe(false);

    const delTransfer = store.deleteBreakpoint(dupId, {
      mode: 'transfer',
      targetBreakpointId: 'tablet',
      conflictPolicy: 'overwrite-target',
    });
    expect(delTransfer.ok).toBe(true);
    expect(store.getState().document.project.breakpoints?.some((b) => b.id === dupId)).toBe(false);
    expect(
      store.getState().document.blockIndex.get(target.id)?.responsive?.tablet?.marginBottom
    ).toBe('12px');

    // Single undo restores both deleted breakpoint and un-transfers cleanly
    store.undo();
    expect(store.getState().document.project.breakpoints?.some((b) => b.id === dupId)).toBe(true);

    // Lock enforcement blocks breakpoint style mutations, resets, media, and presets
    store.setBlocksLocked([target.id], true);
    expect(store.updateBlockStyles(target.id, { color: '#ff0000' }, bpId).ok).toBe(false);
    expect(store.resetBlockBreakpointOverrides(target.id, bpId).ok).toBe(false);
  });
});

describe('Phase 04 — F. Fluid CSS Math Validation & Clamp Interpolation', () => {
  it('accepts valid clamp/min/max/calc expressions and blocks unsafe or malformed inputs', () => {
    expect(validateStylePropertyValue('fontSize', 'clamp(16px, 2vw + 12px, 48px)').ok).toBe(true);
    expect(validateStylePropertyValue('padding', 'clamp(12px, 3vw, 32px) clamp(16px, 4vw, 48px)').ok).toBe(true);
    expect(validateStylePropertyValue('maxWidth', 'min(100%, 1120px)').ok).toBe(true);
    expect(validateStylePropertyValue('width', 'calc(100% - 32px)').ok).toBe(true);

    expect(validateStylePropertyValue('fontSize', 'clamp(16px, expression(alert(1)), 48px)').ok).toBe(false);
    expect(validateStylePropertyValue('fontSize', '16px; color: red').ok).toBe(false);
    expect(validateStylePropertyValue('width', 'calc(100% / 0)').ok).toBe(false);
    expect(validateStylePropertyValue('width', 'clamp(clamp(clamp(clamp(clamp(1px, 2px, 3px), 2px, 3px), 2px, 3px), 2px, 3px), 2vw, 10px)').ok).toBe(false);
  });

  it('computes accurate linear fluid clamp() in px/rem and evaluates endpoints correctly', () => {
    const px = generateFluidClamp({
      minSize: 20,
      maxSize: 40,
      minViewport: 400,
      maxViewport: 1400,
      unit: 'px',
    });
    expect(px.ok).toBe(true);
    expect(px.css).toContain('clamp(20px,');
    expect(evaluateFluidClampPx(px.css!, 400)).toBeCloseTo(20, 1);
    expect(evaluateFluidClampPx(px.css!, 900)).toBeCloseTo(30, 1);
    expect(evaluateFluidClampPx(px.css!, 1400)).toBeCloseTo(40, 1);
    expect(evaluateFluidClampPx(px.css!, 2000)).toBeCloseTo(40, 1);

    const rem = generateFluidClamp({
      minSize: 1,
      maxSize: 2,
      minViewport: 400,
      maxViewport: 1200,
      unit: 'rem',
      rootFontSizePx: 16,
    });
    expect(rem.ok).toBe(true);
    expect(rem.css).toContain('rem');
  });
});

describe('Phase 04 — G. Dynamic CSS Generation, Tokens, Classes & Export Parity', () => {
  it('generates sorted descending @media blocks, responsive tokens, visibility restore, and exports', () => {
    const project = starterProject('Export Parity', 'exp-p4');
    project.breakpoints = [
      { id: 'mobile', name: 'Mobile', maxWidth: 640, previewWidth: 390, enabled: true },
      { id: 'tablet', name: 'Tablet', maxWidth: 1024, previewWidth: 768, enabled: true },
      { id: 'laptop', name: 'Laptop', maxWidth: 1280, previewWidth: 1200, enabled: true },
    ];
    const spacingTok = createDesignToken('Section Gap', 'spacing', '48px', 'tok_gap');
    spacingTok.responsiveValues = {
      tablet: '32px',
      mobile: '16px',
    };
    project.designTokens = [spacingTok];
    const tokMap = buildTokenLookup(project);
    expect(getTokenAuthoredValueForBreakpoint(spacingTok, 'tablet', ['tablet'])).toBe('32px');
    expect(resolveTokenValue('var(--cc-tok-tok_gap)', tokMap, new Set(), 0, 'mobile', ['laptop', 'tablet', 'mobile'])).toBe('16px');

    const gridBlock: EditorComponent = {
      id: 'g_1',
      type: 'Grid',
      props: { columns: 3, gap: 'var(--cc-tok-tok_gap)' },
      styles: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', padding: 'var(--cc-tok-tok_gap)' },
      responsive: {
        tablet: { gridTemplateColumns: '1fr 1fr' },
        mobile: { gridTemplateColumns: '1fr 1fr' },
      },
      responsiveVisibility: {
        tablet: 'hidden',
        mobile: 'visible',
      },
      children: [],
    };
    const imgBlock: EditorComponent = {
      id: 'img_1',
      type: 'Image',
      props: { src: 'https://example.com/hero-desktop.jpg', alt: 'Hero' },
      styles: {},
      responsiveMedia: {
        mobile: { src: 'https://example.com/hero-mobile.jpg', sizes: '100vw' },
        tablet: { src: 'https://example.com/hero-tablet.jpg' },
      },
    };
    project.pages[0].blocks = [gridBlock, imgBlock];

    // Check inline wrap omission for @media cascade
    const overridden = collectResponsiveOverriddenKeys(gridBlock, project);
    expect(overridden.has('gridTemplateColumns')).toBe(true);
    const renderedStyle = resolveBlockStyle({
      block: gridBlock,
      theme: project.theme,
      device: 'desktop',
      mode: 'export',
      project,
      useMediaQueries: true,
    });
    expect(renderedStyle.hidden).toBe(false);

    const css = generateProjectStylesheet(project, project.pages[0].blocks, {
      scopeSelector: '.cc-site-root',
      includeForcedStates: false,
    });
    const idx1280 = css.indexOf('@media (max-width:1280px)');
    const idx1024 = css.indexOf('@media (max-width:1024px)');
    const idx640 = css.indexOf('@media (max-width:640px)');
    expect(idx1280).toBeLessThan(idx1024);
    expect(idx1024).toBeLessThan(idx640);
    expect(css).toContain('--cc-tok-tok_gap:32px');
    expect(css).toContain('--cc-tok-tok_gap:16px');
    expect(css).toContain('.cc-layout-target');
    expect(css).toContain('display:grid !important');

    // Static HTML export
    const htmlFiles = generateSite(project);
    const indexHtml = htmlFiles['index.html'];
    expect(indexHtml).toContain('@media (max-width:1024px)');
    expect(indexHtml).toContain('@media (max-width:640px)');
    expect(indexHtml).toContain('<picture>');
    expect(indexHtml).toContain('media="(max-width: 640px)"');
    expect(indexHtml).toContain('media="(max-width: 1024px)"');
    // Custom mobile grid should NOT carry legacy .cc-grid-cols !important override
    expect(indexHtml).not.toContain('class="cc-grid-cols cc-layout-target"');
    expect(htmlFiles['styles.css']).not.toContain('.cc-hide-mobile');

    // Next.js export
    const nextFiles = generateNextJsProject(project);
    expect(nextFiles['src/app/globals.css']).toContain('@media (max-width:1024px)');
    expect(nextFiles['src/app/page.tsx']).toContain('className="cc-site-root"');

    // Class detach preserves responsive buckets across all breakpoints
    const cls = createStyleClass('card', { padding: '20px' }, 'c_card');
    cls.responsive = { custombp: { padding: '10px' } };
    const detached = deleteStyleClassFromProject(
      {
        ...project,
        styleClasses: [cls],
        pages: [{ ...project.pages[0], blocks: [{ ...gridBlock, classNames: [cls.id] }] }],
      },
      cls.id,
      'detach'
    );
    expect(detached.pages[0].blocks[0].responsive?.custombp?.padding).toBe('10px');
  });
});

describe('Phase 04 — H. Bridge Protocol Zod Validation', () => {
  it('validates viewport & diagnostic bridge messages and rejects untrusted origins or invalid bounds', () => {
    const sid = 'session-123456';
    const valid = parseEditorToCanvasMessage(
      {
        origin: 'https://editor.local',
        source: null,
        data: {
          protocol: 'canvascraft-canvas-bridge',
          version: 1,
          sessionId: sid,
          projectId: 'p-1',
          type: 'UPDATE_VIEWPORT',
          width: 640,
          height: 900,
          heightMode: 'fixed',
          breakpointId: 'mobile',
        },
      },
      { expectedOrigin: 'https://editor.local', expectedSessionId: sid }
    );
    expect(valid?.type).toBe('UPDATE_VIEWPORT');

    const badOrigin = parseEditorToCanvasMessage(
      {
        origin: 'https://evil.local',
        source: null,
        data: valid,
      },
      { expectedOrigin: 'https://editor.local', expectedSessionId: sid }
    );
    expect(badOrigin).toBeNull();

    const outOfBounds = parseEditorToCanvasMessage(
      {
        origin: 'https://editor.local',
        source: null,
        data: {
          protocol: 'canvascraft-canvas-bridge',
          version: 1,
          sessionId: sid,
          projectId: 'p-1',
          type: 'UPDATE_VIEWPORT',
          width: 99,
          height: 900,
          heightMode: 'fixed',
          breakpointId: 'mobile',
        },
      },
      { expectedOrigin: 'https://editor.local', expectedSessionId: sid }
    );
    expect(outOfBounds).toBeNull();

    const diagResult = parseCanvasToEditorMessage(
      {
        origin: 'https://editor.local',
        source: null,
        data: {
          protocol: 'canvascraft-canvas-bridge',
          version: 1,
          sessionId: sid,
          projectId: 'p-1',
          type: 'RESPONSIVE_DIAGNOSTICS_RESULT',
          viewportWidth: 390,
          viewportHeight: 844,
          breakpointId: 'mobile',
          breakpointName: 'Mobile',
          documentScrollWidth: 390,
          documentClientWidth: 390,
          hasGlobalOverflow: false,
          diagnostics: [],
        },
      },
      { expectedOrigin: 'https://editor.local', expectedSessionId: sid, expectedProjectId: 'p-1' }
    );
    expect(diagResult?.type).toBe('RESPONSIVE_DIAGNOSTICS_RESULT');
  });
});

describe('Phase 04 — I. Responsive DOM Diagnostics Engine', () => {
  it('detects global overflow and block bleed while distinguishing intentional scrollers', () => {
    const project: SiteProject = starterProject('Diag Test', 'diag-1');
    const blocks: EditorComponent[] = [
      {
        id: 'wide_box',
        type: 'Text',
        props: { text: 'Wide' },
        styles: { width: '500px' },
      },
    ];
    project.pages[0].blocks = blocks;

    const makeMockNode = (id: string, right: number, overflowX = 'visible') =>
      ({
        getAttribute: (attr: string) => (attr === 'data-cc-block-id' ? id : null),
        querySelector: () => null,
        querySelectorAll: () => [],
        getBoundingClientRect: () => ({ left: 0, right, top: 0, bottom: 50, width: right, height: 50 }),
        closest: () => null,
        parentElement: null,
        _overflowX: overflowX,
      }) as unknown as HTMLElement & { _overflowX: string };

    const wideNode = makeMockNode('wide_box', 500, 'visible');
    const mockRoot = {
      querySelectorAll: (sel: string) => (sel === '[data-cc-block-id]' ? [wideNode] : []),
    } as unknown as HTMLElement;
    const mockDoc = {
      documentElement: { clientWidth: 390, scrollWidth: 500 },
      body: { scrollWidth: 500 },
    } as unknown as Document;

    const prevWindow = globalThis.window;
    (globalThis as unknown as { window: unknown }).window = {
      getComputedStyle: (el: unknown) => ({
        display: 'block',
        overflowX: (el as { _overflowX?: string })?._overflowX || 'visible',
        fontSize: '16px',
      }),
    };

    try {
      const report = scanRenderedResponsiveDiagnostics({
        doc: mockDoc,
        rootEl: mockRoot,
        project,
        blocks,
        breakpointId: 'mobile',
        viewportWidth: 390,
        viewportHeight: 844,
      });

      expect(report.hasGlobalOverflow).toBe(true);
      expect(report.counts.error).toBeGreaterThanOrEqual(2);
      expect(report.diagnostics.some((d) => d.id.startsWith('global-overflow'))).toBe(true);
      expect(report.diagnostics.some((d) => d.id.startsWith('overflow-wide_box'))).toBe(true);
    } finally {
      (globalThis as unknown as { window: unknown }).window = prevWindow;
    }
  });
});
