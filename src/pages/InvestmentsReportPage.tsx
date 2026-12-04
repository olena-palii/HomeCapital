import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { History, LayoutDashboard, Lightbulb, Layers } from 'lucide-react';
import { EmptyState, MessageBox, Tabs, TextButton, ToggleGroup } from '../components/base';
import type { Tab } from '../components/base';
import {
  AllTimeReturnCard,
  CategorySparklineGrid,
  CommissionsSpotlightCard,
  CurrencyMixCard,
  DividendsSpotlightCard,
  DonutChart,
  HoldingDrilldown,
  KpiMetricCard,
  KpiSplitCard,
  KpiStrip,
  RankedBarsChart,
  ReportPage,
  ReportPeriodBar,
  ReportSection,
  ReportTable,
  StackedBarChart,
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
} from '../components/reports';
import {
  countOf,
  formatAmount,
  formatCompactAmount,
  formatDate,
  formatPercent,
  withSymbol,
} from '../format/formatters';
import { classes } from '../styles/classes';
import { chartSeriesColors } from '../styles/chart-colors';
import {
  SHORT_MONTHS,
  findScrollContainer,
  monthlyDivisorNote,
  shownOf,
  sparklineEndpoints,
} from './reports/report-helpers';
import type {
  DateRange,
  HoldingGroup,
  HoldingsReport,
  InvestmentAllTimeReport,
  InvestmentCommissionsReport,
  InvestmentDividendsReport,
  InvestmentHistoryPoint,
  InvestmentSummaryReport,
  InvestmentTimelineReport,
  InvestmentTrendKey,
  InvestmentTrends,
  MonthlyDateRange,
  PortfolioCurrencyMixReport,
  Result,
} from '@services';
import type { CommissionInitialFilter } from './CommissionsPage';
import type { DividendInitialFilter } from './DividendsPage';
import type { InvestmentInitialFilter } from './InvestmentsPage';
import {
  HOLDING_GROUP_LABELS,
  allTimeColumns,
  assetClassLabel,
  buildAllTimeTable,
  buildHoldingsTable,
  holdingColor,
  holdingDisplayName,
  holdingDrilldownColumns,
  holdingsColumns,
} from './reports/investment-columns';
import type { ReportLink, ReportView } from './reports/links';
import { useReport } from './reports/useReport';
import type { ReportScope } from './reports/useReport';
import { useReportExport } from './reports/useReportExport';
import { reportYears } from './reports/years';

type ReportTab = 'overview' | 'insights' | 'history' | 'all_time';
type AllocationView = 'donut' | 'bars';
type TimelineMode = 'portfolio' | 'activity' | 'dividends';
type HistoryMode = 'split' | 'total';

type WithCurrency<T> = T & { symbol: string; currency: string };

type PeriodMeta = {
  scope: string;
  period: DateRange;
  whole_months: MonthlyDateRange;
  unconverted: InvestmentSummaryReport['unconverted'];
  oversold: string[];
  missing_price_tickers: string[];
  missing_currency_tickers: string[];
  missing_rate_tickers: string[];
  currency: string;
  symbol: string;
};

export type InvestmentsReportPageProps = {
  scope: ReportScope;
  /** Opens a page of Data with filters; `view` is where the user was, to come back to. */
  onOpenData?: (link: ReportLink, view: ReportView) => void;
  onOpenCurrencies?: () => void;
};

const REPORT_TABS: readonly Tab<ReportTab>[] = [
  { value: 'overview', label: 'Overview', icon: LayoutDashboard },
  { value: 'insights', label: 'Insights', icon: Lightbulb },
  { value: 'history', label: 'History', icon: History },
  { value: 'all_time', label: 'All-Time', icon: Layers },
];

const GROUP_OPTIONS: readonly { value: HoldingGroup; label: string }[] = [
  { value: 'asset_class', label: 'Asset Class' },
  { value: 'stock', label: 'Stock' },
  { value: 'broker', label: 'Broker' },
];

const ALLOCATION_VIEW_OPTIONS = [
  { value: 'donut' as const, label: 'Donut' },
  { value: 'bars' as const, label: 'Ranked Bars' },
];

const TIMELINE_MODE_OPTIONS = [
  { value: 'portfolio' as const, label: 'Portfolio' },
  { value: 'activity' as const, label: 'Activity' },
  { value: 'dividends' as const, label: 'Dividends' },
];

const HISTORY_MODE_OPTIONS = [
  { value: 'split' as const, label: 'Basis / Gain' },
  { value: 'total' as const, label: 'Total' },
];

const TREND_META: Record<InvestmentTrendKey, { name: string; color: string; favorable: 'up' | 'down' }> = {
  market_value: { name: 'Portfolio Value', color: chartSeriesColors.marketValue, favorable: 'up' },
  cost_basis: { name: 'Cost Basis', color: chartSeriesColors.costBasis, favorable: 'up' },
  dividends: { name: 'Dividends', color: chartSeriesColors.dividends, favorable: 'up' },
  commissions: { name: 'Commissions', color: chartSeriesColors.trading, favorable: 'down' },
};

/** Whether a summary has no portfolio value and no period activity. */
function isSummaryEmpty(s: InvestmentSummaryReport): boolean {
  return (
    s.end.market_value === 0 &&
    s.end.cost_basis === 0 &&
    s.stocks === 0 &&
    s.buys === 0 &&
    s.sells === 0 &&
    s.dividends.gross === 0 &&
    s.commissions.total === 0 &&
    s.taxes === 0
  );
}

/** Converts holdings rows to Donut slices (positive market value only). */
function allocationSlices(report: HoldingsReport): DonutSlice[] {
  return report.rows
    .filter((row) => row.market_value > 0)
    .map((row, rank) => ({
      key: row.key,
      name: holdingDisplayName(report.group_by, row.name),
      color: holdingColor(report.group_by, row.key, rank),
      amount: row.market_value,
      share: row.weight ?? 0,
    }));
}

/** Converts holdings rows to RankedBars items (positive market value only). */
function allocationBars(report: HoldingsReport): RankedBarItem[] {
  return report.rows
    .filter((row) => row.market_value > 0)
    .map((row, rank) => ({
      key: row.key,
      name: holdingDisplayName(report.group_by, row.name),
      color: holdingColor(report.group_by, row.key, rank),
      amount: row.market_value,
      share: row.weight ?? 0,
      count: row.parts.length,
    }));
}

/** Activity mode series and points for Monthly Investment Timeline. */
function activityTimelinePoints(timeline: WithCurrency<InvestmentTimelineReport>): {
  series: StackedBarSeries[];
  points: StackedBarPoint[];
} {
  const series: StackedBarSeries[] = [
    { key: 'buys', name: 'Buy', color: chartSeriesColors.buy },
    { key: 'sells', name: 'Sell', color: chartSeriesColors.sell },
  ];
  const points: StackedBarPoint[] = timeline.points.map((point) => {
    const net = point.buys - point.sells;
    const tooltipRows: ChartTooltipRow[] = [
      { color: chartSeriesColors.buy, label: 'Buy', value: withSymbol(formatAmount(point.buys), timeline.symbol) },
      { color: chartSeriesColors.sell, label: 'Sell', value: withSymbol(formatAmount(point.sells), timeline.symbol) },
      {
        label: 'Net (Buy − Sell)',
        value: `${net > 0 ? '+' : ''}${withSymbol(formatAmount(net), timeline.symbol)}`,
      },
    ];
    return {
      key: String(point.month),
      label: SHORT_MONTHS[point.month - 1],
      values: { buys: point.buys, sells: point.sells },
      total: point.buys,
      partial: point.partial,
      future: point.future,
      tooltipRows,
    };
  });
  return { series, points };
}

/** Portfolio mode series and points for Monthly Investment Timeline (12 stacked bars of Basis + Gain/Loss). */
function portfolioTimelinePoints(timeline: WithCurrency<InvestmentTimelineReport>): {
  series: StackedBarSeries[];
  points: StackedBarPoint[];
} {
  const series: StackedBarSeries[] = [
    { key: 'basis', name: 'Cost Basis', color: chartSeriesColors.costBasis },
    { key: 'gain', name: 'Unrealized Gain', color: chartSeriesColors.unrealizedGain },
    { key: 'loss', name: 'Unrealized Loss', color: chartSeriesColors.unrealizedLoss },
  ];
  const points: StackedBarPoint[] = timeline.points.map((point) => {
    const diff = point.unrealized;
    const isLoss = diff < 0;
    const values: Record<string, number> = point.future
      ? { basis: 0, gain: 0, loss: 0 }
      : isLoss
        ? { basis: Math.max(0, point.market_value), gain: 0, loss: Math.abs(diff) }
        : { basis: Math.max(0, point.cost_basis), gain: diff, loss: 0 };
    const tooltipRows: ChartTooltipRow[] = [
      {
        color: chartSeriesColors.marketValue,
        label: 'Portfolio Value',
        value: withSymbol(formatAmount(point.market_value), timeline.symbol),
      },
      {
        color: chartSeriesColors.costBasis,
        label: 'Cost Basis',
        value: withSymbol(formatAmount(point.cost_basis), timeline.symbol),
      },
      {
        color: isLoss ? chartSeriesColors.unrealizedLoss : chartSeriesColors.unrealizedGain,
        label: isLoss ? 'Unrealized Loss' : 'Unrealized Gain',
        value: `${diff > 0 ? '+' : ''}${withSymbol(formatAmount(diff), timeline.symbol)}`,
      },
    ];
    return {
      key: String(point.month),
      label: SHORT_MONTHS[point.month - 1],
      values,
      total: point.future ? 0 : Math.max(point.market_value, point.cost_basis),
      partial: point.partial,
      future: point.future,
      tooltipRows,
    };
  });
  return { series, points };
}

/** Dividends mode series and points for Monthly Investment Timeline. */
function dividendsTimelinePoints(timeline: WithCurrency<InvestmentTimelineReport>): {
  series: StackedBarSeries[];
  points: StackedBarPoint[];
} {
  const series: StackedBarSeries[] = [
    { key: 'net', name: 'Net Dividends', color: chartSeriesColors.netDividends },
    { key: 'charges', name: 'Taxes & Commissions', color: chartSeriesColors.unrealizedLoss },
  ];
  const points: StackedBarPoint[] = timeline.points.map((point) => {
    const charges = Math.max(0, point.dividends - point.net_dividends);
    const tooltipRows: ChartTooltipRow[] = [
      { label: 'Gross', value: withSymbol(formatAmount(point.dividends), timeline.symbol) },
      {
        color: chartSeriesColors.netDividends,
        label: 'Net Dividends',
        value: withSymbol(formatAmount(point.net_dividends), timeline.symbol),
      },
      {
        color: chartSeriesColors.unrealizedLoss,
        label: 'Taxes & Commissions',
        value: withSymbol(formatAmount(charges), timeline.symbol),
      },
    ];
    return {
      key: String(point.month),
      label: SHORT_MONTHS[point.month - 1],
      values: { net: Math.max(0, point.net_dividends), charges },
      total: point.dividends,
      partial: point.partial,
      future: point.future,
      tooltipRows,
    };
  });
  return { series, points };
}

/** Series and points for Portfolio Growth stacked bar chart. */
function growthChartData(points: InvestmentHistoryPoint[], symbol: string, mode: HistoryMode) {
  const isSplit = mode === 'split';
  const series: StackedBarSeries[] = isSplit
    ? [
        { key: 'basis', name: 'Cost Basis', color: chartSeriesColors.costBasis },
        { key: 'gain', name: 'Unrealized Gain', color: chartSeriesColors.unrealizedGain },
        { key: 'loss', name: 'Unrealized Loss', color: chartSeriesColors.unrealizedLoss },
      ]
    : [{ key: 'total', name: 'Portfolio Value', color: chartSeriesColors.marketValue }];

  const chartPoints: StackedBarPoint[] = points.map((point) => {
    const gain = point.unrealized.gain;
    const isLoss = gain < 0;
    // In a loss year, stack Market Value + Unrealized Loss so the top of the bar stays at Cost Basis.
    const values: Record<string, number> = isSplit
      ? isLoss
        ? { basis: Math.max(0, point.market_value), gain: 0, loss: Math.abs(gain) }
        : { basis: Math.max(0, point.cost_basis), gain, loss: 0 }
      : { total: Math.max(0, point.market_value) };

    const topPct = isSplit ? point.return_percent : point.value_change_percent;
    const topLabel = topPct !== null ? `${topPct > 0 ? '+' : ''}${formatPercent(topPct)}` : undefined;
    const topLabelTone: StackedBarPoint['topLabelTone'] =
      topPct === null ? undefined : topPct > 0 ? 'success' : topPct < 0 ? 'danger' : 'muted';

    const tooltipRows: ChartTooltipRow[] = [
      {
        color: chartSeriesColors.marketValue,
        label: 'Portfolio Value',
        value: withSymbol(formatAmount(point.market_value), symbol),
      },
      {
        color: chartSeriesColors.costBasis,
        label: 'Cost Basis',
        value: withSymbol(formatAmount(point.cost_basis), symbol),
      },
      {
        color: isLoss ? chartSeriesColors.unrealizedLoss : chartSeriesColors.unrealizedGain,
        label: isLoss ? 'Unrealized Loss' : 'Unrealized Gain',
        value: `${gain > 0 ? '+' : ''}${withSymbol(formatAmount(gain), symbol)}`,
      },
    ];

    return {
      key: String(point.year),
      label: String(point.year),
      values,
      total: isSplit ? Math.max(point.market_value, point.cost_basis) : point.market_value,
      partial: point.partial,
      topLabel,
      topLabelTone,
      tooltipRows,
    };
  });

  return { series, points: chartPoints };
}

/** Converts backend `InvestmentTrends` into `CategorySparklineItem[]` with per-card favorable direction. */
function trendSparklineItems(trends: InvestmentTrends, selectedYear: number): CategorySparklineItem[] {
  return trends.rows.map((row) => {
    const meta = TREND_META[row.key];
    const { first, latest } = sparklineEndpoints(row.points, selectedYear);
    return {
      key: row.key,
      name: meta.name,
      color: meta.color,
      points: row.points,
      growthPercent: row.growth_percent,
      firstYear: first.year,
      firstAmount: first.amount,
      latestYear: latest.year,
      latestAmount: latest.amount,
      favorable: meta.favorable,
    };
  });
}

/** Reports → Investments ([user-interface.md 6.4](../../docs/design/user-interface.md#64-reports-investments)). */
export function InvestmentsReportPage({ scope, onOpenData, onOpenCurrencies }: InvestmentsReportPageProps) {
  const { year, currency, currencySymbol } = scope;
  const scopeKey = `${year}-${currency}`;

  const [tab, setTab] = useState<ReportTab>('overview');
  const [allocGroup, setAllocGroup] = useState<HoldingGroup>('asset_class');
  const [allocView, setAllocView] = useState<AllocationView>('donut');
  const [tableGroup, setTableGroup] = useState<HoldingGroup>('asset_class');
  const [holdingsSort, setHoldingsSort] = useState<ReportSort | null>(null);
  const [selection, setSelection] = useState<{ scope: string; group: HoldingGroup; key: string } | null>(null);
  const [timelineMode, setTimelineMode] = useState<TimelineMode>('portfolio');
  const [historyMode, setHistoryMode] = useState<HistoryMode>('split');
  const [allTimeGroup, setAllTimeGroup] = useState<HoldingGroup>('asset_class');
  const [allTimeSort, setAllTimeSort] = useState<ReportSort | null>(null);
  const [refreshGen, setRefreshGen] = useState(0);
  const [periodMeta, setPeriodMeta] = useState<PeriodMeta | null>(null);

  const [holdingsByGroup, setHoldingsByGroup] = useState<
    Partial<Record<HoldingGroup, { key: string; state: ReportData<WithCurrency<HoldingsReport>> }>>
  >({});
  const [allTimeByGroup, setAllTimeByGroup] = useState<
    Partial<Record<HoldingGroup, { key: string; state: ReportData<WithCurrency<InvestmentAllTimeReport>> }>>
  >({});

  const summaryReqRef = useRef(0);
  const holdingsReqRef = useRef<Partial<Record<HoldingGroup, number>>>({});
  const allTimeReqRef = useRef<Partial<Record<HoldingGroup, number>>>({});
  const holdingsStartedRef = useRef<Partial<Record<HoldingGroup, string>>>({});
  const allTimeStartedRef = useRef<Partial<Record<HoldingGroup, string>>>({});
  const holdingsRef = useRef<HTMLDivElement>(null);
  const pendingScrollKey = useRef<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const loadKey = `${scopeKey}:${refreshGen}`;
  const selectedRowKey = selection?.scope === scopeKey && selection.group === tableGroup ? selection.key : null;

  const yearSummary = useCallback(async () => {
    const { period } = await reportYears(year);
    return { from: period.from, to: period.to, currency };
  }, [year, currency]);

  const keepCurrency = useCallback(
    <T,>(result: Result<T>): Result<WithCurrency<T>> =>
      result.ok ? { ok: true, data: { ...result.data, symbol: currencySymbol, currency } } : result,
    [currency, currencySymbol],
  );

  const report = useReport([year, currency], {
    summary: {
      load: async () => {
        const reqId = ++summaryReqRef.current;
        const result = await window.api.investmentReports.summary(await yearSummary());
        if (reqId === summaryReqRef.current) {
          setPeriodMeta(
            result.ok
              ? {
                  scope: scopeKey,
                  period: result.data.period,
                  whole_months: result.data.whole_months,
                  unconverted: result.data.unconverted,
                  oversold: [...new Set(result.data.oversold.map((o) => o.ticker))],
                  missing_price_tickers: [
                    ...new Set(
                      result.data.missing_prices
                        .filter((m) => m.reason === 'missing_price' || m.reason === 'unverified')
                        .map((m) => m.ticker),
                    ),
                  ],
                  missing_currency_tickers: [
                    ...new Set(
                      result.data.missing_prices.filter((m) => m.reason === 'missing_currency').map((m) => m.ticker),
                    ),
                  ],
                  missing_rate_tickers: [
                    ...new Set(
                      result.data.missing_prices.filter((m) => m.reason === 'missing_rate').map((m) => m.ticker),
                    ),
                  ],
                  currency,
                  symbol: currencySymbol,
                }
              : null,
          );
        }
        return keepCurrency(result);
      },
      isEmpty: (s: WithCurrency<InvestmentSummaryReport>) => isSummaryEmpty(s),
    },
    timeline: {
      load: async () => keepCurrency(await window.api.investmentReports.monthlyTimeline(await yearSummary())),
      isEmpty: (t: WithCurrency<InvestmentTimelineReport>) =>
        t.points.every(
          (p) => p.buys === 0 && p.sells === 0 && p.market_value === 0 && p.cost_basis === 0 && p.dividends === 0,
        ),
    },
    currencyMix: {
      load: async () => keepCurrency(await window.api.investmentReports.currencyMix(await yearSummary())),
      isEmpty: (m: WithCurrency<PortfolioCurrencyMixReport>) => m.rows.length === 0,
    },
    commissions: {
      load: async () => keepCurrency(await window.api.investmentReports.commissions(await yearSummary())),
      isEmpty: (c: WithCurrency<InvestmentCommissionsReport>) => c.total === 0 && c.rows.length === 0,
    },
    dividends: {
      load: async () => keepCurrency(await window.api.investmentReports.dividends(await yearSummary())),
      isEmpty: (d: WithCurrency<InvestmentDividendsReport>) => d.gross === 0 && d.net === 0 && d.rows.length === 0,
    },
    history: {
      load: async () => {
        const { latestPeriod, range } = await reportYears(year);
        const result = await window.api.investmentReports.history({
          ...range,
          currency,
          current_period: { from: latestPeriod.from, to: latestPeriod.to },
        });
        return result.ok ? { ok: true, data: { points: result.data, symbol: currencySymbol, currency } } : result;
      },
      isEmpty: (h: WithCurrency<{ points: InvestmentHistoryPoint[] }>) =>
        h.points.every((p) => p.market_value === 0 && p.cost_basis === 0 && p.dividends === 0 && p.commissions === 0),
    },
    trends: {
      load: async () => {
        const { latestPeriod, range } = await reportYears(year);
        const result = await window.api.investmentReports.trends({
          ...range,
          currency,
          current_period: { from: latestPeriod.from, to: latestPeriod.to },
        });
        return keepCurrency(result);
      },
      isEmpty: (t: WithCurrency<InvestmentTrends>) =>
        t.rows.every((row) => row.points.every((point) => point.amount === 0)),
    },
  });

  // Load holdings once per shown group (allocation or table) for the current scope and refresh generation.
  useEffect(() => {
    const groupsToLoad = Array.from(new Set<HoldingGroup>([allocGroup, tableGroup]));
    for (const group of groupsToLoad) {
      if (holdingsStartedRef.current[group] === loadKey) continue;
      holdingsStartedRef.current[group] = loadKey;
      const reqId = (holdingsReqRef.current[group] ?? 0) + 1;
      holdingsReqRef.current[group] = reqId;
      setHoldingsByGroup((prev) => {
        const existing = prev[group];
        const previous = existing ? shownOf(existing.state) : undefined;
        return {
          ...prev,
          [group]: { key: loadKey, state: previous ? { status: 'loading', previous } : { status: 'loading' } },
        };
      });
      void (async () => {
        try {
          const opts = await yearSummary();
          const result = await window.api.investmentReports.holdings({ ...opts, group_by: group });
          if (holdingsReqRef.current[group] !== reqId) return;
          if (!result.ok) {
            setHoldingsByGroup((prev) => ({ ...prev, [group]: { key: loadKey, state: { status: 'error' } } }));
            return;
          }
          const withCur: WithCurrency<HoldingsReport> = { ...result.data, symbol: currencySymbol, currency };
          const state: ReportData<WithCurrency<HoldingsReport>> =
            withCur.rows.length === 0 ? { status: 'empty' } : { status: 'ready', data: withCur };
          setHoldingsByGroup((prev) => ({ ...prev, [group]: { key: loadKey, state } }));
        } catch {
          if (holdingsReqRef.current[group] !== reqId) return;
          setHoldingsByGroup((prev) => ({ ...prev, [group]: { key: loadKey, state: { status: 'error' } } }));
        }
      })();
    }
  }, [allocGroup, tableGroup, loadKey, yearSummary, currency, currencySymbol]);

  // Load all-time breakdown once per shown group for the last day of the period.
  useEffect(() => {
    const group = allTimeGroup;
    if (allTimeStartedRef.current[group] === loadKey) return;
    allTimeStartedRef.current[group] = loadKey;
    const reqId = (allTimeReqRef.current[group] ?? 0) + 1;
    allTimeReqRef.current[group] = reqId;
    setAllTimeByGroup((prev) => {
      const existing = prev[group];
      const previous = existing ? shownOf(existing.state) : undefined;
      return {
        ...prev,
        [group]: { key: loadKey, state: previous ? { status: 'loading', previous } : { status: 'loading' } },
      };
    });
    void (async () => {
      try {
        const { period } = await reportYears(year);
        const result = await window.api.investmentReports.allTime({
          as_of: period.to,
          currency,
          group_by: group,
        });
        if (allTimeReqRef.current[group] !== reqId) return;
        if (!result.ok) {
          setAllTimeByGroup((prev) => ({ ...prev, [group]: { key: loadKey, state: { status: 'error' } } }));
          return;
        }
        const withCur: WithCurrency<InvestmentAllTimeReport> = { ...result.data, symbol: currencySymbol, currency };
        const state: ReportData<WithCurrency<InvestmentAllTimeReport>> =
          withCur.rows.length === 0 ? { status: 'empty' } : { status: 'ready', data: withCur };
        setAllTimeByGroup((prev) => ({ ...prev, [group]: { key: loadKey, state } }));
      } catch {
        if (allTimeReqRef.current[group] !== reqId) return;
        setAllTimeByGroup((prev) => ({ ...prev, [group]: { key: loadKey, state: { status: 'error' } } }));
      }
    })();
  }, [allTimeGroup, loadKey, year, currency, currencySymbol]);

  const anyLoadedHoldings = useMemo(
    () =>
      Object.values(holdingsByGroup)
        .map((entry) => (entry ? shownOf(entry.state) : undefined))
        .find((d) => d !== undefined),
    [holdingsByGroup],
  );
  const anyLoadedAllTime = useMemo(
    () =>
      Object.values(allTimeByGroup)
        .map((entry) => (entry ? shownOf(entry.state) : undefined))
        .find((d) => d !== undefined),
    [allTimeByGroup],
  );

  const withFallbackPrevious = <T,>(
    entry: { key: string; state: ReportData<T> } | undefined,
    fallback: T | undefined,
  ): ReportData<T> => {
    const state = entry?.state ?? { status: 'loading' as const };
    if (state.status === 'loading' && state.previous === undefined && fallback !== undefined) {
      return { status: 'loading', previous: fallback };
    }
    return state;
  };

  const allocHoldings: ReportData<WithCurrency<HoldingsReport>> = withFallbackPrevious(
    holdingsByGroup[allocGroup],
    anyLoadedHoldings,
  );
  const tableHoldings: ReportData<WithCurrency<HoldingsReport>> = withFallbackPrevious(
    holdingsByGroup[tableGroup],
    anyLoadedHoldings,
  );
  const allTimeData: ReportData<WithCurrency<InvestmentAllTimeReport>> = withFallbackPrevious(
    allTimeByGroup[allTimeGroup],
    anyLoadedAllTime,
  );
  // All-Time Portfolio Return totals are identical across groups; keep it stable while switching breakdown groups.
  const allTimeSummaryData: ReportData<WithCurrency<InvestmentAllTimeReport>> = useMemo(() => {
    const ready = Object.values(allTimeByGroup).find(
      (entry) => entry?.key === loadKey && entry.state.status === 'ready',
    );
    return ready ? ready.state : allTimeData;
  }, [allTimeByGroup, loadKey, allTimeData]);

  // Scroll to the clicked row after allocation click switches tableGroup and expands it.
  useEffect(() => {
    const key = pendingScrollKey.current;
    if (!key || !selectedRowKey || selectedRowKey !== key) return;
    if (tableHoldings.status !== 'ready') return;
    const rowEl = holdingsRef.current?.querySelector<HTMLElement>(`tr[data-row-key="${CSS.escape(key)}"]`);
    if (rowEl) {
      pendingScrollKey.current = null;
      rowEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [selectedRowKey, tableHoldings.status, tableGroup]);

  const [pricesStaleFor, setPricesStaleFor] = useState<string | null>(null);
  const pricesStale = pricesStaleFor === loadKey;

  useEffect(() => window.api.onPricesChanged(() => setPricesStaleFor(loadKey)), [loadKey]);

  const exportApi = useReportExport();

  const openData = (link: ReportLink) => {
    if (!onOpenData) return;
    const scrollContainer = rootRef.current ? findScrollContainer(rootRef.current) : null;
    onOpenData(link, { scrollTop: scrollContainer?.scrollTop ?? 0 });
  };

  const openInvestments = (filters: InvestmentInitialFilter) => openData({ page: 'data/investments', filters });

  const openCommissions = () => {
    const filters: CommissionInitialFilter = { investment: 'yes' };
    openData({ page: 'data/commissions', filters });
  };

  const openDividends = (filters: DividendInitialFilter) => openData({ page: 'data/dividends', filters });

  const handleRefresh = () => {
    setPricesStaleFor(null);
    report.refresh();
    setRefreshGen((g) => g + 1);
  };

  const handleSelectAllocation = (key: string) => {
    setTableGroup(allocGroup);
    setHoldingsSort(null);
    setSelection({ scope: scopeKey, group: allocGroup, key });
    pendingScrollKey.current = key;
  };

  const shownSummary = shownOf(report.data.summary);
  const shownHistory = shownOf(report.data.history);
  const shownAllTime = shownOf(allTimeData);
  const shownCommissions = shownOf(report.data.commissions);
  const shownDividends = shownOf(report.data.dividends);

  const historyRangeSuffix = useMemo(() => {
    if (!shownHistory || shownHistory.points.length === 0) return `${year}-${year}`;
    const first = shownHistory.points[0].year;
    const last = shownHistory.points[shownHistory.points.length - 1].year;
    return `${first}-${last}`;
  }, [shownHistory, year]);

  const overviewEmpty = report.data.summary.status === 'empty' && tableHoldings.status === 'empty';
  const insightsEmpty =
    report.data.timeline.status === 'empty' &&
    report.data.currencyMix.status === 'empty' &&
    report.data.commissions.status === 'empty' &&
    report.data.dividends.status === 'empty';
  const historyEmpty = report.data.history.status === 'empty' && report.data.trends.status === 'empty';
  const allTimeEmpty = allTimeData.status === 'empty';

  const activePeriodMeta = periodMeta?.scope === scopeKey ? periodMeta : null;
  const periodBarNotes =
    activePeriodMeta &&
    (activePeriodMeta.oversold.length > 0 ||
      activePeriodMeta.missing_price_tickers.length > 0 ||
      activePeriodMeta.missing_currency_tickers.length > 0 ||
      activePeriodMeta.missing_rate_tickers.length > 0) ? (
      <>
        {activePeriodMeta.oversold.length > 0 && (
          <MessageBox kind="warning">Sold more than held: {activePeriodMeta.oversold.join(', ')}</MessageBox>
        )}
        {activePeriodMeta.missing_price_tickers.length > 0 && (
          <MessageBox kind="warning">
            {countOf(activePeriodMeta.missing_price_tickers.length, 'stock')} without a price:{' '}
            {activePeriodMeta.missing_price_tickers.join(', ')}
          </MessageBox>
        )}
        {activePeriodMeta.missing_currency_tickers.length > 0 && (
          <MessageBox kind="warning">
            {countOf(activePeriodMeta.missing_currency_tickers.length, 'stock')} without a trading currency:{' '}
            {activePeriodMeta.missing_currency_tickers.join(', ')}
          </MessageBox>
        )}
        {activePeriodMeta.missing_rate_tickers.length > 0 && (
          <MessageBox kind="warning">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>
                {countOf(activePeriodMeta.missing_rate_tickers.length, 'stock')} without an exchange rate for its price:{' '}
                {activePeriodMeta.missing_rate_tickers.join(', ')}
              </span>
              {onOpenCurrencies && <TextButton onClick={onOpenCurrencies}>Sync rates on Currencies page</TextButton>}
            </div>
          </MessageBox>
        )}
      </>
    ) : undefined;

  const emptyText = `No data available for ${year}`;

  return (
    <ReportPage
      title="Investments Report"
      stale={report.stale || pricesStale}
      firstLoad={report.firstLoad}
      onRefresh={handleRefresh}
    >
      <div ref={rootRef} className="flex flex-col gap-4">
        {activePeriodMeta && (
          <ReportPeriodBar
            period={`${formatDate(activePeriodMeta.period.from)} – ${formatDate(activePeriodMeta.period.to)}`}
            monthlyNote={monthlyDivisorNote(activePeriodMeta.whole_months)}
            unconverted={
              activePeriodMeta.unconverted.count > 0
                ? {
                    count: activePeriodMeta.unconverted.count,
                    currencies: activePeriodMeta.unconverted.currencies,
                    noun: 'record',
                    onOpenCurrencies,
                  }
                : undefined
            }
            extra={periodBarNotes}
          />
        )}

        <Tabs
          label="Investments report sections"
          tabs={REPORT_TABS}
          value={tab}
          onChange={setTab}
          listClassName="min-w-fit"
        >
          {tab === 'overview' && (
            <div className="flex flex-col gap-8 pt-6">
              {overviewEmpty ? (
                <div className="flex min-h-60 items-center justify-center">
                  <EmptyState text={emptyText} className="flex-1" />
                </div>
              ) : (
                <>
                  {shownSummary && (
                    <KpiStrip>
                      <KpiMetricCard
                        title="Portfolio Value"
                        amount={shownSummary.end.market_value}
                        currencySymbol={shownSummary.symbol}
                        badge={
                          <span className="font-caption shrink-0 whitespace-nowrap text-text-muted">
                            {countOf(shownSummary.stocks, 'stock')} · {countOf(shownSummary.brokers, 'broker')}
                          </span>
                        }
                        yoyPercent={shownSummary.value_change_percent}
                        previousYear={year - 1}
                        footerRight={
                          <span className="font-caption text-text-muted tabular-nums">
                            {shownSummary.market_gain >= 0 ? 'Gain' : 'Loss'}:{' '}
                            <span
                              className={classes(
                                'font-medium',
                                shownSummary.market_gain > 0
                                  ? 'text-success'
                                  : shownSummary.market_gain < 0
                                    ? 'text-danger'
                                    : 'text-text-muted',
                              )}
                            >
                              {shownSummary.market_gain > 0 ? '+' : ''}
                              {withSymbol(formatCompactAmount(shownSummary.market_gain), shownSummary.symbol)}
                            </span>
                          </span>
                        }
                      />

                      <KpiMetricCard
                        title="Net Dividends"
                        amount={shownSummary.dividends.net}
                        currencySymbol={shownSummary.symbol}
                        badge={
                          <span className="font-caption shrink-0 whitespace-nowrap text-text-muted tabular-nums">
                            Gross {withSymbol(formatCompactAmount(shownSummary.dividends.gross), shownSummary.symbol)}
                          </span>
                        }
                        yoyPercent={shownSummary.dividends.yoy_percent}
                        previousYear={year - 1}
                        isPartial={shownSummary.is_partial}
                      />

                      <KpiSplitCard
                        title="Portfolio Structure"
                        span={2}
                        currencySymbol={shownSummary.symbol}
                        badge={
                          shownSummary.end.return_percent !== null ? (
                            <span className="font-caption shrink-0 whitespace-nowrap text-text-muted tabular-nums">
                              Return:{' '}
                              <strong
                                className={classes(
                                  'font-medium',
                                  shownSummary.end.unrealized.gain < 0 ? 'text-danger' : 'text-success',
                                )}
                              >
                                {shownSummary.end.return_percent > 0 ? '+' : ''}
                                {formatPercent(shownSummary.end.return_percent)}
                              </strong>
                            </span>
                          ) : undefined
                        }
                        bars={[
                          shownSummary.end.unrealized.gain >= 0
                            ? {
                                ariaLabel: 'Cost Basis and Unrealized Gain',
                                leftLabel: 'Cost Basis',
                                leftAmount: shownSummary.end.cost_basis,
                                leftPercent: shownSummary.structure_percent,
                                leftColor: chartSeriesColors.costBasis,
                                rightLabel: 'Unrealized Gain',
                                rightAmount: shownSummary.end.unrealized.gain,
                                rightColor: chartSeriesColors.unrealizedGain,
                              }
                            : {
                                ariaLabel: 'Market Value and Unrealized Loss',
                                leftLabel: 'Market Value',
                                leftAmount: shownSummary.end.market_value,
                                leftPercent: shownSummary.structure_percent,
                                leftColor: chartSeriesColors.costBasis,
                                rightLabel: 'Unrealized Loss',
                                rightAmount: Math.abs(shownSummary.end.unrealized.gain),
                                rightColor: chartSeriesColors.unrealizedLoss,
                              },
                          shownSummary.basis_change >= 0
                            ? {
                                ariaLabel: `Prior Basis and Added in ${year}`,
                                leftLabel: 'Prior Basis',
                                leftAmount: shownSummary.start.cost_basis,
                                leftPercent: shownSummary.basis_change_percent,
                                leftColor: chartSeriesColors.costBasis,
                                rightLabel: `Added in ${year}`,
                                rightAmount: shownSummary.basis_change,
                                rightColor: chartSeriesColors.buy,
                              }
                            : {
                                ariaLabel: `Current Basis and Reduced in ${year}`,
                                leftLabel: 'Current Basis',
                                leftAmount: shownSummary.end.cost_basis,
                                leftPercent: shownSummary.basis_change_percent,
                                leftColor: chartSeriesColors.costBasis,
                                rightLabel: `Reduced in ${year}`,
                                rightAmount: Math.abs(shownSummary.basis_change),
                                rightColor: chartSeriesColors.sell,
                              },
                        ]}
                      />
                    </KpiStrip>
                  )}

                  <ReportSection
                    title="Portfolio Allocation"
                    subtitle={`Grouped by ${HOLDING_GROUP_LABELS[allocGroup].toLowerCase()}`}
                    data={allocHoldings}
                    empty={emptyText}
                    minHeight={240}
                    exportAs="png"
                    exporting={exportApi.exporting('allocation')}
                    onExport={(node) =>
                      exportApi.png('allocation', node, `investments-allocation-${allocGroup}-${year}-${currency}.png`)
                    }
                    controls={
                      <div className="flex flex-wrap items-center gap-2">
                        <ToggleGroup
                          type="single"
                          options={GROUP_OPTIONS}
                          value={allocGroup}
                          onChange={setAllocGroup}
                        />
                        <ToggleGroup
                          type="single"
                          options={ALLOCATION_VIEW_OPTIONS}
                          value={allocView}
                          onChange={setAllocView}
                        />
                      </div>
                    }
                  >
                    {(loaded) =>
                      allocView === 'donut' ? (
                        <DonutChart
                          slices={allocationSlices(loaded)}
                          total={loaded.totals.market_value}
                          currencySymbol={loaded.symbol}
                          onSelectSlice={handleSelectAllocation}
                        />
                      ) : (
                        <RankedBarsChart
                          items={allocationBars(loaded)}
                          currencySymbol={loaded.symbol}
                          onSelect={handleSelectAllocation}
                        />
                      )
                    }
                  </ReportSection>

                  <div ref={holdingsRef}>
                    <ReportSection
                      title="Holdings Breakdown"
                      data={tableHoldings}
                      empty={emptyText}
                      minHeight={220}
                      exportAs="csv"
                      exporting={exportApi.exporting('holdings')}
                      onExport={() => {
                        const shown = shownOf(tableHoldings);
                        if (!shown) return;
                        const { rows, total } = buildHoldingsTable(shown);
                        const cols = holdingsColumns({
                          group: tableGroup,
                          currency: shown.currency,
                          isLoss: shown.totals.unrealized.gain < 0,
                        });
                        exportApi.csv(
                          'holdings',
                          `investments-holdings-${tableGroup}-${year}.csv`,
                          reportCsv(cols, rows, total, holdingsSort),
                        );
                      }}
                      controls={
                        <ToggleGroup
                          type="single"
                          aria-label="Holdings group"
                          options={GROUP_OPTIONS}
                          value={tableGroup}
                          onChange={(next) => {
                            setTableGroup(next);
                            setHoldingsSort(null);
                            setSelection(null);
                          }}
                        />
                      }
                    >
                      {(loaded) => {
                        const { rows, total } = buildHoldingsTable(loaded);
                        const cols = holdingsColumns({
                          group: tableGroup,
                          currency: loaded.currency,
                          isLoss: loaded.totals.unrealized.gain < 0,
                        });
                        return (
                          <div className="flex flex-col gap-2">
                            <ReportTable
                              columns={cols}
                              rows={rows}
                              total={total}
                              rowKey={(row) => row.key}
                              selectedKey={selectedRowKey}
                              sort={holdingsSort}
                              onSortChange={setHoldingsSort}
                              currencySymbol={loaded.symbol}
                              onRowClick={(row) =>
                                setSelection((prev) =>
                                  prev?.scope === scopeKey && prev.group === tableGroup && prev.key === row.key
                                    ? null
                                    : { scope: scopeKey, group: tableGroup, key: row.key },
                                )
                              }
                              renderExpanded={(row) => {
                                const src = row.source;
                                if (!src) return null;
                                const closeNote =
                                  tableGroup === 'stock' && src.close !== null
                                    ? `Close ${formatAmount(src.close)}${src.price_currency ? ` ${src.price_currency}` : ''}${src.price_date ? ` (${formatDate(src.price_date)})` : ''}`
                                    : null;
                                return (
                                  <HoldingDrilldown
                                    title={holdingDisplayName(tableGroup, src.name)}
                                    color={row.color}
                                    badge={
                                      tableGroup === 'stock' && src.asset_class
                                        ? assetClassLabel(src.asset_class)
                                        : null
                                    }
                                    subtitle={closeNote}
                                    tableTitle={tableGroup === 'stock' ? 'Held Across Brokers' : 'Positions'}
                                    columns={holdingDrilldownColumns(tableGroup)}
                                    rows={src.parts}
                                    rowKey={(part) => part.key}
                                    activityTitle={`${year} Activity & Costs`}
                                    tiles={[
                                      {
                                        label: `Invested in ${year}`,
                                        value: withSymbol(formatAmount(src.buys), loaded.symbol),
                                      },
                                      {
                                        label: 'Net Dividends',
                                        value:
                                          src.dividends.net !== 0
                                            ? withSymbol(formatAmount(src.dividends.net), loaded.symbol)
                                            : '—',
                                        tone:
                                          src.dividends.net > 0
                                            ? 'success'
                                            : src.dividends.net < 0
                                              ? 'danger'
                                              : undefined,
                                      },
                                      {
                                        label: 'Withholding Taxes',
                                        value:
                                          src.taxes !== 0 ? withSymbol(formatAmount(src.taxes), loaded.symbol) : '—',
                                        tone: src.taxes > 0 ? 'danger' : undefined,
                                      },
                                      {
                                        label: 'Commissions',
                                        value:
                                          src.commissions !== 0
                                            ? withSymbol(formatAmount(src.commissions), loaded.symbol)
                                            : '—',
                                        tone: src.commissions > 0 ? 'danger' : undefined,
                                      },
                                    ]}
                                    currencySymbol={loaded.symbol}
                                    onClose={() => setSelection(null)}
                                    onOpen={
                                      tableGroup === 'stock'
                                        ? () => openInvestments({ stock: [src.name] })
                                        : tableGroup === 'broker'
                                          ? () => openInvestments({ broker_id: [src.key] })
                                          : undefined
                                    }
                                  />
                                );
                              }}
                            />
                            {tableGroup === 'broker' && (
                              <p className="font-caption text-text-muted">
                                By broker, the cost basis and unrealized gains of the rows may not add up to the total
                                because average cost is kept per broker.
                              </p>
                            )}
                          </div>
                        );
                      }}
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
                  <EmptyState text={emptyText} className="flex-1" />
                </div>
              ) : (
                <>
                  <ReportSection
                    title="Monthly Investment Timeline"
                    data={report.data.timeline}
                    empty={emptyText}
                    minHeight={300}
                    exportAs="png"
                    exporting={exportApi.exporting('timeline')}
                    onExport={(node) =>
                      exportApi.png(
                        'timeline',
                        node,
                        `investments-monthly-timeline-${timelineMode}-${year}-${currency}.png`,
                      )
                    }
                    controls={
                      <ToggleGroup
                        type="single"
                        options={TIMELINE_MODE_OPTIONS}
                        value={timelineMode}
                        onChange={setTimelineMode}
                      />
                    }
                  >
                    {(loaded) => {
                      if (timelineMode === 'activity') {
                        const { series, points } = activityTimelinePoints(loaded);
                        const peak = loaded.points.reduce(
                          (best, pt) => (pt.buys > best.buys ? pt : best),
                          loaded.points[0],
                        );
                        return (
                          <StackedBarChart
                            series={series}
                            points={points}
                            layout="grouped"
                            currencySymbol={loaded.symbol}
                            referenceLine={
                              loaded.buys_average > 0
                                ? {
                                    value: loaded.buys_average,
                                    label: `Avg buys: ${withSymbol(formatCompactAmount(loaded.buys_average), loaded.symbol)}`,
                                  }
                                : undefined
                            }
                            summaryNote={
                              peak && peak.buys > 0 ? (
                                <span>
                                  Peak buy:{' '}
                                  <strong className="font-medium text-text">
                                    {SHORT_MONTHS[peak.month - 1]} ({withSymbol(formatAmount(peak.buys), loaded.symbol)}
                                    )
                                  </strong>
                                </span>
                              ) : undefined
                            }
                          />
                        );
                      }
                      if (timelineMode === 'portfolio') {
                        const { series, points } = portfolioTimelinePoints(loaded);
                        const latest = [...loaded.points].reverse().find((pt) => !pt.future);
                        return (
                          <StackedBarChart
                            series={series}
                            points={points}
                            currencySymbol={loaded.symbol}
                            summaryNote={
                              latest && latest.market_value > 0 ? (
                                <span>
                                  Latest:{' '}
                                  <strong className="font-medium text-text">
                                    {SHORT_MONTHS[latest.month - 1]} (
                                    {withSymbol(formatAmount(latest.market_value), loaded.symbol)})
                                  </strong>
                                </span>
                              ) : undefined
                            }
                          />
                        );
                      }
                      const { series, points } = dividendsTimelinePoints(loaded);
                      const peakDiv = loaded.points.reduce(
                        (best, pt) => (pt.dividends > best.dividends ? pt : best),
                        loaded.points[0],
                      );
                      return (
                        <StackedBarChart
                          series={series}
                          points={points}
                          currencySymbol={loaded.symbol}
                          referenceLine={
                            loaded.dividends_average > 0
                              ? {
                                  value: loaded.dividends_average,
                                  label: `Avg gross: ${withSymbol(formatCompactAmount(loaded.dividends_average), loaded.symbol)}`,
                                }
                              : undefined
                          }
                          summaryNote={
                            peakDiv && peakDiv.dividends > 0 ? (
                              <span>
                                Peak:{' '}
                                <strong className="font-medium text-text">
                                  {SHORT_MONTHS[peakDiv.month - 1]} (
                                  {withSymbol(formatAmount(peakDiv.dividends), loaded.symbol)})
                                </strong>
                              </span>
                            ) : undefined
                          }
                        />
                      );
                    }}
                  </ReportSection>

                  <ReportSection
                    title="Portfolio by Original Currency"
                    data={report.data.currencyMix}
                    empty={emptyText}
                    minHeight={140}
                  >
                    {(loaded) => (
                      <CurrencyMixCard
                        items={loaded.rows.map((row) => ({
                          currency: row.currency ?? 'No currency',
                          amount: row.market_value,
                          percent: row.percent,
                          count: row.stocks,
                        }))}
                        currencySymbol={loaded.symbol}
                        noun="stock"
                      />
                    )}
                  </ReportSection>

                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <ReportSection
                      title="Commissions Spotlight"
                      subtitle={
                        shownCommissions
                          ? `${countOf(shownCommissions.rows.length, 'institution')} in ${year}`
                          : undefined
                      }
                      data={report.data.commissions}
                      empty="No investment commissions in this period"
                      minHeight={220}
                    >
                      {(loaded) => (
                        <CommissionsSpotlightCard
                          total={loaded.total}
                          trading={loaded.trading}
                          service={loaded.service}
                          tradingPercent={loaded.trading_percent}
                          tradeCount={loaded.trade_count}
                          averagePerTrade={loaded.average_per_trade}
                          items={loaded.rows.map((row) => ({
                            key: row.institution_id === null ? row.institution : String(row.institution_id),
                            name: row.institution,
                            total: row.total,
                            percent: row.percent,
                            tradeCount: row.trade_count,
                            averagePerTrade: row.average_per_trade,
                          }))}
                          currencySymbol={loaded.symbol}
                          onOpenCommissions={onOpenData ? openCommissions : undefined}
                        />
                      )}
                    </ReportSection>

                    <ReportSection
                      title="Dividends Spotlight"
                      subtitle={
                        shownDividends
                          ? `${countOf(shownDividends.rows.length, 'dividend-paying stock')} in ${year}`
                          : undefined
                      }
                      data={report.data.dividends}
                      empty="No dividends in this period"
                      minHeight={220}
                    >
                      {(loaded) => (
                        <DividendsSpotlightCard
                          gross={loaded.gross}
                          net={loaded.net}
                          netPercent={loaded.net_percent}
                          netMonthlyAverage={loaded.net_monthly_average}
                          netAnnualized={loaded.net_annualized}
                          isPartial={loaded.is_partial}
                          items={loaded.rows.map((row) => ({
                            ticker: row.ticker,
                            gross: row.gross,
                            net: row.net,
                            percent: row.percent,
                          }))}
                          currencySymbol={loaded.symbol}
                          onSelectStock={onOpenData ? (ticker) => openDividends({ stock: [ticker] }) : undefined}
                          onOpenDividends={onOpenData ? () => openDividends({}) : undefined}
                        />
                      )}
                    </ReportSection>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'history' && (
            <div className="flex flex-col gap-8 pt-6">
              {historyEmpty ? (
                <div className="flex min-h-60 items-center justify-center">
                  <EmptyState text={emptyText} className="flex-1" />
                </div>
              ) : (
                <>
                  <ReportSection
                    title="Portfolio Growth"
                    data={report.data.history}
                    empty={emptyText}
                    minHeight={300}
                    exportAs="png"
                    exporting={exportApi.exporting('growth')}
                    onExport={(node) =>
                      exportApi.png('growth', node, `investments-growth-${historyRangeSuffix}-${currency}.png`)
                    }
                    controls={
                      <ToggleGroup
                        type="single"
                        options={HISTORY_MODE_OPTIONS}
                        value={historyMode}
                        onChange={setHistoryMode}
                      />
                    }
                  >
                    {(loaded) => {
                      const { series, points } = growthChartData(loaded.points, loaded.symbol, historyMode);
                      return (
                        <StackedBarChart
                          series={series}
                          points={points}
                          currencySymbol={loaded.symbol}
                          highlightedKey={String(year)}
                        />
                      );
                    }}
                  </ReportSection>

                  <ReportSection
                    title="Trends"
                    data={report.data.trends}
                    empty={emptyText}
                    minHeight={200}
                    exportAs="png"
                    exporting={exportApi.exporting('trends')}
                    onExport={(node) =>
                      exportApi.png('trends', node, `investments-trends-${historyRangeSuffix}-${currency}.png`)
                    }
                  >
                    {(loaded) => (
                      <CategorySparklineGrid
                        items={trendSparklineItems(loaded, year)}
                        selectedYear={year}
                        currencySymbol={loaded.symbol}
                        favorable="up"
                      />
                    )}
                  </ReportSection>
                </>
              )}
            </div>
          )}

          {tab === 'all_time' && (
            <div className="flex flex-col gap-8 pt-6">
              {allTimeEmpty ? (
                <div className="flex min-h-60 items-center justify-center">
                  <EmptyState text={emptyText} className="flex-1" />
                </div>
              ) : (
                <>
                  <ReportSection
                    title="All-Time Portfolio Return"
                    subtitle={
                      shownAllTime
                        ? `Net Return: ${shownAllTime.totals.net_return > 0 ? '+' : ''}${withSymbol(formatAmount(shownAllTime.totals.net_return), shownAllTime.symbol)}${
                            shownAllTime.totals.return_percent !== null
                              ? ` (${shownAllTime.totals.return_percent > 0 ? '+' : ''}${formatPercent(shownAllTime.totals.return_percent)})`
                              : ''
                          }`
                        : undefined
                    }
                    data={allTimeSummaryData}
                    empty={emptyText}
                    minHeight={200}
                    exportAs="png"
                    exporting={exportApi.exporting('allTimeReturn')}
                    onExport={(node) => {
                      if (!shownAllTime) return;
                      exportApi.png(
                        'allTimeReturn',
                        node,
                        `investments-all-time-return-${shownAllTime.as_of}-${shownAllTime.currency}.png`,
                      );
                    }}
                  >
                    {(loaded) => (
                      <AllTimeReturnCard
                        invested={loaded.totals.invested}
                        costBasis={loaded.totals.cost_basis}
                        unrealized={loaded.totals.unrealized}
                        unrealizedPercent={loaded.totals.unrealized_percent}
                        realized={loaded.totals.realized}
                        realizedPercent={loaded.totals.realized_percent}
                        dividends={loaded.totals.dividends}
                        dividendsPercent={loaded.totals.dividends_percent}
                        taxes={loaded.totals.taxes}
                        taxesPercent={loaded.totals.taxes_percent}
                        commissions={loaded.totals.commissions}
                        commissionsPercent={loaded.totals.commissions_percent}
                        fees={loaded.totals.fees}
                        feesPercent={loaded.totals.fees_percent}
                        currencySymbol={loaded.symbol}
                      />
                    )}
                  </ReportSection>

                  <ReportSection
                    title="All-Time Return Breakdown"
                    data={allTimeData}
                    empty={emptyText}
                    minHeight={240}
                    exportAs="csv"
                    exporting={exportApi.exporting('allTime')}
                    onExport={() => {
                      const shown = shownOf(allTimeData);
                      if (!shown) return;
                      const { rows, total } = buildAllTimeTable(shown);
                      const cols = allTimeColumns({ group: allTimeGroup, currency: shown.currency });
                      exportApi.csv(
                        'allTime',
                        `investments-all-time-${allTimeGroup}-${shown.as_of}.csv`,
                        reportCsv(cols, rows, total, allTimeSort),
                      );
                    }}
                    controls={
                      <ToggleGroup
                        type="single"
                        options={GROUP_OPTIONS}
                        value={allTimeGroup}
                        onChange={(next) => {
                          setAllTimeGroup(next);
                          setAllTimeSort(null);
                        }}
                      />
                    }
                  >
                    {(loaded) => {
                      const { rows, total } = buildAllTimeTable(loaded);
                      const cols = allTimeColumns({ group: allTimeGroup, currency: loaded.currency });
                      return (
                        <div className="flex flex-col gap-2">
                          <ReportTable
                            columns={cols}
                            rows={rows}
                            total={total}
                            rowKey={(row) => row.key}
                            sort={allTimeSort}
                            onSortChange={setAllTimeSort}
                            currencySymbol={loaded.symbol}
                          />
                          <div className="flex flex-col gap-1 font-caption text-text-muted">
                            <p>Total also includes service commissions that belong to no individual row.</p>
                            {allTimeGroup === 'broker' && (
                              <p>
                                By broker, the cost basis and gains of the rows may not add up to the total because
                                average cost is kept per broker.
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    }}
                  </ReportSection>
                </>
              )}
            </div>
          )}
        </Tabs>
      </div>
      {exportApi.alert}
    </ReportPage>
  );
}
