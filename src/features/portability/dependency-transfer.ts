import type {
  ComponentDefinition,
  DesignToken,
  EditorComponent,
  SiteProject,
  StyleClassDefinition,
} from '@/lib/editor-types';
import { uid } from '@/lib/editor-data';
import { cloneWithNewIds } from '@/lib/block-tree';
import { buildDefinitionDependencyGraph } from '@/editor/components/dependency-graph';
import { extractTokenIdFromReference } from '@/editor/styles/validation/style-validator';

export interface DependencySourceContext {
  projectId?: string;
  componentDefinitions?: ComponentDefinition[];
  styleClasses?: StyleClassDefinition[];
  designTokens?: DesignToken[];
}

export interface CollectedDependencies {
  definitionIds: string[];
  classIds: string[];
  tokenIds: string[];
  breakpointIds: string[];
  assetIds: string[];
  unresolvedDefinitionIds: string[];
}

export type DependencyConflictStrategy = 'reuse_identical' | 'import_as_new' | 'reject_on_conflict';

export interface DependencyTransferResult {
  ok: boolean;
  reason?: string;
  blocks: EditorComponent[];
  nextProject: SiteProject;
  addedDefinitions: ComponentDefinition[];
  addedClasses: StyleClassDefinition[];
  addedTokens: DesignToken[];
  remappedDefinitionIds: Record<string, string>;
  remappedClassIds: Record<string, string>;
  remappedTokenIds: Record<string, string>;
  unresolvedDefinitionIds: string[];
}

function extractTokenRefsFromStyleRecord(styles: Record<string, unknown> | undefined, out: Set<string>): void {
  if (!styles || typeof styles !== 'object') return;
  for (const val of Object.values(styles)) {
    if (typeof val !== 'string') continue;
    const tokId = extractTokenIdFromReference(val);
    if (tokId) out.add(tokId);
    const varMatches = val.matchAll(/var\(--cc-tok-([A-Za-z0-9_-]+)\)/g);
    for (const m of varMatches) {
      if (m[1]) out.add(m[1]);
    }
  }
}

function extractAssetId(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const match = /^cc-asset:\/\/([A-Za-z0-9_.:-]+)$/.exec(val.trim());
  return match ? match[1] : null;
}

function scanBlockShallowDeps(
  block: EditorComponent,
  defIds: Set<string>,
  classIds: Set<string>,
  tokenIds: Set<string>,
  bpIds: Set<string>,
  assetIds: Set<string>,
  depth = 0
): void {
  if (depth > 40) return;

  if (block.type === 'ComponentInstance' && block.componentInstance?.definitionId) {
    defIds.add(block.componentInstance.definitionId);
  }
  for (const cid of block.classNames || []) {
    classIds.add(cid);
  }
  extractTokenRefsFromStyleRecord(block.styles as Record<string, unknown>, tokenIds);

  if (block.responsive) {
    for (const [bpId, rec] of Object.entries(block.responsive)) {
      bpIds.add(bpId);
      extractTokenRefsFromStyleRecord(rec as Record<string, unknown>, tokenIds);
    }
  }
  if (block.responsiveVisibility) {
    for (const bpId of Object.keys(block.responsiveVisibility)) {
      if (bpId !== 'desktop') bpIds.add(bpId);
    }
  }
  if (block.responsiveMedia) {
    for (const [bpId, entry] of Object.entries(block.responsiveMedia)) {
      bpIds.add(bpId);
      const a = extractAssetId(entry?.src);
      if (a) assetIds.add(a);
    }
  }
  if (block.responsiveAnimation) {
    for (const bpId of Object.keys(block.responsiveAnimation)) {
      bpIds.add(bpId);
    }
  }
  if (block.stateStyles) {
    for (const stKey of ['hover', 'focus', 'focus-visible', 'active', 'disabled'] as const) {
      extractTokenRefsFromStyleRecord(block.stateStyles[stKey] as Record<string, unknown>, tokenIds);
    }
    if (block.stateStyles.responsive) {
      for (const [bpId, stMap] of Object.entries(block.stateStyles.responsive)) {
        bpIds.add(bpId);
        if (stMap) {
          for (const stRec of Object.values(stMap)) {
            extractTokenRefsFromStyleRecord(stRec as Record<string, unknown>, tokenIds);
          }
        }
      }
    }
  }

  // Scan props for cc-asset:// references
  const scanPropValue = (v: unknown) => {
    const direct = extractAssetId(v);
    if (direct) {
      assetIds.add(direct);
      return;
    }
    if (Array.isArray(v)) {
      for (const item of v) scanPropValue(item);
    } else if (v && typeof v === 'object') {
      for (const nested of Object.values(v)) scanPropValue(nested);
    }
  };
  scanPropValue(block.props);

  if (block.componentInstance?.nodeOverrides) {
    for (const ov of Object.values(block.componentInstance.nodeOverrides)) {
      extractTokenRefsFromStyleRecord(ov.styles as Record<string, unknown>, tokenIds);
      for (const cid of ov.classNames || []) classIds.add(cid);
      if (ov.responsive) {
        for (const [bpId, rec] of Object.entries(ov.responsive)) {
          bpIds.add(bpId);
          extractTokenRefsFromStyleRecord(rec as Record<string, unknown>, tokenIds);
        }
      }
      if (ov.props) scanPropValue(ov.props);
    }
  }
  if (block.componentInstance?.slotContent) {
    for (const slotBlocks of Object.values(block.componentInstance.slotContent)) {
      if (Array.isArray(slotBlocks)) {
        for (const sb of slotBlocks) {
          scanBlockShallowDeps(sb, defIds, classIds, tokenIds, bpIds, assetIds, depth + 1);
        }
      }
    }
  }
  if (block.children?.length) {
    for (const ch of block.children) {
      scanBlockShallowDeps(ch, defIds, classIds, tokenIds, bpIds, assetIds, depth + 1);
    }
  }
}

export function collectBlockDependencies(
  blocks: readonly EditorComponent[],
  source: DependencySourceContext
): CollectedDependencies {
  const defMap = new Map((source.componentDefinitions || []).map((d) => [d.id, d]));
  const classMap = new Map((source.styleClasses || []).map((c) => [c.id, c]));

  const pendingDefIds = new Set<string>();
  const resolvedDefIds: string[] = [];
  const visitedDefs = new Set<string>();
  const unresolvedDefinitionIds = new Set<string>();
  const classIds = new Set<string>();
  const tokenIds = new Set<string>();
  const bpIds = new Set<string>();
  const assetIds = new Set<string>();

  for (const b of blocks) {
    scanBlockShallowDeps(b, pendingDefIds, classIds, tokenIds, bpIds, assetIds);
  }

  const queue = Array.from(pendingDefIds);
  while (queue.length > 0) {
    const defId = queue.shift()!;
    if (visitedDefs.has(defId)) continue;
    visitedDefs.add(defId);
    const def = defMap.get(defId);
    if (!def) {
      unresolvedDefinitionIds.add(defId);
      continue;
    }
    resolvedDefIds.push(defId);

    const nestedDefs = new Set<string>();
    for (const rootBlk of def.rootTree || []) {
      scanBlockShallowDeps(rootBlk, nestedDefs, classIds, tokenIds, bpIds, assetIds);
    }
    for (const v of def.variants || []) {
      for (const ov of Object.values(v.nodeOverrides || {})) {
        extractTokenRefsFromStyleRecord(ov.styles as Record<string, unknown>, tokenIds);
        for (const cid of ov.classNames || []) classIds.add(cid);
        if (ov.responsive) {
          for (const [bpId, rec] of Object.entries(ov.responsive)) {
            bpIds.add(bpId);
            extractTokenRefsFromStyleRecord(rec as Record<string, unknown>, tokenIds);
          }
        }
      }
    }
    for (const nid of nestedDefs) {
      if (!visitedDefs.has(nid)) queue.push(nid);
    }
  }

  // Scan referenced classes for token & breakpoint deps
  for (const cid of classIds) {
    const cls = classMap.get(cid);
    if (!cls) continue;
    extractTokenRefsFromStyleRecord(cls.styles as Record<string, unknown>, tokenIds);
    if (cls.responsive) {
      for (const [bpId, rec] of Object.entries(cls.responsive)) {
        bpIds.add(bpId);
        extractTokenRefsFromStyleRecord(rec as Record<string, unknown>, tokenIds);
      }
    }
    if (cls.states) {
      for (const rec of Object.values(cls.states)) {
        extractTokenRefsFromStyleRecord(rec as Record<string, unknown>, tokenIds);
      }
    }
    if (cls.responsiveStates) {
      for (const [bpId, stMap] of Object.entries(cls.responsiveStates)) {
        bpIds.add(bpId);
        if (stMap) {
          for (const rec of Object.values(stMap)) {
            extractTokenRefsFromStyleRecord(rec as Record<string, unknown>, tokenIds);
          }
        }
      }
    }
  }

  return {
    definitionIds: resolvedDefIds,
    classIds: Array.from(classIds),
    tokenIds: Array.from(tokenIds),
    breakpointIds: Array.from(bpIds),
    assetIds: Array.from(assetIds),
    unresolvedDefinitionIds: Array.from(unresolvedDefinitionIds),
  };
}

function stableEqualsIgnoringTimestamps(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const strip = (obj: Record<string, unknown>) => {
    const copy: Record<string, unknown> = { ...obj };
    delete copy.updatedAt;
    delete copy.createdAt;
    return JSON.stringify(copy);
  };
  return strip(a) === strip(b);
}

function hasAnyCycleInDefinitions(definitions: readonly ComponentDefinition[]): boolean {
  const graph = buildDefinitionDependencyGraph(definitions);
  const state = new Map<string, 'visiting' | 'done'>();

  const dfs = (id: string): boolean => {
    const st = state.get(id);
    if (st === 'visiting') return true;
    if (st === 'done') return false;
    state.set(id, 'visiting');
    const deps = graph.get(id);
    if (deps) {
      for (const dep of deps) {
        if (dfs(dep)) return true;
      }
    }
    state.set(id, 'done');
    return false;
  };

  for (const def of definitions) {
    if (dfs(def.id)) return true;
  }
  return false;
}

function remapStyleRecordTokens(
  styles: Record<string, unknown> | undefined,
  tokenRemap: Map<string, string>
): Record<string, unknown> | undefined {
  if (!styles || tokenRemap.size === 0) return styles;
  let changed = false;
  const out: Record<string, unknown> = { ...styles };
  for (const [k, v] of Object.entries(out)) {
    if (typeof v !== 'string') continue;
    let nextVal = v;
    for (const [oldId, newId] of tokenRemap.entries()) {
      if (nextVal.includes(`token:${oldId}`)) {
        nextVal = nextVal.split(`token:${oldId}`).join(`token:${newId}`);
      }
      if (nextVal.includes(`var(--cc-tok-${oldId})`)) {
        nextVal = nextVal.split(`var(--cc-tok-${oldId})`).join(`var(--cc-tok-${newId})`);
      }
    }
    if (nextVal !== v) {
      out[k] = nextVal;
      changed = true;
    }
  }
  return changed ? out : styles;
}

function remapBlockTreeDependencies(
  blocks: readonly EditorComponent[],
  defRemap: Map<string, string>,
  classRemap: Map<string, string>,
  tokenRemap: Map<string, string>
): EditorComponent[] {
  return blocks.map((b) => {
    let next: EditorComponent = structuredClone(b);
    if (next.type === 'ComponentInstance' && next.componentInstance?.definitionId) {
      const remappedDef = defRemap.get(next.componentInstance.definitionId);
      if (remappedDef) {
        next.componentInstance = {
          ...next.componentInstance,
          definitionId: remappedDef,
        };
      }
    }
    if (next.classNames?.length && classRemap.size > 0) {
      next.classNames = next.classNames.map((cid) => classRemap.get(cid) ?? cid);
    }
    if (tokenRemap.size > 0) {
      next.styles = (remapStyleRecordTokens(next.styles as Record<string, unknown>, tokenRemap) || next.styles) as EditorComponent['styles'];
      if (next.responsive) {
        const nextResp: Record<string, EditorComponent['styles'] | undefined> = {};
        for (const [bp, rec] of Object.entries(next.responsive)) {
          nextResp[bp] = remapStyleRecordTokens(rec as Record<string, unknown>, tokenRemap) as EditorComponent['styles'];
        }
        next.responsive = nextResp;
      }
    }
    if (next.componentInstance?.slotContent) {
      const nextSlots: Record<string, EditorComponent[]> = {};
      for (const [sid, sBlocks] of Object.entries(next.componentInstance.slotContent)) {
        nextSlots[sid] = Array.isArray(sBlocks)
          ? remapBlockTreeDependencies(sBlocks, defRemap, classRemap, tokenRemap)
          : sBlocks;
      }
      next.componentInstance = { ...next.componentInstance, slotContent: nextSlots };
    }
    if (next.children?.length) {
      next = {
        ...next,
        children: remapBlockTreeDependencies(next.children, defRemap, classRemap, tokenRemap),
      };
    }
    return next;
  });
}

export function transferDependenciesToProject(
  sourceBlocks: readonly EditorComponent[],
  sourceContext: DependencySourceContext,
  targetProject: SiteProject,
  opts?: {
    conflictStrategy?: DependencyConflictStrategy;
    existingBlockIds?: Set<string>;
    regenerateBlockIds?: boolean;
  }
): DependencyTransferResult {
  const strategy = opts?.conflictStrategy ?? 'reuse_identical';
  const deps = collectBlockDependencies(sourceBlocks, sourceContext);

  if (deps.unresolvedDefinitionIds.length > 0) {
    return {
      ok: false,
      reason: `Missing source component definition(s): ${deps.unresolvedDefinitionIds.join(', ')}.`,
      blocks: [],
      nextProject: targetProject,
      addedDefinitions: [],
      addedClasses: [],
      addedTokens: [],
      remappedDefinitionIds: {},
      remappedClassIds: {},
      remappedTokenIds: {},
      unresolvedDefinitionIds: deps.unresolvedDefinitionIds,
    };
  }

  const targetDefs = [...(targetProject.componentDefinitions || [])];
  const targetClasses = [...(targetProject.styleClasses || [])];
  const targetTokens = [...(targetProject.designTokens || [])];

  const targetDefMap = new Map(targetDefs.map((d) => [d.id, d]));
  const targetClassMap = new Map(targetClasses.map((c) => [c.id, c]));
  const targetTokenMap = new Map(targetTokens.map((t) => [t.id, t]));

  const sourceDefMap = new Map((sourceContext.componentDefinitions || []).map((d) => [d.id, d]));
  const sourceClassMap = new Map((sourceContext.styleClasses || []).map((c) => [c.id, c]));
  const sourceTokenMap = new Map((sourceContext.designTokens || []).map((t) => [t.id, t]));

  const defRemap = new Map<string, string>();
  const classRemap = new Map<string, string>();
  const tokenRemap = new Map<string, string>();

  const addedTokens: DesignToken[] = [];
  for (const tid of deps.tokenIds) {
    const srcTok = sourceTokenMap.get(tid);
    if (!srcTok) continue;
    const existing = targetTokenMap.get(tid);
    if (!existing) {
      const cloned = structuredClone(srcTok);
      targetTokens.push(cloned);
      targetTokenMap.set(cloned.id, cloned);
      addedTokens.push(cloned);
    } else if (stableEqualsIgnoringTimestamps(existing as unknown as Record<string, unknown>, srcTok as unknown as Record<string, unknown>)) {
      // Reuse identical
    } else if (strategy === 'reuse_identical' || strategy === 'import_as_new') {
      const newId = uid('tok');
      const cloned: DesignToken = {
        ...structuredClone(srcTok),
        id: newId,
        cssVar: `--cc-tok-${newId}`,
      };
      tokenRemap.set(tid, newId);
      targetTokens.push(cloned);
      targetTokenMap.set(newId, cloned);
      addedTokens.push(cloned);
    } else {
      return {
        ok: false,
        reason: `Design token conflict on "${srcTok.name}" (${tid}).`,
        blocks: [],
        nextProject: targetProject,
        addedDefinitions: [],
        addedClasses: [],
        addedTokens: [],
        remappedDefinitionIds: {},
        remappedClassIds: {},
        remappedTokenIds: {},
        unresolvedDefinitionIds: [],
      };
    }
  }

  const addedClasses: StyleClassDefinition[] = [];
  for (const cid of deps.classIds) {
    const srcCls = sourceClassMap.get(cid);
    if (!srcCls) continue;
    const existing = targetClassMap.get(cid);
    if (!existing) {
      const cloned = structuredClone(srcCls);
      if (tokenRemap.size > 0) {
        cloned.styles = (remapStyleRecordTokens(cloned.styles as Record<string, unknown>, tokenRemap) || cloned.styles) as StyleClassDefinition['styles'];
      }
      targetClasses.push(cloned);
      targetClassMap.set(cloned.id, cloned);
      addedClasses.push(cloned);
    } else if (stableEqualsIgnoringTimestamps(existing as unknown as Record<string, unknown>, srcCls as unknown as Record<string, unknown>)) {
      // Reuse identical
    } else if (strategy === 'reuse_identical' || strategy === 'import_as_new') {
      const newId = uid('cls');
      const cloned: StyleClassDefinition = {
        ...structuredClone(srcCls),
        id: newId,
        name: `${srcCls.name}-imported`,
        updatedAt: Date.now(),
      };
      classRemap.set(cid, newId);
      targetClasses.push(cloned);
      targetClassMap.set(newId, cloned);
      addedClasses.push(cloned);
    } else {
      return {
        ok: false,
        reason: `Style class conflict on "${srcCls.name}" (${cid}).`,
        blocks: [],
        nextProject: targetProject,
        addedDefinitions: [],
        addedClasses: [],
        addedTokens: [],
        remappedDefinitionIds: {},
        remappedClassIds: {},
        remappedTokenIds: {},
        unresolvedDefinitionIds: [],
      };
    }
  }

  // First determine ID mapping for all required component definitions
  const defsToImport: Array<{ src: ComponentDefinition; targetId: string }> = [];
  for (const defId of deps.definitionIds) {
    const srcDef = sourceDefMap.get(defId);
    if (!srcDef) continue;
    const existing = targetDefMap.get(defId);
    if (!existing) {
      defsToImport.push({ src: srcDef, targetId: defId });
    } else if (
      strategy !== 'import_as_new' &&
      stableEqualsIgnoringTimestamps(existing as unknown as Record<string, unknown>, srcDef as unknown as Record<string, unknown>)
    ) {
      // Reuse identical existing definition
    } else if (strategy === 'reject_on_conflict') {
      return {
        ok: false,
        reason: `Component definition conflict on "${srcDef.name}" (${defId}).`,
        blocks: [],
        nextProject: targetProject,
        addedDefinitions: [],
        addedClasses: [],
        addedTokens: [],
        remappedDefinitionIds: {},
        remappedClassIds: {},
        remappedTokenIds: {},
        unresolvedDefinitionIds: [],
      };
    } else {
      const newId = uid('comp');
      defRemap.set(defId, newId);
      defsToImport.push({ src: srcDef, targetId: newId });
    }
  }

  const addedDefinitions: ComponentDefinition[] = [];
  for (const { src, targetId } of defsToImport) {
    const clonedDef: ComponentDefinition = {
      ...structuredClone(src),
      id: targetId,
      rootTree: remapBlockTreeDependencies(src.rootTree || [], defRemap, classRemap, tokenRemap),
      updatedAt: Date.now(),
    };
    targetDefs.push(clonedDef);
    targetDefMap.set(clonedDef.id, clonedDef);
    addedDefinitions.push(clonedDef);
  }

  if (hasAnyCycleInDefinitions(targetDefs)) {
    return {
      ok: false,
      reason: 'Imported component definitions would introduce a circular dependency.',
      blocks: [],
      nextProject: targetProject,
      addedDefinitions: [],
      addedClasses: [],
      addedTokens: [],
      remappedDefinitionIds: {},
      remappedClassIds: {},
      remappedTokenIds: {},
      unresolvedDefinitionIds: [],
    };
  }

  const usedBlockIds = new Set(opts?.existingBlockIds || []);
  const remappedBlocks = remapBlockTreeDependencies(sourceBlocks, defRemap, classRemap, tokenRemap).map((b) =>
    opts?.regenerateBlockIds === false ? b : cloneWithNewIds(b, 0, usedBlockIds)
  );

  const nextProject: SiteProject = {
    ...targetProject,
    componentDefinitions: targetDefs,
    styleClasses: targetClasses,
    designTokens: targetTokens,
  };

  return {
    ok: true,
    blocks: remappedBlocks,
    nextProject,
    addedDefinitions,
    addedClasses,
    addedTokens,
    remappedDefinitionIds: Object.fromEntries(defRemap),
    remappedClassIds: Object.fromEntries(classRemap),
    remappedTokenIds: Object.fromEntries(tokenRemap),
    unresolvedDefinitionIds: [],
  };
}
