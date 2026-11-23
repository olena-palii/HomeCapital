import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { KpiStrip } from '../../../src/components/reports/KpiStrip';
import type { KpiStripProps } from '../../../src/components/reports/KpiStrip';

const baseProps: KpiStripProps = {
  total: 24000,
  count: 120,
  isPartial: false,
  previousYear: 2024,
  yoyPercent: 12.4,
  monthlyAverage: 2000,
  wholeMonths: 12,
  annualizedTotal: null,
  mandatory: 15000,
  mandatoryPercent: 62.5,
  nonMandatory: 9000,
  regular: 18000,
  regularPercent: 75,
  nonRegular: 6000,
  currencySymbol: '€',
};

describe('KpiStrip', () => {
  it('renders all 4 full-year cards with formatted amounts, positive YoY danger delta, avg per expense, and share bars', async () => {
    const screen = await render(<KpiStrip {...baseProps} />);

    // Card 1: Total Expenses
    await expect.element(screen.getByText('Total Expenses')).toBeVisible();
    await expect.element(screen.getByText('24,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('120 records')).toBeVisible();
    await expect.element(screen.getByText('12.4%')).toBeVisible();
    await expect.element(screen.getByText('vs 2024')).toBeVisible();
    const upIcon = screen.container.querySelector('svg.lucide-arrow-up')!;
    expect(upIcon).not.toBeNull();
    expect(getComputedStyle(upIcon).color).toBe('rgb(220, 38, 38)');

    // Card 2: Monthly Average
    await expect.element(screen.getByText('Monthly Average')).toBeVisible();
    await expect.element(screen.getByText('÷ 12 mo.')).toBeVisible();
    await expect.element(screen.getByText('2,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('Avg per expense: 200.00 €')).toBeVisible();

    // Card 3: Mandatory Share
    await expect.element(screen.getByText('Mandatory Share')).toBeVisible();
    await expect.element(screen.getByText('62.5%')).toBeVisible();
    await expect.element(screen.getByText('15,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('Optional: 9k €')).toBeVisible();
    const mandatoryBar = screen.getByRole('progressbar', { name: 'Mandatory Share' }).element();
    const mandatoryFill = mandatoryBar.firstElementChild as HTMLElement;
    expect(mandatoryFill.style.width).toBe('62.5%');
    expect(getComputedStyle(mandatoryFill).backgroundColor).toBe('rgb(220, 38, 38)');

    // Card 4: Regular Share
    await expect.element(screen.getByText('Regular Share')).toBeVisible();
    await expect.element(screen.getByText('75.0%')).toBeVisible();
    await expect.element(screen.getByText('18,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('One-off: 6k €')).toBeVisible();
    const regularBar = screen.getByRole('progressbar', { name: 'Regular Share' }).element();
    const regularFill = regularBar.firstElementChild as HTMLElement;
    expect(regularFill.style.width).toBe('75%');
    expect(getComputedStyle(regularFill).backgroundColor).toBe('rgb(37, 99, 235)');
  });

  it('shows YTD label, green downward run-rate delta, and projected full year when partial', async () => {
    const screen = await render(
      <KpiStrip
        {...baseProps}
        total={18500}
        count={1}
        isPartial
        previousYear={undefined}
        yoyPercent={-8.3}
        monthlyAverage={1850}
        wholeMonths={10}
        annualizedTotal={22200}
      />,
    );

    await expect.element(screen.getByText('YTD Total Expenses')).toBeVisible();
    await expect.element(screen.getByText('1 record')).toBeVisible();
    await expect.element(screen.getByText('8.3%')).toBeVisible();
    await expect.element(screen.getByText('run-rate vs prev. year')).toBeVisible();
    const downIcon = screen.container.querySelector('svg.lucide-arrow-down')!;
    expect(downIcon).not.toBeNull();
    expect(getComputedStyle(downIcon).color).toBe('rgb(22, 163, 74)');

    await expect.element(screen.getByText('÷ 10 mo.')).toBeVisible();
    await expect.element(screen.getByText('Projected full year: 22.2k €')).toBeVisible();
  });

  it('shows neutral Minus delta when yoyPercent is 0 and hides delta/avg footer when yoyPercent is null and count is 0', async () => {
    const screen = await render(<KpiStrip {...baseProps} yoyPercent={0} />);

    await expect.element(screen.getByText('0.0%')).toBeVisible();
    const minusIcon = screen.container.querySelector('svg.lucide-minus')!;
    expect(minusIcon).not.toBeNull();
    expect(getComputedStyle(minusIcon).color).toBe('rgb(75, 85, 99)');

    await screen.rerender(<KpiStrip {...baseProps} total={0} count={0} yoyPercent={null} monthlyAverage={0} />);
    expect(screen.container.querySelector('svg.lucide-minus')).toBeNull();
    expect(screen.getByText(/vs /).elements()).toHaveLength(0);
    expect(screen.getByText(/Avg per expense/).elements()).toHaveLength(0);
  });

  it('keeps all 4 cards in one row at 58rem (928px) container width', async () => {
    const screen = await render(
      <div style={{ width: '928px' }}>
        <KpiStrip {...baseProps} />
      </div>,
    );

    const grid = screen.container.querySelector('.grid')!;
    const tops = Array.from(grid.children).map((el) => el.getBoundingClientRect().top);
    expect(new Set(tops).size).toBe(1);
  });
});
