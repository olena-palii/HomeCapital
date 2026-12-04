import { useEffect, useMemo, useRef, useState } from 'react';
import { History, LayoutDashboard, Lightbulb } from 'lucide-react';
import { TextButton, ToggleGroup } from '../components/base';
import type { Tab } from '../components/base';
import {
  BankCommissionsSpotlightCard,
  CategorySparklineGrid,
  DonutChart,
  KpiBurdenCard,
  KpiSplitCard,
  KpiStrip,
  KpiTaxesDueCard,
  RankedBarsChart,
  ReportSection,
  ReportTable,
  StackedBarChart,
  TopRecordsCard,
  reportCsv,
  PaidExpectedDrilldown,
  ShareDrilldown,
} from '../components/reports';
import type {
  BankCommissionInstitutionItem,
  CategorySparklineItem,
  ChartTooltipRow,
  RankedBarItem,
  ReportData,
  ReportSort,
  StackedBarPoint,
  StackedBarSeries,
  TopRecordItem,
} from '../components/reports';
import { countOf, formatAmount, formatCompactAmount, formatPercent, withSymbol } from '../format/formatters';
import { chartFallbackPalette, chartSeriesColors, feeTypeColors } from '../styles/chart-colors';
import { SHORT_MONTHS, findScrollContainer, periodBarOf, shownOf, trendItems } from './reports/report-helpers';
import type {
  BankCommissionsReport,
  TaxCountryRow,
  TaxFeeHistoryPoint,
  TaxFeeSummaryReport,
  TaxFeeTimelineReport,
  TaxFeeTrendKey,
  TaxFeeTrends,
  TopCommissionRow,
  TopHiddenFeeRow,
  TopTaxRow,
} from '@services';
import type { CommissionInitialFilter } from './CommissionsPage';
import type { TaxInitialFilter } from './TaxesPage';
import type { TransferInitialFilter } from './TransfersPage';
import type { ReportLink, ReportView } from './reports/links';
import {
  buildFeeBreakdownRows,
  buildTaxBreakdownRows,
  buildTaxesDueBreakdownRows,
  dueCategoryColor,
  feeBreakdownColumns,
  feeTypeColor,
  feeTypeName,
  taxBreakdownColumns,
  taxTypeColor,
  taxTypeName,
  taxesDueBreakdownColumns,
} from './reports/tax-fee-columns';
import type { TaxBreakdownRow, TaxFeeGroup } from './reports/tax-fee-columns';
import type { ReportScope } from './reports/useReport';
import { ReportFrame } from './reports/ReportFrame';
import { useReportExport } from './reports/useReportExport';
import { useRowDrilldown } from './reports/useRowDrilldown';
import { mapResult, useYearReport } from './reports/useYearReport';
import type { WithCurrency } from './reports/useYearReport';

type ReportTab = 'overview' | 'insights' | 'history';
type CompositionView = 'donut' | 'bars';
type TimelineMode = 'burden' | 'taxType' | 'method';
type HistoryMode = 'burden' | 'taxType';

export type TaxesFeesReportPageProps = {
  scope: ReportScope;
  /** Opens a page of Data with filters; `view` is where the user was, to come back to. */
  onOpenData?: (link: ReportLink, view: ReportView) => void;
  onOpenCurrencies?: () => void;
};

const TAX_TYPES = ['tax', 'social', 'military', 'medical', 'unknown'] as const;

const REPORT_TABS: readonly Tab<ReportTab>[] = [
  { value: 'overview', label: 'Overview', icon: LayoutDashboard },
  { value: 'insights', label: 'Insights', icon: Lightbulb },
  { value: 'history', label: 'History', icon: History },
];

const GROUP_OPTIONS = [
  { value: 'taxes' as const, label: 'Taxes' },
  { value: 'due' as const, label: 'Taxes Due' },
  { value: 'fees' as const, label: 'Fees' },
];

const COMPOSITION_VIEW_OPTIONS = [
  { value: 'donut' as const, label: 'Donut' },
  { value: 'bars' as const, label: 'Ranked Bars' },
];

const TIMELINE_MODE_OPTIONS = [
  { value: 'burden' as const, label: 'Taxes / Fees' },
  { value: 'taxType' as const, label: 'By Tax Type' },
  { value: 'method' as const, label: 'Direct / Withheld' },
];

const HISTORY_MODE_OPTIONS = [
  { value: 'burden' as const, label: 'Taxes / Fees' },
  { value: 'taxType' as const, label: 'By Tax Type' },
];

/** Composition slices for the selected group (positive items only; Taxes Due keeps categories with due > 0). */
function compositionSlicesOf(
  summary: TaxFeeSummaryReport,
  group: TaxFeeGroup,
): { slices: RankedBarItem[]; total: number } {
  if (group === 'taxes') {
    const positive = summary.taxes_by_type.filter((row) => row.total > 0);
    const total = positive.reduce((sum, row) => sum + row.total, 0);
    const slices: RankedBarItem[] = positive.map((row) => ({
      key: `taxes:${row.type}`,
      name: taxTypeName(row.type),
      color: taxTypeColor(row.type),
      amount: row.total,
      share: row.total_percent ?? 0,
      count: row.count,
    }));
    return { slices, total };
  }
  if (group === 'due') {
    const withDue = summary.taxes_due.by_category.filter((row) => row.due > 0);
    const total = withDue.reduce((sum, row) => sum + row.due, 0);
    const slices: RankedBarItem[] = withDue.map((row) => ({
      key: `due:${row.category_id}`,
      name: row.category,
      color: dueCategoryColor(row),
      amount: row.due,
      share: row.due_percent ?? 0,
    }));
    return { slices, total };
  }
  const positive = summary.fees_by_type.filter((row) => row.total > 0);
  const total = positive.reduce((sum, row) => sum + row.total, 0);
  const slices: RankedBarItem[] = positive.map((row) => ({
    key: `fees:${row.type}`,
    name: feeTypeName(row.type),
    color: feeTypeColor(row.type),
    amount: row.total,
    share: row.total_percent ?? 0,
    count: row.count,
  }));
  return { slices, total };
}

/** Composition section state: empty when the active group has no positive items to chart. */
function compositionDataOf(
  summary: ReportData<WithCurrency<TaxFeeSummaryReport>>,
  group: TaxFeeGroup,
): ReportData<WithCurrency<TaxFeeSummaryReport>> {
  if (summary.status === 'ready' && compositionSlicesOf(summary.data, group).slices.length === 0) {
    return { status: 'empty' };
  }
  if (
    summary.status === 'loading' &&
    summary.previous &&
    compositionSlicesOf(summary.previous, group).slices.length === 0
  ) {
    return { status: 'loading' };
  }
  return summary;
}

/** Breakdown section state: empty when the active group has no rows. */
function breakdownDataOf(
  summary: ReportData<WithCurrency<TaxFeeSummaryReport>>,
  group: TaxFeeGroup,
): ReportData<WithCurrency<TaxFeeSummaryReport>> {
  const hasRows = (s: TaxFeeSummaryReport) =>
    group === 'taxes'
      ? s.taxes_by_type.length > 0
      : group === 'due'
        ? s.taxes_due.by_category.length > 0
        : s.fees_by_type.length > 0;
  if (summary.status === 'ready' && !hasRows(summary.data)) return { status: 'empty' };
  if (summary.status === 'loading' && summary.previous && !hasRows(summary.previous)) return { status: 'loading' };
  return summary;
}

/** Series definition for the Monthly Taxes & Fees Timeline chart. */
function timelineSeries(mode: TimelineMode, points: TaxFeeTimelineReport['points']): StackedBarSeries[] {
  if (mode === 'burden') {
    return [
      { key: 'taxes', name: 'Taxes', color: chartSeriesColors.taxes },
      { key: 'fees', name: 'Fees', color: chartSeriesColors.fees },
    ];
  }
  if (mode === 'taxType') {
    const active = TAX_TYPES.filter((type) => points.some((p) => (p.by_tax_type[type] ?? 0) !== 0));
    const types = active.length > 0 ? active : (['tax'] as const);
    return types.map((type) => ({ key: type, name: taxTypeName(type), color: taxTypeColor(type) }));
  }
  return [
    { key: 'direct', name: 'Direct', color: chartSeriesColors.direct },
    { key: 'withheld', name: 'Withheld', color: chartSeriesColors.withheld },
  ];
}

/** Chart points for Monthly Taxes & Fees Timeline. */
function timelinePoints(timeline: WithCurrency<TaxFeeTimelineReport>, mode: TimelineMode): StackedBarPoint[] {
  const series = timelineSeries(mode, timeline.points);
  return timeline.points.map((point) => {
    const fees = point.commissions + point.hidden_fees;
    const values: Record<string, number> =
      mode === 'burden'
        ? { taxes: point.taxes, fees }
        : mode === 'taxType'
          ? { ...point.by_tax_type }
          : { direct: point.direct, withheld: point.withheld };
    const total = mode === 'burden' ? point.taxes + fees : point.taxes;
    const tooltipRows: ChartTooltipRow[] = [
      { label: 'Total', value: withSymbol(formatAmount(total), timeline.symbol) },
      ...series.map((s) => ({
        color: s.color,
        label: s.name,
        value: withSymbol(formatAmount(values[s.key] ?? 0), timeline.symbol),
      })),
    ];
    return {
      key: String(point.month),
      label: SHORT_MONTHS[point.month - 1],
      values,
      total,
      partial: point.partial,
      future: point.future,
      tooltipRows,
    };
  });
}

/** Series definition for the Taxes & Fees History stacked bar chart. */
function historySeries(mode: HistoryMode, points: TaxFeeHistoryPoint[]): StackedBarSeries[] {
  if (mode === 'burden') {
    return [
      { key: 'taxes', name: 'Taxes', color: chartSeriesColors.taxes },
      { key: 'fees', name: 'Fees', color: chartSeriesColors.fees },
    ];
  }
  const active = TAX_TYPES.filter((type) => points.some((p) => (p.by_tax_type[type] ?? 0) !== 0));
  const types = active.length > 0 ? active : (['tax'] as const);
  return types.map((type) => ({ key: type, name: taxTypeName(type), color: taxTypeColor(type) }));
}

/** Chart points for Taxes & Fees History, with effective tax rate above whole years and run-rate above partial years. */
function historyPoints(points: TaxFeeHistoryPoint[], symbol: string, mode: HistoryMode): StackedBarPoint[] {
  const series = historySeries(mode, points);
  return points.map((point) => {
    const fees = point.commissions + point.hidden_fees;
    const values: Record<string, number> = mode === 'burden' ? { taxes: point.taxes, fees } : { ...point.by_tax_type };
    const total = mode === 'burden' ? point.burden : point.taxes;

    let topLabel: string | undefined;
    if (mode === 'burden' && point.partial && point.annualized !== null) {
      topLabel = `Est. ${withSymbol(formatCompactAmount(point.annualized), symbol)}`;
    } else if (!point.partial && point.effective_tax_rate !== null) {
      topLabel = `${formatPercent(point.effective_tax_rate)} eff.`;
    }

    const tooltipRows: ChartTooltipRow[] = [
      { label: 'Total', value: withSymbol(formatAmount(total), symbol) },
      ...series.map((s) => ({
        color: s.color,
        label: s.name,
        value: withSymbol(formatAmount(values[s.key] ?? 0), symbol),
      })),
    ];
    if (point.effective_tax_rate !== null) {
      tooltipRows.push({ label: 'Effective tax rate', value: formatPercent(point.effective_tax_rate) });
    }
    if (mode === 'burden' && point.partial && point.annualized !== null) {
      tooltipRows.push({ label: 'Projected full year', value: withSymbol(formatAmount(point.annualized), symbol) });
    }

    return {
      key: String(point.year),
      label: String(point.year),
      values,
      total,
      partial: point.partial,
      projectedTotal: point.partial && mode === 'burden' ? point.annualized : null,
      topLabel,
      topLabelTone: 'muted',
      tooltipRows,
    };
  });
}

const TAX_TREND_LABELS: Record<NonNullable<TaxBreakdownRow['type']>, string> = {
  tax: 'Income Taxes',
  social: 'Social Taxes',
  medical: 'Medical Taxes',
  military: 'Military Taxes',
  unknown: 'Unknown Taxes',
};

/** Display name and color for a trend row key. */
function trendMeta(key: TaxFeeTrendKey): { name: string; color: string } {
  if (key === 'taxes') return { name: 'Total Taxes', color: chartSeriesColors.taxes };
  if (key === 'commissions') return { name: 'Commissions', color: feeTypeColors.banking };
  if (key === 'hidden_fees') return { name: 'Hidden Fee', color: feeTypeColors.hidden_fee };
  const type = key.slice('tax:'.length) as NonNullable<TaxBreakdownRow['type']>;
  return {
    name: TAX_TREND_LABELS[type] ?? key,
    color: taxTypeColor(type) ?? chartSeriesColors.other,
  };
}

/** Builds sparkline items from `trends`, labeling each card with the years `growth_percent` compares. */
function sparklineItemsOf(trends: TaxFeeTrends, selectedYear: number): CategorySparklineItem[] {
  return trendItems(trends.rows, trendMeta, selectedYear);
}

function toTopTaxItem(row: TopTaxRow): TopRecordItem {
  return {
    key: `tax:${row.id}`,
    id: row.id,
    date: row.date,
    description: row.description,
    category: taxTypeName(row.type),
    color: taxTypeColor(row.type),
    originalAmount: row.original_amount,
    originalCurrency: row.original_currency,
    amount: row.amount,
  };
}

function toTopCommissionItem(row: TopCommissionRow): TopRecordItem {
  return {
    key: `commission:${row.id}`,
    id: row.id,
    date: row.date,
    description: row.description,
    category: feeTypeName(row.type),
    color: feeTypeColor(row.type),
    originalAmount: row.original_amount,
    originalCurrency: row.original_currency,
    amount: row.amount,
  };
}

function toTopHiddenFeeItem(row: TopHiddenFeeRow): TopRecordItem {
  return {
    key: `hidden:${row.transfer_id}`,
    id: row.transfer_id,
    date: row.date,
    description: row.institution,
    category: 'Hidden Fee',
    color: feeTypeColors.hidden_fee,
    originalAmount: row.original_amount,
    originalCurrency: row.original_currency,
    amount: row.amount,
  };
}

/** Bank Commissions Spotlight content combining `bankCommissions` and `topHiddenFees`. */
type BankSpotlight = WithCurrency<BankCommissionsReport & { topHiddenFees: TopHiddenFeeRow[] }>;

function bankSpotlightOf(
  bankCommissions: ReportData<WithCurrency<BankCommissionsReport>>,
  topHiddenFees: ReportData<WithCurrency<{ items: TopHiddenFeeRow[] }>>,
): ReportData<BankSpotlight> {
  if (bankCommissions.status === 'error' || topHiddenFees.status === 'error') return { status: 'error' };
  if (bankCommissions.status === 'empty') return { status: 'empty' };
  if (bankCommissions.status === 'ready' && (topHiddenFees.status === 'ready' || topHiddenFees.status === 'empty')) {
    return {
      status: 'ready',
      data: {
        ...bankCommissions.data,
        topHiddenFees: topHiddenFees.status === 'ready' ? topHiddenFees.data.items : [],
      },
    };
  }
  const prevBank = shownOf(bankCommissions);
  if (!prevBank) return { status: 'loading' };
  const prevHidden = shownOf(topHiddenFees)?.items ?? [];
  return { status: 'loading', previous: { ...prevBank, topHiddenFees: prevHidden } };
}

/** Country display label: country name when the catalog has it, the code alone otherwise, or `No country` for `null`. */
function countryLabel(code: string | null, names: ReadonlyMap<string, string>): string {
  if (code === null) return 'No country';
  return names.get(code) ?? code;
}

/** Reports → Taxes & Fees ([user-interface.md 6.3](../../docs/design/user-interface.md#63-reports-taxes--fees)). */
export function TaxesFeesReportPage({ scope, onOpenData, onOpenCurrencies }: TaxesFeesReportPageProps) {
  const { year, currency } = scope;
  const scopeKey = `${year}-${currency}`;

  const [tab, setTab] = useState<ReportTab>('overview');
  const [compGroup, setCompGroup] = useState<TaxFeeGroup>('taxes');
  const [compView, setCompView] = useState<CompositionView>('donut');
  const [breakdownGroup, setBreakdownGroup] = useState<TaxFeeGroup>('taxes');
  const [breakdownSort, setBreakdownSort] = useState<ReportSort | null>(null);
  const [timelineMode, setTimelineMode] = useState<TimelineMode>('burden');
  const [historyMode, setHistoryMode] = useState<HistoryMode>('burden');
  const [countryNames, setCountryNames] = useState<ReadonlyMap<string, string>>(() => new Map());
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    window.api.countries
      .list({ size: Number.MAX_SAFE_INTEGER })
      .then((catalog) => {
        if (!active) return;
        setCountryNames(new Map(catalog.items.map((c) => [c.code, c.name])));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const { attach: breakdownRef, ...drilldown } = useRowDrilldown(scopeKey);
  const selectedRowKey = drilldown.key;

  const top = <T,>(items: T[]) => ({ items });

  const report = useYearReport(scope, {
    summary: {
      load: (request) => window.api.taxFeeReports.summary(request.yearOptions),
      isEmpty: (summary: TaxFeeSummaryReport) =>
        summary.taxes_by_type.length === 0 &&
        summary.fees_by_type.length === 0 &&
        summary.taxes_due.by_category.length === 0,
    },
    timeline: {
      load: (request) => window.api.taxFeeReports.monthlyTimeline(request.yearOptions),
      isEmpty: (timeline: TaxFeeTimelineReport) =>
        timeline.points.every((p) => p.taxes === 0 && p.commissions === 0 && p.hidden_fees === 0),
    },
    countries: {
      load: async (request) =>
        mapResult(await window.api.taxFeeReports.taxesByCountry(request.yearOptions), (rows) => ({ rows })),
      isEmpty: (c: { rows: TaxCountryRow[] }) => c.rows.length === 0,
    },
    bankCommissions: {
      load: (request) => window.api.taxFeeReports.bankCommissions(request.yearOptions),
      isEmpty: (bc: BankCommissionsReport) => bc.rows.length === 0 && bc.total === 0,
    },
    topTaxes: {
      load: async (request) =>
        mapResult(await window.api.taxFeeReports.topTaxes({ ...request.yearOptions, limit: 5 }), top),
      isEmpty: (list: { items: TopTaxRow[] }) => list.items.length === 0,
    },
    topCommissions: {
      load: async (request) =>
        mapResult(await window.api.taxFeeReports.topCommissions({ ...request.yearOptions, limit: 5 }), top),
      isEmpty: (list: { items: TopCommissionRow[] }) => list.items.length === 0,
    },
    topHiddenFees: {
      load: async (request) =>
        mapResult(await window.api.taxFeeReports.topHiddenFees({ ...request.yearOptions, limit: 5 }), top),
      isEmpty: (list: { items: TopHiddenFeeRow[] }) => list.items.length === 0,
    },
    history: {
      load: async (request) =>
        mapResult(await window.api.taxFeeReports.history(request.historyOptions), (points) => ({ points })),
      isEmpty: (history: { points: TaxFeeHistoryPoint[] }) =>
        history.points.every((p) => p.taxes === 0 && p.commissions === 0 && p.hidden_fees === 0),
    },
    trends: {
      load: (request) => window.api.taxFeeReports.trends(request.historyOptions),
      isEmpty: (trends: TaxFeeTrends) => trends.rows.every((row) => row.points.every((p) => p.amount === 0)),
    },
  });

  const scrollTopNow = () => {
    const container = rootRef.current ? findScrollContainer(rootRef.current) : null;
    return container?.scrollTop ?? 0;
  };

  const openTaxes = onOpenData
    ? (filter: TaxInitialFilter) => onOpenData({ page: 'data/taxes', filters: filter }, { scrollTop: scrollTopNow() })
    : undefined;

  const openCommissions = onOpenData
    ? (filter: CommissionInitialFilter) =>
        onOpenData({ page: 'data/commissions', filters: filter }, { scrollTop: scrollTopNow() })
    : undefined;

  const openTransfers = onOpenData
    ? (filter: TransferInitialFilter) =>
        onOpenData({ page: 'data/transfers', filters: filter }, { scrollTop: scrollTopNow() })
    : undefined;

  const openIncomeCategories = onOpenData
    ? () => onOpenData({ page: 'data/income-categories', filters: {} }, { scrollTop: scrollTopNow() })
    : undefined;

  const summaryShown = shownOf(report.data.summary);
  const bankCommissionsShown = shownOf(report.data.bankCommissions);
  const exporter = useReportExport();
  const empty = `No data available for ${year}`;

  const taxCols = useMemo(() => taxBreakdownColumns(currency), [currency]);
  const dueCols = useMemo(() => taxesDueBreakdownColumns(currency), [currency]);
  const feeCols = useMemo(() => feeBreakdownColumns(currency), [currency]);

  const selectRowFromChart = (key: string) => {
    setBreakdownGroup(compGroup);
    setBreakdownSort(null);
    drilldown.selectFromChart(key);
  };

  const handleBreakdownGroupChange = (next: TaxFeeGroup) => {
    setBreakdownGroup(next);
    setBreakdownSort(null);
    drilldown.close();
  };

  const directPercent =
    summaryShown === undefined
      ? null
      : summaryShown.direct_taxes < 0
        ? null
        : summaryShown.withheld_percent === null
          ? summaryShown.direct_taxes > 0
            ? 100
            : 0
          : Math.max(0, 100 - summaryShown.withheld_percent);

  const periodSummary = summaryShown ?? report.answered.summary;
  const periodInfo = periodSummary
    ? {
        period: periodSummary.period,
        whole_months: periodSummary.whole_months,
        tax_year: periodSummary.taxes_due.tax_year,
        unconverted: periodSummary.unconverted,
      }
    : null;

  const overviewEmpty = report.data.summary.status === 'empty';
  const insightsEmpty =
    report.data.summary.status === 'empty' &&
    report.data.timeline.status === 'empty' &&
    report.data.countries.status === 'empty' &&
    report.data.bankCommissions.status === 'empty' &&
    report.data.topTaxes.status === 'empty' &&
    report.data.topCommissions.status === 'empty';
  const historyEmpty = report.data.history.status === 'empty' && report.data.trends.status === 'empty';

  const compSubtitles: Record<TaxFeeGroup, string> = {
    taxes: 'Grouped by tax type',
    due: `Remaining unpaid taxes for ${periodInfo?.tax_year ?? year} tax year`,
    fees: 'Commissions & Hidden Fee grouped by type',
  };

  const commissionsByTypeData = breakdownDataOf(report.data.summary, 'fees');

  return (
    <ReportFrame
      title="Taxes & Fees Report"
      report={report}
      onRefresh={report.refresh}
      periodBar={periodBarOf(periodInfo, {
        noun: 'record',
        onOpenCurrencies,
        note: periodInfo ? { label: 'Tax Year', value: String(periodInfo.tax_year) } : undefined,
      })}
      tabsLabel="Taxes and fees report sections"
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
          {summaryShown && (
            <KpiStrip>
              <KpiBurdenCard
                title="Taxes & Fees"
                amount={summaryShown.burden}
                grossIncome={summaryShown.gross_income}
                currencySymbol={summaryShown.symbol}
                isPartial={summaryShown.is_partial}
                previousYear={year - 1}
                yoyPercent={summaryShown.yoy_percent}
              />
              <KpiTaxesDueCard
                taxYear={summaryShown.taxes_due.tax_year}
                due={summaryShown.taxes_due.due}
                paid={summaryShown.taxes_due.paid}
                expected={summaryShown.taxes_due.expected}
                currencySymbol={summaryShown.symbol}
              />
              <KpiSplitCard
                title="Burden Structure"
                span={2}
                currencySymbol={summaryShown.symbol}
                bars={[
                  {
                    ariaLabel: 'Taxes and Fees Share',
                    leftLabel: 'Taxes',
                    leftAmount: summaryShown.taxes,
                    leftPercent: summaryShown.taxes < 0 ? null : summaryShown.taxes_percent,
                    leftColor: chartSeriesColors.taxes,
                    rightLabel: 'Fees',
                    rightAmount: summaryShown.fees,
                    rightColor: chartSeriesColors.fees,
                  },
                  {
                    ariaLabel: 'Direct and Withheld Share',
                    leftLabel: 'Direct',
                    leftAmount: summaryShown.direct_taxes,
                    leftPercent: directPercent,
                    leftColor: chartSeriesColors.direct,
                    rightLabel: 'Withheld',
                    rightAmount: summaryShown.withheld_taxes,
                    rightColor: chartSeriesColors.withheld,
                  },
                ]}
              />
            </KpiStrip>
          )}

          <ReportSection
            title="Taxes & Fees Composition"
            subtitle={compSubtitles[compGroup]}
            controls={
              <div className="flex flex-wrap items-center gap-2">
                <ToggleGroup type="single" value={compGroup} onChange={setCompGroup} options={GROUP_OPTIONS} />
                <ToggleGroup type="single" value={compView} onChange={setCompView} options={COMPOSITION_VIEW_OPTIONS} />
              </div>
            }
            data={compositionDataOf(report.data.summary, compGroup)}
            empty={compGroup === 'due' ? 'No taxes due for this tax year' : empty}
            minHeight={180}
            {...exporter.pngOf('composition', `taxes-fees-composition-${compGroup}-${year}-${currency}.png`)}
          >
            {(summary) => {
              const { slices, total } = compositionSlicesOf(summary, compGroup);
              return compView === 'donut' ? (
                <DonutChart
                  slices={slices}
                  total={total}
                  currencySymbol={summary.symbol}
                  onSelectSlice={selectRowFromChart}
                />
              ) : (
                <RankedBarsChart items={slices} currencySymbol={summary.symbol} onSelect={selectRowFromChart} />
              );
            }}
          </ReportSection>

          <div ref={breakdownRef}>
            <ReportSection
              title="Taxes & Fees Breakdown"
              controls={
                <ToggleGroup
                  type="single"
                  value={breakdownGroup}
                  onChange={handleBreakdownGroupChange}
                  options={GROUP_OPTIONS}
                />
              }
              exporting={exporter.exporting('breakdown')}
              data={breakdownDataOf(report.data.summary, breakdownGroup)}
              empty={empty}
              minHeight={180}
              exportAs="csv"
              onExport={() => {
                if (report.data.summary.status !== 'ready') return;
                const summary = report.data.summary.data;
                const fileName = `taxes-fees-${breakdownGroup}-${year}.csv`;
                if (breakdownGroup === 'taxes') {
                  const { rows, total } = buildTaxBreakdownRows(summary);
                  exporter.csv('breakdown', fileName, reportCsv(taxCols, rows, total, breakdownSort));
                } else if (breakdownGroup === 'due') {
                  const { rows, total } = buildTaxesDueBreakdownRows(summary);
                  exporter.csv('breakdown', fileName, reportCsv(dueCols, rows, total, breakdownSort));
                } else {
                  const { rows, total } = buildFeeBreakdownRows(summary);
                  exporter.csv('breakdown', fileName, reportCsv(feeCols, rows, total, breakdownSort));
                }
              }}
            >
              {(summary) => {
                if (breakdownGroup === 'taxes') {
                  const { rows, total } = buildTaxBreakdownRows(summary);
                  return (
                    <ReportTable
                      columns={taxCols}
                      rows={rows}
                      total={total}
                      currencySymbol={summary.symbol}
                      rowKey={(row) => row.key}
                      selectedKey={selectedRowKey}
                      onRowClick={(row) => row.type && drilldown.toggle(row.key)}
                      sort={breakdownSort}
                      onSortChange={setBreakdownSort}
                      renderExpanded={(row) => (
                        <ShareDrilldown
                          title={`${row.label} by Country`}
                          color={row.color}
                          nameHeader="Country"
                          parts={row.countries.map((part) => ({
                            key: part.country ?? '__none__',
                            name: countryLabel(part.country, countryNames),
                            amount: part.amount,
                            percent: part.percent,
                          }))}
                          currencySymbol={summary.symbol}
                          actions={
                            openTaxes && row.type
                              ? [{ label: 'View in Data → Taxes', onClick: () => openTaxes({ type: [row.type!] }) }]
                              : []
                          }
                          onClose={() => drilldown.close()}
                        />
                      )}
                    />
                  );
                }
                if (breakdownGroup === 'due') {
                  const { rows, total } = buildTaxesDueBreakdownRows(summary);
                  return (
                    <ReportTable
                      columns={dueCols}
                      rows={rows}
                      total={total}
                      currencySymbol={summary.symbol}
                      rowKey={(row) => row.key}
                      selectedKey={selectedRowKey}
                      onRowClick={(row) => row.category_id !== null && drilldown.toggle(row.key)}
                      sort={breakdownSort}
                      onSortChange={setBreakdownSort}
                      renderExpanded={(row) => (
                        <PaidExpectedDrilldown
                          title={`${row.label} · ${summary.taxes_due.tax_year} Tax Year`}
                          color={row.color}
                          label={row.label}
                          paid={row.paid}
                          expected={row.expected}
                          currencySymbol={summary.symbol}
                          actions={[
                            ...(openIncomeCategories
                              ? [{ label: 'Edit Expected Rate', onClick: openIncomeCategories }]
                              : []),
                            ...(openTaxes
                              ? [{ label: 'View in Data → Taxes', onClick: () => openTaxes({ yearBy: 'tax_year' }) }]
                              : []),
                          ]}
                          onClose={() => drilldown.close()}
                        />
                      )}
                    />
                  );
                }
                const { rows, total } = buildFeeBreakdownRows(summary);
                return (
                  <ReportTable
                    columns={feeCols}
                    rows={rows}
                    total={total}
                    currencySymbol={summary.symbol}
                    rowKey={(row) => row.key}
                    selectedKey={selectedRowKey}
                    onRowClick={(row) => row.type && drilldown.toggle(row.key)}
                    sort={breakdownSort}
                    onSortChange={setBreakdownSort}
                    renderExpanded={(row) => (
                      <ShareDrilldown
                        title={`${row.label} by Institution`}
                        color={row.color}
                        nameHeader="Institution"
                        parts={row.institutions.map((part) => ({
                          key: part.institution_id === null ? part.institution : String(part.institution_id),
                          name: part.institution,
                          amount: part.amount,
                          percent: part.percent,
                          count: part.count,
                        }))}
                        showCount
                        currencySymbol={summary.symbol}
                        actions={
                          row.type === 'hidden_fee'
                            ? openTransfers
                              ? [{ label: 'View in Data → Transfers', onClick: () => openTransfers({ sides: 'both' }) }]
                              : []
                            : openCommissions && row.type
                              ? [
                                  {
                                    label: 'View in Data → Commissions',
                                    onClick: () =>
                                      openCommissions({
                                        type: [row.type as Exclude<typeof row.type, 'hidden_fee' | null>],
                                      }),
                                  },
                                ]
                              : []
                        }
                        onClose={() => drilldown.close()}
                      />
                    )}
                  />
                );
              }}
            </ReportSection>
          </div>
        </>
      )}

      {tab === 'insights' && !insightsEmpty && (
        <>
          <ReportSection
            title="Monthly Taxes & Fees Timeline"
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
            {...exporter.pngOf('timeline', `taxes-fees-monthly-timeline-${year}-${currency}.png`)}
          >
            {(timeline) => {
              const pts = timelinePoints(timeline, timelineMode);
              const avg = timelineMode === 'burden' ? timeline.average : (summaryShown?.taxes_monthly_average ?? 0);
              const peak = pts.reduce<StackedBarPoint | undefined>(
                (best, p) => (p.total > 0 && (!best || p.total > best.total) ? p : best),
                undefined,
              );
              return (
                <StackedBarChart
                  series={timelineSeries(timelineMode, timeline.points)}
                  points={pts}
                  currencySymbol={timeline.symbol}
                  referenceLine={
                    avg > 0
                      ? {
                          value: avg,
                          label: `Avg: ${withSymbol(formatCompactAmount(avg), timeline.symbol)}`,
                        }
                      : undefined
                  }
                  summaryNote={
                    peak ? (
                      <span>
                        Peak:{' '}
                        <strong className="font-medium text-text">
                          {peak.label} ({withSymbol(formatAmount(peak.total), timeline.symbol)})
                        </strong>
                      </span>
                    ) : undefined
                  }
                />
              );
            }}
          </ReportSection>

          <div className="@container">
            <div className="grid grid-cols-1 items-start gap-8 @min-[48rem]:grid-cols-2">
              <div className="flex flex-col gap-8">
                <ReportSection
                  title="Taxes by Country"
                  data={report.data.countries}
                  empty="No taxes in this period"
                  minHeight={180}
                >
                  {(countries) => (
                    <RankedBarsChart
                      items={countries.rows.map((row, idx) => ({
                        key: row.country ?? '',
                        name: countryLabel(row.country, countryNames),
                        color: chartFallbackPalette[idx % chartFallbackPalette.length],
                        amount: row.amount,
                        share: row.percent ?? 0,
                        count: row.count,
                        selectable: row.country !== null,
                      }))}
                      currencySymbol={countries.symbol}
                      onSelect={openTaxes ? (country) => openTaxes({ country: [country] }) : undefined}
                    />
                  )}
                </ReportSection>

                <ReportSection
                  title="Commissions by Type"
                  data={commissionsByTypeData}
                  empty="No fees in this period"
                  minHeight={180}
                >
                  {(summary) => (
                    <RankedBarsChart
                      items={summary.fees_by_type.map((row) => ({
                        key: row.type,
                        name: feeTypeName(row.type),
                        color: feeTypeColor(row.type),
                        amount: row.total,
                        share: row.total_percent ?? 0,
                        count: row.count,
                      }))}
                      currencySymbol={summary.symbol}
                    />
                  )}
                </ReportSection>

                <ReportSection
                  title="Largest Taxes"
                  data={report.data.topTaxes}
                  empty="No taxes in this period"
                  minHeight={180}
                >
                  {(top) => (
                    <div className="flex flex-col gap-3">
                      <TopRecordsCard
                        items={top.items.map(toTopTaxItem)}
                        currency={top.currency}
                        currencySymbol={top.symbol}
                        emptyText="No taxes in this period"
                      />
                      {openTaxes && (
                        <div>
                          <TextButton onClick={() => openTaxes({ sort: { column: 'amount', order: 'desc' } })}>
                            View in Data → Taxes
                          </TextButton>
                        </div>
                      )}
                    </div>
                  )}
                </ReportSection>
              </div>

              <div className="flex flex-col gap-8">
                <ReportSection
                  title="Bank Commissions Spotlight"
                  subtitle={
                    bankCommissionsShown
                      ? `${countOf(bankCommissionsShown.hidden_fee_transfers, 'transfer')} with hidden fee`
                      : undefined
                  }
                  data={bankSpotlightOf(report.data.bankCommissions, report.data.topHiddenFees)}
                  empty="No bank commissions or hidden fees in this period"
                  minHeight={180}
                >
                  {(spotlight) => {
                    const institutions: BankCommissionInstitutionItem[] = spotlight.rows.map((row, idx) => ({
                      key: row.institution_id === null ? row.institution : String(row.institution_id),
                      name: row.institution,
                      color: chartFallbackPalette[idx % chartFallbackPalette.length],
                      commissions: row.commissions,
                      hiddenFees: row.hidden_fees,
                      total: row.total,
                      percent: row.percent,
                      count: row.count,
                    }));
                    return (
                      <BankCommissionsSpotlightCard
                        total={spotlight.total}
                        monthlyAverage={spotlight.monthly_average}
                        wholeMonths={spotlight.whole_months.months}
                        commissions={spotlight.commissions}
                        commissionsPercent={spotlight.commissions_percent}
                        hiddenFees={spotlight.hidden_fees}
                        hiddenFeesPercent={spotlight.hidden_fees_percent}
                        institutions={institutions}
                        topHiddenFees={spotlight.topHiddenFees.map(toTopHiddenFeeItem)}
                        currency={spotlight.currency}
                        currencySymbol={spotlight.symbol}
                        onOpenCommissions={
                          openCommissions ? () => openCommissions({ type: ['banking', 'atm'] }) : undefined
                        }
                        onOpenTransfers={openTransfers ? () => openTransfers({ sides: 'both' }) : undefined}
                      />
                    );
                  }}
                </ReportSection>

                <ReportSection
                  title="Largest Commissions"
                  data={report.data.topCommissions}
                  empty="No commissions in this period"
                  minHeight={180}
                >
                  {(top) => (
                    <div className="flex flex-col gap-3">
                      <TopRecordsCard
                        items={top.items.map(toTopCommissionItem)}
                        currency={top.currency}
                        currencySymbol={top.symbol}
                        emptyText="No commissions in this period"
                      />
                      {openCommissions && (
                        <div>
                          <TextButton onClick={() => openCommissions({ sort: { column: 'amount', order: 'desc' } })}>
                            View in Data → Commissions
                          </TextButton>
                        </div>
                      )}
                    </div>
                  )}
                </ReportSection>
              </div>
            </div>
          </div>
        </>
      )}

      {tab === 'history' && !historyEmpty && (
        <>
          <ReportSection
            title="Taxes & Fees History"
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
              exporter.png('history', node, `taxes-fees-history-${years}-${currency}.png`);
            }}
          >
            {(history) => (
              <StackedBarChart
                series={historySeries(historyMode, history.points)}
                points={historyPoints(history.points, history.symbol, historyMode)}
                currencySymbol={history.symbol}
                highlightedKey={String(year)}
              />
            )}
          </ReportSection>

          <ReportSection
            title="Trends"
            exporting={exporter.exporting('trends')}
            data={report.data.trends}
            empty={empty}
            minHeight={240}
            exportAs="png"
            onExport={(node) => {
              if (report.data.trends.status !== 'ready') return;
              const pts = report.data.trends.data.rows[0]?.points ?? [];
              if (pts.length === 0) return;
              const years = `${pts[0].year}-${pts[pts.length - 1].year}`;
              exporter.png('trends', node, `taxes-fees-trends-${years}-${currency}.png`);
            }}
          >
            {(trends) => (
              <CategorySparklineGrid
                items={sparklineItemsOf(trends, year)}
                selectedYear={year}
                currencySymbol={trends.symbol}
                favorable="down"
              />
            )}
          </ReportSection>
        </>
      )}
    </ReportFrame>
  );
}
