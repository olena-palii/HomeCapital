import { errorDateOrder, errorFormat, errorRequired, errorYearOrder } from './errors';
import type { Issue } from './errors';
import { DateField } from './fields';

export type DateRange = { from: string; to: string };

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export type MonthlyDateRange = DateRange & { months: number };

function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

export function monthEnd(date: string): string {
  const days = new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0).getDate();
  return `${date.slice(0, 7)}-${String(days).padStart(2, '0')}`;
}

export function isMonthAligned(range: DateRange): boolean {
  return range.from.endsWith('-01') && range.to === monthEnd(range.to);
}

export function monthStartsIn(firstOfMonth: string, range: DateRange): boolean {
  return firstOfMonth >= range.from && firstOfMonth <= range.to;
}

export function inWholeMonths(firstOfMonth: string, wholeMonthsOfPeriod: DateRange): boolean {
  const periodHasNoWholeMonth = !isMonthAligned(wholeMonthsOfPeriod);
  return periodHasNoWholeMonth || monthStartsIn(firstOfMonth, wholeMonthsOfPeriod);
}

function nextMonthStart(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`;
}

export function previousMonthEnd(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return month === 1 ? `${year - 1}-12-31` : monthEnd(`${year}-${String(month - 1).padStart(2, '0')}-01`);
}

export function overlap(a: DateRange, b: DateRange): DateRange | null {
  const from = a.from > b.from ? a.from : b.from;
  const to = a.to < b.to ? a.to : b.to;
  return from <= to ? { from, to } : null;
}

export function monthsTouched(period: DateRange): number {
  const index = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
  return index(period.to) - index(period.from) + 1;
}

export function wholeMonths(period: DateRange): MonthlyDateRange {
  const from = period.from === monthStart(period.from) ? period.from : nextMonthStart(period.from);
  const to = period.to === monthEnd(period.to) ? period.to : previousMonthEnd(period.to);
  const hasWholeMonth = from <= to;
  const whole = hasWholeMonth ? { from, to } : period;
  return { ...whole, months: monthsTouched(whole) };
}

export function dateIssues(
  fieldName: string,
  fieldValue: string | undefined,
  nameInMessages = `date ${fieldName}`,
): Issue[] {
  if (!fieldValue) return [{ field: fieldName, message: errorRequired(nameInMessages) }];
  const parsed = new DateField(nameInMessages).schema.safeParse(fieldValue);
  return parsed.success ? [] : parsed.error.issues.map((i) => ({ field: fieldName, message: i.message }));
}

export function rangeIssues(range: Partial<DateRange>): Issue[] {
  const issues = [...dateIssues('from', range.from), ...dateIssues('to', range.to)];
  if (issues.length === 0 && range.from! > range.to!) {
    issues.push({ field: 'from', message: errorDateOrder });
  }
  return issues;
}

export type YearRange = { from: number; to: number };

export function yearsInRange(range: YearRange): number[] {
  return Array.from({ length: range.to - range.from + 1 }, (_, i) => range.from + i);
}

function yearIssues(fieldName: string, fieldValue: unknown): Issue[] {
  const name = `year ${fieldName}`;
  if (fieldValue === undefined || fieldValue === null) return [{ field: fieldName, message: errorRequired(name) }];
  if (!Number.isInteger(fieldValue)) return [{ field: fieldName, message: errorFormat(name, fieldValue, 'YYYY') }];
  return [];
}

export function yearRangeIssues(range: Partial<YearRange>): Issue[] {
  const issues = [...yearIssues('from', range.from), ...yearIssues('to', range.to)];
  if (issues.length === 0 && range.from! > range.to!) {
    issues.push({ field: 'from', message: errorYearOrder });
  }
  return issues;
}

export function yearBounds(year: number): DateRange {
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

export function isPartialYear(period: DateRange): boolean {
  return period.to < `${period.from.slice(0, 4)}-12-31`;
}

export function previousCalendarYear(period: DateRange): DateRange {
  return yearBounds(Number(period.from.slice(0, 4)) - 1);
}

export function trailingWholeMonths(asOf: string, count: number): MonthlyDateRange {
  const asOfIsMonthEnd = asOf === monthEnd(asOf);
  const to = asOfIsMonthEnd ? asOf : previousMonthEnd(asOf);
  const index = Number(to.slice(0, 4)) * 12 + Number(to.slice(5, 7)) - 1 - (count - 1);
  const from = `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-01`;
  return { from, to, months: count };
}
