import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { toPng } from 'html-to-image';
import type { Api } from '@ipc/contract';
import type {
  HoldingGroup,
  HoldingRow,
  HoldingsReport,
  InvestmentAllTimeReport,
  InvestmentCommissionsReport,
  InvestmentDividendsReport,
  InvestmentHistoryPoint,
  InvestmentSummaryReport,
  InvestmentTimelineReport,
  InvestmentTrends,
  PortfolioCurrencyMixReport,
  YearPeriod,
} from '@services';
import { InvestmentsReportPage } from '../../../src/pages/InvestmentsReportPage';
import type { ReportScope } from '../../../src/pages/reports/useReport';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

vi.mock('html-to-image', () => ({ toPng: vi.fn(() => Promise.resolve('data:image/png;base64,iVBORw0KGgo=')) }));

type Reports = Api['investmentReports'];

const years: YearPeriod[] = [
  { year: 2024, from: '2024-01-01', to: '2024-12-31' },
  { year: 2025, from: '2025-01-01', to: '2025-10-31' },
];

const scope2025: ReportScope = { year: 2025, currency: 'EUR', currencySymbol: '€' };
const scope2024: ReportScope = { year: 2024, currency: 'EUR', currencySymbol: '€' };

function makeSummary(overrides: Partial<InvestmentSummaryReport> = {}): { ok: true; data: InvestmentSummaryReport } {
  return {
    ok: true,
    data: {
      period: { from: '2025-01-01', to: '2025-10-31' },
      whole_months: { from: '2025-01-01', to: '2025-10-31', months: 10 },
      is_partial: true,
      start: {
        cost_basis: 80000,
        market_value: 100000,
        unrealized: { gain: 20000, price_gain: 18000, fx_gain: 2000 },
        return_percent: 25,
      },
      end: {
        cost_basis: 100000,
        market_value: 125000,
        unrealized: { gain: 25000, price_gain: 22000, fx_gain: 3000 },
        return_percent: 25,
      },
      value_change_percent: 25,
      basis_change: 20000,
      structure_percent: 80,
      basis_change_percent: 80,
      buys: 22000,
      sells: 2000,
      net_invested: 20000,
      market_gain: 5000,
      realized: { gain: 400, price_gain: 350, fx_gain: 50 },
      trade_count: 14,
      stocks: 3,
      brokers: 2,
      dividends: {
        gross: 4000,
        taxes: 600,
        commissions: 0,
        net: 3400,
        count: 10,
        annualized_total: 4800,
        previous_year_total: 4000,
        yoy_percent: 20,
        monthly_average: 400,
        net_monthly_average: 340,
        net_annualized: 4080,
      },
      commissions: { total: 220, trading: 150, service: 70, average_per_trade: 10.71 },
      taxes: 600,
      unconverted: { count: 0, currencies: [] },
      oversold: [],
      missing_prices: [],
      ...overrides,
    },
  };
}

function makeHoldingRow(overrides: Partial<HoldingRow> = {}): HoldingRow {
  return {
    group: 'asset_class',
    key: 'equities',
    name: 'equities',
    cost_basis: 80000,
    market_value: 100000,
    unrealized: { gain: 20000, price_gain: 18000, fx_gain: 2000 },
    return_percent: 25,
    buys: 18000,
    sells: 2000,
    dividends: { gross: 3000, taxes: 450, commissions: 0, net: 2550, count: 8 },
    taxes: 450,
    commissions: 120,
    quantity: null,
    weight: 80,
    asset_class: null,
    price_currency: null,
    close: null,
    price_date: null,
    parts: [
      {
        group: 'stock',
        key: '1',
        name: 'VWCE',
        quantity: 500,
        cost_basis: 80000,
        market_value: 100000,
        percent: 100,
        return_percent: 25,
      },
    ],
    ...overrides,
  };
}

function makeHoldings(group_by: HoldingGroup, rowsOverride?: HoldingRow[]): { ok: true; data: HoldingsReport } {
  const defaultRows: Record<HoldingGroup, HoldingRow[]> = {
    asset_class: [
      makeHoldingRow(),
      makeHoldingRow({
        key: 'bonds',
        name: 'bonds',
        cost_basis: 20000,
        market_value: 25000,
        unrealized: { gain: 5000, price_gain: 5000, fx_gain: 0 },
        return_percent: 25,
        buys: 4000,
        sells: 0,
        dividends: { gross: 1000, taxes: 150, commissions: 0, net: 850, count: 2 },
        taxes: 150,
        commissions: 30,
        weight: 20,
        parts: [
          {
            group: 'stock',
            key: '2',
            name: 'BND',
            quantity: 300,
            cost_basis: 20000,
            market_value: 25000,
            percent: 100,
            return_percent: 25,
          },
        ],
      }),
    ],
    stock: [
      makeHoldingRow({
        group: 'stock',
        key: '1',
        name: 'VWCE',
        quantity: 500,
        asset_class: 'equities',
        price_currency: 'EUR',
        close: 200,
        price_date: '2025-10-31',
        parts: [
          {
            group: 'broker',
            key: '10',
            name: 'Interactive Brokers',
            quantity: 350,
            cost_basis: 56000,
            market_value: 70000,
            percent: 70,
            return_percent: 25,
          },
          {
            group: 'broker',
            key: '20',
            name: 'Freedom24',
            quantity: 150,
            cost_basis: 24000,
            market_value: 30000,
            percent: 30,
            return_percent: 25,
          },
        ],
      }),
    ],
    broker: [
      makeHoldingRow({
        group: 'broker',
        key: '10',
        name: 'Interactive Brokers',
        cost_basis: 70000,
        market_value: 90000,
        unrealized: { gain: 20000, price_gain: 20000, fx_gain: 0 },
        return_percent: 28.6,
        weight: 72,
        parts: [
          {
            group: 'stock',
            key: '1',
            name: 'VWCE',
            quantity: 350,
            cost_basis: 56000,
            market_value: 70000,
            percent: 77.8,
            return_percent: 25,
          },
        ],
      }),
    ],
  };
  const rows = rowsOverride ?? defaultRows[group_by];
  return {
    ok: true,
    data: {
      period: { from: '2025-01-01', to: '2025-10-31' },
      group_by,
      rows,
      totals: {
        cost_basis: 100000,
        market_value: 125000,
        unrealized: { gain: 25000, price_gain: 22000, fx_gain: 3000 },
        return_percent: 25,
        buys: 22000,
        sells: 2000,
        dividends: { gross: 4000, taxes: 600, commissions: 0, net: 3400, count: 10 },
        taxes: 600,
        commissions: 220,
      },
      unconverted: { count: 0, currencies: [] },
      oversold: [],
      missing_prices: [],
    },
  };
}

function makeTimeline(empty = false): { ok: true; data: InvestmentTimelineReport } {
  return {
    ok: true,
    data: {
      period: { from: '2025-01-01', to: '2025-10-31' },
      whole_months: { from: '2025-01-01', to: '2025-10-31', months: 10 },
      is_partial: true,
      buys_average: empty ? 0 : 2200,
      dividends_average: empty ? 0 : 400,
      points: Array.from({ length: 12 }, (_, i) => ({
        month: i + 1,
        buys: empty || i >= 10 ? 0 : 2200,
        sells: empty || i >= 10 ? 0 : i === 2 ? 2000 : 0,
        cost_basis: empty || i >= 10 ? 0 : 80000 + (i + 1) * 2000,
        market_value: empty || i >= 10 ? 0 : 100000 + (i + 1) * 2500,
        unrealized: empty || i >= 10 ? 0 : 20000 + (i + 1) * 500,
        dividends: empty || i >= 10 ? 0 : 400,
        dividend_taxes: empty || i >= 10 ? 0 : 60,
        net_dividends: empty || i >= 10 ? 0 : 340,
        partial: i === 9,
        future: i >= 10,
      })),
    },
  };
}

function makeCurrencyMix(empty = false): { ok: true; data: PortfolioCurrencyMixReport } {
  return {
    ok: true,
    data: {
      as_of: '2025-10-31',
      rows: empty
        ? []
        : [
            { currency: 'USD', market_value: 90000, percent: 72, stocks: 2 },
            { currency: 'EUR', market_value: 30000, percent: 24, stocks: 1 },
            { currency: null, market_value: 5000, percent: 4, stocks: 1 },
          ],
    },
  };
}

function makeCommissions(empty = false): { ok: true; data: InvestmentCommissionsReport } {
  return {
    ok: true,
    data: {
      period: { from: '2025-01-01', to: '2025-10-31' },
      total: empty ? 0 : 220,
      trading: empty ? 0 : 150,
      service: empty ? 0 : 70,
      trading_percent: empty ? null : 68.2,
      trade_count: empty ? 0 : 14,
      average_per_trade: empty ? null : 10.71,
      rows: empty
        ? []
        : [
            {
              institution_id: 10,
              institution: 'Interactive Brokers',
              external: false,
              trading: 100,
              service: 50,
              total: 150,
              percent: 68.2,
              trade_count: 10,
              average_per_trade: 10,
            },
            {
              institution_id: 20,
              institution: 'Freedom24',
              external: false,
              trading: 50,
              service: 20,
              total: 70,
              percent: 31.8,
              trade_count: 4,
              average_per_trade: 12.5,
            },
          ],
      unconverted: { count: 0, currencies: [] },
    },
  };
}

function makeDividends(empty = false): { ok: true; data: InvestmentDividendsReport } {
  return {
    ok: true,
    data: {
      period: { from: '2025-01-01', to: '2025-10-31' },
      whole_months: { from: '2025-01-01', to: '2025-10-31', months: 10 },
      is_partial: true,
      gross: empty ? 0 : 4000,
      taxes: empty ? 0 : 600,
      commissions: 0,
      net: empty ? 0 : 3400,
      count: empty ? 0 : 10,
      net_percent: empty ? null : 85,
      net_monthly_average: empty ? 0 : 340,
      net_annualized: empty ? null : 4080,
      rows: empty
        ? []
        : [
            {
              stock_id: 1,
              ticker: 'VOO',
              gross: 2500,
              taxes: 375,
              commissions: 0,
              net: 2125,
              count: 6,
              percent: 62.5,
            },
            {
              stock_id: 2,
              ticker: 'BND',
              gross: 1500,
              taxes: 225,
              commissions: 0,
              net: 1275,
              count: 4,
              percent: 37.5,
            },
          ],
      unconverted: { count: 0, currencies: [] },
    },
  };
}

function makeHistory(empty = false): { ok: true; data: InvestmentHistoryPoint[] } {
  if (empty) {
    return {
      ok: true,
      data: [
        {
          year: 2024,
          cost_basis: 0,
          market_value: 0,
          unrealized: { gain: 0, price_gain: 0, fx_gain: 0 },
          return_percent: null,
          value_change_percent: null,
          buys: 0,
          sells: 0,
          dividends: 0,
          taxes: 0,
          commissions: 0,
          partial: false,
        },
      ],
    };
  }
  return {
    ok: true,
    data: [
      {
        year: 2024,
        cost_basis: 95000,
        market_value: 88000,
        unrealized: { gain: -7000, price_gain: -7000, fx_gain: 0 },
        return_percent: -7.4,
        value_change_percent: -5.0,
        buys: 20000,
        sells: 1000,
        dividends: 3200,
        taxes: 480,
        commissions: 180,
        partial: false,
      },
      {
        year: 2025,
        cost_basis: 100000,
        market_value: 125000,
        unrealized: { gain: 25000, price_gain: 22000, fx_gain: 3000 },
        return_percent: 25,
        value_change_percent: 42.0,
        buys: 22000,
        sells: 2000,
        dividends: 4000,
        taxes: 600,
        commissions: 220,
        partial: true,
      },
    ],
  };
}

function makeTrends(empty = false): { ok: true; data: InvestmentTrends } {
  const pts = (a: number, b: number) =>
    empty
      ? [{ year: 2024, amount: 0, partial: false }]
      : [
          { year: 2023, amount: a, partial: false },
          { year: 2024, amount: b, partial: false },
          { year: 2025, amount: b * 1.1, partial: true },
        ];
  return {
    ok: true,
    data: {
      rows: [
        { key: 'market_value', growth_percent: empty ? null : 25, points: pts(80000, 100000) },
        { key: 'cost_basis', growth_percent: empty ? null : 20, points: pts(70000, 84000) },
        { key: 'dividends', growth_percent: empty ? null : 30, points: pts(2000, 2600) },
        { key: 'commissions', growth_percent: empty ? null : 15, points: pts(160, 184) },
      ],
    },
  };
}

function makeAllTime(group_by: HoldingGroup, empty = false): { ok: true; data: InvestmentAllTimeReport } {
  return {
    ok: true,
    data: {
      as_of: '2025-10-31',
      group_by,
      rows: empty
        ? []
        : [
            {
              group: group_by,
              key: group_by === 'asset_class' ? 'equities' : '1',
              name: group_by === 'asset_class' ? 'equities' : group_by === 'stock' ? 'VWCE' : 'Interactive Brokers',
              closed: false,
              invested: 90000,
              cost_basis: 80000,
              unrealized: 20000,
              realized: 1500,
              dividends: 6000,
              taxes: 900,
              commissions: 300,
              net_return: 26300,
              return_percent: 29.2,
            },
            {
              group: group_by,
              key: group_by === 'asset_class' ? 'bonds' : '2',
              name: group_by === 'asset_class' ? 'bonds' : group_by === 'stock' ? 'AAPL' : 'Freedom24',
              closed: true,
              invested: 10000,
              cost_basis: 0,
              unrealized: 0,
              realized: 2000,
              dividends: 400,
              taxes: 60,
              commissions: 40,
              net_return: 2300,
              return_percent: 23,
            },
          ],
      totals: {
        invested: empty ? 0 : 100000,
        cost_basis: empty ? 0 : 80000,
        unrealized: empty ? 0 : 20000,
        realized: empty ? 0 : 3500,
        dividends: empty ? 0 : 6400,
        taxes: empty ? 0 : 960,
        commissions: empty ? 0 : 410,
        fees: empty ? 0 : 1370,
        unrealized_percent: empty ? null : 20,
        realized_percent: empty ? null : 3.5,
        dividends_percent: empty ? null : 6.4,
        taxes_percent: empty ? null : 0.96,
        commissions_percent: empty ? null : 0.41,
        fees_percent: empty ? null : 1.37,
        net_return: empty ? 0 : 28530,
        return_percent: empty ? null : 28.5,
      },
      unconverted: { count: 0, currencies: [] },
      oversold: [],
      missing_prices: [],
    },
  };
}

function setupApi(overrides: Partial<Reports> = {}, extra: Partial<ApiStubs> = {}) {
  const spies = {
    summary: vi.fn<Reports['summary']>(overrides.summary ?? (() => Promise.resolve(makeSummary()))),
    holdings: vi.fn<Reports['holdings']>(
      overrides.holdings ?? ((opts) => Promise.resolve(makeHoldings(opts.group_by))),
    ),
    monthlyTimeline: vi.fn<Reports['monthlyTimeline']>(
      overrides.monthlyTimeline ?? (() => Promise.resolve(makeTimeline())),
    ),
    currencyMix: vi.fn<Reports['currencyMix']>(overrides.currencyMix ?? (() => Promise.resolve(makeCurrencyMix()))),
    commissions: vi.fn<Reports['commissions']>(overrides.commissions ?? (() => Promise.resolve(makeCommissions()))),
    dividends: vi.fn<Reports['dividends']>(overrides.dividends ?? (() => Promise.resolve(makeDividends()))),
    history: vi.fn<Reports['history']>(overrides.history ?? (() => Promise.resolve(makeHistory()))),
    trends: vi.fn<Reports['trends']>(overrides.trends ?? (() => Promise.resolve(makeTrends()))),
    allTime: vi.fn<Reports['allTime']>(overrides.allTime ?? ((opts) => Promise.resolve(makeAllTime(opts.group_by)))),
  };
  const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
    Promise.resolve({ ok: true, data: { saved: true, path: '/tmp/out.csv' } }),
  );
  const savePng = vi.fn<Api['files']['savePng']>(() =>
    Promise.resolve({ ok: true, data: { saved: true, path: '/tmp/out.png' } }),
  );
  const fake = installFakeApi({
    years: { list: () => Promise.resolve(years) },
    investmentReports: spies,
    files: { saveCsv, savePng },
    ...extra,
  });
  return { spies, saveCsv, savePng, fake };
}

describe('InvestmentsReportPage', () => {
  it('requests every call for the period of the year and currency, history/trends for the year list, and all-time for the last day', async () => {
    const { spies } = setupApi();
    const screen = await render(<InvestmentsReportPage scope={scope2025} />);

    await expect.element(screen.getByText('Investments Report')).toBeVisible();
    await expect.poll(() => spies.summary.mock.calls.length).toBe(1);
    expect(spies.summary).toHaveBeenCalledWith({ from: '2025-01-01', to: '2025-10-31', currency: 'EUR' });
    expect(spies.holdings).toHaveBeenCalledWith({
      from: '2025-01-01',
      to: '2025-10-31',
      currency: 'EUR',
      group_by: 'asset_class',
    });
    expect(spies.history).toHaveBeenCalledWith({
      from: 2024,
      to: 2025,
      currency: 'EUR',
      current_period: { from: '2025-01-01', to: '2025-10-31' },
    });
    expect(spies.trends).toHaveBeenCalledWith({
      from: 2024,
      to: 2025,
      currency: 'EUR',
      current_period: { from: '2025-01-01', to: '2025-10-31' },
      selected_year: 2025,
    });
    expect(spies.allTime).toHaveBeenCalledWith({ as_of: '2025-10-31', currency: 'EUR', group_by: 'asset_class' });
  });

  it('shows unconverted warning with Currencies link and portfolio notes for oversold and missing prices', async () => {
    const onOpenCurrencies = vi.fn();
    setupApi({
      summary: vi.fn<Reports['summary']>(() =>
        Promise.resolve(
          makeSummary({
            unconverted: { count: 2, currencies: ['GBP', 'USD'] },
            oversold: [{ stock_id: 9, ticker: 'TSLA', date: '2025-05-01', quantity: -2 }],
            missing_prices: [
              { stock_id: 10, ticker: 'NVDA', reason: 'missing_price' },
              { stock_id: 11, ticker: 'AMD', reason: 'missing_price' },
            ],
          }),
        ),
      ),
    });

    const screen = await render(<InvestmentsReportPage scope={scope2025} onOpenCurrencies={onOpenCurrencies} />);

    await expect.element(screen.getByText(/2 records in GBP, USD lack exchange rates/)).toBeVisible();
    await expect.element(screen.getByText('Sold more than held: TSLA')).toBeVisible();
    await expect.element(screen.getByText('2 stocks without a price: NVDA, AMD')).toBeVisible();

    await screen.getByRole('button', { name: 'Sync rates on Currencies page' }).click();
    expect(onOpenCurrencies).toHaveBeenCalledTimes(1);
  });

  it('shows the period bar and one empty state per tab in a year without data', async () => {
    setupApi({
      summary: vi.fn<Reports['summary']>(() =>
        Promise.resolve(
          makeSummary({
            end: {
              cost_basis: 0,
              market_value: 0,
              unrealized: { gain: 0, price_gain: 0, fx_gain: 0 },
              return_percent: null,
            },
            stocks: 0,
            brokers: 0,
            buys: 0,
            sells: 0,
            dividends: {
              gross: 0,
              taxes: 0,
              commissions: 0,
              net: 0,
              count: 0,
              annualized_total: null,
              previous_year_total: null,
              yoy_percent: null,
              monthly_average: 0,
              net_monthly_average: 0,
              net_annualized: null,
            },
            commissions: { total: 0, trading: 0, service: 0, average_per_trade: null },
            taxes: 0,
          }),
        ),
      ),
      holdings: vi.fn<Reports['holdings']>((opts) => Promise.resolve(makeHoldings(opts.group_by, []))),
      monthlyTimeline: vi.fn<Reports['monthlyTimeline']>(() => Promise.resolve(makeTimeline(true))),
      currencyMix: vi.fn<Reports['currencyMix']>(() => Promise.resolve(makeCurrencyMix(true))),
      commissions: vi.fn<Reports['commissions']>(() => Promise.resolve(makeCommissions(true))),
      dividends: vi.fn<Reports['dividends']>(() => Promise.resolve(makeDividends(true))),
      history: vi.fn<Reports['history']>(() => Promise.resolve(makeHistory(true))),
      trends: vi.fn<Reports['trends']>(() => Promise.resolve(makeTrends(true))),
      allTime: vi.fn<Reports['allTime']>((opts) => Promise.resolve(makeAllTime(opts.group_by, true))),
    });

    const screen = await render(<InvestmentsReportPage scope={scope2025} />);
    await expect.element(screen.getByText('2025-01-01 – 2025-10-31')).toBeVisible();
    await expect.element(screen.getByText('No data available for 2025')).toBeVisible();

    await screen.getByRole('tab', { name: 'Insights' }).click();
    await expect.element(screen.getByText('No data available for 2025')).toBeVisible();

    await screen.getByRole('tab', { name: 'History' }).click();
    await expect.element(screen.getByText('No data available for 2025')).toBeVisible();

    await screen.getByRole('tab', { name: 'All-Time' }).click();
    await expect.element(screen.getByText('No data available for 2025')).toBeVisible();
  });

  it('shows an error in a failed section while keeping other sections intact', async () => {
    setupApi({
      holdings: vi.fn<Reports['holdings']>(() =>
        Promise.resolve({ ok: false as const, issues: [{ field: 'currency', message: 'failed' }] }),
      ),
    });

    const screen = await render(<InvestmentsReportPage scope={scope2025} />);
    await expect.element(screen.getByText('Portfolio Value')).toBeVisible();
    await expect.element(screen.getByText(/Could not load/i).first()).toBeVisible();
  });

  it('renders KPI strip for gain/partial year and for unrealized loss year', async () => {
    setupApi();
    const screen = await render(<InvestmentsReportPage scope={scope2025} />);

    await expect.element(screen.getByText('Portfolio Value')).toBeVisible();
    await expect.element(screen.getByText('125,000.00 €').first()).toBeVisible();
    await expect.element(screen.getByText(/Gain:/)).toBeVisible();
    await expect.element(screen.getByText('Net Dividends')).toBeVisible();
    await expect.element(screen.getByText('3,400.00 €')).toBeVisible();
    await expect.element(screen.getByText(/Gross 4k €/)).toBeVisible();
    await expect.element(screen.getByText('Portfolio Structure')).toBeVisible();
    await expect.element(screen.getByText('+25.0%')).toBeVisible();
    await expect.element(screen.getByRole('progressbar', { name: 'Cost Basis and Unrealized Gain' })).toBeVisible();
    await expect.element(screen.getByRole('progressbar', { name: 'Prior Basis and Added in 2025' })).toBeVisible();
    await expect.element(screen.getByText(/Added in 2025/)).toBeVisible();
    await screen.unmount();

    setupApi({
      summary: vi.fn<Reports['summary']>(() =>
        Promise.resolve(
          makeSummary({
            is_partial: false,
            end: {
              cost_basis: 100000,
              market_value: 85000,
              unrealized: { gain: -15000, price_gain: -15000, fx_gain: 0 },
              return_percent: -15,
            },
          }),
        ),
      ),
    });
    const lossScreen = await render(<InvestmentsReportPage scope={scope2024} />);
    await expect.element(lossScreen.getByText('Net Dividends', { exact: true })).toBeVisible();
    await expect
      .element(lossScreen.getByRole('progressbar', { name: 'Market Value and Unrealized Loss' }))
      .toBeVisible();
    await expect.element(lossScreen.getByText('-15.0%')).toBeVisible();
    expect(lossScreen.getByText('Unrealized Loss', { exact: true }).elements()).toHaveLength(0);
  });

  describe('Portfolio Allocation and Holdings Breakdown', () => {
    async function renderOverview() {
      const { spies, saveCsv, savePng } = setupApi();
      const onOpenData = vi.fn();
      const screen = await render(<InvestmentsReportPage scope={scope2025} onOpenData={onOpenData} />);
      await expect.element(screen.getByText('Portfolio Allocation')).toBeVisible();
      return { screen, spies, saveCsv, savePng, onOpenData };
    }

    async function groupHoldingsByStock(screen: Awaited<ReturnType<typeof renderOverview>>['screen']) {
      await screen.getByRole('radio', { name: 'Stock' }).nth(1).click();
    }

    it('starts by asset class, without a Quantity column', async () => {
      const { screen } = await renderOverview();

      await expect.element(screen.getByRole('cell', { name: 'Equities' })).toBeVisible();
      await expect.element(screen.getByRole('columnheader', { name: 'Quantity' })).not.toBeInTheDocument();
    });

    it('expands the Equities row of Holdings Breakdown on a click on its Ranked Bar, with no View in Data link for an asset class, and closes it', async () => {
      const { screen } = await renderOverview();

      await screen.getByRole('radio', { name: 'Ranked Bars' }).click();
      await screen
        .getByRole('button', { name: /Equities/ })
        .first()
        .click();

      await expect.element(screen.getByText('Invested in 2025')).toBeVisible();
      await expect.element(screen.getByText('Withholding Taxes')).toBeVisible();
      await expect.element(screen.getByRole('button', { name: 'View in Data → Investments' })).not.toBeInTheDocument();
      await screen.getByRole('button', { name: 'Close' }).click();
      await expect.element(screen.getByText('Invested in 2025')).not.toBeInTheDocument();
    });

    it('by Stock, asks holdings by stock, shows Quantity, and expands VWCE into its brokers and close price with a link to Data Investments', async () => {
      const { screen, spies, onOpenData } = await renderOverview();

      await groupHoldingsByStock(screen);
      await expect.poll(() => spies.holdings.mock.calls.some((c) => c[0].group_by === 'stock')).toBe(true);
      await expect.element(screen.getByRole('columnheader', { name: 'Quantity' })).toBeVisible();

      await screen.getByRole('cell', { name: 'VWCE' }).click();
      await expect.element(screen.getByText('Held Across Brokers')).toBeVisible();
      await expect.element(screen.getByText(/Close 200\.00 EUR/)).toBeVisible();
      await expect.element(screen.getByText('Interactive Brokers')).toBeVisible();

      await screen.getByRole('button', { name: 'View in Data → Investments' }).click();
      expect(onOpenData).toHaveBeenCalledWith(
        { page: 'data/investments', filters: { stock: ['VWCE'] } },
        expect.any(Object),
      );
    });

    it('exports the holdings by stock as CSV', async () => {
      const { screen, saveCsv } = await renderOverview();

      await groupHoldingsByStock(screen);
      await expect.element(screen.getByRole('columnheader', { name: 'Quantity' })).toBeVisible();
      await screen.getByRole('button', { name: 'Export CSV' }).click();
      await expect.poll(() => saveCsv.mock.calls.length).toBe(1);
      expect(saveCsv.mock.calls[0][0]).toBe('investments-holdings-stock-2025.csv');
    });

    it('exports the PNG of the allocation by asset class', async () => {
      const { screen, savePng } = await renderOverview();

      await screen.getByRole('button', { name: 'Export PNG' }).click();
      await expect.poll(() => savePng.mock.calls.length).toBe(1);
      expect(toPng).toHaveBeenCalled();
      expect(savePng.mock.calls[0][0]).toBe('investments-allocation-asset_class-2025-EUR.png');
    });

    it('by Broker, notes that the average cost is kept per broker, and links a broker to Data Investments', async () => {
      const { screen, onOpenData } = await renderOverview();

      await screen.getByRole('radio', { name: 'Broker' }).nth(1).click();
      await expect.element(screen.getByText(/average cost is kept per broker/)).toBeVisible();
      await screen.getByRole('cell', { name: 'Interactive Brokers' }).click();
      await screen.getByRole('button', { name: 'View in Data → Investments' }).click();
      expect(onOpenData).toHaveBeenLastCalledWith(
        { page: 'data/investments', filters: { broker_id: ['10'] } },
        expect.any(Object),
      );
    });
  });

  describe('Insights tab', () => {
    async function renderInsights() {
      setupApi();
      const onOpenData = vi.fn();
      const screen = await render(<InvestmentsReportPage scope={scope2025} onOpenData={onOpenData} />);
      await screen.getByRole('tab', { name: 'Insights' }).click();
      return { screen, onOpenData };
    }

    it('switches Monthly Investment Timeline between its modes', async () => {
      const { screen } = await renderInsights();

      await expect.element(screen.getByText('Monthly Investment Timeline')).toBeVisible();
      await expect.element(screen.getByText('Cost Basis')).toBeVisible();
      await expect.element(screen.getByText('Unrealized Gain')).toBeVisible();

      await screen.getByRole('radio', { name: 'Activity' }).click();
      await expect.element(screen.getByText('Buy')).toBeVisible();
      await expect.element(screen.getByText('Sell')).toBeVisible();

      await screen.getByRole('radio', { name: 'Dividends' }).click();
      await expect.element(screen.getByText('Taxes & Commissions')).toBeVisible();
    });

    it('renders Portfolio by Original Currency with a No currency slice', async () => {
      const { screen } = await renderInsights();

      await expect.element(screen.getByText('Portfolio by Original Currency')).toBeVisible();
      await expect.element(screen.getByText('USD')).toBeVisible();
      await expect.element(screen.getByText('No currency')).toBeVisible();
    });

    it('renders the Commissions Spotlight with a link to investment commissions', async () => {
      const { screen, onOpenData } = await renderInsights();

      await expect.element(screen.getByText('2 institutions in 2025')).toBeVisible();
      await screen.getByRole('button', { name: 'View in Data → Commissions' }).click();
      expect(onOpenData).toHaveBeenCalledWith(
        { page: 'data/commissions', filters: { investment: 'yes' } },
        expect.any(Object),
      );
    });

    it('renders the Dividends Spotlight with links to the dividends of a stock and to all dividends', async () => {
      const { screen, onOpenData } = await renderInsights();

      await expect.element(screen.getByText('2 dividend-paying stocks in 2025')).toBeVisible();
      await screen.getByRole('button', { name: /VOO/ }).click();
      expect(onOpenData).toHaveBeenLastCalledWith(
        { page: 'data/dividends', filters: { stock: ['VOO'] } },
        expect.any(Object),
      );
      await screen.getByRole('button', { name: 'View in Data → Dividends' }).click();
      expect(onOpenData).toHaveBeenLastCalledWith({ page: 'data/dividends', filters: {} }, expect.any(Object));
    });
  });

  it('renders History tab with Portfolio Growth toggle and Trends sparklines', async () => {
    setupApi();
    const screen = await render(<InvestmentsReportPage scope={scope2025} />);

    await screen.getByRole('tab', { name: 'History' }).click();

    await expect.element(screen.getByText('Portfolio Growth')).toBeVisible();
    await expect.element(screen.getByText('Unrealized Gain')).toBeVisible();
    await expect.element(screen.getByText('Unrealized Loss')).toBeVisible();
    const growth = screen.getByRole('region', { name: 'Portfolio Growth' });
    await expect.element(growth.getByText('-7.4%')).toBeVisible();
    await expect.element(growth.getByText('+25.0%')).toBeVisible();
    expect(growth.getByText('+42.0%').elements()).toHaveLength(0);

    await screen.getByRole('radio', { name: 'Total' }).click();
    await expect.element(screen.getByText('Portfolio Value').first()).toBeVisible();
    await expect.element(growth.getByText('-5.0%')).toBeVisible();
    await expect.element(growth.getByText('+42.0%')).toBeVisible();

    await expect.element(screen.getByText('Trends')).toBeVisible();
    await expect.element(screen.getByText('Dividends')).toBeVisible();
    await expect.element(screen.getByText('Commissions')).toBeVisible();
    expect(screen.container.querySelectorAll('button').length).toBeGreaterThan(0);
  });

  describe('All-Time tab', () => {
    async function renderAllTime() {
      const { spies, saveCsv } = setupApi();
      const screen = await render(<InvestmentsReportPage scope={scope2025} />);
      await screen.getByRole('tab', { name: 'All-Time' }).click();
      return { screen, spies, saveCsv };
    }

    it('renders the all-time return, dividends, and breakdown with a Closed badge and the commissions note', async () => {
      const { screen } = await renderAllTime();

      await expect.element(screen.getByText('All-Time Portfolio Return')).toBeVisible();
      await expect
        .element(
          screen.getByRole('region', { name: 'All-Time Portfolio Return' }).getByText('Invested', { exact: true }),
        )
        .toBeVisible();
      await expect.element(screen.getByText('All-Time Dividends')).toBeVisible();
      await expect.element(screen.getByText('All-Time Return Breakdown')).toBeVisible();
      await expect.element(screen.getByText('Closed')).toBeVisible();
      await expect.element(screen.getByText(/service commissions/)).toBeVisible();
    });

    it('by Broker, asks the all-time breakdown by broker, notes the per-broker average cost, and exports its CSV', async () => {
      const { screen, spies, saveCsv } = await renderAllTime();

      await expect.element(screen.getByText('All-Time Return Breakdown')).toBeVisible();
      await screen.getByRole('radio', { name: 'Broker' }).click();
      await expect.poll(() => spies.allTime.mock.calls.some((c) => c[0].group_by === 'broker')).toBe(true);
      await expect.element(screen.getByText(/average cost is kept per broker/)).toBeVisible();

      await screen.getByRole('button', { name: 'Export CSV' }).click();
      await expect.poll(() => saveCsv.mock.calls.length).toBe(1);
      expect(saveCsv.mock.calls[0][0]).toBe('investments-all-time-broker-2025-10-31.csv');
    });
  });
});
