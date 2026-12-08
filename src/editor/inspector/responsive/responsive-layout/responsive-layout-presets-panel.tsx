"use client";

import { useMemo, useState } from 'react';
import { LayoutGrid, Sparkles } from 'lucide-react';
import type { EditorComponent, SiteProject } from '@/lib/editor-types';
import {
  RESPONSIVE_LAYOUT_PRESETS,
  isPresetApplicableToBlock,
  previewResponsiveLayoutPreset,
} from '@/editor/responsive/presets/layout-presets';

export function ResponsiveLayoutPresetsPanel({
  project,
  block,
  onApplyPreset,
}: {
  project: SiteProject;
  block: EditorComponent;
  onApplyPreset: (presetId: string) => void;
}) {
  const [previewPresetId, setPreviewPresetId] = useState<string | null>(null);

  const applicable = useMemo(
    () => RESPONSIVE_LAYOUT_PRESETS.filter((p) => isPresetApplicableToBlock(p, block.type)),
    [block.type]
  );

  const previewData = useMemo(
    () => (previewPresetId ? previewResponsiveLayoutPreset(project, previewPresetId) : null),
    [previewPresetId, project]
  );

  if (applicable.length === 0) return null;

  return (
    <div className="space-y-2 rounded-lg border border-rule bg-raised/50 p-2">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink">
        <LayoutGrid className="h-3.5 w-3.5 text-brand" />
        <span>Responsive Layout Presets</span>
      </div>

      <div className="grid grid-cols-2 gap-1">
        {applicable.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() =>
              setPreviewPresetId((curr) => (curr === preset.id ? null : preset.id))
            }
            className={`flex flex-col items-start rounded border p-1.5 text-left text-[10px] transition-colors ${
              previewPresetId === preset.id
                ? 'border-brand bg-soft/70 text-ink'
                : 'border-line bg-surface text-ink hover:border-brand/50'
            }`}
          >
            <span className="line-clamp-1 font-medium">{preset.name}</span>
            <span className="line-clamp-1 text-[9px] text-subtle">{preset.targetCategory}</span>
          </button>
        ))}
      </div>

      {previewData?.preset && (
        <div className="space-y-1.5 rounded border border-brand/30 bg-surface p-2 text-[10px]">
          <div className="font-medium text-ink">{previewData.preset.name}</div>
          <p className="text-subtle">{previewData.preset.description}</p>
          <div className="space-y-0.5 border-t border-rule pt-1">
            {previewData.changes.map((ch) => (
              <div key={ch.breakpointId} className="flex items-center justify-between gap-2">
                <span className="font-medium text-brand">{ch.breakpointName}</span>
                <span className="ui-mono truncate text-[9px] text-subtle">
                  {Object.entries(ch.styles)
                    .map(([k, v]) => `${k}: ${String(v)}`)
                    .join(', ')}
                </span>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-1 pt-1">
            <button
              type="button"
              onClick={() => setPreviewPresetId(null)}
              className="rounded border border-line px-2 py-0.5 text-subtle hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onApplyPreset(previewData.preset!.id);
                setPreviewPresetId(null);
              }}
              className="inline-flex items-center gap-1 rounded bg-brand px-2 py-0.5 font-medium text-white"
            >
              <Sparkles className="h-2.5 w-2.5" /> Apply to Block
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
