"use client";

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, Globe, Lock, ShoppingBag, X } from 'lucide-react';
import type { OrderItem, PreviewDevice, ProductItem, SiteMember, SiteProject } from '@/lib/editor-types';
import { findPage, starterProject, uid } from '@/lib/editor-data';
import { normalizeProject } from '@/lib/project-schema';
import { sanitizeFileName, sanitizeRedirectTarget } from '@/lib/sanitize';
import { storage } from '@/lib/storage/idb';
import { builtInPlugins } from '@/lib/plugin-sdk';
import { runWorkflowsForTrigger } from '@/lib/workflow-engine';
import { ProjectStylesheet } from '@/editor/styles/css-generation/ProjectStylesheet';
import { getEffectivePageBlocks } from '@/editor/components/component-resolver';
import BlockRenderer from '@/components/editor/block-renderer';

export default function LiveSiteRunner({
  siteId,
  mode,
}: {
  siteId: string;
  mode: 'live' | 'staging';
}) {
  const [project, setProject] = useState<SiteProject | null>(null);
  const [pageId, setPageId] = useState('');
  const [lang, setLang] = useState('en');
  const [variant, setVariant] = useState<'A' | 'B'>('A');
  const [device, setDevice] = useState<PreviewDevice>('desktop');
  const [cart, setCart] = useState<{ product: ProductItem; variant?: string; qty: number }[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [gateway, setGateway] = useState<'razorpay' | 'stripe' | 'paypal' | 'cod'>('razorpay');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [completedOrder, setCompletedOrder] = useState<OrderItem | null>(null);
  const [memberSession, setMemberSession] = useState<SiteMember | null>(null);
  const [cookieChoice, setCookieChoice] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    async function load() {
      const stored = await storage.getSite(siteId);
      if (!stored) {
        setNotFound(true);
        return;
      }
      const norm = normalizeProject(stored, starterProject('Site', siteId));
      if (norm.fatal) {
        setNotFound(true);
        return;
      }
      let runtimeSite = norm.project;
      if (mode === 'live' && norm.project.publishedSnapshot) {
        try {
          const snapNorm = normalizeProject(JSON.parse(norm.project.publishedSnapshot), norm.project);
          if (!snapNorm.fatal) runtimeSite = snapNorm.project;
        } catch {
          runtimeSite = norm.project;
        }
      }
      setProject(runtimeSite);
      const homePage =
        runtimeSite.pages.find((p) => p.id === runtimeSite.homepagePageId) ||
        runtimeSite.pages.find((p) => p.isHomepage) ||
        runtimeSite.pages.find((p) => p.slug === 'index') ||
        runtimeSite.pages[0];
      setPageId(homePage?.id || '');
      setLang(runtimeSite.languages?.defaultLang || 'en');
      if (homePage?.abTest?.enabled) {
        const picked: 'A' | 'B' = Math.random() * 100 < homePage.abTest.trafficSplit ? 'B' : 'A';
        setVariant(picked);
        storage.saveAnalytics({
          id: uid('an'),
          siteId: runtimeSite.id,
          type: 'ab_view',
          path: homePage.slug,
          variant: picked,
          device: window.innerWidth < 720 ? 'mobile' : 'desktop',
          createdAt: Date.now(),
        });
      }

      storage.saveAnalytics({
        id: uid('an'),
        siteId: runtimeSite.id,
        type: 'pageview',
        path: homePage?.slug || 'index',
        device: window.innerWidth < 720 ? 'mobile' : 'desktop',
        createdAt: Date.now(),
      });

      if (typeof window !== 'undefined') {
        setCookieChoice(window.localStorage.getItem(`cc_cookie_${runtimeSite.id}`));
      }
    }
    load();
  }, [siteId, mode]);

  const activePage = useMemo(() => (project ? findPage(project, pageId) : null), [project, pageId]);

  if (notFound) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-ground p-6 text-center">
        <h1 className="text-[22px] font-semibold text-ink">Site not found in local IndexedDB</h1>
        <p className="mt-2 text-[14px] text-subtle">Open the Dashboard or Editor in this browser first to create or load this site.</p>
        <Link href="/dashboard" className="mt-5 rounded-md bg-brand px-4 py-2 text-[13px] text-white">Go to Dashboard</Link>
      </div>
    );
  }

  if (!project || !activePage) {
    return <div className="flex min-h-dvh items-center justify-center bg-ground text-[13px] text-subtle">Loading site...</div>;
  }

  const navigate = (url: string) => {
    if (url.startsWith('#')) {
      document.getElementById(url.slice(1))?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    let clean = sanitizeRedirectTarget(url).replace(/^\//, '').replace(/\.html$/, '').split('#')[0] || 'index';
    const redir = project.seo.redirects.find((r) => r.from.replace(/^\//, '').replace(/\.html$/, '') === clean);
    if (redir) clean = sanitizeRedirectTarget(redir.to).replace(/^\//, '').replace(/\.html$/, '').split('#')[0] || 'index';

    const target = project.pages.find((p) => p.slug === clean);
    if (target) {
      setPageId(target.id);
      window.scrollTo({ top: 0 });
      storage.saveAnalytics({
        id: uid('an'),
        siteId: project.id,
        type: 'pageview',
        path: target.slug,
        device: window.innerWidth < 720 ? 'mobile' : 'desktop',
        createdAt: Date.now(),
      });
    }
  };

  const trackEvent = (type: 'click' | 'conversion', label: string) => {
    storage.saveAnalytics({
      id: uid('an'),
      siteId: project.id,
      type,
      path: activePage.slug,
      label,
      variant,
      device: window.innerWidth < 720 ? 'mobile' : 'desktop',
      createdAt: Date.now(),
    });
    if (type === 'conversion' && activePage.abTest?.enabled) {
      storage.saveAnalytics({
        id: uid('an'),
        siteId: project.id,
        type: 'ab_convert',
        path: activePage.slug,
        variant,
        device: window.innerWidth < 720 ? 'mobile' : 'desktop',
        createdAt: Date.now(),
      });
    }
  };

  const addToCart = (product: ProductItem, varName?: string) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id && i.variant === varName);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { product, variant: varName, qty: 1 }];
    });
    setCompletedOrder(null);
    setCartOpen(true);
  };

  const subtotal = cart.reduce((sum, i) => sum + i.product.price * i.qty, 0);
  const coupon = project.coupons.find((c) => c.active && c.code.toUpperCase() === couponCode.trim().toUpperCase());
  const discount = coupon ? Math.round((subtotal * coupon.percentOff) / 100) : 0;
  const tax = Math.round(((subtotal - discount) * (project.payments.taxPercent || 0)) / 100);
  const shipping = cart.some((c) => !c.product.isDigital) ? project.payments.shippingFlat || 0 : 0;
  const total = Math.max(0, subtotal - discount + tax + shipping);
  const cartCount = cart.reduce((s, i) => s + i.qty, 0);

  const placeOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cart.length) return;
    const order: OrderItem = {
      id: uid('ord'),
      siteId: project.id,
      customerName: customerName || 'Test Customer',
      customerEmail: customerEmail || 'customer@example.com',
      shippingAddress: shippingAddress || 'Local Test Address',
      items: cart.map((c) => ({
        productId: c.product.id,
        title: c.product.title,
        variant: c.variant,
        qty: c.qty,
        price: c.product.price,
        isDigital: c.product.isDigital,
        digitalFileName: c.product.digitalFileName,
        digitalFileContent: c.product.digitalFileContent,
      })),
      subtotal,
      discount,
      tax,
      shipping,
      total,
      couponCode: coupon?.code,
      gateway,
      paymentId: `${gateway}_test_${Date.now().toString(36)}`,
      status: 'paid',
      createdAt: Date.now(),
    };
    const orderRes = await storage.saveOrder(order);
    if (!orderRes.ok) {
      return;
    }
    await runWorkflowsForTrigger(project, 'order_paid', {
      orderId: order.id,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      total: `${project.payments.currency}${order.total}`,
    });
    trackEvent('conversion', `Order: ${order.id}`);
    setCompletedOrder(order);
    setCart([]);
  };

  const blocks = getEffectivePageBlocks(project, activePage, variant);
  const visiblePlugins = builtInPlugins.filter((plg) => project.enabledPluginIds.includes(plg.id));
  const announcement = visiblePlugins.find((p) => p.id === 'plg-announcement');
  const whatsapp = visiblePlugins.find((p) => p.id === 'plg-whatsapp');

  return (
    <div style={{ background: project.theme.background, color: project.theme.text, minHeight: '100dvh' }}>
      {mode === 'staging' && (
        <div className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2 text-[12px] text-ink">
          <div className="flex items-center gap-2">
            <span className="rounded bg-soft px-2 py-0.5 text-[11px] font-semibold text-brand">STAGING SANDBOX</span>
            <span>{project.name}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {project.pages.map((pg) => (
              <button key={pg.id} type="button" onClick={() => setPageId(pg.id)} className={`rounded px-2 py-0.5 ${pg.id === activePage.id ? 'bg-ink text-white' : 'text-subtle hover:bg-raised'}`}>
                {pg.name}
              </button>
            ))}
            {activePage.abTest?.enabled && (
              <button type="button" onClick={() => setVariant((v) => (v === 'A' ? 'B' : 'A'))} className="rounded border border-brand px-2 py-0.5 text-brand">
                A/B Variant: {variant}
              </button>
            )}
            <Link href={`/editor?site=${project.id}`} className="rounded border border-line px-2 py-0.5 hover:bg-raised">Editor</Link>
            <Link href="/dashboard" className="rounded border border-line px-2 py-0.5 hover:bg-raised">Dashboard</Link>
          </div>
        </div>
      )}

      {announcement && (
        <div style={{ background: project.theme.primary, color: '#fff', textAlign: 'center', padding: '8px 16px', fontSize: 13 }}>
          {announcement.defaultProps.text}
        </div>
      )}

      {project.languages.enabledLangs.length > 1 && (
        <div className="flex items-center justify-end gap-1.5 border-b border-black/5 px-4 py-1.5 text-[11px]">
          <Globe className="h-3.5 w-3.5 opacity-60" />
          {project.languages.enabledLangs.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              className={`rounded px-1.5 py-0.5 uppercase ${lang === code ? 'font-bold underline' : 'opacity-70'}`}
            >
              {code}
            </button>
          ))}
        </div>
      )}

      <div className="cc-site-root mx-auto" style={{ maxWidth: device === 'mobile' ? 390 : device === 'tablet' ? 768 : '100%' }}>
        <ProjectStylesheet
          project={project}
          blocks={blocks}
          scopeSelector=".cc-site-root"
          includeForcedStates={false}
          useMediaQueries={device === 'desktop'}
          activeBreakpointId={device}
        />
        {activePage.requiresAuth && !memberSession ? (
          <div className="mx-auto my-16 max-w-md rounded-xl border border-black/10 bg-white p-8 text-center text-neutral-900">
            <Lock className="mx-auto mb-3 h-7 w-7 opacity-70" />
            <h2 className="text-[20px] font-semibold">Members Only Page</h2>
            <p className="mt-2 text-[14px] opacity-75">Please sign in via the Member Portal block to access &quot;{activePage.name}&quot;.</p>
          </div>
        ) : (
          blocks.map((block) => (
            <BlockRenderer
              key={block.id}
              block={block}
              theme={project.theme}
              project={project}
              device={device}
              lang={lang}
              mode="site"
              useMediaQueries={device === 'desktop'}
              onNavigate={navigate}
              onAddToCart={addToCart}
              onOpenCart={() => setCartOpen(true)}
              cartCount={cartCount}
              onTrackEvent={trackEvent}
              memberSession={memberSession}
              onMemberAuth={setMemberSession}
            />
          ))
        )}
      </div>

      {whatsapp && (
        <a
          href={`https://wa.me/${String(whatsapp.defaultProps.phone || '').replace(/[^0-9]/g, '')}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            position: 'fixed',
            right: 20,
            bottom: 20,
            zIndex: 40,
            background: '#16a34a',
            color: '#fff',
            padding: '10px 16px',
            borderRadius: 999,
            fontSize: 13,
            fontWeight: 500,
            textDecoration: 'none',
          }}
        >
          {whatsapp.defaultProps.label}
        </a>
      )}

      {project.cookies.enabled && !cookieChoice && (
        <div
          style={{
            position: 'fixed',
            bottom: 16,
            left: 16,
            right: 16,
            maxWidth: 520,
            zIndex: 50,
            background: project.theme.surface,
            color: project.theme.text,
            border: `1px solid ${project.theme.muted}44`,
            borderRadius: project.theme.radius,
            padding: 16,
          }}
          className="flex flex-wrap items-center justify-between gap-3 shadow-lg"
        >
          <p className="flex-1 text-[13px]">{project.cookies.bannerText}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                window.localStorage.setItem(`cc_cookie_${project.id}`, 'declined');
                setCookieChoice('declined');
              }}
              className="rounded border border-black/15 px-3 py-1.5 text-[12px]"
            >
              {project.cookies.declineLabel}
            </button>
            <button
              type="button"
              onClick={() => {
                window.localStorage.setItem(`cc_cookie_${project.id}`, 'accepted');
                setCookieChoice('accepted');
              }}
              style={{ background: project.theme.primary, color: '#fff' }}
              className="rounded px-3 py-1.5 text-[12px]"
            >
              {project.cookies.acceptLabel}
            </button>
          </div>
        </div>
      )}

      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45" onClick={() => setCartOpen(false)}>
          <div className="flex h-full w-full max-w-md flex-col bg-white p-5 text-neutral-900" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b pb-3">
              <strong className="flex items-center gap-2 text-[15px]">
                <ShoppingBag className="h-4 w-4" /> Checkout ({cartCount})
              </strong>
              <button type="button" onClick={() => setCartOpen(false)} className="p-1"><X className="h-4 w-4" /></button>
            </div>

            {completedOrder ? (
              <div className="flex-1 space-y-4 overflow-auto py-5">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                  <div className="font-semibold text-emerald-900">Order Confirmed ({completedOrder.gateway.toUpperCase()})</div>
                  <div className="mt-1 text-[12px] text-emerald-800">Ref: {completedOrder.paymentId} | Total: {project.payments.currency}{completedOrder.total}</div>
                </div>
                {completedOrder.items.some((i) => i.isDigital) && (
                  <div className="space-y-2">
                    <div className="text-[13px] font-medium">Instant Digital Downloads:</div>
                    {completedOrder.items
                      .filter((i) => i.isDigital)
                      .map((item, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            const blob = new Blob([item.digitalFileContent || 'Thank you for your purchase.'], { type: 'text/plain' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = sanitizeFileName(item.digitalFileName, 'digital-download.txt');
                            a.click();
                            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                          }}
                          className="inline-flex items-center gap-1.5 rounded border px-3 py-1.5 text-[12px] hover:bg-neutral-50"
                        >
                          <Download className="h-3.5 w-3.5" /> Download {item.digitalFileName || item.title}
                        </button>
                      ))}
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={placeOrder} className="flex flex-1 flex-col gap-3 overflow-auto py-4 text-[13px]">
                <div className="space-y-2">
                  {cart.length === 0 && <p className="text-neutral-500">Your cart is empty.</p>}
                  {cart.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between border-b pb-2">
                      <div>
                        <div className="font-medium">{item.product.title}</div>
                        <div className="text-[11px] text-neutral-500">Qty {item.qty}</div>
                      </div>
                      <strong>{item.product.currency}{item.product.price * item.qty}</strong>
                    </div>
                  ))}
                </div>

                {cart.length > 0 && (
                  <>
                    <div className="flex gap-2">
                      <input placeholder="Coupon (try SAVE10)" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} className="h-8 flex-1 rounded border px-2 text-[12px]" />
                    </div>
                    <div className="space-y-1 rounded bg-neutral-50 p-3 text-[12px]">
                      <div className="flex justify-between"><span>Subtotal</span><span>{project.payments.currency}{subtotal}</span></div>
                      {discount > 0 && <div className="flex justify-between text-emerald-700"><span>Discount</span><span>-{project.payments.currency}{discount}</span></div>}
                      <div className="flex justify-between"><span>Tax ({project.payments.taxPercent}%)</span><span>{project.payments.currency}{tax}</span></div>
                      <div className="flex justify-between"><span>Shipping</span><span>{project.payments.currency}{shipping}</span></div>
                      <div className="flex justify-between border-t pt-1 font-semibold"><span>Total</span><span>{project.payments.currency}{total}</span></div>
                    </div>

                    <input required placeholder="Full Name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="h-9 rounded border px-2.5" />
                    <input required type="email" placeholder="Email Address" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} className="h-9 rounded border px-2.5" />
                    <input required placeholder="Shipping / Billing Address" value={shippingAddress} onChange={(e) => setShippingAddress(e.target.value)} className="h-9 rounded border px-2.5" />

                    <div className="space-y-1">
                      <span className="text-[11px] text-neutral-500">Simulated payment (Demo mode — no real charges)</span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['razorpay', 'stripe', 'paypal', 'cod'] as const).map((gw) => (
                          <button
                            key={gw}
                            type="button"
                            onClick={() => setGateway(gw)}
                            className={`h-8 rounded border text-[11px] uppercase ${gateway === gw ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-200'}`}
                          >
                            {gw}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button type="submit" style={{ background: project.theme.primary }} className="mt-auto h-10 rounded-md font-medium text-white">
                      Pay {project.payments.currency}{total} ({gateway.toUpperCase()})
                    </button>
                  </>
                )}
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
