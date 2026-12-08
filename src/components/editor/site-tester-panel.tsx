"use client";

import { useContext, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, ExternalLink, History, Play, Rocket, RotateCcw, ShieldAlert, Wrench } from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';
import { applyAuditFix, runSiteAudit } from '@/lib/site-auditor';
import { Button } from '@/components/ui/button';

export default function SiteTesterPanel() {
  const context = useContext(EditorContext);
  const [subTab, setSubTab] = useState<'audit' | 'versions' | 'publish'>('audit');
  const [snapLabel, setSnapLabel] = useState('');

  const projectForAudit = context?.project ?? null;
  const report = useMemo(() => (projectForAudit ? runSiteAudit(projectForAudit) : null), [projectForAudit]);

  if (!context || !report) return null;
  const { project, updateProject, versions, saveVersion, restoreVersion, publishSite, setActivePage, selectBlock } = context;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 gap-1 border-b border-rule px-3 py-2">
        <button
          type="button"
          onClick={() => setSubTab('audit')}
          className={`h-7 rounded px-2 text-[11px] font-medium ${subTab === 'audit' ? 'bg-soft text-brand' : 'text-subtle hover:bg-raised'}`}
        >
          Readiness ({report.score})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('versions')}
          className={`h-7 rounded px-2 text-[11px] font-medium ${subTab === 'versions' ? 'bg-soft text-brand' : 'text-subtle hover:bg-raised'}`}
        >
          Versions ({versions.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('publish')}
          className={`h-7 rounded px-2 text-[11px] font-medium ${subTab === 'publish' ? 'bg-soft text-brand' : 'text-subtle hover:bg-raised'}`}
        >
          Staging &amp; Live
        </button>
      </div>

      {subTab === 'audit' && (
        <div className="flex-1 space-y-3 overflow-auto p-3">
          <div className="rounded-xl border border-line bg-raised p-3">
            <div className="flex items-baseline justify-between">
              <span className="text-[12px] text-subtle">Site Readiness Score</span>
              <strong className="num text-[24px] font-semibold text-ink">{report.score}/100</strong>
            </div>
            <div className="mt-2 flex gap-3 text-[11px]">
              <span className="text-negative">{report.counts.error} Errors</span>
              <span className="text-amber-700">{report.counts.warning} Warnings</span>
              <span className="text-positive">{report.counts.pass} Passed</span>
            </div>
          </div>

          <div className="space-y-2">
            {report.issues.map((issue) => (
              <div key={issue.id} className="rounded-lg border border-line bg-surface p-2.5">
                <div className="flex items-start gap-2">
                  {issue.severity === 'error' ? (
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-negative" />
                  ) : issue.severity === 'warning' ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-positive" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-medium text-ink">{issue.title}</div>
                    <p className="mt-0.5 text-[11px] leading-[1.4] text-subtle">{issue.detail}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {issue.autoFixLabel && (
                        <button
                          type="button"
                          onClick={() => updateProject((curr) => applyAuditFix(curr, issue.id))}
                          className="inline-flex h-6 items-center gap-1 rounded border border-brand/40 bg-soft px-2 text-[11px] font-medium text-brand hover:bg-brand hover:text-white"
                        >
                          <Wrench className="h-3 w-3" /> {issue.autoFixLabel}
                        </button>
                      )}
                      {issue.pageId && (
                        <button
                          type="button"
                          onClick={() => {
                            setActivePage(issue.pageId!);
                            if (issue.blockId) selectBlock(issue.blockId);
                          }}
                          className="h-6 rounded border border-line px-2 text-[11px] text-subtle hover:text-ink"
                        >
                          Inspect
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'versions' && (
        <div className="flex-1 space-y-3 overflow-auto p-3">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await saveVersion(snapLabel.trim() || undefined);
              setSnapLabel('');
            }}
            className="flex gap-1.5"
          >
            <input
              value={snapLabel}
              onChange={(e) => setSnapLabel(e.target.value)}
              placeholder="Snapshot label..."
              className="h-8 min-w-0 flex-1 rounded-md border border-line bg-surface px-2 text-[12px] outline-none focus:border-brand"
            />
            <Button type="submit" size="sm" variant="outline" className="h-8 gap-1 text-[11px]">
              <History className="h-3.5 w-3.5" /> Save
            </Button>
          </form>

          <div className="space-y-2">
            {versions.length === 0 && (
              <p className="py-6 text-center text-[12px] text-subtle">No saved snapshots yet. Save one before major edits.</p>
            )}
            {versions.map((ver) => (
              <div key={ver.id} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-raised p-2.5">
                <div className="min-w-0">
                  <div className="truncate text-[12px] font-medium text-ink">{ver.label}</div>
                  <div className="text-[10px] text-subtle">{new Date(ver.createdAt).toLocaleString()}</div>
                </div>
                <button
                  type="button"
                  onClick={() => restoreVersion(ver.id)}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded border border-line bg-surface px-2 text-[11px] text-ink hover:bg-soft"
                >
                  <RotateCcw className="h-3 w-3" /> Rollback
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'publish' && (
        <div className="flex-1 space-y-3 overflow-auto p-3">
          <div className="space-y-2 rounded-xl border border-line bg-raised p-3">
            <div className="text-[12px] font-medium text-ink">1. Test Staging Sandbox</div>
            <p className="text-[11px] leading-[1.45] text-subtle">
              Test forms, shopping cart, bookings, CMS blog, workflows, and A/B variants in a live browser sandbox before publishing.
            </p>
            <Button size="sm" variant="outline" className="h-8 w-full gap-1.5 text-[12px]" asChild>
              <Link href={`/staging/${project.id}`} target="_blank">
                <Play className="h-3.5 w-3.5" /> Open Staging Sandbox <ExternalLink className="ml-auto h-3 w-3" />
              </Link>
            </Button>
          </div>

          <div className="space-y-2 rounded-xl border border-line bg-raised p-3">
            <div className="text-[12px] font-medium text-ink">2. Local Published Snapshot</div>
            <p className="text-[11px] leading-[1.45] text-subtle">
              Saves a snapshot to browser IndexedDB only (Backend required for public hosting, DNS, or SSL).
            </p>
            {project.publishedAt && (
              <p className="text-[11px] text-positive">
                Last snapshot: {new Date(project.publishedAt).toLocaleString()}
              </p>
            )}
            <Button size="sm" onClick={publishSite} className="h-8 w-full gap-1.5 bg-brand text-[12px] text-white">
              <Rocket className="h-3.5 w-3.5" /> Save Local Snapshot
            </Button>
            {project.publishedAt && (
              <Button size="sm" variant="outline" className="h-8 w-full gap-1.5 text-[12px]" asChild>
                <Link href={`/site/${project.id}`} target="_blank">
                  Open Local Snapshot <ExternalLink className="ml-auto h-3 w-3" />
                </Link>
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
