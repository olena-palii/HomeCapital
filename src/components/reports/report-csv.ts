import { fileAmount, filePercent } from '../../format/formatters';

export type ReportColumn<Row> = {
  key: string;
  header: string;
  fileHeader?: string;
  kind: 'text' | 'amount' | 'percent' | 'count' | 'shareBar' | 'difference' | 'shareShift';
  signed?: boolean;
  value: (row: Row) => string | number | null;
  color?: (row: Row) => string | null;
  badge?: (row: Row) => string | null;
  tone?: (row: Row) => 'success' | 'danger' | null;
  barColor?: (row: Row) => string | null;
  muteZero?: boolean;
  zeroLabel?: string;
  decimals?: number;
  minDecimals?: number;
  minWidth?: string;
  sortable?: boolean;
  sortValue?: (row: Row) => string | number | null;
};

export type ReportSort = { key: string; direction: 'asc' | 'desc' };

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
  const valueOrLeast = (row: Row) => getValue(row) ?? Number.NEGATIVE_INFINITY;
  return [...rows].sort((a, b) => {
    const av = valueOrLeast(a);
    const bv = valueOrLeast(b);
    if (typeof av === 'number' && typeof bv === 'number') {
      return (av < bv ? -1 : av > bv ? 1 : 0) * factor;
    }
    return String(av).localeCompare(String(bv)) * factor;
  });
}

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
