import { fileAmount, filePercent } from '../../format/formatters';

export type ReportColumn<Row> = {
  key: string;
  /** In the table: "Mand. %". */
  header: string;
  /** In the file: "Mandatory %", "Mandatory (EUR)"; `header` when not set. */
  fileHeader?: string;
  /** How the value is shown: text as is, cut; amounts, counts, differences, shares, and percentages through the formatters. */
  kind: 'text' | 'amount' | 'percent' | 'count' | 'shareBar' | 'difference' | 'shareShift';
  /** For `percent` columns: prefix positive values with `+` and negative with `-` (e.g. Change %). */
  signed?: boolean;
  /** `null` for a value a row does not have, such as the share of a category of refunds: an empty cell. */
  value: (row: Row) => string | number | null;
  /** Optional category/series color dot shown before a `text` cell when non-null. */
  color?: (row: Row) => string | null;
  /** Optional subtle pill badge shown after a `text` cell (for example `Closed`). */
  badge?: (row: Row) => string | null;
  /** Optional semantic color for a numeric cell (for example `success` for gains, `danger` for losses). */
  tone?: (row: Row) => 'success' | 'danger' | null;
  /** Optional bar fill color for `shareBar` cells on non-Total rows. */
  barColor?: (row: Row) => string | null;
  /** On non-Total rows, render `—` in faint text when an `amount` or `percent` value rounds to zero. */
  muteZero?: boolean;
  /** Optional text shown instead of 0.00 (e.g. `'Settled'`) for an `amount` column; CSV still exports 0.00. */
  zeroLabel?: string;
  /** Decimal places for `count` columns (0 for integer counts, 1 for averages). */
  decimals?: number;
  /** Minimum decimal places for `count` columns; defaults to `decimals`. */
  minDecimals?: number;
  /** Optional minimum width class (e.g. `'min-w-[13rem]'`) so switching groups does not shift columns. */
  minWidth?: string;
  /** Whether clicking the header sorts the rows. */
  sortable?: boolean;
  /** Optional value used for sorting instead of `value`. */
  sortValue?: (row: Row) => string | number | null;
};

export type ReportSort = { key: string; direction: 'asc' | 'desc' };

/** Sort report rows by a column key and direction, matching `ReportTable` display order. */
export function sortReportRows<Row>(
  columns: ReportColumn<Row>[],
  rows: Row[],
  sort: ReportSort | null | undefined,
): Row[] {
  if (!sort) return rows;
  const column = columns.find((col) => col.key === sort.key);
  if (!column) return rows;
  const getValue = column.sortValue ?? column.value;
  const factor = sort.direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    // A row without the value sorts as the least one.
    const av = getValue(a) ?? Number.NEGATIVE_INFINITY;
    const bv = getValue(b) ?? Number.NEGATIVE_INFINITY;
    if (typeof av === 'number' && typeof bv === 'number') {
      return (av < bv ? -1 : av > bv ? 1 : 0) * factor;
    }
    return String(av).localeCompare(String(bv)) * factor;
  });
}

/** What a file has for a value: amounts, counts, and percentages as numbers (user-interface.md 4.6). */
function inFile<Row>(column: ReportColumn<Row>, value: string | number | null): string {
  if (value === null) return '';
  if (column.kind === 'amount') return fileAmount(Number(value));
  if (column.kind === 'difference') {
    const num = Number(value);
    const abs = fileAmount(Math.abs(num));
    return Math.abs(num) < 0.005 ? abs : `${num > 0 ? '+' : '-'}${abs}`;
  }
  if (column.kind === 'shareShift') {
    const num = Number(value);
    const abs = filePercent(Math.abs(num));
    return Math.abs(num) < 0.05 ? abs : `${num > 0 ? '+' : '-'}${abs}`;
  }
  if (column.kind === 'percent' || column.kind === 'shareBar') {
    const num = Number(value);
    if (column.signed) {
      const abs = filePercent(Math.abs(num));
      return Math.abs(num) < 0.05 ? abs : `${num > 0 ? '+' : '-'}${abs}`;
    }
    return filePercent(num);
  }
  if (column.kind === 'count') {
    const decimals = column.decimals ?? 0;
    return decimals > 0 ? Number(value).toFixed(decimals) : String(Math.round(Number(value)));
  }
  return String(value);
}

/**
 * The rows of a report table as a file has them: the header row of the file headers, one row per row, the Total row.
 * @param columns - the columns of the table.
 * @param rows - its rows.
 * @param total - its Total row.
 * @param sort - optional active sort so exported rows match the displayed order.
 */
export function reportCsv<Row>(
  columns: ReportColumn<Row>[],
  rows: Row[],
  total?: Row,
  sort?: ReportSort | null,
): string[][] {
  const ordered = sortReportRows(columns, rows, sort);
  const allRows = total !== undefined ? [...ordered, total] : ordered;
  return [
    columns.map((column) => column.fileHeader ?? column.header),
    ...allRows.map((row) => columns.map((column) => inFile(column, column.value(row)))),
  ];
}
