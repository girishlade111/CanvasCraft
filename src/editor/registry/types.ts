import type { z } from 'zod';
import type { BlockPropsMap, BlockType, ComponentStyle, RenderMode } from '@/lib/editor-types';

export type BlockCategory = 'Structure' | 'Content' | 'Conversion' | 'Business';

export type ExportSupportLevel = 'supported' | 'partial' | 'unsupported';

export interface BlockExportCapabilities {
  staticHtml: ExportSupportLevel;
  nextJs: ExportSupportLevel;
  json: 'supported';
  notes?: string;
}

export interface BlockCapabilities {
  isContainer: boolean;
  allowedChildTypes?: BlockType[] | '*';
  inlineEditableProps?: string[];
  responsive: boolean;
  animation: boolean;
  renderingModes: RenderMode[];
  export: BlockExportCapabilities;
}

export type InspectorFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'select'
  | 'segmented'
  | 'toggle'
  | 'checkbox'
  | 'color'
  | 'url'
  | 'image'
  | 'media'
  | 'range'
  | 'repeater'
  | 'object'
  | 'custom';

export interface InspectorFieldOption {
  value: string;
  label: string;
}

export interface InspectorSubFieldDef {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'select' | 'segmented' | 'toggle' | 'checkbox' | 'color' | 'url' | 'image';
  options?: InspectorFieldOption[];
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
}

export interface InspectorFieldDef {
  key: string;
  label: string;
  description?: string;
  type: InspectorFieldType;
  group?: 'content' | 'layout' | 'behavior' | 'custom';
  defaultValue?: unknown;
  options?: InspectorFieldOption[];
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  /** Render this field only when another prop key matches a value. */
  visibleWhen?: { key: string; equals: unknown };
  /** Sub-field descriptors when type === 'repeater' or 'object'. */
  itemFields?: InspectorSubFieldDef[];
  itemLabel?: string;
  addButtonLabel?: string;
  newItemTemplate?: Record<string, unknown>;
  /** Custom inspector renderer ID for complex controls (e.g. 'form-fields', 'rich-text-toolbar'). */
  customEditorId?: string;
  commitMode?: 'change' | 'blur';
}

export interface BlockDefinition<T extends BlockType = BlockType> {
  type: T;
  version: number;
  displayName: string;
  tile: string;
  description: string;
  category: BlockCategory;
  defaultProps: BlockPropsMap[T];
  defaultStyles: ComponentStyle;
  propsSchema: z.ZodType<Record<string, unknown>>;
  inspector: InspectorFieldDef[];
  capabilities: BlockCapabilities;
}

export type AnyBlockDefinition = {
  [K in BlockType]: BlockDefinition<K>;
}[BlockType];
