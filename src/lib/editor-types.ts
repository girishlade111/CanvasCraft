import type { CSSProperties } from 'react';

export type BlockType =
  | 'Navbar' | 'Hero' | 'Heading' | 'Text' | 'Button' | 'Image' | 'Gallery'
  | 'Features' | 'Pricing' | 'Testimonial' | 'FAQ' | 'Form' | 'Divider'
  | 'Spacer' | 'Video' | 'Embed' | 'Footer';

/** Backwards-compatible alias used by older imports. */
export type ComponentType = BlockType;
export type ComponentStyle = CSSProperties;

export interface EditorComponent {
  id: string;
  type: BlockType;
  props: Record<string, any>;
  styles: ComponentStyle;
  hiddenOnMobile?: boolean;
}

export interface SitePage {
  id: string;
  name: string;
  slug: string;
  title: string;
  description: string;
  blocks: EditorComponent[];
}

export interface SiteTheme {
  primary: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
  radius: number;
  maxWidth: number;
  font: string;
}

export interface SiteProject {
  version: 1;
  name: string;
  pages: SitePage[];
  activePageId: string;
  theme: SiteTheme;
  updatedAt: number;
}

export type PreviewDevice = 'desktop' | 'tablet' | 'mobile';
export type InspectorTab = 'block' | 'layers' | 'page' | 'site';

export interface LinkItem { label: string; url: string }
export interface ImageItem { src: string; alt: string }
export interface FeatureItem { title: string; text: string }
export interface PlanItem { name: string; price: string; features: string; cta: string; url: string }
export interface FaqItem { question: string; answer: string }
