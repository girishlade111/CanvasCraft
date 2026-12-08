import { CORE_BLOCK_DEFINITIONS } from './definitions';
import { BlockRegistry, createDefaultBlockRegistry } from './block-registry';

export const blockRegistry: BlockRegistry = createDefaultBlockRegistry(CORE_BLOCK_DEFINITIONS);

export { BlockRegistry, createDefaultBlockRegistry } from './block-registry';
export { CORE_BLOCK_DEFINITIONS } from './definitions';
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
