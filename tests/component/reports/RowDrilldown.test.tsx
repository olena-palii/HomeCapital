import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import {
  MonthBars,
  PaidExpectedDrilldown,
  RecordDrilldown,
  ShareDrilldown,
} from '../../../src/components/reports/RowDrilldown';
import type { DrilldownRecords, RecordDrilldownProps } from '../../../src/components/reports/RowDrilldown';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(
  (label, index) => ({ label, amount: index === 1 ? 200 : index === 2 ? 50 : 0 }),
);

const RECORD = {
  id: 1,
  date: '2025-02-14',
  description: 'Weekly shop',
  category: 'Groceries',
  color: '#2563eb',
  originalAmount: 120,
  originalCurrency: 'EUR',
  amount: 120,
};

function recordDrilldown(records: DrilldownRecords, props: Partial<RecordDrilldownProps> = {}) {
  return (
    <RecordDrilldown
      title="Groceries"
      color="#2563eb"
      note="2 expenses · Avg 125.00 €"
      monthsTitle="Monthly Spending (2025)"
      months={MONTHS}
      recordsTitle="Largest Expenses"
      records={records}
      errorText="Could not load largest expenses"
      emptyText="No expenses in this category"
      currency="EUR"
      currencySymbol="€"
      onClose={() => {}}
      {...props}
    />
  );
}

describe('MonthBars', () => {
  it('shows the amount of a month in its tooltip', async () => {
    const screen = await render(<MonthBars months={MONTHS} currencySymbol="€" />);

    await screen.getByText('F', { exact: true }).hover();

    await expect.element(screen.getByText('Feb: 200.00 €')).toBeVisible();
  });
});

describe('RecordDrilldown', () => {
  it('shows the row, its note, the months and the largest records', async () => {
    const screen = await render(recordDrilldown({ status: 'ready', items: [RECORD] }));

    await expect.element(screen.getByText('Groceries', { exact: true }).first()).toBeVisible();
    await expect.element(screen.getByText('2 expenses · Avg 125.00 €')).toBeVisible();
    await expect.element(screen.getByText('Monthly Spending (2025)')).toBeVisible();
    await expect.element(screen.getByText('Largest Expenses')).toBeVisible();
    await expect.element(screen.getByText('Weekly shop')).toBeVisible();
  });

  it('shows a spinner while the records load', async () => {
    const screen = await render(recordDrilldown(undefined));

    await expect.element(screen.getByRole('status')).toBeVisible();
    await expect.element(screen.getByText('Monthly Spending (2025)')).toBeVisible();
  });

  it('says that the records did not load', async () => {
    const screen = await render(recordDrilldown({ status: 'error' }));

    await expect.element(screen.getByText('Could not load largest expenses')).toBeVisible();
  });

  it('shows the empty text when the row has no records', async () => {
    const screen = await render(recordDrilldown({ status: 'ready', items: [] }));

    await expect.element(screen.getByText('No expenses in this category')).toBeVisible();
  });

  it('runs an action and Close', async () => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    const screen = await render(
      recordDrilldown(
        { status: 'ready', items: [] },
        { actions: [{ label: 'View in Data → Expenses', onClick: onOpen }], onClose },
      ),
    );

    await screen.getByRole('button', { name: 'View in Data → Expenses' }).click();
    await screen.getByRole('button', { name: 'Close' }).click();

    expect(onOpen).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('ShareDrilldown', () => {
  const parts = [
    { key: 'ibkr', name: 'Interactive Brokers', amount: 184.5, percent: 71.2, count: 38 },
    { key: 'f24', name: 'Freedom24', amount: 74.6, percent: null, count: 9 },
  ];

  it('lists the parts with amount and share, and no share when a part has none', async () => {
    const screen = await render(
      <ShareDrilldown
        title="Income Tax by Country"
        nameHeader="Country"
        parts={parts}
        currencySymbol="€"
        onClose={() => {}}
      />,
    );

    await expect.element(screen.getByText('Income Tax by Country')).toBeVisible();
    await expect.element(screen.getByText('Country', { exact: true })).toBeVisible();
    await expect.element(screen.getByRole('row', { name: 'Interactive Brokers 184.50 € 71.2%' })).toBeVisible();
    await expect.element(screen.getByRole('row', { name: 'Freedom24 74.60 €' })).toBeVisible();
    await expect.element(screen.getByText('Count', { exact: true })).not.toBeInTheDocument();
  });

  it('adds the count column when asked', async () => {
    const screen = await render(
      <ShareDrilldown
        title="Brokerage Commissions by Institution"
        nameHeader="Institution"
        parts={parts}
        showCount
        currencySymbol="€"
        onClose={() => {}}
      />,
    );

    await expect.element(screen.getByText('Count', { exact: true })).toBeVisible();
    await expect.element(screen.getByRole('row', { name: 'Interactive Brokers 184.50 € 71.2% 38' })).toBeVisible();
  });

  it('shows no table when the row has no parts', async () => {
    const screen = await render(
      <ShareDrilldown title="VAT by Country" nameHeader="Country" parts={[]} currencySymbol="€" onClose={() => {}} />,
    );

    await expect.element(screen.getByText('VAT by Country')).toBeVisible();
    await expect.element(screen.getByRole('table')).not.toBeInTheDocument();
  });
});

describe('PaidExpectedDrilldown', () => {
  it('shows what is paid against what is expected', async () => {
    const screen = await render(
      <PaidExpectedDrilldown
        title="Salary · 2025 Tax Year"
        label="Salary"
        paid={4500}
        expected={9000}
        currencySymbol="€"
        onClose={() => {}}
      />,
    );

    await expect.element(screen.getByText('Salary · 2025 Tax Year')).toBeVisible();
    await expect.element(screen.getByText('4,500.00 € (50.0%)')).toBeVisible();
    await expect.element(screen.getByText('9,000.00 €', { exact: true })).toBeVisible();
    await expect
      .element(screen.getByRole('progressbar', { name: 'Salary paid against expected' }))
      .toHaveAttribute('aria-valuenow', '50');
  });

  it('shows a full bar when nothing is expected', async () => {
    const screen = await render(
      <PaidExpectedDrilldown
        title="Gifts · 2025 Tax Year"
        label="Gifts"
        paid={0}
        expected={0}
        currencySymbol="€"
        onClose={() => {}}
      />,
    );

    await expect
      .element(screen.getByRole('progressbar', { name: 'Gifts paid against expected' }))
      .toHaveAttribute('aria-valuenow', '100');
  });
});
