import type { z } from 'zod';
import type { BlockPropsMap, BlockType, ComponentStyle, RenderMode } from '@/lib/editor-types';

export type BlockCategory =
  | 'Structure'
  | 'Content'
  | 'Navigation'
  | 'Media'
  | 'Interactive'
  | 'Forms'
  | 'Conversion'
  | 'Social'
  | 'Business'
  | 'Utility'
  | 'Components';

export const BLOCK_CATEGORY_META: Record<
  BlockCategory,
  { label: string; description: string; order: number }
> = {
  Structure: { label: 'Layout & Structure', description: 'Semantic landmarks, containers, grids, and split layouts', order: 1 },
  Content: { label: 'Basic & Typography', description: 'Headings, copy, badges, icons, lists, and code blocks', order: 2 },
  Navigation: { label: 'Navigation', description: 'Menus, breadcrumbs, pagination, and anchor navigation', order: 3 },
  Media: { label: 'Images & Media', description: 'Photos, comparison sliders, lightboxes, galleries, and downloads', order: 4 },
  Interactive: { label: 'Interactive Elements', description: 'Tabs, accordions, dialogs, drawers, switches, and steppers', order: 5 },
  Forms: { label: 'Forms & Inputs', description: 'Validated form containers and accessible field primitives', order: 6 },
  Conversion: { label: 'Marketing & Conversion', description: 'CTAs, feature cards, pricing, testimonials, and timelines', order: 7 },
  Social: { label: 'Social & Community', description: 'Social links, sharing buttons, and author profiles', order: 8 },
  Business: { label: 'Business & Local', description: 'Commerce, booking, hours, locations, and events', order: 9 },
  Utility: { label: 'Utility & System', description: 'Search, embeds, cookie notices, skeletons, and empty states', order: 10 },
  Components: { label: 'Component Primitives', description: 'Slots and linked reusable component instances', order: 11 },
};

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
  subcategory?: string;
  keywords?: string[];
  icon?: string;
  hideFromLibrary?: boolean;
  defaultProps: BlockPropsMap[T];
  defaultStyles: ComponentStyle;
  propsSchema: z.ZodType<Record<string, unknown>>;
  inspector: InspectorFieldDef[];
  capabilities: BlockCapabilities;
}

export type AnyBlockDefinition = {
  [K in BlockType]: BlockDefinition<K>;
}[BlockType];
