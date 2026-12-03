import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import {
  StackedBarChart,
  type StackedBarChartProps,
  type StackedBarPoint,
  type StackedBarSeries,
} from '../../../src/components/reports/StackedBarChart';
import { shownTooltip } from '../tooltip';

const series: StackedBarSeries[] = [
  { key: 'mandatory', name: 'Mandatory', color: '#dc2626' },
  { key: 'nonMandatory', name: 'Non-mandatory', color: '#fb923c' },
];

const points: StackedBarPoint[] = [
  { key: '2023', label: '2023', values: { mandatory: 60000, nonMandatory: 40000 }, total: 100000 },
  {
    key: '2024',
    label: '2024',
    values: { mandatory: 75000, nonMandatory: 45000 },
    total: 120000,
    topLabel: '+20%',
    topLabelTone: 'danger',
  },
  {
    key: '2025',
    label: '2025',
    values: { mandatory: 50000, nonMandatory: 30000 },
    total: 80000,
    partial: true,
    projectedTotal: 110000,
    topLabel: '-8%',
    topLabelTone: 'success',
  },
];

function stackedBarChart(props: Partial<StackedBarChartProps> = {}) {
  return (
    <div className="p-16" style={{ width: 800 }}>
      <StackedBarChart series={series} points={points} currencySymbol="€" {...props} />
    </div>
  );
}

/** Clicks the center of a bar path through the chart surface so Playwright never targets the tooltip cursor path. */
async function clickBar(container: HTMLElement, bar: SVGPathElement) {
  const surface = container.querySelector<SVGSVGElement>('.recharts-surface')!;
  const surfaceBox = surface.getBoundingClientRect();
  const barBox = bar.getBoundingClientRect();
  await page.elementLocator(surface).click({
    position: {
      x: barBox.left - surfaceBox.left + barBox.width / 2,
      y: barBox.top - surfaceBox.top + barBox.height / 2,
    },
  });
}

describe('StackedBarChart', () => {
  beforeEach(async () => {
    await page.elementLocator(document.body).hover({ position: { x: 1, y: 1 } });
  });
  it('renders series legend items, summaryNote, and axis labels for every point', async () => {
    const screen = await render(stackedBarChart({ summaryNote: 'Peak: 2024' }));

    await expect.element(screen.getByText('Mandatory')).toBeVisible();
    await expect.element(screen.getByText('Non-mandatory')).toBeVisible();
    await expect.element(screen.getByText('Peak: 2024')).toBeVisible();

    const xTicks = () =>
      [...screen.container.querySelectorAll('.recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value')].map(
        (tick) => tick.textContent,
      );
    await expect.poll(xTicks).toEqual(['2023', '2024', '2025']);
  });

  it('renders percentAxis ticks (0%..100%) without currency formatting', async () => {
    const percentPoints: StackedBarPoint[] = [
      { key: '2023', label: '2023', values: { mandatory: 60, nonMandatory: 40 }, total: 100 },
      { key: '2024', label: '2024', values: { mandatory: 70, nonMandatory: 30 }, total: 100 },
    ];
    const screen = await render(stackedBarChart({ points: percentPoints, percentAxis: true }));

    const yTicks = () =>
      [...screen.container.querySelectorAll('.recharts-yAxis-tick-labels .recharts-cartesian-axis-tick-value')].map(
        (tick) => tick.textContent,
      );
    await expect.poll(() => yTicks().length).toBeGreaterThan(1);
    const values = yTicks();
    expect(values[0]).toBe('0%');
    expect(values[values.length - 1]).toBe('100%');
    expect(values.every((tick) => tick?.endsWith('%') && !tick.includes('€'))).toBe(true);
  });

  it('renders referenceLine legend label and dashed line', async () => {
    const screen = await render(
      stackedBarChart({
        referenceLine: { value: 95000, label: 'Avg: 95k €' },
      }),
    );

    await expect.element(screen.getByText('Avg: 95k €')).toBeVisible();
    const refLine = () => screen.container.querySelector<SVGLineElement>('.recharts-reference-line-line');
    await expect.poll(() => refLine()).not.toBeNull();
    const style = getComputedStyle(refLine()!);
    expect(style.strokeDasharray).toBe('5px, 4px');
  });

  it('renders projected partial-year legend label with tooltip and dashed cap bar when projectedTotal is set', async () => {
    const screen = await render(stackedBarChart());

    const legend = screen.getByText('Projected run-rate');
    await expect.element(legend).toBeVisible();
    await legend.hover();
    await expect
      .element(await shownTooltip(screen))
      .toHaveTextContent(
        'When the current year is still in progress, the chart estimates what full-year spending would be at the current pace',
      );

    const projectedBars = () => [...screen.container.querySelectorAll<SVGPathElement>('.recharts-bar-rectangle path')];
    await expect.poll(() => projectedBars().length).toBe(7);
    const dashedCaps = projectedBars().filter((path) => getComputedStyle(path).strokeDasharray === '4px, 3px');
    expect(dashedCaps).toHaveLength(1);
  });

  it('renders topLabel values above bars', async () => {
    const screen = await render(stackedBarChart());

    await expect.element(screen.getByText('+20%')).toBeVisible();
    await expect.element(screen.getByText('-8%')).toBeVisible();
  });

  it('calls onBarClick when a non-future bar is clicked and does not fire for future bars', async () => {
    const onBarClick = vi.fn();
    const withFuturePoints: StackedBarPoint[] = [
      { key: 'jan', label: 'Jan', values: { mandatory: 500, nonMandatory: 200 }, total: 700 },
      { key: 'feb', label: 'Feb', values: { mandatory: 400, nonMandatory: 100 }, total: 500, future: true },
    ];
    const screen = await render(stackedBarChart({ points: withFuturePoints, onBarClick }));

    const rects = () => [...screen.container.querySelectorAll<SVGPathElement>('.recharts-bar-rectangle path')];
    await expect.poll(() => rects()).toHaveLength(4);

    // First bar of first series (Jan)
    await clickBar(screen.container, rects()[0]);
    expect(onBarClick).toHaveBeenCalledTimes(1);
    expect(onBarClick).toHaveBeenLastCalledWith(withFuturePoints[0]);

    // Second bar of first series (Feb, future)
    await clickBar(screen.container, rects()[1]);
    expect(onBarClick).toHaveBeenCalledTimes(1);
  });

  it('keeps projected run-rate cap and Est. label on top of the stack after switching series', async () => {
    const activePassiveSeries: StackedBarSeries[] = [
      { key: 'active', name: 'Active', color: '#2563eb' },
      { key: 'passive', name: 'Passive', color: '#0891b2' },
    ];
    const netTaxSeries: StackedBarSeries[] = [
      { key: 'net', name: 'Net Income', color: '#16a34a' },
      { key: 'tax', name: 'Expected Tax', color: '#dc2626' },
    ];
    const makePoints = (mode: 'ap' | 'nt'): StackedBarPoint[] => [
      {
        key: '2025',
        label: '2025',
        values: mode === 'ap' ? { active: 20000, passive: 1000 } : { net: 17000, tax: 4000 },
        total: 21000,
      },
      {
        key: '2026',
        label: '2026',
        values: mode === 'ap' ? { active: 15000, passive: 1000 } : { net: 13000, tax: 3000 },
        total: 16000,
        partial: true,
        projectedTotal: 25700,
        topLabel: 'Est. 25.7k €',
        topLabelTone: 'muted',
      },
    ];

    const screen = await render(
      <div style={{ width: 640 }}>
        <StackedBarChart series={activePassiveSeries} points={makePoints('ap')} currencySymbol="€" />
      </div>,
    );

    const assertCapOnTop = async () => {
      await expect.element(screen.getByText('Est. 25.7k €')).toBeVisible();
      const cap = [...screen.container.querySelectorAll<SVGPathElement>('.recharts-bar-rectangle path')].find(
        (path) => getComputedStyle(path).strokeDasharray === '4px, 3px',
      )!;
      expect(cap).toBeDefined();
      const capRect = cap.getBoundingClientRect();
      const labelRect = screen.getByText('Est. 25.7k €').element().getBoundingClientRect();
      // Label sits above the dashed cap, and the cap sits in the upper half of the bar stack (not at the baseline).
      expect(labelRect.bottom).toBeLessThanOrEqual(capRect.top + 4);
      const allRects = [...screen.container.querySelectorAll<SVGPathElement>('.recharts-bar-rectangle path')].map((p) =>
        p.getBoundingClientRect(),
      );
      const minTop = Math.min(...allRects.map((r) => r.top));
      expect(capRect.top).toBeLessThanOrEqual(minTop + 2);
    };

    await assertCapOnTop();

    await screen.rerender(
      <div style={{ width: 640 }}>
        <StackedBarChart series={netTaxSeries} points={makePoints('nt')} currencySymbol="€" />
      </div>,
    );
    await assertCapOnTop();

    await screen.rerender(
      <div style={{ width: 640 }}>
        <StackedBarChart series={activePassiveSeries} points={makePoints('ap')} currencySymbol="€" />
      </div>,
    );
    await assertCapOnTop();
  });

  it('with the grouped layout draws the series of a point side by side', async () => {
    const groupedSeries: StackedBarSeries[] = [
      { key: 'buy', name: 'Buy', color: '#2563eb' },
      { key: 'sell', name: 'Sell', color: '#ea580c' },
    ];
    const groupedPoints: StackedBarPoint[] = [
      { key: 'jan', label: 'Jan', values: { buy: 2000, sell: 800 }, total: 2800 },
      { key: 'feb', label: 'Feb', values: { buy: 1500, sell: 1000 }, total: 2500 },
    ];
    const screen = await render(
      <div style={{ width: 640 }}>
        <StackedBarChart series={groupedSeries} points={groupedPoints} currencySymbol="€" layout="grouped" />
      </div>,
    );

    const rects = () => [...screen.container.querySelectorAll<SVGPathElement>('.recharts-bar-rectangle path')];
    await expect.poll(() => rects()).toHaveLength(4);
    const janBuy = rects()[0].getBoundingClientRect();
    const janSell = rects()[2].getBoundingClientRect();
    // Side by side: Sell sits to the right of Buy and shares the same baseline.
    expect(janSell.left).toBeGreaterThanOrEqual(janBuy.right - 1);
    expect(Math.abs(janSell.bottom - janBuy.bottom)).toBeLessThanOrEqual(2);
  });

  it('places negative values below zero with stackOffset sign', async () => {
    const signSeries: StackedBarSeries[] = [
      { key: 'gain', name: 'Gain', color: '#16a34a' },
      { key: 'loss', name: 'Loss', color: '#dc2626' },
    ];
    const signPoints: StackedBarPoint[] = [
      { key: '2022', label: '2022', values: { gain: 1200, loss: -1800 }, total: -600 },
    ];
    const screen = await render(
      <div style={{ width: 480 }}>
        <StackedBarChart series={signSeries} points={signPoints} currencySymbol="€" />
      </div>,
    );

    const paths = () => [...screen.container.querySelectorAll<SVGPathElement>('.recharts-bar-rectangle path')];
    await expect.poll(() => paths()).toHaveLength(2);
    const zeroLine = screen.container.querySelector('.recharts-reference-line-line');
    expect(zeroLine).not.toBeNull();
    const gainBox = paths()[0].getBoundingClientRect();
    const lossBox = paths()[1].getBoundingClientRect();
    expect(lossBox.top).toBeGreaterThanOrEqual(gainBox.bottom - 2);
  });
});
