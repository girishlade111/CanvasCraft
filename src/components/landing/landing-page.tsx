"use client";

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  Download,
  FileCode2,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Icons } from '@/components/icons';
import { Reveal } from './reveal';
import { BlocksLibraryStage, HeroCanvasStage } from './stageshow-demos';
import {
  LiveStudio,
  ResponsiveBreakpointTile,
  ThemePresetTile,
  WorkflowShowcase,
  WorkspaceDialog,
} from './interactive-studio';

const NAV_LINKS = [
  { href: '#features', label: 'Features' },
  { href: '#studio', label: 'Live Studio' },
  { href: '#workflow', label: 'Workflow' },
  { href: '#export', label: 'Export' },
];

function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ground/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-[var(--page-x)]">
        <Link href="/" className="inline-flex items-center gap-2.5 text-ink">
          <Icons.logo className="h-6 w-6 text-brand" />
          <span className="text-[15px] font-semibold tracking-tight">CanvasCraft</span>
        </Link>

        <nav className="hidden items-center gap-7 md:flex" aria-label="Primary navigation">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-[13.5px] font-medium text-subtle transition-colors hover:text-ink"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <Link
            href="/editor"
            className="inline-flex h-9 items-center px-3 text-[13.5px] font-medium text-subtle transition-colors hover:text-ink"
          >
            Sign in
          </Link>
          <Link
            href="/editor"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink px-4 text-[13.5px] font-medium text-white transition-colors hover:bg-brand"
          >
            <span>Open editor</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface text-ink md:hidden"
        >
          {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      {menuOpen && (
        <div className="border-t border-line bg-surface px-[var(--page-x)] py-4 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="flex h-11 items-center rounded-lg px-3 text-[14px] font-medium text-ink hover:bg-raised"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="mt-3 flex flex-col gap-2 border-t border-rule pt-3">
            <Link
              href="/editor"
              onClick={() => setMenuOpen(false)}
              className="flex h-11 items-center justify-center rounded-lg border border-line bg-surface text-[14px] font-medium text-ink"
            >
              Sign in
            </Link>
            <Link
              href="/editor"
              onClick={() => setMenuOpen(false)}
              className="flex h-11 items-center justify-center gap-2 rounded-lg bg-ink text-[14px] font-medium text-white"
            >
              <span>Open the editor</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

function SectionHeading({
  children,
  light = false,
}: {
  children: React.ReactNode;
  light?: boolean;
}) {
  return (
    <h2
      className={`text-[clamp(28px,3.2vw,42px)] font-semibold leading-[1.12] tracking-[-0.03em] ${
        light ? 'text-[#f4f6f8]' : 'text-ink'
      }`}
    >
      {children}
    </h2>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-ground text-ink">
      <SiteHeader />

      <main>
        {/* Hero Section */}
        <section className="mx-auto max-w-[1280px] px-[var(--page-x)] pb-16 pt-10 md:pb-24 md:pt-16">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-5">
              <h1
                className="rise text-[clamp(38px,4.5vw,58px)] font-semibold leading-[1.04] tracking-[-0.035em] text-ink"
                style={{ '--rise-delay': '40ms' } as React.CSSProperties}
              >
                Build websites.
                <br />
                Skip the code.
              </h1>
              <p
                className="rise mt-5 max-w-[46ch] text-[16.5px] leading-[1.55] text-subtle"
                style={{ '--rise-delay': '100ms' } as React.CSSProperties}
              >
                CanvasCraft is a visual website builder for the modern web. Arrange blocks on a live canvas, tune spacing and type tokens in real time, and ship clean markup.
              </p>

              <div
                className="rise mt-7 flex flex-wrap items-center gap-4"
                style={{ '--rise-delay': '160ms' } as React.CSSProperties}
              >
                <Link
                  href="/editor"
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-ink px-5 text-[14px] font-medium text-white transition-colors hover:bg-brand"
                >
                  <span>Open the editor</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="#studio"
                  className="inline-flex h-11 items-center rounded-lg border border-line bg-surface px-5 text-[14px] font-medium text-ink transition-colors hover:border-control hover:bg-raised"
                >
                  Try live studio
                </Link>
              </div>

              <ul
                className="rise mt-8 grid grid-cols-1 gap-2.5 border-t border-line pt-6 text-[13.5px] text-subtle sm:grid-cols-3 lg:grid-cols-1"
                style={{ '--rise-delay': '220ms' } as React.CSSProperties}
              >
                {[
                  '36+ editable layout, content, and conversion blocks',
                  'AI template generation from a single sentence',
                  'Standalone HTML, CSS, and Next.js ZIP export',
                ].map((point) => (
                  <li key={point} className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div
              className="rise lg:col-span-7"
              style={{ '--rise-delay': '180ms' } as React.CSSProperties}
            >
              <HeroCanvasStage />
            </div>
          </div>
        </section>

        {/* Capabilities Bento Section */}
        <section id="features" className="border-t border-line bg-surface py-20 lg:py-28">
          <div className="mx-auto max-w-[1280px] px-[var(--page-x)]">
            <Reveal className="max-w-[640px]">
              <SectionHeading>
                Everything a visual builder needs, without the bloat.
              </SectionHeading>
              <p className="mt-4 text-[16px] leading-[1.6] text-subtle">
                Build directly on semantic blocks, test responsive breakpoints side by side, and export clean project files you actually control.
              </p>
            </Reveal>

            <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-6 lg:grid-cols-12">
              {/* Tile 1: Hero UI Stage (Span 7) */}
              <Reveal className="flex flex-col justify-between rounded-2xl border border-line bg-ground p-6 md:col-span-6 lg:col-span-7">
                <div>
                  <h3 className="text-[20px] font-semibold tracking-tight text-ink">
                    Drop production blocks straight onto the canvas.
                  </h3>
                  <p className="mt-2 max-w-[48ch] text-[14.5px] leading-[1.55] text-subtle">
                    Pick from Structure, Content, Conversion, and Business blocks including Hero, Pricing, Forms, Carousels, and Raw HTML embeds.
                  </p>
                </div>
                <div className="mt-6">
                  <BlocksLibraryStage />
                </div>
              </Reveal>

              {/* Tile 2: Dark Export File Tree Contrast Tile (Span 5) */}
              <Reveal
                delay={60}
                className="flex flex-col justify-between rounded-2xl border border-[#27323f] bg-[#0f1419] p-6 text-[#f4f6f8] md:col-span-6 lg:col-span-5"
              >
                <div>
                  <h3 className="text-[20px] font-semibold tracking-tight text-[#f4f6f8]">
                    Clean code output you own completely.
                  </h3>
                  <p className="mt-2 text-[14.5px] leading-[1.55] text-[#9aa5b1]">
                    Download a complete static HTML and CSS bundle or a Next.js App Router archive in one click. No proprietary runtime required.
                  </p>
                </div>

                <div className="mt-6 rounded-xl border border-[#27323f] bg-[#161d24] p-4">
                  <div className="mb-3 flex items-center justify-between border-b border-[#27323f] pb-2.5">
                    <span className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#f4f6f8]">
                      <FileCode2 className="h-4 w-4 text-[#67c3d9]" aria-hidden="true" />
                      <span>site-export.zip</span>
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-[#1d2630] px-2 py-0.5 text-[11px] text-[#9aa5b1]">
                      <Download className="h-3 w-3" aria-hidden="true" />
                      <span>Ready</span>
                    </span>
                  </div>
                  <div className="space-y-2">
                    {[
                      ['index.html', '2.4 KB', 'Semantic HTML5'],
                      ['styles.css', '1.1 KB', 'Scoped CSS tokens'],
                      ['app/page.tsx', '1.8 KB', 'Next.js App Router'],
                    ].map(([file, size, note]) => (
                      <div
                        key={file}
                        className="flex items-center justify-between rounded-lg bg-[#0f1419] px-3 py-2"
                      >
                        <div>
                          <div className="ui-mono text-[12px] font-medium text-[#f4f6f8]">{file}</div>
                          <div className="text-[11px] text-[#9aa5b1]">{note}</div>
                        </div>
                        <span className="ui-mono text-[11.5px] text-[#67c3d9]">{size}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </Reveal>

              {/* Tile 3: Responsive Breakpoints (Span 4) */}
              <Reveal delay={80} className="flex flex-col justify-between rounded-2xl border border-line bg-ground p-6 md:col-span-3 lg:col-span-4">
                <div>
                  <h3 className="text-[18px] font-semibold tracking-tight text-ink">
                    Preview every viewport width.
                  </h3>
                  <p className="mt-1.5 text-[14px] leading-[1.55] text-subtle">
                    Switch between desktop, tablet, and phone widths and apply per-breakpoint overrides.
                  </p>
                </div>
                <ResponsiveBreakpointTile />
              </Reveal>

              {/* Tile 4: Theme Presets (Span 4) */}
              <Reveal delay={120} className="flex flex-col justify-between rounded-2xl border border-line bg-ground p-6 md:col-span-3 lg:col-span-4">
                <div>
                  <h3 className="text-[18px] font-semibold tracking-tight text-ink">
                    Global theme presets.
                  </h3>
                  <p className="mt-1.5 text-[14px] leading-[1.55] text-subtle">
                    Update colours, surface contrast, typography, and corner radii across every page at once.
                  </p>
                </div>
                <ThemePresetTile />
              </Reveal>

              {/* Tile 5: Built-in Site Auditor (Span 4) */}
              <Reveal delay={160} className="flex flex-col justify-between rounded-2xl border border-line bg-ground p-6 md:col-span-6 lg:col-span-4">
                <div>
                  <h3 className="text-[18px] font-semibold tracking-tight text-ink">
                    Built-in pre-publish audit.
                  </h3>
                  <p className="mt-1.5 text-[14px] leading-[1.55] text-subtle">
                    Catch missing meta descriptions, alt text, and contrast issues right inside the editor.
                  </p>
                </div>

                <div data-ui className="mt-5 space-y-2 rounded-xl border border-line bg-surface p-3.5">
                  <div className="mb-1 flex items-center justify-between text-[12px] font-medium text-ink">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4 text-brand" aria-hidden="true" />
                      <span>Site Tester</span>
                    </span>
                    <span className="rounded bg-[var(--positive-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--positive)]">
                      Passed
                    </span>
                  </div>
                  {[
                    'Text contrast meets 4.5:1 ratio',
                    'Page title and meta description set',
                    'Image blocks include alt text',
                    'Mobile layout verified at 390px',
                  ].map((item) => (
                    <div
                      key={item}
                      className="flex items-center gap-2 rounded-md bg-raised px-2.5 py-2 text-[12px] text-ink"
                    >
                      <Check className="h-3.5 w-3.5 shrink-0 text-[var(--positive)]" aria-hidden="true" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* Interactive Live Studio Section */}
        <section id="studio" className="border-t border-line bg-ground py-20 lg:py-28">
          <div className="mx-auto max-w-[1280px] px-[var(--page-x)]">
            <Reveal className="max-w-[640px]">
              <SectionHeading>Tune every block live on the canvas.</SectionHeading>
              <p className="mt-4 text-[16px] leading-[1.6] text-subtle">
                Select any block, edit its text inline, adjust width, padding, and radius, or add new components. Everything updates immediately.
              </p>
            </Reveal>

            <Reveal delay={80} className="mt-10">
              <LiveStudio />
            </Reveal>
          </div>
        </section>

        {/* Dark Studio Workflow Section */}
        <section id="workflow" className="bg-[#0f1419] py-20 text-[#f4f6f8] lg:py-28">
          <div className="mx-auto max-w-[1280px] px-[var(--page-x)]">
            <Reveal className="max-w-[640px]">
              <SectionHeading light>From first prompt to published URL.</SectionHeading>
              <p className="mt-4 text-[16px] leading-[1.6] text-[#9aa5b1]">
                Start with an AI-generated page structure or an empty canvas, refine every nested layer visually, and export production code.
              </p>
            </Reveal>

            <Reveal delay={80} className="mt-12">
              <WorkflowShowcase />
            </Reveal>
          </div>
        </section>

        {/* Final Workspace Conversion Band */}
        <section className="bg-brand py-20 text-white lg:py-24">
          <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-center gap-12 px-[var(--page-x)] md:grid-cols-12">
            <div className="md:col-span-6 lg:col-span-7">
              <h2 className="text-[clamp(40px,5.2vw,68px)] font-semibold leading-[0.98] tracking-[-0.035em] text-white">
                Your site
                <br />
                starts here.
              </h2>
              <p className="mt-5 max-w-[44ch] text-[17px] leading-[1.55] text-white/85">
                Open the editor with your workspace name ready. Start with a clean canvas or generate an initial layout from a prompt.
              </p>

              <ul className="mt-7 space-y-2.5 text-[14.5px] text-white/90">
                {[
                  'No local setup or build tooling required to start',
                  'Save projects in your browser or sign in to sync',
                  'Export clean HTML, CSS, or Next.js source anytime',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 shrink-0 text-white" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="md:col-span-6 md:flex md:justify-end lg:col-span-5">
              <WorkspaceDialog />
            </div>
          </div>
        </section>
      </main>

      {/* Studio Footer */}
      <footer className="border-t border-line bg-ground py-12">
        <div className="mx-auto flex max-w-[1280px] flex-col justify-between gap-8 px-[var(--page-x)] sm:flex-row sm:items-center">
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5 text-ink">
              <Icons.logo className="h-5 w-5 text-brand" />
              <span className="text-[14.5px] font-semibold tracking-tight">CanvasCraft</span>
            </Link>
            <p className="mt-2 text-[13px] text-subtle">
              Visual website builder by{' '}
              <a
                href="https://ladestack.in"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-ink underline decoration-control underline-offset-4 hover:decoration-brand"
              >
                Ladestack
              </a>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-[13.5px] text-subtle">
            <Link href="#features" className="transition-colors hover:text-ink">
              Features
            </Link>
            <Link href="#studio" className="transition-colors hover:text-ink">
              Live Studio
            </Link>
            <Link href="#workflow" className="transition-colors hover:text-ink">
              Workflow
            </Link>
            <Link href="/editor" className="font-medium text-ink transition-colors hover:text-brand">
              Open editor
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
