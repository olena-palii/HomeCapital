import type { ReportColumn } from '../../components/reports';
import { chartSeriesColors } from '../../styles/chart-colors';
import type {
  CapitalComparisonRow,
  CashFlowComparisonKey,
  CashFlowComparisonRow,
  CashFlowPartKey,
  CashFlowShareRow,
  ComparisonRow,
} from '@services';

export type CashFlowMode = 'total' | 'share';
export type CapitalGroup = 'type' | 'currency';
export type CapitalView = 'paired' | 'share';
export type ExpenseComparisonMode = 'total' | 'share';

export const CASH_FLOW_LABELS: Record<CashFlowComparisonKey, string> = {
  gross_income: 'Gross Income',
  taxes: 'Taxes',
  fees: 'Fees',
  expenses: 'Expenses',
  net_invested: 'Net Invested',
  net_savings: 'Net Savings',
  liquid_cash: 'Liquid Cash',
};

export const CASH_FLOW_COLORS: Record<CashFlowComparisonKey, string | null> = {
  gross_income: chartSeriesColors.grossIncome,
  taxes: chartSeriesColors.taxes,
  fees: chartSeriesColors.fees,
  expenses: chartSeriesColors.expenses,
  net_invested: chartSeriesColors.invested,
  net_savings: null,
  liquid_cash: chartSeriesColors.liquidCash,
};

export const CASH_FLOW_SHARE_LABELS: Record<CashFlowPartKey, string> = {
  expenses: 'Expenses',
  taxes: 'Taxes',
  fees: 'Fees',
  net_invested: 'Invested',
  liquid_cash: 'Liquid Cash',
};

export const CASH_FLOW_SHARE_COLORS: Record<CashFlowPartKey, string> = {
  expenses: chartSeriesColors.expenses,
  taxes: chartSeriesColors.taxes,
  fees: chartSeriesColors.fees,
  net_invested: chartSeriesColors.invested,
  liquid_cash: chartSeriesColors.liquidCash,
};

export const CAPITAL_TYPE_COLORS: Record<string, string | null> = {
  investments: chartSeriesColors.investments,
  banks: chartSeriesColors.banks,
  cash: chartSeriesColors.cash,
  taxes_due: chartSeriesColors.taxes,
  debts: chartSeriesColors.borrowed,
  net_worth: null,
};

function isCostCashFlowKey(key: CashFlowComparisonKey): boolean {
  return key === 'taxes' || key === 'fees' || key === 'expenses';
}

function toneForChange(diff: number, favorable: 'up' | 'down'): 'success' | 'danger' | null {
  if (Math.abs(diff) < 0.005) return null;
  const good = favorable === 'up' ? diff > 0 : diff < 0;
  return good ? 'success' : 'danger';
}

export function cashFlowAmountColumns(
  yearA: number,
  yearB: number,
  currency: string,
): ReportColumn<CashFlowComparisonRow>[] {
  const getA = (row: CashFlowComparisonRow) => row.first;
  const getB = (row: CashFlowComparisonRow) => row.second;
  const getChange = (row: CashFlowComparisonRow) => row.change;
  const toneOf = (row: CashFlowComparisonRow) =>
    toneForChange(getChange(row).amount, isCostCashFlowKey(row.key) ? 'down' : 'up');

  return [
    {
      key: 'item',
      header: 'Item',
      kind: 'text',
      sortable: true,
      value: (row) => CASH_FLOW_LABELS[row.key],
      color: (row) => CASH_FLOW_COLORS[row.key],
    },
    {
      key: 'a',
      header: String(yearA),
      fileHeader: `${yearA} (${currency})`,
      kind: 'amount',
      sortable: true,
      value: getA,
    },
    {
      key: 'b',
      header: String(yearB),
      fileHeader: `${yearB} (${currency})`,
      kind: 'amount',
      sortable: true,
      value: getB,
    },
    {
      key: 'diff',
      header: 'Difference',
      fileHeader: `Difference (${currency})`,
      kind: 'difference',
      sortable: true,
      value: (row) => getChange(row).amount,
      tone: toneOf,
    },
    {
      key: 'pct',
      header: 'Change %',
      kind: 'percent',
      signed: true,
      sortable: true,
      value: (row) => getChange(row).percent,
      tone: toneOf,
    },
  ];
}

export function cashFlowShareColumns(yearA: number, yearB: number): ReportColumn<CashFlowShareRow>[] {
  return [
    {
      key: 'item',
      header: 'Item',
      kind: 'text',
      sortable: true,
      value: (row) => CASH_FLOW_SHARE_LABELS[row.key],
      color: (row) => CASH_FLOW_SHARE_COLORS[row.key],
    },
    {
      key: 'a',
      header: String(yearA),
      kind: 'percent',
      sortable: true,
      value: (row) => row.first_share,
    },
    {
      key: 'b',
      header: String(yearB),
      kind: 'percent',
      sortable: true,
      value: (row) => row.second_share,
    },
    {
      key: 'shift',
      header: 'Share Shift',
      kind: 'shareShift',
      sortable: true,
      value: (row) => row.share_shift,
    },
  ];
}

export type CapitalTableRow = CapitalComparisonRow & { color: string | null };

/** The rows taken off the capital, Taxes Due and Debts: negative, in the danger tone where not zero, no change. */
const isDeduction = (row: CapitalTableRow) => row.key === 'taxes_due' || row.key === 'debts';

export function capitalTableColumns(yearA: number, yearB: number, currency: string): ReportColumn<CapitalTableRow>[] {
  const toneOf = (row: CapitalTableRow) => (isDeduction(row) ? null : toneForChange(row.change.amount, 'up'));

  return [
    {
      key: 'component',
      header: 'Component',
      kind: 'text',
      sortable: true,
      value: (row) => row.name,
      color: (row) => row.color,
    },
    {
      key: 'a',
      header: String(yearA),
      fileHeader: `${yearA} (${currency})`,
      kind: 'amount',
      sortable: true,
      value: (row) => row.first,
      tone: (row) => (isDeduction(row) && Math.abs(row.first) >= 0.005 ? 'danger' : null),
    },
    {
      key: 'b',
      header: String(yearB),
      fileHeader: `${yearB} (${currency})`,
      kind: 'amount',
      sortable: true,
      value: (row) => row.second,
      tone: (row) => (isDeduction(row) && Math.abs(row.second) >= 0.005 ? 'danger' : null),
    },
    {
      key: 'diff',
      header: 'Difference',
      fileHeader: `Difference (${currency})`,
      kind: 'difference',
      sortable: true,
      value: (row) => (isDeduction(row) ? null : row.change.amount),
      tone: toneOf,
    },
    {
      key: 'pct',
      header: 'Change %',
      kind: 'percent',
      signed: true,
      sortable: true,
      value: (row) => (isDeduction(row) ? null : row.change.percent),
      tone: toneOf,
    },
  ];
}

export function expenseAmountColumns(yearA: number, yearB: number, currency: string): ReportColumn<ComparisonRow>[] {
  const getA = (row: ComparisonRow) => row.first;
  const getB = (row: ComparisonRow) => row.second;
  const getDiff = (row: ComparisonRow) => row.diff;
  const getPct = (row: ComparisonRow) => (row.first <= 0 ? null : row.diff_percent);
  const toneOf = (row: ComparisonRow) => toneForChange(getDiff(row), 'down');

  return [
    {
      key: 'category',
      header: 'Category',
      kind: 'text',
      sortable: true,
      value: (row) => row.category,
      color: (row) => row.color,
    },
    {
      key: 'a',
      header: String(yearA),
      fileHeader: `${yearA} (${currency})`,
      kind: 'amount',
      sortable: true,
      value: getA,
    },
    {
      key: 'b',
      header: String(yearB),
      fileHeader: `${yearB} (${currency})`,
      kind: 'amount',
      sortable: true,
      value: getB,
    },
    {
      key: 'diff',
      header: 'Difference',
      fileHeader: `Difference (${currency})`,
      kind: 'difference',
      sortable: true,
      value: getDiff,
      tone: toneOf,
    },
    {
      key: 'pct',
      header: 'Change %',
      kind: 'percent',
      signed: true,
      sortable: true,
      value: getPct,
      tone: toneOf,
    },
  ];
}

export function expenseShareColumns(yearA: number, yearB: number): ReportColumn<ComparisonRow>[] {
  return [
    {
      key: 'category',
      header: 'Category',
      kind: 'text',
      sortable: true,
      value: (row) => row.category,
      color: (row) => row.color,
    },
    {
      key: 'a',
      header: String(yearA),
      kind: 'percent',
      sortable: true,
      value: (row) => row.first_share,
    },
    {
      key: 'b',
      header: String(yearB),
      kind: 'percent',
      sortable: true,
      value: (row) => row.second_share,
    },
    {
      key: 'shift',
      header: 'Share Shift',
      kind: 'shareShift',
      sortable: true,
      value: (row) => row.share_shift,
    },
  ];
}
