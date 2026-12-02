export const STUDIO_PORT = 8088;

export const LOCAL_STUDIO_API =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? '/api/studio'
    : `http://127.0.0.1:${STUDIO_PORT}/api/studio`;

export const CUSTOM_CATS_STORAGE = 'clover_studio_custom_categories';
export const GEMINI_KEY_STORAGE = 'clover_studio_gemini_key';

export function getCustomCategories(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_CATS_STORAGE);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export function saveCustomCategory(name: string): string[] {
  const trimmed = name.trim();
  const current = getCustomCategories();
  if (!trimmed) return current;
  if (current.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
    return current;
  }
  const next = [...current, trimmed];
  try {
    localStorage.setItem(CUSTOM_CATS_STORAGE, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}
