import type { ExportConfig, ExportDiagnostic, ExportFileEntry } from '../core/export-types';

const WINDOWS_RESERVED_SEGMENT = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

export interface OutputFileTreeValidationResult {
  ok: boolean;
  diagnostics: ExportDiagnostic[];
  totalBytes: number;
  fileCount: number;
}

export function validateVirtualOutputPath(rawPath: string): { ok: boolean; reason?: string } {
  if (!rawPath || typeof rawPath !== 'string') {
    return { ok: false, reason: 'Empty output file path.' };
  }
  if (rawPath.includes('\0')) {
    return { ok: false, reason: 'Path contains null byte.' };
  }
  if (rawPath.includes('\\')) {
    return { ok: false, reason: 'Path contains backslash separator.' };
  }
  if (rawPath.startsWith('/') || /^[A-Za-z]:/.test(rawPath)) {
    return { ok: false, reason: 'Path must be relative to the export root.' };
  }
  const segments = rawPath.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') {
      return { ok: false, reason: `Path contains invalid segment "${seg}".` };
    }
    if (WINDOWS_RESERVED_SEGMENT.test(seg)) {
      return { ok: false, reason: `Path uses Windows-reserved filename "${seg}".` };
    }
    if (/[\u0000-\u001f\u007f<>:"|?*]/.test(seg)) {
      return { ok: false, reason: `Path segment "${seg}" contains illegal characters.` };
    }
  }
  return { ok: true };
}

/**
 * Validates the virtual output file tree before ZIP packaging:
 * - Path safety & Windows reserved filenames
 * - Case-insensitive collisions
 * - File vs directory conflicts
 * - Required target entry files
 * - Absence of unresolved cc-asset:// or temporary blob: references in generated text output
 * - Exclusion of editor/internal artifacts
 */
export function validateOutputFileTree(
  files: Map<string, ExportFileEntry>,
  config: ExportConfig
): OutputFileTreeValidationResult {
  const diagnostics: ExportDiagnostic[] = [];
  const lowerSeen = new Set<string>();
  const dirPaths = new Set<string>();
  const filePathsLower = new Set<string>();
  let totalBytes = 0;

  for (const [path, entry] of files.entries()) {
    const pCheck = validateVirtualOutputPath(path);
    if (!pCheck.ok) {
      diagnostics.push({
        code: 'OUTPUT_INVALID_PATH',
        severity: 'error',
        message: `Unsafe output path "${path}": ${pCheck.reason}`,
      });
      continue;
    }

    const lower = path.toLowerCase();
    if (lowerSeen.has(lower)) {
      diagnostics.push({
        code: 'OUTPUT_CASE_COLLISION',
        severity: 'error',
        message: `Case-insensitive file collision detected for "${path}".`,
      });
    }
    lowerSeen.add(lower);
    filePathsLower.add(lower);

    const parts = path.split('/');
    for (let i = 1; i < parts.length; i += 1) {
      dirPaths.add(parts.slice(0, i).join('/').toLowerCase());
    }

    if (
      lower.startsWith('node_modules/') ||
      lower.startsWith('.git/') ||
      lower.includes('canvascraft_db')
    ) {
      diagnostics.push({
        code: 'OUTPUT_FORBIDDEN_ARTIFACT',
        severity: 'error',
        message: `Forbidden internal artifact "${path}" appeared in export tree.`,
      });
    }

    totalBytes += entry.sizeBytes;

    // Scan generated code/HTML/CSS for leaked cc-asset:// or blob: URIs when local packaging is enabled
    if (
      entry.kind === 'text' &&
      entry.textContent &&
      config.packageLocalAssets &&
      /\.(html|css|tsx|ts|js|json)$/i.test(path) &&
      path !== 'export-manifest.json'
    ) {
      if (/\bblob:https?:\/\//i.test(entry.textContent) || /["'(]blob:/i.test(entry.textContent)) {
        diagnostics.push({
          code: 'OUTPUT_LEAKED_BLOB_URL',
          severity: 'error',
          message: `Generated file "${path}" contains a temporary blob: URL.`,
        });
      }
      if (/cc-asset:\/\//i.test(entry.textContent)) {
        diagnostics.push({
          code: 'OUTPUT_UNRESOLVED_ASSET_URI',
          severity: 'warning',
          message: `Generated file "${path}" still contains an unresolved cc-asset:// reference (likely a missing local asset).`,
        });
      }
    }
  }

  for (const fp of filePathsLower) {
    if (dirPaths.has(fp)) {
      diagnostics.push({
        code: 'OUTPUT_FILE_DIR_CONFLICT',
        severity: 'error',
        message: `Path "${fp}" conflicts with both a file and a directory.`,
      });
    }
  }

  if (config.target === 'nextJs') {
    for (const req of ['package.json', 'tsconfig.json', 'src/app/layout.tsx', 'src/app/globals.css']) {
      if (!files.has(req)) {
        diagnostics.push({
          code: 'OUTPUT_MISSING_NEXT_ENTRY',
          severity: 'error',
          message: `Required Next.js project file "${req}" is missing from export output.`,
        });
      }
    }
  }

  return {
    ok: !diagnostics.some((d) => d.severity === 'error'),
    diagnostics,
    totalBytes,
    fileCount: files.size,
  };
}
