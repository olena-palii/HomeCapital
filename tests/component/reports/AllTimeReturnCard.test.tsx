import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { AllTimeReturnCard } from '../../../src/components/reports/AllTimeReturnCard';

describe('AllTimeReturnCard', () => {
  it('renders summary KPI cards and proportion bars using backend-provided percents', async () => {
    const screen = await render(
      <AllTimeReturnCard
        invested={50000}
        costBasis={46000}
        unrealized={9000}
        unrealizedPercent={18}
        realized={1200}
        realizedPercent={2.4}
        dividends={2400}
        dividendsPercent={4.8}
        taxes={360}
        taxesPercent={0.72}
        commissions={140}
        commissionsPercent={0.28}
        fees={500}
        feesPercent={1.0}
        currencySymbol="€"
      />,
    );

    await expect.element(screen.getByText('Invested', { exact: true })).toBeVisible();
    await expect.element(screen.getByText('50,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('Cost basis: 46k €')).toBeVisible();
    await expect.element(screen.getByText('Unrealized Gain').first()).toBeVisible();
    await expect.element(screen.getByText('+18.0% of invested')).toBeVisible();
    await expect.element(screen.getByText('All-Time Dividends')).toBeVisible();
    await expect.element(screen.getByText('+4.8% of invested')).toBeVisible();
    await expect.element(screen.getByText('All-Time Taxes & Commissions')).toBeVisible();
    await expect.element(screen.getByText('-500.00 €')).toBeVisible();
    await expect.element(screen.getByText('-1.0% of invested')).toBeVisible();
    await expect.element(screen.getByText('Realized Gain')).toBeVisible();
    await expect.element(screen.getByText('Gross Dividends (All Years)')).toBeVisible();
  });
});
