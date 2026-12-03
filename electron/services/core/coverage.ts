import { addDays } from './periods';
import type { DateRange } from './periods';

/** The last days of a coverage asked for again with new days, so a value the source published late is stored. */
export const TRAIL_OVERLAP_DAYS = 3;

/** A stored range of days a source answered a request for. */
export type CoveredRange = { id: number; synced_from: string; synced_to: string };

/** Where the ranges of each owner (a pair of currencies, a stock) are kept. */
export interface CoverageStore<K> {
  /** The stored ranges of an owner; they neither touch nor overlap. */
  ranges(owner: K): CoveredRange[];
  /** Stores a range of an owner. */
  insert(owner: K, from: string, to: string): void;
  /** Deletes stored ranges by id. */
  delete(ids: number[]): void;
}

/** Days an online source answered a request for, per owner. */
export class Coverage<K> {
  constructor(private readonly store: CoverageStore<K>) {}

  /**
   * Whether the source was asked for every day from `from` to `to`.
   * @param owner - whose days.
   * @param from - first day.
   * @param to - last day.
   * @returns true when one range of the owner holds every day.
   */
  covers(owner: K, from: string, to: string): boolean {
    return this.store.ranges(owner).some((r) => r.synced_from <= from && r.synced_to >= to);
  }

  /**
   * Ranges from `from` to `to` that the source was not asked for. A range that follows covered days starts with the
   * last `TRAIL_OVERLAP_DAYS` of them, but not before `from`; ranges that then touch or overlap are merged.
   * @param owner - whose days.
   * @param from - first day needed.
   * @param to - last day needed.
   * @returns the ranges to fetch, in date order.
   */
  missing(owner: K, from: string, to: string): DateRange[] {
    const covered = this.store.ranges(owner).sort((a, b) => (a.synced_from < b.synced_from ? -1 : 1));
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
      const trailed = this.covers(owner, before, before) ? addDays(gap.from, -TRAIL_OVERLAP_DAYS) : gap.from;
      const start = trailed < from ? from : trailed;
      const last = out[out.length - 1];
      if (last && start <= addDays(last.to, 1)) last.to = gap.to;
      else out.push({ from: start, to: gap.to });
    }
    return out;
  }

  /**
   * Adds a fetched range to the coverage of an owner; ranges that touch or overlap the new one become one range.
   * @param owner - whose days.
   * @param from - first day asked for.
   * @param to - last day asked for.
   */
  add(owner: K, from: string, to: string): void {
    const joined = this.store
      .ranges(owner)
      .filter((r) => r.synced_from <= addDays(to, 1) && r.synced_to >= addDays(from, -1));
    const start = joined.reduce((min, r) => (r.synced_from < min ? r.synced_from : min), from);
    const end = joined.reduce((max, r) => (r.synced_to > max ? r.synced_to : max), to);
    if (joined.length > 0) this.store.delete(joined.map((r) => r.id));
    this.store.insert(owner, start, end);
  }

  /**
   * Removes the range of an owner that holds `date`, so a sync asks for it again.
   * @param owner - whose days.
   * @param date - the day.
   */
  forget(owner: K, date: string): void {
    const held = this.store.ranges(owner).filter((r) => r.synced_from <= date && r.synced_to >= date);
    if (held.length > 0) this.store.delete(held.map((r) => r.id));
  }

  /**
   * Removes every range of an owner, so a sync asks for all its days again.
   * @param owner - whose days.
   */
  clear(owner: K): void {
    const held = this.store.ranges(owner);
    if (held.length > 0) this.store.delete(held.map((r) => r.id));
  }
}
