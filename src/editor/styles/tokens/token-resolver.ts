import type { EditorComponent, SiteProject } from '@/lib/editor-types';
import { safeCssId, sanitizeCssValue } from '@/lib/sanitize';
import type { DesignToken, DesignTokenCategory, StyleRecord } from '@/editor/styles/types/style-types';
import {
  extractTokenIdFromReference,
  makeTokenReference,
  validateStylePropertyValue,
} from '@/editor/styles/validation/style-validator';
import {
  getBreakpointCascadeChain,
  getProjectBreakpoints,
  isBaseBreakpointId,
} from '@/editor/responsive/breakpoints/breakpoint-engine';

export const RESPONSIVE_TOKEN_CATEGORIES = new Set<DesignTokenCategory>([
  'fontSize',
  'spacing',
  'radius',
]);

export function isResponsiveTokenCategory(category: DesignTokenCategory): boolean {
  return RESPONSIVE_TOKEN_CATEGORIES.has(category);
}

export function buildTokenCssVar(id: string): string {
  return `--cc-tok-${safeCssId(id, 'tok')}`;
}

export function createDesignToken(
  name: string,
  category: DesignTokenCategory,
  value: string,
  id?: string
): DesignToken {
  const safeId = safeCssId(id || `tok-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
  const cleanName = String(name || 'Token').trim().slice(0, 60) || 'Token';
  const cleanVal = sanitizeCssValue(value, '#1b6c80');
  return {
    id: safeId,
    name: cleanName,
    category,
    value: cleanVal,
    cssVar: buildTokenCssVar(safeId),
  };
}

export function buildTokenLookup(project?: SiteProject | null): Map<string, DesignToken> {
  const map = new Map<string, DesignToken>();
  const list = project?.designTokens || [];
  for (const tok of list) {
    if (tok && tok.id) map.set(tok.id, tok);
  }
  return map;
}

/**
 * Resolves a token's effective authored value at a target breakpoint along the
 * project's responsive cascade chain.
 */
export function getTokenAuthoredValueForBreakpoint(
  tok: DesignToken,
  breakpointId?: string,
  cascadeChain: string[] = []
): string {
  let effective = tok.value;
  if (breakpointId && !isBaseBreakpointId(breakpointId) && tok.responsiveValues) {
    for (const bpId of cascadeChain) {
      const override = tok.responsiveValues[bpId];
      if (override !== undefined && override !== '') {
        effective = override;
      }
    }
  }
  return effective;
}

/**
 * Resolves token references (`var(--cc-tok-xxx)`) recursively up to max depth 8,
 * guarding against circular references and honoring responsive token overrides.
 */
export function resolveTokenValue(
  rawValue: string,
  tokenMap: Map<string, DesignToken>,
  visited = new Set<string>(),
  depth = 0,
  breakpointId?: string,
  cascadeChain: string[] = []
): string {
  if (depth > 8) return rawValue;
  const tokId = extractTokenIdFromReference(rawValue);
  if (!tokId) return rawValue;
  if (visited.has(tokId)) return '';
  const tok = tokenMap.get(tokId);
  if (!tok) return '';
  visited.add(tokId);
  const authored = getTokenAuthoredValueForBreakpoint(tok, breakpointId, cascadeChain);
  return resolveTokenValue(authored, tokenMap, visited, depth + 1, breakpointId, cascadeChain);
}

export function isTokenReferenceCompatible(
  token: DesignToken,
  targetCategory?: DesignTokenCategory
): boolean {
  if (!targetCategory) return true;
  return token.category === targetCategory;
}

export function wouldCreateTokenCycle(
  tokenId: string,
  candidateValue: string,
  tokenMap: Map<string, DesignToken>
): boolean {
  const visited = new Set<string>([tokenId]);
  let curr = candidateValue;
  for (let depth = 0; depth < 12; depth += 1) {
    const nextId = extractTokenIdFromReference(curr);
    if (!nextId) return false;
    if (visited.has(nextId)) return true;
    visited.add(nextId);
    const nextTok = tokenMap.get(nextId);
    if (!nextTok) return false;
    curr = nextTok.value;
  }
  return true;
}

export function countTokenReferences(project: SiteProject, tokenId: string): number {
  const ref = makeTokenReference(tokenId);
  let count = 0;

  const scanStyle = (s?: StyleRecord) => {
    if (!s) return;
    for (const v of Object.values(s)) {
      if (typeof v === 'string' && v.includes(ref)) count += 1;
    }
  };

  const walkBlocks = (blocks: EditorComponent[]) => {
    for (const b of blocks) {
      scanStyle(b.styles as StyleRecord);
      if (b.responsive) {
        for (const bucket of Object.values(b.responsive)) {
          scanStyle(bucket as StyleRecord);
        }
      }
      if (b.stateStyles) {
        scanStyle(b.stateStyles.hover);
        scanStyle(b.stateStyles.focus);
        scanStyle(b.stateStyles['focus-visible']);
        scanStyle(b.stateStyles.active);
        scanStyle(b.stateStyles.disabled);
        if (b.stateStyles.responsive) {
          for (const stMap of Object.values(b.stateStyles.responsive)) {
            if (!stMap) continue;
            for (const stRec of Object.values(stMap)) scanStyle(stRec);
          }
        }
      }
      if (b.componentInstance?.slotContent) {
        for (const slotBlocks of Object.values(b.componentInstance.slotContent)) {
          if (Array.isArray(slotBlocks)) walkBlocks(slotBlocks);
        }
      }
      if (b.children?.length) walkBlocks(b.children);
    }
  };

  for (const page of project.pages) {
    walkBlocks(page.blocks);
    if (page.abTest?.blocksB?.length) walkBlocks(page.abTest.blocksB);
  }
  for (const def of project.componentDefinitions || []) {
    walkBlocks(def.rootTree || []);
  }
  for (const sec of project.reusableSections || []) {
    walkBlocks(sec.blocks || []);
  }
  for (const cls of project.styleClasses || []) {
    scanStyle(cls.styles);
    if (cls.responsive) {
      for (const bucket of Object.values(cls.responsive)) {
        scanStyle(bucket);
      }
    }
    if (cls.responsiveStates) {
      for (const stMap of Object.values(cls.responsiveStates)) {
        if (!stMap) continue;
        for (const stRec of Object.values(stMap)) scanStyle(stRec);
      }
    }
  }
  return count;
}

/**
 * Deletes a design token safely. When `mode === 'detach'`, any block or class
 * style referencing the token is replaced with its resolved concrete value.
 */
export function removeDesignTokenFromProject(
  project: SiteProject,
  tokenId: string,
  mode: 'detach' | 'clear' = 'detach'
): SiteProject {
  const tokenMap = buildTokenLookup(project);
  const target = tokenMap.get(tokenId);
  if (!target) return project;

  const ref = makeTokenReference(tokenId);
  const concrete = resolveTokenValue(ref, tokenMap);

  const replaceInStyle = (s?: StyleRecord): StyleRecord | undefined => {
    if (!s) return s;
    let changed = false;
    const next: StyleRecord = { ...s };
    for (const [k, v] of Object.entries(next)) {
      if (typeof v === 'string' && v.trim() === ref) {
        changed = true;
        if (mode === 'detach' && concrete) {
          const checked = validateStylePropertyValue(k, concrete);
          if (checked.ok && checked.value) next[k] = checked.value;
          else delete next[k];
        } else {
          delete next[k];
        }
      }
    }
    return changed ? next : s;
  };

  const mapStyleMap = (
    rec?: Record<string, StyleRecord | undefined>
  ): Record<string, StyleRecord | undefined> | undefined => {
    if (!rec) return rec;
    const out: Record<string, StyleRecord | undefined> = {};
    for (const [bpId, bucket] of Object.entries(rec)) {
      out[bpId] = replaceInStyle(bucket);
    }
    return out;
  };

  const mapBlocks = (blocks: EditorComponent[]): EditorComponent[] =>
    blocks.map((b) => ({
      ...b,
      styles: (replaceInStyle(b.styles as StyleRecord) || {}) as EditorComponent['styles'],
      responsive: mapStyleMap(b.responsive as Record<string, StyleRecord | undefined> | undefined) as EditorComponent['responsive'],
      stateStyles: b.stateStyles
        ? {
            ...b.stateStyles,
            hover: replaceInStyle(b.stateStyles.hover),
            focus: replaceInStyle(b.stateStyles.focus),
            'focus-visible': replaceInStyle(b.stateStyles['focus-visible']),
            active: replaceInStyle(b.stateStyles.active),
            disabled: replaceInStyle(b.stateStyles.disabled),
            responsive: b.stateStyles.responsive
              ? Object.fromEntries(
                  Object.entries(b.stateStyles.responsive).map(([bpId, stMap]) => [
                    bpId,
                    stMap
                      ? Object.fromEntries(
                          Object.entries(stMap).map(([st, rec]) => [st, replaceInStyle(rec)])
                        )
                      : stMap,
                  ])
                )
              : b.stateStyles.responsive,
          }
        : b.stateStyles,
      children: b.children?.length ? mapBlocks(b.children) : b.children,
      componentInstance: b.componentInstance?.slotContent
        ? {
            ...b.componentInstance,
            slotContent: Object.fromEntries(
              Object.entries(b.componentInstance.slotContent).map(([sid, sBlocks]) => [
                sid,
                Array.isArray(sBlocks) ? mapBlocks(sBlocks) : sBlocks,
              ])
            ),
          }
        : b.componentInstance,
    }));

  return {
    ...project,
    designTokens: (project.designTokens || []).filter((t) => t.id !== tokenId),
    styleClasses: (project.styleClasses || []).map((cls) => ({
      ...cls,
      styles: replaceInStyle(cls.styles) || {},
      responsive: mapStyleMap(cls.responsive),
    })),
    pages: project.pages.map((p) => ({
      ...p,
      blocks: mapBlocks(p.blocks),
      abTest: p.abTest
        ? { ...p.abTest, blocksB: mapBlocks(p.abTest.blocksB) }
        : p.abTest,
    })),
    componentDefinitions: project.componentDefinitions?.map((def) => ({
      ...def,
      rootTree: mapBlocks(def.rootTree),
    })),
    reusableSections: project.reusableSections?.map((sec) => ({
      ...sec,
      blocks: mapBlocks(sec.blocks),
    })),
  };
}

export function generateTokensCssDeclarations(
  project?: SiteProject | null,
  breakpointId?: string
): string {
  const tokens = project?.designTokens || [];
  if (!tokens.length) return '';
  const map = buildTokenLookup(project);
  const bps = getProjectBreakpoints(project);
  const cascadeChain = breakpointId ? getBreakpointCascadeChain(bps, breakpointId) : [];
  const lines: string[] = [];
  for (const tok of tokens) {
    const varName = buildTokenCssVar(tok.id);
    const resolved =
      resolveTokenValue(
        getTokenAuthoredValueForBreakpoint(tok, breakpointId, cascadeChain),
        map,
        new Set([tok.id]),
        0,
        breakpointId,
        cascadeChain
      ) || tok.value;
    const safeVal = sanitizeCssValue(resolved, '');
    if (safeVal) lines.push(`${varName}:${safeVal}`);
  }
  return lines.join(';');
}

export function generateBreakpointTokenOverrideCssDeclarations(
  project: SiteProject | null | undefined,
  breakpointId: string
): string {
  const tokens = project?.designTokens || [];
  if (!tokens.length || isBaseBreakpointId(breakpointId)) return '';
  const map = buildTokenLookup(project);
  const bps = getProjectBreakpoints(project);
  const cascadeChain = getBreakpointCascadeChain(bps, breakpointId);
  const lines: string[] = [];
  for (const tok of tokens) {
    const overrideVal = tok.responsiveValues?.[breakpointId];
    if (!overrideVal) continue;
    const resolved =
      resolveTokenValue(overrideVal, map, new Set([tok.id]), 0, breakpointId, cascadeChain) ||
      overrideVal;
    const safeVal = sanitizeCssValue(resolved, '');
    if (safeVal) lines.push(`${buildTokenCssVar(tok.id)}:${safeVal}`);
  }
  return lines.join(';');
}
