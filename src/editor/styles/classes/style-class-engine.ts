import type { EditorComponent, PreviewDevice, SiteProject } from '@/lib/editor-types';
import { safeCssId } from '@/lib/sanitize';
import type {
  InteractivePseudoState,
  StyleClassDefinition,
  StyleRecord,
} from '@/editor/styles/types/style-types';
import { sanitizeStyleObject } from '@/editor/styles/validation/style-validator';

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
 * for the active device and optional pseudo-state.
 */
export function resolveClassStylesForBlock(
  block: EditorComponent,
  classMap: Map<string, StyleClassDefinition>,
  device: PreviewDevice,
  state?: InteractivePseudoState
): StyleRecord {
  const out: StyleRecord = {};
  const ids = block.classNames || [];
  for (const clsId of ids) {
    const cls = classMap.get(clsId);
    if (!cls) continue;
    Object.assign(out, cls.styles || {});
    if (device === 'tablet' || device === 'mobile') {
      Object.assign(out, cls.responsive?.tablet || {});
    }
    if (device === 'mobile') {
      Object.assign(out, cls.responsive?.mobile || {});
    }
    if (state) {
      Object.assign(out, cls.states?.[state] || {});
      if (device === 'tablet' || device === 'mobile') {
        Object.assign(out, cls.responsiveStates?.tablet?.[state] || {});
      }
      if (device === 'mobile') {
        Object.assign(out, cls.responsiveStates?.mobile?.[state] || {});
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
      if (!assigned) {
        return nextChild === b.children ? b : { ...b, children: nextChild };
      }
      const nextClassNames = (b.classNames || []).filter((id) => id !== classId);
      if (mode === 'detach') {
        const mergedLocal = { ...(cls.styles || {}), ...(b.styles || {}) };
        const nextTablet = cls.responsive?.tablet
          ? { ...cls.responsive.tablet, ...(b.responsive?.tablet || {}) }
          : b.responsive?.tablet;
        const nextMobile = cls.responsive?.mobile
          ? { ...cls.responsive.mobile, ...(b.responsive?.mobile || {}) }
          : b.responsive?.mobile;
        return {
          ...b,
          classNames: nextClassNames,
          styles: mergedLocal as EditorComponent['styles'],
          responsive: nextTablet || nextMobile
            ? { ...(b.responsive || {}), ...(nextTablet ? { tablet: nextTablet } : {}), ...(nextMobile ? { mobile: nextMobile } : {}) }
            : b.responsive,
          children: nextChild,
        };
      }
      return { ...b, classNames: nextClassNames, children: nextChild };
    });

  return {
    ...project,
    styleClasses: (project.styleClasses || []).filter((c) => c.id !== classId),
    pages: project.pages.map((p) => ({
      ...p,
      blocks: mapBlocks(p.blocks),
      abTest: p.abTest ? { ...p.abTest, blocksB: mapBlocks(p.abTest.blocksB) } : p.abTest,
    })),
  };
}
