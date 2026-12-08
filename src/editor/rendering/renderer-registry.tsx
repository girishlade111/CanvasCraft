"use client";

import React, { useEffect, useRef, useState } from 'react';
import type {
  BlockType,
  EditorComponent,
  PreviewDevice,
  ProductItem,
  RenderMode,
  SiteMember,
  SiteProject,
  SiteTheme,
} from '@/lib/editor-types';
import { applyLanguageToBlock } from '@/lib/translator';
import {
  createRenderPolicyFlags,
  resolveRenderMode,
  type RenderRuntimeContext,
  type TypedBlockRenderProps,
} from './render-contract';
import { resolveBlockStyle } from './style-resolver';
import {
  ColumnsRenderer,
  ContainerRenderer,
  DividerRenderer,
  FooterRenderer,
  GridRenderer,
  HeroRenderer,
  NavbarRenderer,
  PopupRenderer,
  SpacerRenderer,
} from '@/editor/blocks/structure-renderers';
import {
  AccordionRenderer,
  AudioRenderer,
  CarouselRenderer,
  EmbedRenderer,
  GalleryRenderer,
  HeadingRenderer,
  ImageRenderer,
  MapRenderer,
  RichTextRenderer,
  SearchBarRenderer,
  SocialIconsRenderer,
  TableRenderer,
  TabsRenderer,
  TextRenderer,
  VideoRenderer,
} from '@/editor/blocks/content-renderers';
import {
  ButtonRenderer,
  CountdownRenderer,
  FaqRenderer,
  FeaturesRenderer,
  PricingRenderer,
  StatsCounterRenderer,
  TestimonialRenderer,
} from '@/editor/blocks/conversion-renderers';
import {
  BlogFeedRenderer,
  BookingRenderer,
  FormRenderer,
  MemberPortalRenderer,
  NewsletterRenderer,
  ProductGridRenderer,
} from '@/editor/blocks/business-renderers';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyBlockRenderer = React.ComponentType<TypedBlockRenderProps<any>>;

export const BLOCK_RENDERERS: Record<BlockType, AnyBlockRenderer> = {
  Navbar: NavbarRenderer,
  Hero: HeroRenderer,
  Container: ContainerRenderer,
  Grid: GridRenderer,
  Columns: ColumnsRenderer,
  Footer: FooterRenderer,
  Divider: DividerRenderer,
  Spacer: SpacerRenderer,
  Popup: PopupRenderer,
  Heading: HeadingRenderer,
  Text: TextRenderer,
  RichText: RichTextRenderer,
  Image: ImageRenderer,
  Gallery: GalleryRenderer,
  Carousel: CarouselRenderer,
  Video: VideoRenderer,
  Audio: AudioRenderer,
  Tabs: TabsRenderer,
  Accordion: AccordionRenderer,
  Table: TableRenderer,
  Map: MapRenderer,
  SocialIcons: SocialIconsRenderer,
  SearchBar: SearchBarRenderer,
  Embed: EmbedRenderer,
  Button: ButtonRenderer,
  Features: FeaturesRenderer,
  Pricing: PricingRenderer,
  Testimonial: TestimonialRenderer,
  StatsCounter: StatsCounterRenderer,
  Countdown: CountdownRenderer,
  FAQ: FaqRenderer,
  Form: FormRenderer,
  Newsletter: NewsletterRenderer,
  Booking: BookingRenderer,
  ProductGrid: ProductGridRenderer,
  BlogFeed: BlogFeedRenderer,
  MemberPortal: MemberPortalRenderer,
};

export function hasBlockRenderer(type: string): type is BlockType {
  return type in BLOCK_RENDERERS;
}

class BlockErrorBoundary extends React.Component<
  { blockId: string; blockType: string; children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div
          role="alert"
          data-cc-block-error={this.props.blockId}
          style={{
            padding: 16,
            margin: '8px 0',
            borderRadius: 8,
            border: '1px solid rgba(196,36,42,0.35)',
            background: '#fdeced',
            color: '#7f1d1d',
            fontSize: 13,
          }}
        >
          <strong>Block failed to render ({this.props.blockType})</strong>
          <p style={{ margin: '4px 0 0', fontSize: 12 }}>
            Your original block data is untouched. Edit properties or recover from Layers.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

export function UnsupportedBlockFallback({ block }: { block: EditorComponent }) {
  return (
    <div
      role="status"
      data-cc-unsupported-block={block.id}
      style={{
        padding: 16,
        margin: '8px 0',
        borderRadius: 8,
        border: '1px dashed rgba(100,116,139,0.5)',
        background: 'rgba(241,245,249,0.7)',
        fontSize: 13,
      }}
    >
      <strong>Unsupported block type: {String(block.type)}</strong>
      <p style={{ margin: '4px 0 0', fontSize: 12, opacity: 0.75 }}>
        Original data preserved on block {block.id}.
      </p>
    </div>
  );
}

export interface ModularBlockRendererProps {
  block: EditorComponent;
  theme: SiteTheme;
  project?: SiteProject;
  device?: PreviewDevice;
  lang?: string;
  mode?: 'editor' | 'site' | RenderMode;
  sandbox?: boolean;
  selectedId?: string | null;
  onSelectBlock?: (id: string) => void;
  onUpdateBlock?: (id: string, patch: Partial<EditorComponent>) => void;
  onDropInContainer?: (parentId: string, event: React.DragEvent) => void;
  onNavigate?: (url: string) => void;
  onAddToCart?: (product: ProductItem, variantName?: string) => void;
  onOpenCart?: () => void;
  cartCount?: number;
  onTrackEvent?: (type: 'click' | 'conversion', label: string) => void;
  memberSession?: SiteMember | null;
  onMemberAuth?: (member: SiteMember | null) => void;
}

export function ModularBlockRenderer({
  block: rawBlock,
  theme,
  project,
  device = 'desktop',
  lang = 'en',
  mode = 'site',
  sandbox = false,
  selectedId,
  onSelectBlock,
  onUpdateBlock,
  onDropInContainer,
  onNavigate,
  onAddToCart,
  onOpenCart,
  cartCount = 0,
  onTrackEvent,
  memberSession,
  onMemberAuth,
}: ModularBlockRendererProps) {
  const normalizedMode = resolveRenderMode(mode, sandbox);
  const effectiveSandbox = sandbox || normalizedMode === 'preview' || normalizedMode === 'export';
  const block = project ? applyLanguageToBlock(rawBlock, project, lang) : rawBlock;
  const [isVisible, setIsVisible] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const animType = block.animation?.type;
    if (normalizedMode === 'editor' || animType !== 'reveal-scroll' || !rootRef.current) {
      setIsVisible(true);
      return;
    }
    setIsVisible(false);
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setIsVisible(true);
        });
      },
      { threshold: 0.1 }
    );
    io.observe(rootRef.current);
    return () => io.disconnect();
  }, [block.animation?.type, normalizedMode]);

  const resolved = resolveBlockStyle({
    block,
    theme,
    device,
    mode: normalizedMode,
    isVisible,
  });

  const { editable, canPersist } = createRenderPolicyFlags(normalizedMode, effectiveSandbox);

  const ctx: RenderRuntimeContext = {
    theme,
    project,
    device,
    lang,
    mode: normalizedMode,
    sandbox: effectiveSandbox,
    canPersist,
    editable,
    selectedId,
    cartCount,
    memberSession,
    onSelectBlock,
    onUpdateBlock,
    onDropInContainer,
    onNavigate,
    onAddToCart,
    onOpenCart,
    onTrackEvent,
    onMemberAuth,
    renderChild: (child) => (
      <ModularBlockRenderer
        block={child}
        theme={theme}
        project={project}
        device={device}
        lang={lang}
        mode={normalizedMode}
        sandbox={effectiveSandbox}
        selectedId={selectedId}
        onSelectBlock={onSelectBlock}
        onUpdateBlock={onUpdateBlock}
        onDropInContainer={onDropInContainer}
        onNavigate={onNavigate}
        onAddToCart={onAddToCart}
        onOpenCart={onOpenCart}
        cartCount={cartCount}
        onTrackEvent={onTrackEvent}
        memberSession={memberSession}
        onMemberAuth={onMemberAuth}
      />
    ),
  };

  const Renderer = hasBlockRenderer(block.type) ? BLOCK_RENDERERS[block.type] : null;

  return (
    <div ref={rootRef} className={normalizedMode !== 'editor' ? resolved.hoverClass : ''}>
      <BlockErrorBoundary blockId={block.id} blockType={String(block.type)}>
        {Renderer ? (
          <Renderer block={block} props={block.props} resolved={resolved} ctx={ctx} />
        ) : (
          <UnsupportedBlockFallback block={block} />
        )}
      </BlockErrorBoundary>
    </div>
  );
}
