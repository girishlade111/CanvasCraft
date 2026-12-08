'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, CloudUpload, Download, Loader2, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
import type { SiteProject } from '@/lib/editor-types';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/features/auth/auth-provider';
import {
  inspectLocalProjectForCloudMigration,
  migrateLocalProjectToCloud,
  type CloudMigrationPreflight,
} from './local-to-cloud';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface CloudMigrationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: SiteProject;
  onMigrated?: (cloudProjectId: string, revision: number) => void;
  onExportBackup?: () => Promise<void>;
}

export function CloudMigrationDialog({
  open,
  onOpenChange,
  project,
  onMigrated,
  onExportBackup,
}: CloudMigrationDialogProps) {
  const { toast } = useToast();
  const { user, workspace, envStatus, getIdToken } = useAuth();
  const [preflight, setPreflight] = useState<CloudMigrationPreflight | null>(null);
  const [copyName, setCopyName] = useState(`${project.name} (Cloud)`);
  const [migrating, setMigrating] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCopyName(`${project.name} (Cloud)`);
    setErrorText(null);
    inspectLocalProjectForCloudMigration(project)
      .then(setPreflight)
      .catch(() => setPreflight(null));
  }, [open, project]);

  const runMigration = async (mode: 'enable_sync' | 'upload_copy') => {
    if (!user || !workspace) {
      setErrorText('Sign in with a verified cloud account before uploading.');
      return;
    }
    const token = await getIdToken();
    if (!token) {
      setErrorText('Authentication token unavailable. Sign in again.');
      return;
    }
    setMigrating(true);
    setErrorText(null);
    const res = await migrateLocalProjectToCloud({
      project,
      mode,
      token,
      ownerId: user.uid,
      workspaceId: workspace.id,
      copyName,
    });
    setMigrating(false);
    if (!res.ok) {
      setErrorText(res.error || 'Migration failed.');
      return;
    }
    toast({
      title: mode === 'upload_copy' ? 'Cloud copy created' : 'Cloud sync enabled',
      description: `Revision r${res.revision || 1} saved in ${workspace.name}.`,
    });
    onMigrated?.(res.cloudMetadata?.id || project.id, res.revision || 1);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <CloudUpload className="h-4 w-4 text-primary" />
            Upload Local Project to Cloud
          </DialogTitle>
          <DialogDescription className="text-xs">
            Local projects never auto-upload. Choose whether to copy this site to your cloud workspace, enable sync, or keep it on this device only.
          </DialogDescription>
        </DialogHeader>

        {!envStatus.cloudConfigured || !user ? (
          <div className="flex items-start gap-2.5 rounded-md border border-border bg-muted/30 p-3 text-xs">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              {!envStatus.cloudConfigured
                ? 'Cloud backend credentials are not configured. This project remains safely stored on your device.'
                : 'Sign in to your CanvasCraft account before enabling cloud synchronization.'}
            </div>
          </div>
        ) : preflight ? (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded border border-border p-2.5">
                <div className="text-[11px] text-muted-foreground">Estimated upload</div>
                <div className="font-semibold">{formatBytes(preflight.estimatedUploadBytes)}</div>
              </div>
              <div className="rounded border border-border p-2.5">
                <div className="text-[11px] text-muted-foreground">Referenced assets</div>
                <div className="font-semibold">
                  {preflight.assetCount} total ({preflight.missingLocalAssetIds.length} missing)
                </div>
              </div>
            </div>

            {preflight.missingLocalAssetIds.length > 0 && (
              <div className="flex items-start gap-2 rounded border border-border bg-muted/30 p-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  {preflight.missingLocalAssetIds.length} asset reference(s) are missing locally and will be skipped unless restored first.
                </div>
              </div>
            )}

            {preflight.excludedCategories.length > 0 && (
              <div className="rounded border border-border bg-muted/20 p-2.5">
                <div className="font-medium">Stays device-local (excluded from cloud):</div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
                  {preflight.excludedCategories.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="mig-copy-name" className="text-xs">
                Optional cloud copy name
              </Label>
              <Input
                id="mig-copy-name"
                value={copyName}
                onChange={(e) => setCopyName(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            {errorText && (
              <div role="alert" className="rounded border border-destructive/40 bg-destructive/5 p-2.5 text-destructive">
                {errorText}
              </div>
            )}
          </div>
        ) : (
          <div className="py-4 text-center text-xs text-muted-foreground">Inspecting project dependencies...</div>
        )}

        <DialogFooter className="flex-wrap items-center justify-between gap-2 pt-2">
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={migrating}>
              Keep on This Device
            </Button>
            {onExportBackup && (
              <Button type="button" variant="outline" size="sm" onClick={onExportBackup} disabled={migrating}>
                <Download className="mr-1.5 h-3.5 w-3.5" /> Backup ZIP
              </Button>
            )}
          </div>
          {user && envStatus.cloudConfigured && (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={migrating || !preflight?.validSchema}
                onClick={() => void runMigration('upload_copy')}
              >
                Upload Cloud Copy
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={migrating || !preflight?.validSchema}
                onClick={() => void runMigration('enable_sync')}
              >
                {migrating && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Enable Cloud Sync
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
export default CloudMigrationDialog;
