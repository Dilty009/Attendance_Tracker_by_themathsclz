import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { Theme } from '../hooks/useTheme';

interface ThemeToggleProps {
  theme: Theme;
  onToggle: () => void;
  className?: string;
}

/** Sun / moon pill switch for light and dark mode. */
export const ThemeToggle: React.FC<ThemeToggleProps> = ({ theme, onToggle, className = '' }) => {
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Light mode' : 'Dark mode'}
      onClick={onToggle}
      className={`relative inline-flex h-9 w-[4.25rem] shrink-0 items-center rounded-full border border-white/15 bg-white/10 p-1 transition active:scale-95 ${className}`}
    >
      <Sun className="absolute left-2 h-4 w-4 text-white/60" />
      <Moon className="absolute right-2 h-4 w-4 text-white/60" />
      <span
        className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full bg-white text-neutral-950 shadow-md transition-transform duration-200 ${
          isDark ? 'translate-x-8' : 'translate-x-0'
        }`}
      >
        {isDark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
      </span>
    </button>
  );
};
