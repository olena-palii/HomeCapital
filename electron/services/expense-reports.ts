import type { ReadRepository } from '@db';
import {
  compare,
  currencyIssues,
  divide,
  prefixed,
  rangeIssues,
  percentage,
  wholeMonths,
  yearRangeIssues,
  yearsInRange,
} from './core';
import type { DateRange, Issue, MonthlyDateRange, Result, YearRange } from './core';
import { UNKNOWN_CATEGORY_ID } from './categories';
import type { CategoryService } from './categories';
import type { CurrencyService } from './currencies';
import type { ExpenseListRow } from './expenses';

export type SummaryOptions = DateRange & { currency: string };

export type ComparisonOptions = { currency: string; first: DateRange; second: DateRange };

export type HistoryOptions = YearRange & { currency: string };

/** One category of a summary, or the totals row (`category_id: null`, `category: 'Total'`, `color: null`). */
export type SummaryRow = {
  category_id: number | null;
  category: string;
  color: string | null;
  total: number;
  total_percent: number;
  mandatory: number;
  mandatory_percent: number;
  non_mandatory: number;
  non_mandatory_percent: number;
  regular: number;
  regular_percent: number;
  non_regular: number;
  non_regular_percent: number;
};

/** One slice of the expenses donut: a category, or `Other` (`category_id: null`, `color: null`) for the rest. */
export type DonutSlice = {
  category_id: number | null;
  category: string;
  color: string | null;
  total: number;
  total_percent: number;
};

export type SummaryReport = { period: DateRange; rows: SummaryRow[]; totals: SummaryRow; slices: DonutSlice[] };

export type MonthlySummaryReport = { period: MonthlyDateRange; rows: SummaryRow[]; totals: SummaryRow };

/** Spending of one year. */
export type HistoryPoint = {
  year: number;
  total: number;
  mandatory: number;
  non_mandatory: number;
  regular: number;
  non_regular: number;
};

/** Spending of one year per category: `year`, and each category's amount under `String(category_id)`. */
export type CategoryHistoryPoint = { year: number } & { [category_id: string]: number };

/** Spending per category per year. */
export type CategoryHistory = {
  categories: { category_id: number; category: string }[];
  points: CategoryHistoryPoint[];
};

/** One category of a comparison, or the totals row (`category_id: null`, `category: 'Total'`, `color: null`). */
export type ComparisonRow = {
  category_id: number | null;
  category: string;
  color: string | null;
  first: number;
  second: number;
  diff: number;
  diff_percent: number;
  first_monthly: number;
  second_monthly: number;
  monthly_diff: number;
  monthly_diff_percent: number;
};

/** Range of one side of a comparison: as requested for amounts, narrowed to whole months for averages. */
export type ComparisonSide = DateRange & { monthly: MonthlyDateRange };

export type ComparisonReport = {
  first: ComparisonSide;
  second: ComparisonSide;
  rows: ComparisonRow[];
  totals: ComparisonRow;
};

/** Amounts of one category in a period. */
type Amounts = { total: number; mandatory: number; regular: number };

/** Category name of the totals row. */
const TOTAL = 'Total';

/** Totals of one comparison side: per category and in total, plain and monthly. */
type SideTotals = { range: ComparisonSide; plain: Map<number, number>; monthly: Map<number, number> };

/** Reports over expenses in one default currency: summaries, history, and comparisons. Reads only. */
export class ExpenseReportService {
  constructor(
    private readonly view: ReadRepository<ExpenseListRow>,
    private readonly categories: CategoryService,
    private readonly currencies: CurrencyService,
  ) {}

  /**
   * Spending per category in a period.
   * @param options - default currency and the inclusive date range.
   * @returns the period and one row per category.
   */
  summary(options: SummaryOptions): Result<SummaryReport> {
    const issues = this.summaryIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const period = { from: options.from, to: options.to };
    const table = this.table(options.currency, period, 1);
    return { ok: true, data: { period, ...table, slices: donutSlices(table.rows, table.totals.total) } };
  }

  /**
   * Average spending per month per category in a period.
   * @param options - default currency and the inclusive date range.
   * @returns the period with its number of months, and one row per category with amounts divided by the months.
   */
  monthlySummary(options: SummaryOptions): Result<MonthlySummaryReport> {
    const issues = this.summaryIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const period = wholeMonths({ from: options.from, to: options.to });
    return { ok: true, data: { period, ...this.table(options.currency, period, period.months) } };
  }

  /**
   * Spending per year, for every year of a range.
   * @param options - default currency and the inclusive range of years.
   * @returns one point per year, oldest first.
   */
  history(options: HistoryOptions): Result<HistoryPoint[]> {
    const issues = this.historyIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const byYear = this.amountsByYear(options.currency);
    const points = yearsInRange(options).map((year) => {
      const a = addAmounts([...(byYear.get(year)?.values() ?? [])]);
      return {
        year,
        total: a.total,
        mandatory: a.mandatory,
        non_mandatory: a.total - a.mandatory,
        regular: a.regular,
        non_regular: a.total - a.regular,
      };
    });
    return { ok: true, data: points };
  }

  /**
   * Spending of every category per year, for every year of a range.
   * @param options - default currency and the inclusive range of years.
   * @returns the categories with spending in any year, sorted by name, and one point per year, oldest first.
   */
  categoryHistory(options: HistoryOptions): Result<CategoryHistory> {
    const issues = this.historyIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const byYear = this.amountsByYear(options.currency);
    const years = yearsInRange(options).map((year) => ({
      year,
      amounts: byYear.get(year) ?? new Map<number, Amounts>(),
    }));
    const ids = new Set(years.flatMap((y) => [...y.amounts.keys()]));
    const yearly = (id: number) => years.map((y) => y.amounts.get(id)?.total ?? 0);
    for (const id of ids) if (isZeroUnknown(id, ...yearly(id))) ids.delete(id);
    const names = this.categories.labelsBy('name');
    const categories = [...ids]
      .map((id) => ({ category_id: id, category: names.get(id) ?? '' }))
      .sort((a, b) => a.category.localeCompare(b.category));
    const points = years.map(({ year, amounts }): CategoryHistoryPoint => ({
      year,
      ...Object.fromEntries(categories.map((c) => [String(c.category_id), amounts.get(c.category_id)?.total ?? 0])),
    }));
    return { ok: true, data: { categories, points } };
  }

  /**
   * Spending per category in two periods side by side, in total and as monthly averages.
   * @param options - default currency and the two inclusive date ranges, in any order.
   * @returns each side's ranges, one row per category with spending in either side, sorted by the absolute
   * difference (largest first, then by name), and totals.
   */
  comparison(options: ComparisonOptions): Result<ComparisonReport> {
    const issues = [
      ...this.currencyIssues(options.currency),
      ...prefixed('first', rangeIssues(options.first ?? {})),
      ...prefixed('second', rangeIssues(options.second ?? {})),
    ];
    if (issues.length > 0) return { ok: false, issues };
    const first = this.side(options.currency, options.first);
    const second = this.side(options.currency, options.second);
    const values = (side: SideTotals, id: number) => ({
      plain: side.plain.get(id) ?? 0,
      monthly: side.monthly.get(id) ?? 0,
    });
    const names = this.categories.labelsBy('name');
    const colors = this.categories.labelsBy('color');
    const ids = new Set([
      ...first.plain.keys(),
      ...second.plain.keys(),
      ...first.monthly.keys(),
      ...second.monthly.keys(),
    ]);
    const rows = [...ids]
      .filter((id) => {
        const [a, b] = [values(first, id), values(second, id)];
        return !isZeroUnknown(id, a.plain, a.monthly, b.plain, b.monthly);
      })
      .map((id) =>
        comparisonRow(id, names.get(id) ?? '', colors.get(id) ?? null, values(first, id), values(second, id)),
      )
      .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff) || a.category.localeCompare(b.category));
    const total = (side: SideTotals) => ({ plain: sumValues(side.plain), monthly: sumValues(side.monthly) });
    const totals = comparisonRow(null, TOTAL, null, total(first), total(second));
    return { ok: true, data: { first: first.range, second: second.range, rows, totals } };
  }

  /**
   * Category rows and totals of a period, sorted by total descending, then by name.
   * @param currency - default currency.
   * @param period - range to sum, or `null` for an empty table.
   * @param divisor - every amount is divided by it; 0 gives amounts of 0.
   */
  private table(
    currency: string,
    period: DateRange | null,
    divisor: number,
  ): { rows: SummaryRow[]; totals: SummaryRow } {
    const amounts = period ? this.amounts(currency, period.from, period.to) : new Map<number, Amounts>();
    const names = this.categories.labelsBy('name');
    const colors = this.categories.labelsBy('color');
    const scale = (a: Amounts) => divideAmounts(a, divisor);
    const all = scale(addAmounts([...amounts.values()]));
    const rows = [...amounts]
      .filter(([id, a]) => !isZeroUnknown(id, a.total))
      .map(([id, a]) => summaryRow(id, names.get(id) ?? '', colors.get(id) ?? null, scale(a), all.total))
      .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));
    return { rows, totals: summaryRow(null, TOTAL, null, all, all.total) };
  }

  /**
   * Amounts of one comparison side.
   * @param currency - default currency.
   * @param range - requested range.
   * @returns its ranges, the totals per category in it, and the monthly averages over its whole months.
   */
  private side(currency: string, range: DateRange): SideTotals {
    const requested = { from: range.from, to: range.to };
    const monthly = wholeMonths(requested);
    const totalsOf = (amounts: Map<number, Amounts>, divisor: number) =>
      new Map([...amounts].map(([id, a]) => [id, divideAmounts(a, divisor).total]));
    return {
      range: { ...requested, monthly },
      plain: totalsOf(this.amounts(currency, requested.from, requested.to), 1),
      monthly: totalsOf(this.amounts(currency, monthly.from, monthly.to), monthly.months),
    };
  }

  /**
   * Converted amounts per category in a date range; categories without any converted amount are left out.
   * @param currency - default currency.
   * @param from - first day, inclusive.
   * @param to - last day, inclusive.
   * @returns amounts by category id.
   */
  private amounts(currency: string, from: string, to: string): Map<number, Amounts> {
    const groups = this.view.sum({
      filter: { currency },
      ranges: [{ column: 'date', gte: from, lte: to }],
      column: 'amount',
      groupBy: ['category_id', 'mandatory', 'regular'],
    });
    return foldAmounts(groups);
  }

  /**
   * Converted amounts per category per year, over every expense; categories without any converted amount in a year
   * are left out of that year.
   * @param currency - default currency.
   * @returns amounts by year, then by category id.
   */
  private amountsByYear(currency: string): Map<number, Map<number, Amounts>> {
    const groups = this.view.sum({
      filter: { currency },
      column: 'amount',
      groupBy: ['category_id', 'mandatory', 'regular'],
      yearOf: 'date',
    });
    const byYear = new Map<number, typeof groups>();
    for (const g of groups) {
      const list = byYear.get(g.year ?? 0) ?? [];
      list.push(g);
      byYear.set(g.year ?? 0, list);
    }
    return new Map([...byYear].map(([year, list]) => [year, foldAmounts(list)]));
  }

  /**
   * Checks the history options.
   * @param options - currency and range of years.
   * @returns issues; empty when the options are valid.
   */
  private historyIssues(options: HistoryOptions): Issue[] {
    return [...this.currencyIssues(options.currency), ...yearRangeIssues(options)];
  }

  /**
   * Checks the summary options.
   * @param options - currency and date range.
   * @returns issues; empty when the options are valid.
   */
  private summaryIssues(options: SummaryOptions): Issue[] {
    return [...this.currencyIssues(options.currency), ...rangeIssues(options)];
  }

  /**
   * Checks the report currency against the default currencies.
   * @param currency - currency code.
   * @returns issues on `currency`; empty for a default currency.
   */
  private currencyIssues(currency: string): Issue[] {
    return currencyIssues(currency, this.currencies.defaultCodes());
  }
}

/**
 * Whether a category is Unknown with nothing spent: such an Unknown appears in no report.
 * @param id - category id.
 * @param amounts - the category's amounts in the report.
 */
function isZeroUnknown(id: number, ...amounts: number[]): boolean {
  return id === UNKNOWN_CATEGORY_ID && amounts.every((a) => a === 0);
}

/** Amounts of several categories added together. */
function addAmounts(list: Amounts[]): Amounts {
  return list.reduce(
    (sum, a) => ({
      total: sum.total + a.total,
      mandatory: sum.mandatory + a.mandatory,
      regular: sum.regular + a.regular,
    }),
    { total: 0, mandatory: 0, regular: 0 },
  );
}

/** Amounts divided by `divisor`; 0 when `divisor` is 0. */
function divideAmounts(a: Amounts, divisor: number): Amounts {
  return {
    total: divide(a.total, divisor),
    mandatory: divide(a.mandatory, divisor),
    regular: divide(a.regular, divisor),
  };
}

/** Most categories the donut shows one by one; with more, the largest `DONUT_SLICES - 1` and `Other` are shown. */
const DONUT_SLICES = 10;

/** Category name of the slice that groups the smaller categories. */
const OTHER = 'Other';

/**
 * Slices of the expenses donut over the categories whose total is above 0: up to `DONUT_SLICES` one by one,
 * otherwise the largest ones and `Other`.
 * @param rows - category rows of a summary, largest first.
 * @param grand - grand total of the period.
 * @returns the slices, largest first, `Other` last.
 */
function donutSlices(rows: SummaryRow[], grand: number): DonutSlice[] {
  const slices = rows
    .filter((row) => row.total > 0)
    .map(({ category_id, category, color, total, total_percent }) => ({
      category_id,
      category,
      color,
      total,
      total_percent,
    }));
  if (slices.length <= DONUT_SLICES) return slices;
  const rest = slices.slice(DONUT_SLICES - 1).reduce((sum, s) => sum + s.total, 0);
  const other = {
    category_id: null,
    category: OTHER,
    color: null,
    total: rest,
    total_percent: percentage(rest, grand),
  };
  return [...slices.slice(0, DONUT_SLICES - 1), other];
}

/**
 * Summary row of one category, every percentage a share of the period's grand total.
 * @param category_id - category id.
 * @param category - category name.
 * @param color - category color, or `null` for the totals row.
 * @param a - the category's amounts.
 * @param grand - grand total of the period.
 */
function summaryRow(
  category_id: number | null,
  category: string,
  color: string | null,
  a: Amounts,
  grand: number,
): SummaryRow {
  const non_mandatory = a.total - a.mandatory;
  const non_regular = a.total - a.regular;
  return {
    category_id,
    category,
    color,
    total: a.total,
    total_percent: percentage(a.total, grand),
    mandatory: a.mandatory,
    mandatory_percent: percentage(a.mandatory, grand),
    non_mandatory,
    non_mandatory_percent: percentage(non_mandatory, grand),
    regular: a.regular,
    regular_percent: percentage(a.regular, grand),
    non_regular,
    non_regular_percent: percentage(non_regular, grand),
  };
}

/**
 * Comparison row of two sides' amounts.
 * @param category_id - category id, or `null` for the totals row.
 * @param category - category name.
 * @param color - category color, or `null` for the totals row.
 * @param first - amount and monthly average of the first side.
 * @param second - amount and monthly average of the second side.
 */
function comparisonRow(
  category_id: number | null,
  category: string,
  color: string | null,
  first: { plain: number; monthly: number },
  second: { plain: number; monthly: number },
): ComparisonRow {
  const plain = compare(first.plain, second.plain);
  const monthly = compare(first.monthly, second.monthly);
  return {
    category_id,
    category,
    color,
    first: first.plain,
    second: second.plain,
    diff: plain.diff,
    diff_percent: plain.diff_percent,
    first_monthly: first.monthly,
    second_monthly: second.monthly,
    monthly_diff: monthly.diff,
    monthly_diff_percent: monthly.diff_percent,
  };
}

/**
 * Adds grouped sums up per category; groups without any converted amount are left out.
 * @param groups - sums by category, mandatory, and regular.
 * @returns amounts by category id.
 */
function foldAmounts(groups: { category_id: number; mandatory: boolean; regular: boolean; sum: number | null }[]) {
  const result = new Map<number, Amounts>();
  for (const g of groups) {
    if (g.sum === null) continue;
    const a = result.get(g.category_id) ?? { total: 0, mandatory: 0, regular: 0 };
    a.total += g.sum;
    if (g.mandatory) a.mandatory += g.sum;
    if (g.regular) a.regular += g.sum;
    result.set(g.category_id, a);
  }
  return result;
}

/** Sum of a map's values. */
function sumValues(map: Map<number, number>): number {
  return [...map.values()].reduce((sum, v) => sum + v, 0);
}
