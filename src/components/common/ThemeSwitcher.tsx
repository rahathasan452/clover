import React from 'react';
import { Moon, Coffee, Sparkles, Sun } from 'lucide-react';
import { ReaderTheme } from '../../types/reader';

interface ThemeSwitcherProps {
  currentTheme: ReaderTheme;
  onThemeChange: (theme: ReaderTheme) => void;
  size?: 'sm' | 'md';
  surfaceClass?: string;
}

const THEME_OPTIONS: Array<{
  id: ReaderTheme;
  label: string;
  activeClass: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'dark',
    label: 'Night Mode (Slate Charcoal)',
    activeClass: 'bg-sky-600 text-white shadow-sm',
    Icon: Moon,
  },
  {
    id: 'sepia',
    label: 'Sepia Mode (Warm Paper)',
    activeClass: 'bg-amber-600 text-white shadow-sm',
    Icon: Coffee,
  },
  {
    id: 'oled',
    label: 'OLED Mode (Pitch Black)',
    activeClass: 'bg-zinc-800 text-sky-400 border border-sky-500/30 shadow-sm',
    Icon: Sparkles,
  },
  {
    id: 'light',
    label: 'Day Mode (Soft Paper White)',
    activeClass: 'bg-blue-600 text-white shadow-sm',
    Icon: Sun,
  },
];

export function ThemeSwitcher({
  currentTheme,
  onThemeChange,
  size = 'md',
  surfaceClass = 'bg-surface',
}: ThemeSwitcherProps) {
  const padClass = size === 'sm' ? 'p-1' : 'p-1';
  const iconClass = size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5';

  return (
    <div
      role="group"
      aria-label="Color theme"
      className={`flex items-center p-0.5 rounded-xl ${surfaceClass} border border-subtle shadow-xs`}
    >
      {THEME_OPTIONS.map(({ id, label, activeClass, Icon }) => {
        const isActive = currentTheme === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onThemeChange(id)}
            title={label}
            aria-label={label}
            aria-pressed={isActive}
            className={`${padClass} rounded-lg transition-all ${
              isActive ? activeClass : 'text-muted hover:text-main'
            }`}
          >
            <Icon className={iconClass} />
          </button>
        );
      })}
    </div>
  );
}
