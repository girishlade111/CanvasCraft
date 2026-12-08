import type { EditorComponent, SiteProject } from '@/lib/editor-types';
import type {
  ResponsiveDiagnostic,
  ResponsiveDiagnosticsReport,
} from '@/editor/responsive/types/responsive-types';
import {
  getBreakpointLabel,
  getProjectBreakpoints,
} from '@/editor/responsive/breakpoints/breakpoint-engine';
import { resolveResponsiveStyles } from '@/editor/rendering/style-resolver';
import { parseGridTracks } from '@/editor/styles/validation/style-validator';

const MAX_DIAGNOSTICS = 80;

function flattenBlocksWithParents(
  blocks: EditorComponent[],
  parent: EditorComponent | null = null
): Array<{ block: EditorComponent; parent: EditorComponent | null }> {
  const out: Array<{ block: EditorComponent; parent: EditorComponent | null }> = [];
  for (const b of blocks) {
    out.push({ block: b, parent });
    if (b.children?.length) {
      out.push(...flattenBlocksWithParents(b.children, b));
    }
  }
  return out;
}

function isIntentionalHorizontalScroller(el: HTMLElement, style: CSSStyleDeclaration): boolean {
  if (el.closest('.cc-carousel')) return true;
  const ox = style.overflowX;
  return ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip';
}

function isInsideClippedAncestor(el: HTMLElement, stopAt: HTMLElement): boolean {
  let curr = el.parentElement;
  while (curr && curr !== stopAt) {
    const cs = window.getComputedStyle(curr);
    if (cs.overflowX === 'hidden' || cs.overflowX === 'clip') return true;
    curr = curr.parentElement;
  }
  return false;
}

/**
 * Inspects rendered DOM geometry & computed styles inside an isolated iframe or
 * preview document, plus structural Grid placement checks, to produce bounded
 * evidence-backed responsive diagnostics without mutating the document.
 */
export function scanRenderedResponsiveDiagnostics(opts: {
  doc: Document;
  rootEl: HTMLElement;
  project: SiteProject;
  blocks: EditorComponent[];
  breakpointId: string;
  viewportWidth: number;
  viewportHeight: number;
}): ResponsiveDiagnosticsReport {
  const { doc, rootEl, project, blocks, breakpointId, viewportWidth, viewportHeight } = opts;
  const breakpoints = getProjectBreakpoints(project);
  const breakpointName = getBreakpointLabel(breakpoints, breakpointId);
  const diagnostics: ResponsiveDiagnostic[] = [];

  const pushDiag = (d: ResponsiveDiagnostic) => {
    if (diagnostics.length < MAX_DIAGNOSTICS) {
      diagnostics.push(d);
    }
  };

  const docEl = doc.documentElement;
  const clientW = Math.round(docEl?.clientWidth || viewportWidth);
  const scrollW = Math.round(Math.max(docEl?.scrollWidth || 0, doc.body?.scrollWidth || 0, clientW));
  const hasGlobalOverflow = scrollW > clientW + 1;

  if (hasGlobalOverflow) {
    pushDiag({
      id: `global-overflow-${breakpointId}`,
      severity: 'error',
      category: 'overflow',
      breakpointId,
      breakpointName,
      viewportWidth,
      title: `Horizontal page overflow (+${scrollW - clientW}px)`,
      description: `Document scrollWidth (${scrollW}px) exceeds viewport clientWidth (${clientW}px).`,
      evidence: `documentElement.scrollWidth=${scrollW}px, clientWidth=${clientW}px`,
      suggestion: 'Inspect blocks extending past the right viewport edge and adjust width, maxWidth, or grid tracks instead of hiding overflow globally.',
      classification: 'measured',
    });
  }

  const blockEntries = flattenBlocksWithParents(blocks);
  const blockMap = new Map(blockEntries.map((e) => [e.block.id, e]));

  // DOM-based checks per rendered block
  const blockEls = rootEl.querySelectorAll<HTMLElement>('[data-cc-block-id]');
  blockEls.forEach((node) => {
    const blockId = node.getAttribute('data-cc-block-id');
    if (!blockId) return;
    const entry = blockMap.get(blockId);
    const blockLabel = entry ? `${entry.block.type} (${blockId.slice(0, 10)})` : blockId;

    const cs = window.getComputedStyle(node);
    if (cs.display === 'none') return;

    const innerRoot = (node.querySelector<HTMLElement>(':scope > [data-cc-block-root] > *') ?? node);
    const innerCs = innerRoot !== node ? window.getComputedStyle(innerRoot) : cs;
    const rect = innerRoot.getBoundingClientRect();

    // 1. Viewport bleed / horizontal overflow offender
    if (rect.width > 0 && (rect.right > clientW + 1.5 || rect.left < -1.5)) {
      if (!isInsideClippedAncestor(innerRoot, rootEl)) {
        const intentional = isIntentionalHorizontalScroller(innerRoot, innerCs);
        pushDiag({
          id: `overflow-${blockId}-${breakpointId}`,
          severity: intentional ? 'info' : 'error',
          category: 'overflow',
          breakpointId,
          breakpointName,
          viewportWidth,
          blockId,
          blockLabel,
          title: intentional
            ? `${entry?.block.type || 'Block'} has scrollable horizontal content`
            : `${entry?.block.type || 'Block'} overflows viewport width`,
          description: intentional
            ? 'Element exceeds container bounds inside an explicit horizontal scroll or carousel region.'
            : `Rendered bounding box (${Math.round(rect.left)}..${Math.round(rect.right)}px) extends beyond ${clientW}px viewport.`,
          evidence: `rect.width=${Math.round(rect.width)}px, rect.right=${Math.round(rect.right)}px, viewport=${clientW}px`,
          suggestion: intentional
            ? 'Confirm horizontal scroll behavior is intentional on narrow screens.'
            : 'Set width: 100% or maxWidth: 100%, or reduce fixed pixel widths/grid columns at this breakpoint.',
          classification: 'measured',
        });
      }
    }

    // 2. Parent width overflow
    const parentEl = node.parentElement;
    if (parentEl && parentEl !== rootEl) {
      const parentRect = parentEl.getBoundingClientRect();
      const parentCs = window.getComputedStyle(parentEl);
      if (
        parentRect.width > 0 &&
        rect.width > parentRect.width + 2 &&
        !isIntentionalHorizontalScroller(parentEl, parentCs)
      ) {
        pushDiag({
          id: `parent-overflow-${blockId}-${breakpointId}`,
          severity: 'warning',
          category: 'overflow',
          breakpointId,
          breakpointName,
          viewportWidth,
          blockId,
          blockLabel,
          title: `${entry?.block.type || 'Block'} is wider than its parent container`,
          description: `Element width (${Math.round(rect.width)}px) exceeds parent width (${Math.round(parentRect.width)}px).`,
          evidence: `element=${Math.round(rect.width)}px, parent=${Math.round(parentRect.width)}px`,
          suggestion: 'Use max-width: 100% or min-width: 0 on grid/flex children.',
          classification: 'measured',
        });
      }
    }

    // 3. Potential text/content clipping inside fixed/overflow-hidden boxes
    const hasClipOverflow =
      innerCs.overflow === 'hidden' ||
      innerCs.overflowX === 'hidden' ||
      innerCs.overflowY === 'hidden' ||
      innerCs.textOverflow === 'ellipsis';
    if (
      hasClipOverflow &&
      (innerRoot.scrollWidth > innerRoot.clientWidth + 2 ||
        innerRoot.scrollHeight > innerRoot.clientHeight + 2)
    ) {
      pushDiag({
        id: `clip-${blockId}-${breakpointId}`,
        severity: 'warning',
        category: 'clipping',
        breakpointId,
        breakpointName,
        viewportWidth,
        blockId,
        blockLabel,
        title: `Content may be clipped in ${entry?.block.type || 'Block'}`,
        description: 'Scrollable content exceeds visible box dimensions with overflow clipping active.',
        evidence: `scroll=${innerRoot.scrollWidth}x${innerRoot.scrollHeight}, client=${innerRoot.clientWidth}x${innerRoot.clientHeight}`,
        suggestion: 'Switch fixed height to min-height or auto, or adjust font-size / padding for this breakpoint.',
        classification: 'measured',
      });
    }

    // 4. Image alt text check
    const imgs = innerRoot.querySelectorAll<HTMLImageElement>('img');
    imgs.forEach((img, idx) => {
      const src = img.getAttribute('src') || '';
      const alt = (img.getAttribute('alt') || '').trim();
      if (src && !alt) {
        pushDiag({
          id: `img-alt-${blockId}-${idx}`,
          severity: 'warning',
          category: 'accessibility',
          breakpointId,
          breakpointName,
          viewportWidth,
          blockId,
          blockLabel,
          title: `Image missing descriptive alt text`,
          description: 'Rendered <img> element has an empty or missing alt attribute.',
          evidence: `src="${src.slice(0, 60)}"`,
          suggestion: 'Add concise alt text in the Block Content tab (use "" only for purely decorative images).',
          classification: 'measured',
        });
      }
    });

    // 5. Interactive target size heuristic (< 24x24 CSS px per WCAG 2.5.8 baseline)
    const interactiveEls = innerRoot.querySelectorAll<HTMLElement>('a[href], button, input:not([type="hidden"]), select, textarea');
    for (let i = 0; i < interactiveEls.length; i += 1) {
      const target = interactiveEls[i];
      const tr = target.getBoundingClientRect();
      if (tr.width > 0 && tr.height > 0 && (tr.width < 24 || tr.height < 24)) {
        pushDiag({
          id: `target-size-${blockId}-${i}-${breakpointId}`,
          severity: 'warning',
          category: 'accessibility',
          breakpointId,
          breakpointName,
          viewportWidth,
          blockId,
          blockLabel,
          title: `Small interactive target (${Math.round(tr.width)}x${Math.round(tr.height)}px)`,
          description: 'Interactive control is smaller than 24x24 CSS pixels (heuristic target-size check; not a full WCAG audit).',
          evidence: `tag=<${target.tagName.toLowerCase()}>, box=${Math.round(tr.width)}x${Math.round(tr.height)}px`,
          suggestion: 'Increase padding, min-height, or line-height so touch and pointer targets are at least 24x24px (44x44px recommended).',
          classification: 'heuristic',
        });
        break; // At most one target-size warning per block to avoid noise
      }
    }

    // 6. Fixed element overlap heuristic
    if (innerCs.position === 'fixed' && rect.height > 0 && rect.height > viewportHeight * 0.35) {
      pushDiag({
        id: `fixed-cover-${blockId}-${breakpointId}`,
        severity: 'warning',
        category: 'layout',
        breakpointId,
        breakpointName,
        viewportWidth,
        blockId,
        blockLabel,
        title: `Large fixed-position element (${Math.round(rect.height)}px tall)`,
        description: 'Fixed element covers more than 35% of the current viewport height and may obscure scrolling content.',
        evidence: `position=fixed, height=${Math.round(rect.height)}px of ${viewportHeight}px`,
        suggestion: 'Consider switching position to relative/static or reducing height at this breakpoint.',
        classification: 'heuristic',
      });
    }
  });

  // 7. Structural Grid child placement compatibility check at active breakpoint
  for (const { block, parent } of blockEntries) {
    if (!parent) continue;
    const parentResolved = resolveResponsiveStyles(parent, breakpointId, project);
    const parentDisplay = String(
      parentResolved.display ||
        (parent.type === 'Grid' || parent.type === 'Columns' ? 'grid' : 'block')
    );
    if (parentDisplay !== 'grid' && parentDisplay !== 'inline-grid') continue;

    const rawCols = String(
      parentResolved.gridTemplateColumns ||
        (parent.type === 'Grid'
          ? `repeat(${Number(parent.props.columns) || 3}, minmax(0, 1fr))`
          : parent.type === 'Columns'
            ? '1fr 1fr'
            : '')
    );
    const tracks = parseGridTracks(rawCols);
    // Skip dynamic auto-fit/auto-fill repeat tracks
    const hasAutoRepeat = /repeat\(\s*(?:auto-fit|auto-fill)/i.test(rawCols);
    if (hasAutoRepeat || tracks.length === 0) continue;

    const colCount = tracks.length;
    const childResolved = resolveResponsiveStyles(block, breakpointId, project);
    const colStart = String(childResolved.gridColumnStart || '');
    const colEnd = String(childResolved.gridColumnEnd || '');
    const spanMatch = /^span\s+(\d+)$/i.exec(colEnd) || /^span\s+(\d+)$/i.exec(colStart);
    const startNum = /^\d+$/.test(colStart) ? Number(colStart) : null;

    if (spanMatch && Number(spanMatch[1]) > colCount) {
      pushDiag({
        id: `grid-span-${block.id}-${breakpointId}`,
        severity: 'warning',
        category: 'grid',
        breakpointId,
        breakpointName,
        viewportWidth,
        blockId: block.id,
        blockLabel: `${block.type} (${block.id.slice(0, 10)})`,
        title: `Grid child spans ${spanMatch[1]} columns in a ${colCount}-column grid`,
        description: `Explicit "${spanMatch[0]}" exceeds the ${colCount} track(s) defined on parent ${parent.type} at ${breakpointName}, creating implicit overflow tracks.`,
        evidence: `gridColumn="${colStart} / ${colEnd}", parent tracks=${colCount}`,
        suggestion: `Override gridColumnEnd to "span ${colCount}" or "auto" at ${breakpointName}.`,
        classification: 'measured',
      });
    } else if (startNum !== null && startNum > colCount) {
      pushDiag({
        id: `grid-start-${block.id}-${breakpointId}`,
        severity: 'warning',
        category: 'grid',
        breakpointId,
        breakpointName,
        viewportWidth,
        blockId: block.id,
        blockLabel: `${block.type} (${block.id.slice(0, 10)})`,
        title: `Grid child starts at column ${startNum} beyond ${colCount}-column grid`,
        description: `Explicit column start ${startNum} forces an implicit column track at ${breakpointName}.`,
        evidence: `gridColumnStart=${startNum}, parent tracks=${colCount}`,
        suggestion: `Reset gridColumnStart to "auto" or within 1..${colCount} at ${breakpointName}.`,
        classification: 'measured',
      });
    }
  }

  const counts = {
    error: diagnostics.filter((d) => d.severity === 'error').length,
    warning: diagnostics.filter((d) => d.severity === 'warning').length,
    info: diagnostics.filter((d) => d.severity === 'info').length,
  };

  return {
    scannedAt: Date.now(),
    viewportWidth,
    viewportHeight,
    breakpointId,
    breakpointName,
    documentScrollWidth: scrollW,
    documentClientWidth: clientW,
    hasGlobalOverflow,
    diagnostics,
    counts,
  };
}
