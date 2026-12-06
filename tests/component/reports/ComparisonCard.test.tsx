import { tokenColor } from '../token-color';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { ComparisonCard } from '../../../src/components/reports/ComparisonCard';

const success = tokenColor('success');
const danger = tokenColor('danger');
const textSecondary = 'rgb(75, 85, 99)';

describe('ComparisonCard', () => {
  it('shows Year A and Year B values and a favorable rise in success color', async () => {
    const screen = await render(
      <ComparisonCard
        title="Gross Income"
        yearA={2025}
        yearB={2026}
        valueA={90000}
        valueB={99000}
        diff={9000}
        percent={10}
        currencySymbol="€"
        favorable="up"
      />,
    );

    await expect.element(screen.getByText('Gross Income')).toBeVisible();
    await expect.element(screen.getByText('90k € → 99k €')).toBeVisible();
    const diff = screen.getByText('+9,000.00 €');
    await expect.element(diff).toBeVisible();
    expect(getComputedStyle(diff.element()).color).toBe(success);
    await expect.element(screen.getByText('+10.0%')).toBeVisible();
  });

  it('shows an unfavorable rise in danger color and a favorable drop in success color', async () => {
    const screen = await render(
      <div>
        <ComparisonCard
          title="Expenses"
          yearA={2025}
          yearB={2026}
          valueA={40000}
          valueB={44000}
          diff={4000}
          percent={10}
          currencySymbol="€"
          favorable="down"
        />
        <ComparisonCard
          title="Taxes"
          yearA={2025}
          yearB={2026}
          valueA={10000}
          valueB={8000}
          diff={-2000}
          percent={-20}
          currencySymbol="€"
          favorable="down"
        />
      </div>,
    );

    const expDiff = screen.getByText('+4,000.00 €');
    await expect.element(expDiff).toBeVisible();
    expect(getComputedStyle(expDiff.element()).color).toBe(danger);

    const taxDiff = screen.getByText('-2,000.00 €');
    await expect.element(taxDiff).toBeVisible();
    expect(getComputedStyle(taxDiff.element()).color).toBe(success);
  });

  it('uses the no-change style for a difference of zero and hides percent when null', async () => {
    const screen = await render(
      <ComparisonCard
        title="Net Savings"
        yearA={2025}
        yearB={2026}
        valueA={0}
        valueB={0}
        diff={0}
        percent={null}
        currencySymbol="€"
        favorable="up"
      />,
    );

    const diff = screen.getByText('0.00 €', { exact: true }).first();
    await expect.element(diff).toBeVisible();
    expect(getComputedStyle(diff.element()).color).toBe(textSecondary);
    expect(screen.getByText('%').elements()).toHaveLength(0);
  });

  it('shows a preformatted difference in the color of its direction', async () => {
    const screen = await render(
      <ComparisonCard
        title="Capital Runway"
        valueA="2.5 years"
        valueB="2 years"
        diff={-6}
        diffText="-6 months"
        favorable="up"
      />,
    );

    await expect.element(screen.getByText('2.5 years → 2 years')).toBeVisible();
    const diff = screen.getByText('-6 months');
    await expect.element(diff).toBeVisible();
    expect(getComputedStyle(diff.element()).color).toBe(danger);
  });
});
