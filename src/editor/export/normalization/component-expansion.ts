import type {
  EditorComponent,
  GlobalComponentAssignment,
  SitePage,
  SiteProject,
} from '@/lib/editor-types';
import { safeCssId } from '@/lib/sanitize';
import { applyLanguageToBlock } from '@/lib/translator';
import {
  getActiveGlobalAssignmentsForPage,
  makeGlobalVirtualInstance,
  resolveComponentInstance,
} from '@/editor/components/component-resolver';
import { MAX_COMPONENT_DEPTH } from '@/editor/components/component-security';
import type { ExportDiagnostic, ExportNode } from '../core/export-types';

export const MAX_EXPORT_EXPANDED_NODES = 15000;

export interface ExpandedPageTreeResult {
  nodes: ExportNode[];
  expandedEditorBlocks: EditorComponent[];
  diagnostics: ExportDiagnostic[];
  nodeCount: number;
  limitExceeded: boolean;
  excludedGlobalRoles: string[];
}

function claimUniqueOutputId(rawId: string, usedIds: Set<string>): string {
  const base = safeCssId(rawId, 'blk');
  if (!usedIds.has(base)) {
    usedIds.add(base);
    return base;
  }
  let suffix = 2;
  while (usedIds.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  const unique = `${base}-${suffix}`;
  usedIds.add(unique);
  return unique;
}

/**
 * Expands a page's effective blocks (including global component assignments,
 * localized translations, ComponentInstance definitions, variants, property bindings,
 * node overrides, and slots) into deterministic ExportNodes + matching EditorComponent[]
 * for shared stylesheet generation.
 */
export function expandPageTreeForExport(
  project: SiteProject,
  page: SitePage,
  lang: string,
  opts: {
    sharedNodeCounter?: { count: number };
  } = {}
): ExpandedPageTreeResult {
  const diagnostics: ExportDiagnostic[] = [];
  const nodeCounter = opts.sharedNodeCounter ?? { count: 0 };
  const usedIds = new Set<string>();
  let limitExceeded = false;

  const allAssignments = (project.globals?.globalAssignments || []).filter((a) => a.enabled);
  const excludedGlobalRoles = Array.from(
    new Set(
      allAssignments
        .filter((a) => (a.excludedPageIds || []).includes(page.id))
        .map((a) => a.role)
    )
  );

  const activeGlobals = getActiveGlobalAssignmentsForPage(project, page.id);
  const hasDef = (defId: string) =>
    (project.componentDefinitions || []).some((d) => d.id === defId);

  const preGlobals: EditorComponent[] = [
    ...activeGlobals.announcements,
    ...activeGlobals.headers,
  ]
    .filter((a) => {
      if (!hasDef(a.componentId)) {
        diagnostics.push({
          code: 'GLOBAL_MISSING_COMPONENT_DEF',
          severity: 'warning',
          message: `Global ${a.role} assignment "${a.id}" references missing component definition "${a.componentId}".`,
          affectedPageId: page.id,
          affectedPageName: page.name,
          recommendedAction: 'Re-assign or remove the broken global component in Global Components.',
        });
        return false;
      }
      return true;
    })
    .map((a) => makeGlobalVirtualInstance(a, page.id));

  const postGlobals: EditorComponent[] = [
    ...activeGlobals.sections,
    ...activeGlobals.footers,
  ]
    .filter((a) => {
      if (!hasDef(a.componentId)) {
        diagnostics.push({
          code: 'GLOBAL_MISSING_COMPONENT_DEF',
          severity: 'warning',
          message: `Global ${a.role} assignment "${a.id}" references missing component definition "${a.componentId}".`,
          affectedPageId: page.id,
          affectedPageName: page.name,
          recommendedAction: 'Re-assign or remove the broken global component in Global Components.',
        });
        return false;
      }
      return true;
    })
    .map((a) => makeGlobalVirtualInstance(a, page.id));

  // Legacy globals fallback when globalAssignments hasn't superseded headerBlock/footerBlock
  const legacyPre: EditorComponent[] =
    activeGlobals.headers.length === 0 && project.globals?.headerBlock
      ? [project.globals.headerBlock]
      : [];
  const legacyPost: EditorComponent[] =
    activeGlobals.footers.length === 0 && project.globals?.footerBlock
      ? [project.globals.footerBlock]
      : [];

  const effectiveSourceBlocks = [
    ...preGlobals,
    ...legacyPre,
    ...(page.blocks || []),
    ...postGlobals,
    ...legacyPost,
  ].map((b) => applyLanguageToBlock(b, project, lang));

  const expandList = (
    blocks: readonly EditorComponent[],
    depth: number,
    visitedDefs: Set<string>,
    instanceCtx?: { instanceId: string; definitionId: string }
  ): { nodes: ExportNode[]; editorMirror: EditorComponent[] } => {
    if (depth > MAX_COMPONENT_DEPTH + 20) {
      diagnostics.push({
        code: 'EXPANSION_MAX_DEPTH',
        severity: 'error',
        message: `Maximum component nesting depth exceeded on page "${page.name}".`,
        affectedPageId: page.id,
        affectedPageName: page.name,
        recommendedAction: 'Flatten deeply nested containers or component instances.',
      });
      return { nodes: [], editorMirror: [] };
    }

    const nodes: ExportNode[] = [];
    const editorMirror: EditorComponent[] = [];

    for (const block of blocks) {
      if (nodeCounter.count >= MAX_EXPORT_EXPANDED_NODES) {
        if (!limitExceeded) {
          limitExceeded = true;
          diagnostics.push({
            code: 'EXPANSION_NODE_LIMIT_EXCEEDED',
            severity: 'error',
            message: `Expanded export node count exceeded the safety cap (${MAX_EXPORT_EXPANDED_NODES} nodes). Export cannot truncate content silently.`,
            affectedPageId: page.id,
            affectedPageName: page.name,
            affectedBlockId: block.id,
            affectedBlockType: block.type,
            recommendedAction: 'Reduce repeated deeply nested component instances or export fewer pages per bundle.',
          });
        }
        break;
      }

      if (block.type === 'ComponentInstance') {
        const ref = block.componentInstance;
        const defId = ref?.definitionId || '';
        const res = resolveComponentInstance(project, block, {
          depth,
          visitedDefIds: visitedDefs,
        });

        if (res.missingDefinition) {
          diagnostics.push({
            code: 'COMPONENT_MISSING_DEFINITION',
            severity: 'warning',
            message: `Component instance "${block.id}" on page "${page.name}" references missing definition "${defId}".`,
            affectedPageId: page.id,
            affectedPageName: page.name,
            affectedBlockId: block.id,
            affectedBlockType: 'ComponentInstance',
            recommendedAction: 'Restore the component definition or detach the broken instance.',
          });
          continue;
        }
        if (res.cycleDetected) {
          diagnostics.push({
            code: 'COMPONENT_CYCLE_DETECTED',
            severity: 'error',
            message: `Circular component dependency detected involving definition "${defId}" on page "${page.name}".`,
            affectedPageId: page.id,
            affectedPageName: page.name,
            affectedBlockId: block.id,
            affectedBlockType: 'ComponentInstance',
            recommendedAction: 'Remove the recursive ComponentInstance from the component definition.',
          });
          continue;
        }
        if (res.depthExceeded || res.nodeLimitExceeded) {
          diagnostics.push({
            code: 'COMPONENT_EXPANSION_BOUND',
            severity: 'error',
            message: `Component instance "${block.id}" exceeded expansion safety bounds.`,
            affectedPageId: page.id,
            affectedPageName: page.name,
            affectedBlockId: block.id,
            affectedBlockType: 'ComponentInstance',
          });
          continue;
        }

        if (ref?.selectedVariantId && res.definition && !res.definition.variants?.some((v) => v.id === ref.selectedVariantId)) {
          diagnostics.push({
            code: 'COMPONENT_INVALID_VARIANT',
            severity: 'warning',
            message: `Component instance "${block.id}" references missing variant "${ref.selectedVariantId}"; fell back to base/default variant.`,
            affectedPageId: page.id,
            affectedPageName: page.name,
            affectedBlockId: block.id,
            affectedBlockType: 'ComponentInstance',
          });
        }

        const nextVisited = new Set(visitedDefs);
        if (defId) nextVisited.add(defId);
        const localizedResolved = res.blocks.map((rb) => applyLanguageToBlock(rb, project, lang));
        const sub = expandList(localizedResolved, depth + 1, nextVisited, {
          instanceId: block.id,
          definitionId: defId,
        });
        nodes.push(...sub.nodes);
        editorMirror.push(...sub.editorMirror);
        continue;
      }

      nodeCounter.count += 1;
      const outputId = claimUniqueOutputId(block.id, usedIds);
      const childExp = block.children?.length
        ? expandList(block.children, depth + 1, visitedDefs, instanceCtx)
        : { nodes: [], editorMirror: [] };

      const clonedProps = structuredClone((block.props || {}) as Record<string, unknown>);
      const clonedStyles = structuredClone(block.styles || {});

      const exportNode: ExportNode = {
        outputId,
        sourceBlockId: block.id,
        sourceComponentDefId: instanceCtx?.definitionId,
        sourceInstanceId: instanceCtx?.instanceId,
        sourcePageId: page.id,
        type: block.type,
        props: clonedProps,
        styles: clonedStyles,
        responsive: block.responsive ? structuredClone(block.responsive) : undefined,
        classNames: block.classNames ? [...block.classNames] : undefined,
        stateStyles: block.stateStyles ? structuredClone(block.stateStyles) : undefined,
        animation: block.animation ? structuredClone(block.animation) : undefined,
        cssAnimation: block.cssAnimation ? structuredClone(block.cssAnimation) : undefined,
        responsiveAnimation: block.responsiveAnimation ? structuredClone(block.responsiveAnimation) : undefined,
        responsiveMedia: block.responsiveMedia ? structuredClone(block.responsiveMedia) : undefined,
        responsiveVisibility: block.responsiveVisibility ? structuredClone(block.responsiveVisibility) : undefined,
        hiddenOnDesktop: block.hiddenOnDesktop,
        hiddenOnTablet: block.hiddenOnTablet,
        hiddenOnMobile: block.hiddenOnMobile,
        children: childExp.nodes,
      };

      const mirrorBlock: EditorComponent = {
        ...structuredClone(block),
        id: outputId,
        props: clonedProps,
        styles: clonedStyles,
        children: childExp.editorMirror,
      };

      nodes.push(exportNode);
      editorMirror.push(mirrorBlock);
    }

    return { nodes, editorMirror };
  };

  const expanded = expandList(effectiveSourceBlocks, 0, new Set<string>());

  return {
    nodes: expanded.nodes,
    expandedEditorBlocks: expanded.editorMirror,
    diagnostics,
    nodeCount: nodeCounter.count,
    limitExceeded,
    excludedGlobalRoles,
  };
}

/**
 * Checks whether global assignments are uniform across all included pages
 * (so Next.js can safely place them in a shared layout/shell vs per-page composition).
 */
export function areGlobalAssignmentsUniform(
  assignments: readonly GlobalComponentAssignment[],
  includedPageIds: readonly string[]
): boolean {
  if (assignments.length === 0 || includedPageIds.length <= 1) return true;
  const pageIdSet = new Set(includedPageIds);
  for (const a of assignments) {
    if (!a.enabled) continue;
    const excludedIncluded = (a.excludedPageIds || []).filter((id) => pageIdSet.has(id));
    if (excludedIncluded.length > 0 && excludedIncluded.length < includedPageIds.length) {
      return false;
    }
  }
  return true;
}
