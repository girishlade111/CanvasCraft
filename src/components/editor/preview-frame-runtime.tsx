"use client";

import { useEffect, useState } from 'react';
import BlockRenderer from '@/components/editor/block-renderer';
import { findPage } from '@/lib/editor-data';
import { sanitizeCssColor, sanitizeCssValue } from '@/lib/sanitize';
import { ProjectStylesheet } from '@/editor/styles/css-generation/ProjectStylesheet';
import { getEffectivePageBlocks } from '@/editor/components/component-resolver';
import type { ProductItem, SiteMember, SiteProject } from '@/lib/editor-types';

interface PreviewSyncPayload {
  type: 'CC_PREVIEW_SYNC';
  sessionId: string;
  project: SiteProject;
  pageId: string;
  variant: 'A' | 'B';
  lang: string;
}

export function PreviewFrameRuntime() {
  const [sessionId, setSessionId] = useState('');
  const [sync, setSync] = useState<Omit<PreviewSyncPayload, 'type' | 'sessionId'> | null>(null);
  const [cart, setCart] = useState<{ product: ProductItem; variant?: string; qty: number }[]>([]);
  const [member, setMember] = useState<SiteMember | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const token = new URLSearchParams(window.location.search).get('session') || '';
    setSessionId(token);

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as Partial<PreviewSyncPayload> | null;
      if (!data || data.type !== 'CC_PREVIEW_SYNC') return;
      if (token && data.sessionId !== token) return;
      if (!data.project || !data.pageId) return;
      setSync({
        project: data.project,
        pageId: data.pageId,
        variant: data.variant === 'B' ? 'B' : 'A',
        lang: data.lang || data.project.languages?.defaultLang || 'en',
      });
    };

    window.addEventListener('message', onMessage);
    if (token && window.parent && window.parent !== window) {
      window.parent.postMessage(
        { type: 'CC_PREVIEW_READY', sessionId: token },
        window.location.origin
      );
    }
    return () => window.removeEventListener('message', onMessage);
  }, []);

  if (!sync) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-neutral-50 text-[12px] text-neutral-500">
        Loading responsive preview...
      </div>
    );
  }

  const { project, pageId, variant, lang } = sync;
  const page = findPage(project, pageId);
  const blocks = getEffectivePageBlocks(project, page, variant);

  const navigate = (url: string) => {
    if (url.startsWith('#')) {
      document.getElementById(url.slice(1))?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const clean = url.replace(/^\//, '').replace(/\.html$/, '').split('#')[0] || 'index';
    const target = project.pages.find((c) => c.slug === clean);
    if (target) {
      setSync((prev) => (prev ? { ...prev, pageId: target.id } : prev));
      if (window.parent && window.parent !== window && sessionId) {
        window.parent.postMessage(
          { type: 'CC_PREVIEW_PAGE_CHANGE', sessionId, pageId: target.id },
          window.location.origin
        );
      }
      window.scrollTo({ top: 0 });
    }
  };

  const addToCart = (product: ProductItem, itemVariant?: string) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id && i.variant === itemVariant);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { product, variant: itemVariant, qty: 1 }];
    });
  };

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);

  return (
    <div
      className="cc-preview-root min-h-screen overflow-x-clip"
      style={{
        background: sanitizeCssColor(project.theme.background, '#ffffff'),
        color: sanitizeCssColor(project.theme.text, '#131416'),
        fontFamily: sanitizeCssValue(project.theme.font, 'Inter'),
      }}
    >
      <ProjectStylesheet
        project={project}
        blocks={blocks}
        scopeSelector=".cc-preview-root"
        includeForcedStates={false}
        useMediaQueries={true}
      />
      {blocks.map((block) => (
        <BlockRenderer
          key={block.id}
          block={block}
          theme={project.theme}
          project={project}
          device="desktop"
          lang={lang}
          mode="site"
          sandbox={true}
          useMediaQueries={true}
          onNavigate={navigate}
          onAddToCart={addToCart}
          cartCount={cartCount}
          memberSession={member}
          onMemberAuth={setMember}
        />
      ))}
    </div>
  );
}
