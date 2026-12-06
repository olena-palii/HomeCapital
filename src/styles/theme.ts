// The appearance of the app (docs/design/user-interface.md 1.1): which set of color roles of index.css and
// themes.css, and which chart colors of chart-palettes.css, are in use.

/** The two kinds of theme: each named theme is one or the other. */
export type Theme = 'light' | 'dark';

export const themeModes = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const;

/** Which kind of theme the app shows: that of the system, or always one of the two. */
export type ThemeMode = (typeof themeModes)[number]['value'];

/** Three representative preview colors for a theme: surface, muted surface, and action/accent. */
export type ThemeSwatch = readonly [string, string, string];

/** The light themes, the default one first. */
export const lightThemes = [
  { value: 'paper', label: 'Paper', swatch: ['#fcfbf8', '#eeebe4', '#2f2b26'] },
  { value: 'snow', label: 'Snow', swatch: ['#ffffff', '#f3f4f6', '#1f2937'] },
  { value: 'stone', label: 'Stone', swatch: ['#f8f8f8', '#e7e7e7', '#262626'] },
  { value: 'linen', label: 'Linen', swatch: ['#f6f1e7', '#e3dac8', '#2f2920'] },
  { value: 'mist', label: 'Mist', swatch: ['#fbfcfd', '#e9edf2', '#27374d'] },
  { value: 'sage', label: 'Sage', swatch: ['#fafbf9', '#e8ece7', '#2b3a31'] },
  { value: 'heather', label: 'Heather', swatch: ['#fbfafc', '#eae6f0', '#31293d'] },
] as const satisfies readonly { value: string; label: string; swatch: ThemeSwatch }[];

export type LightTheme = (typeof lightThemes)[number]['value'];

/** The dark themes, the default one first. */
export const darkThemes = [
  { value: 'ash', label: 'Ash', swatch: ['#272727', '#3b3b3b', '#dfdfdf'] },
  { value: 'night', label: 'Night', swatch: ['#1f1f22', '#323238', '#d6d6dc'] },
  { value: 'graphite', label: 'Graphite', swatch: ['#1c1c1c', '#303030', '#dadada'] },
  { value: 'obsidian', label: 'Obsidian', swatch: ['#111111', '#262626', '#d8d8d8'] },
  { value: 'ink', label: 'Ink', swatch: ['#1d1b19', '#322f2b', '#d9d2c5'] },
  { value: 'dusk', label: 'Dusk', swatch: ['#181c24', '#2b3240', '#c8d0e0'] },
  { value: 'moss', label: 'Moss', swatch: ['#171b18', '#2a312b', '#cbd6cb'] },
] as const satisfies readonly { value: string; label: string; swatch: ThemeSwatch }[];

export type DarkTheme = (typeof darkThemes)[number]['value'];

/** The chart colors, from most saturated to lightest (Balanced is the default). */
export const chartPalettes = [
  {
    value: 'vivid',
    label: 'Vivid',
    swatch: ['#2563eb', '#10b981', '#fb923c'],
    darkSwatch: ['#2563eb', '#10b981', '#fb923c'],
  },
  {
    value: 'balanced',
    label: 'Balanced',
    swatch: ['#386ad8', '#28b186', '#f09653'],
    darkSwatch: ['#4879e0', '#36b88e', '#f29c5c'],
  },
  {
    value: 'soft',
    label: 'Soft',
    swatch: ['#4a72c4', '#3fa98a', '#e59a6a'],
    darkSwatch: ['#6a8fd6', '#5cb89b', '#e8a67c'],
  },
  {
    value: 'pastel',
    label: 'Pastel',
    swatch: ['#8fa8dc', '#8fcbb7', '#efc0a2'],
    darkSwatch: ['#8fa8dc', '#8fcbb7', '#efc0a2'],
  },
] as const satisfies readonly { value: string; label: string; swatch: ThemeSwatch; darkSwatch: ThemeSwatch }[];

export type ChartPalette = (typeof chartPalettes)[number]['value'];

/** Chart palette options with swatches matching a light or dark theme. */
export function chartPaletteOptions(
  kind: Theme,
): readonly { value: ChartPalette; label: string; swatch: ThemeSwatch }[] {
  return chartPalettes.map(({ value, label, swatch, darkSwatch }) => ({
    value,
    label,
    swatch: kind === 'dark' ? darkSwatch : swatch,
  }));
}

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

export const defaultAppearance: Appearance = {
  mode: 'system',
  light: 'paper',
  dark: 'ash',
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
  root.dataset.themeName = named;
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
