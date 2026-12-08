'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Code2,
  Download,
  FileJson,
  FolderTree,
  Globe,
  Info,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { SiteProject, SiteVersion } from '@/lib/editor-types';
import { storage } from '@/lib/storage/idb';
import { getProjectHomepage } from '@/features/pages/page-hierarchy';
import { useToast } from '@/hooks/use-toast';
import { useOptionalAuth } from '@/features/auth/auth-provider';
import { buildCloudAssetLoader } from '@/features/cloud-assets/cloud-asset-client';
import { compileWebsiteExport, runExportPreflightPipeline } from '../core/export-compiler';
import {
  createDefaultExportConfig,
  type ExcludedLinkPolicy,
  type ExportCodeMode,
  type ExportCompilationResult,
  type ExportConfig,
  type ExportPreflightResult,
  type ExportProgressEvent,
  type ExportSourceKind,
  type StaticRouteStrategy,
} from '../core/export-types';
import { CodePreview } from './code-preview';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: SiteProject;
  initialTarget?: ExportConfig['target'];
  onDownloadPortableBackup?: () => Promise<void>;
  onDownloadProjectJson?: () => void;
}

export function ExportDialog({
  open,
  onOpenChange,
  project,
  initialTarget,
  onDownloadPortableBackup,
  onDownloadProjectJson,
}: ExportDialogProps) {
  const { toast } = useToast();
  const auth = useOptionalAuth();
  const [config, setConfig] = useState<ExportConfig>(() => ({
    ...createDefaultExportConfig(project),
    ...(initialTarget ? { target: initialTarget } : {}),
  }));
  const [versions, setVersions] = useState<SiteVersion[]>([]);
  const [activeTab, setActiveTab] = useState<'configure' | 'preflight' | 'preview'>('configure');
  const [preflightResult, setPreflightResult] = useState<ExportPreflightResult | null>(null);
  const [compileResult, setCompileResult] = useState<ExportCompilationResult | null>(null);
  const [progress, setProgress] = useState<ExportProgressEvent | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const homepage = useMemo(() => getProjectHomepage(project), [project]);

  useEffect(() => {
    if (!open) return;
    let mounted = true;
    setConfig((prev) => ({
      ...createDefaultExportConfig(project),
      target: initialTarget || prev.target,
      selectedPageIds: project.pages.map((p) => p.id),
    }));
    setCompileResult(null);
    setPreflightResult(null);
    setProgress(null);
    setStatusMessage(null);
    setActiveTab('configure');

    storage
      .listVersions(project.id)
      .then((list) => {
        if (!mounted) return;
        const sorted = [...list].sort((a, b) => b.createdAt - a.createdAt);
        setVersions(sorted);
      })
      .catch(() => {
        if (mounted) setVersions([]);
      });

    return () => {
      mounted = false;
      abortRef.current?.abort();
    };
  }, [open, project, initialTarget]);

  const triggerDownloadBlob = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleRunPreflight = async () => {
    setIsRunning(true);
    setStatusMessage('Validating project snapshot, routes, assets, and CSS...');
    try {
      const mediaAssets = await storage.listMedia().catch(() => []);
      const res = await runExportPreflightPipeline(project, config, {
        mediaAssets,
        versions,
      });
      setPreflightResult(res.preflight);
      setActiveTab('preflight');
      setStatusMessage(
        res.ok
          ? `Preflight passed with ${res.preflight.warningCount} warning(s).`
          : `Preflight blocked by ${res.preflight.errorCount} error(s).`
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Preflight failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const handleCompile = async (downloadZip: boolean) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsRunning(true);
    setStatusMessage(null);
    setProgress({
      stage: 'validate_project',
      stageIndex: 1,
      totalStages: 11,
      label: 'Preparing export compiler',
    });

    try {
      const mediaAssets = await storage.listMedia().catch(() => []);
      const cloudAssetLoader = auth ? buildCloudAssetLoader(() => auth.getIdToken(false)) : undefined;
      const res = await compileWebsiteExport(project, config, {
        loaders: { mediaAssets, versions, cloudAssetLoader },
        onProgress: (ev) => setProgress(ev),
        signal: controller.signal,
        generateZip: downloadZip,
      });

      setPreflightResult(res.preflight);
      if (res.cancelled) {
        setStatusMessage('Export cancelled.');
        return;
      }

      if (!res.ok) {
        setCompileResult(res);
        setActiveTab('preflight');
        setStatusMessage(res.error || 'Export could not complete.');
        toast({
          variant: 'destructive',
          title: 'Export failed preflight',
          description: res.error || 'Inspect diagnostics for details.',
        });
        return;
      }

      setCompileResult(res);
      if (downloadZip && res.zipBlob && res.zipFileName) {
        triggerDownloadBlob(res.zipBlob, res.zipFileName);
        setStatusMessage(
          `Packaged ${res.metrics.fileCount} files (${formatBytes(res.metrics.zipBytes)} ZIP) in ${res.metrics.durationMs}ms.`
        );
        toast({
          title: config.target === 'nextJs' ? 'Next.js project exported' : 'Static website exported',
          description: `${res.metrics.fileCount} files ready in ${res.zipFileName}.`,
        });
      } else {
        setActiveTab('preview');
        setStatusMessage(
          `Built ${res.metrics.fileCount} files (${formatBytes(res.metrics.totalBytes)} uncompressed) in ${res.metrics.durationMs}ms.`
        );
      }
    } finally {
      setIsRunning(false);
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setStatusMessage('Cancelling export...');
  };

  const togglePageSelection = (pageId: string) => {
    setConfig((prev) => {
      const exists = prev.selectedPageIds.includes(pageId);
      const nextIds = exists
        ? prev.selectedPageIds.filter((id) => id !== pageId)
        : [...prev.selectedPageIds, pageId];
      return { ...prev, selectedPageIds: nextIds };
    });
  };

  const progressPct = progress ? Math.round((progress.stageIndex / progress.totalStages) * 100) : 0;

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (!next && isRunning) {
        abortRef.current?.abort();
      }
      onOpenChange(next);
    }}>
      <DialogContent className="flex max-h-[92vh] max-w-4xl flex-col gap-4 overflow-hidden p-0">
        <DialogHeader className="border-b border-border px-6 pt-5 pb-3">
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <Code2 className="h-4 w-4 text-primary" />
            Export Deployable Website Source
          </DialogTitle>
          <DialogDescription className="text-xs">
            Compile standalone static HTML/CSS/JS or an independent Next.js + TypeScript App Router project with no CanvasCraft runtime dependency.
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as typeof activeTab)}
          className="flex min-h-0 flex-1 flex-col px-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <TabsList>
              <TabsTrigger value="configure" className="gap-1.5 text-xs">
                <Globe className="h-3.5 w-3.5" /> Configure
              </TabsTrigger>
              <TabsTrigger value="preflight" className="gap-1.5 text-xs">
                <ShieldCheck className="h-3.5 w-3.5" />
                Preflight
                {preflightResult ? (
                  <span className="ml-1 rounded bg-muted px-1.5 py-0.5 text-[10px]">
                    {preflightResult.errorCount}E / {preflightResult.warningCount}W
                  </span>
                ) : null}
              </TabsTrigger>
              <TabsTrigger value="preview" className="gap-1.5 text-xs">
                <FolderTree className="h-3.5 w-3.5" />
                Code Preview
                {compileResult?.ok ? (
                  <span className="ml-1 rounded bg-muted px-1.5 py-0.5 text-[10px]">
                    {compileResult.metrics.fileCount}
                  </span>
                ) : null}
              </TabsTrigger>
            </TabsList>

            <div className="flex items-center gap-2">
              {onDownloadPortableBackup && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  onClick={onDownloadPortableBackup}
                  disabled={isRunning}
                >
                  <Archive className="h-3.5 w-3.5" />
                  Editable Backup (.canvascraft.zip)
                </Button>
              )}
              {onDownloadProjectJson && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  onClick={onDownloadProjectJson}
                  disabled={isRunning}
                >
                  <FileJson className="h-3.5 w-3.5" />
                  Project JSON
                </Button>
              )}
            </div>
          </div>

          <ScrollArea className="min-h-0 flex-1 pr-3">
            <TabsContent value="configure" className="mt-1 space-y-5 pb-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-3 rounded-md border border-border p-3.5">
                  <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    1. Export Target & Source
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, target: 'staticHtml' }))}
                      className={`rounded-md border p-3 text-left transition-colors ${
                        config.target === 'staticHtml'
                          ? 'border-primary bg-primary/5'
                          : 'border-border hover:bg-muted/40'
                      }`}
                    >
                      <div className="text-xs font-semibold">HTML / CSS / JS</div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        Static files + modular JS runtime
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, target: 'nextJs' }))}
                      className={`rounded-md border p-3 text-left transition-colors ${
                        config.target === 'nextJs'
                          ? 'border-primary bg-primary/5'
                          : 'border-border hover:bg-muted/40'
                      }`}
                    >
                      <div className="text-xs font-semibold">Next.js + TypeScript</div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        App Router, React 18, Client islands
                      </div>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="export-project-name" className="text-xs">
                      Website / Package Name
                    </Label>
                    <Input
                      id="export-project-name"
                      value={config.projectName}
                      onChange={(e) => setConfig((c) => ({ ...c, projectName: e.target.value }))}
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">Snapshot Source</Label>
                    <Select
                      value={config.source}
                      onValueChange={(v) =>
                        setConfig((c) => ({
                          ...c,
                          source: v as ExportSourceKind,
                          versionId: v === 'version' ? c.versionId || versions[0]?.id : undefined,
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs" aria-label="Snapshot source">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="draft">Current Editor Draft</SelectItem>
                        <SelectItem value="published" disabled={!project.publishedSnapshot}>
                          Published Snapshot {!project.publishedSnapshot ? '(not published yet)' : ''}
                        </SelectItem>
                        <SelectItem value="version" disabled={versions.length === 0}>
                          Historical Version ({versions.length} available)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {config.source === 'version' && versions.length > 0 && (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Select Version</Label>
                      <Select
                        value={config.versionId || versions[0]?.id}
                        onValueChange={(v) => setConfig((c) => ({ ...c, versionId: v }))}
                      >
                        <SelectTrigger className="h-8 text-xs" aria-label="Historical version">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {versions.map((ver) => (
                            <SelectItem key={ver.id} value={ver.id}>
                              {ver.label} ({new Date(ver.createdAt).toLocaleDateString()})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>

                <div className="space-y-3 rounded-md border border-border p-3.5">
                  <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    2. Routing, SEO & Output Mode
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="export-base-url" className="text-xs">
                        Public Base URL (for sitemap/canonical)
                      </Label>
                      <Input
                        id="export-base-url"
                        value={config.baseUrl}
                        placeholder="https://example.com"
                        onChange={(e) => setConfig((c) => ({ ...c, baseUrl: e.target.value }))}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="export-base-path" className="text-xs">
                        Subpath Prefix
                      </Label>
                      <Input
                        id="export-base-path"
                        value={config.basePath}
                        placeholder="/"
                        onChange={(e) => setConfig((c) => ({ ...c, basePath: e.target.value }))}
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Code Formatting Mode</Label>
                      <Select
                        value={config.codeMode}
                        onValueChange={(v) => setConfig((c) => ({ ...c, codeMode: v as ExportCodeMode }))}
                      >
                        <SelectTrigger className="h-8 text-xs" aria-label="Code formatting mode">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="readable">Readable Developer Output</SelectItem>
                          <SelectItem value="optimized">Optimized / Compact</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {config.target === 'staticHtml' ? (
                      <div className="space-y-1.5">
                        <Label className="text-xs">Static Route Layout</Label>
                        <Select
                          value={config.staticRouteStrategy}
                          onValueChange={(v) =>
                            setConfig((c) => ({ ...c, staticRouteStrategy: v as StaticRouteStrategy }))
                          }
                        >
                          <SelectTrigger className="h-8 text-xs" aria-label="Static route layout">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="directory">Clean Folders (/about/index.html)</SelectItem>
                            <SelectItem value="flat">Flat HTML (/about.html)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between rounded border border-border px-2.5 py-2 pt-5">
                        <Label htmlFor="nextjs-static-out" className="text-xs">
                          Next.js static output (&apos;export&apos;)
                        </Label>
                        <Switch
                          id="nextjs-static-out"
                          checked={config.nextjsStaticOutput}
                          onCheckedChange={(checked) =>
                            setConfig((c) => ({ ...c, nextjsStaticOutput: checked }))
                          }
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                    <label className="flex items-center justify-between gap-2 rounded border border-border px-2.5 py-1.5">
                      <span>Package Local Media</span>
                      <Switch
                        checked={config.packageLocalAssets}
                        onCheckedChange={(checked) =>
                          setConfig((c) => ({ ...c, packageLocalAssets: checked }))
                        }
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 rounded border border-border px-2.5 py-1.5">
                      <span>Image Variants (srcset)</span>
                      <Switch
                        checked={config.includeResponsiveVariants}
                        onCheckedChange={(checked) =>
                          setConfig((c) => ({ ...c, includeResponsiveVariants: checked }))
                        }
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 rounded border border-border px-2.5 py-1.5">
                      <span>Package Local Fonts</span>
                      <Switch
                        checked={config.includeLocalFonts}
                        onCheckedChange={(checked) =>
                          setConfig((c) => ({ ...c, includeLocalFonts: checked }))
                        }
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 rounded border border-border px-2.5 py-1.5">
                      <span>SEO &amp; Redirects</span>
                      <Switch
                        checked={config.includeSeoFiles && config.includeRedirects}
                        onCheckedChange={(checked) =>
                          setConfig((c) => ({
                            ...c,
                            includeSeoFiles: checked,
                            includeRedirects: checked,
                          }))
                        }
                      />
                    </label>
                    <label className="col-span-2 flex items-center justify-between gap-2 rounded border border-border px-2.5 py-1.5">
                      <span>Allow degraded export if referenced assets are missing</span>
                      <Switch
                        checked={Boolean(config.allowDegradedMissingAssets)}
                        onCheckedChange={(checked) =>
                          setConfig((c) => ({ ...c, allowDegradedMissingAssets: checked }))
                        }
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-md border border-border p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      3. Page Export Scope
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Homepage: {homepage ? `${homepage.name} (/${homepage.slug})` : 'None'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant={config.includeAllPages ? 'default' : 'outline'}
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => setConfig((c) => ({ ...c, includeAllPages: true }))}
                    >
                      Entire Website ({project.pages.length} pages)
                    </Button>
                    <Button
                      type="button"
                      variant={!config.includeAllPages ? 'default' : 'outline'}
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => setConfig((c) => ({ ...c, includeAllPages: false }))}
                    >
                      Selected Pages ({config.selectedPageIds.length})
                    </Button>
                  </div>
                </div>

                {!config.includeAllPages && (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 md:grid-cols-3">
                      {project.pages.map((p) => {
                        const checked = config.selectedPageIds.includes(p.id);
                        return (
                          <label
                            key={p.id}
                            className="flex cursor-pointer items-center gap-2 rounded border border-border px-2.5 py-1.5 text-xs hover:bg-muted/40"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={() => togglePageSelection(p.id)}
                            />
                            <span className="min-w-0 flex-1 truncate">{p.name}</span>
                            <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                              /{p.slug}
                            </span>
                          </label>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <Label className="text-xs">Links to Non-Selected Pages:</Label>
                      <Select
                        value={config.excludedLinkPolicy}
                        onValueChange={(v) =>
                          setConfig((c) => ({ ...c, excludedLinkPolicy: v as ExcludedLinkPolicy }))
                        }
                      >
                        <SelectTrigger className="h-8 w-[260px] text-xs" aria-label="Excluded link policy">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="warn_preserve">Keep link path and warn in preflight</SelectItem>
                          <SelectItem value="include_linked">Auto-include linked pages</SelectItem>
                          <SelectItem value="external_fallback">Rewrite excluded links to #</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="preflight" className="mt-1 space-y-3 pb-4">
              {!preflightResult ? (
                <div className="rounded-md border border-border bg-muted/20 p-6 text-center text-xs text-muted-foreground">
                  Click &quot;Run Preflight&quot; below to inspect routes, assets, breakpoints, tokens, and target compatibility before downloading.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-md border border-border p-2.5">
                      <div className="text-[11px] text-muted-foreground">Pages / Routes</div>
                      <div className="text-sm font-semibold">
                        {preflightResult.summary.pageCount} / {preflightResult.summary.routeCount}
                      </div>
                    </div>
                    <div className="rounded-md border border-border p-2.5">
                      <div className="text-[11px] text-muted-foreground">Expanded Blocks</div>
                      <div className="text-sm font-semibold">{preflightResult.summary.blockCount}</div>
                    </div>
                    <div className="rounded-md border border-border p-2.5">
                      <div className="text-[11px] text-muted-foreground">Local Assets / Missing</div>
                      <div className="text-sm font-semibold">
                        {preflightResult.summary.assetCount} / {preflightResult.summary.missingAssetCount}
                      </div>
                    </div>
                    <div className="rounded-md border border-border p-2.5">
                      <div className="text-[11px] text-muted-foreground">External URLs</div>
                      <div className="text-sm font-semibold">
                        {preflightResult.summary.externalDependencyCount}
                      </div>
                    </div>
                  </div>

                  {preflightResult.diagnostics.length === 0 ? (
                    <div className="flex items-center gap-2 rounded-md border border-border bg-emerald-500/5 p-3 text-xs text-emerald-700">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>All preflight checks passed cleanly with zero warnings or errors.</span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {preflightResult.diagnostics.map((d, idx) => (
                        <div
                          key={`${d.code}-${idx}`}
                          className="flex items-start gap-2.5 rounded-md border border-border bg-background p-2.5 text-xs"
                        >
                          {d.severity === 'error' ? (
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                          ) : d.severity === 'warning' ? (
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          ) : (
                            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                          )}
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="font-medium text-foreground">
                              [{d.code}] {d.message}
                            </div>
                            {(d.affectedPageName || d.affectedBlockType || d.affectedAssetId) && (
                              <div className="text-[11px] text-muted-foreground">
                                {d.affectedPageName ? `Page: ${d.affectedPageName} ` : ''}
                                {d.affectedBlockType ? `Block: ${d.affectedBlockType} ` : ''}
                                {d.affectedAssetId ? `Asset: ${d.affectedAssetId}` : ''}
                              </div>
                            )}
                            {d.recommendedAction && (
                              <div className="text-[11px] text-muted-foreground">
                                Recommended: {d.recommendedAction}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </TabsContent>

            <TabsContent value="preview" className="mt-1 space-y-3 pb-4">
              {compileResult?.metrics && compileResult.ok && (
                <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
                  <div className="rounded border border-border px-2.5 py-1.5">
                    <span className="text-muted-foreground">Files: </span>
                    <span className="font-semibold">{compileResult.metrics.fileCount}</span>
                  </div>
                  <div className="rounded border border-border px-2.5 py-1.5">
                    <span className="text-muted-foreground">CSS: </span>
                    <span className="font-semibold">{formatBytes(compileResult.metrics.cssBytes)}</span>
                  </div>
                  <div className="rounded border border-border px-2.5 py-1.5">
                    <span className="text-muted-foreground">JS Runtime: </span>
                    <span className="font-semibold">{formatBytes(compileResult.metrics.jsBytes)}</span>
                  </div>
                  <div className="rounded border border-border px-2.5 py-1.5">
                    <span className="text-muted-foreground">Assets: </span>
                    <span className="font-semibold">{formatBytes(compileResult.metrics.assetBytes)}</span>
                  </div>
                  <div className="rounded border border-border px-2.5 py-1.5">
                    <span className="text-muted-foreground">Total: </span>
                    <span className="font-semibold">{formatBytes(compileResult.metrics.totalBytes)}</span>
                  </div>
                </div>
              )}
              <CodePreview files={compileResult?.files || new Map()} />
            </TabsContent>
          </ScrollArea>
        </Tabs>

        {(isRunning || statusMessage) && (
          <div className="space-y-1.5 border-t border-border bg-muted/20 px-6 py-2.5">
            {isRunning && progress && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Stage {progress.stageIndex}/{progress.totalStages}: {progress.label}
                    {progress.detail ? ` (${progress.detail})` : ''}
                  </span>
                  <span className="font-mono text-[11px]">{progressPct}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-primary transition-all duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}
            {statusMessage && !isRunning && (
              <div className="text-xs text-muted-foreground">{statusMessage}</div>
            )}
          </div>
        )}

        <DialogFooter className="flex-wrap items-center justify-between gap-2 border-t border-border px-6 py-3">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs"
              onClick={handleRunPreflight}
              disabled={isRunning}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Run Preflight
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs"
              onClick={() => handleCompile(false)}
              disabled={isRunning}
            >
              <Play className="h-3.5 w-3.5" />
              Build &amp; Preview Code
            </Button>
          </div>

          <div className="flex items-center gap-2">
            {isRunning ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="gap-1.5 text-xs"
                onClick={handleCancel}
              >
                <XCircle className="h-3.5 w-3.5" />
                Cancel Export
              </Button>
            ) : (
              <>
                {compileResult && !compileResult.ok && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs"
                    onClick={() => handleCompile(true)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry Export
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  className="gap-1.5 text-xs"
                  onClick={() => handleCompile(true)}
                >
                  <Download className="h-3.5 w-3.5" />
                  Export {config.target === 'nextJs' ? 'Next.js' : 'Static HTML'} ZIP
                </Button>
              </>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
export default ExportDialog;
