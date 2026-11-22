import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { Repository, rateSyncs } from '@db';
import { addDays } from './core';
import type { DateRange } from './core';

export type RateSyncDto = InferSelectModel<typeof rateSyncs>;
export type RateSyncInsert = InferInsertModel<typeof rateSyncs>;

/** The last days of a pair's coverage asked for again with new days, so a rate the source published late is stored. */
export const TRAIL_OVERLAP_DAYS = 3;

/** Days the rates source answered a request for, per directed pair. */
export class RateCoverage {
  constructor(private readonly repository: Repository<RateSyncDto, RateSyncInsert>) {}

  /**
   * Whether the source was asked for every day from `from` to `to`.
   * @param base - currency converted from.
   * @param quote - currency converted to.
   * @param from - first day.
   * @param to - last day.
   * @returns true when one range of the pair holds every day.
   */
  covers(base: string, quote: string, from: string, to: string): boolean {
    return this.ranges(base, quote).some((r) => r.synced_from <= from && r.synced_to >= to);
  }

  /**
   * Ranges from `from` to `to` that the source was not asked for. A range that follows covered days starts with the
   * last `TRAIL_OVERLAP_DAYS` of them, but not before `from`; ranges that then touch or overlap are merged.
   * @param base - currency converted from.
   * @param quote - currency converted to.
   * @param from - first day needed.
   * @param to - last day needed.
   * @returns the ranges to fetch, in date order.
   */
  missing(base: string, quote: string, from: string, to: string): DateRange[] {
    const covered = this.ranges(base, quote).sort((a, b) => (a.synced_from < b.synced_from ? -1 : 1));
    const gaps: DateRange[] = [];
    let cursor = from;
    for (const range of covered) {
      if (range.synced_to < cursor) continue;
      if (range.synced_from > to) break;
      if (range.synced_from > cursor) gaps.push({ from: cursor, to: addDays(range.synced_from, -1) });
      cursor = addDays(range.synced_to, 1);
    }
    if (cursor <= to) gaps.push({ from: cursor, to });
    const out: DateRange[] = [];
    for (const gap of gaps) {
      const before = addDays(gap.from, -1);
      const trailed = this.covers(base, quote, before, before) ? addDays(gap.from, -TRAIL_OVERLAP_DAYS) : gap.from;
      const start = trailed < from ? from : trailed;
      const last = out[out.length - 1];
      if (last && start <= addDays(last.to, 1)) last.to = gap.to;
      else out.push({ from: start, to: gap.to });
    }
    return out;
  }

  /**
   * Adds a fetched range to the coverage of each pair `base → quote`.
   * @param base - currency converted from.
   * @param quotes - currencies converted to.
   * @param from - first day asked for.
   * @param to - last day asked for.
   */
  add(base: string, quotes: string[], from: string, to: string): void {
    for (const quote of quotes) {
      // Ranges that touch or overlap the new one become one range.
      const joined = this.ranges(base, quote).filter(
        (r) => r.synced_from <= addDays(to, 1) && r.synced_to >= addDays(from, -1),
      );
      const start = joined.reduce((min, r) => (r.synced_from < min ? r.synced_from : min), from);
      const end = joined.reduce((max, r) => (r.synced_to > max ? r.synced_to : max), to);
      if (joined.length > 0) this.repository.delete(joined.map((r) => r.id));
      this.repository.insertNew([
        { from_currency: base, to_currency: quote, synced_from: start, synced_to: end, origin: 'fetched' },
      ]);
    }
  }

  /**
   * Removes the range of a pair that holds `date`, so a sync asks for it again.
   * @param base - currency converted from.
   * @param quote - currency converted to.
   * @param date - the day.
   */
  forget(base: string, quote: string, date: string): void {
    const held = this.ranges(base, quote).filter((r) => r.synced_from <= date && r.synced_to >= date);
    if (held.length > 0) this.repository.delete(held.map((r) => r.id));
  }

  private ranges(base: string, quote: string): RateSyncDto[] {
    return this.repository.find({ from_currency: base, to_currency: quote });
  }
}
