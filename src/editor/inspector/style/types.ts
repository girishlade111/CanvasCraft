import type {
  DesignToken,
  EditorComponent,
  PreviewDevice,
  ResponsiveMediaEntry,
} from '@/lib/editor-types';
import type { Rect } from '@/editor/canvas/geometry/canvas-geometry';
import type {
  BlockStyleCapabilities,
  StylePseudoState,
  StyleRecord,
  StyleSourceInfo,
} from '@/editor/styles/types/style-types';

export type StylePatchInput = Record<string, string | number | undefined>;

export interface StyleSectionProps {
  block: EditorComponent;
  styles: StyleRecord;
  device: PreviewDevice;
  breakpointId?: string;
  breakpointLabel?: string;
  viewportWidth?: number;
  pseudoState: StylePseudoState;
  parentDisplay?: string;
  capabilities: BlockStyleCapabilities;
  tokens: DesignToken[];
  measuredRect?: { width: number; height: number } | null;
  getSource: (propKey: string, themeDefault?: string | number) => StyleSourceInfo;
  onChangeStyle: (patch: StylePatchInput) => void;
  onPreviewStyle: (patch: StylePatchInput) => void;
  onCommitPreview: (patch: StylePatchInput) => void;
  onCancelPreview: () => void;
  onResetKey: (propKey: string) => void;
  onOpenMedia: (onPick: (url: string) => void) => void;
  onUpdateResponsiveMedia?: (entry: ResponsiveMediaEntry | undefined) => { ok: boolean; reason?: string };
}
