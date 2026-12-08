import type {
  BlockType,
  ComponentDefinition,
  ComponentNodeOverride,
  ComponentPropertyDef,
  ComponentSlotDef,
  ComponentVariantDef,
  EditorComponent,
} from '@/lib/editor-types';
import { uid } from '@/lib/editor-data';
import { cloneWithNewIds, collectBlockIds, updateBlock as updateBlockDirect, removeBlock as removeBlockDirect } from '@/lib/block-tree';

export function extractSlotsFromTree(blocks: EditorComponent[], depth = 0): ComponentSlotDef[] {
  if (depth > 40) return [];
  const slots: ComponentSlotDef[] = [];
  const seen = new Set<string>();
  const walk = (list: EditorComponent[], d: number) => {
    if (d > 40) return;
    for (const b of list) {
      if (b.type === 'Slot') {
        const slotId = String(b.props?.slotId || b.id).trim() || b.id;
        if (!seen.has(slotId)) {
          seen.add(slotId);
          slots.push({
            id: slotId,
            name: String(b.props?.name || 'Slot Content'),
            description: typeof b.props?.description === 'string' ? b.props.description : undefined,
            allowedChildTypes: Array.isArray(b.props?.allowedChildTypes) && b.props.allowedChildTypes.length > 0
              ? (b.props.allowedChildTypes as BlockType[])
              : undefined,
          });
        }
      }
      if (b.children?.length) walk(b.children, d + 1);
    }
  };
  walk(blocks, depth);
  return slots;
}

export function findBlockIncludingSlots(
  blocks: EditorComponent[],
  id: string | null | undefined,
  depth = 0
): EditorComponent | null {
  if (!id || depth > 60) return null;
  for (const b of blocks) {
    if (b.id === id) return b;
    if (b.componentInstance?.slotContent) {
      for (const slotBlocks of Object.values(b.componentInstance.slotContent)) {
        if (!Array.isArray(slotBlocks)) continue;
        const found = findBlockIncludingSlots(slotBlocks, id, depth + 1);
        if (found) return found;
      }
    }
    if (b.children?.length) {
      const found = findBlockIncludingSlots(b.children, id, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

export function isBlockOrAncestorLockedIncludingSlots(
  blocks: EditorComponent[],
  targetId: string,
  ancestorLocked = false,
  depth = 0
): boolean {
  if (depth > 60) return false;
  for (const b of blocks) {
    const selfLocked = Boolean(b.locked || b.lockedBy);
    const effective = ancestorLocked || selfLocked;
    if (b.id === targetId) return effective;
    if (b.componentInstance?.slotContent) {
      for (const slotBlocks of Object.values(b.componentInstance.slotContent)) {
        if (!Array.isArray(slotBlocks)) continue;
        if (findBlockIncludingSlots(slotBlocks, targetId)) {
          return isBlockOrAncestorLockedIncludingSlots(slotBlocks, targetId, effective, depth + 1);
        }
      }
    }
    if (b.children?.length && findBlockIncludingSlots(b.children, targetId)) {
      return isBlockOrAncestorLockedIncludingSlots(b.children, targetId, effective, depth + 1);
    }
  }
  return false;
}

export function updateBlockIncludingSlots(
  blocks: EditorComponent[],
  id: string,
  patch: Partial<EditorComponent>,
  depth = 0
): EditorComponent[] {
  if (depth > 60) return blocks;
  return blocks.map((b) => {
    if (b.id === id) {
      return updateBlockDirect([b], id, patch)[0];
    }
    let nextSlotContent = b.componentInstance?.slotContent;
    let slotChanged = false;
    if (nextSlotContent) {
      const mappedSlots: Record<string, EditorComponent[]> = {};
      for (const [slotId, slotBlocks] of Object.entries(nextSlotContent)) {
        if (Array.isArray(slotBlocks) && findBlockIncludingSlots(slotBlocks, id)) {
          mappedSlots[slotId] = updateBlockIncludingSlots(slotBlocks, id, patch, depth + 1);
          slotChanged = true;
        } else {
          mappedSlots[slotId] = slotBlocks;
        }
      }
      if (slotChanged) nextSlotContent = mappedSlots;
    }

    const nextChildren =
      b.children?.length && findBlockIncludingSlots(b.children, id)
        ? updateBlockIncludingSlots(b.children, id, patch, depth + 1)
        : b.children;

    if (slotChanged || nextChildren !== b.children) {
      return {
        ...b,
        ...(slotChanged && b.componentInstance
          ? { componentInstance: { ...b.componentInstance, slotContent: nextSlotContent } }
          : {}),
        children: nextChildren,
      };
    }
    return b;
  });
}

export function removeBlockIncludingSlots(
  blocks: EditorComponent[],
  id: string,
  depth = 0
): EditorComponent[] {
  if (depth > 60) return blocks;
  const filtered = removeBlockDirect(blocks, id);
  return filtered.map((b) => {
    if (!b.componentInstance?.slotContent) return b;
    let slotChanged = false;
    const mappedSlots: Record<string, EditorComponent[]> = {};
    for (const [slotId, slotBlocks] of Object.entries(b.componentInstance.slotContent)) {
      if (Array.isArray(slotBlocks) && findBlockIncludingSlots(slotBlocks, id)) {
        mappedSlots[slotId] = removeBlockIncludingSlots(slotBlocks, id, depth + 1);
        slotChanged = true;
      } else {
        mappedSlots[slotId] = slotBlocks;
      }
    }
    return slotChanged
      ? { ...b, componentInstance: { ...b.componentInstance, slotContent: mappedSlots } }
      : b;
  });
}

function cloneTreeWithIdMap(
  blocks: EditorComponent[],
  idMap: Map<string, string>,
  used: Set<string>,
  depth = 0
): EditorComponent[] {
  if (depth > 50) return [];
  return blocks.map((b) => {
    let nextId = uid('dn');
    while (used.has(nextId)) nextId = uid('dn');
    used.add(nextId);
    idMap.set(b.id, nextId);
    const cloned = structuredClone(b);
    cloned.id = nextId;
    delete cloned.locked;
    delete cloned.lockedBy;
    if (cloned.children?.length) {
      cloned.children = cloneTreeWithIdMap(cloned.children, idMap, used, depth + 1);
    }
    return cloned;
  });
}

export function createComponentDefinitionFromBlocks(
  name: string,
  category: string,
  sourceBlocks: EditorComponent[]
): ComponentDefinition {
  const idMap = new Map<string, string>();
  const used = new Set<string>(collectBlockIds(sourceBlocks));
  const rootTree = cloneTreeWithIdMap(sourceBlocks, idMap, used);
  const now = Date.now();
  const slots = extractSlotsFromTree(rootTree);
  return {
    id: uid('comp'),
    name: name.trim().slice(0, 80) || 'Component',
    category: category.trim().slice(0, 60) || 'Custom',
    rootTree,
    properties: [],
    variants: [],
    slots,
    createdAt: now,
    updatedAt: now,
  };
}

export function duplicateComponentDefinitionPure(def: ComponentDefinition): ComponentDefinition {
  const idMap = new Map<string, string>();
  const used = new Set<string>();
  const rootTree = cloneTreeWithIdMap(def.rootTree || [], idMap, used);

  const propIdMap = new Map<string, string>();
  const properties: ComponentPropertyDef[] = (def.properties || []).map((p) => {
    const nextPropId = uid('prop');
    propIdMap.set(p.id, nextPropId);
    return {
      ...structuredClone(p),
      id: nextPropId,
      targetNodeId: idMap.get(p.targetNodeId) ?? p.targetNodeId,
    };
  });

  const variantIdMap = new Map<string, string>();
  const variants: ComponentVariantDef[] = (def.variants || []).map((v) => {
    const nextVarId = uid('var');
    variantIdMap.set(v.id, nextVarId);
    const nextPropVals: Record<string, string | number | boolean> = {};
    for (const [k, val] of Object.entries(v.propertyValues || {})) {
      nextPropVals[propIdMap.get(k) ?? k] = val;
    }
    const nextNodeOverrides: Record<string, ComponentNodeOverride> = {};
    for (const [nid, ov] of Object.entries(v.nodeOverrides || {})) {
      nextNodeOverrides[idMap.get(nid) ?? nid] = structuredClone(ov);
    }
    return {
      ...structuredClone(v),
      id: nextVarId,
      propertyValues: Object.keys(nextPropVals).length ? nextPropVals : undefined,
      nodeOverrides: Object.keys(nextNodeOverrides).length ? nextNodeOverrides : undefined,
    };
  });

  const now = Date.now();
  return {
    ...structuredClone(def),
    id: uid('comp'),
    name: `${def.name} Copy`,
    rootTree,
    properties,
    variants,
    defaultVariantId: def.defaultVariantId ? variantIdMap.get(def.defaultVariantId) : undefined,
    slots: extractSlotsFromTree(rootTree),
    createdAt: now,
    updatedAt: now,
  };
}

export function cloneBlocksForSection(blocks: EditorComponent[]): EditorComponent[] {
  const used = new Set<string>();
  return blocks.map((b) => {
    const c = cloneWithNewIds(b, 0, used);
    delete c.locked;
    delete c.lockedBy;
    return c;
  });
}
