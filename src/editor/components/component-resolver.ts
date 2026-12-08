import type {
  ComponentDefinition,
  ComponentNodeOverride,
  ComponentVariantDef,
  EditorComponent,
  GlobalComponentAssignment,
  SitePage,
  SiteProject,
} from '@/lib/editor-types';
import { uid } from '@/lib/editor-data';
import {
  isSafePropertyBinding,
  MAX_COMPONENT_DEPTH,
  MAX_RESOLVED_NODES,
} from './component-security';

export interface RuntimeNodeMapping {
  runtimeId: string;
  instanceId: string;
  definitionId: string;
  defNodeId: string;
  isSlotContent: boolean;
  slotId?: string;
}

export interface ComponentResolutionResult {
  ok: boolean;
  missingDefinition?: boolean;
  cycleDetected?: boolean;
  depthExceeded?: boolean;
  nodeLimitExceeded?: boolean;
  definitionId: string;
  definition?: ComponentDefinition;
  activeVariant?: ComponentVariantDef;
  blocks: EditorComponent[];
  nodeMappings: Map<string, RuntimeNodeMapping>;
}

export interface OverrideReconciliationReport {
  valid: boolean;
  orphanedNodeIds: string[];
  orphanedPropertyIds: string[];
  orphanedSlotIds: string[];
  invalidVariantId?: string;
}

export function makeRuntimeNodeId(instanceId: string, defNodeId: string): string {
  return `${instanceId}__${defNodeId}`;
}

function collectDefinitionNodeIds(blocks: EditorComponent[], out = new Set<string>()): Set<string> {
  for (const b of blocks) {
    out.add(b.id);
    if (b.children?.length) collectDefinitionNodeIds(b.children, out);
  }
  return out;
}

function applySafePropertyBinding(
  node: EditorComponent,
  targetField: string,
  value: unknown
): EditorComponent {
  if (!isSafePropertyBinding(targetField)) return node;
  if (targetField === 'visible') {
    const isVisible = Boolean(value);
    return {
      ...node,
      hiddenOnDesktop: !isVisible,
      responsiveVisibility: {
        ...(node.responsiveVisibility || {}),
        desktop: isVisible ? 'visible' : 'hidden',
      },
    };
  }
  const [root, key] = targetField.split('.');
  if (root === 'props') {
    return {
      ...node,
      props: { ...node.props, [key]: value },
    };
  }
  if (root === 'styles') {
    return {
      ...node,
      styles: { ...node.styles, [key]: value as string | number },
    };
  }
  return node;
}

function applyNodeOverride(node: EditorComponent, override: ComponentNodeOverride | undefined): EditorComponent {
  if (!override) return node;
  let next: EditorComponent = { ...node };
  if (override.props) {
    next.props = { ...next.props, ...override.props };
  }
  if (override.styles) {
    next.styles = { ...next.styles, ...override.styles };
  }
  if (override.responsive) {
    const mergedResp: Record<string, EditorComponent['styles'] | undefined> = { ...(next.responsive || {}) };
    for (const [bpId, bpStyles] of Object.entries(override.responsive)) {
      if (!bpStyles) continue;
      mergedResp[bpId] = { ...(mergedResp[bpId] || {}), ...bpStyles };
    }
    next.responsive = mergedResp;
  }
  if (override.stateStyles) {
    next.stateStyles = { ...(next.stateStyles || {}), ...override.stateStyles };
  }
  if (override.classNames) {
    next.classNames = [...override.classNames];
  }
  if (override.responsiveVisibility) {
    next.responsiveVisibility = { ...(next.responsiveVisibility || {}), ...override.responsiveVisibility };
  }
  if (override.hidden === true) {
    next.hiddenOnDesktop = true;
    next.responsiveVisibility = { ...(next.responsiveVisibility || {}), desktop: 'hidden' };
  } else if (override.hidden === false) {
    next.hiddenOnDesktop = false;
    next.responsiveVisibility = { ...(next.responsiveVisibility || {}), desktop: 'visible' };
  }
  return next;
}

export function reconcileInstanceOverrides(
  project: SiteProject,
  instanceBlock: EditorComponent
): OverrideReconciliationReport {
  const ref = instanceBlock.componentInstance;
  if (!ref) {
    return { valid: false, orphanedNodeIds: [], orphanedPropertyIds: [], orphanedSlotIds: [] };
  }
  const def = (project.componentDefinitions || []).find((d) => d.id === ref.definitionId);
  if (!def) {
    return { valid: false, orphanedNodeIds: [], orphanedPropertyIds: [], orphanedSlotIds: [] };
  }

  const defNodeIds = collectDefinitionNodeIds(def.rootTree || []);
  const propIds = new Set((def.properties || []).map((p) => p.id));
  const slotIds = new Set((def.slots || []).map((s) => s.id));
  const variantIds = new Set((def.variants || []).map((v) => v.id));

  const orphanedNodeIds = Object.keys(ref.nodeOverrides || {}).filter((nid) => !defNodeIds.has(nid));
  const orphanedPropertyIds = Object.keys(ref.propertyValues || {}).filter((pid) => !propIds.has(pid));
  const orphanedSlotIds = Object.keys(ref.slotContent || {}).filter((sid) => !slotIds.has(sid));
  const invalidVariantId =
    ref.selectedVariantId && !variantIds.has(ref.selectedVariantId) ? ref.selectedVariantId : undefined;

  return {
    valid:
      orphanedNodeIds.length === 0 &&
      orphanedPropertyIds.length === 0 &&
      orphanedSlotIds.length === 0 &&
      !invalidVariantId,
    orphanedNodeIds,
    orphanedPropertyIds,
    orphanedSlotIds,
    invalidVariantId,
  };
}

export function resolveComponentInstance(
  project: SiteProject,
  instanceBlock: EditorComponent,
  opts: {
    depth?: number;
    visitedDefIds?: Set<string>;
    nodeCounter?: { count: number };
    preserveInstanceIds?: boolean;
  } = {}
): ComponentResolutionResult {
  const ref = instanceBlock.componentInstance;
  const defId = ref?.definitionId || '';
  const depth = opts.depth ?? 0;
  const visitedDefIds = opts.visitedDefIds ?? new Set<string>();
  const nodeCounter = opts.nodeCounter ?? { count: 0 };
  const nodeMappings = new Map<string, RuntimeNodeMapping>();

  if (!ref || !defId) {
    return { ok: false, missingDefinition: true, definitionId: defId, blocks: [], nodeMappings };
  }
  if (depth >= MAX_COMPONENT_DEPTH) {
    return { ok: false, depthExceeded: true, definitionId: defId, blocks: [], nodeMappings };
  }
  if (visitedDefIds.has(defId)) {
    return { ok: false, cycleDetected: true, definitionId: defId, blocks: [], nodeMappings };
  }

  const def = (project.componentDefinitions || []).find((d) => d.id === defId);
  if (!def) {
    return { ok: false, missingDefinition: true, definitionId: defId, blocks: [], nodeMappings };
  }

  const nextVisited = new Set(visitedDefIds);
  nextVisited.add(defId);

  const activeVariant =
    (ref.selectedVariantId
      ? def.variants?.find((v) => v.id === ref.selectedVariantId)
      : undefined) ??
    (def.defaultVariantId ? def.variants?.find((v) => v.id === def.defaultVariantId) : undefined);

  // Build effective exposed property values: instance > variant > default
  const effectivePropsByNode = new Map<string, Array<{ targetField: string; value: unknown }>>();
  for (const propDef of def.properties || []) {
    const val =
      ref.propertyValues && propDef.id in ref.propertyValues
        ? ref.propertyValues[propDef.id]
        : activeVariant?.propertyValues && propDef.id in activeVariant.propertyValues
          ? activeVariant.propertyValues[propDef.id]
          : propDef.defaultValue;
    const list = effectivePropsByNode.get(propDef.targetNodeId) || [];
    list.push({ targetField: propDef.targetField, value: val });
    effectivePropsByNode.set(propDef.targetNodeId, list);
  }

  let nodeLimitExceeded = false;
  let nestedCycleDetected = false;
  let nestedDepthExceeded = false;

  const transformNode = (defNode: EditorComponent, isRootLevel: boolean): EditorComponent => {
    nodeCounter.count += 1;
    if (nodeCounter.count > MAX_RESOLVED_NODES) {
      nodeLimitExceeded = true;
      return defNode;
    }

    const defNodeId = defNode.id;
    const runtimeId = makeRuntimeNodeId(instanceBlock.id, defNodeId);

    // 1. Base node
    let next: EditorComponent = structuredClone(defNode);
    next.id = runtimeId;

    // 2. Variant node overrides
    if (activeVariant?.nodeOverrides?.[defNodeId]) {
      next = applyNodeOverride(next, activeVariant.nodeOverrides[defNodeId]);
    }

    // 3. Exposed property bindings
    const bindings = effectivePropsByNode.get(defNodeId);
    if (bindings) {
      for (const b of bindings) {
        next = applySafePropertyBinding(next, b.targetField, b.value);
      }
    }

    // 4. Instance node overrides
    if (ref.nodeOverrides?.[defNodeId]) {
      next = applyNodeOverride(next, ref.nodeOverrides[defNodeId]);
    }

    // 5. Instance root-level style/class overrides from the instance block itself
    if (isRootLevel && def.rootTree.length === 1) {
      if (instanceBlock.styles && Object.keys(instanceBlock.styles).length > 0) {
        next.styles = { ...next.styles, ...instanceBlock.styles };
      }
      if (instanceBlock.responsive) {
        const mergedResp = { ...(next.responsive || {}) };
        for (const [bpId, bpStyle] of Object.entries(instanceBlock.responsive)) {
          if (bpStyle) mergedResp[bpId] = { ...(mergedResp[bpId] || {}), ...bpStyle };
        }
        next.responsive = mergedResp;
      }
      if (instanceBlock.classNames?.length) {
        next.classNames = Array.from(new Set([...(next.classNames || []), ...instanceBlock.classNames]));
      }
    }

    nodeMappings.set(runtimeId, {
      runtimeId,
      instanceId: instanceBlock.id,
      definitionId: defId,
      defNodeId,
      isSlotContent: false,
    });

    // Slot handling
    if (defNode.type === 'Slot') {
      const slotId = String(next.props?.slotId || defNode.props?.slotId || 'slot-main');
      const instanceSlotBlocks = ref.slotContent?.[slotId];
      if (Array.isArray(instanceSlotBlocks)) {
        // Use instance-provided slot blocks, preserving persistent IDs for editing
        next.children = instanceSlotBlocks.map((slotChild) => {
          nodeMappings.set(slotChild.id, {
            runtimeId: slotChild.id,
            instanceId: instanceBlock.id,
            definitionId: defId,
            defNodeId,
            isSlotContent: true,
            slotId,
          });
          if (slotChild.type === 'ComponentInstance') {
            const nested = resolveComponentInstance(project, slotChild, {
              depth: depth + 1,
              visitedDefIds: nextVisited,
              nodeCounter,
            });
            if (nested.cycleDetected) nestedCycleDetected = true;
            if (nested.depthExceeded) nestedDepthExceeded = true;
            if (nested.nodeLimitExceeded) nodeLimitExceeded = true;
            for (const [k, v] of nested.nodeMappings) nodeMappings.set(k, v);
          }
          return slotChild;
        });
      } else if (defNode.children?.length) {
        next.children = defNode.children.map((c) => transformNode(c, false));
      } else {
        next.children = [];
      }
      return next;
    }

    // Nested ComponentInstance inside definition
    if (next.type === 'ComponentInstance' && next.componentInstance) {
      const nested = resolveComponentInstance(project, next, {
        depth: depth + 1,
        visitedDefIds: nextVisited,
        nodeCounter,
      });
      if (nested.cycleDetected) nestedCycleDetected = true;
      if (nested.depthExceeded) nestedDepthExceeded = true;
      if (nested.nodeLimitExceeded) nodeLimitExceeded = true;
      for (const [k, v] of nested.nodeMappings) nodeMappings.set(k, v);
      next.children = nested.blocks;
      return next;
    }

    if (defNode.children?.length) {
      next.children = defNode.children.map((c) => transformNode(c, false));
    }
    return next;
  };

  const resolvedBlocks = (def.rootTree || []).map((rootNode) => transformNode(rootNode, true));

  return {
    ok: !nodeLimitExceeded && !nestedCycleDetected && !nestedDepthExceeded,
    cycleDetected: nestedCycleDetected || undefined,
    depthExceeded: nestedDepthExceeded || undefined,
    nodeLimitExceeded,
    definitionId: defId,
    definition: def,
    activeVariant,
    blocks: resolvedBlocks,
    nodeMappings,
  };
}

/**
 * Expands ComponentInstance blocks recursively into concrete renderable blocks
 * (for stylesheet generation, static HTML export, and Next.js export).
 */
export function expandBlockTreeForExport(
  project: SiteProject,
  blocks: EditorComponent[],
  depth = 0,
  visited = new Set<string>()
): EditorComponent[] {
  if (depth >= MAX_COMPONENT_DEPTH + 20) return [];
  const out: EditorComponent[] = [];
  for (const block of blocks) {
    if (block.type === 'ComponentInstance' && block.componentInstance) {
      const res = resolveComponentInstance(project, block, { depth, visitedDefIds: visited });
      if (res.blocks.length > 0) {
        for (const rb of res.blocks) {
          out.push(
            rb.children?.length
              ? { ...rb, children: expandBlockTreeForExport(project, rb.children, depth + 1, visited) }
              : rb
          );
        }
      }
      continue;
    }
    if (block.children?.length) {
      out.push({
        ...block,
        children: expandBlockTreeForExport(project, block.children, depth + 1, visited),
      });
    } else {
      out.push(block);
    }
  }
  return out;
}

export function getActiveGlobalAssignmentsForPage(
  project: SiteProject,
  pageId: string
): {
  announcements: GlobalComponentAssignment[];
  headers: GlobalComponentAssignment[];
  sections: GlobalComponentAssignment[];
  footers: GlobalComponentAssignment[];
} {
  const assignments = (project.globals?.globalAssignments || [])
    .filter((a) => a.enabled && !(a.excludedPageIds || []).includes(pageId))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  return {
    announcements: assignments.filter((a) => a.role === 'announcement'),
    headers: assignments.filter((a) => a.role === 'header'),
    sections: assignments.filter((a) => a.role === 'section'),
    footers: assignments.filter((a) => a.role === 'footer'),
  };
}

export function makeGlobalVirtualInstance(
  assignment: GlobalComponentAssignment,
  pageId: string
): EditorComponent {
  return {
    id: `global-${assignment.role}-${assignment.id}-${pageId}`,
    type: 'ComponentInstance',
    props: { label: `Global ${assignment.role}` },
    styles: {},
    componentInstance: {
      definitionId: assignment.componentId,
    },
  };
}

/**
 * Returns effective ordered blocks for a page including active global component assignments
 * without duplicating global blocks into persistent page trees.
 */
export function getEffectivePageBlocks(
  project: SiteProject,
  page: SitePage,
  variant: 'A' | 'B' = 'A'
): EditorComponent[] {
  const baseBlocks = variant === 'B' && page.abTest?.enabled ? page.abTest.blocksB : page.blocks;
  const globals = getActiveGlobalAssignmentsForPage(project, page.id);

  const hasDef = (defId: string) =>
    (project.componentDefinitions || []).some((d) => d.id === defId);

  const pre = [...globals.announcements, ...globals.headers]
    .filter((a) => hasDef(a.componentId))
    .map((a) => makeGlobalVirtualInstance(a, page.id));

  const post = [...globals.sections, ...globals.footers]
    .filter((a) => hasDef(a.componentId))
    .map((a) => makeGlobalVirtualInstance(a, page.id));

  return [...pre, ...baseBlocks, ...post];
}

function assignFreshIdsRecursive(
  blocks: EditorComponent[],
  usedIds: Set<string>,
  depth = 0
): EditorComponent[] {
  if (depth > 50) return [];
  return blocks.map((b) => {
    let nextId = uid(b.type.toLowerCase());
    while (usedIds.has(nextId)) {
      nextId = uid(b.type.toLowerCase());
    }
    usedIds.add(nextId);
    const cloned = structuredClone(b);
    cloned.id = nextId;
    delete cloned.componentInstance;
    if (cloned.children?.length) {
      cloned.children = assignFreshIdsRecursive(cloned.children, usedIds, depth + 1);
    }
    return cloned;
  });
}

/**
 * Detaches a ComponentInstance into independent ordinary blocks with unique IDs,
 * preserving active variant, exposed property values, overrides, responsive styles, and slot content.
 */
export function detachComponentInstanceToBlocks(
  project: SiteProject,
  instanceBlock: EditorComponent,
  existingIds: Set<string>
): EditorComponent[] {
  const res = resolveComponentInstance(project, instanceBlock);
  if (res.blocks.length === 0) return [];
  const expanded = expandBlockTreeForExport(project, res.blocks);
  const used = new Set(existingIds);
  return assignFreshIdsRecursive(expanded, used);
}
