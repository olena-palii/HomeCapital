import { tokenColor } from '../token-color';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { toPng } from 'html-to-image';
import type { Api } from '@ipc/contract';
import type {
  IncomeCategoryHistory,
  IncomeCurrencyMixReport,
  IncomeHistoryPoint,
  IncomeMonthlySummaryReport,
  IncomeSummaryReport,
  IncomeSummaryRow,
  IncomeTimelineReport,
  TopIncomeRow,
  YearPeriod,
} from '@services';
import { IncomesReportPage } from '../../../src/pages/IncomesReportPage';
import type { ReportScope } from '../../../src/pages/reports/useReport';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

vi.mock('html-to-image', () => ({ toPng: vi.fn(() => Promise.resolve('data:image/png;base64,iVBORw0KGgo=')) }));

type Reports = Api['incomeReports'];

const years: YearPeriod[] = [
  { year: 2024, from: '2024-01-01', to: '2024-12-31' },
  { year: 2025, from: '2025-01-01', to: '2025-10-31' },
];

const salary: IncomeSummaryRow = {
  source: 'incomes',
  category_id: 1,
  category: 'Salary',
  color: '#2563eb',
  tax_rate: 18,
  total: 80000,
  total_percent: 80,
  active: 80000,
  passive: 0,
  expected_tax: 14400,
  net_income: 65600,
  count: 10,
};

const rental: IncomeSummaryRow = {
  source: 'incomes',
  category_id: 2,
  category: 'Rental',
  color: null,
  tax_rate: null,
  total: 12000,
  total_percent: 12,
  active: 0,
  passive: 12000,
  expected_tax: 1200,
  net_income: 10800,
  count: 6,
};

const dividends: IncomeSummaryRow = {
  source: 'dividends',
  category_id: null,
  category: 'Dividends',
  color: null,
  tax_rate: null,
  total: 8000,
  total_percent: 8,
  active: 0,
  passive: 8000,
  expected_tax: 1200,
  net_income: 6800,
  count: 4,
};

function summaryOf(
  rows: IncomeSummaryRow[],
  overrides: Partial<IncomeSummaryReport> = {},
): { ok: true; data: IncomeSummaryReport } {
  const total = rows.reduce((s, r) => s + r.total, 0);
  const active = rows.reduce((s, r) => s + r.active, 0);
  const passive = rows.reduce((s, r) => s + r.passive, 0);
  const expected_tax = rows.reduce((s, r) => s + r.expected_tax, 0);
  const net_income = rows.reduce((s, r) => s + r.net_income, 0);
  const count = rows.reduce((s, r) => s + r.count, 0);
  const divTotal = rows.find((r) => r.source === 'dividends')?.passive ?? 0;
  return {
    ok: true,
    data: {
      period: { from: '2025-01-01', to: '2025-10-31' },
      whole_months: { from: '2025-01-01', to: '2025-10-31', months: 10 },
      is_partial: true,
      yoy_percent: 12.5,
      annualized_total: 120000,
      previous_year_total: 88888,
      rows,
      totals: {
        total,
        active,
        passive,
        expected_tax,
        net_income,
        count,
        expected_tax_percent: total > 0 ? (expected_tax / total) * 100 : null,
      },
      slices: rows
        .filter((r) => r.total > 0)
        .map((r) => ({
          source: r.source,
          category_id: r.category_id,
          category: r.category,
          color: r.color,
          total: r.total,
          total_percent: r.total_percent,
        })),
      other_categories: [],
      unconverted: { count: 0, currencies: [] },
      rate_matches: { exact: count, nearest: 0, cross: 0, missing: 0, exact_percent: 100 },
      monthly_average: total / 10,
      structure: {
        active,
        passive,
        passive_percent: total > 0 ? (passive / total) * 100 : null,
        dividends: divTotal,
        passive_incomes: passive - divTotal,
        passive_count: rows.filter((r) => r.passive > 0).reduce((s, r) => s + r.count, 0),
        passive_monthly_average: passive / 10,
        passive_annualized: (passive / 10) * 12,
      },
      ...overrides,
    },
  };
}

function monthlyOf(rows: IncomeSummaryRow[]): { ok: true; data: IncomeMonthlySummaryReport } {
  const scaled = rows.map((r) => ({
    ...r,
    total: r.total / 10,
    active: r.active / 10,
    passive: r.passive / 10,
    expected_tax: r.expected_tax / 10,
    net_income: r.net_income / 10,
    count: r.count / 10,
  }));
  return {
    ok: true,
    data: {
      period: { from: '2025-01-01', to: '2025-10-31', months: 10 },
      rows: scaled,
      totals: {
        total: scaled.reduce((s, r) => s + r.total, 0),
        active: scaled.reduce((s, r) => s + r.active, 0),
        passive: scaled.reduce((s, r) => s + r.passive, 0),
        expected_tax: scaled.reduce((s, r) => s + r.expected_tax, 0),
        net_income: scaled.reduce((s, r) => s + r.net_income, 0),
        count: scaled.reduce((s, r) => s + r.count, 0),
      },
    },
  };
}

const defaultTimeline: IncomeTimelineReport = {
  period: { from: '2025-01-01', to: '2025-10-31' },
  whole_months: { from: '2025-01-01', to: '2025-10-31', months: 10 },
  is_partial: true,
  average: 10000,
  peak_month: 6,
  points: Array.from({ length: 12 }, (_, idx) => {
    const m = idx + 1;
    const future = m > 10;
    const total = future ? 0 : m === 6 ? 15000 : 9500;
    const passive = future ? 0 : 2000;
    const expected_tax = future ? 0 : Math.round(total * 0.17);
    return {
      month: m,
      total,
      active: total - passive,
      passive,
      expected_tax,
      net_income: total - expected_tax,
      count: future ? 0 : 2,
      partial: false,
      future,
    };
  }),
  by_row: [
    { source: 'incomes', category_id: 1, months: [8000, 8000, 8000, 8000, 8000, 8000, 8000, 8000, 8000, 8000, 0, 0] },
    { source: 'incomes', category_id: 2, months: [1200, 1200, 1200, 1200, 1200, 1200, 1200, 1200, 1200, 1200, 0, 0] },
    { source: 'dividends', category_id: null, months: [0, 0, 2000, 0, 0, 2000, 0, 0, 2000, 2000, 0, 0] },
  ],
};

const defaultCurrencyMix: IncomeCurrencyMixReport = {
  period: { from: '2025-01-01', to: '2025-10-31' },
  rows: [
    { currency: 'EUR', amount: 80000, percent: 80, count: 14 },
    { currency: 'USD', amount: 20000, percent: 20, count: 6 },
  ],
  rate_matches: { exact: 20, nearest: 0, cross: 0, missing: 0, exact_percent: 100 },
};

const defaultTopIncomes: TopIncomeRow[] = [
  {
    source: 'incomes',
    category_id: 1,
    id: 101,
    date: '2025-10-31',
    description: 'October Payroll',
    category: 'Salary',
    color: '#2563eb',
    stock: null,
    passive: false,
    original_amount: 8000,
    original_currency: 'EUR',
    amount: 8000,
  },
  {
    source: 'incomes',
    category_id: 2,
    id: 102,
    date: '2025-09-05',
    description: 'Apartment Rent',
    category: 'Rental',
    color: null,
    stock: null,
    passive: true,
    original_amount: 2400,
    original_currency: 'USD',
    amount: 2000,
  },
];

const defaultTopDividends: TopIncomeRow[] = [
  {
    source: 'dividends',
    category_id: null,
    id: 201,
    date: '2025-09-20',
    description: 'Quarterly Dividend',
    category: 'Dividends',
    color: null,
    stock: 'VOO',
    passive: true,
    original_amount: 2200,
    original_currency: 'USD',
    amount: 2000,
  },
];

const defaultHistory: IncomeHistoryPoint[] = [
  {
    year: 2024,
    total: 88000,
    active: 76000,
    passive: 12000,
    expected_tax: 15000,
    net_income: 73000,
    count: 22,
    yoy_percent: null,
    partial: false,
    annualized: null,
  },
  {
    year: 2025,
    total: 100000,
    active: 80000,
    passive: 20000,
    expected_tax: 16800,
    net_income: 83200,
    count: 20,
    yoy_percent: 13.6,
    partial: true,
    annualized: 120000,
  },
];

const defaultCategoryHistory: IncomeCategoryHistory = {
  rows: [
    { source: 'incomes', category_id: 1, category: 'Salary', color: '#2563eb', total: 150000, growth_percent: 14.3 },
    { source: 'dividends', category_id: null, category: 'Dividends', color: null, total: 14000, growth_percent: 33.3 },
  ],
  points: [
    { year: 2024, totals: [70000, 6000] },
    { year: 2025, totals: [80000, 8000] },
  ],
  passive: {
    total: 32000,
    growth_percent: 66.7,
    points: [
      { year: 2024, amount: 12000 },
      { year: 2025, amount: 20000 },
    ],
  },
};

const scope: ReportScope = { year: 2025, currency: 'EUR', currencySymbol: '€' };

function backend(overrides: Partial<Reports> = {}, extra: ApiStubs = {}) {
  const summary = vi.fn<Reports['summary']>(
    overrides.summary ?? (() => Promise.resolve(summaryOf([salary, rental, dividends]))),
  );
  const monthlySummary = vi.fn<Reports['monthlySummary']>(
    overrides.monthlySummary ?? (() => Promise.resolve(monthlyOf([salary, rental, dividends]))),
  );
  const monthlyTimeline = vi.fn<Reports['monthlyTimeline']>(
    overrides.monthlyTimeline ?? (() => Promise.resolve({ ok: true, data: defaultTimeline })),
  );
  const currencyMix = vi.fn<Reports['currencyMix']>(
    overrides.currencyMix ?? (() => Promise.resolve({ ok: true, data: defaultCurrencyMix })),
  );
  const topIncomes = vi.fn<Reports['topIncomes']>(
    overrides.topIncomes ??
      ((opts) => {
        if (opts.source === 'dividends') return Promise.resolve({ ok: true, data: defaultTopDividends });
        if (opts.passive) return Promise.resolve({ ok: true, data: [defaultTopDividends[0], defaultTopIncomes[1]] });
        return Promise.resolve({ ok: true, data: defaultTopIncomes });
      }),
  );
  const history = vi.fn<Reports['history']>(
    overrides.history ?? (() => Promise.resolve({ ok: true, data: defaultHistory })),
  );
  const categoryHistory = vi.fn<Reports['categoryHistory']>(
    overrides.categoryHistory ?? (() => Promise.resolve({ ok: true, data: defaultCategoryHistory })),
  );

  const api = installFakeApi({
    years: { list: () => Promise.resolve(years) },
    incomeReports: {
      summary,
      monthlySummary,
      monthlyTimeline,
      currencyMix,
      topIncomes,
      history,
      categoryHistory,
    },
    ...extra,
  });

  return { api, summary, monthlySummary, monthlyTimeline, currencyMix, topIncomes, history, categoryHistory };
}

describe('IncomesReportPage', () => {
  it('requests every call for the year period and currency, and renders partial-year KPIs: Incomes without YTD, a favorable-up green arrow, Monthly Average with the projected full year, and Income Structure', async () => {
    const { summary, monthlySummary, monthlyTimeline, currencyMix, history, categoryHistory } = backend();
    const screen = await render(<IncomesReportPage scope={scope} />);

    await expect.element(screen.getByRole('heading', { name: 'Incomes Report' })).toBeVisible();
    await expect.element(screen.getByText('2025-01-01 – 2025-10-31')).toBeVisible();
    await expect.element(screen.getByText('Jan–Oct · 10 whole months')).toBeVisible();

    await expect.element(screen.getByText('Incomes', { exact: true })).toBeVisible();
    expect(screen.container.textContent).not.toContain('YTD');
    await expect.element(screen.getByText('100,000.00 €').first()).toBeVisible();
    await expect.element(screen.getByText('20 records')).toBeVisible();
    const upIcon = screen.container.querySelector('svg.lucide-arrow-up')!;
    expect(getComputedStyle(upIcon).color).toBe(tokenColor('success'));

    await expect.element(screen.getByText('Monthly Average')).toBeVisible();
    await expect.element(screen.getByText('÷ 10 mo.')).toBeVisible();
    await expect.element(screen.getByText('Projected full year: 120k €')).toBeVisible();

    await expect.element(screen.getByText('Income Structure')).toBeVisible();
    await expect.element(screen.getByText(/Active 80\.0%/)).toBeVisible();
    await expect.element(screen.getByText(/Passive 20\.0%/)).toBeVisible();
    await expect.element(screen.getByText(/Net Income 83\.2%/)).toBeVisible();
    await expect.element(screen.getByText(/Expected Tax 16\.8%/)).toBeVisible();
    await expect.element(screen.getByRole('progressbar', { name: 'Active and Passive Share' })).toBeVisible();
    await expect.element(screen.getByRole('progressbar', { name: 'Net Income and Expected Tax Share' })).toBeVisible();

    const expectedPeriod = { from: '2025-01-01', to: '2025-10-31', currency: 'EUR' };
    expect(summary).toHaveBeenCalledWith(expectedPeriod);
    expect(monthlySummary).toHaveBeenCalledWith(expectedPeriod);
    expect(monthlyTimeline).toHaveBeenCalledWith(expectedPeriod);
    expect(currencyMix).toHaveBeenCalledWith(expectedPeriod);
    expect(history).toHaveBeenCalledWith({
      from: 2024,
      to: 2025,
      currency: 'EUR',
      current_period: { from: '2025-01-01', to: '2025-10-31' },
    });
    expect(categoryHistory).toHaveBeenCalledWith({
      from: 2024,
      to: 2025,
      currency: 'EUR',
      current_period: { from: '2025-01-01', to: '2025-10-31' },
      selected_year: 2025,
    });
  });

  it('shows full-year Total Incomes and avg per record when the year is complete', async () => {
    backend({
      summary: () =>
        Promise.resolve(
          summaryOf([salary, rental, dividends], {
            is_partial: false,
            annualized_total: null,
            whole_months: { from: '2024-01-01', to: '2024-12-31', months: 12 },
          }),
        ),
    });
    const screen = await render(<IncomesReportPage scope={{ year: 2024, currency: 'EUR', currencySymbol: '€' }} />);

    await expect.element(screen.getByText('Incomes', { exact: true })).toBeVisible();
    await expect.element(screen.getByText('Avg per record: 5,000.00 €')).toBeVisible();
  });

  it('warns of incomes without a rate in ReportPeriodBar and opens Currencies on click', async () => {
    const onOpenCurrencies = vi.fn();
    backend({
      summary: () =>
        Promise.resolve(
          summaryOf([salary], {
            unconverted: { count: 2, currencies: ['GBP', 'PLN'] },
          }),
        ),
    });
    const screen = await render(<IncomesReportPage scope={scope} onOpenCurrencies={onOpenCurrencies} />);

    await expect
      .element(screen.getByText(/2 incomes in GBP, PLN lack exchange rates and are excluded from totals\./))
      .toBeVisible();
    await screen.getByRole('button', { name: 'Sync rates on Currencies page' }).click();
    expect(onOpenCurrencies).toHaveBeenCalledOnce();
  });

  it('shows ReportPeriodBar and one empty state per tab for a year without data', async () => {
    backend({
      summary: () => Promise.resolve(summaryOf([])),
      monthlySummary: () => Promise.resolve(monthlyOf([])),
      monthlyTimeline: () =>
        Promise.resolve({
          ok: true,
          data: {
            ...defaultTimeline,
            average: 0,
            peak_month: null,
            points: defaultTimeline.points.map((p) => ({
              ...p,
              total: 0,
              active: 0,
              passive: 0,
              expected_tax: 0,
              net_income: 0,
              count: 0,
            })),
            by_row: [],
          },
        }),
      currencyMix: () => Promise.resolve({ ok: true, data: { ...defaultCurrencyMix, rows: [] } }),
      topIncomes: () => Promise.resolve({ ok: true, data: [] }),
      history: () =>
        Promise.resolve({
          ok: true,
          data: defaultHistory.map((p) => ({
            ...p,
            total: 0,
            active: 0,
            passive: 0,
            expected_tax: 0,
            net_income: 0,
            count: 0,
          })),
        }),
      categoryHistory: () =>
        Promise.resolve({
          ok: true,
          data: { rows: [], points: [], passive: { total: 0, growth_percent: null, points: [] } },
        }),
    });
    const screen = await render(<IncomesReportPage scope={scope} />);

    await expect.element(screen.getByText('2025-01-01 – 2025-10-31')).toBeVisible();
    await expect.element(screen.getByText('No data available for 2025')).toBeVisible();

    await screen.getByRole('tab', { name: 'Insights' }).click();
    await expect.element(screen.getByText('No data available for 2025')).toBeVisible();

    await screen.getByRole('tab', { name: 'History' }).click();
    await expect.element(screen.getByText('No data available for 2025')).toBeVisible();
  });

  it('shows an error in a failed section while other sections keep their data', async () => {
    backend({
      currencyMix: () => Promise.resolve({ ok: false, issues: [{ field: '', message: 'boom' }] }),
    });
    const screen = await render(<IncomesReportPage scope={scope} />);

    await screen.getByRole('tab', { name: 'Insights' }).click();
    const mix = screen.getByRole('region', { name: 'Income by Original Currency' });
    await expect.element(mix.getByText('Could not load the report')).toBeVisible();

    const top = screen.getByRole('region', { name: 'Largest Incomes' });
    await expect.element(top.getByText('October Payroll')).toBeVisible();
  });

  it('Incomes by Category defaults to Donut with non-interactive Other and switches to Ranked Bars', async () => {
    backend({
      summary: () =>
        Promise.resolve(
          summaryOf([salary, rental, dividends], {
            slices: [
              {
                source: 'incomes',
                category_id: 1,
                category: 'Salary',
                color: '#2563eb',
                total: 80000,
                total_percent: 80,
              },
              { source: null, category_id: null, category: 'Other (2)', color: null, total: 20000, total_percent: 20 },
            ],
            other_categories: [
              { source: 'incomes', category_id: 2, category: 'Rental', color: null, total: 12000, total_percent: 12 },
              {
                source: 'dividends',
                category_id: null,
                category: 'Dividends',
                color: null,
                total: 8000,
                total_percent: 8,
              },
            ],
          }),
        ),
    });
    const screen = await render(<IncomesReportPage scope={scope} />);
    const categories = screen.getByRole('region', { name: 'Incomes by Category' });

    await expect.element(categories.getByRole('radio', { name: 'Donut' })).toHaveAttribute('aria-checked', 'true');
    await expect.element(categories.getByText('Other (2)')).toBeVisible();
    expect(categories.getByRole('button', { name: /Other/ }).elements()).toHaveLength(0);

    await categories.getByRole('radio', { name: 'Ranked Bars' }).click();
    await expect.element(categories.getByRole('button', { name: /Salary/ })).toBeVisible();
    await expect.element(categories.getByRole('button', { name: /Dividends/ })).toBeVisible();
  });

  describe('Income Breakdown with a negative row', () => {
    const reversal: IncomeSummaryRow = {
      source: 'incomes',
      category_id: 3,
      category: 'Refunded Bonus',
      color: '#dc2626',
      tax_rate: 18,
      total: -500,
      total_percent: null,
      active: -500,
      passive: 0,
      expected_tax: 0,
      net_income: -500,
      count: 1,
    };

    async function renderBreakdown() {
      const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
        Promise.resolve({ ok: true, data: { saved: true, path: '/income-breakdown-2025.csv' } }),
      );
      backend(
        {
          summary: () => Promise.resolve(summaryOf([salary, dividends, reversal])),
          monthlySummary: () => Promise.resolve(monthlyOf([salary, dividends, reversal])),
        },
        { files: { saveCsv } },
      );
      const screen = await render(<IncomesReportPage scope={scope} />);
      const breakdown = screen.getByRole('region', { name: 'Income Breakdown' });
      return { breakdown, saveCsv };
    }

    it('lists all columns with a Total row', async () => {
      const { breakdown } = await renderBreakdown();

      for (const col of ['Category', 'Yearly', 'Share', 'Active', 'Passive', 'Expected Tax', 'Net Income', 'Count']) {
        await expect.element(breakdown.getByRole('columnheader', { name: col })).toBeVisible();
      }
      await expect.element(breakdown.getByRole('cell', { name: 'Dividends' })).toBeVisible();
      await expect.element(breakdown.getByRole('cell', { name: 'Total' })).toBeVisible();
    });

    it('shows a negative row with a minus amount and an empty Share cell', async () => {
      const { breakdown } = await renderBreakdown();

      await expect.element(breakdown.getByRole('cell', { name: 'Refunded Bonus' })).toBeVisible();
      const negRow = breakdown.element().querySelector('tr[data-row-key="incomes:3"]')!;
      const negCells = [...negRow.querySelectorAll('td')].map((td) => td.textContent?.trim());
      expect(negCells[1]).toBe('-500.00 €');
      expect(negCells[2]).toBe('');
    });

    it('exports income-breakdown-2025.csv with an empty share for the negative row', async () => {
      const { breakdown, saveCsv } = await renderBreakdown();

      await breakdown.getByRole('button', { name: 'Export CSV' }).click();
      await expect.poll(() => saveCsv.mock.calls.length).toBe(1);
      expect(saveCsv.mock.lastCall?.[0]).toBe('income-breakdown-2025.csv');
      const csvRows = saveCsv.mock.lastCall?.[1] as string[][];
      const csvNegRow = csvRows.find((r) => r[0] === 'Refunded Bonus');
      expect(csvNegRow?.[1]).toBe('-500.00');
      expect(csvNegRow?.[2]).toBe('');
    });

    it('switches to Monthly Avg', async () => {
      const { breakdown } = await renderBreakdown();

      await breakdown.getByRole('radio', { name: 'Monthly Avg' }).click();
      await expect.element(breakdown.getByRole('columnheader', { name: 'Monthly Avg' })).toBeVisible();
      await expect.element(breakdown.getByText('8,000.00 €').first()).toBeVisible();
    });
  });

  describe('row drill-down of Income Breakdown', () => {
    async function renderDrilldown() {
      const onOpenData = vi.fn();
      const { topIncomes } = backend();
      const screen = await render(<IncomesReportPage scope={scope} onOpenData={onOpenData} />);
      const categories = screen.getByRole('region', { name: 'Incomes by Category' });
      const breakdown = screen.getByRole('region', { name: 'Income Breakdown' });
      await expect.element(breakdown.getByRole('table')).toBeVisible();
      return { categories, breakdown, topIncomes, onOpenData };
    }

    it('fetches the overall top 5 and the passive top 5 on mount', async () => {
      const { topIncomes } = await renderDrilldown();

      expect(topIncomes).toHaveBeenCalledTimes(2);
    });

    it('expands Salary from the donut into 12 months, an expected tax rate of 18.0%, and its top incomes', async () => {
      const scrollSpy = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
      const { categories, breakdown, topIncomes } = await renderDrilldown();

      await categories.getByRole('button', { name: /Salary/ }).click();
      await expect.element(breakdown.getByText('Monthly Income (2025)')).toBeVisible();
      await expect.element(breakdown.getByText(/Expected tax rate: 18\.0%/)).toBeVisible();
      await expect.element(breakdown.getByText('October Payroll')).toBeVisible();
      await expect.poll(() => scrollSpy.mock.calls.length).toBeGreaterThanOrEqual(1);
      scrollSpy.mockRestore();

      expect(topIncomes).toHaveBeenCalledTimes(3);
      expect(topIncomes).toHaveBeenLastCalledWith({
        from: '2025-01-01',
        to: '2025-10-31',
        currency: 'EUR',
        source: 'incomes',
        category_id: 1,
        limit: 5,
      });
    });

    it('opens Data Incomes of the category, largest first', async () => {
      const { breakdown, onOpenData } = await renderDrilldown();

      await breakdown.getByRole('cell', { name: 'Salary' }).click();
      await breakdown.getByRole('button', { name: 'View in Data → Incomes' }).click();
      expect(onOpenData).toHaveBeenCalledWith(
        { page: 'data/incomes', filters: { category_id: ['1'], sort: { column: 'amount', order: 'desc' } } },
        { scrollTop: 0 },
      );
    });

    it('reopens a closed row from the cache, without another call', async () => {
      const { breakdown, topIncomes } = await renderDrilldown();

      await breakdown.getByRole('cell', { name: 'Salary' }).click();
      await expect.element(breakdown.getByText('October Payroll')).toBeVisible();
      expect(topIncomes).toHaveBeenCalledTimes(3);
      await breakdown.getByRole('button', { name: 'Close' }).click();
      await breakdown.getByRole('cell', { name: 'Salary' }).click();
      await expect.element(breakdown.getByText('October Payroll')).toBeVisible();
      expect(topIncomes).toHaveBeenCalledTimes(3);
    });

    it('says Taxes withheld for a row without a tax rate', async () => {
      const { breakdown } = await renderDrilldown();

      await breakdown.getByRole('cell', { name: 'Rental' }).click();
      await expect.element(breakdown.getByText(/Taxes withheld/)).toBeVisible();
    });

    it('lists the largest dividends with their tickers for the Dividends row, and opens Data Dividends', async () => {
      const { breakdown, onOpenData } = await renderDrilldown();

      await breakdown.getByRole('cell', { name: 'Dividends' }).click();
      await expect.element(breakdown.getByText('Quarterly Dividend')).toBeVisible();
      await expect.element(breakdown.getByText('VOO')).toBeVisible();
      await breakdown.getByRole('button', { name: 'View in Data → Dividends' }).click();
      expect(onOpenData).toHaveBeenCalledWith(
        { page: 'data/dividends', filters: { sort: { column: 'amount', order: 'desc' } } },
        { scrollTop: 0 },
      );
    });
  });

  describe('Insights tab', () => {
    async function renderInsights() {
      const onOpenData = vi.fn();
      backend();
      const screen = await render(<IncomesReportPage scope={scope} onOpenData={onOpenData} />);
      await screen.getByRole('tab', { name: 'Insights' }).click();
      const timeline = screen.getByRole('region', { name: 'Monthly Income Timeline' });
      return { screen, timeline, onOpenData };
    }

    it('toggles Monthly Income Timeline between Active / Passive, Net / Tax, and Total Only', async () => {
      const { timeline } = await renderInsights();

      await expect.element(timeline.getByText(/Jun \(15,000\.00 €\)/)).toBeVisible();
      await timeline.getByRole('radio', { name: 'Net / Tax' }).click();
      await expect.element(timeline.getByText('Net Income', { exact: true })).toBeVisible();
      await expect.element(timeline.getByText('Expected Tax', { exact: true })).toBeVisible();
      await timeline.getByRole('radio', { name: 'Total Only' }).click();
      await expect.element(timeline.getByText('Total', { exact: true })).toBeVisible();
    });

    it('opens Data Incomes of a month on a click on its bar in Monthly Income Timeline', async () => {
      const { timeline, onOpenData } = await renderInsights();

      await timeline.getByRole('radio', { name: 'Total Only' }).click();
      await expect.element(timeline.getByText('Total', { exact: true })).toBeVisible();
      await expect.poll(() => timeline.element().querySelectorAll('.recharts-bar-rectangle').length).toBeGreaterThan(0);
      const bar = timeline.element().querySelector('.recharts-bar-rectangle') as SVGElement;
      bar.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await expect.poll(() => onOpenData.mock.calls.length).toBe(1);
      expect(onOpenData).toHaveBeenCalledWith({ page: 'data/incomes', filters: { month: '1' } }, expect.anything());
    });

    it('renders Passive Income Spotlight with links to passive incomes and to dividends', async () => {
      const { screen, onOpenData } = await renderInsights();

      const spotlight = screen.getByRole('region', { name: 'Passive Income Spotlight' });
      await expect.element(spotlight.getByText('20,000.00 €')).toBeVisible();
      await expect.element(spotlight.getByText('20.0% of all incomes')).toBeVisible();
      await expect.element(spotlight.getByText('Quarterly Dividend')).toBeVisible();
      await spotlight.getByRole('button', { name: 'View passive in Data → Incomes' }).click();
      expect(onOpenData).toHaveBeenCalledWith(
        { page: 'data/incomes', filters: { passive: 'yes', sort: { column: 'amount', order: 'desc' } } },
        expect.anything(),
      );
      await spotlight.getByRole('button', { name: 'View in Data → Dividends' }).click();
      expect(onOpenData).toHaveBeenCalledWith(
        { page: 'data/dividends', filters: { sort: { column: 'amount', order: 'desc' } } },
        expect.anything(),
      );
    });

    it('renders Income by Original Currency, whose currency opens Data Incomes in it', async () => {
      const { screen, onOpenData } = await renderInsights();

      const mix = screen.getByRole('region', { name: 'Income by Original Currency' });
      await expect.element(mix.getByText('EUR')).toBeVisible();
      await mix.getByRole('button', { name: /USD/ }).click();
      expect(onOpenData).toHaveBeenCalledWith(
        { page: 'data/incomes', filters: { original_currency: ['USD'] } },
        expect.anything(),
      );
    });

    it('renders Largest Incomes', async () => {
      const { screen } = await renderInsights();

      const top = screen.getByRole('region', { name: 'Largest Incomes' });
      await expect.element(top.getByText('October Payroll')).toBeVisible();
      await expect.element(top.getByText('Apartment Rent')).toBeVisible();
    });
  });

  it('History tab renders Income History toggles and Trends cards with deep-links', async () => {
    const onOpenData = vi.fn();
    backend();
    const screen = await render(<IncomesReportPage scope={scope} onOpenData={onOpenData} />);

    await screen.getByRole('tab', { name: 'History' }).click();

    const historySection = screen.getByRole('region', { name: 'Income History' });
    await expect.element(historySection.getByText('2024', { exact: true })).toBeVisible();
    await expect.element(historySection.getByText('2025', { exact: true })).toBeVisible();
    await historySection.getByRole('radio', { name: 'Net / Tax' }).click();
    await expect.element(historySection.getByText('Net Income', { exact: true })).toBeVisible();

    const trends = screen.getByRole('region', { name: 'Trends' });
    await expect.element(trends.getByText('All Passive Income')).toBeVisible();
    await expect.element(trends.getByText('Salary')).toBeVisible();
    await expect.element(trends.getByText('Dividends')).toBeVisible();

    await trends.getByRole('button', { name: /Salary/ }).click();
    expect(onOpenData).toHaveBeenCalledWith(
      { page: 'data/incomes', filters: { category_id: ['1'] } },
      { scrollTop: 0 },
    );

    await trends.getByRole('button', { name: /Dividends/ }).click();
    expect(onOpenData).toHaveBeenCalledWith({ page: 'data/dividends', filters: {} }, { scrollTop: 0 });

    await trends.getByRole('button', { name: /All Passive Income/ }).click();
    expect(onOpenData).toHaveBeenCalledWith({ page: 'data/incomes', filters: { passive: 'yes' } }, { scrollTop: 0 });
  });

  it('Trends cards label the header year and the year before matching growth_percent even if history fails', async () => {
    backend({
      history: () => Promise.resolve({ ok: false, issues: [{ field: '', message: 'history failed' }] }),
      categoryHistory: () =>
        Promise.resolve({
          ok: true,
          data: {
            rows: [
              {
                source: 'incomes',
                category_id: 1,
                category: 'Salary',
                color: '#2563eb',
                total: 850,
                growth_percent: -62.5,
              },
            ],
            points: [
              { year: 2022, totals: [100] },
              { year: 2023, totals: [200] },
              { year: 2024, totals: [400] },
              { year: 2025, totals: [150] },
            ],
            passive: { total: 0, growth_percent: null, points: [] },
          },
        }),
    });
    const screen = await render(<IncomesReportPage scope={scope} />);

    await screen.getByRole('tab', { name: 'History' }).click();
    const trends = screen.getByRole('region', { name: 'Trends' });
    await expect.element(trends.getByText('-62.5%')).toBeVisible();
    await expect.element(trends.getByText('2024: 400 €')).toBeVisible();
    await expect.element(trends.getByText('2025: 150 €')).toBeVisible();
  });

  it('Export PNG of Incomes by Category saves incomes-by-category-{year}-{currency}.png and shows alert on failure', async () => {
    const savePng = vi
      .fn<Api['files']['savePng']>()
      .mockResolvedValueOnce({ ok: true, data: { saved: true, path: '/ok.png' } })
      .mockResolvedValueOnce({ ok: false, issues: [{ field: '', message: 'Disk full' }] });
    backend({}, { files: { savePng } });
    const screen = await render(<IncomesReportPage scope={scope} />);
    const categories = screen.getByRole('region', { name: 'Incomes by Category' });

    const exportBtn = categories.getByRole('button', { name: 'Export PNG' });
    await expect.element(categories.getByText('Salary')).toBeVisible();
    await exportBtn.click();
    await expect.poll(() => savePng.mock.calls.length).toBe(1);
    expect(toPng).toHaveBeenCalled();
    expect(savePng.mock.lastCall?.[0]).toBe('incomes-by-category-2025-EUR.png');
    await expect.element(exportBtn).toBeEnabled();

    await exportBtn.click();
    await expect.element(screen.getByRole('dialog', { name: 'Could not export' })).toBeVisible();
    await expect.element(screen.getByText('Disk full')).toBeVisible();
  });
});
