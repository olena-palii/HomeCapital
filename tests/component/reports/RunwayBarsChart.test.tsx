import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { RunwayBarsChart } from '../../../src/components/reports/RunwayBarsChart';

describe('RunwayBarsChart', () => {
  it('draws a bar per scenario in two parts on a shared axis with the two runways named, and No end for a covered scenario', async () => {
    const screen = await render(
      <RunwayBarsChart
        scenarios={[
          {
            key: 'minimum',
            title: 'Minimum (Mandatory Only)',
            monthlySpend: 2500,
            covered: true,
            withoutPassive: { total_months: 48, years: 4, months: 0 },
            withPassive: null,
          },
          {
            key: 'baseline',
            title: 'Current Baseline',
            monthlySpend: 4000,
            covered: false,
            withoutPassive: { total_months: 30, years: 2, months: 6 },
            withPassive: { total_months: 48, years: 4, months: 0 },
          },
        ]}
        currencySymbol="€"
      />,
    );

    await expect.element(screen.getByText('Minimum (Mandatory Only)')).toBeVisible();
    await expect.element(screen.getByText('Current Baseline')).toBeVisible();
    await expect
      .element(screen.getByRole('img', { name: 'Minimum (Mandatory Only): 4 years to No end' }))
      .toBeVisible();
    await expect.element(screen.getByRole('img', { name: 'Current Baseline: 2.5 years to 4 years' })).toBeVisible();
    await expect.element(screen.getByText('No end')).toBeVisible();
    await expect.element(screen.getByText('2.5 years')).toBeVisible();
    await expect.element(screen.getByText('Without passive income')).toBeVisible();
    await expect.element(screen.getByText('Extra from passive income')).toBeVisible();
  });
});
