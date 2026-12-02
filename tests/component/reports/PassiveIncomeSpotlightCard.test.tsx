import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { PassiveIncomeSpotlightCard } from '../../../src/components/reports/PassiveIncomeSpotlightCard';
import type { TopRecordItem } from '../../../src/components/reports/TopRecordsCard';

const payouts: TopRecordItem[] = [
  {
    key: 'dividends:1',
    id: 1,
    date: '2026-09-20',
    description: 'Quarterly Dividend',
    category: 'Dividends',
    color: '#0891b2',
    originalAmount: 640,
    originalCurrency: 'USD',
    amount: 600,
    mark: <span>VOO</span>,
  },
  {
    key: 'incomes:2',
    id: 2,
    date: '2026-08-05',
    description: 'Parking Spot Lease',
    category: 'Rental Income',
    color: '#ea580c',
    originalAmount: 300,
    originalCurrency: 'EUR',
    amount: 300,
  },
];

describe('PassiveIncomeSpotlightCard', () => {
  it('shows totals, two-part dividends vs passive incomes bar, payouts, and calls onOpenPassive and onOpenDividends', async () => {
    const onOpenPassive = vi.fn();
    const onOpenDividends = vi.fn();
    const screen = await render(
      <PassiveIncomeSpotlightCard
        total={10000}
        sharePercent={10.5}
        monthlyAverage={1000}
        annualizedTotal={12000}
        isPartial
        dividends={7000}
        passiveIncomes={3000}
        items={payouts}
        currency="EUR"
        currencySymbol="€"
        onOpenPassive={onOpenPassive}
        onOpenDividends={onOpenDividends}
      />,
    );

    await expect.element(screen.getByText('Total Passive Income')).toBeVisible();
    await expect.element(screen.getByText('10,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('10.5% of total incomes')).toBeVisible();
    await expect.element(screen.getByText('Monthly Average')).toBeVisible();
    await expect.element(screen.getByText('1,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('Projected full year: 12k €')).toBeVisible();

    await expect.element(screen.getByText('7,000.00 € (70.0%)')).toBeVisible();
    await expect.element(screen.getByText('3,000.00 € (30.0%)')).toBeVisible();
    const bar = screen.getByRole('progressbar', { name: 'Dividends and passive incomes mix' }).element();
    expect((bar.firstElementChild as HTMLElement).style.width).toBe('70%');
    expect((bar.lastElementChild as HTMLElement).style.width).toBe('30%');

    await expect.element(screen.getByText('Quarterly Dividend')).toBeVisible();
    await expect.element(screen.getByText('VOO')).toBeVisible();
    await expect.element(screen.getByText('Parking Spot Lease')).toBeVisible();

    await screen.getByRole('button', { name: 'View passive in Data → Incomes' }).click();
    expect(onOpenPassive).toHaveBeenCalledOnce();

    await screen.getByRole('button', { name: 'View in Data → Dividends' }).click();
    expect(onOpenDividends).toHaveBeenCalledOnce();
  });

  it('keeps outer card border wide enough to contain long payout rows on narrow containers', async () => {
    const longPayout: TopRecordItem = {
      key: 'dividends:9',
      id: 9,
      date: '2026-06-23',
      description: 'VT(US9220427424) Cash Dividend Distribution',
      category: 'Dividends',
      color: '#0891b2',
      originalAmount: 1234.56,
      originalCurrency: 'USD',
      amount: 1120.45,
      mark: <span>VT</span>,
    };
    const screen = await render(
      <div style={{ width: '300px' }}>
        <PassiveIncomeSpotlightCard
          total={1120.45}
          sharePercent={5}
          monthlyAverage={112.05}
          annualizedTotal={null}
          isPartial={false}
          dividends={1120.45}
          passiveIncomes={0}
          items={[longPayout]}
          currency="EUR"
          currencySymbol="€"
        />
      </div>,
    );

    const outerCard = screen.container.querySelector('.rounded-lg.border') as HTMLElement;
    const row = screen.container.querySelector('li') as HTMLElement;
    expect(row.getBoundingClientRect().right).toBeLessThanOrEqual(outerCard.getBoundingClientRect().right);
  });

  it('shows empty state when there is no passive income', async () => {
    const screen = await render(
      <PassiveIncomeSpotlightCard
        total={0}
        sharePercent={0}
        monthlyAverage={0}
        annualizedTotal={null}
        isPartial={false}
        dividends={0}
        passiveIncomes={0}
        items={[]}
        currency="EUR"
        currencySymbol="€"
      />,
    );

    await expect.element(screen.getByText('No passive income in this period')).toBeVisible();
  });
});
