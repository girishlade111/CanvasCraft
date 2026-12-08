import { describe, expect, it } from 'vitest';
import type { EditorComponent, SiteTheme } from '@/lib/editor-types';
import { defaultTheme, makeBlock } from '@/lib/editor-data';
import {
  isBlockHiddenOnDevice,
  resolveBlockStyle,
  resolveExportWrapCss,
  resolveResponsiveStyles,
} from '@/editor/rendering/style-resolver';
import {
  createRenderPolicyFlags,
  resolveRenderMode,
} from '@/editor/rendering/render-contract';

describe('Phase 01 shared style resolution & render policies', () => {
  const theme: SiteTheme = { ...defaultTheme, radius: 12, text: '#111827', buttonStyle: 'pill' };

  it('merges desktop -> tablet -> mobile styles cleanly without mutating inputs', () => {
    const block: EditorComponent = {
      ...makeBlock('Heading'),
      styles: { padding: '40px 24px', color: '#111111' },
      responsive: {
        tablet: { padding: '28px 20px', fontSize: '26px' },
        mobile: { padding: '16px 12px' },
      },
    };

    const desktop = resolveResponsiveStyles(block, 'desktop');
    const tablet = resolveResponsiveStyles(block, 'tablet');
    const mobile = resolveResponsiveStyles(block, 'mobile');

    expect(desktop.padding).toBe('40px 24px');
    expect(tablet.padding).toBe('28px 20px');
    expect(tablet.fontSize).toBe('26px');
    expect(mobile.padding).toBe('16px 12px');
    expect(mobile.fontSize).toBe('26px');
    expect(mobile.color).toBe('#111111');

    // Original inputs must remain untouched
    expect(block.styles.fontSize).toBeUndefined();
    expect(block.responsive?.mobile?.fontSize).toBeUndefined();
  });

  it('resolves device visibility flags accurately', () => {
    const block: EditorComponent = {
      ...makeBlock('Text'),
      hiddenOnDesktop: true,
      hiddenOnTablet: false,
      hiddenOnMobile: true,
    };
    expect(isBlockHiddenOnDevice(block, 'desktop')).toBe(true);
    expect(isBlockHiddenOnDevice(block, 'tablet')).toBe(false);
    expect(isBlockHiddenOnDevice(block, 'mobile')).toBe(true);
  });

  it('computes safe sanitized inline and export styles deterministically', () => {
    const block: EditorComponent = {
      ...makeBlock('Button'),
      styles: { padding: '12px 16px', background: 'expression(alert(1))' },
    };
    const resolved = resolveBlockStyle({
      block,
      theme,
      device: 'desktop',
      mode: 'preview',
    });
    expect(resolved.btnRadius).toBe(999);
    expect(resolved.wrap.padding).toBe('12px 16px');
    expect(resolved.wrap.background).toBeUndefined();

    const exportCss = resolveExportWrapCss(block, theme);
    expect(exportCss).toContain('padding:12px 16px');
    expect(exportCss).not.toContain('expression(');
  });

  it('enforces editor, preview, export, staging, and local-live rendering side-effect policies', () => {
    expect(resolveRenderMode('editor', false)).toBe('editor');
    expect(resolveRenderMode('site', true)).toBe('preview');
    expect(resolveRenderMode('site', false)).toBe('local-live');

    expect(createRenderPolicyFlags('editor', false)).toEqual({ editable: true, canPersist: false });
    expect(createRenderPolicyFlags('preview', false)).toEqual({ editable: false, canPersist: false });
    expect(createRenderPolicyFlags('export', false)).toEqual({ editable: false, canPersist: false });
    expect(createRenderPolicyFlags('local-live', true)).toEqual({ editable: false, canPersist: false });
    expect(createRenderPolicyFlags('staging', false)).toEqual({ editable: false, canPersist: true });
    expect(createRenderPolicyFlags('local-live', false)).toEqual({ editable: false, canPersist: true });
  });
});
