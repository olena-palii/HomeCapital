import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { DividendsSpotlightCard } from '../../../src/components/reports/DividendsSpotlightCard';
import type { DividendsSpotlightCardProps } from '../../../src/components/reports/DividendsSpotlightCard';

const baseProps: DividendsSpotlightCardProps = {
  gross: 2000,
  net: 1700,
  netPercent: 85,
  netMonthlyAverage: 170,
  netAnnualized: 2040,
  isPartial: true,
  items: [
    { ticker: 'VOO', gross: 1200, net: 1020, percent: 60 },
    { ticker: 'SCHD', gross: 800, net: 680, percent: 40 },
  ],
  currencySymbol: '€',
};

describe('DividendsSpotlightCard', () => {
  it('shows net and gross totals, monthly average, annualized net, stocks, and fires callbacks', async () => {
    const onSelectStock = vi.fn();
    const onOpenDividends = vi.fn();
    const screen = await render(
      <DividendsSpotlightCard {...baseProps} onSelectStock={onSelectStock} onOpenDividends={onOpenDividends} />,
    );

    await expect.element(screen.getByText('Net Dividends')).toBeVisible();
    await expect.element(screen.getByText('1,700.00 €')).toBeVisible();
    await expect.element(screen.getByText(/Gross 2k €/)).toBeVisible();
    await expect.element(screen.getByText(/85\.0% net/)).toBeVisible();
    await expect.element(screen.getByText('Net Monthly Average')).toBeVisible();
    await expect.element(screen.getByText('170.00 €')).toBeVisible();
    await expect.element(screen.getByText(/Annualized: 2k €/)).toBeVisible();

    await expect.element(screen.getByText('VOO')).toBeVisible();
    await expect.element(screen.getByText('1,200.00 €')).toBeVisible();
    await expect.element(screen.getByText('Net 1,020.00 €')).toBeVisible();
    await expect.element(screen.getByText('60.0%')).toBeVisible();

    await screen.getByRole('button', { name: /VOO/ }).click();
    expect(onSelectStock).toHaveBeenCalledWith('VOO');

    await screen.getByRole('button', { name: 'View in Data → Dividends' }).click();
    expect(onOpenDividends).toHaveBeenCalledTimes(1);
  });

  it('shows an empty state when there are no dividends', async () => {
    const screen = await render(
      <DividendsSpotlightCard
        {...baseProps}
        gross={0}
        net={0}
        netPercent={null}
        netMonthlyAverage={0}
        netAnnualized={null}
        isPartial={false}
        items={[]}
      />,
    );

    await expect.element(screen.getByText('No dividends in this period')).toBeVisible();
  });
});
