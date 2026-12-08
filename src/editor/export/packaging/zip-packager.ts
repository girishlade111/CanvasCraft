import JSZip from 'jszip';
import { safeSlug } from '@/lib/sanitize';
import type { ExportConfig, ExportFileEntry } from '../core/export-types';

export const MAX_EXPORT_ZIP_BYTES = 100 * 1024 * 1024;

export async function packageExportFilesAsZip(
  files: Map<string, ExportFileEntry>,
  config: ExportConfig
): Promise<{ ok: boolean; blob?: Blob; fileName?: string; zipBytes: number; error?: string }> {
  const zip = new JSZip();

  for (const [path, entry] of files.entries()) {
    if (entry.kind === 'binary' && entry.binaryContent) {
      zip.file(path, entry.binaryContent, { binary: true });
    } else if (entry.kind === 'text' && entry.textContent !== undefined) {
      zip.file(path, entry.textContent);
    }
  }

  const compression = config.codeMode === 'optimized' ? 'DEFLATE' : 'DEFLATE';
  const level = config.codeMode === 'optimized' ? 6 : 3;
  const blob = await zip.generateAsync({
    type: 'blob',
    compression,
    compressionOptions: { level },
  });

  if (blob.size > MAX_EXPORT_ZIP_BYTES) {
    return {
      ok: false,
      zipBytes: blob.size,
      error: `Generated ZIP archive (${Math.round(blob.size / (1024 * 1024))} MB) exceeds the 100 MB safety limit.`,
    };
  }

  const slugName = safeSlug(config.projectName || 'canvascraft-site', 'canvascraft-site');
  const suffix = config.target === 'nextJs' ? 'nextjs' : 'html';
  return {
    ok: true,
    blob,
    fileName: `${slugName}-${suffix}.zip`,
    zipBytes: blob.size,
  };
}
