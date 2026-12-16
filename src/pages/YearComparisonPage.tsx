import { useCallback, useEffect, useState } from 'react';
import { ArrowDownUp, Landmark, Receipt } from 'lucide-react';
import { MessageBox, Tabs, ToggleGroup } from '../components/base';
import type { Tab } from '../components/base';
import {
  ComparisonBar,
  ComparisonCard,
  KpiStrip,
  PairedBarsChart,
  ReportPage,
  ReportSection,
  ReportTable,
  ShareShiftChart,
  formatRunway,
  formatRunwayDelta,
  reportCsv,
} from '../components/reports';
import type { PairedBarGroup, ReportData, ShareShiftPart } from '../components/reports';
import { agree, formatDate } from '../format/formatters';
import { chartFallbackPalette, chartSeriesColors } from '../styles/chart-colors';
import type {
  CapitalComparison,
  CashFlowComparison,
  CashFlowComparisonKey,
  CashFlowComparisonRow,
  ComparisonIndicator,
  ComparisonReport,
  DateRange,
  PortfolioWarnings,
  UnconvertedSummary,
} from '@services';
import { useDataChanged } from './shared/useDataChanged';
import {
  CAPITAL_TYPE_COLORS,
  CASH_FLOW_COLORS,
  CASH_FLOW_LABELS,
  CASH_FLOW_SHARE_COLORS,
  CASH_FLOW_SHARE_LABELS,
  capitalTableColumns,
  cashFlowAmountColumns,
  cashFlowShareColumns,
  expenseAmountColumns,
  expenseShareColumns,
} from './reports/comparison-columns';
import type {
  CapitalGroup,
  CapitalTableRow,
  CapitalView,
  CashFlowMode,
  ExpenseComparisonMode,
} from './reports/comparison-columns';
import { shownOf } from './reports/report-helpers';
import { useReport } from './reports/useReport';
import type { ComparisonScope } from './reports/useReport';
import { useReportExport } from './reports/useReportExport';
import { comparisonYears } from './reports/years';

type ComparisonTab = 'cash_flow' | 'capital' | 'expenses';

export type YearComparisonPageProps = {
  /** The two years of the header and the currency. */
  scope: ComparisonScope;
  onOpenCurrencies?: () => void;
};

/** What a tab gives the comparison bar of the page: the two periods and its own warnings. */
type BarInfo = {
  first: DateRange;
  second: DateRange;
  /** The records without a rate of each side; a tab without them gives none. */
  unconverted?: { first: UnconvertedSummary; second: UnconvertedSummary };
  /** The lines of the portfolio warnings. */
  warnings?: string[];
};

const TABS: Tab<ComparisonTab>[] = [
  { value: 'cash_flow', label: 'Cash Flow', icon: ArrowDownUp },
  { value: 'capital', label: 'Capital', icon: Landmark },
  { value: 'expenses', label: 'Expenses', icon: Receipt },
];

/** The subtitle of the chart section of a tab in each of its modes, for the two years of the header. */
type Subtitle = (yearA: number, yearB: number) => string;

const CASH_FLOW_SUBTITLES: Record<CashFlowMode, Subtitle> = {
  total: (a, b) => `Change from ${a} to ${b}`,
  share: () => 'Shares of gross income',
};

const CAPITAL_SUBTITLES: Record<CapitalView, Record<CapitalGroup, Subtitle>> = {
  paired: {
    type: (a, b) => `Change from ${a} to ${b}, grouped by type`,
    currency: (a, b) => `Change from ${a} to ${b}, grouped by currency`,
  },
  share: {
    type: () => 'Shares of capital, grouped by type',
    currency: () => 'Shares of capital, grouped by currency',
  },
};

const EXPENSES_SUBTITLES: Record<ExpenseComparisonMode, Subtitle> = {
  total: () => 'Top 10 categories by change',
  share: () => 'Shares of all expenses',
};

const CHART_KEYS: readonly CashFlowComparisonKey[] = ['gross_income', 'taxes', 'fees', 'expenses', 'net_invested'];

function formatPeriod(range: DateRange): string {
  return `${formatDate(range.from)} – ${formatDate(range.to)}`;
}

/** What the portfolio of a year could not work out, one line per kind, each naming the year. */
function portfolioWarningLines(year: number, warnings: PortfolioWarnings): string[] {
  const lines: string[] = [];
  if (warnings.oversold.length > 0) {
    lines.push(`${year}: Sold more than held: ${warnings.oversold.map((item) => item.ticker).join(', ')}`);
  }
  if (warnings.missing_prices.length > 0) {
    const n = warnings.missing_prices.length;
    lines.push(
      `${year}: ${n} ${agree('stock', n)} without a price: ${warnings.missing_prices.map((item) => item.ticker).join(', ')}`,
    );
  }
  return lines;
}

function indicatorPercent(ind: ComparisonIndicator): number | null {
  return ind.first > 0 ? ind.diff_percent : null;
}

/** Year Comparison page with Cash Flow, Capital, and Expenses tabs. */
export function YearComparisonPage({ scope, onOpenCurrencies }: YearComparisonPageProps) {
  const [tab, setTab] = useState<ComparisonTab>('cash_flow');
  const [refreshCount, setRefreshCount] = useState(0);
  const { stale, clear } = useDataChanged([scope.a, scope.b, scope.currency]);
  const exporter = useReportExport();

  const scopeKey = `${scope.a}-${scope.b}-${scope.currency}-${refreshCount}`;
  const [opened, setOpened] = useState<{ key: string; tabs: ReadonlySet<ComparisonTab> }>({
    key: scopeKey,
    tabs: new Set(['cash_flow']),
  });

  // True once a tab has answered its first call: the page then shows its sections and never hides them again.
  const [answered, setAnswered] = useState(false);
  const handleAnswered = useCallback(() => setAnswered(true), []);
  // What each open tab last gave the bar.
  const [bars, setBars] = useState<Partial<Record<ComparisonTab, BarInfo>>>({});
  const handleBar = useCallback(
    (of: ComparisonTab, info: BarInfo) => setBars((current) => ({ ...current, [of]: info })),
    [],
  );

  if (opened.key !== scopeKey) {
    setOpened({ key: scopeKey, tabs: new Set([tab]) });
    // The tab in sight keeps its bar while it reloads; the other tabs are asked again when opened.
    setBars((current) => (current[tab] ? { [tab]: current[tab] } : {}));
  }

  // The periods are the same for every tab, so a tab that has not answered yet keeps those of another one.
  const ownBar = bars[tab];
  const periodsBar = ownBar ?? Object.values(bars)[0];
  const warningLines = ownBar?.warnings ?? [];

  const activeTabs = opened.key === scopeKey ? opened.tabs : new Set([tab]);

  const handleTabChange = (next: string) => {
    const nextTab = next as ComparisonTab;
    setTab(nextTab);
    if (!activeTabs.has(nextTab)) {
      const updated = new Set(activeTabs);
      updated.add(nextTab);
      setOpened({ key: scopeKey, tabs: updated });
    }
  };

  const handleRefresh = () => {
    setRefreshCount((c) => c + 1);
    clear();
  };

  return (
    <ReportPage title="Year Comparison" stale={stale} firstLoad={!answered} onRefresh={handleRefresh}>
      <div className="flex flex-col gap-4">
        {periodsBar && (
          <ComparisonBar
            first={{ year: scope.a, period: formatPeriod(periodsBar.first), unconverted: ownBar?.unconverted?.first }}
            second={{
              year: scope.b,
              period: formatPeriod(periodsBar.second),
              unconverted: ownBar?.unconverted?.second,
            }}
            currency={scope.currency}
            onOpenCurrencies={onOpenCurrencies}
            extra={
              warningLines.length > 0 ? (
                <MessageBox kind="warning">
                  <div className="flex flex-col gap-1">
                    {warningLines.map((line) => (
                      <span key={line}>{line}</span>
                    ))}
                  </div>
                </MessageBox>
              ) : undefined
            }
          />
        )}

        <Tabs
          label="Year comparison sections"
          tabs={TABS}
          value={tab}
          onChange={handleTabChange}
          listClassName="min-w-fit"
        >
          <div className="flex flex-col gap-8 pt-6">
            {activeTabs.has('cash_flow') && (
              <CashFlowTab
                active={tab === 'cash_flow'}
                scope={scope}
                refreshCount={refreshCount}
                exporter={exporter}
                onAnswered={handleAnswered}
                onBar={handleBar}
              />
            )}

            {activeTabs.has('capital') && (
              <CapitalTab
                active={tab === 'capital'}
                scope={scope}
                refreshCount={refreshCount}
                exporter={exporter}
                onAnswered={handleAnswered}
                onBar={handleBar}
              />
            )}

            {activeTabs.has('expenses') && (
              <ExpensesTab
                active={tab === 'expenses'}
                scope={scope}
                refreshCount={refreshCount}
                exporter={exporter}
                onAnswered={handleAnswered}
                onBar={handleBar}
              />
            )}
          </div>
        </Tabs>
      </div>
      {exporter.alert}
    </ReportPage>
  );
}

type TabProps = {
  active: boolean;
  scope: ComparisonScope;
  refreshCount: number;
  exporter: ReturnType<typeof useReportExport>;
  /** Called once the first call of the tab has answered. */
  onAnswered: () => void;
  /** Called with what the tab gives the comparison bar, each time its data changes. */
  onBar: (tab: ComparisonTab, info: BarInfo) => void;
};

/** Tells the page that the first call of a tab has answered, and what the tab gives the comparison bar. */
function useTabReport(
  tab: ComparisonTab,
  firstLoad: boolean,
  info: BarInfo | undefined,
  { onAnswered, onBar }: Pick<TabProps, 'onAnswered' | 'onBar'>,
) {
  useEffect(() => {
    if (!firstLoad) onAnswered();
  }, [firstLoad, onAnswered]);
  // `info` is built anew on every render: its data is what changes.
  const key = JSON.stringify(info);
  useEffect(() => {
    if (key !== undefined) onBar(tab, JSON.parse(key) as BarInfo);
  }, [tab, key, onBar]);
}

function CashFlowTab({ active, scope, refreshCount, exporter, onAnswered, onBar }: TabProps) {
  const [mode, setMode] = useState<CashFlowMode>('total');

  const report = useReport<{ cashFlow: CashFlowComparison }>([scope.a, scope.b, scope.currency, refreshCount], {
    cashFlow: {
      load: async () => {
        const { first, second } = await comparisonYears(scope.a, scope.b);
        return window.api.comparisonReports.cashFlow({ first, second, currency: scope.currency });
      },
      isEmpty: (d) => d.rows.every((r) => r.first === 0 && r.second === 0),
    },
  });

  const shown = shownOf(report.data.cashFlow);
  useTabReport(
    'cash_flow',
    report.firstLoad,
    shown && { first: shown.first, second: shown.second, unconverted: shown.unconverted },
    { onAnswered, onBar },
  );
  const byKey = new Map<CashFlowComparisonKey, CashFlowComparisonRow>((shown?.rows ?? []).map((row) => [row.key, row]));

  const indicatorKeys: CashFlowComparisonKey[] = ['gross_income', 'expenses', 'net_savings', 'net_invested'];
  const chartGroups: PairedBarGroup[] = CHART_KEYS.flatMap((key) => {
    const row = byKey.get(key);
    if (!row) return [];
    const valueA = row.first;
    const valueB = row.second;
    const ch = row.change;
    return [
      {
        key,
        label: CASH_FLOW_LABELS[key],
        color: CASH_FLOW_COLORS[key],
        valueA,
        valueB,
        diff: ch.amount,
        percent: ch.percent,
        favorable: key === 'taxes' || key === 'fees' || key === 'expenses' ? 'down' : 'up',
      },
    ];
  });

  const shareParts: ShareShiftPart[] = (shown?.shares ?? []).map((s) => ({
    key: s.key,
    name: CASH_FLOW_SHARE_LABELS[s.key],
    color: CASH_FLOW_SHARE_COLORS[s.key],
    shareA: s.first_share ?? 0,
    shareB: s.second_share ?? 0,
    shift: s.share_shift,
  }));
  const hasShares = (shown?.shares ?? []).some((s) => s.first_share !== null || s.second_share !== null);

  const tableRows = (shown?.rows ?? []).filter((r) => r.key !== 'net_savings');
  const netSavingsRow = byKey.get('net_savings');
  const amountColumns = cashFlowAmountColumns(scope.a, scope.b, scope.currency);
  const shareColumns = cashFlowShareColumns(scope.a, scope.b);

  const chartData: ReportData<CashFlowComparison> =
    mode === 'share' && report.data.cashFlow.status === 'ready' && !hasShares
      ? { status: 'empty' }
      : report.data.cashFlow;

  const isLoadingFirst = report.data.cashFlow.status === 'loading' && !shown;
  if (!active) return null;

  return (
    <>
      {!isLoadingFirst && shown && (
        <KpiStrip>
          {indicatorKeys.map((key) => {
            const row = byKey.get(key);
            if (!row) return null;
            return (
              <ComparisonCard
                key={key}
                title={CASH_FLOW_LABELS[key]}
                yearA={scope.a}
                yearB={scope.b}
                valueA={row.first}
                valueB={row.second}
                diff={row.change.amount}
                percent={row.change.percent}
                currencySymbol={scope.currencySymbol}
                favorable={key === 'expenses' ? 'down' : 'up'}
              />
            );
          })}
        </KpiStrip>
      )}

      <ReportSection
        title="Cash Flow Comparison"
        subtitle={CASH_FLOW_SUBTITLES[mode](scope.a, scope.b)}
        data={chartData}
        minHeight={280}
        empty="No cash flow data available for the selected years"
        controls={
          <ToggleGroup
            type="single"
            value={mode}
            onChange={(v) => setMode(v)}
            options={[
              { value: 'total', label: 'Amounts' },
              { value: 'share', label: 'Shares' },
            ]}
          />
        }
        {...exporter.pngOf('cf-chart', `cash-flow-comparison-${mode}-${scope.a}-vs-${scope.b}-${scope.currency}.png`)}
      >
        {() =>
          mode === 'share' ? (
            <ShareShiftChart yearA={scope.a} yearB={scope.b} parts={shareParts} />
          ) : (
            <PairedBarsChart
              yearA={scope.a}
              yearB={scope.b}
              groups={chartGroups}
              currencySymbol={scope.currencySymbol}
            />
          )
        }
      </ReportSection>

      <ReportSection
        title="Detailed Comparison Table"
        data={chartData}
        minHeight={240}
        empty="No cash flow data available for the selected years"
        exportAs="csv"
        exporting={exporter.exporting('cf-table')}
        onExport={() => {
          const fileName = `cash-flow-comparison-${mode}-${scope.a}-vs-${scope.b}.csv`;
          if (mode === 'share') {
            exporter.csv('cf-table', fileName, reportCsv(shareColumns, shown?.shares ?? []));
          } else if (netSavingsRow) {
            exporter.csv('cf-table', fileName, reportCsv(amountColumns, tableRows, netSavingsRow));
          }
        }}
      >
        {() =>
          mode === 'share' ? (
            <ReportTable columns={shareColumns} rows={shown?.shares ?? []} rowKey={(r) => r.key} />
          ) : (
            <ReportTable
              columns={amountColumns}
              rows={tableRows}
              total={netSavingsRow}
              rowKey={(r) => r.key}
              currencySymbol={scope.currencySymbol}
            />
          )
        }
      </ReportSection>
    </>
  );
}

function CapitalTab({ active, scope, refreshCount, exporter, onAnswered, onBar }: TabProps) {
  const [group, setGroup] = useState<CapitalGroup>('type');
  const [view, setView] = useState<CapitalView>('paired');

  const report = useReport<{ capital: CapitalComparison }>([scope.a, scope.b, scope.currency, refreshCount], {
    capital: {
      load: async () => {
        const { first, second } = await comparisonYears(scope.a, scope.b);
        return window.api.comparisonReports.capital({ first, second, currency: scope.currency });
      },
      isEmpty: (d) =>
        d.net_worth.first === 0 && d.net_worth.second === 0 && d.by_type.every((r) => r.first === 0 && r.second === 0),
    },
  });

  const shown = shownOf(report.data.capital);
  useTabReport(
    'capital',
    report.firstLoad,
    shown && {
      first: shown.first.period,
      second: shown.second.period,
      unconverted: shown.unconverted,
      warnings: [
        ...portfolioWarningLines(scope.a, shown.warnings.first),
        ...portfolioWarningLines(scope.b, shown.warnings.second),
      ],
    },
    { onAnswered, onBar },
  );

  const rawRows = shown ? (group === 'type' ? shown.by_type : shown.by_currency) : [];
  const chartRows: CapitalTableRow[] = rawRows.map((r, index) => ({
    ...r,
    color:
      group === 'type'
        ? (CAPITAL_TYPE_COLORS[r.key] ?? chartFallbackPalette[index % chartFallbackPalette.length])
        : chartFallbackPalette[index % chartFallbackPalette.length],
  }));

  const chartGroups: PairedBarGroup[] = chartRows.map((r) => ({
    key: r.key,
    label: r.name,
    color: r.color,
    valueA: r.first,
    valueB: r.second,
    diff: r.change.amount,
    percent: r.change.percent,
    favorable: 'up',
  }));

  const shareParts: ShareShiftPart[] = chartRows.map((r) => ({
    key: r.key,
    name: r.name,
    color: r.color ?? chartSeriesColors.other,
    shareA: r.first_share ?? 0,
    shareB: r.second_share ?? 0,
    shift: r.share_shift,
  }));
  const hasShares = chartRows.some((r) => r.first_share !== null || r.second_share !== null);

  const taxesDueRow: CapitalTableRow | undefined =
    group === 'type' && shown
      ? {
          key: 'taxes_due',
          name: 'Taxes Due',
          first: shown.taxes_due.first > 0 ? -shown.taxes_due.first : shown.taxes_due.first,
          second: shown.taxes_due.second > 0 ? -shown.taxes_due.second : shown.taxes_due.second,
          change: shown.taxes_due.change,
          first_share: null,
          second_share: null,
          share_shift: null,
          color: CAPITAL_TYPE_COLORS.taxes_due,
        }
      : undefined;

  // What the Borrowed debts owe takes off the capital as the taxes due do: a row of its own while a side owes.
  const debtsRow: CapitalTableRow | undefined =
    group === 'type' && shown && (shown.debts.first !== 0 || shown.debts.second !== 0)
      ? {
          key: 'debts',
          name: 'Debts',
          first: shown.debts.first > 0 ? -shown.debts.first : shown.debts.first,
          second: shown.debts.second > 0 ? -shown.debts.second : shown.debts.second,
          change: shown.debts.change,
          first_share: null,
          second_share: null,
          share_shift: null,
          color: CAPITAL_TYPE_COLORS.debts,
        }
      : undefined;
  const deductionRows = [taxesDueRow, debtsRow].filter((row): row is CapitalTableRow => row !== undefined);

  const netWorthRow: CapitalTableRow | undefined = shown
    ? {
        key: 'net_worth',
        name: 'Net Worth',
        first: shown.net_worth.first,
        second: shown.net_worth.second,
        change: shown.net_worth.change,
        first_share: null,
        second_share: null,
        share_shift: null,
        color: null,
      }
    : undefined;

  const columns = capitalTableColumns(scope.a, scope.b, scope.currency);
  const chartData: ReportData<CapitalComparison> =
    view === 'share' && report.data.capital.status === 'ready' && !hasShares
      ? { status: 'empty' }
      : report.data.capital;

  const isLoadingFirst = report.data.capital.status === 'loading' && !shown;
  if (!active) return null;

  return (
    <>
      {!isLoadingFirst && shown && (
        <KpiStrip>
          <ComparisonCard
            title="Net Worth"
            yearA={scope.a}
            yearB={scope.b}
            valueA={shown.net_worth.first}
            valueB={shown.net_worth.second}
            diff={shown.net_worth.change.amount}
            percent={shown.net_worth.change.percent}
            currencySymbol={scope.currencySymbol}
            favorable="up"
          />
          <ComparisonCard
            title="Liquid Cash"
            yearA={scope.a}
            yearB={scope.b}
            valueA={shown.liquid_cash.first}
            valueB={shown.liquid_cash.second}
            diff={shown.liquid_cash.change.amount}
            percent={shown.liquid_cash.change.percent}
            currencySymbol={scope.currencySymbol}
            favorable="up"
          />
          <ComparisonCard
            title="Investment Portfolio"
            yearA={scope.a}
            yearB={scope.b}
            valueA={shown.investments.first}
            valueB={shown.investments.second}
            diff={shown.investments.change.amount}
            percent={shown.investments.change.percent}
            currencySymbol={scope.currencySymbol}
            favorable="up"
          />
          <ComparisonCard
            title="Capital Runway"
            yearA={scope.a}
            yearB={scope.b}
            valueA={formatRunway(shown.runway.net_worth.first)}
            valueB={formatRunway(shown.runway.net_worth.second)}
            diff={shown.runway.net_worth.change_months}
            diffText={
              shown.runway.net_worth.change_months === null
                ? undefined
                : formatRunwayDelta(shown.runway.net_worth.change_months)
            }
            favorable="up"
          />
        </KpiStrip>
      )}

      <ReportSection
        title="Capital Composition Comparison"
        subtitle={CAPITAL_SUBTITLES[view][group](scope.a, scope.b)}
        data={chartData}
        minHeight={280}
        empty="No capital data available for the selected years"
        controls={
          <div className="flex flex-wrap items-center gap-2">
            <ToggleGroup
              type="single"
              value={group}
              onChange={(v) => setGroup(v)}
              options={[
                { value: 'type', label: 'By Type' },
                { value: 'currency', label: 'By Currency' },
              ]}
            />
            <ToggleGroup
              type="single"
              value={view}
              onChange={(v) => setView(v)}
              options={[
                { value: 'paired', label: 'Amounts' },
                { value: 'share', label: 'Shares' },
              ]}
            />
          </div>
        }
        {...exporter.pngOf(
          'cap-chart',
          `capital-comparison-${group}-${view}-${scope.a}-vs-${scope.b}-${scope.currency}.png`,
        )}
      >
        {() =>
          view === 'share' ? (
            <ShareShiftChart yearA={scope.a} yearB={scope.b} parts={shareParts} />
          ) : (
            <PairedBarsChart
              yearA={scope.a}
              yearB={scope.b}
              groups={chartGroups}
              currencySymbol={scope.currencySymbol}
            />
          )
        }
      </ReportSection>

      <ReportSection
        title="Capital Comparison Table"
        data={report.data.capital}
        minHeight={240}
        empty="No capital data available for the selected years"
        exportAs="csv"
        exporting={exporter.exporting('cap-table')}
        onExport={() => {
          if (netWorthRow) {
            exporter.csv(
              'cap-table',
              `capital-comparison-${group}-${scope.a}-vs-${scope.b}.csv`,
              reportCsv(columns, [...chartRows, ...deductionRows], netWorthRow),
            );
          }
        }}
      >
        {() => (
          <ReportTable
            columns={columns}
            rows={chartRows}
            footerRows={deductionRows.length > 0 ? deductionRows : undefined}
            total={netWorthRow}
            rowKey={(r) => r.key}
            currencySymbol={scope.currencySymbol}
          />
        )}
      </ReportSection>
    </>
  );
}

function ExpensesTab({ active, scope, refreshCount, exporter, onAnswered, onBar }: TabProps) {
  const [mode, setMode] = useState<ExpenseComparisonMode>('total');

  const report = useReport<{ expenses: ComparisonReport }>([scope.a, scope.b, scope.currency, refreshCount], {
    expenses: {
      load: async () => {
        const { first, second } = await comparisonYears(scope.a, scope.b);
        return window.api.expenseReports.comparison({ first, second, currency: scope.currency });
      },
      isEmpty: (d) => d.rows.length === 0 && d.totals.first === 0 && d.totals.second === 0,
    },
  });

  const shown = shownOf(report.data.expenses);
  useTabReport('expenses', report.firstLoad, shown && { first: shown.first, second: shown.second }, {
    onAnswered,
    onBar,
  });

  const sortedRows = [...(shown?.rows ?? [])].sort((a, b) => {
    if (mode === 'share') return Math.abs(b.share_shift ?? 0) - Math.abs(a.share_shift ?? 0);
    return Math.abs(b.diff) - Math.abs(a.diff);
  });

  const topMovers: PairedBarGroup[] = sortedRows.slice(0, 10).map((row) => {
    const valueA = row.first;
    const valueB = row.second;
    const diff = row.diff;
    const percent = valueA > 0 ? row.diff_percent : null;
    return {
      key: String(row.category_id ?? row.category),
      label: row.category,
      color: row.color ?? chartSeriesColors.other,
      valueA,
      valueB,
      diff,
      percent,
    };
  });

  const shareParts: ShareShiftPart[] = (shown?.share_shift ?? []).map((row, index) => ({
    key: String(row.category_id ?? `other-${index}`),
    name: row.category,
    color: row.color ?? chartSeriesColors.other,
    shareA: row.first_share ?? 0,
    shareB: row.second_share ?? 0,
    shift: row.share_shift,
  }));
  const hasShares = (shown?.share_shift ?? []).some((s) => s.first_share !== null || s.second_share !== null);

  const amountColumns = expenseAmountColumns(scope.a, scope.b, scope.currency);
  const shareColumns = expenseShareColumns(scope.a, scope.b);

  const chartData: ReportData<ComparisonReport> =
    mode === 'share' && report.data.expenses.status === 'ready' && !hasShares
      ? { status: 'empty' }
      : report.data.expenses;

  const isLoadingFirst = report.data.expenses.status === 'loading' && !shown;
  if (!active) return null;

  return (
    <>
      {!isLoadingFirst && shown && (
        <KpiStrip>
          <ComparisonCard
            title="Expenses"
            yearA={scope.a}
            yearB={scope.b}
            valueA={shown.totals.first}
            valueB={shown.totals.second}
            diff={shown.totals.diff}
            percent={shown.totals.first > 0 ? shown.totals.diff_percent : null}
            currencySymbol={scope.currencySymbol}
            favorable="down"
          />
          <ComparisonCard
            title="Mandatory"
            yearA={scope.a}
            yearB={scope.b}
            valueA={shown.indicators.mandatory.first}
            valueB={shown.indicators.mandatory.second}
            diff={shown.indicators.mandatory.diff}
            percent={indicatorPercent(shown.indicators.mandatory)}
            currencySymbol={scope.currencySymbol}
            favorable="down"
          />
          <ComparisonCard
            title="Regular"
            yearA={scope.a}
            yearB={scope.b}
            valueA={shown.indicators.regular.first}
            valueB={shown.indicators.regular.second}
            diff={shown.indicators.regular.diff}
            percent={indicatorPercent(shown.indicators.regular)}
            currencySymbol={scope.currencySymbol}
            favorable="down"
          />
          <ComparisonCard
            title="Subscriptions"
            yearA={scope.a}
            yearB={scope.b}
            valueA={shown.indicators.subscription.first}
            valueB={shown.indicators.subscription.second}
            diff={shown.indicators.subscription.diff}
            percent={indicatorPercent(shown.indicators.subscription)}
            currencySymbol={scope.currencySymbol}
            favorable="down"
          />
        </KpiStrip>
      )}

      <ReportSection
        title={mode === 'share' ? 'Expense Share Shift' : 'Biggest Movers'}
        subtitle={EXPENSES_SUBTITLES[mode](scope.a, scope.b)}
        data={chartData}
        minHeight={280}
        empty="No expense data available for the selected years"
        controls={
          <ToggleGroup
            type="single"
            value={mode}
            onChange={(v) => setMode(v)}
            options={[
              { value: 'total', label: 'Amounts' },
              { value: 'share', label: 'Shares' },
            ]}
          />
        }
        {...exporter.pngOf('exp-chart', `expenses-comparison-${mode}-${scope.a}-vs-${scope.b}-${scope.currency}.png`)}
      >
        {() =>
          mode === 'share' ? (
            <ShareShiftChart yearA={scope.a} yearB={scope.b} parts={shareParts} />
          ) : (
            <PairedBarsChart
              yearA={scope.a}
              yearB={scope.b}
              groups={topMovers}
              currencySymbol={scope.currencySymbol}
              favorable="down"
            />
          )
        }
      </ReportSection>

      <ReportSection
        title="Expense Comparison Table"
        data={report.data.expenses}
        minHeight={240}
        empty="No expense data available for the selected years"
        exportAs="csv"
        exporting={exporter.exporting('exp-table')}
        onExport={() => {
          if (!shown) return;
          const fileName = `expenses-comparison-${mode}-${scope.a}-vs-${scope.b}.csv`;
          if (mode === 'share') {
            exporter.csv('exp-table', fileName, reportCsv(shareColumns, sortedRows));
          } else {
            exporter.csv('exp-table', fileName, reportCsv(amountColumns, sortedRows, shown.totals));
          }
        }}
      >
        {() =>
          mode === 'share' ? (
            <ReportTable columns={shareColumns} rows={sortedRows} rowKey={(r) => String(r.category_id ?? r.category)} />
          ) : (
            <ReportTable
              columns={amountColumns}
              rows={sortedRows}
              total={shown?.totals}
              rowKey={(r) => String(r.category_id ?? r.category)}
              currencySymbol={scope.currencySymbol}
            />
          )
        }
      </ReportSection>
    </>
  );
}
