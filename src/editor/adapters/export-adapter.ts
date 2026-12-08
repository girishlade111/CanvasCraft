import type { BlockType, EditorComponent, SiteProject, SiteTheme } from '@/lib/editor-types';
import { blockRegistry, type BlockExportCapabilities } from '@/editor/registry';
import { collectResponsiveExportCss, resolveExportWrapCss } from '@/editor/rendering/style-resolver';
import { expandBlockTreeForExport, getEffectivePageBlocks } from '@/editor/components/component-resolver';

export type ExportTarget = 'staticHtml' | 'nextJs' | 'json';

export interface BlockExportReport {
  type: BlockType;
  displayName: string;
  capabilities: BlockExportCapabilities;
}

export interface ProjectExportCompatibilitySummary {
  target: ExportTarget;
  supportedCount: number;
  partialCount: number;
  unsupportedCount: number;
  blocks: BlockExportReport[];
}

export interface SiteExportAdapter {
  target: ExportTarget;
  generate(project: SiteProject): Record<string, string> | string;
}

export function getBlockExportCapability(type: BlockType): BlockExportCapabilities {
  return blockRegistry.getCapabilities(type).export;
}

export function listBlockExportCapabilities(): BlockExportReport[] {
  return blockRegistry.list().map((def) => ({
    type: def.type,
    displayName: def.displayName,
    capabilities: def.capabilities.export,
  }));
}

export function analyzeProjectExportCompatibility(
  project: SiteProject,
  target: ExportTarget
): ProjectExportCompatibilitySummary {
  const seen = new Set<BlockType>();
  const walk = (blocks: EditorComponent[]) => {
    for (const block of blocks) {
      if (blockRegistry.has(block.type)) {
        seen.add(block.type);
      }
      if (block.children?.length) walk(block.children);
    }
  };
  for (const page of project.pages) {
    const expanded = expandBlockTreeForExport(project, getEffectivePageBlocks(project, page));
    walk(expanded);
  }

  const blocks: BlockExportReport[] = [];
  let supportedCount = 0;
  let partialCount = 0;
  let unsupportedCount = 0;

  for (const type of seen) {
    const def = blockRegistry.require(type);
    const level = def.capabilities.export[target];
    if (level === 'supported') supportedCount += 1;
    else if (level === 'partial') partialCount += 1;
    else unsupportedCount += 1;
    blocks.push({
      type,
      displayName: def.displayName,
      capabilities: def.capabilities.export,
    });
  }

  return { target, supportedCount, partialCount, unsupportedCount, blocks };
}

export function resolveSharedExportStyles(
  block: EditorComponent,
  theme: SiteTheme,
  project?: SiteProject
): string {
  return resolveExportWrapCss(block, theme, project);
}

export function resolveSharedResponsiveCss(blocks: EditorComponent[]): string {
  return collectResponsiveExportCss(blocks);
}
