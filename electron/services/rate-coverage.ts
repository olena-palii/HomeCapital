import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { Repository, rateSyncs } from '@db';
import { Coverage } from './core/coverage';
import type { DateRange } from './core';

export { TRAIL_OVERLAP_DAYS } from './core/coverage';

export type RateSyncDto = InferSelectModel<typeof rateSyncs>;
export type RateSyncInsert = InferInsertModel<typeof rateSyncs>;

/** A directed pair of currencies. */
type Pair = { base: string; quote: string };

/** Days the rates source answered a request for, per directed pair. */
export class RateCoverage {
  private readonly coverage: Coverage<Pair>;

  constructor(private readonly repository: Repository<RateSyncDto, RateSyncInsert>) {
    this.coverage = new Coverage<Pair>({
      ranges: ({ base, quote }) => repository.find({ from_currency: base, to_currency: quote }),
      insert: ({ base, quote }, from, to) =>
        void repository.insertNew([
          { from_currency: base, to_currency: quote, synced_from: from, synced_to: to, origin: 'fetched' },
        ]),
      delete: (ids) => void repository.delete(ids),
    });
  }

  /**
   * Whether the source was asked for every day from `from` to `to`.
   * @param base - currency converted from.
   * @param quote - currency converted to.
   * @param from - first day.
   * @param to - last day.
   * @returns true when one range of the pair holds every day.
   */
  covers(base: string, quote: string, from: string, to: string): boolean {
    return this.coverage.covers({ base, quote }, from, to);
  }

  /**
   * Ranges from `from` to `to` that the source was not asked for, each starting with the trail overlap of the covered
   * days before it.
   * @param base - currency converted from.
   * @param quote - currency converted to.
   * @param from - first day needed.
   * @param to - last day needed.
   * @returns the ranges to fetch, in date order.
   */
  missing(base: string, quote: string, from: string, to: string): DateRange[] {
    return this.coverage.missing({ base, quote }, from, to);
  }

  /**
   * Adds a fetched range to the coverage of each pair `base → quote`.
   * @param base - currency converted from.
   * @param quotes - currencies converted to.
   * @param from - first day asked for.
   * @param to - last day asked for.
   */
  add(base: string, quotes: string[], from: string, to: string): void {
    for (const quote of quotes) this.coverage.add({ base, quote }, from, to);
  }

  /**
   * Removes the range of a pair that holds `date`, so a sync asks for it again.
   * @param base - currency converted from.
   * @param quote - currency converted to.
   * @param date - the day.
   */
  forget(base: string, quote: string, date: string): void {
    this.coverage.forget({ base, quote }, date);
  }

  /**
   * Removes every range of every pair with the currency on either side, so a sync asks for all their days again.
   * @param code - the currency.
   */
  clearCurrency(code: string): void {
    const held = [...this.repository.find({ from_currency: code }), ...this.repository.find({ to_currency: code })];
    if (held.length > 0) this.repository.delete(held.map((range) => range.id));
  }
}
