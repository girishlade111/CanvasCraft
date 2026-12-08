import { describe, expect, it } from 'vitest';
import {
  safeJsonForHtmlScript,
  safeSlug,
  safeVideoEmbedUrl,
  sanitizeAudioUrl,
  sanitizeFileName,
  sanitizeHtml,
  sanitizeIframeUrl,
  sanitizeImageUrl,
  sanitizeInlineStyleString,
  sanitizeLinkUrl,
  sanitizeSvg,
  sanitizeUrl,
  sanitizeWebhookUrl,
} from '@/lib/sanitize';
import { generateSite } from '@/lib/editor-export';
import { generateNextJsProject } from '@/lib/nextjs-export';
import { starterProject } from '@/lib/editor-data';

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

  it('strips overlay positioning, z-index, and url() from inline style attributes while preserving safe text styles', () => {
    const dirty = '<p style="color:#123456;position:fixed;inset:0;z-index:99999;background:url(https://evil.example/track)">Hello</p>';
    const clean = sanitizeHtml(dirty);
    expect(clean).toContain('color:#123456');
    expect(clean.toLowerCase()).not.toContain('position');
    expect(clean.toLowerCase()).not.toContain('z-index');
    expect(clean.toLowerCase()).not.toContain('url(');

    expect(sanitizeInlineStyleString('font-weight:600;behavior:url(x.htc);display:none')).toBe('font-weight:600');
  });

  it('returns empty string for nullish input', () => {
    expect(sanitizeHtml(null)).toBe('');
    expect(sanitizeHtml(undefined)).toBe('');
  });
});

describe('sanitizeSvg', () => {
  it('strips script, event attributes, foreignObject, and use tags from SVG', () => {
    const dirty = '<svg onload="alert(1)"><script>alert(2)</script><foreignObject><div>bad</div></foreignObject><use href="https://evil.com/x.svg#id"/><rect width="10" height="10" /></svg>';
    const clean = sanitizeSvg(dirty);
    expect(clean.toLowerCase()).not.toContain('onload');
    expect(clean.toLowerCase()).not.toContain('<script');
    expect(clean.toLowerCase()).not.toContain('foreignobject');
    expect(clean.toLowerCase()).not.toContain('<use');
    expect(clean).toContain('<rect');
  });
});

describe('context-specific URL sanitization', () => {
  it('blocks javascript, data:text/html, control-char obfuscation, and protocol-relative URLs', () => {
    expect(sanitizeUrl('javascript:alert(1)')).toBe('#');
    expect(sanitizeUrl("java\tscript:alert(1)")).toBe('#');
    expect(sanitizeUrl('data:text/html;base64,PHNjcmlwdD4=')).toBe('#');
    expect(sanitizeLinkUrl('//evil.example/phish')).toBe('#');
    expect(sanitizeLinkUrl('data:image/png;base64,AAAA')).toBe('#');
  });

  it('validates image, audio, iframe, and webhook URLs according to context', () => {
    expect(sanitizeImageUrl('https://example.com/a.png')).toBe('https://example.com/a.png');
    expect(sanitizeImageUrl('mailto:a@b.com')).toBe('');
    expect(sanitizeImageUrl('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');

    const cleanSvgData = sanitizeImageUrl(
      `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="5" height="5"/></svg>')}`
    );
    expect(cleanSvgData).toContain('data:image/svg+xml;utf8,');
    expect(decodeURIComponent(cleanSvgData).toLowerCase()).not.toContain('<script');

    expect(sanitizeAudioUrl('https://cdn.example.com/song.mp3')).toBe('https://cdn.example.com/song.mp3');
    expect(sanitizeAudioUrl('javascript:alert(1)')).toBe('');

    expect(sanitizeIframeUrl('http://youtube.com/embed/abc', ['youtube.com'])).toBe('');
    expect(sanitizeIframeUrl('https://evil.com/embed/abc', ['www.youtube.com'])).toBe('');
    expect(sanitizeIframeUrl('https://www.youtube.com/embed/abc', ['www.youtube.com'])).toBe('https://www.youtube.com/embed/abc');

    expect(sanitizeWebhookUrl('https://hooks.example.com/wh')).toBe('https://hooks.example.com/wh');
    expect(sanitizeWebhookUrl('https://user:pass@hooks.example.com/wh')).toBe('');
    expect(sanitizeWebhookUrl('mailto:admin@example.com')).toBe('');

    expect(safeVideoEmbedUrl('https://youtu.be/dQw4w9WgXcQ?t=1')).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ');
    expect(safeVideoEmbedUrl('https://youtu.be/../../evil')).toBeNull();
  });

  it('keeps https, mailto, relative and image data URLs in sanitizeUrl', () => {
    expect(sanitizeUrl('https://example.com')).toBe('https://example.com');
    expect(sanitizeUrl('mailto:a@b.com')).toBe('mailto:a@b.com');
    expect(sanitizeUrl('/pricing')).toBe('/pricing');
    expect(sanitizeUrl('#section')).toBe('#section');
    expect(sanitizeUrl('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
  });
});

describe('export security and path safety', () => {
  it('prevents path traversal and filename collisions in exported archives', () => {
    const project = starterProject('Test</script><script>alert(1)</script>', 'site-sec');
    project.pages[0].slug = '../../etc/passwd';
    project.pages[1].slug = '../../etc/passwd';
    project.pages[0].blocks[0].props = {
      ...project.pages[0].blocks[0].props,
      links: [{ label: 'Bad', url: 'javascript:alert(1)' }],
    };

    const htmlBundle = generateSite(project);
    for (const filePath of Object.keys(htmlBundle)) {
      expect(filePath).not.toContain('..');
    }
    expect(Object.keys(htmlBundle)).toContain('etc-passwd.html');
    expect(Object.keys(htmlBundle)).toContain('etc-passwd-2.html');
    expect(htmlBundle['etc-passwd.html']).not.toContain('javascript:alert(1)');
    expect(htmlBundle['etc-passwd.html']).not.toContain('</script><script>alert(1)');

    const nextBundle = generateNextJsProject(project);
    for (const filePath of Object.keys(nextBundle)) {
      expect(filePath).not.toContain('..');
    }
    expect(nextBundle['src/app/etc-passwd/page.tsx']).toBeTruthy();
    expect(nextBundle['src/app/etc-passwd-2/page.tsx']).toBeTruthy();
  });

  it('escapes closing script tags in JSON-LD script payloads and normalizes slugs', () => {
    expect(safeJsonForHtmlScript({ name: '</script><script>x()</script>' })).not.toContain('</script>');
    expect(safeSlug('../Admin/Panel')).toBe('admin-panel');
    expect(safeSlug('..', 'page')).toBe('page');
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
