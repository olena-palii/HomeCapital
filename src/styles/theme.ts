export type Theme = 'light' | 'dark';

export const themeModes = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const;

export type ThemeMode = (typeof themeModes)[number]['value'];

export type ThemeSwatch = readonly [surface: string, mutedSurface: string, accent: string];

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

export function chartPaletteOptions(
  kind: Theme,
): readonly { value: ChartPalette; label: string; swatch: ThemeSwatch }[] {
  return chartPalettes.map(({ value, label, swatch, darkSwatch }) => ({
    value,
    label,
    swatch: kind === 'dark' ? darkSwatch : swatch,
  }));
}

export type Appearance = {
  mode: ThemeMode;
  light: LightTheme;
  dark: DarkTheme;
  lightCharts: ChartPalette;
  darkCharts: ChartPalette;
};

export const defaultAppearance: Appearance = {
  mode: 'system',
  light: 'paper',
  dark: 'ash',
  lightCharts: 'balanced',
  darkCharts: 'balanced',
};

const STORAGE_KEYS_KEPT_AFTER_CLOSE = {
  mode: 'theme',
  light: 'light-theme',
  dark: 'dark-theme',
  lightCharts: 'light-chart-colors',
  darkCharts: 'dark-chart-colors',
} as const;

const BACKGROUND_KEYS_READ_BY_INDEX_HTML: Record<Theme, string> = {
  light: 'light-background',
  dark: 'dark-background',
};

function storedOrDefault<V extends string>(key: string, options: readonly { value: V }[], fallback: V): V {
  const value = localStorage.getItem(key);
  return options.find((option) => option.value === value)?.value ?? fallback;
}

export function initialAppearance(): Appearance {
  return {
    mode: storedOrDefault(STORAGE_KEYS_KEPT_AFTER_CLOSE.mode, themeModes, defaultAppearance.mode),
    light: storedOrDefault(STORAGE_KEYS_KEPT_AFTER_CLOSE.light, lightThemes, defaultAppearance.light),
    dark: storedOrDefault(STORAGE_KEYS_KEPT_AFTER_CLOSE.dark, darkThemes, defaultAppearance.dark),
    lightCharts: storedOrDefault(
      STORAGE_KEYS_KEPT_AFTER_CLOSE.lightCharts,
      chartPalettes,
      defaultAppearance.lightCharts,
    ),
    darkCharts: storedOrDefault(STORAGE_KEYS_KEPT_AFTER_CLOSE.darkCharts, chartPalettes, defaultAppearance.darkCharts),
  };
}

export function systemDark(): MediaQueryList {
  return window.matchMedia('(prefers-color-scheme: dark)');
}

export function shownKind(appearance: Appearance): Theme {
  if (appearance.mode !== 'system') return appearance.mode;
  return systemDark().matches ? 'dark' : 'light';
}

export function shownCharts(appearance: Appearance): ChartPalette {
  return shownKind(appearance) === 'dark' ? appearance.darkCharts : appearance.lightCharts;
}

const PALETTE_OF_BASE_STYLES: ChartPalette = 'vivid';

function clearBackgroundPaintedByIndexHtml(root: HTMLElement): void {
  root.style.backgroundColor = '';
}

export function applyAppearance(appearance: Appearance): void {
  const theme = shownKind(appearance);
  const named = appearance[theme];
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.themeName = named;
  const charts = shownCharts(appearance);
  if (charts === PALETTE_OF_BASE_STYLES) delete root.dataset.charts;
  else root.dataset.charts = charts;
  clearBackgroundPaintedByIndexHtml(root);
  const background = getComputedStyle(root).getPropertyValue('--color-surface').trim();
  if (background) localStorage.setItem(BACKGROUND_KEYS_READ_BY_INDEX_HTML[theme], background);
}

export function storeAppearance(appearance: Appearance): void {
  localStorage.setItem(STORAGE_KEYS_KEPT_AFTER_CLOSE.mode, appearance.mode);
  localStorage.setItem(STORAGE_KEYS_KEPT_AFTER_CLOSE.light, appearance.light);
  localStorage.setItem(STORAGE_KEYS_KEPT_AFTER_CLOSE.dark, appearance.dark);
  localStorage.setItem(STORAGE_KEYS_KEPT_AFTER_CLOSE.lightCharts, appearance.lightCharts);
  localStorage.setItem(STORAGE_KEYS_KEPT_AFTER_CLOSE.darkCharts, appearance.darkCharts);
}
