"use client";

import { EditorProvider } from '@/contexts/editor-provider';
import EditorLayout from '@/components/editor/editor-layout';
import { CanvasFrameHost } from '@/editor/canvas/canvas-frame-host';

export default function EditorPage() {
  return (
    <EditorProvider>
      <EditorLayout>
        <CanvasFrameHost />
      </EditorLayout>
    </EditorProvider>
  );
}
