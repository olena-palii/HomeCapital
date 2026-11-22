import { ChartTooltip, DonutChart, LineChart, ReportPage, ReportSection, ReportTable } from '../../components/reports';
import type { ChartLine, ChartPoint, DonutSlice, ReportColumn, ReportData } from '../../components/reports';
import { chartFallbackPalette, chartSeriesColors } from '../../styles/chart-colors';
import { Example, Section } from '../chrome';

/** Slices with shares of `total`, colored from the fallback palette in order. */
function slicesOf(total: number, parts: [name: string, amount: number][]): DonutSlice[] {
  return parts.map(([name, amount], index) => ({
    key: name,
    name,
    color: chartFallbackPalette[index % chartFallbackPalette.length],
    amount,
    share: (amount / total) * 100,
  }));
}

const sixTotal = 147675.48;
const sixCategories = slicesOf(sixTotal, [
  ['Bills', 76791.25],
  ['Groceries', 33227.0],
  ['Vacation', 18200.0],
  ['Education', 9860.73],
  ['Household', 6100.5],
  ['Software', 3496.0],
]);

// The backend sends the top 9 categories and "Other" for the rest of 14.
const manyTotal = 1222776.45;
const manyCategories: DonutSlice[] = [
  ...slicesOf(manyTotal, [
    ['Bills', 635843.75],
    ['Groceries', 275124.7],
    ['Vacation', 97822.12],
    ['Education', 36683.29],
    ['Household', 34237.74],
    ['Healthcare', 34237.74],
    ['Software', 25678.31],
    ['Electronics', 20787.2],
    ['Entertainment', 20787.2],
  ]),
  { key: 'other', name: 'Other', color: chartSeriesColors.other, amount: 41574.4, share: (41574.4 / manyTotal) * 100 },
];

const oneCategory = slicesOf(845.1, [['Groceries', 845.1]]);

const longNames = slicesOf(sixTotal, [
  ['Home maintenance, repairs, and garden supplies for the summer house', 90000],
  ['Gifts and celebrations for family, friends, and colleagues at work', 40000],
  ['Groceries', 17675.48],
]);

const historyLines: ChartLine[] = [
  { key: 'total', name: 'Total', color: chartSeriesColors.total },
  { key: 'mandatory', name: 'Mandatory', color: chartSeriesColors.mandatory },
  { key: 'nonMandatory', name: 'Non-mandatory', color: chartSeriesColors.mandatory, dashed: true },
  { key: 'regular', name: 'Regular', color: chartSeriesColors.regular },
  { key: 'nonRegular', name: 'Non-regular', color: chartSeriesColors.regular, dashed: true },
];

/** A year of spending; the split amounts add up to the total. */
function year(label: number, mandatory: number, nonMandatory: number, regular: number): ChartPoint {
  const total = mandatory + nonMandatory;
  return {
    label: String(label),
    values: { total, mandatory, nonMandatory, regular, nonRegular: total - regular },
  };
}

const sixYears = [
  year(2020, 61000, 37000, 72000),
  year(2021, 70500, 42000, 80300),
  year(2022, 80200, 51000, 92000),
  year(2023, 79000, 45800, 90500),
  year(2024, 90100, 57575.48, 101200),
  year(2025, 86400, 52500, 99000),
];

const fifteenYears = Array.from({ length: 15 }, (_, index) =>
  year(2011 + index, 40000 + index * 3500, 20000 + ((index * 7919) % 15000), 45000 + index * 3000),
);

/** components/reports: the donut chart, in every state. */
function DonutExamples() {
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="6 categories">
        <DonutChart slices={sixCategories} total={sixTotal} currencySymbol="₴" />
      </Example>
      <Example title="More than 10 categories">
        <DonutChart slices={manyCategories} total={manyTotal} currencySymbol="$" />
      </Example>
      <Example title="One category">
        <DonutChart slices={oneCategory} total={845.1} currencySymbol="Kč" />
      </Example>
      <Example title="Long category names">
        <DonutChart slices={longNames} total={sixTotal} currencySymbol="€" />
      </Example>
      <Example title="Narrow, 400px">
        <div className="w-100">
          <DonutChart slices={sixCategories} total={sixTotal} currencySymbol="€" />
        </div>
      </Example>
    </div>
  );
}

/** components/reports: the line chart, in every state. */
function LineExamples() {
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="5 lines over 6 years">
        <LineChart lines={historyLines} points={sixYears} currencySymbol="€" />
      </Example>
      <Example title="One year">
        <LineChart lines={historyLines} points={sixYears.slice(-1)} currencySymbol="€" />
      </Example>
      <Example title="All amounts zero">
        <LineChart
          lines={historyLines}
          points={[2023, 2024, 2025].map((label) => year(label, 0, 0, 0))}
          currencySymbol="€"
        />
      </Example>
      <Example title="15 years">
        <LineChart lines={historyLines} points={fifteenYears} currencySymbol="€" />
      </Example>
    </div>
  );
}

/** components/reports: the chart tooltip on its own. */
function TooltipExamples() {
  return (
    <div className="flex w-full flex-wrap items-start gap-6">
      <Example title="Title and row dots">
        <ChartTooltip
          title="2025"
          rows={[
            { color: chartSeriesColors.total, label: 'Total', value: '138,900.00 €' },
            { color: chartSeriesColors.mandatory, label: 'Mandatory', value: '86,400.00 €' },
            { color: chartSeriesColors.mandatory, label: 'Non-mandatory', value: '52,500.00 €' },
          ]}
        />
      </Example>
      <Example title="Without dots">
        <ChartTooltip
          title="Software"
          titleColor={chartFallbackPalette[6]}
          rows={[
            { label: 'Amount', value: '700.67 €' },
            { label: 'Share', value: '2.1%' },
          ]}
        />
      </Example>
      <Example title="Long name">
        <ChartTooltip
          title="Home maintenance, repairs, and garden supplies for the summer house"
          titleColor={chartFallbackPalette[0]}
          rows={[
            { label: 'Amount', value: '90,000.00 €' },
            { label: 'Share', value: '60.9%' },
          ]}
        />
      </Example>
    </div>
  );
}

/** A row of an expense summary: the amounts of a category, split by mandatory and regular. */
type SummarySample = { category: string; total: number; mandatory: number; regular: number };

/** The columns of Expense Summary, with every amount's percentage of `of`. */
function summaryColumns(of: number): ReportColumn<SummarySample>[] {
  const pair = (
    header: string,
    short: string,
    amount: (row: SummarySample) => number,
  ): ReportColumn<SummarySample>[] => [
    { key: header, header, kind: 'amount', value: amount },
    { key: short, header: short, kind: 'percent', value: (row) => (amount(row) / of) * 100 },
  ];
  return [
    { key: 'category', header: 'Category', kind: 'text', value: (row) => row.category },
    ...pair('Total', 'Total %', (row) => row.total),
    ...pair('Mandatory', 'Mand. %', (row) => row.mandatory),
    ...pair('Non-Mand.', 'Non-M. %', (row) => row.total - row.mandatory),
    ...pair('Regular', 'Reg. %', (row) => row.regular),
    ...pair('Non-Reg.', 'Non-R. %', (row) => row.total - row.regular),
  ];
}

/** A summary of the slices, each with made-up mandatory and regular parts, and their Total row. */
function summaryOf(slices: DonutSlice[]): { rows: SummarySample[]; total: SummarySample } {
  const rows = slices.map((slice, index) => ({
    category: slice.name,
    total: slice.amount,
    mandatory: index % 2 === 0 ? slice.amount : slice.amount * 0.4,
    regular: index % 3 === 0 ? slice.amount * 0.75 : 0,
  }));
  const sum = (amount: (row: SummarySample) => number) => rows.reduce((acc, row) => acc + amount(row), 0);
  return {
    rows,
    total: {
      category: 'Total',
      total: sum((r) => r.total),
      mandatory: sum((r) => r.mandatory),
      regular: sum((r) => r.regular),
    },
  };
}

/** components/reports: the report table, as Expense Summary shows it. */
function TableExamples() {
  const six = summaryOf(sixCategories);
  const long = summaryOf(longNames);
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="Expense Summary">
        <ReportTable columns={summaryColumns(sixTotal)} rows={six.rows} total={six.total} />
      </Example>
      <Example title="Long category names">
        <ReportTable columns={summaryColumns(sixTotal)} rows={long.rows} total={long.total} />
      </Example>
      <Example title="Narrow, 400px">
        <div className="w-100">
          <ReportTable columns={summaryColumns(sixTotal)} rows={six.rows} total={six.total} />
        </div>
      </Example>
    </div>
  );
}

type DonutData = { slices: DonutSlice[]; total: number };

const donutData: DonutData = { slices: sixCategories, total: sixTotal };

/** A report section with the donut of six categories in the given state, with Export PNG unless `noExport`. */
function DonutSection({ data, noExport = false }: { data: ReportData<DonutData>; noExport?: boolean }) {
  return (
    <ReportSection<DonutData>
      title="Expenses by Category"
      data={data}
      empty="No data available for 2025"
      minHeight={180}
      exportAs={noExport ? undefined : 'png'}
      onExport={() => {}}
    >
      {(loaded) => <DonutChart slices={loaded.slices} total={loaded.total} currencySymbol="€" />}
    </ReportSection>
  );
}

/** components/reports: the report section, in every state; the states are given, not loaded. */
function ReportSectionExamples() {
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="Ready">
        <DonutSection data={{ status: 'ready', data: donutData }} />
      </Example>
      <Example title="First load">
        <DonutSection data={{ status: 'loading' }} />
      </Example>
      <Example title="Reload">
        <DonutSection data={{ status: 'loading', previous: donutData }} />
      </Example>
      <Example title="Empty">
        <DonutSection data={{ status: 'empty' }} />
      </Example>
      <Example title="Error">
        <DonutSection data={{ status: 'error' }} />
      </Example>
      <Example title="Without an export button">
        <DonutSection data={{ status: 'ready', data: donutData }} noExport />
      </Example>
    </div>
  );
}

/** A report page with the donut and the history line chart. */
function ExpensesPage({ stale = false }: { stale?: boolean }) {
  return (
    <ReportPage title="Expenses Report" stale={stale} onRefresh={() => {}}>
      <DonutSection data={{ status: 'ready', data: donutData }} />
      <ReportSection<ChartPoint[]>
        title="Expense History"
        data={{ status: 'ready', data: sixYears }}
        empty="No expense history available"
        minHeight={320}
        exportAs="png"
        onExport={() => {}}
      >
        {(points) => <LineChart lines={historyLines} points={points} currencySymbol="€" />}
      </ReportSection>
    </ReportPage>
  );
}

/** components/reports: the report page, with and without the Refresh pill. */
function ReportPageExamples() {
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="Two sections">
        <ExpensesPage />
      </Example>
      <Example title="Exchange rates updated, in a 400px area">
        {/* Scrolls like the working area, so the pill can be seen staying at its bottom. */}
        <div className="h-100 overflow-y-auto rounded-lg border border-border pt-6 pr-4 pb-6 pl-6">
          <ExpensesPage stale />
        </div>
      </Example>
    </div>
  );
}

/** components/reports: donut chart, line chart, and chart tooltip. */
export function ReportChartsPage() {
  return (
    <div className="flex flex-col gap-8">
      <Section title="Donut chart">
        <DonutExamples />
      </Section>
      <Section title="Line chart">
        <LineExamples />
      </Section>
      <Section title="Chart tooltip">
        <TooltipExamples />
      </Section>
    </div>
  );
}

/** components/reports: the report table. */
export function ReportTablePage() {
  return (
    <Section title="Report table">
      <TableExamples />
    </Section>
  );
}

/** components/reports: report section states and report page layout. */
export function ReportLayoutPage() {
  return (
    <div className="flex flex-col gap-8">
      <Section title="Report section">
        <ReportSectionExamples />
      </Section>
      <Section title="Report page">
        <ReportPageExamples />
      </Section>
    </div>
  );
}
