import type { CSSProperties } from 'react';
import type { EditorComponent, SiteProject, SiteTheme } from './editor-types';

const esc = (value: unknown) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const css = (value: CSSProperties): string => Object.entries(value)
  .filter(([, v]) => v != null && v !== '')
  .map(([key, v]) => `${key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}:${v}`)
  .join(';');

function wrapStyle(block: EditorComponent, theme: SiteTheme): string {
  const s = block.styles;
  return css({
    padding: s.padding as string | undefined,
    background: s.background as string | undefined,
    color: (s.color as string | undefined) || theme.text,
    textAlign: s.textAlign as CSSProperties['textAlign'],
    fontFamily: theme.font,
  });
}

function linkAttrs(url: string): string {
  const safe = esc(url || '#');
  if (safe.startsWith('http') || safe.startsWith('mailto:')) return `href="${safe}" rel="noopener noreferrer"`;
  return `href="${safe}"`;
}

function renderBlock(block: EditorComponent, theme: SiteTheme): string {
  const p = block.props;
  const w = wrapStyle(block, theme);
  const R = `border-radius:${theme.radius}px`;
  const P = theme.primary;
  const M = `${theme.muted}55`;
  const inner = `max-width:${theme.maxWidth}px;margin:0 auto`;

  switch (block.type) {
    case 'Navbar':
      return `<header class="cc-block" style="${w}"><div style="${inner};display:flex;align-items:center;justify-content:space-between;gap:16px"><strong style="font-size:16px;letter-spacing:-.02em">${esc(p.brand)}</strong><nav style="display:flex;gap:20px;flex-wrap:wrap">${(p.links || []).map((l: any) => `<a ${linkAttrs(l.url)} style="font-size:14px">${esc(l.label)}</a>`).join('')}</nav></div></header>`;
    case 'Hero':
      return `<section class="cc-block" style="${w}"><div style="${inner};display:grid;gap:40px;grid-template-columns:${p.image ? '1.1fr .9fr' : '1fr'};align-items:center"><div><h1 style="font-size:52px;line-height:1.05;letter-spacing:-.03em;font-weight:500;margin:0">${esc(p.title)}</h1><p style="font-size:17px;line-height:1.55;opacity:.78;max-width:48ch;margin:20px 0 28px">${esc(p.subtitle)}</p>${p.buttonLabel ? `<a ${linkAttrs(p.buttonUrl)} style="display:inline-flex;align-items:center;height:42px;padding:0 20px;${R};background:${P};color:#fff;font-size:14px;text-decoration:none">${esc(p.buttonLabel)}</a>` : ''}</div>${p.image ? `<img src="${esc(p.image)}" alt="" style="width:100%;${R};display:block">` : ''}</div></section>`;
    case 'Heading': {
      const tag = p.level === 'h1' ? 'h1' : p.level === 'h3' ? 'h3' : 'h2';
      const size = p.level === 'h1' ? 44 : p.level === 'h3' ? 20 : 30;
      return `<div class="cc-block" style="${w}"><div style="${inner}"><${tag} style="font-size:${size}px;line-height:1.15;letter-spacing:-.02em;font-weight:500;margin:0">${esc(p.text)}</${tag}></div></div>`;
    }
    case 'Text':
      return `<div class="cc-block" style="${w}"><div style="${inner}"><p style="font-size:16px;line-height:1.65;max-width:68ch;margin:0">${esc(p.text)}</p></div></div>`;
    case 'Button':
      return `<div class="cc-block" style="${w}"><div style="${inner}"><a ${linkAttrs(p.url)} style="display:inline-flex;align-items:center;height:42px;padding:0 20px;${R};background:${p.variant === 'outline' ? 'transparent' : P};color:${p.variant === 'outline' ? P : '#fff'};border:1px solid ${P};font-size:14px;text-decoration:none">${esc(p.label)}</a></div></div>`;
    case 'Image':
      return `<div class="cc-block" style="${w}"><div style="${inner}"><img src="${esc(p.src)}" alt="${esc(p.alt)}" style="width:100%;${R};display:block">${p.caption ? `<p style="font-size:12px;opacity:.7;margin-top:10px">${esc(p.caption)}</p>` : ''}</div></div>`;
    case 'Gallery':
      return `<section id="work" class="cc-block" style="${w}"><div style="${inner};display:grid;grid-template-columns:repeat(${Number(p.columns) || 3},minmax(0,1fr));gap:12px">${(p.images || []).map((i: any) => `<img src="${esc(i.src)}" alt="${esc(i.alt)}" style="width:100%;aspect-ratio:4/3;object-fit:cover;${R}">`).join('')}</div></section>`;
    case 'Features':
      return `<section class="cc-block" style="${w}"><div style="${inner};display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:32px">${(p.items || []).map((i: any) => `<div><div style="width:28px;height:2px;background:${P};margin-bottom:16px"></div><h3 style="font-size:18px;font-weight:500;margin:0 0 8px">${esc(i.title)}</h3><p style="font-size:14px;line-height:1.6;opacity:.75;margin:0">${esc(i.text)}</p></div>`).join('')}</div></section>`;
    case 'Pricing':
      return `<section class="cc-block" style="${w}"><div style="${inner};display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px">${(p.plans || []).map((plan: any) => `<div style="border:1px solid ${M};${R};padding:24px;background:${theme.surface}"><div style="font-size:14px;font-weight:500">${esc(plan.name)}</div><div style="font-size:34px;font-weight:500;letter-spacing:-.03em;margin:12px 0 20px">${esc(plan.price)}</div><ul style="list-style:none;padding:0;margin:0 0 24px;font-size:14px;line-height:1.9">${String(plan.features).split('\n').filter(Boolean).map((f) => `<li>${esc(f)}</li>`).join('')}</ul><a ${linkAttrs(plan.url)} style="display:inline-flex;align-items:center;height:38px;padding:0 16px;${R};background:${P};color:#fff;font-size:13px;text-decoration:none">${esc(plan.cta)}</a></div>`).join('')}</div></section>`;
    case 'Testimonial':
      return `<section class="cc-block" style="${w}"><div style="${inner}"><blockquote style="margin:0;font-size:26px;line-height:1.35;letter-spacing:-.02em;max-width:44ch">“${esc(p.quote)}”</blockquote><p style="font-size:13px;opacity:.7;margin-top:20px">${esc(p.author)}${p.role ? ` · ${esc(p.role)}` : ''}</p></div></section>`;
    case 'FAQ':
      return `<section class="cc-block" style="${w}"><div style="${inner}">${(p.items || []).map((i: any) => `<details style="border-bottom:1px solid ${M};padding:16px 0"><summary style="cursor:pointer;font-size:15px;font-weight:500">${esc(i.question)}</summary><p style="font-size:14px;line-height:1.6;opacity:.75;margin:12px 0 0">${esc(i.answer)}</p></details>`).join('')}</div></section>`;
    case 'Form':
      return `<section class="cc-block" style="${w}"><div style="${inner}"><h2 style="font-size:28px;font-weight:500;margin:0 0 24px">${esc(p.title)}</h2><form class="cc-form" data-endpoint="${esc(p.recipient || '')}" style="display:grid;gap:12px;max-width:480px"><input required placeholder="Name" aria-label="Name" style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:transparent;color:inherit"><input required type="email" placeholder="Email" aria-label="Email" style="height:40px;padding:0 12px;${R};border:1px solid ${M};background:transparent;color:inherit"><textarea required placeholder="Message" aria-label="Message" rows="4" style="padding:12px;${R};border:1px solid ${M};background:transparent;color:inherit;font-family:inherit"></textarea><button type="submit" style="height:40px;${R};border:0;background:${P};color:#fff;font-size:14px;cursor:pointer">${esc(p.buttonLabel)}</button><p class="cc-form-status" role="status" style="font-size:13px"></p></form></div></section>`;
    case 'Divider':
      return `<div class="cc-block" style="${w}"><div style="${inner};height:1px;background:${M}"></div></div>`;
    case 'Spacer':
      return `<div class="cc-block" style="${w};height:${Number(p.height) || 48}px"></div>`;
    case 'Video': {
      let embed = '';
      try {
        const url = new URL(String(p.url || ''));
        if (url.hostname === 'youtu.be') embed = `https://www.youtube.com/embed/${url.pathname.slice(1)}`;
        else if (url.hostname.includes('youtube.com')) embed = `https://www.youtube.com/embed/${url.searchParams.get('v') || ''}`;
        else if (url.hostname.includes('vimeo.com')) embed = `https://player.vimeo.com/video/${url.pathname.split('/').filter(Boolean)[0] || ''}`;
      } catch { /* no embed */ }
      return `<section class="cc-block" style="${w}"><div style="${inner}">${embed ? `<iframe src="${esc(embed)}" title="Embedded video" allowfullscreen style="width:100%;aspect-ratio:16/9;border:0;${R}"></iframe>` : '<div style="aspect-ratio:16/9;display:grid;place-items:center;border:1px dashed ' + M + ';' + R + ';opacity:.7">Add a video URL in the editor.</div>'}</div></section>`;
    }
    case 'Embed':
      return `<div class="cc-block" style="${w}">${String(p.html || '')}</div>`;
    case 'Footer':
      return `<footer class="cc-block" style="${w}"><div style="${inner};display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;border-top:1px solid ${M}"><span style="font-size:13px;opacity:.7">${esc(p.text)}</span><span style="display:flex;gap:16px">${(p.links || []).map((l: any) => `<a ${linkAttrs(l.url)} style="font-size:13px">${esc(l.label)}</a>`).join('')}</span></div></footer>`;
    default:
      return '';
  }
}

function pageHtml(project: SiteProject, page: SiteProject['pages'][number]): string {
  const theme = project.theme;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(page.title || project.name)}</title>
<meta name="description" content="${esc(page.description)}">
<meta property="og:title" content="${esc(page.title || project.name)}">
<meta property="og:description" content="${esc(page.description)}">
<link rel="stylesheet" href="styles.css">
</head>
<body style="background:${theme.background};color:${theme.text};font-family:'${esc(theme.font)}',system-ui,sans-serif;margin:0">
${page.blocks.map((block) => renderBlock(block, theme)).join('\n')}
<script src="script.js" defer></script>
</body>
</html>`;
}

export function generateSite(project: SiteProject): Record<string, string> {
  const theme = project.theme;
  const files: Record<string, string> = {};
  project.pages.forEach((page) => {
    const name = page.slug === 'index' ? 'index.html' : `${page.slug}.html`;
    files[name] = pageHtml(project, page);
  });
  files['styles.css'] = `/* Exported from CanvasCraft */
* { box-sizing: border-box; }
body { margin: 0; }
img { max-width: 100%; }
a { color: inherit; }
.cc-block { width: 100%; }
.cc-form-status:empty { display: none; }
@media (max-width: 720px) {
  .cc-block > div { padding-left: 20px !important; padding-right: 20px !important; }
  .cc-block h1 { font-size: 36px !important; }
  .cc-block [style*="grid-template-columns:1.1fr"] { grid-template-columns: 1fr !important; }
  .cc-block [style*="grid-template-columns:repeat(3"] { grid-template-columns: repeat(2, minmax(0,1fr)) !important; }
}
`;
  files['script.js'] = `// Exported from CanvasCraft
document.addEventListener('submit', async (event) => {
  const form = event.target.closest('.cc-form');
  if (!form) return;
  event.preventDefault();
  const status = form.querySelector('.cc-form-status');
  const endpoint = form.dataset.endpoint || '';
  if (!endpoint) {
    status.textContent = 'Connect a form endpoint in CanvasCraft to receive messages.';
    return;
  }
  if (endpoint.startsWith('mailto:')) {
    status.textContent = 'Opening your email app…';
    window.location.href = endpoint;
    return;
  }
  try {
    status.textContent = 'Sending…';
    const data = Object.fromEntries(new FormData(form).entries());
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(data),
    });
    status.textContent = response.ok ? 'Message sent. Thank you.' : 'Could not send. Please try again.';
    if (response.ok) form.reset();
  } catch {
    status.textContent = 'Could not send. Please try again.';
  }
});
`;
  files['README.txt'] = `CanvasCraft static export

Open index.html to preview. Upload every file to any static host
(Netlify, Vercel, Cloudflare Pages, GitHub Pages, or your own server).

One HTML file per page. Navigation links point to those files.
Forms: open the Contact form block in CanvasCraft and set "Form endpoint"
to an https URL that accepts JSON, or a mailto: address. Without an
endpoint the form explains that it is not connected.

FAQ blocks use native <details>, so they work without JavaScript.
Videos embed from YouTube or Vimeo.
`;
  return files;
}
