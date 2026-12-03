import type { ReportColumn } from '../../components/reports';
import type { CashFlowAmounts, CashFlowMonthlyPoint } from '@services';
import { SHORT_MONTHS } from './report-helpers';

/** One row of the Monthly Cash Flow Breakdown table (or its Total row). */
export type CashFlowMonthlyRow = CashFlowAmounts & {
  key: string;
  label: string;
  month: number | null;
  partial: boolean;
};

/** Builds the display rows (excluding future months) and the bold Total row from a monthly timeline. */
export function buildCashFlowMonthlyRows(
  points: CashFlowMonthlyPoint[],
  totals: CashFlowAmounts,
  year: number,
): { rows: CashFlowMonthlyRow[]; total: CashFlowMonthlyRow } {
  const rows: CashFlowMonthlyRow[] = points
    .filter((point) => !point.future)
    .map((point) => ({
      ...point,
      key: String(point.month),
      label: `${SHORT_MONTHS[point.month - 1]} ${year}${point.partial ? ' (Partial)' : ''}`,
    }));

  const total: CashFlowMonthlyRow = {
    ...totals,
    key: 'total',
    label: 'Total',
    month: null,
    partial: false,
  };

  return { rows, total };
}

/** Table columns of Monthly Cash Flow Breakdown. */
export function cashFlowMonthlyColumns(currency: string): ReportColumn<CashFlowMonthlyRow>[] {
  return [
    {
      key: 'month',
      header: 'Month',
      kind: 'text',
      value: (row) => row.label,
    },
    {
      key: 'gross_income',
      header: 'Gross Income',
      fileHeader: `Gross Income (${currency})`,
      kind: 'amount',
      value: (row) => row.gross_income,
    },
    {
      key: 'taxes',
      header: 'Taxes',
      fileHeader: `Taxes (${currency})`,
      kind: 'amount',
      muteZero: true,
      value: (row) => row.taxes,
    },
    {
      key: 'fees',
      header: 'Fees',
      fileHeader: `Fees (${currency})`,
      kind: 'amount',
      muteZero: true,
      value: (row) => row.fees,
    },
    {
      key: 'net_income',
      header: 'Net Income',
      fileHeader: `Net Income (${currency})`,
      kind: 'amount',
      value: (row) => row.net_income,
    },
    {
      key: 'expenses',
      header: 'Expenses',
      fileHeader: `Expenses (${currency})`,
      kind: 'amount',
      muteZero: true,
      value: (row) => row.expenses,
    },
    {
      key: 'net_savings',
      header: 'Net Savings',
      fileHeader: `Net Savings (${currency})`,
      kind: 'amount',
      value: (row) => row.net_savings,
    },
    {
      key: 'savings_rate',
      header: 'Savings Rate',
      fileHeader: 'Savings Rate %',
      kind: 'percent',
      value: (row) => row.savings_rate,
    },
    {
      key: 'net_invested',
      header: 'Invested',
      fileHeader: `Invested (${currency})`,
      kind: 'amount',
      muteZero: true,
      value: (row) => row.net_invested,
    },
    {
      key: 'liquid_cash',
      header: 'Liquid Cash',
      fileHeader: `Liquid Cash (${currency})`,
      kind: 'amount',
      value: (row) => row.liquid_cash,
    },
  ];
}

/** CSV export columns of Monthly Cash Flow Breakdown, with Commissions and Hidden Fees as columns of their own. */
export function cashFlowMonthlyCsvColumns(currency: string): ReportColumn<CashFlowMonthlyRow>[] {
  const base = cashFlowMonthlyColumns(currency);
  const feesIndex = base.findIndex((col) => col.key === 'fees');
  const feeBreakdown: ReportColumn<CashFlowMonthlyRow>[] = [
    {
      key: 'commissions',
      header: 'Commissions',
      fileHeader: `Commissions (${currency})`,
      kind: 'amount',
      value: (row) => row.commissions,
    },
    {
      key: 'hidden_fees',
      header: 'Hidden Fees',
      fileHeader: `Hidden Fees (${currency})`,
      kind: 'amount',
      value: (row) => row.hidden_fees,
    },
  ];
  return [...base.slice(0, feesIndex + 1), ...feeBreakdown, ...base.slice(feesIndex + 1)];
}
