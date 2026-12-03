import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { HoldingDrilldown } from '../../../src/components/reports/HoldingDrilldown';

describe('HoldingDrilldown', () => {
  it('renders header, sub-positions table, activity tiles, and fires onOpen / onClose', async () => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    const screen = await render(
      <HoldingDrilldown
        title="VWCE"
        color="#2563eb"
        badge="Equities"
        subtitle="Close 120.50 EUR (2025-12-31)"
        tableTitle="Held Across Brokers"
        columns={[
          { key: 'name', header: 'Broker', kind: 'text', value: (r: { name: string }) => r.name },
          { key: 'val', header: 'Market Value', kind: 'amount', value: (r: { val: number }) => r.val },
        ]}
        rows={[{ key: 'ibkr', name: 'Interactive Brokers', val: 36150 }]}
        rowKey={(r) => r.key}
        activityTitle="2025 Activity & Costs"
        tiles={[
          { label: 'Invested in 2025', value: '12,000.00 €' },
          { label: 'Net Dividends', value: '850.00 €', tone: 'success' },
        ]}
        currencySymbol="€"
        onOpen={onOpen}
        onClose={onClose}
      />,
    );

    await expect.element(screen.getByText('VWCE')).toBeVisible();
    await expect.element(screen.getByText('Equities')).toBeVisible();
    await expect.element(screen.getByText('Close 120.50 EUR (2025-12-31)')).toBeVisible();
    await expect.element(screen.getByText('Held Across Brokers')).toBeVisible();
    await expect.element(screen.getByText('Interactive Brokers')).toBeVisible();
    await expect.element(screen.getByText('2025 Activity & Costs')).toBeVisible();
    await expect.element(screen.getByText('12,000.00 €')).toBeVisible();

    await screen.getByRole('button', { name: 'View in Data → Investments' }).click();
    expect(onOpen).toHaveBeenCalledTimes(1);

    await screen.getByRole('button', { name: 'Close' }).click();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
