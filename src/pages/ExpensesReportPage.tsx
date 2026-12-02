import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleDollarSign, History, LayoutDashboard, Lightbulb } from 'lucide-react';
import { EmptyState, Spinner, Tabs, TextButton, ToggleGroup, Tooltip } from '../components/base';
import type { Tab } from '../components/base';
import {
  CategorySparklineGrid,
  ColorDot,
  CurrencyMixCard,
  DonutChart,
  KpiAverageCard,
  KpiSplitCard,
  KpiStrip,
  KpiTotalCard,
  QuadrantMatrix,
  RankedBarsChart,
  ReportPage,
  ReportPeriodBar,
  ReportSection,
  ReportTable,
  StackedBarChart,
  SubscriptionsSpotlightCard,
  TopRecordsCard,
  reportCsv,
} from '../components/reports';
import type {
  CategorySparklineItem,
  ChartTooltipRow,
  DonutSlice,
  QuadrantCardData,
  RankedBarItem,
  ReportData,
  ReportSort,
  StackedBarPoint,
  StackedBarSeries,
  TopRecordItem,
} from '../components/reports';
import {
  countOf,
  formatAmount,
  formatCompactAmount,
  formatDate,
  formatNumber,
  formatPercent,
  withSymbol,
} from '../format/formatters';
import { chartSeriesColors } from '../styles/chart-colors';
import type {
  CategoryHistory,
  CurrencyMixReport,
  DateRange,
  DonutSlice as ServiceDonutSlice,
  HistoryPoint,
  MonthlyDateRange,
  MonthlySummaryReport,
  MonthlyTimelineReport,
  QuadrantKey,
  Result,
  SummaryReport,
  TopExpenseRow,
} from '@services';
import type { ExpenseInitialFilter } from './ExpensesPage';
import type { Month } from './data/records';
import { buildBreakdownRows, expenseBreakdownColumns } from './reports/expense-columns';
import type { BreakdownMode, BreakdownRow } from './reports/expense-columns';
import type { ReportLink, ReportView } from './reports/links';
import { useReport } from './reports/useReport';
import type { ReportScope } from './reports/useReport';
import { useReportExport } from './reports/useReportExport';
import { reportYears } from './reports/years';

type ReportTab = 'overview' | 'insights' | 'history';
type CategoryView = 'bars' | 'donut';
type TimelineMode = 'mandatory' | 'regular' | 'subscription' | 'total';
type HistoryMode = 'mandatory' | 'regular';

type WithCurrency<T> = T & { symbol: string; currency: string };

type CategoryTopEntry = { status: 'ready'; items: TopExpenseRow[] } | { status: 'error' };

type PeriodMeta = {
  period: DateRange;
  whole_months: MonthlyDateRange;
  unconverted: SummaryReport['unconverted'];
  currency: string;
  symbol: string;
};

export type ExpensesReportPageProps = {
  scope: ReportScope;
  /** Opens a page of Data with filters; `view` is where the user was, to come back to. */
  onOpenData?: (link: ReportLink, view: ReportView) => void;
  onOpenCurrencies?: () => void;
};

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

const REPORT_TABS: readonly Tab<ReportTab>[] = [
  { value: 'overview', label: 'Overview', icon: LayoutDashboard },
  { value: 'insights', label: 'Insights', icon: Lightbulb },
  { value: 'history', label: 'History', icon: History },
];

const CATEGORY_VIEW_OPTIONS = [
  { value: 'donut' as const, label: 'Donut' },
  { value: 'bars' as const, label: 'Ranked Bars' },
];

const BREAKDOWN_MODE_OPTIONS = [
  { value: 'yearly' as const, label: 'Yearly' },
  { value: 'monthly' as const, label: 'Monthly Avg' },
];

const TIMELINE_MODE_OPTIONS = [
  { value: 'mandatory' as const, label: 'Mandatory / Optional' },
  { value: 'regular' as const, label: 'Regular / One-off' },
  { value: 'subscription' as const, label: 'Subs / Other' },
  { value: 'total' as const, label: 'Total Only' },
];

const HISTORY_MODE_OPTIONS = [
  { value: 'mandatory' as const, label: 'Mandatory Split' },
  { value: 'regular' as const, label: 'Regularity Split' },
];

const QUADRANT_META: Record<QuadrantKey, { title: string; subtitle: string; description: string; color: string }> = {
  fixed_essentials: {
    title: 'Fixed Essentials',
    subtitle: 'Mandatory · Regular',
    description: 'Baseline',
    color: chartSeriesColors.quadrantFixed,
  },
  irregular_essentials: {
    title: 'Irregular Essentials',
    subtitle: 'Mandatory · One-off',
    description: 'Essential spikes',
    color: chartSeriesColors.quadrantIrregular,
  },
  recurring_lifestyle: {
    title: 'Recurring Lifestyle',
    subtitle: 'Optional · Regular',
    description: 'Subscriptions & habits',
    color: chartSeriesColors.quadrantLifestyle,
  },
  one_off_discretionary: {
    title: 'One-off Discretionary',
    subtitle: 'Optional · One-off',
    description: 'Most flexible spend',
    color: chartSeriesColors.quadrantDiscretionary,
  },
};

/** Data currently shown by a section: the ready answer, or the previous one while reloading. */
function shownOf<T>(data: ReportData<T>): T | undefined {
  return data.status === 'ready' ? data.data : data.status === 'loading' ? data.previous : undefined;
}

/** Formats the whole-month range used for monthly averages, e.g. `Jan–Oct · 10 whole months`. */
function monthlyDivisorNote(wm: MonthlyDateRange): string {
  if (wm.months <= 0) return countOf(0, 'whole month');
  const fromIdx = Number(wm.from.slice(5, 7)) - 1;
  const toIdx = Number(wm.to.slice(5, 7)) - 1;
  const fromLabel = SHORT_MONTHS[fromIdx];
  const toLabel = SHORT_MONTHS[toIdx];
  const monthsText = countOf(wm.months, 'whole month');
  if (!fromLabel || !toLabel) return monthsText;
  return fromIdx === toIdx ? `${fromLabel} · ${monthsText}` : `${fromLabel}–${toLabel} · ${monthsText}`;
}

/** Converts a backend donut slice to the chart's slice shape; "Other" uses the fixed gray color. */
function toDonutSlice(slice: ServiceDonutSlice): DonutSlice {
  return {
    key: String(slice.category_id ?? 'other'),
    name: slice.category,
    color: slice.color ?? chartSeriesColors.other,
    amount: slice.total,
    // A slice is a category above zero, which has a share.
    share: slice.total_percent ?? 0,
  };
}

/** Converts a backend top expense row into the display card item shape. */
function toTopRecordItem(row: TopExpenseRow): TopRecordItem {
  return {
    id: row.id,
    date: row.date,
    description: row.description,
    category: row.category,
    color: row.color,
    originalAmount: row.original_amount,
    originalCurrency: row.original_currency,
    amount: row.amount,
    mark: row.subscription ? (
      <Tooltip content="Subscription">
        <CircleDollarSign
          role="img"
          aria-label="Subscription"
          className="inline-block size-3.5 shrink-0"
          style={{ color: chartSeriesColors.subscription }}
        />
      </Tooltip>
    ) : undefined,
  };
}

/**
 * The category chart's state of the summary: empty when no category has positive spending (e.g. net refunds), though
 * Expense Breakdown still lists them.
 */
function categoryChartOf<T extends Pick<SummaryReport, 'slices'>>(summary: ReportData<T>): ReportData<T> {
  if (summary.status === 'ready' && summary.data.slices.length === 0) return { status: 'empty' };
  // Reloading away from such a year shows no empty chart under the spinner.
  if (summary.status === 'loading' && summary.previous?.slices.length === 0) return { status: 'loading' };
  return summary;
}

/** Subscriptions Spotlight content: the summary's subscription totals with the largest subscription charges. */
type SubscriptionsSpotlight = WithCurrency<
  Pick<SummaryReport, 'subscriptions' | 'is_partial'> & { items: TopExpenseRow[] }
>;

/**
 * Combines `summary` and `top` states into the Subscriptions Spotlight section state: empty when there are no
 * subscription expenses in the period.
 */
function subscriptionsSpotlightOf(
  summary: ReportData<WithCurrency<SummaryReport>>,
  top: ReportData<WithCurrency<{ items: TopExpenseRow[] }>>,
): ReportData<SubscriptionsSpotlight> {
  if (summary.status === 'error' || top.status === 'error') return { status: 'error' };
  if (summary.status === 'empty') return { status: 'empty' };
  if (summary.status === 'ready' && summary.data.subscriptions.total <= 0) return { status: 'empty' };
  if (summary.status === 'ready' && (top.status === 'ready' || top.status === 'empty')) {
    return { status: 'ready', data: { ...summary.data, items: top.status === 'ready' ? top.data.items : [] } };
  }
  const prevSummary = shownOf(summary);
  if (!prevSummary || prevSummary.subscriptions.total <= 0) return { status: 'loading' };
  // The previous top charges belong to the previous totals only while both calls are still reloading.
  const prevItems = summary.status === 'loading' && top.status === 'loading' ? (top.previous?.items ?? []) : [];
  return { status: 'loading', previous: { ...prevSummary, items: prevItems } };
}

/** Subtitle for Expenses by Category: active category count and top-2 concentration when at least 2 categories exist. */
function categorySubtitle(summary: SummaryReport | undefined): string | undefined {
  if (!summary) return undefined;
  const active = summary.rows.filter((r) => r.total > 0).sort((a, b) => b.total - a.total);
  if (active.length === 0) return undefined;
  const base = countOf(active.length, 'active category');
  if (active.length < 2) return base;
  const topTwoShare = (active[0].total_percent ?? 0) + (active[1].total_percent ?? 0);
  return `${base} · Top 2 (${active[0].category}, ${active[1].category}) account for ${formatPercent(topTwoShare)}`;
}

/** Combines `summary` and `monthly` states into the unified Expense Breakdown section state. */
function breakdownOf(
  summary: ReportData<WithCurrency<SummaryReport>>,
  monthly: ReportData<WithCurrency<MonthlySummaryReport>>,
): ReportData<WithCurrency<{ rows: BreakdownRow[]; total: BreakdownRow; period: DateRange }>> {
  if (summary.status === 'error' || monthly.status === 'error') return { status: 'error' };
  if (summary.status === 'empty') return { status: 'empty' };
  if (summary.status === 'ready' && (monthly.status === 'ready' || monthly.status === 'empty')) {
    const monthlyData = monthly.status === 'ready' ? monthly.data : null;
    return {
      status: 'ready',
      data: {
        ...buildBreakdownRows(summary.data, monthlyData),
        period: summary.data.period,
        symbol: summary.data.symbol,
        currency: summary.data.currency,
      },
    };
  }
  const prevSummary = shownOf(summary);
  const prevMonthly = shownOf(monthly);
  if (prevSummary) {
    const matchingMonthly = prevMonthly && prevMonthly.currency === prevSummary.currency ? prevMonthly : null;
    return {
      status: 'loading',
      previous: {
        ...buildBreakdownRows(prevSummary, matchingMonthly),
        period: prevSummary.period,
        symbol: prevSummary.symbol,
        currency: prevSummary.currency,
      },
    };
  }
  return { status: 'loading' };
}

/** Ranked bar items for positive categories, largest first. */
function rankedBarsOf(summary: SummaryReport): RankedBarItem[] {
  return summary.rows
    .filter((row) => row.total > 0 && row.category_id !== null)
    .sort((a, b) => b.total - a.total)
    .map((row) => ({
      key: String(row.category_id),
      name: row.category,
      color: row.color ?? chartSeriesColors.other,
      amount: row.total,
      share: row.total_percent ?? 0,
      splitAmount: row.mandatory,
      count: row.count,
    }));
}

/** Series definition for the Monthly Spending Timeline chart. */
function timelineSeries(mode: TimelineMode): StackedBarSeries[] {
  if (mode === 'mandatory') {
    return [
      { key: 'mandatory', name: 'Mandatory', color: chartSeriesColors.mandatory },
      { key: 'non_mandatory', name: 'Optional', color: chartSeriesColors.nonMandatory },
    ];
  }
  if (mode === 'regular') {
    return [
      { key: 'regular', name: 'Regular', color: chartSeriesColors.regular },
      { key: 'non_regular', name: 'One-off', color: chartSeriesColors.nonRegular },
    ];
  }
  if (mode === 'subscription') {
    return [
      { key: 'subscription', name: 'Subscriptions', color: chartSeriesColors.subscription },
      { key: 'non_subscription', name: 'Other', color: chartSeriesColors.nonSubscription },
    ];
  }
  return [{ key: 'total', name: 'Total', color: chartSeriesColors.total }];
}

/** Chart points for Monthly Spending Timeline. */
function timelinePoints(timeline: WithCurrency<MonthlyTimelineReport>, mode: TimelineMode): StackedBarPoint[] {
  const series = timelineSeries(mode);
  return timeline.points.map((point) => {
    const values: Record<string, number> = {
      total: point.total,
      mandatory: point.mandatory,
      non_mandatory: point.non_mandatory,
      regular: point.regular,
      non_regular: point.non_regular,
      subscription: point.subscription,
      non_subscription: point.non_subscription,
    };
    const tooltipRows: ChartTooltipRow[] = [
      { label: 'Total', value: withSymbol(formatAmount(point.total), timeline.symbol) },
    ];
    if (mode !== 'total') {
      for (const s of series) {
        tooltipRows.push({
          color: s.color,
          label: s.name,
          value: withSymbol(formatAmount(values[s.key] ?? 0), timeline.symbol),
        });
      }
    }
    tooltipRows.push({ label: 'Expenses', value: formatNumber(point.count, 0) });
    return {
      key: String(point.month),
      label: SHORT_MONTHS[point.month - 1],
      values,
      total: point.total,
      partial: point.partial,
      future: point.future,
      tooltipRows,
    };
  });
}

/** Series definition for the Expense History stacked bar chart. */
function historySeries(mode: HistoryMode): StackedBarSeries[] {
  if (mode === 'regular') {
    return [
      { key: 'regular', name: 'Regular', color: chartSeriesColors.regular },
      { key: 'non_regular', name: 'One-off', color: chartSeriesColors.nonRegular },
    ];
  }
  return [
    { key: 'mandatory', name: 'Mandatory', color: chartSeriesColors.mandatory },
    { key: 'non_mandatory', name: 'Optional', color: chartSeriesColors.nonMandatory },
  ];
}

/** Chart points for Expense History, including YoY labels and annualized projection caps on partial years. */
function historyPoints(points: HistoryPoint[], symbol: string, mode: HistoryMode): StackedBarPoint[] {
  const series = historySeries(mode);
  return points.map((point) => {
    const values: Record<string, number> = {
      mandatory: point.mandatory,
      non_mandatory: point.non_mandatory,
      regular: point.regular,
      non_regular: point.non_regular,
    };

    let topLabel: string | undefined;
    let topLabelTone: StackedBarPoint['topLabelTone'];
    if (point.partial && point.annualized !== null) {
      topLabel = `Est. ${withSymbol(formatCompactAmount(point.annualized), symbol)}`;
      topLabelTone = 'muted';
    } else if (point.yoy_percent !== null) {
      topLabel = `${point.yoy_percent > 0 ? '+' : ''}${formatPercent(point.yoy_percent)}`;
      topLabelTone = point.yoy_percent > 0 ? 'danger' : point.yoy_percent < 0 ? 'success' : 'muted';
    }

    const tooltipRows: ChartTooltipRow[] = [
      { label: 'Total', value: withSymbol(formatAmount(point.total), symbol) },
      ...series.map((s) => ({
        color: s.color,
        label: s.name,
        value: withSymbol(formatAmount(values[s.key] ?? 0), symbol),
      })),
    ];
    if (point.partial && point.annualized !== null) {
      tooltipRows.push({ label: 'Projected full year', value: withSymbol(formatAmount(point.annualized), symbol) });
    }
    if (point.yoy_percent !== null) {
      tooltipRows.push({
        label: 'Change vs previous',
        value: `${point.yoy_percent > 0 ? '+' : ''}${formatPercent(point.yoy_percent)}`,
      });
    }

    return {
      key: String(point.year),
      label: String(point.year),
      values,
      total: point.total,
      partial: point.partial,
      projectedTotal: point.partial ? point.annualized : null,
      topLabel,
      topLabelTone,
      tooltipRows,
    };
  });
}

/** Builds ranked sparkline items from `categoryHistory`, comparing `selectedYear` against `selectedYear - 1`. */
function sparklineItemsOf(
  ch: CategoryHistory,
  partialYears: ReadonlySet<number>,
  selectedYear: number,
): CategorySparklineItem[] {
  const ranked = [...ch.categories].sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));
  const categoryItems: CategorySparklineItem[] = ranked.map((cat) => {
    const key = String(cat.category_id);
    const points = ch.points.map((pt) => ({
      year: pt.year,
      amount: pt[key] ?? 0,
      partial: partialYears.has(pt.year),
    }));
    const prevPt = points.find((pt) => pt.year === selectedYear - 1);
    const currPt = points.find((pt) => pt.year === selectedYear);
    const firstFallback = points.find((pt) => pt.amount > 0) ?? points[0];
    const latestFallback = currPt ?? points[points.length - 1];
    const left = prevPt && currPt ? prevPt : firstFallback;
    const right = prevPt && currPt ? currPt : latestFallback;
    return {
      key: String(cat.category_id),
      name: cat.category,
      color: cat.color ?? chartSeriesColors.other,
      points,
      growthPercent: cat.growth_percent,
      firstYear: left?.year ?? selectedYear,
      firstAmount: left?.amount ?? 0,
      latestYear: right?.year ?? selectedYear,
      latestAmount: right?.amount ?? 0,
    };
  });

  if (ch.subscriptions.total > 0) {
    const subPoints = ch.subscriptions.points.map((pt) => ({
      year: pt.year,
      amount: pt.amount,
      partial: partialYears.has(pt.year),
    }));
    const prevPt = subPoints.find((pt) => pt.year === selectedYear - 1);
    const currPt = subPoints.find((pt) => pt.year === selectedYear);
    const firstFallback = subPoints.find((pt) => pt.amount > 0) ?? subPoints[0];
    const latestFallback = currPt ?? subPoints[subPoints.length - 1];
    const left = prevPt && currPt ? prevPt : firstFallback;
    const right = prevPt && currPt ? currPt : latestFallback;
    const allSubsItem: CategorySparklineItem = {
      key: 'subscriptions',
      name: 'All Subscriptions',
      color: chartSeriesColors.subscription,
      points: subPoints,
      growthPercent: ch.subscriptions.growth_percent,
      firstYear: left?.year ?? selectedYear,
      firstAmount: left?.amount ?? 0,
      latestYear: right?.year ?? selectedYear,
      latestAmount: right?.amount ?? 0,
    };
    return [allSubsItem, ...categoryItems];
  }

  return categoryItems;
}

const findScrollContainer = (el: HTMLElement): HTMLElement | null => {
  let parent = el.parentElement;
  while (parent) {
    const overflowY = getComputedStyle(parent).overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && parent.scrollHeight > parent.clientHeight) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return el.closest('main');
};

/** Reports → Expenses ([user-interface.md 6.1](../../docs/design/user-interface.md#61-reports-expenses)). */
export function ExpensesReportPage({ scope, onOpenData, onOpenCurrencies }: ExpensesReportPageProps) {
  const { year, currency, currencySymbol } = scope;
  const scopeKey = `${year}-${currency}`;

  const [tab, setTab] = useState<ReportTab>('overview');
  const [categoryView, setCategoryView] = useState<CategoryView>('donut');
  const [breakdownMode, setBreakdownMode] = useState<BreakdownMode>('yearly');
  const [breakdownSort, setBreakdownSort] = useState<ReportSort | null>(null);
  const [selection, setSelection] = useState<{ scope: string; key: string } | null>(null);
  const [timelineMode, setTimelineMode] = useState<TimelineMode>('mandatory');
  const [historyMode, setHistoryMode] = useState<HistoryMode>('mandatory');
  const [refreshGen, setRefreshGen] = useState(0);
  const [categoryTopCache, setCategoryTopCache] = useState<Record<string, CategoryTopEntry>>({});
  const [periodMeta, setPeriodMeta] = useState<PeriodMeta | null>(null);
  const breakdownRef = useRef<HTMLDivElement>(null);
  const pendingScrollKey = useRef<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const selectedCategoryKey = selection?.scope === scopeKey ? selection.key : null;

  const yearSummary = async () => {
    const { period } = await reportYears(year);
    return { from: period.from, to: period.to, currency };
  };

  // Each answer keeps the currency & symbol it was asked in so loading a new currency keeps previous labels intact.
  const keepCurrency = <T,>(result: Result<T>): Result<WithCurrency<T>> =>
    result.ok ? { ok: true, data: { ...result.data, symbol: currencySymbol, currency } } : result;

  const report = useReport([year, currency], {
    summary: {
      load: async () => {
        const result = await window.api.expenseReports.summary(await yearSummary());
        if (result.ok) {
          setPeriodMeta({
            period: result.data.period,
            whole_months: result.data.whole_months,
            unconverted: result.data.unconverted,
            currency,
            symbol: currencySymbol,
          });
        }
        return keepCurrency(result);
      },
      isEmpty: (summary: WithCurrency<SummaryReport>) => summary.rows.length === 0,
    },
    monthly: {
      load: async () => keepCurrency(await window.api.expenseReports.monthlySummary(await yearSummary())),
      isEmpty: (monthly: WithCurrency<MonthlySummaryReport>) => monthly.rows.length === 0,
    },
    timeline: {
      load: async () => keepCurrency(await window.api.expenseReports.monthlyTimeline(await yearSummary())),
      isEmpty: (timeline: WithCurrency<MonthlyTimelineReport>) => timeline.points.every((p) => p.total === 0),
    },
    currencyMix: {
      load: async () => keepCurrency(await window.api.expenseReports.currencyMix(await yearSummary())),
      isEmpty: (mix: WithCurrency<CurrencyMixReport>) => mix.rows.length === 0,
    },
    topExpenses: {
      load: async () => {
        const result = await window.api.expenseReports.topExpenses({ ...(await yearSummary()), limit: 5 });
        return result.ok ? { ok: true, data: { items: result.data, symbol: currencySymbol, currency } } : result;
      },
      isEmpty: (top: WithCurrency<{ items: TopExpenseRow[] }>) => top.items.length === 0,
    },
    topSubscriptions: {
      load: async () => {
        const result = await window.api.expenseReports.topExpenses({
          ...(await yearSummary()),
          subscription: true,
          limit: 5,
        });
        return result.ok ? { ok: true, data: { items: result.data, symbol: currencySymbol, currency } } : result;
      },
      isEmpty: (top: WithCurrency<{ items: TopExpenseRow[] }>) => top.items.length === 0,
    },
    history: {
      load: async () => {
        const { latestPeriod, range } = await reportYears(year);
        const result = await window.api.expenseReports.history({
          ...range,
          currency,
          current_period: { from: latestPeriod.from, to: latestPeriod.to },
        });
        return result.ok ? { ok: true, data: { points: result.data, symbol: currencySymbol, currency } } : result;
      },
      isEmpty: (history: WithCurrency<{ points: HistoryPoint[] }>) => history.points.every((p) => p.total === 0),
    },
    categoryHistory: {
      load: async () => {
        const { latestPeriod, range } = await reportYears(year);
        return keepCurrency(
          await window.api.expenseReports.categoryHistory({
            ...range,
            currency,
            current_period: { from: latestPeriod.from, to: latestPeriod.to },
            selected_year: year,
          }),
        );
      },
      isEmpty: (ch: WithCurrency<CategoryHistory>) => ch.categories.length === 0,
    },
  });

  /** Opens Data → Expenses with `filter`, remembering where the user was scrolled on the report. */
  const onOpenExpenses = onOpenData
    ? (filter: ExpenseInitialFilter) => {
        const container = rootRef.current ? findScrollContainer(rootRef.current) : null;
        onOpenData(
          { page: 'data/expenses', filters: filter },
          {
            scrollTop: container?.scrollTop ?? 0,
          },
        );
      }
    : undefined;

  const handleRefresh = () => {
    setCategoryTopCache({});
    setRefreshGen((n) => n + 1);
    report.refresh();
  };

  const summaryShown = shownOf(report.data.summary);
  const monthlyShown = shownOf(report.data.monthly);
  const timelineShown = shownOf(report.data.timeline);
  const historyShown = shownOf(report.data.history);
  const breakdownData = useMemo(
    () => breakdownOf(report.data.summary, report.data.monthly),
    [report.data.summary, report.data.monthly],
  );

  const columns = useMemo(() => expenseBreakdownColumns({ currency, mode: breakdownMode }), [currency, breakdownMode]);

  // On-demand fetch of the top 5 expenses for the currently expanded category row, cached per scope + refresh.
  const expandedCategoryId = selectedCategoryKey !== null ? Number(selectedCategoryKey) : null;
  const expandedCacheKey =
    expandedCategoryId !== null ? `${year}-${currency}-${refreshGen}-${expandedCategoryId}` : null;
  const expandedPeriod = summaryShown?.period;
  const expandedCached = expandedCacheKey !== null ? categoryTopCache[expandedCacheKey] : undefined;

  useEffect(() => {
    if (expandedCategoryId === null || !expandedCacheKey || !expandedPeriod || expandedCached !== undefined) return;
    let cancelled = false;
    window.api.expenseReports
      .topExpenses({
        from: expandedPeriod.from,
        to: expandedPeriod.to,
        currency,
        category_id: expandedCategoryId,
        limit: 5,
      })
      .then(
        (result) => {
          if (cancelled) return;
          setCategoryTopCache((prev) => ({
            ...prev,
            [expandedCacheKey]: result.ok ? { status: 'ready', items: result.data } : { status: 'error' },
          }));
        },
        () => {
          if (cancelled) return;
          setCategoryTopCache((prev) => ({ ...prev, [expandedCacheKey]: { status: 'error' } }));
        },
      );
    return () => {
      cancelled = true;
    };
  }, [expandedCategoryId, expandedCacheKey, expandedPeriod, expandedCached, currency]);

  const exporter = useReportExport();
  const empty = `No data available for ${year}`;

  const scrollToExpandedCategory = (key: string) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const root = breakdownRef.current;
        if (!root) return;
        const row = root.querySelector<HTMLElement>(`tr[data-row-key="${key}"]`);
        if (!row) return;
        const expanded = root.querySelector<HTMLElement>(`tr[data-expanded-key="${key}"]`);
        const endEl = (expanded?.nextElementSibling as HTMLElement | null) ?? expanded ?? row;
        const container = findScrollContainer(row);
        if (container) {
          const containerRect = container.getBoundingClientRect();
          const rowRect = row.getBoundingClientRect();
          const endRect = endEl.getBoundingClientRect();
          const margin = 16;
          const topTarget = container.scrollTop + (rowRect.top - containerRect.top) - margin;
          const bottomTarget = container.scrollTop + (endRect.bottom - containerRect.bottom) + margin;
          if (rowRect.top < containerRect.top + margin) {
            container.scrollTo({ top: Math.max(0, topTarget), behavior: 'smooth' });
          } else if (endRect.bottom > containerRect.bottom - margin) {
            container.scrollTo({ top: Math.min(bottomTarget, topTarget), behavior: 'smooth' });
          }
          return;
        }
        endEl.scrollIntoView({ behavior: 'smooth', block: 'end' });
      });
    });
  };

  useEffect(() => {
    if (pendingScrollKey.current === null || pendingScrollKey.current !== selectedCategoryKey || !expandedCached)
      return;
    const key = pendingScrollKey.current;
    pendingScrollKey.current = null;
    scrollToExpandedCategory(key);
  }, [selectedCategoryKey, expandedCached]);

  const selectCategoryFromChart = (key: string) => {
    pendingScrollKey.current = key;
    setSelection({ scope: scopeKey, key });
    scrollToExpandedCategory(key);
  };

  const toggleCategoryRow = (row: BreakdownRow) => {
    if (row.category_id === null) return;
    const key = String(row.category_id);
    setSelection((prev) => (prev?.scope === scopeKey && prev.key === key ? null : { scope: scopeKey, key }));
  };

  const partialYears = useMemo(() => {
    const set = new Set<number>();
    if (historyShown) {
      for (const pt of historyShown.points) {
        if (pt.partial) set.add(pt.year);
      }
    }
    return set;
  }, [historyShown]);

  const kpiMonthlyAverage = summaryShown
    ? monthlyShown && monthlyShown.currency === summaryShown.currency
      ? monthlyShown.totals.total
      : summaryShown.whole_months.months > 0
        ? summaryShown.totals.total / summaryShown.whole_months.months
        : 0
    : 0;

  const periodInfo = summaryShown ?? periodMeta;
  const overviewEmpty = report.data.summary.status === 'empty';
  const insightsEmpty =
    report.data.summary.status === 'empty' &&
    report.data.timeline.status === 'empty' &&
    report.data.currencyMix.status === 'empty' &&
    report.data.topExpenses.status === 'empty';
  const historyEmpty = report.data.history.status === 'empty' && report.data.categoryHistory.status === 'empty';

  return (
    <ReportPage title="Expenses Report" stale={report.stale} onRefresh={handleRefresh}>
      <div ref={rootRef} className="flex flex-col gap-4">
        {periodInfo && (
          <ReportPeriodBar
            period={`${formatDate(periodInfo.period.from)} – ${formatDate(periodInfo.period.to)}`}
            monthlyNote={monthlyDivisorNote(periodInfo.whole_months)}
            unconverted={
              periodInfo.unconverted.count > 0
                ? {
                    count: periodInfo.unconverted.count,
                    currencies: periodInfo.unconverted.currencies,
                    onOpenCurrencies,
                  }
                : undefined
            }
          />
        )}

        <Tabs
          label="Expenses report sections"
          value={tab}
          onChange={setTab}
          tabs={REPORT_TABS}
          listClassName="min-w-fit"
        >
          {tab === 'overview' && (
            <div className="flex flex-col gap-8 pt-6">
              {overviewEmpty ? (
                <div className="flex min-h-60 items-center justify-center">
                  <EmptyState text={empty} className="flex-1" />
                </div>
              ) : (
                <>
                  {summaryShown && summaryShown.rows.length > 0 && (
                    <KpiStrip>
                      <KpiTotalCard
                        title="Total Expenses"
                        amount={summaryShown.totals.total}
                        currencySymbol={summaryShown.symbol}
                        count={summaryShown.totals.count}
                        isPartial={summaryShown.is_partial}
                        previousYear={year - 1}
                        yoyPercent={summaryShown.yoy_percent}
                        favorable="down"
                      />
                      <KpiAverageCard
                        amount={kpiMonthlyAverage}
                        wholeMonths={summaryShown.whole_months.months}
                        currencySymbol={summaryShown.symbol}
                        footer={
                          summaryShown.is_partial && summaryShown.annualized_total !== null
                            ? `Projected full year: ${withSymbol(formatCompactAmount(summaryShown.annualized_total), summaryShown.symbol)}`
                            : summaryShown.totals.count > 0
                              ? `Avg per expense: ${withSymbol(formatAmount(summaryShown.totals.total / summaryShown.totals.count), summaryShown.symbol)}`
                              : null
                        }
                      />
                      <KpiSplitCard
                        title="Spending Structure"
                        span={2}
                        currencySymbol={summaryShown.symbol}
                        bars={[
                          {
                            ariaLabel: 'Mandatory Share',
                            leftLabel: 'Mandatory',
                            leftAmount: summaryShown.totals.mandatory,
                            leftPercent: summaryShown.totals.mandatory_percent,
                            leftColor: chartSeriesColors.mandatory,
                            rightLabel: 'Optional',
                            rightAmount: summaryShown.totals.non_mandatory,
                            rightColor: chartSeriesColors.nonMandatory,
                          },
                          {
                            ariaLabel: 'Regular Share',
                            leftLabel: 'Regular',
                            leftAmount: summaryShown.totals.regular,
                            leftPercent: summaryShown.totals.regular_percent,
                            leftColor: chartSeriesColors.regular,
                            rightLabel: 'One-off',
                            rightAmount: summaryShown.totals.non_regular,
                            rightColor: chartSeriesColors.nonRegular,
                          },
                        ]}
                      />
                    </KpiStrip>
                  )}

                  <ReportSection
                    title="Expenses by Category"
                    subtitle={categorySubtitle(summaryShown)}
                    controls={
                      <ToggleGroup
                        type="single"
                        value={categoryView}
                        onChange={setCategoryView}
                        options={CATEGORY_VIEW_OPTIONS}
                      />
                    }
                    exporting={exporter.exporting('categories')}
                    data={categoryChartOf(report.data.summary)}
                    empty={empty}
                    minHeight={180}
                    exportAs="png"
                    onExport={(node) =>
                      exporter.png('categories', node, `expenses-by-category-${year}-${currency}.png`)
                    }
                  >
                    {(summary) =>
                      categoryView === 'donut' ? (
                        <DonutChart
                          slices={summary.slices.map(toDonutSlice)}
                          otherSlices={summary.other_categories.map(toDonutSlice)}
                          total={summary.totals.total}
                          currencySymbol={summary.symbol}
                          onSelectSlice={selectCategoryFromChart}
                        />
                      ) : (
                        <RankedBarsChart
                          items={rankedBarsOf(summary)}
                          currencySymbol={summary.symbol}
                          onSelect={selectCategoryFromChart}
                        />
                      )
                    }
                  </ReportSection>

                  <div ref={breakdownRef}>
                    <ReportSection
                      title="Expense Breakdown"
                      controls={
                        <ToggleGroup
                          type="single"
                          value={breakdownMode}
                          onChange={setBreakdownMode}
                          options={BREAKDOWN_MODE_OPTIONS}
                        />
                      }
                      exporting={exporter.exporting('breakdown')}
                      data={breakdownData}
                      empty={empty}
                      minHeight={180}
                      exportAs="csv"
                      onExport={() => {
                        if (breakdownData.status !== 'ready') return;
                        exporter.csv(
                          'breakdown',
                          `expense-breakdown-${year}.csv`,
                          reportCsv(columns, breakdownData.data.rows, breakdownData.data.total, breakdownSort),
                        );
                      }}
                    >
                      {(breakdown) => (
                        <ReportTable
                          columns={columns}
                          rows={breakdown.rows}
                          total={breakdown.total}
                          currencySymbol={breakdown.symbol}
                          rowKey={(row) => String(row.category_id ?? 'total')}
                          selectedKey={selectedCategoryKey}
                          onRowClick={toggleCategoryRow}
                          sort={breakdownSort}
                          onSortChange={setBreakdownSort}
                          renderExpanded={(row) => {
                            const monthlySeries =
                              timelineShown?.by_category.find((c) => c.category_id === row.category_id)?.months ??
                              Array<number>(12).fill(0);
                            return (
                              <CategoryDrillDown
                                row={row}
                                year={year}
                                currency={breakdown.currency}
                                currencySymbol={breakdown.symbol}
                                months={monthlySeries}
                                topEntry={expandedCached}
                                onOpenExpenses={
                                  onOpenExpenses && row.category_id !== null
                                    ? () =>
                                        onOpenExpenses({
                                          category_id: [String(row.category_id)],
                                          sort: { column: 'amount', order: 'desc' },
                                        })
                                    : undefined
                                }
                                onClose={() => setSelection(null)}
                              />
                            );
                          }}
                        />
                      )}
                    </ReportSection>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'insights' && (
            <div className="flex flex-col gap-8 pt-6">
              {insightsEmpty ? (
                <div className="flex min-h-60 items-center justify-center">
                  <EmptyState text={empty} className="flex-1" />
                </div>
              ) : (
                <>
                  <ReportSection
                    title="Monthly Spending Timeline"
                    controls={
                      <ToggleGroup
                        type="single"
                        value={timelineMode}
                        onChange={setTimelineMode}
                        options={TIMELINE_MODE_OPTIONS}
                      />
                    }
                    exporting={exporter.exporting('timeline')}
                    data={report.data.timeline}
                    empty={empty}
                    minHeight={300}
                    exportAs="png"
                    onExport={(node) =>
                      exporter.png('timeline', node, `expense-monthly-timeline-${year}-${currency}.png`)
                    }
                  >
                    {(timeline) => {
                      const peak =
                        timeline.peak_month !== null
                          ? timeline.points.find((p) => p.month === timeline.peak_month)
                          : undefined;
                      return (
                        <StackedBarChart
                          series={timelineSeries(timelineMode)}
                          points={timelinePoints(timeline, timelineMode)}
                          currencySymbol={timeline.symbol}
                          referenceLine={
                            timeline.average > 0
                              ? {
                                  value: timeline.average,
                                  label: `Avg: ${withSymbol(formatCompactAmount(timeline.average), timeline.symbol)}`,
                                }
                              : undefined
                          }
                          summaryNote={
                            peak ? (
                              <span>
                                Peak:{' '}
                                <strong className="font-medium text-text">
                                  {SHORT_MONTHS[peak.month - 1]} (
                                  {withSymbol(formatAmount(peak.total), timeline.symbol)})
                                </strong>
                              </span>
                            ) : undefined
                          }
                          onBarClick={
                            onOpenExpenses ? (point) => onOpenExpenses({ month: point.key as Month }) : undefined
                          }
                        />
                      );
                    }}
                  </ReportSection>

                  <ReportSection
                    title="Spending Flexibility Matrix"
                    subtitle="Mandatory × Regular spending breakdown"
                    data={report.data.summary}
                    empty={empty}
                    minHeight={240}
                  >
                    {(summary) => {
                      const quadrants: QuadrantCardData[] = summary.quadrants.map((q) => {
                        const meta = QUADRANT_META[q.key];
                        return {
                          key: q.key,
                          title: meta.title,
                          subtitle: meta.subtitle,
                          description: meta.description,
                          color: meta.color,
                          mandatory: q.mandatory,
                          regular: q.regular,
                          total: q.total,
                          share: q.share,
                          monthlyAverage: q.monthly_average,
                          subscription: q.subscription,
                          subscriptionShare: q.subscription_share,
                          topCategories: q.top_categories.map((c) => ({
                            categoryId: c.category_id,
                            name: c.category,
                            amount: c.amount,
                          })),
                        };
                      });
                      return (
                        <QuadrantMatrix
                          quadrants={quadrants}
                          currencySymbol={summary.symbol}
                          onOpenQuadrant={
                            onOpenExpenses
                              ? (mandatory, regular) =>
                                  onOpenExpenses({
                                    mandatory: mandatory ? 'yes' : 'no',
                                    regular: regular ? 'yes' : 'no',
                                  })
                              : undefined
                          }
                        />
                      );
                    }}
                  </ReportSection>

                  <div className="@container">
                    <div className="grid grid-cols-1 gap-8 @min-[48rem]:grid-cols-2">
                      <div className="flex flex-col gap-8">
                        <ReportSection
                          title="Spending by Original Currency"
                          data={report.data.currencyMix}
                          empty={empty}
                          minHeight={180}
                        >
                          {(mix) => (
                            <CurrencyMixCard
                              items={mix.rows}
                              currencySymbol={mix.symbol}
                              onSelectCurrency={
                                onOpenExpenses ? (code) => onOpenExpenses({ original_currency: [code] }) : undefined
                              }
                            />
                          )}
                        </ReportSection>

                        <ReportSection
                          title="Largest Expenses"
                          data={report.data.topExpenses}
                          empty={empty}
                          minHeight={180}
                        >
                          {(top) => (
                            <TopRecordsCard
                              items={top.items.map(toTopRecordItem)}
                              currency={top.currency}
                              currencySymbol={top.symbol}
                              emptyText="No expenses in this period"
                            />
                          )}
                        </ReportSection>
                      </div>

                      <ReportSection
                        title="Subscriptions Spotlight"
                        subtitle={
                          summaryShown && summaryShown.subscriptions.count > 0
                            ? `${countOf(summaryShown.subscriptions.count, 'charge')} in ${year}`
                            : undefined
                        }
                        data={subscriptionsSpotlightOf(report.data.summary, report.data.topSubscriptions)}
                        empty="No subscription expenses in this period"
                        minHeight={180}
                      >
                        {(spotlight) => (
                          <SubscriptionsSpotlightCard
                            total={spotlight.subscriptions.total}
                            monthlyAverage={spotlight.subscriptions.monthly_average}
                            annualizedTotal={spotlight.subscriptions.annualized_total}
                            isPartial={spotlight.is_partial}
                            mandatory={spotlight.subscriptions.mandatory}
                            nonMandatory={spotlight.subscriptions.non_mandatory}
                            mandatoryPercent={spotlight.subscriptions.mandatory_percent}
                            items={spotlight.items.map(toTopRecordItem)}
                            currency={spotlight.currency}
                            currencySymbol={spotlight.symbol}
                            onOpenSubscriptions={
                              onOpenExpenses
                                ? () =>
                                    onOpenExpenses({
                                      subscription: 'yes',
                                      sort: { column: 'amount', order: 'desc' },
                                    })
                                : undefined
                            }
                          />
                        )}
                      </ReportSection>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'history' && (
            <div className="flex flex-col gap-8 pt-6">
              {historyEmpty ? (
                <div className="flex min-h-60 items-center justify-center">
                  <EmptyState text={empty} className="flex-1" />
                </div>
              ) : (
                <>
                  <ReportSection
                    title="Expense History"
                    controls={
                      <ToggleGroup
                        type="single"
                        value={historyMode}
                        onChange={setHistoryMode}
                        options={HISTORY_MODE_OPTIONS}
                      />
                    }
                    exporting={exporter.exporting('history')}
                    data={report.data.history}
                    empty={empty}
                    minHeight={320}
                    exportAs="png"
                    onExport={(node) => {
                      if (report.data.history.status !== 'ready') return;
                      const { points } = report.data.history.data;
                      const years = `${points[0].year}-${points[points.length - 1].year}`;
                      exporter.png('history', node, `expense-history-${years}-${currency}.png`);
                    }}
                  >
                    {(history) => (
                      <StackedBarChart
                        series={historySeries(historyMode)}
                        points={historyPoints(history.points, history.symbol, historyMode)}
                        currencySymbol={history.symbol}
                        highlightedKey={String(year)}
                      />
                    )}
                  </ReportSection>

                  <ReportSection
                    title="Trends"
                    exporting={exporter.exporting('categoryHistory')}
                    data={report.data.categoryHistory}
                    empty={empty}
                    minHeight={240}
                    exportAs="png"
                    onExport={(node) => {
                      if (report.data.categoryHistory.status !== 'ready') return;
                      const { points } = report.data.categoryHistory.data;
                      const years = `${points[0].year}-${points[points.length - 1].year}`;
                      exporter.png('categoryHistory', node, `expense-trends-${years}-${currency}.png`);
                    }}
                  >
                    {(ch) => (
                      <CategorySparklineGrid
                        items={sparklineItemsOf(ch, partialYears, year)}
                        selectedYear={year}
                        currencySymbol={ch.symbol}
                        onSelect={
                          onOpenExpenses
                            ? (key) =>
                                onOpenExpenses(
                                  key === 'subscriptions' ? { subscription: 'yes' } : { category_id: [key] },
                                )
                            : undefined
                        }
                      />
                    )}
                  </ReportSection>
                </>
              )}
            </div>
          )}
        </Tabs>
      </div>
      {exporter.alert}
    </ReportPage>
  );
}

type CategoryDrillDownProps = {
  row: BreakdownRow;
  year: number;
  currency: string;
  currencySymbol: string;
  months: number[];
  topEntry: CategoryTopEntry | undefined;
  onOpenExpenses?: () => void;
  onClose: () => void;
};

/** Inline drill-down drawer shown beneath an expanded category row in Expense Breakdown. */
function CategoryDrillDown({
  row,
  year,
  currency,
  currencySymbol,
  months,
  topEntry,
  onOpenExpenses,
  onClose,
}: CategoryDrillDownProps) {
  const maxMonth = Math.max(0, ...months);
  const avgExpense = row.count > 0 ? row.yearly.total / row.count : null;
  const barColor = row.color ?? chartSeriesColors.other;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {row.color && <ColorDot color={row.color} />}
          <span className="font-subheading text-heading">{row.category}</span>
          <span className="font-caption text-text-muted">
            {countOf(row.count, 'expense')}
            {avgExpense !== null && ` · Avg ${withSymbol(formatAmount(avgExpense), currencySymbol)}`}
          </span>
        </div>
        <div className="flex items-center gap-4">
          {onOpenExpenses && <TextButton onClick={onOpenExpenses}>View in Data → Expenses</TextButton>}
          <TextButton onClick={onClose}>Close</TextButton>
        </div>
      </div>

      <div className="@container">
        <div className="grid grid-cols-1 gap-4 @min-[48rem]:grid-cols-12">
          <div className="flex min-w-fit flex-col gap-2 rounded-lg border border-border bg-surface p-3 @min-[48rem]:col-span-5">
            <span className="font-overline text-text-secondary">Monthly Spending ({year})</span>
            <div className="grid h-24 grid-cols-12 items-end gap-1 pt-2">
              {SHORT_MONTHS.map((label, idx) => {
                const amount = months[idx] ?? 0;
                const pct = maxMonth > 0 ? Math.round((amount / maxMonth) * 100) : 0;
                return (
                  <Tooltip key={label} content={`${label}: ${withSymbol(formatAmount(amount), currencySymbol)}`}>
                    <div className="flex h-full flex-col items-center justify-end gap-1">
                      <div className="flex w-full flex-1 items-end">
                        <div
                          className="w-full rounded-t-xs"
                          style={{
                            height: amount > 0 ? `${Math.max(8, pct)}%` : '2px',
                            backgroundColor: amount > 0 ? barColor : 'var(--color-border)',
                          }}
                        />
                      </div>
                      <span className="font-caption text-text-muted">{label.slice(0, 1)}</span>
                    </div>
                  </Tooltip>
                );
              })}
            </div>
          </div>

          <div className="flex min-w-fit flex-col gap-2 rounded-lg border border-border bg-surface p-3 @min-[48rem]:col-span-7">
            <span className="font-overline text-text-secondary">Largest Expenses</span>
            {topEntry === undefined ? (
              <div className="flex items-center justify-center py-6">
                <Spinner />
              </div>
            ) : topEntry.status === 'error' ? (
              <p className="font-body text-danger">Could not load largest expenses</p>
            ) : (
              <TopRecordsCard
                items={topEntry.items.map(toTopRecordItem)}
                currency={currency}
                currencySymbol={currencySymbol}
                emptyText="No expenses in this category"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
