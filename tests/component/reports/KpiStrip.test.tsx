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
  it('renders Total Expenses, Monthly Average, and 2-column Spending Structure with colorful split bars', async () => {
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

    // Card 3: Spending Structure (2-column span, Mandatory/Optional & Regular/One-off)
    await expect.element(screen.getByText('Spending Structure')).toBeVisible();
    await expect.element(screen.getByText(/Mandatory 62\.5%/)).toBeVisible();
    await expect.element(screen.getByText('(15k €)')).toBeVisible();
    await expect.element(screen.getByText('Optional 37.5% (9k €)')).toBeVisible();
    const mandatoryBar = screen.getByRole('progressbar', { name: 'Mandatory Share' }).element();
    const mandatoryFill = mandatoryBar.firstElementChild as HTMLElement;
    const optionalFill = mandatoryBar.lastElementChild as HTMLElement;
    expect(mandatoryFill.style.width).toBe('62.5%');
    expect(getComputedStyle(mandatoryFill).backgroundColor).toBe('rgb(220, 38, 38)');
    expect(optionalFill.style.width).toBe('37.5%');
    expect(getComputedStyle(optionalFill).backgroundColor).toBe('rgb(251, 146, 60)');

    await expect.element(screen.getByText(/Regular 75\.0%/)).toBeVisible();
    await expect.element(screen.getByText('(18k €)')).toBeVisible();
    await expect.element(screen.getByText('One-off 25.0% (6k €)')).toBeVisible();
    const regularBar = screen.getByRole('progressbar', { name: 'Regular Share' }).element();
    const regularFill = regularBar.firstElementChild as HTMLElement;
    const oneOffFill = regularBar.lastElementChild as HTMLElement;
    expect(regularFill.style.width).toBe('75%');
    expect(getComputedStyle(regularFill).backgroundColor).toBe('rgb(37, 99, 235)');
    expect(oneOffFill.style.width).toBe('25%');
    expect(getComputedStyle(oneOffFill).backgroundColor).toBe('rgb(56, 189, 248)');
  });

  it('keeps "Total Expenses" without YTD prefix, green downward run-rate delta, and projected full year when partial', async () => {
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

    await expect.element(screen.getByText('Total Expenses')).toBeVisible();
    expect(screen.container.textContent).not.toContain('YTD Total Expenses');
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

  it('keeps all cards in one row at 58rem (928px) container width', async () => {
    const screen = await render(
      <div style={{ width: '928px' }}>
        <KpiStrip {...baseProps} />
      </div>,
    );

    const grid = screen.container.querySelector('.grid')!;
    const tops = Array.from(grid.children).map((el) => el.getBoundingClientRect().top);
    expect(new Set(tops).size).toBe(1);
  });

  it('a pair whose both sides are below zero shows no share on either side', async () => {
    const screen = await render(
      <KpiStrip {...baseProps} mandatory={-100} mandatoryPercent={null} nonMandatory={-50} />,
    );
    const bar = screen.getByRole('progressbar', { name: 'Mandatory Share' });
    await expect.element(bar).toBeInTheDocument();
    const texts = bar.element().previousElementSibling?.textContent ?? '';

    expect(texts).toContain('Mandatory');
    expect(texts).toContain('Optional');
    expect(texts).not.toContain('%');
  });

  it('a side without a share takes no room of the bar: the other side fills what it has', async () => {
    const screen = await render(<KpiStrip {...baseProps} mandatory={500} mandatoryPercent={100} nonMandatory={-100} />);
    const bar = screen.getByRole('progressbar', { name: 'Mandatory Share' });
    await expect.element(bar).toBeInTheDocument();

    const widths = [...bar.element().children].map((segment) => (segment as HTMLElement).style.width);
    expect(widths).toEqual(['100%', '0%']);
  });
});
