import type { BlockType } from '@/lib/editor-types';

const STORAGE_KEY = 'cc_library_prefs_v1';
const MAX_RECENT = 12;

export interface LibraryPreferences {
  favorites: BlockType[];
  recent: BlockType[];
}

const DEFAULT_PREFS: LibraryPreferences = {
  favorites: ['Section', 'Heading', 'Text', 'Button', 'Image', 'Card'],
  recent: [],
};

export function loadLibraryPreferences(): LibraryPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_PREFS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<LibraryPreferences>;
    return {
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites.filter((x): x is BlockType => typeof x === 'string') : DEFAULT_PREFS.favorites,
      recent: Array.isArray(parsed.recent) ? parsed.recent.filter((x): x is BlockType => typeof x === 'string').slice(0, MAX_RECENT) : [],
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveLibraryPreferences(prefs: LibraryPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota errors on ephemeral UI preferences
  }
}

export function toggleFavoriteBlock(prefs: LibraryPreferences, type: BlockType): LibraryPreferences {
  const exists = prefs.favorites.includes(type);
  const next: LibraryPreferences = {
    ...prefs,
    favorites: exists ? prefs.favorites.filter((t) => t !== type) : [type, ...prefs.favorites],
  };
  saveLibraryPreferences(next);
  return next;
}

export function recordRecentBlock(prefs: LibraryPreferences, type: BlockType): LibraryPreferences {
  const next: LibraryPreferences = {
    ...prefs,
    recent: [type, ...prefs.recent.filter((t) => t !== type)].slice(0, MAX_RECENT),
  };
  saveLibraryPreferences(next);
  return next;
}

export function clearRecentBlocks(prefs: LibraryPreferences): LibraryPreferences {
  const next: LibraryPreferences = { ...prefs, recent: [] };
  saveLibraryPreferences(next);
  return next;
}
