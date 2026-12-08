"use client";

import { useMemo } from 'react';
import type { EditorComponent, PreviewDevice, SiteProject } from '@/lib/editor-types';
import { generateProjectStylesheet } from './css-generator';

export function ProjectStylesheet({
  project,
  blocks,
  scopeSelector = '.cc-site-root',
  includeForcedStates = false,
  activeDevice,
  inlineFallback = false,
}: {
  project: SiteProject;
  blocks: EditorComponent[];
  scopeSelector?: string;
  includeForcedStates?: boolean;
  activeDevice?: PreviewDevice;
  inlineFallback?: boolean;
}) {
  const css = useMemo(
    () =>
      generateProjectStylesheet(project, blocks, {
        scopeSelector,
        includeForcedStates,
        activeDevice,
        inlineFallback,
      }),
    [project, blocks, scopeSelector, includeForcedStates, activeDevice, inlineFallback]
  );

  if (!css) return null;
  return <style data-cc-project-styles={project.id} dangerouslySetInnerHTML={{ __html: css }} />;
}
