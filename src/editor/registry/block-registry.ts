import type { z } from 'zod';
import type { BlockType, ComponentStyle, EditorComponent } from '@/lib/editor-types';
import type {
  AnyBlockDefinition,
  BlockCapabilities,
  BlockCategory,
  BlockDefinition,
  InspectorFieldDef,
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

  isContainer(type: string): boolean {
    const def = this.definitions.get(type as BlockType);
    return Boolean(def?.capabilities.isContainer);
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
