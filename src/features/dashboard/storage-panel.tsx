"use client";

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckSquare, Database, HardDrive, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { storage } from '@/lib/storage/idb';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import {
  executeMaintenanceCleanup,
  inspectStorageHealth,
  type MaintenanceCandidate,
  type StorageHealthReport,
} from '@/features/storage-management/maintenance';

function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return 'Unavailable';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function StorageMaintenancePanel({ onDataChanged }: { onDataChanged: () => Promise<void> }) {
  const { toast } = useToast();
  const [report, setReport] = useState<StorageHealthReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cleaning, setCleaning] = useState(false);

  const runScan = useCallback(async () => {
    setLoading(true);
    try {
      const res = await inspectStorageHealth();
      setReport(res);
      setSelectedIds(new Set());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void runScan();
  }, [runScan]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleRequestPersistence = async () => {
    const res = await storage.requestPersistence();
    if (!res.supported) {
      toast({
        variant: 'destructive',
        title: 'Persistence API unsupported',
        description: 'This browser does not support navigator.storage.persist().',
      });
      return;
    }
    toast({
      title: res.granted ? 'Persistent storage enabled' : 'Persistent storage denied by browser',
      description: res.granted
        ? 'Browser agreed to preserve IndexedDB data against automatic eviction.'
        : 'Browser kept storage as best-effort. Export periodic backups for important projects.',
    });
    await runScan();
  };

  const selectedCandidates: MaintenanceCandidate[] = report
    ? report.candidates.filter((c) => selectedIds.has(c.id))
    : [];

  const handleCleanup = async () => {
    if (!selectedCandidates.length || cleaning) return;
    setCleaning(true);
    try {
      const outcome = await executeMaintenanceCleanup(selectedCandidates);
      setConfirmOpen(false);
      await runScan();
      await onDataChanged();
      toast({
        title: 'Cleanup complete',
        description: `Removed ${outcome.deletedCount} record(s), reclaiming ~${formatBytes(outcome.freedBytes)}.`,
      });
    } finally {
      setCleaning(false);
    }
  };

  const quotaPct =
    report?.quota.usageBytes != null && report?.quota.quotaBytes
      ? Math.min(100, Math.round((report.quota.usageBytes / report.quota.quotaBytes) * 100))
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold text-ink">Local Browser Storage & Maintenance</h2>
          <p className="text-[12px] text-subtle">
            All projects, versions, and assets live locally inside your browser IndexedDB. Browser storage is not guaranteed permanent; export .canvascraft.zip backups for important sites.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void handleRequestPersistence()} className="h-8 gap-1.5 text-[12px]">
            <ShieldCheck className="h-3.5 w-3.5" /> Request Persistent Storage
          </Button>
          <Button size="sm" variant="outline" onClick={() => void runScan()} disabled={loading} className="h-8 gap-1.5 text-[12px]">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Rescan
          </Button>
        </div>
      </div>

      {report && (
        <>
          {quotaPct !== null && quotaPct >= 80 && (
            <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-[12px] text-amber-950">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
              <span>
                Origin storage usage is at {quotaPct}% ({formatBytes(report.quota.usageBytes)} of {formatBytes(report.quota.quotaBytes)}). Consider exporting backups and cleaning unused assets.
              </span>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-line bg-surface p-4">
              <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
                <HardDrive className="h-4 w-4 text-brand" /> Origin Browser Quota Estimate
              </div>
              <p className="mt-1 text-[11px] text-subtle">
                Reported by navigator.storage.estimate() for this entire browser origin (includes all IndexedDB, Cache API, and localStorage data).
              </p>
              <div className="mt-3 space-y-1.5 text-[12px]">
                <div className="flex justify-between">
                  <span className="text-subtle">Estimated Origin Usage:</span>
                  <strong className="ui-mono text-ink">{formatBytes(report.quota.usageBytes)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-subtle">Estimated Origin Quota:</span>
                  <strong className="ui-mono text-ink">{formatBytes(report.quota.quotaBytes)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-subtle">Persistence Status:</span>
                  <strong className="text-ink">
                    {report.quota.persisted === true
                      ? 'Persistent (granted)'
                      : report.quota.persisted === false
                        ? 'Best-effort'
                        : 'Unavailable'}
                  </strong>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-line bg-surface p-4">
              <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
                <Database className="h-4 w-4 text-brand" /> Measured CanvasCraft Data
              </div>
              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12px]">
                <div className="flex justify-between">
                  <span className="text-subtle">Projects ({report.counts.activeProjects + report.counts.archivedProjects + report.counts.trashedProjects}):</span>
                  <strong className="ui-mono text-ink">{formatBytes(report.measuredBytes.projects)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-subtle">Assets ({report.counts.assets}):</span>
                  <strong className="ui-mono text-ink">{formatBytes(report.measuredBytes.assets)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-subtle">Versions ({report.counts.versions}):</span>
                  <strong className="ui-mono text-ink">{formatBytes(report.measuredBytes.versions)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-subtle">Templates ({report.counts.customTemplates}):</span>
                  <strong className="ui-mono text-ink">{formatBytes(report.measuredBytes.templates)}</strong>
                </div>
              </div>
            </div>
          </div>

          {report.duplicateAssetGroups.length > 0 && (
            <div className="rounded-xl border border-line bg-surface p-4">
              <h3 className="text-[13px] font-medium text-ink">
                Duplicate Asset Files Detected ({report.duplicateAssetGroups.length} group{report.duplicateAssetGroups.length === 1 ? '' : 's'})
              </h3>
              <p className="mt-0.5 text-[11px] text-subtle">
                Identical SHA-256 content across separate media records (~{formatBytes(report.duplicateAssetGroups.reduce((s, g) => s + g.reclaimableBytes, 0))} potential duplicate payload).
              </p>
              <div className="mt-2 space-y-1.5">
                {report.duplicateAssetGroups.map((grp) => (
                  <div key={grp.checksum} className="rounded-lg border border-rule bg-raised/50 px-3 py-2 text-[11px]">
                    <strong className="text-ink">{grp.names.join(', ')}</strong>
                    <span className="ml-2 ui-mono text-subtle">SHA-256: {grp.checksum.slice(0, 12)}...</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[13px] font-medium text-ink">Conservative Maintenance Candidates ({report.candidates.length})</h3>
                <p className="text-[11px] text-subtle">
                  Nothing is purged automatically. Only orphaned records or assets with zero references across all projects, trash, versions, and templates appear here.
                </p>
              </div>
              {selectedCandidates.length > 0 && (
                <Button size="sm" variant="destructive" onClick={() => setConfirmOpen(true)} className="h-8 gap-1.5 text-[12px]">
                  <Trash2 className="h-3.5 w-3.5" /> Clean Selected ({selectedCandidates.length})
                </Button>
              )}
            </div>

            {report.candidates.length === 0 ? (
              <div className="mt-4 rounded-lg border border-dashed border-line p-6 text-center text-[12px] text-subtle">
                No orphaned records or unreferenced assets detected.
              </div>
            ) : (
              <div className="mt-3 space-y-1.5">
                {report.candidates.map((cand) => {
                  const checked = selectedIds.has(cand.id);
                  return (
                    <label
                      key={cand.id}
                      className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-rule bg-raised/40 p-2.5 hover:bg-raised"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelect(cand.id)}
                        className="mt-0.5 h-4 w-4 accent-brand"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[12px] font-medium text-ink">{cand.label}</span>
                          <span className="ui-mono text-[11px] text-subtle">{formatBytes(cand.estimatedBytes)}</span>
                        </div>
                        <div className="text-[11px] text-subtle">{cand.reason}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-xl">
            <h3 className="text-[15px] font-semibold text-ink">Confirm Maintenance Cleanup</h3>
            <p className="mt-2 text-[12px] text-subtle">
              Permanently remove {selectedCandidates.length} selected record(s) (~
              {formatBytes(selectedCandidates.reduce((s, c) => s + c.estimatedBytes, 0))})? This action cannot be undone.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={cleaning} className="h-8 text-[12px]">
                Cancel
              </Button>
              <Button variant="destructive" onClick={() => void handleCleanup()} disabled={cleaning} className="h-8 gap-1.5 text-[12px]">
                <CheckSquare className="h-3.5 w-3.5" /> {cleaning ? 'Cleaning...' : 'Delete Selected'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
