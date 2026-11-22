import { cutText, formatAmount, formatPercent } from '../../format/formatters';
import { classes } from '../../styles/classes';
import { Tooltip } from '../base';

export type ReportColumn<Row> = {
  key: string;
  /** In the table: "Mand. %". */
  header: string;
  /** In the file: "Mandatory %", "Mandatory (EUR)"; `header` when not set. */
  fileHeader?: string;
  /** How the value is shown: text as is, cut; amounts and percentages through the formatters, percentages muted. */
  kind: 'text' | 'amount' | 'percent';
  value: (row: Row) => string | number;
};

export type ReportTableProps<Row> = {
  /** In order; the first (Category) stays at the left edge while the table scrolls. */
  columns: ReportColumn<Row>[];
  rows: Row[];
  /** The Total row at the bottom. */
  total: Row;
};

/** Padding and no wrapping of every cell; a column keeps to the width of its content. */
const cell = 'w-px p-3 whitespace-nowrap';

/** The empty space after the columns, so they are packed to the left of a table as wide as the section. */
const filler = <td aria-hidden className="border-t border-border" />;

/** Text is left aligned; amounts and percentages are right aligned. */
const alignOf = (column: ReportColumn<never>) => (column.kind === 'text' ? 'text-left' : 'text-right');

/** What a cell shows for its value. */
function shown(column: ReportColumn<never>, value: string | number): string {
  if (column.kind === 'amount') return formatAmount(Number(value));
  if (column.kind === 'percent') return formatPercent(Number(value));
  return String(value);
}

/**
 * The first column stays at the left edge while the table scrolls horizontally, over the cells that scroll under it.
 * @param background - the background of its row.
 */
const stuck = (index: number, background: string) => index === 0 && classes('sticky left-0', background);

/** A table of a report section with a Total row ([user-interface.md 4.7](../../../docs/design/user-interface.md#47-report-page)). */
export function ReportTable<Row>({ columns, rows, total }: ReportTableProps<Row>) {
  const valueCell = (column: ReportColumn<Row>, index: number, row: Row, isTotal = false) => (
    <td
      key={column.key}
      className={classes(
        cell,
        // On the cells, not the row: the background of the first column would cover a line of the row.
        'border-t border-border',
        alignOf(column),
        stuck(index, isTotal ? 'bg-surface-subtle' : 'bg-surface'),
        column.kind === 'text' ? 'font-body' : 'font-numeric min-w-[calc(10ch+24px)]',
        column.kind === 'percent' && !isTotal ? 'text-text-muted' : 'text-text',
        isTotal && 'font-semibold',
      )}
    >
      {column.kind === 'text' ? <CutText text={shown(column, column.value(row))} /> : shown(column, column.value(row))}
    </td>
  );
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full">
        <thead className="bg-surface-muted">
          <tr>
            {columns.map((column, index) => (
              <th
                key={column.key}
                className={classes(
                  cell,
                  alignOf(column),
                  stuck(index, 'bg-surface-muted'),
                  'font-overline text-text-secondary',
                )}
              >
                {column.header}
              </th>
            ))}
            <th aria-hidden />
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {columns.map((column, i) => valueCell(column, i, row))}
              {filler}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-surface-subtle">
            {columns.map((column, i) => valueCell(column, i, total, true))}
            {filler}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** Text cut with "..." when it is long, with the whole text in a tooltip. */
function CutText({ text }: { text: string }) {
  const cut = cutText(text);
  return (
    <Tooltip content={text} disabled={cut === text}>
      <span>{cut}</span>
    </Tooltip>
  );
}
