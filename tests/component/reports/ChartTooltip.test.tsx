import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { ChartTooltip } from '../../../src/components/reports';

describe('ChartTooltip', () => {
  it('shows the title in semibold and one "Label: value" line per row, in order', async () => {
    const screen = await render(
      <ChartTooltip
        title="2025"
        rows={[
          { label: 'Total', value: '12,345.67 €' },
          { label: 'Mandatory', value: '8,000.00 €' },
        ]}
      />,
    );

    await expect.element(screen.getByText('2025')).toBeVisible();
    expect(getComputedStyle(screen.getByText('2025').element()).fontWeight).toBe('600');
    expect(
      screen
        .getByRole('listitem')
        .elements()
        .map((row) => row.textContent),
    ).toEqual(['Total: 12,345.67 €', 'Mandatory: 8,000.00 €']);
  });

  it('a row with a color starts with an 8px dot of exactly that color; a row without one has no dot', async () => {
    const screen = await render(
      <ChartTooltip
        title="Software"
        rows={[
          { color: '#ea580c', label: 'Amount', value: '700.67 €' },
          { label: 'Share', value: '2.1%' },
        ]}
      />,
    );

    const [withColor, without] = screen.getByRole('listitem').elements();
    const dot = withColor.querySelector<HTMLElement>('[data-dot]')!;
    expect({
      background: getComputedStyle(dot).backgroundColor,
      width: dot.getBoundingClientRect().width,
      height: dot.getBoundingClientRect().height,
      first: withColor.firstElementChild === dot,
    }).toEqual({ background: 'rgb(234, 88, 12)', width: 8, height: 8, first: true });
    expect(without.querySelector('[data-dot]')).toBeNull();
  });

  it('a title color puts a dot of that color before the title', async () => {
    const screen = await render(<ChartTooltip title="Other" titleColor="#6b7280" rows={[]} />);

    const title = screen.getByText('Other').element().parentElement!;
    const dot = title.querySelector<HTMLElement>('[data-dot]')!;
    expect(getComputedStyle(dot).backgroundColor).toBe('rgb(107, 114, 128)');
    expect(title.firstElementChild).toBe(dot);
  });

  it('has the look of the base tooltip', async () => {
    const screen = await render(<ChartTooltip title="2025" rows={[]} />);

    const box = getComputedStyle(screen.container.firstElementChild!);
    expect({
      background: box.backgroundColor,
      color: box.color,
      fontSize: box.fontSize,
      radius: box.borderTopLeftRadius,
      shadow: box.boxShadow !== 'none',
    }).toEqual({
      background: 'rgb(31, 41, 55)',
      color: 'rgb(255, 255, 255)',
      fontSize: '12px',
      radius: '4px',
      shadow: true,
    });
  });
});
