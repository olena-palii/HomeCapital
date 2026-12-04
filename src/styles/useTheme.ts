import { useLayoutEffect, useState } from 'react';
import { applyTheme, initialTheme, storeTheme } from './theme';
import type { Theme } from './theme';

/**
 * The theme and its switch (user-interface.md 3.2), for the header of the app and of the gallery.
 * @returns the theme shown, and `toggle`, which shows the other one and keeps the choice.
 */
export function useTheme(): { theme: Theme; toggle: () => void } {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  // Before the first paint, so the app never shows in the other theme first.
  useLayoutEffect(() => applyTheme(theme), [theme]);
  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    storeTheme(next);
    setTheme(next);
  };
  return { theme, toggle };
}
