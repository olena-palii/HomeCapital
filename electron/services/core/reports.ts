import { errorFormat, errorNotDefaultCurrency, errorRequired } from './errors';
import type { RateMatch } from '@db';
import type { Issue } from './errors';
import { isPartialYear, rangeIssues, wholeMonths, yearRangeIssues } from './periods';
import type { DateRange, MonthlyDateRange, YearRange } from './periods';

export type Difference = { diff: number; diff_percent: number };

export function percentage(part: number, base: number): number {
  return base === 0 ? 0 : (part / base) * 100;
}

export function shares(parts: number[]): (number | null)[] {
  const base = positiveSum(parts);
  return parts.map((part) => shareOf(part, base));
}

export function shareOf(part: number, base: number): number | null {
  return part < 0 ? null : percentage(part, base);
}

export function divide(value: number, divisor: number): number {
  return divisor === 0 ? 0 : value / divisor;
}

const FROM_ZERO_TO_ANOTHER_VALUE_PERCENT = 100;

export function compare(first: number, second: number): Difference {
  const diff = second - first;
  const fromZero = first === 0;
  if (fromZero) return { diff, diff_percent: diff === 0 ? 0 : FROM_ZERO_TO_ANOTHER_VALUE_PERCENT };
  return { diff, diff_percent: percentage(diff, first) };
}

export type Change = { amount: number; percent: number | null };

export function change(first: number, second: number): Change {
  const firstAboveZero = first > 0;
  return { amount: second - first, percent: firstAboveZero ? percentage(second - first, first) : null };
}

export function shareShift(first: number | null, second: number | null): number | null {
  return first === null || second === null ? null : second - first;
}

export function currencyIssues(currency: string, defaults: string[]): Issue[] {
  if (!currency) return [{ field: 'currency', message: errorRequired('currency') }];
  if (!defaults.includes(currency)) return [{ field: 'currency', message: errorNotDefaultCurrency(currency) }];
  return [];
}

function prefixedWithNestedOption(name: string, issues: Issue[]): Issue[] {
  return issues.map((i) => ({ ...i, field: i.field ? `${name}.${i.field}` : name }));
}

type Percent0To100 = number;

export type RateMatchCounts = {
  exact: number;
  nearest: number;
  cross: number;
  missing: number;
  exact_percent: Percent0To100;
};

export type UnconvertedSummary = { count: number; currencies: string[] };

export type TotalsBy = 'month' | 'year';

export function totalsKey(by: TotalsBy, date: string): string {
  return by === 'month' ? date.slice(0, 7) : date.slice(0, 4);
}

export function totalsKeyOf(by: TotalsBy, year: number, month1To12: number): string {
  return totalsKey(by, `${year}-${String(month1To12).padStart(2, '0')}-01`);
}

export type RateGroup = { rate_match: RateMatch; original_currency: string; count: number };

export function summarizeRateQuality(groupsByOriginalCurrencyAndRateMatch: RateGroup[]): {
  unconverted: UnconvertedSummary;
  rate_matches: RateMatchCounts;
} {
  const matches = { exact: 0, nearest: 0, cross: 0, missing: 0 };
  const missing = new Set<string>();
  for (const group of groupsByOriginalCurrencyAndRateMatch) {
    matches[group.rate_match] += group.count;
    if (group.rate_match === 'missing' && group.count > 0) missing.add(group.original_currency);
  }
  const all = matches.exact + matches.nearest + matches.cross + matches.missing;
  return {
    unconverted: { count: matches.missing, currencies: [...missing].sort((a, b) => a.localeCompare(b)) },
    rate_matches: { ...matches, exact_percent: percentage(matches.exact, all) },
  };
}

export type ReportPeriodOptions = DateRange & { currency: string };

export type ComparisonOptions = { currency: string; first: DateRange; second: DateRange };

export type ReportPeriodMeta = { period: DateRange; whole_months: MonthlyDateRange; is_partial: boolean };

export type YoyMetrics = {
  annualized_total: number | null;
  previous_year_total: number | null;
  yoy_percent: number | null;
};

export type Runway = { total_months: number; years: number; months: number };

export function periodReportIssues(options: ReportPeriodOptions, defaults: string[]): Issue[] {
  return [...currencyIssues(options.currency, defaults), ...rangeIssues(options)];
}

export function comparisonIssues(options: ComparisonOptions, defaults: string[]): Issue[] {
  return [
    ...currencyIssues(options.currency, defaults),
    ...prefixedWithNestedOption('first', rangeIssues(options.first ?? {})),
    ...prefixedWithNestedOption('second', rangeIssues(options.second ?? {})),
  ];
}

export function historyIssues(
  options: YearRange & { currency: string; current_period?: DateRange },
  defaults: string[],
): Issue[] {
  return [
    ...currencyIssues(options.currency, defaults),
    ...yearRangeIssues(options),
    ...(options.current_period !== undefined
      ? prefixedWithNestedOption('current_period', rangeIssues(options.current_period))
      : []),
  ];
}

const MAX_TOP_RECORDS = 50;

export function limitIssues(limit: number | undefined): Issue[] {
  if (limit === undefined || (Number.isInteger(limit) && limit >= 1 && limit <= MAX_TOP_RECORDS)) return [];
  return [{ field: 'limit', message: errorFormat('limit', limit, `a whole number from 1 to ${MAX_TOP_RECORDS}`) }];
}

export function reportPeriodMeta(period: DateRange): ReportPeriodMeta {
  const range = { from: period.from, to: period.to };
  return { period: range, whole_months: wholeMonths(range), is_partial: isPartialYear(range) };
}

const MONTHS_PER_YEAR = 12;

export function yoyWithRunRate(values: {
  total: number;
  wholeTotal: number;
  wholeMonths: number;
  isPartial: boolean;
  previousYearTotal: number;
}): YoyMetrics {
  const annualized_total = values.isPartial ? divide(values.wholeTotal, values.wholeMonths) * MONTHS_PER_YEAR : null;
  const previous_year_total = values.previousYearTotal > 0 ? values.previousYearTotal : null;
  const current = annualized_total ?? values.total;
  const yoy_percent =
    previous_year_total === null ? null : percentage(current - previous_year_total, previous_year_total);
  return { annualized_total, previous_year_total, yoy_percent };
}

export function foldTopN<T>(
  itemsSortedByCaller: T[],
  limit: number,
  toOther: (rest: T[]) => T,
): { items: T[]; folded: T[] } {
  const items = itemsSortedByCaller;
  if (limit < 1) return { items: [], folded: items };
  if (items.length <= limit) return { items, folded: [] };
  const folded = items.slice(limit - 1);
  return { items: [...items.slice(0, limit - 1), toOther(folded)], folded };
}

export function runwayFromMonthly(capital: number, monthlyExpenses: number): Runway | null {
  if (monthlyExpenses <= 0) return null;
  const total_months = capital > 0 ? Math.floor(capital / monthlyExpenses) : 0;
  return {
    total_months,
    years: Math.floor(total_months / MONTHS_PER_YEAR),
    months: total_months % MONTHS_PER_YEAR,
  };
}

export type FeeInstitution = { institution_id: number | null; institution: string; external: boolean };

const EXTERNAL_INSTITUTION = 'External';

const UNKNOWN_INSTITUTION = 'Unknown';

export function institutionOf(id: number, names: Map<number, string>): FeeInstitution {
  return { institution_id: id, institution: names.get(id) ?? '', external: false };
}

export function commissionInstitution(
  commission: { institution_id: number | null; account_id: number | null; external: boolean },
  names: Map<number, string>,
  institutionOfAccount: Map<number, number>,
): FeeInstitution {
  const id =
    commission.institution_id ??
    (commission.account_id === null ? null : (institutionOfAccount.get(commission.account_id) ?? null));
  if (id !== null) return institutionOf(id, names);
  if (commission.external) return { institution_id: null, institution: EXTERNAL_INSTITUTION, external: true };
  return { institution_id: null, institution: UNKNOWN_INSTITUTION, external: false };
}

export function institutionKey(institution: FeeInstitution): string {
  return institution.institution_id === null ? institution.institution : String(institution.institution_id);
}

export function positiveSum(amounts: number[]): number {
  return amounts.reduce((sum, amount) => sum + Math.max(0, amount), 0);
}

type YearAmount = { year: number; amount: number };

export function selectedYearGrowth(series: YearAmount[], selectedYear: number): number | null {
  const curr = series.find((p) => p.year === selectedYear);
  const prev = series.find((p) => p.year === selectedYear - 1);
  if (!curr || !prev || (prev.amount === 0 && curr.amount === 0)) return null;
  return compare(prev.amount, curr.amount).diff_percent;
}

export function flowGrowth(series: YearAmount[], selectedYear: number): number | null {
  const previous = series.find((p) => p.year === selectedYear - 1);
  return previous && previous.amount < 0 ? null : selectedYearGrowth(series, selectedYear);
}

export function balanceGrowth(series: YearAmount[], selectedYear: number): number | null {
  const previous = series.find((p) => p.year === selectedYear - 1);
  return previous && previous.amount <= 0 ? null : selectedYearGrowth(series, selectedYear);
}

export function mergeUnconverted(parts: UnconvertedSummary[]): UnconvertedSummary {
  return {
    count: parts.reduce((sum, part) => sum + part.count, 0),
    currencies: [...new Set(parts.flatMap((part) => part.currencies))].sort((a, b) => a.localeCompare(b)),
  };
}
