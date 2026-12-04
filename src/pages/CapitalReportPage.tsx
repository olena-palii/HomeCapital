import { useMemo, useRef, useState } from 'react';
import { History, LayoutDashboard, Lightbulb } from 'lucide-react';
import { EmptyState, MessageBox, Tabs, TextButton, ToggleGroup } from '../components/base';
import type { Tab } from '../components/base';
import {
  CategorySparklineGrid,
  DonutChart,
  KpiCard,
  KpiMetricCard,
  KpiStrip,
  RankedBarsChart,
  ReportPage,
  ReportPeriodBar,
  ReportSection,
  ReportTable,
  RunwayBarsChart,
  RunwayScenarioCard,
  StackedBarChart,
  WaterfallChart,
  formatRunway,
  formatRunwayDelta,
  reportCsv,
  sortReportRows,
} from '../components/reports';
import type {
  CategorySparklineItem,
  DonutSlice,
  RankedBarItem,
  ReportSort,
  RunwayBarScenario,
  StackedBarPoint,
  StackedBarSeries,
  WaterfallStep,
} from '../components/reports';
import {
  agree,
  countOf,
  formatAmount,
  formatCompactAmount,
  formatDate,
  formatPercent,
  withSymbol,
} from '../format/formatters';
import { classes } from '../styles/classes';
import { chartFallbackPalette, chartSeriesColors } from '../styles/chart-colors';
import type { BalanceInitialFilter } from './BalancesPage';
import {
  SCENARIO_META,
  accountDrilldownColumns,
  buildAccountDrilldownRows,
  buildCapitalAccountsTable,
  buildRunwayScenarioRows,
  capitalAccountsColumns,
  runwayScenarioColumns,
} from './reports/capital-columns';
import type { AccountFilter, RunwayBasis } from './reports/capital-columns';
import type { ReportLink, ReportView } from './reports/links';
import { SHORT_MONTHS, findScrollContainer, shownOf, sparklineEndpoints } from './reports/report-helpers';
import { useReport } from './reports/useReport';
import type { ReportScope } from './reports/useReport';
import { useReportExport } from './reports/useReportExport';
import { reportYears } from './reports/years';
import type {
  CapitalAccountsReport,
  CapitalHistoryPoint,
  CapitalSlice,
  CapitalSummaryReport,
  CapitalTimelineReport,
  CapitalTrendKey,
  CapitalTrends,
  DateRange,
  Result,
  RunwayScenariosReport,
} from '@services';

type ReportTab = 'overview' | 'insights' | 'history';
type CompositionGroup = 'by_type' | 'by_institution' | 'by_currency';
type CompositionView = 'donut' | 'bars';
type RunwayView = 'cards' | 'table' | 'bars';

type WithCurrency<T> = T & { symbol: string; currency: string };

export type CapitalReportPageProps = {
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

const COMPOSITION_GROUP_OPTIONS: readonly { value: CompositionGroup; label: string }[] = [
  { value: 'by_type', label: 'By Type' },
  { value: 'by_institution', label: 'By Institution' },
  { value: 'by_currency', label: 'By Currency' },
];

const COMPOSITION_GROUP_SUBTITLES: Record<CompositionGroup, string> = {
  by_type: 'Grouped by type',
  by_institution: 'Grouped by institution',
  by_currency: 'Grouped by currency',
};

const COMPOSITION_VIEW_OPTIONS: readonly { value: CompositionView; label: string }[] = [
  { value: 'donut', label: 'Donut' },
  { value: 'bars', label: 'Ranked Bars' },
];

const ACCOUNT_FILTER_OPTIONS: readonly { value: AccountFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'bank', label: 'Banks' },
  { value: 'cash', label: 'Cash' },
];

const RUNWAY_BASIS_OPTIONS: readonly { value: RunwayBasis; label: string }[] = [
  { value: 'net_worth', label: 'Net Worth' },
  { value: 'liquid_cash', label: 'Liquid Cash Only' },
];

const RUNWAY_VIEW_OPTIONS: readonly { value: RunwayView; label: string }[] = [
  { value: 'cards', label: 'Cards' },
  { value: 'table', label: 'Table' },
  { value: 'bars', label: 'Visual Bars' },
];

const CAPITAL_SERIES: StackedBarSeries[] = [
  { key: 'investments', name: 'Investments', color: chartSeriesColors.investments },
  { key: 'banks', name: 'Banks', color: chartSeriesColors.banks },
  { key: 'cash', name: 'Cash', color: chartSeriesColors.cash },
];

const TYPE_COLOR: Record<string, string> = {
  investments: chartSeriesColors.investments,
  banks: chartSeriesColors.banks,
  cash: chartSeriesColors.cash,
};

const TREND_META: Record<CapitalTrendKey, { name: string; color: string; favorable: 'up' | 'down' }> = {
  net_worth: { name: 'Net Worth', color: chartSeriesColors.netWorth, favorable: 'up' },
  investments: { name: 'Investment Portfolio', color: chartSeriesColors.investments, favorable: 'up' },
  liquid_cash: { name: 'Liquid Cash', color: chartSeriesColors.banks, favorable: 'up' },
  cash: { name: 'Physical Cash', color: chartSeriesColors.cash, favorable: 'up' },
};

function sliceColor(group: CompositionGroup, key: string, rank: number): string {
  if (group === 'by_type' && key in TYPE_COLOR) return TYPE_COLOR[key];
  return chartFallbackPalette[rank % chartFallbackPalette.length];
}

function isSummaryEmpty(s: CapitalSummaryReport): boolean {
  return (
    s.end.investments === 0 &&
    s.end.banks === 0 &&
    s.end.cash === 0 &&
    s.accounts === 0 &&
    s.stocks === 0 &&
    s.end.taxes_due === 0
  );
}

function isAccountsEmpty(a: CapitalAccountsReport): boolean {
  return a.rows.length === 0 && a.taxes_due === 0;
}

function isTimelineEmpty(t: CapitalTimelineReport): boolean {
  return t.points.every((p) => p.future || (p.investments === 0 && p.banks === 0 && p.cash === 0));
}

function isRunwayEmpty(r: RunwayScenariosReport): boolean {
  return (
    r.net_worth === 0 &&
    r.liquid_cash === 0 &&
    r.net_passive_monthly === 0 &&
    r.scenarios.every((s) => s.monthly_spend === 0)
  );
}

function isHistoryEmpty(points: CapitalHistoryPoint[]): boolean {
  return (
    points.length === 0 ||
    points.every((p) => p.investments === 0 && p.banks === 0 && p.cash === 0 && p.taxes_due === 0)
  );
}

function isTrendsEmpty(t: CapitalTrends): boolean {
  return t.rows.every((r) => r.points.every((p) => p.amount === 0));
}

function signedCompact(amount: number, symbol: string): string {
  const sign = amount > 0 ? '+' : '';
  return `${sign}${withSymbol(formatCompactAmount(amount), symbol)}`;
}

function signedAmount(amount: number, symbol: string): string {
  const sign = amount > 0 ? '+' : '';
  return `${sign}${withSymbol(formatAmount(amount), symbol)}`;
}

function deltaTone(amount: number): string {
  if (amount > 0) return 'text-success';
  if (amount < 0) return 'text-danger';
  return 'text-text-muted';
}

function partitionSlices(
  slices: CapitalSlice[],
  group: CompositionGroup,
): { positive: (CapitalSlice & { color: string })[]; negative: CapitalSlice[] } {
  const positive: (CapitalSlice & { color: string })[] = [];
  const negative: CapitalSlice[] = [];
  let rank = 0;
  for (const slice of slices) {
    if (slice.amount < 0) {
      negative.push(slice);
    } else if (slice.amount > 0) {
      positive.push({ ...slice, color: sliceColor(group, slice.key, rank) });
      rank += 1;
    }
  }
  return { positive, negative };
}

/** Reports -> Capital Report. */
export function CapitalReportPage({ scope, onOpenData, onOpenCurrencies }: CapitalReportPageProps) {
  const [tab, setTab] = useState<ReportTab>('overview');
  const [compGroup, setCompGroup] = useState<CompositionGroup>('by_type');
  const [compView, setCompView] = useState<CompositionView>('donut');
  const [acctFilter, setAcctFilter] = useState<AccountFilter>('all');
  const [acctSort, setAcctSort] = useState<ReportSort | null>(null);
  const [expanded, setExpanded] = useState<{ scope: string; id: number } | null>(null);
  const [runwayBasis, setRunwayBasis] = useState<RunwayBasis>('net_worth');
  const [runwayView, setRunwayView] = useState<RunwayView>('cards');

  const pageRef = useRef<HTMLDivElement>(null);

  const { exporting, png, csv, alert } = useReportExport();

  const [periodMeta, setPeriodMeta] = useState<{
    scope: string;
    period: DateRange;
    firstYear: number;
    lastYear: number;
  } | null>(null);

  const scopeKey = `${scope.year}-${scope.currency}`;
  const expandedAccountId = expanded !== null && expanded.scope === scopeKey ? expanded.id : null;

  const withCurrency = async <T,>(fn: (period: DateRange) => Promise<Result<T>>): Promise<Result<WithCurrency<T>>> => {
    const { period, range } = await reportYears(scope.year);
    setPeriodMeta((prev) =>
      prev?.scope === scopeKey ? prev : { scope: scopeKey, period, firstYear: range.from, lastYear: range.to },
    );
    const res = await fn(period);
    if (!res.ok) return res;
    return { ok: true, data: { ...res.data, symbol: scope.currencySymbol, currency: scope.currency } };
  };

  const report = useReport([scope.year, scope.currency], {
    summary: {
      load: () =>
        withCurrency((period) =>
          window.api.capitalReports.summary({ from: period.from, to: period.to, currency: scope.currency }),
        ),
      isEmpty: isSummaryEmpty,
    },
    accounts: {
      load: () =>
        withCurrency((period) =>
          window.api.capitalReports.accounts({ from: period.from, to: period.to, currency: scope.currency }),
        ),
      isEmpty: isAccountsEmpty,
    },
    timeline: {
      load: () =>
        withCurrency((period) =>
          window.api.capitalReports.monthlyTimeline({ from: period.from, to: period.to, currency: scope.currency }),
        ),
      isEmpty: isTimelineEmpty,
    },
    runway: {
      load: () =>
        withCurrency((period) =>
          window.api.capitalReports.runwayScenarios({ from: period.from, to: period.to, currency: scope.currency }),
        ),
      isEmpty: isRunwayEmpty,
    },
    history: {
      load: async () => {
        const { period, range, latestPeriod } = await reportYears(scope.year);
        setPeriodMeta((prev) =>
          prev?.scope === scopeKey ? prev : { scope: scopeKey, period, firstYear: range.from, lastYear: range.to },
        );
        const currentPeriod = latestPeriod.to < `${latestPeriod.year}-12-31` ? latestPeriod : undefined;
        const res = await window.api.capitalReports.history({
          currency: scope.currency,
          ...range,
          ...(currentPeriod && { current_period: currentPeriod }),
        });
        if (!res.ok) return res;
        return {
          ok: true,
          data: { items: res.data, symbol: scope.currencySymbol, currency: scope.currency },
        };
      },
      isEmpty: (d) => isHistoryEmpty(d.items),
    },
    trends: {
      load: async () => {
        const { period, range, latestPeriod } = await reportYears(scope.year);
        setPeriodMeta((prev) =>
          prev?.scope === scopeKey ? prev : { scope: scopeKey, period, firstYear: range.from, lastYear: range.to },
        );
        const currentPeriod = latestPeriod.to < `${latestPeriod.year}-12-31` ? latestPeriod : undefined;
        const res = await window.api.capitalReports.trends({
          currency: scope.currency,
          ...range,
          ...(currentPeriod && { current_period: currentPeriod }),
        });
        if (!res.ok) return res;
        return { ok: true, data: { ...res.data, symbol: scope.currencySymbol, currency: scope.currency } };
      },
      isEmpty: isTrendsEmpty,
    },
  });

  const activePeriodMeta = periodMeta?.scope === scopeKey ? periodMeta : null;
  const summaryData = shownOf(report.data.summary);
  const accountsData = shownOf(report.data.accounts);
  const runwayData = shownOf(report.data.runway);

  const unconverted = useMemo(() => {
    const s = summaryData?.unconverted;
    const a = accountsData?.unconverted;
    if (!s && !a) return undefined;
    const count = Math.max(s?.count ?? 0, a?.count ?? 0);
    const currencies = [...new Set([...(s?.currencies ?? []), ...(a?.currencies ?? [])])].sort((x, y) =>
      x.localeCompare(y),
    );
    return count > 0 ? { count, currencies, noun: 'record', onOpenCurrencies } : undefined;
  }, [summaryData?.unconverted, accountsData?.unconverted, onOpenCurrencies]);

  const periodBarNotes = useMemo(() => {
    if (!summaryData) return undefined;
    const notes: string[] = [];
    if (summaryData.oversold.length > 0) {
      notes.push(`Sold more than held: ${summaryData.oversold.map((item) => item.ticker).join(', ')}`);
    }
    if (summaryData.missing_prices.length > 0) {
      const n = summaryData.missing_prices.length;
      notes.push(
        `${n} ${agree('stock', n)} without a price: ${summaryData.missing_prices.map((item) => item.ticker).join(', ')}`,
      );
    }
    if (notes.length === 0) return undefined;
    return (
      <MessageBox kind="warning">
        <div className="flex flex-col gap-1">
          {notes.map((note) => (
            <span key={note}>{note}</span>
          ))}
        </div>
      </MessageBox>
    );
  }, [summaryData]);

  const openAccountInBalances = (accountId: number) => {
    if (!onOpenData || !pageRef.current) return;
    const scrollTop = findScrollContainer(pageRef.current)?.scrollTop ?? 0;
    const filters: BalanceInitialFilter = { account_id: [String(accountId)] };
    onOpenData({ page: 'data/balances', filters }, { scrollTop });
  };

  const accountsTable = useMemo(() => {
    if (!accountsData) return null;
    return buildCapitalAccountsTable(accountsData, summaryData?.taxes_due_by_year ?? [], acctFilter);
  }, [accountsData, summaryData?.taxes_due_by_year, acctFilter]);

  const accountsColumns = useMemo(
    () => capitalAccountsColumns(accountsData?.currency ?? scope.currency),
    [accountsData?.currency, scope.currency],
  );

  const handleExportAccountsCsv = () => {
    if (!accountsTable) return;
    const sorted = sortReportRows(accountsColumns, accountsTable.rows, acctSort);
    csv(
      'accounts',
      `capital-accounts-${scope.year}.csv`,
      reportCsv(accountsColumns, [...sorted, ...accountsTable.footerRows], accountsTable.total),
    );
  };

  const runwayTableRows = useMemo(() => {
    if (!runwayData) return [];
    return buildRunwayScenarioRows(runwayData, runwayBasis);
  }, [runwayData, runwayBasis]);

  const runwayColumns = useMemo(
    () => runwayScenarioColumns(runwayData?.currency ?? scope.currency),
    [runwayData?.currency, scope.currency],
  );

  const handleExportRunwayCsv = () => {
    if (!runwayData || runwayTableRows.length === 0) return;
    csv('runway', `capital-runway-scenarios-${scope.year}.csv`, reportCsv(runwayColumns, runwayTableRows));
  };

  const overviewEmpty = report.data.summary.status === 'empty' && report.data.accounts.status === 'empty';
  const insightsEmpty =
    report.data.timeline.status === 'empty' &&
    report.data.runway.status === 'empty' &&
    report.data.summary.status === 'empty';
  const historyEmpty = report.data.history.status === 'empty' && report.data.trends.status === 'empty';

  const emptyText = `No data available for ${scope.year}`;
  const firstYear = activePeriodMeta?.firstYear ?? scope.year;
  const lastYear = activePeriodMeta?.lastYear ?? scope.year;
  const displayPeriod = summaryData?.period ?? activePeriodMeta?.period;
  const taxesDueNote =
    summaryData && summaryData.end.taxes_due > 0
      ? {
          label: 'Taxes due deducted',
          value: `-${withSymbol(formatAmount(summaryData.end.taxes_due), summaryData.symbol)}`,
        }
      : undefined;

  return (
    <ReportPage title="Capital Report" stale={report.stale} firstLoad={report.firstLoad} onRefresh={report.refresh}>
      <div ref={pageRef} className="flex flex-col gap-4">
        {displayPeriod && (
          <ReportPeriodBar
            period={`${formatDate(displayPeriod.from)} – ${formatDate(displayPeriod.to)}`}
            note={taxesDueNote}
            unconverted={unconverted}
            extra={periodBarNotes}
          />
        )}

        <Tabs
          label="Capital report sections"
          tabs={REPORT_TABS}
          value={tab}
          onChange={setTab}
          listClassName="min-w-fit"
        >
          {tab === 'overview' &&
            (overviewEmpty ? (
              <div className="flex flex-col gap-8 pt-6">
                <div className="flex min-h-60 items-center justify-center">
                  <EmptyState text={emptyText} className="flex-1" />
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-8 pt-6">
                {summaryData && (
                  <KpiStrip>
                    <KpiMetricCard
                      title="Net Worth"
                      amount={summaryData.end.net_worth}
                      currencySymbol={summaryData.symbol}
                      badge={
                        <span
                          className={classes(
                            'font-caption shrink-0 font-semibold whitespace-nowrap tabular-nums',
                            deltaTone(summaryData.net_worth_change.amount),
                          )}
                        >
                          {signedCompact(summaryData.net_worth_change.amount, summaryData.symbol)}
                        </span>
                      }
                      yoyPercent={summaryData.net_worth_change.percent}
                      previousYear={scope.year - 1}
                      favorable="up"
                    />
                    <KpiMetricCard
                      title="Liquid Cash"
                      amount={summaryData.end.liquid_cash}
                      currencySymbol={summaryData.symbol}
                      badge={
                        <span className="font-caption shrink-0 whitespace-nowrap text-text-muted tabular-nums">
                          {countOf(summaryData.accounts, 'account')}
                        </span>
                      }
                      yoyPercent={summaryData.liquid_cash_change.percent}
                      previousYear={scope.year - 1}
                      favorable="up"
                    />
                    <KpiMetricCard
                      title="Investment Portfolio"
                      amount={summaryData.end.investments}
                      currencySymbol={summaryData.symbol}
                      badge={
                        <span className="font-caption shrink-0 whitespace-nowrap text-text-muted tabular-nums">
                          {countOf(summaryData.stocks, 'stock')}
                        </span>
                      }
                      yoyPercent={summaryData.investments_change.percent}
                      previousYear={scope.year - 1}
                      favorable="up"
                    />
                    <KpiCard
                      title="Capital Runway"
                      className="min-h-32 min-w-0"
                      badge={
                        summaryData.monthly_expenses > 0 ? (
                          <span className="font-caption shrink-0 whitespace-nowrap text-text-muted tabular-nums">
                            {withSymbol(formatAmount(summaryData.monthly_expenses), summaryData.symbol)} / mo
                          </span>
                        ) : undefined
                      }
                    >
                      <div className="font-display text-heading tabular-nums">
                        {formatRunway(summaryData.runway.net_worth)}
                      </div>
                      {summaryData.runway_change_months.net_worth !== null && (
                        <div className="font-caption mt-auto flex items-center gap-1 pt-1">
                          <span
                            className={classes(
                              'font-medium tabular-nums',
                              deltaTone(summaryData.runway_change_months.net_worth),
                            )}
                          >
                            {formatRunwayDelta(summaryData.runway_change_months.net_worth)}
                          </span>
                          <span className="text-text-muted">vs {scope.year - 1}</span>
                        </div>
                      )}
                    </KpiCard>
                  </KpiStrip>
                )}

                <ReportSection
                  title="Capital Composition"
                  subtitle={COMPOSITION_GROUP_SUBTITLES[compGroup]}
                  data={report.data.summary}
                  empty={emptyText}
                  minHeight={220}
                  controls={
                    <>
                      <ToggleGroup
                        type="single"
                        options={COMPOSITION_GROUP_OPTIONS}
                        value={compGroup}
                        onChange={setCompGroup}
                      />
                      <ToggleGroup
                        type="single"
                        options={COMPOSITION_VIEW_OPTIONS}
                        value={compView}
                        onChange={setCompView}
                      />
                    </>
                  }
                  exportAs="png"
                  exporting={exporting('composition')}
                  onExport={(node) =>
                    png('composition', node, `capital-composition-${compGroup}-${scope.year}-${scope.currency}.png`)
                  }
                >
                  {(summary) => {
                    const { positive, negative } = partitionSlices(summary.composition[compGroup], compGroup);
                    const donutSlices: DonutSlice[] = positive.map((slice) => ({
                      key: slice.key,
                      name: slice.name,
                      color: slice.color,
                      amount: slice.amount,
                      share: slice.percent ?? 0,
                    }));
                    const rankedItems: RankedBarItem[] = positive.map((slice) => ({
                      key: slice.key,
                      name: slice.name,
                      color: slice.color,
                      amount: slice.amount,
                      share: slice.percent ?? 0,
                    }));
                    const positiveTotal = donutSlices.reduce((sum, s) => sum + s.amount, 0);
                    return (
                      <div className="flex flex-col gap-2">
                        {compView === 'donut' ? (
                          <DonutChart slices={donutSlices} total={positiveTotal} currencySymbol={summary.symbol} />
                        ) : (
                          <RankedBarsChart items={rankedItems} currencySymbol={summary.symbol} />
                        )}
                        {negative.length > 0 && (
                          <div className="font-caption flex flex-wrap gap-x-4 gap-y-1 text-text-muted">
                            {negative.map((slice) => (
                              <span key={slice.key}>
                                {slice.name} {withSymbol(formatAmount(slice.amount), summary.symbol)} is not shown
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  }}
                </ReportSection>

                <ReportSection
                  title="Accounts & Cash Balances"
                  data={report.data.accounts}
                  empty={emptyText}
                  minHeight={180}
                  controls={
                    <ToggleGroup
                      type="single"
                      options={ACCOUNT_FILTER_OPTIONS}
                      value={acctFilter}
                      onChange={(next) => {
                        setAcctFilter(next);
                        setExpanded(null);
                      }}
                    />
                  }
                  exportAs="csv"
                  exporting={exporting('accounts')}
                  onExport={handleExportAccountsCsv}
                >
                  {(accounts) =>
                    accountsTable && (
                      <ReportTable
                        columns={accountsColumns}
                        rows={accountsTable.rows}
                        footerRows={accountsTable.footerRows}
                        total={accountsTable.total}
                        rowKey={(row) => row.key}
                        sort={acctSort}
                        onSortChange={setAcctSort}
                        currencySymbol={accounts.symbol}
                        selectedKey={expandedAccountId !== null ? String(expandedAccountId) : null}
                        onRowClick={(row) => {
                          if (!row.source) return;
                          const id = row.source.account_id;
                          setExpanded((current) =>
                            current !== null && current.scope === scopeKey && current.id === id
                              ? null
                              : { scope: scopeKey, id },
                          );
                        }}
                        renderExpanded={(row) => {
                          if (!row.source) return null;
                          const source = row.source;
                          return (
                            <div className="flex flex-col gap-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-body font-semibold text-heading">
                                  {row.institution} — {row.account}
                                </span>
                                <div className="flex items-center gap-4">
                                  {onOpenData && (
                                    <TextButton onClick={() => openAccountInBalances(source.account_id)}>
                                      View in Data → Balances
                                    </TextButton>
                                  )}
                                  <TextButton onClick={() => setExpanded(null)}>Close</TextButton>
                                </div>
                              </div>
                              <ReportTable
                                columns={accountDrilldownColumns()}
                                rows={buildAccountDrilldownRows(source)}
                                rowKey={(item) => item.key}
                                currencySymbol={accounts.symbol}
                              />
                            </div>
                          );
                        }}
                      />
                    )
                  }
                </ReportSection>
              </div>
            ))}

          {tab === 'insights' &&
            (insightsEmpty ? (
              <div className="flex flex-col gap-8 pt-6">
                <div className="flex min-h-60 items-center justify-center">
                  <EmptyState text={emptyText} className="flex-1" />
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-8 pt-6">
                <ReportSection
                  title="Monthly Capital Timeline"
                  data={report.data.timeline}
                  empty={emptyText}
                  minHeight={260}
                  exportAs="png"
                  exporting={exporting('timeline')}
                  onExport={(node) =>
                    png('timeline', node, `capital-monthly-timeline-${scope.year}-${scope.currency}.png`)
                  }
                >
                  {(timeline) => {
                    const points: StackedBarPoint[] = timeline.points.map((point) => ({
                      key: String(point.month),
                      label: SHORT_MONTHS[point.month - 1] ?? String(point.month),
                      values: { investments: point.investments, banks: point.banks, cash: point.cash },
                      total: point.total,
                      partial: point.partial,
                      future: point.future,
                      tooltipRows: point.future
                        ? undefined
                        : [
                            {
                              label: 'Total (before taxes)',
                              value: withSymbol(formatAmount(point.total), timeline.symbol),
                            },
                            {
                              label: 'Investments',
                              value: withSymbol(formatAmount(point.investments), timeline.symbol),
                              color: chartSeriesColors.investments,
                            },
                            {
                              label: 'Banks',
                              value: withSymbol(formatAmount(point.banks), timeline.symbol),
                              color: chartSeriesColors.banks,
                            },
                            {
                              label: 'Cash',
                              value: withSymbol(formatAmount(point.cash), timeline.symbol),
                              color: chartSeriesColors.cash,
                            },
                            ...(point.change !== null
                              ? [{ label: 'Monthly change', value: signedAmount(point.change, timeline.symbol) }]
                              : []),
                          ],
                    }));
                    return <StackedBarChart series={CAPITAL_SERIES} points={points} currencySymbol={timeline.symbol} />;
                  }}
                </ReportSection>

                <ReportSection
                  title="Capital Runway Scenarios"
                  subtitle={
                    runwayData
                      ? `Net passive income: ${withSymbol(formatAmount(runwayData.net_passive_monthly), runwayData.symbol)} / mo`
                      : undefined
                  }
                  data={report.data.runway}
                  empty={emptyText}
                  minHeight={180}
                  controls={
                    <>
                      <ToggleGroup
                        type="single"
                        options={RUNWAY_BASIS_OPTIONS}
                        value={runwayBasis}
                        onChange={setRunwayBasis}
                      />
                      <ToggleGroup
                        type="single"
                        options={RUNWAY_VIEW_OPTIONS}
                        value={runwayView}
                        onChange={setRunwayView}
                      />
                    </>
                  }
                  exportAs={runwayView === 'bars' ? 'png' : 'csv'}
                  exporting={exporting(runwayView === 'bars' ? 'runway-png' : 'runway')}
                  onExport={(node) => {
                    if (runwayView === 'bars') {
                      png(
                        'runway-png',
                        node,
                        `capital-runway-scenarios-${runwayBasis === 'net_worth' ? 'net-worth' : 'liquid-cash'}-${scope.year}-${scope.currency}.png`,
                      );
                    } else {
                      handleExportRunwayCsv();
                    }
                  }}
                >
                  {(runway) => {
                    if (runwayView === 'cards') {
                      return (
                        <div className="grid grid-cols-[repeat(auto-fit,minmax(19rem,1fr))] gap-3">
                          {runway.scenarios.map((s) => {
                            const meta = SCENARIO_META[s.key];
                            return (
                              <RunwayScenarioCard
                                key={s.key}
                                title={meta.title}
                                badge={meta.badge}
                                badgeTone={meta.badgeTone}
                                monthlySpend={s.monthly_spend}
                                currencySymbol={runway.symbol}
                                passiveCoveragePercent={s.passive_coverage_percent}
                                covered={s.covered}
                                withoutPassive={s.without_passive[runwayBasis]}
                                withPassive={s.with_passive[runwayBasis]}
                              />
                            );
                          })}
                        </div>
                      );
                    }
                    if (runwayView === 'table') {
                      return (
                        <ReportTable
                          columns={runwayColumns}
                          rows={runwayTableRows}
                          rowKey={(row) => row.key}
                          currencySymbol={runway.symbol}
                        />
                      );
                    }
                    const barScenarios: RunwayBarScenario[] = runway.scenarios.map((s) => ({
                      key: s.key,
                      title: SCENARIO_META[s.key].title,
                      monthlySpend: s.monthly_spend,
                      covered: s.covered,
                      withoutPassive: s.without_passive[runwayBasis],
                      withPassive: s.with_passive[runwayBasis],
                    }));
                    return <RunwayBarsChart scenarios={barScenarios} currencySymbol={runway.symbol} />;
                  }}
                </ReportSection>

                <ReportSection
                  title="Capital Change Attribution"
                  data={report.data.summary}
                  empty={emptyText}
                  minHeight={260}
                  exportAs="png"
                  exporting={exporting('attribution')}
                  onExport={(node) =>
                    png('attribution', node, `capital-attribution-${scope.year}-${scope.currency}.png`)
                  }
                >
                  {(summary) => {
                    const { attribution, symbol } = summary;
                    const cashFlowColor =
                      attribution.cash_flow >= 0 ? chartSeriesColors.marketGain : chartSeriesColors.marketLoss;
                    const marketPositive = attribution.market_gain >= 0;
                    const marketColor = marketPositive ? chartSeriesColors.marketGain : chartSeriesColors.marketLoss;
                    const steps: WaterfallStep[] = [
                      {
                        key: 'start',
                        label: `Start ${scope.year}`,
                        amount: attribution.start,
                        kind: 'total',
                        color: chartSeriesColors.capitalStart,
                      },
                      {
                        key: 'cash_flow',
                        label: 'Cash Flow',
                        amount: attribution.cash_flow,
                        kind: 'change',
                        color: cashFlowColor,
                        tooltipRows: [
                          {
                            label: 'Change',
                            value: signedAmount(attribution.cash_flow, symbol),
                            color: cashFlowColor,
                          },
                          {
                            label: 'Net Invested',
                            value: signedAmount(attribution.net_invested, symbol),
                          },
                        ],
                      },
                      {
                        key: 'market',
                        label: marketPositive ? 'Market Gain' : 'Market Loss',
                        amount: attribution.market_gain,
                        kind: 'change',
                        color: marketColor,
                      },
                      {
                        key: 'final',
                        label: `Final ${scope.year}`,
                        amount: attribution.final,
                        kind: 'total',
                        color: chartSeriesColors.capitalFinal,
                      },
                    ];
                    return <WaterfallChart steps={steps} currencySymbol={symbol} />;
                  }}
                </ReportSection>
              </div>
            ))}

          {tab === 'history' &&
            (historyEmpty ? (
              <div className="flex flex-col gap-8 pt-6">
                <div className="flex min-h-60 items-center justify-center">
                  <EmptyState text={emptyText} className="flex-1" />
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-8 pt-6">
                <ReportSection
                  title="Capital History"
                  data={report.data.history}
                  empty={emptyText}
                  minHeight={280}
                  exportAs="png"
                  exporting={exporting('history')}
                  onExport={(node) =>
                    png('history', node, `capital-history-${firstYear}-${lastYear}-${scope.currency}.png`)
                  }
                >
                  {(history) => {
                    const points: StackedBarPoint[] = history.items.map((point) => ({
                      key: String(point.year),
                      label: String(point.year),
                      values: { investments: point.investments, banks: point.banks, cash: point.cash },
                      total: point.investments + point.banks + point.cash,
                      partial: point.partial,
                      topLabel:
                        point.net_worth_yoy_percent !== null
                          ? `${point.net_worth_yoy_percent > 0 ? '+' : ''}${formatPercent(point.net_worth_yoy_percent)}`
                          : undefined,
                      topLabelTone:
                        point.net_worth_yoy_percent === null
                          ? 'muted'
                          : point.net_worth_yoy_percent >= 0
                            ? 'success'
                            : 'danger',
                      tooltipRows: [
                        {
                          label: 'Investments',
                          value: withSymbol(formatAmount(point.investments), history.symbol),
                          color: chartSeriesColors.investments,
                        },
                        {
                          label: 'Banks',
                          value: withSymbol(formatAmount(point.banks), history.symbol),
                          color: chartSeriesColors.banks,
                        },
                        {
                          label: 'Cash',
                          value: withSymbol(formatAmount(point.cash), history.symbol),
                          color: chartSeriesColors.cash,
                        },
                        { label: 'Net Worth', value: withSymbol(formatAmount(point.net_worth), history.symbol) },
                      ],
                    }));
                    return (
                      <StackedBarChart
                        series={CAPITAL_SERIES}
                        points={points}
                        currencySymbol={history.symbol}
                        highlightedKey={String(scope.year)}
                      />
                    );
                  }}
                </ReportSection>

                <ReportSection
                  title="Trends"
                  data={report.data.trends}
                  empty={emptyText}
                  minHeight={180}
                  exportAs="png"
                  exporting={exporting('trends')}
                  onExport={(node) =>
                    png('trends', node, `capital-trends-${firstYear}-${lastYear}-${scope.currency}.png`)
                  }
                >
                  {(trends) => {
                    const items: CategorySparklineItem[] = trends.rows.map((row) => {
                      const meta = TREND_META[row.key];
                      const { first, latest } = sparklineEndpoints(row.points, scope.year);
                      return {
                        key: row.key,
                        name: meta.name,
                        color: meta.color,
                        points: row.points,
                        growthPercent: row.growth_percent,
                        favorable: meta.favorable,
                        firstYear: first.year,
                        firstAmount: first.amount,
                        latestYear: latest.year,
                        latestAmount: latest.amount,
                      };
                    });
                    return <CategorySparklineGrid items={items} currencySymbol={trends.symbol} />;
                  }}
                </ReportSection>
              </div>
            ))}
        </Tabs>
      </div>
      {alert}
    </ReportPage>
  );
}
