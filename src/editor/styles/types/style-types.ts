import type { CSSProperties } from 'react';

export type StylePseudoState =
  | 'normal'
  | 'hover'
  | 'focus'
  | 'focus-visible'
  | 'active'
  | 'disabled';

export type InteractivePseudoState = Exclude<StylePseudoState, 'normal'>;

export type CssUnit =
  | 'px'
  | '%'
  | 'rem'
  | 'em'
  | 'vw'
  | 'vh'
  | 'ch'
  | 'vmin'
  | 'vmax'
  | 'svh'
  | 'lvh'
  | 'dvh'
  | 'fr'
  | 'deg'
  | 'ms'
  | 's'
  | '';

export type StyleCategory =
  | 'layout'
  | 'size'
  | 'spacing'
  | 'position'
  | 'overflow'
  | 'typography'
  | 'background'
  | 'border'
  | 'shadow'
  | 'effects'
  | 'transform'
  | 'transition';

export type StyleValueType =
  | 'length'
  | 'percentage'
  | 'number'
  | 'integer'
  | 'keyword'
  | 'color'
  | 'url'
  | 'token'
  | 'multi'
  | 'shadow'
  | 'gradient'
  | 'transform'
  | 'transition'
  | 'grid-tracks'
  | 'filters'
  | 'font-family';

export type StyleApplicabilityContext =
  | 'all'
  | 'container'
  | 'flex-parent'
  | 'flex-child'
  | 'grid-parent'
  | 'grid-child'
  | 'media'
  | 'text'
  | 'positioned';

export interface CssPropertyDefinition {
  id: keyof CSSProperties & string;
  cssName: string;
  label: string;
  category: StyleCategory;
  valueType: StyleValueType;
  allowedUnits: readonly CssUnit[];
  allowedKeywords: readonly string[];
  defaultValue: string;
  min?: number;
  max?: number;
  allowNegative: boolean;
  responsive: boolean;
  pseudoState: boolean;
  inheritable: boolean;
  applicableContext: StyleApplicabilityContext;
  tokenCategory?: DesignTokenCategory;
  exportSupport: {
    staticHtml: boolean;
    nextJs: 'full' | 'partial';
  };
}

export type DesignTokenCategory =
  | 'color'
  | 'font'
  | 'fontSize'
  | 'spacing'
  | 'radius'
  | 'shadow';

export interface DesignToken {
  id: string;
  name: string;
  category: DesignTokenCategory;
  value: string;
  cssVar: string;
  description?: string;
  /** Breakpoint-specific token value overrides keyed by stable breakpoint ID. */
  responsiveValues?: Record<string, string | undefined>;
}

export type StyleRecord = CSSProperties & Record<string, string | number | undefined>;

export interface BlockStateStyles {
  hover?: StyleRecord;
  focus?: StyleRecord;
  'focus-visible'?: StyleRecord;
  active?: StyleRecord;
  disabled?: StyleRecord;
  /** Legacy tablet/mobile state maps (migrated into `responsive`). */
  tablet?: Partial<Record<InteractivePseudoState, StyleRecord>>;
  mobile?: Partial<Record<InteractivePseudoState, StyleRecord>>;
  /** Canonical breakpoint-keyed interactive pseudo-state overrides. */
  responsive?: Record<string, Partial<Record<InteractivePseudoState, StyleRecord>> | undefined>;
}

export interface StyleClassDefinition {
  id: string;
  name: string;
  styles: StyleRecord;
  /** Breakpoint-keyed style overrides (`tablet`, `mobile`, or custom breakpoint IDs). */
  responsive?: Record<string, StyleRecord | undefined>;
  states?: Partial<Record<InteractivePseudoState, StyleRecord>>;
  /** Breakpoint-keyed pseudo-state overrides (`tablet`, `mobile`, or custom breakpoint IDs). */
  responsiveStates?: Record<string, Partial<Record<InteractivePseudoState, StyleRecord>> | undefined>;
  description?: string;
  updatedAt?: number;
}

export type CssAnimationPreset =
  | 'none'
  | 'fade-in'
  | 'fade-out'
  | 'slide-up'
  | 'slide-down'
  | 'slide-left'
  | 'slide-right'
  | 'scale-in'
  | 'scale-out'
  | 'rotate'
  | 'pulse'
  | 'bounce'
  | 'custom';

export interface CssKeyframeStep {
  offset: number; // 0 to 100
  opacity?: number;
  translateX?: string;
  translateY?: string;
  rotate?: string;
  scale?: number;
}

export interface CssAnimationSpec {
  id: string;
  name: string;
  preset: CssAnimationPreset;
  durationMs: number;
  delayMs: number;
  iterationCount: number | 'infinite';
  direction: 'normal' | 'reverse' | 'alternate' | 'alternate-reverse';
  fillMode: 'none' | 'forwards' | 'backwards' | 'both';
  timingFunction: string;
  playState?: 'running' | 'paused';
  keyframes?: CssKeyframeStep[];
}

export interface GradientStop {
  id: string;
  color: string;
  opacity?: number;
  position: number; // 0 to 100
}

export interface BackgroundLayer {
  id: string;
  type: 'solid' | 'image' | 'linear-gradient' | 'radial-gradient' | 'conic-gradient';
  enabled: boolean;
  color?: string;
  imageUrl?: string;
  size?: string;
  position?: string;
  repeat?: string;
  attachment?: string;
  angle?: number;
  radialShape?: 'circle' | 'ellipse';
  radialPosition?: string;
  stops?: GradientStop[];
}

export interface BoxShadowItem {
  id: string;
  enabled: boolean;
  inset: boolean;
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
}

export interface TextShadowItem {
  id: string;
  enabled: boolean;
  x: number;
  y: number;
  blur: number;
  color: string;
}

export type CssFilterFunctionName =
  | 'blur'
  | 'brightness'
  | 'contrast'
  | 'grayscale'
  | 'saturate'
  | 'sepia'
  | 'hue-rotate'
  | 'invert'
  | 'opacity'
  | 'drop-shadow';

export interface FilterItem {
  id: string;
  enabled: boolean;
  fn: CssFilterFunctionName;
  value: number;
  unit: string;
  dropShadow?: {
    x: number;
    y: number;
    blur: number;
    color: string;
  };
}

export interface TransformConfig {
  translateX: string;
  translateY: string;
  translateZ: string;
  rotate: string;
  rotateX: string;
  rotateY: string;
  scaleX: number;
  scaleY: number;
  skewX: string;
  skewY: string;
  perspective: string;
  origin: string;
}

export interface TransitionItem {
  id: string;
  property: string;
  durationMs: number;
  delayMs: number;
  timing: string;
}

export interface GridTrackSpec {
  id: string;
  kind: 'fr' | 'px' | '%' | 'auto' | 'min-content' | 'max-content' | 'minmax';
  value?: number;
  min?: string;
  max?: string;
}

export type StyleSourceKind =
  | 'default'
  | 'theme'
  | 'class'
  | 'local'
  | 'tablet'
  | 'mobile'
  | 'breakpoint'
  | 'state'
  | 'mixed';

export interface StyleSourceInfo {
  value: string | number | undefined;
  authoredValue: string | number | undefined;
  source: StyleSourceKind;
  sourceLabel: string;
  isLocalOverride: boolean;
  isDeviceOverride: boolean;
  isStateOverride: boolean;
  inheritedFrom?: string;
  breakpointId?: string;
  className?: string;
}

export interface BlockStyleCapabilities {
  supportsDisplay: boolean;
  supportsContentsDisplay: boolean;
  supportsContainerLayout: boolean;
  supportsTypography: boolean;
  supportsMediaFit: boolean;
  supportsPseudoStates: InteractivePseudoState[];
  styleTargetNote: string;
}
