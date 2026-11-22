import { fileAmount, filePercent } from '../../format/formatters';
import type { ReportColumn } from './ReportTable';

/** What a file has for a value: amounts and percentages as numbers (user-interface.md 4.6). */
function inFile(column: ReportColumn<never>, value: string | number): string {
  if (column.kind === 'amount') return fileAmount(Number(value));
  if (column.kind === 'percent') return filePercent(Number(value));
  return String(value);
}

/**
 * The rows of a report table as a file has them: the header row of the file headers, one row per row, the Total row.
 * @param columns - the columns of the table.
 * @param rows - its rows.
 * @param total - its Total row.
 */
export function reportCsv<Row>(columns: ReportColumn<Row>[], rows: Row[], total: Row): string[][] {
  return [
    columns.map((column) => column.fileHeader ?? column.header),
    ...[...rows, total].map((row) => columns.map((column) => inFile(column, column.value(row)))),
  ];
}
