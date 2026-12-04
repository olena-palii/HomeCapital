// The appearance of the app (docs/design/user-interface.md 1.1): which set of color roles of index.css and
// themes.css, and which chart colors of chart-palettes.css, are in use.

/** The two kinds of theme: each named theme is one or the other. */
export type Theme = 'light' | 'dark';

/** Which kind of theme the app shows: that of the system, or always one of the two. */
export type ThemeMode = 'system' | Theme;

export type LightTheme = 'paper' | 'snow' | 'mist' | 'sage';
export type DarkTheme = 'night' | 'ink' | 'dusk' | 'moss';
export type ChartPalette = 'balanced' | 'soft' | 'pastel' | 'vivid';

/** What the Appearance settings choose. */
export type Appearance = {
  mode: ThemeMode;
  /** The theme shown when the app is light. */
  light: LightTheme;
  /** The theme shown when the app is dark. */
  dark: DarkTheme;
  /** The colors of charts when the app is light. */
  lightCharts: ChartPalette;
  /** The colors of charts when the app is dark. */
  darkCharts: ChartPalette;
};

export const themeModes: readonly { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** The light themes, the default one first. */
export const lightThemes: readonly { value: LightTheme; label: string }[] = [
  { value: 'paper', label: 'Paper' },
  { value: 'snow', label: 'Snow' },
  { value: 'mist', label: 'Mist' },
  { value: 'sage', label: 'Sage' },
];

/** The dark themes, the default one first. */
export const darkThemes: readonly { value: DarkTheme; label: string }[] = [
  { value: 'night', label: 'Night' },
  { value: 'ink', label: 'Ink' },
  { value: 'dusk', label: 'Dusk' },
  { value: 'moss', label: 'Moss' },
];

/** The chart colors, the default ones first. */
export const chartPalettes: readonly { value: ChartPalette; label: string }[] = [
  { value: 'balanced', label: 'Balanced' },
  { value: 'soft', label: 'Soft' },
  { value: 'pastel', label: 'Pastel' },
  { value: 'vivid', label: 'Vivid' },
];

export const defaultAppearance: Appearance = {
  mode: 'system',
  light: 'paper',
  dark: 'night',
  lightCharts: 'balanced',
  darkCharts: 'balanced',
};

/** Keys of the appearance in the storage of the page, kept after the app closes. */
const STORAGE_KEYS = {
  mode: 'theme',
  light: 'light-theme',
  dark: 'dark-theme',
  lightCharts: 'light-chart-colors',
  darkCharts: 'dark-chart-colors',
} as const;

/**
 * Keys of the background each kind of theme was last shown with. The script of index.html reads them, and the `theme`
 * key, to paint the window in that background before the app and its styles load.
 */
const BACKGROUND_KEYS: Record<Theme, string> = { light: 'light-background', dark: 'dark-background' };

/** The themes whose color roles are those of index.css itself, with no theme of themes.css on top. */
const BASE_THEMES: readonly string[] = ['snow', 'night'];

/** The stored value of a setting when it is one of its options, else the default. */
function stored<V extends string>(key: string, options: readonly { value: V }[], fallback: V): V {
  const value = localStorage.getItem(key);
  return options.find((option) => option.value === value)?.value ?? fallback;
}

/**
 * The appearance the app starts in.
 * @returns the appearance chosen before; a setting never chosen has its default.
 */
export function initialAppearance(): Appearance {
  return {
    mode: stored(STORAGE_KEYS.mode, themeModes, defaultAppearance.mode),
    light: stored(STORAGE_KEYS.light, lightThemes, defaultAppearance.light),
    dark: stored(STORAGE_KEYS.dark, darkThemes, defaultAppearance.dark),
    lightCharts: stored(STORAGE_KEYS.lightCharts, chartPalettes, defaultAppearance.lightCharts),
    darkCharts: stored(STORAGE_KEYS.darkCharts, chartPalettes, defaultAppearance.darkCharts),
  };
}

/** The system's own choice between light and dark, to read and to follow. */
export function systemDark(): MediaQueryList {
  return window.matchMedia('(prefers-color-scheme: dark)');
}

/**
 * Whether an appearance shows the app light or dark now.
 * @param appearance - the appearance.
 * @returns its own kind, or that of the system when it follows the system.
 */
export function shownKind(appearance: Appearance): Theme {
  if (appearance.mode !== 'system') return appearance.mode;
  return systemDark().matches ? 'dark' : 'light';
}

/**
 * The chart colors an appearance shows now.
 * @param appearance - the appearance.
 * @returns those of its light theme while the app is light, else those of its dark theme.
 */
export function shownCharts(appearance: Appearance): ChartPalette {
  return shownKind(appearance) === 'dark' ? appearance.darkCharts : appearance.lightCharts;
}

/**
 * Shows the app in an appearance: the color roles and the native controls follow it. The background shown is kept, so
 * the next start of the app paints it before anything loads.
 * @param appearance - the appearance to show.
 */
export function applyAppearance(appearance: Appearance): void {
  const theme = shownKind(appearance);
  const named = appearance[theme];
  const root = document.documentElement;
  root.dataset.theme = theme;
  if (BASE_THEMES.includes(named)) delete root.dataset.themeName;
  else root.dataset.themeName = named;
  const charts = shownCharts(appearance);
  if (charts === 'vivid') delete root.dataset.charts;
  else root.dataset.charts = charts;
  // The styles paint the background from here on; the one index.html painted would stay behind a later theme.
  root.style.backgroundColor = '';
  const background = getComputedStyle(root).getPropertyValue('--color-surface').trim();
  if (background) localStorage.setItem(BACKGROUND_KEYS[theme], background);
}

/**
 * Keeps an appearance for the next start of the app.
 * @param appearance - the chosen appearance.
 */
export function storeAppearance(appearance: Appearance): void {
  localStorage.setItem(STORAGE_KEYS.mode, appearance.mode);
  localStorage.setItem(STORAGE_KEYS.light, appearance.light);
  localStorage.setItem(STORAGE_KEYS.dark, appearance.dark);
  localStorage.setItem(STORAGE_KEYS.lightCharts, appearance.lightCharts);
  localStorage.setItem(STORAGE_KEYS.darkCharts, appearance.darkCharts);
}
