import { safeCssId, sanitizeCssValue } from '@/lib/sanitize';
import type {
  CssAnimationPreset,
  CssAnimationSpec,
  CssKeyframeStep,
} from '@/editor/styles/types/style-types';

export const CSS_ANIMATION_PRESETS: Array<{
  id: CssAnimationPreset;
  label: string;
  defaultDurationMs: number;
  keyframes: CssKeyframeStep[];
}> = [
  { id: 'none', label: 'None', defaultDurationMs: 450, keyframes: [] },
  {
    id: 'fade-in',
    label: 'Fade In',
    defaultDurationMs: 500,
    keyframes: [
      { offset: 0, opacity: 0 },
      { offset: 100, opacity: 1 },
    ],
  },
  {
    id: 'fade-out',
    label: 'Fade Out',
    defaultDurationMs: 500,
    keyframes: [
      { offset: 0, opacity: 1 },
      { offset: 100, opacity: 0 },
    ],
  },
  {
    id: 'slide-up',
    label: 'Slide Up',
    defaultDurationMs: 550,
    keyframes: [
      { offset: 0, opacity: 0, translateY: '24px' },
      { offset: 100, opacity: 1, translateY: '0px' },
    ],
  },
  {
    id: 'slide-down',
    label: 'Slide Down',
    defaultDurationMs: 550,
    keyframes: [
      { offset: 0, opacity: 0, translateY: '-24px' },
      { offset: 100, opacity: 1, translateY: '0px' },
    ],
  },
  {
    id: 'slide-left',
    label: 'Slide Left',
    defaultDurationMs: 550,
    keyframes: [
      { offset: 0, opacity: 0, translateX: '24px' },
      { offset: 100, opacity: 1, translateX: '0px' },
    ],
  },
  {
    id: 'slide-right',
    label: 'Slide Right',
    defaultDurationMs: 550,
    keyframes: [
      { offset: 0, opacity: 0, translateX: '-24px' },
      { offset: 100, opacity: 1, translateX: '0px' },
    ],
  },
  {
    id: 'scale-in',
    label: 'Scale In',
    defaultDurationMs: 450,
    keyframes: [
      { offset: 0, opacity: 0, scale: 0.92 },
      { offset: 100, opacity: 1, scale: 1 },
    ],
  },
  {
    id: 'scale-out',
    label: 'Scale Out',
    defaultDurationMs: 450,
    keyframes: [
      { offset: 0, opacity: 1, scale: 1 },
      { offset: 100, opacity: 0, scale: 0.92 },
    ],
  },
  {
    id: 'rotate',
    label: 'Rotate',
    defaultDurationMs: 800,
    keyframes: [
      { offset: 0, rotate: '0deg' },
      { offset: 100, rotate: '360deg' },
    ],
  },
  {
    id: 'pulse',
    label: 'Pulse',
    defaultDurationMs: 1400,
    keyframes: [
      { offset: 0, scale: 1, opacity: 1 },
      { offset: 50, scale: 1.04, opacity: 0.85 },
      { offset: 100, scale: 1, opacity: 1 },
    ],
  },
  {
    id: 'bounce',
    label: 'Bounce',
    defaultDurationMs: 900,
    keyframes: [
      { offset: 0, translateY: '0px' },
      { offset: 40, translateY: '-14px' },
      { offset: 70, translateY: '4px' },
      { offset: 100, translateY: '0px' },
    ],
  },
];

export function getPresetKeyframes(preset: CssAnimationPreset): CssKeyframeStep[] {
  return CSS_ANIMATION_PRESETS.find((p) => p.id === preset)?.keyframes ?? [];
}

export function buildSafeKeyframeName(blockId: string, spec: CssAnimationSpec): string {
  return `cc-kf-${safeCssId(blockId, 'b')}-${safeCssId(spec.id || spec.preset, 'anim')}`;
}

function serializeKeyframeStep(step: CssKeyframeStep): string {
  const decls: string[] = [];
  if (typeof step.opacity === 'number' && Number.isFinite(step.opacity)) {
    decls.push(`opacity:${Math.max(0, Math.min(1, step.opacity))}`);
  }
  const transforms: string[] = [];
  if (step.translateX) {
    const clean = sanitizeCssValue(step.translateX, '');
    if (clean) transforms.push(`translateX(${clean})`);
  }
  if (step.translateY) {
    const clean = sanitizeCssValue(step.translateY, '');
    if (clean) transforms.push(`translateY(${clean})`);
  }
  if (step.rotate) {
    const clean = sanitizeCssValue(step.rotate, '');
    if (clean) transforms.push(`rotate(${clean})`);
  }
  if (typeof step.scale === 'number' && Number.isFinite(step.scale)) {
    transforms.push(`scale(${Math.max(0, Math.min(5, step.scale))})`);
  }
  if (transforms.length > 0) {
    decls.push(`transform:${transforms.join(' ')}`);
  }
  const pct = Math.max(0, Math.min(100, Math.round(Number(step.offset) || 0)));
  return decls.length ? `${pct}%{${decls.join(';')}}` : '';
}

export function generateAnimationCssForBlock(
  blockId: string,
  spec?: CssAnimationSpec | null
): { keyframeRule: string; animationDecl: string } {
  if (!spec || spec.preset === 'none') {
    return { keyframeRule: '', animationDecl: '' };
  }
  const steps = spec.keyframes && spec.keyframes.length > 0
    ? spec.keyframes
    : getPresetKeyframes(spec.preset);
  if (!steps.length) return { keyframeRule: '', animationDecl: '' };

  const kfName = buildSafeKeyframeName(blockId, spec);
  const body = steps
    .slice()
    .sort((a, b) => a.offset - b.offset)
    .map(serializeKeyframeStep)
    .filter(Boolean)
    .join('');
  if (!body) return { keyframeRule: '', animationDecl: '' };

  const dur = Math.max(50, Math.min(60000, Number(spec.durationMs) || 500));
  const delay = Math.max(0, Math.min(60000, Number(spec.delayMs) || 0));
  const iter =
    spec.iterationCount === 'infinite'
      ? 'infinite'
      : Math.max(1, Math.min(100, Math.round(Number(spec.iterationCount) || 1)));
  const dir = ['normal', 'reverse', 'alternate', 'alternate-reverse'].includes(spec.direction)
    ? spec.direction
    : 'normal';
  const fill = ['none', 'forwards', 'backwards', 'both'].includes(spec.fillMode)
    ? spec.fillMode
    : 'both';
  const timing = sanitizeCssValue(spec.timingFunction || 'ease', 'ease');
  const play = spec.playState === 'paused' ? 'paused' : 'running';

  return {
    keyframeRule: `@keyframes ${kfName}{${body}}`,
    animationDecl: `animation:${kfName} ${dur}ms ${timing} ${delay}ms ${iter} ${dir} ${fill};animation-play-state:${play};`,
  };
}
