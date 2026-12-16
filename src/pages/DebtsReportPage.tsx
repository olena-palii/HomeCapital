import { useRef, useState } from 'react';
import { History, LayoutDashboard, Lightbulb } from 'lucide-react';
import { ToggleGroup } from '../components/base';
import type { Tab } from '../components/base';
import {
  CategorySparklineGrid,
  KpiMetricCard,
  KpiSplitCard,
  KpiStrip,
  ReportSection,
  ReportTable,
  StackedBarChart,
  reportCsv,
} from '../components/reports';
import type { KpiSplitBar, StackedBarPoint, StackedBarSeries } from '../components/reports';
import { formatAmount, formatDate, withSymbol } from '../format/formatters';
import { chartSeriesColors } from '../styles/chart-colors';
import { directionViews } from './shared/debt-views';
import type { DebtDirection } from './shared/debt-views';
import {
  DIRECTION_COLORS,
  closedDebtColumns,
  debtCostColumns,
  debtCostLineColumns,
  debtCostRows,
  debtHistoryColumns,
  openDebtColumns,
} from './reports/debt-columns';
import type { DebtCostTableRow, DebtHistoryRow } from './reports/debt-columns';
import type { ReportLink, ReportView } from './reports/links';
import { SHORT_MONTHS, findScrollContainer, shownOf, trendItems } from './reports/report-helpers';
import type { ReportScope } from './reports/useReport';
import { ReportFrame } from './reports/ReportFrame';
import { useReportExport } from './reports/useReportExport';
import { mapResult, useYearReport } from './reports/useYearReport';
import type { YearRequest } from './reports/useYearReport';
import type {
  DebtHistoryPoint,
  DebtListReport,
  DebtListRow,
  DebtSummaryReport,
  DebtTimelineReport,
  DebtTrendKey,
  DebtTrends,
} from '@services';

type ReportTab = 'overview' | 'insights' | 'history';

export type DebtsReportPageProps = {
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

const DIRECTION_OPTIONS: readonly { value: DebtDirection; label: string }[] = [
  { value: 'borrowed', label: 'Borrowed' },
  { value: 'lent', label: 'Lent' },
];

const TREND_META: Record<DebtTrendKey, { name: string; color: string; favorable: 'up' | 'down' }> = {
  you_owe: { name: 'You Owe', color: chartSeriesColors.borrowed, favorable: 'down' },
  borrowed: { name: 'Borrowed', color: chartSeriesColors.borrowed, favorable: 'down' },
  owed_to_you: { name: 'Owed to You', color: chartSeriesColors.lent, favorable: 'down' },
  lent: { name: 'Lent', color: chartSeriesColors.lent, favorable: 'down' },
};

/** The one series of the charts: what a direction owes at the end of a month or a year. */
const restSeries = (direction: DebtDirection): StackedBarSeries[] => [
  { key: 'rest', name: direction === 'borrowed' ? 'You Owe' : 'Owed to You', color: DIRECTION_COLORS[direction] },
];

const isProgressEmpty = (progress: DebtSummaryReport['progress']['borrowed']) =>
  progress.owed === 0 && progress.from_before === 0 && progress.new === 0;

function isSummaryEmpty(summary: DebtSummaryReport): boolean {
  const { closed, open } = summary.spotlight;
  return (
    isProgressEmpty(summary.progress.borrowed) &&
    isProgressEmpty(summary.progress.lent) &&
    [closed.borrowed, closed.lent, open.borrowed, open.lent].every((row) => row.count === 0)
  );
}

const isListEmpty = (list: DebtListReport) => list.rows.length === 0;

function isTimelineEmpty(timeline: DebtTimelineReport): boolean {
  return timeline.points.every((point) =>
    (['borrowed', 'lent'] as const).every(
      (direction) => point[direction].rest === 0 && point[direction].new === 0 && point[direction].repaid === 0,
    ),
  );
}

function isHistoryEmpty(points: DebtHistoryPoint[]): boolean {
  return points.every((point) =>
    (['borrowed', 'lent'] as const).every(
      (direction) =>
        point[direction].rest === 0 &&
        point[direction].new === 0 &&
        point[direction].repaid === 0 &&
        point[direction].difference === 0,
    ),
  );
}

const isTrendsEmpty = (trends: DebtTrends) => trends.rows.every((row) => row.points.every((p) => p.amount === 0));

/** Reports -> Debts Report. */
export function DebtsReportPage({ scope, onOpenData, onOpenCurrencies }: DebtsReportPageProps) {
  const [tab, setTab] = useState<ReportTab>('overview');
  const [timelineSide, setTimelineSide] = useState<DebtDirection>('borrowed');
  const [historySide, setHistorySide] = useState<DebtDirection>('borrowed');
  const [expandedCost, setExpandedCost] = useState<string | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const { pngOf, csvOf, alert } = useReportExport();

  /** The options of History and Trends: the period of the last year only when it ends before December 31. */
  const historyOptions = ({ range, latestPeriod, partialYear }: YearRequest) => ({
    currency: scope.currency,
    ...range,
    ...(partialYear !== null && { current_period: latestPeriod }),
  });

  const report = useYearReport(scope, {
    summary: {
      load: (request) => window.api.debtReports.summary(request.yearOptions),
      isEmpty: isSummaryEmpty,
    },
    open: { load: (request) => window.api.debtReports.openDebts(request.yearOptions), isEmpty: isListEmpty },
    closed: { load: (request) => window.api.debtReports.closedDebts(request.yearOptions), isEmpty: isListEmpty },
    timeline: {
      load: (request) => window.api.debtReports.monthlyTimeline(request.yearOptions),
      isEmpty: isTimelineEmpty,
    },
    history: {
      load: async (request) =>
        mapResult(await window.api.debtReports.history(historyOptions(request)), (items) => ({ items })),
      isEmpty: (data: { items: DebtHistoryPoint[] }) => isHistoryEmpty(data.items),
    },
    trends: {
      load: (request) => window.api.debtReports.trends(historyOptions(request)),
      isEmpty: isTrendsEmpty,
    },
  });

  const summaryData = shownOf(report.data.summary);
  const openData = shownOf(report.data.open);
  const closedData = shownOf(report.data.closed);
  // The Lent parts are shown only while a Lent debt has a figure in the period.
  const hasLent = summaryData?.has_lent ?? false;
  const shownTimelineSide = hasLent ? timelineSide : 'borrowed';
  const shownHistorySide = hasLent ? historySide : 'borrowed';

  const unconvertedParts = [summaryData?.unconverted, openData?.unconverted, closedData?.unconverted];
  const unconvertedCount = Math.max(0, ...unconvertedParts.map((part) => part?.count ?? 0));
  const unconverted =
    unconvertedCount > 0
      ? {
          count: unconvertedCount,
          currencies: [...new Set(unconvertedParts.flatMap((part) => part?.currencies ?? []))].sort((a, b) =>
            a.localeCompare(b),
          ),
          noun: 'debt',
          onOpenCurrencies,
        }
      : undefined;

  /** Opens a debt of Open Debts or Closed Debts on Data → Debts, with its details. */
  const openDebt = (row: DebtListRow) => {
    if (!onOpenData) return;
    const scrollTop = pageRef.current ? (findScrollContainer(pageRef.current)?.scrollTop ?? 0) : 0;
    onOpenData({ page: 'data/debts', filters: {}, details: row.id }, { scrollTop });
  };

  const currency = summaryData?.currency ?? scope.currency;
  const openColumns = openDebtColumns(currency);
  const closedColumns = closedDebtColumns(currency);
  const costColumns = debtCostColumns(currency);
  const historyColumns = debtHistoryColumns(currency, shownHistorySide);
  const costRows = summaryData ? debtCostRows(summaryData.spotlight, hasLent) : [];

  const overviewEmpty =
    report.data.summary.status === 'empty' &&
    report.data.open.status === 'empty' &&
    report.data.closed.status === 'empty';
  const insightsEmpty = report.data.summary.status === 'empty' && report.data.timeline.status === 'empty';
  const historyEmpty = report.data.history.status === 'empty' && report.data.trends.status === 'empty';

  const emptyText = `No data available for ${scope.year}`;
  const firstYear = report.years?.range.from ?? scope.year;
  const lastYear = report.years?.range.to ?? scope.year;
  const displayPeriod = summaryData?.period ?? report.years?.period;
  const directions: DebtDirection[] = hasLent ? ['borrowed', 'lent'] : ['borrowed'];
  const sideToggle = (value: DebtDirection, onChange: (next: DebtDirection) => void) =>
    hasLent ? <ToggleGroup type="single" options={DIRECTION_OPTIONS} value={value} onChange={onChange} /> : undefined;

  /** What a direction had to repay in the year: the rest from the year before and the new debts. */
  const progressNote = (direction: DebtDirection) =>
    summaryData && (
      <span className="font-caption text-text-muted tabular-nums">
        {withSymbol(formatAmount(summaryData.progress[direction].from_before), summaryData.symbol)} from{' '}
        {scope.year - 1} + {withSymbol(formatAmount(summaryData.progress[direction].new), summaryData.symbol)} new
      </span>
    );

  return (
    <ReportFrame
      title="Debts Report"
      report={report}
      onRefresh={report.refresh}
      periodBar={
        displayPeriod && {
          period: `${formatDate(displayPeriod.from)} – ${formatDate(displayPeriod.to)}`,
          unconverted,
        }
      }
      tabsLabel="Debts report sections"
      tabs={REPORT_TABS}
      tab={tab}
      onTabChange={setTab}
      emptyTabs={{ overview: overviewEmpty, insights: insightsEmpty, history: historyEmpty }}
      emptyText={emptyText}
      exportAlert={alert}
      rootRef={pageRef}
    >
      {tab === 'overview' && !overviewEmpty && (
        <>
          {summaryData && (
            <KpiStrip>
              <KpiMetricCard
                title="You Owe"
                amount={summaryData.you_owe}
                currencySymbol={summaryData.symbol}
                footerLeft={progressNote('borrowed')}
              />
              {hasLent && (
                <KpiMetricCard
                  title="Owed to You"
                  amount={summaryData.owed_to_you}
                  currencySymbol={summaryData.symbol}
                  badge="Not in capital"
                  footerLeft={progressNote('lent')}
                />
              )}
              <KpiSplitCard
                title="Debt Progress"
                span={2}
                currencySymbol={summaryData.symbol}
                bars={directions.map((direction): KpiSplitBar => ({
                  ariaLabel: `${directionViews[direction].label} Debt Progress`,
                  leftLabel: `${directionViews[direction].label} Repaid`,
                  leftAmount: summaryData.progress[direction].repaid,
                  leftPercent: summaryData.progress[direction].repaid_percent,
                  leftColor: DIRECTION_COLORS[direction],
                  rightLabel: 'Left',
                  rightAmount: summaryData.progress[direction].left,
                  rightColor: chartSeriesColors.debtLeft,
                }))}
              />
            </KpiStrip>
          )}

          <ReportSection
            title="Open Debts"
            subtitle={displayPeriod ? `Open on ${formatDate(displayPeriod.to)}` : undefined}
            data={report.data.open}
            empty={emptyText}
            minHeight={160}
            {...csvOf('open', `debts-open-${scope.year}.csv`, () =>
              openData ? reportCsv(openColumns, openData.rows) : null,
            )}
          >
            {(open) => (
              <ReportTable
                columns={openColumns}
                rows={open.rows}
                rowKey={(row) => String(row.id)}
                onRowClick={openDebt}
                currencySymbol={open.symbol}
              />
            )}
          </ReportSection>

          <ReportSection
            title="Closed Debts"
            data={report.data.closed}
            empty={`No debts closed in ${scope.year}`}
            minHeight={160}
            {...csvOf('closed', `debts-closed-${scope.year}.csv`, () =>
              closedData ? reportCsv(closedColumns, closedData.rows) : null,
            )}
          >
            {(closed) => (
              <ReportTable
                columns={closedColumns}
                rows={closed.rows}
                rowKey={(row) => String(row.id)}
                onRowClick={openDebt}
                currencySymbol={closed.symbol}
              />
            )}
          </ReportSection>
        </>
      )}

      {tab === 'insights' && !insightsEmpty && (
        <>
          <ReportSection
            title="Monthly Debts Timeline"
            subtitle={`What ${shownTimelineSide === 'borrowed' ? 'you owe' : 'is owed to you'} at the end of each month`}
            data={report.data.timeline}
            empty={emptyText}
            minHeight={260}
            controls={sideToggle(timelineSide, setTimelineSide)}
            {...pngOf('timeline', `debts-monthly-timeline-${shownTimelineSide}-${scope.year}-${scope.currency}.png`)}
          >
            {(timeline) => {
              const points: StackedBarPoint[] = timeline.points.map((point) => {
                const flow = point[shownTimelineSide];
                return {
                  key: String(point.month),
                  label: SHORT_MONTHS[point.month - 1] ?? String(point.month),
                  values: { rest: flow.rest },
                  total: flow.rest,
                  partial: point.partial,
                  future: point.future,
                  tooltipRows: point.future
                    ? undefined
                    : [
                        { label: 'Rest', value: withSymbol(formatAmount(flow.rest), timeline.symbol) },
                        { label: 'New', value: withSymbol(formatAmount(flow.new), timeline.symbol) },
                        { label: 'Repaid', value: withSymbol(formatAmount(flow.repaid), timeline.symbol) },
                      ],
                };
              });
              return (
                <StackedBarChart
                  series={restSeries(shownTimelineSide)}
                  points={points}
                  currencySymbol={timeline.symbol}
                />
              );
            }}
          </ReportSection>

          {costRows.length > 0 && (
            <ReportSection
              title="Debt Cost Spotlight"
              subtitle="What the debts cost, earned, or forgave: To Repay less Amount"
              data={report.data.summary}
              empty={emptyText}
              minHeight={120}
              {...csvOf('spotlight', `debts-cost-${scope.year}.csv`, () => reportCsv(costColumns, costRows))}
            >
              {(summary) => (
                <ReportTable<DebtCostTableRow>
                  columns={costColumns}
                  rows={costRows}
                  rowKey={(row) => row.key}
                  currencySymbol={summary.symbol}
                  selectedKey={expandedCost}
                  onRowClick={(row) =>
                    row.debts.length > 0 && setExpandedCost((current) => (current === row.key ? null : row.key))
                  }
                  renderExpanded={(row) =>
                    row.debts.length > 0 ? (
                      <ReportTable
                        columns={debtCostLineColumns(row.direction)}
                        rows={row.debts}
                        rowKey={(line) => String(line.id)}
                        currencySymbol={summary.symbol}
                      />
                    ) : null
                  }
                />
              )}
            </ReportSection>
          )}
        </>
      )}

      {tab === 'history' && !historyEmpty && (
        <>
          <ReportSection
            title="Debts History"
            data={report.data.history}
            empty={emptyText}
            minHeight={280}
            controls={sideToggle(historySide, setHistorySide)}
            {...csvOf('history', `debts-history-${shownHistorySide}-${firstYear}-${lastYear}.csv`, () => {
              const history = shownOf(report.data.history);
              return history ? reportCsv(historyColumns, historyRows(history.items, shownHistorySide)) : null;
            })}
          >
            {(history) => {
              const rows = historyRows(history.items, shownHistorySide);
              const points: StackedBarPoint[] = rows.map((row) => ({
                key: row.key,
                label: row.key,
                values: { rest: row.rest },
                total: row.rest,
                partial: row.partial,
                tooltipRows: [
                  { label: 'Owed at End', value: withSymbol(formatAmount(row.rest), history.symbol) },
                  { label: 'New', value: withSymbol(formatAmount(row.new), history.symbol) },
                  { label: 'Repaid', value: withSymbol(formatAmount(row.repaid), history.symbol) },
                ],
              }));
              return (
                <div className="flex flex-col gap-4">
                  <StackedBarChart
                    series={restSeries(shownHistorySide)}
                    points={points}
                    currencySymbol={history.symbol}
                    highlightedKey={String(scope.year)}
                  />
                  <ReportTable
                    columns={historyColumns}
                    rows={rows}
                    rowKey={(row) => row.key}
                    currencySymbol={history.symbol}
                  />
                </div>
              );
            }}
          </ReportSection>

          <ReportSection
            title="Trends"
            data={report.data.trends}
            empty={emptyText}
            minHeight={180}
            {...pngOf('trends', `debts-trends-${firstYear}-${lastYear}-${scope.currency}.png`)}
          >
            {(trends) => (
              <CategorySparklineGrid
                items={trendItems(trends.rows, (key) => TREND_META[key], scope.year)}
                currencySymbol={trends.symbol}
              />
            )}
          </ReportSection>
        </>
      )}
    </ReportFrame>
  );
}

/** The years of the history of one direction, oldest first. */
function historyRows(points: DebtHistoryPoint[], direction: DebtDirection): DebtHistoryRow[] {
  return points.map((point) => ({
    key: String(point.year),
    year: point.year,
    partial: point.partial,
    ...point[direction],
  }));
}
