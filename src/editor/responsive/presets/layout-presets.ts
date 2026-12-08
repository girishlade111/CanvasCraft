import type { BlockType, ComponentStyle, ResponsiveBreakpoint, SiteProject } from '@/lib/editor-types';
import { getBlockStyleCapabilities } from '@/editor/styles/registry/css-property-registry';
import {
  getProjectBreakpoints,
  sortBreakpointsDescending,
} from '@/editor/responsive/breakpoints/breakpoint-engine';
import { BASE_BREAKPOINT_ID } from '@/editor/responsive/types/responsive-types';

export interface ResponsiveLayoutPresetDefinition {
  id: string;
  name: string;
  description: string;
  targetCategory: 'container' | 'grid' | 'button' | 'any';
  buildChanges: (
    breakpoints: readonly ResponsiveBreakpoint[]
  ) => Array<{ breakpointId: string; breakpointName: string; styles: ComponentStyle }>;
}

function pickMidAndSmallBreakpoints(breakpoints: readonly ResponsiveBreakpoint[]): {
  mid: ResponsiveBreakpoint | null;
  small: ResponsiveBreakpoint | null;
} {
  const enabled = sortBreakpointsDescending(breakpoints).filter((bp) => bp.enabled !== false);
  if (enabled.length === 0) return { mid: null, small: null };
  if (enabled.length === 1) return { mid: null, small: enabled[0] };
  const small = enabled[enabled.length - 1];
  const mid = enabled.find((bp) => bp.id !== small.id && bp.maxWidth <= 1100) ?? enabled[0];
  return { mid: mid.id === small.id ? null : mid, small };
}

export const RESPONSIVE_LAYOUT_PRESETS: readonly ResponsiveLayoutPresetDefinition[] = [
  {
    id: 'stack-on-mobile',
    name: 'Stack Vertically on Small Screens',
    description: 'Flex row on desktop, stacking cleanly into a vertical column on mobile.',
    targetCategory: 'container',
    buildChanges: (bps) => {
      const { small } = pickMidAndSmallBreakpoints(bps);
      const out: Array<{ breakpointId: string; breakpointName: string; styles: ComponentStyle }> = [
        {
          breakpointId: BASE_BREAKPOINT_ID,
          breakpointName: 'Desktop (Base)',
          styles: { display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: '24px' },
        },
      ];
      if (small) {
        out.push({
          breakpointId: small.id,
          breakpointName: small.name,
          styles: { flexDirection: 'column', gap: '16px' },
        });
      }
      return out;
    },
  },
  {
    id: 'two-to-one-grid',
    name: '2 Columns -> 1 Column',
    description: 'Two equal grid columns on desktop collapsing to one column on small screens.',
    targetCategory: 'grid',
    buildChanges: (bps) => {
      const { small } = pickMidAndSmallBreakpoints(bps);
      const out: Array<{ breakpointId: string; breakpointName: string; styles: ComponentStyle }> = [
        {
          breakpointId: BASE_BREAKPOINT_ID,
          breakpointName: 'Desktop (Base)',
          styles: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' },
        },
      ];
      if (small) {
        out.push({
          breakpointId: small.id,
          breakpointName: small.name,
          styles: { gridTemplateColumns: '1fr', gap: '16px' },
        });
      }
      return out;
    },
  },
  {
    id: 'four-two-one-grid',
    name: '4 Columns -> 2 -> 1',
    description: 'Four columns on desktop, two on tablet-sized screens, and one on mobile.',
    targetCategory: 'grid',
    buildChanges: (bps) => {
      const { mid, small } = pickMidAndSmallBreakpoints(bps);
      const out: Array<{ breakpointId: string; breakpointName: string; styles: ComponentStyle }> = [
        {
          breakpointId: BASE_BREAKPOINT_ID,
          breakpointName: 'Desktop (Base)',
          styles: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '24px' },
        },
      ];
      if (mid) {
        out.push({
          breakpointId: mid.id,
          breakpointName: mid.name,
          styles: { gridTemplateColumns: '1fr 1fr', gap: '20px' },
        });
      }
      if (small) {
        out.push({
          breakpointId: small.id,
          breakpointName: small.name,
          styles: { gridTemplateColumns: '1fr', gap: '16px' },
        });
      }
      return out;
    },
  },
  {
    id: 'three-to-one-cards',
    name: '3-Column Card Grid -> 1 Column',
    description: 'Balanced three-column card grid stacking cleanly on small screens.',
    targetCategory: 'grid',
    buildChanges: (bps) => {
      const { small } = pickMidAndSmallBreakpoints(bps);
      const out: Array<{ breakpointId: string; breakpointName: string; styles: ComponentStyle }> = [
        {
          breakpointId: BASE_BREAKPOINT_ID,
          breakpointName: 'Desktop (Base)',
          styles: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '20px' },
        },
      ];
      if (small) {
        out.push({
          breakpointId: small.id,
          breakpointName: small.name,
          styles: { gridTemplateColumns: '1fr', gap: '16px' },
        });
      }
      return out;
    },
  },
  {
    id: 'sidebar-to-stack',
    name: 'Sidebar Layout -> Stacked',
    description: '260px sidebar + fluid main column collapsing to a single stack on tablet/mobile.',
    targetCategory: 'grid',
    buildChanges: (bps) => {
      const { mid, small } = pickMidAndSmallBreakpoints(bps);
      const stackTarget = mid ?? small;
      const out: Array<{ breakpointId: string; breakpointName: string; styles: ComponentStyle }> = [
        {
          breakpointId: BASE_BREAKPOINT_ID,
          breakpointName: 'Desktop (Base)',
          styles: { display: 'grid', gridTemplateColumns: '260px 1fr', gap: '28px', alignItems: 'start' },
        },
      ];
      if (stackTarget) {
        out.push({
          breakpointId: stackTarget.id,
          breakpointName: stackTarget.name,
          styles: { gridTemplateColumns: '1fr', gap: '20px' },
        });
      }
      return out;
    },
  },
  {
    id: 'responsive-media-split',
    name: 'Split Media & Content Section',
    description: 'Centered 50/50 split layout on desktop collapsing to single column on mobile.',
    targetCategory: 'grid',
    buildChanges: (bps) => {
      const { small } = pickMidAndSmallBreakpoints(bps);
      const out: Array<{ breakpointId: string; breakpointName: string; styles: ComponentStyle }> = [
        {
          breakpointId: BASE_BREAKPOINT_ID,
          breakpointName: 'Desktop (Base)',
          styles: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '32px', alignItems: 'center' },
        },
      ];
      if (small) {
        out.push({
          breakpointId: small.id,
          breakpointName: small.name,
          styles: { gridTemplateColumns: '1fr', gap: '20px' },
        });
      }
      return out;
    },
  },
  {
    id: 'full-width-mobile-btn',
    name: 'Full-Width Mobile Action',
    description: 'Auto-width button on desktop expanding to 100% width on mobile.',
    targetCategory: 'button',
    buildChanges: (bps) => {
      const { small } = pickMidAndSmallBreakpoints(bps);
      const out: Array<{ breakpointId: string; breakpointName: string; styles: ComponentStyle }> = [
        {
          breakpointId: BASE_BREAKPOINT_ID,
          breakpointName: 'Desktop (Base)',
          styles: { width: 'auto' },
        },
      ];
      if (small) {
        out.push({
          breakpointId: small.id,
          breakpointName: small.name,
          styles: { width: '100%' },
        });
      }
      return out;
    },
  },
  {
    id: 'fluid-section-spacing',
    name: 'Fluid Section Spacing',
    description: 'Applies validated clamp() padding across all viewports without extra breakpoints.',
    targetCategory: 'any',
    buildChanges: () => [
      {
        breakpointId: BASE_BREAKPOINT_ID,
        breakpointName: 'Desktop (Base)',
        styles: {
          paddingTop: 'clamp(32px, 6vw, 88px)',
          paddingBottom: 'clamp(32px, 6vw, 88px)',
          paddingLeft: 'clamp(16px, 4vw, 48px)',
          paddingRight: 'clamp(16px, 4vw, 48px)',
        },
      },
    ],
  },
];

export function isPresetApplicableToBlock(
  preset: ResponsiveLayoutPresetDefinition,
  blockType: BlockType
): boolean {
  const caps = getBlockStyleCapabilities(blockType);
  if (preset.targetCategory === 'any') return true;
  if (preset.targetCategory === 'container' || preset.targetCategory === 'grid') {
    return caps.supportsContainerLayout || caps.supportsDisplay;
  }
  if (preset.targetCategory === 'button') {
    return blockType === 'Button' || blockType === 'Popup' || caps.supportsDisplay;
  }
  return true;
}

export function previewResponsiveLayoutPreset(
  project: SiteProject,
  presetId: string
): {
  preset: ResponsiveLayoutPresetDefinition | null;
  changes: Array<{ breakpointId: string; breakpointName: string; styles: ComponentStyle }>;
} {
  const preset = RESPONSIVE_LAYOUT_PRESETS.find((p) => p.id === presetId) ?? null;
  if (!preset) return { preset: null, changes: [] };
  const bps = getProjectBreakpoints(project);
  return { preset, changes: preset.buildChanges(bps) };
}
