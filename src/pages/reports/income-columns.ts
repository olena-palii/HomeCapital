import type { ReportColumn } from '../../components/reports';
import { chartFallbackPalette, chartSeriesColors } from '../../styles/chart-colors';
import type { IncomeMonthlySummaryReport, IncomeRowKey, IncomeSummaryReport, IncomeSummaryRow } from '@services';

export type IncomeBreakdownMode = 'yearly' | 'monthly';

/** Stable string key for an income report row: `incomes:{category_id}` or `dividends`. */
export function incomeRowKey(row: IncomeRowKey): string {
  return row.source === 'dividends' ? 'dividends' : `incomes:${row.category_id}`;
}

/**
 * Resolves the display color of an income report row: dividends use the fixed dividends color, categories with a color
 * keep theirs, and categories without a color take a deterministic entry from the fallback palette by `category_id`.
 */
export function resolveIncomeRowColor(row: IncomeRowKey & { color: string | null }): string {
  if (row.source === 'dividends') return chartSeriesColors.dividends;
  if (row.color) return row.color;
  return chartFallbackPalette[Math.abs(row.category_id ?? 0) % chartFallbackPalette.length];
}

/** One row of the unified Income Breakdown table, combining yearly totals and whole-month averages. */
export type IncomeBreakdownRow = {
  key: string;
  source: IncomeRowKey['source'] | null;
  category_id: number | null;
  category: string;
  color: string | null;
  tax_rate: number | null;
  count: number;
  yearly: IncomeSummaryRow;
  monthly: IncomeSummaryRow;
};

/** A zeroed summary row keeping the identity of `base`, used when a row had no income in whole months. */
function zeroIncomeSummaryRow(base: IncomeSummaryRow): IncomeSummaryRow {
  return {
    source: base.source,
    category_id: base.category_id,
    category: base.category,
    color: base.color,
    tax_rate: base.tax_rate,
    total: 0,
    total_percent: 0,
    active: 0,
    passive: 0,
    expected_tax: 0,
    net_income: 0,
    count: 0,
  };
}

/**
 * Pairs each row of `summary` with its whole-month averages from `monthly` by row key, plus the bold Total row.
 * When `monthly` is absent or empty, monthly amounts default to zero.
 */
export function buildIncomeBreakdownRows(
  summary: IncomeSummaryReport,
  monthly: IncomeMonthlySummaryReport | null,
): { rows: IncomeBreakdownRow[]; total: IncomeBreakdownRow; colors: ReadonlyMap<string, string> } {
  const monthlyByKey = new Map<string, IncomeSummaryRow>();
  if (monthly) {
    for (const row of monthly.rows) {
      monthlyByKey.set(incomeRowKey(row), row);
    }
  }

  const colors = new Map<string, string>();

  const rows: IncomeBreakdownRow[] = summary.rows.map((yearly) => {
    const key = incomeRowKey(yearly);
    const color = resolveIncomeRowColor(yearly);
    colors.set(key, color);
    return {
      key,
      source: yearly.source,
      category_id: yearly.category_id,
      category: yearly.category,
      color,
      tax_rate: yearly.tax_rate,
      count: yearly.count,
      yearly,
      monthly: monthlyByKey.get(key) ?? zeroIncomeSummaryRow(yearly),
    };
  });

  const yearlyTotal: IncomeSummaryRow = {
    source: 'incomes',
    category_id: null,
    category: 'Total',
    color: null,
    tax_rate: null,
    total: summary.totals.total,
    total_percent: summary.totals.total > 0 ? 100 : null,
    active: summary.totals.active,
    passive: summary.totals.passive,
    expected_tax: summary.totals.expected_tax,
    net_income: summary.totals.net_income,
    count: summary.totals.count,
  };

  const monthlyTotal: IncomeSummaryRow = monthly
    ? {
        source: 'incomes',
        category_id: null,
        category: 'Total',
        color: null,
        tax_rate: null,
        total: monthly.totals.total,
        total_percent: monthly.totals.total > 0 ? 100 : null,
        active: monthly.totals.active,
        passive: monthly.totals.passive,
        expected_tax: monthly.totals.expected_tax,
        net_income: monthly.totals.net_income,
        count: monthly.totals.count,
      }
    : zeroIncomeSummaryRow(yearlyTotal);

  const total: IncomeBreakdownRow = {
    key: 'total',
    source: null,
    category_id: null,
    category: 'Total',
    color: null,
    tax_rate: null,
    count: summary.totals.count,
    yearly: yearlyTotal,
    monthly: monthlyTotal,
  };

  return { rows, total, colors };
}

export type IncomeBreakdownColumnsOptions = {
  currency: string;
  mode: IncomeBreakdownMode;
};

/**
 * Columns of the unified Income Breakdown table ([user-interface.md 6.2](../../../docs/design/user-interface.md#62-reports-incomes)).
 */
export function incomeBreakdownColumns({
  currency,
  mode,
}: IncomeBreakdownColumnsOptions): ReportColumn<IncomeBreakdownRow>[] {
  const active = (row: IncomeBreakdownRow): IncomeSummaryRow => (mode === 'monthly' ? row.monthly : row.yearly);
  const isMonthly = mode === 'monthly';
  return [
    {
      key: 'category',
      header: 'Category',
      kind: 'text',
      sortable: true,
      color: (row) => row.color,
      value: (row) => row.category,
    },
    {
      key: isMonthly ? 'monthly' : 'yearly',
      header: isMonthly ? 'Monthly Avg' : 'Yearly',
      fileHeader: isMonthly ? `Monthly Avg (${currency})` : `Yearly (${currency})`,
      kind: 'amount',
      sortable: true,
      value: (row) => active(row).total,
    },
    {
      key: 'share',
      header: 'Share',
      fileHeader: 'Share %',
      kind: 'shareBar',
      sortable: true,
      barColor: (row) => row.color,
      value: (row) => active(row).total_percent,
    },
    {
      key: 'active',
      header: 'Active',
      fileHeader: `Active (${currency})`,
      kind: 'amount',
      muteZero: true,
      sortable: true,
      value: (row) => active(row).active,
    },
    {
      key: 'passive',
      header: 'Passive',
      fileHeader: `Passive (${currency})`,
      kind: 'amount',
      muteZero: true,
      sortable: true,
      value: (row) => active(row).passive,
    },
    {
      key: 'expected_tax',
      header: 'Expected Tax',
      fileHeader: `Expected Tax (${currency})`,
      kind: 'amount',
      muteZero: true,
      sortable: true,
      value: (row) => active(row).expected_tax,
    },
    {
      key: 'net_income',
      header: 'Net Income',
      fileHeader: `Net Income (${currency})`,
      kind: 'amount',
      muteZero: true,
      sortable: true,
      value: (row) => active(row).net_income,
    },
    {
      key: 'count',
      header: 'Count',
      fileHeader: 'Count',
      kind: 'count',
      decimals: isMonthly ? 1 : 0,
      sortable: true,
      value: (row) => active(row).count,
    },
  ];
}
