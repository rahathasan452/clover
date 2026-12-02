import type { ReaderTheme } from '../types/reader';

export const PDF_THEME_FILTERS: Record<ReaderTheme, string> = {
  dark: 'invert(0.88) hue-rotate(180deg) contrast(1.05) brightness(0.95)',
  oled: 'invert(0.92) hue-rotate(180deg) contrast(1.12) brightness(0.9)',
  sepia: 'sepia(0.35) contrast(0.96) brightness(0.98)',
  light: '',
};

export function isLightColor(hex: string): boolean {
  const clean = hex.trim().replace(/^#/, '');
  let full = clean;
  if (clean.length === 3) {
    full = clean
      .split('')
      .map((ch) => ch + ch)
      .join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return false;
  }
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  return luminance > 170;
}
