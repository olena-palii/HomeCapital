import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { LineChart } from '../../../src/components/reports';
import type { ChartLine, ChartPoint, LineChartProps } from '../../../src/components/reports';

const lines: ChartLine[] = [
  { key: 'total', name: 'Total', color: '#ff8c00' },
  { key: 'mandatory', name: 'Mandatory', color: '#dc2626' },
  { key: 'nonMandatory', name: 'Non-mandatory', color: '#dc2626', dashed: true },
];

const points: ChartPoint[] = [
  { label: '2023', values: { total: 124800, mandatory: 79000, nonMandatory: 45800 } },
  { label: '2024', values: { total: 147675.48, mandatory: 90100, nonMandatory: 57575.48 } },
  { label: '2025', values: { total: 138900, mandatory: 86400, nonMandatory: 52500 } },
];

/** A LineChart with defaults for every prop the test does not set. */
function lineChart(props: Partial<LineChartProps> = {}) {
  return (
    <div style={{ width: 800 }}>
      <LineChart lines={lines} points={points} currencySymbol="€" {...props} />
    </div>
  );
}

/** The drawn lines, in drawing order. */
function curves(container: HTMLElement): SVGPathElement[] {
  return [...container.querySelectorAll<SVGPathElement>('.recharts-line-curve')];
}

describe('LineChart', () => {
  it('draws one line per entry of lines and one pressed legend button per line, in order', async () => {
    const screen = await render(lineChart());

    await expect.element(screen.getByRole('button', { name: 'Total' })).toBeVisible();
    await expect.poll(() => curves(screen.container)).toHaveLength(3);
    expect(
      screen
        .getByRole('button')
        .elements()
        .map((button) => [button.textContent, button.getAttribute('aria-pressed')]),
    ).toEqual([
      ['Total', 'true'],
      ['Mandatory', 'true'],
      ['Non-mandatory', 'true'],
    ]);
  });

  it('each legend button shows a sample of its line in the line color, dashed for a dashed line', async () => {
    const screen = await render(lineChart());

    await expect.element(screen.getByRole('button', { name: 'Total' })).toBeVisible();
    expect(
      screen
        .getByRole('button')
        .elements()
        .map((button) => {
          const sample = getComputedStyle(button.querySelector('svg line')!);
          return [button.textContent, sample.stroke, sample.strokeDasharray];
        }),
    ).toEqual([
      ['Total', 'rgb(255, 140, 0)', 'none'],
      ['Mandatory', 'rgb(220, 38, 38)', 'none'],
      ['Non-mandatory', 'rgb(220, 38, 38)', '4px, 3px'],
    ]);
  });

  it('the X axis shows the point labels and the Y axis compact amounts without currency', async () => {
    const screen = await render(lineChart());

    const ticks = (axis: string) =>
      [...screen.container.querySelectorAll(`.recharts-${axis}-tick-labels .recharts-cartesian-axis-tick-value`)].map(
        (tick) => tick.textContent,
      );
    await expect.poll(() => ticks('xAxis')).toEqual(['2023', '2024', '2025']);
    expect(ticks('yAxis')).toEqual(['0', '40k', '80k', '120k', '160k']);
  });

  it('every point has a solid dot of its line color, radius 3', async () => {
    const screen = await render(lineChart());

    const dots = () => [...screen.container.querySelectorAll<SVGCircleElement>('.recharts-line-dots circle')];
    await expect.poll(() => dots()).toHaveLength(9);
    expect(
      new Set(
        dots().map((dot) => {
          const style = getComputedStyle(dot);
          return `${style.fill} ${style.stroke} ${dot.getAttribute('r')}`;
        }),
      ),
    ).toEqual(new Set(['rgb(255, 140, 0) none 3', 'rgb(220, 38, 38) none 3']));
  });

  it('grid lines run both ways, dashed, in border at 60% opacity; the axes are solid border', async () => {
    const screen = await render(lineChart());

    const lines = (selector: string) => [...screen.container.querySelectorAll<SVGLineElement>(selector)];
    await expect.poll(() => lines('.recharts-cartesian-grid-vertical line').length).toBeGreaterThan(0);
    const look = (line: SVGLineElement) => {
      const style = getComputedStyle(line);
      return `${style.stroke} ${style.strokeOpacity} ${style.strokeDasharray}`;
    };
    expect(lines('.recharts-cartesian-grid-horizontal line').length).toBeGreaterThan(0);
    expect(
      new Set(lines('.recharts-cartesian-grid-horizontal line, .recharts-cartesian-grid-vertical line').map(look)),
    ).toEqual(new Set(['rgb(229, 231, 235) 0.6 3px, 3px']));
    expect(new Set(lines('.recharts-cartesian-axis-line').map(look))).toEqual(new Set(['rgb(229, 231, 235) 1 none']));
  });

  it('hovering a point shows its label and one row per line in legend order, with a dot, the name, and the amount', async () => {
    const screen = await render(lineChart());

    await hoverPoint(screen.container, 1);
    await expect.element(page.getByText('Total: 147,675.48 €')).toBeVisible();
    const box = page.getByText('Total: 147,675.48 €').element().closest('ul')!;
    expect(
      [...box.querySelectorAll('li')].map((row) => [
        getComputedStyle(row.querySelector('[data-dot]')!).backgroundColor,
        row.textContent,
      ]),
    ).toEqual([
      ['rgb(255, 140, 0)', 'Total: 147,675.48 €'],
      ['rgb(220, 38, 38)', 'Mandatory: 90,100.00 €'],
      ['rgb(220, 38, 38)', 'Non-mandatory: 57,575.48 €'],
    ]);
    expect(box.parentElement!.firstElementChild!.textContent).toBe('2024');
  });

  it('clicking a legend button hides its line and its tooltip row; clicking again shows them', async () => {
    const screen = await render(lineChart());
    const mandatory = screen.getByRole('button', { name: 'Mandatory' });
    const rows = async () => {
      await hoverPoint(screen.container, 1);
      await expect.element(page.getByText('Total: 147,675.48 €')).toBeVisible();
      return [...page.getByText('Total: 147,675.48 €').element().closest('ul')!.querySelectorAll('li')].map(
        (row) => row.textContent.split(':')[0],
      );
    };

    await mandatory.click();
    await expect.element(mandatory).toHaveAttribute('aria-pressed', 'false');
    expect(curves(screen.container)).toHaveLength(2);
    expect(await rows()).toEqual(['Total', 'Non-mandatory']);

    await mandatory.click();
    await expect.element(mandatory).toHaveAttribute('aria-pressed', 'true');
    expect(curves(screen.container)).toHaveLength(3);
    expect(await rows()).toEqual(['Total', 'Mandatory', 'Non-mandatory']);
  });

  it('with every line hidden the axes stay, no line is drawn, and hovering shows no tooltip', async () => {
    const screen = await render(lineChart());
    await expect.poll(() => curves(screen.container)).toHaveLength(3);

    for (const name of ['Total', 'Mandatory', 'Non-mandatory']) await screen.getByRole('button', { name }).click();

    await expect.poll(() => curves(screen.container)).toHaveLength(0);
    expect(
      screen.container.querySelectorAll('.recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value'),
    ).toHaveLength(3);
    const surface = screen.container.querySelector<SVGSVGElement>('svg.recharts-surface')!;
    await page.elementLocator(surface).hover();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.container.querySelector('.recharts-tooltip-wrapper')?.textContent ?? '').toBe('');
  });

  it('one point draws a dot per line and no segments', async () => {
    const screen = await render(lineChart({ points: [points[0]] }));

    await expect.poll(() => screen.container.querySelectorAll('.recharts-line-dots circle').length).toBe(3);
    expect(curves(screen.container).every((curve) => !/L/.test(curve.getAttribute('d') ?? ''))).toBe(true);
  });

  it('a line may use any key, even "label", without mixing it up with the point label', async () => {
    const screen = await render(
      lineChart({
        lines: [{ key: 'label', name: 'Total', color: '#ff8c00' }],
        points: [
          { label: '2023', values: { label: 100 } },
          { label: '2024', values: { label: 200 } },
        ],
      }),
    );

    await hoverPoint(screen.container, 1);
    await expect.element(page.getByText('Total: 200.00 €')).toBeVisible();
    expect(
      [...screen.container.querySelectorAll('.recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value')].map(
        (tick) => tick.textContent,
      ),
    ).toEqual(['2023', '2024']);
  });
});

/** Moves the pointer over the point at `index` of the first line. */
async function hoverPoint(container: HTMLElement, index: number) {
  const dots = () => container.querySelectorAll<SVGCircleElement>('.recharts-line-dots circle');
  await expect.poll(() => dots().length).toBeGreaterThan(index);
  const dot = dots()[index];
  const surface = container.querySelector<SVGSVGElement>('svg.recharts-surface')!;
  const bounds = surface.getBoundingClientRect();
  const point = dot.getBoundingClientRect();
  await page.elementLocator(surface).hover({
    position: { x: point.left + point.width / 2 - bounds.left, y: point.top + point.height / 2 - bounds.top },
  });
}
