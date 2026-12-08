import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-ground p-6">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-8 text-center">
        <p className="text-[12px] uppercase tracking-[0.16em] text-subtle">404</p>
        <h1 className="mt-2 text-[20px] font-semibold text-ink">This page does not exist</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-subtle">
          The link may be outdated. Your projects are still in this browser.
        </p>
        <Link
          href="/dashboard"
          className="mt-6 inline-flex h-9 items-center rounded-md bg-ink px-4 text-[13px] font-medium text-white"
        >
          Go to dashboard
        </Link>
      </div>
    </main>
  );
}
