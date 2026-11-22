import { DonutChart, LineChart, ReportPage, ReportSection, ReportTable, reportCsv } from '../components/reports';
import type { ChartLine, ChartPoint, DonutSlice, ReportData } from '../components/reports';
import { chartSeriesColors } from '../styles/chart-colors';
import type { HistoryPoint, MonthlySummaryReport, Result, SummaryReport } from '@services';
import { expenseColumns } from './reports/expense-columns';
import { useReport } from './reports/useReport';
import { useReportExport } from './reports/useReportExport';
import type { ReportScope } from './reports/useReport';
import { reportYears } from './reports/years';

/** The rows and the Total row of Expense Summary or Expense Monthly. */
type SummaryTable = Pick<SummaryReport, 'rows' | 'totals'>;

/** The lines of Expense History, in legend order. */
const historyLines: ChartLine[] = [
  { key: 'total', name: 'Total', color: chartSeriesColors.total },
  { key: 'mandatory', name: 'Mandatory', color: chartSeriesColors.mandatory },
  { key: 'non_mandatory', name: 'Non-mandatory', color: chartSeriesColors.mandatory, dashed: true },
  { key: 'regular', name: 'Regular', color: chartSeriesColors.regular },
  { key: 'non_regular', name: 'Non-regular', color: chartSeriesColors.regular, dashed: true },
];

/** The donut slices of a summary; "Other" is drawn gray. */
function slicesOf(summary: SummaryReport): DonutSlice[] {
  return summary.slices.map((slice) => ({
    key: String(slice.category_id ?? 'other'),
    name: slice.category,
    color: slice.color ?? chartSeriesColors.other,
    amount: slice.total,
    share: slice.total_percent,
  }));
}

/**
 * The donut's state of the summary: empty when no category has spending, as when refunds net every category to zero or
 * less, though Expense Summary still lists them.
 */
function donutOf<T extends Pick<SummaryReport, 'slices'>>(summary: ReportData<T>): ReportData<T> {
  if (summary.status === 'ready' && summary.data.slices.length === 0) return { status: 'empty' };
  // Reloading away from such a year shows no empty chart under the spinner.
  if (summary.status === 'loading' && summary.previous?.slices.length === 0) return { status: 'loading' };
  return summary;
}

/** One point of the line chart per year. */
function pointsOf(history: HistoryPoint[]): ChartPoint[] {
  return history.map(({ year, ...values }) => ({ label: String(year), values }));
}

/** Reports → Expenses ([user-interface.md 6.1](../../docs/design/user-interface.md#61-reports-expenses)). */
export function ExpensesReportPage({ scope }: { scope: ReportScope }) {
  const { year, currency, currencySymbol } = scope;
  // What the summaries of the year ask for: the period of the year, as the year list has it, in the currency.
  const yearSummary = async () => {
    const { period } = await reportYears(year);
    return { from: period.from, to: period.to, currency };
  };
  // Each answer keeps the symbol of the currency it was asked in: while a new currency loads, the section still shows
  // the amounts before, which are in the currency before.
  const keepSymbol = <T,>(result: Result<T>): Result<T & { symbol: string }> =>
    result.ok ? { ok: true, data: { ...result.data, symbol: currencySymbol } } : result;
  const report = useReport([year, currency], {
    summary: {
      load: async () => keepSymbol(await window.api.expenseReports.summary(await yearSummary())),
      isEmpty: (summary: SummaryReport) => summary.rows.length === 0,
    },
    monthly: {
      load: async () => keepSymbol(await window.api.expenseReports.monthlySummary(await yearSummary())),
      isEmpty: (monthly: MonthlySummaryReport) => monthly.rows.length === 0,
    },
    history: {
      load: async () => {
        const { range } = await reportYears(year);
        const history = await window.api.expenseReports.history({ ...range, currency });
        return keepSymbol(history.ok ? { ok: true, data: { points: history.data } } : history);
      },
      isEmpty: (history: { points: HistoryPoint[] }) => history.points.every((point) => point.total === 0),
    },
  });
  const empty = `No data available for ${year}`;
  const columns = expenseColumns(currency);
  const exporter = useReportExport();
  /** Saves a summary table shown in a section as CSV; the button is enabled only while the section is ready. */
  const tableCsv = (key: string, fileName: string, data: ReportData<SummaryTable>) => {
    if (data.status === 'ready') exporter.csv(key, fileName, reportCsv(columns, data.data.rows, data.data.totals));
  };

  return (
    <ReportPage title="Expenses Report" stale={report.stale} onRefresh={report.refresh}>
      <ReportSection
        title="Expenses by Category"
        exporting={exporter.exporting('donut')}
        data={donutOf(report.data.summary)}
        empty={empty}
        minHeight={180}
        exportAs="png"
        onExport={(node) => exporter.png('donut', node, `expenses-pie-chart-${year}-${currency}.png`)}
      >
        {(summary) => (
          <DonutChart slices={slicesOf(summary)} total={summary.totals.total} currencySymbol={summary.symbol} />
        )}
      </ReportSection>
      <ReportSection
        title="Expense Summary"
        exporting={exporter.exporting('summary')}
        data={report.data.summary}
        empty={empty}
        minHeight={180}
        exportAs="csv"
        onExport={() => tableCsv('summary', `expense-summary-${year}.csv`, report.data.summary)}
      >
        {(summary) => <ReportTable columns={columns} rows={summary.rows} total={summary.totals} />}
      </ReportSection>
      <ReportSection
        title="Expense Monthly"
        exporting={exporter.exporting('monthly')}
        data={report.data.monthly}
        empty={empty}
        minHeight={180}
        exportAs="csv"
        onExport={() => tableCsv('monthly', `expense-monthly-${year}.csv`, report.data.monthly)}
      >
        {(monthly) => <ReportTable columns={columns} rows={monthly.rows} total={monthly.totals} />}
      </ReportSection>
      <ReportSection
        title="Expense History"
        exporting={exporter.exporting('history')}
        data={report.data.history}
        empty="No expense history available"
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
          <LineChart lines={historyLines} points={pointsOf(history.points)} currencySymbol={history.symbol} />
        )}
      </ReportSection>
      {exporter.alert}
    </ReportPage>
  );
}
