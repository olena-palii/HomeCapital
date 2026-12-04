import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { chartSeriesColors } from '../../src/styles/chart-colors';
import { applyAppearance, defaultAppearance } from '../../src/styles/theme';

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
    expect((await styleOf('text-danger-light')).color).toBe('rgb(238, 94, 89)');
  });

  it('in the dark theme role classes resolve to the dark colors of their roles, and native controls are dark', async () => {
    document.documentElement.dataset.theme = 'dark';

    expect((await styleOf('bg-surface')).backgroundColor).toBe('rgb(31, 31, 34)');
    expect((await styleOf('text-text')).color).toBe('rgb(228, 228, 231)');
    expect((await styleOf('border border-border')).borderTopColor).toBe('rgb(63, 63, 70)');
    expect((await styleOf('text-danger-light')).color).toBe('rgb(223, 120, 115)');
    expect(getComputedStyle(document.body).backgroundColor).toBe('rgb(31, 31, 34)');
    expect(getComputedStyle(document.documentElement).colorScheme).toBe('dark');
  });

  it('a role without a dark value keeps its light color in the dark theme', async () => {
    document.documentElement.dataset.theme = 'dark';

    expect((await styleOf('text-on-primary')).color).toBe('rgb(255, 255, 255)');
  });

  it('the info roles are a soft blue with dark text in the light theme, and a dark blue with light text in the dark one', async () => {
    const badge = await styleOf('border border-info-border bg-info-soft text-info-text');
    const shown = () => [badge.backgroundColor, badge.borderTopColor, badge.color];
    expect(shown()).toEqual(['rgb(219, 234, 254)', 'rgb(191, 219, 254)', 'rgb(29, 78, 216)']);

    document.documentElement.dataset.theme = 'dark';

    expect(shown()).toEqual(['rgb(20, 36, 61)', 'rgb(42, 74, 125)', 'rgb(163, 192, 240)']);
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
    inEvery([undefined, 'paper', 'mist', 'sage'], 'rgb(53, 104, 212)');

    document.documentElement.dataset.theme = 'dark';
    inEvery([undefined, 'ink', 'dusk', 'moss'], 'rgb(91, 147, 242)');
    expect((await styleOf('text-link-hover')).color).toBe('rgb(132, 174, 246)');
  });

  it('a dark theme other than Night shows the button colors of Night a little calmer', async () => {
    const [update, remove, sync] = [
      await styleOf('bg-accent'),
      await styleOf('bg-danger'),
      await styleOf('bg-success'),
    ];
    const shown = () => [update.backgroundColor, remove.backgroundColor, sync.backgroundColor];
    document.documentElement.dataset.theme = 'dark';
    expect(shown()).toEqual(['rgb(72, 118, 215)', 'rgb(207, 79, 74)', 'rgb(47, 159, 92)']);

    document.documentElement.dataset.themeName = 'ink';
    expect(shown()).toEqual(['rgb(74, 116, 204)', 'rgb(201, 79, 74)', 'rgb(50, 152, 91)']);
    document.documentElement.dataset.themeName = 'dusk';
    expect(shown()).toEqual(['rgb(74, 116, 204)', 'rgb(194, 80, 76)', 'rgb(53, 145, 90)']);
    document.documentElement.dataset.themeName = 'moss';
    expect(shown()).toEqual(['rgb(73, 117, 208)', 'rgb(195, 79, 75)', 'rgb(49, 153, 91)']);
  });

  it('the halo of a status dot is stronger in the dark theme', async () => {
    const danger = await styleOf('bg-danger-halo');
    const neutral = await styleOf('bg-neutral-halo');
    expect([danger.backgroundColor, neutral.backgroundColor]).toEqual(['rgb(254, 226, 226)', 'rgb(243, 244, 246)']);

    document.documentElement.dataset.theme = 'dark';

    expect([danger.backgroundColor, neutral.backgroundColor]).toEqual([
      'rgba(207, 79, 74, 0.3)',
      'rgba(113, 113, 122, 0.3)',
    ]);
  });

  it('in the dark theme a message is light text on a dark shade of its color', async () => {
    document.documentElement.dataset.theme = 'dark';

    expect((await styleOf('bg-success-soft')).backgroundColor).toBe('rgb(18, 48, 31)');
    expect((await styleOf('text-success-text')).color).toBe('rgb(159, 212, 181)');
    expect((await styleOf('bg-danger-soft')).backgroundColor).toBe('rgb(58, 22, 20)');
    expect((await styleOf('text-danger-text')).color).toBe('rgb(240, 170, 163)');
    expect((await styleOf('bg-warning-soft')).backgroundColor).toBe('rgba(224, 164, 54, 0.14)');
    expect((await styleOf('text-warning-text')).color).toBe('rgb(240, 215, 155)');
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
});
