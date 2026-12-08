import type { StyleRecord } from '@/editor/styles/types/style-types';

export interface StylePresetDefinition {
  id: string;
  name: string;
  category: 'Surface' | 'Button' | 'Typography' | 'Spacing' | 'Effects';
  description: string;
  styles: StyleRecord;
}

export const STYLE_PRESETS: StylePresetDefinition[] = [
  {
    id: 'card-surface',
    name: 'Card Surface',
    category: 'Surface',
    description: 'Clean white card with hairline border and rounded corners.',
    styles: {
      backgroundColor: '#ffffff',
      borderWidth: '1px',
      borderStyle: 'solid',
      borderColor: '#e2e6ea',
      borderRadius: '12px',
      paddingTop: '24px',
      paddingRight: '24px',
      paddingBottom: '24px',
      paddingLeft: '24px',
    },
  },
  {
    id: 'elevated-card',
    name: 'Elevated Card',
    category: 'Surface',
    description: 'Soft layered shadow surface with subtle border.',
    styles: {
      backgroundColor: '#ffffff',
      borderWidth: '1px',
      borderStyle: 'solid',
      borderColor: '#eef1f4',
      borderRadius: '16px',
      paddingTop: '28px',
      paddingRight: '28px',
      paddingBottom: '28px',
      paddingLeft: '28px',
      boxShadow: '0px 12px 32px -4px rgba(19, 20, 22, 0.08)',
    },
  },
  {
    id: 'glass-surface',
    name: 'Glass Surface',
    category: 'Surface',
    description: 'Translucent surface with backdrop blur and crisp border.',
    styles: {
      backgroundColor: 'rgba(255, 255, 255, 0.72)',
      backdropFilter: 'blur(12px)',
      borderWidth: '1px',
      borderStyle: 'solid',
      borderColor: 'rgba(255, 255, 255, 0.4)',
      borderRadius: '16px',
      paddingTop: '24px',
      paddingRight: '24px',
      paddingBottom: '24px',
      paddingLeft: '24px',
    },
  },
  {
    id: 'rounded-button',
    name: 'Rounded Button',
    category: 'Button',
    description: 'Balanced 8px radius with crisp horizontal padding.',
    styles: {
      borderRadius: '8px',
      paddingTop: '10px',
      paddingRight: '20px',
      paddingBottom: '10px',
      paddingLeft: '20px',
      fontWeight: '500',
    },
  },
  {
    id: 'pill-button',
    name: 'Pill Button',
    category: 'Button',
    description: 'Full pill radius for modern call-to-action buttons.',
    styles: {
      borderRadius: '9999px',
      paddingTop: '10px',
      paddingRight: '24px',
      paddingBottom: '10px',
      paddingLeft: '24px',
      fontWeight: '600',
    },
  },
  {
    id: 'primary-action',
    name: 'Primary Action',
    category: 'Button',
    description: 'High-contrast accent fill with subtle elevation.',
    styles: {
      backgroundColor: '#1b6c80',
      color: '#ffffff',
      borderRadius: '8px',
      boxShadow: '0px 4px 12px 0px rgba(27, 108, 128, 0.25)',
    },
  },
  {
    id: 'secondary-action',
    name: 'Secondary Action',
    category: 'Button',
    description: 'Neutral surface fill with subtle 1px border.',
    styles: {
      backgroundColor: '#f2f5f7',
      color: '#131416',
      borderWidth: '1px',
      borderStyle: 'solid',
      borderColor: '#cbd2d9',
      borderRadius: '8px',
    },
  },
  {
    id: 'gradient-bg',
    name: 'Gradient Background',
    category: 'Effects',
    description: 'Clean directional teal-to-slate gradient.',
    styles: {
      backgroundImage: 'linear-gradient(135deg, #0f172a 0%, #1b6c80 100%)',
      color: '#ffffff',
    },
  },
  {
    id: 'section-spacing',
    name: 'Section Spacing',
    category: 'Spacing',
    description: 'Generous vertical section rhythm.',
    styles: {
      paddingTop: '64px',
      paddingRight: '24px',
      paddingBottom: '64px',
      paddingLeft: '24px',
    },
  },
  {
    id: 'minimal-border',
    name: 'Minimal Border',
    category: 'Effects',
    description: 'Crisp 1px structural hairline border.',
    styles: {
      borderWidth: '1px',
      borderStyle: 'solid',
      borderColor: '#e2e6ea',
      borderRadius: '8px',
    },
  },
  {
    id: 'soft-shadow',
    name: 'Soft Shadow',
    category: 'Effects',
    description: 'Gentle ambient depth shadow.',
    styles: {
      boxShadow: '0px 8px 24px 0px rgba(15, 23, 42, 0.08)',
    },
  },
  {
    id: 'heading-display',
    name: 'Heading Display',
    category: 'Typography',
    description: 'Tight tracking, bold display typography.',
    styles: {
      fontSize: '42px',
      fontWeight: '700',
      lineHeight: '1.1',
      letterSpacing: '-0.03em',
    },
  },
];
