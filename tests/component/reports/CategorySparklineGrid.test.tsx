import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { CategorySparklineGrid } from '../../../src/components/reports/CategorySparklineGrid';
import type { CategorySparklineItem } from '../../../src/components/reports/CategorySparklineGrid';

function makeItem(id: number, overrides: Partial<CategorySparklineItem> = {}): CategorySparklineItem {
  return {
    key: String(id),
    name: `Category ${id}`,
    color: '#2563eb',
    points: [
      { year: 2023, amount: 1000 },
      { year: 2024, amount: 1200 },
      { year: 2025, amount: 800, partial: true },
    ],
    growthPercent: 20,
    firstYear: 2023,
    firstAmount: 1000,
    latestYear: 2024,
    latestAmount: 1200,
    ...overrides,
  };
}

describe('CategorySparklineGrid', () => {
  it('renders category cards with growth tones, solid + dashed partial sparklines, selectedYear dot, and footer years', async () => {
    const items: CategorySparklineItem[] = [
      makeItem(1, { name: 'Housing', growthPercent: 15.4 }),
      makeItem(2, {
        name: 'Travel',
        color: '#16a34a',
        growthPercent: -12.5,
        points: [
          { year: 2023, amount: 4000 },
          { year: 2024, amount: 3500 },
        ],
        firstAmount: 4000,
        latestAmount: 3500,
      }),
      makeItem(3, { name: 'Other', color: '#8b929c', growthPercent: null }),
    ];

    const screen = await render(
      <div style={{ width: 900 }}>
        <CategorySparklineGrid items={items} selectedYear={2024} currencySymbol="€" />
        <span className="text-danger">danger</span>
        <span className="text-success">success</span>
      </div>,
    );
    const color = (text: string) => getComputedStyle(screen.getByText(text, { exact: true }).element()).color;

    await expect.element(screen.getByText('Housing')).toBeVisible();
    await expect.element(screen.getByText('+15.4%')).toBeVisible();
    expect(color('+15.4%')).toBe(color('danger'));

    await expect.element(screen.getByText('-12.5%')).toBeVisible();
    expect(color('-12.5%')).toBe(color('success'));

    await expect.element(screen.getByText('2023: 1k €').first()).toBeVisible();
    await expect.element(screen.getByText('2024: 1.2k €').first()).toBeVisible();

    const curvesDrawnByRecharts = () => screen.container.querySelectorAll<SVGPathElement>('.recharts-area-curve');
    await expect.poll(() => curvesDrawnByRecharts().length).toBe(5);

    const partialFinalPointDash = '4px, 3px';
    const curvesOfHousingAndOther = [...curvesDrawnByRecharts()].filter(
      (curve) => getComputedStyle(curve).strokeDasharray === partialFinalPointDash,
    );
    expect(curvesOfHousingAndOther).toHaveLength(2);

    const selectedYearDotRadius = '4';
    const otherYearDotRadius = '2';
    const dots = [...screen.container.querySelectorAll<SVGCircleElement>('.recharts-area-dots circle')];
    const dotsOfSelected2024 = dots.filter((dot) => dot.getAttribute('r') === selectedYearDotRadius);
    const dotsOfOtherYears = dots.filter((dot) => dot.getAttribute('r') === otherYearDotRadius);
    expect(dotsOfSelected2024).toHaveLength(3);
    expect(dotsOfOtherYears).toHaveLength(5);
  });

  it('shows all categories by default and supports optional initialLimit toggling', async () => {
    const items = Array.from({ length: 11 }, (_, idx) => makeItem(idx + 1));
    const allScreen = await render(
      <div style={{ width: 900 }}>
        <CategorySparklineGrid items={items} currencySymbol="€" />
      </div>,
    );
    await expect.element(allScreen.getByText('Category 11')).toBeVisible();
    expect(allScreen.container.textContent).not.toContain('Show all');
    await allScreen.unmount();

    const limitedScreen = await render(
      <div style={{ width: 900 }}>
        <CategorySparklineGrid items={items} currencySymbol="€" initialLimit={9} />
      </div>,
    );

    await expect.element(limitedScreen.getByText('Category 9')).toBeVisible();
    expect(limitedScreen.container.textContent).not.toContain('Category 10');

    const showAll = limitedScreen.getByRole('button', { name: 'Show all 11 categories' });
    await showAll.click();

    await expect.element(limitedScreen.getByText('Category 11')).toBeVisible();
    const showTop = limitedScreen.getByRole('button', { name: 'Show top 9' });
    await showTop.click();

    expect(limitedScreen.container.textContent).not.toContain('Category 10');
  });

  it('calls onSelect with the key of the clicked card and renders ChartTooltip on hover', async () => {
    const onSelect = vi.fn();
    const items = [makeItem(7, { key: 'incomes:7', name: 'Salary', color: '#2563eb' })];

    const screen = await render(
      <div style={{ width: 400 }}>
        <CategorySparklineGrid items={items} currencySymbol="€" favorable="up" onSelect={onSelect} />
        <span className="text-success">success</span>
      </div>,
    );

    const dots = () => screen.container.querySelectorAll<SVGCircleElement>('.recharts-area-dots circle');
    await expect.poll(() => dots().length).toBe(3);

    const positiveGrowthColorWhenFavorableUp = getComputedStyle(
      screen.getByText('+20.0%', { exact: true }).element(),
    ).color;
    const successColor = getComputedStyle(screen.getByText('success', { exact: true }).element()).color;
    expect(positiveGrowthColorWhenFavorableUp).toBe(successColor);

    const surface = screen.container.querySelector<SVGSVGElement>('svg.recharts-surface')!;
    const bounds = surface.getBoundingClientRect();
    const targetDot = dots()[1].getBoundingClientRect();
    await page.elementLocator(surface).hover({
      position: {
        x: targetDot.left + targetDot.width / 2 - bounds.left,
        y: targetDot.top + targetDot.height / 2 - bounds.top,
      },
    });
    await expect.element(page.getByText('Salary: 1,200.00 €')).toBeVisible();

    await screen.getByRole('button', { name: /Salary/ }).click();
    expect(onSelect).toHaveBeenCalledWith('incomes:7');
  });

  it('shows the growth of an item by its own favorable direction when it has one', async () => {
    const items: CategorySparklineItem[] = [
      makeItem(1, { name: 'Portfolio Value', growthPercent: 25, favorable: 'up' }),
      makeItem(2, { name: 'Commissions', growthPercent: 18, favorable: 'down' }),
      makeItem(3, { name: 'Dividends', growthPercent: 10 }),
    ];

    const screen = await render(
      <div style={{ width: 900 }}>
        <CategorySparklineGrid items={items} currencySymbol="€" favorable="up" />
        <span className="text-danger">danger</span>
        <span className="text-success">success</span>
      </div>,
    );

    const color = (text: string) => getComputedStyle(screen.getByText(text, { exact: true }).element()).color;
    expect(color('+25.0%')).toBe(color('success'));
    expect(color('+18.0%')).toBe(color('danger'));
    expect(color('+10.0%')).toBe(color('success'));
  });
});
