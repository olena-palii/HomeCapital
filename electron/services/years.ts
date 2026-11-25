import type { ReadRepository } from '@db';
import { localDate, overlap, yearsInRange } from './core';
import type { DateRange } from './core';

/** A table read by its `date` column. */
type DatedTable = Pick<ReadRepository<{ date: string }>, 'min' | 'max'>;

/** A table whose records may be for a year other than the year of their date: taxes, by the year they were paid for. */
type YearedTable = Pick<ReadRepository<{ year: number | null }>, 'min' | 'max'>;

/** One year of the year list and its part inside the data range. */
export type YearPeriod = DateRange & { year: number };

/** Years shared by every page, across the dated records of every convertible table. Reads only. */
export class YearService {
  /**
   * @param tables - every convertible table, read by its `date`.
   * @param now - today = `localDate(now())`.
   * @param yearTables - the tables whose records name the year they are for, read by their `year`.
   */
  constructor(
    private readonly tables: DatedTable[],
    private readonly now: () => Date = () => new Date(),
    private readonly yearTables: YearedTable[] = [],
  ) {}

  /**
   * Every year from the earliest to the latest record across the tables, including years without records, each
   * with its calendar year narrowed to the data range: from the 1st of the month of the earliest record to today.
   * A year records are for (the year of a tax) is listed too, with its whole calendar year when it is before the
   * data range.
   * @returns the years, oldest first; with no records, the current year from January 1 to today.
   */
  list(): YearPeriod[] {
    const today = localDate(this.now());
    const bounds = this.bounds();
    if (!bounds) {
      const year = Number(today.slice(0, 4));
      return [{ year, from: `${year}-01-01`, to: today }];
    }
    const data = { from: `${bounds.first.slice(0, 7)}-01`, to: today };
    const named = this.yearTables.flatMap((t) => [t.min('year'), t.max('year')]).filter((year) => year !== null);
    const years = yearsInRange({
      from: Math.min(Number(bounds.first.slice(0, 4)), ...named),
      to: Math.max(Number(bounds.last.slice(0, 4)), ...named),
    });
    return years.map((year) => {
      const range = { from: `${year}-01-01`, to: `${year}-12-31` };
      return { year, ...(overlap(range, data) ?? range) };
    });
  }

  /**
   * Dates of the earliest and the latest record across the tables.
   * @returns both dates; `null` when there are no records.
   */
  private bounds(): { first: string; last: string } | null {
    const dates = this.tables
      .flatMap((t) => [t.min('date'), t.max('date')])
      .filter((date) => date !== null)
      .sort();
    return dates.length === 0 ? null : { first: dates[0], last: dates[dates.length - 1] };
  }
}
