import type { ReportColumn } from '../../components/reports';
import type { MonthlySummaryReport, SummaryReport, SummaryRow } from '@services';

export type BreakdownMode = 'yearly' | 'monthly';

/** One row of the unified Expense Breakdown table, combining yearly totals and whole-month averages. */
export type BreakdownRow = {
  category_id: number | null;
  category: string;
  color: string | null;
  count: number;
  yearly: SummaryRow;
  monthly: SummaryRow;
};

/** A zeroed summary row keeping the identity of `base`, used when a category had no spending in whole months. */
function zeroSummaryRow(base: SummaryRow): SummaryRow {
  return {
    category_id: base.category_id,
    category: base.category,
    color: base.color,
    count: 0,
    subscription_count: 0,
    total: 0,
    total_percent: 0,
    mandatory: 0,
    mandatory_percent: 0,
    mandatory_of_category: 0,
    non_mandatory: 0,
    non_mandatory_percent: 0,
    non_mandatory_of_category: 0,
    regular: 0,
    regular_percent: 0,
    regular_of_category: 0,
    non_regular: 0,
    non_regular_percent: 0,
    non_regular_of_category: 0,
    subscription: 0,
    subscription_percent: 0,
    subscription_of_category: 0,
    non_subscription: 0,
    non_subscription_percent: 0,
    non_subscription_of_category: 0,
    mandatory_regular: 0,
    mandatory_non_regular: 0,
    non_mandatory_regular: 0,
    non_mandatory_non_regular: 0,
  };
}

/**
 * Pairs each category row of `summary` with its whole-month averages from `monthly` by `category_id`, plus the totals
 * row. When `monthly` is absent or empty, monthly amounts default to zero.
 */
export function buildBreakdownRows(
  summary: SummaryReport,
  monthly: MonthlySummaryReport | null,
): { rows: BreakdownRow[]; total: BreakdownRow } {
  const monthlyById = new Map<number, SummaryRow>();
  if (monthly) {
    for (const row of monthly.rows) {
      if (row.category_id !== null) monthlyById.set(row.category_id, row);
    }
  }
  const rows: BreakdownRow[] = summary.rows.map((yearly) => ({
    category_id: yearly.category_id,
    category: yearly.category,
    color: yearly.color,
    count: yearly.count,
    yearly,
    monthly: (yearly.category_id !== null ? monthlyById.get(yearly.category_id) : undefined) ?? zeroSummaryRow(yearly),
  }));
  const total: BreakdownRow = {
    category_id: summary.totals.category_id,
    category: summary.totals.category,
    color: summary.totals.color,
    count: summary.totals.count,
    yearly: summary.totals,
    monthly: monthly?.totals ?? zeroSummaryRow(summary.totals),
  };
  return { rows, total };
}

export type ExpenseBreakdownColumnsOptions = {
  currency: string;
  mode: BreakdownMode;
};

/**
 * Columns of the unified Expense Breakdown table ([user-interface.md 6.1](../../../docs/design/user-interface.md#61-reports-expenses)).
 */
export function expenseBreakdownColumns({
  currency,
  mode,
}: ExpenseBreakdownColumnsOptions): ReportColumn<BreakdownRow>[] {
  const active = (row: BreakdownRow): SummaryRow => (mode === 'monthly' ? row.monthly : row.yearly);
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
      key: 'mandatory',
      header: 'Mandatory',
      fileHeader: `Mandatory (${currency})`,
      kind: 'amount',
      muteZero: true,
      sortable: true,
      value: (row) => active(row).mandatory,
    },
    {
      key: 'regular',
      header: 'Regular',
      fileHeader: `Regular (${currency})`,
      kind: 'amount',
      muteZero: true,
      sortable: true,
      value: (row) => active(row).regular,
    },
    {
      key: 'subscription',
      header: 'Subscriptions',
      fileHeader: `Subscriptions (${currency})`,
      kind: 'amount',
      muteZero: true,
      sortable: true,
      value: (row) => active(row).subscription,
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
