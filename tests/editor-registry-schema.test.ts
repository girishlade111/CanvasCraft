import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BlockRegistry,
  blockRegistry,
  CORE_BLOCK_DEFINITIONS,
} from '@/editor/registry';
import { validateBlockProps } from '@/editor/schemas/block-prop-schemas';
import {
  analyzeProjectExportCompatibility,
  listBlockExportCapabilities,
} from '@/editor/adapters/export-adapter';
import { starterProject } from '@/lib/editor-data';
import { isContainerBlock } from '@/lib/block-tree';
import { BLOCK_TYPES } from '@/lib/project-schema';

describe('Phase 01 centralized block registry & schemas', () => {
  it('registers all 115 block types consistently across registry, schema list, and modular renderers', () => {
    const types = blockRegistry.listTypes();
    expect(types.length).toBeGreaterThanOrEqual(100);
    expect(types).toHaveLength(115);
    expect(BLOCK_TYPES).toEqual(types);

    const rendererRegistrySrc = fs.readFileSync(
      path.join(process.cwd(), 'src/editor/rendering/renderer-registry.tsx'),
      'utf8'
    );

    for (const type of types) {
      expect(blockRegistry.has(type)).toBe(true);
      expect(rendererRegistrySrc).toContain(`${type}: adaptRenderer(`);

      const def = blockRegistry.require(type);
      const schemaCheck = validateBlockProps(type, def.defaultProps);
      expect(schemaCheck.ok).toBe(true);
    }
  });

  it('rejects duplicate block registrations and missing metadata', () => {
    const custom = new BlockRegistry();
    custom.register(CORE_BLOCK_DEFINITIONS[0]);
    expect(() => custom.register(CORE_BLOCK_DEFINITIONS[0])).toThrow(/Duplicate block type/);
    // @ts-expect-error testing invalid registration guard
    expect(() => custom.register({ type: '' })).toThrow(/Invalid block definition/);
  });

  it('returns independently cloned default props and styles for every block instance', () => {
    const first = blockRegistry.createBlock('Hero', 'hero-1');
    const second = blockRegistry.createBlock('Hero', 'hero-2');
    const navA = blockRegistry.createBlock('Navbar', 'nav-1');
    const navB = blockRegistry.createBlock('Navbar', 'nav-2');

    first.props.title = 'Changed';
    first.styles.padding = '10px';
    (navA.props.links as Array<{ label: string; url: string }>)[0].label = 'Mutated';

    expect(second.props.title).not.toBe('Changed');
    expect(second.styles.padding).not.toBe('10px');
    expect((navB.props.links as Array<{ label: string; url: string }>)[0].label).toBe('Work');
  });

  it('keeps container capabilities aligned with block-tree helpers', () => {
    expect(blockRegistry.isContainer('Container')).toBe(true);
    expect(blockRegistry.isContainer('Grid')).toBe(true);
    expect(blockRegistry.isContainer('Columns')).toBe(true);
    expect(blockRegistry.isContainer('Heading')).toBe(false);
    expect(blockRegistry.isContainer('Form')).toBe(false);

    for (const type of blockRegistry.listTypes()) {
      expect(isContainerBlock(type)).toBe(blockRegistry.isContainer(type));
    }
  });

  it('validates block props strictly while preserving compatible extension keys via passthrough', () => {
    const validHero = validateBlockProps('Hero', {
      title: 'Ceramic Collection',
      customAnalyticsTag: 'hero-v1',
    });
    expect(validHero.ok).toBe(true);
    expect(validHero.value?.customAnalyticsTag).toBe('hero-v1');

    const badGrid = validateBlockProps('Grid', { columns: 99 });
    expect(badGrid.ok).toBe(false);
    expect(badGrid.error).toContain('columns');

    const badHeading = validateBlockProps('Heading', { level: 'h6' });
    expect(badHeading.ok).toBe(false);

    const badArray = validateBlockProps('Gallery', 'not-an-object');
    expect(badArray.ok).toBe(false);
  });

  it('reports accurate per-block static HTML and partial Next.js export capabilities', () => {
    const caps = listBlockExportCapabilities();
    expect(caps).toHaveLength(115);
    expect(caps.every((c) => c.capabilities.staticHtml === 'supported')).toBe(true);

    const summary = analyzeProjectExportCompatibility(starterProject(), 'nextJs');
    expect(summary.supportedCount).toBeGreaterThan(0);
    expect(summary.blocks.some((b) => b.capabilities.nextJs === 'partial')).toBe(true);
  });
});
