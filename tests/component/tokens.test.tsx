import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { chartSeriesColors } from '../../src/styles/chart-colors';

async function styleOf(className: string): Promise<CSSStyleDeclaration> {
  const screen = await render(<div className={className}>{className}</div>);
  return getComputedStyle(screen.getByText(className, { exact: true }).element());
}

describe('design tokens', () => {
  afterEach(() => {
    delete document.documentElement.dataset.theme;
  });

  it('role classes resolve to the light-theme colors of their roles', async () => {
    expect((await styleOf('bg-surface')).backgroundColor).toBe('rgb(255, 255, 255)');
    expect((await styleOf('text-text')).color).toBe('rgb(55, 65, 81)');
    expect((await styleOf('border border-border')).borderTopColor).toBe('rgb(229, 231, 235)');
    expect((await styleOf('text-danger-light')).color).toBe('rgb(239, 68, 68)');
  });

  it('in the dark theme role classes resolve to the dark colors of their roles, and native controls are dark', async () => {
    document.documentElement.dataset.theme = 'dark';

    expect((await styleOf('bg-surface')).backgroundColor).toBe('rgb(31, 31, 34)');
    expect((await styleOf('text-text')).color).toBe('rgb(228, 228, 231)');
    expect((await styleOf('border border-border')).borderTopColor).toBe('rgb(63, 63, 70)');
    expect((await styleOf('text-danger-light')).color).toBe('rgb(248, 113, 113)');
    expect(getComputedStyle(document.body).backgroundColor).toBe('rgb(31, 31, 34)');
    expect(getComputedStyle(document.documentElement).colorScheme).toBe('dark');
  });

  it('a role without a dark value keeps its light color in the dark theme', async () => {
    document.documentElement.dataset.theme = 'dark';

    expect((await styleOf('bg-warning-light')).backgroundColor).toBe('rgb(251, 191, 36)');
    expect((await styleOf('text-on-warning')).color).toBe('rgb(120, 53, 15)');
    expect((await styleOf('text-on-primary')).color).toBe('rgb(255, 255, 255)');
  });

  it('the primary button is dark with white text in the light theme, and light with dark text in the dark one', async () => {
    const button = await styleOf('bg-action text-on-action');
    expect([button.backgroundColor, button.color]).toEqual(['rgb(31, 41, 55)', 'rgb(255, 255, 255)']);

    document.documentElement.dataset.theme = 'dark';

    expect([button.backgroundColor, button.color]).toEqual(['rgb(244, 244, 245)', 'rgb(24, 24, 27)']);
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

  it('the tint of a colored badge and the halo of a status dot are stronger in the dark theme', async () => {
    const tint = () => getComputedStyle(document.documentElement).getPropertyValue('--badge-tint').trim();
    const danger = await styleOf('bg-danger-halo');
    const neutral = await styleOf('bg-neutral-halo');
    expect([tint(), danger.backgroundColor, neutral.backgroundColor]).toEqual([
      '12%',
      'rgb(254, 226, 226)',
      'rgb(243, 244, 246)',
    ]);

    document.documentElement.dataset.theme = 'dark';

    expect([tint(), danger.backgroundColor, neutral.backgroundColor]).toEqual([
      '24%',
      'rgba(239, 68, 68, 0.3)',
      'rgba(113, 113, 122, 0.3)',
    ]);
  });

  it('in the dark theme a message is light text on a dark shade of its color', async () => {
    document.documentElement.dataset.theme = 'dark';

    expect((await styleOf('bg-success-soft')).backgroundColor).toBe('rgb(5, 46, 22)');
    expect((await styleOf('text-success-text')).color).toBe('rgb(134, 239, 172)');
    expect((await styleOf('bg-danger-soft')).backgroundColor).toBe('rgb(69, 10, 10)');
    expect((await styleOf('text-danger-text')).color).toBe('rgb(252, 165, 165)');
    expect((await styleOf('bg-warning-soft')).backgroundColor).toBe('rgba(251, 191, 36, 0.14)');
    expect((await styleOf('text-warning-text')).color).toBe('rgb(253, 230, 138)');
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
