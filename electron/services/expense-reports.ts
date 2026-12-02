import type { RateMatch, ReadRepository } from '@db';
import {
  compare,
  comparisonIssues,
  currencyIssues,
  dateIssues,
  divide,
  errorFormat,
  foldTopN,
  historyIssues,
  monthEnd,
  percentage,
  periodReportIssues,
  previousCalendarYear,
  reportPeriodMeta,
  shareOf,
  shareShift,
  shares,
  summarizeRateQuality,
  totalsKeyOf,
  trailingWholeMonths,
  wholeMonths,
  yearsInRange,
  yoyWithRunRate,
  UNKNOWN_CATEGORY_ID,
} from './core';
import type {
  ComparisonOptions,
  DateRange,
  Issue,
  MonthlyDateRange,
  RateGroup,
  RateMatchCounts,
  ReportPeriodOptions,
  Result,
  TotalsBy,
  UnconvertedSummary,
  YearRange,
} from './core';
import type { CategoryService } from './categories';
import type { CurrencyService } from './currencies';
import type { ExpenseListRow } from './expenses';

export type SummaryOptions = ReportPeriodOptions;

export type HistoryOptions = YearRange & {
  currency: string;
  /** Optional period of the latest/current year so partial-year run-rate is calculated in the backend. */
  current_period?: DateRange;
  /** Optional selected year; when given, `categoryHistory` compares `selected_year` against `selected_year - 1`. */
  selected_year?: number;
};

export type TopExpensesOptions = SummaryOptions & {
  category_id?: number;
  subscription?: boolean;
  /** Default 5, clamped to 1..50. */
  limit?: number;
};

export type QuadrantKey =
  | 'fixed_essentials' // mandatory: true,  regular: true
  | 'irregular_essentials' // mandatory: true,  regular: false
  | 'recurring_lifestyle' // mandatory: false, regular: true
  | 'one_off_discretionary'; // mandatory: false, regular: false

export type QuadrantCategory = {
  category_id: number;
  category: string;
  color: string | null;
  amount: number;
};

export type QuadrantSummary = {
  key: QuadrantKey;
  mandatory: boolean;
  regular: boolean;
  total: number;
  share: number | null;
  monthly_average: number;
  subscription: number;
  subscription_share: number | null;
  /** Top 3 categories contributing to this quadrant, amount descending. */
  top_categories: QuadrantCategory[];
};

export type SubscriptionSummary = {
  total: number;
  share: number | null;
  count: number;
  monthly_average: number;
  /** Annualized run-rate `(whole_months_sub / whole_months.months) * 12` when `is_partial`, else `null`. */
  annualized_total: number | null;
  mandatory: number;
  non_mandatory: number;
  mandatory_percent: number | null;
};

/** One category of a summary, or the totals row (`category_id: null`, `category: 'Total'`, `color: null`). */
export type SummaryRow = {
  category_id: number | null;
  category: string;
  color: string | null;
  count: number;
  subscription_count: number;
  total: number;
  total_percent: number | null;
  mandatory: number;
  mandatory_percent: number | null;
  mandatory_of_category: number | null;
  non_mandatory: number;
  non_mandatory_percent: number | null;
  non_mandatory_of_category: number | null;
  regular: number;
  regular_percent: number | null;
  regular_of_category: number | null;
  non_regular: number;
  non_regular_percent: number | null;
  non_regular_of_category: number | null;
  subscription: number;
  subscription_percent: number | null;
  subscription_of_category: number | null;
  non_subscription: number;
  non_subscription_percent: number | null;
  non_subscription_of_category: number | null;
  mandatory_regular: number;
  mandatory_non_regular: number;
  non_mandatory_regular: number;
  non_mandatory_non_regular: number;
};

/** One slice of the expenses donut: a category, or `Other` (`category_id: null`, `color: null`) for the rest. */
export type DonutSlice = {
  category_id: number | null;
  category: string;
  color: string | null;
  total: number;
  total_percent: number | null;
};

export type SummaryReport = {
  period: DateRange;
  whole_months: MonthlyDateRange;
  /** True when `period.to` is earlier than Dec 31 of `period.from`'s year. */
  is_partial: boolean;
  rows: SummaryRow[];
  totals: SummaryRow;
  slices: DonutSlice[];
  /** Categories folded into the "Other" donut slice, largest first; empty when <= 10 slices. */
  other_categories: DonutSlice[];
  unconverted: UnconvertedSummary;
  rate_matches: RateMatchCounts;
  quadrants: QuadrantSummary[];
  subscriptions: SubscriptionSummary;
  /** Annualized run-rate `(whole_months_total / whole_months.months) * 12` when `is_partial`, else `null`. */
  annualized_total: number | null;
  /** Total converted spending of the previous calendar year (same currency), or `null` when 0. */
  previous_year_total: number | null;
  /** YoY % vs `previous_year_total` (comparing `annualized_total` when partial, else `totals.total`), or `null`. */
  yoy_percent: number | null;
};

export type MonthlySummaryReport = { period: MonthlyDateRange; rows: SummaryRow[]; totals: SummaryRow };

export type MonthlyPoint = {
  /** 1..12 */
  month: number;
  total: number;
  mandatory: number;
  non_mandatory: number;
  regular: number;
  non_regular: number;
  subscription: number;
  non_subscription: number;
  count: number;
  /** True when `period.to` falls inside this month before its last day. */
  partial: boolean;
  /** True when this month starts after `period.to`. */
  future: boolean;
};

export type CategoryMonthly = {
  category_id: number;
  /** 12 monthly totals, index 0 = January .. index 11 = December. */
  months: number[];
};

export type MonthlyTimelineReport = {
  period: DateRange;
  whole_months: MonthlyDateRange;
  /** Whole-month average total (`whole_months_total / whole_months.months`). */
  average: number;
  /** 1..12 of the month with highest total (> 0), or `null` when empty. */
  peak_month: number | null;
  /** Always 12 entries (months 1..12). */
  points: MonthlyPoint[];
  by_category: CategoryMonthly[];
};

export type CurrencyMixRow = {
  currency: string;
  amount: number;
  percent: number | null;
  count: number;
};

export type CurrencyMixReport = {
  period: DateRange;
  rows: CurrencyMixRow[];
  rate_matches: RateMatchCounts;
};

export type TopExpenseRow = {
  id: number;
  date: string;
  description: string | null;
  category_id: number;
  category: string;
  color: string | null;
  original_amount: number;
  original_currency: string;
  amount: number;
  mandatory: boolean;
  regular: boolean;
  subscription: boolean;
};

/** Spending of one year. */
export type HistoryPoint = {
  year: number;
  total: number;
  mandatory: number;
  non_mandatory: number;
  regular: number;
  non_regular: number;
  /** YoY change vs the preceding year when the preceding year has total > 0, else `null`. */
  yoy_percent: number | null;
  /** True when `current_period` falls in this year and ends before Dec 31. */
  partial: boolean;
  /** Annualized run-rate for a partial year, else `null`. */
  annualized: number | null;
};

/** Spending of one year per category: `year`, and each category's amount under `String(category_id)`. */
export type CategoryHistoryPoint = { year: number } & { [category_id: string]: number };

export type CategoryHistoryMeta = {
  category_id: number;
  category: string;
  color: string | null;
  /** Sum across all years in the range. */
  total: number;
  /** Growth % from first non-zero year to latest non-partial year (or latest year if only one), or `null`. */
  growth_percent: number | null;
};

export type SubscriptionHistory = {
  total: number;
  growth_percent: number | null;
  points: { year: number; amount: number }[];
};

/** Spending per category per year. */
export type CategoryHistory = {
  categories: CategoryHistoryMeta[];
  points: CategoryHistoryPoint[];
  subscriptions: SubscriptionHistory;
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
  /** The share of the category in the total of each side, among the categories above zero. */
  first_share: number | null;
  second_share: number | null;
  /** In percentage points; `null` when either share is `null`. */
  share_shift: number | null;
};

/** Range of one side of a comparison: as requested for amounts, narrowed to whole months for averages. */
export type ComparisonSide = DateRange & { monthly: MonthlyDateRange };

/** One kind of the expenses of the two sides with its difference. */
export type ComparisonIndicator = { first: number; second: number; diff: number; diff_percent: number };

/** One category of the share shift list, or `Other` (`category_id: null`, `color: null`) for the rest. */
export type ShareShiftRow = {
  category_id: number | null;
  category: string;
  color: string | null;
  /** How many categories the row holds: 1, or those folded into Other. */
  categories: number;
  first: number;
  second: number;
  first_share: number | null;
  second_share: number | null;
  /** In percentage points; `null` when either share is `null`. */
  share_shift: number | null;
};

export type ComparisonReport = {
  first: ComparisonSide;
  second: ComparisonSide;
  rows: ComparisonRow[];
  totals: ComparisonRow;
  /** Of the range of each side as asked. */
  indicators: { mandatory: ComparisonIndicator; regular: ComparisonIndicator; subscription: ComparisonIndicator };
  /**
   * The categories by the amounts of both sides together, largest first, up to `SHARE_SHIFT_ROWS` one by one;
   * with more, the largest `SHARE_SHIFT_ROWS - 1` and `Other` for the rest.
   */
  share_shift: ShareShiftRow[];
};

/** The spending of the last whole months and its average per month. */
export type TrailingAverage = {
  period: MonthlyDateRange;
  total: number;
  monthly_average: number;
  /** The mandatory expenses of the same months. */
  mandatory: number;
  mandatory_monthly_average: number;
  unconverted: UnconvertedSummary;
};

/** The figures of the expenses of a period that other reports reuse. */
export type ExpenseTotals = {
  /** Every expense, refunds with their sign. */
  total: number;
  /** The expenses without a rate into the report currency, counted as 0. */
  unconverted: UnconvertedSummary;
};

/** Amounts and converted count of one category (or group) in a period. */
type Amounts = {
  count: number;
  subscription_count: number;
  total: number;
  subscription: number;
  mandatory_regular: number;
  mandatory_non_regular: number;
  non_mandatory_regular: number;
  non_mandatory_non_regular: number;
  subscription_mandatory_regular: number;
  subscription_mandatory_non_regular: number;
  subscription_non_mandatory_regular: number;
  subscription_non_mandatory_non_regular: number;
};

/** Category name of the totals row. */
const TOTAL = 'Total';

/** Totals of one comparison side: per category and in total, plain and monthly. */
type SideTotals = {
  range: ComparisonSide;
  plain: Map<number, number>;
  monthly: Map<number, number>;
  /** Every category of the range as asked added together. */
  all: Amounts;
};

const QUADRANT_DEFS = [
  {
    key: 'fixed_essentials',
    mandatory: true,
    regular: true,
    field: 'mandatory_regular',
    subField: 'subscription_mandatory_regular',
  },
  {
    key: 'irregular_essentials',
    mandatory: true,
    regular: false,
    field: 'mandatory_non_regular',
    subField: 'subscription_mandatory_non_regular',
  },
  {
    key: 'recurring_lifestyle',
    mandatory: false,
    regular: true,
    field: 'non_mandatory_regular',
    subField: 'subscription_non_mandatory_regular',
  },
  {
    key: 'one_off_discretionary',
    mandatory: false,
    regular: false,
    field: 'non_mandatory_non_regular',
    subField: 'subscription_non_mandatory_non_regular',
  },
] as const;

const CONVERTED_RATE_MATCHES: readonly RateMatch[] = ['exact', 'nearest', 'cross'];

/** Reports over expenses in one default currency: summaries, history, and comparisons. Reads only. */
export class ExpenseReportService {
  constructor(
    private readonly view: ReadRepository<ExpenseListRow>,
    private readonly categories: CategoryService,
    private readonly currencies: CurrencyService,
  ) {}

  /**
   * Spending per category in a period, with donut slices, quadrants, FX quality, and YoY context.
   * @param options - default currency and the inclusive date range.
   * @returns the period, category rows, totals, slices, quadrants, unconverted info, and YoY metrics.
   */
  summary(options: SummaryOptions): Result<SummaryReport> {
    const issues = this.summaryIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const { period, whole_months, is_partial } = reportPeriodMeta(options);

    const names = this.categories.labelsBy('name');
    const colors = this.categories.labelsBy('color');
    const periodAmounts = this.amounts(options.currency, period.from, period.to);
    const sameWholeRange = whole_months.from === period.from && whole_months.to === period.to;
    const wholeAmounts = sameWholeRange
      ? periodAmounts
      : this.amounts(options.currency, whole_months.from, whole_months.to);

    const { rows, totals } = this.buildTable(periodAmounts, 1, names, colors);
    const { slices, other_categories } = donutSlices(rows);
    const { unconverted, rate_matches } = this.currencyBreakdown(options.currency, period);

    const periodTotals = addAmounts([...periodAmounts.values()]);
    const wholeTotals = addAmounts([...wholeAmounts.values()]);
    const quadrants = buildQuadrants(
      periodAmounts,
      periodTotals,
      totals,
      wholeTotals,
      whole_months.months,
      names,
      colors,
    );

    const { annualized_total, previous_year_total, yoy_percent } = yoyWithRunRate({
      total: totals.total,
      wholeTotal: wholeTotals.total,
      wholeMonths: whole_months.months,
      isPartial: is_partial,
      previousYearTotal: this.periodTotal(options.currency, previousCalendarYear(period)),
    });

    const subMonthlyAvg = divide(wholeTotals.subscription, whole_months.months);
    const subAnnualized = is_partial ? subMonthlyAvg * 12 : null;
    const subMandatory = periodTotals.subscription_mandatory_regular + periodTotals.subscription_mandatory_non_regular;
    const subNonMandatory = periodTotals.subscription - subMandatory;
    const subscriptions: SubscriptionSummary = {
      total: periodTotals.subscription,
      share: shares([periodTotals.subscription, totals.total - periodTotals.subscription])[0],
      count: periodTotals.subscription_count,
      monthly_average: subMonthlyAvg,
      annualized_total: subAnnualized,
      mandatory: subMandatory,
      non_mandatory: subNonMandatory,
      mandatory_percent: shares([subMandatory, subNonMandatory])[0],
    };

    return {
      ok: true,
      data: {
        period,
        whole_months,
        is_partial,
        rows,
        totals,
        slices,
        other_categories,
        unconverted,
        rate_matches,
        quadrants,
        subscriptions,
        annualized_total,
        previous_year_total,
        yoy_percent,
      },
    };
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
   * Actual month-by-month spending across 12 calendar months, with whole-month average, peak month, and per-category series.
   * @param options - default currency and the inclusive date range.
   * @returns 12 monthly points, whole-month average, peak month, and per-category monthly totals.
   */
  monthlyTimeline(options: SummaryOptions): Result<MonthlyTimelineReport> {
    const issues = this.summaryIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const period = { from: options.from, to: options.to };
    const whole_months = wholeMonths(period);
    const groups = this.view.sum({
      filter: { currency: options.currency },
      ranges: [{ column: 'date', gte: period.from, lte: period.to }],
      column: 'amount',
      groupBy: ['category_id', 'mandatory', 'regular', 'subscription'],
      monthOf: 'date',
    });

    const byMonth = Array.from({ length: 12 }, () => emptyAmounts());
    const catMonthly = new Map<number, number[]>();
    for (const g of groups) {
      if (g.sum === null || !g.month || g.month < 1 || g.month > 12) continue;
      const idx = g.month - 1;
      accumulateGroup(byMonth[idx], g);
      const arr = catMonthly.get(g.category_id) ?? Array.from({ length: 12 }, () => 0);
      arr[idx] += g.sum;
      catMonthly.set(g.category_id, arr);
    }

    const year = Number(period.from.slice(0, 4));
    const points: MonthlyPoint[] = byMonth.map((a, idx) => {
      const month = idx + 1;
      const mStart = `${year}-${String(month).padStart(2, '0')}-01`;
      const mEnd = monthEnd(mStart);
      const future = mStart > period.to;
      const partial = !future && period.to < mEnd;
      const mandatory = a.mandatory_regular + a.mandatory_non_regular;
      const regular = a.mandatory_regular + a.non_mandatory_regular;
      return {
        month,
        total: a.total,
        mandatory,
        non_mandatory: a.total - mandatory,
        regular,
        non_regular: a.total - regular,
        subscription: a.subscription,
        non_subscription: a.total - a.subscription,
        count: a.count,
        partial,
        future,
      };
    });

    const wholeTotal = this.periodTotal(options.currency, whole_months);
    const average = divide(wholeTotal, whole_months.months);

    let peak_month: number | null = null;
    let peakTotal = 0;
    for (const p of points) {
      if (p.total > peakTotal) {
        peakTotal = p.total;
        peak_month = p.month;
      }
    }

    const names = this.categories.labelsBy('name');
    const by_category: CategoryMonthly[] = [...catMonthly]
      .filter(([id, months]) => !isZeroUnknown(id, ...months))
      .map(([category_id, months]) => ({
        category_id,
        months,
        total: months.reduce((s, v) => s + v, 0),
        name: names.get(category_id) ?? '',
      }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
      .map(({ category_id, months }) => ({ category_id, months }));

    return { ok: true, data: { period, whole_months, average, peak_month, points, by_category } };
  }

  /**
   * Converted spending grouped by original currency and exchange rate match counts across all expenses in the period.
   * @param options - default currency and the inclusive date range.
   * @returns currency mix rows sorted by converted amount descending, and rate match counts.
   */
  currencyMix(options: SummaryOptions): Result<CurrencyMixReport> {
    const issues = this.summaryIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const period = { from: options.from, to: options.to };
    const { rows, rate_matches } = this.currencyBreakdown(options.currency, period);
    return { ok: true, data: { period, rows, rate_matches } };
  }

  /**
   * Largest individual converted expenses in a period, optionally restricted to one category.
   * @param options - default currency, inclusive date range, optional `category_id`, and `limit` (1..50, default 5).
   * @returns top expenses sorted by converted amount descending, then date and id descending.
   */
  topExpenses(options: TopExpensesOptions): Result<TopExpenseRow[]> {
    const issues = this.summaryIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const rawLimit = options.limit ?? 5;
    const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, Math.trunc(rawLimit))) : 5;
    const result = this.view.list({
      filter: {
        currency: options.currency,
        ...(options.category_id !== undefined ? { category_id: options.category_id } : {}),
        ...(options.subscription !== undefined ? { subscription: options.subscription } : {}),
      },
      ranges: [{ column: 'date', gte: options.from, lte: options.to }],
      oneOf: [{ column: 'rate_match', values: CONVERTED_RATE_MATCHES }],
      sort: [
        { column: 'amount', order: 'desc', nulls: 'last' },
        { column: 'date', order: 'desc' },
        { column: 'id', order: 'desc' },
      ],
      page: 1,
      size: limit,
    });
    const names = this.categories.labelsBy('name');
    const colors = this.categories.labelsBy('color');
    const rows: TopExpenseRow[] = result.items.map((item) => ({
      id: item.id,
      date: item.date,
      description: item.description,
      category_id: item.category_id,
      category: names.get(item.category_id) ?? '',
      color: colors.get(item.category_id) ?? null,
      original_amount: item.original_amount,
      original_currency: item.original_currency,
      amount: item.amount ?? 0,
      mandatory: item.mandatory,
      regular: item.regular,
      subscription: item.subscription,
    }));
    return { ok: true, data: rows };
  }

  /**
   * Spending per year, for every year of a range, with YoY change and optional partial-year annualized projection.
   * @param options - default currency, inclusive range of years, and optional `current_period`.
   * @returns one point per year, oldest first.
   */
  history(options: HistoryOptions): Result<HistoryPoint[]> {
    const issues = this.historyIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const byYear = this.amountsByYear(options.currency);
    const partial = this.partialYear(options.current_period);
    const years = yearsInRange(options);
    let annualizedForPartial: number | null = null;
    if (partial && years.includes(partial.year)) {
      const wm = wholeMonths(partial.range);
      annualizedForPartial = divide(this.periodTotal(options.currency, wm), wm.months) * 12;
    }

    let prevTotal: number | null = null;
    const points = years.map((year) => {
      const a = addAmounts([...(byYear.get(year)?.values() ?? [])]);
      const mandatory = a.mandatory_regular + a.mandatory_non_regular;
      const regular = a.mandatory_regular + a.non_mandatory_regular;
      const yoy_percent = prevTotal !== null && prevTotal > 0 ? percentage(a.total - prevTotal, prevTotal) : null;
      prevTotal = a.total;
      const isPartial = partial !== null && year === partial.year;
      return {
        year,
        total: a.total,
        mandatory,
        non_mandatory: a.total - mandatory,
        regular,
        non_regular: a.total - regular,
        yoy_percent,
        partial: isPartial,
        annualized: isPartial ? annualizedForPartial : null,
      };
    });
    return { ok: true, data: points };
  }

  /**
   * Spending of every category per year, for every year of a range.
   * @param options - default currency, inclusive range of years, and optional `current_period`.
   * @returns the categories with spending in any year, sorted by name, and one point per year, oldest first.
   */
  categoryHistory(options: HistoryOptions): Result<CategoryHistory> {
    const issues = this.historyIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const byYear = this.amountsByYear(options.currency);
    const partial = this.partialYear(options.current_period);
    const years = yearsInRange(options).map((year) => ({
      year,
      amounts: byYear.get(year) ?? new Map<number, Amounts>(),
    }));
    const ids = new Set(years.flatMap((y) => [...y.amounts.keys()]));
    const yearly = (id: number) => years.map((y) => y.amounts.get(id)?.total ?? 0);
    for (const id of ids) if (isZeroUnknown(id, ...yearly(id))) ids.delete(id);
    const names = this.categories.labelsBy('name');
    const colors = this.categories.labelsBy('color');
    const categories: CategoryHistoryMeta[] = [...ids]
      .map((id) => {
        const series = years.map((y) => ({ year: y.year, amount: y.amounts.get(id)?.total ?? 0 }));
        const total = series.reduce((s, p) => s + p.amount, 0);
        return {
          category_id: id,
          category: names.get(id) ?? '',
          color: colors.get(id) ?? null,
          total,
          growth_percent: categoryGrowth(series, partial?.year ?? null, options.selected_year),
        };
      })
      .sort((a, b) => a.category.localeCompare(b.category));
    const points = years.map(({ year, amounts }): CategoryHistoryPoint => ({
      year,
      ...Object.fromEntries(categories.map((c) => [String(c.category_id), amounts.get(c.category_id)?.total ?? 0])),
    }));
    const subPoints = years.map(({ year, amounts }) => ({
      year,
      amount: addAmounts([...amounts.values()]).subscription,
    }));
    const subscriptions: SubscriptionHistory = {
      total: subPoints.reduce((s, p) => s + p.amount, 0),
      growth_percent: categoryGrowth(subPoints, partial?.year ?? null, options.selected_year),
      points: subPoints,
    };
    return { ok: true, data: { categories, points, subscriptions } };
  }

  /**
   * The spending of the last whole months and its average per month.
   * @param asOf - the day the months end by: on it when it is the last day of its month, otherwise on the month before.
   * @param currency - default currency.
   * @param months - how many months, a whole number of 1 or more; 12 by default.
   * @returns the months, the spending in them, its average per month, and the expenses without a rate.
   */
  trailingMonthlyAverage(asOf: string, currency: string, months = 12): Result<TrailingAverage> {
    const issues = [
      ...this.currencyIssues(currency),
      ...dateIssues('as_of', asOf, 'date'),
      ...(Number.isInteger(months) && months >= 1
        ? []
        : [{ field: 'months', message: errorFormat('months', months, 'a whole number of 1 or more') }]),
    ];
    if (issues.length > 0) return { ok: false, issues };
    const period = trailingWholeMonths(asOf, months);
    const total = this.periodTotal(currency, period);
    const mandatory = this.periodTotal(currency, period, true);
    const { unconverted } = this.currencyBreakdown(currency, period);
    return {
      ok: true,
      data: {
        period,
        total,
        monthly_average: divide(total, period.months),
        mandatory,
        mandatory_monthly_average: divide(mandatory, period.months),
        unconverted,
      },
    };
  }

  /**
   * Spending per category in two periods side by side, in total and as monthly averages.
   * @param options - default currency and the two inclusive date ranges, in any order.
   * @returns each side's ranges, one row per category with spending in either side, sorted by the absolute
   * difference (largest first, then by name), and totals.
   */
  comparison(options: ComparisonOptions): Result<ComparisonReport> {
    const issues = comparisonIssues(options, this.currencies.defaultCodes());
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
    const kept = [...ids].filter((id) => {
      const [a, b] = [values(first, id), values(second, id)];
      return !isZeroUnknown(id, a.plain, a.monthly, b.plain, b.monthly);
    });
    // A share is counted among the categories above zero of the side.
    const base = (side: SideTotals) => positiveSum(kept.map((id) => side.plain.get(id) ?? 0));
    const [firstBase, secondBase] = [base(first), base(second)];
    const rows = kept
      .map((id) =>
        comparisonRow(
          id,
          names.get(id) ?? '',
          colors.get(id) ?? null,
          { ...values(first, id), base: firstBase },
          { ...values(second, id), base: secondBase },
        ),
      )
      .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff) || a.category.localeCompare(b.category));
    // The totals row is the whole of each side, as the totals row of the summary.
    const total = (side: SideTotals) => {
      const plain = sumValues(side.plain);
      return { plain, monthly: sumValues(side.monthly), base: plain };
    };
    const totals = comparisonRow(null, TOTAL, null, total(first), total(second));
    const indicator = (kind: (a: Amounts) => number) => {
      const [a, b] = [kind(first.all), kind(second.all)];
      return { first: a, second: b, ...compare(a, b) };
    };
    const indicators = {
      mandatory: indicator((a) => a.mandatory_regular + a.mandatory_non_regular),
      regular: indicator((a) => a.mandatory_regular + a.non_mandatory_regular),
      subscription: indicator((a) => a.subscription),
    };
    const share_shift = shareShiftList(rows, firstBase, secondBase);
    return { ok: true, data: { first: first.range, second: second.range, rows, totals, indicators, share_shift } };
  }

  /**
   * The figures of the expenses of a period that other reports reuse: the one place they are worked out.
   * Checks nothing and answers plain values, so it is not listed for IPC.
   * @param period - the inclusive date range, checked by the caller.
   * @param currency - a default currency the caller has checked.
   */
  totals(period: DateRange, currency: string): ExpenseTotals {
    const groups = this.view.sum({
      filter: { currency },
      ranges: [{ column: 'date', gte: period.from, lte: period.to }],
      column: 'amount',
      groupBy: ['original_currency', 'rate_match'],
    });
    return expenseTotals(groups);
  }

  /**
   * The figures of `totals` of a period split by month or by year, in one read.
   * Checks nothing and answers plain values, so it is not listed for IPC.
   * @param period - the inclusive date range, checked by the caller.
   * @param currency - a default currency the caller has checked.
   * @param by - by month or by year.
   * @returns by `YYYY-MM` or `YYYY`, only the months or the years with expenses; they add up to `totals`.
   */
  totalsBy(period: DateRange, currency: string, by: TotalsBy): Map<string, ExpenseTotals> {
    const groups = this.view.sum({
      filter: { currency },
      ranges: [{ column: 'date', gte: period.from, lte: period.to }],
      column: 'amount',
      groupBy: ['original_currency', 'rate_match'],
      yearOf: 'date',
      monthOf: 'date',
    });
    const byKey = new Map<string, typeof groups>();
    for (const group of groups) {
      const key = totalsKeyOf(by, group.year ?? 0, group.month ?? 0);
      const list = byKey.get(key) ?? [];
      list.push(group);
      byKey.set(key, list);
    }
    return new Map([...byKey].sort(([a], [b]) => a.localeCompare(b)).map(([key, list]) => [key, expenseTotals(list)]));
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
    return this.buildTable(amounts, divisor, this.categories.labelsBy('name'), this.categories.labelsBy('color'));
  }

  /** Builds sorted summary rows and totals from pre-aggregated category amounts. */
  private buildTable(
    amounts: Map<number, Amounts>,
    divisor: number,
    names: Map<number, string>,
    colors: Map<number, string>,
  ): { rows: SummaryRow[]; totals: SummaryRow } {
    const scale = (a: Amounts) => divideAmounts(a, divisor);
    const all = scale(addAmounts([...amounts.values()]));
    const kept = [...amounts].filter(([id, a]) => !isZeroUnknown(id, a.total));
    // A share is counted among the categories above zero: a category of refunds takes nothing from the others.
    const base = positiveSum(kept.map(([, a]) => scale(a).total));
    const rows = kept
      .map(([id, a]) => summaryRow(id, names.get(id) ?? '', colors.get(id) ?? null, scale(a), base))
      .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));
    return { rows, totals: summaryRow(null, TOTAL, null, all, null) };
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
    const plain = this.amounts(currency, requested.from, requested.to);
    return {
      range: { ...requested, monthly },
      plain: totalsOf(plain, 1),
      monthly: totalsOf(this.amounts(currency, monthly.from, monthly.to), monthly.months),
      all: addAmounts([...plain.values()]),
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
      groupBy: ['category_id', 'mandatory', 'regular', 'subscription'],
    });
    return foldAmounts(groups);
  }

  /** Total converted spending in a date range; of the mandatory expenses only when `mandatory`. */
  private periodTotal(currency: string, period: DateRange, mandatory?: boolean): number {
    return this.view.totals({
      filter: mandatory ? { currency, mandatory } : { currency },
      ranges: [{ column: 'date', gte: period.from, lte: period.to }],
      column: 'amount',
    }).sum;
  }

  /** Groups spending by original currency and aggregates rate-match / unconverted stats in one query. */
  private currencyBreakdown(
    currency: string,
    period: DateRange,
  ): {
    rows: CurrencyMixRow[];
    rate_matches: RateMatchCounts;
    unconverted: UnconvertedSummary;
  } {
    const groups = this.view.sum({
      filter: { currency },
      ranges: [{ column: 'date', gte: period.from, lte: period.to }],
      column: 'amount',
      groupBy: ['original_currency', 'rate_match'],
    });

    const byCurrency = new Map<string, { amount: number; count: number }>();
    for (const g of groups) {
      if (g.filled > 0) {
        const entry = byCurrency.get(g.original_currency) ?? { amount: 0, count: 0 };
        entry.amount += g.sum ?? 0;
        entry.count += g.filled;
        byCurrency.set(g.original_currency, entry);
      }
    }

    const mix = [...byCurrency];
    const percents = shares(mix.map(([, e]) => e.amount));
    const rows: CurrencyMixRow[] = mix
      .map(([code, e], index) => ({
        currency: code,
        amount: e.amount,
        percent: percents[index],
        count: e.count,
      }))
      .sort((a, b) => b.amount - a.amount || a.currency.localeCompare(b.currency));

    return { rows, ...summarizeRateQuality(groups) };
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
      groupBy: ['category_id', 'mandatory', 'regular', 'subscription'],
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

  /** Extracts the partial calendar year if `currentPeriod` ends before Dec 31 of its year. */
  private partialYear(currentPeriod?: DateRange): { year: number; range: DateRange } | null {
    if (!currentPeriod) return null;
    const year = Number(currentPeriod.to.slice(0, 4));
    return currentPeriod.to < `${year}-12-31` ? { year, range: currentPeriod } : null;
  }

  /**
   * Checks the history options.
   * @param options - currency, range of years, and optional `current_period`.
   * @returns issues; empty when the options are valid.
   */
  private historyIssues(options: HistoryOptions): Issue[] {
    return historyIssues(options, this.currencies.defaultCodes());
  }

  /**
   * Checks the summary options.
   * @param options - currency and date range.
   * @returns issues; empty when the options are valid.
   */
  private summaryIssues(options: SummaryOptions): Issue[] {
    return periodReportIssues(options, this.currencies.defaultCodes());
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

/** The total and the expenses without a rate of groups summed by original currency and rate match. */
function expenseTotals(groups: (RateGroup & { sum: number | null })[]): ExpenseTotals {
  return {
    total: groups.reduce((sum, group) => sum + (group.sum ?? 0), 0),
    unconverted: summarizeRateQuality(groups).unconverted,
  };
}

/** Empty `Amounts` accumulator. */
function emptyAmounts(): Amounts {
  return {
    count: 0,
    subscription_count: 0,
    total: 0,
    subscription: 0,
    mandatory_regular: 0,
    mandatory_non_regular: 0,
    non_mandatory_regular: 0,
    non_mandatory_non_regular: 0,
    subscription_mandatory_regular: 0,
    subscription_mandatory_non_regular: 0,
    subscription_non_mandatory_regular: 0,
    subscription_non_mandatory_non_regular: 0,
  };
}

/** Accumulates one converted `sum` group into `target`; skips groups with null sum. */
function accumulateGroup(
  target: Amounts,
  g: { mandatory: boolean; regular: boolean; subscription: boolean; sum: number | null; filled: number },
): void {
  if (g.sum === null) return;
  target.count += g.filled;
  target.total += g.sum;
  if (g.subscription) {
    target.subscription_count += g.filled;
    target.subscription += g.sum;
  }
  if (g.mandatory && g.regular) {
    target.mandatory_regular += g.sum;
    if (g.subscription) target.subscription_mandatory_regular += g.sum;
  } else if (g.mandatory) {
    target.mandatory_non_regular += g.sum;
    if (g.subscription) target.subscription_mandatory_non_regular += g.sum;
  } else if (g.regular) {
    target.non_mandatory_regular += g.sum;
    if (g.subscription) target.subscription_non_mandatory_regular += g.sum;
  } else {
    target.non_mandatory_non_regular += g.sum;
    if (g.subscription) target.subscription_non_mandatory_non_regular += g.sum;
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
      count: sum.count + a.count,
      subscription_count: sum.subscription_count + a.subscription_count,
      total: sum.total + a.total,
      subscription: sum.subscription + a.subscription,
      mandatory_regular: sum.mandatory_regular + a.mandatory_regular,
      mandatory_non_regular: sum.mandatory_non_regular + a.mandatory_non_regular,
      non_mandatory_regular: sum.non_mandatory_regular + a.non_mandatory_regular,
      non_mandatory_non_regular: sum.non_mandatory_non_regular + a.non_mandatory_non_regular,
      subscription_mandatory_regular: sum.subscription_mandatory_regular + a.subscription_mandatory_regular,
      subscription_mandatory_non_regular: sum.subscription_mandatory_non_regular + a.subscription_mandatory_non_regular,
      subscription_non_mandatory_regular: sum.subscription_non_mandatory_regular + a.subscription_non_mandatory_regular,
      subscription_non_mandatory_non_regular:
        sum.subscription_non_mandatory_non_regular + a.subscription_non_mandatory_non_regular,
    }),
    emptyAmounts(),
  );
}

/** Amounts and count divided by `divisor` (0 when `divisor` is 0). */
function divideAmounts(a: Amounts, divisor: number): Amounts {
  return {
    count: divide(a.count, divisor),
    subscription_count: divide(a.subscription_count, divisor),
    total: divide(a.total, divisor),
    subscription: divide(a.subscription, divisor),
    mandatory_regular: divide(a.mandatory_regular, divisor),
    mandatory_non_regular: divide(a.mandatory_non_regular, divisor),
    non_mandatory_regular: divide(a.non_mandatory_regular, divisor),
    non_mandatory_non_regular: divide(a.non_mandatory_non_regular, divisor),
    subscription_mandatory_regular: divide(a.subscription_mandatory_regular, divisor),
    subscription_mandatory_non_regular: divide(a.subscription_mandatory_non_regular, divisor),
    subscription_non_mandatory_regular: divide(a.subscription_non_mandatory_regular, divisor),
    subscription_non_mandatory_non_regular: divide(a.subscription_non_mandatory_non_regular, divisor),
  };
}

/** Most categories the donut shows one by one; with more, the largest `DONUT_SLICES - 1` and `Other` are shown. */
const DONUT_SLICES = 10;

/** Category name of the slice that groups the smaller categories. */
const OTHER = 'Other';

/**
 * Slices of the expenses donut over the categories whose total is above 0: up to `DONUT_SLICES` one by one,
 * otherwise the largest ones, `Other`, and the folded tail categories.
 * @param rows - category rows of a summary, largest first.
 * @returns the slices, largest first, `Other` last, plus `other_categories`.
 */
function donutSlices(rows: SummaryRow[]): { slices: DonutSlice[]; other_categories: DonutSlice[] } {
  const slices = rows
    .filter((row) => row.total > 0)
    .map(({ category_id, category, color, total, total_percent }) => ({
      category_id,
      category,
      color,
      total,
      total_percent,
    }));
  const base = positiveSum(slices.map((slice) => slice.total));
  const folded = foldTopN<DonutSlice>(slices, DONUT_SLICES, (tail) => {
    const rest = tail.reduce((sum, s) => sum + s.total, 0);
    return { category_id: null, category: OTHER, color: null, total: rest, total_percent: percentage(rest, base) };
  });
  return { slices: folded.items, other_categories: folded.folded };
}

/** Summarizes the four `mandatory x regular` spending quadrants with top 3 contributing categories each. */
function buildQuadrants(
  periodAmounts: Map<number, Amounts>,
  periodTotals: Amounts,
  totals: SummaryRow,
  wholeTotals: Amounts,
  months: number,
  names: Map<number, string>,
  colors: Map<number, string>,
): QuadrantSummary[] {
  const quadrantShares = shares(QUADRANT_DEFS.map(({ field }) => totals[field]));
  return QUADRANT_DEFS.map(({ key, mandatory, regular, field, subField }, index) => {
    const total = totals[field];
    const subscription = periodTotals[subField];
    const top_categories: QuadrantCategory[] = [...periodAmounts]
      .filter(([, a]) => a[field] > 0)
      .map(([category_id, a]) => ({
        category_id,
        category: names.get(category_id) ?? '',
        color: colors.get(category_id) ?? null,
        amount: a[field],
      }))
      .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category))
      .slice(0, 3);
    return {
      key,
      mandatory,
      regular,
      total,
      share: quadrantShares[index],
      monthly_average: divide(wholeTotals[field], months),
      subscription,
      subscription_share: shares([subscription, total - subscription])[0],
      top_categories,
    };
  });
}

/**
 * The sum of the amounts above zero: what shares are counted among.
 * @param amounts - amounts with their signs.
 */
function positiveSum(amounts: number[]): number {
  return amounts.reduce((sum, amount) => (amount > 0 ? sum + amount : sum), 0);
}

/**
 * Summary row of one category, or the totals row. A share is counted among what is above zero, and a part below zero
 * has none. In a category row every grand percentage is a share of `base`; in the totals row the total is the whole,
 * and each pair shares it between its two parts. `*_of_category` is the share of a part in its pair inside the row.
 * @param category_id - category id.
 * @param category - category name.
 * @param color - category color, or `null` for the totals row.
 * @param a - the amounts of the row.
 * @param base - the sum of the category totals above zero; `null` for the totals row.
 */
function summaryRow(
  category_id: number | null,
  category: string,
  color: string | null,
  a: Amounts,
  base: number | null,
): SummaryRow {
  const mandatory = a.mandatory_regular + a.mandatory_non_regular;
  const non_mandatory = a.non_mandatory_regular + a.non_mandatory_non_regular;
  const regular = a.mandatory_regular + a.non_mandatory_regular;
  const non_regular = a.mandatory_non_regular + a.non_mandatory_non_regular;
  const subscription = a.subscription;
  const non_subscription = a.total - subscription;
  /** The two shares of a pair: among the categories in a category row, inside the pair in the totals row. */
  const pair = (first: number, second: number) => ({
    grand: base === null ? shares([first, second]) : [shareOf(first, base), shareOf(second, base)],
    own: shares([first, second]),
  });
  const [byMandatory, byRegular, bySubscription] = [
    pair(mandatory, non_mandatory),
    pair(regular, non_regular),
    pair(subscription, non_subscription),
  ];
  return {
    category_id,
    category,
    color,
    count: a.count,
    subscription_count: a.subscription_count,
    total: a.total,
    // The whole of what is above zero: none when the row adds up to less than nothing.
    total_percent: shareOf(a.total, base ?? a.total),
    mandatory,
    mandatory_percent: byMandatory.grand[0],
    mandatory_of_category: byMandatory.own[0],
    non_mandatory,
    non_mandatory_percent: byMandatory.grand[1],
    non_mandatory_of_category: byMandatory.own[1],
    regular,
    regular_percent: byRegular.grand[0],
    regular_of_category: byRegular.own[0],
    non_regular,
    non_regular_percent: byRegular.grand[1],
    non_regular_of_category: byRegular.own[1],
    subscription,
    subscription_percent: bySubscription.grand[0],
    subscription_of_category: bySubscription.own[0],
    non_subscription,
    non_subscription_percent: bySubscription.grand[1],
    non_subscription_of_category: bySubscription.own[1],
    mandatory_regular: a.mandatory_regular,
    mandatory_non_regular: a.mandatory_non_regular,
    non_mandatory_regular: a.non_mandatory_regular,
    non_mandatory_non_regular: a.non_mandatory_non_regular,
  };
}

/**
 * Comparison row of two sides' amounts.
 * @param category_id - category id, or `null` for the totals row.
 * @param category - category name.
 * @param color - category color, or `null` for the totals row.
 * @param first - amount, monthly average, and the base of the share of the first side.
 * @param second - amount, monthly average, and the base of the share of the second side.
 */
function comparisonRow(
  category_id: number | null,
  category: string,
  color: string | null,
  first: { plain: number; monthly: number; base: number },
  second: { plain: number; monthly: number; base: number },
): ComparisonRow {
  const plain = compare(first.plain, second.plain);
  const monthly = compare(first.monthly, second.monthly);
  const first_share = shareOf(first.plain, first.base);
  const second_share = shareOf(second.plain, second.base);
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
    first_share,
    second_share,
    share_shift: shareShift(first_share, second_share),
  };
}

/** Most categories the share shift list shows one by one; with more, the largest `SHARE_SHIFT_ROWS - 1` and `Other`. */
const SHARE_SHIFT_ROWS = 10;

/**
 * The share shift list of a comparison.
 * @param rows - the category rows of the comparison.
 * @param firstBase - the sum of the categories above zero of the first side.
 * @param secondBase - the sum of the categories above zero of the second side.
 * @returns the categories by the amounts of both sides together, largest first, then by name; `Other` last.
 */
function shareShiftList(rows: ComparisonRow[], firstBase: number, secondBase: number): ShareShiftRow[] {
  const row = (
    category_id: number | null,
    category: string,
    color: string | null,
    categories: number,
    first: number,
    second: number,
  ): ShareShiftRow => {
    const first_share = shareOf(first, firstBase);
    const second_share = shareOf(second, secondBase);
    const share_shift = shareShift(first_share, second_share);
    return { category_id, category, color, categories, first, second, first_share, second_share, share_shift };
  };
  const sorted = rows
    .map((r) => row(r.category_id, r.category, r.color, 1, r.first, r.second))
    .sort((a, b) => b.first + b.second - (a.first + a.second) || a.category.localeCompare(b.category));
  return foldTopN(sorted, SHARE_SHIFT_ROWS, (rest) =>
    row(
      null,
      OTHER,
      null,
      rest.length,
      rest.reduce((sum, r) => sum + r.first, 0),
      rest.reduce((sum, r) => sum + r.second, 0),
    ),
  ).items;
}

/**
 * Adds grouped sums up per category; groups without any converted amount are left out.
 * @param groups - sums by category, mandatory, and regular.
 * @returns amounts by category id.
 */
function foldAmounts(
  groups: {
    category_id: number;
    mandatory: boolean;
    regular: boolean;
    subscription: boolean;
    sum: number | null;
    filled: number;
  }[],
) {
  const result = new Map<number, Amounts>();
  for (const g of groups) {
    if (g.sum === null) continue;
    const a = result.get(g.category_id) ?? emptyAmounts();
    accumulateGroup(a, g);
    result.set(g.category_id, a);
  }
  return result;
}

/**
 * Growth % of a category: when `selectedYear` is given, compares `selectedYear` against `selectedYear - 1` (null if
 * the previous year is absent or both years are 0); otherwise compares the first non-zero completed year to the latest
 * completed year.
 */
function categoryGrowth(
  series: { year: number; amount: number }[],
  partialYear: number | null,
  selectedYear?: number,
): number | null {
  if (selectedYear !== undefined) {
    const curr = series.find((p) => p.year === selectedYear);
    const prev = series.find((p) => p.year === selectedYear - 1);
    if (!curr || !prev || (prev.amount === 0 && curr.amount === 0)) return null;
    return compare(prev.amount, curr.amount).diff_percent;
  }
  const eligible = partialYear === null ? series : series.filter((p) => p.year !== partialYear);
  const firstIdx = eligible.findIndex((p) => p.amount > 0);
  if (firstIdx === -1 || firstIdx >= eligible.length - 1) return null;
  const first = eligible[firstIdx].amount;
  const last = eligible[eligible.length - 1].amount;
  return percentage(last - first, first);
}

/** Sum of a map's values. */
function sumValues(map: Map<number, number>): number {
  return [...map.values()].reduce((sum, v) => sum + v, 0);
}
