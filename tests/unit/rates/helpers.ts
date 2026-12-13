import { RateService, CurrencyService } from '@services';
import { isOnline } from '@services/clients/network';
import { ClientError } from '@services/clients/errors';
import type { FetchedRate, RatesClient } from '@services/clients/rates/client';
import type { RecordsSource } from '@services/core/converted';
import { memoryDb, DrizzleRepository, rates, rateSyncs, currencies } from '@db';

/** Fixed "now" for rate tests: today is 2026-03-15, yesterday is 2026-03-14. */
export const NOW = new Date(2026, 2, 15, 12, 0, 0);

/**
 * Clock for sync tests: today is 2021-01-11, so with the records of `RECORDS_FROM` the history 2021-01-01..2021-01-10
 * is 10 days.
 */
export const SYNC_NOW = new Date(2021, 0, 11, 12, 0, 0);

export type FetchCall = { base: string; quotes: string[]; from: string; to: string };

/**
 * In-memory rates source. `rateFor` decides which rates exist (undefined = no rate that day);
 * `failFor` makes matching requests throw. Like the real httpRequest, it rejects as offline without recording a call while
 * the OS reports no network. Like Frankfurter, when `from` has no rate it also returns the last rate before it, within
 * `LOOKBACK_DAYS`, with its own date.
 */
export class FakeRatesClient implements RatesClient {
  calls: FetchCall[] = [];
  failFor: (base: string, quotes: string[]) => ClientError | undefined = () => undefined;

  constructor(public rateFor: (from: string, to: string, date: string) => number | undefined = () => 1.5) {}

  fetchRates(base: string, quotes: string[], from: string, to: string): Promise<FetchedRate[]> {
    if (!isOnline()) return Promise.reject(new ClientError('offline', 'No network connection'));
    this.calls.push({ base, quotes, from, to });
    const error = this.failFor(base, quotes);
    if (error) return Promise.reject(error);
    const out: FetchedRate[] = [];
    for (const quote of quotes) {
      if (this.rateFor(base, quote, from) !== undefined) continue;
      const before = days(shift(from, -LOOKBACK_DAYS), shift(from, -1))
        .reverse()
        .find((date) => this.rateFor(base, quote, date) !== undefined);
      if (before) out.push({ date: before, from: base, to: quote, rate: this.rateFor(base, quote, before)! });
    }
    for (const date of days(from, to)) {
      for (const quote of quotes) {
        const rate = this.rateFor(base, quote, date);
        if (rate !== undefined) out.push({ date, from: base, to: quote, rate });
      }
    }
    return Promise.resolve(out);
  }
}

/** How far back the fake looks for the last rate before `from`. */
const LOOKBACK_DAYS = 10;

function shift(date: string, by: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
}

export function days(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/** The earliest record of the rate services of `newRateService`: the default pairs need rates from 2021-01-01. */
export const RECORDS_FROM = '2021-01-05';

/**
 * Records that start on `date` and need no rate of another currency.
 * @param date - the earliest record date.
 * @returns a records source for `RateService.addRecordsSource`.
 */
export function recordsFrom(date: string): RecordsSource {
  return { earliestDate: () => date, rateMatches: () => [], lackingRates: () => [] };
}

export function newRateService(now: () => Date = () => NOW, client: RatesClient = new FakeRatesClient()): RateService {
  return newRateServiceWithCurrencies(now, client).service;
}

/** Rate service plus a currency service on the same DB, for tests that change the default currencies. */
export function newRateServiceWithCurrencies(
  now: () => Date = () => NOW,
  client: RatesClient = new FakeRatesClient(),
): { service: RateService; currencies: CurrencyService } {
  const db = memoryDb();
  const currencyRepo = new DrizzleRepository(db, currencies);
  const service = new RateService(
    new DrizzleRepository(db, rates),
    currencyRepo,
    new DrizzleRepository(db, rateSyncs),
    client,
    now,
  );
  service.addRecordsSource(recordsFrom(RECORDS_FROM));
  return { service, currencies: new CurrencyService(currencyRepo) };
}

/** Rates client whose answers wait until `release` is called. */
export class HeldClient extends FakeRatesClient {
  private waiting: (() => void)[] = [];

  fetchRates(base: string, quotes: string[], from: string, to: string) {
    return new Promise<void>((resolve) => this.waiting.push(resolve)).then(() =>
      super.fetchRates(base, quotes, from, to),
    );
  }

  /** Lets the oldest held request answer; the requests made after its answer are held. */
  async releaseNext() {
    this.waiting.shift()?.();
    await new Promise((r) => setTimeout(r, 0));
  }

  /** Lets every held request answer, including those made while releasing. */
  async release() {
    while (this.waiting.length > 0) {
      for (const resolve of this.waiting.splice(0)) resolve();
      await new Promise((r) => setTimeout(r, 0));
    }
  }
}
