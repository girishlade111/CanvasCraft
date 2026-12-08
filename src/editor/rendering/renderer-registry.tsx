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
import type { StylePseudoState } from '@/editor/styles/types/style-types';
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
import {
  ArticleRenderer,
  AsideRenderer,
  CardRenderer,
  MainContentRenderer,
  ScrollContainerRenderer,
  SectionRenderer,
  SidebarLayoutRenderer,
  SlotRenderer,
  SplitLayoutRenderer,
  StackRenderer,
  StickyContainerRenderer,
} from '@/editor/blocks/extended/layout-renderers';
import {
  AvatarRenderer,
  BadgeRenderer,
  BlockquoteRenderer,
  BulletListRenderer,
  CodeBlockRenderer,
  DefinitionListRenderer,
  HighlightTextRenderer,
  IconRenderer,
  InlineCodeRenderer,
  ProgressBarRenderer,
  StatusIndicatorRenderer,
  TagListRenderer,
  TextLinkRenderer,
} from '@/editor/blocks/extended/typography-renderers';
import {
  BackToTopRenderer,
  BreadcrumbsRenderer,
  DropdownMenuRenderer,
  MegaMenuRenderer,
  PaginationRenderer,
  SkipLinkRenderer,
  StepNavRenderer,
  TableOfContentsRenderer,
  VerticalNavRenderer,
} from '@/editor/blocks/extended/navigation-renderers';
import {
  BeforeAfterRenderer,
  FigureRenderer,
  FileDownloadRenderer,
  ImageCardRenderer,
  ImageLightboxRenderer,
  LogoGridRenderer,
  MasonryGalleryRenderer,
} from '@/editor/blocks/extended/media-renderers';
import {
  AlertBannerRenderer,
  CollapsibleRenderer,
  DialogRenderer,
  DrawerRenderer,
  PopoverRenderer,
  SegmentedControlRenderer,
  StepperRenderer,
  ToggleSwitchRenderer,
  TooltipRenderer,
} from '@/editor/blocks/extended/interactive-renderers';
import {
  CheckboxFieldRenderer,
  DateFieldRenderer,
  FileFieldRenderer,
  FormButtonRenderer,
  FormContainerRenderer,
  RadioGroupFieldRenderer,
  RangeFieldRenderer,
  SelectFieldRenderer,
  TextareaFieldRenderer,
  TextFieldRenderer,
} from '@/editor/blocks/extended/form-renderers';
import {
  AnnouncementBarRenderer,
  AuthorCardRenderer,
  BenefitListRenderer,
  BusinessHoursRenderer,
  CallToActionRenderer,
  CaseStudyCardRenderer,
  ComparisonTableRenderer,
  CookieNoticeRenderer,
  EmptyStateRenderer,
  EventCardRenderer,
  FeatureCardRenderer,
  LocationCardRenderer,
  PricingCardRenderer,
  RatingStarsRenderer,
  SkeletonBlockRenderer,
  SocialShareRenderer,
  TeamMemberCardRenderer,
  TimelineRenderer,
} from '@/editor/blocks/extended/marketing-utility-renderers';
import { ComponentInstanceRenderer } from '@/editor/blocks/extended/component-instance-renderer';

type AnyBlockRenderer = React.ComponentType<TypedBlockRenderProps<never>>;

const adaptRenderer = <TProps,>(
  Component: React.ComponentType<TypedBlockRenderProps<TProps>>
): AnyBlockRenderer => Component as unknown as AnyBlockRenderer;

export const BLOCK_RENDERERS: Record<BlockType, AnyBlockRenderer> = {
  Navbar: adaptRenderer(NavbarRenderer),
  Hero: adaptRenderer(HeroRenderer),
  Container: adaptRenderer(ContainerRenderer),
  Grid: adaptRenderer(GridRenderer),
  Columns: adaptRenderer(ColumnsRenderer),
  Footer: adaptRenderer(FooterRenderer),
  Divider: adaptRenderer(DividerRenderer),
  Spacer: adaptRenderer(SpacerRenderer),
  Popup: adaptRenderer(PopupRenderer),
  Heading: adaptRenderer(HeadingRenderer),
  Text: adaptRenderer(TextRenderer),
  RichText: adaptRenderer(RichTextRenderer),
  Image: adaptRenderer(ImageRenderer),
  Gallery: adaptRenderer(GalleryRenderer),
  Carousel: adaptRenderer(CarouselRenderer),
  Video: adaptRenderer(VideoRenderer),
  Audio: adaptRenderer(AudioRenderer),
  Tabs: adaptRenderer(TabsRenderer),
  Accordion: adaptRenderer(AccordionRenderer),
  Table: adaptRenderer(TableRenderer),
  Map: adaptRenderer(MapRenderer),
  SocialIcons: adaptRenderer(SocialIconsRenderer),
  SearchBar: adaptRenderer(SearchBarRenderer),
  Embed: adaptRenderer(EmbedRenderer),
  Button: adaptRenderer(ButtonRenderer),
  Features: adaptRenderer(FeaturesRenderer),
  Pricing: adaptRenderer(PricingRenderer),
  Testimonial: adaptRenderer(TestimonialRenderer),
  StatsCounter: adaptRenderer(StatsCounterRenderer),
  Countdown: adaptRenderer(CountdownRenderer),
  FAQ: adaptRenderer(FaqRenderer),
  Form: adaptRenderer(FormRenderer),
  Newsletter: adaptRenderer(NewsletterRenderer),
  Booking: adaptRenderer(BookingRenderer),
  ProductGrid: adaptRenderer(ProductGridRenderer),
  BlogFeed: adaptRenderer(BlogFeedRenderer),
  MemberPortal: adaptRenderer(MemberPortalRenderer),
  Section: adaptRenderer(SectionRenderer),
  MainContent: adaptRenderer(MainContentRenderer),
  Article: adaptRenderer(ArticleRenderer),
  Aside: adaptRenderer(AsideRenderer),
  Stack: adaptRenderer(StackRenderer),
  SplitLayout: adaptRenderer(SplitLayoutRenderer),
  SidebarLayout: adaptRenderer(SidebarLayoutRenderer),
  Card: adaptRenderer(CardRenderer),
  StickyContainer: adaptRenderer(StickyContainerRenderer),
  ScrollContainer: adaptRenderer(ScrollContainerRenderer),
  Icon: adaptRenderer(IconRenderer),
  Badge: adaptRenderer(BadgeRenderer),
  TagList: adaptRenderer(TagListRenderer),
  Avatar: adaptRenderer(AvatarRenderer),
  Blockquote: adaptRenderer(BlockquoteRenderer),
  HighlightText: adaptRenderer(HighlightTextRenderer),
  CodeBlock: adaptRenderer(CodeBlockRenderer),
  InlineCode: adaptRenderer(InlineCodeRenderer),
  BulletList: adaptRenderer(BulletListRenderer),
  DefinitionList: adaptRenderer(DefinitionListRenderer),
  TextLink: adaptRenderer(TextLinkRenderer),
  StatusIndicator: adaptRenderer(StatusIndicatorRenderer),
  ProgressBar: adaptRenderer(ProgressBarRenderer),
  Figure: adaptRenderer(FigureRenderer),
  ImageCard: adaptRenderer(ImageCardRenderer),
  BeforeAfter: adaptRenderer(BeforeAfterRenderer),
  ImageLightbox: adaptRenderer(ImageLightboxRenderer),
  MasonryGallery: adaptRenderer(MasonryGalleryRenderer),
  LogoGrid: adaptRenderer(LogoGridRenderer),
  FileDownload: adaptRenderer(FileDownloadRenderer),
  Breadcrumbs: adaptRenderer(BreadcrumbsRenderer),
  VerticalNav: adaptRenderer(VerticalNavRenderer),
  DropdownMenu: adaptRenderer(DropdownMenuRenderer),
  MegaMenu: adaptRenderer(MegaMenuRenderer),
  Pagination: adaptRenderer(PaginationRenderer),
  StepNav: adaptRenderer(StepNavRenderer),
  TableOfContents: adaptRenderer(TableOfContentsRenderer),
  BackToTop: adaptRenderer(BackToTopRenderer),
  SkipLink: adaptRenderer(SkipLinkRenderer),
  Tooltip: adaptRenderer(TooltipRenderer),
  Popover: adaptRenderer(PopoverRenderer),
  Dialog: adaptRenderer(DialogRenderer),
  Drawer: adaptRenderer(DrawerRenderer),
  Collapsible: adaptRenderer(CollapsibleRenderer),
  ToggleSwitch: adaptRenderer(ToggleSwitchRenderer),
  SegmentedControl: adaptRenderer(SegmentedControlRenderer),
  AlertBanner: adaptRenderer(AlertBannerRenderer),
  Stepper: adaptRenderer(StepperRenderer),
  CallToAction: adaptRenderer(CallToActionRenderer),
  FeatureCard: adaptRenderer(FeatureCardRenderer),
  BenefitList: adaptRenderer(BenefitListRenderer),
  RatingStars: adaptRenderer(RatingStarsRenderer),
  PricingCard: adaptRenderer(PricingCardRenderer),
  ComparisonTable: adaptRenderer(ComparisonTableRenderer),
  AnnouncementBar: adaptRenderer(AnnouncementBarRenderer),
  TeamMemberCard: adaptRenderer(TeamMemberCardRenderer),
  Timeline: adaptRenderer(TimelineRenderer),
  CaseStudyCard: adaptRenderer(CaseStudyCardRenderer),
  FormContainer: adaptRenderer(FormContainerRenderer),
  TextField: adaptRenderer(TextFieldRenderer),
  TextareaField: adaptRenderer(TextareaFieldRenderer),
  SelectField: adaptRenderer(SelectFieldRenderer),
  CheckboxField: adaptRenderer(CheckboxFieldRenderer),
  RadioGroupField: adaptRenderer(RadioGroupFieldRenderer),
  RangeField: adaptRenderer(RangeFieldRenderer),
  DateField: adaptRenderer(DateFieldRenderer),
  FileField: adaptRenderer(FileFieldRenderer),
  FormButton: adaptRenderer(FormButtonRenderer),
  SocialShare: adaptRenderer(SocialShareRenderer),
  AuthorCard: adaptRenderer(AuthorCardRenderer),
  BusinessHours: adaptRenderer(BusinessHoursRenderer),
  LocationCard: adaptRenderer(LocationCardRenderer),
  EventCard: adaptRenderer(EventCardRenderer),
  CookieNotice: adaptRenderer(CookieNoticeRenderer),
  EmptyState: adaptRenderer(EmptyStateRenderer),
  SkeletonBlock: adaptRenderer(SkeletonBlockRenderer),
  Slot: adaptRenderer(SlotRenderer),
  ComponentInstance: adaptRenderer(ComponentInstanceRenderer),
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
  breakpointId?: string;
  useMediaQueries?: boolean;
  lang?: string;
  mode?: 'editor' | 'site' | RenderMode;
  sandbox?: boolean;
  selectedId?: string | null;
  selectedIds?: string[];
  forcedPseudoState?: StylePseudoState;
  inlineFallback?: boolean;
  interactionDisabled?: boolean;
  useExternalOverlays?: boolean;
  onSelectBlock?: (id: string, modifiers?: { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean }) => void;
  onUpdateBlock?: (id: string, patch: Partial<EditorComponent>) => void;
  onDropInContainer?: (parentId: string, event: React.DragEvent) => void;
  onDragOverContainer?: (parentId: string, event: React.DragEvent) => void;
  onDragStartBlock?: (blockId: string, event: React.DragEvent) => void;
  onDragEndBlock?: () => void;
  onContextMenuBlock?: (blockId: string, event: React.MouseEvent) => void;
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
  breakpointId,
  useMediaQueries = false,
  lang = 'en',
  mode = 'site',
  sandbox = false,
  selectedId,
  selectedIds,
  forcedPseudoState = 'normal',
  inlineFallback = false,
  interactionDisabled = false,
  useExternalOverlays = false,
  onSelectBlock,
  onUpdateBlock,
  onDropInContainer,
  onDragOverContainer,
  onDragStartBlock,
  onDragEndBlock,
  onContextMenuBlock,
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

  const activeForcedState: StylePseudoState =
    normalizedMode === 'editor' && selectedId === block.id ? forcedPseudoState : 'normal';

  const resolved = resolveBlockStyle({
    block,
    theme,
    project,
    device,
    breakpointId,
    mode: normalizedMode,
    isVisible,
    forcedState: activeForcedState,
    inlineFallback,
    useMediaQueries,
  });

  const { editable: modeEditable, canPersist } = createRenderPolicyFlags(normalizedMode, effectiveSandbox);
  const blockLocked = Boolean(block.locked || block.lockedBy);
  const editable = modeEditable && !blockLocked && !interactionDisabled;

  const ctx: RenderRuntimeContext = {
    theme,
    project,
    device,
    breakpointId,
    useMediaQueries,
    lang,
    mode: normalizedMode,
    sandbox: effectiveSandbox,
    canPersist,
    editable,
    selectedId,
    selectedIds,
    forcedPseudoState,
    inlineFallback,
    interactionDisabled,
    useExternalOverlays,
    cartCount,
    memberSession,
    onSelectBlock,
    onUpdateBlock,
    onDropInContainer,
    onDragOverContainer,
    onDragStartBlock,
    onDragEndBlock,
    onContextMenuBlock,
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
        breakpointId={breakpointId}
        useMediaQueries={useMediaQueries}
        lang={lang}
        mode={normalizedMode}
        sandbox={effectiveSandbox}
        selectedId={selectedId}
        selectedIds={selectedIds}
        forcedPseudoState={forcedPseudoState}
        inlineFallback={inlineFallback}
        interactionDisabled={interactionDisabled}
        useExternalOverlays={useExternalOverlays}
        onSelectBlock={onSelectBlock}
        onUpdateBlock={onUpdateBlock}
        onDropInContainer={onDropInContainer}
        onDragOverContainer={onDragOverContainer}
        onDragStartBlock={onDragStartBlock}
        onDragEndBlock={onDragEndBlock}
        onContextMenuBlock={onContextMenuBlock}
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

  const hasItemWrap = Object.keys(resolved.itemWrap).length > 0;
  const isSiteHidden =
    normalizedMode !== 'editor' &&
    !useMediaQueries &&
    (resolved.hidden || resolved.wrap.display === 'none');
  if (isSiteHidden) return null;

  return (
    <div
      ref={rootRef}
      data-cc-block-root="true"
      data-cc-force-state={activeForcedState !== 'normal' ? activeForcedState : undefined}
      style={hasItemWrap ? { width: '100%', height: '100%' } : undefined}
      className={normalizedMode !== 'editor' ? resolved.hoverClass : ''}
    >
      <BlockErrorBoundary blockId={block.id} blockType={String(block.type)}>
        {Renderer ? (
          <Renderer block={block} props={block.props as never} resolved={resolved} ctx={ctx} />
        ) : (
          <UnsupportedBlockFallback block={block} />
        )}
      </BlockErrorBoundary>
    </div>
  );
}
