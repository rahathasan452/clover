import { ReadingProgress, Bookmark, ReaderTheme, ViewMode } from '../types/reader';

const PROGRESS_PREFIX = 'clover_progress_';
const BOOKMARKS_PREFIX = 'clover_bookmarks_';
const ZOOM_PREFIX = 'clover_zoom_';
const THEME_KEY = 'clover_theme';
const VIEW_MODE_KEY = 'clover_view_mode';
const METADATA_OVERRIDES_KEY = 'clover_metadata_overrides';

const VALID_THEMES: readonly ReaderTheme[] = ['light', 'dark', 'sepia', 'oled'];
const VALID_VIEW_MODES: readonly ViewMode[] = ['continuous', 'single', 'dual'];

function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or SecurityError in restricted environments
  }
}

export function getSavedTheme(): ReaderTheme {
  const raw = safeGetItem(THEME_KEY) as ReaderTheme | null;
  return raw && VALID_THEMES.includes(raw) ? raw : 'dark';
}

export function saveTheme(theme: ReaderTheme): void {
  safeSetItem(THEME_KEY, theme);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme);
  }
}

export function getSavedViewMode(): ViewMode {
  const raw = safeGetItem(VIEW_MODE_KEY) as ViewMode | null;
  return raw && VALID_VIEW_MODES.includes(raw) ? raw : 'continuous';
}

export function saveViewMode(mode: ViewMode): void {
  safeSetItem(VIEW_MODE_KEY, mode);
}

export function getSavedBookZoom(bookId: string): number | null {
  const raw = safeGetItem(`${ZOOM_PREFIX}${bookId}`);
  if (!raw) return null;
  const parsed = parseFloat(raw);
  if (Number.isFinite(parsed) && parsed >= 0.35 && parsed <= 3.0) {
    return parsed;
  }
  return null;
}

export function saveBookZoom(bookId: string, scale: number): void {
  if (!Number.isFinite(scale)) return;
  const clamped = Math.max(0.35, Math.min(3.0, Number(scale.toFixed(2))));
  safeSetItem(`${ZOOM_PREFIX}${bookId}`, String(clamped));
}

export function getReadingProgress(bookId: string): ReadingProgress | null {
  try {
    const raw = safeGetItem(`${PROGRESS_PREFIX}${bookId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getAllReadingProgress(): Record<string, ReadingProgress> {
  const out: Record<string, ReadingProgress> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(PROGRESS_PREFIX)) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw) as ReadingProgress;
          const bookId = key.slice(PROGRESS_PREFIX.length);
          if (parsed && bookId) {
            out[bookId] = parsed;
          }
        } catch {
          // Ignore malformed entry
        }
      }
    }
  } catch {
    // Ignore restricted localStorage access
  }
  return out;
}

export function saveReadingProgress(bookId: string, currentPage: number, totalPages: number): void {
  try {
    const percent =
      totalPages > 0 ? Math.min(100, Math.max(0, Math.round((currentPage / totalPages) * 100))) : 0;
    const progress: ReadingProgress = {
      bookId,
      currentPage,
      totalPages,
      lastReadTimestamp: Date.now(),
      percent,
    };
    safeSetItem(`${PROGRESS_PREFIX}${bookId}`, JSON.stringify(progress));
  } catch (e) {
    console.error('Failed to save reading progress', e);
  }
}

export function getAllBookmarks(bookId: string): Bookmark[] {
  try {
    const raw = safeGetItem(`${BOOKMARKS_PREFIX}${bookId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function toggleBookmark(bookId: string, page: number, title?: string): boolean {
  try {
    const bookmarks = getAllBookmarks(bookId);
    const existingIndex = bookmarks.findIndex((b) => b.page === page);

    if (existingIndex !== -1) {
      bookmarks.splice(existingIndex, 1);
      safeSetItem(`${BOOKMARKS_PREFIX}${bookId}`, JSON.stringify(bookmarks));
      return false;
    } else {
      const newBm: Bookmark = {
        id: `${bookId}_p${page}_${Date.now()}`,
        bookId,
        page,
        title: title || `Page ${page}`,
        createdAt: Date.now(),
      };
      bookmarks.push(newBm);
      bookmarks.sort((a, b) => a.page - b.page);
      safeSetItem(`${BOOKMARKS_PREFIX}${bookId}`, JSON.stringify(bookmarks));
      return true;
    }
  } catch (e) {
    console.error('Failed to toggle bookmark', e);
    return false;
  }
}

export function removeBookmark(bookId: string, bookmarkId: string): Bookmark[] {
  try {
    const bookmarks = getAllBookmarks(bookId);
    const updated = bookmarks.filter((b) => b.id !== bookmarkId);
    safeSetItem(`${BOOKMARKS_PREFIX}${bookId}`, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}

export interface BookMetadataOverride {
  title?: string;
  author?: string;
  category?: string;
  tags?: string[];
  description?: string;
}

export function getBookMetadataOverrides(): Record<string, BookMetadataOverride> {
  try {
    const raw = safeGetItem(METADATA_OVERRIDES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveBookMetadataOverride(bookId: string, metadata: BookMetadataOverride): void {
  try {
    const current = getBookMetadataOverrides();
    current[bookId] = {
      ...(current[bookId] || {}),
      ...metadata,
    };
    safeSetItem(METADATA_OVERRIDES_KEY, JSON.stringify(current));
  } catch (e) {
    console.error('Failed to save metadata override', e);
  }
}
