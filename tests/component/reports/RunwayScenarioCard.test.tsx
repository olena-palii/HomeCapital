import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { RunwayScenarioCard } from '../../../src/components/reports/RunwayScenarioCard';

describe('RunwayScenarioCard', () => {
  it('shows the spending, passive coverage, two runways, and months added', async () => {
    const screen = await render(
      <RunwayScenarioCard
        title="Current Baseline"
        badge="Average"
        badgeTone="accent"
        monthlySpend={4000}
        currencySymbol="€"
        passiveCoveragePercent={37.5}
        covered={false}
        withoutPassive={{ total_months: 30, years: 2, months: 6 }}
        withPassive={{ total_months: 48, years: 4, months: 0 }}
      />,
    );

    await expect.element(screen.getByText('Current Baseline')).toBeVisible();
    await expect.element(screen.getByText('Average')).toBeVisible();
    await expect.element(screen.getByText('4k € / mo')).toBeVisible();
    await expect.element(screen.getByText('37.5%')).toBeVisible();
    await expect.element(screen.getByText('2.5 years')).toBeVisible();
    await expect.element(screen.getByText('4 years')).toBeVisible();
  });

  it('shows No end for a covered scenario', async () => {
    const screen = await render(
      <RunwayScenarioCard
        title="Minimum (Mandatory Only)"
        badge="Essential floor"
        badgeTone="success"
        monthlySpend={2500}
        currencySymbol="€"
        passiveCoveragePercent={110}
        covered={true}
        withoutPassive={{ total_months: 48, years: 4, months: 0 }}
        withPassive={null}
      />,
    );

    await expect.element(screen.getByText('Minimum (Mandatory Only)')).toBeVisible();
    await expect.element(screen.getByText('No end')).toBeVisible();
  });

  it('shows months for under a year and singular/plural years for exact multiples of 12', async () => {
    const screen = await render(
      <RunwayScenarioCard
        title="Stress Test (+30% Spend)"
        monthlySpend={5000}
        currencySymbol="€"
        passiveCoveragePercent={20}
        covered={false}
        withoutPassive={{ total_months: 5, years: 0, months: 5 }}
        withPassive={{ total_months: 12, years: 1, months: 0 }}
      />,
    );

    await expect.element(screen.getByText('5 months')).toBeVisible();
    await expect.element(screen.getByText('1 year')).toBeVisible();
  });
});
