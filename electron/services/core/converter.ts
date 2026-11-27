import type { RateMatch, Repository } from '@db';

/** Source rows refreshed per step, so id lists stay within SQLite's limits. */
const CHUNK_SIZE = 500;

/** A row of a `<source>_converted` table. */
export type ConvertedRow = {
  id: number;
  source_id: number;
  date: string;
  original_amount: number;
  original_currency: string;
  currency: string;
  amount: number | null;
  rate_match: RateMatch;
};

export type ConvertedInsert = Omit<ConvertedRow, 'id' | 'amount'> & Partial<Pick<ConvertedRow, 'id' | 'amount'>>;

/** Source columns the converter reads. */
export type ConvertibleRow = { id: number; date: string; original_amount: number; original_currency: string };

/** A rate that was added, changed, or deleted. */
export type RateChange = { date: string; from: string; to: string };

/** Rate of one conversion and how it was found. */
export type StoredRate = { rate: number; match: Exclude<RateMatch, 'missing'> };

/** Rates for a run of conversions; built for one run, since it may hold rates in memory. */
export interface RateLookup {
  rate(from: string, to: string, date: string): StoredRate | null;
}

/** Stored rates, read without going online. */
export interface StoredRates {
  /**
   * @param bulk - true for a run of many conversions: rates are then read per currency pair, once.
   * @returns a lookup of stored rates.
   */
  storedRates(bulk: boolean): RateLookup;
}

/** Conversions in one run above which rates are read per currency pair instead of per conversion. */
const BULK_SIZE = 50;

/**
 * Keeps one `<source>_converted` table up to date: one row per source row and default currency.
 * Reads stored rates only, so every call is synchronous.
 */
export class Converter {
  constructor(
    private readonly converted: Repository<ConvertedRow, ConvertedInsert>,
    private readonly source: Repository<ConvertibleRow, unknown>,
    private readonly rates: StoredRates,
    private readonly defaults: () => string[],
    /** The codes whose amounts are never converted: a source row in one of them has no converted row. */
    private readonly unconverted: () => readonly string[] = () => [],
  ) {}

  /**
   * Rewrites the converted rows of the given source rows for every default currency.
   * @param rows - source rows, as just written.
   * @returns the rates the written rows lacked: those converted by the nearest-date rate, a cross rate, or not at all.
   */
  refresh(rows: ConvertibleRow[]): RateChange[] {
    const currencies = this.defaults();
    const kept = new Set(this.unconverted());
    const rates = this.rates.storedRates(rows.length * currencies.length > BULK_SIZE);
    const lacking: RateChange[] = [];
    for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
      const part = rows.slice(i, i + CHUNK_SIZE);
      const converted = part
        .filter((row) => !kept.has(row.original_currency))
        .flatMap((row) => currencies.map((currency) => this.convert(rates, row, currency)));
      // Every converted row of these source rows goes, so rows in currencies that are no longer default go too. Then
      // the rows are written anew: `replace` rather than `insert`, since nothing is left to conflict and `insert`
      // would look up its unique key first.
      this.converted.delete({ oneOf: [{ column: 'source_id', values: part.map((row) => row.id) }] });
      this.converted.replace(converted);
      for (const c of converted) {
        if (c.rate_match !== 'exact') lacking.push({ date: c.date, from: c.original_currency, to: c.currency });
      }
    }
    return lacking;
  }

  /**
   * Adds rows in a currency that has just become default, for the source rows that have none in it yet.
   * Rows kept from an earlier time the currency was default stay as they are; rate changes kept them current.
   * @param code - the new default currency.
   */
  onDefaultAdded(code: string): void {
    const covered = new Set(this.converted.find({ currency: code }).map((r) => r.source_id));
    const kept = new Set(this.unconverted());
    const missing = this.source.find({}).filter((r) => !covered.has(r.id) && !kept.has(r.original_currency));
    const rates = this.rates.storedRates(missing.length > BULK_SIZE);
    this.converted.replace(missing.map((row) => this.convert(rates, row, code)));
  }

  /**
   * Recomputes every row converted through a cross rate or not at all: the default currencies a cross rate may go
   * through, and their order, have changed.
   */
  onDefaultsChanged(): void {
    this.rewrite(this.withoutDirectRate());
  }

  /**
   * Recomputes converted rows a rate change may affect: rows of the changed pair, in either direction, on a changed
   * date, plus rows of that pair that used the nearest-date rate; and, whatever pair changed, every row converted
   * through a cross rate or not at all, since a rate of another pair may be one of their steps.
   * @param changes - rates that were added, changed, or deleted.
   */
  onRatesChanged(changes: RateChange[]): void {
    if (changes.length === 0) return;
    const stored = new Set(
      this.converted.distinct(['original_currency', 'currency']).map((r) => `${r.original_currency}:${r.currency}`),
    );
    const datesByPair = new Map<string, Set<string>>();
    for (const { date, from, to } of changes) {
      for (const [a, b] of [
        [from, to],
        [to, from],
      ]) {
        const key = `${a}:${b}`;
        if (!stored.has(key)) continue;
        datesByPair.set(key, (datesByPair.get(key) ?? new Set()).add(date));
      }
    }
    const rows = new Map<number, ConvertedRow>();
    for (const [key, dates] of datesByPair) {
      const [from, to] = key.split(':');
      for (const row of this.affectedRows(from, to, [...dates])) rows.set(row.id, row);
    }
    for (const row of this.withoutDirectRate()) rows.set(row.id, row);
    this.rewrite([...rows.values()]);
  }

  /**
   * Converted rows found through a cross rate or not found at all.
   * @returns the rows, each once.
   */
  private withoutDirectRate(): ConvertedRow[] {
    return [...this.converted.find({ rate_match: 'cross' }), ...this.converted.find({ rate_match: 'missing' })];
  }

  /**
   * Converted rows of one pair that a rate change on the given dates may affect: rows on those dates, and rows that
   * used the nearest-date rate.
   * @param from - original currency.
   * @param to - converted currency.
   * @param dates - dates whose rate changed.
   * @returns the rows, each once.
   */
  private affectedRows(from: string, to: string, dates: string[]): ConvertedRow[] {
    const pair = { original_currency: from, currency: to };
    const rows = [...this.converted.find({ ...pair, rate_match: 'nearest' })];
    for (let i = 0; i < dates.length; i += CHUNK_SIZE) {
      rows.push(
        ...this.converted.export({
          selection: {
            filter: { ...pair, rate_match: 'exact' },
            oneOf: [{ column: 'date', values: dates.slice(i, i + CHUNK_SIZE) }],
          },
          sort: [],
        }),
      );
    }
    return rows;
  }

  /**
   * Recomputes the amount of each converted row from its stored copy of the source values, and writes back the
   * rows whose amount or rate match changed.
   * @param rows - converted rows to recompute.
   */
  private rewrite(rows: ConvertedRow[]): void {
    const rates = this.rates.storedRates(rows.length > BULK_SIZE);
    const changed = rows
      .map((row) => ({ before: row, after: this.convert(rates, { ...row, id: row.source_id }, row.currency) }))
      .filter(({ before, after }) => before.amount !== after.amount || before.rate_match !== after.rate_match);
    this.converted.replace(changed.map((c) => c.after));
  }

  /**
   * Converts one source row into one currency.
   * @param rates - stored rates of this run.
   * @param row - source row.
   * @param currency - target currency code.
   * @returns the converted row; `amount` is null when no rate is stored.
   */
  private convert(rates: RateLookup, row: ConvertibleRow, currency: string): ConvertedInsert {
    const found = rates.rate(row.original_currency, currency, row.date);
    return {
      source_id: row.id,
      date: row.date,
      original_amount: row.original_amount,
      original_currency: row.original_currency,
      currency,
      amount: found ? row.original_amount * found.rate : null,
      rate_match: found ? found.match : 'missing',
    };
  }
}
