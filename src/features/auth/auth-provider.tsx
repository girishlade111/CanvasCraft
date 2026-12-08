'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { AccountProfile, WorkspaceRecord } from '@/lib/cloud-types';
import { getClientEnvStatus, type ClientEnvStatus } from '@/lib/env/client-env';
import { clearAllBlobObjectUrls } from '@/features/assets/asset-resolver';

export type AuthStatus =
  | 'loading'
  | 'unauthenticated'
  | 'authenticated'
  | 'verificationRequired'
  | 'configurationUnavailable'
  | 'authenticationError';

export interface AuthUserSummary {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  needsVerification?: boolean;
}

export interface AuthContextValue {
  status: AuthStatus;
  envStatus: ClientEnvStatus;
  user: AuthUserSummary | null;
  account: AccountProfile | null;
  workspace: WorkspaceRecord | null;
  errorMessage: string | null;
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  signUpWithEmail: (email: string, password: string, displayName?: string) => Promise<AuthActionResult>;
  signInWithGoogle: () => Promise<AuthActionResult>;
  signOutAccount: () => Promise<void>;
  sendVerificationEmail: () => Promise<AuthActionResult>;
  requestPasswordReset: (email: string) => Promise<AuthActionResult>;
  reloadSessionUser: () => Promise<void>;
  refreshAccountWorkspace: () => Promise<void>;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const ACCOUNT_SYNC_CHANNEL = 'canvascraft_account_events';

function mapAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Invalid email or password.';
    case 'auth/email-already-in-use':
      return 'Unable to complete registration with that email. Try signing in or resetting your password.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait briefly before trying again.';
    case 'auth/network-request-failed':
      return 'Network unavailable. You can keep editing offline in local mode.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window closed before completion.';
    default:
      return err instanceof Error ? err.message : 'Authentication request failed.';
  }
}

async function loadFirebaseClientSdk(env: ClientEnvStatus) {
  if (!env.cloudConfigured || !env.config) {
    throw new Error('Cloud authentication environment variables are not configured.');
  }
  const [{ initializeApp, getApps, getApp }, { getAuth, connectAuthEmulator }] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
  ]);
  const appName = 'canvascraft-client';
  const existing = getApps().find((a) => a.name === appName);
  const app = existing ?? (getApps().length === 0 ? initializeApp(env.config, appName) : getApp(appName).name === appName ? getApp(appName) : initializeApp(env.config, appName));
  const auth = getAuth(app);
  if (env.authEmulatorHost && typeof window !== 'undefined') {
    const win = window as unknown as Record<string, boolean>;
    if (!win.__ccAuthEmulatorConnected) {
      connectAuthEmulator(auth, `http://${env.authEmulatorHost}`, { disableWarnings: true });
      win.__ccAuthEmulatorConnected = true;
    }
  }
  return auth;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const envStatus = useMemo(() => getClientEnvStatus(), []);
  const [status, setStatus] = useState<AuthStatus>(() =>
    envStatus.cloudConfigured ? 'loading' : 'configurationUnavailable'
  );
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceRecord | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const authRef = useRef<import('firebase/auth').Auth | null>(null);
  const prevUidRef = useRef<string | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const fetchAccountRecord = useCallback(async (token: string) => {
    try {
      const resp = await fetch('/api/account', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        account?: AccountProfile;
        workspace?: WorkspaceRecord;
      };
      if (data.account) setAccount(data.account);
      if (data.workspace) setWorkspace(data.workspace);
    } catch {
      /* Offline or server cloud unconfigured; preserve auth summary without crashing */
    }
  }, []);

  const broadcastAccountEvent = useCallback((type: 'account_switched' | 'signed_out', uid: string | null) => {
    try {
      channelRef.current?.postMessage({ type, uid, ts: Date.now() });
    } catch {
      /* ignore channel errors */
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      const ch = new BroadcastChannel(ACCOUNT_SYNC_CHANNEL);
      channelRef.current = ch;
      ch.onmessage = (ev) => {
        const data = ev.data as { type?: string; uid?: string | null } | null;
        if (!data) return;
        if (data.type === 'signed_out') {
          clearAllBlobObjectUrls();
          setAccount(null);
          setWorkspace(null);
        } else if (data.type === 'account_switched' && data.uid && data.uid !== prevUidRef.current) {
          clearAllBlobObjectUrls();
        }
      };
    }
    return () => {
      channelRef.current?.close();
      channelRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!envStatus.cloudConfigured) {
      setStatus('configurationUnavailable');
      setUser(null);
      setAccount(null);
      setWorkspace(null);
      return;
    }

    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    loadFirebaseClientSdk(envStatus)
      .then(async (auth) => {
        if (cancelled) return;
        authRef.current = auth;
        const { onIdTokenChanged } = await import('firebase/auth');
        if (cancelled) return;
        unsubscribe = onIdTokenChanged(
          auth,
          async (fbUser) => {
            if (cancelled) return;
            if (!fbUser) {
              if (prevUidRef.current) {
                clearAllBlobObjectUrls();
                broadcastAccountEvent('signed_out', null);
              }
              prevUidRef.current = null;
              setUser(null);
              setAccount(null);
              setWorkspace(null);
              setStatus('unauthenticated');
              return;
            }

            const prevUid = prevUidRef.current;
            if (prevUid && prevUid !== fbUser.uid) {
              clearAllBlobObjectUrls();
              broadcastAccountEvent('account_switched', fbUser.uid);
            }
            prevUidRef.current = fbUser.uid;

            const summary: AuthUserSummary = {
              uid: fbUser.uid,
              email: fbUser.email || '',
              emailVerified: fbUser.emailVerified,
              displayName: fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'CanvasCraft User'),
            };
            setUser(summary);
            setErrorMessage(null);
            setStatus(fbUser.emailVerified ? 'authenticated' : 'verificationRequired');

            try {
              const token = await fbUser.getIdToken();
              if (!cancelled && token) {
                await fetchAccountRecord(token);
              }
            } catch {
              /* Token fetch failure handled gracefully */
            }
          },
          (err) => {
            if (cancelled) return;
            setErrorMessage(mapAuthError(err));
            setStatus('authenticationError');
          }
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMessage(mapAuthError(err));
        setStatus('configurationUnavailable');
      });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [envStatus, fetchAccountRecord, broadcastAccountEvent]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (!envStatus.cloudConfigured) {
        return { ok: false, error: 'Cloud authentication is not configured. Continue as Guest for local editing.' };
      }
      try {
        const auth = authRef.current ?? (await loadFirebaseClientSdk(envStatus));
        const { signInWithEmailAndPassword } = await import('firebase/auth');
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        return { ok: true, needsVerification: !cred.user.emailVerified };
      } catch (err) {
        const msg = mapAuthError(err);
        setErrorMessage(msg);
        return { ok: false, error: msg };
      }
    },
    [envStatus]
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName?: string): Promise<AuthActionResult> => {
      if (!envStatus.cloudConfigured) {
        return { ok: false, error: 'Cloud sign-up is not configured. Continue as Guest for local editing.' };
      }
      try {
        const auth = authRef.current ?? (await loadFirebaseClientSdk(envStatus));
        const { createUserWithEmailAndPassword, sendEmailVerification, updateProfile } = await import('firebase/auth');
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (displayName?.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 80) }).catch(() => {});
        }
        await sendEmailVerification(cred.user).catch(() => {});
        return { ok: true, needsVerification: !cred.user.emailVerified };
      } catch (err) {
        const msg = mapAuthError(err);
        setErrorMessage(msg);
        return { ok: false, error: msg };
      }
    },
    [envStatus]
  );

  const signInWithGoogle = useCallback(async (): Promise<AuthActionResult> => {
    if (!envStatus.cloudConfigured || !envStatus.googleAuthEnabled) {
      return { ok: false, error: 'Google Sign-In is not enabled for this environment.' };
    }
    try {
      const auth = authRef.current ?? (await loadFirebaseClientSdk(envStatus));
      const { GoogleAuthProvider, signInWithPopup } = await import('firebase/auth');
      await signInWithPopup(auth, new GoogleAuthProvider());
      return { ok: true };
    } catch (err) {
      const msg = mapAuthError(err);
      return { ok: false, error: msg };
    }
  }, [envStatus]);

  const signOutAccount = useCallback(async () => {
    clearAllBlobObjectUrls();
    try {
      if (authRef.current) {
        const { signOut } = await import('firebase/auth');
        await signOut(authRef.current);
      }
    } finally {
      setUser(null);
      setAccount(null);
      setWorkspace(null);
      setStatus(envStatus.cloudConfigured ? 'unauthenticated' : 'configurationUnavailable');
      broadcastAccountEvent('signed_out', null);
    }
  }, [envStatus.cloudConfigured, broadcastAccountEvent]);

  const sendVerificationEmail = useCallback(async (): Promise<AuthActionResult> => {
    if (!authRef.current?.currentUser) {
      return { ok: false, error: 'Sign in first to request a verification email.' };
    }
    try {
      const { sendEmailVerification } = await import('firebase/auth');
      await sendEmailVerification(authRef.current.currentUser);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapAuthError(err) };
    }
  }, []);

  const requestPasswordReset = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      if (!envStatus.cloudConfigured) {
        return { ok: false, error: 'Cloud authentication is not configured.' };
      }
      try {
        const auth = authRef.current ?? (await loadFirebaseClientSdk(envStatus));
        const { sendPasswordResetEmail } = await import('firebase/auth');
        await sendPasswordResetEmail(auth, email.trim());
        // Generic non-enumerating success response
        return { ok: true };
      } catch (err) {
        const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
        if (code === 'auth/user-not-found') {
          // Do not reveal whether the email address is registered
          return { ok: true };
        }
        return { ok: false, error: mapAuthError(err) };
      }
    },
    [envStatus]
  );

  const reloadSessionUser = useCallback(async () => {
    if (!authRef.current?.currentUser) return;
    await authRef.current.currentUser.reload();
    const cur = authRef.current.currentUser;
    setUser({
      uid: cur.uid,
      email: cur.email || '',
      emailVerified: cur.emailVerified,
      displayName: cur.displayName || (cur.email ? cur.email.split('@')[0] : 'CanvasCraft User'),
    });
    setStatus(cur.emailVerified ? 'authenticated' : 'verificationRequired');
    const tok = await cur.getIdToken(true);
    await fetchAccountRecord(tok);
  }, [fetchAccountRecord]);

  const getIdToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    const cur = authRef.current?.currentUser;
    if (!cur) return null;
    try {
      return await cur.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  }, []);

  const refreshAccountWorkspace = useCallback(async () => {
    const tok = await getIdToken(false);
    if (tok) await fetchAccountRecord(tok);
  }, [getIdToken, fetchAccountRecord]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      envStatus,
      user,
      account,
      workspace,
      errorMessage,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      signOutAccount,
      sendVerificationEmail,
      requestPasswordReset,
      reloadSessionUser,
      refreshAccountWorkspace,
      getIdToken,
    }),
    [
      status,
      envStatus,
      user,
      account,
      workspace,
      errorMessage,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      signOutAccount,
      sendVerificationEmail,
      requestPasswordReset,
      reloadSessionUser,
      refreshAccountWorkspace,
      getIdToken,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
