import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { z } from 'zod';
import { origins } from '@db';
import type { currencies, FilterOptions, ListResult, Origin, RateMatch, rates, Repository, SortSpec } from '@db';
import { log } from '@logger';
import { OFFLINE_MESSAGE, isOnline } from './clients';
import type { FetchedRate, RatesClient } from './clients';
import { RateCoverage, TRAIL_OVERLAP_DAYS } from './rate-coverage';
import type { RateSyncDto, RateSyncInsert } from './rate-coverage';
import type { RateChange, RateLookup, RecordsSource, StoredRate } from './core';
import { SyncTracker } from './core/sync-tracker';
import { ImportService, CurrencyCodeField, PositiveNumberField, DateField, zodIssues, addDays } from './core';
import { errorDuplicate, errorSameCurrency, errorFutureDate, errorRateNotFound } from './core';
import type {
  BatchDeleteResult,
  CreateInputOf,
  DateRange,
  DuplicatePolicy,
  FieldsOf,
  FilterDtoOf,
  Issue,
  ListOptions,
  Result,
  Status,
  TableSelection,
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

/** How long a one-day fetch of `getRate` that succeeded but left its rate missing is not repeated. */
const MISSING_RETRY_MS = 60 * 60_000;

/** Outcome of `syncAll`: rows stored, and pairs whose fetch failed. */
export type SyncResult = { inserted: number; failed: { from: string; to: string; message: string }[] };

/** The stored rates of one currency, on either side of a pair. */
export type RateSummary = { count: number; first: string | null; last: string | null };

/** Whether a currency has every rate it needs, has them with missing days, or lacks a pair altogether. */
export type CurrencySyncStatus = 'synced' | 'outdated' | 'missing';

/** Sync state of every currency, and whether any rates are being downloaded. */
export type SyncStatus = {
  /** True while any rates are being downloaded. */
  syncing: boolean;
  /** Every currency of the catalog: default currencies in default order, then the others by code. */
  currencies: {
    code: string;
    /** null for a currency that needs no rates. */
    status: CurrencySyncStatus | null;
    /** True while rates of this currency are being downloaded. */
    syncing: boolean;
    /** Default currencies only: true when no rate to any other default currency is stored, in either direction. */
    noRates?: boolean;
  }[];
};

/** The filter of the rate list: the fields' filters, and the sources to keep (none: every source). */
export type RateFilter = FilterDtoOf<Fields> & { origin?: Origin[] };

type CurrencyRow = InferSelectModel<typeof currencies>;
type CurrencyInsert = InferInsertModel<typeof currencies>;

export class RateService extends ImportService<RateDto, RateInsert, Fields> {
  protected fields: Fields;
  protected onDuplicate: DuplicatePolicy = 'overwrite';
  /** Fetches that succeeded but still left their data missing: key -> time (ms) before which they are not repeated. */
  private readonly missingUntil = new Map<string, number>();
  /** Called after every write of rates, with the dates and pairs written. */
  private readonly rateListeners: ((changes: RateChange[]) => void)[] = [];
  /** Records whose dates and conversions decide which rates are needed. */
  private readonly records: RecordsSource[] = [];
  /** The sync in progress and the currencies being downloaded. */
  private readonly tracker = new SyncTracker<string>();
  /** Days the source was asked for, per pair. */
  private readonly coverage: RateCoverage;
  /** Set once the database of the service is closed: a download that ends after it writes nothing. */
  private stopped = false;
  protected searchColumns: RateField[] = ['date', 'from_currency', 'to_currency'];
  protected defaultSort: SortSpec<RateDto>[] = [
    { column: 'date', order: 'desc' },
    { column: 'from_currency', order: 'asc' },
    { column: 'to_currency', order: 'asc' },
  ];

  constructor(
    repository: Repository<RateDto, RateInsert>,
    protected readonly currencyRepository: Repository<CurrencyRow, CurrencyInsert>,
    syncs: Repository<RateSyncDto, RateSyncInsert>,
    private readonly client: RatesClient,
    now: () => Date,
  ) {
    super(repository, now);
    this.coverage = new RateCoverage(syncs);
    this.fields = fields(currencyRepository.find({}).map((c) => c.code));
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
   * Stops the downloads before the database of the service is closed, as a switch to another database does: a sync
   * or a download that is waiting ends without reading or writing the database, and none starts again.
   */
  stop(): void {
    this.stopped = true;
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
    if (this.stopped) return { ok: false, issues: [{ message: errorRateNotFound(base, quote, day) }] };
    const synced = this.exactRate(base, quote, day);
    if (synced !== null) return { ok: true, data: { rate: synced } };
    await this.fetchDay(base, quote, day);
    if (this.stopped) return { ok: false, issues: [{ message: errorRateNotFound(base, quote, day) }] };
    const targeted = this.exactRate(base, quote, day);
    if (targeted !== null) return { ok: true, data: { rate: targeted } };
    const nearest = this.nearestRate(base, quote, day);
    if (nearest !== null) return { ok: true, data: { rate: nearest } };
    return { ok: false, issues: [{ message: errorRateNotFound(base, quote, day) }] };
  }

  /**
   * Every currency with a stored rate, in either column: the Rates page filters by them.
   * @returns default currencies in default order, then the others A→Z; each once.
   */
  currencies(): string[] {
    const stored = new Set([
      ...this.repository.distinct(['from_currency']).map((r) => r.from_currency),
      ...this.repository.distinct(['to_currency']).map((r) => r.to_currency),
    ]);
    const defaults = this.defaultCodes().filter((code) => stored.has(code));
    return [...defaults, ...[...stored].filter((code) => !defaults.includes(code)).sort()];
  }

  /**
   * How many rates with the currency on either side are stored, and their earliest and latest date.
   * @param code - the currency.
   * @returns the count and the dates; 0 and no dates for a currency without rates and for an unknown code.
   */
  summary(code: string): RateSummary {
    const side = (column: 'from_currency' | 'to_currency') => {
      const end = (order: 'asc' | 'desc') =>
        this.repository.list({ filter: { [column]: code }, sort: [{ column: 'date', order }], page: 1, size: 1 });
      const { items, total } = end('asc');
      return { count: total, first: items[0]?.date ?? null, last: end('desc').items[0]?.date ?? null };
    };
    const sides = [side('from_currency'), side('to_currency')];
    const dates = (key: 'first' | 'last') => sides.map((s) => s[key]).filter((date) => date !== null);
    return {
      count: sides[0].count + sides[1].count,
      first: dates('first').sort()[0] ?? null,
      last: dates('last').sort().reverse()[0] ?? null,
    };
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
    for (const row of rows) this.coverage.forget(row.from_currency, row.to_currency, row.date);
    this.notifyRates(rows);
  }

  /**
   * Rate from stored rates only, never online. The same currency on both sides is 1; today and future dates use
   * yesterday's rate, and a missing rate falls back to the closest stored date, as in `getRate`. A pair without any
   * stored rate goes through the first default currency, in default order, with a rate to both currencies.
   * @param from - currency code to convert from.
   * @param to - currency code to convert to.
   * @param date - calendar date `YYYY-MM-DD`.
   * @returns the rate and how it was found, or null when none is stored.
   */
  storedRate(from: string, to: string, date: string): StoredRate | null {
    if (from === to) return { rate: 1, match: 'exact' };
    const yesterday = addDays(this.today(), -1);
    const day = date > yesterday ? yesterday : date;
    const pair = (a: string, b: string): StoredRate | null => {
      const rate = this.exactRate(a, b, day);
      if (rate !== null) return { rate, match: 'exact' };
      const nearest = this.nearestRate(a, b, day);
      return nearest === null ? null : { rate: nearest, match: 'nearest' };
    };
    return pair(from, to) ?? crossRate(from, to, this.defaultCodes(), pair);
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
      this.defaultCodes(),
    );
  }

  /**
   * Fetches rates that conversions lack: syncs the default pairs, then fetches the days of the other currencies that
   * the source was not asked for yet (see `fetchLacking`). Failures are left to later calls.
   * @param needs - rates that were missing or only found for a nearby date.
   */
  async ensure(needs: RateChange[]): Promise<void> {
    if (needs.length === 0) return;
    await this.syncAll();
    if (!this.stopped) await this.fetchLacking(needs);
  }

  /**
   * Fetches, per pair of a non-default currency into a default currency, the days its conversions lack that the
   * source was not asked for yet: one request per range from the pair's earliest to its latest such day. Each range
   * that succeeds is covered; a failure leaves the pair to a later call.
   * @param needs - rates that were missing or only found for a nearby date.
   */
  private async fetchLacking(needs: RateChange[]): Promise<void> {
    const defaults = this.defaultCodes();
    const yesterday = addDays(this.today(), -1);
    const spans = new Map<string, DateRange & { code: string; quote: string }>();
    for (const need of needs) {
      if (defaults.includes(need.from) || !defaults.includes(need.to) || this.asked(need, yesterday)) continue;
      const day = need.date > yesterday ? yesterday : need.date;
      const key = `${need.from}:${need.to}`;
      const span = spans.get(key);
      spans.set(key, {
        code: need.from,
        quote: need.to,
        from: span && span.from < day ? span.from : day,
        to: span && span.to > day ? span.to : day,
      });
    }
    const fetches = [...spans.values()].flatMap(({ code, quote, from, to }) =>
      this.coverage.missing(code, quote, from, to).map((range) => ({ code, quote, ...range })),
    );
    const syncing = fetches.map(({ code }) => code);
    this.tracker.start(syncing);
    try {
      for (const { code, quote, from, to } of fetches) {
        try {
          const fetched = await this.client.fetchRates(code, [quote], from, to);
          if (this.stopped) return;
          this.storeFetched(fetched);
          this.coverage.add(code, [quote], from, to);
        } catch {
          // The client's queue applies its waits after a failure; a later write or sync asks again.
        }
      }
    } finally {
      this.tracker.end(syncing);
    }
  }

  /**
   * Whether the source was already asked for the day of a conversion; today and later use yesterday.
   * @param need - the conversion's date and pair.
   * @param yesterday - last day with rates.
   * @returns true when the pair's coverage holds the day.
   */
  private asked(need: RateChange, yesterday: string): boolean {
    const day = need.date > yesterday ? yesterday : need.date;
    return this.coverage.covers(need.from, need.to, day, day);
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
    if (this.stopped) return;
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
   * Registers a listener called whenever a download starts or ends, that is when the set of syncing currencies
   * changes.
   * @param listener - called with no arguments; reads `syncStatus` itself.
   */
  onSyncChanged(listener: () => void): void {
    this.tracker.onChanged(listener);
  }

  /**
   * Whether any rates are being downloaded; cheaper than `syncStatus` for callers that only need this.
   * @returns true while a download runs.
   */
  isSyncing(): boolean {
    return this.tracker.isSyncing();
  }

  /**
   * Adds records whose dates and conversions decide which rates are needed.
   * @param source - a table of convertible records.
   */
  addRecordsSource(source: RecordsSource): void {
    this.records.push(source);
  }

  /**
   * First day the default pairs need rates for: 1 January of the year of the earliest record.
   * @returns calendar date `YYYY-MM-DD`, or null when there is no record.
   */
  private periodStart(): string | null {
    const earliest = this.records
      .map((r) => r.earliestDate())
      .reduce<string | null>((min, d) => (d !== null && (min === null || d < min) ? d : min), null);
    return earliest === null ? null : `${earliest.slice(0, 4)}-01-01`;
  }

  /**
   * Sync state of every currency of the catalog.
   * @returns the overall syncing flag and one entry per currency.
   */
  syncStatus(): SyncStatus {
    const codes = this.defaultCodes();
    const yesterday = addDays(this.today(), -1);
    const others = this.currencyRepository
      .find({ default: false })
      .map((c) => c.code)
      .sort();
    const defaults = codes.map((code) => {
      const pairs = codes.filter((c) => c !== code);
      const noRates = !pairs.some((to) => this.hasAnyRate(code, to));
      return {
        code,
        status: this.defaultStatus(code, pairs, yesterday),
        syncing: this.tracker.isSyncing(code),
        noRates,
      };
    });
    const matches = this.records.flatMap((r) => r.rateMatches());
    // A rate of another date counts as exact when the source was already asked for that day.
    const lacking = this.records
      .flatMap((r) => r.lackingRates())
      .filter((l) => !(l.match === 'nearest' && this.asked(l, yesterday)));
    return {
      syncing: this.tracker.isSyncing(),
      currencies: [
        ...defaults,
        ...others.map((code) => ({
          code,
          status: recordsStatus(
            matches.some((m) => m.currency === code),
            lacking.filter((l) => l.from === code).map((l) => l.match),
          ),
          syncing: this.tracker.isSyncing(code),
        })),
      ],
    };
  }

  /**
   * Sync status of a default currency from its pairs to the other default currencies.
   * @param code - the default currency.
   * @param others - the other default currencies.
   * @param yesterday - last day of the period.
   * @returns `synced` when every pair is complete, `missing` when a pair has no rate in either direction,
   * otherwise `outdated`.
   */
  private defaultStatus(code: string, others: string[], yesterday: string): CurrencySyncStatus {
    const start = this.periodStart();
    // No record, or only records of today: no day of the period has passed.
    if (start === null || start > yesterday) return 'synced';
    if (others.every((to) => this.pairComplete(code, to, yesterday, start))) return 'synced';
    return others.some((to) => !this.hasAnyRate(code, to)) ? 'missing' : 'outdated';
  }

  /**
   * Whether a directed pair needs nothing more over the period: it has a rate for every day, or it has a rate and the
   * source was asked for every day.
   * @param from - base currency code.
   * @param to - quote currency code.
   * @param yesterday - last day of the period.
   * @param start - first day of the period.
   * @returns true when the pair is complete.
   */
  private pairComplete(from: string, to: string, yesterday: string, start: string): boolean {
    if (this.pairLastSyncDate(from, to, yesterday, start) === yesterday) return true;
    return this.hasAnyRate(from, to) && this.coverage.covers(from, to, start, yesterday);
  }

  /**
   * Whether any rate of a pair is stored, in either direction.
   * @param a - currency code.
   * @param b - currency code.
   * @returns true when at least one rate is stored.
   */
  private hasAnyRate(a: string, b: string): boolean {
    const any = (from: string, to: string) =>
      this.repository.list({ filter: { from_currency: from, to_currency: to }, sort: [], page: 1, size: 1 }).items
        .length > 0;
    return any(a, b) || any(b, a);
  }

  /**
   * Fetches, for every directed default pair that is not complete over the period (see `periodStart`) up to
   * yesterday, the days the source was not asked for yet, and stores the dates that are missing. Stored rates are
   * never overwritten.
   * A call while a sync is running returns that sync's result instead of starting another.
   * @returns rows inserted and pairs that failed, each with its error message.
   */
  syncAll(): Promise<Result<SyncResult>> {
    return this.tracker.run(() => this.runSync());
  }

  /**
   * Deletes every stored rate with the currency on either side, whatever its source, forgets the days asked for, and
   * starts a sync in the background.
   * @param code - the currency.
   */
  resync(code: string): Status {
    const parsed = this.fields.from_currency.schema.safeParse(code);
    if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error).map(({ message }) => ({ message })) };
    if (!isOnline()) return { ok: false, issues: [{ message: OFFLINE_MESSAGE }] };
    // Syncing from here on, so the deleted and the fetched rates are announced together when the download ends.
    this.tracker.start([code]);
    try {
      const deleted = [
        ...this.repository.delete({ filter: { from_currency: code } }).deleted,
        ...this.repository.delete({ filter: { to_currency: code } }).deleted,
      ];
      this.coverage.clearCurrency(code);
      for (const key of this.missingUntil.keys()) {
        const [, base, quote] = key.split(':');
        if (base === code || quote === code) this.missingUntil.delete(key);
      }
      this.notifyRates(deleted);
    } catch (err) {
      this.tracker.end([code]);
      throw err;
    }
    void this.tracker
      .runAfter(() => this.runSync())
      .catch((err: unknown) => log.error(`Rates sync failed: ${String(err)}`))
      .finally(() => this.tracker.end([code]));
    return { ok: true };
  }

  /**
   * Body of `syncAll`; at most one runs at a time. After each pass the pairs are listed again, so pairs that became
   * needed meanwhile (a currency that became default, a record of an earlier year) are fetched by the same sync; a
   * pair is tried once per sync for a first day of the period. The rates of the other currencies come after the pairs,
   * and the pairs are listed once more after them.
   * @returns see `syncAll`.
   */
  private async runSync(): Promise<Result<SyncResult>> {
    const tried = new Set<string>();
    const syncing = new Set<string>();
    // Whether the rates of the other currencies were fetched since the last pass over the default pairs.
    let lackingFetched = false;
    let inserted = 0;
    const failed: SyncResult['failed'] = [];
    try {
      sync: for (;;) {
        if (this.stopped) break;
        const yesterday = addDays(this.today(), -1);
        const start = this.periodStart();
        const key = (from: string, to: string) => `${from}:${to}:${start}`;
        const pairs =
          start === null || start > yesterday
            ? []
            : this.pairsToSync(yesterday, start).filter(({ from, to }) => !tried.has(key(from, to)));
        if (start === null || pairs.length === 0) {
          if (lackingFetched) break;
          await this.fetchLacking(this.records.flatMap((r) => r.lackingRates()));
          lackingFetched = true;
          continue;
        }
        lackingFetched = false;
        const fresh = [...new Set(pairs.flatMap(({ from, to }) => [from, to]))].filter((c) => !syncing.has(c));
        for (const code of fresh) syncing.add(code);
        this.tracker.start(fresh);
        for (const { from, to } of pairs) {
          tried.add(key(from, to));
          for (const { fetch, cover } of this.pairRanges(from, to, start, yesterday)) {
            try {
              const fetched = await this.client.fetchRates(from, [to], fetch.from, fetch.to);
              if (this.stopped) break sync;
              inserted += this.storeFetched(fetched);
              this.coverage.add(from, [to], cover.from, cover.to);
            } catch (err) {
              failed.push({ from, to, message: err instanceof Error ? err.message : String(err) });
            }
          }
        }
      }
    } finally {
      this.tracker.end([...syncing]);
    }
    log.info(`Rates sync finished: ${inserted} rows inserted, ${failed.length} pairs failed`);
    return { ok: true, data: { inserted, failed } };
  }

  /**
   * Ranges a sync asks the source for, for one default pair, and the coverage each gives on success. A pair without
   * coverage is not asked for the days it has without a gap from the period start (a seeded or imported history):
   * it is asked from the day after them, with the trail overlap, and covers the whole period.
   * @param from - base currency code.
   * @param to - quote currency code.
   * @param start - first day of the period.
   * @param yesterday - last day of the period.
   * @returns each range to fetch with the range it covers.
   */
  private pairRanges(
    from: string,
    to: string,
    start: string,
    yesterday: string,
  ): { fetch: DateRange; cover: DateRange }[] {
    const missing = this.coverage.missing(from, to, start, yesterday);
    const whole = missing.length === 1 && missing[0].from === start && missing[0].to === yesterday;
    const known = whole ? this.gaplessUntil(from, to, start, yesterday) : null;
    if (known === null) return missing.map((range) => ({ fetch: range, cover: range }));
    const after = addDays(known, 1 - TRAIL_OVERLAP_DAYS);
    return [{ fetch: { from: after < start ? start : after, to: yesterday }, cover: { from: start, to: yesterday } }];
  }

  /**
   * Last day of a pair's rates that have no gap from the period start.
   * @param from - base currency code.
   * @param to - quote currency code.
   * @param start - first day of the period.
   * @param yesterday - last day of the period.
   * @returns the day, or null when the pair has no rate on the start day.
   */
  private gaplessUntil(from: string, to: string, start: string, yesterday: string): string | null {
    const dates = this.repository
      .list({
        filter: { from_currency: from, to_currency: to },
        ranges: [{ column: 'date', gte: start, lte: yesterday }],
        sort: [{ column: 'date', order: 'asc' }],
        page: 1,
        size: daysBetween(start, yesterday) + 1,
      })
      .items.map((r) => r.date);
    let day: string | null = null;
    for (const date of dates) {
      const next: string = day === null ? start : addDays(day, 1);
      if (date !== next) break;
      day = date;
    }
    return day;
  }

  /**
   * Directed default pairs that are not complete over the period.
   * @param yesterday - last day of the period.
   * @param start - first day of the period.
   * @returns the pairs, in default order.
   */
  private pairsToSync(yesterday: string, start: string): { from: string; to: string }[] {
    const codes = this.defaultCodes();
    return codes
      .flatMap((from) => codes.map((to) => ({ from, to })))
      .filter(({ from, to }) => from !== to && !this.pairComplete(from, to, yesterday, start))
      .filter(({ from, to }) => this.coverage.missing(from, to, start, yesterday).length > 0);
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
    const inserted = this.repository.insertNew(rows);
    this.notifyRates(inserted);
    return inserted.length;
  }

  /**
   * Latest date of a pair's rates within `[start, yesterday]`, but only when every day from the start
   * date up to that latest date has a row.
   * @param from - base currency code.
   * @param to - quote currency code.
   * @param yesterday - upper bound of the history.
   * @param start - first day of the history.
   * @returns the latest complete date, or null when the pair has no rows, starts late, or has a hole.
   */
  private pairLastSyncDate(from: string, to: string, yesterday: string, start: string): string | null {
    const { items, total } = this.repository.list({
      filter: { from_currency: from, to_currency: to },
      ranges: [{ column: 'date', gte: start, lte: yesterday }],
      sort: [{ column: 'date', order: 'desc' }],
      page: 1,
      size: 1,
    });
    const latest = items[0]?.date;
    if (!latest) return null;
    return total === daysBetween(start, latest) + 1 ? latest : null;
  }

  /**
   * Codes of the default currencies, in the user's priority order.
   * @returns default currency codes.
   */
  private defaultCodes(): string[] {
    return this.currencyRepository
      .find({ default: true })
      .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0))
      .map((c) => c.code);
  }

  /**
   * Lists rates; `origin` keeps only the rates of those sources.
   * @param options - filter, sort, and pagination.
   * @returns paginated result with totals.
   */
  override list(options: ListOptions<RateFilter, RateDto> = {}): ListResult<RateDto> {
    return super.list(options);
  }

  /**
   * Deletes the selected rates; a filter with `origin` reaches only the rates of those sources.
   * @param selection - explicit id list, or filter with optional `excludeIds`.
   * @returns `Result` with the number of rates deleted.
   */
  override batchDelete(selection: TableSelection<RateFilter, RateDto>): Result<BatchDeleteResult<RateDto>> {
    return super.batchDelete(selection);
  }

  /**
   * Exports the selected rates; a filter with `origin` reaches only the rates of those sources.
   * @param selection - explicit id list, or filter with optional `excludeIds` and sort.
   * @param columns - ordered column keys.
   * @returns header row plus one row per rate, or issues when the columns are invalid.
   */
  override export(selection: TableSelection<RateFilter, RateDto>, columns: RateField[]): Result<string[][]> {
    return super.export(selection, columns);
  }

  /**
   * Adds the `origin` filter to the filters of the fields; values that are not sources are ignored.
   * @param filter - the list filter.
   * @returns repository filter options.
   */
  protected override toRepoFilter(filter: RateFilter): FilterOptions<RateDto> {
    const repo = super.toRepoFilter(filter);
    const values = (filter?.origin ?? []).filter((o): o is Origin => origins.includes(o));
    if (values.length === 0) return repo;
    return { ...repo, oneOf: [...(repo.oneOf ?? []), { column: 'origin', values }] };
  }

  /** The source of a rate as an exported file names it, like the Rates page: `manual` is a rate the user entered. */
  private static readonly originNames: Record<Origin, string> = {
    manual: 'Entered',
    fetched: 'Fetched',
    imported: 'Imported',
    preloaded: 'Preloaded',
  };

  /**
   * Formats one export column: `origin` by its name, every other column as the base does.
   * @param column - export column name.
   * @returns formatter of that column's cell.
   */
  protected formatField(column: string): (row: Record<string, unknown>) => string {
    if (column !== 'origin') return super.formatField(column);
    return (row) => RateService.originNames[row.origin as Origin];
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

/**
 * Cross rate through the first default currency, in default order, with a rate on both steps.
 * @param from - currency code to convert from.
 * @param to - currency code to convert to.
 * @param defaults - default currency codes, in default order.
 * @param pair - direct, inverse, or nearest-date rate of one pair on the conversion's date.
 * @returns the product of both steps marked `cross`, or null when no default currency has both.
 */
function crossRate(
  from: string,
  to: string,
  defaults: string[],
  pair: (from: string, to: string) => StoredRate | null,
): StoredRate | null {
  for (const via of defaults) {
    if (via === from || via === to) continue;
    const first = pair(from, via);
    const second = first && pair(via, to);
    if (first && second) return { rate: first.rate * second.rate, match: 'cross' };
  }
  return null;
}

/**
 * Sync status of a non-default currency from how its records convert into the default currencies.
 * @param converted - whether the currency has conversions.
 * @param matches - rate matches of its conversions without the rate of their date that still count.
 * @returns null without conversions; `missing` with a cross rate or none; `outdated` with a nearest-date rate.
 */
function recordsStatus(converted: boolean, matches: RateMatch[]): CurrencySyncStatus | null {
  if (!converted) return null;
  if (matches.some((m) => m === 'cross' || m === 'missing')) return 'missing';
  return matches.includes('nearest') ? 'outdated' : 'synced';
}

/** Rates of one direction, sorted by date. */
type PairRates = { dates: string[]; rates: number[]; byDate: Map<string, number> };

/**
 * In-memory rates for many conversions: each direction is read once, on first use. Same rules as
 * `RateService.storedRate`: direct rate, then inverse, then the closest date (earlier first, direct on a tie), then a
 * cross rate through a default currency.
 */
class RateTable implements RateLookup {
  private readonly pairs = new Map<string, PairRates>();

  constructor(
    private readonly read: (from: string, to: string) => { date: string; rate: number }[],
    private readonly yesterday: string,
    private readonly defaults: string[],
  ) {}

  rate(from: string, to: string, date: string): StoredRate | null {
    if (from === to) return { rate: 1, match: 'exact' };
    const day = date > this.yesterday ? this.yesterday : date;
    const pair = (a: string, b: string) => this.pairRate(a, b, day);
    return pair(from, to) ?? crossRate(from, to, this.defaults, pair);
  }

  /**
   * Rate of one pair on one day: direct, then inverse, then the closest date (earlier first, direct on a tie).
   * @param from - currency code to convert from.
   * @param to - currency code to convert to.
   * @param day - calendar date, not later than yesterday.
   * @returns the rate, or null when the pair has no rate on any date.
   */
  private pairRate(from: string, to: string, day: string): StoredRate | null {
    const direct = this.pair(from, to);
    const inverse = this.pair(to, from);
    const exact = direct.byDate.get(day);
    if (exact !== undefined) return { rate: exact, match: 'exact' };
    const inverseExact = inverse.byDate.get(day);
    if (inverseExact !== undefined) return { rate: 1 / inverseExact, match: 'exact' };
    for (const side of ['past', 'future'] as const) {
      const d = closest(direct, day, side);
      const i = closest(inverse, day, side);
      if (d !== undefined && (i === undefined || distance(direct.dates[d], day) <= distance(inverse.dates[i], day))) {
        return { rate: direct.rates[d], match: 'nearest' };
      }
      if (i !== undefined) return { rate: 1 / inverse.rates[i], match: 'nearest' };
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
