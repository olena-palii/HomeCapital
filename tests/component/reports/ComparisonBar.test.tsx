import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { ComparisonBar } from '../../../src/components/reports/ComparisonBar';

describe('ComparisonBar', () => {
  it('shows the two periods without warnings when neither side has unconverted records', async () => {
    const screen = await render(
      <ComparisonBar
        first={{ year: 2025, period: '2025-01-01 – 2025-12-31', unconverted: { count: 0, currencies: [] } }}
        second={{ year: 2026, period: '2026-01-01 – 2026-12-03', unconverted: { count: 0, currencies: [] } }}
      />,
    );

    await expect.element(screen.getByText('2025-01-01 – 2025-12-31')).toBeVisible();
    await expect.element(screen.getByText('2026-01-01 – 2026-12-03')).toBeVisible();
    expect(screen.getByRole('status').elements()).toHaveLength(0);
  });

  it('shows unconverted warnings for each side and fires onOpenCurrencies', async () => {
    const onOpenCurrencies = vi.fn();
    const screen = await render(
      <ComparisonBar
        first={{ year: 2025, period: '2025-01-01 – 2025-12-31', unconverted: { count: 1, currencies: ['JPY'] } }}
        second={{
          year: 2026,
          period: '2026-01-01 – 2026-12-03',
          unconverted: { count: 3, currencies: ['GBP', 'CHF'] },
        }}
        currency="EUR"
        onOpenCurrencies={onOpenCurrencies}
      />,
    );

    await expect
      .element(screen.getByText('2025: 1 record in JPY lacks exchange rates and is excluded from totals.'))
      .toBeVisible();
    await expect
      .element(screen.getByText('2026: 3 records in GBP, CHF lack exchange rates and are excluded from totals.'))
      .toBeVisible();

    await screen.getByRole('button', { name: 'Sync rates on Currencies page' }).first().click();
    expect(onOpenCurrencies).toHaveBeenCalledOnce();
  });

  it('shows the extra content under the bar', async () => {
    const screen = await render(
      <ComparisonBar
        first={{ year: 2025, period: '2025-01-01 – 2025-12-31' }}
        second={{ year: 2026, period: '2026-01-01 – 2026-12-03' }}
        extra={<p>2025: Sold more than held: AAPL</p>}
      />,
    );

    await expect.element(screen.getByText('2025: Sold more than held: AAPL')).toBeVisible();
  });
});
