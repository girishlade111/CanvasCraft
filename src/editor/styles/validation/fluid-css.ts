import type { CssPropertyDefinition, CssUnit } from '@/editor/styles/types/style-types';

export const FLUID_MATH_UNITS: readonly CssUnit[] = [
  'px',
  'rem',
  'em',
  '%',
  'vw',
  'vh',
  'ch',
  'vmin',
  'vmax',
  'svh',
  'lvh',
  'dvh',
];

const FLUID_UNIT_SET = new Set<string>(FLUID_MATH_UNITS);

export const FLUID_CAPABLE_PROPERTIES = new Set<string>([
  'fontSize',
  'lineHeight',
  'letterSpacing',
  'wordSpacing',
  'width',
  'minWidth',
  'maxWidth',
  'height',
  'minHeight',
  'maxHeight',
  'flexBasis',
  'padding',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'margin',
  'marginTop',
  'marginRight',
  'marginBottom',
  'marginLeft',
  'gap',
  'rowGap',
  'columnGap',
  'borderRadius',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomRightRadius',
  'borderBottomLeftRadius',
  'top',
  'right',
  'bottom',
  'left',
]);

const MAX_MATH_NESTING_DEPTH = 4;
const MAX_MATH_TOKENS = 80;
const MAX_MATH_ARGUMENTS = 8;
const MAX_ABS_NUMERIC = 100_000;

type Token =
  | { type: 'fn'; name: 'min' | 'max' | 'clamp' | 'calc' }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' }
  | { type: 'op'; op: '+' | '-' | '*' | '/' }
  | { type: 'dim'; num: number; unit: string };

type DimKind = 'number' | 'length';

interface EvalNode {
  kind: DimKind;
  text: string;
  isZero?: boolean;
  literalNum?: number;
}

export function isFluidMathFunctionCandidate(raw: string): boolean {
  return /^(?:min|max|clamp|calc)\s*\(/i.test(raw.trim());
}

export function isFluidCapableProperty(propKey: string): boolean {
  return FLUID_CAPABLE_PROPERTIES.has(propKey);
}

function tokenizeMath(input: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    if (tokens.length > MAX_MATH_TOKENS) return null;
    const ch = input[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i += 1;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      // Check if unary +/- attached to a number
      const prev = tokens[tokens.length - 1];
      const expectsValue =
        !prev ||
        prev.type === 'lparen' ||
        prev.type === 'comma' ||
        prev.type === 'op' ||
        prev.type === 'fn';
      if ((ch === '+' || ch === '-') && expectsValue) {
        const numMatch = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)([a-z%]*)/i.exec(input.slice(i));
        if (numMatch) {
          const rawNum = input.slice(i, i + numMatch[0].length - numMatch[1].length);
          const num = Number(rawNum);
          const unit = (numMatch[1] || '').toLowerCase();
          if (!Number.isFinite(num) || Math.abs(num) > MAX_ABS_NUMERIC) return null;
          if (unit && !FLUID_UNIT_SET.has(unit)) return null;
          tokens.push({ type: 'dim', num, unit });
          i += numMatch[0].length;
          continue;
        }
      }
      tokens.push({ type: 'op', op: ch });
      i += 1;
      continue;
    }

    const fnMatch = /^(clamp|calc|min|max)\s*\(/i.exec(input.slice(i));
    if (fnMatch) {
      const name = fnMatch[1].toLowerCase() as 'min' | 'max' | 'clamp' | 'calc';
      tokens.push({ type: 'fn', name });
      tokens.push({ type: 'lparen' });
      i += fnMatch[0].length;
      continue;
    }

    const numMatch = /^(?:\d+(?:\.\d+)?|\.\d+)([a-z%]*)/i.exec(input.slice(i));
    if (numMatch) {
      const numPart = numMatch[0].slice(0, numMatch[0].length - numMatch[1].length);
      const num = Number(numPart);
      const unit = (numMatch[1] || '').toLowerCase();
      if (!Number.isFinite(num) || Math.abs(num) > MAX_ABS_NUMERIC) return null;
      if (unit && !FLUID_UNIT_SET.has(unit)) return null;
      tokens.push({ type: 'dim', num, unit });
      i += numMatch[0].length;
      continue;
    }

    // Any unknown character or identifier (e.g. url(), var(), expression()) is rejected
    return null;
  }

  return tokens;
}

export function validateFluidCssExpression(
  raw: string,
  def: CssPropertyDefinition
): { ok: boolean; value?: string; reason?: string } {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 360) {
    return { ok: false, reason: `${def.label} fluid expression is invalid or too long.` };
  }
  if (!isFluidCapableProperty(def.id)) {
    return { ok: false, reason: `${def.label} does not support fluid CSS math functions.` };
  }
  if (!isFluidMathFunctionCandidate(trimmed)) {
    return { ok: false, reason: `${def.label} must start with min(), max(), clamp(), or calc().` };
  }

  const tokens = tokenizeMath(trimmed);
  if (!tokens || tokens.length === 0) {
    return { ok: false, reason: `${def.label} contains invalid tokens or unsupported units.` };
  }

  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseExpr = (depth: number): EvalNode | null => parseAddSub(depth);

  const parseAddSub = (depth: number): EvalNode | null => {
    let left = parseMulDiv(depth);
    if (!left) return null;
    while (peek()?.type === 'op' && (peek() as { type: 'op'; op: string }).op.match(/^[+-]$/)) {
      const op = (consume() as { type: 'op'; op: '+' | '-' }).op;
      const right = parseMulDiv(depth);
      if (!right) return null;
      if (left.kind !== right.kind) {
        // CSS allows 0 without unit in addition/subtraction only if compatible, otherwise reject number + length
        const zeroCoercible = (left.isZero && right.kind === 'length') || (right.isZero && left.kind === 'length');
        if (!zeroCoercible) return null;
      }
      left = {
        kind: left.kind === 'length' || right.kind === 'length' ? 'length' : 'number',
        text: `${left.text} ${op} ${right.text}`,
      };
    }
    return left;
  };

  const parseMulDiv = (depth: number): EvalNode | null => {
    let left = parsePrimary(depth);
    if (!left) return null;
    while (peek()?.type === 'op' && (peek() as { type: 'op'; op: string }).op.match(/^[*/]$/)) {
      const op = (consume() as { type: 'op'; op: '*' | '/' }).op;
      const right = parsePrimary(depth);
      if (!right) return null;
      if (op === '*') {
        // Cannot multiply two CSS lengths
        if (left.kind === 'length' && right.kind === 'length') return null;
        left = {
          kind: left.kind === 'length' || right.kind === 'length' ? 'length' : 'number',
          text: `${left.text} * ${right.text}`,
        };
      } else {
        // Divisor MUST be a dimensionless non-zero number
        if (right.kind !== 'number' || right.isZero) return null;
        left = {
          kind: left.kind,
          text: `${left.text} / ${right.text}`,
        };
      }
    }
    return left;
  };

  const parsePrimary = (depth: number): EvalNode | null => {
    if (depth > MAX_MATH_NESTING_DEPTH) return null;
    const tok = peek();
    if (!tok) return null;

    if (tok.type === 'dim') {
      consume();
      const numStr = String(Math.round(tok.num * 10000) / 10000);
      return {
        kind: tok.unit ? 'length' : 'number',
        text: `${numStr}${tok.unit}`,
        isZero: tok.num === 0,
        literalNum: tok.unit ? tok.num : undefined,
      };
    }

    if (tok.type === 'lparen') {
      consume();
      const inner = parseExpr(depth + 1);
      if (!inner || peek()?.type !== 'rparen') return null;
      consume();
      return { kind: inner.kind, text: `(${inner.text})` };
    }

    if (tok.type === 'fn') {
      const fnName = (consume() as { type: 'fn'; name: 'min' | 'max' | 'clamp' | 'calc' }).name;
      if (peek()?.type !== 'lparen') return null;
      consume();

      const args: EvalNode[] = [];
      while (peek() && peek()?.type !== 'rparen') {
        if (args.length >= MAX_MATH_ARGUMENTS) return null;
        const arg = parseExpr(depth + 1);
        if (!arg) return null;
        args.push(arg);
        if (peek()?.type === 'comma') {
          consume();
          if (peek()?.type === 'rparen') return null; // trailing comma
        } else {
          break;
        }
      }

      if (peek()?.type !== 'rparen') return null;
      consume();

      if (fnName === 'calc') {
        if (args.length !== 1) return null;
        return { kind: args[0].kind, text: `calc(${args[0].text})` };
      }
      if (fnName === 'clamp') {
        if (args.length !== 3) return null;
        // All 3 args must have compatible kind
        const kinds = new Set(args.map((a) => (a.isZero ? 'zero' : a.kind)));
        if (kinds.has('number') && kinds.has('length')) return null;
        if (!def.allowNegative) {
          if (
            (args[0].literalNum !== undefined && args[0].literalNum < 0) ||
            (args[2].literalNum !== undefined && args[2].literalNum < 0)
          ) {
            return null;
          }
        }
        return {
          kind: args.some((a) => a.kind === 'length') ? 'length' : 'number',
          text: `clamp(${args[0].text}, ${args[1].text}, ${args[2].text})`,
        };
      }
      // min / max
      if (args.length < 2) return null;
      const hasLength = args.some((a) => a.kind === 'length');
      const hasNonZeroNumber = args.some((a) => a.kind === 'number' && !a.isZero);
      if (hasLength && hasNonZeroNumber) return null;
      if (!def.allowNegative && args.some((a) => a.literalNum !== undefined && a.literalNum < 0)) {
        return null;
      }
      return {
        kind: hasLength ? 'length' : 'number',
        text: `${fnName}(${args.map((a) => a.text).join(', ')})`,
      };
    }

    return null;
  };

  // Top-level must parse a function call and consume all tokens
  if (tokens[0]?.type !== 'fn') {
    return { ok: false, reason: `${def.label} fluid expression must be a math function.` };
  }
  const root = parsePrimary(1);
  if (!root || pos !== tokens.length) {
    return { ok: false, reason: `Malformed fluid CSS expression for ${def.label}.` };
  }
  if (def.valueType === 'length' && root.kind !== 'length') {
    // Line-height supports unitless numbers as well as lengths
    if (def.id !== 'lineHeight') {
      return { ok: false, reason: `${def.label} requires CSS length or percentage units inside math functions.` };
    }
  }
  return { ok: true, value: root.text };
}

export interface FluidClampInput {
  minSize: number;
  maxSize: number;
  minViewport: number;
  maxViewport: number;
  unit: 'px' | 'rem';
  /** Explicit root font-size basis in px when `unit === 'rem'` (default 16). */
  rootFontSizePx?: number;
}

export interface FluidClampResult {
  ok: boolean;
  css?: string;
  reason?: string;
  slopeVw?: number;
  intercept?: number;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/**
 * Generates a validated CSS `clamp()` expression for linear viewport fluid scaling.
 * Formula:
 *   slope = (maxSize - minSize) / (maxViewport - minViewport)
 *   intercept = minSize - slope * minViewport
 *   preferred = intercept + slope * 100vw
 */
export function generateFluidClamp(input: FluidClampInput): FluidClampResult {
  const { minSize, maxSize, minViewport, maxViewport, unit, rootFontSizePx = 16 } = input;
  if (
    !Number.isFinite(minSize) ||
    !Number.isFinite(maxSize) ||
    !Number.isFinite(minViewport) ||
    !Number.isFinite(maxViewport)
  ) {
    return { ok: false, reason: 'Fluid values and viewport boundaries must be finite numbers.' };
  }
  if (minSize < 0 || maxSize < 0) {
    return { ok: false, reason: 'Minimum and maximum fluid sizes must be non-negative.' };
  }
  if (maxSize < minSize) {
    return { ok: false, reason: 'Maximum size must be greater than or equal to minimum size.' };
  }
  if (minViewport < 200 || maxViewport > 3840) {
    return { ok: false, reason: 'Viewport boundaries must be within 200px to 3840px.' };
  }
  if (maxViewport <= minViewport) {
    return { ok: false, reason: 'Maximum viewport width must be strictly greater than minimum viewport width.' };
  }
  if (unit === 'rem' && (!Number.isFinite(rootFontSizePx) || rootFontSizePx < 8 || rootFontSizePx > 48)) {
    return { ok: false, reason: 'Root font size basis for rem fluid calculation must be between 8px and 48px.' };
  }

  const minVpInUnit = unit === 'rem' ? minViewport / rootFontSizePx : minViewport;
  const maxVpInUnit = unit === 'rem' ? maxViewport / rootFontSizePx : maxViewport;

  const slope = (maxSize - minSize) / (maxVpInUnit - minVpInUnit);
  const slopeVw = round4(slope * 100);
  const intercept = round4(minSize - slope * minVpInUnit);

  const minStr = `${round4(minSize)}${unit}`;
  const maxStr = `${round4(maxSize)}${unit}`;

  let preferred: string;
  if (slopeVw === 0) {
    preferred = `${round4(minSize)}${unit}`;
  } else if (intercept === 0) {
    preferred = `${slopeVw}vw`;
  } else if (slopeVw > 0) {
    preferred = `${intercept}${unit} + ${slopeVw}vw`;
  } else {
    preferred = `${intercept}${unit} - ${Math.abs(slopeVw)}vw`;
  }

  return {
    ok: true,
    css: `clamp(${minStr}, ${preferred}, ${maxStr})`,
    slopeVw,
    intercept,
  };
}

/**
 * Evaluates a simple pixel fluid clamp expression at a given viewport width for
 * diagnostic previews and tests.
 */
export function evaluateFluidClampPx(
  css: string,
  viewportWidth: number,
  rootFontSizePx = 16
): number | null {
  const m = /^clamp\(\s*(-?(?:\d+(?:\.\d+)?|\.\d+))(px|rem)\s*,\s*(-?(?:\d+(?:\.\d+)?|\.\d+))(px|rem)\s*([+-])\s*(-?(?:\d+(?:\.\d+)?|\.\d+))vw\s*,\s*(-?(?:\d+(?:\.\d+)?|\.\d+))(px|rem)\s*\)$/i.exec(
    css.trim()
  );
  if (!m) return null;
  const toPx = (val: number, unit: string) => (unit.toLowerCase() === 'rem' ? val * rootFontSizePx : val);
  const minPx = toPx(Number(m[1]), m[2]);
  const intPx = toPx(Number(m[3]), m[4]);
  const sign = m[5] === '-' ? -1 : 1;
  const vwCoeff = Number(m[6]);
  const maxPx = toPx(Number(m[7]), m[8]);
  const preferred = intPx + sign * ((vwCoeff / 100) * viewportWidth);
  return Math.max(minPx, Math.min(maxPx, preferred));
}
