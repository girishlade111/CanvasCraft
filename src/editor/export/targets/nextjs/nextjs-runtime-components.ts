import { safeJsonForHtmlScript } from '@/lib/sanitize';

export interface NextJsComponentModule {
  path: string;
  content: string;
}

export function getNextJsSharedIconModule(): NextJsComponentModule {
  return {
    path: 'src/components/ui/SiteIcon.tsx',
    content: `import React from 'react';

const ICON_PATHS: Record<string, string> = {
  sparkles: 'm12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z',
  check: 'M20 6 9 17l-5-5',
  star: 'M12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2',
  zap: 'M13 2 3 14 12 14 11 22 21 10 12 10 13 2',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z',
  globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20ZM2 12h20',
  heart: 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z',
  mail: 'M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2Zm18 3-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7',
  phone: 'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92Z',
  'arrow-right': 'M5 12h14M12 5l7 7-7 7',
  'arrow-up': 'm5 12 7-7 7 7M12 19V5',
  'chevron-down': 'm6 9 6 6 6-6',
  menu: 'M4 12h16M4 6h16M4 18h16',
  x: 'M18 6 6 18M6 6l12 12',
  clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20Zm0 4v6l4 2',
  'map-pin': 'M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Zm-8-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  maximize: 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7',
  share: 'M18 5a3 3 0 1 0 0 .01M6 12a3 3 0 1 0 0 .01M18 19a3 3 0 1 0 0 .01M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98',
  info: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20Zm0 14v-4m0-4h.01',
  'check-circle': 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20Zm-3 10 2 2 4-4',
  'alert-triangle': 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0ZM12 9v4m0 4h.01',
  'alert-circle': 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20Zm0 6v4m0 4h.01',
  layers: 'm12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z',
  compass: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20Zm4.24 5.76-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12Z',
  activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
};

export function SiteIcon({
  name,
  size = 16,
  color = 'currentColor',
  strokeWidth = 2,
  fill = 'none',
}: {
  name: string;
  size?: number;
  color?: string;
  strokeWidth?: number;
  fill?: string;
}) {
  const d = ICON_PATHS[name.toLowerCase()] || ICON_PATHS.sparkles;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}
`,
  };
}

export function getNextJsClientComponentModules(
  usedComponents: ReadonlySet<string>,
  opts: {
    hasCart: boolean;
    hasCookieBanner: boolean;
    cookieConfig?: { bannerText: string; acceptLabel: string; declineLabel: string };
    primaryColor: string;
    surfaceColor: string;
    mutedBorder: string;
    radiusPx: number;
    searchIndexJson?: string;
  }
): NextJsComponentModule[] {
  const modules: NextJsComponentModule[] = [];

  if (opts.hasCart) {
    modules.push({
      path: 'src/components/interactions/CartContext.tsx',
      content: `'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export interface CartEntry {
  id: string;
  title: string;
  price: number;
  qty: number;
}

interface CartContextValue {
  items: CartEntry[];
  open: boolean;
  setOpen: (v: boolean) => void;
  addItem: (item: Omit<CartEntry, 'qty'>) => void;
  clearCart: () => void;
  totalCount: number;
  totalAmount: number;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartEntry[]>([]);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('cc_export_cart');
      if (raw) setItems(JSON.parse(raw) as CartEntry[]);
    } catch {
      // Ignore storage read failure
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem('cc_export_cart', JSON.stringify(items));
    } catch {
      // Ignore storage write failure
    }
  }, [items]);

  const addItem = (item: Omit<CartEntry, 'qty'>) => {
    setItems((prev) => {
      const idx = prev.findIndex((x) => x.id === item.id);
      if (idx >= 0) {
        return prev.map((x, i) => (i === idx ? { ...x, qty: x.qty + 1 } : x));
      }
      return [...prev, { ...item, qty: 1 }];
    });
    setNotice('');
    setOpen(true);
  };

  const clearCart = () => setItems([]);
  const totalCount = items.reduce((s, i) => s + i.qty, 0);
  const totalAmount = items.reduce((s, i) => s + i.price * i.qty, 0);

  return (
    <CartContext.Provider value={{ items, open, setOpen, addItem, clearCart, totalCount, totalAmount }}>
      {children}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Shopping cart"
          onClick={() => setOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.4)' }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'absolute',
              right: 0,
              top: 0,
              bottom: 0,
              width: 'min(360px, 100%)',
              background: ${JSON.stringify(opts.surfaceColor)},
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>Your Cart</strong>
              <button type="button" aria-label="Close cart" onClick={() => setOpen(false)} style={{ border: 0, background: 'transparent', fontSize: 18, cursor: 'pointer' }}>
                x
              </button>
            </div>
            <div style={{ flex: 1, overflow: 'auto', fontSize: 14 }}>
              {items.length === 0 ? (
                <p>Cart is empty.</p>
              ) : (
                items.map((item) => (
                  <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid rgba(148,163,184,0.25)' }}>
                    <span>{item.title} x{item.qty}</span>
                    <strong>\${item.price * item.qty}</strong>
                  </div>
                ))
              )}
            </div>
            <div style={{ fontWeight: 600 }}>Total: \${totalAmount}</div>
            <button
              type="button"
              onClick={() => {
                setNotice('Checkout requires a configured payment backend (Phase 10). Local demo cart cleared.');
                clearCart();
              }}
              style={{
                height: 40,
                border: 0,
                borderRadius: ${opts.radiusPx},
                background: ${JSON.stringify(opts.primaryColor)},
                color: '#fff',
                cursor: 'pointer',
              }}
            >
              Checkout (Demo)
            </button>
            {notice && <p role="status" style={{ fontSize: 12, opacity: 0.78, margin: 0 }}>{notice}</p>}
          </div>
        </div>
      )}
    </CartContext.Provider>
  );
}

export function useExportCart() {
  return useContext(CartContext);
}
`,
    });
  }

  if (opts.hasCookieBanner && opts.cookieConfig) {
    modules.push({
      path: 'src/components/interactions/CookieBanner.tsx',
      content: `'use client';

import React, { useEffect, useState } from 'react';

export function CookieBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem('cc_cookie_choice')) setVisible(true);
    } catch {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  const choose = (choice: 'accepted' | 'declined') => {
    try {
      window.localStorage.setItem('cc_cookie_choice', choice);
    } catch {
      // Ignore
    }
    setVisible(false);
  };

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 16,
        left: 16,
        right: 16,
        maxWidth: 540,
        zIndex: 50,
        background: ${JSON.stringify(opts.surfaceColor)},
        border: ${JSON.stringify(`1px solid ${opts.mutedBorder}`)},
        borderRadius: ${opts.radiusPx},
        padding: 16,
        display: 'flex',
        gap: 12,
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
      }}
    >
      <p style={{ margin: 0, fontSize: 13, flex: 1 }}>${opts.cookieConfig.bannerText.replace(/`/g, '\\`')}</p>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={() => choose('declined')} style={{ padding: '6px 12px', border: ${JSON.stringify(`1px solid ${opts.mutedBorder}`)}, background: 'transparent', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>
          ${opts.cookieConfig.declineLabel.replace(/`/g, '\\`')}
        </button>
        <button type="button" onClick={() => choose('accepted')} style={{ padding: '6px 12px', border: 0, background: ${JSON.stringify(opts.primaryColor)}, color: '#fff', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>
          ${opts.cookieConfig.acceptLabel.replace(/`/g, '\\`')}
        </button>
      </div>
    </div>
  );
}
`,
    });
  }

  if (usedComponents.has('NavbarBlock')) {
    modules.push({
      path: 'src/components/interactions/NavbarBlock.tsx',
      content: `'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { SiteIcon } from '@/components/ui/SiteIcon';
${opts.hasCart ? `import { useExportCart } from './CartContext';` : ''}

export interface NavLinkItem {
  label: string;
  href: string;
  external?: boolean;
}

export function NavbarBlock({
  className,
  style,
  innerStyle,
  brand,
  homeHref,
  logoSvg,
  links,
  showCart,
  btnRadius,
  mutedBorder,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  brand: string;
  homeHref: string;
  logoSvg?: string;
  links: NavLinkItem[];
  showCart?: boolean;
  btnRadius: string;
  mutedBorder: string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  ${opts.hasCart ? 'const cart = useExportCart();' : ''}

  return (
    <header className={className} style={style}>
      <div style={innerStyle}>
        <Link href={homeHref} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 16, letterSpacing: '-0.02em', textDecoration: 'none', fontWeight: 700 }}>
          {logoSvg ? <span dangerouslySetInnerHTML={{ __html: logoSvg }} /> : null}
          <span>{brand}</span>
        </Link>
        <button
          type="button"
          className="cc-nav-mobile-btn"
          aria-expanded={menuOpen}
          aria-label="Toggle navigation menu"
          onClick={() => setMenuOpen((v) => !v)}
          style={{ alignItems: 'center', justifyContent: 'center', height: 36, padding: '0 10px', borderRadius: btnRadius, border: \`1px solid \${mutedBorder}\`, background: 'transparent', color: 'inherit', cursor: 'pointer', gap: 6, fontSize: 13 }}
        >
          <SiteIcon name="menu" size={16} />
          <span>Menu</span>
        </button>
        <nav
          className="cc-nav-links"
          data-open={menuOpen ? 'true' : 'false'}
          aria-label="Primary navigation"
          style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center' }}
        >
          {links.map((item, idx) =>
            item.external ? (
              <a key={idx} href={item.href} rel="noopener noreferrer" style={{ fontSize: 14, textDecoration: 'none' }}>
                {item.label}
              </a>
            ) : (
              <Link key={idx} href={item.href} style={{ fontSize: 14, textDecoration: 'none' }}>
                {item.label}
              </Link>
            )
          )}
          ${
            opts.hasCart
              ? `{showCart && cart && (
            <button
              type="button"
              onClick={() => cart.setOpen(true)}
              style={{ height: 32, padding: '0 12px', borderRadius: btnRadius, border: \`1px solid \${mutedBorder}\`, background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13 }}
            >
              Cart ({cart.totalCount})
            </button>
          )}`
              : `{showCart && (
            <span style={{ fontSize: 13, opacity: 0.75 }}>Cart (0)</span>
          )}`
          }
        </nav>
      </div>
    </header>
  );
}
`,
    });
  }

  if (usedComponents.has('TabsBlock')) {
    modules.push({
      path: 'src/components/interactions/TabsBlock.tsx',
      content: `'use client';

import React, { useState } from 'react';

export function TabsBlock({
  className,
  style,
  innerStyle,
  items,
  primaryColor,
  mutedBorder,
  surfaceColor,
  radiusPx,
  variant = 'tabs',
  defaultIndex = 0,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  items: Array<{ title: string; content: string }>;
  primaryColor: string;
  mutedBorder: string;
  surfaceColor: string;
  radiusPx: number;
  variant?: 'tabs' | 'segment';
  defaultIndex?: number;
}) {
  const [active, setActive] = useState(Math.max(0, Math.min(items.length - 1, defaultIndex)));

  return (
    <section className={className} style={style}>
      <div style={innerStyle}>
        <div
          role="tablist"
          style={
            variant === 'segment'
              ? { display: 'inline-flex', gap: 4, padding: 4, borderRadius: radiusPx, border: \`1px solid \${mutedBorder}\` }
              : { display: 'flex', gap: 8, borderBottom: \`1px solid \${mutedBorder}\`, marginBottom: 16, flexWrap: 'wrap' }
          }
        >
          {items.map((t, idx) => (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={active === idx}
              onClick={() => setActive(idx)}
              style={
                variant === 'segment'
                  ? {
                      padding: '6px 14px',
                      borderRadius: 6,
                      border: 0,
                      background: active === idx ? surfaceColor : 'transparent',
                      color: 'inherit',
                      fontWeight: active === idx ? 600 : 400,
                      cursor: 'pointer',
                      fontSize: 13,
                    }
                  : {
                      padding: '8px 14px',
                      border: 0,
                      borderBottom: \`2px solid \${active === idx ? primaryColor : 'transparent'}\`,
                      background: 'transparent',
                      color: 'inherit',
                      fontWeight: active === idx ? 600 : 400,
                      cursor: 'pointer',
                    }
              }
            >
              {t.title}
            </button>
          ))}
        </div>
        {items[active] && (
          <div
            role="tabpanel"
            style={
              variant === 'segment'
                ? { marginTop: 10, padding: 12, borderRadius: radiusPx, border: \`1px solid \${mutedBorder}\`, fontSize: 13.5 }
                : { fontSize: 15, lineHeight: 1.6 }
            }
          >
            {items[active].content}
          </div>
        )}
      </div>
    </section>
  );
}
`,
    });
  }

  if (usedComponents.has('CarouselBlock')) {
    modules.push({
      path: 'src/components/interactions/CarouselBlock.tsx',
      content: `'use client';

import React, { useEffect, useState } from 'react';

export function CarouselBlock({
  className,
  style,
  innerStyle,
  slides,
  autoplay,
  primaryColor,
  mutedBorder,
  surfaceColor,
  radiusPx,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  slides: Array<{ src?: string; title: string; caption: string }>;
  autoplay?: boolean;
  primaryColor: string;
  mutedBorder: string;
  surfaceColor: string;
  radiusPx: number;
}) {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!autoplay || paused || slides.length <= 1) return;
    const id = window.setInterval(() => setIdx((n) => (n + 1) % slides.length), 4500);
    return () => window.clearInterval(id);
  }, [autoplay, paused, slides.length]);

  const current = slides[idx % Math.max(1, slides.length)];

  return (
    <section className={className} style={style}>
      <div
        role="region"
        aria-roledescription="carousel"
        aria-label="Image carousel"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        style={{ ...innerStyle, borderRadius: radiusPx, overflow: 'hidden', border: \`1px solid \${mutedBorder}\`, background: surfaceColor }}
      >
        {current && (
          <div>
            {current.src && (
              <img src={current.src} alt={current.title || ''} style={{ width: '100%', maxHeight: 440, objectFit: 'cover', display: 'block' }} />
            )}
            <div style={{ padding: 14 }}>
              <strong>{current.title}</strong>
              <p style={{ margin: '4px 0 0', fontSize: 13, opacity: 0.75 }}>{current.caption}</p>
            </div>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '10px 14px', borderTop: \`1px solid \${mutedBorder}\` }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={() => setIdx((n) => (n - 1 + slides.length) % Math.max(1, slides.length))} style={{ padding: '6px 12px', border: \`1px solid \${mutedBorder}\`, background: surfaceColor, borderRadius: radiusPx, cursor: 'pointer', fontSize: 12.5 }}>
              Prev
            </button>
            <button type="button" onClick={() => setIdx((n) => (n + 1) % Math.max(1, slides.length))} style={{ padding: '6px 12px', border: \`1px solid \${mutedBorder}\`, background: surfaceColor, borderRadius: radiusPx, cursor: 'pointer', fontSize: 12.5 }}>
              Next
            </button>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {slides.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={\`Go to slide \${i + 1}\`}
                aria-pressed={i === idx}
                onClick={() => setIdx(i)}
                style={{ width: 10, height: 10, borderRadius: 999, border: 0, background: i === idx ? primaryColor : mutedBorder, cursor: 'pointer', padding: 0 }}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
`,
    });
  }

  if (usedComponents.has('CountdownBlock')) {
    modules.push({
      path: 'src/components/interactions/CountdownBlock.tsx',
      content: `'use client';

import React, { useEffect, useState } from 'react';

export function CountdownBlock({
  className,
  style,
  innerStyle,
  title,
  targetDate,
  expiredText,
  primaryColor,
  mutedBorder,
  surfaceColor,
  radiusPx,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  title: string;
  targetDate: string;
  expiredText: string;
  primaryColor: string;
  mutedBorder: string;
  surfaceColor: string;
  radiusPx: number;
}) {
  const [readout, setReadout] = useState('00d : 00h : 00m : 00s');

  useEffect(() => {
    const target = new Date(targetDate || '').getTime();
    if (Number.isNaN(target)) return;
    const tick = () => {
      const diff = target - Date.now();
      if (diff <= 0) {
        setReadout(expiredText || 'Live now');
        return;
      }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setReadout(\`\${d}d : \${h}h : \${m}m : \${s}s\`);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiredText, targetDate]);

  return (
    <section className={className} style={style}>
      <div style={{ ...innerStyle, padding: 24, border: \`1px solid \${mutedBorder}\`, borderRadius: radiusPx, textAlign: 'center', background: surfaceColor }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 20 }}>{title}</h3>
        <div style={{ fontSize: 28, fontWeight: 600, letterSpacing: '0.02em', color: primaryColor }}>{readout}</div>
      </div>
    </section>
  );
}
`,
    });
  }

  if (usedComponents.has('DisclosureBlock')) {
    modules.push({
      path: 'src/components/interactions/DisclosureBlock.tsx',
      content: `'use client';

import React, { useState } from 'react';
import { SiteIcon } from '@/components/ui/SiteIcon';

export function DisclosureBlock({
  kind,
  className,
  style,
  innerStyle,
  triggerLabel,
  title,
  body,
  confirmLabel,
  ctaLabel,
  ctaHref,
  side,
  primaryColor,
  mutedBorder,
  surfaceColor,
  radiusPx,
  btnRadius,
}: {
  kind: 'dialog' | 'drawer' | 'popover' | 'popup';
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  triggerLabel: string;
  title: string;
  body: string;
  confirmLabel?: string;
  ctaLabel?: string;
  ctaHref?: string;
  side?: 'left' | 'right';
  primaryColor: string;
  mutedBorder: string;
  surfaceColor: string;
  radiusPx: number;
  btnRadius: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className={className} style={style}>
      <div style={{ ...innerStyle, position: kind === 'popover' ? 'relative' : undefined, display: kind === 'popover' ? 'inline-block' : undefined }}>
        <button
          type="button"
          className="cc-btn-target"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          style={
            kind === 'dialog' || kind === 'popup'
              ? { height: 40, padding: '0 18px', borderRadius: btnRadius, border: \`1px solid \${primaryColor}\`, background: primaryColor, color: '#fff', fontSize: 13.5, cursor: 'pointer' }
              : { height: 38, padding: '0 16px', borderRadius: btnRadius, border: \`1px solid \${mutedBorder}\`, background: surfaceColor, color: 'inherit', fontSize: 13, cursor: 'pointer' }
          }
        >
          {triggerLabel}
        </button>
        {open && kind === 'popover' && (
          <div role="dialog" aria-label={title} style={{ position: 'absolute', top: 'calc(100% + 8px)', left: 0, width: 280, zIndex: 40, padding: 14, borderRadius: radiusPx, border: \`1px solid \${mutedBorder}\`, background: surfaceColor, boxShadow: '0 10px 28px rgba(15,23,42,0.14)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <strong style={{ fontSize: 13.5 }}>{title}</strong>
              <button type="button" aria-label="Close popover" onClick={() => setOpen(false)} style={{ background: 'transparent', border: 0, cursor: 'pointer', color: 'inherit' }}>
                <SiteIcon name="x" size={14} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5, opacity: 0.85 }}>{body}</p>
          </div>
        )}
        {open && kind !== 'popover' && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={() => setOpen(false)}
            onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
            style={
              kind === 'drawer'
                ? { position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(15,23,42,0.45)', display: 'flex', justifyContent: side === 'left' ? 'flex-start' : 'flex-end' }
                : { position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }
            }
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={
                kind === 'drawer'
                  ? { width: 320, maxWidth: '88vw', height: '100%', padding: 24, background: surfaceColor, borderLeft: side === 'left' ? undefined : \`1px solid \${mutedBorder}\`, borderRight: side === 'left' ? \`1px solid \${mutedBorder}\` : undefined }
                  : { maxWidth: 440, width: '100%', padding: 24, borderRadius: radiusPx, background: surfaceColor, border: \`1px solid \${mutedBorder}\` }
              }
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{title}</h3>
                <button type="button" aria-label="Close" onClick={() => setOpen(false)} style={{ background: 'transparent', border: 0, cursor: 'pointer', color: 'inherit' }}>
                  <SiteIcon name="x" size={16} />
                </button>
              </div>
              <p style={{ margin: '0 0 18px', fontSize: 14, lineHeight: 1.55, opacity: 0.85 }}>{body}</p>
              <div style={{ display: 'flex', gap: 10 }}>
                {ctaLabel && ctaHref && ctaHref !== '#' && (
                  <a href={ctaHref} style={{ display: 'inline-flex', alignItems: 'center', height: 36, padding: '0 16px', borderRadius: btnRadius, background: primaryColor, color: '#fff', fontSize: 13, textDecoration: 'none' }}>
                    {ctaLabel}
                  </a>
                )}
                <button type="button" onClick={() => setOpen(false)} style={{ height: 36, padding: '0 16px', borderRadius: btnRadius, border: \`1px solid \${mutedBorder}\`, background: 'transparent', color: 'inherit', fontSize: 13, cursor: 'pointer' }}>
                  {confirmLabel || 'Close'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
`,
    });
  }

  if (usedComponents.has('TooltipBlock')) {
    modules.push({
      path: 'src/components/interactions/TooltipBlock.tsx',
      content: `'use client';

import React, { useState } from 'react';

export function TooltipBlock({
  className,
  style,
  innerStyle,
  triggerLabel,
  content,
  btnRadius,
  mutedBorder,
  surfaceColor,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  triggerLabel: string;
  content: string;
  btnRadius: string;
  mutedBorder: string;
  surfaceColor: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className={className} style={style}>
      <div style={{ ...innerStyle, position: 'relative', display: 'inline-block' }}>
        <button
          type="button"
          onMouseEnter={() => setOpen(true)}
          onMouseLeave={() => setOpen(false)}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
          style={{ padding: '6px 12px', borderRadius: btnRadius, border: \`1px solid \${mutedBorder}\`, background: surfaceColor, color: 'inherit', fontSize: 13, cursor: 'pointer' }}
        >
          {triggerLabel}
        </button>
        {open && (
          <div role="tooltip" style={{ position: 'absolute', bottom: 'calc(100% + 6px)', left: 0, zIndex: 35, maxWidth: 260, padding: '8px 10px', borderRadius: 6, background: '#0f172a', color: '#f8fafc', fontSize: 12, lineHeight: 1.4 }}>
            {content}
          </div>
        )}
      </div>
    </div>
  );
}
`,
    });
  }

  if (usedComponents.has('LightboxBlock')) {
    modules.push({
      path: 'src/components/interactions/LightboxBlock.tsx',
      content: `'use client';

import React, { useState } from 'react';
import { SiteIcon } from '@/components/ui/SiteIcon';

export function LightboxBlock({
  className,
  style,
  innerStyle,
  src,
  alt,
  caption,
  zoomLabel,
  radiusPx,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  src: string;
  alt: string;
  caption?: string;
  zoomLabel?: string;
  radiusPx: number;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className={className} style={style}>
      <div style={innerStyle}>
        {src && (
          <button type="button" onClick={() => setOpen(true)} style={{ position: 'relative', display: 'block', width: '100%', padding: 0, border: 0, background: 'transparent', cursor: 'pointer', textAlign: 'left' }}>
            <img src={src} alt={alt} style={{ width: '100%', borderRadius: radiusPx, display: 'block' }} />
            <span style={{ position: 'absolute', bottom: 12, right: 12, display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 6, background: 'rgba(0,0,0,0.72)', color: '#fff', fontSize: 11.5 }}>
              <SiteIcon name="maximize" size={12} color="#fff" />
              <span>{zoomLabel || 'Expand'}</span>
            </span>
          </button>
        )}
        {caption && <p style={{ marginTop: 8, fontSize: 13, opacity: 0.75 }}>{caption}</p>}
        {open && src && (
          <div role="dialog" aria-modal="true" aria-label={alt || 'Expanded image'} onClick={() => setOpen(false)} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }} style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(0,0,0,0.82)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <div onClick={(e) => e.stopPropagation()} style={{ position: 'relative', maxWidth: 960, width: '100%' }}>
              <button type="button" aria-label="Close lightbox" onClick={() => setOpen(false)} style={{ position: 'absolute', top: -38, right: 0, background: 'transparent', border: 0, color: '#fff', cursor: 'pointer' }}>
                <SiteIcon name="x" size={20} color="#fff" />
              </button>
              <img src={src} alt={alt} style={{ width: '100%', maxHeight: '80vh', objectFit: 'contain', borderRadius: 8, display: 'block' }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
`,
    });
  }

  if (usedComponents.has('BeforeAfterBlock')) {
    modules.push({
      path: 'src/components/interactions/BeforeAfterBlock.tsx',
      content: `'use client';

import React, { useRef, useState } from 'react';

export function BeforeAfterBlock({
  className,
  style,
  innerStyle,
  beforeSrc,
  afterSrc,
  beforeAlt,
  afterAlt,
  beforeLabel,
  afterLabel,
  initialPosition,
  primaryColor,
  radiusPx,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  beforeSrc: string;
  afterSrc: string;
  beforeAlt: string;
  afterAlt: string;
  beforeLabel?: string;
  afterLabel?: string;
  initialPosition: number;
  primaryColor: string;
  radiusPx: number;
}) {
  const [pos, setPos] = useState(Math.max(5, Math.min(95, initialPosition || 50)));
  const ref = useRef<HTMLDivElement>(null);

  const updateX = (clientX: number) => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    setPos(Math.max(5, Math.min(95, Math.round(((clientX - rect.left) / rect.width) * 100))));
  };

  return (
    <div className={className} style={style}>
      <div style={innerStyle}>
        <div
          ref={ref}
          onPointerMove={(e) => { if (e.buttons === 1) updateX(e.clientX); }}
          onClick={(e) => updateX(e.clientX)}
          style={{ position: 'relative', aspectRatio: '16 / 9', overflow: 'hidden', borderRadius: radiusPx, userSelect: 'none', background: '#111827' }}
        >
          {afterSrc && <img src={afterSrc} alt={afterAlt} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
          {beforeSrc && (
            <div style={{ position: 'absolute', inset: 0, clipPath: \`inset(0 \${100 - pos}% 0 0)\` }}>
              <img src={beforeSrc} alt={beforeAlt} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          )}
          <div aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, left: \`\${pos}%\`, width: 2, background: '#fff' }} />
          {beforeLabel && <span style={{ position: 'absolute', top: 12, left: 12, padding: '3px 8px', borderRadius: 4, background: 'rgba(0,0,0,0.65)', color: '#fff', fontSize: 11 }}>{beforeLabel}</span>}
          {afterLabel && <span style={{ position: 'absolute', top: 12, right: 12, padding: '3px 8px', borderRadius: 4, background: 'rgba(0,0,0,0.65)', color: '#fff', fontSize: 11 }}>{afterLabel}</span>}
        </div>
        <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 12, opacity: 0.75 }}>Comparison ({pos}%)</span>
          <input type="range" min={5} max={95} value={pos} aria-label="Before and after comparison position" onChange={(e) => setPos(Number(e.target.value))} style={{ flex: 1, accentColor: primaryColor }} />
        </div>
      </div>
    </div>
  );
}
`,
    });
  }

  if (usedComponents.has('ToggleSwitchBlock')) {
    modules.push({
      path: 'src/components/interactions/ToggleSwitchBlock.tsx',
      content: `'use client';

import React, { useState } from 'react';

export function ToggleSwitchBlock({
  className,
  style,
  innerStyle,
  label,
  description,
  defaultChecked,
  primaryColor,
  mutedBorder,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  label: string;
  description?: string;
  defaultChecked?: boolean;
  primaryColor: string;
  mutedBorder: string;
}) {
  const [checked, setChecked] = useState(Boolean(defaultChecked));

  return (
    <div className={className} style={style}>
      <div style={{ ...innerStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
        <div>
          <strong style={{ fontSize: 14 }}>{label}</strong>
          {description && <div style={{ fontSize: 12.5, opacity: 0.72 }}>{description}</div>}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={label || 'Toggle'}
          onClick={() => setChecked((v) => !v)}
          style={{
            width: 44,
            height: 24,
            borderRadius: 999,
            border: 0,
            padding: 2,
            background: checked ? primaryColor : mutedBorder,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: checked ? 'flex-end' : 'flex-start',
          }}
        >
          <span style={{ display: 'block', width: 20, height: 20, borderRadius: 999, background: '#fff' }} />
        </button>
      </div>
    </div>
  );
}
`,
    });
  }

  if (usedComponents.has('DismissibleBannerBlock')) {
    modules.push({
      path: 'src/components/interactions/DismissibleBannerBlock.tsx',
      content: `'use client';

import React, { useState } from 'react';
import { SiteIcon } from '@/components/ui/SiteIcon';

export function DismissibleBannerBlock({
  className,
  style,
  innerStyle,
  kind,
  title,
  message,
  badge,
  linkLabel,
  linkHref,
  variant = 'info',
  dismissible = true,
  acceptLabel,
  declineLabel,
  primaryColor,
  mutedBorder,
  surfaceColor,
  radiusPx,
  btnRadius,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  kind: 'alert' | 'announcement' | 'cookie';
  title?: string;
  message: string;
  badge?: string;
  linkLabel?: string;
  linkHref?: string;
  variant?: string;
  dismissible?: boolean;
  acceptLabel?: string;
  declineLabel?: string;
  primaryColor: string;
  mutedBorder: string;
  surfaceColor: string;
  radiusPx: number;
  btnRadius: string;
}) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  if (kind === 'announcement') {
    return (
      <div className={className} style={style}>
        <div style={{ ...innerStyle, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, flexWrap: 'wrap', fontSize: 13 }}>
          {badge && <span style={{ padding: '2px 8px', borderRadius: 999, background: 'rgba(255,255,255,0.2)', fontSize: 11, fontWeight: 600 }}>{badge}</span>}
          <span>{message}</span>
          {linkLabel && linkHref && <a href={linkHref} style={{ fontWeight: 600, textDecoration: 'underline' }}>{linkLabel}</a>}
          {dismissible && (
            <button type="button" aria-label="Dismiss announcement" onClick={() => setDismissed(true)} style={{ background: 'transparent', border: 0, color: 'inherit', cursor: 'pointer', padding: 2 }}>
              <SiteIcon name="x" size={14} />
            </button>
          )}
        </div>
      </div>
    );
  }

  if (kind === 'cookie') {
    return (
      <div className={className} style={style}>
        <div style={{ ...innerStyle, padding: 16, borderRadius: radiusPx, border: \`1px solid \${mutedBorder}\`, background: surfaceColor, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <p style={{ margin: 0, fontSize: 13, flex: 1 }}>{message}</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={() => setDismissed(true)} style={{ height: 34, padding: '0 12px', borderRadius: btnRadius, border: \`1px solid \${mutedBorder}\`, background: 'transparent', color: 'inherit', fontSize: 12.5, cursor: 'pointer' }}>
              {declineLabel || 'Essential only'}
            </button>
            <button type="button" onClick={() => setDismissed(true)} style={{ height: 34, padding: '0 14px', borderRadius: btnRadius, border: 0, background: primaryColor, color: '#fff', fontSize: 12.5, cursor: 'pointer' }}>
              {acceptLabel || 'Accept'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const tones: Record<string, { bg: string; fg: string; border: string; icon: string }> = {
    info: { bg: '#eff6ff', fg: '#1e40af', border: '#bfdbfe', icon: 'info' },
    success: { bg: '#ecfdf5', fg: '#065f46', border: '#a7f3d0', icon: 'check-circle' },
    warning: { bg: '#fffbeb', fg: '#92400e', border: '#fde68a', icon: 'alert-triangle' },
    error: { bg: '#fef2f2', fg: '#991b1b', border: '#fecaca', icon: 'alert-circle' },
  };
  const tone = tones[variant] || tones.info;

  return (
    <div className={className} style={style}>
      <div role="status" style={{ ...innerStyle, padding: '12px 16px', borderRadius: radiusPx, border: \`1px solid \${tone.border}\`, background: tone.bg, color: tone.fg, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <SiteIcon name={tone.icon} size={18} color={tone.fg} />
          <div>
            {title && <strong style={{ fontSize: 13.5, display: 'block' }}>{title}</strong>}
            {message && <div style={{ fontSize: 13, marginTop: 2 }}>{message}</div>}
          </div>
        </div>
        {dismissible && (
          <button type="button" aria-label="Dismiss alert" onClick={() => setDismissed(true)} style={{ background: 'transparent', border: 0, color: 'inherit', cursor: 'pointer', padding: 2 }}>
            <SiteIcon name="x" size={15} />
          </button>
        )}
      </div>
    </div>
  );
}
`,
    });
  }

  if (usedComponents.has('StepperBlock')) {
    modules.push({
      path: 'src/components/interactions/StepperBlock.tsx',
      content: `'use client';

import React, { useState } from 'react';

export function StepperBlock({
  className,
  style,
  innerStyle,
  steps,
  initialStep,
  primaryColor,
  mutedBorder,
  surfaceColor,
  radiusPx,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  steps: Array<{ title: string; content: string }>;
  initialStep: number;
  primaryColor: string;
  mutedBorder: string;
  surfaceColor: string;
  radiusPx: number;
}) {
  const [step, setStep] = useState(Math.max(0, Math.min(steps.length - 1, (initialStep || 1) - 1)));
  const current = steps[step];

  return (
    <div className={className} style={style}>
      <div style={{ ...innerStyle, padding: 20, borderRadius: radiusPx, border: \`1px solid \${mutedBorder}\`, background: surfaceColor }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
          {steps.map((s, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setStep(idx)}
              style={{
                padding: '5px 11px',
                borderRadius: 999,
                border: \`1px solid \${idx === step ? primaryColor : mutedBorder}\`,
                background: idx === step ? primaryColor : 'transparent',
                color: idx === step ? '#fff' : 'inherit',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              {idx + 1}. {s.title}
            </button>
          ))}
        </div>
        {current && <p style={{ margin: '0 0 14px', fontSize: 14, lineHeight: 1.55 }}>{current.content}</p>}
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" disabled={step <= 0} onClick={() => setStep((s) => Math.max(0, s - 1))} style={{ height: 32, padding: '0 12px', borderRadius: 6, border: \`1px solid \${mutedBorder}\`, background: 'transparent', color: 'inherit', fontSize: 12, cursor: 'pointer', opacity: step <= 0 ? 0.4 : 1 }}>
            Back
          </button>
          <button type="button" disabled={step >= steps.length - 1} onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))} style={{ height: 32, padding: '0 12px', borderRadius: 6, border: 0, background: primaryColor, color: '#fff', fontSize: 12, cursor: 'pointer', opacity: step >= steps.length - 1 ? 0.4 : 1 }}>
            Next step
          </button>
        </div>
      </div>
    </div>
  );
}
`,
    });
  }

  if (usedComponents.has('DropdownMenuBlock')) {
    modules.push({
      path: 'src/components/interactions/DropdownMenuBlock.tsx',
      content: `'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { SiteIcon } from '@/components/ui/SiteIcon';

export function DropdownMenuBlock({
  className,
  style,
  innerStyle,
  label,
  items,
  btnRadius,
  radiusPx,
  mutedBorder,
  surfaceColor,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  label: string;
  items: Array<{ label: string; description?: string; href: string; external?: boolean }>;
  btnRadius: string;
  radiusPx: number;
  mutedBorder: string;
  surfaceColor: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className={className} style={style}>
      <div style={{ ...innerStyle, position: 'relative', display: 'inline-block' }}>
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="menu"
          onClick={() => setOpen((v) => !v)}
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 14px', borderRadius: btnRadius, border: \`1px solid \${mutedBorder}\`, background: surfaceColor, color: 'inherit', fontSize: 13.5, cursor: 'pointer' }}
        >
          <span>{label || 'Menu'}</span>
          <SiteIcon name="chevron-down" size={14} />
        </button>
        {open && (
          <div role="menu" style={{ position: 'absolute', top: 'calc(100% + 6px)', left: 0, minWidth: 230, zIndex: 30, background: surfaceColor, border: \`1px solid \${mutedBorder}\`, borderRadius: radiusPx, padding: 6, boxShadow: '0 10px 28px rgba(15,23,42,0.12)' }}>
            {items.map((item, idx) =>
              item.external ? (
                <a key={idx} role="menuitem" href={item.href} rel="noopener noreferrer" onClick={() => setOpen(false)} style={{ display: 'block', padding: '8px 10px', borderRadius: 6, textDecoration: 'none', fontSize: 13 }}>
                  <div style={{ fontWeight: 500 }}>{item.label}</div>
                  {item.description && <div style={{ fontSize: 11.5, opacity: 0.7 }}>{item.description}</div>}
                </a>
              ) : (
                <Link key={idx} role="menuitem" href={item.href} onClick={() => setOpen(false)} style={{ display: 'block', padding: '8px 10px', borderRadius: 6, textDecoration: 'none', fontSize: 13 }}>
                  <div style={{ fontWeight: 500 }}>{item.label}</div>
                  {item.description && <div style={{ fontSize: 11.5, opacity: 0.7 }}>{item.description}</div>}
                </Link>
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
}
`,
    });
  }

  if (usedComponents.has('MegaMenuBlock')) {
    modules.push({
      path: 'src/components/interactions/MegaMenuBlock.tsx',
      content: `'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { SiteIcon } from '@/components/ui/SiteIcon';

export function MegaMenuBlock({
  className,
  style,
  innerStyle,
  brand,
  groups,
  btnRadius,
  mutedBorder,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  brand: string;
  groups: Array<{ title: string; links: Array<{ label: string; href: string; external?: boolean }> }>;
  btnRadius: string;
  mutedBorder: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <header className={className} style={style}>
      <div style={innerStyle}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <strong style={{ fontSize: 16 }}>{brand || 'Brand'}</strong>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: btnRadius, border: \`1px solid \${mutedBorder}\`, background: 'transparent', color: 'inherit', fontSize: 13, cursor: 'pointer' }}
          >
            <span>Browse All</span>
            <SiteIcon name="chevron-down" size={14} />
          </button>
        </div>
        {open && groups.length > 0 && (
          <div style={{ marginTop: 14, paddingTop: 14, borderTop: \`1px solid \${mutedBorder}\`, display: 'grid', gap: 20, gridTemplateColumns: \`repeat(\${Math.min(4, groups.length)}, minmax(0, 1fr))\` }}>
            {groups.map((grp, i) => (
              <div key={i}>
                <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.7, marginBottom: 8 }}>{grp.title}</div>
                <div style={{ display: 'grid', gap: 6 }}>
                  {grp.links.map((l, j) =>
                    l.external ? (
                      <a key={j} href={l.href} rel="noopener noreferrer" style={{ fontSize: 13.5, textDecoration: 'none' }}>{l.label}</a>
                    ) : (
                      <Link key={j} href={l.href} style={{ fontSize: 13.5, textDecoration: 'none' }}>{l.label}</Link>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </header>
  );
}
`,
    });
  }

  if (usedComponents.has('PaginationBlock')) {
    modules.push({
      path: 'src/components/interactions/PaginationBlock.tsx',
      content: `'use client';

import React, { useState } from 'react';

export function PaginationBlock({
  className,
  style,
  innerStyle,
  totalPages,
  currentPage,
  showLabels,
  primaryColor,
  mutedBorder,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  totalPages: number;
  currentPage: number;
  showLabels?: boolean;
  primaryColor: string;
  mutedBorder: string;
}) {
  const total = Math.max(1, Math.min(20, totalPages || 5));
  const [page, setPage] = useState(Math.max(1, Math.min(total, currentPage || 1)));

  return (
    <div className={className} style={style}>
      <nav aria-label="Pagination" style={{ ...innerStyle, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        {showLabels !== false && (
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} style={{ height: 34, padding: '0 12px', borderRadius: 6, border: \`1px solid \${mutedBorder}\`, background: 'transparent', color: 'inherit', fontSize: 12.5, cursor: 'pointer', opacity: page <= 1 ? 0.4 : 1 }}>
            Previous
          </button>
        )}
        {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            aria-current={page === n ? 'page' : undefined}
            onClick={() => setPage(n)}
            style={{
              height: 34,
              minWidth: 34,
              padding: '0 10px',
              borderRadius: 6,
              border: \`1px solid \${page === n ? primaryColor : mutedBorder}\`,
              background: page === n ? primaryColor : 'transparent',
              color: page === n ? '#fff' : 'inherit',
              fontSize: 12.5,
              cursor: 'pointer',
            }}
          >
            {n}
          </button>
        ))}
        {showLabels !== false && (
          <button type="button" disabled={page >= total} onClick={() => setPage((p) => Math.min(total, p + 1))} style={{ height: 34, padding: '0 12px', borderRadius: 6, border: \`1px solid \${mutedBorder}\`, background: 'transparent', color: 'inherit', fontSize: 12.5, cursor: 'pointer', opacity: page >= total ? 0.4 : 1 }}>
            Next
          </button>
        )}
      </nav>
    </div>
  );
}
`,
    });
  }

  if (usedComponents.has('CodeBlockClient')) {
    modules.push({
      path: 'src/components/interactions/CodeBlockClient.tsx',
      content: `'use client';

import React, { useState } from 'react';

export function CodeBlockClient({
  className,
  style,
  innerStyle,
  language,
  code,
  caption,
  showCopyButton = true,
  showLineNumbers = false,
  radiusPx,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  language: string;
  code: string;
  caption?: string;
  showCopyButton?: boolean;
  showLineNumbers?: boolean;
  radiusPx: number;
}) {
  const [copied, setCopied] = useState(false);
  const lines = String(code ?? '').split('\\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className={className} style={style}>
      <div style={{ ...innerStyle, borderRadius: radiusPx, overflow: 'hidden', background: '#0f172a', color: '#e2e8f0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderBottom: '1px solid rgba(255,255,255,0.1)', fontSize: 11 }}>
          <span style={{ fontFamily: 'monospace', textTransform: 'uppercase', opacity: 0.75 }}>{language || 'text'}</span>
          {showCopyButton && (
            <button type="button" onClick={handleCopy} style={{ background: 'rgba(255,255,255,0.1)', color: '#fff', border: 0, borderRadius: 4, padding: '3px 8px', cursor: 'pointer', fontSize: 11 }}>
              {copied ? 'Copied' : 'Copy'}
            </button>
          )}
        </div>
        <pre style={{ margin: 0, padding: '12px 14px', overflowX: 'auto', fontSize: 12.5, lineHeight: 1.55, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
          <code>
            {showLineNumbers
              ? lines.map((line, i) => (
                  <div key={i} style={{ display: 'flex', gap: 12 }}>
                    <span aria-hidden="true" style={{ userSelect: 'none', opacity: 0.4, minWidth: 22, textAlign: 'right' }}>{i + 1}</span>
                    <span>{line || ' '}</span>
                  </div>
                ))
              : code}
          </code>
        </pre>
        {caption && <div style={{ padding: '6px 12px', borderTop: '1px solid rgba(255,255,255,0.08)', fontSize: 11, opacity: 0.7 }}>{caption}</div>}
      </div>
    </div>
  );
}
`,
    });
  }

  if (usedComponents.has('BackToTopBlock')) {
    modules.push({
      path: 'src/components/interactions/BackToTopBlock.tsx',
      content: `'use client';

import React from 'react';
import { SiteIcon } from '@/components/ui/SiteIcon';

export function BackToTopBlock({
  className,
  style,
  innerStyle,
  label,
  align,
  variant,
  primaryColor,
  mutedBorder,
  btnRadius,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  label: string;
  align?: string;
  variant?: string;
  primaryColor: string;
  mutedBorder: string;
  btnRadius: string;
}) {
  const justify = align === 'right' ? 'flex-end' : align === 'center' ? 'center' : 'flex-start';
  const solid = variant === 'solid';

  return (
    <div className={className} style={style}>
      <div style={{ ...innerStyle, display: 'flex', justifyContent: justify }}>
        <button
          type="button"
          className="cc-btn-target"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            height: 36,
            padding: '0 14px',
            borderRadius: btnRadius,
            border: \`1px solid \${solid ? primaryColor : mutedBorder}\`,
            background: solid ? primaryColor : 'transparent',
            color: solid ? '#fff' : 'inherit',
            fontSize: 13,
            cursor: 'pointer',
          }}
        >
          <SiteIcon name="arrow-up" size={14} />
          <span>{label || 'Back to top'}</span>
        </button>
      </div>
    </div>
  );
}
`,
    });
  }

  if (usedComponents.has('SocialShareBlock')) {
    modules.push({
      path: 'src/components/interactions/SocialShareBlock.tsx',
      content: `'use client';

import React, { useState } from 'react';
import { SiteIcon } from '@/components/ui/SiteIcon';

export function SocialShareBlock({
  className,
  style,
  innerStyle,
  title,
  url,
  platforms,
  btnRadius,
  mutedBorder,
  surfaceColor,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  title: string;
  url?: string;
  platforms: string[];
  btnRadius: string;
  mutedBorder: string;
  surfaceColor: string;
}) {
  const [copied, setCopied] = useState(false);

  const share = async (plat: string) => {
    const shareUrl = url || window.location.href;
    if (plat === 'copy') {
      try {
        await navigator.clipboard?.writeText(shareUrl);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      } catch {
        // Ignore
      }
    } else if (plat === 'x') {
      window.open(\`https://twitter.com/intent/tweet?url=\${encodeURIComponent(shareUrl)}&text=\${encodeURIComponent(title)}\`, '_blank', 'noopener,noreferrer');
    } else if (plat === 'linkedin') {
      window.open(\`https://www.linkedin.com/sharing/share-offsite/?url=\${encodeURIComponent(shareUrl)}\`, '_blank', 'noopener,noreferrer');
    } else if (plat === 'email') {
      window.location.href = \`mailto:?subject=\${encodeURIComponent(title)}&body=\${encodeURIComponent(shareUrl)}\`;
    }
  };

  return (
    <div className={className} style={style}>
      <div style={{ ...innerStyle, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 500 }}>
          <SiteIcon name="share" size={14} />
          <span>{title || 'Share'}</span>
        </span>
        {platforms.map((pl) => (
          <button
            key={pl}
            type="button"
            onClick={() => void share(pl)}
            style={{ height: 32, padding: '0 12px', borderRadius: btnRadius, border: \`1px solid \${mutedBorder}\`, background: surfaceColor, color: 'inherit', fontSize: 12, textTransform: 'capitalize', cursor: 'pointer' }}
          >
            {pl === 'copy' ? (copied ? 'Copied' : 'Copy link') : pl}
          </button>
        ))}
      </div>
    </div>
  );
}
`,
    });
  }

  if (usedComponents.has('SearchBarBlock')) {
    modules.push({
      path: 'src/components/interactions/SearchBarBlock.tsx',
      content: `'use client';

import React, { useState } from 'react';
import Link from 'next/link';

const SEARCH_INDEX: Array<{ kind: 'page' | 'post' | 'product'; title: string; subtitle?: string; href?: string }> = ${
        opts.searchIndexJson || safeJsonForHtmlScript([])
      };

export function SearchBarBlock({
  className,
  style,
  innerStyle,
  placeholder,
  scope = 'all',
  radiusPx,
  mutedBorder,
  surfaceColor,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  placeholder: string;
  scope?: 'all' | 'pages' | 'blog' | 'shop';
  radiusPx: number;
  mutedBorder: string;
  surfaceColor: string;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const matches = q
    ? SEARCH_INDEX.filter((item) => {
        if (scope === 'pages' && item.kind !== 'page') return false;
        if (scope === 'blog' && item.kind !== 'post') return false;
        if (scope === 'shop' && item.kind !== 'product') return false;
        return item.title.toLowerCase().includes(q) || (item.subtitle || '').toLowerCase().includes(q);
      }).slice(0, 8)
    : [];

  return (
    <div className={className} style={style}>
      <div style={innerStyle}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder || 'Search...'}
          aria-label={placeholder || 'Search site'}
          style={{ width: '100%', maxWidth: 460, height: 42, padding: '0 14px', borderRadius: radiusPx, border: \`1px solid \${mutedBorder}\`, background: surfaceColor, color: 'inherit' }}
        />
        {q && (
          <div role="region" aria-live="polite" style={{ marginTop: 10, fontSize: 13 }}>
            {matches.length === 0 ? (
              <p style={{ margin: 0, opacity: 0.7 }}>No matches for &quot;{query}&quot;.</p>
            ) : (
              matches.map((m, idx) => (
                <div key={idx} style={{ padding: '4px 0' }}>
                  {m.href ? (
                    <Link href={m.href} style={{ textDecoration: 'underline' }}>
                      {m.kind.toUpperCase()}: {m.title}
                    </Link>
                  ) : (
                    <span>
                      {m.kind.toUpperCase()}: {m.title} {m.subtitle ? \`(\${m.subtitle})\` : ''}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
`,
    });
  }

  if (usedComponents.has('FormControls')) {
    modules.push({
      path: 'src/components/interactions/FormControls.tsx',
      content: `'use client';

import React, { useState } from 'react';
import { SiteIcon } from '@/components/ui/SiteIcon';

export function CustomSelectField({
  className,
  style,
  label,
  name,
  options,
  placeholder,
  required,
  helpText,
  radiusPx,
  mutedBorder,
  surfaceColor,
}: {
  className: string;
  style?: React.CSSProperties;
  label: string;
  name: string;
  options: string[];
  placeholder?: string;
  required?: boolean;
  helpText?: string;
  radiusPx: number;
  mutedBorder: string;
  surfaceColor: string;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(options[0] || '');

  return (
    <div className={className} style={style}>
      <div style={{ position: 'relative', display: 'grid', gap: 6, fontSize: 13 }}>
        <span style={{ fontWeight: 500 }}>
          {label} {required ? <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span> : null}
        </span>
        <input type="hidden" name={name} value={value} required={required} />
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
            else if (e.key === 'ArrowDown') {
              e.preventDefault();
              const next = options[Math.min(options.length - 1, options.indexOf(value) + 1)];
              if (next) setValue(next);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              const prev = options[Math.max(0, options.indexOf(value) - 1)];
              if (prev) setValue(prev);
            }
          }}
          style={{ height: 40, padding: '0 12px', borderRadius: radiusPx, border: \`1px solid \${mutedBorder}\`, background: surfaceColor, color: 'inherit', fontSize: 13.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', textAlign: 'left' }}
        >
          <span>{value || placeholder || 'Select an option'}</span>
          <SiteIcon name="chevron-down" size={15} />
        </button>
        {open && (
          <div role="listbox" style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 4, zIndex: 30, background: surfaceColor, border: \`1px solid \${mutedBorder}\`, borderRadius: radiusPx, padding: 4 }}>
            {options.map((opt) => (
              <button
                key={opt}
                type="button"
                role="option"
                aria-selected={value === opt}
                onClick={() => { setValue(opt); setOpen(false); }}
                style={{ display: 'block', width: '100%', padding: '8px 10px', border: 0, borderRadius: 6, background: value === opt ? 'rgba(27,108,128,0.12)' : 'transparent', color: 'inherit', fontSize: 13, textAlign: 'left', cursor: 'pointer' }}
              >
                {opt}
              </button>
            ))}
          </div>
        )}
        {helpText && <span style={{ fontSize: 11.5, opacity: 0.7 }}>{helpText}</span>}
      </div>
    </div>
  );
}

export function RangeFieldControl({
  className,
  style,
  label,
  name,
  min,
  max,
  step,
  defaultValue,
  primaryColor,
}: {
  className: string;
  style?: React.CSSProperties;
  label: string;
  name: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  primaryColor: string;
}) {
  const [val, setVal] = useState(defaultValue);
  return (
    <div className={className} style={style}>
      <label style={{ display: 'grid', gap: 6, fontSize: 13 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ fontWeight: 500 }}>{label}</span>
          <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{val}</span>
        </div>
        <input type="range" name={name} min={min} max={max} step={step} value={val} onChange={(e) => setVal(Number(e.target.value))} style={{ width: '100%', accentColor: primaryColor }} />
      </label>
    </div>
  );
}

export function ExportFormWrapper({
  className,
  style,
  innerStyle,
  title,
  endpoint,
  resetOnSubmit = true,
  children,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle?: React.CSSProperties;
  title?: string;
  endpoint?: string;
  resetOnSubmit?: boolean;
  children: React.ReactNode;
}) {
  const [status, setStatus] = useState('');

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    if (!endpoint || !/^https?:\\/\\//i.test(endpoint)) {
      setStatus('Validated locally. No submission endpoint is configured on this export, so no data was transmitted.');
      return;
    }
    try {
      setStatus('Sending...');
      const entries: Record<string, string> = {};
      new FormData(form).forEach((val, key) => {
        entries[key] = typeof File !== 'undefined' && val instanceof File ? val.name : String(val);
      });
      const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entries) });
      if (!res.ok) throw new Error('Request failed');
      if (resetOnSubmit) form.reset();
      setStatus('Submitted to configured endpoint.');
    } catch {
      setStatus('Could not reach configured form endpoint.');
    }
  };

  return (
    <section className={className} style={style}>
      <form onSubmit={handleSubmit} onReset={() => setStatus('')} style={innerStyle}>
        {title && <h3 style={{ margin: '0 0 8px', fontSize: 22 }}>{title}</h3>}
        {children}
        {status && <p role="status" aria-live="polite" style={{ fontSize: 13, margin: '6px 0 0' }}>{status}</p>}
      </form>
    </section>
  );
}
`,
    });
  }

  if (usedComponents.has('ProductGridBlock')) {
    modules.push({
      path: 'src/components/interactions/ProductGridBlock.tsx',
      content: `'use client';

import React, { useState } from 'react';
${opts.hasCart ? `import { useExportCart } from './CartContext';` : ''}

export interface PublicProduct {
  id: string;
  title: string;
  description: string;
  price: number;
  currency: string;
  category: string;
  image: string;
  isDigital?: boolean;
}

export function ProductGridBlock({
  className,
  style,
  innerStyle,
  title,
  showFilter,
  products,
  primaryColor,
  mutedBorder,
  surfaceColor,
  radiusPx,
  btnRadius,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  title: string;
  showFilter?: boolean;
  products: PublicProduct[];
  primaryColor: string;
  mutedBorder: string;
  surfaceColor: string;
  radiusPx: number;
  btnRadius: string;
}) {
  const [activeCat, setActiveCat] = useState('All');
  ${opts.hasCart ? 'const cart = useExportCart();' : ''}
  const categories = ['All', ...Array.from(new Set(products.map((p) => p.category)))];
  const visible = activeCat === 'All' ? products : products.filter((p) => p.category === activeCat);

  return (
    <section id="shop" className={className} style={style}>
      <div style={innerStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
          <h2 style={{ margin: 0, fontSize: 28 }}>{title}</h2>
          {showFilter && categories.length > 1 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCat(cat)}
                  style={{
                    padding: '5px 12px',
                    borderRadius: 999,
                    border: \`1px solid \${activeCat === cat ? primaryColor : mutedBorder}\`,
                    background: activeCat === cat ? primaryColor : 'transparent',
                    color: activeCat === cat ? '#fff' : 'inherit',
                    fontSize: 12,
                    cursor: 'pointer',
                  }}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 20 }}>
          {visible.map((pr) => (
            <div key={pr.id} style={{ border: \`1px solid \${mutedBorder}\`, borderRadius: radiusPx, overflow: 'hidden', background: surfaceColor }}>
              {pr.image && <img src={pr.image} alt={pr.title} loading="lazy" style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', display: 'block' }} />}
              <div style={{ padding: 16 }}>
                <div style={{ fontSize: 11, opacity: 0.65 }}>{pr.category}{pr.isDigital ? ' | Digital' : ''}</div>
                <div style={{ fontWeight: 600, fontSize: 16, marginTop: 4 }}>{pr.title}</div>
                <p style={{ fontSize: 13, opacity: 0.75, margin: '6px 0 12px' }}>{pr.description}</p>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{pr.currency}{pr.price}</strong>
                  <button
                    type="button"
                    onClick={() => ${opts.hasCart ? 'cart?.addItem({ id: pr.id, title: pr.title, price: pr.price })' : 'undefined'}}
                    style={{ height: 34, padding: '0 14px', borderRadius: btnRadius, border: 0, background: primaryColor, color: '#fff', cursor: 'pointer', fontSize: 13 }}
                  >
                    Add to cart
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
`,
    });
  }

  if (usedComponents.has('BlogFeedBlock')) {
    modules.push({
      path: 'src/components/interactions/BlogFeedBlock.tsx',
      content: `'use client';

import React, { useState } from 'react';
import Link from 'next/link';

export interface PublicBlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  coverImage?: string;
  category: string;
  tags: string[];
  href: string;
}

export function BlogFeedBlock({
  className,
  style,
  innerStyle,
  title,
  showSearch = true,
  posts,
  primaryColor,
  mutedBorder,
  surfaceColor,
  radiusPx,
}: {
  className: string;
  style?: React.CSSProperties;
  innerStyle: React.CSSProperties;
  title: string;
  showSearch?: boolean;
  posts: PublicBlogPost[];
  primaryColor: string;
  mutedBorder: string;
  surfaceColor: string;
  radiusPx: number;
}) {
  const [cat, setCat] = useState('All');
  const [query, setQuery] = useState('');
  const categories = ['All', ...Array.from(new Set(posts.map((p) => p.category)))];
  const q = query.trim().toLowerCase();
  const visible = posts.filter(
    (p) =>
      (cat === 'All' || p.category === cat) &&
      (!q || p.title.toLowerCase().includes(q) || p.tags.some((t) => t.toLowerCase().includes(q)))
  );

  return (
    <section className={className} style={style}>
      <div style={innerStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
          <h2 style={{ margin: 0, fontSize: 28 }}>{title}</h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {showSearch && (
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter posts..." aria-label="Filter blog posts" style={{ height: 34, padding: '0 10px', borderRadius: 6, border: \`1px solid \${mutedBorder}\`, fontSize: 13 }} />
            )}
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCat(c)}
                style={{
                  padding: '4px 12px',
                  borderRadius: 999,
                  border: \`1px solid \${cat === c ? primaryColor : mutedBorder}\`,
                  background: cat === c ? primaryColor : 'transparent',
                  color: cat === c ? '#fff' : 'inherit',
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 24 }}>
          {visible.map((post) => (
            <article key={post.id} style={{ border: \`1px solid \${mutedBorder}\`, borderRadius: radiusPx, overflow: 'hidden', background: surfaceColor }}>
              {post.coverImage && <img src={post.coverImage} alt={post.title} loading="lazy" style={{ width: '100%', aspectRatio: '16 / 10', objectFit: 'cover', display: 'block' }} />}
              <div style={{ padding: 18 }}>
                <span style={{ fontSize: 11, textTransform: 'uppercase', color: primaryColor, fontWeight: 600 }}>{post.category}</span>
                <h3 style={{ margin: '6px 0 8px', fontSize: 18 }}>
                  <Link href={post.href} style={{ textDecoration: 'none' }}>{post.title}</Link>
                </h3>
                <p style={{ margin: 0, fontSize: 14, opacity: 0.75, lineHeight: 1.5 }}>{post.excerpt}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
`,
    });
  }

  return modules;
}
