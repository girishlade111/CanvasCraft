"use client";

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Icons } from '@/components/icons';
import { Reveal } from './reveal';
import {
  CommandList,
  ExportResponse,
  GalleryResponse,
  HeroDemo,
  HeroInspector,
  LiveDemo,
  PromptCall,
  TemplateResponse,
  WorkspaceDialog,
} from './fragments';

function SectionHeading({ children }: { children: React.ReactNode }) {
  return <h2 className="text-[clamp(24px,2.6vw,32px)] font-medium leading-[1.2] tracking-[-0.02em] text-ink">{children}</h2>;
}

export default function LandingPage() {
  return (
    <main>
      <section className="relative">
        <div className="mx-auto max-w-[1600px] px-[var(--page-x)]">
          <div className="md:ml-[12%] lg:ml-[27%]">
            <Link href="/" aria-label="CanvasCraft home" className="rise inline-flex pt-14 text-brand">
              <Icons.logo className="h-7 w-7" />
            </Link>
            <div className="mt-[176px] max-w-[560px] md:mt-[204px]">
              <h1 className="rise text-[clamp(40px,4.5vw,56px)] font-medium leading-[1.05] tracking-[-0.03em] text-ink" style={{ '--rise-delay': '80ms' } as React.CSSProperties}>
                Build websites.<br />Skip the code.
              </h1>
              <p className="rise mt-5 text-[16px] leading-[1.5] text-ink" style={{ '--rise-delay': '160ms' } as React.CSSProperties}>
                CanvasCraft is a visual website builder. Drag, drop and ship without writing code.
              </p>
              <div className="rise mt-7 flex flex-wrap items-center gap-4" style={{ '--rise-delay': '240ms' } as React.CSSProperties}>
                <Link href="/dashboard" className="inline-flex h-11 items-center rounded-md bg-ink px-5 text-[14px] font-medium text-white transition-colors hover:bg-brand">
                  Open Studio Dashboard
                </Link>
                <Link href="/editor" className="inline-flex h-11 items-center rounded-md border border-line bg-surface px-5 text-[14px] font-medium text-ink transition-colors hover:bg-raised">
                  Quick Editor
                </Link>
                <Link href="#how" className="inline-flex items-center gap-2 text-[14px] text-ink underline-offset-4 hover:underline">
                  See how it works <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
          <div className="rise mt-16 overflow-hidden pb-2 md:ml-[12%] lg:ml-[27%]" style={{ '--rise-delay': '320ms' } as React.CSSProperties}>
            <HeroDemo />
          </div>
        </div>
        <div className="rise absolute right-[var(--page-x)] top-[190px] hidden w-[340px] lg:block" style={{ '--rise-delay': '400ms' } as React.CSSProperties}>
          <HeroInspector />
        </div>
        <Link href="/dashboard" className="rise absolute right-[var(--page-x)] top-14 text-[14px] text-ink underline-offset-4 hover:underline">
          Dashboard
        </Link>
      </section>

      <section id="commands" className="mx-auto max-w-[1600px] px-[var(--page-x)] py-[120px]">
        <Reveal><SectionHeading>Everything you need, one command away.</SectionHeading></Reveal>
        <Reveal delay={80} className="mt-10"><CommandList /></Reveal>
      </section>

      <section id="editor" className="bg-raised py-[120px]">
        <div className="mx-auto max-w-[1600px] px-[var(--page-x)]">
          <Reveal>
            <SectionHeading>Tune it until it&apos;s right.</SectionHeading>
            <p className="mt-4 max-w-[560px] text-[16px] leading-[1.5] text-ink">
              Every control is live. Click a block, move a slider, and the canvas answers immediately.
            </p>
          </Reveal>
          <Reveal delay={80} className="mx-auto mt-10 max-w-[760px]"><LiveDemo /></Reveal>
          <p className="mx-auto mt-5 max-w-[760px] text-[14px] text-ink">
            The same controls are waiting in the editor when you start a new site.
          </p>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-[1600px] px-[var(--page-x)] py-[120px]">
        <Reveal><SectionHeading>Three steps, one site.</SectionHeading></Reveal>
        <div className="mt-14 space-y-[88px] md:ml-[10%] md:max-w-[560px] lg:ml-[27%]">
          <Reveal>
            <p className="text-[20px] font-medium text-ink">First, describe the page.</p>
            <div className="mt-4"><PromptCall>A calm portfolio for a ceramic studio</PromptCall></div>
            <div className="mt-4 md:ml-14"><TemplateResponse /></div>
          </Reveal>
          <Reveal>
            <p className="text-[20px] font-medium text-ink">Then, shape the details.</p>
            <div className="mt-4"><PromptCall>Add a two-column gallery with captions</PromptCall></div>
            <div className="mt-4 md:ml-14"><GalleryResponse /></div>
          </Reveal>
          <Reveal>
            <p className="text-[20px] font-medium text-ink">Finally, take the code with you.</p>
            <div className="mt-4"><PromptCall>Export as HTML and CSS</PromptCall></div>
            <div className="mt-4 w-full md:ml-8 md:w-[420px] md:max-w-none lg:ml-14 lg:w-[760px]"><ExportResponse /></div>
          </Reveal>
        </div>
      </section>

      <section className="min-h-[520px] bg-brand lg:min-h-[70svh] text-white">
        <div className="mx-auto flex min-h-[520px] max-w-[1600px] lg:min-h-[70svh] flex-col justify-center gap-12 px-[var(--page-x)] py-16 md:flex-row md:items-center">
          <div className="md:w-1/2">
            <h2 className="text-[clamp(56px,7vw,112px)] font-medium leading-[0.92] tracking-[-0.03em]">Your site<br />starts here.</h2>
            <p className="mt-6 max-w-[420px] text-[17px] leading-[1.5] text-white/85">
              Open the editor with your workspace name ready. Start from a blank canvas or a generated template.
            </p>
          </div>
          <div className="md:w-1/2 md:flex md:justify-end"><WorkspaceDialog /></div>
        </div>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 bg-ground px-[var(--page-x)] py-6 text-[13px] text-subtle">
        <span>CanvasCraft — built by <a href="https://ladestack.in" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Ladestack</a></span>
        <Link href="/editor" className="underline underline-offset-4">Open the editor</Link>
      </footer>
    </main>
  );
}
