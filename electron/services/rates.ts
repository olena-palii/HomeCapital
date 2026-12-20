import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { z } from 'zod';
import { origins } from '@db';
import type { currencies, FilterOptions, ListResult, Origin, RateMatch, rates, Repository, SortSpec } from '@db';
import { log } from '@logger';
import { OFFLINE_MESSAGE, isOnline } from './clients';
import type { FetchedRate, RatesClient } from './clients';
import { RateCoverage, TRAIL_OVERLAP_DAYS } from './rate-coverage';
import type { RateSyncDto, RateSyncInsert } from './rate-coverage';
import type { LackingRate, RateChange, RateLookup, RecordsSource, StoredRate } from './core';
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

const MISSING_RETRY_MS = 60 * 60_000;

export type SyncResult = { inserted: number; failed: { from: string; to: string; message: string }[] };

export type RateSummary = { count: number; first: string | null; last: string | null };

export type CurrencySyncStatus = 'synced' | 'outdated' | 'missing';

export type SyncStatus = {
  syncing: boolean;
  currencies: {
    code: string;
    status: CurrencySyncStatus | null;
    syncing: boolean;
    noRates?: boolean;
  }[];
};

export type RateFilter = FilterDtoOf<Fields> & { origin?: Origin[] };

type CurrencyRow = InferSelectModel<typeof currencies>;
type CurrencyInsert = InferInsertModel<typeof currencies>;

export class RateService extends ImportService<RateDto, RateInsert, Fields> {
  protected fields: Fields;
  protected onDuplicate: DuplicatePolicy = 'overwrite';
  private readonly missingUntil = new Map<string, number>();
  private readonly rateListeners: ((changes: RateChange[]) => void)[] = [];
  private readonly records: RecordsSource[] = [];
  private readonly tracker = new SyncTracker<string>();
  private readonly coverage: RateCoverage;
  private databaseClosed = false;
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

  stop(): void {
    this.databaseClosed = true;
  }

  async getRate(from: string, to: string, date: string): Promise<Result<{ rate: number }>> {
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
    const day = atMostYesterday(date, yesterday);
    const stored = this.exactRate(base, quote, day);
    if (stored !== null) return { ok: true, data: { rate: stored } };
    await this.syncAll();
    if (this.databaseClosed) return { ok: false, issues: [{ message: errorRateNotFound(base, quote, day) }] };
    const synced = this.exactRate(base, quote, day);
    if (synced !== null) return { ok: true, data: { rate: synced } };
    await this.fetchDay(base, quote, day);
    if (this.databaseClosed) return { ok: false, issues: [{ message: errorRateNotFound(base, quote, day) }] };
    const targeted = this.exactRate(base, quote, day);
    if (targeted !== null) return { ok: true, data: { rate: targeted } };
    const nearest = this.nearestRate(base, quote, day);
    if (nearest !== null) return { ok: true, data: { rate: nearest } };
    return { ok: false, issues: [{ message: errorRateNotFound(base, quote, day) }] };
  }

  currencies(): string[] {
    const stored = new Set([
      ...this.repository.distinct(['from_currency']).map((r) => r.from_currency),
      ...this.repository.distinct(['to_currency']).map((r) => r.to_currency),
    ]);
    const defaults = this.defaultCodes().filter((code) => stored.has(code));
    return [...defaults, ...[...stored].filter((code) => !defaults.includes(code)).sort()];
  }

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

  onRatesChanged(listener: (changes: RateChange[]) => void): void {
    this.rateListeners.push(listener);
  }

  private notifyRates(rows: Pick<RateDto, 'date' | 'from_currency' | 'to_currency'>[]): void {
    if (rows.length === 0) return;
    const today = this.today();
    const yesterday = addDays(today, -1);
    const todayConvertsWith = (date: string) => date === yesterday;
    const changes = rows.flatMap((r) => {
      const change = { date: r.date, from: r.from_currency, to: r.to_currency };
      return todayConvertsWith(r.date) ? [change, { ...change, date: today }] : [change];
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

  storedRate(from: string, to: string, date: string): StoredRate | null {
    if (from === to) return { rate: 1, match: 'exact' };
    const yesterday = addDays(this.today(), -1);
    const day = atMostYesterday(date, yesterday);
    const pair = (a: string, b: string): StoredRate | null => {
      const rate = this.exactRate(a, b, day);
      if (rate !== null) return { rate, match: 'exact' };
      const nearest = this.nearestRate(a, b, day);
      return nearest === null ? null : { rate: nearest, match: 'nearest' };
    };
    return pair(from, to) ?? crossRate(from, to, this.defaultCodes(), pair);
  }

  storedRates(readPerCurrencyPairOnce: boolean): RateLookup {
    if (!readPerCurrencyPairOnce) return { rate: (from, to, date) => this.storedRate(from, to, date) };
    return new RateTable(
      (from, to) => this.repository.find({ from_currency: from, to_currency: to }),
      addDays(this.today(), -1),
      this.defaultCodes(),
    );
  }

  async ensure(needs: RateChange[]): Promise<void> {
    if (needs.length === 0) return;
    await this.syncAll();
    if (!this.databaseClosed) await this.fetchLacking(needs);
  }

  private async fetchLacking(needs: RateChange[]): Promise<void> {
    const defaults = this.defaultCodes();
    const yesterday = addDays(this.today(), -1);
    const spans = new Map<string, DateRange & { code: string; quote: string }>();
    for (const need of needs) {
      if (defaults.includes(need.from) || !defaults.includes(need.to) || this.asked(need, yesterday)) continue;
      const day = atMostYesterday(need.date, yesterday);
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
          if (this.databaseClosed) return;
          this.storeFetched(fetched);
          this.coverage.add(code, [quote], from, to);
        } catch {
          continue;
        }
      }
    } finally {
      this.tracker.end(syncing);
    }
  }

  private asked(need: RateChange, yesterday: string): boolean {
    const day = atMostYesterday(need.date, yesterday);
    return this.coverage.covers(need.from, need.to, day, day);
  }

  private async fetchDay(base: string, quote: string, day: string): Promise<void> {
    const missingKey = `day:${base}:${quote}:${day}`;
    if (this.recentlyMissing(missingKey)) return;
    const quotes = [...new Set([...this.defaultCodes(), quote])].filter((c) => c !== base);
    let fetched: FetchedRate[];
    try {
      fetched = await this.client.fetchRates(base, quotes, day, day);
    } catch {
      return;
    }
    if (this.databaseClosed) return;
    this.storeFetched(fetched);
    if (this.exactRate(base, quote, day) === null) this.markMissing(missingKey);
  }

  private nearestRate(base: string, quote: string, day: string): number | null {
    for (const side of ['past', 'future'] as const) {
      const direct = this.closestRow(base, quote, day, side);
      const inverse = this.closestRow(quote, base, day, side);
      const directAtLeastAsClose =
        direct !== undefined && (!inverse || distance(direct.date, day) <= distance(inverse.date, day));
      if (directAtLeastAsClose) return direct.rate;
      if (inverse) return 1 / inverse.rate;
    }
    return null;
  }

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

  private exactRate(from: string, to: string, date: string): number | null {
    const direct = this.repository.find({ date, from_currency: from, to_currency: to })[0];
    if (direct) return direct.rate;
    const inverse = this.repository.find({ date, from_currency: to, to_currency: from })[0];
    return inverse ? 1 / inverse.rate : null;
  }

  onSyncChanged(listener: () => void): void {
    this.tracker.onChanged(listener);
  }

  isSyncing(): boolean {
    return this.tracker.isSyncing();
  }

  addRecordsSource(source: RecordsSource): void {
    this.records.push(source);
  }

  private periodStart(): string | null {
    const earliest = this.records
      .map((r) => r.earliestDate())
      .reduce<string | null>((min, d) => (d !== null && (min === null || d < min) ? d : min), null);
    return earliest === null ? null : `${earliest.slice(0, 4)}-01-01`;
  }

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
    const countsAsExact = (l: LackingRate) => l.match === 'nearest' && this.asked(l, yesterday);
    const lacking = this.records.flatMap((r) => r.lackingRates()).filter((l) => !countsAsExact(l));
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

  private defaultStatus(code: string, others: string[], yesterday: string): CurrencySyncStatus {
    const start = this.periodStart();
    const periodNotBegun = start === null || start > yesterday;
    if (periodNotBegun) return 'synced';
    if (others.every((to) => this.pairComplete(code, to, yesterday, start))) return 'synced';
    return others.some((to) => !this.hasAnyRate(code, to)) ? 'missing' : 'outdated';
  }

  private pairComplete(from: string, to: string, yesterday: string, start: string): boolean {
    if (this.pairLastSyncDate(from, to, yesterday, start) === yesterday) return true;
    return this.hasAnyRate(from, to) && this.coverage.covers(from, to, start, yesterday);
  }

  private hasAnyRate(a: string, b: string): boolean {
    const any = (from: string, to: string) =>
      this.repository.list({ filter: { from_currency: from, to_currency: to }, sort: [], page: 1, size: 1 }).items
        .length > 0;
    return any(a, b) || any(b, a);
  }

  syncAll(): Promise<Result<SyncResult>> {
    return this.tracker.run(() => this.runSync());
  }

  resync(code: string): Status {
    const parsed = this.fields.from_currency.schema.safeParse(code);
    if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error).map(({ message }) => ({ message })) };
    if (!isOnline()) return { ok: false, issues: [{ message: OFFLINE_MESSAGE }] };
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

  private async runSync(): Promise<Result<SyncResult>> {
    const tried = new Set<string>();
    const syncing = new Set<string>();
    let fetchedOthersSinceLastPairPass = false;
    let inserted = 0;
    const failed: SyncResult['failed'] = [];
    try {
      sync: for (;;) {
        if (this.databaseClosed) break;
        const yesterday = addDays(this.today(), -1);
        const start = this.periodStart();
        const key = (from: string, to: string) => `${from}:${to}:${start}`;
        const pairs =
          start === null || start > yesterday
            ? []
            : this.pairsToSync(yesterday, start).filter(({ from, to }) => !tried.has(key(from, to)));
        if (start === null || pairs.length === 0) {
          if (fetchedOthersSinceLastPairPass) break;
          await this.fetchLacking(this.records.flatMap((r) => r.lackingRates()));
          fetchedOthersSinceLastPairPass = true;
          continue;
        }
        fetchedOthersSinceLastPairPass = false;
        const fresh = [...new Set(pairs.flatMap(({ from, to }) => [from, to]))].filter((c) => !syncing.has(c));
        for (const code of fresh) syncing.add(code);
        this.tracker.start(fresh);
        for (const { from, to } of pairs) {
          tried.add(key(from, to));
          for (const { fetch, cover } of this.pairRanges(from, to, start, yesterday)) {
            try {
              const fetched = await this.client.fetchRates(from, [to], fetch.from, fetch.to);
              if (this.databaseClosed) break sync;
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

  private pairsToSync(yesterday: string, start: string): { from: string; to: string }[] {
    const codes = this.defaultCodes();
    return codes
      .flatMap((from) => codes.map((to) => ({ from, to })))
      .filter(({ from, to }) => from !== to && !this.pairComplete(from, to, yesterday, start))
      .filter(({ from, to }) => this.coverage.missing(from, to, start, yesterday).length > 0);
  }

  private recentlyMissing(key: string): boolean {
    return (this.missingUntil.get(key) ?? 0) > this.now().getTime();
  }

  private markMissing(key: string): void {
    this.missingUntil.set(key, this.now().getTime() + MISSING_RETRY_MS);
  }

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

  private defaultCodes(): string[] {
    return this.currencyRepository
      .find({ default: true })
      .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0))
      .map((c) => c.code);
  }

  override list(options: ListOptions<RateFilter, RateDto> = {}): ListResult<RateDto> {
    return super.list(options);
  }

  override batchDelete(selection: TableSelection<RateFilter, RateDto>): Result<BatchDeleteResult<RateDto>> {
    return super.batchDelete(selection);
  }

  override export(selection: TableSelection<RateFilter, RateDto>, columns: RateField[]): Result<string[][]> {
    return super.export(selection, columns);
  }

  protected override toRepoFilter(filter: RateFilter): FilterOptions<RateDto> {
    const repo = super.toRepoFilter(filter);
    const values = (filter?.origin ?? []).filter((o): o is Origin => origins.includes(o));
    if (values.length === 0) return repo;
    return { ...repo, oneOf: [...(repo.oneOf ?? []), { column: 'origin', values }] };
  }

  private static readonly originNames: Record<Origin, string> = {
    manual: 'Entered',
    fetched: 'Fetched',
    imported: 'Imported',
    preloaded: 'Preloaded',
  };

  protected formatField(column: string): (row: Record<string, unknown>) => string {
    if (column !== 'origin') return super.formatField(column);
    return (row) => RateService.originNames[row.origin as Origin];
  }

  protected get batchFields(): string[] {
    return [];
  }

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

function atMostYesterday(date: string, yesterday: string): string {
  return date > yesterday ? yesterday : date;
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function distance(a: string, b: string): number {
  return Math.abs(daysBetween(a, b));
}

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

function recordsStatus(converted: boolean, matches: RateMatch[]): CurrencySyncStatus | null {
  if (!converted) return null;
  if (matches.some((m) => m === 'cross' || m === 'missing')) return 'missing';
  return matches.includes('nearest') ? 'outdated' : 'synced';
}

type PairRates = { dates: string[]; rates: number[]; byDate: Map<string, number> };

class RateTable implements RateLookup {
  private readonly pairs = new Map<string, PairRates>();

  constructor(
    private readonly read: (from: string, to: string) => { date: string; rate: number }[],
    private readonly yesterday: string,
    private readonly defaults: string[],
  ) {}

  rate(from: string, to: string, date: string): StoredRate | null {
    if (from === to) return { rate: 1, match: 'exact' };
    const day = atMostYesterday(date, this.yesterday);
    const pair = (a: string, b: string) => this.pairRate(a, b, day);
    return pair(from, to) ?? crossRate(from, to, this.defaults, pair);
  }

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

function closest(pair: PairRates, day: string, side: 'past' | 'future'): number | undefined {
  let lo = 0;
  let hi = pair.dates.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pair.dates[mid] < day) lo = mid + 1;
    else hi = mid;
  }
  const firstOnOrAfter = lo;
  if (side === 'past') return firstOnOrAfter > 0 ? firstOnOrAfter - 1 : undefined;
  return firstOnOrAfter < pair.dates.length ? firstOnOrAfter : undefined;
}
