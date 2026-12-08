'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, Loader2, ShieldAlert } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/features/auth/auth-provider';

interface AuthDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function AuthDialog({ open, onOpenChange }: AuthDialogProps) {
  const { toast } = useToast();
  const {
    status,
    envStatus,
    user,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    signOutAccount,
  } = useAuth();

  const [isLoading, setIsLoading] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const cloudUnavailable = status === 'configurationUnavailable' || !envStatus.cloudConfigured;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    const res = await signInWithEmail(loginEmail, loginPassword);
    setIsLoading(false);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Sign in failed', description: res.error });
      return;
    }
    toast({ title: 'Signed in', description: 'Cloud workspace session is active.' });
    onOpenChange(false);
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    const res = await signUpWithEmail(signupEmail, signupPassword, signupName);
    setIsLoading(false);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Sign up failed', description: res.error });
      return;
    }
    toast({
      title: 'Account created',
      description: res.needsVerification ? 'Check your email for verification link.' : 'Cloud workspace ready.',
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>CanvasCraft Cloud Account</DialogTitle>
          <DialogDescription>
            Local editing remains active as Guest. Sign in only when you want private cloud backup and cross-device sync.
          </DialogDescription>
        </DialogHeader>

        {user ? (
          <div className="space-y-4 pt-2 text-xs">
            <div className="rounded-md border border-line bg-raised p-3">
              <div className="font-medium text-ink">{user.displayName}</div>
              <div className="text-subtle">{user.email}</div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <Button variant="outline" size="sm" asChild onClick={() => onOpenChange(false)}>
                <Link href="/account">Account Settings</Link>
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={async () => {
                  await signOutAccount();
                  onOpenChange(false);
                }}
              >
                Sign Out
              </Button>
            </div>
          </div>
        ) : cloudUnavailable ? (
          <div className="space-y-4 pt-2">
            <div className="flex items-start gap-2 rounded-md border border-line bg-raised p-3 text-xs text-ink">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="space-y-1">
                <div className="font-medium">Cloud authentication is not configured</div>
                <p className="text-subtle">
                  Missing public Firebase config keys. You can continue creating, saving, and exporting websites locally as Guest.
                </p>
              </div>
            </div>
            <Button type="button" className="w-full" onClick={() => onOpenChange(false)}>
              Continue as Guest
            </Button>
          </div>
        ) : (
          <Tabs defaultValue="login" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Login</TabsTrigger>
              <TabsTrigger value="signup">Sign Up</TabsTrigger>
            </TabsList>

            <TabsContent value="login">
              <form onSubmit={handleLogin} className="space-y-3 pt-3">
                <div className="space-y-1.5">
                  <Label htmlFor="dialog-login-email" className="text-xs">
                    Email
                  </Label>
                  <Input
                    id="dialog-login-email"
                    type="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="dialog-login-password" className="text-xs">
                      Password
                    </Label>
                    <Link
                      href="/forgot-password"
                      className="text-[11px] text-brand hover:underline"
                      onClick={() => onOpenChange(false)}
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Input
                      id="dialog-login-password"
                      type={showPass ? 'text' : 'password'}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      required
                      className="pr-10"
                    />
                    <button
                      type="button"
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-2.5 top-2.5 text-subtle"
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Sign In
                </Button>
                {envStatus.googleAuthEnabled && (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={isLoading}
                    onClick={async () => {
                      setIsLoading(true);
                      const r = await signInWithGoogle();
                      setIsLoading(false);
                      if (r.ok) onOpenChange(false);
                    }}
                  >
                    Continue with Google
                  </Button>
                )}
              </form>
            </TabsContent>

            <TabsContent value="signup">
              <form onSubmit={handleSignup} className="space-y-3 pt-3">
                <div className="space-y-1.5">
                  <Label htmlFor="dialog-signup-name" className="text-xs">
                    Display Name
                  </Label>
                  <Input
                    id="dialog-signup-name"
                    type="text"
                    value={signupName}
                    onChange={(e) => setSignupName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dialog-signup-email" className="text-xs">
                    Email
                  </Label>
                  <Input
                    id="dialog-signup-email"
                    type="email"
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dialog-signup-password" className="text-xs">
                    Password (min 6 characters)
                  </Label>
                  <Input
                    id="dialog-signup-password"
                    type={showPass ? 'text' : 'password'}
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Create Account
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}
