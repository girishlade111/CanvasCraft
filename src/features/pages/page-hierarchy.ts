import type { PageFolder, SitePage, SiteProject } from '@/lib/editor-types';
import { cloneWithNewIds } from '@/lib/block-tree';
import { uid } from '@/lib/editor-data';
import { suggestUniqueSlug } from './slug-validator';

export const MAX_PAGE_HIERARCHY_DEPTH = 6;

export function getProjectHomepage(project: SiteProject): SitePage {
  return (
    project.pages.find((p) => p.id === project.homepagePageId) ||
    project.pages.find((p) => p.isHomepage) ||
    project.pages.find((p) => p.slug === 'index') ||
    project.pages[0]
  );
}

export function getPageDepth(pages: readonly SitePage[], pageId: string | null | undefined): number {
  if (!pageId) return 0;
  const map = new Map(pages.map((p) => [p.id, p]));
  let depth = 0;
  let curr: string | null | undefined = pageId;
  const seen = new Set<string>();
  while (curr) {
    if (seen.has(curr)) return MAX_PAGE_HIERARCHY_DEPTH + 1;
    seen.add(curr);
    const node = map.get(curr);
    if (!node || !node.parentId) break;
    depth += 1;
    curr = node.parentId;
  }
  return depth;
}

export function wouldCreatePageCycle(
  pages: readonly SitePage[],
  pageId: string,
  targetParentId: string | null
): boolean {
  if (!targetParentId) return false;
  if (pageId === targetParentId) return true;
  const map = new Map(pages.map((p) => [p.id, p]));
  let curr: string | null | undefined = targetParentId;
  const seen = new Set<string>();
  while (curr) {
    if (curr === pageId) return true;
    if (seen.has(curr)) return true;
    seen.add(curr);
    curr = map.get(curr)?.parentId ?? null;
  }
  return false;
}

export function wouldCreatePageFolderCycle(
  folders: readonly PageFolder[],
  folderId: string,
  targetParentId: string | null
): boolean {
  if (!targetParentId) return false;
  if (folderId === targetParentId) return true;
  const map = new Map(folders.map((f) => [f.id, f]));
  let curr: string | null = targetParentId;
  const seen = new Set<string>();
  while (curr) {
    if (curr === folderId) return true;
    if (seen.has(curr)) return true;
    seen.add(curr);
    curr = map.get(curr)?.parentId ?? null;
  }
  return false;
}

export function collectAllBlockIdsInProject(project: SiteProject): Set<string> {
  const used = new Set<string>();
  const walk = (blocks: SitePage['blocks']) => {
    for (const b of blocks) {
      used.add(b.id);
      if (b.children?.length) walk(b.children);
      if (b.componentInstance?.slotContent) {
        for (const sBlocks of Object.values(b.componentInstance.slotContent)) {
          if (Array.isArray(sBlocks)) walk(sBlocks);
        }
      }
    }
  };
  for (const p of project.pages) {
    walk(p.blocks);
    if (p.abTest?.blocksB) walk(p.abTest.blocksB);
  }
  return used;
}

export function duplicatePageRecord(project: SiteProject, sourcePageId: string): SitePage | null {
  const source = project.pages.find((p) => p.id === sourcePageId);
  if (!source) return null;

  const usedBlockIds = collectAllBlockIdsInProject(project);
  const nextBlocks = source.blocks.map((b) => cloneWithNewIds(b, 0, usedBlockIds));
  const nextSlug = suggestUniqueSlug(`${source.slug}-copy`, project.pages);
  const now = Date.now();

  const copy: SitePage = {
    ...structuredClone(source),
    id: uid('page'),
    name: `${source.name} Copy`,
    slug: nextSlug,
    title: `${source.title || source.name} (Copy)`,
    isHomepage: false,
    createdAt: now,
    updatedAt: now,
    blocks: nextBlocks,
    abTest: source.abTest
      ? {
          ...structuredClone(source.abTest),
          blocksB: source.abTest.blocksB.map((b) => cloneWithNewIds(b, 0, usedBlockIds)),
        }
      : undefined,
  };
  return copy;
}
