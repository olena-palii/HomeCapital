import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { BankCommissionsSpotlightCard } from '../../../src/components/reports/BankCommissionsSpotlightCard';
import type { BankCommissionInstitutionItem } from '../../../src/components/reports/BankCommissionsSpotlightCard';
import type { TopRecordItem } from '../../../src/components/reports/TopRecordsCard';

const institutions: BankCommissionInstitutionItem[] = [
  {
    key: '1',
    name: 'Wise',
    color: '#dc2626',
    commissions: 164,
    hiddenFees: 118,
    total: 282,
    percent: (282 / 434) * 100,
    count: 20,
  },
  {
    key: '2',
    name: 'Monobank',
    color: '#2563eb',
    commissions: 74,
    hiddenFees: 78,
    total: 152,
    percent: (152 / 434) * 100,
    count: 12,
  },
];

const topHiddenFees: TopRecordItem[] = [
  {
    key: '10',
    id: 10,
    date: '2026-09-14',
    description: 'Wise',
    category: 'Hidden Fee',
    color: '#f87171',
    originalAmount: 60,
    originalCurrency: 'USD',
    amount: 55,
  },
];

describe('BankCommissionsSpotlightCard', () => {
  it('shows its totals, its bar, its institutions, and its largest hidden fees, and calls onOpenCommissions and onOpenTransfers from its two links', async () => {
    const onOpenCommissions = vi.fn();
    const onOpenTransfers = vi.fn();
    const screen = await render(
      <BankCommissionsSpotlightCard
        total={434}
        monthlyAverage={43.4}
        wholeMonths={10}
        commissions={238}
        commissionsPercent={(238 / 434) * 100}
        hiddenFees={196}
        hiddenFeesPercent={(196 / 434) * 100}
        institutions={institutions}
        topHiddenFees={topHiddenFees}
        currency="EUR"
        currencySymbol="€"
        onOpenCommissions={onOpenCommissions}
        onOpenTransfers={onOpenTransfers}
      />,
    );

    await expect.element(screen.getByText('Bank Fees')).toBeVisible();
    await expect.element(screen.getByText('434.00 €')).toBeVisible();
    await expect.element(screen.getByText('Monthly Average')).toBeVisible();
    await expect.element(screen.getByText('43.40 €')).toBeVisible();
    await expect.element(screen.getByText('÷ 10 mo.')).toBeVisible();

    const bar = screen.getByRole('progressbar', { name: 'Banking & ATM and Hidden Fee mix' }).element();
    expect((bar.firstElementChild as HTMLElement).style.width).toContain('54.83');
    expect((bar.lastElementChild as HTMLElement).style.width).toContain('45.16');

    await expect.element(screen.getByText('Wise').first()).toBeVisible();
    await expect.element(screen.getByText('282.00 €')).toBeVisible();
    await expect.element(screen.getByText('Monobank')).toBeVisible();
    await expect.element(screen.getByText('152.00 €')).toBeVisible();

    await expect.element(screen.getByText('Largest Hidden Fees')).toBeVisible();
    await expect.element(screen.getByText('55.00 €')).toBeVisible();

    await screen.getByRole('button', { name: 'View in Data → Commissions' }).click();
    expect(onOpenCommissions).toHaveBeenCalledOnce();

    await screen.getByRole('button', { name: 'View in Data → Transfers' }).click();
    expect(onOpenTransfers).toHaveBeenCalledOnce();
  });

  it('shows empty state when there are no bank commissions or hidden fees', async () => {
    const screen = await render(
      <BankCommissionsSpotlightCard
        total={0}
        monthlyAverage={0}
        wholeMonths={12}
        commissions={0}
        commissionsPercent={0}
        hiddenFees={0}
        hiddenFeesPercent={0}
        institutions={[]}
        topHiddenFees={[]}
        currency="EUR"
        currencySymbol="€"
      />,
    );

    await expect.element(screen.getByText('No bank commissions or hidden fees in this period')).toBeVisible();
  });
});
