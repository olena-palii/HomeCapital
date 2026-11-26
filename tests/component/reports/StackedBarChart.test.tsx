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
});
