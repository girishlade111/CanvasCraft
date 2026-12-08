import type { EditorComponent, ResponsiveBreakpoint, SiteProject } from '@/lib/editor-types';
import { safeCssId } from '@/lib/sanitize';
import type {
  InteractivePseudoState,
  StyleClassDefinition,
  StyleRecord,
} from '@/editor/styles/types/style-types';
import { sanitizeStyleObject } from '@/editor/styles/validation/style-validator';
import {
  getBreakpointCascadeChain,
  getProjectBreakpoints,
  isBaseBreakpointId,
} from '@/editor/responsive/breakpoints/breakpoint-engine';

export function makeStyleClassCssName(classId: string): string {
  return `cc-cls-${safeCssId(classId, 'cls')}`;
}

export function createStyleClass(
  name: string,
  initialStyles: StyleRecord = {},
  id?: string
): StyleClassDefinition {
  const safeId = safeCssId(
    id || `cls-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  );
  const cleanName = String(name || 'style-class').trim().slice(0, 60) || 'style-class';
  const { clean } = sanitizeStyleObject(initialStyles);
  return {
    id: safeId,
    name: cleanName,
    styles: clean,
    updatedAt: Date.now(),
  };
}

export function buildStyleClassLookup(project?: SiteProject | null): Map<string, StyleClassDefinition> {
  const map = new Map<string, StyleClassDefinition>();
  for (const cls of project?.styleClasses || []) {
    if (cls && cls.id) map.set(cls.id, cls);
  }
  return map;
}

export function countClassAssignments(project: SiteProject, classId: string): number {
  let count = 0;
  const walk = (blocks: EditorComponent[]) => {
    for (const b of blocks) {
      if (b.classNames?.includes(classId)) count += 1;
      if (b.children?.length) walk(b.children);
    }
  };
  for (const page of project.pages) {
    walk(page.blocks);
    if (page.abTest?.blocksB?.length) walk(page.abTest.blocksB);
  }
  return count;
}

/**
 * Resolves merged style declarations from an ordered list of assigned classes
 * for the active breakpoint ID (e.g. `'desktop'`, `'tablet'`, `'mobile'`, or a custom ID)
 * and optional pseudo-state.
 */
export function resolveClassStylesForBlock(
  block: EditorComponent,
  classMap: Map<string, StyleClassDefinition>,
  breakpointId: string,
  state?: InteractivePseudoState,
  breakpoints?: readonly ResponsiveBreakpoint[]
): StyleRecord {
  const out: StyleRecord = {};
  const ids = block.classNames || [];
  const bps = breakpoints ?? getProjectBreakpoints(undefined);
  const chain = isBaseBreakpointId(breakpointId)
    ? []
    : getBreakpointCascadeChain(bps, breakpointId);
  // Fallback if custom breakpoint isn't in default breakpoints when caller omitted `breakpoints`
  const effectiveChain =
    chain.length > 0 || isBaseBreakpointId(breakpointId) ? chain : [breakpointId];

  for (const clsId of ids) {
    const cls = classMap.get(clsId);
    if (!cls) continue;
    Object.assign(out, cls.styles || {});
    for (const bpId of effectiveChain) {
      if (cls.responsive?.[bpId]) {
        Object.assign(out, cls.responsive[bpId]);
      }
    }
    if (state) {
      Object.assign(out, cls.states?.[state] || {});
      for (const bpId of effectiveChain) {
        if (cls.responsiveStates?.[bpId]?.[state]) {
          Object.assign(out, cls.responsiveStates[bpId]![state]);
        }
      }
    }
  }
  return out;
}

export function deleteStyleClassFromProject(
  project: SiteProject,
  classId: string,
  mode: 'remove' | 'detach' = 'remove'
): SiteProject {
  const cls = (project.styleClasses || []).find((c) => c.id === classId);
  if (!cls) return project;

  const mapBlocks = (blocks: EditorComponent[]): EditorComponent[] =>
    blocks.map((b) => {
      const assigned = b.classNames?.includes(classId);
      const nextChild = b.children?.length ? mapBlocks(b.children) : b.children;
      let nextComponentInstance = b.componentInstance;
      if (nextComponentInstance?.slotContent) {
        const nextSlots: Record<string, EditorComponent[]> = {};
        let slotChanged = false;
        for (const [sid, sBlocks] of Object.entries(nextComponentInstance.slotContent)) {
          if (Array.isArray(sBlocks)) {
            const mapped = mapBlocks(sBlocks);
            if (mapped !== sBlocks) slotChanged = true;
            nextSlots[sid] = mapped;
          } else {
            nextSlots[sid] = sBlocks;
          }
        }
        if (slotChanged) {
          nextComponentInstance = { ...nextComponentInstance, slotContent: nextSlots };
        }
      }
      if (!assigned) {
        return nextChild === b.children && nextComponentInstance === b.componentInstance
          ? b
          : { ...b, children: nextChild, componentInstance: nextComponentInstance };
      }
      const nextClassNames = (b.classNames || []).filter((id) => id !== classId);
      if (mode === 'detach') {
        const mergedLocal = { ...(cls.styles || {}), ...(b.styles || {}) };
        const nextResponsive: Record<string, StyleRecord | undefined> = {
          ...((b.responsive || {}) as Record<string, StyleRecord | undefined>),
        };
        for (const [bpId, clsBucket] of Object.entries(cls.responsive || {})) {
          if (!clsBucket) continue;
          nextResponsive[bpId] = {
            ...clsBucket,
            ...(nextResponsive[bpId] || {}),
          };
        }
        return {
          ...b,
          classNames: nextClassNames,
          styles: mergedLocal as EditorComponent['styles'],
          responsive: Object.keys(nextResponsive).length > 0
            ? (nextResponsive as EditorComponent['responsive'])
            : b.responsive,
          children: nextChild,
          componentInstance: nextComponentInstance,
        };
      }
      return { ...b, classNames: nextClassNames, children: nextChild, componentInstance: nextComponentInstance };
    });

  return {
    ...project,
    styleClasses: (project.styleClasses || []).filter((c) => c.id !== classId),
    pages: project.pages.map((p) => ({
      ...p,
      blocks: mapBlocks(p.blocks),
      abTest: p.abTest ? { ...p.abTest, blocksB: mapBlocks(p.abTest.blocksB) } : p.abTest,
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
