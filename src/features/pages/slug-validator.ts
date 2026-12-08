import type { RedirectRule, SitePage } from '@/lib/editor-types';

export const RESERVED_PAGE_SLUGS = new Set([
  'api',
  'admin',
  'editor',
  'dashboard',
  'site',
  'staging',
  '_next',
  'assets',
  'static',
  'favicon.ico',
  'sitemap.xml',
  'robots.txt',
  'canvas-frame',
  'preview-frame',
]);

export interface SlugValidationResult {
  ok: boolean;
  normalized: string;
  error?: string;
}

export function normalizeSlugCandidate(raw: string): string {
  return String(raw || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/[^a-z0-9/_-]+/g, '-')
    .replace(/\/+/g, '/')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function validatePageSlug(
  rawSlug: string,
  existingPages: readonly SitePage[],
  currentPageId?: string
): SlugValidationResult {
  const raw = String(rawSlug || '').trim();
  if (!raw) {
    return { ok: false, normalized: '', error: 'URL slug cannot be empty.' };
  }
  if (/[\u0000-\u001f\u007f\\]/.test(raw) || /%2e/i.test(raw) || raw.includes('..')) {
    return { ok: false, normalized: '', error: 'Slug contains unsafe path characters or traversal segments.' };
  }
  if (raw.startsWith('//') || raw.endsWith('/')) {
    return { ok: false, normalized: '', error: 'Slug cannot start with // or end with a trailing slash.' };
  }

  const trimmed = raw.replace(/^\/+/, '');
  const segments = trimmed.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') {
      return { ok: false, normalized: '', error: 'Slug contains empty or dot path segments.' };
    }
    if (/\.(html|htm|json|xml|css|js|svg|png|jpg|webp|txt)$/i.test(seg)) {
      return { ok: false, normalized: '', error: 'Slug must not end with a file extension.' };
    }
    if (!/^[a-z0-9][a-z0-9_-]*$/i.test(seg)) {
      return {
        ok: false,
        normalized: '',
        error: 'Slug segments may only use letters, numbers, hyphens, and underscores.',
      };
    }
  }

  const normalized = trimmed.toLowerCase();
  const firstSegment = segments[0].toLowerCase();
  if (RESERVED_PAGE_SLUGS.has(normalized) || RESERVED_PAGE_SLUGS.has(firstSegment)) {
    return { ok: false, normalized, error: `"${normalized}" is a reserved application path.` };
  }

  // Also check static export flattened filename collision (e.g. "about/team" vs "about-team")
  const flatKey = normalized.replace(/\//g, '-');
  const conflict = existingPages.find((p) => {
    if (p.id === currentPageId) return false;
    const pNorm = p.slug.toLowerCase();
    return pNorm === normalized || pNorm.replace(/\//g, '-') === flatKey;
  });
  if (conflict) {
    return { ok: false, normalized, error: `Slug "${normalized}" conflicts with existing page "${conflict.name}".` };
  }

  return { ok: true, normalized };
}

export function suggestUniqueSlug(
  baseInput: string,
  existingPages: readonly SitePage[],
  excludePageId?: string
): string {
  let base = normalizeSlugCandidate(baseInput).replace(/\//g, '-') || 'page';
  if (RESERVED_PAGE_SLUGS.has(base)) base = `${base}-page`;
  let candidate = base;
  let n = 2;
  while (!validatePageSlug(candidate, existingPages, excludePageId).ok && n < 500) {
    candidate = `${base}-${n}`;
    n += 1;
  }
  return candidate;
}

export interface RedirectValidationResult {
  ok: boolean;
  error?: string;
  normalized?: RedirectRule;
}

function cleanInternalPath(path: string): string {
  const trimmed = String(path || '').trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
  if (trimmed.startsWith('//')) return '';
  const withSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withSlash.replace(/\/+$/, '') || '/';
}

export function validateRedirectRule(
  rule: RedirectRule,
  existingRules: readonly RedirectRule[]
): RedirectValidationResult {
  const from = cleanInternalPath(rule.from);
  const to = cleanInternalPath(rule.to);

  if (!from || from === '/') {
    return { ok: false, error: 'Source redirect path must be a valid non-root internal path (e.g. /old-page).' };
  }
  if (!to) {
    return { ok: false, error: 'Target redirect path must be a valid internal path (e.g. /new-page).' };
  }
  if (from.toLowerCase() === to.toLowerCase()) {
    return { ok: false, error: 'Redirect source and target paths cannot be identical.' };
  }
  if (/\.\./.test(from) || /\.\./.test(to)) {
    return { ok: false, error: 'Redirect paths cannot contain traversal segments.' };
  }

  const others = existingRules.filter((r) => r.id !== rule.id);
  if (others.some((r) => cleanInternalPath(r.from).toLowerCase() === from.toLowerCase())) {
    return { ok: false, error: `A redirect from "${from}" already exists.` };
  }

  // Cycle & chain length check
  const nextMap = new Map<string, string>();
  for (const r of others) {
    if (r.enabled === false) continue;
    nextMap.set(cleanInternalPath(r.from).toLowerCase(), cleanInternalPath(r.to).toLowerCase());
  }
  if (rule.enabled !== false) {
    nextMap.set(from.toLowerCase(), to.toLowerCase());
  }

  let curr = to.toLowerCase();
  const visited = new Set<string>([from.toLowerCase()]);
  let hops = 1;
  while (nextMap.has(curr)) {
    if (visited.has(curr)) {
      return { ok: false, error: 'Redirect creates a circular loop.' };
    }
    visited.add(curr);
    curr = nextMap.get(curr)!;
    hops += 1;
    if (hops > 3) {
      return { ok: false, error: 'Redirect chain exceeds maximum depth of 3 hops.' };
    }
  }

  return {
    ok: true,
    normalized: {
      ...rule,
      from,
      to,
      code: rule.code === 302 ? 302 : 301,
      enabled: rule.enabled !== false,
    },
  };
}
