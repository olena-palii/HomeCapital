// The theme of the app (docs/design/user-interface.md 1.1): which set of color roles of index.css is in use.

export type Theme = 'light' | 'dark';

/** Key of the chosen theme in the storage of the page, kept after the app closes. */
const STORAGE_KEY = 'theme';

/**
 * The theme the app starts in.
 * @returns the theme chosen before, else the theme of the system.
 */
export function initialTheme(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Shows the app in a theme: the color roles and the native controls follow it.
 * @param theme - the theme to show.
 */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

/**
 * Keeps the choice of a theme for the next start of the app.
 * @param theme - the chosen theme.
 */
export function storeTheme(theme: Theme): void {
  localStorage.setItem(STORAGE_KEY, theme);
}
