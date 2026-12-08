import { CORE_BLOCK_DEFINITIONS } from './definitions';
import { EXTENDED_BLOCK_DEFINITIONS } from './extended-definitions';
import { BlockRegistry, createDefaultBlockRegistry } from './block-registry';

export const ALL_BLOCK_DEFINITIONS = [
  ...CORE_BLOCK_DEFINITIONS,
  ...EXTENDED_BLOCK_DEFINITIONS,
];

export const blockRegistry: BlockRegistry = createDefaultBlockRegistry(ALL_BLOCK_DEFINITIONS);

export { BlockRegistry, createDefaultBlockRegistry } from './block-registry';
export { CORE_BLOCK_DEFINITIONS } from './definitions';
export { EXTENDED_BLOCK_DEFINITIONS } from './extended-definitions';
export { BLOCK_CATEGORY_META } from './types';
export type {
  AnyBlockDefinition,
  BlockCapabilities,
  BlockCategory,
  BlockDefinition,
  BlockExportCapabilities,
  ExportSupportLevel,
  InspectorFieldDef,
  InspectorFieldOption,
  InspectorFieldType,
  InspectorSubFieldDef,
} from './types';
