import { addDays } from './periods';
import type { DateRange } from './periods';

export const TRAIL_OVERLAP_DAYS = 3;

export type CoveredRange = { id: number; synced_from: string; synced_to: string };

export interface CoverageStore<K> {
  ranges(owner: K): CoveredRange[];
  insert(owner: K, from: string, to: string): void;
  delete(ids: number[]): void;
}

export class Coverage<K> {
  constructor(private readonly store: CoverageStore<K>) {}

  covers(owner: K, from: string, to: string): boolean {
    return this.store.ranges(owner).some((r) => r.synced_from <= from && r.synced_to >= to);
  }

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
      const followsCoveredDays = this.covers(owner, before, before);
      const trailed = followsCoveredDays ? addDays(gap.from, -TRAIL_OVERLAP_DAYS) : gap.from;
      const start = trailed < from ? from : trailed;
      const last = out[out.length - 1];
      const touchesOrOverlapsLast = last && start <= addDays(last.to, 1);
      if (touchesOrOverlapsLast) last.to = gap.to;
      else out.push({ from: start, to: gap.to });
    }
    return out;
  }

  add(owner: K, from: string, to: string): void {
    const touchingOrOverlapping = this.store
      .ranges(owner)
      .filter((r) => r.synced_from <= addDays(to, 1) && r.synced_to >= addDays(from, -1));
    const start = touchingOrOverlapping.reduce((min, r) => (r.synced_from < min ? r.synced_from : min), from);
    const end = touchingOrOverlapping.reduce((max, r) => (r.synced_to > max ? r.synced_to : max), to);
    if (touchingOrOverlapping.length > 0) this.store.delete(touchingOrOverlapping.map((r) => r.id));
    this.store.insert(owner, start, end);
  }

  forget(owner: K, date: string): void {
    const held = this.store.ranges(owner).filter((r) => r.synced_from <= date && r.synced_to >= date);
    if (held.length > 0) this.store.delete(held.map((r) => r.id));
  }

  clear(owner: K): void {
    const held = this.store.ranges(owner);
    if (held.length > 0) this.store.delete(held.map((r) => r.id));
  }
}
