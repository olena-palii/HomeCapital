import { errorFormat, errorNotDefaultCurrency, errorRequired } from './errors';
import type { RateMatch } from '@db';
import type { Issue } from './errors';
import { isPartialYear, rangeIssues, wholeMonths, yearRangeIssues } from './periods';
import type { DateRange, MonthlyDateRange, YearRange } from './periods';

/** Difference between two values and its percentage. */
export type Difference = { diff: number; diff_percent: number };

/**
 * Percentage `part` is of `base`.
 * @param part - the part.
 * @param base - the whole.
 * @returns not rounded; 0 when `base` is 0.
 */
export function percentage(part: number, base: number): number {
  return base === 0 ? 0 : (part / base) * 100;
}

/**
 * The shares of the parts of a whole that may hold refunds: a share is counted among what is above zero.
 * @param parts - the amounts of the parts, each with its sign.
 * @returns per part, its percentage of the sum of the positive parts, not rounded; `null` for a part below zero,
 * which has no share; 0 when no part is above zero.
 */
export function shares(parts: number[]): (number | null)[] {
  const base = parts.reduce((sum, part) => (part > 0 ? sum + part : sum), 0);
  return parts.map((part) => (part < 0 ? null : percentage(part, base)));
}

/**
 * The share of one part of a whole whose positive parts add up to `base`.
 * @param part - the amount of the part, with its sign.
 * @param base - the sum of the positive parts.
 * @returns its percentage of `base`, not rounded; `null` for a part below zero; 0 when `base` is 0.
 */
export function shareOf(part: number, base: number): number | null {
  return part < 0 ? null : percentage(part, base);
}

/**
 * Value divided by a divisor, such as a number of months.
 * @param value - the value.
 * @param divisor - the divisor.
 * @returns not rounded; 0 when `divisor` is 0.
 */
export function divide(value: number, divisor: number): number {
  return divisor === 0 ? 0 : value / divisor;
}

/**
 * Change from a first value to a second one.
 * @param first - the base value.
 * @param second - the compared value.
 * @returns `diff = second - first` and its percentage of `first`; a change from 0 to another value is 100%, and from 0
 * to 0 is 0%.
 */
export function compare(first: number, second: number): Difference {
  const diff = second - first;
  if (first === 0) return { diff, diff_percent: diff === 0 ? 0 : 100 };
  return { diff, diff_percent: percentage(diff, first) };
}

/** A change from a first value to a second one: its amount, and its percent of the first. */
export type Change = { amount: number; percent: number | null };

/**
 * Change from a first value to a second one.
 * @param first - the base value.
 * @param second - the compared value.
 * @returns `amount = second - first` and its percentage of `first`; the percent is `null` when `first` is not above 0.
 */
export function change(first: number, second: number): Change {
  return { amount: second - first, percent: first > 0 ? percentage(second - first, first) : null };
}

/**
 * The shift of a share from a first side to a second one.
 * @param first - the share of the first side.
 * @param second - the share of the second side.
 * @returns `second - first` in percentage points; `null` when either share is `null`.
 */
export function shareShift(first: number | null, second: number | null): number | null {
  return first === null || second === null ? null : second - first;
}

/**
 * Checks a report currency.
 * @param currency - currency code.
 * @param defaults - codes of the default currencies.
 * @returns issues on `currency`; empty for a default currency.
 */
export function currencyIssues(currency: string, defaults: string[]): Issue[] {
  if (!currency) return [{ field: 'currency', message: errorRequired('currency') }];
  if (!defaults.includes(currency)) return [{ field: 'currency', message: errorNotDefaultCurrency(currency) }];
  return [];
}

/**
 * Issues of a nested option, named after it: `date_from` of `first` becomes `first.date_from`.
 * @param name - option name.
 * @param issues - its issues.
 * @returns the issues with prefixed fields.
 */
export function prefixed(name: string, issues: Issue[]): Issue[] {
  return issues.map((i) => ({ ...i, field: i.field ? `${name}.${i.field}` : name }));
}

/** How the amounts of a report were converted: by the rate of their date, of the nearest date, a cross rate, or not. */
export type RateMatchCounts = {
  exact: number;
  nearest: number;
  cross: number;
  missing: number;
  /** Percentage of all the records that used an exact-day rate (0..100). */
  exact_percent: number;
};

/** The records without a rate into the report currency: how many, and their currencies A to Z. */
export type UnconvertedSummary = { count: number; currencies: string[] };

/** How `totalsBy` of a report splits a period: by month (`YYYY-MM` keys) or by year (`YYYY`). */
export type TotalsBy = 'month' | 'year';

/**
 * The key of `totalsBy` of a day.
 * @param by - by month or by year.
 * @param date - a day `YYYY-MM-DD`.
 * @returns `YYYY-MM` by month, `YYYY` by year.
 */
export function totalsKey(by: TotalsBy, date: string): string {
  return by === 'month' ? date.slice(0, 7) : date.slice(0, 4);
}

/**
 * The key of `totalsBy` of a month.
 * @param by - by month or by year.
 * @param year - the year.
 * @param month - the month, 1..12.
 */
export function totalsKeyOf(by: TotalsBy, year: number, month: number): string {
  return totalsKey(by, `${year}-${String(month).padStart(2, '0')}-01`);
}

/** One group of a sum by original currency and rate match. */
export type RateGroup = { rate_match: RateMatch; original_currency: string; count: number };

/**
 * The rate quality of the records of a report.
 * @param groups - the groups of one `ReadRepository.sum` by `original_currency` and `rate_match`.
 * @returns the records without a rate with their currencies A to Z, and the counts of each match.
 */
export function summarizeRateQuality(groups: RateGroup[]): {
  unconverted: UnconvertedSummary;
  rate_matches: RateMatchCounts;
} {
  const matches = { exact: 0, nearest: 0, cross: 0, missing: 0 };
  const missing = new Set<string>();
  for (const group of groups) {
    matches[group.rate_match] += group.count;
    if (group.rate_match === 'missing' && group.count > 0) missing.add(group.original_currency);
  }
  const all = matches.exact + matches.nearest + matches.cross + matches.missing;
  return {
    unconverted: { count: matches.missing, currencies: [...missing].sort((a, b) => a.localeCompare(b)) },
    rate_matches: { ...matches, exact_percent: percentage(matches.exact, all) },
  };
}

/** The options every report of one period takes: the period and a default currency. */
export type ReportPeriodOptions = DateRange & { currency: string };

/** The options of a comparison of two periods in a default currency. */
export type ComparisonOptions = { currency: string; first: DateRange; second: DateRange };

/** A report period with its whole months and whether it ends before the end of its year. */
export type ReportPeriodMeta = { period: DateRange; whole_months: MonthlyDateRange; is_partial: boolean };

/** The year-over-year of a period, a partial year compared by its run-rate. */
export type YoyMetrics = {
  /** The run-rate `whole total / whole months * 12` of a partial year; `null` for a whole year. */
  annualized_total: number | null;
  /** The total of the previous year; `null` when it is not above 0. */
  previous_year_total: number | null;
  /** The change against the previous year; `null` when it is not above 0. */
  yoy_percent: number | null;
};

/** How long a capital lasts: in whole months, and as years and the months left over. */
export type Runway = { total_months: number; years: number; months: number };

/**
 * Checks the options of a report of one period.
 * @param options - currency and date range.
 * @param defaults - codes of the default currencies.
 * @returns issues; empty when the options are valid.
 */
export function periodReportIssues(options: ReportPeriodOptions, defaults: string[]): Issue[] {
  return [...currencyIssues(options.currency, defaults), ...rangeIssues(options)];
}

/**
 * Checks the options of a comparison.
 * @param options - currency and the two date ranges.
 * @param defaults - codes of the default currencies.
 * @returns issues, those of a range under `first.` or `second.`; empty when the options are valid.
 */
export function comparisonIssues(options: ComparisonOptions, defaults: string[]): Issue[] {
  return [
    ...currencyIssues(options.currency, defaults),
    ...prefixed('first', rangeIssues(options.first ?? {})),
    ...prefixed('second', rangeIssues(options.second ?? {})),
  ];
}

/**
 * Checks the options of a report over years.
 * @param options - currency, range of years, and optional `current_period`.
 * @param defaults - codes of the default currencies.
 * @returns issues; empty when the options are valid.
 */
export function historyIssues(
  options: YearRange & { currency: string; current_period?: DateRange },
  defaults: string[],
): Issue[] {
  return [
    ...currencyIssues(options.currency, defaults),
    ...yearRangeIssues(options),
    ...(options.current_period !== undefined ? prefixed('current_period', rangeIssues(options.current_period)) : []),
  ];
}

/** The most records a list of the largest records of a report gives. */
const TOP_LIMIT = 50;

/**
 * Checks the number of records of a list of the largest records.
 * @param limit - the requested number, possibly missing.
 * @returns issues on `limit`; empty when it is missing or a whole number from 1 to `TOP_LIMIT`.
 */
export function limitIssues(limit: number | undefined): Issue[] {
  if (limit === undefined || (Number.isInteger(limit) && limit >= 1 && limit <= TOP_LIMIT)) return [];
  return [{ field: 'limit', message: errorFormat('limit', limit, `a whole number from 1 to ${TOP_LIMIT}`) }];
}

/**
 * A report period with its whole months and whether it is a partial year.
 * @param period - non-empty range.
 */
export function reportPeriodMeta(period: DateRange): ReportPeriodMeta {
  const range = { from: period.from, to: period.to };
  return { period: range, whole_months: wholeMonths(range), is_partial: isPartialYear(range) };
}

/**
 * The year-over-year of a period: a partial year is compared by its run-rate, a whole year by its total.
 * @param values - the total of the period, the total and the number of its whole months, whether it is a partial
 * year, and the total of the previous year.
 */
export function yoyWithRunRate(values: {
  total: number;
  wholeTotal: number;
  wholeMonths: number;
  isPartial: boolean;
  previousYearTotal: number;
}): YoyMetrics {
  const annualized_total = values.isPartial ? divide(values.wholeTotal, values.wholeMonths) * 12 : null;
  const previous_year_total = values.previousYearTotal > 0 ? values.previousYearTotal : null;
  const current = annualized_total ?? values.total;
  const yoy_percent =
    previous_year_total === null ? null : percentage(current - previous_year_total, previous_year_total);
  return { annualized_total, previous_year_total, yoy_percent };
}

/**
 * Folds the tail of a sorted list into one last item.
 * @param items - the items, sorted by the caller.
 * @param limit - the most items to give.
 * @param toOther - builds the item that stands for the folded ones.
 * @returns the items as given when there are no more than `limit`; otherwise the first `limit - 1` and the item of
 * the rest, with the rest in `folded`; with a `limit` below 1, no item and every one in `folded`.
 */
export function foldTopN<T>(items: T[], limit: number, toOther: (rest: T[]) => T): { items: T[]; folded: T[] } {
  if (limit < 1) return { items: [], folded: items };
  if (items.length <= limit) return { items, folded: [] };
  const folded = items.slice(limit - 1);
  return { items: [...items.slice(0, limit - 1), toOther(folded)], folded };
}

/**
 * How long a capital lasts at a monthly spending.
 * @param capital - the capital.
 * @param monthlyExpenses - the spending per month.
 * @returns `null` when the expenses are not above 0; all zeros when the capital is not above 0; otherwise the whole
 * months, rounded down, as years and months.
 */
export function runwayFromMonthly(capital: number, monthlyExpenses: number): Runway | null {
  if (monthlyExpenses <= 0) return null;
  const total_months = capital > 0 ? Math.floor(capital / monthlyExpenses) : 0;
  return { total_months, years: Math.floor(total_months / 12), months: total_months % 12 };
}

/**
 * Who took a fee: an institution, `External` for an External commission without one, or `Unknown`
 * (`institution_id: null` for both).
 */
export type FeeInstitution = { institution_id: number | null; institution: string; external: boolean };

/** Who took an External commission without an institution. */
const EXTERNAL_INSTITUTION = 'External';

/** Who took a commission without an institution, an account, or being External. */
const UNKNOWN_INSTITUTION = 'Unknown';

/**
 * An institution by its id.
 * @param id - the id of the institution.
 * @param names - the name of every institution by id.
 */
export function institutionOf(id: number, names: Map<number, string>): FeeInstitution {
  return { institution_id: id, institution: names.get(id) ?? '', external: false };
}

/**
 * Who took a commission: its institution, else the institution of its account, else `External` for an External
 * commission, else `Unknown`.
 * @param commission - the institution, the account, and the External mark of the commission.
 * @param names - the name of every institution by id.
 * @param institutionOfAccount - the institution of every account by id.
 */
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

/** What tells institutions apart: the id, or `External` and `Unknown`. */
export function institutionKey(institution: FeeInstitution): string {
  return institution.institution_id === null ? institution.institution : String(institution.institution_id);
}

/** The sum of the amounts above zero: what a share is counted among. */
export function positiveSum(amounts: number[]): number {
  return amounts.reduce((sum, amount) => sum + Math.max(0, amount), 0);
}

/**
 * The growth of a series of whole years: from its first whole year above 0 to the latest whole year.
 * @param series - the amount of every whole year, oldest first (partial years already excluded).
 * @returns the percent; `null` without a whole year above 0 before the latest whole year.
 */
export function seriesGrowth(series: { amount: number }[]): number | null {
  const firstIndex = series.findIndex((point) => point.amount > 0);
  if (firstIndex === -1 || firstIndex >= series.length - 1) return null;
  const first = series[firstIndex].amount;
  return percentage(series[series.length - 1].amount - first, first);
}

/** The records without a rate of several reads together: counts added, currencies A to Z once each. */
export function mergeUnconverted(parts: UnconvertedSummary[]): UnconvertedSummary {
  return {
    count: parts.reduce((sum, part) => sum + part.count, 0),
    currencies: [...new Set(parts.flatMap((part) => part.currencies))].sort((a, b) => a.localeCompare(b)),
  };
}
