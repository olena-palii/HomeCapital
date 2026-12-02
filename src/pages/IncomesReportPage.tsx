import { useEffect, useMemo, useRef, useState } from 'react';
import { History, LayoutDashboard, Lightbulb } from 'lucide-react';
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
  PassiveIncomeSpotlightCard,
  RankedBarsChart,
  ReportPage,
  ReportPeriodBar,
  ReportSection,
  ReportTable,
  StackedBarChart,
  TopRecordsCard,
  reportCsv,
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
  formatDate,
  formatNumber,
  formatPercent,
  withSymbol,
} from '../format/formatters';
import { chartSeriesColors } from '../styles/chart-colors';
import type {
  DateRange,
  IncomeCategoryHistory,
  IncomeCurrencyMixReport,
  IncomeHistoryPoint,
  IncomeMonthlySummaryReport,
  IncomeSlice,
  IncomeSummaryReport,
  IncomeTimelineReport,
  MonthlyDateRange,
  Result,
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
import { useReport } from './reports/useReport';
import type { ReportScope } from './reports/useReport';
import { useReportExport } from './reports/useReportExport';
import { reportYears } from './reports/years';

type ReportTab = 'overview' | 'insights' | 'history';
type CategoryView = 'bars' | 'donut';
type TimelineMode = 'passive' | 'tax' | 'total';
type HistoryMode = 'passive' | 'tax';

type WithCurrency<T> = T & { symbol: string; currency: string };

type RowTopEntry = { status: 'ready'; items: TopIncomeRow[] } | { status: 'error' };

type PeriodMeta = {
  scope: string;
  period: DateRange;
  whole_months: MonthlyDateRange;
  unconverted: IncomeSummaryReport['unconverted'];
  currency: string;
  symbol: string;
};

export type IncomesReportPageProps = {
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
  { value: 'passive' as const, label: 'Active / Passive' },
  { value: 'tax' as const, label: 'Net / Tax' },
  { value: 'total' as const, label: 'Total Only' },
];

const HISTORY_MODE_OPTIONS = [
  { value: 'passive' as const, label: 'Active / Passive' },
  { value: 'tax' as const, label: 'Net / Tax' },
];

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

    let topLabel: string | undefined;
    let topLabelTone: StackedBarPoint['topLabelTone'];
    if (point.partial && point.annualized !== null) {
      topLabel = `Est. ${withSymbol(formatCompactAmount(point.annualized), symbol)}`;
      topLabelTone = 'muted';
    } else if (point.yoy_percent !== null) {
      topLabel = `${point.yoy_percent > 0 ? '+' : ''}${formatPercent(point.yoy_percent)}`;
      topLabelTone = point.yoy_percent > 0 ? 'success' : point.yoy_percent < 0 ? 'danger' : 'muted';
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

/** Picks the two endpoint years shown under a Trends sparkline, matching the backend's `growth_percent` comparison (first whole year above 0 to latest whole year). */
function sparklineEndpoints(
  points: { year: number; amount: number; partial: boolean }[],
  fallbackYear: number,
): { first: { year: number; amount: number }; latest: { year: number; amount: number } } {
  const whole = points.filter((pt) => !pt.partial);
  const firstWhole = whole.find((pt) => pt.amount > 0);
  const latestWhole = whole[whole.length - 1];
  if (firstWhole && latestWhole && firstWhole.year !== latestWhole.year) {
    return { first: firstWhole, latest: latestWhole };
  }
  const first = points.find((pt) => pt.amount > 0) ?? points[0] ?? { year: fallbackYear, amount: 0 };
  const latest = points[points.length - 1] ?? { year: fallbackYear, amount: 0 };
  return { first, latest };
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

/** Reports → Incomes ([user-interface.md 6.2](../../docs/design/user-interface.md#62-reports-incomes)). */
export function IncomesReportPage({ scope, onOpenData, onOpenCurrencies }: IncomesReportPageProps) {
  const { year, currency, currencySymbol } = scope;
  const scopeKey = `${year}-${currency}`;

  const [tab, setTab] = useState<ReportTab>('overview');
  const [categoryView, setCategoryView] = useState<CategoryView>('donut');
  const [breakdownMode, setBreakdownMode] = useState<IncomeBreakdownMode>('yearly');
  const [breakdownSort, setBreakdownSort] = useState<ReportSort | null>(null);
  const [selection, setSelection] = useState<{ scope: string; key: string } | null>(null);
  const [timelineMode, setTimelineMode] = useState<TimelineMode>('passive');
  const [historyMode, setHistoryMode] = useState<HistoryMode>('passive');
  const [refreshGen, setRefreshGen] = useState(0);
  const [rowTopCache, setRowTopCache] = useState<Record<string, RowTopEntry>>({});
  const [periodMeta, setPeriodMeta] = useState<PeriodMeta | null>(null);
  const summaryReqRef = useRef(0);
  const breakdownRef = useRef<HTMLDivElement>(null);
  const pendingScrollKey = useRef<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const selectedRowKey = selection?.scope === scopeKey ? selection.key : null;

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
        const reqId = ++summaryReqRef.current;
        const result = await window.api.incomeReports.summary(await yearSummary());
        if (reqId === summaryReqRef.current) {
          setPeriodMeta(
            result.ok
              ? {
                  scope: scopeKey,
                  period: result.data.period,
                  whole_months: result.data.whole_months,
                  unconverted: result.data.unconverted,
                  currency,
                  symbol: currencySymbol,
                }
              : null,
          );
        }
        return keepCurrency(result);
      },
      isEmpty: (summary: WithCurrency<IncomeSummaryReport>) => summary.rows.length === 0,
    },
    monthly: {
      load: async () => keepCurrency(await window.api.incomeReports.monthlySummary(await yearSummary())),
      isEmpty: (monthly: WithCurrency<IncomeMonthlySummaryReport>) => monthly.rows.length === 0,
    },
    timeline: {
      load: async () => keepCurrency(await window.api.incomeReports.monthlyTimeline(await yearSummary())),
      isEmpty: (timeline: WithCurrency<IncomeTimelineReport>) => timeline.points.every((p) => p.total === 0),
    },
    currencyMix: {
      load: async () => keepCurrency(await window.api.incomeReports.currencyMix(await yearSummary())),
      isEmpty: (mix: WithCurrency<IncomeCurrencyMixReport>) => mix.rows.length === 0,
    },
    topIncomes: {
      load: async () => {
        const result = await window.api.incomeReports.topIncomes({ ...(await yearSummary()), limit: 5 });
        return result.ok ? { ok: true, data: { items: result.data, symbol: currencySymbol, currency } } : result;
      },
      isEmpty: (top: WithCurrency<{ items: TopIncomeRow[] }>) => top.items.length === 0,
    },
    topPassive: {
      load: async () => {
        const result = await window.api.incomeReports.topIncomes({
          ...(await yearSummary()),
          passive: true,
          limit: 5,
        });
        return result.ok ? { ok: true, data: { items: result.data, symbol: currencySymbol, currency } } : result;
      },
      isEmpty: (top: WithCurrency<{ items: TopIncomeRow[] }>) => top.items.length === 0,
    },
    history: {
      load: async () => {
        const { latestPeriod, range } = await reportYears(year);
        const result = await window.api.incomeReports.history({
          ...range,
          currency,
          current_period: { from: latestPeriod.from, to: latestPeriod.to },
        });
        return result.ok ? { ok: true, data: { points: result.data, symbol: currencySymbol, currency } } : result;
      },
      isEmpty: (history: WithCurrency<{ points: IncomeHistoryPoint[] }>) => history.points.every((p) => p.total === 0),
    },
    categoryHistory: {
      load: async () => {
        const { latestPeriod, range } = await reportYears(year);
        const partialYear = latestPeriod.to < `${latestPeriod.year}-12-31` ? latestPeriod.year : null;
        const result = await window.api.incomeReports.categoryHistory({
          ...range,
          currency,
          current_period: { from: latestPeriod.from, to: latestPeriod.to },
        });
        return result.ok
          ? { ok: true, data: { ...result.data, partialYear, symbol: currencySymbol, currency } }
          : result;
      },
      isEmpty: (ch: WithCurrency<IncomeCategoryHistory & { partialYear: number | null }>) => ch.rows.length === 0,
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

  const scrollToExpandedRow = (key: string) => {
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
    if (pendingScrollKey.current === null || pendingScrollKey.current !== selectedRowKey || !expandedCached) return;
    const key = pendingScrollKey.current;
    pendingScrollKey.current = null;
    scrollToExpandedRow(key);
  }, [selectedRowKey, expandedCached]);

  const selectRowFromChart = (key: string) => {
    pendingScrollKey.current = key;
    setSelection({ scope: scopeKey, key });
    scrollToExpandedRow(key);
  };

  const toggleRow = (row: IncomeBreakdownRow) => {
    if (row.source === null) return;
    setSelection((prev) =>
      prev?.scope === scopeKey && prev.key === row.key ? null : { scope: scopeKey, key: row.key },
    );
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

  const periodInfo = summaryShown ?? (periodMeta?.scope === scopeKey ? periodMeta : null);
  const overviewEmpty = report.data.summary.status === 'empty';
  const insightsEmpty =
    report.data.summary.status === 'empty' &&
    report.data.timeline.status === 'empty' &&
    report.data.currencyMix.status === 'empty' &&
    report.data.topIncomes.status === 'empty';
  const historyEmpty = report.data.history.status === 'empty' && report.data.categoryHistory.status === 'empty';

  return (
    <ReportPage title="Incomes Report" stale={report.stale} onRefresh={handleRefresh}>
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
                    noun: 'income',
                    onOpenCurrencies,
                  }
                : undefined
            }
          />
        )}

        <Tabs
          label="Incomes report sections"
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
                        title="Total Incomes"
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
                    exporting={exporter.exporting('categories')}
                    data={categoryChartOf(report.data.summary)}
                    empty={empty}
                    minHeight={180}
                    exportAs="png"
                    onExport={(node) => exporter.png('categories', node, `incomes-by-category-${year}-${currency}.png`)}
                  >
                    {(summary) =>
                      categoryView === 'donut' ? (
                        <DonutChart
                          slices={summary.slices.map((s) => toDonutSlice(s, rowColors))}
                          otherSlices={summary.other_categories.map((s) => toDonutSlice(s, rowColors))}
                          total={summary.totals.total}
                          currencySymbol={summary.symbol}
                          onSelectSlice={selectRowFromChart}
                        />
                      ) : (
                        <RankedBarsChart
                          items={rankedBarsOf(summary, rowColors)}
                          currencySymbol={summary.symbol}
                          onSelect={selectRowFromChart}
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
                      exporting={exporter.exporting('breakdown')}
                      data={breakdownData}
                      empty={empty}
                      minHeight={180}
                      exportAs="csv"
                      onExport={() => {
                        if (breakdownData.status !== 'ready') return;
                        exporter.csv(
                          'breakdown',
                          `income-breakdown-${year}.csv`,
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
                          rowKey={(row) => row.key}
                          selectedKey={selectedRowKey}
                          onRowClick={toggleRow}
                          sort={breakdownSort}
                          onSortChange={setBreakdownSort}
                          renderExpanded={(row) => {
                            const monthlySeries =
                              timelineShown?.by_row.find((r) => incomeRowKey(r) === row.key)?.months ??
                              Array<number>(12).fill(0);
                            return (
                              <IncomeRowDrillDown
                                row={row}
                                year={year}
                                currency={breakdown.currency}
                                currencySymbol={breakdown.symbol}
                                months={monthlySeries}
                                colors={breakdown.colors}
                                topEntry={expandedCached}
                                onOpenData={
                                  row.source === 'dividends'
                                    ? openDividends
                                      ? () => openDividends({ sort: { column: 'amount', order: 'desc' } })
                                      : undefined
                                    : openIncomes && row.category_id !== null
                                      ? () =>
                                          openIncomes({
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
                    title="Monthly Income Timeline"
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
                      exporter.png('timeline', node, `income-monthly-timeline-${year}-${currency}.png`)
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
                              onSelectCurrency={
                                openIncomes ? (code) => openIncomes({ original_currency: [code] }) : undefined
                              }
                            />
                          )}
                        </ReportSection>

                        <ReportSection
                          title="Largest Incomes"
                          data={report.data.topIncomes}
                          empty={empty}
                          minHeight={180}
                        >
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
                              openDividends
                                ? () => openDividends({ sort: { column: 'amount', order: 'desc' } })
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
                    title="Income History"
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
            </div>
          )}
        </Tabs>
      </div>
      {exporter.alert}
    </ReportPage>
  );
}

type IncomeRowDrillDownProps = {
  row: IncomeBreakdownRow;
  year: number;
  currency: string;
  currencySymbol: string;
  months: number[];
  colors: ReadonlyMap<string, string>;
  topEntry: RowTopEntry | undefined;
  onOpenData?: () => void;
  onClose: () => void;
};

/** Inline drill-down drawer shown beneath an expanded row in Income Breakdown. */
function IncomeRowDrillDown({
  row,
  year,
  currency,
  currencySymbol,
  months,
  colors,
  topEntry,
  onOpenData,
  onClose,
}: IncomeRowDrillDownProps) {
  const maxMonth = Math.max(0, ...months);
  const avgAmount = row.count > 0 ? row.yearly.total / row.count : null;
  const barColor = row.color ?? chartSeriesColors.other;
  const isDividends = row.source === 'dividends';
  const taxNote = row.tax_rate !== null ? `Expected tax rate: ${formatPercent(row.tax_rate)}` : 'Taxes withheld';

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {row.color && <ColorDot color={row.color} />}
          <span className="font-subheading text-heading">{row.category}</span>
          <span className="font-caption text-text-muted">
            {countOf(row.count, 'record')}
            {avgAmount !== null && ` · Avg ${withSymbol(formatAmount(avgAmount), currencySymbol)}`}
            {` · ${taxNote}`}
          </span>
        </div>
        <div className="flex items-center gap-4">
          {onOpenData && (
            <TextButton onClick={onOpenData}>
              {isDividends ? 'View in Data → Dividends' : 'View in Data → Incomes'}
            </TextButton>
          )}
          <TextButton onClick={onClose}>Close</TextButton>
        </div>
      </div>

      <div className="@container">
        <div className="grid grid-cols-1 gap-4 @min-[48rem]:grid-cols-12">
          <div className="flex min-w-fit flex-col gap-2 rounded-lg border border-border bg-surface p-3 @min-[48rem]:col-span-5">
            <span className="font-overline text-text-secondary">Monthly Income ({year})</span>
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
            <span className="font-overline text-text-secondary">
              {isDividends ? 'Largest Dividends' : 'Largest Incomes'}
            </span>
            {topEntry === undefined ? (
              <div className="flex items-center justify-center py-6">
                <Spinner />
              </div>
            ) : topEntry.status === 'error' ? (
              <p className="font-body text-danger">
                {isDividends ? 'Could not load largest dividends' : 'Could not load largest incomes'}
              </p>
            ) : (
              <TopRecordsCard
                items={topEntry.items.map((item) => toTopRecordItem(item, colors))}
                currency={currency}
                currencySymbol={currencySymbol}
                emptyText={isDividends ? 'No dividends in this period' : 'No incomes in this category'}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
