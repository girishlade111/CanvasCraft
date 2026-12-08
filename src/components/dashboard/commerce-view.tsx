"use client";

import { useEffect, useState } from 'react';
import { CreditCard, Package, Plus, Trash2 } from 'lucide-react';
import type { OrderItem, ProductItem, SiteProject } from '@/lib/editor-types';
import { slugify, uid } from '@/lib/editor-data';
import { storage } from '@/lib/storage/idb';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';

export default function CommerceView({
  site,
  onUpdateSite,
}: {
  site: SiteProject;
  onUpdateSite: (next: SiteProject) => Promise<void>;
}) {
  const { toast } = useToast();
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [newProd, setNewProd] = useState({ title: '', price: '49', category: 'General', isDigital: false, digitalFileName: 'guide.txt' });
  const [newCoupon, setNewCoupon] = useState({ code: '', percent: '15' });

  useEffect(() => {
    storage.listOrders(site.id).then((list) => {
      list.sort((a, b) => b.createdAt - a.createdAt);
      setOrders(list);
    });
  }, [site.id]);

  const addProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProd.title.trim()) return;
    const item: ProductItem = {
      id: uid('prod'),
      title: newProd.title.trim(),
      slug: slugify(newProd.title),
      description: 'Added from CanvasCraft Store Manager.',
      price: Number(newProd.price) || 29,
      currency: site.payments.currency || '$',
      sku: `SKU-${Date.now().toString(36).toUpperCase()}`,
      stock: newProd.isDigital ? 999 : 25,
      category: newProd.category || 'General',
      image: `https://picsum.photos/seed/${slugify(newProd.title)}/800/600`,
      variants: [{ id: uid('var'), name: 'Standard', stock: 25, priceDelta: 0 }],
      isDigital: newProd.isDigital,
      digitalFileName: newProd.isDigital ? newProd.digitalFileName : undefined,
      digitalFileContent: newProd.isDigital ? `Thank you for purchasing ${newProd.title}.\nLicense: PERSONAL` : undefined,
      active: true,
    };
    await onUpdateSite({ ...site, products: [item, ...site.products] });
    setNewProd({ title: '', price: '49', category: 'General', isDigital: false, digitalFileName: 'guide.txt' });
  };

  const deleteProduct = async (id: string) => {
    await onUpdateSite({ ...site, products: site.products.filter((p) => p.id !== id) });
  };

  const addCoupon = async () => {
    if (!newCoupon.code.trim()) return;
    const next = [...site.coupons, { code: newCoupon.code.trim().toUpperCase(), percentOff: Number(newCoupon.percent) || 10, active: true }];
    await onUpdateSite({ ...site, coupons: next });
    setNewCoupon({ code: '', percent: '15' });
  };

  const updateOrderStatus = async (order: OrderItem, status: OrderItem['status']) => {
    const next = { ...order, status };
    const res = await storage.saveOrder(next);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Order update failed', description: res.error || 'Could not update order.' });
      return;
    }
    setOrders((prev) => prev.map((o) => (o.id === order.id ? next : o)));
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={addProduct} className="space-y-3 rounded-xl border border-line bg-surface p-4">
          <h3 className="flex items-center gap-1.5 text-[14px] font-medium text-ink">
            <Package className="h-4 w-4 text-brand" /> Add Store Product
          </h3>
          <div className="grid gap-2 sm:grid-cols-3">
            <input required placeholder="Product title" value={newProd.title} onChange={(e) => setNewProd({ ...newProd, title: e.target.value })} className="h-8 rounded border border-line px-2.5 text-[12px] sm:col-span-2" />
            <input required type="number" placeholder="Price" value={newProd.price} onChange={(e) => setNewProd({ ...newProd, price: e.target.value })} className="h-8 rounded border border-line px-2.5 text-[12px]" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input placeholder="Category" value={newProd.category} onChange={(e) => setNewProd({ ...newProd, category: e.target.value })} className="h-8 w-36 rounded border border-line px-2.5 text-[12px]" />
            <label className="flex items-center gap-1.5 text-[12px]">
              <input type="checkbox" checked={newProd.isDigital} onChange={(e) => setNewProd({ ...newProd, isDigital: e.target.checked })} className="h-4 w-4 accent-brand" />
              Digital Download
            </label>
            {newProd.isDigital && (
              <input placeholder="File name" value={newProd.digitalFileName} onChange={(e) => setNewProd({ ...newProd, digitalFileName: e.target.value })} className="h-8 w-36 rounded border border-line px-2 text-[12px]" />
            )}
            <Button type="submit" size="sm" className="ml-auto h-8 gap-1 bg-brand text-[12px] text-white">
              <Plus className="h-3.5 w-3.5" /> Add Product
            </Button>
          </div>
        </form>

        <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
          <h3 className="flex items-center gap-1.5 text-[14px] font-medium text-ink">
            <CreditCard className="h-4 w-4 text-brand" /> Payment Gateways (Demo Mode / Simulated)
          </h3>
          <div className="grid gap-2 text-[12px]">
            <label className="flex items-center justify-between rounded border border-line bg-raised px-3 py-2">
              <span>Razorpay ({site.payments.razorpay.mode} mode)</span>
              <input
                type="checkbox"
                checked={site.payments.razorpay.enabled}
                onChange={(e) => onUpdateSite({ ...site, payments: { ...site.payments, razorpay: { ...site.payments.razorpay, enabled: e.target.checked } } })}
                className="h-4 w-4 accent-brand"
              />
            </label>
            <label className="flex items-center justify-between rounded border border-line bg-raised px-3 py-2">
              <span>Stripe ({site.payments.stripe.mode} mode)</span>
              <input
                type="checkbox"
                checked={site.payments.stripe.enabled}
                onChange={(e) => onUpdateSite({ ...site, payments: { ...site.payments, stripe: { ...site.payments.stripe, enabled: e.target.checked } } })}
                className="h-4 w-4 accent-brand"
              />
            </label>
            <label className="flex items-center justify-between rounded border border-line bg-raised px-3 py-2">
              <span>PayPal ({site.payments.paypal.mode} mode)</span>
              <input
                type="checkbox"
                checked={site.payments.paypal.enabled}
                onChange={(e) => onUpdateSite({ ...site, payments: { ...site.payments, paypal: { ...site.payments.paypal, enabled: e.target.checked } } })}
                className="h-4 w-4 accent-brand"
              />
            </label>
          </div>
          <div className="flex gap-2">
            <input placeholder="Coupon (e.g. WELCOME20)" value={newCoupon.code} onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value })} className="h-8 flex-1 rounded border border-line px-2.5 text-[12px]" />
            <input type="number" placeholder="%" value={newCoupon.percent} onChange={(e) => setNewCoupon({ ...newCoupon, percent: e.target.value })} className="h-8 w-16 rounded border border-line px-2 text-[12px]" />
            <Button size="sm" variant="outline" onClick={addCoupon} className="h-8 text-[12px]">Add Coupon</Button>
          </div>
          <p className="text-[11px] text-subtle">
            Active coupons: {site.coupons.map((c) => `${c.code} (${c.percentOff}%)`).join(', ') || 'None'}. Simulated payment only; backend required for real charges.
          </p>
        </div>
      </div>

      <section className="space-y-2">
        <h3 className="text-[14px] font-medium text-ink">Product Catalog ({site.products.length})</h3>
        <div className="grid gap-3 md:grid-cols-3">
          {site.products.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3">
              <div className="flex min-w-0 items-center gap-3">
                <img src={p.image} alt={p.title} className="h-12 w-12 shrink-0 rounded object-cover" />
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium text-ink">{p.title}</div>
                  <div className="text-[11px] text-subtle">{p.currency}{p.price} | {p.isDigital ? 'Digital File' : `Stock: ${p.stock}`}</div>
                </div>
              </div>
              <button type="button" onClick={() => deleteProduct(p.id)} className="p-1.5 text-subtle hover:text-negative">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        <h3 className="text-[14px] font-medium text-ink">Order Management &amp; Digital Fulfillment ({orders.length})</h3>
        {orders.length === 0 ? (
          <p className="mt-2 text-[12px] text-subtle">No orders yet. Test checkout in Staging or Live Site to generate orders.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {orders.map((ord) => (
              <div key={ord.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-raised p-3 text-[12px]">
                <div>
                  <div className="font-medium text-ink">
                    {ord.customerName} ({ord.customerEmail}) | Total: {site.payments.currency}{ord.total} via {ord.gateway.toUpperCase()}
                  </div>
                  <div className="text-[11px] text-subtle">
                    Items: {ord.items.map((i) => `${i.title} x${i.qty}`).join(', ')} | Ref: {ord.paymentId}
                  </div>
                </div>
                <div className="flex gap-1">
                  {(['pending', 'paid', 'shipped', 'delivered', 'refunded'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateOrderStatus(ord, st)}
                      className={`rounded border px-2 py-0.5 text-[11px] ${ord.status === st ? 'border-brand bg-soft font-medium text-brand' : 'border-line bg-surface text-subtle'}`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
