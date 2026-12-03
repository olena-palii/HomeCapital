import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { toPng } from 'html-to-image';
import type { Api } from '@ipc/contract';
import type {
  BankCommissionsReport,
  TaxCountryRow,
  TaxFeeHistoryPoint,
  TaxFeeSummaryReport,
  TaxFeeTimelineReport,
  TaxFeeTrends,
  TopCommissionRow,
  TopHiddenFeeRow,
  TopTaxRow,
  YearPeriod,
} from '@services';
import { TaxesFeesReportPage } from '../../../src/pages/TaxesFeesReportPage';
import type { ReportScope } from '../../../src/pages/reports/useReport';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

vi.mock('html-to-image', () => ({ toPng: vi.fn(() => Promise.resolve('data:image/png;base64,iVBORw0KGgo=')) }));

type Reports = Api['taxFeeReports'];

const years: YearPeriod[] = [
  { year: 2024, from: '2024-01-01', to: '2024-12-31' },
  { year: 2025, from: '2025-01-01', to: '2025-10-31' },
];

function summaryOf(overrides: Partial<TaxFeeSummaryReport> = {}): { ok: true; data: TaxFeeSummaryReport } {
  return {
    ok: true,
    data: {
      period: { from: '2025-01-01', to: '2025-10-31' },
      whole_months: { from: '2025-01-01', to: '2025-10-31', months: 10 },
      is_partial: true,
      annualized_total: 21600,
      previous_year_total: 18000,
      yoy_percent: 20,
      taxes: 17450,
      direct_taxes: 12430,
      withheld_taxes: 5020,
      withheld_percent: 28.8,
      taxes_by_type: [
        {
          type: 'tax',
          total: 11840,
          direct: 8420,
          withheld: 3420,
          count: 18,
          total_percent: 67.9,
          countries: [
            { country: 'UA', amount: 10210, percent: (10210 / 11840) * 100 },
            { country: 'US', amount: 1630, percent: (1630 / 11840) * 100 },
          ],
        },
        {
          type: 'social',
          total: 5610,
          direct: 4010,
          withheld: 1600,
          count: 11,
          total_percent: 32.1,
          countries: [{ country: 'UA', amount: 5610, percent: 100 }],
        },
      ],
      commissions: 294,
      hidden_fees: 285,
      fees: 579,
      burden: 18029,
      taxes_percent: 96.8,
      fees_by_type: [
        {
          type: 'hidden_fee',
          total: 285,
          count: 14,
          total_percent: 49.2,
          institutions: [
            {
              institution_id: 1,
              institution: 'Wise',
              external: false,
              amount: 185,
              percent: (185 / 285) * 100,
              count: 9,
            },
            {
              institution_id: 2,
              institution: 'Monobank',
              external: false,
              amount: 100,
              percent: (100 / 285) * 100,
              count: 5,
            },
          ],
        },
        {
          type: 'banking',
          total: 214,
          count: 21,
          total_percent: 37.0,
          institutions: [
            { institution_id: 1, institution: 'Wise', external: false, amount: 214, percent: 100, count: 21 },
          ],
        },
        {
          type: 'atm',
          total: 80,
          count: 8,
          total_percent: 13.8,
          institutions: [
            { institution_id: 2, institution: 'Monobank', external: false, amount: 80, percent: 100, count: 8 },
          ],
        },
      ],
      gross_income: 100000,
      effective_tax_rate: 17.45,
      taxes_due: {
        tax_year: 2025,
        settled: false,
        gross: 80000,
        expected_rate: 17.5,
        expected: 14000,
        paid: 12000,
        due: 2000,
        by_category: [
          {
            category_id: 1,
            category: 'Consulting',
            color: '#16a34a',
            gross: 60000,
            tax_rate: 18,
            expected: 10800,
            paid: 8800,
            due: 2000,
            due_percent: 100,
          },
          {
            category_id: 2,
            category: 'Freelance',
            color: '#2563eb',
            gross: 20000,
            tax_rate: 16,
            expected: 3200,
            paid: 3200,
            due: 0,
            due_percent: 0,
          },
        ],
        unconverted: { count: 0, currencies: [] },
      },
      taxes_monthly_average: 1745,
      fees_monthly_average: 57.9,
      unconverted: { count: 0, currencies: [] },
      rate_matches: { exact: 50, nearest: 0, cross: 0, missing: 0, exact_percent: 100 },
      ...overrides,
    },
  };
}

const defaultTimeline: TaxFeeTimelineReport = {
  period: { from: '2025-01-01', to: '2025-10-31' },
  whole_months: { from: '2025-01-01', to: '2025-10-31', months: 10 },
  is_partial: true,
  average: 1802.9,
  points: Array.from({ length: 12 }, (_, idx) => {
    const m = idx + 1;
    const future = m > 10;
    const taxes = future ? 0 : m === 6 ? 2500 : 1660;
    const direct = future ? 0 : Math.round(taxes * 0.7);
    return {
      month: m,
      taxes,
      by_tax_type: {
        tax: future ? 0 : Math.round(taxes * 0.7),
        social: future ? 0 : Math.round(taxes * 0.3),
        medical: 0,
        military: 0,
        unknown: 0,
      },
      direct,
      withheld: taxes - direct,
      commissions: future ? 0 : 29,
      hidden_fees: future ? 0 : 28,
      partial: false,
      future,
    };
  }),
};

const defaultCountries: TaxCountryRow[] = [
  { country: 'UA', amount: 15820, percent: 90.7, count: 29 },
  { country: 'US', amount: 1180, percent: 6.8, count: 10 },
  { country: null, amount: 450, percent: 2.5, count: 3 },
];

const defaultBankCommissions: BankCommissionsReport = {
  period: { from: '2025-01-01', to: '2025-10-31' },
  whole_months: { from: '2025-01-01', to: '2025-10-31', months: 10 },
  rows: [
    {
      institution_id: 1,
      institution: 'Wise',
      external: false,
      commissions: 214,
      hidden_fees: 185,
      total: 399,
      percent: (399 / 579) * 100,
      count: 30,
    },
    {
      institution_id: 2,
      institution: 'Monobank',
      external: false,
      commissions: 80,
      hidden_fees: 100,
      total: 180,
      percent: (180 / 579) * 100,
      count: 13,
    },
  ],
  commissions: 294,
  commissions_percent: (294 / 579) * 100,
  hidden_fees: 285,
  hidden_fees_percent: (285 / 579) * 100,
  total: 579,
  monthly_average: 57.9,
  hidden_fee_transfers: 14,
};

const defaultTopTaxes: TopTaxRow[] = [
  {
    id: 1,
    date: '2025-06-28',
    description: 'Q2 Tax Prepayment',
    type: 'tax',
    country: 'UA',
    withheld: false,
    original_amount: 2420,
    original_currency: 'EUR',
    amount: 2420,
  },
];

const defaultTopCommissions: TopCommissionRow[] = [
  {
    id: 2,
    date: '2025-09-14',
    description: 'Wise SWIFT Wire',
    type: 'banking',
    institution_id: 1,
    institution: 'Wise',
    external: false,
    original_amount: 38,
    original_currency: 'EUR',
    amount: 38,
  },
];

const defaultTopHiddenFees: TopHiddenFeeRow[] = [
  {
    transfer_id: 99,
    date: '2025-09-10',
    account_id: 1,
    institution_id: 1,
    institution: 'Wise',
    external: false,
    original_amount: 45,
    original_currency: 'USD',
    amount: 42,
  },
];

const defaultHistory: TaxFeeHistoryPoint[] = [
  {
    year: 2024,
    taxes: 15000,
    by_tax_type: { tax: 10000, social: 5000, medical: 0, military: 0, unknown: 0 },
    commissions: 250,
    hidden_fees: 200,
    burden: 15450,
    gross_income: 90000,
    effective_tax_rate: 16.7,
    yoy_percent: null,
    partial: false,
    annualized: null,
  },
  {
    year: 2025,
    taxes: 17450,
    by_tax_type: { tax: 11840, social: 5610, medical: 0, military: 0, unknown: 0 },
    commissions: 294,
    hidden_fees: 285,
    burden: 18029,
    gross_income: 100000,
    effective_tax_rate: 17.5,
    yoy_percent: 16.7,
    partial: true,
    annualized: 21635,
  },
];

const defaultTrends: TaxFeeTrends = {
  rows: [
    {
      key: 'taxes',
      total: 32450,
      growth_percent: 16.3,
      points: [
        { year: 2023, amount: 12900, partial: false },
        { year: 2024, amount: 15000, partial: false },
        { year: 2025, amount: 17450, partial: true },
      ],
    },
    {
      key: 'tax:tax',
      total: 21840,
      growth_percent: 11.1,
      points: [
        { year: 2023, amount: 9000, partial: false },
        { year: 2024, amount: 10000, partial: false },
        { year: 2025, amount: 11840, partial: true },
      ],
    },
    {
      key: 'commissions',
      total: 544,
      growth_percent: -10,
      points: [
        { year: 2023, amount: 280, partial: false },
        { year: 2024, amount: 252, partial: false },
        { year: 2025, amount: 294, partial: true },
      ],
    },
    {
      key: 'hidden_fees',
      total: 485,
      growth_percent: null,
      points: [
        { year: 2023, amount: 0, partial: false },
        { year: 2024, amount: 200, partial: false },
        { year: 2025, amount: 285, partial: true },
      ],
    },
  ],
};

function setupApi(overrides: Partial<Reports> = {}, extra: ApiStubs = {}) {
  const reports = {
    summary: vi.fn<Reports['summary']>(() => Promise.resolve(summaryOf())),
    monthlyTimeline: vi.fn<Reports['monthlyTimeline']>(() => Promise.resolve({ ok: true, data: defaultTimeline })),
    taxesByCountry: vi.fn<Reports['taxesByCountry']>(() => Promise.resolve({ ok: true, data: defaultCountries })),
    bankCommissions: vi.fn<Reports['bankCommissions']>(() =>
      Promise.resolve({ ok: true, data: defaultBankCommissions }),
    ),
    topTaxes: vi.fn<Reports['topTaxes']>(() => Promise.resolve({ ok: true, data: defaultTopTaxes })),
    topCommissions: vi.fn<Reports['topCommissions']>(() => Promise.resolve({ ok: true, data: defaultTopCommissions })),
    topHiddenFees: vi.fn<Reports['topHiddenFees']>(() => Promise.resolve({ ok: true, data: defaultTopHiddenFees })),
    history: vi.fn<Reports['history']>(() => Promise.resolve({ ok: true, data: defaultHistory })),
    trends: vi.fn<Reports['trends']>(() => Promise.resolve({ ok: true, data: defaultTrends })),
    ...overrides,
  };
  const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
    Promise.resolve({ ok: true, data: { saved: true, path: '/tmp/out.csv' } }),
  );
  const savePng = vi.fn<Api['files']['savePng']>(() =>
    Promise.resolve({ ok: true, data: { saved: true, path: '/tmp/out.png' } }),
  );
  const api = installFakeApi({
    years: { list: () => Promise.resolve(years) },
    countries: {
      list: () =>
        Promise.resolve({
          items: [
            { id: 1, code: 'UA', name: 'Ukraine', origin: 'preloaded' as const, created_at: 0, updated_at: null },
            { id: 2, code: 'US', name: 'United States', origin: 'preloaded' as const, created_at: 0, updated_at: null },
          ],
          total: 2,
          totalPages: 1,
          page: 1,
          size: 100,
        }),
    },
    taxFeeReports: reports,
    files: { saveCsv, savePng },
    ...extra,
  });
  return { reports, saveCsv, savePng, api };
}

const defaultScope: ReportScope = { year: 2025, currency: 'EUR', currencySymbol: '€' };

describe('TaxesFeesReportPage', () => {
  it('asks every call for the period of the header year and its currency, and history and trends for the years of the year list', async () => {
    const { reports } = setupApi();
    const screen = await render(<TaxesFeesReportPage scope={defaultScope} />);

    await expect.element(screen.getByText('Taxes & Fees', { exact: true })).toBeVisible();

    const periodReq = { from: '2025-01-01', to: '2025-10-31', currency: 'EUR' };
    expect(reports.summary).toHaveBeenCalledWith(periodReq);
    expect(reports.monthlyTimeline).toHaveBeenCalledWith(periodReq);
    expect(reports.taxesByCountry).toHaveBeenCalledWith(periodReq);
    expect(reports.bankCommissions).toHaveBeenCalledWith(periodReq);
    expect(reports.topTaxes).toHaveBeenCalledWith({ ...periodReq, limit: 5 });
    expect(reports.topCommissions).toHaveBeenCalledWith({ ...periodReq, limit: 5 });
    expect(reports.topHiddenFees).toHaveBeenCalledWith({ ...periodReq, limit: 5 });
    expect(reports.history).toHaveBeenCalledWith({
      from: 2024,
      to: 2025,
      currency: 'EUR',
      current_period: { from: '2025-01-01', to: '2025-10-31' },
    });
    expect(reports.trends).toHaveBeenCalledWith({
      from: 2024,
      to: 2025,
      currency: 'EUR',
      current_period: { from: '2025-01-01', to: '2025-10-31' },
    });
  });

  it('the bar names the tax year and warns of records without a rate with their count and currencies, and its link opens Currencies', async () => {
    setupApi({
      summary: () => Promise.resolve(summaryOf({ unconverted: { count: 3, currencies: ['GBP', 'PLN'] } })),
    });
    const onOpenCurrencies = vi.fn();
    const screen = await render(<TaxesFeesReportPage scope={defaultScope} onOpenCurrencies={onOpenCurrencies} />);

    await expect.element(screen.getByText('Tax Year:')).toBeVisible();
    await expect.element(screen.getByText('2025', { exact: true })).toBeVisible();
    await expect
      .element(screen.getByText('3 records in GBP, PLN lack exchange rates and are excluded from totals.'))
      .toBeVisible();

    await screen.getByRole('button', { name: 'Sync rates on Currencies page' }).click();
    expect(onOpenCurrencies).toHaveBeenCalledOnce();
  });

  it('a year without data shows the bar and one empty state per tab', async () => {
    setupApi({
      summary: () =>
        Promise.resolve(
          summaryOf({
            taxes: 0,
            direct_taxes: 0,
            withheld_taxes: 0,
            taxes_by_type: [],
            commissions: 0,
            hidden_fees: 0,
            fees: 0,
            burden: 0,
            fees_by_type: [],
            taxes_due: {
              tax_year: 2025,
              settled: true,
              gross: 0,
              expected_rate: null,
              expected: 0,
              paid: 0,
              due: 0,
              by_category: [],
              unconverted: { count: 0, currencies: [] },
            },
          }),
        ),
      monthlyTimeline: () =>
        Promise.resolve({
          ok: true,
          data: {
            ...defaultTimeline,
            average: 0,
            points: defaultTimeline.points.map((p) => ({ ...p, taxes: 0, commissions: 0, hidden_fees: 0 })),
          },
        }),
      taxesByCountry: () => Promise.resolve({ ok: true, data: [] }),
      bankCommissions: () =>
        Promise.resolve({
          ok: true,
          data: {
            ...defaultBankCommissions,
            rows: [],
            commissions: 0,
            hidden_fees: 0,
            total: 0,
            monthly_average: 0,
            hidden_fee_transfers: 0,
          },
        }),
      topTaxes: () => Promise.resolve({ ok: true, data: [] }),
      topCommissions: () => Promise.resolve({ ok: true, data: [] }),
      topHiddenFees: () => Promise.resolve({ ok: true, data: [] }),
      history: () => Promise.resolve({ ok: true, data: [] }),
      trends: () => Promise.resolve({ ok: true, data: { rows: [] } }),
    });
    const screen = await render(<TaxesFeesReportPage scope={defaultScope} />);

    await expect.element(screen.getByText('Tax Year:')).toBeVisible();
    await expect.element(screen.getByText('No data available for 2025')).toBeVisible();

    await screen.getByRole('tab', { name: 'Insights' }).click();
    await expect.element(screen.getByText('No data available for 2025')).toBeVisible();

    await screen.getByRole('tab', { name: 'History' }).click();
    await expect.element(screen.getByText('No data available for 2025')).toBeVisible();
  });

  it('a section whose call fails says it could not load while the other sections keep their data', async () => {
    setupApi({
      taxesByCountry: () => Promise.resolve({ ok: false, issues: [{ field: 'currency', message: 'Failed' }] }),
    });
    const screen = await render(<TaxesFeesReportPage scope={defaultScope} />);

    await screen.getByRole('tab', { name: 'Insights' }).click();
    await expect.element(screen.getByText('Could not load the report')).toBeVisible();
    await expect.element(screen.getByText('Bank Commissions Spotlight')).toBeVisible();
    await expect.element(screen.getByText('579.00 €')).toBeVisible();
  });

  it('a change of the year or the currency reloads every call, and the refresh pill after changed rates reloads them on Refresh', async () => {
    const { reports, api } = setupApi();
    const screen = await render(<TaxesFeesReportPage scope={defaultScope} />);

    await expect.element(screen.getByText('Taxes & Fees', { exact: true })).toBeVisible();
    expect(reports.summary).toHaveBeenCalledTimes(1);

    await screen.rerender(<TaxesFeesReportPage scope={{ year: 2024, currency: 'USD', currencySymbol: '$' }} />);
    await expect.poll(() => (reports.summary as ReturnType<typeof vi.fn>).mock.calls.length).toBe(2);
    expect(reports.summary).toHaveBeenLastCalledWith({ from: '2024-01-01', to: '2024-12-31', currency: 'USD' });

    api.emitDataChanged();
    const refreshBtn = screen.getByRole('button', { name: 'Refresh' });
    await expect.element(refreshBtn).toBeVisible();
    await refreshBtn.click();
    await expect.poll(() => (reports.summary as ReturnType<typeof vi.fn>).mock.calls.length).toBe(3);
  });

  it('KPI strip shows Total Taxes & Fees with percent of gross income and unfavorable rise, Taxes Due, Burden Structure, and Settled for settled year', async () => {
    setupApi();
    const screen = await render(
      <div style={{ width: 960 }}>
        <TaxesFeesReportPage scope={defaultScope} />
      </div>,
    );

    await expect.element(screen.getByText('Taxes & Fees', { exact: true })).toBeVisible();
    await expect.element(screen.getByText('18.0% of all incomes')).toBeVisible();
    await expect.element(screen.getByText('18,029.00 €')).toBeVisible();
    const yoyEl = screen.getByText('20.0%').element().closest('span.text-danger');
    expect(yoyEl).not.toBeNull();

    await expect.element(screen.getByText('Taxes Due', { exact: true }).first()).toBeVisible();
    const burdenCard = screen.getByText('Taxes & Fees', { exact: true }).element().closest('div.rounded-lg')!;
    const dueCard = screen.getByText('Taxes Due', { exact: true }).first().element().closest('div.rounded-lg')!;
    expect(burdenCard.getBoundingClientRect().right).toBeLessThanOrEqual(dueCard.getBoundingClientRect().left);
    // Single-line header: title and share sit on the same horizontal row
    const titleRect = screen.getByText('Taxes & Fees', { exact: true }).element().getBoundingClientRect();
    const shareRect = screen.getByText('18.0% of all incomes').element().getBoundingClientRect();
    expect(Math.abs(titleRect.top - shareRect.top)).toBeLessThan(4);
    await expect.element(screen.getByText('2,000.00 €').first()).toBeVisible();
    await expect.element(screen.getByText('12k € paid of 14k € expected')).toBeVisible();

    await expect.element(screen.getByText('Burden Structure')).toBeVisible();
    await expect.element(screen.getByRole('progressbar', { name: 'Taxes and Fees Share' })).toBeVisible();
    await expect.element(screen.getByRole('progressbar', { name: 'Direct and Withheld Share' })).toBeVisible();

    // Whole year + settled taxes due
    await screen.unmount();
    setupApi({
      summary: () =>
        Promise.resolve(
          summaryOf({
            is_partial: false,
            taxes_due: {
              tax_year: 2024,
              settled: true,
              gross: 80000,
              expected_rate: 17.5,
              expected: 14000,
              paid: 14000,
              due: 0,
              by_category: [],
              unconverted: { count: 0, currencies: [] },
            },
          }),
        ),
    });
    const screen2 = await render(<TaxesFeesReportPage scope={{ year: 2024, currency: 'EUR', currencySymbol: '€' }} />);
    await expect.element(screen2.getByText('Taxes & Fees', { exact: true })).toBeVisible();
    await expect.element(screen2.getByText('Settled')).toBeVisible();
  });

  it('composition switches between Taxes, Taxes Due, Fees, and Ranked Bars; clicking a part switches breakdown and expands its row', async () => {
    setupApi();
    const screen = await render(<TaxesFeesReportPage scope={defaultScope} />);

    await expect.element(screen.getByText('Taxes & Fees Composition')).toBeVisible();
    await expect.element(screen.getByText('Grouped by tax type')).toBeVisible();

    // Switch composition to Taxes Due (only Consulting has due > 0, Freelance is settled)
    const compSection = screen.getByRole('heading', { name: 'Taxes & Fees Composition' }).element().closest('section')!;
    const compDueBtn = Array.from(compSection.querySelectorAll('button')).find((b) => b.textContent === 'Taxes Due')!;
    compDueBtn.click();
    await expect.element(screen.getByText('Remaining unpaid taxes for 2025 tax year')).toBeVisible();

    // Switch composition to Fees and Ranked Bars
    const compFeesBtn = Array.from(compSection.querySelectorAll('button')).find((b) => b.textContent === 'Fees')!;
    compFeesBtn.click();
    await expect.element(screen.getByText('Commissions & Hidden Fee grouped by type')).toBeVisible();

    const rankedBtn = Array.from(compSection.querySelectorAll('button')).find((b) => b.textContent === 'Ranked Bars')!;
    rankedBtn.click();

    // Click Hidden Fee bar -> switches Breakdown to Fees and expands Hidden Fee row
    const hiddenFeeBar = Array.from(compSection.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Hidden Fee'),
    )!;
    hiddenFeeBar.click();

    await expect.element(screen.getByText('Hidden Fee by Institution')).toBeVisible();
    await expect.element(screen.getByText('Transfers')).toBeVisible();
  });

  it('breakdowns list columns, Total row, negative tax type with empty share, Settled category, drill-downs, Close, and CSV/PNG export', async () => {
    const { saveCsv, savePng } = setupApi({
      summary: () =>
        Promise.resolve(
          summaryOf({
            taxes_by_type: [
              ...summaryOf().data.taxes_by_type,
              {
                type: 'military',
                total: -100,
                direct: -100,
                withheld: 0,
                count: 1,
                total_percent: null,
                countries: [{ country: 'UA', amount: -100, percent: null }],
              },
            ],
          }),
        ),
    });
    const onOpenData = vi.fn();
    const screen = await render(<TaxesFeesReportPage scope={defaultScope} onOpenData={onOpenData} />);

    // Taxes breakdown
    await expect.element(screen.getByRole('columnheader', { name: 'Tax Type' })).toBeVisible();
    await expect.element(screen.getByRole('cell', { name: 'Military' })).toBeVisible();
    await expect.element(screen.getByRole('cell', { name: '-100.00 €' }).first()).toBeVisible();

    // Expand Tax row -> countries (with country names) + View in Data -> Taxes + Close
    await screen.getByRole('cell', { name: 'Tax', exact: true }).click();
    await expect.element(screen.getByText('Tax by Country')).toBeVisible();
    await expect.element(screen.getByRole('cell', { name: 'Ukraine' })).toBeVisible();
    await screen.getByRole('button', { name: 'View in Data → Taxes' }).click();
    expect(onOpenData).toHaveBeenLastCalledWith({ page: 'data/taxes', filters: { type: ['tax'] } }, expect.any(Object));
    await screen.getByRole('button', { name: 'Close' }).click();
    await expect.element(screen.getByText('Tax by Country')).not.toBeInTheDocument();

    // Export CSV for taxes
    await screen.getByRole('button', { name: 'Export CSV' }).click();
    await expect.poll(() => saveCsv.mock.calls.length).toBe(1);
    expect(saveCsv.mock.calls[0][0]).toBe('taxes-fees-taxes-2025.csv');

    // Export PNG for composition
    await screen.getByRole('button', { name: 'Export PNG' }).click();
    await expect.poll(() => savePng.mock.calls.length).toBe(1);
    expect(savePng.mock.calls[0][0]).toBe('taxes-fees-composition-taxes-2025-EUR.png');
    expect(toPng).toHaveBeenCalled();

    // Switch breakdown to Taxes Due -> Consulting + Freelance (Settled)
    const breakdownSection = screen
      .getByRole('heading', { name: 'Taxes & Fees Breakdown' })
      .element()
      .closest('section')!;
    const bdDueBtn = Array.from(breakdownSection.querySelectorAll('button')).find(
      (b) => b.textContent === 'Taxes Due',
    )!;
    bdDueBtn.click();
    await expect.element(screen.getByRole('columnheader', { name: 'Income Category' })).toBeVisible();
    await expect.element(screen.getByText('Settled')).toBeVisible();

    await screen.getByRole('cell', { name: 'Consulting' }).click();
    await expect.element(screen.getByRole('progressbar', { name: 'Consulting paid against expected' })).toBeVisible();
    await screen.getByRole('button', { name: 'Edit Expected Rate' }).click();
    expect(onOpenData).toHaveBeenLastCalledWith({ page: 'data/income-categories', filters: {} }, expect.any(Object));
    await screen.getByRole('button', { name: 'View in Data → Taxes' }).click();
    expect(onOpenData).toHaveBeenLastCalledWith(
      { page: 'data/taxes', filters: { yearBy: 'tax_year' } },
      expect.any(Object),
    );

    // Switch breakdown to Fees -> Banking (Commissions) & Hidden Fee (Transfers)
    const bdFeesBtn = Array.from(breakdownSection.querySelectorAll('button')).find((b) => b.textContent === 'Fees')!;
    bdFeesBtn.click();
    await expect.element(screen.getByRole('columnheader', { name: 'Fee Type' })).toBeVisible();
    await expect.element(screen.getByRole('cell', { name: 'Transfers' })).toBeVisible();

    await screen.getByRole('cell', { name: 'Banking' }).click();
    await screen.getByRole('button', { name: 'View in Data → Commissions' }).click();
    expect(onOpenData).toHaveBeenLastCalledWith(
      { page: 'data/commissions', filters: { type: ['banking'] } },
      expect.any(Object),
    );

    await screen.getByRole('cell', { name: 'Hidden Fee' }).click();
    await screen.getByRole('button', { name: 'View in Data → Transfers' }).click();
    expect(onOpenData).toHaveBeenLastCalledWith(
      { page: 'data/transfers', filters: { sides: 'both' } },
      expect.any(Object),
    );
  });

  it('Insights shows timeline with modes, Taxes by Country, Commissions by Type, Bank Commissions Spotlight, and Largest Taxes & Commissions with links', async () => {
    setupApi();
    const onOpenData = vi.fn();
    const screen = await render(<TaxesFeesReportPage scope={defaultScope} onOpenData={onOpenData} />);

    await screen.getByRole('tab', { name: 'Insights' }).click();

    await expect.element(screen.getByText('Monthly Taxes & Fees Timeline')).toBeVisible();
    await screen.getByRole('radio', { name: 'By Tax Type' }).click();
    await screen.getByRole('radio', { name: 'Direct / Withheld' }).click();

    // Taxes by Country (including country names and No country) -> clicking a country opens Taxes; No country is not clickable
    await expect.element(screen.getByText('Taxes by Country')).toBeVisible();
    await expect.element(screen.getByText('Ukraine')).toBeVisible();
    await expect.element(screen.getByText('No country')).toBeVisible();
    await screen.getByRole('button', { name: /Ukraine/ }).click();
    expect(onOpenData).toHaveBeenLastCalledWith(
      { page: 'data/taxes', filters: { country: ['UA'] } },
      expect.any(Object),
    );
    expect(screen.getByRole('button', { name: /No country/ }).query()).toBeNull();

    // Commissions by Type
    await expect.element(screen.getByText('Commissions by Type')).toBeVisible();

    // Bank Commissions Spotlight
    await expect.element(screen.getByText('Bank Commissions Spotlight')).toBeVisible();
    await expect.element(screen.getByText('14 transfers with hidden fee')).toBeVisible();
    await expect.element(screen.getByText('579.00 €')).toBeVisible();
    await expect.element(screen.getByText('57.90 €')).toBeVisible();
    await expect.element(screen.getByText('Largest Hidden Fees')).toBeVisible();

    const spotlightSection = screen
      .getByRole('heading', { name: 'Bank Commissions Spotlight' })
      .element()
      .closest('section')!;
    Array.from(spotlightSection.querySelectorAll('button'))
      .find((b) => b.textContent === 'View in Data → Commissions')!
      .click();
    expect(onOpenData).toHaveBeenLastCalledWith(
      { page: 'data/commissions', filters: { type: ['banking', 'atm'] } },
      expect.any(Object),
    );
    Array.from(spotlightSection.querySelectorAll('button'))
      .find((b) => b.textContent === 'View in Data → Transfers')!
      .click();
    expect(onOpenData).toHaveBeenLastCalledWith(
      { page: 'data/transfers', filters: { sides: 'both' } },
      expect.any(Object),
    );

    // Largest Taxes & Largest Commissions
    await expect.element(screen.getByText('Q2 Tax Prepayment')).toBeVisible();
    await expect.element(screen.getByText('Wise SWIFT Wire')).toBeVisible();

    const largestTaxesSection = screen.getByRole('heading', { name: 'Largest Taxes' }).element().closest('section')!;
    Array.from(largestTaxesSection.querySelectorAll('button'))
      .find((b) => b.textContent === 'View in Data → Taxes')!
      .click();
    expect(onOpenData).toHaveBeenLastCalledWith(
      { page: 'data/taxes', filters: { sort: { column: 'amount', order: 'desc' } } },
      expect.any(Object),
    );

    const largestCommSection = screen
      .getByRole('heading', { name: 'Largest Commissions' })
      .element()
      .closest('section')!;
    Array.from(largestCommSection.querySelectorAll('button'))
      .find((b) => b.textContent === 'View in Data → Commissions')!
      .click();
    expect(onOpenData).toHaveBeenLastCalledWith(
      { page: 'data/commissions', filters: { sort: { column: 'amount', order: 'desc' } } },
      expect.any(Object),
    );
  });

  it('Insights shows empty texts for Bank Commissions Spotlight, Largest Taxes, and Largest Commissions when each is empty', async () => {
    setupApi({
      bankCommissions: () =>
        Promise.resolve({
          ok: true,
          data: {
            ...defaultBankCommissions,
            rows: [],
            commissions: 0,
            hidden_fees: 0,
            total: 0,
            monthly_average: 0,
            hidden_fee_transfers: 0,
          },
        }),
      topTaxes: () => Promise.resolve({ ok: true, data: [] }),
      topCommissions: () => Promise.resolve({ ok: true, data: [] }),
      topHiddenFees: () => Promise.resolve({ ok: true, data: [] }),
    });
    const screen = await render(<TaxesFeesReportPage scope={defaultScope} />);

    await screen.getByRole('tab', { name: 'Insights' }).click();
    await expect.element(screen.getByText('No bank commissions or hidden fees in this period')).toBeVisible();
    await expect.element(screen.getByText('No taxes in this period')).toBeVisible();
    await expect.element(screen.getByText('No commissions in this period')).toBeVisible();
  });

  it('History shows Taxes & Fees History with By Tax Type toggle, and Trends cards with unfavorable rise, compared years, and not links', async () => {
    setupApi();
    const screen = await render(<TaxesFeesReportPage scope={defaultScope} />);

    await screen.getByRole('tab', { name: 'History' }).click();
    await expect.element(screen.getByText('Taxes & Fees History')).toBeVisible();
    await screen.getByRole('radio', { name: 'By Tax Type' }).click();

    await expect.element(screen.getByText('Trends')).toBeVisible();
    await expect.element(screen.getByText('Total Taxes')).toBeVisible();
    await expect.element(screen.getByText('Income Taxes')).toBeVisible();
    await expect.element(screen.getByText('Commissions')).toBeVisible();
    await expect.element(screen.getByText('Hidden Fee')).toBeVisible();

    // Rise is unfavorable (text-danger)
    const riseEl = screen.getByText('+16.3%').element();
    expect(riseEl.className).toContain('text-danger');
    // Fall is favorable (text-success)
    const fallEl = screen.getByText('-10.0%').element();
    expect(fallEl.className).toContain('text-success');

    // Compared whole years (2023 -> 2024, leaving out partial 2025)
    await expect.element(screen.getByText('2023: 12.9k €')).toBeVisible();
    await expect.element(screen.getByText('2024: 15k €')).toBeVisible();

    // Cards are not buttons/links
    const trendsSection = screen.getByRole('heading', { name: 'Trends' }).element().closest('section')!;
    const cardButtons = Array.from(trendsSection.querySelectorAll('button')).filter(
      (b) => !b.textContent?.includes('Export PNG'),
    );
    expect(cardButtons).toHaveLength(0);
  });
});
