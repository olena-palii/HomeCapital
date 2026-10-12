import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { z } from 'zod';
import type { currencies, rates, Repository, SortSpec } from '@db';
import { RATES_HISTORY_START } from '../config';
import { log } from '@logger';
import type { FetchedRate, RatesClient } from './clients';
import { ImportService, CurrencyCodeField, PositiveNumberField, DateField, zodIssues } from './core';
import {
  errorDuplicate,
  errorSameCurrency,
  errorFutureDate,
  errorBatchUpdateNotSupported,
  errorRateNotFound,
} from './core';
import type {
  CreateInputOf,
  DuplicatePolicy,
  FieldsOf,
  FilterDtoOf,
  Issue,
  Result,
  TableSelection,
  UpdateResult,
} from './core';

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
    private readonly now: () => Date,
  ) {
    super(repository);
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
    const yesterday = addDays(localDate(this.now()), -1);
    const day = date > yesterday ? yesterday : date;
    const stored = this.storedRate(base, quote, day);
    if (stored !== null) return { ok: true, data: { rate: stored } };
    await this.syncAll();
    const synced = this.storedRate(base, quote, day);
    if (synced !== null) return { ok: true, data: { rate: synced } };
    await this.fetchDay(base, quote, day);
    const targeted = this.storedRate(base, quote, day);
    if (targeted !== null) return { ok: true, data: { rate: targeted } };
    const nearest = this.nearestRate(base, quote, day);
    if (nearest !== null) return { ok: true, data: { rate: nearest } };
    return { ok: false, issues: [{ message: errorRateNotFound(base, quote, day) }] };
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
    if (this.storedRate(base, quote, day) === null) this.markMissing(missingKey);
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
  private storedRate(from: string, to: string, date: string): number | null {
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
    const yesterday = addDays(localDate(this.now()), -1);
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
    const yesterday = addDays(localDate(this.now()), -1);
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
    return this.repository.insert(rows).inserted.length;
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

  /**
   * Not supported for rates: setting one rate on many dates and pairs is never meaningful.
   * @param selection - ignored.
   * @param patch - ignored.
   * @returns an issue; nothing is changed.
   */
  batchUpdate(
    selection: TableSelection<FilterDtoOf<Fields>, RateDto>,
    patch: Partial<CreateInputOf<Fields>>,
  ): Result<UpdateResult> {
    void selection;
    void patch;
    return { ok: false, issues: [{ message: errorBatchUpdateNotSupported }] };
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
    if (typeof date === 'string' && date > localDate(this.now())) {
      issues.push({ field: 'date', message: errorFutureDate(date) });
    }
    return issues;
  }
}

/**
 * Formats a moment as the local calendar date `YYYY-MM-DD`.
 * @param d - moment in time.
 * @returns local date string.
 */
function localDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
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
