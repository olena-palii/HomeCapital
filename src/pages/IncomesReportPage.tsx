import { useEffect, useMemo, useRef, useState } from 'react';
import { History, LayoutDashboard, Lightbulb } from 'lucide-react';
import { ToggleGroup } from '../components/base';
import type { Tab } from '../components/base';
import {
  CategorySparklineGrid,
  CurrencyMixCard,
  DonutChart,
  KpiAverageCard,
  KpiSplitCard,
  KpiStrip,
  KpiTotalCard,
  PassiveIncomeSpotlightCard,
  RankedBarsChart,
  ReportSection,
  ReportTable,
  StackedBarChart,
  TopRecordsCard,
  reportCsv,
  RecordDrilldown,
} from '../components/reports';
import type {
  CategorySparklineItem,
  ChartTooltipRow,
  DonutSlice,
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
  monthBars,
  recordsNote,
  findScrollContainer,
  historyLabels,
  periodBarOf,
  shownOf,
  sparklineEndpoints,
} from './reports/report-helpers';
import type {
  DateRange,
  IncomeCategoryHistory,
  IncomeCurrencyMixReport,
  IncomeHistoryPoint,
  IncomeMonthlySummaryReport,
  IncomeSlice,
  IncomeSummaryReport,
  IncomeTimelineReport,
  TopIncomeRow,
} from '@services';
import type { DividendInitialFilter } from './DividendsPage';
import type { IncomeInitialFilter } from './IncomesPage';
import type { Month } from './data/records';
import {
  buildIncomeBreakdownRows,
  incomeBreakdownColumns,
  incomeRowKey,
  resolveIncomeRowColor,
} from './reports/income-columns';
import type { IncomeBreakdownMode, IncomeBreakdownRow } from './reports/income-columns';
import type { ReportLink, ReportView } from './reports/links';
import type { ReportScope } from './reports/useReport';
import { ReportFrame } from './reports/ReportFrame';
import { useReportExport } from './reports/useReportExport';
import { useRowDrilldown } from './reports/useRowDrilldown';
import { mapResult, useYearReport } from './reports/useYearReport';
import type { WithCurrency } from './reports/useYearReport';

type ReportTab = 'overview' | 'insights' | 'history';
type CategoryView = 'bars' | 'donut';
type TimelineMode = 'passive' | 'tax' | 'total';
type HistoryMode = 'passive' | 'tax';

type RowTopEntry = { status: 'ready'; items: TopIncomeRow[] } | { status: 'error' };

export type IncomesReportPageProps = {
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
  { value: 'passive' as const, label: 'Active / Passive' },
  { value: 'tax' as const, label: 'Net / Tax' },
  { value: 'total' as const, label: 'Total Only' },
];

const HISTORY_MODE_OPTIONS = [
  { value: 'passive' as const, label: 'Active / Passive' },
  { value: 'tax' as const, label: 'Net / Tax' },
];

/** Converts a backend income donut slice to the chart's slice shape; "Other" uses the fixed gray color. */
function toDonutSlice(slice: IncomeSlice, colors: ReadonlyMap<string, string>): DonutSlice {
  if (slice.source === null) {
    return {
      key: 'other',
      name: slice.category,
      color: chartSeriesColors.other,
      amount: slice.total,
      share: slice.total_percent ?? 0,
    };
  }
  const key = incomeRowKey({ source: slice.source, category_id: slice.category_id });
  return {
    key,
    name: slice.category,
    color:
      colors.get(key) ??
      resolveIncomeRowColor({ source: slice.source, category_id: slice.category_id, color: slice.color }),
    amount: slice.total,
    share: slice.total_percent ?? 0,
  };
}

/** Converts a backend top income row into the display card item shape, with a ticker badge for dividends. */
function toTopRecordItem(row: TopIncomeRow, colors: ReadonlyMap<string, string>): TopRecordItem {
  const rowKey = incomeRowKey(row);
  return {
    key: `${row.source}:${row.id}`,
    id: row.id,
    date: row.date,
    description: row.description,
    category: row.category,
    color: colors.get(rowKey) ?? resolveIncomeRowColor(row),
    originalAmount: row.original_amount,
    originalCurrency: row.original_currency,
    amount: row.amount,
    mark: row.stock ? (
      <span className="font-caption shrink-0 rounded-full bg-surface-subtle px-2 py-0.5 text-text-secondary">
        {row.stock}
      </span>
    ) : undefined,
  };
}

/**
 * The category chart's state of the summary: empty when no row has positive income (e.g. net reversals), though
 * Income Breakdown still lists them.
 */
function categoryChartOf<T extends Pick<IncomeSummaryReport, 'slices'>>(summary: ReportData<T>): ReportData<T> {
  if (summary.status === 'ready' && summary.data.slices.length === 0) return { status: 'empty' };
  if (summary.status === 'loading' && summary.previous?.slices.length === 0) return { status: 'loading' };
  return summary;
}

/** Passive Income Spotlight content: the summary's passive totals with the largest passive payouts. */
type PassiveSpotlight = WithCurrency<Pick<IncomeSummaryReport, 'structure' | 'is_partial'> & { items: TopIncomeRow[] }>;

/**
 * Combines `summary` and `top` states into the Passive Income Spotlight section state: empty when there is no passive
 * income in the period.
 */
function passiveSpotlightOf(
  summary: ReportData<WithCurrency<IncomeSummaryReport>>,
  top: ReportData<WithCurrency<{ items: TopIncomeRow[] }>>,
): ReportData<PassiveSpotlight> {
  if (summary.status === 'error' || top.status === 'error') return { status: 'error' };
  if (summary.status === 'empty') return { status: 'empty' };
  if (summary.status === 'ready' && summary.data.structure.passive <= 0 && summary.data.structure.passive_count === 0) {
    return { status: 'empty' };
  }
  if (summary.status === 'ready' && (top.status === 'ready' || top.status === 'empty')) {
    return { status: 'ready', data: { ...summary.data, items: top.status === 'ready' ? top.data.items : [] } };
  }
  const prevSummary = shownOf(summary);
  if (!prevSummary || (prevSummary.structure.passive <= 0 && prevSummary.structure.passive_count === 0)) {
    return { status: 'loading' };
  }
  const prevItems = shownOf(top)?.items ?? [];
  return { status: 'loading', previous: { ...prevSummary, items: prevItems } };
}

/** Subtitle for Incomes by Category: active source count and top-2 concentration when at least 2 sources exist. */
function categorySubtitle(summary: IncomeSummaryReport | undefined): string | undefined {
  if (!summary) return undefined;
  const active = summary.rows.filter((r) => r.total > 0).sort((a, b) => b.total - a.total);
  if (active.length === 0) return undefined;
  const base = countOf(active.length, 'active category');
  if (active.length < 2) return base;
  const topTwoShare = (active[0].total_percent ?? 0) + (active[1].total_percent ?? 0);
  return `${base} · Top 2 (${active[0].category}, ${active[1].category}) account for ${formatPercent(topTwoShare)}`;
}

/** Combines `summary` and `monthly` states into the unified Income Breakdown section state. */
function breakdownOf(
  summary: ReportData<WithCurrency<IncomeSummaryReport>>,
  monthly: ReportData<WithCurrency<IncomeMonthlySummaryReport>>,
): ReportData<
  WithCurrency<{
    rows: IncomeBreakdownRow[];
    total: IncomeBreakdownRow;
    colors: ReadonlyMap<string, string>;
    period: DateRange;
  }>
> {
  if (summary.status === 'error' || monthly.status === 'error') return { status: 'error' };
  if (summary.status === 'empty') return { status: 'empty' };
  if (summary.status === 'ready' && (monthly.status === 'ready' || monthly.status === 'empty')) {
    const monthlyData = monthly.status === 'ready' ? monthly.data : null;
    return {
      status: 'ready',
      data: {
        ...buildIncomeBreakdownRows(summary.data, monthlyData),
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
        ...buildIncomeBreakdownRows(prevSummary, matchingMonthly),
        period: prevSummary.period,
        symbol: prevSummary.symbol,
        currency: prevSummary.currency,
      },
    };
  }
  return { status: 'loading' };
}

/** Ranked bar items for positive income rows, largest first. */
function rankedBarsOf(summary: IncomeSummaryReport, colors: ReadonlyMap<string, string>): RankedBarItem[] {
  return summary.rows
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total)
    .map((row) => {
      const key = incomeRowKey(row);
      return {
        key,
        name: row.category,
        color: colors.get(key) ?? resolveIncomeRowColor(row),
        amount: row.total,
        share: row.total_percent ?? 0,
        count: row.count,
      };
    });
}

/** Series definition for the Monthly Income Timeline chart. */
function timelineSeries(mode: TimelineMode): StackedBarSeries[] {
  if (mode === 'passive') {
    return [
      { key: 'active', name: 'Active', color: chartSeriesColors.active },
      { key: 'passive', name: 'Passive', color: chartSeriesColors.passive },
    ];
  }
  if (mode === 'tax') {
    return [
      { key: 'net_income', name: 'Net Income', color: chartSeriesColors.netIncome },
      { key: 'expected_tax', name: 'Expected Tax', color: chartSeriesColors.expectedTax },
    ];
  }
  return [{ key: 'total', name: 'Total', color: chartSeriesColors.total }];
}

/** Chart points for Monthly Income Timeline. */
function timelinePoints(timeline: WithCurrency<IncomeTimelineReport>, mode: TimelineMode): StackedBarPoint[] {
  const series = timelineSeries(mode);
  return timeline.points.map((point) => {
    const values: Record<string, number> = {
      total: point.total,
      active: point.active,
      passive: point.passive,
      net_income: point.net_income,
      expected_tax: point.expected_tax,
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
    tooltipRows.push({ label: 'Records', value: formatNumber(point.count, 0) });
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

/** Series definition for the Income History stacked bar chart. */
function historySeries(mode: HistoryMode): StackedBarSeries[] {
  if (mode === 'tax') {
    return [
      { key: 'net_income', name: 'Net Income', color: chartSeriesColors.netIncome },
      { key: 'expected_tax', name: 'Expected Tax', color: chartSeriesColors.expectedTax },
    ];
  }
  return [
    { key: 'active', name: 'Active', color: chartSeriesColors.active },
    { key: 'passive', name: 'Passive', color: chartSeriesColors.passive },
  ];
}

/** Chart points for Income History, including favorable-up YoY labels and annualized projection caps on partial years. */
function historyPoints(points: IncomeHistoryPoint[], symbol: string, mode: HistoryMode): StackedBarPoint[] {
  const series = historySeries(mode);
  return points.map((point) => {
    const values: Record<string, number> = {
      active: point.active,
      passive: point.passive,
      net_income: point.net_income,
      expected_tax: point.expected_tax,
    };

    const labels = historyLabels(point, symbol, 'up');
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

/** Builds ranked sparkline items from `categoryHistory`, labeling each card with the years `growth_percent` compares. */
function sparklineItemsOf(
  ch: IncomeCategoryHistory,
  partialYear: number | null,
  selectedYear: number,
  colors: ReadonlyMap<string, string>,
): CategorySparklineItem[] {
  const indexed = ch.rows.map((row, idx) => ({ row, idx }));
  indexed.sort((a, b) => b.row.total - a.row.total || a.row.category.localeCompare(b.row.category));

  const rowItems: CategorySparklineItem[] = indexed.map(({ row, idx }) => {
    const key = incomeRowKey(row);
    const color = colors.get(key) ?? resolveIncomeRowColor(row);
    const points = ch.points.map((pt) => ({
      year: pt.year,
      amount: pt.totals[idx] ?? 0,
      partial: pt.year === partialYear,
    }));
    const { first, latest } = sparklineEndpoints(points, selectedYear);
    return {
      key,
      name: row.category,
      color,
      points,
      growthPercent: row.growth_percent,
      firstYear: first.year,
      firstAmount: first.amount,
      latestYear: latest.year,
      latestAmount: latest.amount,
    };
  });

  if (ch.passive.total > 0 || ch.passive.points.some((p) => p.amount !== 0)) {
    const passivePoints = ch.passive.points.map((pt) => ({
      year: pt.year,
      amount: pt.amount,
      partial: pt.year === partialYear,
    }));
    const { first, latest } = sparklineEndpoints(passivePoints, selectedYear);
    const passiveItem: CategorySparklineItem = {
      key: 'passive',
      name: 'All Passive Income',
      color: chartSeriesColors.passive,
      points: passivePoints,
      growthPercent: ch.passive.growth_percent,
      firstYear: first.year,
      firstAmount: first.amount,
      latestYear: latest.year,
      latestAmount: latest.amount,
    };
    return [passiveItem, ...rowItems];
  }

  return rowItems;
}

/** Reports → Incomes ([user-interface.md 6.2](../../docs/design/user-interface.md#62-reports-incomes)). */
export function IncomesReportPage({ scope, onOpenData, onOpenCurrencies }: IncomesReportPageProps) {
  const { year, currency } = scope;
  const scopeKey = `${year}-${currency}`;

  const [tab, setTab] = useState<ReportTab>('overview');
  const [categoryView, setCategoryView] = useState<CategoryView>('donut');
  const [breakdownMode, setBreakdownMode] = useState<IncomeBreakdownMode>('yearly');
  const [breakdownSort, setBreakdownSort] = useState<ReportSort | null>(null);
  const [timelineMode, setTimelineMode] = useState<TimelineMode>('passive');
  const [historyMode, setHistoryMode] = useState<HistoryMode>('passive');
  const [refreshGen, setRefreshGen] = useState(0);
  const [rowTopCache, setRowTopCache] = useState<Record<string, RowTopEntry>>({});
  const rootRef = useRef<HTMLDivElement>(null);

  const { attach: breakdownRef, ...drilldown } = useRowDrilldown(
    scopeKey,
    (key) => rowTopCache[`${year}-${currency}-${refreshGen}-${key}`] !== undefined,
  );
  const selectedRowKey = drilldown.key;

  const top = (items: TopIncomeRow[]) => ({ items });

  const report = useYearReport(scope, {
    summary: {
      load: (request) => window.api.incomeReports.summary(request.yearOptions),
      isEmpty: (summary: IncomeSummaryReport) => summary.rows.length === 0,
    },
    monthly: {
      load: (request) => window.api.incomeReports.monthlySummary(request.yearOptions),
      isEmpty: (monthly: IncomeMonthlySummaryReport) => monthly.rows.length === 0,
    },
    timeline: {
      load: (request) => window.api.incomeReports.monthlyTimeline(request.yearOptions),
      isEmpty: (timeline: IncomeTimelineReport) => timeline.points.every((p) => p.total === 0),
    },
    currencyMix: {
      load: (request) => window.api.incomeReports.currencyMix(request.yearOptions),
      isEmpty: (mix: IncomeCurrencyMixReport) => mix.rows.length === 0,
    },
    topIncomes: {
      load: async (request) =>
        mapResult(await window.api.incomeReports.topIncomes({ ...request.yearOptions, limit: 5 }), top),
      isEmpty: (list: { items: TopIncomeRow[] }) => list.items.length === 0,
    },
    topPassive: {
      load: async (request) =>
        mapResult(await window.api.incomeReports.topIncomes({ ...request.yearOptions, passive: true, limit: 5 }), top),
      isEmpty: (list: { items: TopIncomeRow[] }) => list.items.length === 0,
    },
    history: {
      load: async (request) =>
        mapResult(await window.api.incomeReports.history(request.historyOptions), (points) => ({ points })),
      isEmpty: (history: { points: IncomeHistoryPoint[] }) => history.points.every((p) => p.total === 0),
    },
    categoryHistory: {
      load: async (request) =>
        mapResult(await window.api.incomeReports.categoryHistory(request.historyOptions), (data) => ({
          ...data,
          partialYear: request.partialYear,
        })),
      isEmpty: (ch: IncomeCategoryHistory & { partialYear: number | null }) => ch.rows.length === 0,
    },
  });

  /** Opens Data → Incomes with `filter`, remembering where the user was scrolled on the report. */
  const openIncomes = onOpenData
    ? (filter: IncomeInitialFilter) => {
        const container = rootRef.current ? findScrollContainer(rootRef.current) : null;
        onOpenData({ page: 'data/incomes', filters: filter }, { scrollTop: container?.scrollTop ?? 0 });
      }
    : undefined;

  /** Opens Data → Dividends with `filter`, remembering where the user was scrolled on the report. */
  const openDividends = onOpenData
    ? (filter: DividendInitialFilter) => {
        const container = rootRef.current ? findScrollContainer(rootRef.current) : null;
        onOpenData({ page: 'data/dividends', filters: filter }, { scrollTop: container?.scrollTop ?? 0 });
      }
    : undefined;

  const handleRefresh = () => {
    setRowTopCache({});
    setRefreshGen((n) => n + 1);
    report.refresh();
  };

  const summaryShown = shownOf(report.data.summary);
  const timelineShown = shownOf(report.data.timeline);
  const breakdownData = useMemo(
    () => breakdownOf(report.data.summary, report.data.monthly),
    [report.data.summary, report.data.monthly],
  );
  const rowColors = useMemo<ReadonlyMap<string, string>>(
    () => shownOf(breakdownData)?.colors ?? new Map<string, string>(),
    [breakdownData],
  );

  const columns = useMemo(() => incomeBreakdownColumns({ currency, mode: breakdownMode }), [currency, breakdownMode]);

  // On-demand fetch of the top 5 records for the currently expanded row, cached per scope + refresh.
  const expandedCacheKey = selectedRowKey !== null ? `${year}-${currency}-${refreshGen}-${selectedRowKey}` : null;
  const expandedPeriod = summaryShown?.period;
  const expandedCached = expandedCacheKey !== null ? rowTopCache[expandedCacheKey] : undefined;

  useEffect(() => {
    if (selectedRowKey === null || !expandedCacheKey || !expandedPeriod || expandedCached !== undefined) return;
    let cancelled = false;
    const request =
      selectedRowKey === 'dividends'
        ? {
            from: expandedPeriod.from,
            to: expandedPeriod.to,
            currency,
            source: 'dividends' as const,
            limit: 5,
          }
        : {
            from: expandedPeriod.from,
            to: expandedPeriod.to,
            currency,
            source: 'incomes' as const,
            category_id: Number(selectedRowKey.slice('incomes:'.length)),
            limit: 5,
          };
    window.api.incomeReports.topIncomes(request).then(
      (result) => {
        if (cancelled) return;
        setRowTopCache((prev) => ({
          ...prev,
          [expandedCacheKey]: result.ok ? { status: 'ready', items: result.data } : { status: 'error' },
        }));
      },
      () => {
        if (cancelled) return;
        setRowTopCache((prev) => ({ ...prev, [expandedCacheKey]: { status: 'error' } }));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [selectedRowKey, expandedCacheKey, expandedPeriod, expandedCached, currency]);

  const exporter = useReportExport();
  const empty = `No data available for ${year}`;

  const toggleRow = (row: IncomeBreakdownRow) => {
    if (row.source === null) return;
    drilldown.toggle(row.key);
  };

  const activePercent =
    summaryShown === undefined
      ? null
      : summaryShown.structure.active < 0
        ? null
        : summaryShown.structure.passive_percent === null
          ? summaryShown.structure.active > 0
            ? 100
            : 0
          : Math.max(0, 100 - summaryShown.structure.passive_percent);

  const netIncomePercent =
    summaryShown === undefined
      ? null
      : summaryShown.totals.net_income < 0
        ? null
        : summaryShown.totals.expected_tax_percent === null
          ? summaryShown.totals.net_income > 0
            ? 100
            : 0
          : Math.max(0, 100 - summaryShown.totals.expected_tax_percent);

  const periodInfo = summaryShown ?? report.answered.summary;
  const overviewEmpty = report.data.summary.status === 'empty';
  const insightsEmpty =
    report.data.summary.status === 'empty' &&
    report.data.timeline.status === 'empty' &&
    report.data.currencyMix.status === 'empty' &&
    report.data.topIncomes.status === 'empty';
  const historyEmpty = report.data.history.status === 'empty' && report.data.categoryHistory.status === 'empty';

  return (
    <ReportFrame
      title="Incomes Report"
      report={report}
      onRefresh={handleRefresh}
      periodBar={periodBarOf(periodInfo, { noun: 'income', onOpenCurrencies })}
      tabsLabel="Incomes report sections"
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
                title="Incomes"
                amount={summaryShown.totals.total}
                currencySymbol={summaryShown.symbol}
                count={summaryShown.totals.count}
                isPartial={summaryShown.is_partial}
                previousYear={year - 1}
                yoyPercent={summaryShown.yoy_percent}
                favorable="up"
              />
              <KpiAverageCard
                amount={summaryShown.monthly_average}
                wholeMonths={summaryShown.whole_months.months}
                currencySymbol={summaryShown.symbol}
                footer={
                  summaryShown.is_partial && summaryShown.annualized_total !== null
                    ? `Projected full year: ${withSymbol(formatCompactAmount(summaryShown.annualized_total), summaryShown.symbol)}`
                    : summaryShown.totals.count > 0
                      ? `Avg per record: ${withSymbol(formatAmount(summaryShown.totals.total / summaryShown.totals.count), summaryShown.symbol)}`
                      : null
                }
              />
              <KpiSplitCard
                title="Income Structure"
                span={2}
                currencySymbol={summaryShown.symbol}
                bars={[
                  {
                    ariaLabel: 'Active and Passive Share',
                    leftLabel: 'Active',
                    leftAmount: summaryShown.structure.active,
                    leftPercent: activePercent,
                    leftColor: chartSeriesColors.active,
                    rightLabel: 'Passive',
                    rightAmount: summaryShown.structure.passive,
                    rightColor: chartSeriesColors.passive,
                  },
                  {
                    ariaLabel: 'Net Income and Expected Tax Share',
                    leftLabel: 'Net Income',
                    leftAmount: summaryShown.totals.net_income,
                    leftPercent: netIncomePercent,
                    leftColor: chartSeriesColors.netIncome,
                    rightLabel: 'Expected Tax',
                    rightAmount: summaryShown.totals.expected_tax,
                    rightColor: chartSeriesColors.expectedTax,
                  },
                ]}
              />
            </KpiStrip>
          )}

          <ReportSection
            title="Incomes by Category"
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
            {...exporter.pngOf('categories', `incomes-by-category-${year}-${currency}.png`)}
          >
            {(summary) =>
              categoryView === 'donut' ? (
                <DonutChart
                  slices={summary.slices.map((s) => toDonutSlice(s, rowColors))}
                  otherSlices={summary.other_categories.map((s) => toDonutSlice(s, rowColors))}
                  total={summary.totals.total}
                  currencySymbol={summary.symbol}
                  onSelectSlice={drilldown.selectFromChart}
                />
              ) : (
                <RankedBarsChart
                  items={rankedBarsOf(summary, rowColors)}
                  currencySymbol={summary.symbol}
                  onSelect={drilldown.selectFromChart}
                />
              )
            }
          </ReportSection>

          <div ref={breakdownRef}>
            <ReportSection
              title="Income Breakdown"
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
              {...exporter.csvOf('breakdown', `income-breakdown-${year}.csv`, () =>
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
                  rowKey={(row) => row.key}
                  selectedKey={selectedRowKey}
                  onRowClick={toggleRow}
                  sort={breakdownSort}
                  onSortChange={setBreakdownSort}
                  renderExpanded={(row) => {
                    const monthlySeries =
                      timelineShown?.by_row.find((r) => incomeRowKey(r) === row.key)?.months ??
                      Array<number>(12).fill(0);
                    const isDividends = row.source === 'dividends';
                    return (
                      <RecordDrilldown
                        title={row.category}
                        color={row.color}
                        note={`${recordsNote(row.count, 'record', row.yearly.total, breakdown.symbol)} · ${
                          row.tax_rate !== null ? `Expected tax rate: ${formatPercent(row.tax_rate)}` : 'Taxes withheld'
                        }`}
                        monthsTitle={`Monthly Income (${year})`}
                        months={monthBars(monthlySeries)}
                        recordsTitle={isDividends ? 'Largest Dividends' : 'Largest Incomes'}
                        records={
                          expandedCached?.status === 'ready'
                            ? {
                                status: 'ready',
                                items: expandedCached.items.map((item) => toTopRecordItem(item, breakdown.colors)),
                              }
                            : expandedCached
                        }
                        errorText={isDividends ? 'Could not load largest dividends' : 'Could not load largest incomes'}
                        emptyText={isDividends ? 'No dividends in this period' : 'No incomes in this category'}
                        currency={breakdown.currency}
                        currencySymbol={breakdown.symbol}
                        actions={
                          isDividends
                            ? openDividends
                              ? [
                                  {
                                    label: 'View in Data → Dividends',
                                    onClick: () => openDividends({ sort: { column: 'amount', order: 'desc' } }),
                                  },
                                ]
                              : []
                            : openIncomes && row.category_id !== null
                              ? [
                                  {
                                    label: 'View in Data → Incomes',
                                    onClick: () =>
                                      openIncomes({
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
            title="Monthly Income Timeline"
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
            {...exporter.pngOf('timeline', `income-monthly-timeline-${year}-${currency}.png`)}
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
                  onBarClick={openIncomes ? (point) => openIncomes({ month: point.key as Month }) : undefined}
                />
              );
            }}
          </ReportSection>

          <div className="@container">
            <div className="grid grid-cols-1 gap-8 @min-[56rem]:grid-cols-2">
              <div className="flex flex-col gap-8">
                <ReportSection
                  title="Income by Original Currency"
                  data={report.data.currencyMix}
                  empty={empty}
                  minHeight={180}
                >
                  {(mix) => (
                    <CurrencyMixCard
                      items={mix.rows}
                      currencySymbol={mix.symbol}
                      noun="record"
                      onSelectCurrency={openIncomes ? (code) => openIncomes({ original_currency: [code] }) : undefined}
                    />
                  )}
                </ReportSection>

                <ReportSection title="Largest Incomes" data={report.data.topIncomes} empty={empty} minHeight={180}>
                  {(top) => (
                    <TopRecordsCard
                      items={top.items.map((item) => toTopRecordItem(item, rowColors))}
                      currency={top.currency}
                      currencySymbol={top.symbol}
                      emptyText="No incomes in this period"
                    />
                  )}
                </ReportSection>
              </div>

              <ReportSection
                title="Passive Income Spotlight"
                subtitle={
                  summaryShown && summaryShown.structure.passive_count > 0
                    ? `${countOf(summaryShown.structure.passive_count, 'record')} in ${year}`
                    : undefined
                }
                data={passiveSpotlightOf(report.data.summary, report.data.topPassive)}
                empty="No passive income in this period"
                minHeight={180}
              >
                {(spotlight) => (
                  <PassiveIncomeSpotlightCard
                    total={spotlight.structure.passive}
                    sharePercent={spotlight.structure.passive_percent}
                    monthlyAverage={spotlight.structure.passive_monthly_average}
                    annualizedTotal={spotlight.structure.passive_annualized}
                    isPartial={spotlight.is_partial}
                    dividends={spotlight.structure.dividends}
                    passiveIncomes={spotlight.structure.passive_incomes}
                    items={spotlight.items.map((item) => toTopRecordItem(item, rowColors))}
                    currency={spotlight.currency}
                    currencySymbol={spotlight.symbol}
                    onOpenPassive={
                      openIncomes
                        ? () =>
                            openIncomes({
                              passive: 'yes',
                              sort: { column: 'amount', order: 'desc' },
                            })
                        : undefined
                    }
                    onOpenDividends={
                      openDividends ? () => openDividends({ sort: { column: 'amount', order: 'desc' } }) : undefined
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
            title="Income History"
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
              exporter.png('history', node, `income-history-${years}-${currency}.png`);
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
              exporter.png('categoryHistory', node, `income-trends-${years}-${currency}.png`);
            }}
          >
            {(ch) => (
              <CategorySparklineGrid
                items={sparklineItemsOf(ch, ch.partialYear, year, rowColors)}
                selectedYear={year}
                currencySymbol={ch.symbol}
                favorable="up"
                onSelect={
                  openIncomes || openDividends
                    ? (key) => {
                        if (key === 'passive') {
                          openIncomes?.({ passive: 'yes' });
                        } else if (key === 'dividends') {
                          openDividends?.({});
                        } else if (key.startsWith('incomes:')) {
                          openIncomes?.({ category_id: [key.slice('incomes:'.length)] });
                        }
                      }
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
