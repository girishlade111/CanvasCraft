import type { ComponentDefinition, EditorComponent, SiteProject } from '@/lib/editor-types';

export interface ComponentUsageSummary {
  definitionId: string;
  directPageInstances: number;
  pageIds: string[];
  referencingDefinitionIds: string[];
  globalRoles: string[];
  reusableSectionIds: string[];
  totalReferences: number;
}

function collectRefsInBlocks(blocks: EditorComponent[], out: Set<string>, depth = 0): void {
  if (depth > 40) return;
  for (const block of blocks) {
    if (block.type === 'ComponentInstance' && block.componentInstance?.definitionId) {
      out.add(block.componentInstance.definitionId);
    }
    if (block.componentInstance?.slotContent) {
      for (const slotBlocks of Object.values(block.componentInstance.slotContent)) {
        if (Array.isArray(slotBlocks)) {
          collectRefsInBlocks(slotBlocks, out, depth + 1);
        }
      }
    }
    if (block.children?.length) {
      collectRefsInBlocks(block.children, out, depth + 1);
    }
  }
}

function countDirectRefsInBlocks(blocks: EditorComponent[], targetDefId: string, depth = 0): number {
  if (depth > 40) return 0;
  let count = 0;
  for (const block of blocks) {
    if (block.type === 'ComponentInstance' && block.componentInstance?.definitionId === targetDefId) {
      count += 1;
    }
    if (block.componentInstance?.slotContent) {
      for (const slotBlocks of Object.values(block.componentInstance.slotContent)) {
        if (Array.isArray(slotBlocks)) {
          count += countDirectRefsInBlocks(slotBlocks, targetDefId, depth + 1);
        }
      }
    }
    if (block.children?.length) {
      count += countDirectRefsInBlocks(block.children, targetDefId, depth + 1);
    }
  }
  return count;
}

/**
 * Builds directed adjacency map: definitionId -> Set of referenced definitionIds.
 */
export function buildDefinitionDependencyGraph(
  definitions: readonly ComponentDefinition[]
): Map<string, Set<string>> {
  const graph = new Map<string, Set<string>>();
  for (const def of definitions) {
    const refs = new Set<string>();
    collectRefsInBlocks(def.rootTree || [], refs);
    graph.set(def.id, refs);
  }
  return graph;
}

/**
 * Returns true if adding `childDefId` inside `parentDefId` creates a direct or indirect cycle.
 */
export function wouldCreateComponentCycle(
  definitions: readonly ComponentDefinition[],
  parentDefId: string,
  childDefId: string
): boolean {
  if (parentDefId === childDefId) return true;
  const graph = buildDefinitionDependencyGraph(definitions);
  const visited = new Set<string>();
  const stack: string[] = [childDefId];

  while (stack.length > 0) {
    const curr = stack.pop()!;
    if (curr === parentDefId) return true;
    if (visited.has(curr)) continue;
    visited.add(curr);
    const deps = graph.get(curr);
    if (deps) {
      for (const next of deps) {
        if (!visited.has(next)) stack.push(next);
      }
    }
  }
  return false;
}

export function getComponentUsageSummary(
  project: SiteProject,
  definitionId: string
): ComponentUsageSummary {
  const pageIds: string[] = [];
  let directPageInstances = 0;

  for (const page of project.pages || []) {
    let pageCount = countDirectRefsInBlocks(page.blocks || [], definitionId);
    if (page.abTest?.blocksB?.length) {
      pageCount += countDirectRefsInBlocks(page.abTest.blocksB, definitionId);
    }
    if (pageCount > 0) {
      directPageInstances += pageCount;
      pageIds.push(page.id);
    }
  }

  const referencingDefinitionIds: string[] = [];
  for (const def of project.componentDefinitions || []) {
    if (def.id === definitionId) continue;
    const refs = new Set<string>();
    collectRefsInBlocks(def.rootTree || [], refs);
    if (refs.has(definitionId)) referencingDefinitionIds.push(def.id);
  }

  const globalRoles: string[] = [];
  for (const assign of project.globals?.globalAssignments || []) {
    if (assign.componentId === definitionId) {
      globalRoles.push(assign.role);
    }
  }

  const reusableSectionIds: string[] = [];
  for (const sec of project.reusableSections || []) {
    const refs = new Set<string>();
    collectRefsInBlocks(sec.blocks || [], refs);
    if (refs.has(definitionId)) reusableSectionIds.push(sec.id);
  }

  return {
    definitionId,
    directPageInstances,
    pageIds,
    referencingDefinitionIds,
    globalRoles,
    reusableSectionIds,
    totalReferences:
      directPageInstances + referencingDefinitionIds.length + globalRoles.length + reusableSectionIds.length,
  };
}
