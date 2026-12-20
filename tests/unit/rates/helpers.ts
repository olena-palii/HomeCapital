import { RateService, CurrencyService } from '@services';
import { isOnline } from '@services/clients/network';
import { ClientError } from '@services/clients/errors';
import type { FetchedRate, RatesClient } from '@services/clients/rates/client';
import type { RecordsSource } from '@services/core/converted';
import { memoryDb, DrizzleRepository, rates, rateSyncs, currencies } from '@db';

export const NOW = new Date(2026, 2, 15, 12, 0, 0);

export const SYNC_NOW = new Date(2021, 0, 11, 12, 0, 0);

export type FetchCall = { base: string; quotes: string[]; from: string; to: string };

export class FakeRatesClient implements RatesClient {
  calls: FetchCall[] = [];
  failFor: (base: string, quotes: string[]) => ClientError | undefined = () => undefined;

  constructor(public rateFor: (from: string, to: string, date: string) => number | undefined = () => 1.5) {}

  fetchRates(base: string, quotes: string[], from: string, to: string): Promise<FetchedRate[]> {
    const offlineLikeHttpRequest = !isOnline();
    if (offlineLikeHttpRequest) return Promise.reject(new ClientError('offline', 'No network connection'));
    this.calls.push({ base, quotes, from, to });
    const error = this.failFor(base, quotes);
    if (error) return Promise.reject(error);
    const out: FetchedRate[] = [];
    for (const quote of quotes) {
      const lastBeforeFrom = this.lastRateBeforeFromLikeFrankfurter(base, quote, from);
      if (lastBeforeFrom) out.push(lastBeforeFrom);
    }
    for (const date of days(from, to)) {
      for (const quote of quotes) {
        const rate = this.rateFor(base, quote, date);
        if (rate !== undefined) out.push({ date, from: base, to: quote, rate });
      }
    }
    return Promise.resolve(out);
  }

  private lastRateBeforeFromLikeFrankfurter(base: string, quote: string, from: string): FetchedRate | undefined {
    if (this.rateFor(base, quote, from) !== undefined) return undefined;
    const date = days(shift(from, -FRANKFURTER_LOOKBACK_DAYS), shift(from, -1))
      .reverse()
      .find((day) => this.rateFor(base, quote, day) !== undefined);
    return date ? { date, from: base, to: quote, rate: this.rateFor(base, quote, date)! } : undefined;
  }
}

const FRANKFURTER_LOOKBACK_DAYS = 10;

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

export const RECORDS_FROM = '2021-01-05';

export function recordsFrom(earliestDate: string): RecordsSource {
  return { earliestDate: () => earliestDate, rateMatches: () => [], lackingRates: () => [] };
}

export function newRateService(now: () => Date = () => NOW, client: RatesClient = new FakeRatesClient()): RateService {
  return newRateServiceWithCurrencies(now, client).service;
}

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

export class HeldClient extends FakeRatesClient {
  private waiting: (() => void)[] = [];

  fetchRates(base: string, quotes: string[], from: string, to: string) {
    return new Promise<void>((resolve) => this.waiting.push(resolve)).then(() =>
      super.fetchRates(base, quotes, from, to),
    );
  }

  async releaseNext() {
    this.waiting.shift()?.();
    await new Promise((r) => setTimeout(r, 0));
  }

  async release() {
    while (this.waiting.length > 0) {
      for (const resolve of this.waiting.splice(0)) resolve();
      await new Promise((r) => setTimeout(r, 0));
    }
  }
}
