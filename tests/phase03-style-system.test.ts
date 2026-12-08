import { describe, expect, it } from 'vitest';
import { EditorEngineStore } from '@/editor/store/editor-store';
import { makeBlock, starterProject } from '@/lib/editor-data';
import { normalizeProject } from '@/lib/project-schema';
import { generateSite } from '@/lib/editor-export';
import { generateNextJsProject } from '@/lib/nextjs-export';
import {
  getBlockStyleCapabilities,
  getCssPropertyCount,
  getCssPropertyDef,
  isSupportedStyleProperty,
} from '@/editor/styles/registry/css-property-registry';
import {
  parseBackgroundLayers,
  parseBoxShadows,
  parseFilters,
  parseGridTracks,
  parseTransformConfig,
  parseTransitions,
  serializeBackgroundLayers,
  serializeBoxShadows,
  serializeFilters,
  serializeGridTracks,
  serializeTransformConfig,
  serializeTransitions,
  validateStylePropertyValue,
} from '@/editor/styles/validation/style-validator';
import {
  resolveBlockStyle,
  resolveBlockStyleSource,
  resolveResponsiveStyles,
} from '@/editor/rendering/style-resolver';
import { generateProjectStylesheet } from '@/editor/styles/css-generation/css-generator';
import {
  buildTokenLookup,
  createDesignToken,
  resolveTokenValue,
  wouldCreateTokenCycle,
} from '@/editor/styles/tokens/token-resolver';
import { generateAnimationCssForBlock } from '@/editor/styles/animation/animation-presets';
import {
  copyBlockStylesToClipboard,
  resolveClipboardStylesForTarget,
} from '@/editor/canvas/clipboard/block-clipboard';
import { resolveDropTarget } from '@/editor/canvas/drag-drop/drop-target-engine';
import { computeStageLogicalWidth } from '@/editor/canvas/viewport/viewport-state';
import type { EditorComponent } from '@/lib/editor-types';

describe('Phase 03 Step 02 desktop viewport zoom independence', () => {
  it('keeps Desktop logical viewport width independent of zoom and >= 1024px', () => {
    expect(computeStageLogicalWidth('desktop', 820)).toBe(1024);
    expect(computeStageLogicalWidth('desktop', 1320)).toBe(1288);
    expect(computeStageLogicalWidth('tablet', 1320)).toBe(768);
    expect(computeStageLogicalWidth('mobile', 1320)).toBe(390);
  });
});

describe('Phase 03 CSS Property Registry & Value Validation', () => {
  it('registers canonical CSS properties and rejects unsupported properties', () => {
    expect(getCssPropertyCount()).toBeGreaterThanOrEqual(70);
    expect(isSupportedStyleProperty('display')).toBe(true);
    expect(isSupportedStyleProperty('gridTemplateColumns')).toBe(true);
    expect(isSupportedStyleProperty('backdropFilter')).toBe(true);
    expect(isSupportedStyleProperty('behavior')).toBe(false);
    expect(isSupportedStyleProperty('arbitraryCustomProp')).toBe(false);
    expect(getCssPropertyDef('opacity')?.allowedUnits).toEqual([]);
    expect(getBlockStyleCapabilities('Navbar').supportsDisplay).toBe(false);
    expect(getBlockStyleCapabilities('Container').supportsContainerLayout).toBe(true);
    expect(getBlockStyleCapabilities('Image').supportsMediaFit).toBe(true);
  });

  it('validates units, negative margins, non-negative padding, and rejects CSS injection', () => {
    expect(validateStylePropertyValue('width', '420px')).toEqual({ ok: true, value: '420px' });
    expect(validateStylePropertyValue('width', '50%')).toEqual({ ok: true, value: '50%' });
    expect(validateStylePropertyValue('marginTop', '-24px')).toEqual({ ok: true, value: '-24px' });
    expect(validateStylePropertyValue('paddingTop', '-10px').ok).toBe(false);
    expect(validateStylePropertyValue('opacity', '0.65')).toEqual({ ok: true, value: '0.65' });
    expect(validateStylePropertyValue('opacity', '2.5').ok).toBe(false);
    expect(validateStylePropertyValue('zIndex', '-5')).toEqual({ ok: true, value: '-5' });
    expect(validateStylePropertyValue('zIndex', 'auto')).toEqual({ ok: true, value: 'auto' });

    // Security rejections
    expect(validateStylePropertyValue('color', 'red; } body { display: none').ok).toBe(false);
    expect(validateStylePropertyValue('backgroundImage', 'url(javascript:alert(1))').ok).toBe(false);
    expect(validateStylePropertyValue('filter', 'url(#evil)').ok).toBe(false);
    expect(validateStylePropertyValue('background', 'expression(alert(1))').ok).toBe(false);
    expect(validateStylePropertyValue('fontFamily', 'Inter</style><script>alert(1)</script>').ok).toBe(false);
    expect(validateStylePropertyValue('width', '999999px').ok).toBe(false);
  });

  it('parses and serializes grid tracks, gradients, shadows, filters, transforms, and transitions deterministically', () => {
    const tracks = parseGridTracks('240px 1fr minmax(120px, 1fr)');
    expect(tracks).toHaveLength(3);
    expect(serializeGridTracks(tracks)).toBe('240px 1fr minmax(120px, 1fr)');

    const bg = serializeBackgroundLayers(
      parseBackgroundLayers('linear-gradient(135deg, #0f172a 0%, #1b6c80 100%)')
    );
    expect(bg).toBe('linear-gradient(135deg, #0f172a 0%, #1b6c80 100%)');

    const shadows = serializeBoxShadows(parseBoxShadows('0px 8px 24px -2px rgba(0,0,0,0.12), inset 0px 2px 4px 0px #000000'));
    expect(shadows).toBe('0px 8px 24px -2px rgba(0,0,0,0.12), inset 0px 2px 4px 0px #000000');

    const filters = serializeFilters(parseFilters('blur(8px) brightness(120%)'));
    expect(filters).toBe('blur(8px) brightness(120%)');

    const tf = serializeTransformConfig(parseTransformConfig('translateX(12px) rotate(15deg) scale(1.1)'));
    expect(tf).toBe('translateX(12px) rotate(15deg) scale(1.1)');

    const tr = serializeTransitions(parseTransitions('opacity 250ms ease-out 50ms, transform 300ms ease'));
    expect(tr).toBe('opacity 250ms ease-out 50ms, transform 300ms ease');
  });
});

describe('Phase 03 Style Cascade, Classes, Tokens & Animations', () => {
  it('resolves class -> local -> tablet -> mobile -> pseudo-state precedence without mutating inputs', () => {
    const project = starterProject('Cascade Test', 'site-cas');
    project.styleClasses = [
      { id: 'c1', name: 'card', styles: { paddingTop: '16px', backgroundColor: '#f8fafc', color: '#111111' } },
      { id: 'c2', name: 'accent', styles: { backgroundColor: '#1b6c80' }, states: { hover: { backgroundColor: '#145666' } } },
    ];
    const block: EditorComponent = {
      ...makeBlock('Container'),
      classNames: ['c1', 'c2'],
      styles: { paddingTop: '24px' },
      responsive: { tablet: { paddingTop: '20px' }, mobile: { paddingTop: '12px' } },
      stateStyles: { hover: { color: '#ffffff' } },
    };

    const desktop = resolveResponsiveStyles(block, 'desktop', project);
    expect(desktop.backgroundColor).toBe('#1b6c80'); // c2 overrides c1
    expect(desktop.paddingTop).toBe('24px'); // local overrides class
    expect(resolveResponsiveStyles(block, 'tablet', project).paddingTop).toBe('20px');
    expect(resolveResponsiveStyles(block, 'mobile', project).paddingTop).toBe('12px');

    const hoverMobile = resolveResponsiveStyles(block, 'mobile', project, 'hover');
    expect(hoverMobile.backgroundColor).toBe('#145666'); // from class c2 hover
    expect(hoverMobile.color).toBe('#ffffff'); // from local hover

    const src = resolveBlockStyleSource(block, 'backgroundColor', 'desktop', project);
    expect(src.source).toBe('class');
    expect(src.sourceLabel).toBe('.accent');

    // State-overridden properties are omitted from domWrap so CSS :hover rules win natively
    const resolved = resolveBlockStyle({ block, theme: project.theme, project, device: 'desktop', mode: 'preview' });
    expect(resolved.stateOverriddenKeys.has('backgroundColor')).toBe(true);
    expect(resolved.stateOverriddenKeys.has('color')).toBe(true);
    expect(resolved.domWrap.color).toBeUndefined();
  });

  it('prevents circular design token references and safely detaches tokens on deletion', () => {
    const store = new EditorEngineStore(starterProject('Token Site', 'site-tok'));
    const t1 = store.createDesignToken('Brand', 'color', '#1b6c80');
    const t2 = store.createDesignToken('Accent', 'color', `var(--cc-tok-${t1.tokenId})`);
    expect(t1.ok && t2.ok).toBe(true);

    const map = buildTokenLookup(store.project);
    expect(resolveTokenValue(`var(--cc-tok-${t2.tokenId})`, map)).toBe('#1b6c80');
    expect(wouldCreateTokenCycle(t1.tokenId!, `var(--cc-tok-${t2.tokenId})`, map)).toBe(true);
    expect(store.updateDesignToken(t1.tokenId!, { value: `var(--cc-tok-${t2.tokenId})` }).ok).toBe(false);

    const bId = store.project.pages[0].blocks[0].id;
    store.updateBlockStyles(bId, { backgroundColor: `var(--cc-tok-${t1.tokenId})` });
    store.deleteDesignToken(t1.tokenId!, 'detach');
    expect(store.getState().document.blockIndex.get(bId)?.styles.backgroundColor).toBe('#1b6c80');
  });

  it('supports style class creation, shared editing, local override, clearing, and detach-on-delete', () => {
    const store = new EditorEngineStore(starterProject('Class Site', 'site-cls'));
    const b1 = store.addBlock('Text').blockId!;
    const b2 = store.addBlock('Text').blockId!;
    const cls = store.createStyleClass('lead-copy', { fontSize: '20px', color: '#334155' }, [b1, b2]);
    expect(cls.ok && cls.classId).toBeTruthy();

    // Shared edit affects both blocks
    store.updateStyleClassStyles(cls.classId!, { fontSize: '22px' });
    const blk1 = store.getState().document.blockIndex.get(b1)!;
    expect(resolveResponsiveStyles(blk1, 'desktop', store.project).fontSize).toBe('22px');

    // Local override on b1 leaves b2 unchanged
    store.updateBlockStyles(b1, { fontSize: '28px' });
    expect(resolveResponsiveStyles(store.getState().document.blockIndex.get(b1)!, 'desktop', store.project).fontSize).toBe('28px');
    expect(resolveResponsiveStyles(store.getState().document.blockIndex.get(b2)!, 'desktop', store.project).fontSize).toBe('22px');

    // Clear local override reveals class value again
    store.updateBlockStyles(b1, { fontSize: '' });
    expect(resolveResponsiveStyles(store.getState().document.blockIndex.get(b1)!, 'desktop', store.project).fontSize).toBe('22px');

    // Detach class on delete preserves concrete styles on b1 & b2
    store.deleteStyleClass(cls.classId!, 'detach');
    expect(store.getState().document.blockIndex.get(b1)?.styles.fontSize).toBe('22px');
    expect(store.getState().document.blockIndex.get(b1)?.classNames).toEqual([]);
  });

  it('executes batch multi-select style edits in one history entry while respecting locks', () => {
    const store = new EditorEngineStore(starterProject('Multi Site', 'site-multi'));
    const b1 = store.addBlock('Heading').blockId!;
    const b2 = store.addBlock('Text').blockId!;
    const b3 = store.addBlock('Button').blockId!;
    store.setBlocksLocked([b3], true);

    const histBefore = store.getState().history.past.length;
    const res = store.updateBlocksStylesBatch([b1, b2, b3], { paddingTop: '32px' }, 'desktop');
    expect(res.ok).toBe(true);
    expect(res.updatedCount).toBe(2);
    expect(res.skippedLocked).toBe(1);
    expect(store.getState().history.past.length).toBe(histBefore + 1);
    expect(store.getState().document.blockIndex.get(b3)?.styles.paddingTop).toBeUndefined();
  });

  it('respects dynamic CSS flex/grid layout orientation in drop-target engine', () => {
    const container: EditorComponent = {
      ...makeBlock('Container'),
      id: 'c1',
      styles: { display: 'flex', flexDirection: 'row' },
      children: [
        { ...makeBlock('Text'), id: 't1' },
        { ...makeBlock('Text'), id: 't2' },
      ],
    };
    const target = resolveDropTarget({
      pointer: { x: 180, y: 50 },
      blocks: [container],
      rectsById: {
        c1: { left: 0, top: 0, right: 600, bottom: 200, width: 600, height: 200 },
        t1: { left: 20, top: 20, right: 200, bottom: 180, width: 180, height: 160 },
        t2: { left: 220, top: 20, right: 400, bottom: 180, width: 180, height: 160 },
      },
      dragSource: { kind: 'new', blockType: 'Button' },
    });
    expect(target.valid).toBe(true);
    expect(target.parentId).toBe('c1');
    expect(target.orientation).toBe('horizontal');
  });
});

describe('Phase 03 Scoped CSS Generation, Persistence, Clipboard, Export & Security', () => {
  it('generates scoped CSS with tokens, classes, pseudo-states, responsive queries, keyframes, and no forced markers in export', () => {
    const project = starterProject('Export Full', 'site-exp3');
    project.designTokens = [createDesignToken('Surface', 'color', '#ffffff', 'surf1')];
    project.styleClasses = [
      {
        id: 'cls-hero',
        name: 'hero-box',
        styles: { backgroundColor: 'var(--cc-tok-surf1)', borderRadius: '16px' },
        states: { hover: { transform: 'translateY(-4px)' } },
      },
    ];
    const btn: EditorComponent = {
      ...makeBlock('Button'),
      id: 'btn-1',
      classNames: ['cls-hero'],
      styles: { paddingTop: '12px', transition: 'all 200ms ease' },
      stateStyles: { hover: { backgroundColor: '#0f172a' } },
      responsive: { mobile: { paddingTop: '8px' } },
      cssAnimation: {
        id: 'a1',
        name: 'Fade In',
        preset: 'fade-in',
        durationMs: 600,
        delayMs: 0,
        iterationCount: 1,
        direction: 'normal',
        fillMode: 'both',
        timingFunction: 'ease',
      },
    };
    project.pages[0].blocks.push(btn);

    // Reload through schema normalizer (backward-compatible v2 persistence)
    const norm = normalizeProject(JSON.parse(JSON.stringify(project)), starterProject());
    expect(norm.fatal).toBe(false);
    expect(norm.project.version).toBe(2);
    expect(norm.project.styleClasses).toHaveLength(1);
    expect(norm.project.designTokens).toHaveLength(1);

    const staticFiles = generateSite(norm.project);
    const html = staticFiles['index.html'];
    expect(html).toContain('--cc-tok-surf1:#ffffff');
    expect(html).toContain('.cc-cls-cls-hero');
    expect(html).toContain('.cc-b-btn-1 .cc-btn-target:hover{background-color:#0f172a}');
    expect(html).toContain('@media (max-width:720px)');
    expect(html).toContain('@keyframes cc-kf-btn-1-a1');
    expect(html).not.toContain('data-cc-force-state');
    expect(html).not.toContain('cc-force-hover');

    // Inline fallback safety clamps extreme z-index and fixed positioning
    const unsafeBlock: EditorComponent = {
      ...makeBlock('Container'),
      id: 'fixed-blk',
      styles: { position: 'fixed', zIndex: '9999' },
    };
    const inlineCss = generateProjectStylesheet(norm.project, [unsafeBlock], {
      scopeSelector: '.cc-site-root',
      inlineFallback: true,
    });
    expect(inlineCss).toContain('position:sticky');
    expect(inlineCss).toContain('z-index:20');

    // Next.js export preserves styles cleanly
    const nextFiles = generateNextJsProject(norm.project);
    expect(nextFiles['src/app/globals.css']).toContain('--cc-tok-surf1');

    // Clipboard resolves cross-project token references safely
    copyBlockStylesToClipboard(btn, {
      project: norm.project,
      sourceStylesOverride: { backgroundColor: 'var(--cc-tok-surf1)', objectFit: 'cover' },
    });
    const otherProj = starterProject('Other', 'site-other');
    const pasted = resolveClipboardStylesForTarget('Text', otherProj);
    expect(pasted?.patch.backgroundColor).toBe('#ffffff');
    expect(pasted?.skipped).toContain('objectFit');

    // Animation CSS helper prevents empty/invalid keyframes
    expect(generateAnimationCssForBlock('x', undefined).keyframeRule).toBe('');
  });

  it('handles style resolution and CSS generation cleanly on 20, 100, and 250 blocks', () => {
    for (const count of [20, 100, 250]) {
      const proj = starterProject(`Style Perf ${count}`, `site-sperf-${count}`);
      proj.styleClasses = [{ id: 'c1', name: 'base', styles: { paddingTop: '16px', color: '#111111' } }];
      proj.pages[0].blocks = Array.from({ length: count }, (_, i) => ({
        ...makeBlock(i % 2 === 0 ? 'Heading' : 'Text'),
        id: `sp-${count}-${i}`,
        classNames: ['c1'],
        styles: { marginBottom: '12px' },
      }));
      const t0 = performance.now();
      const css = generateProjectStylesheet(proj, proj.pages[0].blocks, { activeDevice: 'desktop' });
      const elapsed = performance.now() - t0;
      expect(css).toContain('.cc-cls-c1');
      expect(elapsed).toBeLessThan(1000);
    }
  });
});
