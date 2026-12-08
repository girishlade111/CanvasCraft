import { describe, expect, it, vi } from 'vitest';
import { EditorEngineStore } from '@/editor/store/editor-store';
import {
  createBridgeSessionToken,
  makeBridgeEnvelope,
  parseCanvasToEditorMessage,
  parseEditorToCanvasMessage,
} from '@/editor/bridge/canvas-bridge';
import { makeBlock, starterProject } from '@/lib/editor-data';
import { generateSite } from '@/lib/editor-export';
import { generateNextJsProject } from '@/lib/nextjs-export';
import { normalizeProject } from '@/lib/project-schema';
import type { EditorComponent } from '@/lib/editor-types';

describe('Phase 02 store multi-selection, locking, transactions, & viewport isolation', () => {
  it('keeps viewport, selection, and tool changes isolated from history and autosave', () => {
    const committed = vi.fn();
    const store = new EditorEngineStore(starterProject('Viewport Isolation', 'site-iso'), {
      onDocumentCommitted: committed,
    });
    const ids = store.project.pages[0].blocks.map((b) => b.id);

    store.setZoom(2.5);
    store.setPan(120, -40);
    store.setActiveTool('hand');
    store.setViewport({ showGrid: false, showGuides: false, snappingEnabled: false, showDimensions: false });
    store.setSelection([ids[0], ids[1]], ids[1]);
    store.toggleSelectBlock(ids[2], 'toggle');
    store.resetViewport();
    store.clearSelection();

    expect(committed).not.toHaveBeenCalled();
    expect(store.getState().history.past).toHaveLength(0);
    expect(store.getState().ui.viewport.zoom).toBe(1);
    expect(store.getState().ui.selectedIds).toEqual([]);
  });

  it('enforces element locking across updates, moves, duplicates, deletes, and unlocks cleanly', () => {
    const store = new EditorEngineStore(starterProject('Lock Site', 'site-lock'));
    const containerRes = store.addBlock('Container');
    const childRes = store.addBlock('Heading', 0, containerRes.blockId);
    const parentId = containerRes.blockId!;
    const childId = childRes.blockId!;

    // Lock parent container -> blocks mutations to parent AND child
    expect(store.setBlocksLocked([parentId], true).ok).toBe(true);
    expect(store.updateBlockProps(parentId, { direction: 'row' }).ok).toBe(false);
    expect(store.updateBlockProps(childId, { text: 'Blocked' }).ok).toBe(false);
    expect(store.updateBlockStyles(childId, { maxWidth: '300px' }).ok).toBe(false);
    expect(store.removeBlock(childId).ok).toBe(false);
    expect(store.duplicateBlock(childId).ok).toBe(false);
    expect(store.moveBlock(childId, 0).ok).toBe(false);
    expect(store.addBlock('Text', 0, parentId).ok).toBe(false);

    // Unlock parent -> mutations work again
    expect(store.setBlocksLocked([parentId], false).ok).toBe(true);
    expect(store.updateBlockProps(childId, { text: 'Unlocked Heading' }).ok).toBe(true);
    expect(store.getState().document.blockIndex.get(childId)?.props.text).toBe('Unlocked Heading');
  });

  it('keeps batch multi-selection duplicate/delete atomic and prevents descendant double-processing', () => {
    const store = new EditorEngineStore(starterProject('Batch Site', 'site-batch'));
    const cRes = store.addBlock('Container');
    const childRes = store.addBlock('Text', 0, cRes.blockId);
    const extraRes = store.addBlock('Button');
    const pastBefore = store.getState().history.past.length;

    // Select container, its own child, and extra block -> duplicate produces ONE history entry & 2 new roots
    const dup = store.duplicateBlocks([cRes.blockId!, childRes.blockId!, extraRes.blockId!]);
    expect(dup.ok).toBe(true);
    expect(dup.copyIds).toHaveLength(2);
    expect(store.getState().history.past.length).toBe(pastBefore + 1);

    // Batch delete removes selected roots in ONE history entry
    const del = store.removeBlocks(dup.copyIds);
    expect(del.ok).toBe(true);
    expect(store.getState().history.past.length).toBe(pastBefore + 2);
  });

  it('supports responsive resize style updates, transaction rollback on cancel, and undo/redo', () => {
    const store = new EditorEngineStore(starterProject('Resize Site', 'site-resize'));
    const imgRes = store.addBlock('Image');
    const imgId = imgRes.blockId!;
    const pastAfterAdd = store.getState().history.past.length;

    // Desktop resize transaction
    store.beginTransaction();
    store.updateBlockStyles(imgId, { width: '480px', height: '320px' }, 'desktop');
    store.commitTransaction();
    expect(store.getState().history.past.length).toBe(pastAfterAdd + 1);

    // Mobile resize only updates mobile override, preserving desktop width/height
    store.beginTransaction();
    store.updateBlockStyles(imgId, { width: '320px' }, 'mobile');
    store.commitTransaction();
    const img = store.getState().document.blockIndex.get(imgId)!;
    expect(img.styles.width).toBe('480px');
    expect(img.responsive?.mobile?.width).toBe('320px');

    // Canceled transaction restores baseline without adding history
    const histBeforeCancel = store.getState().history.past.length;
    store.beginTransaction();
    store.updateBlockStyles(imgId, { width: '111px' }, 'desktop');
    expect(store.cancelTransaction()).toBe(true);
    expect(store.getState().history.past.length).toBe(histBeforeCancel);
    expect(store.getState().document.blockIndex.get(imgId)?.styles.width).toBe('480px');

    // Undo / redo restores responsive styles cleanly
    expect(store.undo()).toBe(true);
    expect(store.getState().document.blockIndex.get(imgId)?.responsive?.mobile?.width).toBeUndefined();
    expect(store.redo()).toBe(true);
    expect(store.getState().document.blockIndex.get(imgId)?.responsive?.mobile?.width).toBe('320px');
  });
});

describe('Phase 02 bridge protocol extensions & export integrity', () => {
  const origin = 'https://editor.canvascraft.local';
  const sessionId = createBridgeSessionToken();
  const fakeParent = {} as MessageEventSource;
  const fakeIframe = {} as MessageEventSource;

  it('validates new Phase 02 bridge messages and rejects malformed or non-finite payloads', () => {
    const geom = makeBridgeEnvelope(sessionId, {
      type: 'ELEMENT_GEOMETRY_UPDATE',
      projectId: 'site-1',
      revision: 3,
      stageWidth: 1120,
      stageHeight: 900,
      rects: { b1: { left: 0, top: 10, right: 500, bottom: 210, width: 500, height: 200 } },
    });
    expect(
      parseCanvasToEditorMessage(
        { data: geom, origin, source: fakeIframe },
        { expectedSessionId: sessionId, expectedOrigin: origin, expectedSource: fakeIframe, expectedProjectId: 'site-1' }
      )?.type
    ).toBe('ELEMENT_GEOMETRY_UPDATE');

    const badGeom = makeBridgeEnvelope(sessionId, {
      type: 'ELEMENT_GEOMETRY_UPDATE',
      projectId: 'site-1',
      revision: 3,
      stageWidth: Number.POSITIVE_INFINITY,
      stageHeight: 900,
      rects: {},
    });
    expect(
      parseCanvasToEditorMessage(
        { data: badGeom, origin, source: fakeIframe },
        { expectedSessionId: sessionId, expectedOrigin: origin, expectedSource: fakeIframe, expectedProjectId: 'site-1' }
      )
    ).toBeNull();

    const previewStyle = makeBridgeEnvelope(sessionId, {
      type: 'PREVIEW_BLOCK_STYLE',
      projectId: 'site-1',
      blockId: 'b1',
      device: 'tablet',
      stylePatch: { width: '420px', height: '240px' },
    });
    expect(
      parseEditorToCanvasMessage(
        { data: previewStyle, origin, source: fakeParent },
        { expectedSessionId: sessionId, expectedOrigin: origin, expectedSource: fakeParent }
      )?.type
    ).toBe('PREVIEW_BLOCK_STYLE');
  });

  it('persists lock metadata without polluting static/Next.js exports and exports resized dimensions', () => {
    const project = starterProject('Export Dim Site', 'site-exp');
    const img: EditorComponent = {
      ...makeBlock('Image'),
      locked: true,
      styles: { width: '460px', height: '280px' },
      responsive: { mobile: { width: '320px' } },
    };
    project.pages[0].blocks.push(img);

    const normalized = normalizeProject(JSON.parse(JSON.stringify(project)), starterProject());
    expect(normalized.fatal).toBe(false);
    const reloadedImg = normalized.project.pages[0].blocks.find((b) => b.id === img.id)!;
    expect(reloadedImg.locked).toBe(true);
    expect(reloadedImg.styles.width).toBe('460px');

    const staticFiles = generateSite(normalized.project);
    const html = staticFiles['index.html'];
    expect(html).toContain('width:460px');
    expect(html).toContain('height:280px');
    expect(html).toContain('@media (max-width:720px)');
    expect(html).not.toContain('data-cc-selection-box');
    expect(html).not.toContain('data-cc-canvas-toolbar');
    expect(html).not.toContain('Unlock element');

    const nextFiles = generateNextJsProject(normalized.project);
    expect(nextFiles['src/app/page.tsx']).toBeTruthy();
    expect(nextFiles['src/app/page.tsx']).not.toContain('data-cc-selection-box');
  });

  it('builds and updates block indexes efficiently on 20, 100, and 250 block synthetic projects', () => {
    for (const count of [20, 100, 250]) {
      const proj = starterProject(`Perf ${count}`, `site-perf-${count}`);
      proj.pages[0].blocks = Array.from({ length: count }, (_, i) => ({
        ...makeBlock(i % 2 === 0 ? 'Heading' : 'Text'),
        id: `perf-${count}-${i}`,
      }));
      const t0 = performance.now();
      const store = new EditorEngineStore(proj);
      const targetId = `perf-${count}-${count - 1}`;
      store.selectBlock(targetId);
      store.updateBlockStyles(targetId, { maxWidth: '640px' });
      const elapsedMs = performance.now() - t0;
      expect(store.getState().document.blockIndex.size).toBe(count);
      expect(elapsedMs).toBeLessThan(1000);
    }
  });
});
