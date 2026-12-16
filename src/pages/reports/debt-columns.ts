import type { ReportColumn } from '../../components/reports';
import { formatDate } from '../../format/formatters';
import { chartSeriesColors } from '../../styles/chart-colors';
import { debtStatusViews, differenceName, directionViews } from '../shared/debt-views';
import type { DebtDirection } from '../shared/debt-views';
import type { DebtCostLine, DebtCostRow, DebtHistoryPoint, DebtListRow, DebtSpotlight } from '@services';

/** The color of a direction in the charts of the Debts report. */
export const DIRECTION_COLORS: Record<DebtDirection, string> = {
  borrowed: chartSeriesColors.borrowed,
  lent: chartSeriesColors.lent,
};

/** The tone of a difference: what a debt cost is bad, what it earned good, what was forgiven bad for Lent only. */
function differenceTone(direction: DebtDirection, difference: number | null): 'success' | 'danger' | null {
  if (difference === null || Math.abs(difference) < 0.005) return null;
  if (direction === 'borrowed') return difference > 0 ? 'danger' : 'success';
  return difference > 0 ? 'success' : 'danger';
}

/** The percent of a difference of Amount; `null` without an Amount above zero. */
function percentOf(row: Pick<DebtListRow, 'amount' | 'difference'>): number | null {
  return row.difference === null || row.amount <= 0 ? null : (row.difference / row.amount) * 100;
}

const nameColumn: ReportColumn<DebtListRow> = {
  key: 'name',
  header: 'Name',
  kind: 'text',
  sortable: true,
  value: (row) => row.name,
  color: (row) => DIRECTION_COLORS[row.direction],
};

const directionColumn: ReportColumn<DebtListRow> = {
  key: 'direction',
  header: 'Direction',
  kind: 'text',
  sortable: true,
  value: (row) => directionViews[row.direction].label,
};

const amountColumn = (
  key: 'amount' | 'to_repay' | 'repaid' | 'rest',
  header: string,
  currency: string,
): ReportColumn<DebtListRow> => ({
  key,
  header,
  fileHeader: `${header} (${currency})`,
  kind: 'amount',
  sortable: true,
  value: (row) => row[key],
});

/** The columns of Open Debts. */
export function openDebtColumns(currency: string): ReportColumn<DebtListRow>[] {
  return [
    nameColumn,
    directionColumn,
    amountColumn('to_repay', 'To Repay', currency),
    amountColumn('repaid', 'Repaid', currency),
    amountColumn('rest', 'Rest', currency),
    { key: 'progress', header: 'Progress', kind: 'percent', sortable: true, value: (row) => row.progress },
    {
      key: 'deadline',
      header: 'Deadline',
      kind: 'text',
      sortable: true,
      value: (row) => (row.deadline === null ? '' : formatDate(row.deadline)),
      sortValue: (row) => row.deadline,
    },
    {
      key: 'status',
      header: 'Status',
      kind: 'text',
      sortable: true,
      value: (row) => debtStatusViews[row.status].label,
    },
  ];
}

/** The columns of Closed Debts. */
export function closedDebtColumns(currency: string): ReportColumn<DebtListRow>[] {
  return [
    nameColumn,
    directionColumn,
    amountColumn('amount', 'Amount', currency),
    amountColumn('to_repay', 'To Repay', currency),
    amountColumn('repaid', 'Repaid', currency),
    {
      key: 'difference',
      header: 'Difference',
      fileHeader: `Difference (${currency})`,
      kind: 'difference',
      sortable: true,
      value: (row) => row.difference,
      tone: (row) => differenceTone(row.direction, row.difference),
    },
    {
      key: 'difference_name',
      header: 'Kind',
      kind: 'text',
      value: (row) => (row.difference === null || Math.abs(row.difference) < 0.005 ? '' : differenceName(row)),
    },
    {
      key: 'difference_percent',
      header: 'Difference %',
      kind: 'percent',
      signed: true,
      sortable: true,
      value: percentOf,
      tone: (row) => differenceTone(row.direction, row.difference),
    },
    {
      key: 'closed_on',
      header: 'Closed On',
      kind: 'text',
      sortable: true,
      value: (row) => (row.closed_on === null ? '' : formatDate(row.closed_on)),
      sortValue: (row) => row.closed_on,
    },
  ];
}

/** A row of Debt Cost Spotlight: the debts of a direction closed in the period, or those open at its end. */
export type DebtCostTableRow = DebtCostRow & {
  key: string;
  label: string;
  direction: DebtDirection;
  /** The open debts with an expected difference, the largest percent first; none for the closed ones. */
  debts: DebtCostLine[];
};

/**
 * The rows of Debt Cost Spotlight: the closed debts by direction, then the open ones with an expected difference;
 * only those with a debt, and Lent only when shown.
 * @param spotlight - of the summary.
 * @param hasLent - whether the Lent parts are shown.
 */
export function debtCostRows(spotlight: DebtSpotlight, hasLent: boolean): DebtCostTableRow[] {
  const directions: DebtDirection[] = hasLent ? ['borrowed', 'lent'] : ['borrowed'];
  const closed = directions.map((direction) => ({
    ...spotlight.closed[direction],
    key: `closed-${direction}`,
    label: `Closed ${directionViews[direction].label} (${spotlight.closed[direction].count})`,
    direction,
    debts: [],
  }));
  const open = directions.map((direction) => ({
    ...spotlight.open[direction],
    key: `open-${direction}`,
    label: `Open ${directionViews[direction].label} (${spotlight.open[direction].count}), expected`,
    direction,
  }));
  return [...closed, ...open].filter((row) => row.count > 0);
}

/** The name of a difference of a direction: Cost, Earned, or Forgiven; none for zero. */
function costName(direction: DebtDirection, difference: number): string {
  return Math.abs(difference) < 0.005 ? '' : differenceName({ direction, difference });
}

/** The columns of Debt Cost Spotlight. */
export function debtCostColumns(currency: string): ReportColumn<DebtCostTableRow>[] {
  return [
    {
      key: 'label',
      header: 'Debts',
      kind: 'text',
      value: (row) => row.label,
      color: (row) => DIRECTION_COLORS[row.direction],
    },
    { key: 'amount', header: 'Amount', fileHeader: `Amount (${currency})`, kind: 'amount', value: (row) => row.amount },
    {
      key: 'to_repay',
      header: 'To Repay',
      fileHeader: `To Repay (${currency})`,
      kind: 'amount',
      value: (row) => row.to_repay,
    },
    {
      key: 'difference',
      header: 'Difference',
      fileHeader: `Difference (${currency})`,
      kind: 'difference',
      value: (row) => row.difference,
      tone: (row) => differenceTone(row.direction, row.difference),
    },
    { key: 'kind', header: 'Kind', kind: 'text', value: (row) => costName(row.direction, row.difference) },
    {
      key: 'percent',
      header: 'Of Amount',
      kind: 'percent',
      signed: true,
      value: (row) => row.percent,
      tone: (row) => differenceTone(row.direction, row.difference),
    },
  ];
}

/** The columns of the open debts of a row of Debt Cost Spotlight. */
export function debtCostLineColumns(direction: DebtDirection): ReportColumn<DebtCostLine>[] {
  const tone = (line: DebtCostLine) => differenceTone(direction, line.difference);
  return [
    { key: 'name', header: 'Name', kind: 'text', value: (line) => line.name },
    { key: 'amount', header: 'Amount', kind: 'amount', value: (line) => line.amount },
    { key: 'to_repay', header: 'To Repay', kind: 'amount', value: (line) => line.to_repay },
    { key: 'difference', header: 'Difference', kind: 'difference', value: (line) => line.difference, tone },
    { key: 'percent', header: 'Of Amount', kind: 'percent', signed: true, value: (line) => line.percent, tone },
  ];
}

/** A year of the table of Debts History, of one direction. */
export type DebtHistoryRow = { key: string; year: number; partial: boolean } & DebtHistoryPoint['borrowed'];

/** The columns of the table of Debts History. */
export function debtHistoryColumns(currency: string, direction: DebtDirection): ReportColumn<DebtHistoryRow>[] {
  const amount = (key: 'rest' | 'new' | 'repaid', header: string): ReportColumn<DebtHistoryRow> => ({
    key,
    header,
    fileHeader: `${header} (${currency})`,
    kind: 'amount',
    sortable: true,
    value: (row) => row[key],
  });
  return [
    {
      key: 'year',
      header: 'Year',
      kind: 'text',
      sortable: true,
      value: (row) => String(row.year),
      badge: (row) => (row.partial ? 'YTD' : null),
    },
    amount('rest', 'Owed at End'),
    amount('new', 'New'),
    amount('repaid', 'Repaid'),
    {
      key: 'difference',
      header: 'Difference',
      fileHeader: `Difference (${currency})`,
      kind: 'difference',
      sortable: true,
      value: (row) => row.difference,
      tone: (row) => differenceTone(direction, row.difference),
    },
  ];
}
