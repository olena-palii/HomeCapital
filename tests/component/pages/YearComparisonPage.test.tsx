import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type { CapitalComparison, CashFlowComparison, ComparisonReport, ComparisonRow, YearPeriod } from '@services';
import { YearComparisonPage } from '../../../src/pages/YearComparisonPage';
import type { ComparisonScope } from '../../../src/pages/reports/useReport';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

vi.mock('html-to-image', () => ({ toPng: vi.fn(() => Promise.resolve('data:image/png;base64,iVBORw0KGgo=')) }));

const years: YearPeriod[] = [
  { year: 2024, from: '2024-01-01', to: '2024-12-31' },
  { year: 2025, from: '2025-01-01', to: '2025-11-22' },
];

const defaultScope: ComparisonScope = { a: 2024, b: 2025, currency: 'EUR', currencySymbol: '€' };

function cashFlowSample(overrides: Partial<CashFlowComparison> = {}): CashFlowComparison {
  return {
    first: { from: '2024-01-01', to: '2024-12-31', monthly: { from: '2024-01-01', to: '2024-12-31', months: 12 } },
    second: { from: '2025-01-01', to: '2025-11-22', monthly: { from: '2025-01-01', to: '2025-10-31', months: 10 } },
    rows: [
      {
        key: 'gross_income',
        first: 100000,
        second: 120000,
        change: { amount: 20000, percent: 20 },
        first_monthly: 8333.33,
        second_monthly: 12000,
        monthly_change: { amount: 3666.67, percent: 44 },
      },
      {
        key: 'taxes',
        first: 15000,
        second: 18000,
        change: { amount: 3000, percent: 20 },
        first_monthly: 1250,
        second_monthly: 1800,
        monthly_change: { amount: 550, percent: 44 },
      },
      {
        key: 'fees',
        first: 500,
        second: 400,
        change: { amount: -100, percent: -20 },
        first_monthly: 41.67,
        second_monthly: 40,
        monthly_change: { amount: -1.67, percent: -4 },
      },
      {
        key: 'expenses',
        first: 50000,
        second: 55000,
        change: { amount: 5000, percent: 10 },
        first_monthly: 4166.67,
        second_monthly: 5500,
        monthly_change: { amount: 1333.33, percent: 32 },
      },
      {
        key: 'net_invested',
        first: 20000,
        second: 25000,
        change: { amount: 5000, percent: 25 },
        first_monthly: 1666.67,
        second_monthly: 2500,
        monthly_change: { amount: 833.33, percent: 50 },
      },
      {
        key: 'net_savings',
        first: 34500,
        second: 46600,
        change: { amount: 12100, percent: 35.1 },
        first_monthly: 2875,
        second_monthly: 4660,
        monthly_change: { amount: 1785, percent: 62.1 },
      },
      {
        key: 'liquid_cash',
        first: 14500,
        second: 21600,
        change: { amount: 7100, percent: 49 },
        first_monthly: 1208.33,
        second_monthly: 2160,
        monthly_change: { amount: 951.67, percent: 78.8 },
      },
    ],
    shares: [
      { key: 'expenses', first_share: 50, second_share: 45.8, share_shift: -4.2 },
      { key: 'taxes', first_share: 15, second_share: 15, share_shift: 0 },
      { key: 'fees', first_share: 0.5, second_share: 0.3, share_shift: -0.2 },
      { key: 'net_invested', first_share: 20, second_share: 20.8, share_shift: 0.8 },
      { key: 'liquid_cash', first_share: 14.5, second_share: 18, share_shift: 3.5 },
    ],
    unconverted: { first: { count: 0, currencies: [] }, second: { count: 0, currencies: [] } },
    ...overrides,
  };
}

function capitalSample(overrides: Partial<CapitalComparison> = {}): CapitalComparison {
  return {
    first: { period: { from: '2024-01-01', to: '2024-12-31' }, as_of: '2024-12-31' },
    second: { period: { from: '2025-01-01', to: '2025-11-22' }, as_of: '2025-11-22' },
    net_worth: { first: 150000, second: 190000, change: { amount: 40000, percent: 26.7 } },
    liquid_cash: { first: 50000, second: 60000, change: { amount: 10000, percent: 20 } },
    investments: { first: 100000, second: 130000, change: { amount: 30000, percent: 30 } },
    taxes_due: { first: 1000, second: 1500, change: { amount: 500, percent: 50 } },
    runway: {
      net_worth: {
        first: { total_months: 30, years: 2, months: 6 },
        second: { total_months: 36, years: 3, months: 0 },
        change_months: 6,
      },
      liquid_cash: {
        first: { total_months: 10, years: 0, months: 10 },
        second: { total_months: 12, years: 1, months: 0 },
        change_months: 2,
      },
    },
    by_type: [
      {
        key: 'investments',
        name: 'Investment Portfolio',
        first: 100000,
        second: 130000,
        change: { amount: 30000, percent: 30 },
        first_share: 66.2,
        second_share: 67.9,
        share_shift: 1.7,
      },
      {
        key: 'banks',
        name: 'Banks',
        first: 48000,
        second: 58500,
        change: { amount: 10500, percent: 21.9 },
        first_share: 31.8,
        second_share: 30.5,
        share_shift: -1.3,
      },
      {
        key: 'cash',
        name: 'Physical Cash',
        first: 3000,
        second: 3000,
        change: { amount: 0, percent: 0 },
        first_share: 2.0,
        second_share: 1.6,
        share_shift: -0.4,
      },
    ],
    by_currency: [
      {
        key: 'EUR',
        name: 'EUR',
        first: 100000,
        second: 130000,
        change: { amount: 30000, percent: 30 },
        first_share: 66.7,
        second_share: 68.4,
        share_shift: 1.7,
      },
      {
        key: 'USD',
        name: 'USD',
        first: 50000,
        second: 60000,
        change: { amount: 10000, percent: 20 },
        first_share: 33.3,
        second_share: 31.6,
        share_shift: -1.7,
      },
    ],
    warnings: {
      first: { missing_prices: [], oversold: [], unconverted: { count: 0, currencies: [] } },
      second: { missing_prices: [], oversold: [], unconverted: { count: 0, currencies: [] } },
    },
    unconverted: { first: { count: 0, currencies: [] }, second: { count: 0, currencies: [] } },
    ...overrides,
  };
}

function expRow(id: number | null, category: string, first: number, second: number, color = '#2563eb'): ComparisonRow {
  const diff = second - first;
  const diff_percent = first > 0 ? (diff / first) * 100 : 0;
  const first_monthly = first / 12;
  const second_monthly = second / 10;
  const monthly_diff = second_monthly - first_monthly;
  const monthly_diff_percent = first_monthly > 0 ? (monthly_diff / first_monthly) * 100 : 0;
  return {
    category_id: id,
    category,
    color: id === null ? null : color,
    first,
    second,
    diff,
    diff_percent,
    first_monthly,
    second_monthly,
    monthly_diff,
    monthly_diff_percent,
    first_share: 10,
    second_share: 12,
    share_shift: 2,
  };
}

function expensesSample(overrides: Partial<ComparisonReport> = {}): ComparisonReport {
  const rows = Array.from({ length: 11 }, (_, i) => expRow(i + 1, `Category ${i + 1}`, 1000 * (i + 1), 1200 * (i + 1)));
  return {
    first: { from: '2024-01-01', to: '2024-12-31', monthly: { from: '2024-01-01', to: '2024-12-31', months: 12 } },
    second: { from: '2025-01-01', to: '2025-11-22', monthly: { from: '2025-01-01', to: '2025-10-31', months: 10 } },
    rows,
    totals: expRow(null, 'Total', 66000, 79200),
    indicators: {
      mandatory: { first: 30000, second: 36000, diff: 6000, diff_percent: 20 },
      regular: { first: 40000, second: 44000, diff: 4000, diff_percent: 10 },
      subscription: { first: 5000, second: 4500, diff: -500, diff_percent: -10 },
    },
    share_shift: [
      ...Array.from({ length: 9 }, (_, i) => ({
        category_id: i + 1,
        category: `Category ${i + 1}`,
        color: '#2563eb',
        categories: 1,
        first: 5000,
        second: 6000,
        first_share: 9,
        second_share: 10,
        share_shift: 1,
      })),
      {
        category_id: null,
        category: 'Other',
        color: null,
        categories: 2,
        first: 10000,
        second: 10000,
        first_share: 19,
        second_share: 10,
        share_shift: -9,
      },
    ],
    ...overrides,
  };
}

function setupApi(stubs: ApiStubs = {}) {
  const cashFlow =
    stubs.comparisonReports?.cashFlow ?? vi.fn(() => Promise.resolve({ ok: true as const, data: cashFlowSample() }));
  const capital =
    stubs.comparisonReports?.capital ?? vi.fn(() => Promise.resolve({ ok: true as const, data: capitalSample() }));
  const expenses =
    stubs.expenseReports?.comparison ?? vi.fn(() => Promise.resolve({ ok: true as const, data: expensesSample() }));
  const savePng =
    stubs.files?.savePng ??
    vi.fn(() => Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/out.png' } }));
  const saveCsv =
    stubs.files?.saveCsv ??
    vi.fn(() => Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/out.csv' } }));
  const api = installFakeApi({
    ...stubs,
    years: { list: () => Promise.resolve(years), ...stubs.years },
    comparisonReports: { cashFlow, capital },
    expenseReports: { comparison: expenses },
    files: { savePng, saveCsv },
  });

  return {
    cashFlow,
    capital,
    expenses,
    savePng,
    saveCsv,
    triggerRatesChanged: () => api.emitDataChanged(),
  };
}

describe('YearComparisonPage', () => {
  it('asks cashFlow with Year A as first, Year B as second, and header currency; warns on unconverted records and opens Currencies', async () => {
    const onOpenCurrencies = vi.fn();
    const { cashFlow } = setupApi({
      comparisonReports: {
        cashFlow: vi.fn(() =>
          Promise.resolve({
            ok: true as const,
            data: cashFlowSample({
              unconverted: { first: { count: 1, currencies: ['JPY'] }, second: { count: 2, currencies: ['GBP'] } },
            }),
          }),
        ),
      },
    });
    const screen = await render(<YearComparisonPage scope={defaultScope} onOpenCurrencies={onOpenCurrencies} />);

    await expect.element(screen.getByText('Report Period:')).toBeVisible();
    await expect.element(screen.getByText('2024-01-01 – 2024-12-31')).toBeVisible();
    await expect.element(screen.getByText('2025-01-01 – 2025-11-22')).toBeVisible();

    expect(cashFlow).toHaveBeenCalledWith({
      first: years[0],
      second: years[1],
      currency: 'EUR',
    });

    await expect
      .element(screen.getByText('2024: 1 record in JPY lacks exchange rates and is excluded from totals.'))
      .toBeVisible();
    await expect
      .element(screen.getByText('2025: 2 records in GBP lack exchange rates and are excluded from totals.'))
      .toBeVisible();

    await screen.getByRole('button', { name: 'Sync rates on Currencies page' }).first().click();
    expect(onOpenCurrencies).toHaveBeenCalledOnce();
  });

  it('keeps the sections out of sight until the first call has answered, and a tab opened later does not hide them again', async () => {
    let answerCashFlow!: () => void;
    const cashFlow = vi.fn(
      () =>
        new Promise<{ ok: true; data: CashFlowComparison }>((resolve) => {
          answerCashFlow = () => resolve({ ok: true as const, data: cashFlowSample() });
        }),
    );
    const capital = vi.fn(() => new Promise<{ ok: true; data: CapitalComparison }>(() => {}));
    setupApi({ comparisonReports: { cashFlow, capital } });
    const screen = await render(<YearComparisonPage scope={defaultScope} />);

    await expect.element(screen.getByRole('heading', { level: 1, name: 'Year Comparison' })).toBeVisible();
    // Out of sight, the tabs are not in the accessibility tree: found in the DOM.
    const tabs = screen.container.querySelector<HTMLElement>('[role="tablist"]')!;
    expect(getComputedStyle(tabs).visibility).toBe('hidden');

    await expect.poll(() => cashFlow).toHaveBeenCalled();
    answerCashFlow();
    const period = screen.getByText('2024-01-01 – 2024-12-31');
    await expect.element(period).toBeVisible();
    expect(getComputedStyle(tabs).visibility).toBe('visible');
    // The bar of the periods stands above the tabs.
    expect(period.element().compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await screen.getByRole('tab', { name: 'Capital' }).click();
    await expect.poll(() => capital).toHaveBeenCalled();
    expect(getComputedStyle(tabs).visibility).toBe('visible');
    await expect.element(period).toBeVisible();
  });

  it('shows the warnings of the tab in sight under the bar: they change with the tab', async () => {
    setupApi({
      comparisonReports: {
        cashFlow: vi.fn(() =>
          Promise.resolve({
            ok: true as const,
            data: cashFlowSample({
              unconverted: { first: { count: 1, currencies: ['JPY'] }, second: { count: 0, currencies: [] } },
            }),
          }),
        ),
      },
    });
    const screen = await render(<YearComparisonPage scope={defaultScope} />);

    const warning = screen.getByText('2024: 1 record in JPY lacks exchange rates and is excluded from totals.');
    await expect.element(warning).toBeVisible();

    await screen.getByRole('tab', { name: 'Expenses' }).click();
    await expect.element(screen.getByText('Biggest Movers')).toBeVisible();
    await expect.element(warning).not.toBeInTheDocument();
    await expect.element(screen.getByText('2024-01-01 – 2024-12-31')).toBeVisible();

    await screen.getByRole('tab', { name: 'Cash Flow' }).click();
    await expect.element(warning).toBeVisible();
  });

  it('loads each tab lazily on first open and reloads only the open tab on scope change', async () => {
    const { cashFlow, capital, expenses } = setupApi();
    const screen = await render(<YearComparisonPage scope={defaultScope} />);

    await expect.element(screen.getByText('Gross Income').first()).toBeVisible();
    expect(cashFlow).toHaveBeenCalledTimes(1);
    expect(capital).not.toHaveBeenCalled();
    expect(expenses).not.toHaveBeenCalled();

    await screen.getByRole('tab', { name: 'Capital' }).click();
    await expect.element(screen.getByText('Net Worth').first()).toBeVisible();
    expect(capital).toHaveBeenCalledTimes(1);
    expect(expenses).not.toHaveBeenCalled();

    await screen.rerender(<YearComparisonPage scope={{ ...defaultScope, currency: 'USD', currencySymbol: '$' }} />);
    await vi.waitFor(() => expect(capital).toHaveBeenCalledTimes(2));
    expect(cashFlow).toHaveBeenCalledTimes(1);

    await screen.getByRole('tab', { name: 'Cash Flow' }).click();
    await vi.waitFor(() => expect(cashFlow).toHaveBeenCalledTimes(2));
  });

  it('handles same year with zero differences, empty years with empty states, errors, and refresh pill', async () => {
    const { cashFlow, triggerRatesChanged } = setupApi({
      comparisonReports: {
        cashFlow: vi
          .fn()
          .mockResolvedValueOnce({
            ok: true as const,
            data: cashFlowSample({
              rows: [
                {
                  key: 'gross_income',
                  first: 0,
                  second: 0,
                  change: { amount: 0, percent: null },
                  first_monthly: 0,
                  second_monthly: 0,
                  monthly_change: { amount: 0, percent: null },
                },
              ],
              shares: [],
            }),
          })
          .mockResolvedValueOnce({ ok: false as const, issues: [{ message: 'boom' }] })
          .mockResolvedValueOnce({ ok: true as const, data: cashFlowSample() }),
      },
    });

    const screen = await render(<YearComparisonPage scope={{ ...defaultScope, b: 2024 }} />);
    await expect.element(screen.getByText('No cash flow data available for the selected years').first()).toBeVisible();

    await screen.rerender(<YearComparisonPage scope={defaultScope} />);
    await expect.element(screen.getByText('Could not load the report').first()).toBeVisible();

    triggerRatesChanged();
    const refresh = screen.getByRole('button', { name: 'Refresh' });
    await expect.element(refresh).toBeVisible();
    await refresh.click();
    await expect.element(screen.getByText('+20,000.00 €').first()).toBeVisible();
    expect(cashFlow).toHaveBeenCalledTimes(3);
  });

  it('renders Cash Flow indicators, chart modes, table, and exports', async () => {
    const { savePng, saveCsv } = setupApi({
      comparisonReports: {
        cashFlow: vi.fn(() =>
          Promise.resolve({
            ok: true as const,
            data: cashFlowSample({
              rows: [
                ...cashFlowSample().rows.filter((r) => r.key !== 'net_invested'),
                {
                  key: 'net_invested',
                  first: 0,
                  second: 25000,
                  change: { amount: 25000, percent: null },
                  first_monthly: 0,
                  second_monthly: 2500,
                  monthly_change: { amount: 2500, percent: null },
                },
              ],
            }),
          }),
        ),
      },
    });
    const screen = await render(<YearComparisonPage scope={defaultScope} />);

    await expect.element(screen.getByText('+20,000.00 €').first()).toBeVisible();
    await expect.element(screen.getByText('+25,000.00 €').first()).toBeVisible();
    await expect.element(screen.getByText('Net Savings').first()).toBeVisible();

    await expect.element(screen.getByRole('radio', { name: 'Amounts' })).toBeChecked();
    await expect.element(screen.getByRole('radio', { name: 'Monthly Avg' })).not.toBeInTheDocument();

    await screen.getByRole('radio', { name: 'Shares' }).click();
    await expect.element(screen.getByText('Shares of gross income')).toBeVisible();
    await expect.element(screen.getByText('Share Shift')).toBeVisible();
    await expect.element(screen.getByText('-4.2 pp')).toBeVisible();

    await screen.getByRole('button', { name: 'Export PNG' }).click();
    await vi.waitFor(() =>
      expect(savePng).toHaveBeenCalledWith('cash-flow-comparison-share-2024-vs-2025-EUR.png', expect.any(String)),
    );

    await screen.getByRole('button', { name: 'Export CSV' }).click();
    await vi.waitFor(() =>
      expect(saveCsv).toHaveBeenCalledWith('cash-flow-comparison-share-2024-vs-2025.csv', expect.any(Array)),
    );
  });

  it('renders Capital indicators, runway with the case of a year without one, chart toggles, table, and exports', async () => {
    const { savePng, saveCsv } = setupApi({
      comparisonReports: {
        capital: vi.fn(() =>
          Promise.resolve({
            ok: true as const,
            data: capitalSample({
              runway: {
                net_worth: { first: null, second: { total_months: 36, years: 3, months: 0 }, change_months: null },
                liquid_cash: { first: null, second: null, change_months: null },
              },
            }),
          }),
        ),
      },
    });
    const screen = await render(<YearComparisonPage scope={defaultScope} />);
    await screen.getByRole('tab', { name: 'Capital' }).click();

    await expect.element(screen.getByText('Net Worth').first()).toBeVisible();
    await expect.element(screen.getByText('No expenses in the last 12 months → 3 years')).toBeVisible();
    await expect.element(screen.getByText('Taxes Due')).toBeVisible();
    const taxesRow = screen.getByRole('row', { name: /Taxes Due/ });
    expect(taxesRow.element().textContent).toContain('-1,000.00 €');
    expect(taxesRow.element().textContent).toContain('-1,500.00 €');
    expect(taxesRow.element().textContent).not.toContain('+500.00 €');
    const taxesFirstCell = taxesRow.element().querySelectorAll('td')[1];
    expect(getComputedStyle(taxesFirstCell).color).toBe('rgb(220, 38, 38)');

    // Sorted by Component descending, Taxes Due stays in the footer above Net Worth.
    await screen.getByRole('button', { name: 'Component' }).click();
    await screen.getByRole('button', { name: 'Component' }).click();
    const table = screen.getByRole('table').element();
    expect([...table.querySelectorAll('tbody tr')].map((row) => row.querySelector('td')!.textContent)).toEqual([
      'Physical Cash',
      'Investment Portfolio',
      'Banks',
    ]);
    expect([...table.querySelectorAll('tfoot tr')].map((row) => row.querySelector('td')!.textContent)).toEqual([
      'Taxes Due',
      'Net Worth',
    ]);

    await screen.getByRole('radio', { name: 'By Currency' }).click();
    await expect.element(screen.getByText('USD').first()).toBeVisible();

    await screen.getByRole('radio', { name: 'Shares' }).click();
    await screen.getByRole('button', { name: 'Export PNG' }).click();
    await vi.waitFor(() =>
      expect(savePng).toHaveBeenCalledWith(
        'capital-comparison-currency-share-2024-vs-2025-EUR.png',
        expect.any(String),
      ),
    );

    await screen.getByRole('button', { name: 'Export CSV' }).click();
    await vi.waitFor(() =>
      expect(saveCsv).toHaveBeenCalledWith('capital-comparison-currency-2024-vs-2025.csv', expect.any(Array)),
    );
  });

  it('shows the portfolio warnings of both years on the Capital tab, each line naming its year, and no box without warnings', async () => {
    setupApi({
      comparisonReports: {
        capital: vi
          .fn()
          .mockResolvedValueOnce({
            ok: true as const,
            data: capitalSample({
              warnings: {
                first: {
                  oversold: [
                    { stock_id: 1, ticker: 'AAPL', date: '2024-05-01', quantity: 2 },
                    { stock_id: 2, ticker: 'MSFT', date: '2024-06-01', quantity: 1 },
                  ],
                  missing_prices: [{ stock_id: 3, ticker: 'VWCE', reason: 'missing_price' }],
                  unconverted: { count: 0, currencies: [] },
                },
                second: {
                  oversold: [],
                  missing_prices: [
                    { stock_id: 3, ticker: 'VWCE', reason: 'missing_price' },
                    { stock_id: 4, ticker: 'TSLA', reason: 'unverified' },
                  ],
                  unconverted: { count: 0, currencies: [] },
                },
              },
            }),
          })
          .mockResolvedValueOnce({ ok: true as const, data: capitalSample() }),
      },
    });
    const screen = await render(<YearComparisonPage scope={defaultScope} />);
    await screen.getByRole('tab', { name: 'Capital' }).click();

    await expect.element(screen.getByText('2024: Sold more than held: AAPL, MSFT')).toBeVisible();
    await expect.element(screen.getByText('2024: 1 stock without a price: VWCE')).toBeVisible();
    await expect.element(screen.getByText('2025: 2 stocks without a price: VWCE, TSLA')).toBeVisible();
    expect(screen.getByText('2025: Sold more than held').elements()).toHaveLength(0);
    expect(screen.getByRole('status').elements()).toHaveLength(1);

    await screen.rerender(<YearComparisonPage scope={{ ...defaultScope, currency: 'USD', currencySymbol: '$' }} />);
    await vi.waitFor(() => expect(screen.getByRole('status').elements()).toHaveLength(0));
    await expect.element(screen.getByText('Net Worth').first()).toBeVisible();
  });

  it('renders Expenses indicators, Biggest Movers, Expense Share Shift, table, and exports', async () => {
    const { savePng, saveCsv } = setupApi();
    const screen = await render(<YearComparisonPage scope={defaultScope} />);
    await screen.getByRole('tab', { name: 'Expenses' }).click();

    await expect.element(screen.getByText('Mandatory')).toBeVisible();
    await expect.element(screen.getByText('Regular')).toBeVisible();
    await expect.element(screen.getByText('Subscriptions')).toBeVisible();
    await expect.element(screen.getByText('Biggest Movers')).toBeVisible();
    // An arrow per category for the 10 largest changes of the 11, largest first; a rise of expenses is unfavorable.
    const movers = [...screen.container.querySelectorAll<HTMLElement>('[data-group]')];
    expect(movers).toHaveLength(10);
    expect(movers[0].textContent).toContain('Category 11');
    expect(
      movers.every((row) => row.querySelector<HTMLElement>('[data-part="mark"]')?.dataset.direction === 'up'),
    ).toBe(true);
    expect(getComputedStyle(screen.getByText('+2.2k €').element()).color).toBe('rgb(220, 38, 38)');

    await expect.element(screen.getByRole('radio', { name: 'Amounts' })).toBeChecked();
    await expect.element(screen.getByRole('radio', { name: 'Monthly Avg' })).not.toBeInTheDocument();
    await screen.getByRole('radio', { name: 'Shares' }).click();
    await expect.element(screen.getByText('Expense Share Shift')).toBeVisible();
    await expect.element(screen.getByText('Other')).toBeVisible();

    await screen.getByRole('button', { name: 'Export PNG' }).click();
    await vi.waitFor(() =>
      expect(savePng).toHaveBeenCalledWith('expenses-comparison-share-2024-vs-2025-EUR.png', expect.any(String)),
    );

    await screen.getByRole('button', { name: 'Export CSV' }).click();
    await vi.waitFor(() =>
      expect(saveCsv).toHaveBeenCalledWith('expenses-comparison-share-2024-vs-2025.csv', expect.any(Array)),
    );
  });

  it('draws Other of the expenses in the color of the donut Other slice, in the arrows and in the shares', async () => {
    const sample = expensesSample();
    setupApi({
      expenseReports: {
        comparison: vi.fn(() =>
          Promise.resolve({
            ok: true as const,
            data: { ...sample, rows: [...sample.rows, expRow(null, 'Other', 500, 9000)] },
          }),
        ),
      },
    });
    const other = 'rgb(139, 146, 156)';
    const screen = await render(<YearComparisonPage scope={defaultScope} />);
    await screen.getByRole('tab', { name: 'Expenses' }).click();
    await expect.element(screen.getByText('Biggest Movers')).toBeVisible();

    const arrow = [...screen.container.querySelectorAll<HTMLElement>('[data-group]')].find((row) =>
      row.textContent.includes('Other'),
    )!;
    expect(getComputedStyle(arrow.querySelector<HTMLElement>('[data-part="shaft"]')!).backgroundColor).toBe(other);
    expect(getComputedStyle(arrow.querySelector<HTMLElement>('[data-dot]')!).backgroundColor).toBe(other);

    await screen.getByRole('radio', { name: 'Shares' }).click();
    await expect.element(screen.getByText('Expense Share Shift')).toBeVisible();
    const legend = screen.getByText('Other', { exact: true }).first().element().parentElement!;
    expect(getComputedStyle(legend.querySelector<HTMLElement>('[data-dot]')!).backgroundColor).toBe(other);
    await vi.waitFor(() =>
      expect(screen.container.querySelector('.recharts-bar-rectangle [fill="#8b929c"]')).not.toBeNull(),
    );
  });

  it('names under the title of each chart section what it shows in the modes Amounts and Shares, with the two years of the header', async () => {
    setupApi();
    const screen = await render(<YearComparisonPage scope={defaultScope} />);

    await expect.element(screen.getByText('Change from 2024 to 2025', { exact: true })).toBeVisible();
    await screen.getByRole('radio', { name: 'Shares' }).click();
    await expect.element(screen.getByText('Shares of gross income', { exact: true })).toBeVisible();

    await screen.getByRole('tab', { name: 'Capital' }).click();
    await expect.element(screen.getByText('Change from 2024 to 2025, grouped by type')).toBeVisible();
    await screen.getByRole('radio', { name: 'By Currency' }).click();
    await expect.element(screen.getByText('Change from 2024 to 2025, grouped by currency')).toBeVisible();
    await screen.getByRole('radio', { name: 'Shares' }).click();
    await expect.element(screen.getByText('Shares of capital, grouped by currency')).toBeVisible();
    await screen.getByRole('radio', { name: 'By Type' }).click();
    await expect.element(screen.getByText('Shares of capital, grouped by type')).toBeVisible();

    await screen.getByRole('tab', { name: 'Expenses' }).click();
    await expect.element(screen.getByText('Top 10 categories by change')).toBeVisible();
    await screen.getByRole('radio', { name: 'Shares' }).click();
    await expect.element(screen.getByText('Shares of all expenses')).toBeVisible();

    await screen.rerender(<YearComparisonPage scope={{ ...defaultScope, a: 2023 }} />);
    await screen.getByRole('tab', { name: 'Cash Flow' }).click();
    await screen.getByRole('radio', { name: 'Amounts' }).click();
    await expect.element(screen.getByText('Change from 2023 to 2025', { exact: true })).toBeVisible();
  });
});
