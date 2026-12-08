'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
  ShieldAlert,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Icons } from '@/components/icons';
import { useAuth } from './auth-provider';

export type AuthScreenMode = 'login' | 'signup' | 'forgot-password' | 'verify-email';

export function AuthFormCard({ mode }: { mode: AuthScreenMode }) {
  const router = useRouter();
  const {
    status,
    envStatus,
    user,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    requestPasswordReset,
    sendVerificationEmail,
    reloadSessionUser,
    signOutAccount,
  } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'error' | 'info' | 'success'; text: string } | null>(null);

  const cloudUnavailable = status === 'configurationUnavailable' || !envStatus.cloudConfigured;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (mode === 'forgot-password') {
      if (!email.trim()) {
        setFeedback({ kind: 'error', text: 'Enter your email address.' });
        return;
      }
      setSubmitting(true);
      const res = await requestPasswordReset(email);
      setSubmitting(false);
      if (res.ok) {
        setFeedback({
          kind: 'success',
          text: 'If an account matches this email, password reset instructions have been sent.',
        });
      } else {
        setFeedback({ kind: 'error', text: res.error || 'Could not process password reset request.' });
      }
      return;
    }

    if (mode === 'signup') {
      if (password.length < 6) {
        setFeedback({ kind: 'error', text: 'Password must be at least 6 characters.' });
        return;
      }
      if (password !== confirmPassword) {
        setFeedback({ kind: 'error', text: 'Passwords do not match.' });
        return;
      }
      setSubmitting(true);
      const res = await signUpWithEmail(email, password, displayName);
      setSubmitting(false);
      if (!res.ok) {
        setFeedback({ kind: 'error', text: res.error || 'Sign-up failed.' });
        return;
      }
      router.push(res.needsVerification ? '/verify-email' : '/dashboard');
      return;
    }

    if (mode === 'login') {
      setSubmitting(true);
      const res = await signInWithEmail(email, password);
      setSubmitting(false);
      if (!res.ok) {
        setFeedback({ kind: 'error', text: res.error || 'Sign-in failed.' });
        return;
      }
      router.push('/dashboard');
    }
  };

  const handleGoogleSignIn = async () => {
    setFeedback(null);
    setSubmitting(true);
    const res = await signInWithGoogle();
    setSubmitting(false);
    if (!res.ok) {
      setFeedback({ kind: 'error', text: res.error || 'Google sign-in failed.' });
      return;
    }
    router.push('/dashboard');
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md space-y-6 rounded-xl border border-line bg-surface p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
            <Icons.logo className="h-5 w-5 text-brand" />
            <span>CanvasCraft</span>
          </Link>
          <Button variant="ghost" size="sm" className="text-xs" asChild>
            <Link href="/dashboard">Continue as Guest</Link>
          </Button>
        </div>

        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-ink">
            {mode === 'login' && 'Sign in to CanvasCraft'}
            {mode === 'signup' && 'Create your CanvasCraft account'}
            {mode === 'forgot-password' && 'Reset your password'}
            {mode === 'verify-email' && 'Verify your email address'}
          </h1>
          <p className="text-xs text-subtle">
            {mode === 'login' && 'Access synced cloud projects across devices or keep working locally as Guest.'}
            {mode === 'signup' && 'Enable private cloud workspaces, asset backup, and cross-device project sync.'}
            {mode === 'forgot-password' && 'Enter your account email to receive reset instructions.'}
            {mode === 'verify-email' && 'Confirm your inbox verification link to finish securing your account.'}
          </p>
        </div>

        {cloudUnavailable && (
          <div className="flex items-start gap-2.5 rounded-lg border border-line bg-raised p-3 text-xs text-ink">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="space-y-1">
              <div className="font-medium">Cloud authentication is unavailable in this environment</div>
              <p className="text-subtle">
                Public Firebase credentials are not configured. CanvasCraft local-first editing, IndexedDB storage, and website exports continue working normally without an account.
              </p>
            </div>
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-line bg-raised p-3 text-xs text-ink"
          >
            {feedback.kind === 'error' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {mode === 'verify-email' ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-line bg-raised p-4 text-xs text-subtle">
              <div className="mb-1 flex items-center gap-1.5 font-medium text-ink">
                <MailCheck className="h-4 w-4 text-brand" />
                <span>{user ? `Signed in as ${user.email}` : 'Not currently signed in'}</span>
              </div>
              <p>
                {user?.emailVerified
                  ? 'Your email address is verified. You can proceed to your dashboard.'
                  : 'Open the verification link sent to your email address, then click Refresh Status below.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                className="flex-1"
                disabled={!user || submitting}
                onClick={async () => {
                  setSubmitting(true);
                  await reloadSessionUser();
                  setSubmitting(false);
                }}
              >
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Refresh Status
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!user || submitting}
                onClick={async () => {
                  setSubmitting(true);
                  const r = await sendVerificationEmail();
                  setSubmitting(false);
                  setFeedback(
                    r.ok
                      ? { kind: 'success', text: 'Verification email sent.' }
                      : { kind: 'error', text: r.error || 'Could not resend email.' }
                  );
                }}
              >
                Resend Email
              </Button>
            </div>
            <div className="flex items-center justify-between text-xs text-subtle">
              <Link href="/dashboard" className="font-medium text-brand hover:underline">
                Open Dashboard
              </Link>
              {user && (
                <button
                  type="button"
                  onClick={() => void signOutAccount()}
                  className="text-subtle hover:text-ink"
                >
                  Sign out
                </button>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div className="space-y-1.5">
                <Label htmlFor="auth-display-name" className="text-xs">
                  Display name
                </Label>
                <Input
                  id="auth-display-name"
                  type="text"
                  autoComplete="name"
                  placeholder="Alex Rivera"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  disabled={cloudUnavailable || submitting}
                  required
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="auth-email" className="text-xs">
                Email address
              </Label>
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={cloudUnavailable || submitting}
                required
              />
            </div>

            {mode !== 'forgot-password' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="auth-password" className="text-xs">
                    Password
                  </Label>
                  {mode === 'login' && (
                    <Link href="/forgot-password" className="text-[11px] text-brand hover:underline">
                      Forgot password?
                    </Link>
                  )}
                </div>
                <div className="relative">
                  <Input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={cloudUnavailable || submitting}
                    required
                    className="pr-10"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-2.5 text-subtle hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'signup' && (
              <div className="space-y-1.5">
                <Label htmlFor="auth-confirm-password" className="text-xs">
                  Confirm password
                </Label>
                <Input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={cloudUnavailable || submitting}
                  required
                />
              </div>
            )}

            <Button type="submit" className="w-full" disabled={cloudUnavailable || submitting}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {mode === 'login' && 'Sign In'}
              {mode === 'signup' && 'Create Account'}
              {mode === 'forgot-password' && 'Send Reset Link'}
            </Button>

            {envStatus.googleAuthEnabled && (mode === 'login' || mode === 'signup') && (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={cloudUnavailable || submitting}
                onClick={handleGoogleSignIn}
              >
                Continue with Google
              </Button>
            )}
          </form>
        )}

        <div className="border-t border-line pt-4 text-center text-xs text-subtle">
          {mode === 'login' && (
            <>
              New to CanvasCraft?{' '}
              <Link href="/signup" className="font-medium text-brand hover:underline">
                Create an account
              </Link>
            </>
          )}
          {mode === 'signup' && (
            <>
              Already have an account?{' '}
              <Link href="/login" className="font-medium text-brand hover:underline">
                Sign in
              </Link>
            </>
          )}
          {mode === 'forgot-password' && (
            <>
              Remembered your password?{' '}
              <Link href="/login" className="font-medium text-brand hover:underline">
                Back to sign in
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
