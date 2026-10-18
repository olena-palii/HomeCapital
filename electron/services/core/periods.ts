import type { ReadRepository } from '@db';
import { errorDateOrder, errorRequired } from './errors';
import type { Issue } from './errors';
import { DateField } from './fields';
import { localDate } from './formats';

/** Inclusive date range, `YYYY-MM-DD`. */
export type DateRange = { from: string; to: string };

/** Range with the number of months it is averaged over. */
export type MonthlyDateRange = DateRange & { months: number };

/**
 * First day of the month of a date.
 * @param date - `YYYY-MM-DD`.
 * @returns `YYYY-MM-01`.
 */
function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/**
 * Last day of the month of a date.
 * @param date - `YYYY-MM-DD`.
 * @returns `YYYY-MM-DD` of the month's last day.
 */
function monthEnd(date: string): string {
  const days = new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0).getDate();
  return `${date.slice(0, 7)}-${String(days).padStart(2, '0')}`;
}

/**
 * First day of the month after the month of a date, across years.
 * @param date - `YYYY-MM-DD`.
 * @returns `YYYY-MM-01`: `2025-06-15` gives `2025-07-01`, `2025-12-20` gives `2026-01-01`.
 */
function nextMonthStart(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`;
}

/**
 * Last day of the month before the month of a date, across years.
 * @param date - `YYYY-MM-DD`.
 * @returns `YYYY-MM-DD`: `2025-12-20` gives `2025-11-30`, `2026-01-10` gives `2025-12-31`.
 */
function previousMonthEnd(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return month === 1 ? `${year - 1}-12-31` : monthEnd(`${year}-${String(month - 1).padStart(2, '0')}-01`);
}

/**
 * Months that hold data: from the 1st of the first record's month to the last day of the last record's month,
 * not later than today. The first and the last month count as whole; the current month ends today.
 * @param first - date of the first record.
 * @param last - date of the last record.
 * @param today - today's date.
 * @returns the range of those months.
 */
export function dataMonths(first: string, last: string, today: string): DateRange {
  const end = monthEnd(last);
  return { from: monthStart(first), to: end < today ? end : today };
}

/**
 * Dates two ranges share.
 * @param a - one range.
 * @param b - another range.
 * @returns the shared range, or `null` when they share no date.
 */
export function overlap(a: DateRange, b: DateRange): DateRange | null {
  const from = a.from > b.from ? a.from : b.from;
  const to = a.to < b.to ? a.to : b.to;
  return from <= to ? { from, to } : null;
}

/**
 * Number of calendar months a range touches.
 * @param period - non-empty range.
 * @returns at least 1.
 */
export function monthsTouched(period: DateRange): number {
  const index = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
  return index(period.to) - index(period.from) + 1;
}

/**
 * Narrows a range to the whole calendar months inside it.
 * A start that is not a 1st moves to the 1st of the next month; an end that is not a month's last day moves to the
 * last day of the previous month: `2025-06-15..2025-12-20` becomes `2025-07-01..2025-11-30`, 5 months.
 * @param period - non-empty range.
 * @returns the whole months and their count; without a whole month, the range as is and the months it touches.
 */
export function wholeMonths(period: DateRange): MonthlyDateRange {
  const from = period.from === monthStart(period.from) ? period.from : nextMonthStart(period.from);
  const to = period.to === monthEnd(period.to) ? period.to : previousMonthEnd(period.to);
  const whole = from <= to ? { from, to } : period;
  return { ...whole, months: monthsTouched(whole) };
}

/** Data months and years of one table of dated records (see `dataMonths`). */
export class DataPeriods<TRow extends { date: string }> {
  /**
   * @param rows - the records, read by their `date`.
   * @param now - today = `localDate(now())`.
   */
  constructor(
    private readonly rows: ReadRepository<TRow>,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * The part of a requested range inside the data months.
   * @param range - requested range.
   * @returns that part, or `null` when there are no records or the range shares no date with them.
   */
  within(range: DateRange): DateRange | null {
    const data = this.dataMonths();
    return data && overlap(range, data);
  }

  /**
   * Years that have records.
   * @returns the years, oldest first; `[]` when there are no records.
   */
  years(): number[] {
    return this.rows.years('date');
  }

  /**
   * Every year that has records, oldest first, with the part of it inside the data months.
   * @returns years and their ranges.
   */
  yearPeriods(): { year: number; period: DateRange }[] {
    const data = this.dataMonths();
    return this.years().map((year) => {
      const range = { from: `${year}-01-01`, to: `${year}-12-31` };
      return { year, period: (data && overlap(range, data)) ?? range };
    });
  }

  /**
   * The data months of the records.
   * @returns their range, or `null` when there are no records.
   */
  private dataMonths(): DateRange | null {
    const first = this.rows.min('date');
    const last = this.rows.max('date');
    if (first === null || last === null) return null;
    return dataMonths(first, last, localDate(this.now()));
  }
}

/**
 * Checks one date of a requested range: required, a real day.
 * @param fieldName - `from` or `to`.
 * @param fieldValue - the requested date, possibly missing.
 * @returns issues on that field.
 */
function dateIssues(fieldName: string, fieldValue: string | undefined): Issue[] {
  const name = `date ${fieldName}`;
  if (!fieldValue) return [{ field: fieldName, message: errorRequired(name) }];
  const parsed = new DateField(name).schema.safeParse(fieldValue);
  return parsed.success ? [] : parsed.error.issues.map((i) => ({ field: fieldName, message: i.message }));
}

/**
 * Checks a requested date range: both dates required real days, `from` not later than `to`.
 * @param range - requested range, possibly incomplete.
 * @returns issues on `from` and `to`.
 */
export function rangeIssues(range: Partial<DateRange>): Issue[] {
  const issues = [...dateIssues('from', range.from), ...dateIssues('to', range.to)];
  if (issues.length === 0 && range.from! > range.to!) {
    issues.push({ field: 'from', message: errorDateOrder });
  }
  return issues;
}
