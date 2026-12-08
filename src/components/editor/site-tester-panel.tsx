"use client";

import { useContext, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  History,
  Info,
  Play,
  RefreshCw,
  Rocket,
  RotateCcw,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';
import { applyAuditFix, runSiteAudit } from '@/lib/site-auditor';
import { Button } from '@/components/ui/button';
import {
  useCanvasViewport,
  useEditorActions,
  useProjectBreakpoints,
  useResponsiveDiagnostics,
} from '@/editor/selectors/use-editor-selectors';
import { getBreakpointLabel } from '@/editor/responsive/breakpoints/breakpoint-engine';

export default function SiteTesterPanel() {
  const context = useContext(EditorContext);
  const [subTab, setSubTab] = useState<'audit' | 'responsive' | 'versions' | 'publish'>('audit');
  const [snapLabel, setSnapLabel] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'error' | 'warning' | 'info'>('all');
  const diagnostics = useResponsiveDiagnostics();
  const actions = useEditorActions();
  const breakpoints = useProjectBreakpoints();
  const viewport = useCanvasViewport();

  const projectForAudit = context?.project ?? null;
  const report = useMemo(() => (projectForAudit ? runSiteAudit(projectForAudit) : null), [projectForAudit]);

  if (!context || !report) return null;
  const { project, updateProject, versions, saveVersion, restoreVersion, publishSite, setActivePage, selectBlock } = context;

  const filteredIssues = (diagnostics?.diagnostics || []).filter(
    (issue) => severityFilter === 'all' || issue.severity === severityFilter
  );

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 flex-wrap gap-1 border-b border-rule px-3 py-2">
        <button
          type="button"
          onClick={() => setSubTab('audit')}
          className={`h-7 rounded px-2 text-[11px] font-medium ${subTab === 'audit' ? 'bg-soft text-brand' : 'text-subtle hover:bg-raised'}`}
        >
          Audit ({report.score})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('responsive')}
          className={`h-7 rounded px-2 text-[11px] font-medium ${subTab === 'responsive' ? 'bg-soft text-brand' : 'text-subtle hover:bg-raised'}`}
        >
          Responsive ({diagnostics ? diagnostics.counts.error + diagnostics.counts.warning : 0})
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

      {subTab === 'responsive' && (
        <div className="flex-1 space-y-3 overflow-auto p-3">
          <div className="space-y-2 rounded-xl border border-line bg-raised p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[12px] font-medium text-ink">Responsive DOM Diagnostics</div>
                <div className="text-[10px] text-subtle">
                  Current: {viewport.viewportWidth}x{viewport.viewportHeight}px (
                  {getBreakpointLabel(breakpoints, viewport.activeBreakpointId)})
                </div>
              </div>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('canvascraft:request-diagnostics'))}
                className="inline-flex h-7 items-center gap-1 rounded border border-brand bg-brand px-2 text-[11px] font-medium text-white hover:opacity-90"
              >
                <RefreshCw className="h-3 w-3" />
                Scan Viewport
              </button>
            </div>

            {diagnostics ? (
              <div className="space-y-1.5 border-t border-rule pt-2 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-subtle">
                    Scanned at {diagnostics.viewportWidth}x{diagnostics.viewportHeight}px
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      diagnostics.hasGlobalOverflow
                        ? 'bg-red-100 text-red-800'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {diagnostics.hasGlobalOverflow
                      ? `Overflow +${Math.max(0, diagnostics.documentScrollWidth - diagnostics.documentClientWidth)}px`
                      : 'No Overflow'}
                  </span>
                </div>
                <div className="flex gap-3 text-[11px]">
                  <span className="text-negative">{diagnostics.counts.error} Errors</span>
                  <span className="text-amber-700">{diagnostics.counts.warning} Warnings</span>
                  <span className="text-sky-700">{diagnostics.counts.info} Info</span>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-subtle">
                Run &quot;Scan Viewport&quot; to inspect the live canvas iframe for overflow, clipped containers, small tap targets, and layout issues.
              </p>
            )}
          </div>

          <div className="flex gap-1">
            {(['all', 'error', 'warning', 'info'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`rounded border px-2 py-0.5 text-[10px] capitalize ${
                  severityFilter === sev
                    ? 'border-brand bg-soft font-medium text-brand'
                    : 'border-line text-subtle hover:text-ink'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>

          {diagnostics && filteredIssues.length === 0 && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-[11px] text-emerald-900">
              No {severityFilter === 'all' ? '' : severityFilter + ' '}responsive issues found at {diagnostics.viewportWidth}px.
            </div>
          )}

          <div className="space-y-2">
            {filteredIssues.map((issue) => (
              <div key={issue.id} className="rounded-lg border border-line bg-surface p-2.5">
                <div className="flex items-start gap-2">
                  {issue.severity === 'error' ? (
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-negative" />
                  ) : issue.severity === 'warning' ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  ) : (
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[12px] font-medium text-ink">{issue.title}</span>
                      <span className="rounded bg-raised px-1 py-0.5 text-[9px] text-subtle">
                        {issue.category}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-[1.4] text-subtle">{issue.description}</p>
                    {issue.evidence && (
                      <p className="mt-0.5 font-mono text-[10px] text-subtle/90">{issue.evidence}</p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {issue.blockId && (
                        <button
                          type="button"
                          onClick={() => actions.selectBlock(issue.blockId!)}
                          className="h-6 rounded border border-line px-2 text-[11px] text-ink hover:bg-raised"
                        >
                          Select Block
                        </button>
                      )}
                      {issue.breakpointId && (
                        <button
                          type="button"
                          onClick={() => actions.selectBreakpointTarget(issue.breakpointId!)}
                          className="h-6 rounded border border-brand/40 bg-soft px-2 text-[11px] text-brand hover:bg-brand hover:text-white"
                        >
                          Jump to {getBreakpointLabel(breakpoints, issue.breakpointId)}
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
