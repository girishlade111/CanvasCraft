import {
  sanitizeBackgroundImageCss,
  sanitizeCssColor,
  sanitizeCssValue,
} from '@/lib/sanitize';
import { getCssPropertyDef } from '@/editor/styles/registry/css-property-registry';
import {
  isFluidCapableProperty,
  isFluidMathFunctionCandidate,
  validateFluidCssExpression,
} from '@/editor/styles/validation/fluid-css';
import type {
  BackgroundLayer,
  BoxShadowItem,
  CssFilterFunctionName,
  CssPropertyDefinition,
  CssUnit,
  FilterItem,
  GradientStop,
  GridTrackSpec,
  StyleRecord,
  TextShadowItem,
  TransformConfig,
  TransitionItem,
} from '@/editor/styles/types/style-types';

const TOKEN_REF_RE = /^var\(--cc-tok-[A-Za-z0-9_-]{1,80}\)$/;
const UNSAFE_PAYLOAD_RE = /(?:expression\s*\(|@import|-moz-binding|behavior\s*:|<|>|\/\*|\*\/|\\|;|\{|\})/i;
const LENGTH_TOKEN_RE = /^(-?(?:\d+(?:\.\d+)?|\.\d+))([a-z%]*)$/i;
const ASPECT_RATIO_RE = /^(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?))?$/;
const COLOR_VAL_RE =
  /^(?:#[0-9a-f]{3,8}|(?:rgb|rgba|hsl|hsla)\([0-9.,%\s+-]+\)|var\(--cc-tok-[A-Za-z0-9_-]{1,80}\)|transparent|currentcolor|inherit|[a-z]{3,24})$/i;

export interface StyleValidationResult {
  ok: boolean;
  value?: string;
  reason?: string;
}

export function isTokenReference(value: unknown): boolean {
  return typeof value === 'string' && TOKEN_REF_RE.test(value.trim());
}

export function makeTokenReference(tokenId: string): string {
  const safe = tokenId.replace(/[^A-Za-z0-9_-]/g, '');
  return `var(--cc-tok-${safe})`;
}

export function extractTokenIdFromReference(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const m = /^var\(--cc-tok-([A-Za-z0-9_-]{1,80})\)$/.exec(value.trim());
  return m ? m[1] : null;
}

export function parseCssNumberAndUnit(raw: unknown): { num: number; unit: CssUnit } | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? { num: raw, unit: '' } : null;
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const m = LENGTH_TOKEN_RE.exec(trimmed);
  if (!m) return null;
  const num = Number(m[1]);
  if (!Number.isFinite(num)) return null;
  return { num, unit: (m[2] || '').toLowerCase() as CssUnit };
}

function validateLengthToken(
  token: string,
  def: CssPropertyDefinition
): StyleValidationResult {
  const lower = token.toLowerCase();
  if (def.allowedKeywords.some((k) => k.toLowerCase() === lower)) {
    return { ok: true, value: lower };
  }
  if (isTokenReference(token)) {
    return { ok: true, value: token.trim() };
  }
  if (isFluidMathFunctionCandidate(token)) {
    return validateFluidCssExpression(token, def);
  }
  const parsed = parseCssNumberAndUnit(token);
  if (!parsed) {
    return { ok: false, reason: `${def.label} expects a valid number or keyword.` };
  }
  if (!def.allowNegative && parsed.num < 0) {
    return { ok: false, reason: `${def.label} cannot be negative.` };
  }
  if (def.min !== undefined && parsed.num < def.min) {
    return { ok: false, reason: `${def.label} must be >= ${def.min}.` };
  }
  if (def.max !== undefined && parsed.num > def.max) {
    return { ok: false, reason: `${def.label} must be <= ${def.max}.` };
  }
  if (parsed.num === 0 && parsed.unit === '' && def.allowedUnits.length > 0) {
    return { ok: true, value: '0' };
  }
  if (!def.allowedUnits.includes(parsed.unit)) {
    const fallback = parsed.unit === '' && def.allowedUnits.includes('px') ? 'px' : null;
    if (fallback) {
      return { ok: true, value: `${parsed.num}${fallback}` };
    }
    return {
      ok: false,
      reason: `Unit "${parsed.unit || 'unitless'}" is not supported for ${def.label}.`,
    };
  }
  return { ok: true, value: `${parsed.num}${parsed.unit}` };
}

function splitTopLevelCommas(input: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      out.push(input.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(input.slice(start).trim());
  return out.filter(Boolean);
}

function validateTrackToken(token: string): string | null {
  const t = token.trim();
  if (!t || t.length > 80) return null;
  if (/^(auto|min-content|max-content|none)$/i.test(t)) return t.toLowerCase();
  const parsed = parseCssNumberAndUnit(t);
  if (parsed && parsed.num >= 0 && parsed.num <= 10000 && ['px', '%', 'fr', 'rem', 'em'].includes(parsed.unit)) {
    return `${parsed.num}${parsed.unit}`;
  }
  const mm = /^minmax\(\s*([^,]+?)\s*,\s*([^)]+?)\s*\)$/i.exec(t);
  if (mm) {
    const minPart = validateTrackToken(mm[1]);
    const maxPart = validateTrackToken(mm[2]);
    if (minPart && maxPart) return `minmax(${minPart}, ${maxPart})`;
  }
  const rep = /^repeat\(\s*(\d+|auto-fit|auto-fill)\s*,\s*([^)]+)\s*\)$/i.exec(t);
  if (rep) {
    const countRaw = rep[1].toLowerCase();
    if (countRaw !== 'auto-fit' && countRaw !== 'auto-fill') {
      const n = Number(countRaw);
      if (!Number.isInteger(n) || n < 1 || n > 24) return null;
    }
    const inner = validateTrackToken(rep[2]);
    if (inner) return `repeat(${countRaw}, ${inner})`;
  }
  return null;
}

function validateGridTracksValue(raw: string, def: CssPropertyDefinition): StyleValidationResult {
  const lower = raw.trim().toLowerCase();
  if (def.allowedKeywords.includes(lower)) return { ok: true, value: lower };
  // Split by whitespace outside parens
  const tokens: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (/\s/.test(ch) && depth === 0) {
      const part = raw.slice(start, i).trim();
      if (part) tokens.push(part);
      start = i + 1;
    }
  }
  const tail = raw.slice(start).trim();
  if (tail) tokens.push(tail);
  if (!tokens.length || tokens.length > 24) {
    return { ok: false, reason: `${def.label} supports 1 to 24 grid tracks.` };
  }
  const cleanTokens: string[] = [];
  for (const tok of tokens) {
    const clean = validateTrackToken(tok);
    if (!clean) return { ok: false, reason: `Invalid grid track "${tok}".` };
    cleanTokens.push(clean);
  }
  return { ok: true, value: cleanTokens.join(' ') };
}

function validateGridLineValue(raw: string, def: CssPropertyDefinition): StyleValidationResult {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === 'auto') return { ok: true, value: 'auto' };
  const spanMatch = /^span\s+(\d+)$/i.exec(trimmed);
  if (spanMatch) {
    const n = Number(spanMatch[1]);
    if (n >= 1 && n <= 24) return { ok: true, value: `span ${n}` };
    return { ok: false, reason: `${def.label} span must be between 1 and 24.` };
  }
  const n = Number(trimmed);
  if (Number.isInteger(n) && n >= -24 && n <= 25 && n !== 0) {
    return { ok: true, value: String(n) };
  }
  return { ok: false, reason: `${def.label} expects auto, a line integer, or "span N".` };
}

function validateFilterString(raw: string, def: CssPropertyDefinition): StyleValidationResult {
  const lower = raw.trim().toLowerCase();
  if (lower === 'none') return { ok: true, value: 'none' };
  if (/url\s*\(/i.test(raw)) return { ok: false, reason: 'filter: url() is not permitted.' };
  const items = parseFilters(raw);
  if (items.length === 0) {
    return { ok: false, reason: `Invalid ${def.label} value.` };
  }
  return { ok: true, value: serializeFilters(items) };
}

function validateTransformString(raw: string): StyleValidationResult {
  const trimmed = raw.trim();
  if (trimmed.toLowerCase() === 'none') return { ok: true, value: 'none' };
  const fnRe = /(translateX|translateY|translateZ|rotateX|rotateY|rotate|scaleX|scaleY|scale|skewX|skewY|perspective)\(([^)]+)\)/gi;
  const parts: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = fnRe.exec(trimmed)) !== null) {
    if (parts.length >= 12) break;
    const fn = match[1];
    const arg = match[2].trim();
    const parsed = parseCssNumberAndUnit(arg);
    if (!parsed) return { ok: false, reason: `Invalid argument "${arg}" in ${fn}().` };
    if (/^scale/i.test(fn)) {
      const clamped = Math.max(-10, Math.min(10, parsed.num));
      parts.push(`${fn}(${clamped})`);
    } else if (/^rotate|skew/i.test(fn)) {
      const unit = parsed.unit === 'deg' || parsed.unit === '' ? 'deg' : null;
      if (!unit) return { ok: false, reason: `${fn} expects deg units.` };
      const clamped = Math.max(-3600, Math.min(3600, parsed.num));
      parts.push(`${fn}(${clamped}deg)`);
    } else {
      const unit = parsed.unit || 'px';
      if (!['px', '%', 'rem', 'em', 'vw', 'vh'].includes(unit)) {
        return { ok: false, reason: `Invalid unit in ${fn}().` };
      }
      const clamped = Math.max(-5000, Math.min(5000, parsed.num));
      parts.push(`${fn}(${clamped}${unit})`);
    }
  }
  if (parts.length === 0) return { ok: false, reason: 'Invalid CSS transform.' };
  return { ok: true, value: parts.join(' ') };
}

function validateTransitionString(raw: string): StyleValidationResult {
  const trimmed = raw.trim();
  if (trimmed.toLowerCase() === 'none') return { ok: true, value: 'none' };
  const parsed = parseTransitions(trimmed);
  if (parsed.length === 0) {
    return { ok: false, reason: 'Invalid transition definition.' };
  }
  return { ok: true, value: serializeTransitions(parsed) };
}

export function validateStylePropertyValue(
  propKey: string,
  rawValue: unknown
): StyleValidationResult {
  const def = getCssPropertyDef(propKey);
  if (!def) {
    return { ok: false, reason: `Unsupported CSS property "${propKey}".` };
  }
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return { ok: true, value: '' };
  }
  const str = String(rawValue).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!str) return { ok: true, value: '' };
  if (str.length > 2000) {
    return { ok: false, reason: `${def.label} exceeds maximum value length.` };
  }
  if (UNSAFE_PAYLOAD_RE.test(str)) {
    return { ok: false, reason: `${def.label} contains disallowed CSS characters.` };
  }

  // Special properties with compound syntax
  if (propKey === 'backgroundImage') {
    const clean = sanitizeBackgroundImageCss(str);
    return clean ? { ok: true, value: clean } : { ok: false, reason: 'Invalid background image or gradient.' };
  }
  if (propKey === 'background') {
    if (/url\s*\(/i.test(str) || /gradient\s*\(/i.test(str)) {
      const cleanGrad = sanitizeBackgroundImageCss(str);
      if (cleanGrad) return { ok: true, value: cleanGrad };
      return { ok: false, reason: 'Invalid background value.' };
    }
    if (COLOR_VAL_RE.test(str)) {
      return { ok: true, value: sanitizeCssColor(str, '') };
    }
    return { ok: false, reason: 'Invalid background color or gradient.' };
  }
  if (propKey === 'gridColumnStart' || propKey === 'gridColumnEnd' || propKey === 'gridRowStart' || propKey === 'gridRowEnd') {
    return validateGridLineValue(str, def);
  }
  if (propKey === 'aspectRatio') {
    const lower = str.toLowerCase();
    if (lower === 'auto') return { ok: true, value: 'auto' };
    const m = ASPECT_RATIO_RE.exec(str);
    if (!m) return { ok: false, reason: 'Aspect ratio must be auto or W / H.' };
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : null;
    if (a <= 0 || a > 100 || (b !== null && (b <= 0 || b > 100))) {
      return { ok: false, reason: 'Aspect ratio numbers must be between 0 and 100.' };
    }
    return { ok: true, value: b !== null ? `${a} / ${b}` : `${a}` };
  }

  switch (def.valueType) {
    case 'keyword': {
      const lower = str.toLowerCase();
      if (def.allowedKeywords.some((k) => k.toLowerCase() === lower)) {
        return { ok: true, value: lower };
      }
      if (propKey === 'objectPosition' || propKey === 'backgroundPosition') {
        const parts = str.split(/\s+/).slice(0, 2);
        const validParts = parts.every(
          (p) =>
            ['top', 'bottom', 'left', 'right', 'center'].includes(p.toLowerCase()) ||
            Boolean(parseCssNumberAndUnit(p))
        );
        if (validParts) return { ok: true, value: parts.join(' ') };
      }
      return { ok: false, reason: `Invalid keyword "${str}" for ${def.label}.` };
    }
    case 'number': {
      const n = Number(str);
      if (!Number.isFinite(n)) return { ok: false, reason: `${def.label} must be a finite number.` };
      if (!def.allowNegative && n < 0) return { ok: false, reason: `${def.label} cannot be negative.` };
      if (def.min !== undefined && n < def.min) return { ok: false, reason: `${def.label} must be >= ${def.min}.` };
      if (def.max !== undefined && n > def.max) return { ok: false, reason: `${def.label} must be <= ${def.max}.` };
      return { ok: true, value: String(n) };
    }
    case 'integer': {
      if (def.allowedKeywords.includes(str.toLowerCase())) {
        return { ok: true, value: str.toLowerCase() };
      }
      const n = Number(str);
      if (!Number.isInteger(n)) return { ok: false, reason: `${def.label} must be a whole integer.` };
      if (!def.allowNegative && n < 0) return { ok: false, reason: `${def.label} cannot be negative.` };
      if (def.min !== undefined && n < def.min) return { ok: false, reason: `${def.label} must be >= ${def.min}.` };
      if (def.max !== undefined && n > def.max) return { ok: false, reason: `${def.label} must be <= ${def.max}.` };
      return { ok: true, value: String(n) };
    }
    case 'length':
    case 'percentage':
      return validateLengthToken(str, def);
    case 'color': {
      if (isTokenReference(str)) return { ok: true, value: str };
      if (COLOR_VAL_RE.test(str)) {
        const clean = sanitizeCssColor(str, '');
        if (clean) return { ok: true, value: clean };
      }
      return { ok: false, reason: `Invalid color "${str}".` };
    }
    case 'font-family': {
      if (isTokenReference(str)) return { ok: true, value: str };
      const cleaned = sanitizeCssValue(str, '').replace(/[<>;"`{}]/g, '');
      if (!cleaned) return { ok: false, reason: 'Invalid font family.' };
      return { ok: true, value: cleaned };
    }
    case 'grid-tracks':
      return validateGridTracksValue(str, def);
    case 'shadow': {
      if (str.toLowerCase() === 'none') return { ok: true, value: 'none' };
      if (isTokenReference(str)) return { ok: true, value: str };
      if (propKey === 'textShadow') {
        const parsed = parseTextShadows(str);
        return parsed.length > 0
          ? { ok: true, value: serializeTextShadows(parsed) }
          : { ok: false, reason: 'Invalid text-shadow value.' };
      }
      const parsed = parseBoxShadows(str);
      return parsed.length > 0
        ? { ok: true, value: serializeBoxShadows(parsed) }
        : { ok: false, reason: 'Invalid box-shadow value.' };
    }
    case 'filters':
      return validateFilterString(str, def);
    case 'transform':
      return validateTransformString(str);
    case 'transition':
      return validateTransitionString(str);
    case 'multi': {
      if (def.allowedKeywords.includes(str.toLowerCase())) {
        return { ok: true, value: str.toLowerCase() };
      }
      if (propKey === 'padding' || propKey === 'margin' || propKey === 'borderRadius') {
        if (isFluidMathFunctionCandidate(str) && isFluidCapableProperty(propKey)) {
          const fluidRes = validateFluidCssExpression(str, def);
          if (fluidRes.ok) return fluidRes;
        }
        // Split by whitespace outside parentheses so e.g. `clamp(...) 24px` works safely
        const parts: string[] = [];
        let depth = 0;
        let start = 0;
        for (let i = 0; i < str.length; i += 1) {
          const ch = str[i];
          if (ch === '(') depth += 1;
          else if (ch === ')') depth = Math.max(0, depth - 1);
          else if (/\s/.test(ch) && depth === 0) {
            const p = str.slice(start, i).trim();
            if (p) parts.push(p);
            start = i + 1;
          }
        }
        const tail = str.slice(start).trim();
        if (tail) parts.push(tail);
        const checked: string[] = [];
        for (const part of parts.slice(0, 4)) {
          const r = validateLengthToken(part, def);
          if (!r.ok) return r;
          if (r.value) checked.push(r.value);
        }
        return checked.length ? { ok: true, value: checked.join(' ') } : { ok: false, reason: `Invalid ${def.label}.` };
      }
      if (propKey === 'border') {
        const cleaned = sanitizeCssValue(str, '');
        return cleaned ? { ok: true, value: cleaned } : { ok: false, reason: 'Invalid border shorthand.' };
      }
      const cleaned = sanitizeCssValue(str, '');
      return cleaned ? { ok: true, value: cleaned } : { ok: false, reason: `Invalid ${def.label}.` };
    }
    default: {
      const cleaned = sanitizeCssValue(str, '');
      return cleaned ? { ok: true, value: cleaned } : { ok: false, reason: `Invalid ${def.label}.` };
    }
  }
}

export function sanitizeStyleObject(styles: Record<string, unknown> | undefined | null): {
  clean: StyleRecord;
  rejected: Array<{ key: string; reason: string }>;
} {
  const clean: StyleRecord = {};
  const rejected: Array<{ key: string; reason: string }> = [];
  if (!styles || typeof styles !== 'object' || Array.isArray(styles)) {
    return { clean, rejected };
  }
  for (const [key, val] of Object.entries(styles)) {
    if (val === undefined || val === null || val === '') continue;
    const res = validateStylePropertyValue(key, val);
    if (res.ok && res.value !== undefined && res.value !== '') {
      (clean as Record<string, string | number>)[key] = res.value;
    } else if (!res.ok) {
      rejected.push({ key, reason: res.reason || 'Invalid value' });
    }
  }
  return { clean, rejected };
}

// ---------------------------------------------------------------------------
// Structured Parsers & Serializers (Box Sides, Grid Tracks, Gradients, Shadows, Filters, Transforms, Transitions)
// ---------------------------------------------------------------------------

export function parseBoxSides(raw: unknown): {
  top: string;
  right: string;
  bottom: string;
  left: string;
} {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { top: '', right: '', bottom: '', left: '' };
  }
  const parts = raw.trim().split(/\s+/);
  if (parts.length === 1) return { top: parts[0], right: parts[0], bottom: parts[0], left: parts[0] };
  if (parts.length === 2) return { top: parts[0], right: parts[1], bottom: parts[0], left: parts[1] };
  if (parts.length === 3) return { top: parts[0], right: parts[1], bottom: parts[2], left: parts[1] };
  return { top: parts[0], right: parts[1], bottom: parts[2], left: parts[3] };
}

export function parseGridTracks(raw: unknown): GridTrackSpec[] {
  if (typeof raw !== 'string' || !raw.trim() || raw.trim() === 'none') return [];
  const str = raw.trim();
  // Expand simple repeat(N, track)
  const repeatMatch = /^repeat\(\s*(\d+)\s*,\s*([^)]+)\s*\)$/i.exec(str);
  if (repeatMatch) {
    const count = Math.min(12, Math.max(1, Number(repeatMatch[1])));
    const inner = parseGridTracks(repeatMatch[2]);
    const expanded: GridTrackSpec[] = [];
    for (let i = 0; i < count; i += 1) {
      for (const item of inner) {
        expanded.push({ ...item, id: `tr-${i}-${Math.random().toString(36).slice(2, 6)}` });
      }
    }
    return expanded;
  }

  const tokens: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < str.length; i += 1) {
    if (str[i] === '(') depth += 1;
    else if (str[i] === ')') depth = Math.max(0, depth - 1);
    else if (/\s/.test(str[i]) && depth === 0) {
      const part = str.slice(start, i).trim();
      if (part) tokens.push(part);
      start = i + 1;
    }
  }
  const tail = str.slice(start).trim();
  if (tail) tokens.push(tail);

  return tokens.map((tok, idx) => {
    const id = `tr-${idx}`;
    const mm = /^minmax\(\s*([^,]+?)\s*,\s*([^)]+?)\s*\)$/i.exec(tok);
    if (mm) return { id, kind: 'minmax', min: mm[1].trim(), max: mm[2].trim() };
    if (tok === 'auto' || tok === 'min-content' || tok === 'max-content') {
      return { id, kind: tok };
    }
    const parsed = parseCssNumberAndUnit(tok);
    if (parsed && (parsed.unit === 'fr' || parsed.unit === 'px' || parsed.unit === '%')) {
      return { id, kind: parsed.unit, value: parsed.num };
    }
    return { id, kind: 'fr', value: 1 };
  });
}

export function serializeGridTracks(tracks: GridTrackSpec[]): string {
  if (!tracks.length) return '';
  return tracks
    .slice(0, 24)
    .map((tr) => {
      if (tr.kind === 'auto' || tr.kind === 'min-content' || tr.kind === 'max-content') return tr.kind;
      if (tr.kind === 'minmax') {
        const min = validateTrackToken(tr.min || '0') || '0';
        const max = validateTrackToken(tr.max || '1fr') || '1fr';
        return `minmax(${min}, ${max})`;
      }
      const val = Number.isFinite(Number(tr.value)) ? Math.max(0, Number(tr.value)) : 1;
      return `${val}${tr.kind}`;
    })
    .join(' ');
}

function parseStops(rawStops: string[]): GradientStop[] {
  const stops: GradientStop[] = [];
  rawStops.forEach((seg, idx) => {
    const m = /^(.+?)(?:\s+(-?\d+(?:\.\d+)?)%)?$/.exec(seg.trim());
    if (!m) return;
    const color = sanitizeCssColor(m[1].trim(), '');
    if (!color) return;
    const pos = m[2] !== undefined
      ? Math.max(0, Math.min(100, Number(m[2])))
      : rawStops.length === 1
      ? 0
      : Math.round((idx / (rawStops.length - 1)) * 100);
    stops.push({ id: `st-${idx}`, color, position: pos });
  });
  return stops;
}

export function parseBackgroundLayers(bgImage?: string): BackgroundLayer[] {
  if (!bgImage || bgImage === 'none') return [];
  const parts = splitTopLevelCommas(bgImage);
  const layers: BackgroundLayer[] = [];
  parts.forEach((part, idx) => {
    const id = `bg-${idx}`;
    const urlM = /^url\(\s*(['"]?)(.*?)\1\s*\)$/i.exec(part);
    if (urlM) {
      layers.push({ id, type: 'image', enabled: true, imageUrl: urlM[2] });
      return;
    }
    const linM = /^linear-gradient\((.+)\)$/i.exec(part);
    if (linM) {
      const args = splitTopLevelCommas(linM[1]);
      let angle = 180;
      let stopStart = 0;
      const degM = /^(-?\d+(?:\.\d+)?)deg$/i.exec(args[0] || '');
      if (degM) {
        angle = Number(degM[1]);
        stopStart = 1;
      } else if (/^to\s+/i.test(args[0] || '')) {
        const dir = args[0].toLowerCase();
        angle = dir.includes('right') ? 90 : dir.includes('left') ? 270 : dir.includes('top') ? 0 : 180;
        stopStart = 1;
      }
      layers.push({
        id,
        type: 'linear-gradient',
        enabled: true,
        angle,
        stops: parseStops(args.slice(stopStart)),
      });
      return;
    }
    const radM = /^radial-gradient\((.+)\)$/i.exec(part);
    if (radM) {
      const args = splitTopLevelCommas(radM[1]);
      let radialShape: 'circle' | 'ellipse' = 'ellipse';
      let radialPosition = 'center';
      let stopStart = 0;
      if (args[0] && /^(circle|ellipse)/i.test(args[0])) {
        const head = args[0].toLowerCase();
        radialShape = head.includes('circle') ? 'circle' : 'ellipse';
        const atIdx = head.indexOf('at ');
        if (atIdx >= 0) radialPosition = head.slice(atIdx + 3).trim();
        stopStart = 1;
      }
      layers.push({
        id,
        type: 'radial-gradient',
        enabled: true,
        radialShape,
        radialPosition,
        stops: parseStops(args.slice(stopStart)),
      });
      return;
    }
    const conM = /^conic-gradient\((.+)\)$/i.exec(part);
    if (conM) {
      const args = splitTopLevelCommas(conM[1]);
      let angle = 0;
      let stopStart = 0;
      const fromM = /^from\s+(-?\d+(?:\.\d+)?)deg/i.exec(args[0] || '');
      if (fromM) {
        angle = Number(fromM[1]);
        stopStart = 1;
      }
      layers.push({
        id,
        type: 'conic-gradient',
        enabled: true,
        angle,
        stops: parseStops(args.slice(stopStart)),
      });
    }
  });
  return layers;
}

export function serializeBackgroundLayer(layer: BackgroundLayer): string {
  if (!layer.enabled) return '';
  if (layer.type === 'image' && layer.imageUrl) {
    return sanitizeBackgroundImageCss(`url("${layer.imageUrl}")`);
  }
  const stops = (layer.stops || [])
    .slice(0, 12)
    .map((s) => `${sanitizeCssColor(s.color, '#000000')} ${Math.max(0, Math.min(100, Number(s.position) || 0))}%`)
    .join(', ');
  if (!stops) return '';
  if (layer.type === 'linear-gradient') {
    const angle = Math.max(-360, Math.min(360, Number(layer.angle ?? 180) || 0));
    return `linear-gradient(${angle}deg, ${stops})`;
  }
  if (layer.type === 'radial-gradient') {
    const shape = layer.radialShape === 'circle' ? 'circle' : 'ellipse';
    const pos = sanitizeCssValue(layer.radialPosition || 'center', 'center');
    return `radial-gradient(${shape} at ${pos}, ${stops})`;
  }
  if (layer.type === 'conic-gradient') {
    const angle = Math.max(-360, Math.min(360, Number(layer.angle ?? 0) || 0));
    return `conic-gradient(from ${angle}deg, ${stops})`;
  }
  return '';
}

export function serializeBackgroundLayers(layers: BackgroundLayer[]): string {
  const parts = layers
    .filter((l) => l.enabled && l.type !== 'solid')
    .slice(0, 8)
    .map(serializeBackgroundLayer)
    .filter(Boolean);
  return parts.join(', ');
}

export function parseBoxShadows(raw: unknown): BoxShadowItem[] {
  if (typeof raw !== 'string' || !raw.trim() || raw.trim().toLowerCase() === 'none') return [];
  const entries = splitTopLevelCommas(raw);
  const out: BoxShadowItem[] = [];
  entries.slice(0, 10).forEach((entry, idx) => {
    let text = entry.trim();
    const inset = /^inset\b/i.test(text);
    if (inset) text = text.replace(/^inset\s+/i, '');
    const m = /^(-?\d+(?:\.\d+)?)(?:px)?\s+(-?\d+(?:\.\d+)?)(?:px)?(?:\s+(\d+(?:\.\d+)?)(?:px)?)?(?:\s+(-?\d+(?:\.\d+)?)(?:px)?)?(?:\s+(.+))?$/i.exec(
      text
    );
    if (!m) return;
    const x = Math.max(-500, Math.min(500, Number(m[1])));
    const y = Math.max(-500, Math.min(500, Number(m[2])));
    const blur = Math.max(0, Math.min(500, Number(m[3] ?? 0)));
    const spread = Math.max(-200, Math.min(200, Number(m[4] ?? 0)));
    const color = sanitizeCssColor(m[5] || 'rgba(0,0,0,0.15)', 'rgba(0,0,0,0.15)');
    out.push({ id: `sh-${idx}`, enabled: true, inset, x, y, blur, spread, color });
  });
  return out;
}

export function serializeBoxShadows(items: BoxShadowItem[]): string {
  const active = items.filter((s) => s.enabled).slice(0, 10);
  if (active.length === 0) return '';
  return active
    .map((s) => {
      const x = Math.max(-500, Math.min(500, Number(s.x) || 0));
      const y = Math.max(-500, Math.min(500, Number(s.y) || 0));
      const blur = Math.max(0, Math.min(500, Number(s.blur) || 0));
      const spread = Math.max(-200, Math.min(200, Number(s.spread) || 0));
      const color = sanitizeCssColor(s.color, 'rgba(0,0,0,0.15)');
      return `${s.inset ? 'inset ' : ''}${x}px ${y}px ${blur}px ${spread}px ${color}`;
    })
    .join(', ');
}

export function parseTextShadows(raw: unknown): TextShadowItem[] {
  if (typeof raw !== 'string' || !raw.trim() || raw.trim().toLowerCase() === 'none') return [];
  const entries = splitTopLevelCommas(raw);
  const out: TextShadowItem[] = [];
  entries.slice(0, 6).forEach((entry, idx) => {
    const m = /^(-?\d+(?:\.\d+)?)(?:px)?\s+(-?\d+(?:\.\d+)?)(?:px)?(?:\s+(\d+(?:\.\d+)?)(?:px)?)?(?:\s+(.+))?$/i.exec(
      entry.trim()
    );
    if (!m) return;
    out.push({
      id: `tsh-${idx}`,
      enabled: true,
      x: Math.max(-200, Math.min(200, Number(m[1]))),
      y: Math.max(-200, Math.min(200, Number(m[2]))),
      blur: Math.max(0, Math.min(200, Number(m[3] ?? 0))),
      color: sanitizeCssColor(m[4] || 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.25)'),
    });
  });
  return out;
}

export function serializeTextShadows(items: TextShadowItem[]): string {
  const active = items.filter((s) => s.enabled).slice(0, 6);
  if (active.length === 0) return '';
  return active
    .map((s) => {
      const x = Math.max(-200, Math.min(200, Number(s.x) || 0));
      const y = Math.max(-200, Math.min(200, Number(s.y) || 0));
      const blur = Math.max(0, Math.min(200, Number(s.blur) || 0));
      const color = sanitizeCssColor(s.color, 'rgba(0,0,0,0.25)');
      return `${x}px ${y}px ${blur}px ${color}`;
    })
    .join(', ');
}

const FILTER_BOUNDS: Record<CssFilterFunctionName, { min: number; max: number; unit: string }> = {
  blur: { min: 0, max: 60, unit: 'px' },
  brightness: { min: 0, max: 300, unit: '%' },
  contrast: { min: 0, max: 300, unit: '%' },
  grayscale: { min: 0, max: 100, unit: '%' },
  saturate: { min: 0, max: 300, unit: '%' },
  sepia: { min: 0, max: 100, unit: '%' },
  'hue-rotate': { min: -360, max: 360, unit: 'deg' },
  invert: { min: 0, max: 100, unit: '%' },
  opacity: { min: 0, max: 100, unit: '%' },
  'drop-shadow': { min: 0, max: 100, unit: 'px' },
};

export function parseFilters(raw: unknown): FilterItem[] {
  if (typeof raw !== 'string' || !raw.trim() || raw.trim().toLowerCase() === 'none') return [];
  const fnRe = /(blur|brightness|contrast|grayscale|saturate|sepia|hue-rotate|invert|opacity|drop-shadow)\(([^()]+(?:\([^()]*\)[^()]*)?)\)/gi;
  const out: FilterItem[] = [];
  let m: RegExpExecArray | null;
  let idx = 0;
  while ((m = fnRe.exec(raw)) !== null && idx < 10) {
    const fn = m[1].toLowerCase() as CssFilterFunctionName;
    const arg = m[2].trim();
    if (fn === 'drop-shadow') {
      const dm = /^(-?\d+(?:\.\d+)?)(?:px)?\s+(-?\d+(?:\.\d+)?)(?:px)?(?:\s+(\d+(?:\.\d+)?)(?:px)?)?(?:\s+(.+))?$/i.exec(arg);
      if (dm) {
        out.push({
          id: `flt-${idx++}`,
          enabled: true,
          fn,
          value: 0,
          unit: 'px',
          dropShadow: {
            x: Math.max(-100, Math.min(100, Number(dm[1]))),
            y: Math.max(-100, Math.min(100, Number(dm[2]))),
            blur: Math.max(0, Math.min(80, Number(dm[3] ?? 4))),
            color: sanitizeCssColor(dm[4] || 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.25)'),
          },
        });
      }
      continue;
    }
    const parsed = parseCssNumberAndUnit(arg);
    const bounds = FILTER_BOUNDS[fn];
    if (!parsed || !bounds) continue;
    let num = parsed.num;
    if (bounds.unit === '%' && parsed.unit === '') {
      num = num * 100;
    }
    const clamped = Math.max(bounds.min, Math.min(bounds.max, num));
    out.push({ id: `flt-${idx++}`, enabled: true, fn, value: clamped, unit: bounds.unit });
  }
  return out;
}

export function serializeFilters(items: FilterItem[]): string {
  const active = items.filter((f) => f.enabled).slice(0, 10);
  if (active.length === 0) return '';
  return active
    .map((f) => {
      if (f.fn === 'drop-shadow') {
        const ds = f.dropShadow || { x: 0, y: 4, blur: 8, color: 'rgba(0,0,0,0.25)' };
        return `drop-shadow(${Math.max(-100, Math.min(100, ds.x))}px ${Math.max(-100, Math.min(100, ds.y))}px ${Math.max(0, Math.min(80, ds.blur))}px ${sanitizeCssColor(ds.color, 'rgba(0,0,0,0.25)')})`;
      }
      const b = FILTER_BOUNDS[f.fn];
      const val = Math.max(b.min, Math.min(b.max, Number(f.value) || 0));
      return `${f.fn}(${val}${b.unit})`;
    })
    .join(' ');
}

export function parseTransformConfig(raw: unknown, origin = 'center'): TransformConfig {
  const cfg: TransformConfig = {
    translateX: '0px',
    translateY: '0px',
    translateZ: '0px',
    rotate: '0deg',
    rotateX: '0deg',
    rotateY: '0deg',
    scaleX: 1,
    scaleY: 1,
    skewX: '0deg',
    skewY: '0deg',
    perspective: '',
    origin: origin || 'center',
  };
  if (typeof raw !== 'string' || !raw.trim() || raw.trim().toLowerCase() === 'none') return cfg;
  const fnRe = /(translateX|translateY|translateZ|rotateX|rotateY|rotate|scaleX|scaleY|scale|skewX|skewY|perspective)\(([^)]+)\)/gi;
  let m: RegExpExecArray | null;
  while ((m = fnRe.exec(raw)) !== null) {
    const fn = m[1];
    const val = m[2].trim();
    if (fn === 'scale') {
      const n = Number(val);
      if (Number.isFinite(n)) {
        cfg.scaleX = n;
        cfg.scaleY = n;
      }
    } else if (fn === 'scaleX') {
      const n = Number(val);
      if (Number.isFinite(n)) cfg.scaleX = n;
    } else if (fn === 'scaleY') {
      const n = Number(val);
      if (Number.isFinite(n)) cfg.scaleY = n;
    } else if (fn in cfg) {
      (cfg as unknown as Record<string, string | number>)[fn] = val;
    }
  }
  return cfg;
}

export function serializeTransformConfig(cfg: TransformConfig): string {
  const parts: string[] = [];
  if (cfg.perspective && cfg.perspective !== '0px' && cfg.perspective !== 'none') {
    const p = parseCssNumberAndUnit(cfg.perspective);
    if (p && p.num > 0) parts.push(`perspective(${p.num}${p.unit || 'px'})`);
  }
  const tx = parseCssNumberAndUnit(cfg.translateX);
  if (tx && tx.num !== 0) parts.push(`translateX(${tx.num}${tx.unit || 'px'})`);
  const ty = parseCssNumberAndUnit(cfg.translateY);
  if (ty && ty.num !== 0) parts.push(`translateY(${ty.num}${ty.unit || 'px'})`);
  const tz = parseCssNumberAndUnit(cfg.translateZ);
  if (tz && tz.num !== 0) parts.push(`translateZ(${tz.num}${tz.unit || 'px'})`);
  const rot = parseCssNumberAndUnit(cfg.rotate);
  if (rot && rot.num !== 0) parts.push(`rotate(${rot.num}deg)`);
  const rx = parseCssNumberAndUnit(cfg.rotateX);
  if (rx && rx.num !== 0) parts.push(`rotateX(${rx.num}deg)`);
  const ry = parseCssNumberAndUnit(cfg.rotateY);
  if (ry && ry.num !== 0) parts.push(`rotateY(${ry.num}deg)`);
  if (cfg.scaleX !== 1 || cfg.scaleY !== 1) {
    if (cfg.scaleX === cfg.scaleY) parts.push(`scale(${cfg.scaleX})`);
    else {
      if (cfg.scaleX !== 1) parts.push(`scaleX(${cfg.scaleX})`);
      if (cfg.scaleY !== 1) parts.push(`scaleY(${cfg.scaleY})`);
    }
  }
  const sx = parseCssNumberAndUnit(cfg.skewX);
  if (sx && sx.num !== 0) parts.push(`skewX(${sx.num}deg)`);
  const sy = parseCssNumberAndUnit(cfg.skewY);
  if (sy && sy.num !== 0) parts.push(`skewY(${sy.num}deg)`);
  return parts.join(' ');
}

const ALLOWED_TRANSITION_PROPS = new Set([
  'all', 'opacity', 'transform', 'background', 'background-color', 'color',
  'border-color', 'border-radius', 'box-shadow', 'width', 'height', 'padding', 'margin', 'filter',
]);

const ALLOWED_TIMING_RE = /^(ease|linear|ease-in|ease-out|ease-in-out|cubic-bezier\(\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*\))$/i;

export function parseTransitions(raw: unknown): TransitionItem[] {
  if (typeof raw !== 'string' || !raw.trim() || raw.trim().toLowerCase() === 'none') return [];
  const entries = splitTopLevelCommas(raw);
  const out: TransitionItem[] = [];
  entries.slice(0, 10).forEach((entry, idx) => {
    const tokens = entry.trim().match(/(?:[^\s(]+|\([^)]*\))+/g) || [];
    const firstTok = tokens[0];
    if (!firstTok) return;
    const prop = firstTok.toLowerCase();
    if (!ALLOWED_TRANSITION_PROPS.has(prop)) return;
    const durParsed = parseCssNumberAndUnit(tokens[1] || '200ms');
    const durationMs = durParsed
      ? Math.max(0, Math.min(10000, durParsed.unit === 's' ? durParsed.num * 1000 : durParsed.num))
      : 200;
    let timing = 'ease';
    let delayMs = 0;
    for (const tok of tokens.slice(2)) {
      if (ALLOWED_TIMING_RE.test(tok)) timing = tok;
      else {
        const dp = parseCssNumberAndUnit(tok);
        if (dp) delayMs = Math.max(0, Math.min(10000, dp.unit === 's' ? dp.num * 1000 : dp.num));
      }
    }
    out.push({ id: `tr-${idx}`, property: prop, durationMs, delayMs, timing });
  });
  return out;
}

export function serializeTransitions(items: TransitionItem[]): string {
  if (!items.length) return '';
  return items
    .slice(0, 10)
    .map((item) => {
      const prop = ALLOWED_TRANSITION_PROPS.has(item.property) ? item.property : 'all';
      const dur = Math.max(0, Math.min(10000, Number(item.durationMs) || 200));
      const delay = Math.max(0, Math.min(10000, Number(item.delayMs) || 0));
      const timing = ALLOWED_TIMING_RE.test(item.timing) ? item.timing : 'ease';
      return delay > 0 ? `${prop} ${dur}ms ${timing} ${delay}ms` : `${prop} ${dur}ms ${timing}`;
    })
    .join(', ');
}
