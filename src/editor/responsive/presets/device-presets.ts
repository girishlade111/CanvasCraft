import {
  VIEWPORT_HEIGHT_MAX,
  VIEWPORT_HEIGHT_MIN,
  VIEWPORT_WIDTH_MAX,
  VIEWPORT_WIDTH_MIN,
  type DevicePreset,
  type ViewportOrientation,
} from '@/editor/responsive/types/responsive-types';

/**
 * Generic CSS viewport presets for responsive testing.
 * These represent logical CSS viewport dimensions only and remain separate from
 * project CSS media query breakpoints.
 */
export const DEVICE_PRESETS: readonly DevicePreset[] = [
  {
    id: 'small-mobile',
    name: 'Small Mobile',
    category: 'mobile',
    width: 320,
    height: 568,
    description: 'Compact mobile CSS viewport (320 x 568)',
  },
  {
    id: 'mobile',
    name: 'Mobile',
    category: 'mobile',
    width: 390,
    height: 844,
    description: 'Standard mobile CSS viewport (390 x 844)',
  },
  {
    id: 'large-mobile',
    name: 'Large Mobile',
    category: 'mobile',
    width: 430,
    height: 932,
    description: 'Large mobile CSS viewport (430 x 932)',
  },
  {
    id: 'small-tablet',
    name: 'Small Tablet',
    category: 'tablet',
    width: 600,
    height: 960,
    description: 'Compact tablet CSS viewport (600 x 960)',
  },
  {
    id: 'tablet',
    name: 'Tablet',
    category: 'tablet',
    width: 768,
    height: 1024,
    description: 'Standard tablet portrait CSS viewport (768 x 1024)',
  },
  {
    id: 'tablet-landscape',
    name: 'Tablet Landscape',
    category: 'tablet',
    width: 1024,
    height: 768,
    description: 'Tablet landscape CSS viewport (1024 x 768)',
  },
  {
    id: 'laptop',
    name: 'Laptop',
    category: 'laptop',
    width: 1280,
    height: 800,
    description: 'Standard laptop CSS viewport (1280 x 800)',
  },
  {
    id: 'desktop',
    name: 'Desktop',
    category: 'desktop',
    width: 1440,
    height: 900,
    description: 'Standard desktop CSS viewport (1440 x 900)',
  },
  {
    id: 'large-desktop',
    name: 'Large Desktop',
    category: 'desktop',
    width: 1920,
    height: 1080,
    description: 'Full HD desktop CSS viewport (1920 x 1080)',
  },
  {
    id: 'ultrawide',
    name: 'Ultrawide',
    category: 'desktop',
    width: 2560,
    height: 1080,
    description: 'Ultrawide desktop CSS viewport (2560 x 1080)',
  },
] as const;

export function clampViewportWidth(width: number): number {
  if (!Number.isFinite(width)) return 1280;
  return Math.round(Math.max(VIEWPORT_WIDTH_MIN, Math.min(VIEWPORT_WIDTH_MAX, width)));
}

export function clampViewportHeight(height: number): number {
  if (!Number.isFinite(height)) return 800;
  return Math.round(Math.max(VIEWPORT_HEIGHT_MIN, Math.min(VIEWPORT_HEIGHT_MAX, height)));
}

export function getDevicePresetById(id: string | null | undefined): DevicePreset | undefined {
  if (!id) return undefined;
  return DEVICE_PRESETS.find((p) => p.id === id);
}

export function getOrientedDimensions(
  width: number,
  height: number,
  orientation: ViewportOrientation
): { width: number; height: number } {
  const w = clampViewportWidth(width);
  const h = clampViewportHeight(height);
  if (orientation === 'portrait') {
    return {
      width: clampViewportWidth(Math.min(w, h)),
      height: clampViewportHeight(Math.max(w, h)),
    };
  }
  return {
    width: clampViewportWidth(Math.max(w, h)),
    height: clampViewportHeight(Math.min(w, h)),
  };
}

export function inferOrientation(width: number, height: number): ViewportOrientation {
  return width >= height ? 'landscape' : 'portrait';
}

export function detectDevicePresetForDimensions(width: number, height?: number): DevicePreset | null {
  for (const preset of DEVICE_PRESETS) {
    if (preset.width === width && (height === undefined || preset.height === height)) {
      return preset;
    }
  }
  return null;
}
