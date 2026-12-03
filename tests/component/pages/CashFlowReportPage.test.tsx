import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { toPng } from 'html-to-image';
import type { Api } from '@ipc/contract';
import type {
  CashFlowAmounts,
  CashFlowHistoryPoint,
  CashFlowSummaryReport,
  CashFlowTimelineReport,
  CashFlowTrends,
  YearPeriod,
} from '@services';
import { CashFlowReportPage } from '../../../src/pages/CashFlowReportPage';
import type { ReportScope } from '../../../src/pages/reports/useReport';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

vi.mock('html-to-image', () => ({ toPng: vi.fn(() => Promise.resolve('data:image/png;base64,iVBORw0KGgo=')) }));

type Reports = Api['cashFlowReports'];

const years: YearPeriod[] = [
  { year: 2023, from: '2023-01-01', to: '2023-12-31' },
  { year: 2024, from: '2024-01-01', to: '2024-12-31' },
  { year: 2025, from: '2025-01-01', to: '2025-11-15' },
];

function amountsOf(overrides: Partial<CashFlowAmounts> = {}): CashFlowAmounts {
  const gross_income = overrides.gross_income ?? 100000;
  const incomes = overrides.incomes ?? 92000;
  const dividends = overrides.dividends ?? 8000;
  const taxes = overrides.taxes ?? 18000;
  const commissions = overrides.commissions ?? 1500;
  const hidden_fees = overrides.hidden_fees ?? 500;
  const fees = overrides.fees ?? commissions + hidden_fees;
  const net_income = overrides.net_income ?? gross_income - taxes - fees;
  const expenses = overrides.expenses ?? 50000;
  const net_savings = overrides.net_savings ?? net_income - expenses;
  const net_invested = overrides.net_invested ?? 20000;
  const liquid_cash = overrides.liquid_cash ?? net_savings - net_invested;
  const savings_rate =
    overrides.savings_rate !== undefined
      ? overrides.savings_rate
      : net_income > 0
        ? (net_savings / net_income) * 100
        : null;
  return {
    gross_income,
    incomes,
    dividends,
    taxes,
    fees,
    commissions,
    hidden_fees,
    net_income,
    expenses,
    net_savings,
    net_invested,
    liquid_cash,
    savings_rate,
  };
}

function makeSummary(overrides: Partial<CashFlowSummaryReport> = {}): CashFlowSummaryReport {
  const base = amountsOf(overrides);
  const monthlyBase = amountsOf({
    gross_income: base.gross_income / 10,
    incomes: base.incomes / 10,
    dividends: base.dividends / 10,
    taxes: base.taxes / 10,
    commissions: base.commissions / 10,
    hidden_fees: base.hidden_fees / 10,
    fees: base.fees / 10,
    net_income: base.net_income / 10,
    expenses: base.expenses / 10,
    net_savings: base.net_savings / 10,
    net_invested: base.net_invested / 10,
    liquid_cash: base.liquid_cash / 10,
  });
  return {
    period: { from: '2025-01-01', to: '2025-11-15' },
    whole_months: { from: '2025-01-01', to: '2025-10-31', months: 10 },
    is_partial: true,
    ...base,
    invested_rate: base.net_income > 0 ? (base.net_invested / base.net_income) * 100 : null,
    net_income_percent: base.gross_income > 0 ? (base.net_income / base.gross_income) * 100 : null,
    net_savings_percent: base.gross_income > 0 ? (base.net_savings / base.gross_income) * 100 : null,
    liquid_cash_percent: base.net_savings > 0 ? (base.liquid_cash / base.net_savings) * 100 : null,
    net_savings_yoy: { annualized_total: 36000, previous_year_total: 30000, yoy_percent: 20 },
    net_invested_yoy: { annualized_total: 24000, previous_year_total: 20000, yoy_percent: 20 },
    monthly_average: monthlyBase,
    breakdown: [
      {
        key: 'expenses',
        amount: base.expenses,
        percent: base.gross_income > 0 ? (base.expenses / base.gross_income) * 100 : null,
      },
      {
        key: 'net_invested',
        amount: base.net_invested,
        percent: base.net_invested > 0 && base.gross_income > 0 ? (base.net_invested / base.gross_income) * 100 : null,
      },
      {
        key: 'taxes',
        amount: base.taxes,
        percent: base.gross_income > 0 ? (base.taxes / base.gross_income) * 100 : null,
      },
      {
        key: 'liquid_cash',
        amount: base.liquid_cash,
        percent: base.liquid_cash > 0 && base.gross_income > 0 ? (base.liquid_cash / base.gross_income) * 100 : null,
      },
      { key: 'fees', amount: base.fees, percent: base.gross_income > 0 ? (base.fees / base.gross_income) * 100 : null },
    ],
    unconverted: { count: 0, currencies: [] },
    ...overrides,
  };
}

function makeTimeline(overrides: Partial<CashFlowTimelineReport> = {}): CashFlowTimelineReport {
  const points = Array.from({ length: 12 }, (_, idx) => {
    const month = idx + 1;
    const future = month === 12;
    const partial = month === 11;
    if (future) {
      return {
        ...amountsOf({
          gross_income: 0,
          incomes: 0,
          dividends: 0,
          taxes: 0,
          commissions: 0,
          hidden_fees: 0,
          fees: 0,
          expenses: 0,
          net_invested: 0,
        }),
        month,
        partial: false,
        future: true,
      };
    }
    const factor = partial ? 0.5 : 1;
    return {
      ...amountsOf({
        gross_income: 10000 * factor,
        incomes: 9200 * factor,
        dividends: 800 * factor,
        taxes: 1800 * factor,
        commissions: 150 * factor,
        hidden_fees: 50 * factor,
        expenses: 5000 * factor,
        net_invested: 2000 * factor,
      }),
      month,
      partial,
      future: false,
    };
  });

  return {
    period: { from: '2025-01-01', to: '2025-11-15' },
    whole_months: { from: '2025-01-01', to: '2025-10-31', months: 10 },
    is_partial: true,
    gross_income_average: 10000,
    net_savings_average: 3000,
    points,
    totals: amountsOf({
      gross_income: 105000,
      incomes: 96600,
      dividends: 8400,
      taxes: 18900,
      commissions: 1575,
      hidden_fees: 525,
      expenses: 52500,
      net_invested: 21000,
    }),
    ...overrides,
  };
}

const defaultHistory: CashFlowHistoryPoint[] = [
  {
    year: 2023,
    ...amountsOf({
      gross_income: 80000,
      taxes: 14000,
      commissions: 800,
      hidden_fees: 200,
      expenses: 45000,
      net_invested: 12000,
    }),
    net_savings_yoy_percent: null,
    partial: false,
    gross_income_annualized: null,
  },
  {
    year: 2024,
    ...amountsOf({
      gross_income: 95000,
      taxes: 16000,
      commissions: 1000,
      hidden_fees: 300,
      expenses: 48000,
      net_invested: 18000,
    }),
    net_savings_yoy_percent: 53.5,
    partial: false,
    gross_income_annualized: null,
  },
  {
    year: 2025,
    ...amountsOf({
      gross_income: 100000,
      taxes: 18000,
      commissions: 1500,
      hidden_fees: 500,
      expenses: 50000,
      net_invested: 20000,
    }),
    net_savings_yoy_percent: -2.3,
    partial: true,
    gross_income_annualized: 120000,
  },
];

const defaultTrends: CashFlowTrends = {
  rows: [
    {
      key: 'gross_income',
      growth_percent: 18.8,
      points: [
        { year: 2023, amount: 80000, partial: false },
        { year: 2024, amount: 95000, partial: false },
        { year: 2025, amount: 100000, partial: true },
      ],
    },
    {
      key: 'taxes',
      growth_percent: 14.3,
      points: [
        { year: 2023, amount: 14000, partial: false },
        { year: 2024, amount: 16000, partial: false },
        { year: 2025, amount: 18000, partial: true },
      ],
    },
    {
      key: 'fees',
      growth_percent: 30.0,
      points: [
        { year: 2023, amount: 1000, partial: false },
        { year: 2024, amount: 1300, partial: false },
        { year: 2025, amount: 2000, partial: true },
      ],
    },
    {
      key: 'net_savings',
      growth_percent: 53.5,
      points: [
        { year: 2023, amount: 20000, partial: false },
        { year: 2024, amount: 30700, partial: false },
        { year: 2025, amount: 30000, partial: true },
      ],
    },
    {
      key: 'expenses',
      growth_percent: 6.7,
      points: [
        { year: 2023, amount: 45000, partial: false },
        { year: 2024, amount: 48000, partial: false },
        { year: 2025, amount: 50000, partial: true },
      ],
    },
    {
      key: 'net_invested',
      growth_percent: 50.0,
      points: [
        { year: 2023, amount: 12000, partial: false },
        { year: 2024, amount: 18000, partial: false },
        { year: 2025, amount: 20000, partial: true },
      ],
    },
    {
      key: 'liquid_cash',
      growth_percent: 58.8,
      points: [
        { year: 2023, amount: 8000, partial: false },
        { year: 2024, amount: 12700, partial: false },
        { year: 2025, amount: 10000, partial: true },
      ],
    },
  ],
};

function installCashFlowApi(reportOverrides: Partial<Reports> = {}, extra: ApiStubs = {}) {
  const summary = vi.fn<Reports['summary']>(() => Promise.resolve({ ok: true, data: makeSummary() }));
  const monthlyTimeline = vi.fn<Reports['monthlyTimeline']>(() => Promise.resolve({ ok: true, data: makeTimeline() }));
  const history = vi.fn<Reports['history']>(() => Promise.resolve({ ok: true, data: defaultHistory }));
  const trends = vi.fn<Reports['trends']>(() => Promise.resolve({ ok: true, data: defaultTrends }));
  const savePng = vi.fn(() =>
    Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/out.png' } }),
  );
  const saveCsv = vi.fn(() =>
    Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/out.csv' } }),
  );

  const fake = installFakeApi({
    years: { list: () => Promise.resolve(years) },
    cashFlowReports: {
      summary,
      monthlyTimeline,
      history,
      trends,
      ...reportOverrides,
    },
    files: { savePng, saveCsv },
    ...extra,
  });

  return { fake, summary, monthlyTimeline, history, trends, savePng, saveCsv };
}

const defaultScope: ReportScope = { year: 2025, currency: 'EUR', currencySymbol: '€' };

describe('CashFlowReportPage', () => {
  it('requests every call for the selected year and currency, and history/trends for the year list', async () => {
    const { summary, monthlyTimeline, history, trends } = installCashFlowApi();
    await render(<CashFlowReportPage scope={defaultScope} />);

    await expect.poll(() => summary.mock.calls.length).toBe(1);
    expect(summary).toHaveBeenCalledWith({ from: '2025-01-01', to: '2025-11-15', currency: 'EUR' });
    expect(monthlyTimeline).toHaveBeenCalledWith({ from: '2025-01-01', to: '2025-11-15', currency: 'EUR' });
    expect(history).toHaveBeenCalledWith({
      from: 2023,
      to: 2025,
      currency: 'EUR',
      current_period: { from: '2025-01-01', to: '2025-11-15' },
    });
    expect(trends).toHaveBeenCalledWith({
      from: 2023,
      to: 2025,
      currency: 'EUR',
      current_period: { from: '2025-01-01', to: '2025-11-15' },
    });
  });

  it('shows unconverted warning in Report Period bar and opens Currencies on click', async () => {
    installCashFlowApi({
      summary: () =>
        Promise.resolve({ ok: true, data: makeSummary({ unconverted: { count: 3, currencies: ['GBP', 'PLN'] } }) }),
    });
    const onOpenCurrencies = vi.fn();
    const screen = await render(<CashFlowReportPage scope={defaultScope} onOpenCurrencies={onOpenCurrencies} />);

    await expect.element(screen.getByText(/3 records in GBP, PLN lack exchange rates/)).toBeVisible();
    await screen.getByRole('button', { name: 'Sync rates on Currencies page' }).click();
    expect(onOpenCurrencies).toHaveBeenCalledTimes(1);
  });

  it('shows Report Period bar and one empty state per tab for a year without data', async () => {
    const zero = amountsOf({
      gross_income: 0,
      incomes: 0,
      dividends: 0,
      taxes: 0,
      commissions: 0,
      hidden_fees: 0,
      fees: 0,
      expenses: 0,
      net_invested: 0,
    });
    installCashFlowApi({
      summary: () => Promise.resolve({ ok: true, data: makeSummary({ ...zero, is_partial: false, breakdown: [] }) }),
      monthlyTimeline: () =>
        Promise.resolve({
          ok: true,
          data: makeTimeline({
            gross_income_average: 0,
            net_savings_average: 0,
            points: Array.from({ length: 12 }, (_, i) => ({ ...zero, month: i + 1, partial: false, future: false })),
            totals: zero,
          }),
        }),
      history: () => Promise.resolve({ ok: true, data: [] }),
      trends: () => Promise.resolve({ ok: true, data: { rows: [] } }),
    });

    const screen = await render(<CashFlowReportPage scope={defaultScope} />);
    await expect.element(screen.getByText('2025-01-01 – 2025-11-15')).toBeVisible();
    await expect.element(screen.getByText('No data available for 2025')).toBeVisible();

    await screen.getByRole('tab', { name: 'Monthly Breakdown' }).click();
    await expect.element(screen.getByText('No data available for 2025')).toBeVisible();

    await screen.getByRole('tab', { name: 'History' }).click();
    await expect.element(screen.getByText('No data available for 2025')).toBeVisible();
  });

  it('shows an error only in the section whose call fails while other sections keep their data', async () => {
    installCashFlowApi({
      trends: () => Promise.resolve({ ok: false, issues: [{ field: 'currency', message: 'Failed' }] }),
    });
    const screen = await render(<CashFlowReportPage scope={defaultScope} />);

    await screen.getByRole('tab', { name: 'History' }).click();
    await expect.element(screen.getByText('Could not load the report')).toBeVisible();
    // Cash Flow History still renders its bars.
    await expect.element(screen.getByText('2024', { exact: true })).toBeVisible();
  });

  it('reloads every call on year or currency change, and shows Refresh pill after rate changes', async () => {
    const { fake, summary, monthlyTimeline, history, trends } = installCashFlowApi();
    const screen = await render(<CashFlowReportPage scope={defaultScope} />);

    await expect.poll(() => summary.mock.calls.length).toBe(1);

    await screen.rerender(<CashFlowReportPage scope={{ year: 2024, currency: 'USD', currencySymbol: '$' }} />);
    await expect.poll(() => summary.mock.calls.length).toBe(2);
    expect(summary).toHaveBeenLastCalledWith({ from: '2024-01-01', to: '2024-12-31', currency: 'USD' });
    expect(monthlyTimeline).toHaveBeenLastCalledWith({ from: '2024-01-01', to: '2024-12-31', currency: 'USD' });
    expect(history.mock.calls.length).toBe(2);
    expect(trends.mock.calls.length).toBe(2);

    fake.emitDataChanged();
    const refreshBtn = screen.getByRole('button', { name: 'Refresh' });
    await expect.element(refreshBtn).toBeVisible();
    await refreshBtn.click();

    await expect.poll(() => summary.mock.calls.length).toBe(3);
  });

  it('Overview renders KPI strip with Net Savings, Net Invested, and Cash Flow Structure', async () => {
    installCashFlowApi();
    const screen = await render(
      <div>
        <CashFlowReportPage scope={defaultScope} />
        <span className="text-success">success</span>
      </div>,
    );

    await expect.element(screen.getByText('Net Savings', { exact: true }).first()).toBeVisible();
    await expect.element(screen.getByText('30,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('37.5% of Net Income')).toBeVisible();

    await expect.element(screen.getByText('Net Invested')).toBeVisible();
    await expect.element(screen.getByText('20,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('25.0% of Net Income')).toBeVisible();

    // Positive YoY change is favorable (success color).
    const yoySpan = screen.getByText('20.0%').first().element().parentElement!;
    const successColor = getComputedStyle(screen.getByText('success', { exact: true }).element()).color;
    expect(getComputedStyle(yoySpan).color).toBe(successColor);

    await expect.element(screen.getByText('Cash Flow Structure')).toBeVisible();
    await expect.element(screen.getByRole('progressbar', { name: 'Net Income vs Taxes & Fees' })).toBeVisible();
    await expect.element(screen.getByRole('progressbar', { name: 'Invested vs Liquid Cash' })).toBeVisible();
  });

  it('Gross Income Breakdown renders donut with subtitle, switches to Ranked Bars, and names negative parts below', async () => {
    installCashFlowApi({
      summary: () =>
        Promise.resolve({
          ok: true,
          data: makeSummary({ net_invested: 35000, liquid_cash: -5000 }),
        }),
    });
    const screen = await render(<CashFlowReportPage scope={defaultScope} />);

    await expect
      .element(screen.getByText(/Net Income 80k € \(80\.0% of gross\) · Net Savings 30k € \(30\.0% of gross\)/))
      .toBeVisible();
    // Negative part Liquid Cash (-5,000) is not drawn and is named below.
    await expect.element(screen.getByText('Liquid Cash -5,000.00 € is not shown')).toBeVisible();

    // Switch to Ranked Bars
    await screen.getByRole('radio', { name: 'Ranked Bars' }).click();
    await expect.element(screen.getByText('50,000.00 €')).toBeVisible();
    await expect.element(screen.getByText('Liquid Cash -5,000.00 € is not shown')).toBeVisible();
  });

  it('Cash Flow Waterfall switches between Yearly Total and Monthly Avg, and PNG exports use expected filenames', async () => {
    const { savePng } = installCashFlowApi();
    const screen = await render(<CashFlowReportPage scope={defaultScope} />);

    // Yearly Total waterfall shows 100k € for Gross Income
    const waterfallSection = screen.getByRole('region', { name: 'Cash Flow Waterfall' });
    await expect.element(waterfallSection.getByText('100k €')).toBeVisible();

    // Export breakdown PNG
    const exportButtons = screen.getByRole('button', { name: 'Export PNG' });
    await exportButtons.nth(0).click();
    await expect.poll(() => savePng.mock.calls.length).toBe(1);
    expect(savePng).toHaveBeenLastCalledWith('cash-flow-breakdown-2025-EUR.png', expect.any(String));

    // Export waterfall PNG (yearly)
    await exportButtons.nth(1).click();
    await expect.poll(() => savePng.mock.calls.length).toBe(2);
    expect(savePng).toHaveBeenLastCalledWith('cash-flow-waterfall-yearly-2025-EUR.png', expect.any(String));

    // Switch waterfall to Monthly Avg -> Gross Income becomes 10k €
    await screen.getByRole('radio', { name: 'Monthly Avg' }).click();
    await expect.element(waterfallSection.getByText('10k €')).toBeVisible();

    // Export waterfall PNG (monthly)
    await exportButtons.nth(1).click();
    await expect.poll(() => savePng.mock.calls.length).toBe(3);
    expect(savePng).toHaveBeenLastCalledWith('cash-flow-waterfall-monthly-2025-EUR.png', expect.any(String));
    expect(toPng).toHaveBeenCalled();
  });

  it('Monthly Breakdown renders timeline modes with negative values on chart, monthly table with Partial & Total, and exports CSV with Commissions and Hidden Fees', async () => {
    const timeline = makeTimeline();
    // Make Apr (month 4) have negative liquid cash and May (month 5) have 0 net income (null savings_rate)
    timeline.points[3] = {
      ...amountsOf({
        gross_income: 10000,
        taxes: 1800,
        commissions: 150,
        hidden_fees: 50,
        expenses: 5000,
        net_invested: 4500,
      }),
      month: 4,
      partial: false,
      future: false,
    };
    timeline.points[4] = {
      ...amountsOf({
        gross_income: 0,
        incomes: 0,
        dividends: 0,
        taxes: 0,
        commissions: 0,
        hidden_fees: 0,
        fees: 0,
        expenses: 500,
        net_invested: 0,
      }),
      month: 5,
      partial: false,
      future: false,
    };

    const { saveCsv } = installCashFlowApi({
      monthlyTimeline: () => Promise.resolve({ ok: true, data: timeline }),
    });
    const screen = await render(<CashFlowReportPage scope={defaultScope} />);

    await screen.getByRole('tab', { name: 'Monthly Breakdown' }).click();

    // Gross Income Split shows Expenses, Taxes & Fees, and Net Savings, average reference line, and draws negative net savings without an omission line
    await expect.element(screen.getByText('Avg: 10k €')).toBeVisible();
    expect(screen.container.textContent).not.toContain('is not shown');
    const timelineSection = screen.getByRole('region', { name: 'Monthly Cash Flow Timeline' }).element();
    expect(timelineSection.textContent).toContain('Expenses');
    expect(timelineSection.textContent).toContain('Taxes & Fees');
    expect(timelineSection.textContent).toContain('Net Savings');
    expect(timelineSection.textContent).not.toContain('Invested');
    expect(timelineSection.textContent).not.toContain('Liquid Cash');
    expect(timelineSection.querySelectorAll('.recharts-reference-line').length).toBeGreaterThanOrEqual(2);

    // Switch to Savings Deployment mode
    await screen.getByRole('radio', { name: 'Savings Deployment' }).click();
    await expect.element(screen.getByText('Avg: 3k €')).toBeVisible();
    expect(timelineSection.textContent).toContain('Invested');
    expect(timelineSection.textContent).toContain('Liquid Cash');
    expect(timelineSection.textContent).not.toContain('Expenses');
    expect(timelineSection.textContent).not.toContain('Taxes & Fees');

    // Table shows Jan..Nov (not future Dec), Partial on Nov, Total row, negative amount with minus, and empty savings rate for May
    await expect.element(screen.getByRole('cell', { name: 'Jan 2025' })).toBeVisible();
    await expect.element(screen.getByRole('cell', { name: 'Nov 2025 (Partial)' })).toBeVisible();
    expect(screen.container.textContent).not.toContain('Dec 2025');
    await expect.element(screen.getByRole('cell', { name: 'Total' })).toBeVisible();
    await expect.element(screen.getByRole('cell', { name: '-1,500.00 €' })).toBeVisible();

    const mayRow = screen.container.querySelector('tr[data-row-key="5"]')!;
    const mayCells = [...mayRow.querySelectorAll('td')].map((td) => td.textContent?.trim());
    // Columns: Month(0), Gross(1), Taxes(2), Fees(3), NetInc(4), Expenses(5), NetSav(6), SavRate(7), Invested(8), LiquidCash(9)
    expect(mayCells[7]).toBe('');

    // Export CSV includes Commissions and Hidden Fees columns
    await screen.getByRole('button', { name: 'Export CSV' }).click();
    await expect.poll(() => saveCsv.mock.calls.length).toBe(1);
    const [filename, rows] = saveCsv.mock.calls[0] as unknown as [string, string[][]];
    expect(filename).toBe('cash-flow-monthly-2025.csv');
    expect(rows[0]).toContain('Commissions (EUR)');
    expect(rows[0]).toContain('Hidden Fees (EUR)');
    expect(rows[1]).toContain('150.00');
    expect(rows[1]).toContain('50.00');
  });

  it('History tab renders Cash Flow History stacked bars (including negative values) and Trends sparklines with per-item favorable directions', async () => {
    const historyWithNegative: CashFlowHistoryPoint[] = [
      {
        ...defaultHistory[0],
        ...amountsOf({
          gross_income: 80000,
          taxes: 14000,
          commissions: 800,
          hidden_fees: 200,
          expenses: 45000,
          net_invested: 22000,
        }),
      },
      ...defaultHistory.slice(1),
    ];
    installCashFlowApi({
      history: () => Promise.resolve({ ok: true, data: historyWithNegative }),
    });
    const screen = await render(
      <div style={{ width: 1000 }}>
        <CashFlowReportPage scope={defaultScope} />
        <span className="text-danger">danger</span>
        <span className="text-success">success</span>
      </div>,
    );

    await screen.getByRole('tab', { name: 'History' }).click();

    // Cash Flow History shows savings rate above whole years, Est. run-rate above partial year, and draws negative values without an omission line
    await expect.element(screen.getByText('Est. 120k €')).toBeVisible();
    await expect.element(screen.getByText('38.2% saved')).toBeVisible();
    expect(screen.container.textContent).not.toContain('is not shown');
    const historySection = screen.getByRole('region', { name: 'Cash Flow History' }).element();
    expect(historySection.querySelectorAll('.recharts-reference-line').length).toBeGreaterThanOrEqual(1);

    // Trends shows all 7 cards, none of them buttons (not links)
    for (const label of ['Gross Income', 'Taxes', 'Fees', 'Net Savings', 'Expenses', 'Invested', 'Liquid Cash']) {
      await expect.element(screen.getByText(label, { exact: true }).first()).toBeVisible();
    }

    const color = (text: string) => getComputedStyle(screen.getByText(text, { exact: true }).element()).color;
    // Gross Income (+18.8%) -> favorable up -> success
    expect(color('+18.8%')).toBe(color('success'));
    // Taxes (+14.3%) -> favorable down -> danger
    expect(color('+14.3%')).toBe(color('danger'));
    // Fees (+30.0%) -> favorable down -> danger
    expect(color('+30.0%')).toBe(color('danger'));
    // Expenses (+6.7%) -> favorable down -> danger
    expect(color('+6.7%')).toBe(color('danger'));
    // Net Savings (+53.5%) -> favorable up -> success
    expect(color('+53.5%')).toBe(color('success'));
    // Invested (+50.0%) -> favorable up -> success
    expect(color('+50.0%')).toBe(color('success'));
    // Liquid Cash (+58.8%) -> favorable up -> success
    expect(color('+58.8%')).toBe(color('success'));

    // Hovering a Cash Flow History bar shows Net Savings and Savings Rate in tooltip
    const bars = [...screen.container.querySelectorAll<SVGPathElement>('.recharts-bar-rectangle path')];
    expect(bars.length).toBeGreaterThan(0);
    const surface = screen.container.querySelector<SVGSVGElement>('svg.recharts-surface')!;
    const sBounds = surface.getBoundingClientRect();
    const bBounds = bars[0].getBoundingClientRect();
    await page.elementLocator(surface).hover({
      position: {
        x: bBounds.left + bBounds.width / 2 - sBounds.left,
        y: bBounds.top + bBounds.height / 2 - sBounds.top,
      },
    });
    await expect.element(page.getByText(/Savings Rate:/)).toBeVisible();
  });
});
