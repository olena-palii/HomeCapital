import { useState } from 'react';
import { CircleDollarSign } from 'lucide-react';
import { MessageBox, Tooltip } from '../../components/base';
import {
  AllTimeReturnCard,
  BankCommissionsSpotlightCard,
  CategorySparklineGrid,
  ChartTooltip,
  CommissionsSpotlightCard,
  ComparisonBar,
  ComparisonCard,
  CurrencyMixCard,
  DividendsSpotlightCard,
  DonutChart,
  HoldingDrilldown,
  KpiAverageCard,
  KpiBurdenCard,
  KpiMetricCard,
  KpiSplitCard,
  KpiStrip,
  KpiTaxesDueCard,
  KpiTotalCard,
  MonthBars,
  PaidExpectedDrilldown,
  LineChart,
  PairedBarsChart,
  PassiveIncomeSpotlightCard,
  QuadrantMatrix,
  RankedBarsChart,
  RecordDrilldown,
  ReportPage,
  ReportPeriodBar,
  ReportSection,
  ReportTable,
  RunwayBarsChart,
  RunwayScenarioCard,
  ShareDrilldown,
  ShareShiftChart,
  StackedBarChart,
  SubscriptionsSpotlightCard,
  TopRecordsCard,
  WaterfallChart,
  formatRunway,
  formatRunwayDelta,
} from '../../components/reports';
import type {
  BankCommissionInstitutionItem,
  CategorySparklineItem,
  ChartLine,
  ChartPoint,
  CurrencyMixItem,
  DonutSlice,
  QuadrantCardData,
  RankedBarItem,
  ReportColumn,
  ReportData,
  StackedBarPoint,
  StackedBarSeries,
  TopRecordItem,
  WaterfallStep,
} from '../../components/reports';
import { formatAmount, formatCompactAmount, withSymbol } from '../../format/formatters';
import { chartFallbackPalette, chartSeriesColors, feeTypeColors } from '../../styles/chart-colors';
import { Example, Section } from '../chrome';

/** Slices with shares of `total`, colored from the fallback palette in order. */
function slicesOf(total: number, parts: [name: string, amount: number][], colorOffset = 0): DonutSlice[] {
  return parts.map(([name, amount], index) => ({
    key: name,
    name,
    color: chartFallbackPalette[(index + colorOffset) % chartFallbackPalette.length],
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
  // One long name: cut in a legend and wrapped in a table.
  ['Home maintenance, repairs, and garden supplies for the summer house', 6100.5],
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

const manyOtherSlices: DonutSlice[] = slicesOf(
  manyTotal,
  [
    ['Transport', 14200.0],
    ['Clothing', 10500.0],
    ['Gifts', 7800.4],
    ['Pets', 5200.0],
    ['Subscriptions', 3874.0],
  ],
  0,
);

const oneCategory = slicesOf(845.1, [['Groceries', 845.1]]);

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
        <DonutChart
          slices={manyCategories}
          total={manyTotal}
          currencySymbol="$"
          otherSlices={manyOtherSlices}
          onSelectSlice={() => {}}
        />
      </Example>
      <Example title="One category">
        <DonutChart slices={oneCategory} total={845.1} currencySymbol="Kč" />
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

const rankedItems: RankedBarItem[] = [
  {
    key: 'bills',
    name: 'Bills',
    color: chartFallbackPalette[0],
    amount: 76791.25,
    share: 52.0,
    splitAmount: 76791.25,
    count: 24,
  },
  {
    key: 'groceries',
    name: 'Groceries',
    color: chartFallbackPalette[1],
    amount: 33227.0,
    share: 22.5,
    splitAmount: 30100.0,
    count: 118,
  },
  {
    key: 'vacation',
    name: 'Vacation',
    color: chartFallbackPalette[2],
    amount: 18200.0,
    share: 12.3,
    splitAmount: 0,
    count: 7,
  },
  {
    key: 'education',
    name: 'Education',
    color: chartFallbackPalette[3],
    amount: 9860.73,
    share: 6.7,
    splitAmount: 7200.0,
    count: 14,
  },
  {
    key: 'household',
    name: 'Household & repairs',
    color: chartFallbackPalette[4],
    amount: 6100.5,
    share: 4.1,
    splitAmount: 4200.0,
    count: 29,
  },
  {
    key: 'software',
    name: 'Software subscriptions',
    color: chartFallbackPalette[5],
    amount: 3496.0,
    share: 2.4,
    splitAmount: 1850.0,
    count: 19,
  },
];

/** components/reports: ranked horizontal bars with optional Mandatory / Optional split. */
function RankedBarsExamples() {
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="Default ranked bars">
        <RankedBarsChart items={rankedItems} currencySymbol="€" onSelect={() => {}} />
      </Example>
      <Example title="Mandatory / Optional split">
        <RankedBarsChart
          items={rankedItems}
          currencySymbol="€"
          showSplit
          splitLabels={['Mandatory', 'Optional']}
          onSelect={() => {}}
        />
      </Example>
      <Example title="With non-selectable row">
        <RankedBarsChart
          items={[
            ...rankedItems.slice(0, 2),
            { key: 'none', name: 'No country', color: '#8b929c', amount: 1200, share: 6, selectable: false },
          ]}
          currencySymbol="€"
          onSelect={() => {}}
        />
      </Example>
    </div>
  );
}

const splitSeries: StackedBarSeries[] = [
  { key: 'mandatory', name: 'Mandatory', color: chartSeriesColors.mandatory },
  { key: 'optional', name: 'Optional', color: chartSeriesColors.nonMandatory },
];

const monthlyTimelinePoints: StackedBarPoint[] = [
  { key: '2026-01', label: 'Jan', values: { mandatory: 7400, optional: 3800 }, total: 11200 },
  { key: '2026-02', label: 'Feb', values: { mandatory: 7100, optional: 3450 }, total: 10550 },
  { key: '2026-03', label: 'Mar', values: { mandatory: 8900, optional: 6520 }, total: 15420 },
  { key: '2026-04', label: 'Apr', values: { mandatory: 7600, optional: 4200 }, total: 11800 },
  { key: '2026-05', label: 'May', values: { mandatory: 7900, optional: 4900 }, total: 12800 },
  { key: '2026-06', label: 'Jun', values: { mandatory: 7500, optional: 4100 }, total: 11600 },
  { key: '2026-07', label: 'Jul', values: { mandatory: 4200, optional: 1850 }, total: 6050, partial: true },
  { key: '2026-08', label: 'Aug', values: { mandatory: 0, optional: 0 }, total: 0, future: true },
  { key: '2026-09', label: 'Sep', values: { mandatory: 0, optional: 0 }, total: 0, future: true },
  { key: '2026-10', label: 'Oct', values: { mandatory: 0, optional: 0 }, total: 0, future: true },
  { key: '2026-11', label: 'Nov', values: { mandatory: 0, optional: 0 }, total: 0, future: true },
  { key: '2026-12', label: 'Dec', values: { mandatory: 0, optional: 0 }, total: 0, future: true },
];

const multiYearPoints: StackedBarPoint[] = [
  {
    key: '2021',
    label: '2021',
    values: { mandatory: 70500, optional: 42000 },
    total: 112500,
    topLabel: '+8%',
    topLabelTone: 'danger',
  },
  {
    key: '2022',
    label: '2022',
    values: { mandatory: 80200, optional: 51000 },
    total: 131200,
    topLabel: '+17%',
    topLabelTone: 'danger',
  },
  {
    key: '2023',
    label: '2023',
    values: { mandatory: 79000, optional: 45800 },
    total: 124800,
    topLabel: '-5%',
    topLabelTone: 'success',
  },
  {
    key: '2024',
    label: '2024',
    values: { mandatory: 90100, optional: 57575 },
    total: 147675,
    topLabel: '+18%',
    topLabelTone: 'danger',
  },
  {
    key: '2025',
    label: '2025',
    values: { mandatory: 86400, optional: 52500 },
    total: 138900,
    topLabel: '-6%',
    topLabelTone: 'success',
  },
  {
    key: '2026',
    label: '2026',
    values: { mandatory: 50600, optional: 28820 },
    total: 79420,
    partial: true,
    projectedTotal: 148600,
    topLabel: '+7%',
    topLabelTone: 'danger',
  },
];

const shareViewPoints: StackedBarPoint[] = multiYearPoints.map((point) => {
  const mandatoryPct = point.total > 0 ? (point.values.mandatory / point.total) * 100 : 0;
  const optionalPct = 100 - mandatoryPct;
  return {
    key: point.key,
    label: point.label,
    values: { mandatory: mandatoryPct, optional: optionalPct },
    total: 100,
    partial: point.partial,
  };
});

/** components/reports: stacked bar charts for monthly timeline, multi-year history, and 100% share view. */
function StackedBarExamples() {
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="Monthly spending timeline">
        <StackedBarChart
          series={splitSeries}
          points={monthlyTimelinePoints}
          currencySymbol="€"
          referenceLine={{ value: 12228, label: 'Avg (6 whole mo.): 12.2k €' }}
          highlightedKey="2026-03"
          summaryNote={
            <span className="font-caption text-text-muted">
              Peak: Mar ({withSymbol(formatCompactAmount(15420), '€')})
            </span>
          }
          onBarClick={() => {}}
        />
      </Example>
      <Example title="Multi-year expense history">
        <StackedBarChart
          series={splitSeries}
          points={multiYearPoints}
          currencySymbol="€"
          highlightedKey="2025"
          onBarClick={() => {}}
        />
      </Example>
      <Example title="100% share view">
        <StackedBarChart
          series={splitSeries}
          points={shareViewPoints}
          currencySymbol="€"
          percentAxis
          highlightedKey="2025"
        />
      </Example>
      <Example title="Grouped bars (Buy vs Sell)">
        <StackedBarChart
          layout="grouped"
          series={[
            { key: 'buy', name: 'Buy', color: chartSeriesColors.buy },
            { key: 'sell', name: 'Sell', color: chartSeriesColors.sell },
          ]}
          points={[
            { key: 'jan', label: 'Jan', values: { buy: 2800, sell: 0 }, total: 2800 },
            { key: 'feb', label: 'Feb', values: { buy: 2400, sell: 600 }, total: 3000 },
            { key: 'mar', label: 'Mar', values: { buy: 3200, sell: 400 }, total: 3600 },
            { key: 'apr', label: 'Apr', values: { buy: 2200, sell: 900 }, total: 3100 },
          ]}
          currencySymbol="€"
          referenceLine={{ value: 2650, label: 'Avg buys: 2.65k €' }}
        />
      </Example>
      <Example title="Negative values (stackOffset sign)">
        <StackedBarChart
          series={[
            { key: 'gain', name: 'Gain', color: chartSeriesColors.unrealizedGain },
            { key: 'loss', name: 'Loss', color: chartSeriesColors.unrealizedLoss },
          ]}
          points={[
            { key: '2022', label: '2022', values: { gain: 1200, loss: -1800 }, total: -600 },
            { key: '2023', label: '2023', values: { gain: 3400, loss: -400 }, total: 3000 },
          ]}
          currencySymbol="€"
        />
      </Example>
    </div>
  );
}

const sparklineSpecs: {
  id: number;
  name: string;
  amounts: [number, number, number, number, number, number];
  growth: number | null;
}[] = [
  { id: 1, name: 'Bills', amounts: [52000, 58000, 61000, 68000, 76791, 41200], growth: 12.9 },
  { id: 2, name: 'Groceries', amounts: [24000, 26500, 29000, 31200, 33227, 18400], growth: 6.5 },
  { id: 3, name: 'Vacation', amounts: [12000, 15500, 21000, 19800, 18200, 9100], growth: -8.1 },
  { id: 4, name: 'Education', amounts: [6400, 7100, 8200, 9500, 9861, 5100], growth: 3.8 },
  { id: 5, name: 'Household', amounts: [4800, 5300, 7200, 6900, 6101, 3400], growth: -11.6 },
  { id: 6, name: 'Healthcare', amounts: [3100, 3900, 4200, 4400, 4400, 2300], growth: 0 },
  { id: 7, name: 'Software', amounts: [1900, 2300, 2800, 3100, 3496, 1950], growth: 12.8 },
  { id: 8, name: 'Electronics', amounts: [4200, 1800, 5600, 2900, 3200, 1200], growth: 10.3 },
  { id: 9, name: 'Entertainment', amounts: [2600, 2900, 3400, 3100, 2850, 1450], growth: -8.1 },
  { id: 10, name: 'Transport', amounts: [3100, 3400, 3700, 3500, 3300, 1720], growth: -5.7 },
  { id: 11, name: 'Clothing', amounts: [2100, 2400, 2200, 2600, 2750, 1300], growth: 5.8 },
  { id: 12, name: 'Gifts & family celebrations', amounts: [0, 900, 1200, 1450, 1620, 820], growth: null },
];

const sparklineItems: CategorySparklineItem[] = sparklineSpecs.map((spec, index) => ({
  key: String(spec.id),
  name: spec.name,
  color: chartFallbackPalette[index % chartFallbackPalette.length],
  points: spec.amounts.map((amount, idx) => ({
    year: 2021 + idx,
    amount,
    partial: idx === spec.amounts.length - 1,
  })),
  growthPercent: spec.growth,
  firstYear: 2021,
  firstAmount: spec.amounts[0],
  latestYear: 2026,
  latestAmount: spec.amounts[spec.amounts.length - 1],
}));

/** components/reports: multi-year category sparkline grid with partial year and show-all toggle. */
function SparklineGridExamples() {
  const mixedFavorable: CategorySparklineItem[] = [
    {
      key: 'market_value',
      name: 'Portfolio Value',
      color: chartSeriesColors.marketValue,
      points: [
        { year: 2023, amount: 68400 },
        { year: 2024, amount: 88200 },
        { year: 2025, amount: 117500 },
      ],
      growthPercent: 71.8,
      firstYear: 2023,
      firstAmount: 68400,
      latestYear: 2025,
      latestAmount: 117500,
      favorable: 'up',
    },
    {
      key: 'commissions',
      name: 'Commissions',
      color: chartSeriesColors.trading,
      points: [
        { year: 2023, amount: 240 },
        { year: 2024, amount: 295 },
        { year: 2025, amount: 345 },
      ],
      growthPercent: 43.8,
      firstYear: 2023,
      firstAmount: 240,
      latestYear: 2025,
      latestAmount: 345,
      favorable: 'down',
    },
  ];
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="12 categories with partial current year">
        <CategorySparklineGrid items={sparklineItems} selectedYear={2025} currencySymbol="€" onSelect={() => {}} />
      </Example>
      <Example title="Mixed favorable directions per card">
        <CategorySparklineGrid items={mixedFavorable} selectedYear={2025} currencySymbol="€" favorable="up" />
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

type RichSummarySample = {
  key: string;
  category: string;
  color: string | null;
  count: number;
  total: number;
  share: number;
  mandatory: number;
  regular: number;
};

const richCounts = [24, 118, 7, 14, 29, 19];
const richRows: RichSummarySample[] = sixCategories.map((slice, index) => ({
  key: slice.key,
  category: slice.name,
  color: slice.color,
  count: richCounts[index] ?? 10,
  total: slice.amount,
  share: slice.share,
  mandatory: index === 2 ? 0 : index % 2 === 0 ? slice.amount : slice.amount * 0.65,
  regular: index % 3 === 0 ? slice.amount * 0.75 : 0,
}));

const richTotal: RichSummarySample = {
  key: 'total',
  category: 'Total',
  color: null,
  count: richRows.reduce((acc, row) => acc + row.count, 0),
  total: richRows.reduce((acc, row) => acc + row.total, 0),
  share: 100,
  mandatory: richRows.reduce((acc, row) => acc + row.mandatory, 0),
  regular: richRows.reduce((acc, row) => acc + row.regular, 0),
};

const richColumns: ReportColumn<RichSummarySample>[] = [
  {
    key: 'category',
    header: 'Category',
    kind: 'text',
    sortable: true,
    value: (row) => row.category,
    color: (row) => row.color,
  },
  { key: 'count', header: 'Txns', kind: 'count', sortable: true, value: (row) => row.count },
  { key: 'total', header: 'Total', kind: 'amount', sortable: true, value: (row) => row.total },
  {
    key: 'share',
    header: 'Share',
    kind: 'shareBar',
    sortable: true,
    value: (row) => row.share,
    barColor: (row) => row.color,
  },
  {
    key: 'mandatory',
    header: 'Mandatory',
    kind: 'amount',
    sortable: true,
    muteZero: true,
    value: (row) => row.mandatory,
  },
  { key: 'regular', header: 'Regular', kind: 'amount', sortable: true, muteZero: true, value: (row) => row.regular },
];

/** components/reports: the report table, as Expense Summary shows it. */
function TableExamples() {
  const six = summaryOf(sixCategories);
  const [selectedKey, setSelectedKey] = useState<string | null>(richRows[0].key);

  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="Expense Summary">
        <ReportTable columns={summaryColumns(sixTotal)} rows={six.rows} total={six.total} />
      </Example>
      <Example title="Sortable with color dots, share bars, counts, and drill-down">
        <ReportTable
          columns={richColumns}
          rows={richRows}
          total={richTotal}
          rowKey={(row) => row.key}
          selectedKey={selectedKey}
          onRowClick={(row) => setSelectedKey((prev) => (prev === row.key ? null : row.key))}
          renderExpanded={(row) => (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-heading">{row.category} breakdown</span>
                <span className="font-caption text-text-muted">
                  Average expense: {withSymbol(formatAmount(row.total / row.count), '€')}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-6">
                <div className="flex flex-col">
                  <span className="font-caption text-text-muted">Optional</span>
                  <span className="font-numeric text-text">
                    {withSymbol(formatAmount(row.total - row.mandatory), '€')}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-caption text-text-muted">One-off</span>
                  <span className="font-numeric text-text">
                    {withSymbol(formatAmount(row.total - row.regular), '€')}
                  </span>
                </div>
              </div>
            </div>
          )}
        />
      </Example>

      <Example title="With zeroLabel (Settled)">
        <ReportTable
          rows={[
            { id: 1, name: 'Income Tax', due: 0 },
            { id: 2, name: 'Military Tax', due: 120.5 },
          ]}
          total={{ id: 0, name: 'Total', due: 120.5 }}
          currencySymbol="€"
          rowKey={(r) => String(r.id)}
          columns={[
            {
              key: 'name',
              header: 'Category',
              kind: 'text',
              value: (r) => r.name,
            },
            {
              key: 'due',
              header: 'Due',
              kind: 'amount',
              zeroLabel: 'Settled',
              value: (r) => r.due,
            },
          ]}
        />
      </Example>
      <Example title="With footerRows above Net Total">
        <ReportTable
          rows={[
            { id: 1, name: 'Monobank', amount: 40000 },
            { id: 2, name: 'Cash', amount: 3000 },
          ]}
          footerRows={[{ id: 'tax', name: 'Taxes Due', amount: -1500 }]}
          total={{ id: 'total', name: 'Net Total', amount: 41500 }}
          currencySymbol="€"
          rowKey={(r) => String(r.id)}
          columns={[
            { key: 'name', header: 'Institution', kind: 'text', value: (r) => r.name },
            {
              key: 'amount',
              header: 'Balance',
              kind: 'amount',
              value: (r) => r.amount,
            },
          ]}
        />
      </Example>
      <Example title="With badge, tone, minWidth, minDecimals, and without total">
        <ReportTable
          rows={[
            { id: 'vwce', name: 'VWCE', qty: 120.5, gain: 4200, closed: false },
            { id: 'aapl', name: 'AAPL', qty: 0, gain: -350, closed: true },
          ]}
          currencySymbol="€"
          rowKey={(r) => r.id}
          columns={[
            {
              key: 'name',
              header: 'Stock',
              kind: 'text',
              minWidth: 'min-w-[13rem]',
              badge: (r) => (r.closed ? 'Closed' : null),
              value: (r) => r.name,
            },
            {
              key: 'qty',
              header: 'Qty',
              kind: 'count',
              decimals: 4,
              minDecimals: 2,
              value: (r) => r.qty,
            },
            {
              key: 'gain',
              header: 'Gain',
              kind: 'amount',
              tone: (r) => (r.gain > 0 ? 'success' : r.gain < 0 ? 'danger' : null),
              value: (r) => r.gain,
            },
          ]}
        />
      </Example>
    </div>
  );
}

/** components/reports: report period context strip with optional unconverted warning. */
function PeriodBarExamples() {
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="Full year">
        <ReportPeriodBar period="Jan – Dec 2025" monthlyNote="12 whole months" />
      </Example>
      <Example title="Partial year with unconverted warning">
        <ReportPeriodBar
          period="Jan 1, 2026 – Jul 15, 2026"
          monthlyNote="6 whole months (Jan – Jun)"
          note={{ label: 'Tax Year', value: '2026' }}
          unconverted={{ count: 3, currencies: ['UAH', 'PLN'], onOpenCurrencies: () => {} }}
        />
      </Example>
      <Example title="With extra portfolio notes">
        <ReportPeriodBar
          period="2025-01-01 – 2025-12-31"
          monthlyNote="Jan–Dec · 12 whole months"
          extra={<MessageBox kind="warning">1 stock without a price: VWCE</MessageBox>}
        />
      </Example>
    </div>
  );
}

/** components/reports: KPI strip in full-year, partial-year, and incomes configurations. */
function KpiStripExamples() {
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="Full year (Expenses)">
        <KpiStrip>
          <KpiTotalCard
            title="Expenses"
            amount={147675.48}
            currencySymbol="€"
            count={412}
            isPartial={false}
            previousYear={2024}
            yoyPercent={-4.2}
            favorable="down"
          />
          <KpiAverageCard
            amount={12306.29}
            wholeMonths={12}
            currencySymbol="€"
            footer={`Avg per expense: ${withSymbol(formatAmount(147675.48 / 412), '€')}`}
          />
          <KpiSplitCard
            title="Spending Structure"
            span={2}
            currencySymbol="€"
            bars={[
              {
                ariaLabel: 'Mandatory Share',
                leftLabel: 'Mandatory',
                leftAmount: 91558.8,
                leftPercent: 62.0,
                leftColor: chartSeriesColors.mandatory,
                rightLabel: 'Optional',
                rightAmount: 56116.68,
                rightColor: chartSeriesColors.nonMandatory,
              },
              {
                ariaLabel: 'Regular Share',
                leftLabel: 'Regular',
                leftAmount: 104849.59,
                leftPercent: 71.0,
                leftColor: chartSeriesColors.regular,
                rightLabel: 'One-off',
                rightAmount: 42825.89,
                rightColor: chartSeriesColors.nonRegular,
              },
            ]}
          />
        </KpiStrip>
      </Example>
      <Example title="Partial year (Incomes)">
        <KpiStrip>
          <KpiTotalCard
            title="Incomes"
            amount={108200}
            currencySymbol="€"
            count={82}
            isPartial
            previousYear={2025}
            yoyPercent={9.4}
            favorable="up"
          />
          <KpiAverageCard
            amount={10820}
            wholeMonths={10}
            currencySymbol="€"
            footer={`Projected full year: ${withSymbol(formatCompactAmount(129840), '€')}`}
          />
          <KpiSplitCard
            title="Income Structure"
            span={2}
            currencySymbol="€"
            bars={[
              {
                ariaLabel: 'Active and Passive Share',
                leftLabel: 'Active',
                leftAmount: 98040,
                leftPercent: 90.6,
                leftColor: chartSeriesColors.active,
                rightLabel: 'Passive',
                rightAmount: 10160,
                rightColor: chartSeriesColors.passive,
              },
              {
                ariaLabel: 'Net Income and Expected Tax Share',
                leftLabel: 'Net Income',
                leftAmount: 89510,
                leftPercent: 82.7,
                leftColor: chartSeriesColors.netIncome,
                rightLabel: 'Expected Tax',
                rightAmount: 18690,
                rightColor: chartSeriesColors.expectedTax,
              },
            ]}
          />
        </KpiStrip>
      </Example>
      <Example title="Cash Flow (Net Savings + Net Invested + Structure)">
        <KpiStrip>
          <KpiMetricCard
            title="Net Savings"
            amount={34820}
            currencySymbol="$"
            badge="38.6% of Net Income"
            previousYear={2025}
            isPartial
            yoyPercent={14.2}
          />
          <KpiMetricCard
            title="Net Invested"
            amount={25840}
            currencySymbol="$"
            badge="28.7% of Net Income"
            previousYear={2025}
            isPartial
            yoyPercent={18.4}
          />
          <KpiSplitCard
            title="Cash Flow Structure"
            span={2}
            currencySymbol="$"
            bars={[
              {
                ariaLabel: 'Net Income vs Taxes & Fees',
                leftLabel: 'Net Income',
                leftAmount: 90120,
                leftPercent: 83.3,
                leftColor: chartSeriesColors.netIncome,
                rightLabel: 'Taxes & Fees',
                rightAmount: 18080,
                rightColor: chartSeriesColors.taxes,
              },
              {
                ariaLabel: 'Invested vs Liquid Cash',
                leftLabel: 'Invested',
                leftAmount: 25840,
                leftPercent: 74.2,
                leftColor: chartSeriesColors.invested,
                rightLabel: 'Liquid Cash',
                rightAmount: 8980,
                rightColor: chartSeriesColors.liquidCash,
              },
            ]}
          />
        </KpiStrip>
      </Example>
      <Example title="Taxes & Fees (rise + due)">
        <KpiStrip>
          <KpiBurdenCard
            title="Taxes & Fees"
            amount={18029}
            grossIncome={100000}
            currencySymbol="€"
            isPartial
            previousYear={2025}
            yoyPercent={12.4}
          />
          <KpiTaxesDueCard taxYear={2026} due={2000} paid={12000} expected={14000} currencySymbol="€" />
          <KpiSplitCard
            title="Burden Structure"
            span={2}
            currencySymbol="€"
            bars={[
              {
                ariaLabel: 'Taxes and Fees Share',
                leftLabel: 'Taxes',
                leftAmount: 17450,
                leftPercent: 96.8,
                leftColor: chartSeriesColors.taxes,
                rightLabel: 'Fees',
                rightAmount: 579,
                rightColor: chartSeriesColors.fees,
              },
              {
                ariaLabel: 'Direct and Withheld Share',
                leftLabel: 'Direct',
                leftAmount: 12430,
                leftPercent: 71.2,
                leftColor: chartSeriesColors.direct,
                rightLabel: 'Withheld',
                rightAmount: 5020,
                rightColor: chartSeriesColors.withheld,
              },
            ]}
          />
        </KpiStrip>
      </Example>
      <Example title="Taxes & Fees (fall, no change, Settled)">
        <KpiStrip>
          <KpiBurdenCard
            title="Taxes & Fees"
            amount={14200}
            grossIncome={100000}
            currencySymbol="€"
            previousYear={2024}
            yoyPercent={-6.5}
          />
          <KpiBurdenCard
            title="Taxes & Fees"
            amount={14200}
            grossIncome={100000}
            currencySymbol="€"
            previousYear={2024}
            yoyPercent={0}
          />
          <KpiTaxesDueCard taxYear={2025} due={0} paid={14200} expected={14200} currencySymbol="€" />
        </KpiStrip>
      </Example>
      <Example title="Investments (KpiMetricCard and KpiSplitCard badge)">
        <KpiStrip>
          <KpiMetricCard
            title="Portfolio Value"
            amount={27200}
            currencySymbol="€"
            badge={<span className="font-caption text-text-muted">4 stocks · 2 brokers</span>}
            yoyPercent={-8.4}
            previousYear={2024}
            footerRight={<span className="font-caption text-danger tabular-nums">Loss: -2.1k €</span>}
          />
          <KpiMetricCard
            title="Net Dividends"
            amount={850}
            currencySymbol="€"
            badge={<span className="font-caption text-text-muted">Gross 1k €</span>}
            yoyPercent={25}
            previousYear={2024}
          />
          <KpiSplitCard
            title="Portfolio Structure"
            span={2}
            currencySymbol="€"
            badge={
              <span className="font-caption shrink-0 rounded-full bg-danger-soft px-2 py-0.5 font-medium text-danger-text">
                Unrealized Loss
              </span>
            }
            bars={[
              {
                ariaLabel: 'Market Value and Unrealized Loss',
                leftLabel: 'Market Value',
                leftAmount: 27200,
                leftPercent: 90.7,
                leftColor: chartSeriesColors.costBasis,
                rightLabel: 'Unrealized Loss',
                rightAmount: 2800,
                rightColor: chartSeriesColors.unrealizedLoss,
              },
            ]}
          />
        </KpiStrip>
      </Example>
    </div>
  );
}

const quadrantSamples: QuadrantCardData[] = [
  {
    key: 'fixed_essentials',
    title: 'Fixed Essentials',
    subtitle: 'Mandatory · Regular',
    description: 'Committed baseline bills',
    color: chartSeriesColors.quadrantFixed,
    mandatory: true,
    regular: true,
    total: 86400.0,
    share: 58.5,
    monthlyAverage: 7200.0,
    subscription: 4200.0,
    subscriptionShare: 4.9,
    topCategories: [
      { categoryId: 1, name: 'Bills', amount: 68200.0 },
      { categoryId: 2, name: 'Groceries', amount: 18200.0 },
    ],
  },
  {
    key: 'irregular_essentials',
    title: 'Irregular Essentials',
    subtitle: 'Mandatory · One-off',
    description: 'Essential but lumpy costs',
    color: chartSeriesColors.quadrantIrregular,
    mandatory: true,
    regular: false,
    total: 18750.0,
    share: 12.7,
    monthlyAverage: 1562.5,
    subscription: 0,
    subscriptionShare: 0,
    topCategories: [
      { categoryId: 6, name: 'Healthcare', amount: 9400.0 },
      { categoryId: 5, name: 'Household', amount: 5250.0 },
      { categoryId: 4, name: 'Education', amount: 4100.0 },
    ],
  },
  {
    key: 'recurring_lifestyle',
    title: 'Recurring Lifestyle',
    subtitle: 'Optional · Regular',
    description: 'Subscriptions and habits',
    color: chartSeriesColors.quadrantLifestyle,
    mandatory: false,
    regular: true,
    total: 15825.48,
    share: 10.7,
    monthlyAverage: 1318.79,
    subscription: 7850.0,
    subscriptionShare: 49.6,
    topCategories: [
      { categoryId: 7, name: 'Software', amount: 3496.0 },
      { categoryId: 9, name: 'Entertainment', amount: 6120.0 },
    ],
  },
  {
    key: 'one_off_discretionary',
    title: 'One-off Discretionary',
    subtitle: 'Optional · One-off',
    description: 'Easiest to pause or trim',
    color: chartSeriesColors.quadrantDiscretionary,
    mandatory: false,
    regular: false,
    total: 26700.0,
    share: 18.1,
    monthlyAverage: 2225.0,
    subscription: 400.0,
    subscriptionShare: 1.5,
    topCategories: [
      { categoryId: 3, name: 'Vacation', amount: 18200.0 },
      { categoryId: 8, name: 'Electronics', amount: 5400.0 },
      { categoryId: 11, name: 'Gifts', amount: 3100.0 },
    ],
  },
];

/** components/reports: 2x2 spending flexibility matrix. */
function QuadrantMatrixExamples() {
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="2x2 flexibility cards">
        <QuadrantMatrix quadrants={quadrantSamples} currencySymbol="€" onOpenQuadrant={() => {}} />
      </Example>
    </div>
  );
}

function SubscriptionsSpotlightExamples() {
  const subscriptionMark = (
    <Tooltip content="Subscription">
      <CircleDollarSign
        role="img"
        aria-label="Subscription"
        className="inline-block size-3.5 shrink-0"
        style={{ color: chartSeriesColors.subscription }}
      />
    </Tooltip>
  );
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="Subscriptions spotlight">
        <SubscriptionsSpotlightCard
          total={12450.0}
          monthlyAverage={1037.5}
          annualizedTotal={null}
          isPartial={false}
          mandatory={4200.0}
          nonMandatory={8250.0}
          mandatoryPercent={33.7}
          items={topRecordItems.map((item, idx) => ({
            ...item,
            mark: idx === 1 || idx === 2 ? subscriptionMark : undefined,
          }))}
          currency="EUR"
          currencySymbol="€"
          onOpenSubscriptions={() => {}}
        />
      </Example>
    </div>
  );
}

const topPassiveItems: TopRecordItem[] = [
  {
    key: 'dividends:1',
    id: 1,
    date: '2026-11-18',
    description: 'Quarterly Dividend (IBKR)',
    category: 'Dividends',
    color: chartSeriesColors.dividends,
    originalAmount: 640,
    originalCurrency: 'USD',
    amount: 588.8,
    mark: (
      <span className="font-caption shrink-0 rounded-full bg-surface-subtle px-2 py-0.5 text-text-secondary">VOO</span>
    ),
  },
  {
    key: 'incomes:2',
    id: 2,
    date: '2026-09-05',
    description: 'Parking Spot Lease — Sep',
    category: 'Rental Income',
    color: chartFallbackPalette[6],
    originalAmount: 300,
    originalCurrency: 'EUR',
    amount: 300,
  },
];

function PassiveIncomeSpotlightExamples() {
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="Passive income spotlight">
        <PassiveIncomeSpotlightCard
          total={10160}
          sharePercent={9.4}
          monthlyAverage={1016}
          annualizedTotal={12192}
          isPartial
          dividends={6680}
          passiveIncomes={3480}
          items={topPassiveItems}
          currency="EUR"
          currencySymbol="€"
          onOpenPassive={() => {}}
          onOpenDividends={() => {}}
        />
      </Example>
      <Example title="Empty state">
        <PassiveIncomeSpotlightCard
          total={0}
          sharePercent={0}
          monthlyAverage={0}
          annualizedTotal={null}
          isPartial={false}
          dividends={0}
          passiveIncomes={0}
          items={[]}
          currency="EUR"
          currencySymbol="€"
        />
      </Example>
    </div>
  );
}

function CommissionsSpotlightExamples() {
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="Commissions spotlight">
        <CommissionsSpotlightCard
          total={464}
          trading={368}
          service={96}
          tradingPercent={79.3}
          tradeCount={35}
          averagePerTrade={10.51}
          items={[
            { key: '1', name: 'Interactive Brokers', total: 232, percent: 50, tradeCount: 17, averagePerTrade: 10.82 },
            { key: '2', name: 'Freedom24', total: 172, percent: 37.1, tradeCount: 11, averagePerTrade: 12.36 },
            { key: '3', name: 'Trading 212', total: 60, percent: 12.9, tradeCount: 7, averagePerTrade: 6.86 },
          ]}
          currencySymbol="€"
          onOpenCommissions={() => {}}
        />
      </Example>
      <Example title="Empty state">
        <CommissionsSpotlightCard
          total={0}
          trading={0}
          service={0}
          tradingPercent={null}
          tradeCount={0}
          averagePerTrade={null}
          items={[]}
          currencySymbol="€"
        />
      </Example>
    </div>
  );
}

function DividendsSpotlightExamples() {
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="Dividends spotlight">
        <DividendsSpotlightCard
          gross={6680}
          net={5677}
          netPercent={85.0}
          netMonthlyAverage={567.7}
          netAnnualized={6812.4}
          isPartial
          items={[
            { ticker: 'VOO', gross: 1920, net: 1631, percent: 28.7 },
            { ticker: 'SCHD', gross: 1840, net: 1564, percent: 27.5 },
            { ticker: 'BND', gross: 1180, net: 1003, percent: 17.7 },
          ]}
          currencySymbol="€"
          onSelectStock={() => {}}
          onOpenDividends={() => {}}
        />
      </Example>
      <Example title="Empty state">
        <DividendsSpotlightCard
          gross={0}
          net={0}
          netPercent={null}
          netMonthlyAverage={0}
          netAnnualized={null}
          isPartial={false}
          items={[]}
          currencySymbol="€"
        />
      </Example>
    </div>
  );
}

const currencyMixItems: CurrencyMixItem[] = [
  { currency: 'EUR', amount: 101010.02, percent: 68.4, count: 264 },
  { currency: 'USD', amount: 28353.69, percent: 19.2, count: 68 },
  { currency: 'UAH', amount: 13438.47, percent: 9.1, count: 59 },
  { currency: 'CZK', amount: 4873.3, percent: 3.3, count: 21 },
];

/** components/reports: multi-currency breakdown. */
function CurrencyMixExamples() {
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="Multi-currency breakdown">
        <CurrencyMixCard items={currencyMixItems} currencySymbol="€" onSelectCurrency={() => {}} />
      </Example>
    </div>
  );
}

const topRecordItems: TopRecordItem[] = [
  {
    id: 101,
    date: '2025-08-14',
    description: 'Summer family trip flights and hotel booking in northern Italy',
    category: 'Vacation',
    color: chartFallbackPalette[2],
    originalAmount: 4250.0,
    originalCurrency: 'EUR',
    amount: 4250.0,
  },
  {
    id: 102,
    date: '2025-03-02',
    description: 'Annual tuition installment',
    category: 'Education',
    color: chartFallbackPalette[3],
    originalAmount: 3100.0,
    originalCurrency: 'USD',
    amount: 2865.4,
  },
  {
    id: 103,
    date: '2025-11-19',
    description: null,
    category: 'Bills',
    color: chartFallbackPalette[0],
    originalAmount: 2150.0,
    originalCurrency: 'EUR',
    amount: 2150.0,
  },
  {
    id: 104,
    date: '2025-05-09',
    description: 'Replacement laptop for home office',
    category: 'Electronics',
    color: chartFallbackPalette[7],
    originalAmount: 48500.0,
    originalCurrency: 'CZK',
    amount: 1924.6,
  },
];

/** components/reports: bank commissions spotlight card and empty state. */
function BankCommissionsSpotlightExamples() {
  const institutions: BankCommissionInstitutionItem[] = [
    {
      key: '1',
      name: 'Wise',
      color: chartFallbackPalette[0],
      commissions: 164,
      hiddenFees: 118,
      total: 282,
      percent: (282 / 434) * 100,
      count: 20,
    },
    {
      key: '2',
      name: 'Monobank',
      color: chartFallbackPalette[1],
      commissions: 74,
      hiddenFees: 78,
      total: 152,
      percent: (152 / 434) * 100,
      count: 12,
    },
  ];
  const topHiddenFees: TopRecordItem[] = [
    {
      key: 'h1',
      id: 1,
      date: '2026-09-14',
      description: 'Wise',
      category: 'Hidden Fee',
      color: feeTypeColors.hidden_fee,
      originalAmount: 60,
      originalCurrency: 'USD',
      amount: 55,
    },
  ];
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="With bank commissions and hidden fees">
        <BankCommissionsSpotlightCard
          total={434}
          monthlyAverage={43.4}
          wholeMonths={10}
          commissions={238}
          commissionsPercent={(238 / 434) * 100}
          hiddenFees={196}
          hiddenFeesPercent={(196 / 434) * 100}
          institutions={institutions}
          topHiddenFees={topHiddenFees}
          currency="EUR"
          currencySymbol="€"
          onOpenCommissions={() => {}}
          onOpenTransfers={() => {}}
        />
      </Example>
      <Example title="Empty state">
        <BankCommissionsSpotlightCard
          total={0}
          monthlyAverage={0}
          wholeMonths={12}
          commissions={0}
          commissionsPercent={0}
          hiddenFees={0}
          hiddenFeesPercent={0}
          institutions={[]}
          topHiddenFees={[]}
          currency="EUR"
          currencySymbol="€"
        />
      </Example>
    </div>
  );
}

/** components/reports: ranked top records list and empty state. */
function TopRecordsExamples() {
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="Ranked list">
        <TopRecordsCard items={topRecordItems} currency="EUR" currencySymbol="€" />
      </Example>
      <Example title="Empty state">
        <TopRecordsCard items={[]} currency="EUR" currencySymbol="€" emptyText="No records in this period" />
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

/** components/reports: donut chart, line chart, and sparkline grid. */
export function ReportChartsPage() {
  return (
    <div className="flex flex-col gap-8">
      <Section title="Donut chart">
        <DonutExamples />
      </Section>
      <Section title="Line chart">
        <LineExamples />
      </Section>
      <Section title="Category sparkline grid">
        <SparklineGridExamples />
      </Section>
    </div>
  );
}

const waterfallSteps: WaterfallStep[] = [
  {
    key: 'gross_income',
    label: 'Gross Income',
    amount: 108200,
    kind: 'total',
    color: chartSeriesColors.grossIncome,
    note: 'Incomes + Dividends',
  },
  { key: 'taxes', label: 'Taxes', amount: -17450, kind: 'change', color: chartSeriesColors.taxes },
  { key: 'fees', label: 'Fees', amount: -630, kind: 'change', color: chartSeriesColors.fees },
  { key: 'net_income', label: 'Net Income', amount: 90120, kind: 'total', color: chartSeriesColors.netIncome },
  { key: 'expenses', label: 'Expenses', amount: -55300, kind: 'change', color: chartSeriesColors.expenses },
  { key: 'net_savings', label: 'Net Savings', amount: 34820, kind: 'total', color: chartSeriesColors.netSavings },
];

/** components/reports: waterfall chart. */
function WaterfallExamples() {
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="Cash flow waterfall">
        <WaterfallChart steps={waterfallSteps} currencySymbol="$" />
      </Example>
    </div>
  );
}

/** components/reports: ranked bars, stacked bars, waterfall, the arrows of two years, and share shift. */
export function ReportBarsPage() {
  return (
    <div className="flex flex-col gap-8">
      <Section title="Ranked bars chart">
        <RankedBarsExamples />
      </Section>
      <Section title="Stacked bar chart">
        <StackedBarExamples />
      </Section>
      <Section title="Runway bars chart">
        <RunwayBarsChart
          scenarios={[
            {
              key: 'minimum',
              title: 'Minimum',
              monthlySpend: 2500,
              covered: true,
              withoutPassive: { total_months: 48, years: 4, months: 0 },
              withPassive: null,
            },
            {
              key: 'baseline',
              title: 'Current Baseline',
              monthlySpend: 4000,
              covered: false,
              withoutPassive: { total_months: 30, years: 2, months: 6 },
              withPassive: { total_months: 48, years: 4, months: 0 },
            },
            {
              key: 'stress',
              title: 'Stress Test',
              monthlySpend: 5200,
              covered: false,
              withoutPassive: { total_months: 23, years: 1, months: 11 },
              withPassive: { total_months: 32, years: 2, months: 8 },
            },
          ]}
          currencySymbol="€"
        />
      </Section>
      <Section title="Waterfall chart">
        <WaterfallExamples />
      </Section>
      <Section title="Paired bars chart">
        <div className="flex w-full flex-col gap-8">
          <PairedBarsExamples />
          <PairedBarsChart
            yearA={2025}
            yearB={2026}
            currencySymbol="€"
            favorable="down"
            groups={[
              {
                key: 'travel',
                label: 'Travel & Vacation',
                color: chartFallbackPalette[6],
                valueA: 5556,
                valueB: 6756,
                diff: 1200,
                percent: 21.6,
              },
              {
                key: 'groceries',
                label: 'Groceries & Dining',
                color: chartFallbackPalette[2],
                valueA: 10046,
                valueB: 10920,
                diff: 874,
                percent: 8.7,
              },
              {
                key: 'transport',
                label: 'Transport & Auto',
                color: chartFallbackPalette[5],
                valueA: 3818,
                valueB: 3579,
                diff: -239,
                percent: -6.3,
              },
              {
                key: 'gifts',
                label: 'Gifts',
                color: chartFallbackPalette[4],
                valueA: 310,
                valueB: 520,
                diff: 210,
                percent: 67.7,
              },
              {
                key: 'pets',
                label: 'Pets',
                color: chartFallbackPalette[7],
                valueA: 640,
                valueB: 455,
                diff: -185,
                percent: -28.9,
              },
            ]}
          />
        </div>
      </Section>
      <Section title="Share shift chart">
        <ShareShiftExamples />
      </Section>
    </div>
  );
}

/** components/reports: the chart tooltip. */
export function ReportTooltipPage() {
  return (
    <Section title="Chart tooltip">
      <TooltipExamples />
    </Section>
  );
}

/** components/reports: the report table. */
export function ReportTablePage() {
  return (
    <div className="flex flex-col gap-8">
      <Section title="Report table">
        <TableExamples />
      </Section>
      <Section title="Comparison table columns">
        <ComparisonTableExamples />
      </Section>
    </div>
  );
}

/** components/reports: holding drill-down panel with sub-positions table and activity tiles. */
function HoldingDrilldownExamples() {
  return (
    <HoldingDrilldown
      title="VWCE"
      color={chartFallbackPalette[0]}
      badge="Equities"
      subtitle="Close 120.50 EUR (2025-12-31)"
      tableTitle="Held Across Brokers"
      columns={[
        { key: 'name', header: 'Broker', kind: 'text', value: (r: { name: string }) => r.name },
        {
          key: 'qty',
          header: 'Quantity',
          kind: 'count',
          decimals: 4,
          minDecimals: 0,
          value: (r: { qty: number }) => r.qty,
        },
        { key: 'val', header: 'Market Value', kind: 'amount', value: (r: { val: number }) => r.val },
      ]}
      rows={[
        { key: 'ibkr', name: 'Interactive Brokers', qty: 300, val: 36150 },
        { key: 'f24', name: 'Freedom24', qty: 100, val: 12050 },
      ]}
      rowKey={(r) => r.key}
      activityTitle="2025 Activity & Costs"
      tiles={[
        { label: 'Invested in 2025', value: '12,000.00 €' },
        { label: 'Net Dividends', value: '850.00 €', tone: 'success' },
        { label: 'Withholding Taxes', value: '150.00 €', tone: 'danger' },
        { label: 'Commissions', value: '24.00 €', tone: 'danger' },
      ]}
      currencySymbol="€"
      onOpen={() => {}}
      onClose={() => {}}
    />
  );
}

/** components/reports: the drill-downs of a breakdown row. */
function RowDrilldownExamples() {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(
    (label, index) => ({ label, amount: [420, 380, 0, 510, 460, 0, 720, 390, 410, 0, 450, 640][index] }),
  );
  return (
    <div className="flex w-full flex-col gap-6">
      <Example title="Month bars">
        <div className="w-80">
          <MonthBars months={months} color={chartFallbackPalette[0]} currencySymbol="€" />
        </div>
      </Example>
      <Example title="Records: months and largest records">
        <RecordDrilldown
          title="Groceries"
          color={chartFallbackPalette[0]}
          note="48 expenses · Avg 91.25 €"
          monthsTitle="Monthly Spending (2025)"
          months={months}
          recordsTitle="Largest Expenses"
          records={{ status: 'ready', items: topRecordItems }}
          errorText="Could not load largest expenses"
          emptyText="No expenses in this category"
          currency="EUR"
          currencySymbol="€"
          actions={[{ label: 'View in Data → Expenses', onClick: () => {} }]}
          onClose={() => {}}
        />
      </Example>
      <Example title="Records: loading">
        <RecordDrilldown
          title="Groceries"
          color={chartFallbackPalette[0]}
          monthsTitle="Monthly Spending (2025)"
          months={months}
          recordsTitle="Largest Expenses"
          records={undefined}
          errorText="Could not load largest expenses"
          emptyText="No expenses in this category"
          currency="EUR"
          currencySymbol="€"
          onClose={() => {}}
        />
      </Example>
      <Example title="Records: could not load">
        <RecordDrilldown
          title="Groceries"
          color={chartFallbackPalette[0]}
          monthsTitle="Monthly Spending (2025)"
          months={months}
          recordsTitle="Largest Expenses"
          records={{ status: 'error' }}
          errorText="Could not load largest expenses"
          emptyText="No expenses in this category"
          currency="EUR"
          currencySymbol="€"
          onClose={() => {}}
        />
      </Example>
      <Example title="Parts with shares and counts">
        <ShareDrilldown
          title="Brokerage Commissions by Institution"
          color={chartFallbackPalette[1]}
          nameHeader="Institution"
          parts={[
            { key: 'ibkr', name: 'Interactive Brokers', amount: 184.5, percent: 71.2, count: 38 },
            { key: 'f24', name: 'Freedom24', amount: 74.6, percent: 28.8, count: 9 },
          ]}
          showCount
          currencySymbol="€"
          actions={[{ label: 'View in Data → Commissions', onClick: () => {} }]}
          onClose={() => {}}
        />
      </Example>
      <Example title="Paid against expected">
        <PaidExpectedDrilldown
          title="Salary · 2025 Tax Year"
          color={chartFallbackPalette[2]}
          label="Salary"
          paid={6200}
          expected={9000}
          currencySymbol="€"
          actions={[
            { label: 'Edit Expected Rate', onClick: () => {} },
            { label: 'View in Data → Taxes', onClick: () => {} },
          ]}
          onClose={() => {}}
        />
      </Example>
    </div>
  );
}

/** components/reports: all-time portfolio return summary strip and proportion bars. */
function AllTimeReturnExamples() {
  return (
    <AllTimeReturnCard
      invested={50000}
      costBasis={46000}
      unrealized={9000}
      unrealizedPercent={18}
      realized={1200}
      realizedPercent={2.4}
      dividends={2400}
      dividendsPercent={4.8}
      taxes={360}
      taxesPercent={0.72}
      commissions={140}
      commissionsPercent={0.28}
      fees={500}
      feesPercent={1.0}
      currencySymbol="€"
    />
  );
}

function PairedBarsExamples() {
  return (
    <PairedBarsChart
      yearA={2025}
      yearB={2026}
      currencySymbol="€"
      groups={[
        {
          key: 'gross',
          label: 'Gross Income',
          color: chartSeriesColors.active,
          valueA: 90988,
          valueB: 99544,
          diff: 8556,
          percent: 9.4,
          favorable: 'up',
        },
        {
          key: 'taxes',
          label: 'Taxes',
          color: chartSeriesColors.taxes,
          valueA: 14665,
          valueB: 16054,
          diff: 1389,
          percent: 9.5,
          favorable: 'down',
        },
        {
          key: 'expenses',
          label: 'Expenses',
          color: chartSeriesColors.mandatory,
          valueA: 47086,
          valueB: 50876,
          diff: 3790,
          percent: 8.0,
          favorable: 'down',
        },
        {
          key: 'invested',
          label: 'Net Invested',
          color: chartSeriesColors.passive,
          valueA: 21528,
          valueB: 23773,
          diff: 2245,
          percent: 10.4,
          favorable: 'up',
        },
        {
          key: 'fees',
          label: 'Fees',
          color: chartSeriesColors.fees,
          valueA: 1240,
          valueB: 1180,
          diff: -60,
          percent: -4.8,
          favorable: 'down',
        },
        {
          key: 'liquid',
          label: 'Liquid Cash',
          color: chartSeriesColors.liquidCash,
          valueA: 6469,
          valueB: 6469,
          diff: 0,
          percent: 0,
          favorable: 'up',
        },
        {
          key: 'savings',
          label: 'Net Savings',
          valueA: -4200,
          valueB: 7661,
          diff: 11861,
          percent: 282.4,
          favorable: 'up',
        },
      ]}
    />
  );
}

function ShareShiftExamples() {
  return (
    <ShareShiftChart
      yearA={2025}
      yearB={2026}
      parts={[
        {
          key: 'expenses',
          name: 'Expenses',
          color: chartSeriesColors.mandatory,
          shareA: 51.8,
          shareB: 51.1,
          shift: -0.7,
        },
        { key: 'taxes', name: 'Taxes', color: chartSeriesColors.taxes, shareA: 16.1, shareB: 16.1, shift: 0 },
        { key: 'fees', name: 'Fees', color: chartSeriesColors.fees, shareA: 0.6, shareB: 0.5, shift: -0.1 },
        { key: 'invested', name: 'Invested', color: chartSeriesColors.active, shareA: 23.7, shareB: 23.9, shift: 0.2 },
        { key: 'cash', name: 'Liquid Cash', color: chartSeriesColors.netIncome, shareA: 7.8, shareB: 8.4, shift: 0.6 },
      ]}
    />
  );
}

function ComparisonBarExamples() {
  return (
    <>
      <Example title="Warnings of records without a rate">
        <ComparisonBar
          first={{ year: 2025, period: '2025-01-01 – 2025-12-31', unconverted: { count: 2, currencies: ['JPY'] } }}
          second={{ year: 2026, period: '2026-01-01 – 2026-12-03', unconverted: { count: 1, currencies: ['GBP'] } }}
          currency="EUR"
          onOpenCurrencies={() => {}}
        />
      </Example>
      <Example title="With extra warnings under the bar">
        <ComparisonBar
          first={{ year: 2025, period: '2025-01-01 – 2025-12-31' }}
          second={{ year: 2026, period: '2026-01-01 – 2026-12-03' }}
          extra={
            <MessageBox kind="warning">
              <div className="flex flex-col gap-1">
                <span>2025: Sold more than held: AAPL</span>
                <span>2026: 2 stocks without a price: VWCE, TSLA</span>
              </div>
            </MessageBox>
          }
        />
      </Example>
    </>
  );
}

function ComparisonCardExamples() {
  return (
    <KpiStrip>
      <ComparisonCard
        title="Gross Income"
        yearA={2025}
        yearB={2026}
        valueA={90988}
        valueB={99544}
        diff={8556}
        percent={9.4}
        currencySymbol="€"
        favorable="up"
      />
      <ComparisonCard
        title="Expenses"
        yearA={2025}
        yearB={2026}
        valueA={47086}
        valueB={50876}
        diff={3790}
        percent={8.0}
        currencySymbol="€"
        favorable="down"
      />
      <ComparisonCard
        title="Net Savings"
        yearA={2025}
        yearB={2026}
        valueA={28735}
        valueB={28735}
        diff={0}
        percent={0}
        currencySymbol="€"
        favorable="up"
      />
      <ComparisonCard
        title="Capital Runway"
        yearA={2025}
        yearB={2026}
        valueA={formatRunway({ total_months: 40, years: 3, months: 4 })}
        valueB={formatRunway({ total_months: 37, years: 3, months: 1 })}
        diff={-3}
        diffText={formatRunwayDelta(-3)}
        favorable="up"
      />
    </KpiStrip>
  );
}

function ComparisonTableExamples() {
  type Row = {
    name: string;
    a: number;
    b: number;
    diff: number;
    pct: number;
    shift: number | null;
    favorable: 'up' | 'down';
  };
  const rows: Row[] = [
    { name: 'Investment Portfolio', a: 102874, b: 131266, diff: 28392, pct: 27.6, shift: 1.9, favorable: 'up' },
    { name: 'Banks', a: 55108, b: 65568, diff: 10460, pct: 19.0, shift: -1.4, favorable: 'up' },
    { name: 'Taxes Due', a: 0, b: 1685, diff: 1685, pct: 100, shift: null, favorable: 'down' },
  ];
  const total: Row = { name: 'Net Worth', a: 161018, b: 199289, diff: 38271, pct: 23.8, shift: null, favorable: 'up' };
  const toneOf = (r: Row) =>
    Math.abs(r.diff) < 0.005 ? null : (r.favorable === 'up' ? r.diff > 0 : r.diff < 0) ? 'success' : 'danger';
  const columns: ReportColumn<Row>[] = [
    { key: 'name', header: 'Component', kind: 'text', value: (r) => r.name },
    { key: 'a', header: '2025', kind: 'amount', value: (r) => r.a },
    { key: 'b', header: '2026', kind: 'amount', value: (r) => r.b },
    { key: 'diff', header: 'Difference', kind: 'difference', value: (r) => r.diff, tone: toneOf },
    { key: 'pct', header: 'Change %', kind: 'percent', signed: true, value: (r) => r.pct, tone: toneOf },
    { key: 'shift', header: 'Share Shift', kind: 'shareShift', value: (r) => r.shift },
  ];
  return <ReportTable columns={columns} rows={rows} total={total} currencySymbol="€" />;
}

/** components/reports: the blocks a report is made of: period bar, KPI strip, quadrant matrix, and cards. */
export function ReportBlocksPage() {
  return (
    <div className="flex flex-col gap-8">
      <Section title="Report period bar">
        <PeriodBarExamples />
      </Section>
      <Section title="Comparison bar">
        <ComparisonBarExamples />
      </Section>
      <Section title="Comparison cards">
        <ComparisonCardExamples />
      </Section>
      <Section title="KPI strip">
        <KpiStripExamples />
      </Section>
      <Section title="All-time return card">
        <AllTimeReturnExamples />
      </Section>
      <Section title="Holding drill-down">
        <HoldingDrilldownExamples />
      </Section>
      <Section title="Row drill-downs">
        <RowDrilldownExamples />
      </Section>
      <Section title="Quadrant matrix">
        <QuadrantMatrixExamples />
      </Section>
      <Section title="Subscriptions spotlight">
        <SubscriptionsSpotlightExamples />
      </Section>
      <Section title="Passive income spotlight">
        <PassiveIncomeSpotlightExamples />
      </Section>
      <Section title="Bank commissions spotlight">
        <BankCommissionsSpotlightExamples />
      </Section>
      <Section title="Commissions spotlight">
        <CommissionsSpotlightExamples />
      </Section>
      <Section title="Dividends spotlight">
        <DividendsSpotlightExamples />
      </Section>
      <Section title="Currency mix card">
        <CurrencyMixExamples />
      </Section>
      <Section title="Top records card">
        <TopRecordsExamples />
      </Section>
      <Section title="Runway scenario cards">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <RunwayScenarioCard
            title="Minimum"
            badge="Mandatory only"
            badgeTone="success"
            monthlySpend={2500}
            currencySymbol="€"
            passiveCoveragePercent={104}
            covered={true}
            withoutPassive={{ total_months: 48, years: 4, months: 0 }}
            withPassive={null}
          />
          <RunwayScenarioCard
            title="Current Baseline"
            badge="Average"
            badgeTone="accent"
            monthlySpend={4000}
            currencySymbol="€"
            passiveCoveragePercent={37.5}
            covered={false}
            withoutPassive={{ total_months: 30, years: 2, months: 6 }}
            withPassive={{ total_months: 48, years: 4, months: 0 }}
          />
        </div>
      </Section>
    </div>
  );
}

/** components/reports: the report section, in every state. */
export function ReportSectionPage() {
  return (
    <Section title="Report section">
      <ReportSectionExamples />
    </Section>
  );
}

/** components/reports: the report page, with and without the Refresh pill. */
export function ReportPagePage() {
  return (
    <Section title="Report page">
      <ReportPageExamples />
    </Section>
  );
}
