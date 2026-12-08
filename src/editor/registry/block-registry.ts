import type { z } from 'zod';
import type { BlockType, ComponentStyle, EditorComponent } from '@/lib/editor-types';
import {
  BLOCK_CATEGORY_META,
  type AnyBlockDefinition,
  type BlockCapabilities,
  type BlockCategory,
  type BlockDefinition,
  type InspectorFieldDef,
} from './types';

function cloneValue<T>(value: T): T {
  return structuredClone(value);
}

/**
 * Centralized, typed, cycle-free block registry for CanvasCraft.
 * Separates serializable block schemas/defaults/capabilities from React UI.
 */
export class BlockRegistry {
  private readonly definitions = new Map<BlockType, AnyBlockDefinition>();
  private readonly order: BlockType[] = [];

  register(definition: AnyBlockDefinition): void {
    if (!definition || !definition.type || !definition.displayName || !definition.propsSchema) {
      throw new Error(`Invalid block definition: missing required metadata for "${String(definition?.type)}".`);
    }
    if (this.definitions.has(definition.type)) {
      throw new Error(`Duplicate block type registration attempted for "${definition.type}".`);
    }
    this.definitions.set(definition.type, definition);
    this.order.push(definition.type);
  }

  has(type: string): type is BlockType {
    return this.definitions.has(type as BlockType);
  }

  get<T extends BlockType>(type: T): BlockDefinition<T> | undefined {
    return this.definitions.get(type) as BlockDefinition<T> | undefined;
  }

  require<T extends BlockType>(type: T): BlockDefinition<T> {
    const def = this.get(type);
    if (!def) {
      throw new Error(`Unregistered block type: "${String(type)}".`);
    }
    return def;
  }

  list(): AnyBlockDefinition[] {
    return this.order.map((t) => this.definitions.get(t)!);
  }

  listTypes(): BlockType[] {
    return [...this.order];
  }

  listByCategory(category: BlockCategory): AnyBlockDefinition[] {
    return this.list().filter((def) => def.category === category);
  }

  listVisibleInLibrary(): AnyBlockDefinition[] {
    return this.list().filter((def) => !def.hideFromLibrary);
  }

  listCategories(): Array<{ id: BlockCategory; label: string; description: string; count: number }> {
    const counts = new Map<BlockCategory, number>();
    for (const def of this.listVisibleInLibrary()) {
      counts.set(def.category, (counts.get(def.category) ?? 0) + 1);
    }
    return (Object.keys(BLOCK_CATEGORY_META) as BlockCategory[])
      .map((id) => ({
        id,
        label: BLOCK_CATEGORY_META[id].label,
        description: BLOCK_CATEGORY_META[id].description,
        count: counts.get(id) ?? 0,
        order: BLOCK_CATEGORY_META[id].order,
      }))
      .filter((c) => c.count > 0)
      .sort((a, b) => a.order - b.order)
      .map(({ order: _order, ...rest }) => rest);
  }

  search(query: string, category?: BlockCategory): AnyBlockDefinition[] {
    const q = query.trim().toLowerCase();
    const base = category
      ? this.listVisibleInLibrary().filter((d) => d.category === category)
      : this.listVisibleInLibrary();
    if (!q) return base;
    return base
      .map((def) => {
        const name = def.displayName.toLowerCase();
        const type = def.type.toLowerCase();
        const desc = def.description.toLowerCase();
        const cat = def.category.toLowerCase();
        const sub = (def.subcategory || '').toLowerCase();
        const kws = (def.keywords || []).join(' ').toLowerCase();
        let score = 0;
        if (name === q || type === q) score = 100;
        else if (name.startsWith(q) || type.startsWith(q)) score = 70;
        else if (name.includes(q) || type.includes(q)) score = 50;
        else if (kws.includes(q)) score = 35;
        else if (sub.includes(q) || cat.includes(q)) score = 25;
        else if (desc.includes(q)) score = 15;
        return { def, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.def.displayName.localeCompare(b.def.displayName))
      .map((item) => item.def);
  }

  isContainer(type: string): boolean {
    const def = this.definitions.get(type as BlockType);
    return Boolean(def?.capabilities.isContainer);
  }

  canContainChild(parentType: string, childType: string): boolean {
    const def = this.definitions.get(parentType as BlockType);
    if (!def?.capabilities.isContainer) return false;
    const allowed = def.capabilities.allowedChildTypes;
    if (!allowed || allowed === '*') return true;
    return allowed.includes(childType as BlockType);
  }

  getDefaultProps<T extends BlockType>(type: T): AnyBlockDefinition['defaultProps'] {
    const def = this.require(type);
    return cloneValue(def.defaultProps);
  }

  getDefaultStyles(type: BlockType): ComponentStyle {
    const def = this.require(type);
    return { ...cloneValue(def.defaultStyles) };
  }

  getPropsSchema(type: BlockType): z.ZodType<Record<string, unknown>> {
    return this.require(type).propsSchema;
  }

  getInspectorFields(type: BlockType): InspectorFieldDef[] {
    return this.require(type).inspector;
  }

  getCapabilities(type: BlockType): BlockCapabilities {
    return this.require(type).capabilities;
  }

  createBlock<T extends BlockType>(type: T, id: string, overrideProps?: Record<string, unknown>): EditorComponent<T> {
    const def = this.require(type);
    const props = {
      ...cloneValue(def.defaultProps),
      ...(overrideProps ? cloneValue(overrideProps) : {}),
    } as EditorComponent<T>['props'];
    return {
      id,
      type,
      props,
      styles: { ...cloneValue(def.defaultStyles) },
      animation: { type: 'none', durationMs: 450, delayMs: 0, hover: 'none' },
      children: def.capabilities.isContainer ? [] : undefined,
    };
  }
}

export function createDefaultBlockRegistry(definitions: AnyBlockDefinition[]): BlockRegistry {
  const registry = new BlockRegistry();
  for (const def of definitions) {
    registry.register(def);
  }
  return registry;
}
