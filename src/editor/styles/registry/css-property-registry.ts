import type { BlockType } from '@/lib/editor-types';
import type {
  BlockStyleCapabilities,
  CssPropertyDefinition,
  CssUnit,
  InteractivePseudoState,
  StyleApplicabilityContext,
  StyleCategory,
  StyleValueType,
} from '@/editor/styles/types/style-types';

const LENGTH_UNITS: readonly CssUnit[] = [
  'px', '%', 'rem', 'em', 'vw', 'vh', 'ch', 'vmin', 'vmax', 'svh', 'lvh', 'dvh',
];
const SPACING_UNITS: readonly CssUnit[] = ['px', '%', 'rem', 'em', 'vw', 'vh', 'ch'];
const FONT_UNITS: readonly CssUnit[] = ['px', 'rem', 'em', 'vw', '%'];
const ANGLE_UNITS: readonly CssUnit[] = ['deg'];
const TIME_UNITS: readonly CssUnit[] = ['ms', 's'];
const NO_UNITS: readonly CssUnit[] = [];

const ALL_STATES: InteractivePseudoState[] = ['hover', 'focus', 'focus-visible', 'active', 'disabled'];
const INTERACTIVE_CONTAINER_STATES: InteractivePseudoState[] = ['hover', 'focus', 'focus-visible', 'active'];

function def(
  id: CssPropertyDefinition['id'],
  label: string,
  category: StyleCategory,
  valueType: StyleValueType,
  opts: Partial<Omit<CssPropertyDefinition, 'id' | 'cssName' | 'label' | 'category' | 'valueType'>> = {}
): CssPropertyDefinition {
  const cssName = id.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
  return {
    id,
    cssName,
    label,
    category,
    valueType,
    allowedUnits: opts.allowedUnits ?? NO_UNITS,
    allowedKeywords: opts.allowedKeywords ?? [],
    defaultValue: opts.defaultValue ?? '',
    min: opts.min,
    max: opts.max,
    allowNegative: opts.allowNegative ?? false,
    responsive: opts.responsive ?? true,
    pseudoState: opts.pseudoState ?? true,
    inheritable: opts.inheritable ?? false,
    applicableContext: opts.applicableContext ?? 'all',
    tokenCategory: opts.tokenCategory,
    exportSupport: opts.exportSupport ?? { staticHtml: true, nextJs: 'partial' },
  };
}

export const CSS_PROPERTY_REGISTRY: Record<string, CssPropertyDefinition> = {
  // Layout & Display
  display: def('display', 'Display', 'layout', 'keyword', {
    allowedKeywords: ['block', 'inline', 'inline-block', 'flex', 'inline-flex', 'grid', 'inline-grid', 'none', 'contents'],
    defaultValue: 'block',
  }),
  flexDirection: def('flexDirection', 'Flex Direction', 'layout', 'keyword', {
    allowedKeywords: ['row', 'row-reverse', 'column', 'column-reverse'],
    defaultValue: 'column',
    applicableContext: 'flex-parent',
  }),
  flexWrap: def('flexWrap', 'Flex Wrap', 'layout', 'keyword', {
    allowedKeywords: ['nowrap', 'wrap', 'wrap-reverse'],
    defaultValue: 'nowrap',
    applicableContext: 'flex-parent',
  }),
  justifyContent: def('justifyContent', 'Justify Content', 'layout', 'keyword', {
    allowedKeywords: ['flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly', 'start', 'end', 'stretch'],
    defaultValue: 'flex-start',
    applicableContext: 'container',
  }),
  alignItems: def('alignItems', 'Align Items', 'layout', 'keyword', {
    allowedKeywords: ['stretch', 'flex-start', 'center', 'flex-end', 'baseline', 'start', 'end'],
    defaultValue: 'stretch',
    applicableContext: 'container',
  }),
  alignContent: def('alignContent', 'Align Content', 'layout', 'keyword', {
    allowedKeywords: ['stretch', 'flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly', 'start', 'end'],
    defaultValue: 'stretch',
    applicableContext: 'container',
  }),
  justifyItems: def('justifyItems', 'Justify Items', 'layout', 'keyword', {
    allowedKeywords: ['stretch', 'start', 'center', 'end'],
    defaultValue: 'stretch',
    applicableContext: 'grid-parent',
  }),
  gap: def('gap', 'Gap', 'layout', 'length', {
    allowedUnits: SPACING_UNITS,
    allowedKeywords: ['normal'],
    min: 0,
    max: 500,
    tokenCategory: 'spacing',
    applicableContext: 'container',
  }),
  rowGap: def('rowGap', 'Row Gap', 'layout', 'length', {
    allowedUnits: SPACING_UNITS,
    allowedKeywords: ['normal'],
    min: 0,
    max: 500,
    tokenCategory: 'spacing',
    applicableContext: 'container',
  }),
  columnGap: def('columnGap', 'Column Gap', 'layout', 'length', {
    allowedUnits: SPACING_UNITS,
    allowedKeywords: ['normal'],
    min: 0,
    max: 500,
    tokenCategory: 'spacing',
    applicableContext: 'container',
  }),
  gridTemplateColumns: def('gridTemplateColumns', 'Grid Columns', 'layout', 'grid-tracks', {
    allowedUnits: ['px', '%', 'fr', 'rem'],
    allowedKeywords: ['none', 'auto'],
    applicableContext: 'grid-parent',
  }),
  gridTemplateRows: def('gridTemplateRows', 'Grid Rows', 'layout', 'grid-tracks', {
    allowedUnits: ['px', '%', 'fr', 'rem'],
    allowedKeywords: ['none', 'auto'],
    applicableContext: 'grid-parent',
  }),
  gridAutoColumns: def('gridAutoColumns', 'Grid Auto Columns', 'layout', 'grid-tracks', {
    allowedUnits: ['px', '%', 'fr', 'rem'],
    allowedKeywords: ['auto', 'min-content', 'max-content'],
    applicableContext: 'grid-parent',
  }),
  gridAutoRows: def('gridAutoRows', 'Grid Auto Rows', 'layout', 'grid-tracks', {
    allowedUnits: ['px', '%', 'fr', 'rem'],
    allowedKeywords: ['auto', 'min-content', 'max-content'],
    applicableContext: 'grid-parent',
  }),
  gridAutoFlow: def('gridAutoFlow', 'Grid Auto Flow', 'layout', 'keyword', {
    allowedKeywords: ['row', 'column', 'dense', 'row dense', 'column dense'],
    defaultValue: 'row',
    applicableContext: 'grid-parent',
  }),
  flexGrow: def('flexGrow', 'Flex Grow', 'layout', 'number', {
    min: 0,
    max: 100,
    defaultValue: '0',
    applicableContext: 'flex-child',
  }),
  flexShrink: def('flexShrink', 'Flex Shrink', 'layout', 'number', {
    min: 0,
    max: 100,
    defaultValue: '1',
    applicableContext: 'flex-child',
  }),
  flexBasis: def('flexBasis', 'Flex Basis', 'layout', 'length', {
    allowedUnits: LENGTH_UNITS,
    allowedKeywords: ['auto', 'content', 'min-content', 'max-content', 'fit-content'],
    min: 0,
    max: 5000,
    defaultValue: 'auto',
    applicableContext: 'flex-child',
  }),
  alignSelf: def('alignSelf', 'Align Self', 'layout', 'keyword', {
    allowedKeywords: ['auto', 'stretch', 'flex-start', 'center', 'flex-end', 'baseline', 'start', 'end'],
    defaultValue: 'auto',
    applicableContext: 'flex-child',
  }),
  order: def('order', 'Order', 'layout', 'integer', {
    min: -100,
    max: 100,
    allowNegative: true,
    defaultValue: '0',
    applicableContext: 'flex-child',
  }),
  gridColumnStart: def('gridColumnStart', 'Grid Column Start', 'layout', 'keyword', {
    allowedKeywords: ['auto'],
    min: 1,
    max: 24,
    applicableContext: 'grid-child',
  }),
  gridColumnEnd: def('gridColumnEnd', 'Grid Column End', 'layout', 'keyword', {
    allowedKeywords: ['auto'],
    min: 1,
    max: 25,
    applicableContext: 'grid-child',
  }),
  gridRowStart: def('gridRowStart', 'Grid Row Start', 'layout', 'keyword', {
    allowedKeywords: ['auto'],
    min: 1,
    max: 24,
    applicableContext: 'grid-child',
  }),
  gridRowEnd: def('gridRowEnd', 'Grid Row End', 'layout', 'keyword', {
    allowedKeywords: ['auto'],
    min: 1,
    max: 25,
    applicableContext: 'grid-child',
  }),
  justifySelf: def('justifySelf', 'Justify Self', 'layout', 'keyword', {
    allowedKeywords: ['auto', 'stretch', 'start', 'center', 'end'],
    defaultValue: 'auto',
    applicableContext: 'grid-child',
  }),

  // Size
  width: def('width', 'Width', 'size', 'length', {
    allowedUnits: LENGTH_UNITS,
    allowedKeywords: ['auto', 'min-content', 'max-content', 'fit-content'],
    min: 0,
    max: 10000,
    defaultValue: 'auto',
    exportSupport: { staticHtml: true, nextJs: 'full' },
  }),
  height: def('height', 'Height', 'size', 'length', {
    allowedUnits: LENGTH_UNITS,
    allowedKeywords: ['auto', 'min-content', 'max-content', 'fit-content'],
    min: 0,
    max: 10000,
    defaultValue: 'auto',
    exportSupport: { staticHtml: true, nextJs: 'full' },
  }),
  minWidth: def('minWidth', 'Min Width', 'size', 'length', {
    allowedUnits: LENGTH_UNITS,
    allowedKeywords: ['auto', 'min-content', 'max-content', 'fit-content'],
    min: 0,
    max: 10000,
    exportSupport: { staticHtml: true, nextJs: 'full' },
  }),
  maxWidth: def('maxWidth', 'Max Width', 'size', 'length', {
    allowedUnits: LENGTH_UNITS,
    allowedKeywords: ['none', 'min-content', 'max-content', 'fit-content'],
    min: 0,
    max: 10000,
    exportSupport: { staticHtml: true, nextJs: 'full' },
  }),
  minHeight: def('minHeight', 'Min Height', 'size', 'length', {
    allowedUnits: LENGTH_UNITS,
    allowedKeywords: ['auto', 'min-content', 'max-content', 'fit-content'],
    min: 0,
    max: 10000,
    exportSupport: { staticHtml: true, nextJs: 'full' },
  }),
  maxHeight: def('maxHeight', 'Max Height', 'size', 'length', {
    allowedUnits: LENGTH_UNITS,
    allowedKeywords: ['none', 'min-content', 'max-content', 'fit-content'],
    min: 0,
    max: 10000,
    exportSupport: { staticHtml: true, nextJs: 'full' },
  }),
  aspectRatio: def('aspectRatio', 'Aspect Ratio', 'size', 'keyword', {
    allowedKeywords: ['auto', '1 / 1', '4 / 3', '16 / 9', '3 / 2', '21 / 9'],
    defaultValue: 'auto',
  }),
  boxSizing: def('boxSizing', 'Box Sizing', 'size', 'keyword', {
    allowedKeywords: ['border-box', 'content-box'],
    defaultValue: 'border-box',
  }),
  objectFit: def('objectFit', 'Object Fit', 'size', 'keyword', {
    allowedKeywords: ['fill', 'contain', 'cover', 'none', 'scale-down'],
    defaultValue: 'cover',
    applicableContext: 'media',
  }),
  objectPosition: def('objectPosition', 'Object Position', 'size', 'keyword', {
    allowedUnits: ['px', '%'],
    allowedKeywords: ['center', 'top', 'bottom', 'left', 'right', 'top left', 'top right', 'bottom left', 'bottom right'],
    defaultValue: 'center',
    applicableContext: 'media',
  }),

  // Spacing
  margin: def('margin', 'Margin', 'spacing', 'multi', {
    allowedUnits: SPACING_UNITS,
    allowedKeywords: ['auto'],
    min: -2000,
    max: 2000,
    allowNegative: true,
    tokenCategory: 'spacing',
  }),
  marginTop: def('marginTop', 'Margin Top', 'spacing', 'length', {
    allowedUnits: SPACING_UNITS,
    allowedKeywords: ['auto'],
    min: -2000,
    max: 2000,
    allowNegative: true,
    tokenCategory: 'spacing',
  }),
  marginRight: def('marginRight', 'Margin Right', 'spacing', 'length', {
    allowedUnits: SPACING_UNITS,
    allowedKeywords: ['auto'],
    min: -2000,
    max: 2000,
    allowNegative: true,
    tokenCategory: 'spacing',
  }),
  marginBottom: def('marginBottom', 'Margin Bottom', 'spacing', 'length', {
    allowedUnits: SPACING_UNITS,
    allowedKeywords: ['auto'],
    min: -2000,
    max: 2000,
    allowNegative: true,
    tokenCategory: 'spacing',
  }),
  marginLeft: def('marginLeft', 'Margin Left', 'spacing', 'length', {
    allowedUnits: SPACING_UNITS,
    allowedKeywords: ['auto'],
    min: -2000,
    max: 2000,
    allowNegative: true,
    tokenCategory: 'spacing',
  }),
  padding: def('padding', 'Padding', 'spacing', 'multi', {
    allowedUnits: SPACING_UNITS,
    min: 0,
    max: 2000,
    allowNegative: false,
    tokenCategory: 'spacing',
  }),
  paddingTop: def('paddingTop', 'Padding Top', 'spacing', 'length', {
    allowedUnits: SPACING_UNITS,
    min: 0,
    max: 2000,
    allowNegative: false,
    tokenCategory: 'spacing',
  }),
  paddingRight: def('paddingRight', 'Padding Right', 'spacing', 'length', {
    allowedUnits: SPACING_UNITS,
    min: 0,
    max: 2000,
    allowNegative: false,
    tokenCategory: 'spacing',
  }),
  paddingBottom: def('paddingBottom', 'Padding Bottom', 'spacing', 'length', {
    allowedUnits: SPACING_UNITS,
    min: 0,
    max: 2000,
    allowNegative: false,
    tokenCategory: 'spacing',
  }),
  paddingLeft: def('paddingLeft', 'Padding Left', 'spacing', 'length', {
    allowedUnits: SPACING_UNITS,
    min: 0,
    max: 2000,
    allowNegative: false,
    tokenCategory: 'spacing',
  }),

  // Position & Overflow
  position: def('position', 'Position', 'position', 'keyword', {
    allowedKeywords: ['static', 'relative', 'absolute', 'fixed', 'sticky'],
    defaultValue: 'static',
  }),
  top: def('top', 'Top', 'position', 'length', {
    allowedUnits: LENGTH_UNITS,
    allowedKeywords: ['auto'],
    min: -5000,
    max: 5000,
    allowNegative: true,
    applicableContext: 'positioned',
  }),
  right: def('right', 'Right', 'position', 'length', {
    allowedUnits: LENGTH_UNITS,
    allowedKeywords: ['auto'],
    min: -5000,
    max: 5000,
    allowNegative: true,
    applicableContext: 'positioned',
  }),
  bottom: def('bottom', 'Bottom', 'position', 'length', {
    allowedUnits: LENGTH_UNITS,
    allowedKeywords: ['auto'],
    min: -5000,
    max: 5000,
    allowNegative: true,
    applicableContext: 'positioned',
  }),
  left: def('left', 'Left', 'position', 'length', {
    allowedUnits: LENGTH_UNITS,
    allowedKeywords: ['auto'],
    min: -5000,
    max: 5000,
    allowNegative: true,
    applicableContext: 'positioned',
  }),
  zIndex: def('zIndex', 'Z-Index', 'position', 'integer', {
    allowedKeywords: ['auto'],
    min: -9999,
    max: 9999,
    allowNegative: true,
    defaultValue: 'auto',
  }),
  overflow: def('overflow', 'Overflow', 'overflow', 'keyword', {
    allowedKeywords: ['visible', 'hidden', 'clip', 'scroll', 'auto'],
    defaultValue: 'visible',
  }),
  overflowX: def('overflowX', 'Overflow X', 'overflow', 'keyword', {
    allowedKeywords: ['visible', 'hidden', 'clip', 'scroll', 'auto'],
    defaultValue: 'visible',
  }),
  overflowY: def('overflowY', 'Overflow Y', 'overflow', 'keyword', {
    allowedKeywords: ['visible', 'hidden', 'clip', 'scroll', 'auto'],
    defaultValue: 'visible',
  }),
  isolation: def('isolation', 'Isolation', 'overflow', 'keyword', {
    allowedKeywords: ['auto', 'isolate'],
    defaultValue: 'auto',
  }),

  // Typography
  fontFamily: def('fontFamily', 'Font Family', 'typography', 'font-family', {
    inheritable: true,
    tokenCategory: 'font',
    applicableContext: 'text',
  }),
  fontSize: def('fontSize', 'Font Size', 'typography', 'length', {
    allowedUnits: FONT_UNITS,
    min: 6,
    max: 400,
    inheritable: true,
    tokenCategory: 'fontSize',
    applicableContext: 'text',
  }),
  fontWeight: def('fontWeight', 'Font Weight', 'typography', 'keyword', {
    allowedKeywords: ['100', '200', '300', '400', '500', '600', '700', '800', '900', 'normal', 'bold', 'lighter', 'bolder'],
    inheritable: true,
    applicableContext: 'text',
  }),
  fontStyle: def('fontStyle', 'Font Style', 'typography', 'keyword', {
    allowedKeywords: ['normal', 'italic', 'oblique'],
    inheritable: true,
    applicableContext: 'text',
  }),
  lineHeight: def('lineHeight', 'Line Height', 'typography', 'length', {
    allowedUnits: ['', 'px', 'em', 'rem', '%'],
    allowedKeywords: ['normal'],
    min: 0.2,
    max: 200,
    inheritable: true,
    applicableContext: 'text',
  }),
  letterSpacing: def('letterSpacing', 'Letter Spacing', 'typography', 'length', {
    allowedUnits: ['px', 'em', 'rem'],
    allowedKeywords: ['normal'],
    min: -50,
    max: 200,
    allowNegative: true,
    inheritable: true,
    applicableContext: 'text',
  }),
  wordSpacing: def('wordSpacing', 'Word Spacing', 'typography', 'length', {
    allowedUnits: ['px', 'em', 'rem'],
    allowedKeywords: ['normal'],
    min: -50,
    max: 200,
    allowNegative: true,
    inheritable: true,
    applicableContext: 'text',
  }),
  textAlign: def('textAlign', 'Text Align', 'typography', 'keyword', {
    allowedKeywords: ['left', 'center', 'right', 'justify', 'start', 'end'],
    inheritable: true,
    applicableContext: 'text',
  }),
  textTransform: def('textTransform', 'Text Transform', 'typography', 'keyword', {
    allowedKeywords: ['none', 'uppercase', 'lowercase', 'capitalize'],
    inheritable: true,
    applicableContext: 'text',
  }),
  textDecorationLine: def('textDecorationLine', 'Text Decoration', 'typography', 'keyword', {
    allowedKeywords: ['none', 'underline', 'overline', 'line-through'],
    applicableContext: 'text',
  }),
  textDecorationStyle: def('textDecorationStyle', 'Decoration Style', 'typography', 'keyword', {
    allowedKeywords: ['solid', 'double', 'dotted', 'dashed', 'wavy'],
    applicableContext: 'text',
  }),
  textDecorationColor: def('textDecorationColor', 'Decoration Color', 'typography', 'color', {
    tokenCategory: 'color',
    applicableContext: 'text',
  }),
  whiteSpace: def('whiteSpace', 'White Space', 'typography', 'keyword', {
    allowedKeywords: ['normal', 'nowrap', 'pre', 'pre-wrap', 'pre-line', 'break-spaces'],
    inheritable: true,
    applicableContext: 'text',
  }),
  overflowWrap: def('overflowWrap', 'Overflow Wrap', 'typography', 'keyword', {
    allowedKeywords: ['normal', 'break-word', 'anywhere'],
    inheritable: true,
    applicableContext: 'text',
  }),
  wordBreak: def('wordBreak', 'Word Break', 'typography', 'keyword', {
    allowedKeywords: ['normal', 'break-all', 'keep-all', 'break-word'],
    inheritable: true,
    applicableContext: 'text',
  }),
  textOverflow: def('textOverflow', 'Text Overflow', 'typography', 'keyword', {
    allowedKeywords: ['clip', 'ellipsis'],
    applicableContext: 'text',
  }),
  textIndent: def('textIndent', 'Text Indent', 'typography', 'length', {
    allowedUnits: ['px', 'em', 'rem', '%'],
    min: -500,
    max: 500,
    allowNegative: true,
    inheritable: true,
    applicableContext: 'text',
  }),
  textShadow: def('textShadow', 'Text Shadow', 'typography', 'shadow', {
    allowedKeywords: ['none'],
    inheritable: true,
    applicableContext: 'text',
  }),
  color: def('color', 'Text Color', 'typography', 'color', {
    allowedKeywords: ['inherit', 'currentcolor', 'transparent'],
    inheritable: true,
    tokenCategory: 'color',
  }),

  // Background
  background: def('background', 'Background', 'background', 'gradient', {
    allowedKeywords: ['none', 'transparent'],
    tokenCategory: 'color',
  }),
  backgroundColor: def('backgroundColor', 'Background Color', 'background', 'color', {
    allowedKeywords: ['transparent', 'currentcolor', 'inherit'],
    tokenCategory: 'color',
  }),
  backgroundImage: def('backgroundImage', 'Background Layers', 'background', 'gradient', {
    allowedKeywords: ['none'],
  }),
  backgroundSize: def('backgroundSize', 'Background Size', 'background', 'multi', {
    allowedUnits: ['px', '%', 'em', 'rem', 'vw', 'vh'],
    allowedKeywords: ['auto', 'cover', 'contain'],
    defaultValue: 'cover',
  }),
  backgroundPosition: def('backgroundPosition', 'Background Position', 'background', 'multi', {
    allowedUnits: ['px', '%'],
    allowedKeywords: ['left', 'center', 'right', 'top', 'bottom', 'top left', 'top center', 'top right', 'center left', 'center right', 'bottom left', 'bottom center', 'bottom right'],
    defaultValue: 'center',
  }),
  backgroundRepeat: def('backgroundRepeat', 'Background Repeat', 'background', 'keyword', {
    allowedKeywords: ['repeat', 'no-repeat', 'repeat-x', 'repeat-y', 'space', 'round'],
    defaultValue: 'no-repeat',
  }),
  backgroundAttachment: def('backgroundAttachment', 'Background Attachment', 'background', 'keyword', {
    allowedKeywords: ['scroll', 'fixed', 'local'],
    defaultValue: 'scroll',
  }),
  backgroundClip: def('backgroundClip', 'Background Clip', 'background', 'keyword', {
    allowedKeywords: ['border-box', 'padding-box', 'content-box'],
    defaultValue: 'border-box',
  }),
  backgroundOrigin: def('backgroundOrigin', 'Background Origin', 'background', 'keyword', {
    allowedKeywords: ['padding-box', 'border-box', 'content-box'],
    defaultValue: 'padding-box',
  }),
  backgroundBlendMode: def('backgroundBlendMode', 'Background Blend Mode', 'background', 'keyword', {
    allowedKeywords: ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'],
    defaultValue: 'normal',
  }),

  // Borders & Radius & Outline
  border: def('border', 'Border', 'border', 'multi', {
    allowedKeywords: ['none'],
  }),
  borderWidth: def('borderWidth', 'Border Width', 'border', 'length', {
    allowedUnits: ['px', 'rem', 'em'],
    min: 0,
    max: 100,
  }),
  borderStyle: def('borderStyle', 'Border Style', 'border', 'keyword', {
    allowedKeywords: ['none', 'solid', 'dashed', 'dotted', 'double', 'groove', 'ridge', 'inset', 'outset'],
    defaultValue: 'solid',
  }),
  borderColor: def('borderColor', 'Border Color', 'border', 'color', {
    allowedKeywords: ['transparent', 'currentcolor'],
    tokenCategory: 'color',
  }),
  borderTopWidth: def('borderTopWidth', 'Border Top Width', 'border', 'length', { allowedUnits: ['px', 'rem', 'em'], min: 0, max: 100 }),
  borderTopStyle: def('borderTopStyle', 'Border Top Style', 'border', 'keyword', { allowedKeywords: ['none', 'solid', 'dashed', 'dotted', 'double'] }),
  borderTopColor: def('borderTopColor', 'Border Top Color', 'border', 'color', { tokenCategory: 'color' }),
  borderRightWidth: def('borderRightWidth', 'Border Right Width', 'border', 'length', { allowedUnits: ['px', 'rem', 'em'], min: 0, max: 100 }),
  borderRightStyle: def('borderRightStyle', 'Border Right Style', 'border', 'keyword', { allowedKeywords: ['none', 'solid', 'dashed', 'dotted', 'double'] }),
  borderRightColor: def('borderRightColor', 'Border Right Color', 'border', 'color', { tokenCategory: 'color' }),
  borderBottomWidth: def('borderBottomWidth', 'Border Bottom Width', 'border', 'length', { allowedUnits: ['px', 'rem', 'em'], min: 0, max: 100 }),
  borderBottomStyle: def('borderBottomStyle', 'Border Bottom Style', 'border', 'keyword', { allowedKeywords: ['none', 'solid', 'dashed', 'dotted', 'double'] }),
  borderBottomColor: def('borderBottomColor', 'Border Bottom Color', 'border', 'color', { tokenCategory: 'color' }),
  borderLeftWidth: def('borderLeftWidth', 'Border Left Width', 'border', 'length', { allowedUnits: ['px', 'rem', 'em'], min: 0, max: 100 }),
  borderLeftStyle: def('borderLeftStyle', 'Border Left Style', 'border', 'keyword', { allowedKeywords: ['none', 'solid', 'dashed', 'dotted', 'double'] }),
  borderLeftColor: def('borderLeftColor', 'Border Left Color', 'border', 'color', { tokenCategory: 'color' }),
  borderRadius: def('borderRadius', 'Border Radius', 'border', 'length', {
    allowedUnits: ['px', '%', 'rem', 'em'],
    min: 0,
    max: 9999,
    tokenCategory: 'radius',
  }),
  borderTopLeftRadius: def('borderTopLeftRadius', 'Top Left Radius', 'border', 'length', {
    allowedUnits: ['px', '%', 'rem', 'em'],
    min: 0,
    max: 9999,
    tokenCategory: 'radius',
  }),
  borderTopRightRadius: def('borderTopRightRadius', 'Top Right Radius', 'border', 'length', {
    allowedUnits: ['px', '%', 'rem', 'em'],
    min: 0,
    max: 9999,
    tokenCategory: 'radius',
  }),
  borderBottomRightRadius: def('borderBottomRightRadius', 'Bottom Right Radius', 'border', 'length', {
    allowedUnits: ['px', '%', 'rem', 'em'],
    min: 0,
    max: 9999,
    tokenCategory: 'radius',
  }),
  borderBottomLeftRadius: def('borderBottomLeftRadius', 'Bottom Left Radius', 'border', 'length', {
    allowedUnits: ['px', '%', 'rem', 'em'],
    min: 0,
    max: 9999,
    tokenCategory: 'radius',
  }),
  outlineWidth: def('outlineWidth', 'Outline Width', 'border', 'length', { allowedUnits: ['px', 'rem', 'em'], min: 0, max: 64 }),
  outlineStyle: def('outlineStyle', 'Outline Style', 'border', 'keyword', { allowedKeywords: ['none', 'solid', 'dashed', 'dotted', 'double'] }),
  outlineColor: def('outlineColor', 'Outline Color', 'border', 'color', { tokenCategory: 'color' }),
  outlineOffset: def('outlineOffset', 'Outline Offset', 'border', 'length', { allowedUnits: ['px', 'rem', 'em'], min: -64, max: 64, allowNegative: true }),

  // Shadows & Effects
  boxShadow: def('boxShadow', 'Box Shadow', 'shadow', 'shadow', {
    allowedKeywords: ['none'],
    tokenCategory: 'shadow',
  }),
  opacity: def('opacity', 'Opacity', 'effects', 'number', {
    min: 0,
    max: 1,
    defaultValue: '1',
  }),
  mixBlendMode: def('mixBlendMode', 'Blend Mode', 'effects', 'keyword', {
    allowedKeywords: ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'],
    defaultValue: 'normal',
  }),
  filter: def('filter', 'CSS Filters', 'effects', 'filters', {
    allowedKeywords: ['none'],
  }),
  backdropFilter: def('backdropFilter', 'Backdrop Filters', 'effects', 'filters', {
    allowedKeywords: ['none'],
  }),

  // Transforms
  transform: def('transform', 'Transform', 'transform', 'transform', {
    allowedUnits: ['px', '%', 'deg'],
    allowedKeywords: ['none'],
  }),
  transformOrigin: def('transformOrigin', 'Transform Origin', 'transform', 'multi', {
    allowedUnits: ['px', '%'],
    allowedKeywords: ['center', 'top', 'bottom', 'left', 'right', 'top left', 'top center', 'top right', 'center left', 'center right', 'bottom left', 'bottom center', 'bottom right'],
    defaultValue: 'center',
  }),

  // Transitions & Cursor
  transition: def('transition', 'Transitions', 'transition', 'transition', {
    allowedUnits: TIME_UNITS,
    allowedKeywords: ['none', 'all'],
  }),
  cursor: def('cursor', 'Cursor', 'transition', 'keyword', {
    allowedKeywords: ['auto', 'default', 'pointer', 'text', 'move', 'not-allowed', 'grab', 'grabbing'],
    defaultValue: 'auto',
  }),
};

export function getCssPropertyDef(propKey: string): CssPropertyDefinition | undefined {
  return CSS_PROPERTY_REGISTRY[propKey];
}

export function isSupportedStyleProperty(propKey: string): boolean {
  return propKey in CSS_PROPERTY_REGISTRY;
}

export function listCssProperties(): CssPropertyDefinition[] {
  return Object.values(CSS_PROPERTY_REGISTRY);
}

export function listCssPropertiesByCategory(category: StyleCategory): CssPropertyDefinition[] {
  return Object.values(CSS_PROPERTY_REGISTRY).filter((p) => p.category === category);
}

export function getCssPropertyCount(): number {
  return Object.keys(CSS_PROPERTY_REGISTRY).length;
}

export function isPropertyApplicableToContext(
  defItem: CssPropertyDefinition,
  ctx: {
    caps: BlockStyleCapabilities;
    display?: string;
    position?: string;
    parentDisplay?: string;
  }
): boolean {
  const c: StyleApplicabilityContext = defItem.applicableContext;
  if (c === 'all') return true;
  if (c === 'container') return ctx.caps.supportsContainerLayout || ctx.display === 'flex' || ctx.display === 'inline-flex' || ctx.display === 'grid' || ctx.display === 'inline-grid';
  if (c === 'flex-parent') return ctx.display === 'flex' || ctx.display === 'inline-flex';
  if (c === 'grid-parent') return ctx.display === 'grid' || ctx.display === 'inline-grid';
  if (c === 'flex-child') return ctx.parentDisplay === 'flex' || ctx.parentDisplay === 'inline-flex';
  if (c === 'grid-child') return ctx.parentDisplay === 'grid' || ctx.parentDisplay === 'inline-grid';
  if (c === 'media') return ctx.caps.supportsMediaFit;
  if (c === 'text') return ctx.caps.supportsTypography;
  if (c === 'positioned') return Boolean(ctx.position && ctx.position !== 'static');
  return true;
}

const CONTAINER_BLOCKS = new Set<BlockType>(['Container', 'Grid', 'Columns']);
const MEDIA_BLOCKS = new Set<BlockType>(['Image', 'Video', 'Hero', 'Gallery', 'Carousel']);
const TEXT_BLOCKS = new Set<BlockType>([
  'Heading', 'Text', 'RichText', 'Button', 'Hero', 'Navbar', 'Footer',
  'Testimonial', 'Features', 'Pricing', 'StatsCounter', 'Countdown', 'FAQ',
  'Accordion', 'Tabs', 'Table', 'Form', 'Newsletter', 'Booking', 'BlogFeed',
  'ProductGrid', 'MemberPortal', 'Popup', 'Container', 'Grid', 'Columns',
]);

export function getBlockStyleCapabilities(type: BlockType | string): BlockStyleCapabilities {
  const t = type as BlockType;
  if (t === 'Navbar' || t === 'Footer') {
    return {
      supportsDisplay: false,
      supportsContentsDisplay: false,
      supportsContainerLayout: false,
      supportsTypography: true,
      supportsMediaFit: false,
      supportsPseudoStates: INTERACTIVE_CONTAINER_STATES,
      styleTargetNote: `${t} preserves semantic landmark flex layout on its inner bar while allowing colors, spacing, typography, borders, and effects.`,
    };
  }
  if (CONTAINER_BLOCKS.has(t)) {
    return {
      supportsDisplay: true,
      supportsContentsDisplay: false,
      supportsContainerLayout: true,
      supportsTypography: true,
      supportsMediaFit: false,
      supportsPseudoStates: INTERACTIVE_CONTAINER_STATES,
      styleTargetNote: `${t} applies Flex/Grid display and alignment directly to its inner children layout container.`,
    };
  }
  if (t === 'Button' || t === 'Popup') {
    return {
      supportsDisplay: true,
      supportsContentsDisplay: true,
      supportsContainerLayout: false,
      supportsTypography: true,
      supportsMediaFit: false,
      supportsPseudoStates: ALL_STATES,
      styleTargetNote: `${t} routes visual surface, typography, and pseudo-state styles to the interactive trigger button.`,
    };
  }
  if (MEDIA_BLOCKS.has(t)) {
    return {
      supportsDisplay: true,
      supportsContentsDisplay: false,
      supportsContainerLayout: t === 'Hero',
      supportsTypography: TEXT_BLOCKS.has(t),
      supportsMediaFit: true,
      supportsPseudoStates: INTERACTIVE_CONTAINER_STATES,
      styleTargetNote: `${t} routes object-fit, object-position, and aspect-ratio directly to the media surface.`,
    };
  }
  return {
    supportsDisplay: true,
    supportsContentsDisplay: false,
    supportsContainerLayout: false,
    supportsTypography: TEXT_BLOCKS.has(t),
    supportsMediaFit: false,
    supportsPseudoStates: INTERACTIVE_CONTAINER_STATES,
    styleTargetNote: `${t} applies surface, box-model, typography, positioning, and visual effects to its block wrapper and text target.`,
  };
}
