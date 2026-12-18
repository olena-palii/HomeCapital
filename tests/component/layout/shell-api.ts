import type { RateMatchCounts, SummaryRow, SyncStatus, YearPeriod } from '@services';
import type { BackupScheduleState } from '@ipc';
import { installFakeApi } from '../fake-api';
import type { ApiStubs, FakeApi } from '../fake-api';

/** A year of the year list with its whole calendar year as the period. */
export const yearPeriod = (year: number): YearPeriod => ({ year, from: `${year}-01-01`, to: `${year}-12-31` });

/** The Total row of a summary without expenses. */
const noTotals: SummaryRow = {
  category_id: null,
  category: 'Total',
  color: null,
  count: 0,
  subscription_count: 0,
  total: 0,
  total_percent: 0,
  mandatory: 0,
  mandatory_percent: 0,
  mandatory_of_category: 0,
  non_mandatory: 0,
  non_mandatory_percent: 0,
  non_mandatory_of_category: 0,
  regular: 0,
  regular_percent: 0,
  regular_of_category: 0,
  non_regular: 0,
  non_regular_percent: 0,
  non_regular_of_category: 0,
  subscription: 0,
  subscription_percent: 0,
  subscription_of_category: 0,
  non_subscription: 0,
  non_subscription_percent: 0,
  non_subscription_of_category: 0,
  mandatory_regular: 0,
  mandatory_non_regular: 0,
  non_mandatory_regular: 0,
  non_mandatory_non_regular: 0,
};

const noRateMatches: RateMatchCounts = { exact: 0, nearest: 0, cross: 0, missing: 0, exact_percent: 0 };

/** The scheduled backups as a new install has them: off, with no folder. */
const scheduleOff: BackupScheduleState = {
  enabled: false,
  folder: null,
  frequency: 'daily',
  keep: 3,
  last_backup: null,
  last_attempt: null,
};

/** Sync status in which every default currency is synced and has rates. */
export const syncedStatus = (codes: string[]): SyncStatus => ({
  syncing: false,
  currencies: codes.map((code) => ({ code, status: 'synced', syncing: false, noRates: false })),
});

/**
 * Fake `window.api` with what the app frame loads at start: the years 2023 to 2025, the default currencies EUR, USD,
 * and UAH, all synced and the only currencies; the own database open, not the demo; and no categories, expenses, transactions, and rates, for the Categories, Expenses, Transactions, and Rates pages and the Expenses report. `stubs` replace any of these methods or add others.
 */
export function installShellApi(stubs: ApiStubs = {}): FakeApi {
  const codes = ['EUR', 'USD', 'UAH'];
  const symbols: Record<string, string> = { EUR: '€', USD: '$', UAH: '₴' };
  return installFakeApi({
    ...stubs,
    years: { list: () => Promise.resolve([2023, 2024, 2025].map(yearPeriod)), ...stubs.years },
    backups: { state: () => Promise.resolve(scheduleOff), ...stubs.backups },
    demo: { state: () => Promise.resolve({ open: false, welcome: false }), ...stubs.demo },
    currencies: {
      defaultCodes: () => Promise.resolve(codes),
      list: () =>
        Promise.resolve({
          items: codes.map((code, index) => ({
            id: index + 1,
            code,
            name: code,
            symbol: symbols[code],
            default: true,
            priority: index,
            created_at: 0,
            updated_at: 0,
            origin: 'preloaded' as const,
          })),
          total: codes.length,
          totalPages: 1,
          page: 1,
          size: codes.length,
          defaultCount: codes.length,
        }),
      ...stubs.currencies,
    },
    rates: {
      syncStatus: () => Promise.resolve(syncedStatus(codes)),
      list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
      currencies: () => Promise.resolve([]),
      ...stubs.rates,
    },
    categories: {
      list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
      randomColor: () => Promise.resolve('#c2410c'),
      // Only the built-in Unknown.
      choices: () =>
        Promise.resolve([
          {
            id: 0,
            name: 'Unknown',
            mandatory: false,
            regular: false,
            color: '#8b929c',
            icon: 'tag' as const,
            target: 'expenses' as const,
            created_at: 0,
            updated_at: 0,
            origin: 'preloaded' as const,
          },
        ]),
      ...stubs.categories,
    },
    // The Account field and filters of Expenses and Transactions load the accounts.
    accounts: { choices: () => Promise.resolve([]), ...stubs.accounts },
    // The statement wizard of Transactions loads the cards.
    cards: { choices: () => Promise.resolve([]), ...stubs.cards },
    // The Institution filter of Transactions, the page the app opens on.
    institutions: { choices: () => Promise.resolve([]), ...stubs.institutions },
    transactions: {
      list: () => {
        const none = { totalAmount: 0, currency: 'EUR', unconverted: 0, count: 0 };
        return Promise.resolve({
          items: [],
          total: 0,
          totalPages: 0,
          page: 1,
          size: 10,
          summary: { in: none, out: none },
        });
      },
      originalCurrencies: () => Promise.resolve([]),
      options: () => Promise.resolve([]),
      ...stubs.transactions,
    },
    statementImports: { choices: () => Promise.resolve([]), ...stubs.statementImports },
    expenses: {
      list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
      originalCurrencies: () => Promise.resolve([]),
      // No expense has an account.
      options: () => Promise.resolve([]),
      ...stubs.expenses,
    },
    expenseReports: {
      summary: () =>
        Promise.resolve({
          ok: true,
          data: {
            period: { from: '', to: '' },
            whole_months: { from: '', to: '', months: 0 },
            is_partial: false,
            rows: [],
            totals: noTotals,
            slices: [],
            other_categories: [],
            unconverted: { count: 0, currencies: [] },
            rate_matches: noRateMatches,
            quadrants: [],
            subscriptions: {
              total: 0,
              share: 0,
              count: 0,
              monthly_average: 0,
              annualized_total: null,
              mandatory: 0,
              non_mandatory: 0,
              mandatory_percent: 0,
            },
            annualized_total: null,
            previous_year_total: null,
            yoy_percent: null,
          },
        }),
      monthlySummary: () =>
        Promise.resolve({ ok: true, data: { period: { from: '', to: '', months: 0 }, rows: [], totals: noTotals } }),
      monthlyTimeline: () =>
        Promise.resolve({
          ok: true,
          data: {
            period: { from: '', to: '' },
            whole_months: { from: '', to: '', months: 0 },
            average: 0,
            peak_month: null,
            points: Array.from({ length: 12 }, (_, i) => ({
              month: i + 1,
              total: 0,
              mandatory: 0,
              non_mandatory: 0,
              regular: 0,
              non_regular: 0,
              subscription: 0,
              non_subscription: 0,
              count: 0,
              partial: false,
              future: false,
            })),
            by_category: [],
          },
        }),
      currencyMix: () =>
        Promise.resolve({
          ok: true,
          data: { period: { from: '', to: '' }, rows: [], rate_matches: noRateMatches },
        }),
      topExpenses: () => Promise.resolve({ ok: true, data: [] }),
      history: () => Promise.resolve({ ok: true, data: [] }),
      categoryHistory: () =>
        Promise.resolve({
          ok: true,
          data: { categories: [], points: [], subscriptions: { total: 0, growth_percent: null, points: [] } },
        }),
      ...stubs.expenseReports,
    },
    incomeReports: {
      summary: () =>
        Promise.resolve({
          ok: true,
          data: {
            period: { from: '2025-01-01', to: '2025-12-31' },
            whole_months: { from: '2025-01-01', to: '2025-12-31', months: 12 },
            is_partial: false,
            rows: [],
            totals: {
              total: 0,
              active: 0,
              passive: 0,
              expected_tax: 0,
              net_income: 0,
              count: 0,
              expected_tax_percent: null,
            },
            slices: [],
            other_categories: [],
            unconverted: { count: 0, currencies: [] },
            rate_matches: noRateMatches,
            monthly_average: 0,
            structure: {
              active: 0,
              passive: 0,
              passive_percent: null,
              dividends: 0,
              passive_incomes: 0,
              passive_count: 0,
              passive_monthly_average: 0,
              passive_annualized: null,
            },
            annualized_total: null,
            previous_year_total: null,
            yoy_percent: null,
          },
        }),
      monthlySummary: () =>
        Promise.resolve({
          ok: true,
          data: {
            period: { from: '2025-01-01', to: '2025-12-31', months: 12 },
            rows: [],
            totals: { total: 0, active: 0, passive: 0, expected_tax: 0, net_income: 0, count: 0 },
          },
        }),
      monthlyTimeline: () =>
        Promise.resolve({
          ok: true,
          data: {
            period: { from: '2025-01-01', to: '2025-12-31' },
            whole_months: { from: '2025-01-01', to: '2025-12-31', months: 12 },
            is_partial: false,
            average: 0,
            peak_month: null,
            points: Array.from({ length: 12 }, (_, i) => ({
              month: i + 1,
              total: 0,
              active: 0,
              passive: 0,
              expected_tax: 0,
              net_income: 0,
              count: 0,
              partial: false,
              future: false,
            })),
            by_row: [],
          },
        }),
      currencyMix: () =>
        Promise.resolve({
          ok: true,
          data: { period: { from: '2025-01-01', to: '2025-12-31' }, rows: [], rate_matches: noRateMatches },
        }),
      topIncomes: () => Promise.resolve({ ok: true, data: [] }),
      history: () => Promise.resolve({ ok: true, data: [] }),
      categoryHistory: () =>
        Promise.resolve({
          ok: true,
          data: { rows: [], points: [], passive: { total: 0, growth_percent: null, points: [] } },
        }),
      ...stubs.incomeReports,
    },
    taxFeeReports: {
      summary: () =>
        Promise.resolve({
          ok: true,
          data: {
            period: { from: '2025-01-01', to: '2025-12-31' },
            whole_months: { from: '2025-01-01', to: '2025-12-31', months: 12 },
            is_partial: false,
            annualized_total: null,
            previous_year_total: null,
            yoy_percent: null,
            taxes: 0,
            direct_taxes: 0,
            withheld_taxes: 0,
            withheld_percent: null,
            taxes_by_type: [],
            commissions: 0,
            hidden_fees: 0,
            fees: 0,
            burden: 0,
            taxes_percent: null,
            fees_by_type: [],
            gross_income: 0,
            effective_tax_rate: null,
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
            taxes_monthly_average: 0,
            fees_monthly_average: 0,
            unconverted: { count: 0, currencies: [] },
            rate_matches: noRateMatches,
          },
        }),
      monthlyTimeline: () =>
        Promise.resolve({
          ok: true,
          data: {
            period: { from: '2025-01-01', to: '2025-12-31' },
            whole_months: { from: '2025-01-01', to: '2025-12-31', months: 12 },
            is_partial: false,
            average: 0,
            points: Array.from({ length: 12 }, (_, i) => ({
              month: i + 1,
              taxes: 0,
              by_tax_type: { tax: 0, social: 0, medical: 0, military: 0, unknown: 0 },
              direct: 0,
              withheld: 0,
              commissions: 0,
              hidden_fees: 0,
              partial: false,
              future: false,
            })),
          },
        }),
      taxesByCountry: () => Promise.resolve({ ok: true, data: [] }),
      bankCommissions: () =>
        Promise.resolve({
          ok: true,
          data: {
            period: { from: '2025-01-01', to: '2025-12-31' },
            whole_months: { from: '2025-01-01', to: '2025-12-31', months: 12 },
            rows: [],
            commissions: 0,
            commissions_percent: 0,
            hidden_fees: 0,
            hidden_fees_percent: 0,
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
      ...stubs.taxFeeReports,
    },
    cashFlowReports: {
      summary: () =>
        Promise.resolve({
          ok: true,
          data: {
            period: { from: '2025-01-01', to: '2025-12-31' },
            whole_months: { from: '2025-01-01', to: '2025-12-31', months: 12 },
            is_partial: false,
            gross_income: 0,
            incomes: 0,
            dividends: 0,
            taxes: 0,
            fees: 0,
            commissions: 0,
            hidden_fees: 0,
            net_income: 0,
            expenses: 0,
            net_savings: 0,
            net_invested: 0,
            liquid_cash: 0,
            savings_rate: null,
            invested_rate: null,
            net_income_percent: null,
            net_savings_percent: null,
            liquid_cash_percent: null,
            net_savings_yoy: { annualized_total: null, previous_year_total: null, yoy_percent: null },
            net_invested_yoy: { annualized_total: null, previous_year_total: null, yoy_percent: null },
            monthly_average: {
              gross_income: 0,
              incomes: 0,
              dividends: 0,
              taxes: 0,
              fees: 0,
              commissions: 0,
              hidden_fees: 0,
              net_income: 0,
              expenses: 0,
              net_savings: 0,
              net_invested: 0,
              liquid_cash: 0,
              savings_rate: null,
            },
            breakdown: [],
            unconverted: { count: 0, currencies: [] },
          },
        }),
      monthlyTimeline: () =>
        Promise.resolve({
          ok: true,
          data: {
            period: { from: '2025-01-01', to: '2025-12-31' },
            whole_months: { from: '2025-01-01', to: '2025-12-31', months: 12 },
            is_partial: false,
            gross_income_average: 0,
            net_savings_average: 0,
            points: Array.from({ length: 12 }, (_, i) => ({
              month: i + 1,
              gross_income: 0,
              incomes: 0,
              dividends: 0,
              taxes: 0,
              fees: 0,
              commissions: 0,
              hidden_fees: 0,
              net_income: 0,
              expenses: 0,
              net_savings: 0,
              net_invested: 0,
              liquid_cash: 0,
              savings_rate: null,
              partial: false,
              future: false,
            })),
            totals: {
              gross_income: 0,
              incomes: 0,
              dividends: 0,
              taxes: 0,
              fees: 0,
              commissions: 0,
              hidden_fees: 0,
              net_income: 0,
              expenses: 0,
              net_savings: 0,
              net_invested: 0,
              liquid_cash: 0,
              savings_rate: null,
            },
          },
        }),
      history: () => Promise.resolve({ ok: true, data: [] }),
      trends: () => Promise.resolve({ ok: true, data: { rows: [] } }),
      ...stubs.cashFlowReports,
    },
  });
}
