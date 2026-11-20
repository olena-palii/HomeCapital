import type { SyncStatus, YearPeriod } from '@services';
import { installFakeApi } from '../fake-api';
import type { ApiStubs, FakeApi } from '../fake-api';

/** A year of the year list with its whole calendar year as the period. */
export const yearPeriod = (year: number): YearPeriod => ({ year, from: `${year}-01-01`, to: `${year}-12-31` });

/** Sync status in which every default currency is synced and has rates. */
export const syncedStatus = (codes: string[]): SyncStatus => ({
  syncing: false,
  currencies: codes.map((code) => ({ code, status: 'synced', syncing: false, noRates: false })),
});

/**
 * Fake `window.api` with what the app frame loads at start: the years 2023 to 2025, the default currencies EUR, USD,
 * and UAH, all synced; and no categories, for the Categories page. `stubs` replace any of these methods or add others.
 */
export function installShellApi(stubs: ApiStubs = {}): FakeApi {
  const codes = ['EUR', 'USD', 'UAH'];
  return installFakeApi({
    ...stubs,
    years: { list: () => Promise.resolve([2023, 2024, 2025].map(yearPeriod)), ...stubs.years },
    currencies: { defaultCodes: () => Promise.resolve(codes), ...stubs.currencies },
    rates: { syncStatus: () => Promise.resolve(syncedStatus(codes)), ...stubs.rates },
    categories: {
      list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
      ...stubs.categories,
    },
  });
}
