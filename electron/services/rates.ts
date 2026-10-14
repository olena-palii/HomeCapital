import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { z } from 'zod';
import type { currencies, rates, Repository, SortSpec } from '@db';
import { RATES_HISTORY_START } from '../config';
import { log } from '@logger';
import type { FetchedRate, RatesClient } from './clients';
import type { RateChange, RateLookup, StoredRate } from './core';
import { ImportService, CurrencyCodeField, PositiveNumberField, DateField, zodIssues } from './core';
import { errorDuplicate, errorSameCurrency, errorFutureDate, errorRateNotFound } from './core';
import type { CreateInputOf, DuplicatePolicy, FieldsOf, Issue, Result } from './core';

const fields = (currencyCodes: readonly string[]) =>
  ({
    date: new DateField('date'),
    from_currency: new CurrencyCodeField('from_currency', currencyCodes),
    to_currency: new CurrencyCodeField('to_currency', currencyCodes),
    rate: new PositiveNumberField('rate'),
  }) as const satisfies FieldsOf<RateDto>;

type Fields = ReturnType<typeof fields>;

export type RateDto = InferSelectModel<typeof rates>;
export type RateInsert = InferInsertModel<typeof rates>;
export type RateField = keyof RateDto;

/** How long a fetch that succeeded but left data missing is not repeated. */
const MISSING_RETRY_MS = 60 * 60_000;

/** Outcome of `syncAll`: rows stored, and pairs whose fetch failed. */
export type SyncResult = { inserted: number; failed: { from: string; to: string; message: string }[] };

/** Sync state of one default currency: the latest date up to which all its pairs are complete. */
export type SyncStatus = { code: string; lastSyncDate: string | null; synced: boolean };

type CurrencyRow = InferSelectModel<typeof currencies>;
type CurrencyInsert = InferInsertModel<typeof currencies>;

export class RateService extends ImportService<RateDto, RateInsert, Fields> {
  protected fields: Fields;
  protected onDuplicate: DuplicatePolicy = 'overwrite';
  /** Fetches that succeeded but still left their data missing: key -> time (ms) before which they are not repeated. */
  private readonly missingUntil = new Map<string, number>();
  /** Called after every write of rates, with the dates and pairs written. */
  private readonly rateListeners: ((changes: RateChange[]) => void)[] = [];
  /** The sync in progress; a `syncAll` call while it runs shares its result. */
  private running: Promise<Result<SyncResult>> | null = null;
  protected searchColumns: RateField[] = ['from_currency', 'to_currency'];
  protected defaultSort: SortSpec<RateDto>[] = [
    { column: 'date', order: 'desc' },
    { column: 'from_currency', order: 'asc' },
    { column: 'to_currency', order: 'asc' },
  ];

  constructor(
    repository: Repository<RateDto, RateInsert>,
    protected readonly currencies: Repository<CurrencyRow, CurrencyInsert>,
    private readonly client: RatesClient,
    now: () => Date,
  ) {
    super(repository, now);
    this.fields = fields(currencies.find({}).map((c) => c.code));
  }

  /**
   * Inserts a manual rate. A rate already stored for the same date and pair is overwritten instead (manual edits always win).
   * @param input - rate values.
   * @returns `Result` with the inserted or overwritten rate, or validation issues.
   */
  create(input: CreateInputOf<Fields>): Result<RateDto> {
    const res = super.create(input);
    if (res.ok || res.issues[0]?.message !== errorDuplicate) return res;
    const row = this.createSchema.parse(input) as Pick<RateDto, 'date' | 'from_currency' | 'to_currency' | 'rate'>;
    const existing = this.repository.find({
      date: row.date,
      from_currency: row.from_currency,
      to_currency: row.to_currency,
    })[0];
    return this.update(existing.id, { rate: row.rate });
  }

  /**
   * Rate to convert 1 `from` into `to` on `date`. Today and future dates use yesterday's rate.
   * @param from - currency code to convert from.
   * @param to - currency code to convert to.
   * @param date - calendar date `YYYY-MM-DD`.
   * @returns the rate, or an issue when no rate can be found.
   */
  async getRate(from: string, to: string, date: string): Promise<Result<{ rate: number }>> {
    // Validate arguments before any lookup or fetch.
    const lookupSchema = z.object({
      date: this.fields.date.schema,
      from_currency: this.fields.from_currency.schema,
      to_currency: this.fields.to_currency.schema,
    });
    const parsed = lookupSchema.safeParse({ date, from_currency: from, to_currency: to });
    if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
    const { from_currency: base, to_currency: quote } = parsed.data as { from_currency: string; to_currency: string };
    if (base === quote) return { ok: true, data: { rate: 1 } };
    const yesterday = addDays(this.today(), -1);
    const day = date > yesterday ? yesterday : date;
    const stored = this.exactRate(base, quote, day);
    if (stored !== null) return { ok: true, data: { rate: stored } };
    await this.syncAll();
    const synced = this.exactRate(base, quote, day);
    if (synced !== null) return { ok: true, data: { rate: synced } };
    await this.fetchDay(base, quote, day);
    const targeted = this.exactRate(base, quote, day);
    if (targeted !== null) return { ok: true, data: { rate: targeted } };
    const nearest = this.nearestRate(base, quote, day);
    if (nearest !== null) return { ok: true, data: { rate: nearest } };
    return { ok: false, issues: [{ message: errorRateNotFound(base, quote, day) }] };
  }

  /**
   * Registers a listener called after every write of rates (create, update, delete, import, sync, fetch).
   * @param listener - receives the date and pair of every rate written.
   */
  onRatesChanged(listener: (changes: RateChange[]) => void): void {
    this.rateListeners.push(listener);
  }

  /**
   * Tells the listeners which rates were written.
   * @param rows - rates added, changed, or deleted.
   */
  private notifyRates(rows: Pick<RateDto, 'date' | 'from_currency' | 'to_currency'>[]): void {
    if (rows.length === 0) return;
    const today = this.today();
    const yesterday = addDays(today, -1);
    // Today uses yesterday's rate, so a change to yesterday's rate changes today's too.
    const changes = rows.flatMap((r) => {
      const change = { date: r.date, from: r.from_currency, to: r.to_currency };
      return r.date === yesterday ? [change, { ...change, date: today }] : [change];
    });
    for (const listener of this.rateListeners) listener(changes);
  }

  protected afterWrite(rows: RateDto[]): void {
    this.notifyRates(rows);
  }

  protected afterDelete(rows: RateDto[]): void {
    this.notifyRates(rows);
  }

  /**
   * Rate from stored rates only, never online. The same currency on both sides is 1; today and future dates use
   * yesterday's rate, and a missing rate falls back to the closest stored date, as in `getRate`.
   * @param from - currency code to convert from.
   * @param to - currency code to convert to.
   * @param date - calendar date `YYYY-MM-DD`.
   * @returns the rate and whether it is the rate of that very date, or null when none is stored.
   */
  storedRate(from: string, to: string, date: string): StoredRate | null {
    if (from === to) return { rate: 1, exact: true };
    const yesterday = addDays(this.today(), -1);
    const day = date > yesterday ? yesterday : date;
    const rate = this.exactRate(from, to, day);
    if (rate !== null) return { rate, exact: true };
    const nearest = this.nearestRate(from, to, day);
    return nearest === null ? null : { rate: nearest, exact: false };
  }

  /**
   * Stored rates for a run of conversions, read by the same rules as `storedRate`.
   * @param bulk - true for many conversions: each currency pair's rates are then read once and kept in memory.
   * @returns the lookup.
   */
  storedRates(bulk: boolean): RateLookup {
    if (!bulk) return { rate: (from, to, date) => this.storedRate(from, to, date) };
    return new RateTable(
      (from, to) => this.repository.find({ from_currency: from, to_currency: to }),
      addDays(this.today(), -1),
    );
  }

  /**
   * Fetches rates that conversions lack: syncs the default pairs, then fetches, once per other currency, the range
   * from its earliest to its latest needed date against every default currency. Failures are left to later calls;
   * a range already fetched is not asked for again for `MISSING_RETRY_MS`.
   * @param needs - rates that were missing or only found for a nearby date.
   */
  async ensure(needs: RateChange[]): Promise<void> {
    if (needs.length === 0) return;
    await this.syncAll();
    const defaults = this.defaultCodes();
    const yesterday = addDays(this.today(), -1);
    const ranges = new Map<string, { from: string; to: string }>();
    for (const need of needs) {
      const date = need.date > yesterday ? yesterday : need.date;
      for (const code of [need.from, need.to]) {
        if (defaults.includes(code)) continue;
        const range = ranges.get(code);
        ranges.set(code, {
          from: range && range.from < date ? range.from : date,
          to: range && range.to > date ? range.to : date,
        });
      }
    }
    for (const [code, { from, to }] of ranges) {
      const missingKey = `range:${code}:${from}:${to}`;
      if (this.recentlyMissing(missingKey)) continue;
      try {
        this.storeFetched(await this.client.fetchRates(code, defaults, from, to));
        this.markMissing(missingKey);
      } catch {
        // The client's queue applies its waits after a failure; a later write asks again.
      }
    }
  }

  /**
   * Fetches one day of `base` against every default currency plus `quote`, and stores what is missing.
   * When the rate is still missing afterwards, the same request is not repeated for `MISSING_RETRY_MS`.
   * @param base - currency to convert from.
   * @param quote - currency to convert to.
   * @param day - calendar date.
   */
  private async fetchDay(base: string, quote: string, day: string): Promise<void> {
    const missingKey = `day:${base}:${quote}:${day}`;
    if (this.recentlyMissing(missingKey)) return;
    const quotes = [...new Set([...this.defaultCodes(), quote])].filter((c) => c !== base);
    let fetched: FetchedRate[];
    try {
      fetched = await this.client.fetchRates(base, quotes, day, day);
    } catch {
      // The client's queue applies its waits after a failure; the caller falls back to stored rates.
      return;
    }
    this.storeFetched(fetched);
    if (this.exactRate(base, quote, day) === null) this.markMissing(missingKey);
  }

  /**
   * Closest stored rate to `day`, direct or inverse: the nearest past date, otherwise the nearest future date.
   * No day limit.
   * @param base - currency to convert from.
   * @param quote - currency to convert to.
   * @param day - calendar date.
   * @returns the rate, or null when nothing is stored.
   */
  private nearestRate(base: string, quote: string, day: string): number | null {
    for (const side of ['past', 'future'] as const) {
      const direct = this.closestRow(base, quote, day, side);
      const inverse = this.closestRow(quote, base, day, side);
      // The closer date wins; on the same date the direct row wins.
      if (direct && (!inverse || distance(direct.date, day) <= distance(inverse.date, day))) return direct.rate;
      if (inverse) return 1 / inverse.rate;
    }
    return null;
  }

  /**
   * Stored row of one direction closest to `day` on one side of it.
   * @param from - currency code to convert from.
   * @param to - currency code to convert to.
   * @param day - calendar date.
   * @param side - search before (`past`) or after (`future`) the day.
   * @returns the closest row, or undefined when none is stored on that side.
   */
  private closestRow(from: string, to: string, day: string, side: 'past' | 'future'): RateDto | undefined {
    const past = side === 'past';
    return this.repository.list({
      filter: { from_currency: from, to_currency: to },
      ranges: [{ column: 'date', ...(past ? { lte: day } : { gte: day }) }],
      sort: [{ column: 'date', order: past ? 'desc' : 'asc' }],
      page: 1,
      size: 1,
    }).items[0];
  }

  /**
   * Stored rate for exactly this date: the direct row, otherwise `1 / rate` of the reverse-direction row.
   * @param from - currency code to convert from.
   * @param to - currency code to convert to.
   * @param date - calendar date.
   * @returns the rate, or null when not stored.
   */
  private exactRate(from: string, to: string, date: string): number | null {
    const direct = this.repository.find({ date, from_currency: from, to_currency: to })[0];
    if (direct) return direct.rate;
    const inverse = this.repository.find({ date, from_currency: to, to_currency: from })[0];
    return inverse ? 1 / inverse.rate : null;
  }

  /**
   * Reports, for each default currency in priority order, whether its rates are complete up to yesterday.
   * @returns one entry per default currency.
   */
  syncStatus(): SyncStatus[] {
    const codes = this.defaultCodes();
    const yesterday = addDays(this.today(), -1);
    return codes.map((code) => {
      const pairDates = codes.filter((c) => c !== code).map((to) => this.pairLastSyncDate(code, to, yesterday));
      const lastSyncDate = pairDates.some((d) => d === null)
        ? null
        : (pairDates as string[]).reduce((min, d) => (d < min ? d : min));
      return { code, lastSyncDate, synced: lastSyncDate === yesterday };
    });
  }

  /**
   * Fetches `[RATES_HISTORY_START, yesterday]` for every directed default pair that is not synced and stores
   * the dates that are missing. Stored rates are never overwritten.
   * A call while a sync is running returns that sync's result instead of starting another.
   * @returns rows inserted and pairs that failed, each with its error message.
   */
  syncAll(): Promise<Result<SyncResult>> {
    this.running ??= this.runSync().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  /**
   * Body of `syncAll`; at most one runs at a time.
   * @returns see `syncAll`.
   */
  private async runSync(): Promise<Result<SyncResult>> {
    const codes = this.defaultCodes();
    const yesterday = addDays(this.today(), -1);
    let inserted = 0;
    const failed: SyncResult['failed'] = [];
    for (const from of codes) {
      for (const to of codes) {
        if (from === to || this.pairLastSyncDate(from, to, yesterday) === yesterday) continue;
        const missingKey = `sync:${from}:${to}`;
        if (this.recentlyMissing(missingKey)) continue;
        try {
          const fetched = await this.client.fetchRates(from, [to], RATES_HISTORY_START, yesterday);
          inserted += this.storeFetched(fetched);
          if (this.pairLastSyncDate(from, to, yesterday) !== yesterday) this.markMissing(missingKey);
        } catch (err) {
          failed.push({ from, to, message: err instanceof Error ? err.message : String(err) });
        }
      }
    }
    log.info(`Rates sync finished: ${inserted} rows inserted, ${failed.length} pairs failed`);
    return { ok: true, data: { inserted, failed } };
  }

  /**
   * Whether a fetch for this key succeeded recently but still left its data missing.
   * @param key - what was fetched.
   * @returns true while the 1-hour wait is running.
   */
  private recentlyMissing(key: string): boolean {
    return (this.missingUntil.get(key) ?? 0) > this.now().getTime();
  }

  /**
   * Starts the wait before a fetch that left its data missing is repeated.
   * @param key - what was fetched.
   */
  private markMissing(key: string): void {
    this.missingUntil.set(key, this.now().getTime() + MISSING_RETRY_MS);
  }

  /**
   * Inserts fetched rates whose date and pair are not stored yet, with `origin = 'fetched'`.
   * @param fetched - rates from the online source.
   * @returns number of rows inserted.
   */
  private storeFetched(fetched: FetchedRate[]): number {
    const rows = fetched.map((r) => ({
      date: r.date,
      from_currency: r.from,
      to_currency: r.to,
      rate: r.rate,
      origin: 'fetched' as const,
    }));
    const { inserted } = this.repository.insert(rows);
    this.notifyRates(inserted);
    return inserted.length;
  }

  /**
   * Latest date of a pair's rates within `[RATES_HISTORY_START, yesterday]`, but only when every day from the start
   * date up to that latest date has a row.
   * @param from - base currency code.
   * @param to - quote currency code.
   * @param yesterday - upper bound of the history.
   * @returns the latest complete date, or null when the pair has no rows, starts late, or has a hole.
   */
  private pairLastSyncDate(from: string, to: string, yesterday: string): string | null {
    const { items, total } = this.repository.list({
      filter: { from_currency: from, to_currency: to },
      ranges: [{ column: 'date', gte: RATES_HISTORY_START, lte: yesterday }],
      sort: [{ column: 'date', order: 'desc' }],
      page: 1,
      size: 1,
    });
    const latest = items[0]?.date;
    if (!latest) return null;
    return total === daysBetween(RATES_HISTORY_START, latest) + 1 ? latest : null;
  }

  /**
   * Codes of the default currencies, in the user's priority order.
   * @returns default currency codes.
   */
  private defaultCodes(): string[] {
    return this.currencies
      .find({ default: true })
      .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0))
      .map((c) => c.code);
  }

  /** Not supported for rates: setting one rate on many dates and pairs is never meaningful. */
  protected get batchFields(): string[] {
    return [];
  }

  /**
   * Rejects the same currency on both sides and dates after today (local calendar date from the injected clock).
   * Format and unknown-currency errors are left to the field schemas.
   * @param row - parsed rate values.
   * @returns issues; empty when the rate is valid.
   */
  protected rowIssues(row: Record<string, unknown>): Issue[] {
    const issues: Issue[] = [];
    const { from_currency: from, to_currency: to, date } = row;
    if (typeof from === 'string' && from === to) {
      issues.push({ field: 'to_currency', message: errorSameCurrency(from) });
    }
    if (typeof date === 'string' && date > this.today()) {
      issues.push({ field: 'date', message: errorFutureDate(date) });
    }
    return issues;
  }
}

/**
 * Shifts a `YYYY-MM-DD` date by whole days.
 * @param date - calendar date.
 * @param days - days to add (negative to subtract).
 * @returns the shifted calendar date.
 */
function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Whole days from one `YYYY-MM-DD` date to another.
 * @param from - start date.
 * @param to - end date.
 * @returns `to - from` in days.
 */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/**
 * Absolute distance in days between two `YYYY-MM-DD` dates.
 * @param a - calendar date.
 * @param b - calendar date.
 * @returns whole days between them.
 */
function distance(a: string, b: string): number {
  return Math.abs(daysBetween(a, b));
}

/** Rates of one direction, sorted by date. */
type PairRates = { dates: string[]; rates: number[]; byDate: Map<string, number> };

/**
 * In-memory rates for many conversions: each direction is read once, on first use. Same rules as
 * `RateService.storedRate`: direct rate, then inverse, then the closest date (earlier first, direct on a tie).
 */
class RateTable implements RateLookup {
  private readonly pairs = new Map<string, PairRates>();

  constructor(
    private readonly read: (from: string, to: string) => { date: string; rate: number }[],
    private readonly yesterday: string,
  ) {}

  rate(from: string, to: string, date: string): StoredRate | null {
    if (from === to) return { rate: 1, exact: true };
    const day = date > this.yesterday ? this.yesterday : date;
    const direct = this.pair(from, to);
    const inverse = this.pair(to, from);
    const exact = direct.byDate.get(day);
    if (exact !== undefined) return { rate: exact, exact: true };
    const inverseExact = inverse.byDate.get(day);
    if (inverseExact !== undefined) return { rate: 1 / inverseExact, exact: true };
    for (const side of ['past', 'future'] as const) {
      const d = closest(direct, day, side);
      const i = closest(inverse, day, side);
      if (d !== undefined && (i === undefined || distance(direct.dates[d], day) <= distance(inverse.dates[i], day))) {
        return { rate: direct.rates[d], exact: false };
      }
      if (i !== undefined) return { rate: 1 / inverse.rates[i], exact: false };
    }
    return null;
  }

  private pair(from: string, to: string): PairRates {
    const key = `${from}:${to}`;
    let pair = this.pairs.get(key);
    if (!pair) {
      const rows = this.read(from, to).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
      pair = {
        dates: rows.map((r) => r.date),
        rates: rows.map((r) => r.rate),
        byDate: new Map(rows.map((r) => [r.date, r.rate])),
      };
      this.pairs.set(key, pair);
    }
    return pair;
  }
}

/**
 * Index of the date closest to `day` on one side of it.
 * @param pair - rates of one direction.
 * @param day - calendar date.
 * @param side - before (`past`) or after (`future`) the day.
 * @returns the index, or undefined when no date is on that side.
 */
function closest(pair: PairRates, day: string, side: 'past' | 'future'): number | undefined {
  let lo = 0;
  let hi = pair.dates.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pair.dates[mid] < day) lo = mid + 1;
    else hi = mid;
  }
  // `lo` is the first date >= day.
  if (side === 'past') return lo > 0 ? lo - 1 : undefined;
  return lo < pair.dates.length ? lo : undefined;
}
