import { tokenColor } from '../token-color';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { PairedBarsChart } from '../../../src/components/reports/PairedBarsChart';
import type { PairedBarGroup } from '../../../src/components/reports/PairedBarsChart';

type Screen = Awaited<ReturnType<typeof render>>;

const group = (key: string, valueA: number, valueB: number, more: Partial<PairedBarGroup> = {}): PairedBarGroup => ({
  key,
  label: key,
  color: '#2563eb',
  valueA,
  valueB,
  diff: valueB - valueA,
  percent: valueA === 0 ? null : ((valueB - valueA) / Math.abs(valueA)) * 100,
  favorable: 'up',
  ...more,
});

const chart = (groups: PairedBarGroup[]) =>
  render(
    <div className="p-12" style={{ width: 900 }}>
      <PairedBarsChart yearA={2025} yearB={2026} currencySymbol="€" groups={groups} />
    </div>,
  );

function pixelsFromPlotLeftOfRowParts(screen: Screen, key: string) {
  const row = screen.container.querySelector<HTMLElement>(`[data-group="${key}"]`)!;
  const plot = row.querySelector<HTMLElement>('[data-part="plot"]')!.getBoundingClientRect();
  const rect = (part: string) => row.querySelector<HTMLElement>(`[data-part="${part}"]`)?.getBoundingClientRect();
  const dot = rect('dot')!;
  const head = rect('head');
  const zero = rect('zero');
  const mark = row.querySelector<HTMLElement>('[data-part="mark"]')!;
  return {
    width: plot.width,
    direction: mark.dataset.direction,
    dot: dot.left + dot.width / 2 - plot.left,
    head: head && { left: head.left - plot.left, right: head.right - plot.left },
    zero: zero && zero.left + zero.width / 2 - plot.left,
    parts: row,
  };
}

describe('PairedBarsChart', () => {
  it('draws a row per group: a hollow dot at Year A and an arrow to Year B in the color of the group, with the difference in the color of its direction and the two values in the tooltip', async () => {
    const screen = await chart([
      group('Gross Income', 90000, 99000, { color: '#2563eb', percent: 10 }),
      group('Expenses', 45000, 50000, { color: '#fb923c', percent: 11.1, favorable: 'down' }),
    ]);

    await expect.element(screen.getByText('2025', { exact: true })).toBeVisible();
    await expect.element(screen.getByText('2026', { exact: true })).toBeVisible();
    await expect.element(screen.getByText(/Favorable|Unfavorable|Base/)).not.toBeInTheDocument();
    expect(screen.container.querySelectorAll('[data-group]')).toHaveLength(2);

    for (const [key, color] of [
      ['Gross Income', 'rgb(37, 99, 235)'],
      ['Expenses', 'rgb(251, 146, 60)'],
    ]) {
      const row = pixelsFromPlotLeftOfRowParts(screen, key).parts;
      const dot = row.querySelector<HTMLElement>('[data-part="dot"]')!;
      expect(getComputedStyle(dot).borderTopColor).toBe(color);
      expect(getComputedStyle(dot).backgroundColor).not.toBe(color);
      expect(getComputedStyle(row.querySelector<HTMLElement>('[data-part="shaft"]')!).backgroundColor).toBe(color);
      expect(getComputedStyle(row.querySelector<HTMLElement>('[data-part="head"]')!).borderLeftColor).toBe(color);
    }

    const incomeRiseIsFavorable = screen.getByText('+9k €');
    await expect.element(incomeRiseIsFavorable).toBeVisible();
    expect(getComputedStyle(incomeRiseIsFavorable.element()).color).toBe(tokenColor('success'));
    await expect.element(screen.getByText('+10.0%')).toBeVisible();
    const expensesRiseIsUnfavorable = screen.getByText('+5k €');
    expect(getComputedStyle(expensesRiseIsUnfavorable.element()).color).toBe(tokenColor('danger'));

    const yearBValuesAtTheArrowTips = [
      screen.getByText('99k €', { exact: true }),
      screen.getByText('50k €', { exact: true }),
    ];
    for (const value of yearBValuesAtTheArrowTips) await expect.element(value).toBeVisible();

    await screen.getByText('Gross Income').hover();
    await expect.element(screen.getByText('2025: 90,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('2026: 99,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('Difference: +9,000.00 € (+10.0%)')).toBeVisible();
  });

  it('points the arrow right for a rise and left for a fall, with its tip at the value of Year B', async () => {
    const screen = await chart([group('rise', 20000, 80000), group('fall', 100000, 50000)]);

    const rise = pixelsFromPlotLeftOfRowParts(screen, 'rise');
    expect(rise.direction).toBe('up');
    expect(rise.dot).toBeCloseTo(rise.width * 0.2, 0);
    expect(rise.head!.right).toBeCloseTo(rise.width * 0.8, 0);
    expect(rise.head!.left).toBeGreaterThan(rise.dot);

    const fall = pixelsFromPlotLeftOfRowParts(screen, 'fall');
    expect(fall.direction).toBe('down');
    expect(fall.dot).toBeCloseTo(fall.width, 0);
    expect(fall.head!.left).toBeCloseTo(fall.width * 0.5, 0);
    expect(fall.head!.right).toBeLessThan(fall.dot);
  });

  it('draws a dot alone for equal values', async () => {
    const screen = await chart([group('same', 40000, 40000.004), group('other', 0, 100000)]);

    const same = pixelsFromPlotLeftOfRowParts(screen, 'same');
    expect(same.direction).toBe('none');
    expect(same.head).toBeUndefined();
    expect(same.parts.querySelector('[data-part="shaft"]')).toBeNull();
    expect(same.dot).toBeCloseTo(same.width * 0.4, 0);
  });

  it('keeps a small change readable: the tip stays at Year B and the dot stands 24 px before it', async () => {
    const screen = await chart([
      group('small rise', 50000, 50100),
      group('small fall', 50000, 49900),
      group('scale', 0, 100000),
    ]);

    const rise = pixelsFromPlotLeftOfRowParts(screen, 'small rise');
    expect(rise.head!.right).toBeCloseTo(rise.width * 0.501, 0);
    expect(rise.head!.right - rise.dot).toBeCloseTo(24, 0);
    expect(rise.head!.right - rise.head!.left).toBeCloseTo(10, 0);

    const fall = pixelsFromPlotLeftOfRowParts(screen, 'small fall');
    expect(fall.head!.left).toBeCloseTo(fall.width * 0.499, 0);
    expect(fall.dot - fall.head!.left).toBeCloseTo(24, 0);
  });

  it('places a value below zero left of the zero line', async () => {
    const screen = await chart([group('Net Savings', -20000, 60000), group('Loss', 10000, -20000)]);

    const savings = pixelsFromPlotLeftOfRowParts(screen, 'Net Savings');
    expect(savings.zero).toBeCloseTo(savings.width * 0.25, 0);
    expect(savings.dot).toBeCloseTo(0, 0);
    expect(savings.dot).toBeLessThan(savings.zero!);
    expect(savings.head!.right).toBeCloseTo(savings.width, 0);

    const loss = pixelsFromPlotLeftOfRowParts(screen, 'Loss');
    expect(loss.direction).toBe('down');
    expect(loss.dot).toBeGreaterThan(loss.zero!);
    expect(loss.head!.left).toBeCloseTo(0, 0);
    await expect.element(screen.getByText('-20k €', { exact: true })).toBeVisible();
  });

  it('starts the scale at zero without a zero line when no value is below zero', async () => {
    const screen = await chart([group('a', 50000, 75000), group('b', 80000, 100000)]);

    const a = pixelsFromPlotLeftOfRowParts(screen, 'a');
    expect(a.zero).toBeUndefined();
    expect(a.dot).toBeCloseTo(a.width * 0.5, 0);
    expect(a.head!.right).toBeCloseTo(a.width * 0.75, 0);
  });

  it('takes the favorable direction of the chart for a group without its own', async () => {
    const screen = await render(
      <div className="p-12" style={{ width: 900 }}>
        <PairedBarsChart
          yearA={2025}
          yearB={2026}
          currencySymbol="€"
          favorable="down"
          groups={[
            group('Travel', 5000, 7000, { favorable: undefined }),
            group('Transport', 4000, 3000, { favorable: undefined }),
            group('Refunds', 1000, 1500, { favorable: 'up' }),
          ]}
        />
      </div>,
    );

    expect(getComputedStyle(screen.getByText('+2k €').element()).color).toBe(tokenColor('danger'));
    expect(getComputedStyle(screen.getByText('-1k €').element()).color).toBe(tokenColor('success'));
    expect(getComputedStyle(screen.getByText('+500 €').element()).color).toBe(tokenColor('success'));
  });

  it('draws a group without a color in the color of the Other part of the charts', async () => {
    const screen = await chart([group('plain', 10000, 30000, { color: null })]);

    const row = pixelsFromPlotLeftOfRowParts(screen, 'plain').parts;
    expect(getComputedStyle(row.querySelector<HTMLElement>('[data-part="shaft"]')!).backgroundColor).toBe(
      'rgb(139, 146, 156)',
    );
    expect(getComputedStyle(row.querySelector<HTMLElement>('[data-part="dot"]')!).borderTopColor).toBe(
      'rgb(139, 146, 156)',
    );
  });
});
