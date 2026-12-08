"use client";

import {
  ModularBlockRenderer,
  type ModularBlockRendererProps,
} from '@/editor/rendering/renderer-registry';

export type BlockRendererProps = ModularBlockRendererProps;

/**
 * Compatibility facade forwarding to the canonical modular rendering engine.
 */
export default function BlockRenderer(props: BlockRendererProps) {
  return <ModularBlockRenderer {...props} />;
}
