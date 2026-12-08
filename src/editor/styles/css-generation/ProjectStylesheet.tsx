"use client";

import { useMemo } from 'react';
import type { EditorComponent, PreviewDevice, SiteProject } from '@/lib/editor-types';
import { generateProjectStylesheet } from './css-generator';
import { expandBlockTreeForExport } from '@/editor/components/component-resolver';

export function ProjectStylesheet({
  project,
  blocks,
  scopeSelector = '.cc-site-root',
  includeForcedStates = false,
  activeDevice,
  activeBreakpointId,
  useMediaQueries,
  inlineFallback = false,
}: {
  project: SiteProject;
  blocks: EditorComponent[];
  scopeSelector?: string;
  includeForcedStates?: boolean;
  activeDevice?: PreviewDevice | string;
  activeBreakpointId?: string;
  useMediaQueries?: boolean;
  inlineFallback?: boolean;
}) {
  const css = useMemo(() => {
    const expanded = expandBlockTreeForExport(project, blocks);
    return generateProjectStylesheet(project, expanded, {
      scopeSelector,
      includeForcedStates,
      activeDevice,
      activeBreakpointId,
      useMediaQueries,
      inlineFallback,
    });
  }, [project, blocks, scopeSelector, includeForcedStates, activeDevice, activeBreakpointId, useMediaQueries, inlineFallback]);

  if (!css) return null;
  return <style data-cc-project-styles={project.id} dangerouslySetInnerHTML={{ __html: css }} />;
}
