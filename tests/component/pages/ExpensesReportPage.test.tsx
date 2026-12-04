import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { toPng } from 'html-to-image';
import type { Api } from '@ipc/contract';
import type {
  CategoryHistory,
  CurrencyMixReport,
  HistoryPoint,
  MonthlyTimelineReport,
  QuadrantSummary,
  SummaryReport,
  SummaryRow,
  TopExpenseRow,
  YearPeriod,
} from '@services';
import { ExpensesReportPage } from '../../../src/pages/ExpensesReportPage';
import type { ReportScope } from '../../../src/pages/reports/useReport';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

// The drawing itself is not tested: it answers this image.
vi.mock('html-to-image', () => ({ toPng: vi.fn(() => Promise.resolve('data:image/png;base64,iVBORw0KGgo=')) }));

type Reports = Api['expenseReports'];

/** The year list: 2024 whole, 2025 narrowed to its data, from March to today. */
const years: YearPeriod[] = [
  { year: 2024, from: '2024-01-01', to: '2024-12-31' },
  { year: 2025, from: '2025-03-01', to: '2025-11-22' },
];

/** A summary row of a category, its split amounts and percentages of `of`. */
function row(
  category_id: number | null,
  category: string,
  total: number,
  mandatory: number,
  regular: number,
  of: number,
  options: { count?: number; color?: string | null; subscription?: number; subscription_count?: number } = {},
): SummaryRow {
  const pct = (part: number, denom: number) => (denom === 0 ? 0 : (part / denom) * 100);
  const nonMandatory = total - mandatory;
  const nonRegular = total - regular;
  const subscription = options.subscription ?? 0;
  const nonSubscription = total - subscription;
  return {
    category_id,
    category,
    color: options.color !== undefined ? options.color : category_id === null ? null : '#2563eb',
    count: options.count ?? 10,
    subscription_count: options.subscription_count ?? 0,
    total,
    total_percent: pct(total, of),
    mandatory,
    mandatory_percent: pct(mandatory, of),
    mandatory_of_category: pct(mandatory, total),
    non_mandatory: nonMandatory,
    non_mandatory_percent: pct(nonMandatory, of),
    non_mandatory_of_category: pct(nonMandatory, total),
    regular,
    regular_percent: pct(regular, of),
    regular_of_category: pct(regular, total),
    non_regular: nonRegular,
    non_regular_percent: pct(nonRegular, of),
    non_regular_of_category: pct(nonRegular, total),
    subscription,
    subscription_percent: pct(subscription, of),
    subscription_of_category: pct(subscription, total),
    non_subscription: nonSubscription,
    non_subscription_percent: pct(nonSubscription, of),
    non_subscription_of_category: pct(nonSubscription, total),
    mandatory_regular: Math.min(mandatory, regular),
    mandatory_non_regular: Math.max(0, mandatory - regular),
    non_mandatory_regular: Math.max(0, regular - mandatory),
    non_mandatory_non_regular: Math.max(0, total - Math.max(mandatory, regular)),
  };
}

const bills = row(1, 'Bills', 2000, 2000, 2000, 3000, { count: 8, color: '#2563eb' });
const food = row(2, 'Food', 1000, 400, 0, 3000, { count: 12, color: '#16a34a' });
const totals = row(null, 'Total', 3000, 2400, 2000, 3000, { count: 20, color: null });

const defaultQuadrants: QuadrantSummary[] = [
  {
    key: 'fixed_essentials',
    mandatory: true,
    regular: true,
    total: 2000,
    share: 66.7,
    monthly_average: 250,
    subscription: 400,
    subscription_share: 20,
    top_categories: [{ category_id: 1, category: 'Bills', color: '#2563eb', amount: 2000 }],
  },
  {
    key: 'irregular_essentials',
    mandatory: true,
    regular: false,
    total: 400,
    share: 13.3,
    monthly_average: 50,
    subscription: 0,
    subscription_share: 0,
    top_categories: [{ category_id: 2, category: 'Food', color: '#16a34a', amount: 400 }],
  },
  {
    key: 'recurring_lifestyle',
    mandatory: false,
    regular: true,
    total: 0,
    share: 0,
    monthly_average: 0,
    subscription: 0,
    subscription_share: 0,
    top_categories: [],
  },
  {
    key: 'one_off_discretionary',
    mandatory: false,
    regular: false,
    total: 600,
    share: 20.0,
    monthly_average: 75,
    subscription: 0,
    subscription_share: 0,
    top_categories: [{ category_id: 2, category: 'Food', color: '#16a34a', amount: 600 }],
  },
];

function summaryOf(
  rows: SummaryRow[],
  total: SummaryRow,
  overrides: Partial<SummaryReport> = {},
): { ok: true; data: SummaryReport } {
  return {
    ok: true,
    data: {
      period: { from: '2025-03-01', to: '2025-11-22' },
      whole_months: { from: '2025-03-01', to: '2025-10-31', months: 8 },
      is_partial: true,
      rows,
      totals: total,
      slices: rows
        .filter((r) => r.total > 0)
        .map((r) => ({
          category_id: r.category_id,
          category: r.category,
          color: r.color,
          total: r.total,
          total_percent: r.total_percent,
        })),
      other_categories: [],
      unconverted: { count: 0, currencies: [] },
      rate_matches: { exact: 18, nearest: 2, cross: 0, missing: 0, exact_percent: 90 },
      quadrants: rows.length > 0 ? defaultQuadrants : [],
      subscriptions:
        rows.length > 0
          ? {
              total: 400,
              share: 13.3,
              count: 4,
              monthly_average: 50,
              annualized_total: 600,
              mandatory: 400,
              non_mandatory: 0,
              mandatory_percent: 100,
            }
          : {
              total: 0,
              share: 0,
              count: 0,
              monthly_average: 0,
              annualized_total: null,
              mandatory: 0,
              non_mandatory: 0,
              mandatory_percent: 0,
            },
      annualized_total: rows.length > 0 ? 4500 : null,
      previous_year_total: rows.length > 0 ? 4000 : null,
      yoy_percent: rows.length > 0 ? 12.5 : null,
      ...overrides,
    },
  };
}

function defaultTimeline(): MonthlyTimelineReport {
  return {
    period: { from: '2025-03-01', to: '2025-11-22' },
    whole_months: { from: '2025-03-01', to: '2025-10-31', months: 8 },
    average: 375,
    peak_month: 5,
    points: Array.from({ length: 12 }, (_, idx) => {
      const month = idx + 1;
      const total = month === 5 ? 600 : month >= 3 && month <= 10 ? 300 : month === 11 ? 150 : 0;
      return {
        month,
        total,
        mandatory: total * 0.8,
        non_mandatory: total * 0.2,
        regular: total * 0.5,
        non_regular: total * 0.5,
        subscription: total * 0.1,
        non_subscription: total * 0.9,
        count: total > 0 ? 3 : 0,
        partial: month === 11,
        future: month === 12,
      };
    }),
    by_category: [
      { category_id: 1, months: [0, 0, 250, 250, 400, 250, 250, 250, 250, 100, 0, 0] },
      { category_id: 2, months: [0, 0, 50, 50, 200, 50, 50, 50, 50, 200, 150, 0] },
    ],
  };
}

const defaultCurrencyMix: CurrencyMixReport = {
  period: { from: '2025-03-01', to: '2025-11-22' },
  rows: [
    { currency: 'EUR', amount: 2200, percent: 73.3, count: 14 },
    { currency: 'USD', amount: 800, percent: 26.7, count: 6 },
  ],
  rate_matches: { exact: 18, nearest: 2, cross: 0, missing: 0, exact_percent: 90 },
};

const defaultTopExpenses: TopExpenseRow[] = [
  {
    id: 101,
    date: '2025-05-12',
    description: 'Annual insurance',
    category_id: 1,
    category: 'Bills',
    color: '#2563eb',
    original_amount: 850,
    original_currency: 'USD',
    amount: 800,
    mandatory: true,
    regular: false,
    subscription: true,
  },
  {
    id: 102,
    date: '2025-04-02',
    description: 'Grocery haul',
    category_id: 2,
    category: 'Food',
    color: '#16a34a',
    original_amount: 250,
    original_currency: 'EUR',
    amount: 250,
    mandatory: true,
    regular: true,
    subscription: false,
  },
];

const historyPoint = (year: number, total: number, overrides: Partial<HistoryPoint> = {}): HistoryPoint => ({
  year,
  total,
  mandatory: total * 0.8,
  non_mandatory: total * 0.2,
  regular: total * 0.6,
  non_regular: total * 0.4,
  yoy_percent: null,
  partial: false,
  annualized: null,
  ...overrides,
});

const defaultCategoryHistory: CategoryHistory = {
  categories: [
    { category_id: 1, category: 'Bills', color: '#2563eb', total: 3500, growth_percent: 15.0 },
    { category_id: 2, category: 'Food', color: '#16a34a', total: 1800, growth_percent: -5.0 },
  ],
  points: [
    { year: 2024, '1': 1500, '2': 800 },
    { year: 2025, '1': 2000, '2': 1000 },
  ],
  subscriptions: {
    total: 700,
    growth_percent: 33.3,
    points: [
      { year: 2024, amount: 300 },
      { year: 2025, amount: 400 },
    ],
  },
};

/** The backend of the page: the year list and all report calls, each recording what it was asked. */
function backend(stubs: Partial<Reports> = {}, extra: ApiStubs = {}) {
  const reports = {
    summary: vi.fn<Reports['summary']>(stubs.summary ?? (() => Promise.resolve(summaryOf([bills, food], totals)))),
    monthlySummary: vi.fn<Reports['monthlySummary']>(
      stubs.monthlySummary ??
        (() =>
          Promise.resolve({
            ok: true as const,
            data: {
              period: { from: '2025-03-01', to: '2025-10-31', months: 8 },
              rows: [
                row(1, 'Bills', 250, 250, 250, 375, { count: 1, color: '#2563eb' }),
                row(2, 'Food', 125, 50, 0, 375, { count: 1.5, color: '#16a34a' }),
              ],
              totals: row(null, 'Total', 375, 300, 250, 375, { count: 2.5, color: null }),
            },
          })),
    ),
    monthlyTimeline: vi.fn<Reports['monthlyTimeline']>(
      stubs.monthlyTimeline ?? (() => Promise.resolve({ ok: true as const, data: defaultTimeline() })),
    ),
    currencyMix: vi.fn<Reports['currencyMix']>(
      stubs.currencyMix ?? (() => Promise.resolve({ ok: true as const, data: defaultCurrencyMix })),
    ),
    topExpenses: vi.fn<Reports['topExpenses']>(
      stubs.topExpenses ??
        ((options) =>
          Promise.resolve({
            ok: true as const,
            data:
              options.category_id !== undefined
                ? defaultTopExpenses.filter((item) => item.category_id === options.category_id)
                : defaultTopExpenses,
          })),
    ),
    history: vi.fn<Reports['history']>(
      stubs.history ??
        (() =>
          Promise.resolve({
            ok: true as const,
            data: [
              historyPoint(2024, 4000, { yoy_percent: null }),
              historyPoint(2025, 3000, { partial: true, annualized: 4500, yoy_percent: 12.5 }),
            ],
          })),
    ),
    categoryHistory: vi.fn<Reports['categoryHistory']>(
      stubs.categoryHistory ?? (() => Promise.resolve({ ok: true as const, data: defaultCategoryHistory })),
    ),
  };
  const api = installFakeApi({
    ...extra,
    years: { list: () => Promise.resolve(years), ...extra.years },
    expenseReports: reports,
  });
  return { ...reports, api };
}

const scope: ReportScope = { year: 2025, currency: 'EUR', currencySymbol: '€' };

/** The text of every cell of a table, row by row, header first; the empty space after the columns is no cell. */
const cellsOf = (table: Element) =>
  [...table.querySelectorAll('tr')].map((tr) =>
    [...tr.querySelectorAll('th:not([aria-hidden]), td:not([aria-hidden])')].map((cell) => cell.textContent),
  );

describe('ExpensesReportPage', () => {
  it('shows ReportPeriodBar, Overview/Insights/History tabs, KPI strip, and calls summary with year period', async () => {
    const { summary } = backend();
    const screen = await render(<ExpensesReportPage scope={scope} />);

    await expect.element(screen.getByRole('heading', { level: 1, name: 'Expenses Report' })).toBeVisible();
    await expect.element(screen.getByText('2025-03-01 – 2025-11-22')).toBeVisible();
    await expect.element(screen.getByText('Mar–Oct · 8 whole months')).toBeVisible();

    for (const label of ['Overview', 'Insights', 'History']) {
      const tabEl = screen.getByRole('tab', { name: label });
      await expect.element(tabEl).toBeVisible();
      expect(tabEl.element().querySelector('svg')).not.toBeNull();
    }
    await expect.element(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');

    // KPI strip cards
    await expect.element(screen.getByText('Expenses', { exact: true })).toBeVisible();
    await expect.element(screen.getByText('3,000.00 €', { exact: true }).first()).toBeVisible();
    await expect.element(screen.getByText('20 records')).toBeVisible();
    await expect.element(screen.getByText('Monthly Average')).toBeVisible();
    await expect.element(screen.getByText('375.00 €', { exact: true }).first()).toBeVisible();
    await expect.element(screen.getByText('÷ 8 mo.')).toBeVisible();
    await expect.element(screen.getByText('Projected full year: 4.5k €')).toBeVisible();
    await expect.element(screen.getByText('Spending Structure')).toBeVisible();

    expect(summary).toHaveBeenCalledWith({ from: '2025-03-01', to: '2025-11-22', currency: 'EUR' });
  });

  it('shows unconverted FX warning in ReportPeriodBar and invokes onOpenCurrencies when clicked', async () => {
    const onOpenCurrencies = vi.fn();
    backend({
      summary: () =>
        Promise.resolve(
          summaryOf([bills, food], totals, {
            unconverted: { count: 3, currencies: ['PLN', 'GBP'] },
          }),
        ),
    });
    const screen = await render(<ExpensesReportPage scope={scope} onOpenCurrencies={onOpenCurrencies} />);

    await expect
      .element(screen.getByText(/3 expenses in PLN, GBP lack exchange rates and are excluded from totals\./))
      .toBeVisible();
    await screen.getByRole('button', { name: 'Sync rates on Currencies page' }).click();
    expect(onOpenCurrencies).toHaveBeenCalledOnce();
  });

  it('Expenses by Category defaults to Donut (on left) with non-interactive Other and toggles to Ranked Bars without split checkbox', async () => {
    const otherSlice = { category_id: 3, category: 'Travel', color: '#ca8a04', total: 100, total_percent: 3.3 };
    backend({
      summary: () =>
        Promise.resolve(
          summaryOf([bills, food], totals, {
            slices: [
              { category_id: 1, category: 'Bills', color: '#2563eb', total: 2000, total_percent: 66.7 },
              { category_id: null, category: 'Other', color: null, total: 100, total_percent: 3.3 },
            ],
            other_categories: [otherSlice],
          }),
        ),
    });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const section = screen.getByRole('region', { name: 'Expenses by Category' });

    await expect
      .element(section.getByText('2 active categories · Top 2 (Bills, Food) account for 100.0%'))
      .toBeVisible();

    // Donut is first (left) and active by default
    const radios = [...section.element().querySelectorAll('[role="radio"]')];
    expect(radios.map((el) => el.textContent)).toEqual(['Donut', 'Ranked Bars']);
    await expect.element(section.getByRole('radio', { name: 'Donut' })).toHaveAttribute('aria-checked', 'true');
    await expect.element(section.getByText('3k €', { exact: true })).toBeVisible();

    // Other (1) is displayed as non-interactive text and clicking it does nothing
    await expect.element(section.getByText('Other (1)')).toBeVisible();
    await expect.element(section.getByRole('button', { name: /Other \(1\)/ })).not.toBeInTheDocument();
    await section.getByText('Other (1)').click();
    await expect.element(section.getByText('Travel')).not.toBeInTheDocument();

    // Switch to Ranked Bars (no Split Mandatory / Optional checkbox)
    await section.getByRole('radio', { name: 'Ranked Bars' }).click();
    await expect.element(section.getByText('2,000.00 €')).toBeVisible();
    expect(section.element().querySelector('[role="checkbox"]')).toBeNull();
  });

  it('Expense Breakdown supports Yearly and Monthly Avg (with average count and currency symbols), sorting, and CSV export', async () => {
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true, data: { saved: true, path: '/x.csv' } }),
    );
    backend({}, { files: { saveCsv } });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const section = screen.getByRole('region', { name: 'Expense Breakdown' });
    const table = section.getByRole('table');
    await expect.element(table).toBeVisible();

    // Only Yearly and Monthly Avg toggles (no Both or Detailed)
    const radios = [...section.element().querySelectorAll('[role="radio"]')];
    expect(radios.map((el) => el.textContent)).toEqual(['Yearly', 'Monthly Avg']);

    // Default: Yearly with currency symbols
    expect(cellsOf(table.element())).toEqual([
      ['Category', 'Yearly', 'Share', 'Mandatory', 'Regular', 'Subscriptions', 'Count'],
      ['Bills', '2,000.00 €', '66.7%', '2,000.00 €', '2,000.00 €', '—', '8'],
      ['Food', '1,000.00 €', '33.3%', '400.00 €', '—', '—', '12'],
      ['Total', '3,000.00 €', '100.0%', '2,400.00 €', '2,000.00 €', '0.00 €', '20'],
    ]);

    // Switch to Monthly Avg and sort by Count descending (Food: 1.5 before Bills: 1.0)
    await section.getByRole('radio', { name: 'Monthly Avg' }).click();
    await section.getByRole('button', { name: 'Count' }).click();

    expect(cellsOf(table.element())).toEqual([
      ['Category', 'Monthly Avg', 'Share', 'Mandatory', 'Regular', 'Subscriptions', 'Count'],
      ['Food', '125.00 €', '33.3%', '50.00 €', '—', '—', '1.5'],
      ['Bills', '250.00 €', '66.7%', '250.00 €', '250.00 €', '—', '1.0'],
      ['Total', '375.00 €', '100.0%', '300.00 €', '250.00 €', '0.00 €', '2.5'],
    ]);

    // Export CSV respects current mode and sort order (raw numeric amounts without symbol)
    await section.getByRole('button', { name: 'Export CSV' }).click();
    await expect.poll(() => saveCsv.mock.calls.length).toBe(1);
    expect(saveCsv).toHaveBeenCalledWith('expense-breakdown-2025.csv', [
      ['Category', 'Monthly Avg (EUR)', 'Share %', 'Mandatory (EUR)', 'Regular (EUR)', 'Subscriptions (EUR)', 'Count'],
      ['Food', '125.00', '33.3', '50.00', '0.00', '0.00', '1.5'],
      ['Bills', '250.00', '66.7', '250.00', '250.00', '0.00', '1.0'],
      ['Total', '375.00', '100.0', '300.00', '250.00', '0.00', '2.5'],
    ]);
  });

  it('a third click on a sorted column of Expense Breakdown returns the default order, in the table and in the file', async () => {
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true, data: { saved: true, path: '/x.csv' } }),
    );
    backend({}, { files: { saveCsv } });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const section = screen.getByRole('region', { name: 'Expense Breakdown' });
    const table = section.getByRole('table');
    await expect.element(table).toBeVisible();
    const names = () => cellsOf(table.element()).map((cells) => cells[0]);
    expect(names()).toEqual(['Category', 'Bills', 'Food', 'Total']);

    await section.getByRole('button', { name: 'Count' }).click();
    expect(names()).toEqual(['Category', 'Food', 'Bills', 'Total']);
    await section.getByRole('button', { name: 'Count' }).click();
    expect(names()).toEqual(['Category', 'Bills', 'Food', 'Total']);
    await section.getByRole('button', { name: 'Count' }).click();
    expect(names()).toEqual(['Category', 'Bills', 'Food', 'Total']);
    expect(section.getByRole('columnheader', { name: 'Count' }).element().getAttribute('aria-sort')).toBeNull();

    // The next click starts the cycle again, which shows the sort was cleared and not left ascending.
    await section.getByRole('button', { name: 'Count' }).click();
    expect(names()).toEqual(['Category', 'Food', 'Bills', 'Total']);
    await section.getByRole('button', { name: 'Count' }).click();
    await section.getByRole('button', { name: 'Count' }).click();

    await section.getByRole('button', { name: 'Export CSV' }).click();
    await expect.poll(() => saveCsv.mock.calls.length).toBe(1);
    expect(saveCsv.mock.calls[0][1].map((line: string[]) => line[0])).toEqual(['Category', 'Bills', 'Food', 'Total']);
  });

  it('a category of refunds shows its total with an empty share, in the table and in the file', async () => {
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true, data: { saved: true, path: '/x.csv' } }),
    );
    const clothing = { ...row(3, 'Clothing', -100, 0, 0, 3000, { count: 1 }), total_percent: null };
    const net = row(null, 'Total', 2900, 2400, 2000, 2900, { count: 21, color: null });
    backend({ summary: () => Promise.resolve(summaryOf([bills, food, clothing], net)) }, { files: { saveCsv } });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const section = screen.getByRole('region', { name: 'Expense Breakdown' });
    const table = section.getByRole('table');
    await expect.element(table.getByText('Clothing')).toBeVisible();

    expect(cellsOf(table.element()).map((cells) => cells.slice(0, 3))).toEqual([
      ['Category', 'Yearly', 'Share'],
      ['Bills', '2,000.00 €', '66.7%'],
      ['Food', '1,000.00 €', '33.3%'],
      ['Clothing', '-100.00 €', ''],
      ['Total', '2,900.00 €', '100.0%'],
    ]);

    await section.getByRole('button', { name: 'Export CSV' }).click();
    await expect.poll(() => saveCsv.mock.calls.length).toBe(1);
    expect(saveCsv.mock.lastCall?.[1].map((cells) => cells.slice(0, 3))).toEqual([
      ['Category', 'Yearly (EUR)', 'Share %'],
      ['Bills', '2000.00', '66.7'],
      ['Food', '1000.00', '33.3'],
      ['Clothing', '-100.00', ''],
      ['Total', '2900.00', '100.0'],
    ]);
  });

  it('clicking a category in Expenses by Category scrolls to and expands the Expense Breakdown drill-down, caches top expenses, and triggers onOpenData', async () => {
    const onOpenData = vi.fn();
    const { topExpenses } = backend();
    const scrollSpy = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
    const screen = await render(<ExpensesReportPage scope={scope} onOpenData={onOpenData} />);
    const categories = screen.getByRole('region', { name: 'Expenses by Category' });
    const breakdown = screen.getByRole('region', { name: 'Expense Breakdown' });

    await expect.element(breakdown.getByRole('table')).toBeVisible();
    // Initial mount fetches overall top 5 + top 5 subscriptions
    expect(topExpenses).toHaveBeenCalledTimes(2);

    // Click Bills in Donut legend -> expands Bills drill-down in Expense Breakdown and scrolls row into view
    await categories.getByRole('button', { name: /Bills/ }).click();
    await expect.element(breakdown.getByText('Monthly Spending (2025)')).toBeVisible();
    await expect.element(breakdown.getByText('Annual insurance')).toBeVisible();
    await expect.element(breakdown.getByRole('img', { name: 'Subscription' })).toBeVisible();
    await expect.poll(() => scrollSpy.mock.calls.length).toBeGreaterThanOrEqual(1);
    scrollSpy.mockRestore();

    expect(topExpenses).toHaveBeenCalledWith({
      from: '2025-03-01',
      to: '2025-11-22',
      currency: 'EUR',
      category_id: 1,
      limit: 5,
    });
    expect(topExpenses).toHaveBeenCalledTimes(3);

    // Deep-link button calls onOpenData with category_id and amount descending sort
    await breakdown.getByRole('button', { name: 'View in Data → Expenses' }).click();
    expect(onOpenData).toHaveBeenCalledWith(
      { page: 'data/expenses', filters: { category_id: ['1'], sort: { column: 'amount', order: 'desc' } } },
      { scrollTop: 0 },
    );

    // Close and reopen Bills -> served from cache without another API call
    await breakdown.getByRole('button', { name: 'Close' }).click();
    await expect.element(breakdown.getByText('Monthly Spending (2025)')).not.toBeInTheDocument();

    await breakdown.getByRole('cell', { name: 'Bills' }).click();
    await expect.element(breakdown.getByText('Annual insurance')).toBeVisible();
    expect(topExpenses).toHaveBeenCalledTimes(3);
  });

  it('Insights tab renders Monthly Spending Timeline, Flexibility Matrix, Currency Mix, and Largest Expenses with deep-links', async () => {
    const onOpenData = vi.fn();
    const savePng = vi.fn<Api['files']['savePng']>(() =>
      Promise.resolve({ ok: true, data: { saved: true, path: '/x.png' } }),
    );
    backend({}, { files: { savePng } });
    const screen = await render(<ExpensesReportPage scope={scope} onOpenData={onOpenData} />);

    await screen.getByRole('tab', { name: 'Insights' }).click();

    // Monthly Spending Timeline
    const timeline = screen.getByRole('region', { name: 'Monthly Spending Timeline' });
    await expect.element(timeline.getByText(/May \(600\.00 €\)/)).toBeVisible();
    await expect.element(timeline.getByText('Avg: 375 €')).toBeVisible();
    await timeline.getByRole('radio', { name: 'Regular / One-off' }).click();
    await expect.element(timeline.getByText('Regular', { exact: true })).toBeVisible();
    await timeline.getByRole('button', { name: 'Export PNG' }).click();
    await expect.poll(() => savePng.mock.lastCall?.[0]).toBe('expense-monthly-timeline-2025-EUR.png');

    // Spending Flexibility Matrix
    const matrix = screen.getByRole('region', { name: 'Spending Flexibility Matrix' });
    for (const title of ['Fixed Essentials', 'Irregular Essentials', 'Recurring Lifestyle', 'One-off Discretionary']) {
      await expect.element(matrix.getByText(title)).toBeVisible();
    }
    await matrix.getByRole('button', { name: 'View in Data → Expenses' }).first().click();
    expect(onOpenData).toHaveBeenCalledWith(
      { page: 'data/expenses', filters: { mandatory: 'yes', regular: 'yes' } },
      { scrollTop: 0 },
    );

    // Spending by Original Currency
    const mix = screen.getByRole('region', { name: 'Spending by Original Currency' });
    await expect.element(mix.getByText('EUR')).toBeVisible();
    await mix.getByRole('button', { name: /USD/ }).click();
    expect(onOpenData).toHaveBeenCalledWith(
      { page: 'data/expenses', filters: { original_currency: ['USD'] } },
      expect.anything(),
    );

    // Largest Expenses
    const top = screen.getByRole('region', { name: 'Largest Expenses' });
    await expect.element(top.getByText('Annual insurance')).toBeVisible();
    await expect.element(top.getByText('850.00 USD')).toBeVisible();
    await expect.element(top.getByText('Grocery haul')).toBeVisible();
  });

  it('History tab renders Expense History and Category History with mode toggles, deep-links, and PNG exports', async () => {
    const onOpenData = vi.fn();
    const savePng = vi.fn<Api['files']['savePng']>(() =>
      Promise.resolve({ ok: true, data: { saved: true, path: '/x.png' } }),
    );
    const { history, categoryHistory } = backend({}, { files: { savePng } });
    const screen = await render(<ExpensesReportPage scope={scope} onOpenData={onOpenData} />);

    await screen.getByRole('tab', { name: 'History' }).click();

    const historySection = screen.getByRole('region', { name: 'Expense History' });
    await expect.element(historySection.getByText('2024', { exact: true })).toBeVisible();
    await expect.element(historySection.getByText('2025', { exact: true })).toBeVisible();
    await expect.element(historySection.getByText('Projected run-rate')).toBeVisible();
    expect(history).toHaveBeenCalledWith({
      from: 2024,
      to: 2025,
      currency: 'EUR',
      current_period: { from: '2025-03-01', to: '2025-11-22' },
    });

    const historyRadios = [...historySection.element().querySelectorAll('[role="radio"]')];
    expect(historyRadios.map((el) => el.textContent)).toEqual(['Mandatory Split', 'Regularity Split']);
    await historySection.getByRole('radio', { name: 'Regularity Split' }).click();
    await expect.element(historySection.getByText('One-off', { exact: true })).toBeVisible();

    await historySection.getByRole('button', { name: 'Export PNG' }).click();
    await expect.poll(() => savePng.mock.lastCall?.[0]).toBe('expense-history-2024-2025-EUR.png');

    // Trends
    const catHistory = screen.getByRole('region', { name: 'Trends' });
    await expect.element(catHistory.getByText('All Subscriptions')).toBeVisible();
    await expect.element(catHistory.getByText('Bills')).toBeVisible();
    await expect.element(catHistory.getByText('Food')).toBeVisible();
    await expect.element(catHistory.getByText('+15.0%')).toBeVisible();
    expect(categoryHistory).toHaveBeenCalledWith({
      from: 2024,
      to: 2025,
      currency: 'EUR',
      current_period: { from: '2025-03-01', to: '2025-11-22' },
      selected_year: 2025,
    });

    await catHistory.getByRole('button', { name: /Bills/ }).click();
    expect(onOpenData).toHaveBeenCalledWith(
      { page: 'data/expenses', filters: { category_id: ['1'] } },
      { scrollTop: 0 },
    );

    await catHistory.getByRole('button', { name: 'Export PNG' }).click();
    await expect.poll(() => savePng.mock.lastCall?.[0]).toBe('expense-trends-2024-2025-EUR.png');
  });

  it('shows ReportPeriodBar and a single empty state per tab when there is no data', async () => {
    const nothing = row(null, 'Total', 0, 0, 0, 1, { count: 0, color: null });
    backend({
      summary: () => Promise.resolve(summaryOf([], nothing)),
      monthlySummary: () =>
        Promise.resolve({
          ok: true as const,
          data: { period: { from: '2025-03-01', to: '2025-10-31', months: 8 }, rows: [], totals: nothing },
        }),
      monthlyTimeline: () =>
        Promise.resolve({
          ok: true as const,
          data: {
            ...defaultTimeline(),
            average: 0,
            peak_month: null,
            points: defaultTimeline().points.map((p) => ({
              ...p,
              total: 0,
              mandatory: 0,
              non_mandatory: 0,
              regular: 0,
              non_regular: 0,
              count: 0,
            })),
            by_category: [],
          },
        }),
      currencyMix: () => Promise.resolve({ ok: true as const, data: { ...defaultCurrencyMix, rows: [] } }),
      topExpenses: () => Promise.resolve({ ok: true as const, data: [] }),
      history: () => Promise.resolve({ ok: true as const, data: [historyPoint(2024, 0), historyPoint(2025, 0)] }),
      categoryHistory: () =>
        Promise.resolve({
          ok: true as const,
          data: { categories: [], points: [], subscriptions: { total: 0, growth_percent: null, points: [] } },
        }),
    });
    const screen = await render(<ExpensesReportPage scope={scope} />);

    // ReportPeriodBar stays visible even when there is no data for the selected year
    await expect.element(screen.getByText('2025-03-01 – 2025-11-22')).toBeVisible();

    // Overview tab: single empty state, no individual empty section headers
    await expect.element(screen.getByText('No data available for 2025', { exact: true })).toBeVisible();
    expect(screen.container.querySelectorAll('section')).toHaveLength(0);

    await screen.getByRole('tab', { name: 'Insights' }).click();
    await expect.element(screen.getByText('No data available for 2025', { exact: true })).toBeVisible();
    expect(screen.container.querySelectorAll('section')).toHaveLength(0);

    await screen.getByRole('tab', { name: 'History' }).click();
    await expect.element(screen.getByText('No data available for 2025', { exact: true })).toBeVisible();
    expect(screen.container.querySelectorAll('section')).toHaveLength(0);
  });

  it('a section whose call fails says it could not load while other sections keep their data', async () => {
    backend({ monthlySummary: () => Promise.resolve({ ok: false as const, issues: [] }) });
    const screen = await render(<ExpensesReportPage scope={scope} />);

    await expect
      .element(screen.getByRole('region', { name: 'Expense Breakdown' }).getByText('Could not load the report'))
      .toBeVisible();
    await expect
      .element(screen.getByRole('region', { name: 'Expenses by Category' }).getByText('3k €', { exact: true }))
      .toBeVisible();
  });

  it('Subscriptions Spotlight says it could not load when its top charges call fails', async () => {
    backend({
      topExpenses: (options) =>
        Promise.resolve(
          options.subscription ? { ok: false as const, issues: [] } : { ok: true as const, data: defaultTopExpenses },
        ),
    });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    await screen.getByRole('tab', { name: 'Insights' }).click();

    await expect
      .element(screen.getByRole('region', { name: 'Subscriptions Spotlight' }).getByText('Could not load the report'))
      .toBeVisible();
    await expect
      .element(screen.getByRole('region', { name: 'Largest Expenses' }).getByText('Annual insurance'))
      .toBeVisible();
  });

  it('Subscriptions Spotlight drops the previous top charges while only its totals are reloaded', async () => {
    let subscriptionCalls = 0;
    backend({
      topExpenses: (options) => {
        if (options.subscription && (subscriptionCalls += 1) === 2) return new Promise(() => {});
        return Promise.resolve({ ok: true as const, data: defaultTopExpenses });
      },
    });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    await screen.getByRole('tab', { name: 'Insights' }).click();
    const spotlight = screen.getByRole('region', { name: 'Subscriptions Spotlight' });
    await expect.element(spotlight.getByText('Annual insurance')).toBeVisible();

    await screen.rerender(<ExpensesReportPage scope={{ year: 2025, currency: 'USD', currencySymbol: '$' }} />);
    await expect.element(spotlight.getByText(/400\.00\s\$/)).toBeVisible();
    await expect.element(spotlight.getByText('Annual insurance')).not.toBeInTheDocument();
  });

  it('reloads all backend calls when year or currency changes and keeps previous currency symbol while loading', async () => {
    let answerSummary!: (result: Awaited<ReturnType<Reports['summary']>>) => void;
    let summaryCalls = 0;
    const { summary, monthlySummary, monthlyTimeline, currencyMix, topExpenses, history, categoryHistory } = backend({
      summary: () => {
        summaryCalls += 1;
        if (summaryCalls === 3) return new Promise((resolve) => (answerSummary = resolve));
        return Promise.resolve(summaryOf([bills, food], totals));
      },
    });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    await expect.element(screen.getByText('3,000.00 €', { exact: true }).first()).toBeVisible();

    await screen.rerender(<ExpensesReportPage scope={{ ...scope, year: 2024 }} />);
    await expect.poll(() => summary.mock.lastCall).toEqual([{ from: '2024-01-01', to: '2024-12-31', currency: 'EUR' }]);
    expect(monthlySummary).toHaveBeenLastCalledWith({ from: '2024-01-01', to: '2024-12-31', currency: 'EUR' });
    expect(monthlyTimeline).toHaveBeenLastCalledWith({ from: '2024-01-01', to: '2024-12-31', currency: 'EUR' });
    expect(currencyMix).toHaveBeenLastCalledWith({ from: '2024-01-01', to: '2024-12-31', currency: 'EUR' });
    expect(topExpenses).toHaveBeenCalledWith({ from: '2024-01-01', to: '2024-12-31', currency: 'EUR', limit: 5 });
    expect(topExpenses).toHaveBeenCalledWith({
      from: '2024-01-01',
      to: '2024-12-31',
      currency: 'EUR',
      subscription: true,
      limit: 5,
    });
    expect(history).toHaveBeenLastCalledWith({
      from: 2024,
      to: 2025,
      currency: 'EUR',
      current_period: { from: '2025-03-01', to: '2025-11-22' },
    });
    expect(categoryHistory).toHaveBeenLastCalledWith({
      from: 2024,
      to: 2025,
      currency: 'EUR',
      current_period: { from: '2025-03-01', to: '2025-11-22' },
      selected_year: 2024,
    });

    // Switch currency to USD while summary is pending: previous € symbol stays until USD summary resolves
    await screen.rerender(<ExpensesReportPage scope={{ year: 2024, currency: 'USD', currencySymbol: '$' }} />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    await expect.element(screen.getByText('3,000.00 €', { exact: true }).first()).toBeInTheDocument();
    await expect.element(screen.getByText('3,000.00 $', { exact: true })).not.toBeInTheDocument();

    answerSummary(summaryOf([bills, food], totals));
    await expect.element(screen.getByText('3,000.00 $', { exact: true }).first()).toBeVisible();
  });

  it('onDataChanged shows the refresh pill and keeps data; Refresh reloads every call and hides the pill', async () => {
    const { summary, monthlySummary, monthlyTimeline, currencyMix, topExpenses, history, categoryHistory, api } =
      backend();
    const screen = await render(<ExpensesReportPage scope={scope} />);
    await expect.element(screen.getByText('3,000.00 €', { exact: true }).first()).toBeVisible();

    api.emitDataChanged();
    const pill = screen.getByRole('status').filter({ hasText: 'Exchange rates were updated' });
    await expect.element(pill).toBeVisible();
    await expect.element(screen.getByText('3,000.00 €', { exact: true }).first()).toBeVisible();

    await pill.getByRole('button', { name: 'Refresh' }).click();
    await expect.element(pill).not.toBeInTheDocument();
    await expect
      .poll(() =>
        [summary, monthlySummary, monthlyTimeline, currencyMix, topExpenses, history, categoryHistory].map(
          (fn) => fn.mock.calls.length,
        ),
      )
      .toEqual([2, 2, 2, 2, 4, 2, 2]);
  });

  it('Export PNG of Expenses by Category saves expenses-by-category-2025-EUR.png without controls and shows error alert on failure', async () => {
    const savePng = vi
      .fn<Api['files']['savePng']>()
      .mockResolvedValueOnce({ ok: true, data: { saved: true, path: '/x.png' } })
      .mockResolvedValueOnce({ ok: false, issues: [{ message: 'Disk full' }] });
    backend({}, { files: { savePng } });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    // Away from the donut, whose hovered slice replaces the total in its center.
    await screen.getByRole('heading', { name: 'Expenses Report' }).hover();
    const section = screen.getByRole('region', { name: 'Expenses by Category' });
    await expect.element(section.getByText('3k €', { exact: true })).toBeVisible();

    await section.getByRole('button', { name: 'Export PNG' }).click();
    await expect.poll(() => savePng.mock.calls.length).toBe(1);
    expect(savePng).toHaveBeenCalledWith('expenses-by-category-2025-EUR.png', 'data:image/png;base64,iVBORw0KGgo=');
    expect(vi.mocked(toPng).mock.lastCall![1]).toEqual({ pixelRatio: 2, backgroundColor: '#ffffff' });
    const node = vi.mocked(toPng).mock.lastCall![0];
    expect(node.textContent).toContain('Bills');
    expect(node.textContent).not.toContain('Export PNG');
    expect(node.textContent).not.toContain('Ranked Bars');

    // Second export fails -> opens Could not export alert
    await section.getByRole('button', { name: 'Export PNG' }).click();
    const alert = screen.getByRole('dialog', { name: 'Could not export' });
    await expect.element(alert.getByText('Disk full')).toBeVisible();
    await alert.getByRole('button', { name: 'OK' }).click();
    await expect.element(alert).not.toBeInTheDocument();
  });

  it('a year whose categories all net to zero or less shows Expenses by Category empty while Expense Breakdown lists them', async () => {
    const refunds = row(1, 'Bills', -50, 0, 0, -50, { count: 1 });
    const net = row(null, 'Total', -50, 0, 0, -50, { count: 1, color: null });
    backend({
      summary: () => Promise.resolve(summaryOf([refunds], net, { slices: [] })),
    });
    const screen = await render(<ExpensesReportPage scope={scope} />);
    const chartSection = screen.getByRole('region', { name: 'Expenses by Category' });

    await expect.element(chartSection.getByText('No data available for 2025', { exact: true })).toBeVisible();
    await expect.element(chartSection.getByRole('button', { name: 'Export PNG' })).toBeDisabled();
    await expect
      .element(screen.getByRole('region', { name: 'Expense Breakdown' }).getByText('-50.00 €').first())
      .toBeVisible();
  });
});
