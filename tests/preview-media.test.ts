import { afterEach, describe, expect, it, vi } from 'vitest';
import { isPreviewSandbox, shouldExecuteExternalWebhook, shouldPersistBusinessRecord } from '@/lib/preview-policy';
import { runWorkflowsForTrigger } from '@/lib/workflow-engine';
import { starterProject } from '@/lib/editor-data';
import { storage } from '@/lib/storage/idb';
import {
  decodeImageDimensions,
  estimateDataUrlBytes,
  extractDataUrlMimeType,
  validateImageDimensions,
  validateImageFileMeta,
} from '@/lib/media-validation';
import fs from 'node:fs';
import path from 'node:path';

describe('preview side-effect isolation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('blocks persistence and external webhooks in editor and sandboxed preview modes', () => {
    expect(isPreviewSandbox({ mode: 'editor', sandbox: false })).toBe(true);
    expect(isPreviewSandbox({ mode: 'site', sandbox: true })).toBe(true);
    expect(isPreviewSandbox({ mode: 'site', sandbox: false })).toBe(false);

    expect(shouldPersistBusinessRecord({ mode: 'site', sandbox: true })).toBe(false);
    expect(shouldExecuteExternalWebhook({ mode: 'site', sandbox: true })).toBe(false);
    expect(shouldPersistBusinessRecord({ mode: 'site', sandbox: false })).toBe(true);
  });

  it('does not persist workflow logs or call webhook fetch when sandbox=true', async () => {
    const proj = starterProject('Preview Safety', 'site-prev');
    proj.workflows = [
      {
        id: 'wf-hook',
        name: 'External Webhook',
        enabled: true,
        trigger: 'form_submit',
        actionType: 'webhook',
        actionTarget: 'https://example.com/hook',
      },
    ];

    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const saveLogSpy = vi.spyOn(storage, 'saveWorkflowLog');
    const saveSubSpy = vi.spyOn(storage, 'saveSubscriber');

    const logs = await runWorkflowsForTrigger(
      proj,
      'form_submit',
      { email: 'user@example.com' },
      { sandbox: true }
    );

    expect(logs).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(saveLogSpy).not.toHaveBeenCalled();
    expect(saveSubSpy).not.toHaveBeenCalled();
  });

  it('propagates sandbox prop into nested ModularBlockRenderer children', () => {
    const facadeSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/components/editor/block-renderer.tsx'),
      'utf8'
    );
    expect(facadeSrc).toContain('ModularBlockRenderer');
    const engineSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/editor/rendering/renderer-registry.tsx'),
      'utf8'
    );
    const match = engineSrc.match(/renderChild:\s*\(child\)\s*=>\s*\([\s\S]*?<ModularBlockRenderer[\s\S]*?\/>/);
    expect(match).toBeTruthy();
    expect(match![0]).toContain('sandbox={effectiveSandbox}');
  });
});

describe('media validation', () => {
  it('rejects unsupported MIME types (including SVG), empty files, and >10MB uploads', () => {
    expect(validateImageFileMeta({ name: 'vector.svg', type: 'image/svg+xml', size: 100 }).ok).toBe(false);
    expect(validateImageFileMeta({ name: 'empty.png', type: 'image/png', size: 0 }).ok).toBe(false);
    expect(validateImageFileMeta({ name: 'huge.png', type: 'image/png', size: 11 * 1024 * 1024 }).ok).toBe(false);
    expect(validateImageFileMeta({ name: 'photo.webp', type: 'image/webp', size: 1024 }).ok).toBe(true);
  });

  it('rejects invalid dimensions and decompression-bomb pixel counts', () => {
    expect(validateImageDimensions(0, 100, 'bad.png').ok).toBe(false);
    expect(validateImageDimensions(9000, 100, 'wide.png').ok).toBe(false);
    expect(validateImageDimensions(6000, 6000, 'bomb.png').ok).toBe(false);
    expect(validateImageDimensions(1920, 1080, 'ok.png')).toEqual({ ok: true, width: 1920, height: 1080 });
  });

  it('computes accurate data URL MIME type and byte size', () => {
    const sample = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    expect(extractDataUrlMimeType(sample)).toBe('image/webp');
    expect(estimateDataUrlBytes(sample)).toBe(38);
  });

  it('decodes valid images, rejects decode errors, and always revokes temporary object URLs', async () => {
    const revokeSpy = vi.fn();
    vi.stubGlobal('URL', {
      createObjectURL: () => 'blob:mock-url',
      revokeObjectURL: revokeSpy,
    });

    class OkImage {
      naturalWidth = 640;
      naturalHeight = 480;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        queueMicrotask(() => this.onload?.());
      }
      decode() {
        return Promise.resolve();
      }
    }
    vi.stubGlobal('Image', OkImage);
    const okRes = await decodeImageDimensions(new Blob(['img']), 'photo.png');
    expect(okRes).toEqual({ ok: true, width: 640, height: 480 });
    expect(revokeSpy).toHaveBeenCalledTimes(1);

    class BadImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        queueMicrotask(() => this.onerror?.());
      }
    }
    vi.stubGlobal('Image', BadImage);
    const badRes = await decodeImageDimensions(new Blob(['corrupt']), 'corrupt.png');
    expect(badRes.ok).toBe(false);
    expect(revokeSpy).toHaveBeenCalledTimes(2);
  });
});
