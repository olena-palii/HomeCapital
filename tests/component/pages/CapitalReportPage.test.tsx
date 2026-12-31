import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { toPng } from 'html-to-image';
import type { Api } from '@ipc/contract';
import type {
  CapitalAccountsReport,
  CapitalHistoryPoint,
  CapitalSummaryReport,
  CapitalTimelineReport,
  CapitalTrends,
  RunwayScenariosReport,
  YearPeriod,
} from '@services';
import { CapitalReportPage } from '../../../src/pages/CapitalReportPage';
import type { ReportScope } from '../../../src/pages/reports/useReport';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

vi.mock('html-to-image', () => ({ toPng: vi.fn(() => Promise.resolve('data:image/png;base64,iVBORw0KGgo=')) }));

type Reports = Api['capitalReports'];

const years: YearPeriod[] = [
  { year: 2024, from: '2024-01-01', to: '2024-12-31' },
  { year: 2025, from: '2025-01-01', to: '2025-10-31' },
];

const scope2025: ReportScope = { year: 2025, currency: 'EUR', currencySymbol: '€' };
const scope2024: ReportScope = { year: 2024, currency: 'EUR', currencySymbol: '€' };

function makeSummary(overrides: Partial<CapitalSummaryReport> = {}): { ok: true; data: CapitalSummaryReport } {
  return {
    ok: true,
    data: {
      period: { from: '2025-01-01', to: '2025-10-31' },
      start: {
        as_of: '2024-12-31',
        investments: 100000,
        banks: 40000,
        cash: 2000,
        liquid_before_taxes: 42000,
        taxes_due: 0,
        liquid_cash: 42000,
        debts: 0,
        net_worth: 142000,
      },
      end: {
        as_of: '2025-10-31',
        investments: 125000,
        banks: 50000,
        cash: 3000,
        liquid_before_taxes: 53000,
        taxes_due: 1500,
        liquid_cash: 51500,
        debts: 0,
        net_worth: 176500,
      },
      net_worth_change: { amount: 34500, percent: 24.3 },
      liquid_cash_change: { amount: 9500, percent: 22.6 },
      investments_change: { amount: 25000, percent: 25.0 },
      accounts: 3,
      stocks: 4,
      taxes_due_by_year: [{ tax_year: 2025, due: 1500 }],
      monthly_expenses: 4000,
      runway: {
        net_worth: { total_months: 44, years: 3, months: 8 },
        liquid_cash: { total_months: 12, years: 1, months: 0 },
      },
      runway_change_months: { net_worth: 8, liquid_cash: 2 },
      composition: {
        by_type: [
          { key: 'investments', name: 'Investments', amount: 125000, percent: 70.2 },
          { key: 'banks', name: 'Banks', amount: 50000, percent: 28.1 },
          { key: 'cash', name: 'Cash', amount: 3000, percent: 1.7 },
        ],
        by_institution: [
          { key: '1', name: 'Interactive Brokers', amount: 135000, percent: 75.8 },
          { key: '2', name: 'Monobank', amount: 40000, percent: 22.5 },
          { key: '3', name: 'Cash', amount: 3000, percent: 1.7 },
        ],
        by_currency: [
          { key: 'EUR', name: 'EUR', amount: 118000, percent: 66.3 },
          { key: 'USD', name: 'USD', amount: 60000, percent: 33.7 },
        ],
      },
      attribution: {
        start: 142000,
        cash_flow: 19500,
        market_gain: 15000,
        final: 176500,
        net_invested: 10000,
      },
      unconverted: { count: 0, currencies: [] },
      oversold: [],
      missing_prices: [],
      ...overrides,
    },
  };
}

function makeAccounts(overrides: Partial<CapitalAccountsReport> = {}): { ok: true; data: CapitalAccountsReport } {
  return {
    ok: true,
    data: {
      as_of: '2025-10-31',
      rows: [
        {
          account_id: 1,
          account: 'Main',
          account_number: null,
          iban: null,
          institution_id: 2,
          institution: 'Monobank',
          kind: 'bank',
          currency: null,
          amount: 40000,
          percent: 75.5,
          currencies: [
            { currency: 'EUR', original_amount: 30000, amount: 30000, percent: 75, date: '2025-10-30' },
            { currency: 'USD', original_amount: 11000, amount: 10000, percent: 25, date: '2025-10-29' },
          ],
        },
        {
          account_id: 2,
          account: 'Broker Cash',
          account_number: '26201234',
          iban: null,
          institution_id: 1,
          institution: 'Interactive Brokers',
          kind: 'bank',
          currency: 'USD',
          amount: 10000,
          percent: 18.9,
          currencies: [{ currency: 'USD', original_amount: 11000, amount: 10000, percent: 100, date: '2025-10-31' }],
        },
        {
          account_id: 3,
          account: 'Wallet',
          account_number: null,
          iban: null,
          institution_id: 3,
          institution: 'Cash',
          kind: 'cash',
          currency: 'EUR',
          amount: 3000,
          percent: 5.7,
          currencies: [{ currency: 'EUR', original_amount: 3000, amount: 3000, percent: 100, date: '2025-10-31' }],
        },
      ],
      banks: 50000,
      cash: 3000,
      total: 53000,
      taxes_due: 1500,
      net_total: 51500,
      unconverted: { count: 0, currencies: [] },
      ...overrides,
    },
  };
}

function makeTimeline(overrides: Partial<CapitalTimelineReport> = {}): { ok: true; data: CapitalTimelineReport } {
  return {
    ok: true,
    data: {
      period: { from: '2025-01-01', to: '2025-10-31' },
      taxes_due: 1500,
      points: Array.from({ length: 12 }, (_, i) => {
        const month = i + 1;
        if (month > 10) {
          return { month, investments: 0, banks: 0, cash: 0, total: 0, change: null, partial: false, future: true };
        }
        return {
          month,
          investments: 100000 + month * 2500,
          banks: 40000 + month * 1000,
          cash: 3000,
          total: 143000 + month * 3500,
          change: month === 1 ? null : 3500,
          partial: month === 10,
          future: false,
        };
      }),
      ...overrides,
    },
  };
}

function makeRunway(overrides: Partial<RunwayScenariosReport> = {}): { ok: true; data: RunwayScenariosReport } {
  return {
    ok: true,
    data: {
      as_of: '2025-10-31',
      months: { from: '2024-10-01', to: '2025-09-30', months: 12 },
      net_passive_monthly: 2600,
      net_worth: 176500,
      liquid_cash: 51500,
      scenarios: [
        {
          key: 'minimum',
          monthly_spend: 2500,
          passive_coverage_percent: 104,
          covered: true,
          without_passive: {
            net_worth: { total_months: 70, years: 5, months: 10 },
            liquid_cash: { total_months: 20, years: 1, months: 8 },
          },
          with_passive: { net_worth: null, liquid_cash: null },
          gain_months: { net_worth: null, liquid_cash: null },
        },
        {
          key: 'baseline',
          monthly_spend: 4000,
          passive_coverage_percent: 65,
          covered: false,
          without_passive: {
            net_worth: { total_months: 44, years: 3, months: 8 },
            liquid_cash: { total_months: 12, years: 1, months: 0 },
          },
          with_passive: {
            net_worth: { total_months: 126, years: 10, months: 6 },
            liquid_cash: { total_months: 36, years: 3, months: 0 },
          },
          gain_months: { net_worth: 82, liquid_cash: 24 },
        },
        {
          key: 'stress',
          monthly_spend: 5200,
          passive_coverage_percent: 50,
          covered: false,
          without_passive: {
            net_worth: { total_months: 33, years: 2, months: 9 },
            liquid_cash: { total_months: 9, years: 0, months: 9 },
          },
          with_passive: {
            net_worth: { total_months: 67, years: 5, months: 7 },
            liquid_cash: { total_months: 19, years: 1, months: 7 },
          },
          gain_months: { net_worth: 34, liquid_cash: 10 },
        },
      ],
      ...overrides,
    },
  };
}

function makeHistory(): { ok: true; data: CapitalHistoryPoint[] } {
  return {
    ok: true,
    data: [
      {
        year: 2024,
        as_of: '2024-12-31',
        investments: 100000,
        banks: 40000,
        cash: 2000,
        liquid_before_taxes: 42000,
        taxes_due: 0,
        liquid_cash: 42000,
        debts: 0,
        net_worth: 142000,
        net_worth_yoy_percent: 18.3,
        monthly_expenses: 3600,
        runway: {
          net_worth: { total_months: 39, years: 3, months: 3 },
          liquid_cash: { total_months: 11, years: 0, months: 11 },
        },
        partial: false,
      },
      {
        year: 2025,
        as_of: '2025-10-31',
        investments: 125000,
        banks: 50000,
        cash: 3000,
        liquid_before_taxes: 53000,
        taxes_due: 1500,
        liquid_cash: 51500,
        debts: 0,
        net_worth: 176500,
        net_worth_yoy_percent: 24.3,
        monthly_expenses: 4000,
        runway: {
          net_worth: { total_months: 44, years: 3, months: 8 },
          liquid_cash: { total_months: 12, years: 1, months: 0 },
        },
        partial: true,
      },
    ],
  };
}

function makeTrends(): { ok: true; data: CapitalTrends } {
  return {
    ok: true,
    data: {
      rows: [
        {
          key: 'net_worth',
          growth_percent: 24.3,
          points: [
            { year: 2024, amount: 142000, partial: false },
            { year: 2025, amount: 176500, partial: true },
          ],
        },
        {
          key: 'investments',
          growth_percent: 25.0,
          points: [
            { year: 2024, amount: 100000, partial: false },
            { year: 2025, amount: 125000, partial: true },
          ],
        },
        {
          key: 'liquid_cash',
          growth_percent: 22.6,
          points: [
            { year: 2024, amount: 42000, partial: false },
            { year: 2025, amount: 51500, partial: true },
          ],
        },
        {
          key: 'cash',
          growth_percent: 50.0,
          points: [
            { year: 2024, amount: 2000, partial: false },
            { year: 2025, amount: 3000, partial: true },
          ],
        },
      ],
    },
  };
}

function setup(overrides: Partial<Reports> = {}, extra: Partial<ApiStubs> = {}) {
  const summary = vi.fn<Reports['summary']>(() => Promise.resolve(makeSummary()));
  const accounts = vi.fn<Reports['accounts']>(() => Promise.resolve(makeAccounts()));
  const monthlyTimeline = vi.fn<Reports['monthlyTimeline']>(() => Promise.resolve(makeTimeline()));
  const runwayScenarios = vi.fn<Reports['runwayScenarios']>(() => Promise.resolve(makeRunway()));
  const history = vi.fn<Reports['history']>(() => Promise.resolve(makeHistory()));
  const trends = vi.fn<Reports['trends']>(() => Promise.resolve(makeTrends()));
  const capitalReports = {
    summary,
    accounts,
    monthlyTimeline,
    runwayScenarios,
    history,
    trends,
    ...overrides,
  };
  const files = {
    saveCsv: vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: true, path: '/tmp/out.csv' } }),
    ),
    savePng: vi.fn<Api['files']['savePng']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: true, path: '/tmp/out.png' } }),
    ),
  };
  const fake = installFakeApi({
    years: { list: vi.fn(() => Promise.resolve(years)) },
    capitalReports,
    files,
    ...extra,
  });
  return { fake, files, capitalReports: { summary, accounts, monthlyTimeline, runwayScenarios, history, trends } };
}

describe('CapitalReportPage', () => {
  it('asks every call for the period of the header year and currency, and history/trends for the year list range', async () => {
    const { capitalReports } = setup();
    await render(<CapitalReportPage scope={scope2025} />);

    await expect.poll(() => capitalReports.summary.mock.calls.length).toBe(1);
    expect(capitalReports.summary).toHaveBeenCalledWith({ from: '2025-01-01', to: '2025-10-31', currency: 'EUR' });
    expect(capitalReports.accounts).toHaveBeenCalledWith({ from: '2025-01-01', to: '2025-10-31', currency: 'EUR' });
    expect(capitalReports.monthlyTimeline).toHaveBeenCalledWith({
      from: '2025-01-01',
      to: '2025-10-31',
      currency: 'EUR',
    });
    expect(capitalReports.runwayScenarios).toHaveBeenCalledWith({
      from: '2025-01-01',
      to: '2025-10-31',
      currency: 'EUR',
    });
    expect(capitalReports.history).toHaveBeenCalledWith({
      currency: 'EUR',
      from: 2024,
      to: 2025,
      current_period: { year: 2025, from: '2025-01-01', to: '2025-10-31' },
    });
    expect(capitalReports.trends).toHaveBeenCalledWith({
      currency: 'EUR',
      from: 2024,
      to: 2025,
      current_period: { year: 2025, from: '2025-01-01', to: '2025-10-31' },
      selected_year: 2025,
    });
  });

  it('shows unconverted FX warning, portfolio warnings, and taxes due deducted only when due', async () => {
    const onOpenCurrencies = vi.fn();
    setup({
      summary: () =>
        Promise.resolve(
          makeSummary({
            unconverted: { count: 2, currencies: ['UAH', 'PLN'] },
            oversold: [{ stock_id: 1, ticker: 'AAPL', date: '2025-05-01', quantity: 2 }],
            missing_prices: [
              { stock_id: 2, ticker: 'MSFT', reason: 'missing_price' },
              { stock_id: 3, ticker: 'GOOG', reason: 'missing_price' },
            ],
          }),
        ),
    });

    const screen = await render(<CapitalReportPage scope={scope2025} onOpenCurrencies={onOpenCurrencies} />);
    await expect.element(screen.getByText(/2 records in PLN, UAH lack exchange rates/)).toBeVisible();
    await expect.element(screen.getByText('Sold more than held: AAPL')).toBeVisible();
    await expect.element(screen.getByText('2 stocks without a price: MSFT, GOOG')).toBeVisible();
    await expect.element(screen.getByText('Taxes due deducted:')).toBeVisible();
    await expect.element(screen.getByText('-1,500.00 €').first()).toBeVisible();

    await screen.getByRole('button', { name: 'Sync rates on Currencies page' }).click();
    expect(onOpenCurrencies).toHaveBeenCalledTimes(1);
  });

  it('hides taxes due deducted when nothing is due', async () => {
    setup({
      summary: () =>
        Promise.resolve(
          makeSummary({
            end: {
              as_of: '2024-12-31',
              investments: 100000,
              banks: 40000,
              cash: 2000,
              liquid_before_taxes: 42000,
              taxes_due: 0,
              liquid_cash: 42000,
              debts: 0,
              net_worth: 142000,
            },
            taxes_due_by_year: [],
          }),
        ),
    });

    const screen = await render(<CapitalReportPage scope={scope2024} />);
    await expect.element(screen.getByText('Net Worth')).toBeVisible();
    await expect.element(screen.getByText('Taxes due deducted:')).not.toBeInTheDocument();
  });

  it('shows the bar and one empty state per tab for a year without data', async () => {
    setup({
      summary: () =>
        Promise.resolve(
          makeSummary({
            end: {
              as_of: '2024-12-31',
              investments: 0,
              banks: 0,
              cash: 0,
              liquid_before_taxes: 0,
              taxes_due: 0,
              liquid_cash: 0,
              debts: 0,
              net_worth: 0,
            },
            accounts: 0,
            stocks: 0,
            taxes_due_by_year: [],
          }),
        ),
      accounts: () =>
        Promise.resolve(makeAccounts({ rows: [], banks: 0, cash: 0, total: 0, taxes_due: 0, net_total: 0 })),
      monthlyTimeline: () =>
        Promise.resolve(
          makeTimeline({
            points: Array.from({ length: 12 }, (_, i) => ({
              month: i + 1,
              investments: 0,
              banks: 0,
              cash: 0,
              total: 0,
              change: null,
              partial: false,
              future: false,
            })),
          }),
        ),
      runwayScenarios: () =>
        Promise.resolve(
          makeRunway({
            net_worth: 0,
            liquid_cash: 0,
            net_passive_monthly: 0,
            scenarios: [
              {
                key: 'minimum',
                monthly_spend: 0,
                passive_coverage_percent: null,
                covered: false,
                without_passive: { net_worth: null, liquid_cash: null },
                with_passive: { net_worth: null, liquid_cash: null },
                gain_months: { net_worth: null, liquid_cash: null },
              },
            ],
          }),
        ),
      history: () => Promise.resolve({ ok: true as const, data: [] }),
      trends: () => Promise.resolve({ ok: true as const, data: { rows: [] } }),
    });

    const screen = await render(<CapitalReportPage scope={scope2024} />);
    await expect.element(screen.getByText('Report Period:')).toBeVisible();
    await expect.element(screen.getByText('No data available for 2024')).toBeVisible();

    await screen.getByRole('tab', { name: 'Insights' }).click();
    await expect.element(screen.getByText('No data available for 2024')).toBeVisible();

    await screen.getByRole('tab', { name: 'History' }).click();
    await expect.element(screen.getByText('No data available for 2024')).toBeVisible();
  });

  it('shows error in a failed section while other sections keep their data, and uses accounts.taxes_due when summary fails', async () => {
    setup({
      summary: () => Promise.resolve({ ok: false as const, issues: [{ field: 'db', message: 'fail' }] }),
    });

    const screen = await render(<CapitalReportPage scope={scope2025} />);
    await expect.element(screen.getByText('Multi-currency')).toBeVisible();
    await expect.element(screen.getByText('Taxes Due')).toBeVisible();
    await expect.element(screen.getByText('Net Total')).toBeVisible();
    await expect.element(screen.getByText('51,500.00 €')).toBeVisible();
    await expect.element(screen.getByText('Could not load the report')).toBeVisible();
  });

  it('Capital Composition by type names the part Debts, what the Borrowed debts owe, under the chart, and opens the Debts report', async () => {
    setup({
      summary: () =>
        Promise.resolve(
          makeSummary({
            composition: {
              by_type: [
                { key: 'investments', name: 'Investments', amount: 125000, percent: 70.2 },
                { key: 'banks', name: 'Banks', amount: 50000, percent: 28.1 },
                { key: 'cash', name: 'Cash', amount: 3000, percent: 1.7 },
                { key: 'debts', name: 'Debts', amount: -1290, percent: null },
              ],
              by_institution: [],
              by_currency: [],
            },
          }),
        ),
    });

    const onOpenDebts = vi.fn();
    const screen = await render(<CapitalReportPage scope={scope2025} onOpenDebts={onOpenDebts} />);

    await expect.element(screen.getByText('Debts -1,290.00 € owed, taken off the net worth')).toBeVisible();
    await expect.element(screen.getByText(/Debts .* is not shown/)).not.toBeInTheDocument();
    await screen.getByRole('button', { name: 'View in Debts Report →' }).click();
    expect(onOpenDebts).toHaveBeenCalledTimes(1);
  });

  describe('Overview with a negative cash slice', () => {
    const negativeCashComposition = {
      by_type: [
        { key: 'investments', name: 'Investments', amount: 125000, percent: 70.2 },
        { key: 'banks', name: 'Banks', amount: 50000, percent: 28.1 },
        { key: 'cash', name: 'Cash', amount: -500, percent: null },
      ],
      by_institution: [
        { key: '1', name: 'Interactive Brokers', amount: 135000, percent: 75.8 },
        { key: '2', name: 'Monobank', amount: 40000, percent: 22.5 },
      ],
      by_currency: [
        { key: 'EUR', name: 'EUR', amount: 118000, percent: 66.3 },
        { key: 'USD', name: 'USD', amount: 60000, percent: 33.7 },
      ],
    };

    async function renderOverview() {
      const onOpenData = vi.fn();
      const { files } = setup({
        summary: () => Promise.resolve(makeSummary({ composition: negativeCashComposition })),
      });
      const screen = await render(<CapitalReportPage scope={scope2025} onOpenData={onOpenData} />);
      return { screen, files, onOpenData };
    }

    it('renders the KPI strip with the runway and its change', async () => {
      const { screen } = await renderOverview();

      await expect.element(screen.getByText('Net Worth')).toBeVisible();
      await expect.element(screen.getByText('176,500.00 €')).toBeVisible();
      await expect.element(screen.getByText('+34.5k €')).toBeVisible();
      await expect.element(screen.getByText('vs 2024').first()).toBeVisible();
      await expect.element(screen.getByText(/run-rate/)).not.toBeInTheDocument();
      await expect.element(screen.getByText('Liquid Cash', { exact: true })).toBeVisible();
      await expect.element(screen.getByText('51,500.00 €').first()).toBeVisible();
      await expect.element(screen.getByText('Investment Portfolio')).toBeVisible();
      await expect.element(screen.getByText('4 stocks')).toBeVisible();
      await expect.element(screen.getByText('Capital Runway')).toBeVisible();
      await expect.element(screen.getByText('3.7 years')).toBeVisible();
      await expect.element(screen.getByText(/^Liquid Cash:/)).not.toBeInTheDocument();
      await expect.element(screen.getByText('+8 months')).toBeVisible();
    });

    it('notes the negative slice under Capital Composition', async () => {
      const { screen } = await renderOverview();

      await expect.element(screen.getByText('Cash -500.00 € is not shown')).toBeVisible();
    });

    it('switches the composition group and view, and exports the PNG of it', async () => {
      const { screen, files } = await renderOverview();

      await expect.element(screen.getByText('Grouped by type')).toBeVisible();
      await screen.getByRole('radio', { name: 'By Institution' }).click();
      await expect.element(screen.getByText('Grouped by institution')).toBeVisible();
      await expect.element(screen.getByText('Interactive Brokers').first()).toBeVisible();
      await screen.getByRole('radio', { name: 'By Currency' }).click();
      await screen.getByRole('radio', { name: 'Ranked Bars' }).click();
      await screen.getByRole('button', { name: 'Export PNG' }).first().click();
      await expect.poll(() => (toPng as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(0);
      await expect.poll(() => files.savePng.mock.calls.length).toBe(1);
      expect(files.savePng.mock.calls[0][0]).toBe('capital-composition-by_currency-2025-EUR.png');
    });

    it('lists the accounts with a Taxes Due line in danger color and a Net Total', async () => {
      const { screen } = await renderOverview();

      await expect.element(screen.getByText('Multi-currency')).toBeVisible();
      await expect.element(screen.getByText('Taxes Due')).toBeVisible();
      const taxesRow = screen.getByText('Taxes Due').element().closest('tr')!;
      expect(taxesRow.className).not.toContain('bg-surface-muted');
      expect(taxesRow.querySelector('.text-danger')).not.toBeNull();
      await expect.element(screen.getByText('Net Total')).toBeVisible();
    });

    it('exports the accounts as CSV', async () => {
      const { screen, files } = await renderOverview();

      await screen.getByRole('button', { name: 'Export CSV' }).click();
      await expect.poll(() => files.saveCsv.mock.calls.length).toBe(1);
      expect(files.saveCsv.mock.calls[0][0]).toBe('capital-accounts-2025.csv');
    });

    it.each(['Banks', 'Cash'])('filtered to %s, shows a Total without Taxes Due', async (filter) => {
      const { screen } = await renderOverview();
      await expect.element(screen.getByText('Taxes Due')).toBeVisible();

      await screen.getByRole('radio', { name: filter }).click();
      await expect.element(screen.getByText('Total', { exact: true })).toBeVisible();
      await expect.element(screen.getByText('Taxes Due')).not.toBeInTheDocument();
    });

    it('expands an account into its balances, opens Data Balance Check for it, and closes', async () => {
      const { screen, onOpenData } = await renderOverview();

      await screen.getByRole('radio', { name: 'Banks' }).click();
      await screen.getByRole('radio', { name: 'All' }).click();
      await screen.getByText('Monobank').first().click();
      await expect.element(screen.getByText('Original Balance')).toBeVisible();
      await expect.element(screen.getByText('Converted', { exact: true })).toBeVisible();
      await expect.element(screen.getByText('30,000.00 EUR')).toBeVisible();
      await screen.getByRole('button', { name: 'View in Data → Balance Check' }).click();
      expect(onOpenData).toHaveBeenCalledTimes(1);
      expect(onOpenData.mock.calls[0][0]).toEqual({ page: 'data/balances', filters: { account_id: ['1'] } });
      expect(typeof (onOpenData.mock.calls[0][1] as { scrollTop: number }).scrollTop).toBe('number');
      await screen.getByRole('button', { name: 'Close' }).click();
      await expect.element(screen.getByText('Original Balance')).not.toBeInTheDocument();
    });

    it('closes the opened account on another account filter, and does not reopen it on the way back', async () => {
      const { screen } = await renderOverview();

      await screen.getByText('Monobank').first().click();
      await expect.element(screen.getByText('Original Balance')).toBeVisible();
      await screen.getByRole('radio', { name: 'Banks' }).click();
      await expect.element(screen.getByText('Original Balance')).not.toBeInTheDocument();
      await screen.getByRole('radio', { name: 'All' }).click();
      await expect.element(screen.getByText('Original Balance')).not.toBeInTheDocument();
    });
  });

  it('shows No expenses in the last 12 months when monthly_expenses is 0', async () => {
    setup({
      summary: () =>
        Promise.resolve(
          makeSummary({
            monthly_expenses: 0,
            runway: { net_worth: null, liquid_cash: null },
            runway_change_months: { net_worth: null, liquid_cash: null },
          }),
        ),
    });

    const screen = await render(<CapitalReportPage scope={scope2025} />);
    await expect.element(screen.getByText('No expenses in the last 12 months')).toBeVisible();
  });

  describe('Insights tab with a market loss', () => {
    async function renderInsights() {
      const { files } = setup({
        summary: () =>
          Promise.resolve(
            makeSummary({
              attribution: {
                start: 142000,
                cash_flow: 19500,
                market_gain: -5000,
                final: 156500,
                net_invested: 10000,
              },
            }),
          ),
      });
      const screen = await render(<CapitalReportPage scope={scope2025} />);
      await screen.getByRole('tab', { name: 'Insights' }).click();
      return { screen, files };
    }

    it('renders Monthly Capital Timeline and Capital Runway Scenarios with the net passive income', async () => {
      const { screen } = await renderInsights();

      await expect.element(screen.getByText('Monthly Capital Timeline')).toBeVisible();
      await expect.element(screen.getByText('Capital Runway Scenarios')).toBeVisible();
      await expect.element(screen.getByText('Net passive income: 2,600.00 € / mo')).toBeVisible();
    });

    it('shows the runway scenarios as cards', async () => {
      const { screen } = await renderInsights();

      await expect.element(screen.getByText('Minimum')).toBeVisible();
      await expect.element(screen.getByText('Mandatory only')).toBeVisible();
      await expect.element(screen.getByText('Current Baseline')).toBeVisible();
      await expect.element(screen.getByText('Stress Test')).toBeVisible();
      await expect.element(screen.getByText('+30% Spend')).toBeVisible();
      await expect.element(screen.getByText('No end')).toBeVisible();
    });

    it('exports the scenario cards as CSV', async () => {
      const { screen, files } = await renderInsights();

      await screen.getByRole('button', { name: 'Export CSV' }).click();
      await expect.poll(() => files.saveCsv.mock.calls.length).toBe(1);
      expect(files.saveCsv.mock.calls[0][0]).toBe('capital-runway-scenarios-2025.csv');
    });

    async function showLiquidCashTable(screen: Awaited<ReturnType<typeof renderInsights>>['screen']) {
      await screen.getByRole('radio', { name: 'Liquid Cash Only' }).click();
      await screen.getByRole('radio', { name: 'Table' }).click();
    }

    it('shows the Liquid Cash Only scenarios as a table with Passive Coverage', async () => {
      const { screen } = await renderInsights();

      await showLiquidCashTable(screen);
      await expect.element(screen.getByText('Passive Coverage')).toBeVisible();
      await expect.element(screen.getByText('+2 years')).toBeVisible();
      await expect.element(screen.getByText('+10 months')).toBeVisible();
    });

    it('as Visual Bars, offers Export PNG in place of Export CSV', async () => {
      const { screen, files } = await renderInsights();

      await showLiquidCashTable(screen);
      await screen.getByRole('radio', { name: 'Visual Bars' }).click();
      await expect.element(screen.getByText('Without passive income')).toBeVisible();
      await expect.element(screen.getByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument();
      await screen.getByRole('button', { name: 'Export PNG' }).nth(1).click();
      await expect.poll(() => files.savePng.mock.calls.length).toBe(1);
      expect(files.savePng.mock.calls[0][0]).toBe('capital-runway-scenarios-liquid-cash-2025-EUR.png');
    });

    it('renders Capital Change Attribution with Market Loss', async () => {
      const { screen } = await renderInsights();

      await expect.element(screen.getByText('Capital Change Attribution')).toBeVisible();
      await expect.element(screen.getByText('Market Loss')).toBeVisible();
    });
  });

  it('renders History tab: Capital History and Trends with all four cards', async () => {
    setup();
    const screen = await render(<CapitalReportPage scope={scope2025} />);
    await screen.getByRole('tab', { name: 'History' }).click();

    await expect.element(screen.getByText('Capital History')).toBeVisible();
    await expect.element(screen.getByText('Trends')).toBeVisible();
    await expect.element(screen.getByText('Net Worth')).toBeVisible();
    await expect.element(screen.getByText('Investment Portfolio')).toBeVisible();
    await expect.element(screen.getByText('Liquid Cash')).toBeVisible();
    await expect.element(screen.getByText('Physical Cash')).toBeVisible();
    await expect.poll(() => document.querySelectorAll('.recharts-area-dots circle[r="4"]').length).toBe(4);
  });
});
