import type { EditorComponent, SitePage, SiteProject } from '@/lib/editor-types';

export interface InternalLinkMatch {
  locationType: 'page' | 'component' | 'section' | 'global';
  locationId: string;
  locationName: string;
  blockId: string;
  blockType: string;
  fieldPath: string;
  rawUrl: string;
}

function matchesPageUrl(rawUrl: unknown, page: Pick<SitePage, 'id' | 'slug'>): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('#') || /^https?:\/\//i.test(trimmed) || /^(mailto|tel):/i.test(trimmed)) {
    return false;
  }
  if (trimmed === `pageId:${page.id}`) return true;
  const clean = trimmed.replace(/^\//, '').replace(/\.html$/, '').split('#')[0].split('?')[0].toLowerCase();
  const targetSlug = page.slug.toLowerCase();
  if (clean === targetSlug) return true;
  if (targetSlug === 'index' && (trimmed === '/' || clean === '' || clean === 'index')) return true;
  return false;
}

function replacePageUrl(rawUrl: string, oldSlug: string, newSlug: string, pageId: string): string {
  const trimmed = rawUrl.trim();
  if (trimmed === `pageId:${pageId}`) return trimmed;
  const hashIdx = trimmed.indexOf('#');
  const hash = hashIdx >= 0 ? trimmed.slice(hashIdx) : '';
  const pathOnly = (hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed).replace(/^\//, '');
  const hadHtml = pathOnly.endsWith('.html');
  const bare = pathOnly.replace(/\.html$/, '').toLowerCase();
  if (bare !== oldSlug.toLowerCase()) return rawUrl;
  const nextSlug = newSlug === 'index' ? (hadHtml ? 'index.html' : '') : `${newSlug}${hadHtml ? '.html' : ''}`;
  return `/${nextSlug}${hash}`;
}

function scanObjectLinks(
  obj: unknown,
  targetPage: Pick<SitePage, 'id' | 'slug'>,
  prefix: string,
  onMatch: (fieldPath: string, rawUrl: string) => void
): void {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => scanObjectLinks(item, targetPage, `${prefix}[${idx}]`, onMatch));
    return;
  }
  for (const [k, v] of Object.entries(obj)) {
    if ((k === 'url' || k === 'href' || k === 'buttonUrl' || k === 'secondaryUrl' || k === 'ctaUrl' || k === 'policyUrl') && typeof v === 'string') {
      if (matchesPageUrl(v, targetPage)) {
        onMatch(`${prefix}.${k}`, v);
      }
    } else if (k === 'html' && typeof v === 'string') {
      const hrefMatches = v.matchAll(/href\s*=\s*["']([^"']+)["']/gi);
      for (const m of hrefMatches) {
        if (matchesPageUrl(m[1], targetPage)) {
          onMatch(`${prefix}.html`, m[1]);
        }
      }
    } else if (v && typeof v === 'object') {
      scanObjectLinks(v, targetPage, `${prefix}.${k}`, onMatch);
    }
  }
}

function scanBlockList(
  blocks: readonly EditorComponent[],
  targetPage: Pick<SitePage, 'id' | 'slug'>,
  locationType: InternalLinkMatch['locationType'],
  locationId: string,
  locationName: string,
  out: InternalLinkMatch[],
  depth = 0
): void {
  if (depth > 40) return;
  for (const b of blocks) {
    scanObjectLinks(b.props, targetPage, 'props', (fieldPath, rawUrl) => {
      out.push({
        locationType,
        locationId,
        locationName,
        blockId: b.id,
        blockType: b.type,
        fieldPath,
        rawUrl,
      });
    });
    if (b.componentInstance?.nodeOverrides) {
      scanObjectLinks(b.componentInstance.nodeOverrides, targetPage, 'nodeOverrides', (fieldPath, rawUrl) => {
        out.push({
          locationType,
          locationId,
          locationName,
          blockId: b.id,
          blockType: b.type,
          fieldPath,
          rawUrl,
        });
      });
    }
    if (b.componentInstance?.slotContent) {
      for (const slotBlocks of Object.values(b.componentInstance.slotContent)) {
        if (Array.isArray(slotBlocks)) {
          scanBlockList(slotBlocks, targetPage, locationType, locationId, locationName, out, depth + 1);
        }
      }
    }
    if (b.children?.length) {
      scanBlockList(b.children, targetPage, locationType, locationId, locationName, out, depth + 1);
    }
  }
}

export function scanPageInternalReferences(
  project: SiteProject,
  targetPage: Pick<SitePage, 'id' | 'slug'>
): InternalLinkMatch[] {
  const out: InternalLinkMatch[] = [];
  for (const page of project.pages || []) {
    scanBlockList(page.blocks || [], targetPage, 'page', page.id, page.name, out);
    if (page.abTest?.blocksB?.length) {
      scanBlockList(page.abTest.blocksB, targetPage, 'page', page.id, `${page.name} (Variant B)`, out);
    }
  }
  for (const def of project.componentDefinitions || []) {
    scanBlockList(def.rootTree || [], targetPage, 'component', def.id, def.name, out);
  }
  for (const sec of project.reusableSections || []) {
    scanBlockList(sec.blocks || [], targetPage, 'section', sec.id, sec.name, out);
  }
  if (project.globals?.headerBlock) {
    scanBlockList([project.globals.headerBlock], targetPage, 'global', 'header', 'Global Header', out);
  }
  if (project.globals?.footerBlock) {
    scanBlockList([project.globals.footerBlock], targetPage, 'global', 'footer', 'Global Footer', out);
  }
  return out;
}

function mapObjectLinks(
  obj: unknown,
  mapper: (rawUrl: string) => string
): unknown {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) => mapObjectLinks(item, mapper));
  }
  const out: Record<string, unknown> = { ...(obj as Record<string, unknown>) };
  for (const [k, v] of Object.entries(out)) {
    if ((k === 'url' || k === 'href' || k === 'buttonUrl' || k === 'secondaryUrl' || k === 'ctaUrl' || k === 'policyUrl') && typeof v === 'string') {
      out[k] = mapper(v);
    } else if (k === 'html' && typeof v === 'string') {
      out[k] = v.replace(/href\s*=\s*(["'])([^"']+)\1/gi, (_m, q, url) => `href=${q}${mapper(url)}${q}`);
    } else if (v && typeof v === 'object') {
      out[k] = mapObjectLinks(v, mapper);
    }
  }
  return out;
}

function mapBlocksLinks(blocks: readonly EditorComponent[], mapper: (url: string) => string): EditorComponent[] {
  return blocks.map((b) => {
    const next: EditorComponent = {
      ...b,
      props: mapObjectLinks(b.props, mapper) as EditorComponent['props'],
    };
    if (next.componentInstance?.nodeOverrides) {
      next.componentInstance = {
        ...next.componentInstance,
        nodeOverrides: mapObjectLinks(next.componentInstance.nodeOverrides, mapper) as typeof next.componentInstance.nodeOverrides,
      };
    }
    if (next.componentInstance?.slotContent) {
      const nextSlots: Record<string, EditorComponent[]> = {};
      for (const [sid, sBlocks] of Object.entries(next.componentInstance.slotContent)) {
        nextSlots[sid] = Array.isArray(sBlocks) ? mapBlocksLinks(sBlocks, mapper) : sBlocks;
      }
      next.componentInstance = { ...(next.componentInstance || b.componentInstance!), slotContent: nextSlots };
    }
    if (next.children?.length) {
      next.children = mapBlocksLinks(next.children, mapper);
    }
    return next;
  });
}

export function rewriteInternalPageLinks(
  project: SiteProject,
  pageId: string,
  oldSlug: string,
  newSlug: string
): SiteProject {
  if (oldSlug.toLowerCase() === newSlug.toLowerCase()) return project;
  const mapper = (url: string) => replacePageUrl(url, oldSlug, newSlug, pageId);
  return {
    ...project,
    pages: project.pages.map((p) => ({
      ...p,
      blocks: mapBlocksLinks(p.blocks, mapper),
      abTest: p.abTest ? { ...p.abTest, blocksB: mapBlocksLinks(p.abTest.blocksB, mapper) } : p.abTest,
    })),
    componentDefinitions: project.componentDefinitions?.map((d) => ({
      ...d,
      rootTree: mapBlocksLinks(d.rootTree, mapper),
    })),
    reusableSections: project.reusableSections?.map((s) => ({
      ...s,
      blocks: mapBlocksLinks(s.blocks, mapper),
    })),
    globals: {
      ...project.globals,
      headerBlock: project.globals.headerBlock ? mapBlocksLinks([project.globals.headerBlock], mapper)[0] : undefined,
      footerBlock: project.globals.footerBlock ? mapBlocksLinks([project.globals.footerBlock], mapper)[0] : undefined,
    },
  };
}

export function retargetOrClearInternalPageLinks(
  project: SiteProject,
  deletedPage: Pick<SitePage, 'id' | 'slug'>,
  replacement?: Pick<SitePage, 'id' | 'slug'> | null
): SiteProject {
  const mapper = (url: string) => {
    if (!matchesPageUrl(url, deletedPage)) return url;
    if (!replacement) return '#';
    const nextSlug = replacement.slug === 'index' ? '' : `${replacement.slug}.html`;
    return `/${nextSlug}`;
  };
  return {
    ...project,
    pages: project.pages.map((p) => ({
      ...p,
      blocks: mapBlocksLinks(p.blocks, mapper),
      abTest: p.abTest ? { ...p.abTest, blocksB: mapBlocksLinks(p.abTest.blocksB, mapper) } : p.abTest,
    })),
    componentDefinitions: project.componentDefinitions?.map((d) => ({
      ...d,
      rootTree: mapBlocksLinks(d.rootTree, mapper),
    })),
    reusableSections: project.reusableSections?.map((s) => ({
      ...s,
      blocks: mapBlocksLinks(s.blocks, mapper),
    })),
    globals: {
      ...project.globals,
      headerBlock: project.globals.headerBlock ? mapBlocksLinks([project.globals.headerBlock], mapper)[0] : undefined,
      footerBlock: project.globals.footerBlock ? mapBlocksLinks([project.globals.footerBlock], mapper)[0] : undefined,
    },
  };
}
