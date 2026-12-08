'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileCode2,
  FileJson,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { ExportFileEntry } from '../core/export-types';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileIcon(entry: ExportFileEntry) {
  if (entry.kind === 'binary' || entry.mimeType.startsWith('image/')) {
    return <ImageIcon className="h-3.5 w-3.5 shrink-0 text-sky-600" />;
  }
  if (entry.path.endsWith('.json')) {
    return <FileJson className="h-3.5 w-3.5 shrink-0 text-amber-600" />;
  }
  if (
    entry.path.endsWith('.html') ||
    entry.path.endsWith('.tsx') ||
    entry.path.endsWith('.ts') ||
    entry.path.endsWith('.css') ||
    entry.path.endsWith('.js') ||
    entry.path.endsWith('.mjs')
  ) {
    return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />;
  }
  return <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />;
}

export interface CodePreviewProps {
  files: Map<string, ExportFileEntry>;
  initialPath?: string;
}

export function CodePreview({ files, initialPath }: CodePreviewProps) {
  const sortedEntries = useMemo(() => {
    return Array.from(files.values()).sort((a, b) => a.path.localeCompare(b.path));
  }, [files]);

  const defaultSelected = useMemo(() => {
    if (initialPath && files.has(initialPath)) return initialPath;
    if (files.has('index.html')) return 'index.html';
    if (files.has('src/app/page.tsx')) return 'src/app/page.tsx';
    return sortedEntries[0]?.path || '';
  }, [files, initialPath, sortedEntries]);

  const [selectedPath, setSelectedPath] = useState<string>(defaultSelected);
  const [filterText, setFilterText] = useState('');
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const effectivePath = files.has(selectedPath) ? selectedPath : defaultSelected;
  const activeEntry = effectivePath ? files.get(effectivePath) : undefined;

  const filteredEntries = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return sortedEntries;
    return sortedEntries.filter((e) => e.path.toLowerCase().includes(q));
  }, [sortedEntries, filterText]);

  const handleCopy = async () => {
    if (!activeEntry || activeEntry.kind !== 'text' || activeEntry.textContent === undefined) return;
    try {
      await navigator.clipboard.writeText(activeEntry.textContent);
      setCopiedPath(activeEntry.path);
      setTimeout(() => setCopiedPath((prev) => (prev === activeEntry.path ? null : prev)), 1500);
    } catch {
      /* Clipboard permission unavailable */
    }
  };

  if (sortedEntries.length === 0) {
    return (
      <div className="rounded-md border border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground">
        Run a build preview or preflight to inspect generated source files.
      </div>
    );
  }

  return (
    <div className="grid h-[420px] grid-cols-1 overflow-hidden rounded-md border border-border bg-background md:grid-cols-[260px_1fr]">
      <div className="flex flex-col border-b border-border bg-muted/20 md:border-b-0 md:border-r">
        <div className="border-b border-border p-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder={`Filter ${sortedEntries.length} files...`}
              aria-label="Filter exported files"
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>
        <ScrollArea className="flex-1">
          <div className="space-y-0.5 p-1.5" role="listbox" aria-label="Generated output files">
            {filteredEntries.map((entry) => {
              const selected = entry.path === effectivePath;
              return (
                <button
                  key={entry.path}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => setSelectedPath(entry.path)}
                  className={`flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs transition-colors ${
                    selected
                      ? 'bg-primary text-primary-foreground'
                      : 'text-foreground hover:bg-muted'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    {fileIcon(entry)}
                    <span className="truncate font-mono text-[11px]">{entry.path}</span>
                  </span>
                  <span
                    className={`shrink-0 text-[10px] ${
                      selected ? 'text-primary-foreground/80' : 'text-muted-foreground'
                    }`}
                  >
                    {formatBytes(entry.sizeBytes)}
                  </span>
                </button>
              );
            })}
            {filteredEntries.length === 0 && (
              <div className="px-2 py-4 text-center text-xs text-muted-foreground">
                No matching files.
              </div>
            )}
          </div>
        </ScrollArea>
      </div>

      <div className="flex min-w-0 flex-col bg-background">
        {activeEntry ? (
          <>
            <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/20 px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate font-mono text-xs font-medium">{activeEntry.path}</span>
                <span className="shrink-0 rounded border border-border bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  {activeEntry.kind === 'binary' ? activeEntry.mimeType : formatBytes(activeEntry.sizeBytes)}
                </span>
              </div>
              {activeEntry.kind === 'text' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopy}
                  className="h-7 gap-1 px-2 text-xs"
                >
                  {copiedPath === activeEntry.path ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> Copy
                    </>
                  )}
                </Button>
              )}
            </div>
            <ScrollArea className="flex-1">
              {activeEntry.kind === 'text' ? (
                <pre className="p-3 font-mono text-[11.5px] leading-relaxed text-foreground whitespace-pre-wrap break-words">
                  <code>{activeEntry.textContent || ''}</code>
                </pre>
              ) : (
                <div className="flex flex-col items-start gap-2 p-4 text-xs text-muted-foreground">
                  <div className="font-medium text-foreground">Packaged binary asset</div>
                  <div>MIME Type: {activeEntry.mimeType}</div>
                  <div>File Size: {formatBytes(activeEntry.sizeBytes)}</div>
                  <div>Output Path: {activeEntry.path}</div>
                </div>
              )}
            </ScrollArea>
          </>
        ) : null}
      </div>
    </div>
  );
}
