"use client";

import { useEffect, useState } from 'react';
import { Calendar, Download, Inbox, Plus, Trash2, Users } from 'lucide-react';
import type { BookingRecord, FormSubmission, SiteMember, SiteProject } from '@/lib/editor-types';
import { uid } from '@/lib/editor-data';
import { storage } from '@/lib/storage/idb';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';

export default function InboxBookingView({
  site,
  onUpdateSite,
}: {
  site: SiteProject;
  onUpdateSite: (next: SiteProject) => Promise<void>;
}) {
  const { toast } = useToast();
  const [submissions, setSubmissions] = useState<FormSubmission[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [members, setMembers] = useState<SiteMember[]>([]);
  const [srvForm, setSrvForm] = useState({ name: '', duration: '60', price: '50' });

  useEffect(() => {
    storage.listSubmissions(site.id).then((list) => {
      list.sort((a, b) => b.createdAt - a.createdAt);
      setSubmissions(list);
    });
    storage.listBookings(site.id).then((list) => {
      list.sort((a, b) => b.createdAt - a.createdAt);
      setBookings(list);
    });
    storage.listMembers(site.id).then((list) => {
      list.sort((a, b) => b.createdAt - a.createdAt);
      setMembers(list);
    });
  }, [site.id]);

  const exportCsv = () => {
    if (!submissions.length) return;
    const keys = Array.from(new Set(submissions.flatMap((s) => Object.keys(s.data || {}))));
    const header = ['SubmittedAt', 'FormTitle', ...keys].join(',');
    const rows = submissions.map((s) =>
      [
        new Date(s.createdAt).toISOString(),
        `"${s.formTitle.replace(/"/g, '""')}"`,
        ...keys.map((k) => `"${String(s.data?.[k] ?? '').replace(/"/g, '""')}"`),
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${site.subdomain}-form-submissions.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const addService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!srvForm.name.trim()) return;
    const next = [
      ...site.bookingServices,
      {
        id: uid('srv'),
        name: srvForm.name.trim(),
        durationMin: Number(srvForm.duration) || 45,
        price: Number(srvForm.price) || 0,
        description: 'Added from Booking Manager.',
      },
    ];
    await onUpdateSite({ ...site, bookingServices: next });
    setSrvForm({ name: '', duration: '60', price: '50' });
  };

  const updateBookingStatus = async (bk: BookingRecord, status: BookingRecord['status']) => {
    const next = { ...bk, status };
    const res = await storage.saveBooking(next);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Booking update failed', description: res.error || 'Could not update booking.' });
      return;
    }
    setBookings((prev) => prev.map((b) => (b.id === bk.id ? next : b)));
  };

  const updateMemberTier = async (mem: SiteMember, tier: SiteMember['tier']) => {
    const next = { ...mem, tier };
    const res = await storage.saveMember(next);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Member update failed', description: res.error || 'Could not update member.' });
      return;
    }
    setMembers((prev) => prev.map((m) => (m.id === mem.id ? next : m)));
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-[14px] font-medium text-ink">
            <Inbox className="h-4 w-4 text-brand" /> Form Submissions Inbox ({submissions.length})
          </h3>
          <Button size="sm" variant="outline" onClick={exportCsv} disabled={!submissions.length} className="h-8 gap-1.5 text-[12px]">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
        </div>
        {submissions.length === 0 ? (
          <p className="mt-2 text-[12px] text-subtle">No form submissions yet. Submit any Form block in Staging or Live Site.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {submissions.map((sub) => (
              <div key={sub.id} className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-line bg-raised p-3 text-[12px]">
                <div className="space-y-1">
                  <div className="font-medium text-ink">
                    {sub.formTitle} <span className="font-normal text-subtle">| {new Date(sub.createdAt).toLocaleString()}</span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-subtle">
                    {Object.entries(sub.data || {}).map(([k, v]) => (
                      <span key={k}><strong className="text-ink">{k}:</strong> {String(v)}</span>
                    ))}
                  </div>
                  {sub.alertEmail && (
                    <div className="text-[11px] text-brand">Simulated alert target: {sub.alertEmail} (Backend required for real email delivery)</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await storage.deleteSubmission(sub.id);
                    if (!res.ok) {
                      toast({ variant: 'destructive', title: 'Delete failed', description: res.error || 'Could not delete submission.' });
                      return;
                    }
                    setSubmissions((prev) => prev.filter((x) => x.id !== sub.id));
                  }}
                  className="p-1 text-subtle hover:text-negative"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
          <h3 className="flex items-center gap-2 text-[14px] font-medium text-ink">
            <Calendar className="h-4 w-4 text-brand" /> Booking Services ({site.bookingServices.length})
          </h3>
          <form onSubmit={addService} className="grid gap-2 sm:grid-cols-4">
            <input required placeholder="Service name" value={srvForm.name} onChange={(e) => setSrvForm({ ...srvForm, name: e.target.value })} className="h-8 rounded border border-line px-2 text-[12px] sm:col-span-2" />
            <input type="number" placeholder="Min" value={srvForm.duration} onChange={(e) => setSrvForm({ ...srvForm, duration: e.target.value })} className="h-8 rounded border border-line px-2 text-[12px]" />
            <Button type="submit" size="sm" className="h-8 gap-1 bg-brand text-[12px] text-white">
              <Plus className="h-3.5 w-3.5" /> Add
            </Button>
          </form>
          <div className="space-y-1.5">
            {site.bookingServices.map((sv) => (
              <div key={sv.id} className="flex items-center justify-between rounded border border-line bg-raised px-3 py-2 text-[12px]">
                <span>{sv.name} ({sv.durationMin}m | ${sv.price})</span>
                <button
                  type="button"
                  onClick={() => onUpdateSite({ ...site, bookingServices: site.bookingServices.filter((x) => x.id !== sv.id) })}
                  className="text-subtle hover:text-negative"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
          <h3 className="text-[14px] font-medium text-ink">Appointments Calendar ({bookings.length})</h3>
          {bookings.length === 0 ? (
            <p className="text-[12px] text-subtle">No appointments booked yet.</p>
          ) : (
            <div className="space-y-2">
              {bookings.map((bk) => (
                <div key={bk.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-line bg-raised p-2.5 text-[12px]">
                  <div>
                    <div className="font-medium text-ink">{bk.serviceName}</div>
                    <div className="text-[11px] text-subtle">{bk.date} at {bk.timeSlot} | {bk.customerName} ({bk.customerEmail})</div>
                  </div>
                  <div className="flex gap-1">
                    {(['confirmed', 'pending', 'cancelled'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => updateBookingStatus(bk, st)}
                        className={`rounded border px-2 py-0.5 text-[10px] ${bk.status === st ? 'border-brand bg-soft font-medium text-brand' : 'border-line bg-surface text-subtle'}`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        <h3 className="flex items-center gap-2 text-[14px] font-medium text-ink">
          <Users className="h-4 w-4 text-brand" /> Site Members ({members.length}) <span className="rounded bg-soft px-1.5 py-0.5 text-[10px] font-normal text-subtle">Demo mode (local IndexedDB)</span>
        </h3>
        {members.length === 0 ? (
          <p className="mt-2 text-[12px] text-subtle">No registered members yet. Test signup via Member Portal block in Staging or Live Site.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {members.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-line bg-raised p-2.5 text-[12px]">
                <div>
                  <span className="font-medium text-ink">{m.name}</span> <span className="text-subtle">({m.email})</span>
                </div>
                <div className="flex gap-1">
                  {(['free', 'pro', 'vip'] as const).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => updateMemberTier(m, tier)}
                      className={`rounded border px-2 py-0.5 text-[10px] uppercase ${m.tier === tier ? 'border-brand bg-soft font-medium text-brand' : 'border-line bg-surface text-subtle'}`}
                    >
                      {tier}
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
