'use client';

import { useEffect } from 'react';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[CanvasCraft] Route error:', error);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-ground p-6">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-8 text-center">
        <h1 className="text-[20px] font-semibold text-ink">Something broke on this screen</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-subtle">
          Your saved sites are untouched. Retry the screen, or return to the dashboard.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="h-9 rounded-md bg-ink px-4 text-[13px] font-medium text-white"
          >
            Try again
          </button>
          <a href="/dashboard" className="flex h-9 items-center rounded-md border border-line px-4 text-[13px] text-ink">
            Go to dashboard
          </a>
        </div>
      </div>
    </main>
  );
}
