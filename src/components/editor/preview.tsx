"use client";

import { useContext, useState } from 'react';
import { Monitor, ShoppingBag, Smartphone, Tablet, X } from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';
import BlockRenderer from './block-renderer';
import { findPage } from '@/lib/editor-data';
import { ProjectStylesheet } from '@/editor/styles/css-generation/ProjectStylesheet';
import type { PreviewDevice, ProductItem, SiteMember } from '@/lib/editor-types';

const devices: { id: PreviewDevice; label: string; icon: typeof Monitor }[] = [
  { id: 'desktop', label: 'Desktop', icon: Monitor },
  { id: 'tablet', label: 'Tablet', icon: Tablet },
  { id: 'mobile', label: 'Mobile', icon: Smartphone },
];

export default function Preview() {
  const context = useContext(EditorContext);
  const [pageId, setPageId] = useState(() => context?.activePage.id ?? '');
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<{ product: ProductItem; variant?: string; qty: number }[]>([]);
  const [member, setMember] = useState<SiteMember | null>(null);

  if (!context) return null;
  const { project, setPreview, device, setDevice, activeLang, setActiveLang, activeVariant } = context;
  const page = findPage(project, pageId);
  const blocks = activeVariant === 'B' && page.abTest?.enabled ? page.abTest.blocksB : page.blocks;

  const navigate = (url: string) => {
    if (url.startsWith('#')) {
      document.getElementById(url.slice(1))?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const clean = url.replace(/^\//, '').replace(/\.html$/, '').split('#')[0] || 'index';
    const target = project.pages.find((candidate) => candidate.slug === clean);
    if (target) {
      setPageId(target.id);
      window.scrollTo({ top: 0 });
    }
  };

  const addToCart = (product: ProductItem, variant?: string) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id && i.variant === variant);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { product, variant, qty: 1 }];
    });
    setCartOpen(true);
  };

  const visibleBlocks = blocks.filter((block) => {
    if (device === 'mobile' && block.hiddenOnMobile) return false;
    if (device === 'tablet' && block.hiddenOnTablet) return false;
    if (device === 'desktop' && block.hiddenOnDesktop) return false;
    return true;
  });

  const cartCount = cart.reduce((sum, i) => sum + i.qty, 0);
  const cartTotal = cart.reduce((sum, i) => sum + i.product.price * i.qty, 0);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ground">
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setPreview(false)}
            aria-label="Close preview"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-line text-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
          <span className="truncate text-[13px] font-medium text-ink">
            Preview: {project.name}
          </span>
        </div>

        <div className="flex max-w-[45%] items-center gap-1 overflow-auto">
          {project.pages.map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              onClick={() => setPageId(candidate.id)}
              className={`h-8 shrink-0 rounded-md px-2.5 text-[12px] ${
                candidate.id === page.id ? 'bg-ink text-white' : 'text-subtle hover:bg-raised'
              }`}
            >
              {candidate.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5">
            {project.languages.enabledLangs.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setActiveLang(code)}
                className={`h-7 rounded px-2 text-[11px] uppercase ${
                  activeLang === code ? 'bg-soft font-medium text-brand' : 'text-subtle hover:bg-raised'
                }`}
              >
                {code}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-line px-2 text-[12px] text-ink"
          >
            <ShoppingBag className="h-3.5 w-3.5" /> {cartCount}
          </button>

          <div className="flex items-center gap-0.5">
            {devices.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                title={label}
                aria-label={label}
                onClick={() => setDevice(id)}
                className={`flex h-8 w-8 items-center justify-center rounded-md ${
                  device === id ? 'bg-soft text-brand' : 'text-subtle hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-center border-b border-line bg-soft px-3 py-1.5 text-center text-[11px] leading-relaxed text-subtle">
        Preview mode: forms, email, payments, and AI actions are simulated. Nothing is sent, charged, or saved.
      </div>

      <div className="flex-1 overflow-auto">
        <div
          className="cc-site-root mx-auto min-h-full"
          style={{
            maxWidth: device === 'desktop' ? '100%' : device === 'tablet' ? 768 : 390,
            background: project.theme.background,
            color: project.theme.text,
          }}
        >
          <ProjectStylesheet
            project={project}
            blocks={visibleBlocks}
            scopeSelector=".cc-site-root"
            includeForcedStates={false}
            activeDevice={device}
          />
          {visibleBlocks.map((block) => (
            <BlockRenderer
              key={block.id}
              block={block}
              theme={project.theme}
              project={project}
              device={device}
              lang={activeLang}
              mode="site"
              sandbox
              onNavigate={navigate}
              onAddToCart={addToCart}
              onOpenCart={() => setCartOpen(true)}
              cartCount={cartCount}
              memberSession={member}
              onMemberAuth={setMember}
            />
          ))}
        </div>
      </div>

      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-ink/40" onClick={() => setCartOpen(false)}>
          <div className="flex h-full w-full max-w-sm flex-col bg-surface p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <strong className="text-[14px]">Preview Cart ({cartCount})</strong>
              <button type="button" onClick={() => setCartOpen(false)} className="p-1 text-subtle"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex-1 space-y-2 overflow-auto py-3">
              {cart.length === 0 && <p className="text-[13px] text-subtle">Cart is empty.</p>}
              {cart.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between border-b border-rule pb-2 text-[13px]">
                  <div>
                    <div className="font-medium">{item.product.title}</div>
                    <div className="text-[11px] text-subtle">Qty {item.qty} x {item.product.currency}{item.product.price}</div>
                  </div>
                  <strong>{item.product.currency}{item.product.price * item.qty}</strong>
                </div>
              ))}
            </div>
            <div className="border-t border-rule pt-3">
              <div className="mb-3 flex justify-between text-[14px] font-semibold">
                <span>Subtotal</span>
                <span>{project.payments.currency}{cartTotal}</span>
              </div>
              <p className="text-[11px] text-subtle">Open Staging or Live Site to test full Checkout &amp; Digital Downloads.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
