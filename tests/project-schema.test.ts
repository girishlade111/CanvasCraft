import { describe, expect, it } from 'vitest';
import { normalizeProject } from '@/lib/project-schema';
import { migrateProject, starterProject } from '@/lib/editor-data';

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

  it('falls back and flags fatal for non-object input', () => {
    const result = normalizeProject(null, fallback());
    expect(result.fatal).toBe(true);
    expect(result.project.id).toBe('site-fallback');
  });

  it('flags fatal when there are no valid pages', () => {
    const raw = { ...baseRaw(), pages: [] };
    const result = normalizeProject(raw, fallback());
    expect(result.fatal).toBe(true);
    expect(result.project.id).toBe('site-fallback');
  });

  it('drops unknown block types and reports the repair', () => {
    const raw = baseRaw();
    raw.pages[0].blocks.push({ id: 'blk-bad', type: 'MaliciousBlock', props: {}, styles: {} });
    const result = normalizeProject(raw, fallback());
    expect(result.project.pages[0].blocks.map((b) => b.id)).toEqual(['blk-1']);
    expect(result.repairs.join(' ')).toContain('unknown type');
  });

  it('reassigns duplicate block ids so the tree stays addressable', () => {
    const raw = baseRaw();
    raw.pages[0].blocks.push({ id: 'blk-1', type: 'Text', props: {}, styles: {} });
    const result = normalizeProject(raw, fallback());
    const ids = result.project.pages[0].blocks.map((b) => b.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    expect(result.repairs.join(' ')).toContain('duplicate block id');
  });

  it('repairs invalid ids instead of throwing', () => {
    const raw = baseRaw();
    raw.pages[0].blocks[0].id = 'bad id with spaces';
    const result = normalizeProject(raw, fallback());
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

  it('produces a usable project for empty input', () => {
    const migrated = migrateProject(undefined);
    expect(migrated.version).toBe(2);
    expect(migrated.pages.length).toBeGreaterThan(0);
    expect(normalizeProject(migrated, fallback()).fatal).toBe(false);
  });
});
