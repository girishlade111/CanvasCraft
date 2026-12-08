import { describe, expect, it, vi } from 'vitest';
import { EditorEngineStore } from '@/editor/store/editor-store';
import {
  CANVAS_BRIDGE_PROTOCOL,
  CANVAS_BRIDGE_VERSION,
  createBridgeSessionToken,
  makeBridgeEnvelope,
  parseCanvasToEditorMessage,
  parseEditorToCanvasMessage,
} from '@/editor/bridge/canvas-bridge';
import { makeBlock, starterProject, templatesLibrary } from '@/lib/editor-data';
import { validateProject } from '@/lib/project-schema';
import { generateSite } from '@/lib/editor-export';

describe('Phase 01 EditorEngineStore, history, autosave boundaries & templates', () => {
  it('separates ephemeral UI mutations from document state, history, and autosave callbacks', () => {
    const committed = vi.fn();
    const store = new EditorEngineStore(starterProject('Test Store', 'site-1'), {
      onDocumentCommitted: committed,
    });

    const firstId = store.project.pages[0].blocks[0].id;
    const beforeDoc = store.getState().document.project;

    store.selectBlock(firstId);
    store.setHoveredId(firstId);
    store.setDevice('mobile');
    store.setInspectorTab('layers');
    store.setPreview(true);
    store.setActiveLang('mr');

    expect(store.getState().document.project).toBe(beforeDoc);
    expect(store.getState().history.past).toHaveLength(0);
    expect(committed).not.toHaveBeenCalled();
    expect(store.getState().ui.device).toBe('mobile');
    expect(store.getState().ui.selectedId).toBe(firstId);
  });

  it('commits valid document mutations, rejects invalid mutations atomically, and isolates history', () => {
    const committed = vi.fn();
    const notify = vi.fn();
    const store = new EditorEngineStore(starterProject('Store Hist', 'site-hist'), {
      onDocumentCommitted: committed,
      onNotify: notify,
    });

    const added = store.addBlock('Heading');
    expect(added.ok).toBe(true);
    expect(added.blockId).toBeTruthy();
    expect(store.getState().history.past).toHaveLength(1);
    expect(committed).toHaveBeenCalledTimes(1);

    // Reject invalid schema property update without polluting history or mutating state
    const snapshotBeforeBad = store.project;
    const badUpdate = store.updateBlockProps(added.blockId!, { level: 'invalid-tag' });
    expect(badUpdate.ok).toBe(false);
    expect(store.project).toBe(snapshotBeforeBad);
    expect(store.getState().history.past).toHaveLength(1);
    expect(committed).toHaveBeenCalledTimes(1);

    // Reject invalid move (into non-container Heading) cleanly
    const targetHeading = store.project.pages[0].blocks.find((b) => b.type === 'Heading')!;
    const badMove = store.moveBlock(added.blockId!, 0, targetHeading.id);
    expect(badMove.ok).toBe(false);
    expect(store.project).toBe(snapshotBeforeBad);
    expect(store.getState().history.past).toHaveLength(1);

    // Undo / Redo + redo invalidation on new edit
    expect(store.undo()).toBe(true);
    expect(store.getState().history.future).toHaveLength(1);
    const secondAdd = store.addBlock('Text');
    expect(secondAdd.ok).toBe(true);
    expect(store.getState().history.future).toHaveLength(0);

    // Project load & import isolate unrelated histories
    const imported = starterProject('Imported Site', 'site-imported');
    expect(store.importProjectJson(JSON.stringify(imported))).toBe(true);
    expect(store.project.id).toBe('site-imported');
    expect(store.getState().history.past).toHaveLength(0);
    expect(store.getState().history.future).toHaveLength(0);
  });

  it('supports transaction grouping across continuous edits', () => {
    const store = new EditorEngineStore(starterProject('Tx Site', 'site-tx'));
    const hId = store.project.pages[0].blocks.find((b) => b.type === 'Hero')!.id;

    store.beginTransaction();
    store.updateBlockProps(hId, { title: 'Step 1' });
    store.updateBlockProps(hId, { title: 'Step 2' });
    store.updateBlockProps(hId, { title: 'Final Text' });
    store.commitTransaction();

    expect(store.getState().history.past).toHaveLength(1);
    store.undo();
    const reverted = store.getState().document.blockIndex.get(hId);
    expect(reverted?.props.title).not.toBe('Final Text');
  });

  it('loads and exports starter project and all existing 6 website templates compatibly', () => {
    expect(templatesLibrary).toHaveLength(6);
    for (const tpl of templatesLibrary) {
      const proj = tpl.build();
      const validation = validateProject(proj);
      expect(validation.valid).toBe(true);
      expect(validation.fatal).toBe(false);

      // Verify nested containers and static export work cleanly
      const store = new EditorEngineStore(proj);
      const containerAdd = store.addBlock('Container');
      expect(containerAdd.ok).toBe(true);
      const childRes = store.addBlock('Heading', 0, containerAdd.blockId);
      expect(childRes.ok).toBe(true);
      expect(store.getState().document.blockIndex.has(childRes.blockId!)).toBe(true);

      const exported = generateSite(store.project);
      expect(exported['index.html']).toBeTruthy();
    }
  });
});

describe('Phase 01 secure editor-to-canvas postMessage bridge', () => {
  const origin = 'https://editor.canvascraft.local';
  const sessionId = createBridgeSessionToken();
  const fakeParentWindow = {} as MessageEventSource;
  const fakeIframeWindow = {} as MessageEventSource;

  it('accepts valid verified runtime handshakes and mutation requests', () => {
    const ready = makeBridgeEnvelope(sessionId, { type: 'RUNTIME_READY' });
    expect(
      parseCanvasToEditorMessage(
        { data: ready, origin, source: fakeIframeWindow },
        { expectedSessionId: sessionId, expectedOrigin: origin, expectedSource: fakeIframeWindow, expectedProjectId: 'site-1' }
      )?.type
    ).toBe('RUNTIME_READY');

    const insertReq = makeBridgeEnvelope(sessionId, {
      type: 'REQUEST_ELEMENT_INSERT',
      projectId: 'site-1',
      blockType: makeBlock('Hero').type,
      index: 0,
    });
    expect(
      parseCanvasToEditorMessage(
        { data: insertReq, origin, source: fakeIframeWindow },
        { expectedSessionId: sessionId, expectedOrigin: origin, expectedSource: fakeIframeWindow, expectedProjectId: 'site-1' }
      )?.type
    ).toBe('REQUEST_ELEMENT_INSERT');
  });

  it('rejects wrong origin, wrong source, stale session, wrong project, unknown block type, and protocol mismatch', () => {
    const valid = makeBridgeEnvelope(sessionId, {
      type: 'REQUEST_ELEMENT_INSERT',
      projectId: 'site-1',
      blockType: 'Heading',
    });

    // Wrong origin
    expect(
      parseCanvasToEditorMessage(
        { data: valid, origin: 'https://evil.example', source: fakeIframeWindow },
        { expectedSessionId: sessionId, expectedOrigin: origin, expectedSource: fakeIframeWindow, expectedProjectId: 'site-1' }
      )
    ).toBeNull();

    // Wrong source window
    expect(
      parseCanvasToEditorMessage(
        { data: valid, origin, source: {} as MessageEventSource },
        { expectedSessionId: sessionId, expectedOrigin: origin, expectedSource: fakeIframeWindow, expectedProjectId: 'site-1' }
      )
    ).toBeNull();

    // Stale/wrong session token
    expect(
      parseCanvasToEditorMessage(
        { data: makeBridgeEnvelope('wrong-session-token-1234', { type: 'RUNTIME_READY' }), origin, source: fakeIframeWindow },
        { expectedSessionId: sessionId, expectedOrigin: origin, expectedSource: fakeIframeWindow }
      )
    ).toBeNull();

    // Cross-project message
    expect(
      parseCanvasToEditorMessage(
        {
          data: makeBridgeEnvelope(sessionId, { type: 'SELECT_ELEMENT', projectId: 'other-site', blockId: 'b1' }),
          origin,
          source: fakeIframeWindow,
        },
        { expectedSessionId: sessionId, expectedOrigin: origin, expectedSource: fakeIframeWindow, expectedProjectId: 'site-1' }
      )
    ).toBeNull();

    // Unknown block type
    expect(
      parseCanvasToEditorMessage(
        {
          data: makeBridgeEnvelope(sessionId, {
            type: 'REQUEST_ELEMENT_INSERT',
            projectId: 'site-1',
            blockType: 'ScriptRunnerBlock',
          }),
          origin,
          source: fakeIframeWindow,
        },
        { expectedSessionId: sessionId, expectedOrigin: origin, expectedSource: fakeIframeWindow, expectedProjectId: 'site-1' }
      )
    ).toBeNull();

    // Protocol version mismatch in EditorToCanvas direction
    expect(
      parseEditorToCanvasMessage(
        {
          data: {
            protocol: CANVAS_BRIDGE_PROTOCOL,
            version: CANVAS_BRIDGE_VERSION + 1,
            sessionId,
            type: 'UPDATE_DEVICE',
            device: 'mobile',
          },
          origin,
          source: fakeParentWindow,
        },
        { expectedSessionId: sessionId, expectedOrigin: origin, expectedSource: fakeParentWindow }
      )
    ).toBeNull();
  });
});
