import DOMPurify from 'isomorphic-dompurify';

/**
 * Central HTML sanitization for CanvasCraft.
 *
 * Every user-controlled HTML sink (RichText, Embed, blog content, theme logo
 * SVG) must pass through one of these helpers. DOMPurify runs with a jsdom
 * fallback on the server, so SSR output is sanitized too.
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
  'clipPath', 'mask', 'use',
];

const SVG_ATTRS = [
  'aria-hidden', 'class', 'clip-path', 'cx', 'cy', 'd', 'fill', 'fill-opacity',
  'fill-rule', 'gradientUnits', 'height', 'id', 'offset', 'opacity', 'points',
  'r', 'role', 'rx', 'ry', 'stop-color', 'stop-opacity', 'stroke',
  'stroke-linecap', 'stroke-linejoin', 'stroke-width', 'transform', 'viewBox',
  'width', 'x', 'x1', 'x2', 'y', 'y1', 'y2', 'xmlns',
];

export function sanitizeHtml(input: unknown): string {
  if (input == null) return '';
  const value = String(input);
  if (!value) return '';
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
  return DOMPurify.sanitize(value, {
    ALLOWED_TAGS: SVG_TAGS,
    ALLOWED_ATTR: SVG_ATTRS,
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['onload', 'onerror', 'onclick', 'href', 'xlink:href'],
    ALLOW_UNKNOWN_PROTOCOLS: false,
  });
}

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);

/**
 * Returns a safe URL or "#" for unsafe protocols (javascript:, data: text/html).
 * Inline images may use a base64 data URL.
 */
export function sanitizeUrl(input: unknown): string {
  if (input == null) return '#';
  const value = String(input).trim();
  if (!value) return '#';
  if (value.startsWith('#') || value.startsWith('/') || value.startsWith('./') || value.startsWith('../')) {
    return value;
  }
  if (/^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(value)) return value;
  try {
    const url = new URL(value);
    if (SAFE_PROTOCOLS.has(url.protocol)) return value;
    return '#';
  } catch {
    // Relative URL without a leading slash, e.g. "pricing.html".
    if (/^[a-z0-9._~!$&'()*+,;=:@/-]+$/i.test(value)) return value;
    return '#';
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
