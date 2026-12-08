"use client";

import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { EditorComponent, SiteProject } from '@/lib/editor-types';
import {
  getProjectBreakpoints,
  isBaseBreakpointId,
} from '@/editor/responsive/breakpoints/breakpoint-engine';
import { BASE_BREAKPOINT_ID } from '@/editor/responsive/types/responsive-types';
import {
  resolveBlockStyleSource,
  resolveResponsiveStyles,
} from '@/editor/rendering/style-resolver';
import { getCssPropertyDef } from '@/editor/styles/registry/css-property-registry';
import type { StylePseudoState, StyleRecord } from '@/editor/styles/types/style-types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function BreakpointComparisonModal({
  open,
  onOpenChange,
  project,
  block,
  activeBreakpointId,
  pseudoState,
  onNavigateBreakpoint,
  onResetPropertyAtBreakpoint,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: SiteProject;
  block: EditorComponent;
  activeBreakpointId: string;
  pseudoState: StylePseudoState;
  onNavigateBreakpoint: (bpId: string) => void;
  onResetPropertyAtBreakpoint: (propKey: string, bpId: string) => void;
}) {
  const [onlyOverrides, setOnlyOverrides] = useState(false);
  const [search, setSearch] = useState('');

  const breakpoints = useMemo(() => getProjectBreakpoints(project), [project]);
  const columns = useMemo(
    () => [
      { id: BASE_BREAKPOINT_ID, name: 'Base', thresholdLabel: 'All' },
      ...breakpoints.map((bp) => ({
        id: bp.id,
        name: bp.name,
        thresholdLabel: `<= ${bp.maxWidth}px`,
      })),
    ],
    [breakpoints]
  );

  const propKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const col of columns) {
      const resolved = resolveResponsiveStyles(block, col.id, project, pseudoState) as StyleRecord;
      for (const [k, v] of Object.entries(resolved)) {
        if (v !== undefined && v !== null && v !== '') keys.add(k);
      }
    }
    return Array.from(keys).sort((a, b) => a.localeCompare(b));
  }, [block, columns, project, pseudoState]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return propKeys
      .map((propKey) => {
        const def = getCssPropertyDef(propKey);
        const label = def?.label || propKey;
        const cells = columns.map((col) => {
          const src = resolveBlockStyleSource(block, propKey, col.id, project, pseudoState);
          const isExplicit =
            isBaseBreakpointId(col.id)
              ? src.source === 'local' || (src.source === 'state' && !src.inheritedFrom)
              : src.isDeviceOverride;
          return {
            bpId: col.id,
            value: src.authoredValue !== undefined ? String(src.authoredValue) : src.value !== undefined ? String(src.value) : '',
            resolvedValue: src.value !== undefined ? String(src.value) : '',
            sourceLabel: src.sourceLabel,
            inheritedFrom: src.inheritedFrom,
            isExplicit,
          };
        });
        const hasAnyOverride = cells.some((c, i) => i > 0 && c.isExplicit);
        return { propKey, label, cells, hasAnyOverride };
      })
      .filter((row) => {
        if (onlyOverrides && !row.hasAnyOverride) return false;
        if (q && !row.label.toLowerCase().includes(q) && !row.propKey.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      });
  }, [block, columns, onlyOverrides, project, propKeys, pseudoState, search]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="text-[15px]">
            Breakpoint Style Comparison ({block.type}{pseudoState !== 'normal' ? ` :${pseudoState}` : ''})
          </DialogTitle>
          <DialogDescription className="text-[12px]">
            Compare explicit breakpoint overrides against inherited values. Click any breakpoint header to navigate to it.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter properties..."
            className="h-7 w-56 rounded border border-line bg-surface px-2 text-[11px] outline-none focus:border-brand"
          />
          <label className="flex items-center gap-1.5 text-[11px] text-ink">
            <input
              type="checkbox"
              checked={onlyOverrides}
              onChange={(e) => setOnlyOverrides(e.target.checked)}
            />
            Show only breakpoint-overridden properties
          </label>
        </div>

        <div className="max-h-[60vh] overflow-auto rounded-lg border border-line">
          {rows.length === 0 ? (
            <div className="p-6 text-center text-[12px] text-subtle">
              No matching authored styles across breakpoints.
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-[11px]">
              <thead className="sticky top-0 bg-raised">
                <tr className="border-b border-line">
                  <th className="px-3 py-2 font-medium text-ink">Property</th>
                  {columns.map((col) => (
                    <th key={col.id} className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateBreakpoint(col.id);
                          onOpenChange(false);
                        }}
                        className={`text-left hover:underline ${
                          col.id === activeBreakpointId ? 'font-semibold text-brand' : 'font-medium text-ink'
                        }`}
                      >
                        <div>{col.name}</div>
                        <div className="text-[9px] font-normal text-subtle">{col.thresholdLabel}</div>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {rows.map((row) => (
                  <tr key={row.propKey} className="hover:bg-raised/40">
                    <td className="px-3 py-1.5 font-medium text-ink">
                      <div>{row.label}</div>
                      <div className="ui-mono text-[9px] text-subtle">{row.propKey}</div>
                    </td>
                    {row.cells.map((cell) => (
                      <td key={cell.bpId} className="px-3 py-1.5 align-top">
                        {cell.value ? (
                          <div className="flex items-start justify-between gap-1">
                            <div>
                              <span
                                className={`ui-mono ${
                                  cell.isExplicit ? 'font-semibold text-amber-800' : 'text-subtle'
                                }`}
                              >
                                {cell.value}
                              </span>
                              <div className="text-[9px] text-subtle">
                                {cell.isExplicit
                                  ? 'Override'
                                  : cell.inheritedFrom
                                    ? `Inherited (${cell.inheritedFrom})`
                                    : cell.sourceLabel}
                              </div>
                            </div>
                            {cell.isExplicit && !isBaseBreakpointId(cell.bpId) && (
                              <button
                                type="button"
                                title={`Reset ${row.label} at ${cell.bpId}`}
                                onClick={() => onResetPropertyAtBreakpoint(row.propKey, cell.bpId)}
                                className="rounded p-0.5 text-subtle hover:bg-raised hover:text-negative"
                              >
                                <RotateCcw className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-subtle/60">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
