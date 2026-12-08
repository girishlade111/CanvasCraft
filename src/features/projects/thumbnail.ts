import type { ProjectThumbnailRecord, SitePage, SiteProject } from '@/lib/editor-types';
import { sanitizeCssColor } from '@/lib/sanitize';

function resolveHomepage(project: SiteProject): SitePage | undefined {
  return (
    project.pages.find((p) => p.id === project.homepagePageId) ||
    project.pages.find((p) => p.isHomepage) ||
    project.pages.find((p) => p.slug === 'index') ||
    project.pages[0]
  );
}

/**
 * Generates a deterministic, privacy-safe SVG layout schematic representing
 * the project's homepage block sequence and theme colors.
 * Does not execute scripts, mount iframes, or make network requests.
 */
export function generateProjectSchematicThumbnail(project: SiteProject): ProjectThumbnailRecord {
  const bg = sanitizeCssColor(project.theme?.background, '#f9fbfc');
  const surf = sanitizeCssColor(project.theme?.surface, '#ffffff');
  const primary = sanitizeCssColor(project.theme?.primary, '#1b6c80');
  const text = sanitizeCssColor(project.theme?.text, '#131416');
  const muted = sanitizeCssColor(project.theme?.muted, '#64748b');
  const r = Math.min(8, Math.max(0, Math.round(Number(project.theme?.radius) || 6)));

  const home = resolveHomepage(project);
  const blockTypes = (home?.blocks || []).slice(0, 7).map((b) => b.type);

  const bands: string[] = [];
  let y = 14;

  // Browser chrome strip
  bands.push(`<rect x="0" y="0" width="320" height="14" fill="${surf}" />`);
  bands.push(`<circle cx="10" cy="7" r="2.2" fill="${muted}" fill-opacity="0.45"/>`);
  bands.push(`<circle cx="18" cy="7" r="2.2" fill="${muted}" fill-opacity="0.45"/>`);
  bands.push(`<circle cx="26" cy="7" r="2.2" fill="${muted}" fill-opacity="0.45"/>`);
  bands.push(`<line x1="0" y1="14" x2="320" y2="14" stroke="${muted}" stroke-opacity="0.2" stroke-width="1"/>`);

  const hasNav = blockTypes.includes('Navbar');
  if (hasNav) {
    bands.push(`<rect x="12" y="${y + 4}" width="44" height="6" rx="2" fill="${text}" fill-opacity="0.8"/>`);
    bands.push(`<rect x="210" y="${y + 5}" width="24" height="4" rx="2" fill="${muted}" fill-opacity="0.5"/>`);
    bands.push(`<rect x="240" y="${y + 5}" width="24" height="4" rx="2" fill="${muted}" fill-opacity="0.5"/>`);
    bands.push(`<rect x="272" y="${y + 3}" width="36" height="8" rx="${Math.min(4, r)}" fill="${primary}"/>`);
    y += 18;
  } else {
    y += 6;
  }

  for (const type of blockTypes) {
    if (y > 176) break;
    if (type === 'Navbar') continue;
    if (type === 'Hero') {
      bands.push(`<rect x="12" y="${y}" width="296" height="58" rx="${r}" fill="${surf}" stroke="${muted}" stroke-opacity="0.16"/>`);
      bands.push(`<rect x="22" y="${y + 12}" width="110" height="8" rx="2" fill="${text}" fill-opacity="0.85"/>`);
      bands.push(`<rect x="22" y="${y + 24}" width="136" height="5" rx="2" fill="${muted}" fill-opacity="0.45"/>`);
      bands.push(`<rect x="22" y="${y + 38}" width="54" height="11" rx="${Math.min(5, r)}" fill="${primary}"/>`);
      bands.push(`<rect x="192" y="${y + 8}" width="104" height="42" rx="${Math.max(2, r - 2)}" fill="${primary}" fill-opacity="0.16"/>`);
      y += 66;
    } else if (type === 'Features' || type === 'Grid' || type === 'ProductGrid' || type === 'Pricing' || type === 'StatsCounter' || type === 'Gallery') {
      const cols = 3;
      const w = 92;
      for (let i = 0; i < cols; i += 1) {
        const x = 12 + i * 102;
        bands.push(`<rect x="${x}" y="${y}" width="${w}" height="34" rx="${Math.max(2, r - 2)}" fill="${surf}" stroke="${muted}" stroke-opacity="0.18"/>`);
        bands.push(`<rect x="${x + 8}" y="${y + 8}" width="18" height="4" rx="2" fill="${primary}"/>`);
        bands.push(`<rect x="${x + 8}" y="${y + 16}" width="64" height="4" rx="2" fill="${text}" fill-opacity="0.65"/>`);
        bands.push(`<rect x="${x + 8}" y="${y + 23}" width="48" height="3" rx="1.5" fill="${muted}" fill-opacity="0.4"/>`);
      }
      y += 42;
    } else if (type === 'Footer') {
      const fy = Math.max(y, 168);
      bands.push(`<rect x="0" y="${fy}" width="320" height="32" fill="${surf}" />`);
      bands.push(`<line x1="0" y1="${fy}" x2="320" y2="${fy}" stroke="${muted}" stroke-opacity="0.2" stroke-width="1"/>`);
      bands.push(`<rect x="14" y="${fy + 12}" width="60" height="5" rx="2" fill="${muted}" fill-opacity="0.5"/>`);
      bands.push(`<rect x="240" y="${fy + 12}" width="66" height="5" rx="2" fill="${muted}" fill-opacity="0.4"/>`);
      y = fy + 34;
    } else {
      bands.push(`<rect x="12" y="${y}" width="296" height="24" rx="${Math.max(2, r - 2)}" fill="${surf}" stroke="${muted}" stroke-opacity="0.14"/>`);
      bands.push(`<rect x="22" y="${y + 7}" width="120" height="5" rx="2" fill="${text}" fill-opacity="0.65"/>`);
      bands.push(`<rect x="22" y="${y + 15}" width="190" height="3" rx="1.5" fill="${muted}" fill-opacity="0.38"/>`);
      y += 30;
    }
  }

  if (blockTypes.length === 0) {
    bands.push(`<rect x="24" y="42" width="272" height="110" rx="${r}" fill="${surf}" stroke="${muted}" stroke-opacity="0.2" stroke-dasharray="4 3"/>`);
    bands.push(`<rect x="108" y="88" width="104" height="8" rx="4" fill="${primary}" fill-opacity="0.35"/>`);
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" width="320" height="200"><rect width="320" height="200" fill="${bg}"/>${bands.join('')}</svg>`;
  const dataUrl = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

  return {
    kind: 'schematic',
    dataUrl,
    updatedAt: Date.now(),
    width: 320,
    height: 200,
  };
}
