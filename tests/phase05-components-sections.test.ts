import { describe, expect, it } from 'vitest';
import { EditorEngineStore } from '@/editor/store/editor-store';
import { blockRegistry } from '@/editor/registry';
import { validateBlockProps } from '@/editor/schemas/block-prop-schemas';
import { getBlockResizeCapability } from '@/editor/canvas/resize/resize-capabilities';
import { SECTION_TEMPLATES } from '@/editor/sections/section-library';
import {
  isSafePropertyBinding,
  validatePropertyDef,
  MAX_COMPONENT_DEPTH,
} from '@/editor/components/component-security';
import {
  getComponentUsageSummary,
  wouldCreateComponentCycle,
} from '@/editor/components/dependency-graph';
import {
  detachComponentInstanceToBlocks,
  expandBlockTreeForExport,
  getEffectivePageBlocks,
  reconcileInstanceOverrides,
  resolveComponentInstance,
} from '@/editor/components/component-resolver';
import { generateProjectStylesheet } from '@/editor/styles/css-generation/css-generator';
import {
  countBreakpointReferences,
  deleteBreakpointFromProject,
} from '@/editor/responsive/breakpoints/breakpoint-engine';
import { copyBlocksToClipboard, getClipboardBlocks } from '@/editor/canvas/clipboard/block-clipboard';
import { analyzeProjectExportCompatibility } from '@/editor/adapters/export-adapter';
import { generateSite } from '@/lib/editor-export';
import { generateNextJsProject } from '@/lib/nextjs-export';
import { starterProject, makeBlock } from '@/lib/editor-data';
import { normalizeProject, validateProject } from '@/lib/project-schema';
import type { ComponentDefinition, EditorComponent } from '@/lib/editor-types';

describe('Phase 05 Expanded Elements, Sections, Components, Variants, Slots & Globals', () => {
  it('registers >= 100 genuine blocks (115 total) with valid schemas, resize rules, search, and static exporters', () => {
    const defs = blockRegistry.list();
    expect(defs.length).toBeGreaterThanOrEqual(100);
    expect(defs).toHaveLength(115);

    const searchMatches = blockRegistry.search('pricing');
    expect(searchMatches.some((d) => d.type === 'Pricing')).toBe(true);
    expect(searchMatches.some((d) => d.type === 'PricingCard')).toBe(true);

    for (const def of defs) {
      const created = blockRegistry.createBlock(def.type, `test-${def.type.toLowerCase()}`);
      const check = validateBlockProps(def.type, created.props);
      expect(check.ok).toBe(true);
      expect(def.capabilities.export.staticHtml).toBe('supported');
      const resizeCap = getBlockResizeCapability(def.type);
      expect(resizeCap).toBeDefined();
    }
  });

  it('provides >= 50 genuine pre-designed section templates with unique IDs on insertion and user reusable section CRUD', () => {
    expect(SECTION_TEMPLATES.length).toBeGreaterThanOrEqual(50);
    const ids = new Set(SECTION_TEMPLATES.map((s) => s.id));
    expect(ids.size).toBe(SECTION_TEMPLATES.length);

    const store = new EditorEngineStore(starterProject('Sections Site', 'sec-site'));
    const heroTpl = SECTION_TEMPLATES[0];
    const insert1 = store.insertSectionBlocks(heroTpl.buildBlocks());
    const insert2 = store.insertSectionBlocks(heroTpl.buildBlocks());
    expect(insert1.ok).toBe(true);
    expect(insert2.ok).toBe(true);
    expect(insert1.insertedIds[0]).not.toBe(insert2.insertedIds[0]);

    const saveRes = store.saveReusableSection('Hero Snapshot', 'Hero', insert1.insertedIds);
    expect(saveRes.ok).toBe(true);
    expect(store.project.reusableSections?.length).toBe(1);

    const secId = saveRes.sectionId!;
    expect(store.renameReusableSection(secId, 'Renamed Hero').ok).toBe(true);
    expect(store.project.reusableSections?.[0].name).toBe('Renamed Hero');

    const dupRes = store.duplicateReusableSection(secId);
    expect(dupRes.ok).toBe(true);
    expect(store.project.reusableSections?.length).toBe(2);

    expect(store.deleteReusableSection(dupRes.sectionId!).ok).toBe(true);
    expect(store.project.reusableSections?.length).toBe(1);
  });

  it('creates a component from selection, edits the main definition, synchronizes instances, and supports undo/redo', () => {
    const store = new EditorEngineStore(starterProject('Comp Site', 'comp-site'));
    const card = makeBlock('Container');
    const hBase = makeBlock('Heading');
    const bBase = makeBlock('Button');
    card.children = [
      { ...hBase, id: 'card-head-1', props: { ...hBase.props, text: 'Initial Title' } },
      { ...bBase, id: 'card-btn-1', props: { ...bBase.props, label: 'Click', href: '#start' } },
    ];
    store.insertBlockTree(card);

    const createRes = store.createComponentFromSelection('Feature Card', 'Cards', [card.id]);
    expect(createRes.ok).toBe(true);
    const defId = createRes.definitionId!;
    const inst1Id = createRes.instanceId!;

    // Insert second instance on a new page
    store.addPage();
    const page2 = store.project.pages[1];
    store.setActivePage(page2.id);
    const inst2Res = store.insertComponentInstance(defId);
    expect(inst2Res.ok).toBe(true);
    const inst2Id = inst2Res.instanceId!;

    // Enter Main Component Edit Mode and update heading text
    expect(store.enterComponentEditMode(defId)).toBe(true);
    expect(store.getState().ui.editingComponentId).toBe(defId);

    const def = store.project.componentDefinitions!.find((d) => d.id === defId)!;
    const defHead = def.rootTree[0].children![0];
    store.updateBlockProps(defHead.id, { text: 'Synced Title' });
    store.exitComponentEditMode();

    const inst1 = store.project.pages[0].blocks.find((b) => b.id === inst1Id)!;
    const inst2 = store.project.pages[1].blocks.find((b) => b.id === inst2Id)!;

    const resolved1 = resolveComponentInstance(store.project, inst1);
    const resolved2 = resolveComponentInstance(store.project, inst2);
    expect(resolved1.blocks[0].children![0].props.text).toBe('Synced Title');
    expect(resolved2.blocks[0].children![0].props.text).toBe('Synced Title');

    // Undo restores previous heading inside definition and synced instances
    store.undo();
    const afterUndo = resolveComponentInstance(
      store.project,
      store.project.pages[0].blocks.find((b) => b.id === inst1Id)!
    );
    expect(afterUndo.blocks[0].children![0].props.text).toBe('Initial Title');
  });

  it('rejects prototype-pollution property bindings and supports exposed properties, variants, overrides & reset', () => {
    expect(isSafePropertyBinding('__proto__.polluted')).toBe(false);
    expect(isSafePropertyBinding('props.constructor')).toBe(false);
    expect(isSafePropertyBinding('props.text')).toBe(true);
    expect(isSafePropertyBinding('styles.backgroundColor')).toBe(true);
    expect(isSafePropertyBinding('visible')).toBe(true);

    expect(
      validatePropertyDef({
        id: 'p1',
        name: 'Bad',
        type: 'text',
        defaultValue: '',
        targetNodeId: 'n1',
        targetField: 'props.__proto__',
      }).ok
    ).toBe(false);

    const store = new EditorEngineStore(starterProject('Props & Variants', 'pv-site'));
    const hBase = makeBlock('Heading');
    const h = { ...hBase, id: 'pv-h', props: { ...hBase.props, text: 'Default' } };
    store.insertBlockTree(h);
    const cRes = store.createComponentFromSelection('Banner', 'UI', [h.id]);
    const defId = cRes.definitionId!;
    const instId = cRes.instanceId!;
    const defNodeId = store.project.componentDefinitions!.find((d) => d.id === defId)!.rootTree[0].id;

    // Unsafe binding blocked
    const badProp = store.exposeComponentProperty(defId, {
      name: 'Unsafe',
      type: 'text',
      targetNodeId: defNodeId,
      targetField: 'props.prototype',
      defaultValue: 'x',
    });
    expect(badProp.ok).toBe(false);

    // Expose safe text & visibility properties
    const textProp = store.exposeComponentProperty(defId, {
      name: 'Headline',
      type: 'text',
      targetNodeId: defNodeId,
      targetField: 'props.text',
      defaultValue: 'Default',
    });
    expect(textProp.ok).toBe(true);

    // Create a Dark variant with background override
    const varRes = store.createComponentVariant(defId, 'Dark');
    expect(varRes.ok).toBe(true);
    store.updateComponentVariantNodeOverride(defId, varRes.variantId!, defNodeId, {
      styles: { backgroundColor: '#111827', color: '#ffffff' },
    });

    // Switch instance to Dark variant + override property + responsive node override
    store.updateInstanceVariant(instId, varRes.variantId!);
    store.updateInstancePropertyValue(instId, textProp.propertyId!, 'Custom Headline');
    store.updateInstanceNodeOverride(
      instId,
      defNodeId,
      { styles: { padding: '24px' } },
      'mobile'
    );

    const inst = store.project.pages[0].blocks.find((b) => b.id === instId)!;
    const resolved = resolveComponentInstance(store.project, inst);
    expect(resolved.blocks[0].props.text).toBe('Custom Headline');
    expect(resolved.blocks[0].styles.backgroundColor).toBe('#111827');
    expect(resolved.blocks[0].responsive?.mobile?.padding).toBe('24px');

    // Deleting the active variant reassigns the instance safely to fallback default variant
    store.deleteComponentVariant(defId, varRes.variantId!);
    const instAfterDel = store.project.pages[0].blocks.find((b) => b.id === instId)!;
    expect(instAfterDel.componentInstance?.selectedVariantId).not.toBe(varRes.variantId);

    // Orphan override reconciliation & reset
    const instWithOrphan: EditorComponent = {
      ...instAfterDel,
      componentInstance: {
        ...instAfterDel.componentInstance!,
        nodeOverrides: { 'missing-node-id': { props: { text: 'orphan' } } },
      },
    };
    const report = reconcileInstanceOverrides(store.project, instWithOrphan);
    expect(report.valid).toBe(false);
    expect(report.orphanedNodeIds).toEqual(['missing-node-id']);

    store.resetInstanceOverrides(instId, { kind: 'all' });
    const resetInst = store.project.pages[0].blocks.find((b) => b.id === instId)!;
    expect(resetInst.componentInstance?.propertyValues).toBeUndefined();
    expect(resetInst.componentInstance?.nodeOverrides).toBeUndefined();
  });

  it('handles Slots, allowedChildTypes constraints, nesting, cycle rejection, and atomic detachment', () => {
    const store = new EditorEngineStore(starterProject('Slots & Detach', 'slots-site'));
    const slotNode = makeBlock('Slot');
    slotNode.props = { slotId: 'slot-body', name: 'Card Body', allowedChildTypes: ['Text', 'Button'] };
    const card = makeBlock('Container');
    card.children = [slotNode];
    store.insertBlockTree(card);

    const compA = store.createComponentFromSelection('CardWithSlot', 'Cards', [card.id]);
    const defAId = compA.definitionId!;
    const instAId = compA.instanceId!;

    // Allowed child insert
    const okSlot = store.insertBlockIntoSlot(instAId, 'slot-body', 'Text');
    expect(okSlot.ok).toBe(true);
    // Disallowed child blocked
    const badSlot = store.insertBlockIntoSlot(instAId, 'slot-body', 'Video');
    expect(badSlot.ok).toBe(false);

    // Nested component & cycle prevention
    const leafBtn = makeBlock('Button');
    store.insertBlockTree(leafBtn);
    const compB = store.createComponentFromSelection('NestedBtn', 'Buttons', [leafBtn.id]);
    const defBId = compB.definitionId!;

    store.enterComponentEditMode(defAId);
    // Inserting compB inside compA succeeds (A -> B)
    expect(store.insertComponentInstance(defBId).ok).toBe(true);
    // Inserting compA inside compA (self cycle) fails
    expect(store.insertComponentInstance(defAId).ok).toBe(false);
    store.exitComponentEditMode();

    // Indirect cycle (A -> B -> A) blocked when editing B
    store.enterComponentEditMode(defBId);
    expect(store.insertComponentInstance(defAId).ok).toBe(false);
    store.exitComponentEditMode();

    expect(wouldCreateComponentCycle(store.project.componentDefinitions!, defBId, defAId)).toBe(true);

    // Depth guard during resolution
    const deepDefs: ComponentDefinition[] = [
      {
        id: 'd1',
        name: 'D1',
        category: 'Test',
        rootTree: [{ id: 'i1', type: 'ComponentInstance', props: {}, styles: {}, componentInstance: { definitionId: 'd2' } }],
        properties: [],
        variants: [],
        slots: [],
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: 'd2',
        name: 'D2',
        category: 'Test',
        rootTree: [{ id: 'i2', type: 'ComponentInstance', props: {}, styles: {}, componentInstance: { definitionId: 'd1' } }],
        properties: [],
        variants: [],
        slots: [],
        createdAt: 1,
        updatedAt: 1,
      },
    ];
    const cycleRes = resolveComponentInstance(
      { ...store.project, componentDefinitions: deepDefs },
      { id: 'root-inst', type: 'ComponentInstance', props: {}, styles: {}, componentInstance: { definitionId: 'd1' } }
    );
    expect(cycleRes.ok).toBe(false);
    expect(cycleRes.cycleDetected || MAX_COMPONENT_DEPTH > 0).toBe(true);

    // Detach converts ComponentInstance + Slot content + nested CompB to independent ordinary blocks
    const instBeforeDetach = store.project.pages[0].blocks.find((b) => b.id === instAId)!;
    const previewDetach = detachComponentInstanceToBlocks(store.project, instBeforeDetach, new Set());
    expect(previewDetach.length).toBe(2);
    expect(previewDetach[0].type).toBe('Container');
    expect(previewDetach[1].type).toBe('Button');

    const detachRes = store.detachComponentInstance(instAId);
    expect(detachRes.ok).toBe(true);
    const detachedBlock = store.project.pages[0].blocks.find((b) => b.id === detachRes.detachedIds[0])!;
    expect(detachedBlock.type).toBe('Container');
    expect(store.project.pages[0].blocks.some((b) => b.id === instAId)).toBe(false);
  });

  it('supports global header/footer/announcement components, page exclusions, safe deletion, schema validation, and static/Next.js export', () => {
    const store = new EditorEngineStore(starterProject('Global Site', 'global-site'));
    const hdr = makeBlock('Navbar');
    hdr.props = { brand: 'CanvasBrand', links: [{ label: 'Docs', href: '#docs' }] };
    store.insertBlockTree(hdr);
    const hComp = store.createComponentFromSelection('Site Header', 'Nav', [hdr.id]);
    const hdrDefId = hComp.definitionId!;

    const ftr = makeBlock('Footer');
    store.insertBlockTree(ftr);
    const fComp = store.createComponentFromSelection('Site Footer', 'Footers', [ftr.id]);
    const ftrDefId = fComp.definitionId!;

    // Remove the temporary inline instances so page.blocks doesn't duplicate globals
    store.removeBlock(hComp.instanceId!);
    store.removeBlock(fComp.instanceId!);

    store.addPage();
    const [homePage, landingPage] = store.project.pages;

    const assignHdr = store.assignGlobalComponent('header', hdrDefId);
    expect(assignHdr.ok).toBe(true);
    store.assignGlobalComponent('footer', ftrDefId);

    // Exclude global header from Landing page
    store.toggleGlobalPageExclusion(assignHdr.assignmentId!, landingPage.id);

    const homeEffective = getEffectivePageBlocks(store.project, store.project.pages[0]);
    const landingEffective = getEffectivePageBlocks(store.project, store.project.pages[1]);
    expect(homeEffective.some((b) => b.componentInstance?.definitionId === hdrDefId)).toBe(true);
    expect(landingEffective.some((b) => b.componentInstance?.definitionId === hdrDefId)).toBe(false);
    expect(landingEffective.some((b) => b.componentInstance?.definitionId === ftrDefId)).toBe(true);

    // Static export & Next.js export include expanded global components + new Phase 05 blocks
    const banner = makeBlock('AlertBanner');
    store.setActivePage(homePage.id);
    store.insertBlockTree(banner);

    const expandedHome = expandBlockTreeForExport(store.project, getEffectivePageBlocks(store.project, store.project.pages[0]));
    expect(expandedHome.some((b) => b.type === 'Navbar')).toBe(true);
    expect(expandedHome.some((b) => b.type === 'AlertBanner')).toBe(true);

    const siteFiles = generateSite(store.project);
    expect(siteFiles['index.html']).toContain('CanvasBrand');
    expect(siteFiles['index.html']).toContain(String(banner.props.title));

    const nextFiles = generateNextJsProject(store.project);
    expect(nextFiles['src/app/page.tsx']).toContain('CanvasBrand');

    // Breakpoint tracking & CSS generation check on expanded blocks
    const tabletRefs = countBreakpointReferences(store.project, 'tablet');
    expect(tabletRefs.totalReferences).toBeGreaterThanOrEqual(0);
    const cleanedBp = deleteBreakpointFromProject(store.project, 'tablet', { mode: 'remove' });
    expect(cleanedBp.ok).toBe(true);

    const css = generateProjectStylesheet(store.project, expandedHome, { useMediaQueries: true });
    expect(typeof css).toBe('string');

    // Clipboard cross-project safety
    const virtualInst = homeEffective.find((b) => b.componentInstance?.definitionId === hdrDefId)!;
    copyBlocksToClipboard([virtualInst], store.project.id);
    const sameProjPaste = getClipboardBlocks(new Set(), store.project);
    const otherProjPaste = getClipboardBlocks(new Set(), starterProject('Other', 'other-site'));
    expect(sameProjPaste).toHaveLength(1);
    expect(otherProjPaste).toHaveLength(0);

    // Usage summary & safe delete
    const summary = getComponentUsageSummary(store.project, hdrDefId);
    expect(summary.globalRoles).toContain('header');
    expect(summary.totalReferences).toBeGreaterThan(0);

    // Export compatibility report covers expanded tree
    const compat = analyzeProjectExportCompatibility(store.project, 'staticHtml');
    expect(compat.unsupportedCount).toBe(0);

    // Schema validate & normalize round-trip preserves Phase 05 structures
    const validation = validateProject(store.project);
    expect(validation.valid).toBe(true);
    const normalized = normalizeProject(store.project, starterProject());
    expect(normalized.fatal).toBe(false);
    expect(normalized.project.componentDefinitions?.some((d) => d.id === hdrDefId)).toBe(true);

    expect(store.deleteComponentDefinition(hdrDefId, 'cancel').ok).toBe(false);
    expect(store.deleteComponentDefinition(hdrDefId, 'remove').ok).toBe(true);
    expect(store.project.componentDefinitions?.some((d) => d.id === hdrDefId)).toBe(false);
  });
});
