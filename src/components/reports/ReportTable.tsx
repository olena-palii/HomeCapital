import { Fragment, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { cutText, formatAmount, formatNumber, formatPercent, withSymbol } from '../../format/formatters';
import { classes, focusRing } from '../../styles/classes';
import { Tooltip } from '../base';
import { ColorDot } from './ColorDot';
import { sortReportRows } from './report-csv';
import type { ReportColumn, ReportSort } from './report-csv';

export type { ReportColumn, ReportSort };

export type ReportTableProps<Row> = {
  /** In order; the first (Category) stays at the left edge while the table scrolls. */
  columns: ReportColumn<Row>[];
  rows: Row[];
  /** Optional extra footer rows rendered above the Total row (e.g. deductions). */
  footerRows?: Row[];
  /** The Total row at the bottom; omit for a table without a footer total. */
  total?: Row;
  /** Unique key per row; defaults to row index. */
  rowKey?: (row: Row, index: number) => string;
  /** Key of the selected/expanded row. */
  selectedKey?: string | null;
  /** Called when a data row is clicked; enables hover highlight and pointer cursor. */
  onRowClick?: (row: Row) => void;
  /** Optional detail panel rendered directly below the selected row. */
  renderExpanded?: (row: Row) => ReactNode;
  /** Controlled sort state; omit for uncontrolled client-side sorting. */
  sort?: ReportSort | null;
  /** Called when a sortable header is clicked; `null` when the click clears the sort. */
  onSortChange?: (sort: ReportSort | null) => void;
  /** Optional currency symbol appended to displayed `amount` cells (e.g. `€`). */
  currencySymbol?: string;
};

/** Padding and no wrapping of every cell; a column keeps to the width of its content. */
const cell = 'w-px p-3 whitespace-nowrap';

/** The empty space after the columns, so they are packed to the left of a table as wide as the section. */
const filler = <td aria-hidden className="border-t border-border" />;

/** Minimum content width per column kind so switching modes (e.g. Yearly / Monthly Avg) never shifts columns. */
const minWidthOf = <Row,>(column: ReportColumn<Row>): string | undefined => {
  if (column.minWidth) return column.minWidth;
  if (column.kind === 'amount' || column.kind === 'difference') return 'min-w-[14ch]';
  if (column.kind === 'count') return 'min-w-[8ch]';
  if (column.kind === 'percent' || column.kind === 'shareShift') return 'min-w-[10ch]';
  if (column.kind === 'shareBar') return 'min-w-[12ch]';
  return undefined;
};

/** Minimum cell width (including 24px horizontal padding) for data cells. */
const cellMinWidthOf = <Row,>(column: ReportColumn<Row>): string | undefined => {
  if (column.minWidth) return column.minWidth;
  if (column.kind === 'amount' || column.kind === 'difference') return 'min-w-[calc(14ch+24px)]';
  if (column.kind === 'count') return 'min-w-[calc(8ch+24px)]';
  if (column.kind === 'percent' || column.kind === 'shareShift') return 'min-w-[calc(10ch+24px)]';
  if (column.kind === 'shareBar') return 'min-w-[calc(12ch+24px)]';
  return undefined;
};

/** Text is left aligned; numeric columns are right aligned. */
const alignOf = <Row,>(column: ReportColumn<Row>) => (column.kind === 'text' ? 'text-left' : 'text-right');

/** What a cell shows for its value. */
function shown<Row>(column: ReportColumn<Row>, value: string | number | null, currencySymbol?: string): string {
  if (value === null) return '';
  if (column.kind === 'amount') {
    const formatted = formatAmount(Number(value));
    return currencySymbol ? withSymbol(formatted, currencySymbol) : formatted;
  }
  if (column.kind === 'shareShift') {
    const num = Number(value);
    const abs = `${formatNumber(Math.abs(num), 1)} pp`;
    return Math.abs(num) < 0.05 ? abs : `${num > 0 ? '+' : '-'}${abs}`;
  }
  if (column.kind === 'percent' || column.kind === 'shareBar') {
    const num = Number(value);
    if (column.signed) {
      const abs = formatPercent(Math.abs(num));
      return Math.abs(num) < 0.05 ? abs : `${num > 0 ? '+' : '-'}${abs}`;
    }
    return formatPercent(num);
  }
  if (column.kind === 'count') {
    const decimals = column.decimals ?? 0;
    return formatNumber(Number(value), decimals, column.minDecimals ?? decimals);
  }
  return String(value);
}

/**
 * The first column stays at the left edge while the table scrolls horizontally, over the cells that scroll under it.
 * @param background - the background of its row.
 */
const stuck = (index: number, background: string) => index === 0 && classes('sticky left-0', background);

/** A table of a report section with a Total row ([user-interface.md 4.7](../../../docs/design/user-interface.md#47-report-page)). */
export function ReportTable<Row>({
  columns,
  rows,
  footerRows,
  total,
  rowKey,
  selectedKey,
  onRowClick,
  renderExpanded,
  sort,
  onSortChange,
  currencySymbol,
}: ReportTableProps<Row>) {
  const [internalSort, setInternalSort] = useState<ReportSort | null>(null);
  const activeSort = sort !== undefined ? sort : internalSort;

  const displayedRows = useMemo(() => sortReportRows(columns, rows, activeSort), [columns, rows, activeSort]);

  const handleSort = (column: ReportColumn<Row>) => {
    // First its first direction, then the other, then no sort: the rows in the order the page gave them.
    const first: 'asc' | 'desc' = column.kind === 'text' ? 'asc' : 'desc';
    const second: 'asc' | 'desc' = first === 'asc' ? 'desc' : 'asc';
    const next: ReportSort | null =
      activeSort?.key !== column.key
        ? { key: column.key, direction: first }
        : activeSort.direction === first
          ? { key: column.key, direction: second }
          : null;
    if (sort === undefined) setInternalSort(next);
    onSortChange?.(next);
  };

  const isZeroMuted = (column: ReportColumn<Row>, raw: string | number | null, isTotal: boolean) =>
    !isTotal &&
    raw !== null &&
    Boolean(column.muteZero) &&
    (column.kind === 'amount' || column.kind === 'percent') &&
    Math.abs(Number(raw)) < 0.005;

  const renderCellContent = (column: ReportColumn<Row>, row: Row, raw: string | number | null, isTotal: boolean) => {
    if (column.kind === 'text') {
      const dot = column.color?.(row) ?? null;
      const badge = !isTotal ? (column.badge?.(row) ?? null) : null;
      const text = <CutText text={String(raw)} />;
      return dot || badge ? (
        <span className="inline-flex items-center gap-2">
          {dot && <ColorDot color={dot} />}
          {text}
          {badge && (
            <span className="font-caption shrink-0 rounded-full bg-surface-subtle px-2 py-0.5 text-text-secondary">
              {badge}
            </span>
          )}
        </span>
      ) : (
        text
      );
    }

    if (column.zeroLabel && raw !== null && column.kind === 'amount' && Math.abs(Number(raw)) < 0.005) {
      return <span className="font-medium text-success">{column.zeroLabel}</span>;
    }

    if (isZeroMuted(column, raw, isTotal)) {
      return '—';
    }

    if (column.kind === 'shareBar' && !isTotal && raw !== null) {
      const numeric = Number(raw);
      const width = `${Math.max(0, Math.min(100, numeric))}%`;
      const fill = column.barColor?.(row) ?? null;
      return (
        <span className="inline-flex w-full items-center justify-between gap-2">
          <span aria-hidden className="h-1.5 w-12 shrink-0 overflow-hidden rounded-full bg-border">
            <span
              className={classes('block h-full rounded-full', !fill && 'bg-accent')}
              style={{ width, ...(fill ? { backgroundColor: fill } : {}) }}
            />
          </span>
          <span className="inline-block w-[6ch] shrink-0 text-right">{formatPercent(numeric)}</span>
        </span>
      );
    }

    if (column.kind === 'difference' && raw !== null) {
      const num = Number(raw);
      const isZero = Math.abs(num) < 0.005;
      const absFormatted = formatAmount(Math.abs(num));
      const amountText = currencySymbol ? withSymbol(absFormatted, currencySymbol) : absFormatted;
      return isZero ? amountText : `${num > 0 ? '+' : '-'}${amountText}`;
    }

    return shown(column, raw, currencySymbol);
  };

  const valueCell = (column: ReportColumn<Row>, index: number, row: Row, isTotal = false, isSelected = false) => {
    const raw = column.value(row);
    const mutedZero = isZeroMuted(column, raw, isTotal);

    const stickyBackground = isTotal
      ? 'bg-surface-subtle'
      : isSelected
        ? 'bg-surface-muted'
        : classes('bg-surface', onRowClick && 'group-hover:bg-surface-muted');

    const tone = !mutedZero && column.kind !== 'shareShift' ? (column.tone?.(row) ?? null) : null;
    const isZeroDiff = column.kind === 'difference' && raw !== null && Math.abs(Number(raw)) < 0.005;
    const textColor = mutedZero
      ? 'text-text-faint'
      : isZeroDiff
        ? 'text-text-secondary'
        : tone === 'success'
          ? 'text-success'
          : tone === 'danger'
            ? 'text-danger'
            : (column.kind === 'percent' || column.kind === 'shareBar' || column.kind === 'shareShift') && !isTotal
              ? 'text-text-muted'
              : 'text-text';

    return (
      <td
        key={column.key}
        className={classes(
          cell,
          // On the cells, not the row: the background of the first column would cover a line of the row.
          'border-t border-border',
          alignOf(column),
          stuck(index, stickyBackground),
          column.kind === 'text'
            ? classes('font-body', column.minWidth)
            : classes('font-numeric', cellMinWidthOf(column)),
          textColor,
          isTotal && 'font-semibold',
        )}
      >
        {renderCellContent(column, row, raw, isTotal)}
      </td>
    );
  };

  return (
    <div className="@container overflow-x-auto rounded-lg border border-border bg-surface">
      <table className="w-full">
        <thead className="bg-surface-muted">
          <tr>
            {columns.map((column, index) => {
              const isSorted = Boolean(column.sortable && activeSort?.key === column.key);
              const SortIcon = activeSort?.direction === 'asc' ? ChevronUp : ChevronDown;
              const sortGlyph = isSorted ? (
                <SortIcon className="size-3.5 shrink-0" aria-hidden />
              ) : (
                <span className="size-3.5 shrink-0" aria-hidden />
              );

              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={isSorted ? (activeSort?.direction === 'asc' ? 'ascending' : 'descending') : undefined}
                  className={classes(
                    cell,
                    alignOf(column),
                    stuck(index, 'bg-surface-muted'),
                    'font-overline text-text-secondary',
                  )}
                >
                  {column.sortable ? (
                    <button
                      type="button"
                      onClick={() => handleSort(column)}
                      className={classes(
                        'inline-flex cursor-pointer items-center gap-1 rounded-sm uppercase hover:text-text',
                        focusRing,
                      )}
                    >
                      {column.kind !== 'text' && sortGlyph}
                      {column.header}
                      {column.kind === 'text' && sortGlyph}
                    </button>
                  ) : (
                    column.header
                  )}
                  {minWidthOf(column) && (
                    <div aria-hidden className={classes('font-numeric h-0', minWidthOf(column))} />
                  )}
                </th>
              );
            })}
            <th aria-hidden />
          </tr>
        </thead>
        <tbody>
          {displayedRows.map((row, index) => {
            const key = rowKey ? rowKey(row, index) : String(index);
            const isSelected = selectedKey != null && key === selectedKey;
            const rowClass = classes(
              'scroll-mt-4',
              onRowClick && 'group cursor-pointer',
              isSelected ? 'bg-surface-muted' : onRowClick && 'hover:bg-surface-muted',
            );
            return (
              <Fragment key={key}>
                <tr
                  data-row-key={key}
                  className={rowClass || undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {columns.map((column, i) => valueCell(column, i, row, false, isSelected))}
                  {filler}
                </tr>
                {isSelected && renderExpanded && (
                  <tr data-expanded-key={key}>
                    <td colSpan={columns.length + 1} className="border-t border-border bg-surface-muted p-0">
                      <div className="sticky left-0 w-[100cqw] max-w-full p-4">{renderExpanded(row)}</div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
        {(footerRows?.length || total !== undefined) && (
          <tfoot>
            {footerRows?.map((footerRow, index) => (
              <tr key={rowKey ? rowKey(footerRow, index) : `footer-${index}`}>
                {columns.map((column, i) => valueCell(column, i, footerRow, false))}
                {filler}
              </tr>
            ))}
            {total !== undefined && (
              <tr className="bg-surface-subtle">
                {columns.map((column, i) => valueCell(column, i, total, true))}
                {filler}
              </tr>
            )}
          </tfoot>
        )}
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
