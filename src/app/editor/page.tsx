"use client";

import { useEffect } from 'react';
import { EditorProvider } from '@/contexts/editor-provider';
import EditorLayout from '@/components/editor/editor-layout';
import { CanvasFrameHost } from '@/editor/canvas/canvas-frame-host';
import { useEditorActions, useSelectedId } from '@/editor/selectors/use-editor-selectors';

function CanvasKeyBindings() {
  const selectedId = useSelectedId();
  const { removeBlock, selectBlock, undo, redo, saveNow } = useEditorActions();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveNow();
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target && (target.matches('input, textarea, select') || target.isContentEditable)) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId) {
        event.preventDefault();
        removeBlock(selectedId);
      }
      if (event.key === 'Escape') selectBlock(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId, removeBlock, selectBlock, undo, redo, saveNow]);

  return null;
}

export default function EditorPage() {
  return (
    <EditorProvider>
      <CanvasKeyBindings />
      <EditorLayout>
        <CanvasFrameHost />
      </EditorLayout>
    </EditorProvider>
  );
}
