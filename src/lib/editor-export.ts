import type { SiteProject } from './editor-types';
import {
  compileStaticSiteLegacy,
  compileWebsiteExport,
  runExportPreflightPipeline,
} from '@/editor/export/core/export-compiler';

/**
 * Generates a standalone multi-file static HTML, CSS, and JavaScript website
 * using the Phase 07 unified Export Compiler (flat-file legacy compatibility mode).
 */
export function generateSite(project: SiteProject): Record<string, string> {
  return compileStaticSiteLegacy(project);
}

export { compileWebsiteExport, runExportPreflightPipeline };
