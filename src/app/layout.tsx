import type { Metadata } from 'next';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';
import { AuthProvider } from '@/features/auth/auth-provider';
import { CloudSyncProvider } from '@/features/cloud-sync/cloud-sync-context';

export const metadata: Metadata = {
  title: 'CanvasCraft: Visual Website Builder',
  description:
    'A visual website builder. Drag production blocks onto the canvas, tune every style token live, generate layouts with AI, and export clean HTML or Next.js code.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="antialiased">
        <AuthProvider>
          <CloudSyncProvider>
            {children}
            <Toaster />
          </CloudSyncProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
