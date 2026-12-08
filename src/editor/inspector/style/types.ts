import type { DesignToken, EditorComponent, PreviewDevice } from '@/lib/editor-types';
import type { Rect } from '@/editor/canvas/geometry/canvas-geometry';
import type {
  BlockStyleCapabilities,
  StylePseudoState,
  StyleRecord,
  StyleSourceInfo,
} from '@/editor/styles/types/style-types';

export interface StyleSectionProps {
  block: EditorComponent;
  styles: StyleRecord;
  device: PreviewDevice;
  pseudoState: StylePseudoState;
  parentDisplay?: string;
  capabilities: BlockStyleCapabilities;
  tokens: DesignToken[];
  measuredRect?: Rect | null;
  getSource: (propKey: string, themeDefault?: string | number) => StyleSourceInfo;
  onChangeStyle: (patch: StyleRecord) => void;
  onPreviewStyle: (patch: StyleRecord) => void;
  onCommitPreview: (patch: StyleRecord) => void;
  onCancelPreview: () => void;
  onResetKey: (propKey: string) => void;
  onOpenMedia: (onPick: (url: string) => void) => void;
}
