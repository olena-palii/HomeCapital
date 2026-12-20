import type {
  CategorySparklineItem,
  ChartTooltipRow,
  MonthBar,
  ReportData,
  ReportPeriodBarProps,
  StackedBarPoint,
} from '../../components/reports';
import {
  countOf,
  formatAmount,
  formatCompactAmount,
  formatDate,
  formatSignedPercent,
  withSymbol,
} from '../../format/formatters';
import type { DateRange, MonthlyDateRange } from '@services';

export const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function shownOf<T>(data: ReportData<T>): T | undefined {
  return data.status === 'ready' ? data.data : data.status === 'loading' ? data.previous : undefined;
}

export function monthlyDivisorNote(wm: MonthlyDateRange): string {
  if (wm.months <= 0) return countOf(0, 'whole month');
  const fromIdx = Number(wm.from.slice(5, 7)) - 1;
  const toIdx = Number(wm.to.slice(5, 7)) - 1;
  const fromLabel = SHORT_MONTHS[fromIdx];
  const toLabel = SHORT_MONTHS[toIdx];
  const monthsText = countOf(wm.months, 'whole month');
  if (!fromLabel || !toLabel) return monthsText;
  return fromIdx === toIdx ? `${fromLabel} · ${monthsText}` : `${fromLabel}–${toLabel} · ${monthsText}`;
}

export function sparklineEndpoints(
  points: { year: number; amount: number; partial: boolean }[],
  fallbackYear: number,
): { first: { year: number; amount: number }; latest: { year: number; amount: number } } {
  const whole = points.filter((pt) => !pt.partial);
  const firstWhole = whole.find((pt) => pt.amount > 0);
  const latestWhole = whole[whole.length - 1];
  if (firstWhole && latestWhole && firstWhole.year !== latestWhole.year) {
    return { first: firstWhole, latest: latestWhole };
  }
  const first = points.find((pt) => pt.amount > 0) ?? points[0] ?? { year: fallbackYear, amount: 0 };
  const latest = points[points.length - 1] ?? { year: fallbackYear, amount: 0 };
  return { first, latest };
}

export function findScrollContainer(el: HTMLElement): HTMLElement | null {
  let parent = el.parentElement;
  while (parent) {
    const overflowY = getComputedStyle(parent).overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && parent.scrollHeight > parent.clientHeight) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return el.closest('main');
}

export type TrendMeta = { name: string; color: string; favorable?: 'up' | 'down' };

export function trendItems<K extends string>(
  rows: { key: K; points: { year: number; amount: number; partial: boolean }[]; growth_percent: number | null }[],
  metaOf: (key: K) => TrendMeta,
  selectedYear: number,
): CategorySparklineItem[] {
  return rows.map((row) => {
    const meta = metaOf(row.key);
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

export type HistoryLabels = Pick<StackedBarPoint, 'topLabel' | 'topLabelTone' | 'projectedTotal'> & {
  tooltipRows: ChartTooltipRow[];
};

export function historyLabels(
  point: { partial: boolean; annualized: number | null; yoy_percent: number | null },
  symbol: string,
  favorable: 'up' | 'down',
): HistoryLabels {
  const projected = point.partial && point.annualized !== null ? point.annualized : null;
  const change = point.yoy_percent;
  const labels: HistoryLabels = { projectedTotal: point.partial ? point.annualized : null, tooltipRows: [] };
  if (projected !== null) {
    labels.topLabel = `Est. ${withSymbol(formatCompactAmount(projected), symbol)}`;
    labels.topLabelTone = 'muted';
    labels.tooltipRows.push({ label: 'Projected full year', value: withSymbol(formatAmount(projected), symbol) });
  } else if (change !== null) {
    const good = favorable === 'up' ? change > 0 : change < 0;
    labels.topLabel = formatSignedPercent(change);
    labels.topLabelTone = change === 0 ? 'muted' : good ? 'success' : 'danger';
  }
  if (change !== null) labels.tooltipRows.push({ label: 'Change vs previous', value: formatSignedPercent(change) });
  return labels;
}

export function periodBarOf(
  summary:
    | { period: DateRange; whole_months: MonthlyDateRange; unconverted: { count: number; currencies: string[] } }
    | null
    | undefined,
  options: { noun?: string; onOpenCurrencies?: () => void } & Pick<ReportPeriodBarProps, 'note' | 'extra'> = {},
): ReportPeriodBarProps | null {
  if (!summary) return null;
  const { count, currencies } = summary.unconverted;
  return {
    period: `${formatDate(summary.period.from)} – ${formatDate(summary.period.to)}`,
    monthlyNote: monthlyDivisorNote(summary.whole_months),
    unconverted:
      count > 0
        ? { count, currencies, ...(options.noun && { noun: options.noun }), onOpenCurrencies: options.onOpenCurrencies }
        : undefined,
    note: options.note,
    extra: options.extra,
  };
}

export function monthBars(months: number[]): MonthBar[] {
  return SHORT_MONTHS.map((label, index) => ({ label, amount: months[index] ?? 0 }));
}

export function recordsNote(count: number, noun: string, total: number, symbol: string): string {
  const records = countOf(count, noun);
  return count > 0 ? `${records} · Avg ${withSymbol(formatAmount(total / count), symbol)}` : records;
}
