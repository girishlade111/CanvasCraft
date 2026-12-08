import DOMPurify from 'isomorphic-dompurify';

/**
 * Central HTML, SVG, CSS, URL, and Export sanitization for CanvasCraft.
 *
 * Every untrusted HTML sink, SVG logo, style value, URL context, and exported
 * path/script payload passes through the context-appropriate helper here.
 */

const HTML_TAGS = [
  'a', 'abbr', 'b', 'blockquote', 'br', 'caption', 'code', 'del', 'div',
  'em', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr',
  'i', 'img', 'ins', 'kbd', 'li', 'mark', 'ol', 'p', 'pre', 's', 'small',
  'span', 'strong', 'sub', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th',
  'thead', 'tr', 'u', 'ul', 'video', 'source',
];

const HTML_ATTRS = [
  'alt', 'class', 'colspan', 'controls', 'height', 'href', 'id', 'loading',
  'rel', 'rowspan', 'src', 'style', 'target', 'title', 'width',
];

const SVG_TAGS = [
  'svg', 'g', 'path', 'circle', 'ellipse', 'line', 'polygon', 'polyline',
  'rect', 'defs', 'linearGradient', 'radialGradient', 'stop', 'title', 'desc',
  'clipPath', 'mask', 'text', 'tspan',
];

const SVG_ATTRS = [
  'aria-hidden', 'class', 'clip-path', 'cx', 'cy', 'd', 'fill', 'fill-opacity',
  'fill-rule', 'font-family', 'font-size', 'font-weight', 'gradientUnits',
  'height', 'id', 'offset', 'opacity', 'points', 'r', 'role', 'rx', 'ry',
  'stop-color', 'stop-opacity', 'stroke', 'stroke-linecap', 'stroke-linejoin',
  'stroke-opacity', 'stroke-width', 'text-anchor', 'transform', 'viewBox',
  'width', 'x', 'x1', 'x2', 'y', 'y1', 'y2', 'xmlns',
];

const ALLOWED_RICH_STYLE_PROPS = new Set([
  'background',
  'background-color',
  'border',
  'border-bottom',
  'border-color',
  'border-left',
  'border-radius',
  'border-right',
  'border-top',
  'color',
  'display',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'gap',
  'height',
  'letter-spacing',
  'line-height',
  'list-style',
  'list-style-type',
  'margin',
  'margin-bottom',
  'margin-left',
  'margin-right',
  'margin-top',
  'max-width',
  'min-width',
  'opacity',
  'padding',
  'padding-bottom',
  'padding-left',
  'padding-right',
  'padding-top',
  'text-align',
  'text-decoration',
  'text-transform',
  'vertical-align',
  'width',
]);

const UNSAFE_CSS_VALUE_RE = /(?:url\s*\(|expression\s*\(|@import|-moz-binding|behavior\s*:|<|>|\/\*|\*\/|\\|;|\{|\})/i;

/**
 * Sanitize an inline CSS `style="..."` string from rich text or custom HTML.
 * Drops positioning, z-index, external url() fetches, and CSS injection payloads.
 */
export function sanitizeInlineStyleString(styleText: unknown): string {
  if (typeof styleText !== 'string' || !styleText.trim()) return '';
  const kept: string[] = [];
  for (const decl of styleText.split(';')) {
    const colon = decl.indexOf(':');
    if (colon <= 0) continue;
    const prop = decl.slice(0, colon).trim().toLowerCase();
    const val = decl.slice(colon + 1).trim();
    if (!ALLOWED_RICH_STYLE_PROPS.has(prop)) continue;
    if (!val || val.length > 200) continue;
    if (UNSAFE_CSS_VALUE_RE.test(val)) continue;
    if (prop === 'display' && val.toLowerCase() === 'none') continue;
    kept.push(`${prop}:${val}`);
  }
  return kept.join(';');
}

/** Sanitize a single CSS property value for block styles / exported CSS. */
export function sanitizeCssValue(value: unknown, fallback = ''): string {
  if (value == null) return fallback;
  const clean = String(value).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!clean || clean.length > 200) return fallback;
  if (UNSAFE_CSS_VALUE_RE.test(clean)) return fallback;
  return clean;
}

/** Sanitize a CSS color value (hex, rgb/rgba, hsl/hsla, CSS var, or named color). */
export function sanitizeCssColor(value: unknown, fallback = '#1b6c80'): string {
  const clean = sanitizeCssValue(value, fallback);
  if (
    /^#[0-9a-f]{3,8}$/i.test(clean) ||
    /^(rgb|rgba|hsl|hsla)\([0-9.,%\s+-]+\)$/i.test(clean) ||
    /^var\(--[a-z0-9_-]+\)$/i.test(clean) ||
    /^(transparent|currentcolor|inherit|[a-z]{3,24})$/i.test(clean)
  ) {
    return clean;
  }
  return fallback;
}

/** Restrict CSS class/id fragments to safe identifier characters. */
export function safeCssId(value: unknown, fallback = 'block'): string {
  const clean = String(value ?? '').replace(/[^A-Za-z0-9_-]/g, '');
  return clean || fallback;
}

const SAFE_GRADIENT_FN_RE = /^(linear-gradient|radial-gradient|conic-gradient)\(([^;{}<>\\]+)\)$/i;

/**
 * Sanitize a CSS background-image value containing validated gradients or image url()s.
 * Every url(...) is routed strictly through sanitizeImageUrl; arbitrary CSS injection tokens are rejected.
 */
export function sanitizeBackgroundImageCss(value: unknown): string {
  if (value == null) return '';
  const raw = String(value).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!raw || raw.length > 2000) return '';
  if (raw.toLowerCase() === 'none') return 'none';
  if (/(?:expression\s*\(|@import|-moz-binding|behavior\s*:|<|>|\/\*|\*\/|\\|;|\{|\})/i.test(raw)) {
    return '';
  }

  // Split top-level comma-separated layers (respecting parentheses depth)
  const layers: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      layers.push(raw.slice(start, i).trim());
      start = i + 1;
    }
  }
  layers.push(raw.slice(start).trim());

  const cleanLayers: string[] = [];
  for (const layer of layers.slice(0, 8)) {
    if (!layer) continue;
    if (layer.toLowerCase() === 'none') {
      cleanLayers.push('none');
      continue;
    }
    const urlMatch = /^url\(\s*(['"]?)(.*?)\1\s*\)$/i.exec(layer);
    if (urlMatch) {
      const safeUrl = sanitizeImageUrl(urlMatch[2]);
      if (safeUrl) {
        cleanLayers.push(`url("${safeUrl.replace(/"/g, '%22')}")`);
      }
      continue;
    }
    const gradMatch = SAFE_GRADIENT_FN_RE.exec(layer);
    if (gradMatch && !/url\s*\(/i.test(layer)) {
      cleanLayers.push(layer);
    }
  }

  return cleanLayers.join(', ');
}

let hooksRegistered = false;
function ensureDomPurifyHooks(): void {
  if (hooksRegistered) return;
  hooksRegistered = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if ('hasAttribute' in node && typeof node.hasAttribute === 'function') {
      if (node.hasAttribute('style')) {
        const cleaned = sanitizeInlineStyleString(node.getAttribute('style'));
        if (cleaned) {
          node.setAttribute('style', cleaned);
        } else {
          node.removeAttribute('style');
        }
      }
      if (node.tagName === 'A' && node.getAttribute('target') === '_blank') {
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }
  });
}

export function sanitizeHtml(input: unknown): string {
  if (input == null) return '';
  const value = String(input);
  if (!value) return '';
  ensureDomPurifyHooks();
  return DOMPurify.sanitize(value, {
    ALLOWED_TAGS: HTML_TAGS,
    ALLOWED_ATTR: HTML_ATTRS,
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'style', 'link', 'meta', 'base'],
    FORBID_ATTR: ['srcdoc', 'formaction', 'onerror', 'onload', 'onclick'],
    ALLOW_UNKNOWN_PROTOCOLS: false,
  });
}

export function sanitizeSvg(input: unknown): string {
  if (input == null) return '';
  const value = String(input);
  if (!value) return '';
  // Explicit allowlist instead of USE_PROFILES: DOMPurify lets USE_PROFILES
  // override ALLOWED_TAGS, which would silently widen the SVG surface.
  const cleaned = DOMPurify.sanitize(value, {
    ALLOWED_TAGS: SVG_TAGS,
    ALLOWED_ATTR: SVG_ATTRS,
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: [
      'script', 'foreignObject', 'iframe', 'object', 'embed',
      'use', 'animate', 'animateTransform', 'animateMotion', 'set', 'handler',
    ],
    FORBID_ATTR: ['onload', 'onerror', 'onclick', 'href', 'xlink:href', 'style'],
    ALLOW_UNKNOWN_PROTOCOLS: false,
  });
  return cleaned.includes('<svg') ? cleaned : '';
}

const SAFE_LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);
const SAFE_WEB_PROTOCOLS = new Set(['http:', 'https:']);
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

function normalizeUrlInput(input: unknown): string {
  if (input == null) return '';
  // Remove ASCII control characters (including tabs/newlines used to bypass protocol checks).
  return String(input).replace(/[\u0000-\u001f\u007f]/g, '').trim();
}

function isSafeRelativePath(value: string): boolean {
  if (!value || value.startsWith('//')) return false;
  if (value.startsWith('#') || value.startsWith('/') || value.startsWith('./') || value.startsWith('../')) {
    return true;
  }
  // Relative path without scheme colon before first slash (e.g. "pricing.html", "assets/img.png").
  return /^[a-z0-9._~!$&'()*+,;=@/-]+$/i.test(value) && !/^[^/]*:/.test(value);
}

/**
 * Navigation link URL sanitizer (used for `<a href>`).
 * Allows http/https/mailto/tel and relative paths; rejects javascript:, data:, and // protocol-relative URLs.
 */
export function sanitizeLinkUrl(input: unknown): string {
  const value = normalizeUrlInput(input);
  if (!value) return '#';
  if (isSafeRelativePath(value)) return value;
  try {
    const url = new URL(value);
    if (SAFE_LINK_PROTOCOLS.has(url.protocol)) return value;
    return '#';
  } catch {
    return '#';
  }
}

/**
 * General URL sanitizer (backward-compatible helper that also accepts raster
 * base64 image data URLs). Prefer context-specific sanitizers for new code.
 */
export function sanitizeUrl(input: unknown): string {
  const value = normalizeUrlInput(input);
  if (!value) return '#';
  if (isSafeRelativePath(value)) return value;
  const rasterMatch = /^data:image\/(png|jpe?g|gif|webp|avif);base64,([A-Za-z0-9+/=]+)$/i.exec(value);
  if (rasterMatch && BASE64_RE.test(rasterMatch[2])) {
    return value;
  }
  try {
    const url = new URL(value);
    if (SAFE_LINK_PROTOCOLS.has(url.protocol)) return value;
    return '#';
  } catch {
    return '#';
  }
}

/**
 * Image URL sanitizer (`<img src>`). Allows https/http, relative paths,
 * verified raster base64 data URLs, and SVG data URLs only after `sanitizeSvg`.
 */
export function sanitizeImageUrl(input: unknown): string {
  const value = normalizeUrlInput(input);
  if (!value || value.startsWith('#')) return '';
  if (/^cc-asset:\/\/[A-Za-z0-9_.:-]+$/.test(value)) return value;
  if (isSafeRelativePath(value)) return value;

  const rasterMatch = /^data:image\/(png|jpe?g|gif|webp|avif);base64,([A-Za-z0-9+/=]+)$/i.exec(value);
  if (rasterMatch && BASE64_RE.test(rasterMatch[2])) {
    return value;
  }

  if (/^data:image\/svg\+xml/i.test(value)) {
    const commaIdx = value.indexOf(',');
    if (commaIdx === -1) return '';
    const meta = value.slice(0, commaIdx).toLowerCase();
    const payload = value.slice(commaIdx + 1);
    let rawSvg = '';
    try {
      if (meta.includes(';base64')) {
        rawSvg = atob(payload);
      } else {
        rawSvg = decodeURIComponent(payload);
      }
    } catch {
      return '';
    }
    const cleanSvg = sanitizeSvg(rawSvg);
    if (!cleanSvg) return '';
    return `data:image/svg+xml;utf8,${encodeURIComponent(cleanSvg)}`;
  }

  try {
    const url = new URL(value);
    if (SAFE_WEB_PROTOCOLS.has(url.protocol)) return value;
    return '';
  } catch {
    return '';
  }
}

/** Audio URL sanitizer (`<audio src>`). */
export function sanitizeAudioUrl(input: unknown): string {
  const value = normalizeUrlInput(input);
  if (!value || value.startsWith('#')) return '';
  if (isSafeRelativePath(value)) return value;
  const audioMatch = /^data:audio\/(mpeg|mp3|wav|ogg|webm|aac);base64,([A-Za-z0-9+/=]+)$/i.exec(value);
  if (audioMatch && BASE64_RE.test(audioMatch[2])) {
    return value;
  }
  try {
    const url = new URL(value);
    if (SAFE_WEB_PROTOCOLS.has(url.protocol)) return value;
    return '';
  } catch {
    return '';
  }
}

/**
 * Iframe embed URL sanitizer. Requires `https:` and optional allowlisted hosts.
 */
export function sanitizeIframeUrl(input: unknown, allowedHosts?: readonly string[]): string {
  const value = normalizeUrlInput(input);
  if (!value) return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return '';
    if (allowedHosts && allowedHosts.length > 0) {
      const host = url.hostname.toLowerCase();
      if (!allowedHosts.some((allowed) => host === allowed.toLowerCase())) {
        return '';
      }
    }
    return url.toString();
  } catch {
    return '';
  }
}

/**
 * Form endpoint and webhook URL sanitizer.
 * Only permits `https:` (or `http:` for local/explicit endpoints) without embedded credentials.
 */
export function sanitizeWebhookUrl(input: unknown): string {
  const value = normalizeUrlInput(input);
  if (!value) return '';
  try {
    const url = new URL(value);
    if (!SAFE_WEB_PROTOCOLS.has(url.protocol)) return '';
    if (url.username || url.password) return '';
    if (!url.hostname) return '';
    return url.toString();
  } catch {
    return '';
  }
}

/** Sanitize a URL redirect target (internal path or http/https URL). */
export function sanitizeRedirectTarget(input: unknown): string {
  const value = normalizeUrlInput(input);
  if (!value) return '/';
  if (isSafeRelativePath(value) && !value.startsWith('#')) return value;
  try {
    const url = new URL(value);
    if (SAFE_WEB_PROTOCOLS.has(url.protocol)) return url.toString();
    return '/';
  } catch {
    return '/';
  }
}

/** Strip control characters from media file names and cap the length. */
export function sanitizeFileName(input: unknown, fallback = 'upload'): string {
  const name = String(input ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '-')
    .replace(/[\\/:*?"<>|]/g, '-')
    .trim()
    .slice(0, 120);
  return name || fallback;
}

/** Produce a single-segment, path-traversal-safe slug for exported filenames/routes. */
export function safeSlug(input: unknown, fallback = 'page'): string {
  const cleaned = String(input ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  if (!cleaned || cleaned === '.' || cleaned === '..') return fallback;
  return cleaned;
}

/** Escape JSON embedded inside an HTML `<script>` tag so `</script>` cannot break out. */
export function safeJsonForHtmlScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{6,32}$/;
const VIMEO_ID_RE = /^[0-9]{4,20}$/;

/** Strictly validate and normalize YouTube/Vimeo embed URLs. */
export function safeVideoEmbedUrl(input: unknown): string | null {
  const value = normalizeUrlInput(input);
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
      return YOUTUBE_ID_RE.test(id) ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'www.youtube-nocookie.com') {
      const vParam = parsed.searchParams.get('v') ?? '';
      if (YOUTUBE_ID_RE.test(vParam)) {
        return `https://www.youtube.com/embed/${vParam}`;
      }
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts[0] === 'embed' && YOUTUBE_ID_RE.test(parts[1] ?? '')) {
        return `https://www.youtube.com/embed/${parts[1]}`;
      }
      return null;
    }
    if (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') {
      const parts = parsed.pathname.split('/').filter(Boolean);
      const id = parts[0] === 'video' ? (parts[1] ?? '') : (parts[0] ?? '');
      return VIMEO_ID_RE.test(id) ? `https://player.vimeo.com/video/${id}` : null;
    }
  } catch {
    return null;
  }
  return null;
}
