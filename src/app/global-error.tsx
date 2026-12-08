'use client';

import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[CanvasCraft] Global error:', error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', background: '#f5f3ee', color: '#171615' }}>
        <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
          <div style={{ maxWidth: 420, textAlign: 'center' }}>
            <h1 style={{ fontSize: 20, fontWeight: 600 }}>CanvasCraft failed to start</h1>
            <p style={{ marginTop: 8, fontSize: 14, lineHeight: 1.6, opacity: 0.7 }}>
              Your browser-stored projects were not changed. Reload the page to try again.
            </p>
            <button
              type="button"
              onClick={reset}
              style={{ marginTop: 20, height: 36, padding: '0 16px', borderRadius: 8, border: 0, background: '#171615', color: '#fff', fontSize: 13 }}
            >
              Reload
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
