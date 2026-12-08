'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  HardDrive,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  ShieldAlert,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/features/auth/auth-provider';
import { storage } from '@/lib/storage/idb';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function AccountPage() {
  const {
    status,
    envStatus,
    user,
    account,
    workspace,
    getIdToken,
    refreshAccountWorkspace,
    sendVerificationEmail,
    requestPasswordReset,
    signOutAccount,
  } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [localEstimate, setLocalEstimate] = useState<{ usageBytes: number | null; quotaBytes: number | null }>({
    usageBytes: null,
    quotaBytes: null,
  });

  useEffect(() => {
    setDisplayName(account?.displayName || user?.displayName || '');
  }, [account?.displayName, user?.displayName]);

  useEffect(() => {
    storage
      .estimateQuota()
      .then((q) => setLocalEstimate({ usageBytes: q.usageBytes, quotaBytes: q.quotaBytes }))
      .catch(() => {});
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    setMessage(null);
    try {
      const token = await getIdToken();
      if (!token) {
        setMessage('Sign in required to update your cloud profile.');
        return;
      }
      const resp = await fetch('/api/account', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ displayName: displayName.trim() }),
      });
      if (!resp.ok) {
        const err = (await resp.json().catch(() => null)) as { error?: { message?: string } } | null;
        setMessage(err?.error?.message || 'Could not update account profile.');
        return;
      }
      await refreshAccountWorkspace();
      setMessage('Account profile updated.');
    } finally {
      setSaving(false);
    }
  };

  const cloudUsed = workspace ? workspace.usedAssetBytes + workspace.usedRevisionBytes : 0;
  const cloudQuota = workspace?.quotaBytes ?? 0;

  return (
    <div className="min-h-screen bg-canvas px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" asChild>
              <Link href="/dashboard">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Dashboard
              </Link>
            </Button>
            <div>
              <h1 className="text-lg font-semibold text-ink">Account &amp; Workspace Settings</h1>
              <p className="text-xs text-subtle">
                Manage CanvasCraft account identity, cloud storage quota, and device storage separation.
              </p>
            </div>
          </div>
          {user && (
            <Button variant="outline" size="sm" onClick={() => void signOutAccount()}>
              <LogOut className="mr-1.5 h-3.5 w-3.5" /> Sign Out
            </Button>
          )}
        </div>

        {!envStatus.cloudConfigured && (
          <div className="flex items-start gap-2.5 rounded-lg border border-line bg-surface p-4 text-xs text-ink">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="space-y-1">
              <div className="font-medium">Running in Local-Only Mode</div>
              <p className="text-subtle">
                Cloud authentication is not configured in environment variables. Local browser projects, IndexedDB storage, and HTML/Next.js exports remain active.
              </p>
            </div>
          </div>
        )}

        {envStatus.cloudConfigured && !user && status !== 'loading' && (
          <div className="flex items-center justify-between rounded-lg border border-line bg-surface p-5 text-sm">
            <div>
              <div className="font-medium text-ink">Not signed in to a cloud account</div>
              <p className="text-xs text-subtle">Sign in to sync projects across devices or continue using Guest local projects.</p>
            </div>
            <Button asChild>
              <Link href="/login">Sign In</Link>
            </Button>
          </div>
        )}

        {user && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <form onSubmit={handleSaveProfile} className="space-y-4 rounded-lg border border-line bg-surface p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <User className="h-4 w-4 text-brand" />
                <span>Account Identity</span>
              </div>

              <div className="space-y-1 text-xs">
                <div className="text-subtle">Email</div>
                <div className="flex items-center justify-between gap-2 font-medium text-ink">
                  <span className="truncate">{user.email}</span>
                  <span className="inline-flex items-center gap-1 rounded border border-line px-2 py-0.5 text-[11px]">
                    {user.emailVerified ? (
                      <>
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Verified
                      </>
                    ) : (
                      'Unverified'
                    )}
                  </span>
                </div>
              </div>

              {!user.emailVerified && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full text-xs"
                  onClick={async () => {
                    const r = await sendVerificationEmail();
                    setMessage(r.ok ? 'Verification email sent.' : r.error || 'Failed to resend email.');
                  }}
                >
                  <Mail className="mr-1.5 h-3.5 w-3.5" /> Resend Verification Email
                </Button>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="acct-display-name" className="text-xs">
                  Display name
                </Label>
                <Input
                  id="acct-display-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="h-9 text-xs"
                  required
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm" disabled={saving}>
                  {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                  Save Profile
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    if (!user.email) return;
                    const r = await requestPasswordReset(user.email);
                    setMessage(r.ok ? 'Password reset instructions sent if eligible.' : r.error || 'Reset failed.');
                  }}
                >
                  Reset Password
                </Button>
              </div>

              {message && (
                <div role="status" className="rounded border border-line bg-raised p-2.5 text-xs text-ink">
                  {message}
                </div>
              )}
            </form>

            <div className="space-y-4 rounded-lg border border-line bg-surface p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Cloud className="h-4 w-4 text-brand" />
                  <span>Personal Cloud Workspace</span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => void refreshAccountWorkspace()}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </Button>
              </div>

              {workspace ? (
                <div className="space-y-2.5 text-xs">
                  <div>
                    <span className="text-subtle">Workspace: </span>
                    <span className="font-medium text-ink">{workspace.name}</span>
                  </div>
                  <div>
                    <span className="text-subtle">Cloud quota usage: </span>
                    <span className="font-medium text-ink">
                      {formatBytes(cloudUsed)} / {formatBytes(cloudQuota)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="rounded border border-line bg-raised p-2">
                      <div className="text-[11px] text-subtle">Project revisions</div>
                      <div className="font-semibold text-ink">{formatBytes(workspace.usedRevisionBytes)}</div>
                    </div>
                    <div className="rounded border border-line bg-raised p-2">
                      <div className="text-[11px] text-subtle">Private assets</div>
                      <div className="font-semibold text-ink">{formatBytes(workspace.usedAssetBytes)}</div>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-subtle">
                  Cloud workspace metadata becomes available once server configuration is active and connected.
                </p>
              )}

              <div className="border-t border-line pt-3 text-xs">
                <div className="mb-1 flex items-center gap-1.5 font-medium text-ink">
                  <HardDrive className="h-3.5 w-3.5 text-subtle" />
                  <span>Browser Origin Storage Estimate</span>
                </div>
                <div className="text-subtle">
                  {localEstimate.usageBytes !== null
                    ? `${formatBytes(localEstimate.usageBytes)} used${localEstimate.quotaBytes ? ` of ${formatBytes(localEstimate.quotaBytes)} browser origin quota` : ''}`
                    : 'Browser storage estimate unavailable'}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
