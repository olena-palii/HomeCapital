import { errorDateOrder, errorFormat, errorRequired, errorYearOrder } from './errors';
import type { Issue } from './errors';
import { DateField } from './fields';

/** Inclusive date range, `YYYY-MM-DD`. */
export type DateRange = { from: string; to: string };

/**
 * Shifts a `YYYY-MM-DD` date by whole days.
 * @param date - calendar date.
 * @param days - days to add (negative to subtract).
 * @returns the shifted calendar date.
 */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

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
export function monthEnd(date: string): string {
  const days = new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0).getDate();
  return `${date.slice(0, 7)}-${String(days).padStart(2, '0')}`;
}

/** Whether a range starts on the first day of a month and ends on the last day of one. */
export function isMonthAligned(range: DateRange): boolean {
  return range.from.endsWith('-01') && range.to === monthEnd(range.to);
}

/**
 * Whether a month starts inside a range.
 * @param month - the first day of the month, `YYYY-MM-01`.
 * @param range - the range.
 */
export function monthStartsIn(month: string, range: DateRange): boolean {
  return month >= range.from && month <= range.to;
}

/**
 * Whether a month is one of the whole months of a period.
 * @param month - the first day of the month, `YYYY-MM-01`.
 * @param whole - the whole months of the period, as `wholeMonths` gives them.
 * @returns every month when the period has no whole month, as its whole months are then the period itself.
 */
export function inWholeMonths(month: string, whole: DateRange): boolean {
  return !isMonthAligned(whole) || monthStartsIn(month, whole);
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
export function previousMonthEnd(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return month === 1 ? `${year - 1}-12-31` : monthEnd(`${year}-${String(month - 1).padStart(2, '0')}-01`);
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

/**
 * Checks one requested date: required, a real day.
 * @param fieldName - the option, such as `from` or `to`.
 * @param fieldValue - the requested date, possibly missing.
 * @param name - what messages call it; `date <fieldName>` by default.
 * @returns issues on that field.
 */
export function dateIssues(fieldName: string, fieldValue: string | undefined, name = `date ${fieldName}`): Issue[] {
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

/** Inclusive range of years. */
export type YearRange = { from: number; to: number };

/**
 * Every year of a range, both ends included.
 * @param range - inclusive range of years.
 * @returns the years, oldest first: `{ from: 2023, to: 2025 }` gives `[2023, 2024, 2025]`.
 */
export function yearsInRange(range: YearRange): number[] {
  return Array.from({ length: range.to - range.from + 1 }, (_, i) => range.from + i);
}

/**
 * Checks one year of a requested range: required, an integer.
 * @param fieldName - `from` or `to`.
 * @param fieldValue - the requested year, possibly missing.
 * @returns issues on that field.
 */
function yearIssues(fieldName: string, fieldValue: unknown): Issue[] {
  const name = `year ${fieldName}`;
  if (fieldValue === undefined || fieldValue === null) return [{ field: fieldName, message: errorRequired(name) }];
  if (!Number.isInteger(fieldValue)) return [{ field: fieldName, message: errorFormat(name, fieldValue, 'YYYY') }];
  return [];
}

/**
 * Checks a requested range of years: both years required integers, `from` not later than `to`.
 * @param range - requested range, possibly incomplete.
 * @returns issues on `from` and `to`.
 */
export function yearRangeIssues(range: Partial<YearRange>): Issue[] {
  const issues = [...yearIssues('from', range.from), ...yearIssues('to', range.to)];
  if (issues.length === 0 && range.from! > range.to!) {
    issues.push({ field: 'from', message: errorYearOrder });
  }
  return issues;
}

/**
 * The whole calendar year.
 * @param year - the year.
 * @returns `YYYY-01-01..YYYY-12-31`.
 */
export function yearBounds(year: number): DateRange {
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

/**
 * Whether a period ends before the end of the year it starts in.
 * @param period - non-empty range.
 * @returns true when `period.to` is before December 31 of the year of `period.from`.
 */
export function isPartialYear(period: DateRange): boolean {
  return period.to < `${period.from.slice(0, 4)}-12-31`;
}

/**
 * The calendar year before the year a period starts in.
 * @param period - non-empty range.
 * @returns the whole previous year: `2025-03-01..2026-02-28` gives `2024-01-01..2024-12-31`.
 */
export function previousCalendarYear(period: DateRange): DateRange {
  return yearBounds(Number(period.from.slice(0, 4)) - 1);
}

/**
 * The last whole months up to a day.
 * @param asOf - the day, `YYYY-MM-DD`.
 * @param count - how many months, at least 1.
 * @returns the months: ending on `asOf` when it is the last day of its month, otherwise on the last day of the month
 * before; `2026-04-15`, 12 gives `2025-04-01..2026-03-31`.
 */
export function trailingWholeMonths(asOf: string, count: number): MonthlyDateRange {
  const to = asOf === monthEnd(asOf) ? asOf : previousMonthEnd(asOf);
  const index = Number(to.slice(0, 4)) * 12 + Number(to.slice(5, 7)) - 1 - (count - 1);
  const from = `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-01`;
  return { from, to, months: count };
}
