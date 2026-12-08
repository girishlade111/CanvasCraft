"use client";

import { useEffect, useState } from 'react';
import { Activity, Code2, Download, Mail, Play, Plus, Puzzle, SearchCheck, Trash2, Users, Workflow } from 'lucide-react';
import type { AnalyticsEvent, NewsletterSubscriber, PluginDefinition, SiteProject, TeamRole, WorkflowLog, WorkflowRule } from '@/lib/editor-types';
import { uid } from '@/lib/editor-data';
import { storage } from '@/lib/storage/idb';
import { useToast } from '@/hooks/use-toast';
import { runWorkflowsForTrigger } from '@/lib/workflow-engine';
import { builtInPlugins, pluginSdkDocs } from '@/lib/plugin-sdk';
import { Button } from '@/components/ui/button';

export default function GrowthDevView({
  site,
  onUpdateSite,
}: {
  site: SiteProject;
  onUpdateSite: (next: SiteProject) => Promise<void>;
}) {
  const { toast } = useToast();
  const [analytics, setAnalytics] = useState<AnalyticsEvent[]>([]);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [logs, setLogs] = useState<WorkflowLog[]>([]);
  const [customPlugins, setCustomPlugins] = useState<PluginDefinition[]>([]);
  const [wfForm, setWfForm] = useState({ name: '', trigger: 'form_submit' as WorkflowRule['trigger'], actionType: 'whatsapp_alert' as WorkflowRule['actionType'], target: '' });
  const [redir, setRedir] = useState({ from: '/old-page', to: '/about.html' });
  const [campaignSubject, setCampaignSubject] = useState('');
  const [campaignStatus, setCampaignStatus] = useState('');
  const [pluginJson, setPluginJson] = useState('');
  const [teamInput, setTeamInput] = useState({ name: '', email: '', role: 'editor' as TeamRole });
  const [headlessPreview, setHeadlessPreview] = useState<'cms' | 'products' | 'pages'>('cms');

  useEffect(() => {
    storage.listAnalytics(site.id).then(setAnalytics);
    storage.listSubscribers(site.id).then(setSubscribers);
    storage.listWorkflowLogs(site.id).then((list) => {
      list.sort((a, b) => b.createdAt - a.createdAt);
      setLogs(list);
    });
    storage.listPlugins().then(setCustomPlugins);
  }, [site.id]);

  const pageviews = analytics.filter((e) => e.type === 'pageview').length;
  const clicks = analytics.filter((e) => e.type === 'click').length;
  const conversions = analytics.filter((e) => e.type === 'conversion').length;
  const abAViews = analytics.filter((e) => e.type === 'ab_view' && e.variant === 'A').length;
  const abBViews = analytics.filter((e) => e.type === 'ab_view' && e.variant === 'B').length;
  const abAConv = analytics.filter((e) => e.type === 'ab_convert' && e.variant === 'A').length;
  const abBConv = analytics.filter((e) => e.type === 'ab_convert' && e.variant === 'B').length;

  const allPlugins = [...builtInPlugins, ...customPlugins];

  const exportSubscribersCsv = () => {
    const csv = ['Email,Name,Source,Date', ...subscribers.map((s) => `${s.email},"${s.name || ''}",${s.source},${new Date(s.createdAt).toISOString()}`)].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${site.subdomain}-subscribers.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const addWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wfForm.name.trim()) return;
    const rule: WorkflowRule = {
      id: uid('wf'),
      name: wfForm.name.trim(),
      enabled: true,
      trigger: wfForm.trigger,
      actionType: wfForm.actionType,
      actionTarget: wfForm.target || 'default',
    };
    await onUpdateSite({ ...site, workflows: [...site.workflows, rule] });
    setWfForm({ name: '', trigger: 'form_submit', actionType: 'whatsapp_alert', target: '' });
  };

  const testWorkflows = async () => {
    const newLogs = await runWorkflowsForTrigger(site, 'form_submit', {
      name: 'Test Lead',
      email: 'test@example.com',
      total: '$120',
    });
    setLogs((prev) => [...newLogs, ...prev]);
  };

  const togglePlugin = async (pluginId: string) => {
    const enabled = site.enabledPluginIds.includes(pluginId);
    const nextIds = enabled ? site.enabledPluginIds.filter((id) => id !== pluginId) : [...site.enabledPluginIds, pluginId];
    await onUpdateSite({ ...site, enabledPluginIds: nextIds });
  };

  const installCustomPlugin = async () => {
    try {
      const parsed = JSON.parse(pluginJson) as PluginDefinition;
      if (!parsed.id || !parsed.name || !parsed.htmlTemplate) throw new Error('Invalid plugin');
      const res = await storage.savePlugin({ ...parsed, enabled: true });
      if (!res.ok) {
        toast({ variant: 'destructive', title: 'Plugin save failed', description: res.error || 'Could not persist plugin.' });
        return;
      }
      setCustomPlugins((prev) => [...prev.filter((p) => p.id !== parsed.id), parsed]);
      if (!site.enabledPluginIds.includes(parsed.id)) {
        await onUpdateSite({ ...site, enabledPluginIds: [...site.enabledPluginIds, parsed.id] });
      }
      setPluginJson('');
    } catch {
      toast({ variant: 'destructive', title: 'Invalid Plugin JSON', description: 'Provide valid Plugin JSON matching the SDK template.' });
    }
  };

  const headlessData =
    headlessPreview === 'cms'
      ? site.cmsItems
      : headlessPreview === 'products'
      ? site.products
      : site.pages.map((p) => ({ id: p.id, name: p.name, slug: p.slug, title: p.title }));

  return (
    <div className="space-y-6">
      <section className="grid gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center gap-1.5 text-[12px] text-subtle"><Activity className="h-3.5 w-3.5 text-brand" /> Local Pageviews</div>
          <div className="mt-1 num text-[26px] font-semibold text-ink">{pageviews}</div>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="text-[12px] text-subtle">CTA Clicks</div>
          <div className="mt-1 num text-[26px] font-semibold text-ink">{clicks}</div>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="text-[12px] text-subtle">Conversions</div>
          <div className="mt-1 num text-[26px] font-semibold text-ink">{conversions}</div>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="text-[12px] text-subtle">A/B Test (A vs B)</div>
          <div className="mt-1 num text-[13px] font-medium text-ink">
            A: {abAViews}v / {abAConv}c | B: {abBViews}v / {abBConv}c
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-[14px] font-medium text-ink">
              <Workflow className="h-4 w-4 text-brand" /> Local Workflow Rules ({site.workflows.length})
            </h3>
            <Button size="sm" variant="outline" onClick={testWorkflows} className="h-7 gap-1 text-[11px]">
              <Play className="h-3 w-3" /> Test Run
            </Button>
          </div>
          <form onSubmit={addWorkflow} className="grid gap-2 sm:grid-cols-2">
            <input required placeholder="Rule name" value={wfForm.name} onChange={(e) => setWfForm({ ...wfForm, name: e.target.value })} className="h-8 rounded border border-line px-2 text-[12px]" />
            <input placeholder="Target (Phone / URL / Sheet)" value={wfForm.target} onChange={(e) => setWfForm({ ...wfForm, target: e.target.value })} className="h-8 rounded border border-line px-2 text-[12px]" />
            <div className="flex flex-wrap gap-1 sm:col-span-2">
              {(['form_submit', 'order_paid', 'booking_created', 'member_signup'] as const).map((tr) => (
                <button key={tr} type="button" onClick={() => setWfForm({ ...wfForm, trigger: tr })} className={`rounded border px-2 py-0.5 text-[10px] ${wfForm.trigger === tr ? 'border-brand bg-soft text-brand' : 'border-line text-subtle'}`}>{tr}</button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1 sm:col-span-2">
              {(['whatsapp_alert', 'google_sheet', 'webhook', 'email_alert', 'add_subscriber'] as const).map((ac) => (
                <button key={ac} type="button" onClick={() => setWfForm({ ...wfForm, actionType: ac })} className={`rounded border px-2 py-0.5 text-[10px] ${wfForm.actionType === ac ? 'border-brand bg-soft text-brand' : 'border-line text-subtle'}`}>{ac}</button>
              ))}
            </div>
            <Button type="submit" size="sm" className="h-8 bg-brand text-[12px] text-white sm:col-span-2">Add Workflow Rule</Button>
          </form>
          <div className="space-y-1.5">
            {site.workflows.map((wf) => (
              <div key={wf.id} className="flex items-center justify-between rounded border border-line bg-raised px-2.5 py-1.5 text-[11px]">
                <span><strong>{wf.name}</strong> ({wf.trigger} -&gt; {wf.actionType})</span>
                <button type="button" onClick={() => onUpdateSite({ ...site, workflows: site.workflows.filter((w) => w.id !== wf.id) })} className="text-subtle hover:text-negative">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          {logs.length > 0 && (
            <div className="max-h-32 space-y-1 overflow-auto rounded border border-rule bg-raised p-2 text-[11px]">
              {logs.slice(0, 6).map((l) => (
                <div key={l.id} className="text-subtle"><strong className="text-ink">{l.ruleName}:</strong> {l.detail}</div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-[14px] font-medium text-ink">
              <Mail className="h-4 w-4 text-brand" /> Email Campaigns ({subscribers.length} local) <span className="rounded bg-soft px-1.5 py-0.5 text-[10px] font-normal text-subtle">Demo mode</span>
            </h3>
            <Button size="sm" variant="outline" onClick={exportSubscribersCsv} disabled={!subscribers.length} className="h-7 gap-1 text-[11px]">
              <Download className="h-3 w-3" /> CSV
            </Button>
          </div>
          <div className="flex gap-2">
            <input value={campaignSubject} onChange={(e) => setCampaignSubject(e.target.value)} placeholder="Campaign subject line..." className="h-8 flex-1 rounded border border-line px-2.5 text-[12px]" />
            <Button size="sm" onClick={() => setCampaignStatus(`Demo mode: simulated email blast "${campaignSubject || 'Newsletter'}" for ${subscribers.length} subscriber(s). Backend required for actual email delivery.`)} className="h-8 bg-brand text-[12px] text-white">Simulate Blast</Button>
          </div>
          {campaignStatus && <p className="text-[11px] text-positive">{campaignStatus}</p>}
          <div className="max-h-36 space-y-1 overflow-auto">
            {subscribers.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded border border-line bg-raised px-2.5 py-1.5 text-[11px]">
                <span>{s.email} ({s.source})</span>
                <button type="button" onClick={async () => {
                  const res = await storage.deleteSubscriber(s.id);
                  if (!res.ok) {
                    toast({ variant: 'destructive', title: 'Delete failed', description: res.error || 'Could not remove subscriber.' });
                    return;
                  }
                  setSubscribers((p) => p.filter((x) => x.id !== s.id));
                }} className="text-subtle hover:text-negative">
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
          <h3 className="flex items-center gap-2 text-[14px] font-medium text-ink">
            <SearchCheck className="h-4 w-4 text-brand" /> SEO Suite: Redirects, Robots &amp; Sitemap
          </h3>
          <div className="flex gap-2">
            <input value={redir.from} onChange={(e) => setRedir({ ...redir, from: e.target.value })} placeholder="/old" className="h-8 flex-1 rounded border border-line px-2 text-[12px]" />
            <input value={redir.to} onChange={(e) => setRedir({ ...redir, to: e.target.value })} placeholder="/new.html" className="h-8 flex-1 rounded border border-line px-2 text-[12px]" />
            <Button size="sm" variant="outline" onClick={() => onUpdateSite({ ...site, seo: { ...site.seo, redirects: [...site.seo.redirects, { id: uid('rd'), from: redir.from, to: redir.to, code: 301 }] } })} className="h-8 text-[12px]">+ 301</Button>
          </div>
          <div className="space-y-1">
            {site.seo.redirects.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded border border-line bg-raised px-2.5 py-1 text-[11px]">
                <span className="ui-mono">{r.code}: {r.from} -&gt; {r.to}</span>
                <button type="button" onClick={() => onUpdateSite({ ...site, seo: { ...site.seo, redirects: site.seo.redirects.filter((x) => x.id !== r.id) } })} className="text-negative">Remove</button>
              </div>
            ))}
          </div>
          <textarea rows={3} value={site.seo.robotsTxt} onChange={(e) => onUpdateSite({ ...site, seo: { ...site.seo, robotsTxt: e.target.value } })} className="w-full rounded border border-line p-2 font-mono text-[11px]" />
        </section>

        <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
          <h3 className="flex items-center gap-2 text-[14px] font-medium text-ink">
            <Users className="h-4 w-4 text-brand" /> Team Access &amp; Roles ({site.team.length})
          </h3>
          <div className="flex gap-2">
            <input placeholder="Name" value={teamInput.name} onChange={(e) => setTeamInput({ ...teamInput, name: e.target.value })} className="h-8 flex-1 rounded border border-line px-2 text-[12px]" />
            <input placeholder="Email" value={teamInput.email} onChange={(e) => setTeamInput({ ...teamInput, email: e.target.value })} className="h-8 flex-1 rounded border border-line px-2 text-[12px]" />
            <Button size="sm" variant="outline" onClick={() => { if (!teamInput.email) return; onUpdateSite({ ...site, team: [...site.team, { id: uid('tm'), ...teamInput }] }); setTeamInput({ name: '', email: '', role: 'editor' }); }} className="h-8 text-[12px]"><Plus className="h-3.5 w-3.5" /></Button>
          </div>
          <div className="space-y-1.5">
            {site.team.map((tm) => (
              <div key={tm.id} className="flex items-center justify-between rounded border border-line bg-raised px-2.5 py-1.5 text-[11px]">
                <span><strong>{tm.name}</strong> ({tm.email})</span>
                <div className="flex gap-1">
                  {(['admin', 'editor', 'designer', 'client'] as const).map((r) => (
                    <button key={r} type="button" onClick={() => onUpdateSite({ ...site, team: site.team.map((x) => (x.id === tm.id ? { ...x, role: r } : x)) })} className={`rounded border px-1.5 py-0.5 text-[10px] uppercase ${tm.role === r ? 'border-brand bg-soft text-brand' : 'border-line bg-surface text-subtle'}`}>{r}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
          <h3 className="flex items-center gap-2 text-[14px] font-medium text-ink">
            <Puzzle className="h-4 w-4 text-brand" /> Plugin Marketplace &amp; SDK
          </h3>
          <div className="space-y-2">
            {allPlugins.map((plg) => {
              const active = site.enabledPluginIds.includes(plg.id);
              return (
                <div key={plg.id} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-raised p-2.5 text-[12px]">
                  <div>
                    <div className="font-medium text-ink">{plg.name} <span className="text-[10px] text-subtle">v{plg.version}</span></div>
                    <div className="text-[11px] text-subtle">{plg.description}</div>
                  </div>
                  <button type="button" onClick={() => togglePlugin(plg.id)} className={`h-7 shrink-0 rounded border px-2.5 text-[11px] ${active ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-ink'}`}>
                    {active ? 'Enabled' : 'Install'}
                  </button>
                </div>
              );
            })}
          </div>
          <textarea rows={4} value={pluginJson} onChange={(e) => setPluginJson(e.target.value)} placeholder={pluginSdkDocs} className="w-full rounded border border-line p-2 font-mono text-[11px]" />
          <Button size="sm" variant="outline" onClick={installCustomPlugin} className="h-8 w-full text-[12px]">Install Custom SDK Plugin JSON</Button>
        </section>

        <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
          <h3 className="flex items-center gap-2 text-[14px] font-medium text-ink">
            <Code2 className="h-4 w-4 text-brand" /> Local CMS Preview &amp; Headless Endpoint
            <span className="rounded bg-soft px-1.5 py-0.5 text-[10px] font-normal text-subtle">Backend required</span>
          </h3>
          <p className="text-[12px] text-subtle">
            Endpoint: <code className="ui-mono rounded bg-raised px-1.5 py-0.5 text-ink">/api/headless/{site.id}?resource={headlessPreview}</code> (returns schema stub; data below is read from browser IndexedDB)
          </p>
          <div className="flex gap-1.5">
            {(['cms', 'products', 'pages'] as const).map((res) => (
              <button key={res} type="button" onClick={() => setHeadlessPreview(res)} className={`h-7 rounded border px-2.5 text-[11px] uppercase ${headlessPreview === res ? 'border-brand bg-soft font-medium text-brand' : 'border-line text-subtle'}`}>
                {res}
              </button>
            ))}
          </div>
          <pre className="max-h-64 overflow-auto rounded-lg border border-line bg-raised p-3 font-mono text-[11px] text-ink">
            {JSON.stringify({ siteId: site.id, resource: headlessPreview, data: headlessData }, null, 2)}
          </pre>
        </section>
      </div>
    </div>
  );
}
