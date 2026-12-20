import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { Repository, rateSyncs } from '@db';
import { Coverage } from './core/coverage';
import type { DateRange } from './core';

export { TRAIL_OVERLAP_DAYS } from './core/coverage';

export type RateSyncDto = InferSelectModel<typeof rateSyncs>;
export type RateSyncInsert = InferInsertModel<typeof rateSyncs>;

type DirectedPair = { base: string; quote: string };

export class RateCoverage {
  private readonly coverage: Coverage<DirectedPair>;

  constructor(private readonly repository: Repository<RateSyncDto, RateSyncInsert>) {
    this.coverage = new Coverage<DirectedPair>({
      ranges: ({ base, quote }) => repository.find({ from_currency: base, to_currency: quote }),
      insert: ({ base, quote }, from, to) =>
        void repository.insertNew([
          { from_currency: base, to_currency: quote, synced_from: from, synced_to: to, origin: 'fetched' },
        ]),
      delete: (ids) => void repository.delete(ids),
    });
  }

  covers(base: string, quote: string, from: string, to: string): boolean {
    return this.coverage.covers({ base, quote }, from, to);
  }

  missing(base: string, quote: string, from: string, to: string): DateRange[] {
    return this.coverage.missing({ base, quote }, from, to);
  }

  add(base: string, quotes: string[], from: string, to: string): void {
    for (const quote of quotes) this.coverage.add({ base, quote }, from, to);
  }

  forget(base: string, quote: string, date: string): void {
    this.coverage.forget({ base, quote }, date);
  }

  clearCurrency(code: string): void {
    const held = [...this.repository.find({ from_currency: code }), ...this.repository.find({ to_currency: code })];
    if (held.length > 0) this.repository.delete(held.map((range) => range.id));
  }
}
