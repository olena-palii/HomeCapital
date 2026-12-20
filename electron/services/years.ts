import type { ReadRepository } from '@db';
import { localDate, overlap, yearsInRange } from './core';
import type { DateRange } from './core';

type DatedTable = Pick<ReadRepository<{ date: string }>, 'min' | 'max'>;

type TableOfRecordsForAYear = Pick<ReadRepository<{ year: number | null }>, 'min' | 'max'>;

export type YearPeriod = DateRange & { year: number };

export class YearService {
  constructor(
    private readonly tables: DatedTable[],
    private readonly now: () => Date = () => new Date(),
    private readonly yearTables: TableOfRecordsForAYear[] = [],
  ) {}

  list(): YearPeriod[] {
    const today = localDate(this.now());
    const bounds = this.bounds();
    if (!bounds) {
      const year = Number(today.slice(0, 4));
      return [{ year, from: `${year}-01-01`, to: today }];
    }
    const dataRange = { from: `${bounds.first.slice(0, 7)}-01`, to: today };
    const yearsRecordsAreFor = this.yearTables
      .flatMap((t) => [t.min('year'), t.max('year')])
      .filter((year) => year !== null);
    const years = yearsInRange({
      from: Math.min(Number(bounds.first.slice(0, 4)), ...yearsRecordsAreFor),
      to: Math.max(Number(bounds.last.slice(0, 4)), ...yearsRecordsAreFor),
    });
    return years.map((year) => {
      const calendarYear = { from: `${year}-01-01`, to: `${year}-12-31` };
      return { year, ...(overlap(calendarYear, dataRange) ?? calendarYear) };
    });
  }

  private bounds(): { first: string; last: string } | null {
    const dates = this.tables
      .flatMap((t) => [t.min('date'), t.max('date')])
      .filter((date) => date !== null)
      .sort();
    return dates.length === 0 ? null : { first: dates[0], last: dates[dates.length - 1] };
  }
}
