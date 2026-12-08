import type { EditorComponent, SiteProject } from '@/lib/editor-types';
import { safeCssId, sanitizeCssValue } from '@/lib/sanitize';
import type { DesignToken, DesignTokenCategory, StyleRecord } from '@/editor/styles/types/style-types';
import {
  extractTokenIdFromReference,
  makeTokenReference,
  validateStylePropertyValue,
} from '@/editor/styles/validation/style-validator';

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
 * Resolves token references (`var(--cc-tok-xxx)`) recursively up to max depth 8,
 * guarding against circular references.
 */
export function resolveTokenValue(
  rawValue: string,
  tokenMap: Map<string, DesignToken>,
  visited = new Set<string>(),
  depth = 0
): string {
  if (depth > 8) return rawValue;
  const tokId = extractTokenIdFromReference(rawValue);
  if (!tokId) return rawValue;
  if (visited.has(tokId)) return '';
  const tok = tokenMap.get(tokId);
  if (!tok) return '';
  visited.add(tokId);
  return resolveTokenValue(tok.value, tokenMap, visited, depth + 1);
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
      scanStyle(b.responsive?.tablet as StyleRecord);
      scanStyle(b.responsive?.mobile as StyleRecord);
      if (b.stateStyles) {
        scanStyle(b.stateStyles.hover);
        scanStyle(b.stateStyles.focus);
        scanStyle(b.stateStyles['focus-visible']);
        scanStyle(b.stateStyles.active);
        scanStyle(b.stateStyles.disabled);
      }
      if (b.children?.length) walkBlocks(b.children);
    }
  };

  for (const page of project.pages) {
    walkBlocks(page.blocks);
    if (page.abTest?.blocksB?.length) walkBlocks(page.abTest.blocksB);
  }
  for (const cls of project.styleClasses || []) {
    scanStyle(cls.styles);
    scanStyle(cls.responsive?.tablet);
    scanStyle(cls.responsive?.mobile);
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

  const mapBlocks = (blocks: EditorComponent[]): EditorComponent[] =>
    blocks.map((b) => ({
      ...b,
      styles: (replaceInStyle(b.styles as StyleRecord) || {}) as EditorComponent['styles'],
      responsive: b.responsive
        ? {
            ...b.responsive,
            tablet: replaceInStyle(b.responsive.tablet as StyleRecord) as EditorComponent['styles'],
            mobile: replaceInStyle(b.responsive.mobile as StyleRecord) as EditorComponent['styles'],
          }
        : b.responsive,
      stateStyles: b.stateStyles
        ? {
            ...b.stateStyles,
            hover: replaceInStyle(b.stateStyles.hover),
            focus: replaceInStyle(b.stateStyles.focus),
            'focus-visible': replaceInStyle(b.stateStyles['focus-visible']),
            active: replaceInStyle(b.stateStyles.active),
            disabled: replaceInStyle(b.stateStyles.disabled),
          }
        : b.stateStyles,
      children: b.children?.length ? mapBlocks(b.children) : b.children,
    }));

  return {
    ...project,
    designTokens: (project.designTokens || []).filter((t) => t.id !== tokenId),
    styleClasses: (project.styleClasses || []).map((cls) => ({
      ...cls,
      styles: replaceInStyle(cls.styles) || {},
      responsive: cls.responsive
        ? {
            tablet: replaceInStyle(cls.responsive.tablet),
            mobile: replaceInStyle(cls.responsive.mobile),
          }
        : cls.responsive,
    })),
    pages: project.pages.map((p) => ({
      ...p,
      blocks: mapBlocks(p.blocks),
      abTest: p.abTest
        ? { ...p.abTest, blocksB: mapBlocks(p.abTest.blocksB) }
        : p.abTest,
    })),
  };
}

export function generateTokensCssDeclarations(project?: SiteProject | null): string {
  const tokens = project?.designTokens || [];
  if (!tokens.length) return '';
  const map = buildTokenLookup(project);
  const lines: string[] = [];
  for (const tok of tokens) {
    const varName = buildTokenCssVar(tok.id);
    const resolved = resolveTokenValue(tok.value, map) || tok.value;
    const safeVal = sanitizeCssValue(resolved, '');
    if (safeVal) lines.push(`${varName}:${safeVal}`);
  }
  return lines.join(';');
}
