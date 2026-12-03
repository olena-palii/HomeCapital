import { useEffect, useMemo, useRef, useState } from 'react';
import { History, LayoutDashboard, Lightbulb } from 'lucide-react';
import { EmptyState, Tabs, TextButton, ToggleGroup } from '../components/base';
import type { Tab } from '../components/base';
import {
  BankCommissionsSpotlightCard,
  CategorySparklineGrid,
  ColorDot,
  DonutChart,
  KpiBurdenCard,
  KpiSplitCard,
  KpiStrip,
  KpiTaxesDueCard,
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
  BankCommissionInstitutionItem,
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
  formatPercent,
  withSymbol,
} from '../format/formatters';
import { chartFallbackPalette, chartSeriesColors, feeTypeColors } from '../styles/chart-colors';
import {
  SHORT_MONTHS,
  findScrollContainer,
  monthlyDivisorNote,
  shownOf,
  sparklineEndpoints,
} from './reports/report-helpers';
import type {
  BankCommissionsReport,
  DateRange,
  MonthlyDateRange,
  Result,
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
import type { FeeBreakdownRow, TaxBreakdownRow, TaxFeeGroup, TaxesDueBreakdownRow } from './reports/tax-fee-columns';
import { useReport } from './reports/useReport';
import type { ReportScope } from './reports/useReport';
import { useReportExport } from './reports/useReportExport';
import { reportYears } from './reports/years';

type ReportTab = 'overview' | 'insights' | 'history';
type CompositionView = 'donut' | 'bars';
type TimelineMode = 'burden' | 'taxType' | 'method';
type HistoryMode = 'burden' | 'taxType';

type WithCurrency<T> = T & { symbol: string; currency: string };

type PeriodMeta = {
  scope: string;
  period: DateRange;
  whole_months: MonthlyDateRange;
  tax_year: number;
  unconverted: TaxFeeSummaryReport['unconverted'];
  currency: string;
  symbol: string;
};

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
): { slices: DonutSlice[]; total: number; bars: RankedBarItem[] } {
  if (group === 'taxes') {
    const positive = summary.taxes_by_type.filter((row) => row.total > 0);
    const total = positive.reduce((sum, row) => sum + row.total, 0);
    const slices: DonutSlice[] = positive.map((row) => ({
      key: `taxes:${row.type}`,
      name: taxTypeName(row.type),
      color: taxTypeColor(row.type),
      amount: row.total,
      share: row.total_percent ?? 0,
    }));
    const bars: RankedBarItem[] = positive.map((row) => ({
      key: `taxes:${row.type}`,
      name: taxTypeName(row.type),
      color: taxTypeColor(row.type),
      amount: row.total,
      share: row.total_percent ?? 0,
      count: row.count,
    }));
    return { slices, total, bars };
  }
  if (group === 'due') {
    const withDue = summary.taxes_due.by_category.filter((row) => row.due > 0);
    const total = withDue.reduce((sum, row) => sum + row.due, 0);
    const slices: DonutSlice[] = withDue.map((row) => ({
      key: `due:${row.category_id}`,
      name: row.category,
      color: dueCategoryColor(row),
      amount: row.due,
      share: row.due_percent ?? 0,
    }));
    const bars: RankedBarItem[] = slices.map((s) => ({
      key: s.key,
      name: s.name,
      color: s.color,
      amount: s.amount,
      share: s.share,
    }));
    return { slices, total, bars };
  }
  const positive = summary.fees_by_type.filter((row) => row.total > 0);
  const total = positive.reduce((sum, row) => sum + row.total, 0);
  const slices: DonutSlice[] = positive.map((row) => ({
    key: `fees:${row.type}`,
    name: feeTypeName(row.type),
    color: feeTypeColor(row.type),
    amount: row.total,
    share: row.total_percent ?? 0,
  }));
  const bars: RankedBarItem[] = positive.map((row) => ({
    key: `fees:${row.type}`,
    name: feeTypeName(row.type),
    color: feeTypeColor(row.type),
    amount: row.total,
    share: row.total_percent ?? 0,
    count: row.count,
  }));
  return { slices, total, bars };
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
  return trends.rows.map((row) => {
    const { name, color } = trendMeta(row.key);
    const { first, latest } = sparklineEndpoints(row.points, selectedYear);
    return {
      key: row.key,
      name,
      color,
      points: row.points,
      growthPercent: row.growth_percent,
      firstYear: first.year,
      firstAmount: first.amount,
      latestYear: latest.year,
      latestAmount: latest.amount,
    };
  });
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
  const { year, currency, currencySymbol } = scope;
  const scopeKey = `${year}-${currency}`;

  const [tab, setTab] = useState<ReportTab>('overview');
  const [compGroup, setCompGroup] = useState<TaxFeeGroup>('taxes');
  const [compView, setCompView] = useState<CompositionView>('donut');
  const [breakdownGroup, setBreakdownGroup] = useState<TaxFeeGroup>('taxes');
  const [breakdownSort, setBreakdownSort] = useState<ReportSort | null>(null);
  const [selection, setSelection] = useState<{ scope: string; key: string } | null>(null);
  const [timelineMode, setTimelineMode] = useState<TimelineMode>('burden');
  const [historyMode, setHistoryMode] = useState<HistoryMode>('burden');
  const [periodMeta, setPeriodMeta] = useState<PeriodMeta | null>(null);
  const [countryNames, setCountryNames] = useState<ReadonlyMap<string, string>>(() => new Map());
  const summaryReqRef = useRef(0);
  const breakdownRef = useRef<HTMLDivElement>(null);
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

  const selectedRowKey = selection?.scope === scopeKey ? selection.key : null;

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
        const result = await window.api.taxFeeReports.summary(await yearPeriod());
        if (reqId === summaryReqRef.current) {
          setPeriodMeta(
            result.ok
              ? {
                  scope: scopeKey,
                  period: result.data.period,
                  whole_months: result.data.whole_months,
                  tax_year: result.data.taxes_due.tax_year,
                  unconverted: result.data.unconverted,
                  currency,
                  symbol: currencySymbol,
                }
              : null,
          );
        }
        return keepCurrency(result);
      },
      isEmpty: (summary: WithCurrency<TaxFeeSummaryReport>) =>
        summary.taxes_by_type.length === 0 &&
        summary.fees_by_type.length === 0 &&
        summary.taxes_due.by_category.length === 0,
    },
    timeline: {
      load: async () => keepCurrency(await window.api.taxFeeReports.monthlyTimeline(await yearPeriod())),
      isEmpty: (timeline: WithCurrency<TaxFeeTimelineReport>) =>
        timeline.points.every((p) => p.taxes === 0 && p.commissions === 0 && p.hidden_fees === 0),
    },
    countries: {
      load: async () => {
        const result = await window.api.taxFeeReports.taxesByCountry(await yearPeriod());
        return result.ok ? { ok: true, data: { rows: result.data, symbol: currencySymbol, currency } } : result;
      },
      isEmpty: (c: WithCurrency<{ rows: TaxCountryRow[] }>) => c.rows.length === 0,
    },
    bankCommissions: {
      load: async () => keepCurrency(await window.api.taxFeeReports.bankCommissions(await yearPeriod())),
      isEmpty: (bc: WithCurrency<BankCommissionsReport>) => bc.rows.length === 0 && bc.total === 0,
    },
    topTaxes: {
      load: async () => {
        const result = await window.api.taxFeeReports.topTaxes({ ...(await yearPeriod()), limit: 5 });
        return result.ok ? { ok: true, data: { items: result.data, symbol: currencySymbol, currency } } : result;
      },
      isEmpty: (top: WithCurrency<{ items: TopTaxRow[] }>) => top.items.length === 0,
    },
    topCommissions: {
      load: async () => {
        const result = await window.api.taxFeeReports.topCommissions({ ...(await yearPeriod()), limit: 5 });
        return result.ok ? { ok: true, data: { items: result.data, symbol: currencySymbol, currency } } : result;
      },
      isEmpty: (top: WithCurrency<{ items: TopCommissionRow[] }>) => top.items.length === 0,
    },
    topHiddenFees: {
      load: async () => {
        const result = await window.api.taxFeeReports.topHiddenFees({ ...(await yearPeriod()), limit: 5 });
        return result.ok ? { ok: true, data: { items: result.data, symbol: currencySymbol, currency } } : result;
      },
      isEmpty: (top: WithCurrency<{ items: TopHiddenFeeRow[] }>) => top.items.length === 0,
    },
    history: {
      load: async () => {
        const { latestPeriod, range } = await reportYears(year);
        const result = await window.api.taxFeeReports.history({
          ...range,
          currency,
          current_period: { from: latestPeriod.from, to: latestPeriod.to },
        });
        return result.ok ? { ok: true, data: { points: result.data, symbol: currencySymbol, currency } } : result;
      },
      isEmpty: (history: WithCurrency<{ points: TaxFeeHistoryPoint[] }>) =>
        history.points.every((p) => p.taxes === 0 && p.commissions === 0 && p.hidden_fees === 0),
    },
    trends: {
      load: async () => {
        const { latestPeriod, range } = await reportYears(year);
        const result = await window.api.taxFeeReports.trends({
          ...range,
          currency,
          current_period: { from: latestPeriod.from, to: latestPeriod.to },
        });
        return keepCurrency(result);
      },
      isEmpty: (trends: WithCurrency<TaxFeeTrends>) =>
        trends.rows.every((row) => row.points.every((p) => p.amount === 0)),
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

  const selectRowFromChart = (key: string) => {
    setBreakdownGroup(compGroup);
    setBreakdownSort(null);
    setSelection({ scope: scopeKey, key });
    scrollToExpandedRow(key);
  };

  const handleBreakdownGroupChange = (next: TaxFeeGroup) => {
    setBreakdownGroup(next);
    setBreakdownSort(null);
    setSelection(null);
  };

  const toggleRowKey = (key: string) => {
    setSelection((prev) => (prev?.scope === scopeKey && prev.key === key ? null : { scope: scopeKey, key }));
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

  const periodInfo = summaryShown
    ? {
        period: summaryShown.period,
        whole_months: summaryShown.whole_months,
        tax_year: summaryShown.taxes_due.tax_year,
        unconverted: summaryShown.unconverted,
      }
    : periodMeta?.scope === scopeKey
      ? periodMeta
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
    <ReportPage
      title="Taxes & Fees Report"
      stale={report.stale}
      firstLoad={report.firstLoad}
      onRefresh={report.refresh}
    >
      <div ref={rootRef} className="flex flex-col gap-4">
        {periodInfo && (
          <ReportPeriodBar
            period={`${formatDate(periodInfo.period.from)} – ${formatDate(periodInfo.period.to)}`}
            monthlyNote={monthlyDivisorNote(periodInfo.whole_months)}
            note={{ label: 'Tax Year', value: String(periodInfo.tax_year) }}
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
          label="Taxes and fees report sections"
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
                        <ToggleGroup
                          type="single"
                          value={compView}
                          onChange={setCompView}
                          options={COMPOSITION_VIEW_OPTIONS}
                        />
                      </div>
                    }
                    exporting={exporter.exporting('composition')}
                    data={compositionDataOf(report.data.summary, compGroup)}
                    empty={compGroup === 'due' ? 'No taxes due for this tax year' : empty}
                    minHeight={180}
                    exportAs="png"
                    onExport={(node) =>
                      exporter.png('composition', node, `taxes-fees-composition-${compGroup}-${year}-${currency}.png`)
                    }
                  >
                    {(summary) => {
                      const { slices, total, bars } = compositionSlicesOf(summary, compGroup);
                      return compView === 'donut' ? (
                        <DonutChart
                          slices={slices}
                          total={total}
                          currencySymbol={summary.symbol}
                          onSelectSlice={selectRowFromChart}
                        />
                      ) : (
                        <RankedBarsChart items={bars} currencySymbol={summary.symbol} onSelect={selectRowFromChart} />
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
                              onRowClick={(row) => row.type && toggleRowKey(row.key)}
                              sort={breakdownSort}
                              onSortChange={setBreakdownSort}
                              renderExpanded={(row) => (
                                <TaxTypeDrillDown
                                  row={row}
                                  countryNames={countryNames}
                                  currencySymbol={summary.symbol}
                                  onOpenTaxes={
                                    openTaxes && row.type ? () => openTaxes({ type: [row.type!] }) : undefined
                                  }
                                  onClose={() => setSelection(null)}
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
                              onRowClick={(row) => row.category_id !== null && toggleRowKey(row.key)}
                              sort={breakdownSort}
                              onSortChange={setBreakdownSort}
                              renderExpanded={(row) => (
                                <TaxesDueDrillDown
                                  row={row}
                                  taxYear={summary.taxes_due.tax_year}
                                  currencySymbol={summary.symbol}
                                  onEditRate={openIncomeCategories}
                                  onOpenTaxes={openTaxes ? () => openTaxes({ yearBy: 'tax_year' }) : undefined}
                                  onClose={() => setSelection(null)}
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
                            onRowClick={(row) => row.type && toggleRowKey(row.key)}
                            sort={breakdownSort}
                            onSortChange={setBreakdownSort}
                            renderExpanded={(row) => (
                              <FeeTypeDrillDown
                                row={row}
                                currencySymbol={summary.symbol}
                                onOpenData={
                                  row.type === 'hidden_fee'
                                    ? openTransfers
                                      ? () => openTransfers({ sides: 'both' })
                                      : undefined
                                    : openCommissions && row.type
                                      ? () =>
                                          openCommissions({
                                            type: [row.type as Exclude<typeof row.type, 'hidden_fee' | null>],
                                          })
                                      : undefined
                                }
                                onClose={() => setSelection(null)}
                              />
                            )}
                          />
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
                  <EmptyState text={empty} className="flex-1" />
                </div>
              ) : (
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
                    exporting={exporter.exporting('timeline')}
                    data={report.data.timeline}
                    empty={empty}
                    minHeight={300}
                    exportAs="png"
                    onExport={(node) =>
                      exporter.png('timeline', node, `taxes-fees-monthly-timeline-${year}-${currency}.png`)
                    }
                  >
                    {(timeline) => {
                      const pts = timelinePoints(timeline, timelineMode);
                      const avg =
                        timelineMode === 'burden' ? timeline.average : (summaryShown?.taxes_monthly_average ?? 0);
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
                                  <TextButton
                                    onClick={() => openCommissions({ sort: { column: 'amount', order: 'desc' } })}
                                  >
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
                    title="Taxes & Fees History"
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
            </div>
          )}
        </Tabs>
      </div>
      {exporter.alert}
    </ReportPage>
  );
}

/** Inline drill-down for a Tax Type row: countries with amount and share, and link to Data → Taxes. */
function TaxTypeDrillDown({
  row,
  countryNames,
  currencySymbol,
  onOpenTaxes,
  onClose,
}: {
  row: TaxBreakdownRow;
  countryNames: ReadonlyMap<string, string>;
  currencySymbol: string;
  onOpenTaxes?: () => void;
  onClose: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {row.color && <ColorDot color={row.color} />}
          <span className="font-subheading text-heading">{row.label} by Country</span>
        </div>
        <div className="flex items-center gap-4">
          {onOpenTaxes && <TextButton onClick={onOpenTaxes}>View in Data → Taxes</TextButton>}
          <TextButton onClick={onClose}>Close</TextButton>
        </div>
      </div>

      {row.countries.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-border bg-surface-muted">
                <th className="font-overline p-2.5 text-left text-text-muted">Country</th>
                <th className="font-overline p-2.5 text-right text-text-muted">Amount</th>
                <th className="font-overline p-2.5 text-right text-text-muted">Share</th>
              </tr>
            </thead>
            <tbody>
              {row.countries.map((c) => (
                <tr key={c.country ?? '__none__'} className="border-t border-border first:border-t-0">
                  <td className="font-body p-2.5 text-text">{countryLabel(c.country, countryNames)}</td>
                  <td className="font-numeric p-2.5 text-right text-text">
                    {withSymbol(formatAmount(c.amount), currencySymbol)}
                  </td>
                  <td className="font-numeric p-2.5 text-right text-text-muted">
                    {c.percent !== null ? formatPercent(c.percent) : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Inline drill-down for a Taxes Due category row: paid vs expected bar, Edit Expected Rate, and View in Data → Taxes. */
function TaxesDueDrillDown({
  row,
  taxYear,
  currencySymbol,
  onEditRate,
  onOpenTaxes,
  onClose,
}: {
  row: TaxesDueBreakdownRow;
  taxYear: number;
  currencySymbol: string;
  onEditRate?: () => void;
  onOpenTaxes?: () => void;
  onClose: () => void;
}) {
  const paidPct = row.expected > 0 ? Math.max(0, Math.min(100, (row.paid / row.expected) * 100)) : 100;
  const duePct = Math.max(0, 100 - paidPct);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {row.color && <ColorDot color={row.color} />}
          <span className="font-subheading text-heading">
            {row.label} · {taxYear} Tax Year
          </span>
        </div>
        <div className="flex items-center gap-4">
          {onEditRate && <TextButton onClick={onEditRate}>Edit Expected Rate</TextButton>}
          {onOpenTaxes && <TextButton onClick={onOpenTaxes}>View in Data → Taxes</TextButton>}
          <TextButton onClick={onClose}>Close</TextButton>
        </div>
      </div>

      <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 font-caption text-text-muted tabular-nums">
          <span>
            Paid:{' '}
            <strong className="font-medium text-heading">
              {withSymbol(formatAmount(row.paid), currencySymbol)} ({formatPercent(paidPct)})
            </strong>
          </span>
          <span>
            Expected:{' '}
            <strong className="font-medium text-heading">
              {withSymbol(formatAmount(row.expected), currencySymbol)}
            </strong>
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={`${row.label} paid against expected`}
          aria-valuenow={Math.round(paidPct)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="flex h-2 w-full overflow-hidden rounded-full bg-border"
        >
          <div style={{ width: `${paidPct}%`, backgroundColor: chartSeriesColors.netIncome }} />
          <div style={{ width: `${duePct}%`, backgroundColor: chartSeriesColors.expectedTax }} />
        </div>
      </div>
    </div>
  );
}

/** Inline drill-down for a Fee Type row: institutions with amount, share, and count, and link to Commissions or Transfers. */
function FeeTypeDrillDown({
  row,
  currencySymbol,
  onOpenData,
  onClose,
}: {
  row: FeeBreakdownRow;
  currencySymbol: string;
  onOpenData?: () => void;
  onClose: () => void;
}) {
  const linkLabel = row.type === 'hidden_fee' ? 'View in Data → Transfers' : 'View in Data → Commissions';
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {row.color && <ColorDot color={row.color} />}
          <span className="font-subheading text-heading">{row.label} by Institution</span>
        </div>
        <div className="flex items-center gap-4">
          {onOpenData && <TextButton onClick={onOpenData}>{linkLabel}</TextButton>}
          <TextButton onClick={onClose}>Close</TextButton>
        </div>
      </div>

      {row.institutions.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-border bg-surface-muted">
                <th className="font-overline p-2.5 text-left text-text-muted">Institution</th>
                <th className="font-overline p-2.5 text-right text-text-muted">Amount</th>
                <th className="font-overline p-2.5 text-right text-text-muted">Share</th>
                <th className="font-overline p-2.5 text-right text-text-muted">Count</th>
              </tr>
            </thead>
            <tbody>
              {row.institutions.map((inst) => (
                <tr
                  key={inst.institution_id === null ? inst.institution : String(inst.institution_id)}
                  className="border-t border-border first:border-t-0"
                >
                  <td className="font-body p-2.5 text-text">{inst.institution}</td>
                  <td className="font-numeric p-2.5 text-right text-text">
                    {withSymbol(formatAmount(inst.amount), currencySymbol)}
                  </td>
                  <td className="font-numeric p-2.5 text-right text-text-muted">
                    {inst.percent !== null ? formatPercent(inst.percent) : ''}
                  </td>
                  <td className="font-numeric p-2.5 text-right text-text-muted">{inst.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
