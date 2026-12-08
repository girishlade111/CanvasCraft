import type React from 'react';
import type {
  EditorComponent,
  PreviewDevice,
  ProductItem,
  RenderMode,
  SiteMember,
  SiteProject,
  SiteTheme,
} from '@/lib/editor-types';
import { shouldPersistBusinessRecord } from '@/lib/preview-policy';
import type { ResolvedBlockStyle } from './style-resolver';
import type { StylePseudoState } from '@/editor/styles/types/style-types';

export interface RenderRuntimeContext {
  theme: SiteTheme;
  project?: SiteProject;
  device: PreviewDevice;
  breakpointId?: string;
  useMediaQueries?: boolean;
  lang: string;
  mode: RenderMode;
  sandbox: boolean;
  canPersist: boolean;
  editable: boolean;
  selectedId?: string | null;
  selectedIds?: string[];
  forcedPseudoState?: StylePseudoState;
  inlineFallback?: boolean;
  interactionDisabled?: boolean;
  useExternalOverlays?: boolean;
  cartCount: number;
  memberSession?: SiteMember | null;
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
  onTrackEvent?: (type: 'click' | 'conversion', label: string) => void;
  onMemberAuth?: (member: SiteMember | null) => void;
  renderChild: (child: EditorComponent) => React.ReactNode;
}

export interface TypedBlockRenderProps<TProps = Record<string, unknown>> {
  block: EditorComponent;
  props: TProps;
  resolved: ResolvedBlockStyle;
  ctx: RenderRuntimeContext;
}

export function resolveRenderMode(legacyMode: 'editor' | 'site' | RenderMode, sandbox: boolean): RenderMode {
  if (legacyMode === 'editor') return 'editor';
  if (legacyMode === 'site') return sandbox ? 'preview' : 'local-live';
  return legacyMode;
}

export function createRenderPolicyFlags(mode: RenderMode, sandbox: boolean): {
  editable: boolean;
  canPersist: boolean;
} {
  const legacyMode: 'editor' | 'site' = mode === 'editor' ? 'editor' : 'site';
  const effectiveSandbox = sandbox || mode === 'preview' || mode === 'export';
  return {
    editable: mode === 'editor',
    canPersist: shouldPersistBusinessRecord({ mode: legacyMode, sandbox: effectiveSandbox }),
  };
}
