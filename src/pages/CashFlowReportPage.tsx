import { useMemo, useRef, useState } from 'react';
import { History, LayoutDashboard, Lightbulb } from 'lucide-react';
import { EmptyState, Tabs, ToggleGroup } from '../components/base';
import type { Tab } from '../components/base';
import {
  CategorySparklineGrid,
  DonutChart,
  KpiMetricCard,
  KpiSplitCard,
  KpiStrip,
  RankedBarsChart,
  ReportPage,
  ReportPeriodBar,
  ReportSection,
  ReportTable,
  StackedBarChart,
  WaterfallChart,
  reportCsv,
} from '../components/reports';
import type {
  CategorySparklineItem,
  ChartTooltipRow,
  DonutSlice,
  RankedBarItem,
  StackedBarPoint,
  StackedBarSeries,
  WaterfallStep,
} from '../components/reports';
import { formatAmount, formatCompactAmount, formatDate, formatPercent, withSymbol } from '../format/formatters';
import { chartSeriesColors } from '../styles/chart-colors';
import { SHORT_MONTHS, monthlyDivisorNote, shownOf, sparklineEndpoints } from './reports/report-helpers';
import type {
  CashFlowAmounts,
  CashFlowHistoryPoint,
  CashFlowPartKey,
  CashFlowSummaryReport,
  CashFlowTimelineReport,
  CashFlowTrendKey,
  CashFlowTrends,
  DateRange,
  MonthlyDateRange,
  Result,
} from '@services';
import {
  buildCashFlowMonthlyRows,
  cashFlowMonthlyColumns,
  cashFlowMonthlyCsvColumns,
} from './reports/cash-flow-columns';
import { useReport } from './reports/useReport';
import type { ReportScope } from './reports/useReport';
import { useReportExport } from './reports/useReportExport';
import { reportYears } from './reports/years';

type ReportTab = 'overview' | 'breakdown' | 'history';
type BreakdownView = 'donut' | 'bars';
type WaterfallMode = 'yearly' | 'monthly';
type TimelineMode = 'gross' | 'savings';

type WithCurrency<T> = T & { symbol: string; currency: string };

type PeriodMeta = {
  scope: string;
  period: DateRange;
  whole_months: MonthlyDateRange;
  unconverted: CashFlowSummaryReport['unconverted'];
  currency: string;
  symbol: string;
};

export type CashFlowReportPageProps = {
  scope: ReportScope;
  onOpenCurrencies?: () => void;
};

const REPORT_TABS: readonly Tab<ReportTab>[] = [
  { value: 'overview', label: 'Overview', icon: LayoutDashboard },
  { value: 'breakdown', label: 'Monthly Breakdown', icon: Lightbulb },
  { value: 'history', label: 'History', icon: History },
];

const BREAKDOWN_VIEW_OPTIONS = [
  { value: 'donut' as const, label: 'Donut' },
  { value: 'bars' as const, label: 'Ranked Bars' },
];

const WATERFALL_MODE_OPTIONS = [
  { value: 'yearly' as const, label: 'Yearly' },
  { value: 'monthly' as const, label: 'Monthly Avg' },
];

const TIMELINE_MODE_OPTIONS = [
  { value: 'gross' as const, label: 'Gross Income Split' },
  { value: 'savings' as const, label: 'Savings Deployment' },
];

/** The five parts of gross income, always in this fixed order and color. */
const CASH_FLOW_PARTS: readonly { key: CashFlowPartKey; name: string; color: string }[] = [
  { key: 'expenses', name: 'Expenses', color: chartSeriesColors.expenses },
  { key: 'taxes', name: 'Taxes', color: chartSeriesColors.taxes },
  { key: 'fees', name: 'Fees', color: chartSeriesColors.fees },
  { key: 'net_invested', name: 'Invested', color: chartSeriesColors.invested },
  { key: 'liquid_cash', name: 'Liquid Cash', color: chartSeriesColors.liquidCash },
];

const SAVINGS_PARTS: readonly { key: CashFlowPartKey; name: string; color: string }[] = [
  { key: 'net_invested', name: 'Invested', color: chartSeriesColors.invested },
  { key: 'liquid_cash', name: 'Liquid Cash', color: chartSeriesColors.liquidCash },
];

const TREND_META: Record<CashFlowTrendKey, { name: string; color: string; favorable: 'up' | 'down' }> = {
  gross_income: { name: 'Gross Income', color: chartSeriesColors.grossIncome, favorable: 'up' },
  taxes: { name: 'Taxes', color: chartSeriesColors.taxes, favorable: 'down' },
  fees: { name: 'Fees', color: chartSeriesColors.fees, favorable: 'down' },
  net_savings: { name: 'Net Savings', color: chartSeriesColors.netSavings, favorable: 'up' },
  expenses: { name: 'Expenses', color: chartSeriesColors.expenses, favorable: 'down' },
  net_invested: { name: 'Invested', color: chartSeriesColors.invested, favorable: 'up' },
  liquid_cash: { name: 'Liquid Cash', color: chartSeriesColors.liquidCash, favorable: 'up' },
};

/** Whether a set of cash flow amounts has no recorded flows. */
function isZeroFlows(amounts: CashFlowAmounts): boolean {
  return (
    amounts.gross_income === 0 &&
    amounts.taxes === 0 &&
    amounts.fees === 0 &&
    amounts.expenses === 0 &&
    amounts.net_invested === 0
  );
}

/** Subtitle for Gross Income Breakdown: Net Income and Net Savings with their share of Gross Income. */
function breakdownSubtitle(summary: WithCurrency<CashFlowSummaryReport> | undefined): string | undefined {
  if (!summary) return undefined;
  const netInc = withSymbol(formatCompactAmount(summary.net_income), summary.symbol);
  const netIncPct =
    summary.net_income_percent !== null ? ` (${formatPercent(summary.net_income_percent)} of gross)` : '';
  const netSav = withSymbol(formatCompactAmount(summary.net_savings), summary.symbol);
  const netSavPct =
    summary.net_savings_percent !== null ? ` (${formatPercent(summary.net_savings_percent)} of gross)` : '';
  return `Net Income ${netInc}${netIncPct} · Net Savings ${netSav}${netSavPct}`;
}

/** Donut slices for the five gross income parts in fixed order, omitting parts at or below zero. */
function breakdownSlicesOf(summary: CashFlowSummaryReport): DonutSlice[] {
  const byKey = new Map(summary.breakdown.map((item) => [item.key, item]));
  return CASH_FLOW_PARTS.flatMap((part) => {
    const entry = byKey.get(part.key);
    const amount = entry?.amount ?? summary[part.key];
    if (amount <= 0) return [];
    return [
      {
        key: part.key,
        name: part.name,
        color: part.color,
        amount,
        share: entry?.percent ?? 0,
      },
    ];
  });
}

/** Ranked bar items for the five gross income parts in fixed order, omitting parts at or below zero. */
function breakdownRankedBarsOf(summary: CashFlowSummaryReport): RankedBarItem[] {
  return breakdownSlicesOf(summary).map((slice) => ({
    key: slice.key,
    name: slice.name,
    color: slice.color,
    amount: slice.amount,
    share: slice.share,
  }));
}

/** Parts below zero that cannot be drawn in a donut or ranked bars chart. */
function negativePartsOf(
  amounts: CashFlowAmounts,
  parts: readonly { key: CashFlowPartKey; name: string }[],
): { name: string; amount: number }[] {
  return parts.filter((part) => amounts[part.key] < 0).map((part) => ({ name: part.name, amount: amounts[part.key] }));
}

/** Waterfall steps for either yearly totals or monthly whole-month averages. */
function waterfallStepsOf(summary: WithCurrency<CashFlowSummaryReport>, mode: WaterfallMode): WaterfallStep[] {
  const src = mode === 'monthly' ? summary.monthly_average : summary;
  const { symbol } = summary;
  return [
    {
      key: 'gross_income',
      label: 'Gross Income',
      amount: src.gross_income,
      kind: 'total',
      color: chartSeriesColors.grossIncome,
      note: 'Incomes + Dividends',
    },
    {
      key: 'taxes',
      label: 'Taxes',
      amount: -src.taxes,
      kind: 'change',
      color: chartSeriesColors.taxes,
    },
    {
      key: 'fees',
      label: 'Fees',
      amount: -src.fees,
      kind: 'change',
      color: chartSeriesColors.fees,
      tooltipRows: [
        { color: chartSeriesColors.fees, label: 'Fees', value: withSymbol(formatAmount(-src.fees), symbol) },
        { label: 'Commissions', value: withSymbol(formatAmount(-src.commissions), symbol) },
        { label: 'Hidden Fees', value: withSymbol(formatAmount(-src.hidden_fees), symbol) },
      ],
    },
    {
      key: 'net_income',
      label: 'Net Income',
      amount: src.net_income,
      kind: 'total',
      color: chartSeriesColors.netIncome,
    },
    {
      key: 'expenses',
      label: 'Expenses',
      amount: -src.expenses,
      kind: 'change',
      color: chartSeriesColors.expenses,
    },
    {
      key: 'net_savings',
      label: 'Net Savings',
      amount: src.net_savings,
      kind: 'total',
      color: chartSeriesColors.netSavings,
    },
  ];
}

const GROSS_SPLIT_PARTS: readonly {
  key: 'expenses' | 'taxes_and_fees' | 'net_savings';
  name: string;
  color: string;
}[] = [
  { key: 'expenses', name: 'Expenses', color: chartSeriesColors.expenses },
  { key: 'taxes_and_fees', name: 'Taxes & Fees', color: chartSeriesColors.taxes },
  { key: 'net_savings', name: 'Net Savings', color: chartSeriesColors.netSavings },
];

/** Series definition for the Monthly Cash Flow Timeline chart. */
function timelineSeries(mode: TimelineMode): StackedBarSeries[] {
  const parts = mode === 'gross' ? GROSS_SPLIT_PARTS : SAVINGS_PARTS;
  return parts.map(({ key, name, color }) => ({ key, name, color }));
}

/** Builds stacked bar points for Monthly Cash Flow Timeline, including negative values drawn below zero. */
function timelinePointsOf(timeline: WithCurrency<CashFlowTimelineReport>, mode: TimelineMode): StackedBarPoint[] {
  const { symbol } = timeline;

  return timeline.points.map((point) => {
    const label = SHORT_MONTHS[point.month - 1];
    const taxesAndFees = point.taxes + point.fees;
    const values: Record<string, number> =
      mode === 'gross'
        ? {
            expenses: point.future ? 0 : point.expenses,
            taxes_and_fees: point.future ? 0 : taxesAndFees,
            net_savings: point.future ? 0 : point.net_savings,
          }
        : Object.fromEntries(SAVINGS_PARTS.map((part) => [part.key, point.future ? 0 : point[part.key]]));

    const tooltipRows: ChartTooltipRow[] =
      mode === 'gross'
        ? [
            { label: 'Gross Income', value: withSymbol(formatAmount(point.gross_income), symbol) },
            {
              color: chartSeriesColors.expenses,
              label: 'Expenses',
              value: withSymbol(formatAmount(point.expenses), symbol),
            },
            {
              color: chartSeriesColors.taxes,
              label: 'Taxes & Fees',
              value: withSymbol(formatAmount(taxesAndFees), symbol),
            },
            {
              color: chartSeriesColors.netSavings,
              label: 'Net Savings',
              value: withSymbol(formatAmount(point.net_savings), symbol),
            },
            {
              label: 'Savings Rate',
              value: point.savings_rate !== null ? formatPercent(point.savings_rate) : '—',
            },
          ]
        : [
            { label: 'Net Savings', value: withSymbol(formatAmount(point.net_savings), symbol) },
            {
              color: chartSeriesColors.invested,
              label: 'Invested',
              value: withSymbol(formatAmount(point.net_invested), symbol),
            },
            {
              color: chartSeriesColors.liquidCash,
              label: 'Liquid Cash',
              value: withSymbol(formatAmount(point.liquid_cash), symbol),
            },
            {
              label: 'Savings Rate',
              value: point.savings_rate !== null ? formatPercent(point.savings_rate) : '—',
            },
          ];

    return {
      key: String(point.month),
      label,
      values,
      total: mode === 'gross' ? Math.max(0, point.gross_income) : Math.max(0, point.net_savings),
      partial: point.partial,
      future: point.future,
      tooltipRows,
    };
  });
}

/** Builds stacked bar points for Cash Flow History, including negative values drawn below zero. */
function historyPointsOf(points: CashFlowHistoryPoint[], symbol: string): StackedBarPoint[] {
  return points.map((point) => {
    const values: Record<string, number> = {};
    for (const part of CASH_FLOW_PARTS) {
      values[part.key] = point[part.key];
    }

    let topLabel: string | undefined;
    let topLabelTone: StackedBarPoint['topLabelTone'];
    if (point.partial && point.gross_income_annualized !== null) {
      topLabel = `Est. ${withSymbol(formatCompactAmount(point.gross_income_annualized), symbol)}`;
      topLabelTone = 'muted';
    } else if (point.savings_rate !== null) {
      topLabel = `${formatPercent(point.savings_rate)} saved`;
      topLabelTone = point.savings_rate > 0 ? 'success' : point.savings_rate < 0 ? 'danger' : 'muted';
    }

    const tooltipRows: ChartTooltipRow[] = [
      { label: 'Gross Income', value: withSymbol(formatAmount(point.gross_income), symbol) },
      { color: chartSeriesColors.expenses, label: 'Expenses', value: withSymbol(formatAmount(point.expenses), symbol) },
      { color: chartSeriesColors.taxes, label: 'Taxes', value: withSymbol(formatAmount(point.taxes), symbol) },
      { color: chartSeriesColors.fees, label: 'Fees', value: withSymbol(formatAmount(point.fees), symbol) },
      {
        color: chartSeriesColors.invested,
        label: 'Invested',
        value: withSymbol(formatAmount(point.net_invested), symbol),
      },
      {
        color: chartSeriesColors.liquidCash,
        label: 'Liquid Cash',
        value: withSymbol(formatAmount(point.liquid_cash), symbol),
      },
      { label: 'Net Savings', value: withSymbol(formatAmount(point.net_savings), symbol) },
      { label: 'Savings Rate', value: point.savings_rate !== null ? formatPercent(point.savings_rate) : '—' },
    ];
    if (point.partial && point.gross_income_annualized !== null) {
      tooltipRows.push({
        label: 'Projected full year',
        value: withSymbol(formatAmount(point.gross_income_annualized), symbol),
      });
    }

    return {
      key: String(point.year),
      label: String(point.year),
      values,
      total: Math.max(0, point.gross_income),
      partial: point.partial,
      projectedTotal: point.partial ? point.gross_income_annualized : null,
      topLabel,
      topLabelTone,
      tooltipRows,
    };
  });
}

/** Converts backend `CashFlowTrends` rows to `CategorySparklineItem[]` with per-item favorable directions. */
function trendItemsOf(trends: CashFlowTrends, selectedYear: number): CategorySparklineItem[] {
  return trends.rows.map((row) => {
    const meta = TREND_META[row.key];
    const { first, latest } = sparklineEndpoints(row.points, selectedYear);
    return {
      key: row.key,
      name: meta.name,
      color: meta.color,
      favorable: meta.favorable,
      points: row.points,
      growthPercent: row.growth_percent,
      firstYear: first.year,
      firstAmount: first.amount,
      latestYear: latest.year,
      latestAmount: latest.amount,
    };
  });
}

/** Reports → Cash Flow ([user-interface.md 6.5](../../docs/design/user-interface.md#65-reports-cash-flow)). */
export function CashFlowReportPage({ scope, onOpenCurrencies }: CashFlowReportPageProps) {
  const { year, currency, currencySymbol } = scope;
  const scopeKey = `${year}-${currency}`;

  const [tab, setTab] = useState<ReportTab>('overview');
  const [breakdownView, setBreakdownView] = useState<BreakdownView>('donut');
  const [waterfallMode, setWaterfallMode] = useState<WaterfallMode>('yearly');
  const [timelineMode, setTimelineMode] = useState<TimelineMode>('gross');
  const [periodMeta, setPeriodMeta] = useState<PeriodMeta | null>(null);
  const summaryReqRef = useRef(0);

  const yearPeriod = async () => {
    const { period } = await reportYears(year);
    return { from: period.from, to: period.to, currency };
  };

  const keepCurrency = <T,>(result: Result<T>): Result<WithCurrency<T>> =>
    result.ok ? { ok: true, data: { ...result.data, symbol: currencySymbol, currency } } : result;

  const report = useReport([year, currency], {
    summary: {
      load: async () => {
        const reqId = ++summaryReqRef.current;
        const result = await window.api.cashFlowReports.summary(await yearPeriod());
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
      isEmpty: (summary: WithCurrency<CashFlowSummaryReport>) => isZeroFlows(summary),
    },
    timeline: {
      load: async () => keepCurrency(await window.api.cashFlowReports.monthlyTimeline(await yearPeriod())),
      isEmpty: (timeline: WithCurrency<CashFlowTimelineReport>) => timeline.points.every((p) => isZeroFlows(p)),
    },
    history: {
      load: async () => {
        const { latestPeriod, range } = await reportYears(year);
        const result = await window.api.cashFlowReports.history({
          ...range,
          currency,
          current_period: { from: latestPeriod.from, to: latestPeriod.to },
        });
        return result.ok ? { ok: true, data: { points: result.data, symbol: currencySymbol, currency } } : result;
      },
      isEmpty: (history: WithCurrency<{ points: CashFlowHistoryPoint[] }>) =>
        history.points.every((p) => isZeroFlows(p)),
    },
    trends: {
      load: async () => {
        const { latestPeriod, range } = await reportYears(year);
        const result = await window.api.cashFlowReports.trends({
          ...range,
          currency,
          current_period: { from: latestPeriod.from, to: latestPeriod.to },
        });
        return keepCurrency(result);
      },
      isEmpty: (trends: WithCurrency<CashFlowTrends>) =>
        trends.rows.every((row) => row.points.every((p) => p.amount === 0)),
    },
  });

  const exporter = useReportExport();
  const empty = `No data available for ${year}`;

  const summaryShown = shownOf(report.data.summary);
  const periodInfo = summaryShown ?? (periodMeta?.scope === scopeKey ? periodMeta : null);

  const monthlyColumns = useMemo(() => cashFlowMonthlyColumns(currency), [currency]);
  const monthlyCsvColumns = useMemo(() => cashFlowMonthlyCsvColumns(currency), [currency]);

  const overviewEmpty = report.data.summary.status === 'empty';
  const breakdownEmpty = report.data.timeline.status === 'empty';
  const historyEmpty = report.data.history.status === 'empty' && report.data.trends.status === 'empty';

  const netIncomeShare =
    summaryShown === undefined ? null : summaryShown.net_income < 0 ? null : summaryShown.net_income_percent;

  const investedOfSavings =
    summaryShown === undefined
      ? null
      : summaryShown.net_savings <= 0 || summaryShown.net_invested < 0
        ? null
        : summaryShown.liquid_cash >= 0 && summaryShown.liquid_cash_percent !== null
          ? Math.max(0, 100 - summaryShown.liquid_cash_percent)
          : 100;

  return (
    <ReportPage title="Cash Flow Report" stale={report.stale} firstLoad={report.firstLoad} onRefresh={report.refresh}>
      <div className="flex flex-col gap-4">
        {periodInfo && (
          <ReportPeriodBar
            period={`${formatDate(periodInfo.period.from)} – ${formatDate(periodInfo.period.to)}`}
            monthlyNote={monthlyDivisorNote(periodInfo.whole_months)}
            unconverted={
              periodInfo.unconverted.count > 0
                ? {
                    count: periodInfo.unconverted.count,
                    currencies: periodInfo.unconverted.currencies,
                    noun: 'record',
                    onOpenCurrencies,
                  }
                : undefined
            }
          />
        )}

        <Tabs
          label="Cash flow report sections"
          value={tab}
          onChange={setTab}
          tabs={REPORT_TABS}
          listClassName="min-w-fit"
        >
          <div className="flex flex-col gap-8 pt-6">
            {tab === 'overview' &&
              (overviewEmpty ? (
                <div className="flex min-h-60 items-center justify-center">
                  <EmptyState text={empty} className="flex-1" />
                </div>
              ) : (
                <>
                  {summaryShown && (
                    <KpiStrip>
                      <KpiMetricCard
                        title="Net Savings"
                        amount={summaryShown.net_savings}
                        currencySymbol={summaryShown.symbol}
                        badge={
                          summaryShown.savings_rate !== null
                            ? `${formatPercent(summaryShown.savings_rate)} of Net Income`
                            : undefined
                        }
                        yoyPercent={summaryShown.net_savings_yoy.yoy_percent}
                        previousYear={year - 1}
                        isPartial={summaryShown.is_partial}
                      />
                      <KpiMetricCard
                        title="Net Invested"
                        amount={summaryShown.net_invested}
                        currencySymbol={summaryShown.symbol}
                        badge={
                          summaryShown.invested_rate !== null
                            ? `${formatPercent(summaryShown.invested_rate)} of Net Income`
                            : undefined
                        }
                        yoyPercent={summaryShown.net_invested_yoy.yoy_percent}
                        previousYear={year - 1}
                        isPartial={summaryShown.is_partial}
                      />
                      <KpiSplitCard
                        title="Cash Flow Structure"
                        span={2}
                        currencySymbol={summaryShown.symbol}
                        bars={[
                          {
                            ariaLabel: 'Net Income vs Taxes & Fees',
                            leftLabel: 'Net Income',
                            leftAmount: summaryShown.net_income,
                            leftPercent: netIncomeShare,
                            leftColor: chartSeriesColors.netIncome,
                            rightLabel: 'Taxes & Fees',
                            rightAmount: summaryShown.taxes + summaryShown.fees,
                            rightColor: chartSeriesColors.taxes,
                          },
                          {
                            ariaLabel: 'Invested vs Liquid Cash',
                            leftLabel: 'Invested',
                            leftAmount: summaryShown.net_invested,
                            leftPercent: investedOfSavings,
                            leftColor: chartSeriesColors.invested,
                            rightLabel: 'Liquid Cash',
                            rightAmount: summaryShown.liquid_cash,
                            rightColor: chartSeriesColors.liquidCash,
                          },
                        ]}
                      />
                    </KpiStrip>
                  )}

                  <ReportSection
                    title="Gross Income Breakdown"
                    subtitle={breakdownSubtitle(summaryShown)}
                    controls={
                      <ToggleGroup
                        type="single"
                        value={breakdownView}
                        onChange={setBreakdownView}
                        options={BREAKDOWN_VIEW_OPTIONS}
                      />
                    }
                    data={report.data.summary}
                    empty={empty}
                    minHeight={220}
                    exportAs="png"
                    exporting={exporter.exporting('breakdown')}
                    onExport={(node) => exporter.png('breakdown', node, `cash-flow-breakdown-${year}-${currency}.png`)}
                  >
                    {(summary) => {
                      const slices = breakdownSlicesOf(summary);
                      const negatives = negativePartsOf(summary, CASH_FLOW_PARTS);
                      return (
                        <div className="flex flex-col gap-3">
                          {breakdownView === 'donut' ? (
                            <DonutChart slices={slices} total={summary.gross_income} currencySymbol={summary.symbol} />
                          ) : (
                            <RankedBarsChart items={breakdownRankedBarsOf(summary)} currencySymbol={summary.symbol} />
                          )}
                          {negatives.length > 0 && (
                            <p className="font-caption text-text-muted">
                              {negatives
                                .map(
                                  (part) =>
                                    `${part.name} ${withSymbol(formatAmount(part.amount), summary.symbol)} is not shown`,
                                )
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                      );
                    }}
                  </ReportSection>

                  <ReportSection
                    title="Cash Flow Waterfall"
                    controls={
                      <ToggleGroup
                        type="single"
                        value={waterfallMode}
                        onChange={setWaterfallMode}
                        options={WATERFALL_MODE_OPTIONS}
                      />
                    }
                    data={report.data.summary}
                    empty={empty}
                    minHeight={280}
                    exportAs="png"
                    exporting={exporter.exporting('waterfall')}
                    onExport={(node) =>
                      exporter.png('waterfall', node, `cash-flow-waterfall-${waterfallMode}-${year}-${currency}.png`)
                    }
                  >
                    {(summary) => (
                      <WaterfallChart
                        steps={waterfallStepsOf(summary, waterfallMode)}
                        currencySymbol={summary.symbol}
                      />
                    )}
                  </ReportSection>
                </>
              ))}

            {tab === 'breakdown' &&
              (breakdownEmpty ? (
                <div className="flex min-h-60 items-center justify-center">
                  <EmptyState text={empty} className="flex-1" />
                </div>
              ) : (
                <>
                  <ReportSection
                    title="Monthly Cash Flow Timeline"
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
                    minHeight={280}
                    exportAs="png"
                    exporting={exporter.exporting('timeline')}
                    onExport={(node) =>
                      exporter.png(
                        'timeline',
                        node,
                        `cash-flow-monthly-timeline-${timelineMode}-${year}-${currency}.png`,
                      )
                    }
                  >
                    {(timeline) => {
                      const avg =
                        timelineMode === 'gross' ? timeline.gross_income_average : timeline.net_savings_average;
                      return (
                        <StackedBarChart
                          series={timelineSeries(timelineMode)}
                          points={timelinePointsOf(timeline, timelineMode)}
                          currencySymbol={timeline.symbol}
                          referenceLine={
                            avg > 0
                              ? { value: avg, label: `Avg: ${withSymbol(formatCompactAmount(avg), timeline.symbol)}` }
                              : undefined
                          }
                        />
                      );
                    }}
                  </ReportSection>

                  <ReportSection
                    title="Monthly Cash Flow Breakdown"
                    subtitle="Fees include commissions and hidden transfer fees."
                    data={report.data.timeline}
                    empty={empty}
                    minHeight={240}
                    exportAs="csv"
                    exporting={exporter.exporting('monthly-csv')}
                    onExport={() => {
                      if (report.data.timeline.status !== 'ready') return;
                      const { rows, total } = buildCashFlowMonthlyRows(
                        report.data.timeline.data.points,
                        report.data.timeline.data.totals,
                        year,
                      );
                      exporter.csv(
                        'monthly-csv',
                        `cash-flow-monthly-${year}.csv`,
                        reportCsv(monthlyCsvColumns, rows, total),
                      );
                    }}
                  >
                    {(timeline) => {
                      const { rows, total } = buildCashFlowMonthlyRows(timeline.points, timeline.totals, year);
                      return (
                        <ReportTable
                          columns={monthlyColumns}
                          rows={rows}
                          total={total}
                          rowKey={(row) => row.key}
                          currencySymbol={timeline.symbol}
                        />
                      );
                    }}
                  </ReportSection>
                </>
              ))}

            {tab === 'history' &&
              (historyEmpty ? (
                <div className="flex min-h-60 items-center justify-center">
                  <EmptyState text={empty} className="flex-1" />
                </div>
              ) : (
                <>
                  <ReportSection
                    title="Cash Flow History"
                    data={report.data.history}
                    empty={empty}
                    minHeight={300}
                    exportAs="png"
                    exporting={exporter.exporting('history')}
                    onExport={(node) => {
                      if (report.data.history.status !== 'ready') return;
                      const pts = report.data.history.data.points;
                      const firstYear = pts[0]?.year ?? year;
                      const lastYear = pts[pts.length - 1]?.year ?? year;
                      exporter.png('history', node, `cash-flow-history-${firstYear}-${lastYear}-${currency}.png`);
                    }}
                  >
                    {(history) => (
                      <StackedBarChart
                        series={CASH_FLOW_PARTS.map(({ key, name, color }) => ({ key, name, color }))}
                        points={historyPointsOf(history.points, history.symbol)}
                        currencySymbol={history.symbol}
                        highlightedKey={String(year)}
                      />
                    )}
                  </ReportSection>

                  <ReportSection
                    title="Trends"
                    data={report.data.trends}
                    empty={empty}
                    minHeight={220}
                    exportAs="png"
                    exporting={exporter.exporting('trends')}
                    onExport={(node) => {
                      if (report.data.trends.status !== 'ready') return;
                      const pts = report.data.trends.data.rows[0]?.points ?? [];
                      const firstYear = pts[0]?.year ?? year;
                      const lastYear = pts[pts.length - 1]?.year ?? year;
                      exporter.png('trends', node, `cash-flow-trends-${firstYear}-${lastYear}-${currency}.png`);
                    }}
                  >
                    {(trends) => (
                      <CategorySparklineGrid
                        items={trendItemsOf(trends, year)}
                        selectedYear={year}
                        currencySymbol={trends.symbol}
                      />
                    )}
                  </ReportSection>
                </>
              ))}
          </div>
        </Tabs>
      </div>
      {exporter.alert}
    </ReportPage>
  );
}
