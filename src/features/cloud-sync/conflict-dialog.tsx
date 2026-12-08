'use client';

import React, { useState } from 'react';
import { AlertTriangle, Copy, DownloadCloud, HardDrive, Loader2, UploadCloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { SyncConflictInfo } from '@/lib/cloud-types';

export type ConflictResolutionChoice =
  | 'keep_local_copy'
  | 'load_cloud_version'
  | 'overwrite_cloud'
  | 'stay_local';

export interface CloudConflictDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conflict: SyncConflictInfo | null;
  onResolve: (choice: ConflictResolutionChoice) => Promise<void>;
}

export function CloudConflictDialog({
  open,
  onOpenChange,
  conflict,
  onResolve,
}: CloudConflictDialogProps) {
  const [busy, setBusy] = useState(false);

  if (!conflict) return null;

  const choose = async (choice: ConflictResolutionChoice) => {
    setBusy(true);
    try {
      await onResolve(choice);
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Cloud Revision Conflict Detected
          </DialogTitle>
          <DialogDescription className="text-xs">
            Your local edits are safely saved on this device, but another session saved revision r{conflict.serverRevision} while your base was r{conflict.localRevision}. Choose how to resolve without losing work.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-md border border-border p-3">
            <div className="font-medium">Local Device Edits</div>
            <div className="mt-1 text-muted-foreground">Base revision: r{conflict.localRevision}</div>
            <div className="text-muted-foreground">
              Modified: {new Date(conflict.localUpdatedAt).toLocaleString()}
            </div>
          </div>
          <div className="rounded-md border border-border p-3">
            <div className="font-medium">Authoritative Cloud Version</div>
            <div className="mt-1 text-muted-foreground">Current revision: r{conflict.serverRevision}</div>
            <div className="text-muted-foreground">
              Modified: {new Date(conflict.serverUpdatedAt).toLocaleString()}
            </div>
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <Button
            type="button"
            variant="outline"
            className="h-auto w-full justify-start gap-2.5 p-3 text-left text-xs"
            disabled={busy}
            onClick={() => void choose('keep_local_copy')}
          >
            <Copy className="h-4 w-4 shrink-0 text-primary" />
            <div>
              <div className="font-medium">Save local changes as a separate project copy</div>
              <div className="text-[11px] text-muted-foreground">
                Preserves your edits under a new project while leaving the cloud revision intact.
              </div>
            </div>
          </Button>

          <Button
            type="button"
            variant="outline"
            className="h-auto w-full justify-start gap-2.5 p-3 text-left text-xs"
            disabled={busy}
            onClick={() => void choose('load_cloud_version')}
          >
            <DownloadCloud className="h-4 w-4 shrink-0 text-sky-600" />
            <div>
              <div className="font-medium">Load cloud revision r{conflict.serverRevision}</div>
              <div className="text-[11px] text-muted-foreground">
                Archives a local backup snapshot first, then switches the editor to the latest cloud version.
              </div>
            </div>
          </Button>

          <Button
            type="button"
            variant="outline"
            className="h-auto w-full justify-start gap-2.5 p-3 text-left text-xs"
            disabled={busy}
            onClick={() => void choose('overwrite_cloud')}
          >
            <UploadCloud className="h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <div className="font-medium">Overwrite cloud with my local edits</div>
              <div className="text-[11px] text-muted-foreground">
                Pushes your local document as the new cloud revision r{conflict.serverRevision + 1}.
              </div>
            </div>
          </Button>

          <Button
            type="button"
            variant="ghost"
            className="h-auto w-full justify-start gap-2.5 p-2.5 text-left text-xs"
            disabled={busy}
            onClick={() => void choose('stay_local')}
          >
            <HardDrive className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span>Keep editing offline on this device (pause cloud sync)</span>
          </Button>
        </div>

        <DialogFooter>
          {busy && (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Applying resolution...
            </span>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
export default CloudConflictDialog;
