"use client";

import { useMemo } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type {
  EditorComponent,
  ResponsiveVisibilityState,
  SiteProject,
} from '@/lib/editor-types';
import {
  getProjectBreakpoints,
} from '@/editor/responsive/breakpoints/breakpoint-engine';
import { BASE_BREAKPOINT_ID } from '@/editor/responsive/types/responsive-types';
import { resolveResponsiveVisibility } from '@/editor/rendering/style-resolver';

function findAncestors(
  blocks: EditorComponent[],
  targetId: string,
  chain: EditorComponent[] = []
): EditorComponent[] | null {
  for (const b of blocks) {
    if (b.id === targetId) return chain;
    if (b.children?.length) {
      const hit = findAncestors(b.children, targetId, [...chain, b]);
      if (hit) return hit;
    }
  }
  return null;
}

export function ResponsiveVisibilityManager({
  project,
  activeBlocks,
  blocks,
  activeBreakpointId,
  locked,
  onSetVisibility,
  onSelectBreakpoint,
}: {
  project: SiteProject;
  activeBlocks: EditorComponent[];
  blocks: EditorComponent[];
  activeBreakpointId: string;
  locked: boolean;
  onSetVisibility: (
    blockIds: string[],
    breakpointId: string,
    visibility: ResponsiveVisibilityState
  ) => void;
  onSelectBreakpoint?: (bpId: string) => void;
}) {
  const breakpoints = useMemo(() => getProjectBreakpoints(project), [project]);
  const tiers = useMemo(
    () => [
      { id: BASE_BREAKPOINT_ID, name: 'Desktop Base' },
      ...breakpoints.map((bp) => ({ id: bp.id, name: bp.name })),
    ],
    [breakpoints]
  );

  const primaryBlock = blocks[0];
  const ancestors = useMemo(
    () => (primaryBlock ? findAncestors(activeBlocks, primaryBlock.id) ?? [] : []),
    [activeBlocks, primaryBlock]
  );

  if (blocks.length === 0) return null;
  const blockIds = blocks.map((b) => b.id);

  return (
    <div className="space-y-2 rounded-lg border border-line bg-surface p-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-ink">
          Responsive Visibility ({blocks.length > 1 ? `${blocks.length} blocks` : primaryBlock.type})
        </span>
        <span className="text-[10px] text-subtle">Cascades Base -&gt; Small</span>
      </div>

      <div className="space-y-1.5">
        {tiers.map((tier) => {
          const visList = blocks.map((b) => resolveResponsiveVisibility(b, tier.id, project));
          const allHidden = visList.every((v) => v.hidden);
          const anyHidden = visList.some((v) => v.hidden);
          const first = visList[0];
          const explicitUniform = visList.every((v) => v.explicit === first.explicit)
            ? first.explicit
            : 'inherit';

          const hiddenByAncestor =
            blocks.length === 1 &&
            ancestors.some((anc) => resolveResponsiveVisibility(anc, tier.id, project).hidden);

          const isActiveTier = tier.id === activeBreakpointId;

          return (
            <div
              key={tier.id}
              className={`rounded border p-1.5 text-[11px] ${
                isActiveTier ? 'border-brand/50 bg-soft/40' : 'border-rule bg-raised/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectBreakpoint?.(tier.id)}
                  className="flex min-w-0 items-center gap-1.5 text-left"
                >
                  {allHidden || hiddenByAncestor ? (
                    <EyeOff className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 shrink-0 text-brand" />
                  )}
                  <span className="truncate font-medium text-ink">{tier.name}</span>
                  <span className="text-[9px] text-subtle">
                    {hiddenByAncestor
                      ? '(Hidden by parent)'
                      : anyHidden && !allHidden
                        ? '(Mixed)'
                        : first.explicit === 'inherit'
                          ? `Inherited (${first.hidden ? 'Hidden' : 'Visible'})`
                          : first.explicit === 'hidden'
                            ? 'Explicit Hide'
                            : 'Explicit Show'}
                  </span>
                </button>

                <div className="flex shrink-0 items-center rounded border border-line bg-surface p-0.5 text-[10px]">
                  {(
                    [
                      ['inherit', 'Inherit'],
                      ['visible', 'Show'],
                      ['hidden', 'Hide'],
                    ] as const
                  ).map(([val, label]) => {
                    const active = explicitUniform === val;
                    // Base layer uses 'inherit' (= Visible) or 'hidden'
                    if (tier.id === BASE_BREAKPOINT_ID && val === 'visible') return null;
                    return (
                      <button
                        key={val}
                        type="button"
                        disabled={locked}
                        onClick={() => onSetVisibility(blockIds, tier.id, val)}
                        className={`rounded px-1.5 py-0.5 ${
                          active
                            ? val === 'hidden'
                              ? 'bg-amber-600 font-medium text-white'
                              : 'bg-brand font-medium text-white'
                            : 'text-subtle hover:text-ink'
                        }`}
                      >
                        {tier.id === BASE_BREAKPOINT_ID && val === 'inherit' ? 'Visible' : label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[10px] leading-relaxed text-subtle">
        Hidden elements stay selectable in Layers. Setting Show on a child cannot reveal it while an ancestor is hidden.
      </p>
    </div>
  );
}
