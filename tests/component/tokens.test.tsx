import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { chartSeriesColors } from '../../src/styles/chart-colors';
import { applyAppearance, chartPalettes, darkThemes, defaultAppearance, lightThemes } from '../../src/styles/theme';

const REQUIRED_COLOR_TOKENS = [
  '--color-surface',
  '--color-surface-muted',
  '--color-surface-subtle',
  '--color-surface-elevated',
  '--color-border',
  '--color-border-strong',
  '--color-border-hover',
  '--color-text',
  '--color-text-secondary',
  '--color-text-muted',
  '--color-text-faint',
  '--color-heading',
  '--color-ink',
  '--color-primary',
  '--color-primary-hover',
  '--color-on-primary',
  '--color-action',
  '--color-action-hover',
  '--color-on-action',
  '--color-focus',
  '--color-accent',
  '--color-accent-strong',
  '--color-link',
  '--color-link-hover',
  '--color-danger',
  '--color-danger-light',
  '--color-danger-strong',
  '--color-danger-soft',
  '--color-danger-text',
  '--color-success',
  '--color-success-light',
  '--color-success-strong',
  '--color-success-soft',
  '--color-success-text',
  '--color-warning',
  '--color-warning-light',
  '--color-warning-medium',
  '--color-warning-soft',
  '--color-warning-text',
  '--color-on-warning',
  '--color-info-soft',
  '--color-info-border',
  '--color-info-text',
] as const;

type Rgb = [number, number, number];
type Rgba = [number, number, number, number];

let colorCanvasCtx: CanvasRenderingContext2D | null = null;

function parseComputedColor(value: string): Rgba {
  const match = value.match(
    /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d+(?:\.\d+)?))?\s*\)$/,
  );
  if (match) {
    return [Number(match[1]), Number(match[2]), Number(match[3]), match[4] === undefined ? 1 : Number(match[4])];
  }
  // Resolve modern CSS color spaces (`oklch(...)`, `color(srgb ...)`) via Chromium's canvas color engine.
  if (!colorCanvasCtx) {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    colorCanvasCtx = canvas.getContext('2d', { willReadFrequently: true });
  }
  if (!colorCanvasCtx) throw new Error(`Unsupported computed color format: ${value}`);
  colorCanvasCtx.clearRect(0, 0, 1, 1);
  colorCanvasCtx.fillStyle = value;
  colorCanvasCtx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = colorCanvasCtx.getImageData(0, 0, 1, 1).data;
  return [r, g, b, a / 255];
}

function compositeOver(fg: Rgba, bg: Rgb): Rgb {
  const [r, g, b, a] = fg;
  if (a >= 1) return [r, g, b];
  return [a * r + (1 - a) * bg[0], a * g + (1 - a) * bg[1], a * b + (1 - a) * bg[2]];
}

function relativeLuminance([r, g, b]: Rgb): number {
  const linear = [r, g, b].map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(c1: Rgb, c2: Rgb): number {
  const l1 = relativeLuminance(c1);
  const l2 = relativeLuminance(c2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function resolveTokenRgba(probe: HTMLElement, token: string): Rgba {
  probe.style.color = '';
  probe.style.color = `var(--color-${token})`;
  return parseComputedColor(getComputedStyle(probe).color);
}

async function styleOf(className: string): Promise<CSSStyleDeclaration> {
  const screen = await render(<div className={className}>{className}</div>);
  return getComputedStyle(screen.getByText(className, { exact: true }).element());
}

describe('design tokens', () => {
  afterEach(() => {
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.themeName;
    delete document.documentElement.dataset.charts;
    localStorage.clear();
  });

  it('showing a theme keeps its background for the next start, and takes off the one the start painted', () => {
    document.documentElement.style.backgroundColor = 'rgb(1, 2, 3)';

    applyAppearance({ ...defaultAppearance, mode: 'dark', dark: 'dusk' });
    applyAppearance({ ...defaultAppearance, mode: 'light', light: 'snow' });

    expect(document.documentElement.style.backgroundColor).toBe('');
    expect([localStorage.getItem('dark-background'), localStorage.getItem('light-background')]).toEqual([
      '#181c24',
      '#ffffff',
    ]);
  });

  it('role classes resolve to the light-theme colors of their roles', async () => {
    expect((await styleOf('bg-surface')).backgroundColor).toBe('rgb(255, 255, 255)');
    expect((await styleOf('text-text')).color).toBe('rgb(55, 65, 81)');
    expect((await styleOf('border border-border')).borderTopColor).toBe('rgb(229, 231, 235)');
    expect((await styleOf('text-danger-light')).color).toBe('rgb(200, 50, 44)');
  });

  it('in the dark theme role classes resolve to the dark colors of their roles, and native controls are dark', async () => {
    document.documentElement.dataset.theme = 'dark';

    expect((await styleOf('bg-surface')).backgroundColor).toBe('rgb(31, 31, 34)');
    expect((await styleOf('text-text')).color).toBe('rgb(228, 228, 231)');
    expect((await styleOf('border border-border')).borderTopColor).toBe('rgb(63, 63, 70)');
    expect((await styleOf('text-danger-light')).color).toBe('rgb(232, 132, 127)');
    expect(getComputedStyle(document.body).backgroundColor).toBe('rgb(31, 31, 34)');
    expect(getComputedStyle(document.documentElement).colorScheme).toBe('dark');
  });

  it('a role without a dark value keeps its light color in the dark theme', async () => {
    document.documentElement.dataset.theme = 'dark';

    expect((await styleOf('text-on-primary')).color).toBe('rgb(255, 255, 255)');
  });

  it('the info roles are a soft blue with dark text in the light theme, and a dark blue with light text in the dark one', async () => {
    const badge = await styleOf('border border-info-border bg-info-soft text-info-text');
    const [lightBg, lightBorder, lightText] = [badge.backgroundColor, badge.borderTopColor, badge.color].map(
      parseComputedColor,
    );
    expect(relativeLuminance([lightBg[0], lightBg[1], lightBg[2]])).toBeGreaterThan(0.75);
    expect(lightBg[2]).toBeGreaterThan(lightBg[0]);
    expect(lightBorder[2]).toBeGreaterThan(lightBorder[0]);
    expect([lightText[0], lightText[1], lightText[2]]).toEqual([29, 78, 216]);

    document.documentElement.dataset.theme = 'dark';

    const [darkBg, darkBorder, darkText] = [badge.backgroundColor, badge.borderTopColor, badge.color].map(
      parseComputedColor,
    );
    expect(relativeLuminance([darkBg[0], darkBg[1], darkBg[2]])).toBeLessThan(0.1);
    expect(darkBg[2]).toBeGreaterThan(darkBg[0]);
    expect(darkBorder[2]).toBeGreaterThan(darkBorder[0]);
    expect([darkText[0], darkText[1], darkText[2]]).toEqual([163, 192, 240]);
  });

  it('the primary button is dark with white text in the light theme, and light with dark text in the dark one', async () => {
    const button = await styleOf('bg-action text-on-action');
    expect([button.backgroundColor, button.color]).toEqual(['rgb(31, 41, 55)', 'rgb(255, 255, 255)']);

    document.documentElement.dataset.theme = 'dark';

    expect([button.backgroundColor, button.color]).toEqual(['rgb(214, 214, 220)', 'rgb(24, 24, 27)']);
    // What else is primary stays a gray under white: tooltips, checked checkboxes, the active menu item.
    const primary = await styleOf('bg-primary text-on-primary');
    expect([primary.backgroundColor, primary.color]).toEqual(['rgb(82, 82, 91)', 'rgb(255, 255, 255)']);
  });

  it('the app mark and the Net Worth line are dark in the light theme and light in the dark one', async () => {
    const mark = await styleOf('fill-ink');
    const screen = await render(<div style={{ color: chartSeriesColors.netWorth }}>Net Worth</div>);
    const line = getComputedStyle(screen.getByText('Net Worth').element());
    expect([mark.fill, line.color]).toEqual(['rgb(31, 41, 55)', 'rgb(31, 41, 55)']);

    document.documentElement.dataset.theme = 'dark';

    expect([mark.fill, line.color]).toEqual(['rgb(228, 228, 231)', 'rgb(228, 228, 231)']);
  });

  it('a chart color keeps its hue in every chart colors: Vivid as it is, Soft less saturated and lighter in a dark theme, Balanced halfway between them, Pastel a light tint', async () => {
    const screen = await render(<div style={{ color: chartSeriesColors.regular }}>Regular</div>);
    const color = () => getComputedStyle(screen.getByText('Regular').element()).color;
    expect(color()).toBe('rgb(37, 99, 235)');

    document.documentElement.dataset.charts = 'soft';
    expect(color()).toBe('rgb(74, 114, 196)');

    document.documentElement.dataset.theme = 'dark';
    expect(color()).toBe('rgb(106, 143, 214)');

    document.documentElement.dataset.charts = 'balanced';
    expect(color()).toBe('rgb(72, 121, 224)');

    delete document.documentElement.dataset.theme;
    expect(color()).toBe('rgb(56, 106, 216)');

    document.documentElement.dataset.charts = 'pastel';
    expect(color()).toBe('rgb(143, 168, 220)');
  });

  it('a theme leaves the chart colors as they are', async () => {
    const screen = await render(<div style={{ color: chartSeriesColors.regular }}>Regular</div>);
    document.documentElement.dataset.themeName = 'paper';

    expect(getComputedStyle(screen.getByText('Regular').element()).color).toBe('rgb(37, 99, 235)');
  });

  it('a link is one blue in every light theme and one in every dark theme, whatever the accent of the theme is', async () => {
    const link = await styleOf('text-link');
    const inEvery = (themes: (string | undefined)[], color: string) => {
      for (const theme of themes) {
        if (theme) document.documentElement.dataset.themeName = theme;
        else delete document.documentElement.dataset.themeName;
        expect(link.color).toBe(color);
      }
    };
    inEvery([undefined, ...lightThemes.map((t) => t.value)], 'rgb(46, 94, 201)');

    document.documentElement.dataset.theme = 'dark';
    inEvery([undefined, ...darkThemes.map((t) => t.value)], 'rgb(107, 160, 247)');
    expect((await styleOf('text-link-hover')).color).toBe('rgb(147, 185, 250)');
  });

  it('semantic button colors adapt automatically via lightness/chroma knobs across dark themes', async () => {
    const remove = await styleOf('bg-danger');
    applyAppearance({ ...defaultAppearance, mode: 'dark', dark: 'ash' });
    const ashDanger = parseComputedColor(remove.backgroundColor);
    applyAppearance({ ...defaultAppearance, mode: 'dark', dark: 'obsidian' });
    const obsidianDanger = parseComputedColor(remove.backgroundColor);

    // Obsidian is deeper so its button is slightly calmer/darker than Ash's.
    expect(relativeLuminance([obsidianDanger[0], obsidianDanger[1], obsidianDanger[2]])).toBeLessThan(
      relativeLuminance([ashDanger[0], ashDanger[1], ashDanger[2]]),
    );
  });

  it('the halo of a status dot is translucent in the dark theme and tinted over surface in the light theme', async () => {
    const danger = await styleOf('bg-danger-halo');
    const neutral = await styleOf('bg-neutral-halo');
    const lightDanger = parseComputedColor(danger.backgroundColor);
    expect(lightDanger[3]).toBe(1);
    expect(lightDanger[0]).toBeGreaterThan(lightDanger[1]);
    expect(neutral.backgroundColor).toBe('rgb(243, 244, 246)');

    document.documentElement.dataset.theme = 'dark';

    const darkDanger = parseComputedColor(danger.backgroundColor);
    expect(darkDanger[3]).toBeCloseTo(0.3, 1);
    expect(neutral.backgroundColor).toBe('rgba(113, 113, 122, 0.3)');
  });

  it('message boxes adapt to the surface of each dark theme without sinking below it', async () => {
    const success = await styleOf('bg-success-soft');
    const surface = await styleOf('bg-surface');

    applyAppearance({ ...defaultAppearance, mode: 'dark', dark: 'obsidian' });
    const obsidianBox = parseComputedColor(success.backgroundColor);
    const obsidianSurf = parseComputedColor(surface.backgroundColor);

    applyAppearance({ ...defaultAppearance, mode: 'dark', dark: 'ash' });
    const ashBox = parseComputedColor(success.backgroundColor);
    const ashSurf = parseComputedColor(surface.backgroundColor);

    // Ash's success-soft is lighter than Obsidian's and brighter than Ash's own surface.
    expect(relativeLuminance([ashBox[0], ashBox[1], ashBox[2]])).toBeGreaterThan(
      relativeLuminance([obsidianBox[0], obsidianBox[1], obsidianBox[2]]),
    );
    expect(relativeLuminance([ashBox[0], ashBox[1], ashBox[2]])).toBeGreaterThan(
      relativeLuminance([ashSurf[0], ashSurf[1], ashSurf[2]]),
    );
    expect(relativeLuminance([obsidianBox[0], obsidianBox[1], obsidianBox[2]])).toBeGreaterThan(
      relativeLuminance([obsidianSurf[0], obsidianSurf[1], obsidianSurf[2]]),
    );
  });

  it('font-title gives Inter 20px semibold, and font-numeric JetBrains Mono 14px with tabular figures', async () => {
    const title = await styleOf('font-title');
    expect(title.fontFamily).toMatch(/^Inter,/);
    expect(title.fontSize).toBe('20px');
    expect(title.fontWeight).toBe('600');

    const numeric = await styleOf('font-numeric');
    expect(numeric.fontFamily).toMatch(/^"JetBrains Mono",/);
    expect(numeric.fontSize).toBe('14px');
    expect(numeric.fontVariantNumeric).toBe('tabular-nums');
  });

  it('the bundled Inter and JetBrains Mono are loaded, not a fallback font', async () => {
    for (const font of ['400 14px Inter', '700 14px Inter', '400 14px "JetBrains Mono"', '500 14px "JetBrains Mono"']) {
      const faces = await document.fonts.load(font);
      expect(
        faces.map((face) => face.status),
        font,
      ).toEqual(['loaded']);
    }
  });

  it('body uses Inter, the text color, and the surface background', () => {
    const body = getComputedStyle(document.body);

    expect(body.fontFamily).toMatch(/^Inter,/);
    expect(body.fontSize).toBe('14px');
    expect(body.color).toBe('rgb(55, 65, 81)');
    expect(body.backgroundColor).toBe('rgb(255, 255, 255)');
  });

  it('every light and dark theme defines all required color tokens', () => {
    const appearances = [
      ...lightThemes.map((t) => ({ ...defaultAppearance, mode: 'light' as const, light: t.value })),
      ...darkThemes.map((t) => ({ ...defaultAppearance, mode: 'dark' as const, dark: t.value })),
    ];

    for (const appearance of appearances) {
      applyAppearance(appearance);
      const styles = getComputedStyle(document.documentElement);
      const label = appearance.mode === 'light' ? `light/${appearance.light}` : `dark/${appearance.dark}`;
      for (const token of REQUIRED_COLOR_TOKENS) {
        expect(styles.getPropertyValue(token).trim(), `${label} ${token}`).not.toBe('');
      }
    }
  });

  it('every theme and chart palette swatch matches its CSS tokens', () => {
    const read = (prop: string) => getComputedStyle(document.documentElement).getPropertyValue(prop).trim();

    for (const theme of lightThemes) {
      applyAppearance({ ...defaultAppearance, mode: 'light', light: theme.value });
      expect([read('--color-surface'), read('--color-surface-subtle'), read('--color-action')], theme.value).toEqual([
        ...theme.swatch,
      ]);
    }

    for (const theme of darkThemes) {
      applyAppearance({ ...defaultAppearance, mode: 'dark', dark: theme.value });
      expect([read('--color-surface'), read('--color-surface-subtle'), read('--color-action')], theme.value).toEqual([
        ...theme.swatch,
      ]);
    }

    for (const palette of chartPalettes) {
      applyAppearance({ ...defaultAppearance, mode: 'light', lightCharts: palette.value });
      expect([read('--chart-blue'), read('--chart-emerald'), read('--chart-coral')], `light/${palette.value}`).toEqual([
        ...palette.swatch,
      ]);

      applyAppearance({ ...defaultAppearance, mode: 'dark', darkCharts: palette.value });
      expect([read('--chart-blue'), read('--chart-emerald'), read('--chart-coral')], `dark/${palette.value}`).toEqual([
        ...palette.darkSwatch,
      ]);
    }
  });

  it('all 14 themes meet WCAG AA contrast requirements across semantic token pairs', () => {
    const pairs: readonly (readonly [string, string, number])[] = [
      ['text', 'surface', 4.5],
      ['text', 'surface-muted', 4.5],
      ['text', 'surface-subtle', 4.5],
      ['text', 'surface-elevated', 4.5],
      ['text-secondary', 'surface', 4.5],
      ['text-secondary', 'surface-muted', 4.5],
      ['text-muted', 'surface', 4.5],
      ['text-muted', 'surface-muted', 4.5],
      ['heading', 'surface', 4.5],
      ['heading', 'surface-muted', 4.5],
      ['on-primary', 'primary', 4.5],
      ['on-primary', 'primary-hover', 4.5],
      ['on-primary', 'accent', 4.5],
      ['on-primary', 'accent-strong', 4.5],
      ['on-primary', 'danger', 4.5],
      ['on-primary', 'danger-strong', 4.5],
      ['on-primary', 'success', 3.4],
      ['on-primary', 'success-strong', 4.3],
      ['on-action', 'action', 4.5],
      ['on-action', 'action-hover', 4.5],
      ['on-warning', 'warning-light', 4.5],
      ['on-warning', 'warning-medium', 4.5],
      ['danger-text', 'danger-soft', 4.5],
      ['success-text', 'success-soft', 4.5],
      ['warning-text', 'warning-soft', 4.5],
      ['info-text', 'info-soft', 4.5],
      ['danger-light', 'surface', 4.5],
      ['link', 'surface', 4.5],
      ['link', 'surface-muted', 4.5],
      ['text-faint', 'surface', 3.0],
      ['focus', 'surface', 3.0],
      ['focus', 'surface-muted', 3.0],
      ['focus', 'primary', 3.0],
    ];

    const appearances = [
      ...lightThemes.map((t) => ({ ...defaultAppearance, mode: 'light' as const, light: t.value })),
      ...darkThemes.map((t) => ({ ...defaultAppearance, mode: 'dark' as const, dark: t.value })),
    ];

    const probe = document.createElement('div');
    document.body.appendChild(probe);
    try {
      for (const appearance of appearances) {
        applyAppearance(appearance);
        const label = appearance.mode === 'light' ? `light/${appearance.light}` : `dark/${appearance.dark}`;
        const surfaceRgba = resolveTokenRgba(probe, 'surface');
        expect(surfaceRgba[3], `${label} surface alpha`).toBe(1);
        const surface: Rgb = [surfaceRgba[0], surfaceRgba[1], surfaceRgba[2]];

        for (const [fgToken, bgToken, minRatio] of pairs) {
          const bg = compositeOver(resolveTokenRgba(probe, bgToken), surface);
          const fg = compositeOver(resolveTokenRgba(probe, fgToken), bg);
          const ratio = contrastRatio(fg, bg);
          expect(ratio, `${label}: ${fgToken} on ${bgToken} (${ratio.toFixed(2)}:1)`).toBeGreaterThanOrEqual(minRatio);
        }
      }
    } finally {
      probe.remove();
    }
  });
});
