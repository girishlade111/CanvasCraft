import { describe, expect, it } from 'vitest';
import { normalizeProject, repairProject, validateProject } from '@/lib/project-schema';
import { migrateProject, migrateProjectStrict, starterProject } from '@/lib/editor-data';
import { MAX_TREE_DEPTH } from '@/lib/block-tree';

const fallback = () => starterProject('Fallback Site', 'site-fallback');

function baseRaw(): any {
  return {
    id: 'site-1',
    version: 2,
    name: 'Test Site',
    subdomain: 'test-site',
    activePageId: 'page-1',
    theme: { primary: '#000000', background: '#ffffff', text: '#111111', radius: 8, maxWidth: 1120, font: 'Inter' },
    pages: [
      {
        id: 'page-1',
        name: 'Home',
        slug: 'home',
        title: 'Home',
        description: '',
        blocks: [{ id: 'blk-1', type: 'Hero', props: { title: 'Hi' }, styles: {} }],
      },
    ],
  };
}

describe('normalizeProject', () => {
  it('accepts a valid project without repairs', () => {
    const result = normalizeProject(baseRaw(), fallback());
    expect(result.fatal).toBe(false);
    expect(result.project.pages[0].blocks[0].id).toBe('blk-1');
    expect(result.project.theme.primary).toBe('#000000');
  });

  it('falls back and flags fatal for non-object input while preserving originalRaw', () => {
    const result = normalizeProject('not-an-object', fallback());
    expect(result.fatal).toBe(true);
    expect(result.originalRaw).toBe('not-an-object');
    expect(result.project.id).toBe('site-fallback');
  });

  it('flags fatal when there are no valid pages', () => {
    const raw = { ...baseRaw(), pages: [] };
    const result = normalizeProject(raw, fallback());
    expect(result.fatal).toBe(true);
    expect(result.issues[0].path).toBe('pages');
  });

  // Phase 00.1: unknown block types must NOT be silently deleted during normal load/import.
  it('flags unknown block types as fatal without silently dropping them, and only drops on explicit repairProject', () => {
    const raw = baseRaw();
    raw.pages[0].blocks.push({ id: 'blk-bad', type: 'FutureWidget', props: {}, styles: {} });
    const result = normalizeProject(raw, fallback());
    expect(result.fatal).toBe(true);
    expect(result.requiresRepair).toBe(true);
    expect(result.issues.some((i) => i.code === 'UNKNOWN_BLOCK_TYPE' && i.path === 'pages[0].blocks[1].type')).toBe(true);
    expect(result.originalRaw).toBe(raw);

    const repaired = repairProject(raw, fallback());
    expect(repaired.fatal).toBe(false);
    expect(repaired.project.pages[0].blocks.map((b) => b.id)).toEqual(['blk-1']);
    expect(repaired.repairs.join(' ')).toContain('unknown type');
  });

  it('rejects unsupported schema versions instead of silently coercing them to v2', () => {
    const raw = { ...baseRaw(), version: 99 };
    const validation = validateProject(raw);
    expect(validation.fatal).toBe(true);
    expect(validation.issues.some((i) => i.code === 'UNSUPPORTED_VERSION' && i.path === 'version')).toBe(true);

    const norm = normalizeProject(raw, fallback());
    expect(norm.fatal).toBe(true);
    expect(norm.requiresRepair).toBe(false);
    expect(norm.originalRaw).toBe(raw);
  });

  it('rejects excessively deep trees instead of silently truncating children', () => {
    const raw = baseRaw();
    let curr: any = { id: 'leaf', type: 'Text', props: {}, styles: {} };
    for (let i = 0; i <= MAX_TREE_DEPTH + 1; i += 1) {
      curr = { id: `c-${i}`, type: 'Container', props: {}, styles: {}, children: [curr] };
    }
    raw.pages[0].blocks = [curr];
    const result = normalizeProject(raw, fallback());
    expect(result.fatal).toBe(true);
    expect(result.issues.some((i) => i.code === 'DEPTH_LIMIT_EXCEEDED')).toBe(true);
  });

  it('rejects malformed non-array blocks instead of silently replacing with empty arrays', () => {
    const raw = baseRaw();
    raw.pages[0].blocks = 'corrupted';
    const result = normalizeProject(raw, fallback());
    expect(result.fatal).toBe(true);
    expect(result.issues.some((i) => i.code === 'INVALID_BLOCKS_ARRAY' && i.path === 'pages[0].blocks')).toBe(true);
  });

  it('reassigns duplicate block ids and updates translation references', () => {
    const raw = baseRaw();
    raw.pages[0].blocks.push({ id: 'blk-1', type: 'Text', props: { text: 'Hello' }, styles: {} });
    raw.languages = {
      defaultLang: 'en',
      enabledLangs: ['en', 'es'],
      translations: { es: { 'blk-1:text': 'Hola' } },
    };
    const result = normalizeProject(raw, fallback());
    expect(result.fatal).toBe(false);
    const ids = result.project.pages[0].blocks.map((b) => b.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    expect(result.project.languages.translations.es[`${ids[1]}:text`]).toBe('Hola');
  });

  it('repairs invalid ids without throwing', () => {
    const raw = baseRaw();
    raw.pages[0].blocks[0].id = 'bad id with spaces';
    const result = normalizeProject(raw, fallback());
    expect(result.fatal).toBe(false);
    const block = result.project.pages[0].blocks[0];
    expect(block.id).not.toBe('bad id with spaces');
    expect(block.id.length).toBeGreaterThan(0);
  });

  it('resets activePageId when it points at a missing page', () => {
    const raw = { ...baseRaw(), activePageId: 'ghost-page' };
    const result = normalizeProject(raw, fallback());
    expect(result.project.activePageId).toBe('page-1');
    expect(result.repairs.join(' ')).toContain('activePageId');
  });

  it('normalizes nested children, duplicate page ids and slugs', () => {
    const raw = baseRaw();
    raw.pages[0].blocks[0].children = [{ id: 'child-1', type: 'Text', props: {}, styles: {} }];
    raw.pages.push({ ...raw.pages[0], id: 'page-1', name: 'About', slug: 'About Us' });
    const result = normalizeProject(raw, fallback());
    expect(result.project.pages).toHaveLength(2);
    expect(new Set(result.project.pages.map((p) => p.id)).size).toBe(2);
    expect(result.project.pages[1].slug).toBe('about-us');
    expect(result.project.pages[0].blocks[0].children?.[0].id).toBe('child-1');
  });

  it('preserves unknown block props for forward compatibility', () => {
    const raw = baseRaw();
    raw.pages[0].blocks[0].props = { title: 'Hi', futureProp: { nested: true } };
    raw.pages[0].blocks[0].futureTopLevel = 'kept';
    const result = normalizeProject(raw, fallback());
    const block = result.project.pages[0].blocks[0] as unknown as Record<string, unknown>;
    expect(block.props).toMatchObject({ futureProp: { nested: true } });
    expect(block.futureTopLevel).toBe('kept');
  });

  it('merges theme defaults when theme fields are missing', () => {
    const raw = { ...baseRaw(), theme: { primary: '#123456' } };
    const result = normalizeProject(raw, fallback());
    expect(result.project.theme.primary).toBe('#123456');
    expect(result.project.theme.background).toBeTruthy();
    expect(result.project.theme.font).toBeTruthy();
  });
});

describe('migrateProject', () => {
  it('upgrades a v1 project to v2 and keeps its pages', () => {
    const v1 = {
      name: 'Legacy',
      pages: [{ id: 'p1', name: 'Home', slug: 'home', title: 'Home', description: 'old', blocks: [{ id: 'b1', type: 'Text', props: {}, styles: {} }] }],
      activePageId: 'p1',
      theme: { primary: '#abcdef' },
    };
    const migrated = migrateProject(v1);
    expect(migrated.version).toBe(2);
    expect(migrated.pages[0].id).toBe('p1');
    expect(migrated.pages[0].blocks[0].id).toBe('b1');
    expect(migrated.theme.primary).toBe('#abcdef');
  });

  it('passes an existing v2 project through the upgrade path safely', () => {
    const migrated = migrateProject(baseRaw());
    expect(migrated.version).toBe(2);
    expect(migrated.pages[0].blocks[0].type).toBe('Hero');
  });

  // Phase 00.1: invalid/empty/unsupported input must fail safely instead of silently generating fallback data.
  it('rejects empty or unsupported version input instead of fabricating a starter project', () => {
    expect(migrateProjectStrict(undefined).ok).toBe(false);
    expect(migrateProjectStrict({ version: 5, pages: baseRaw().pages }).ok).toBe(false);
    expect(() => migrateProject(undefined)).toThrow();
  });
});
