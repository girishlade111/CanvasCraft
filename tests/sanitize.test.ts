import { describe, expect, it } from 'vitest';
import { sanitizeFileName, sanitizeHtml, sanitizeSvg, sanitizeUrl } from '@/lib/sanitize';

describe('sanitizeHtml', () => {
  it('removes script tags and event handlers', () => {
    const dirty = '<p>Safe</p><script>alert(1)</script><img src="x" onerror="alert(2)">';
    const clean = sanitizeHtml(dirty);
    expect(clean).not.toContain('<script');
    expect(clean.toLowerCase()).not.toContain('onerror');
  });

  it('removes javascript: links but keeps safe markup', () => {
    const clean = sanitizeHtml('<a href="javascript:alert(1)">go</a><strong>ok</strong>');
    expect(clean.toLowerCase()).not.toContain('javascript:');
    expect(clean).toContain('<strong>ok</strong>');
  });

  it('returns empty string for nullish input', () => {
    expect(sanitizeHtml(null)).toBe('');
    expect(sanitizeHtml(undefined)).toBe('');
  });
});

describe('sanitizeSvg', () => {
  it('strips script and event attributes from SVG', () => {
    const dirty = '<svg onload="alert(1)"><script>alert(2)</script><rect width="10" height="10" /></svg>';
    const clean = sanitizeSvg(dirty);
    expect(clean.toLowerCase()).not.toContain('onload');
    expect(clean.toLowerCase()).not.toContain('<script');
    expect(clean).toContain('<rect');
  });
});

describe('sanitizeUrl', () => {
  it('blocks javascript and data:text/html URLs', () => {
    expect(sanitizeUrl('javascript:alert(1)')).toBe('#');
    expect(sanitizeUrl('data:text/html;base64,PHNjcmlwdD4=')).toBe('#');
  });

  it('keeps https, mailto, relative and image data URLs', () => {
    expect(sanitizeUrl('https://example.com')).toBe('https://example.com');
    expect(sanitizeUrl('mailto:a@b.com')).toBe('mailto:a@b.com');
    expect(sanitizeUrl('/pricing')).toBe('/pricing');
    expect(sanitizeUrl('#section')).toBe('#section');
    expect(sanitizeUrl('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
  });
});

describe('sanitizeFileName', () => {
  it('strips path separators and control characters', () => {
    expect(sanitizeFileName('../evil\nname?.png')).toBe('..-evil-name-.png');
  });

  it('falls back for empty names', () => {
    expect(sanitizeFileName('')).toBe('upload');
    expect(sanitizeFileName(null, 'asset')).toBe('asset');
  });
});
