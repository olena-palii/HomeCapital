import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleDollarSign, History, LayoutDashboard, Lightbulb } from 'lucide-react';
import { ToggleGroup, Tooltip } from '../components/base';
import type { Tab } from '../components/base';
import {
  CategorySparklineGrid,
  CurrencyMixCard,
  DonutChart,
  KpiAverageCard,
  KpiSplitCard,
  KpiStrip,
  KpiTotalCard,
  QuadrantMatrix,
  RankedBarsChart,
  ReportSection,
  ReportTable,
  StackedBarChart,
  SubscriptionsSpotlightCard,
  TopRecordsCard,
  reportCsv,
  RecordDrilldown,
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
  formatNumber,
  formatPercent,
  withSymbol,
} from '../format/formatters';
import { chartSeriesColors } from '../styles/chart-colors';
import {
  SHORT_MONTHS,
  findScrollContainer,
  periodBarOf,
  historyLabels,
  monthBars,
  recordsNote,
  shownOf,
} from './reports/report-helpers';
import type {
  CategoryHistory,
  CurrencyMixReport,
  DateRange,
  DonutSlice as ServiceDonutSlice,
  HistoryPoint,
  MonthlySummaryReport,
  MonthlyTimelineReport,
  QuadrantKey,
  SummaryReport,
  TopExpenseRow,
} from '@services';
import type { ExpenseInitialFilter } from './ExpensesPage';
import type { Month } from './data/records';
import { buildBreakdownRows, expenseBreakdownColumns } from './reports/expense-columns';
import type { BreakdownMode, BreakdownRow } from './reports/expense-columns';
import type { ReportLink, ReportView } from './reports/links';
import type { ReportScope } from './reports/useReport';
import { ReportFrame } from './reports/ReportFrame';
import { useReportExport } from './reports/useReportExport';
import { useRowDrilldown } from './reports/useRowDrilldown';
import { mapResult, useYearReport } from './reports/useYearReport';
import type { WithCurrency } from './reports/useYearReport';

type ReportTab = 'overview' | 'insights' | 'history';
type CategoryView = 'bars' | 'donut';
type TimelineMode = 'mandatory' | 'regular' | 'subscription' | 'total';
type HistoryMode = 'mandatory' | 'regular';

type CategoryTopEntry = { status: 'ready'; items: TopExpenseRow[] } | { status: 'error' };

export type ExpensesReportPageProps = {
  scope: ReportScope;
  /** Opens a page of Data with filters; `view` is where the user was, to come back to. */
  onOpenData?: (link: ReportLink, view: ReportView) => void;
  onOpenCurrencies?: () => void;
};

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

    const labels = historyLabels(point, symbol, 'down');
    const tooltipRows: ChartTooltipRow[] = [
      { label: 'Total', value: withSymbol(formatAmount(point.total), symbol) },
      ...series.map((s) => ({
        color: s.color,
        label: s.name,
        value: withSymbol(formatAmount(values[s.key] ?? 0), symbol),
      })),
      ...labels.tooltipRows,
    ];

    return {
      key: String(point.year),
      label: String(point.year),
      values,
      total: point.total,
      partial: point.partial,
      ...labels,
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

/** Reports → Expenses ([user-interface.md 6.1](../../docs/design/user-interface.md#61-reports-expenses)). */
export function ExpensesReportPage({ scope, onOpenData, onOpenCurrencies }: ExpensesReportPageProps) {
  const { year, currency } = scope;
  const scopeKey = `${year}-${currency}`;

  const [tab, setTab] = useState<ReportTab>('overview');
  const [categoryView, setCategoryView] = useState<CategoryView>('donut');
  const [breakdownMode, setBreakdownMode] = useState<BreakdownMode>('yearly');
  const [breakdownSort, setBreakdownSort] = useState<ReportSort | null>(null);
  const [timelineMode, setTimelineMode] = useState<TimelineMode>('mandatory');
  const [historyMode, setHistoryMode] = useState<HistoryMode>('mandatory');
  const [refreshGen, setRefreshGen] = useState(0);
  const [categoryTopCache, setCategoryTopCache] = useState<Record<string, CategoryTopEntry>>({});
  const rootRef = useRef<HTMLDivElement>(null);

  const { attach: breakdownRef, ...drilldown } = useRowDrilldown(
    scopeKey,
    (key) => categoryTopCache[`${year}-${currency}-${refreshGen}-${Number(key)}`] !== undefined,
  );
  const selectedCategoryKey = drilldown.key;

  const top = (items: TopExpenseRow[]) => ({ items });

  const report = useYearReport(scope, {
    summary: {
      load: (request) => window.api.expenseReports.summary(request.yearOptions),
      isEmpty: (summary: SummaryReport) => summary.rows.length === 0,
    },
    monthly: {
      load: (request) => window.api.expenseReports.monthlySummary(request.yearOptions),
      isEmpty: (monthly: MonthlySummaryReport) => monthly.rows.length === 0,
    },
    timeline: {
      load: (request) => window.api.expenseReports.monthlyTimeline(request.yearOptions),
      isEmpty: (timeline: MonthlyTimelineReport) => timeline.points.every((p) => p.total === 0),
    },
    currencyMix: {
      load: (request) => window.api.expenseReports.currencyMix(request.yearOptions),
      isEmpty: (mix: CurrencyMixReport) => mix.rows.length === 0,
    },
    topExpenses: {
      load: async (request) =>
        mapResult(await window.api.expenseReports.topExpenses({ ...request.yearOptions, limit: 5 }), top),
      isEmpty: (list: { items: TopExpenseRow[] }) => list.items.length === 0,
    },
    topSubscriptions: {
      load: async (request) =>
        mapResult(
          await window.api.expenseReports.topExpenses({ ...request.yearOptions, subscription: true, limit: 5 }),
          top,
        ),
      isEmpty: (list: { items: TopExpenseRow[] }) => list.items.length === 0,
    },
    history: {
      load: async (request) =>
        mapResult(await window.api.expenseReports.history(request.historyOptions), (points) => ({ points })),
      isEmpty: (history: { points: HistoryPoint[] }) => history.points.every((p) => p.total === 0),
    },
    categoryHistory: {
      load: (request) => window.api.expenseReports.categoryHistory({ ...request.historyOptions, selected_year: year }),
      isEmpty: (ch: CategoryHistory) => ch.categories.length === 0,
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

  const toggleCategoryRow = (row: BreakdownRow) => {
    if (row.category_id === null) return;
    const key = String(row.category_id);
    drilldown.toggle(key);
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

  const periodInfo = summaryShown ?? report.answered.summary;
  const overviewEmpty = report.data.summary.status === 'empty';
  const insightsEmpty =
    report.data.summary.status === 'empty' &&
    report.data.timeline.status === 'empty' &&
    report.data.currencyMix.status === 'empty' &&
    report.data.topExpenses.status === 'empty';
  const historyEmpty = report.data.history.status === 'empty' && report.data.categoryHistory.status === 'empty';

  return (
    <ReportFrame
      title="Expenses Report"
      report={report}
      onRefresh={handleRefresh}
      periodBar={periodBarOf(periodInfo, { onOpenCurrencies })}
      tabsLabel="Expenses report sections"
      tabs={REPORT_TABS}
      tab={tab}
      onTabChange={setTab}
      emptyTabs={{ overview: overviewEmpty, insights: insightsEmpty, history: historyEmpty }}
      emptyText={empty}
      exportAlert={exporter.alert}
      rootRef={rootRef}
    >
      {tab === 'overview' && !overviewEmpty && (
        <>
          {summaryShown && summaryShown.rows.length > 0 && (
            <KpiStrip>
              <KpiTotalCard
                title="Expenses"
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
            data={categoryChartOf(report.data.summary)}
            empty={empty}
            minHeight={180}
            {...exporter.pngOf('categories', `expenses-by-category-${year}-${currency}.png`)}
          >
            {(summary) =>
              categoryView === 'donut' ? (
                <DonutChart
                  slices={summary.slices.map(toDonutSlice)}
                  otherSlices={summary.other_categories.map(toDonutSlice)}
                  total={summary.totals.total}
                  currencySymbol={summary.symbol}
                  onSelectSlice={drilldown.selectFromChart}
                />
              ) : (
                <RankedBarsChart
                  items={rankedBarsOf(summary)}
                  currencySymbol={summary.symbol}
                  onSelect={drilldown.selectFromChart}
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
              data={breakdownData}
              empty={empty}
              minHeight={180}
              {...exporter.csvOf('breakdown', `expense-breakdown-${year}.csv`, () =>
                breakdownData.status === 'ready'
                  ? reportCsv(columns, breakdownData.data.rows, breakdownData.data.total, breakdownSort)
                  : null,
              )}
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
                      <RecordDrilldown
                        title={row.category}
                        color={row.color}
                        note={recordsNote(row.count, 'expense', row.yearly.total, breakdown.symbol)}
                        monthsTitle={`Monthly Spending (${year})`}
                        months={monthBars(monthlySeries)}
                        recordsTitle="Largest Expenses"
                        records={
                          expandedCached?.status === 'ready'
                            ? { status: 'ready', items: expandedCached.items.map(toTopRecordItem) }
                            : expandedCached
                        }
                        errorText="Could not load largest expenses"
                        emptyText="No expenses in this category"
                        currency={breakdown.currency}
                        currencySymbol={breakdown.symbol}
                        actions={
                          onOpenExpenses && row.category_id !== null
                            ? [
                                {
                                  label: 'View in Data → Expenses',
                                  onClick: () =>
                                    onOpenExpenses({
                                      category_id: [String(row.category_id)],
                                      sort: { column: 'amount', order: 'desc' },
                                    }),
                                },
                              ]
                            : []
                        }
                        onClose={() => drilldown.close()}
                      />
                    );
                  }}
                />
              )}
            </ReportSection>
          </div>
        </>
      )}

      {tab === 'insights' && !insightsEmpty && (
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
            data={report.data.timeline}
            empty={empty}
            minHeight={300}
            {...exporter.pngOf('timeline', `expense-monthly-timeline-${year}-${currency}.png`)}
          >
            {(timeline) => {
              const peak =
                timeline.peak_month !== null ? timeline.points.find((p) => p.month === timeline.peak_month) : undefined;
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
                          {SHORT_MONTHS[peak.month - 1]} ({withSymbol(formatAmount(peak.total), timeline.symbol)})
                        </strong>
                      </span>
                    ) : undefined
                  }
                  onBarClick={onOpenExpenses ? (point) => onOpenExpenses({ month: point.key as Month }) : undefined}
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

                <ReportSection title="Largest Expenses" data={report.data.topExpenses} empty={empty} minHeight={180}>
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

      {tab === 'history' && !historyEmpty && (
        <>
          <ReportSection
            title="Expense History"
            controls={
              <ToggleGroup type="single" value={historyMode} onChange={setHistoryMode} options={HISTORY_MODE_OPTIONS} />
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
                        onOpenExpenses(key === 'subscriptions' ? { subscription: 'yes' } : { category_id: [key] })
                    : undefined
                }
              />
            )}
          </ReportSection>
        </>
      )}
    </ReportFrame>
  );
}
