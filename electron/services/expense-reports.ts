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
  positiveSum,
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
  current_period?: DateRange;
  selected_year?: number;
};

export type TopExpensesOptions = SummaryOptions & {
  category_id?: number;
  subscription?: boolean;
  limit?: number;
};

export type QuadrantKey = (typeof QUADRANT_DEFS)[number]['key'];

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
  top_categories: QuadrantCategory[];
};

export type SubscriptionSummary = {
  total: number;
  share: number | null;
  count: number;
  monthly_average: number;
  annualized_total: number | null;
  mandatory: number;
  non_mandatory: number;
  mandatory_percent: number | null;
};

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
  is_partial: boolean;
  rows: SummaryRow[];
  totals: SummaryRow;
  slices: DonutSlice[];
  other_categories: DonutSlice[];
  unconverted: UnconvertedSummary;
  rate_matches: RateMatchCounts;
  quadrants: QuadrantSummary[];
  subscriptions: SubscriptionSummary;
  annualized_total: number | null;
  previous_year_total: number | null;
  yoy_percent: number | null;
};

export type MonthlySummaryReport = { period: MonthlyDateRange; rows: SummaryRow[]; totals: SummaryRow };

export type MonthlyPoint = {
  month: number;
  total: number;
  mandatory: number;
  non_mandatory: number;
  regular: number;
  non_regular: number;
  subscription: number;
  non_subscription: number;
  count: number;
  partial: boolean;
  future: boolean;
};

export type CategoryMonthly = {
  category_id: number;
  months: number[];
};

export type MonthlyTimelineReport = {
  period: DateRange;
  whole_months: MonthlyDateRange;
  average: number;
  peak_month: number | null;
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

export type HistoryPoint = {
  year: number;
  total: number;
  mandatory: number;
  non_mandatory: number;
  regular: number;
  non_regular: number;
  yoy_percent: number | null;
  partial: boolean;
  annualized: number | null;
};

export type CategoryHistoryPoint = { year: number } & { [category_id: string]: number };

export type CategoryHistoryMeta = {
  category_id: number;
  category: string;
  color: string | null;
  total: number;
  growth_percent: number | null;
};

export type SubscriptionHistory = {
  total: number;
  growth_percent: number | null;
  points: { year: number; amount: number }[];
};

export type CategoryHistory = {
  categories: CategoryHistoryMeta[];
  points: CategoryHistoryPoint[];
  subscriptions: SubscriptionHistory;
};

export type ComparisonRow = {
  category_id: number | null;
  category: string;
  color: string | null;
  first: number;
  second: number;
  diff: number;
  diff_percent: number;
  first_share: number | null;
  second_share: number | null;
  share_shift: number | null;
};

export type ComparisonIndicator = { first: number; second: number; diff: number; diff_percent: number };

export type ShareShiftRow = {
  category_id: number | null;
  category: string;
  color: string | null;
  categories: number;
  first: number;
  second: number;
  first_share: number | null;
  second_share: number | null;
  share_shift: number | null;
};

export type ComparisonReport = {
  first: DateRange;
  second: DateRange;
  rows: ComparisonRow[];
  totals: ComparisonRow;
  indicators: { mandatory: ComparisonIndicator; regular: ComparisonIndicator; subscription: ComparisonIndicator };
  share_shift: ShareShiftRow[];
};

export type TrailingAverage = {
  period: MonthlyDateRange;
  total: number;
  monthly_average: number;
  mandatory: number;
  mandatory_monthly_average: number;
  unconverted: UnconvertedSummary;
};

export type ExpenseTotals = {
  total: number;
  unconverted: UnconvertedSummary;
};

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

const TOTAL = 'Total';

type SideTotals = {
  range: DateRange;
  plain: Map<number, number>;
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

const QUADRANT_TOP_CATEGORIES = 3;

const TOP_EXPENSES_DEFAULT = 5;
const TOP_EXPENSES_MAX = 50;

const CONVERTED_RATE_MATCHES: readonly RateMatch[] = ['exact', 'nearest', 'cross'];

export class ExpenseReportService {
  constructor(
    private readonly view: ReadRepository<ExpenseListRow>,
    private readonly categories: CategoryService,
    private readonly currencies: CurrencyService,
  ) {}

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

  monthlySummary(options: SummaryOptions): Result<MonthlySummaryReport> {
    const issues = this.summaryIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const period = wholeMonths({ from: options.from, to: options.to });
    return { ok: true, data: { period, ...this.table(options.currency, period, period.months) } };
  }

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

  currencyMix(options: SummaryOptions): Result<CurrencyMixReport> {
    const issues = this.summaryIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const period = { from: options.from, to: options.to };
    const { rows, rate_matches } = this.currencyBreakdown(options.currency, period);
    return { ok: true, data: { period, rows, rate_matches } };
  }

  topExpenses(options: TopExpensesOptions): Result<TopExpenseRow[]> {
    const issues = this.summaryIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const rawLimit = options.limit ?? TOP_EXPENSES_DEFAULT;
    const limit = Number.isFinite(rawLimit)
      ? Math.min(TOP_EXPENSES_MAX, Math.max(1, Math.trunc(rawLimit)))
      : TOP_EXPENSES_DEFAULT;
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
    const mandatory = this.mandatoryTotal(currency, period);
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

  comparison(options: ComparisonOptions): Result<ComparisonReport> {
    const issues = comparisonIssues(options, this.currencies.defaultCodes());
    if (issues.length > 0) return { ok: false, issues };
    const first = this.side(options.currency, options.first);
    const second = this.side(options.currency, options.second);
    const amount = (side: SideTotals, id: number) => side.plain.get(id) ?? 0;
    const names = this.categories.labelsBy('name');
    const colors = this.categories.labelsBy('color');
    const ids = new Set([...first.plain.keys(), ...second.plain.keys()]);
    const kept = [...ids].filter((id) => !isZeroUnknown(id, amount(first, id), amount(second, id)));
    const aboveZeroTotal = (side: SideTotals) => positiveSum(kept.map((id) => amount(side, id)));
    const [firstBase, secondBase] = [aboveZeroTotal(first), aboveZeroTotal(second)];
    const rows = kept
      .map((id) =>
        comparisonRow(
          id,
          names.get(id) ?? '',
          colors.get(id) ?? null,
          { plain: amount(first, id), base: firstBase },
          { plain: amount(second, id), base: secondBase },
        ),
      )
      .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff) || a.category.localeCompare(b.category));
    const wholeSide = (side: SideTotals) => {
      const plain = sumValues(side.plain);
      return { plain, base: plain };
    };
    const totals = comparisonRow(null, TOTAL, null, wholeSide(first), wholeSide(second));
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

  totals(period: DateRange, currency: string): ExpenseTotals {
    const groups = this.view.sum({
      filter: { currency },
      ranges: [{ column: 'date', gte: period.from, lte: period.to }],
      column: 'amount',
      groupBy: ['original_currency', 'rate_match'],
    });
    return expenseTotals(groups);
  }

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

  private table(
    currency: string,
    period: DateRange | null,
    divisor: number,
  ): { rows: SummaryRow[]; totals: SummaryRow } {
    const amounts = period ? this.amounts(currency, period.from, period.to) : new Map<number, Amounts>();
    return this.buildTable(amounts, divisor, this.categories.labelsBy('name'), this.categories.labelsBy('color'));
  }

  private buildTable(
    amounts: Map<number, Amounts>,
    divisor: number,
    names: Map<number, string>,
    colors: Map<number, string>,
  ): { rows: SummaryRow[]; totals: SummaryRow } {
    const scale = (a: Amounts) => divideAmounts(a, divisor);
    const all = scale(addAmounts([...amounts.values()]));
    const kept = [...amounts].filter(([id, a]) => !isZeroUnknown(id, a.total));
    const aboveZeroTotal = positiveSum(kept.map(([, a]) => scale(a).total));
    const rows = kept
      .map(([id, a]) => categoryRow(id, names.get(id) ?? '', colors.get(id) ?? null, scale(a), aboveZeroTotal))
      .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));
    return { rows, totals: totalsRow(all) };
  }

  private side(currency: string, range: DateRange): SideTotals {
    const requested = { from: range.from, to: range.to };
    const plain = this.amounts(currency, requested.from, requested.to);
    return {
      range: requested,
      plain: new Map([...plain].map(([id, a]) => [id, a.total])),
      all: addAmounts([...plain.values()]),
    };
  }

  private amounts(currency: string, from: string, to: string): Map<number, Amounts> {
    const groups = this.view.sum({
      filter: { currency },
      ranges: [{ column: 'date', gte: from, lte: to }],
      column: 'amount',
      groupBy: ['category_id', 'mandatory', 'regular', 'subscription'],
    });
    return foldAmounts(groups);
  }

  private periodTotal(currency: string, period: DateRange): number {
    return this.totalOf({ currency }, period);
  }

  private mandatoryTotal(currency: string, period: DateRange): number {
    return this.totalOf({ currency, mandatory: true }, period);
  }

  private totalOf(filter: { currency: string; mandatory?: true }, period: DateRange): number {
    return this.view.totals({
      filter,
      ranges: [{ column: 'date', gte: period.from, lte: period.to }],
      column: 'amount',
    }).sum;
  }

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

  private partialYear(currentPeriod?: DateRange): { year: number; range: DateRange } | null {
    if (!currentPeriod) return null;
    const year = Number(currentPeriod.to.slice(0, 4));
    return currentPeriod.to < `${year}-12-31` ? { year, range: currentPeriod } : null;
  }

  private historyIssues(options: HistoryOptions): Issue[] {
    return historyIssues(options, this.currencies.defaultCodes());
  }

  private summaryIssues(options: SummaryOptions): Issue[] {
    return periodReportIssues(options, this.currencies.defaultCodes());
  }

  private currencyIssues(currency: string): Issue[] {
    return currencyIssues(currency, this.currencies.defaultCodes());
  }
}

function expenseTotals(groups: (RateGroup & { sum: number | null })[]): ExpenseTotals {
  return {
    total: groups.reduce((sum, group) => sum + (group.sum ?? 0), 0),
    unconverted: summarizeRateQuality(groups).unconverted,
  };
}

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

function isZeroUnknown(id: number, ...amounts: number[]): boolean {
  return id === UNKNOWN_CATEGORY_ID && amounts.every((a) => a === 0);
}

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

const DONUT_SLICES = 10;

const OTHER = 'Other';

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
      .slice(0, QUADRANT_TOP_CATEGORIES);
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

type PairShares = (first: number, second: number) => (number | null)[];

function categoryRow(
  category_id: number,
  category: string,
  color: string | null,
  a: Amounts,
  aboveZeroTotal: number,
): SummaryRow {
  const amongCategories: PairShares = (first, second) => [
    shareOf(first, aboveZeroTotal),
    shareOf(second, aboveZeroTotal),
  ];
  return summaryRow(category_id, category, color, a, amongCategories, shareOf(a.total, aboveZeroTotal));
}

function totalsRow(a: Amounts): SummaryRow {
  const insidePair: PairShares = (first, second) => shares([first, second]);
  return summaryRow(null, TOTAL, null, a, insidePair, shareOf(a.total, a.total));
}

function summaryRow(
  category_id: number | null,
  category: string,
  color: string | null,
  a: Amounts,
  grandShares: PairShares,
  total_percent: number | null,
): SummaryRow {
  const mandatory = a.mandatory_regular + a.mandatory_non_regular;
  const non_mandatory = a.non_mandatory_regular + a.non_mandatory_non_regular;
  const regular = a.mandatory_regular + a.non_mandatory_regular;
  const non_regular = a.mandatory_non_regular + a.non_mandatory_non_regular;
  const subscription = a.subscription;
  const non_subscription = a.total - subscription;
  const pair = (first: number, second: number) => ({
    grand: grandShares(first, second),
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
    total_percent,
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

function comparisonRow(
  category_id: number | null,
  category: string,
  color: string | null,
  first: { plain: number; base: number },
  second: { plain: number; base: number },
): ComparisonRow {
  const plain = compare(first.plain, second.plain);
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
    first_share,
    second_share,
    share_shift: shareShift(first_share, second_share),
  };
}

const SHARE_SHIFT_ROWS = 10;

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

type YearAmount = { year: number; amount: number };

function categoryGrowth(series: YearAmount[], partialYear: number | null, selectedYear?: number): number | null {
  return selectedYear === undefined
    ? firstToLatestWholeYearGrowth(series, partialYear)
    : selectedYearGrowth(series, selectedYear);
}

function selectedYearGrowth(series: YearAmount[], selectedYear: number): number | null {
  const curr = series.find((p) => p.year === selectedYear);
  const prev = series.find((p) => p.year === selectedYear - 1);
  if (!curr || !prev || (prev.amount === 0 && curr.amount === 0)) return null;
  return compare(prev.amount, curr.amount).diff_percent;
}

function firstToLatestWholeYearGrowth(series: YearAmount[], partialYear: number | null): number | null {
  const eligible = partialYear === null ? series : series.filter((p) => p.year !== partialYear);
  const firstIdx = eligible.findIndex((p) => p.amount > 0);
  if (firstIdx === -1 || firstIdx >= eligible.length - 1) return null;
  const first = eligible[firstIdx].amount;
  const last = eligible[eligible.length - 1].amount;
  return percentage(last - first, first);
}

function sumValues(map: Map<number, number>): number {
  return [...map.values()].reduce((sum, v) => sum + v, 0);
}
