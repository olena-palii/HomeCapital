import type { SummaryRow, SyncStatus, YearPeriod } from '@services';
import { installFakeApi } from '../fake-api';
import type { ApiStubs, FakeApi } from '../fake-api';

/** A year of the year list with its whole calendar year as the period. */
export const yearPeriod = (year: number): YearPeriod => ({ year, from: `${year}-01-01`, to: `${year}-12-31` });

/** The Total row of a summary without expenses. */
const noTotals: SummaryRow = {
  category_id: null,
  category: 'Total',
  color: null,
  total: 0,
  total_percent: 0,
  mandatory: 0,
  mandatory_percent: 0,
  non_mandatory: 0,
  non_mandatory_percent: 0,
  regular: 0,
  regular_percent: 0,
  non_regular: 0,
  non_regular_percent: 0,
};

/** Sync status in which every default currency is synced and has rates. */
export const syncedStatus = (codes: string[]): SyncStatus => ({
  syncing: false,
  currencies: codes.map((code) => ({ code, status: 'synced', syncing: false, noRates: false })),
});

/**
 * Fake `window.api` with what the app frame loads at start: the years 2023 to 2025, the default currencies EUR, USD,
 * and UAH, all synced and the only currencies; and no categories, expenses, and rates, for the Categories, Expenses, and Rates pages and the Expenses report. `stubs` replace any of these methods or add others.
 */
export function installShellApi(stubs: ApiStubs = {}): FakeApi {
  const codes = ['EUR', 'USD', 'UAH'];
  const symbols: Record<string, string> = { EUR: '€', USD: '$', UAH: '₴' };
  return installFakeApi({
    ...stubs,
    years: { list: () => Promise.resolve([2023, 2024, 2025].map(yearPeriod)), ...stubs.years },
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
            created_at: 0,
            updated_at: 0,
            origin: 'preloaded' as const,
          },
        ]),
      ...stubs.categories,
    },
    expenses: {
      list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
      originalCurrencies: () => Promise.resolve([]),
      ...stubs.expenses,
    },
    expenseReports: {
      summary: () =>
        Promise.resolve({ ok: true, data: { period: { from: '', to: '' }, rows: [], totals: noTotals, slices: [] } }),
      monthlySummary: () =>
        Promise.resolve({ ok: true, data: { period: { from: '', to: '', months: 0 }, rows: [], totals: noTotals } }),
      history: () => Promise.resolve({ ok: true, data: [] }),
      ...stubs.expenseReports,
    },
  });
}
