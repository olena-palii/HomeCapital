import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { CommissionsSpotlightCard } from '../../../src/components/reports/CommissionsSpotlightCard';
import type { CommissionsSpotlightCardProps } from '../../../src/components/reports/CommissionsSpotlightCard';

const baseProps: CommissionsSpotlightCardProps = {
  total: 420,
  trading: 300,
  service: 120,
  tradingPercent: 71.4,
  tradeCount: 30,
  averagePerTrade: 10,
  items: [
    { key: '1', name: 'Interactive Brokers', total: 260, percent: 61.9, tradeCount: 20, averagePerTrade: 10 },
    { key: '2', name: 'Freedom24', total: 160, percent: 38.1, tradeCount: 10, averagePerTrade: 10 },
  ],
  currencySymbol: '€',
};

describe('CommissionsSpotlightCard', () => {
  it('shows totals, Trading vs Service bar, average per trade, institutions, and calls onOpenCommissions', async () => {
    const onOpenCommissions = vi.fn();
    const screen = await render(<CommissionsSpotlightCard {...baseProps} onOpenCommissions={onOpenCommissions} />);

    await expect.element(screen.getByText('Commissions', { exact: true })).toBeVisible();
    await expect.element(screen.getByText('420.00 €')).toBeVisible();
    await expect.element(screen.getByText('Avg per Trade')).toBeVisible();
    await expect.element(screen.getByText('10.00 €')).toBeVisible();
    await expect.element(screen.getByText('30 trades')).toBeVisible();
    await expect
      .element(screen.getByRole('progressbar', { name: 'Trading and service commissions mix' }))
      .toBeVisible();
    await expect.element(screen.getByText('Interactive Brokers')).toBeVisible();
    await expect.element(screen.getByText('260.00 €')).toBeVisible();
    await expect.element(screen.getByText('61.9%')).toBeVisible();
    await expect.element(screen.getByText('Freedom24')).toBeVisible();

    await screen.getByRole('button', { name: 'View in Data → Commissions' }).click();
    expect(onOpenCommissions).toHaveBeenCalledTimes(1);
  });

  it('shows an empty state when there are no investment commissions', async () => {
    const screen = await render(
      <CommissionsSpotlightCard
        {...baseProps}
        total={0}
        trading={0}
        service={0}
        tradingPercent={null}
        tradeCount={0}
        averagePerTrade={null}
        items={[]}
      />,
    );

    await expect.element(screen.getByText('No investment commissions in this period')).toBeVisible();
  });

  it('omits share percentages when tradingPercent is null', async () => {
    const screen = await render(
      <CommissionsSpotlightCard {...baseProps} total={0} trading={0} service={0} tradingPercent={null} />,
    );

    expect(screen.getByText('(0.0%)').elements()).toHaveLength(0);
    expect(screen.getByText('(100.0%)').elements()).toHaveLength(0);
  });
});
