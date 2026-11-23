import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { ReportPeriodBar } from '../../../src/components/reports/ReportPeriodBar';

describe('ReportPeriodBar', () => {
  it('displays period dates, monthly divisor note, and currency without a warning when unconverted is absent or zero', async () => {
    const screen = await render(
      <ReportPeriodBar
        period="2025-01-01 – 2025-12-31"
        monthlyNote="Jan–Dec (12 whole months)"
        currency="EUR"
        unconverted={{ count: 0, currencies: [] }}
      />,
    );

    const period = screen.getByText('2025-01-01 – 2025-12-31');
    await expect.element(period).toBeVisible();
    await expect.element(screen.getByText('Jan–Dec (12 whole months)')).toBeVisible();
    await expect.element(screen.getByText('EUR')).toBeVisible();
    expect(getComputedStyle(period.element()).fontFamily).toContain('JetBrains Mono');
    expect(screen.getByRole('status').elements()).toHaveLength(0);
  });

  it('shows singular warning without action button when 1 expense is unconverted and onOpenCurrencies is omitted', async () => {
    const screen = await render(
      <ReportPeriodBar
        period="2025-01-01 – 2025-10-31"
        monthlyNote="Jan–Oct (10 whole months)"
        currency="EUR"
        unconverted={{ count: 1, currencies: ['JPY'] }}
      />,
    );

    const warning = screen.getByRole('status');
    await expect.element(warning).toBeVisible();
    await expect
      .element(screen.getByText('1 expense in JPY lacks exchange rates and is excluded from totals.'))
      .toBeVisible();
    expect(screen.getByRole('button').elements()).toHaveLength(0);
  });

  it('shows pluralized warning with currency codes and fires onOpenCurrencies when clicked', async () => {
    const onOpenCurrencies = vi.fn();
    const screen = await render(
      <ReportPeriodBar
        period="2025-01-01 – 2025-10-31"
        monthlyNote="Jan–Oct (10 whole months)"
        currency="EUR"
        unconverted={{ count: 3, currencies: ['JPY', 'GBP'], onOpenCurrencies }}
      />,
    );

    await expect.element(screen.getByRole('status')).toBeVisible();
    await expect
      .element(screen.getByText('3 expenses in JPY, GBP lack exchange rates and are excluded from totals.'))
      .toBeVisible();

    const action = screen.getByRole('button', { name: 'Sync rates on Currencies page' });
    await expect.element(action).toBeVisible();
    await action.click();
    expect(onOpenCurrencies).toHaveBeenCalledOnce();
  });
});
