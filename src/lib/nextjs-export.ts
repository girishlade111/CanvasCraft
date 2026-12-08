import type { SiteProject } from './editor-types';
import { compileNextJsSiteLegacy } from '@/editor/export/core/export-compiler';

/**
 * Generates a complete, independent Next.js 15 + React 18 + TypeScript App Router project
 * using the Phase 07 unified Export Compiler.
 */
export function generateNextJsProject(project: SiteProject): Record<string, string> {
  return compileNextJsSiteLegacy(project);
}
