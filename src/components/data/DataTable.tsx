import { useEffect, useMemo, useRef } from 'react';
import type { MouseEvent } from 'react';
import { columnVisibilityFeature, rowSortingFeature, tableFeatures, useTable } from '@tanstack/react-table';
import type { ColumnDef, SortingState, Updater } from '@tanstack/react-table';
import { ChevronDown, ChevronUp, CircleAlert, SquarePen, Trash2 } from 'lucide-react';
import { Button, Checkbox, EmptyState, RowIconButton, Spinner, Tooltip, useLoadingIndicator } from '../base';
import { classes, focusRing } from '../../styles/classes';
import { CellContent } from './table-cells';
import { kindStyles } from './table-styles';
import { headerState, isSelected, noSelection, toggleRow } from './selection';
import type { CellValue, Column, Selection, Sort } from './types';

export type DataTableProps<TRow extends { id: number }> = {
  /** Accessible name of the table, for example "Expenses". */
  label: string;
  columns: Column<TRow>[];
  /** The rows of the current page, already sorted and cut by the backend. */
  rows: TRow[];
  sort?: Sort;
  /** The next sort of the cycle ascending, descending, unsorted; `undefined` is unsorted. */
  onSortChange: (sort: Sort | undefined) => void;
  /** Number of matching records on every page. */
  total: number;
  /** The selected records; without it and `onSelectionChange`, no checkbox column. */
  selection?: Selection;
  onSelectionChange?: (selection: Selection) => void;
  /** Ids of the columns not shown. */
  hidden?: string[];
  /** Opens a row by its Edit button; without it, no Edit button. */
  onEdit?: (row: TRow) => void;
  /**
   * A click on a row, or Enter or Space on a focused one, for example to show its details; a click on its checkbox
   * or buttons, or one that ends a text selection, does not count. With it, Tab stops at every row.
   */
  onRowClick?: (row: TRow) => void;
  /** The row whose details are shown; it is highlighted, and takes the focus when it becomes the active one. */
  activeId?: number;
  /** Left (-1) or Right (1) pressed while a row is active, for example to show the page before or after. */
  onPageStep?: (step: -1 | 1) => void;
  /** Deletes a row, after Edit in the same last column; without it, no Delete button. */
  onDelete?: (row: TRow) => void;
  /** Whether a row has its Delete button; every row has one when not given. */
  canDelete?: (row: TRow) => boolean;
  /** True while new rows load; the page keeps passing the previous rows until they arrive. */
  loading?: boolean;
  /** True when the rows could not be loaded: the area of the rows says so in place of its empty state. */
  error?: boolean;
  /**
   * Clears the search and the filters; set only while they narrow the rows. With it, a table without rows says
   * "No matching records" with a button that calls it; without it, "No <label> yet".
   */
  onClearFilters?: () => void;
};

const features = tableFeatures({ columnVisibilityFeature, rowSortingFeature });
type Features = typeof features;
const noColumns: string[] = [];

/** The area of the rows is at least this many rows high, so the table does not jump for few rows or none. */
const minRows = 5;

/** Padding of every cell; cells never wrap. */
const cellPadding = 'px-4 py-3 whitespace-nowrap';
/** A column of values keeps to the width of its content; the filler column takes the rest. */
const fitContent = 'w-px';
/** The 28px Edit button fits in the height of a row of text. */
const editPadding = 'w-px px-2 py-0';

/**
 * The checkbox column stays at the left edge and the Edit column at the right edge of a table scrolled sideways,
 * over the cells that pass under them, so a row can be selected or opened wherever the table is scrolled.
 */
const stickyLeft = 'sticky left-0 z-10';
const stickyRight = 'sticky right-0 z-10';
/** The background of a row's sticky cells, as the row has it, hovered too, so cells do not show through. */
const stickyRowBackground = 'bg-surface group-hover:bg-surface-muted group-aria-selected:bg-surface-muted';

/** A click on the checkbox or the buttons of a row is not one on the row. */
function stopRowClick(event: MouseEvent) {
  event.stopPropagation();
}

/**
 * The focus ring of a row: every cell draws its part inside itself, as the pinned cells lie over anything the row
 * draws. The first cell closes the ring on the left, the last one on the right.
 */
const rowFocusRing = [
  'group-focus-visible:shadow-[inset_0_2px_0_0_var(--color-focus),inset_0_-2px_0_0_var(--color-focus)]',
  'group-focus-visible:first:shadow-[inset_0_2px_0_0_var(--color-focus),inset_0_-2px_0_0_var(--color-focus),inset_2px_0_0_0_var(--color-focus)]',
  'group-focus-visible:last:shadow-[inset_0_2px_0_0_var(--color-focus),inset_0_-2px_0_0_var(--color-focus),inset_-2px_0_0_0_var(--color-focus)]',
  // The last row of a full table lies in the rounded corners of the frame, one border width inside them.
  'group-last:first:rounded-bl-[calc(var(--radius-lg)-1px)] group-last:last:rounded-br-[calc(var(--radius-lg)-1px)]',
].join(' ');

/** The row an arrow key leads to: the one before for Up, the one after for Down, none for another key. */
function arrowStep(key: string): -1 | 0 | 1 {
  return key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0;
}

/** Whether something else uses the arrow keys: a field being typed in, a dialog, or an open menu or list. */
function keysTaken(target: EventTarget | null): boolean {
  if (document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')) return true;
  return target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable="true"]');
}

/** `aria-sort` of a header by the direction TanStack reports; none when unsorted. */
const ariaSort: Record<string, 'ascending' | 'descending' | undefined> = { asc: 'ascending', desc: 'descending' };

/** The header text of a sortable column as a button, with the arrow of its direction. */
function SortButton<TRow>({
  column,
  sorted,
  onClick,
}: {
  column: Column<TRow>;
  sorted: false | 'asc' | 'desc';
  onClick?: (event: unknown) => void;
}) {
  const Arrow = sorted === 'asc' ? ChevronUp : ChevronDown;
  // Unsorted, the arrow's room stays empty, so sorting never changes the width of the column.
  const arrow = sorted ? (
    <Arrow className="size-4 shrink-0" aria-hidden />
  ) : (
    <span className="size-4 shrink-0" aria-hidden />
  );
  // Over right-aligned values the arrow comes first, so the text stays above them.
  const first = column.kind === 'amount' || column.kind === 'rate';
  return (
    <button
      type="button"
      onClick={onClick}
      className={classes(
        'inline-flex cursor-pointer items-center gap-1 rounded-sm align-middle uppercase hover:text-text',
        focusRing,
      )}
    >
      {first && arrow}
      {column.shortHeader ?? column.header}
      {!first && arrow}
    </button>
  );
}

/** The new value of a TanStack state slice from its updater. */
function apply<T>(updater: Updater<T>, old: T): T {
  return typeof updater === 'function' ? (updater as (old: T) => T)(old) : updater;
}

/** The value a column shows for a row. */
function valueOf<TRow>(column: Column<TRow>, row: TRow): CellValue {
  return column.value ? column.value(row) : (row as Record<string, CellValue>)[column.id];
}

/**
 * Data table of [user-interface.md 4.1](../../../docs/design/user-interface.md#table-layout): one page of rows
 * sorted and cut by the backend, with sort headers, row selection, and an edit column.
 */
export function DataTable<TRow extends { id: number }>({
  label,
  columns,
  rows,
  sort,
  onSortChange,
  total,
  selection,
  onSelectionChange,
  hidden = noColumns,
  onEdit,
  onRowClick,
  activeId,
  onPageStep,
  onDelete,
  canDelete,
  loading = false,
  error = false,
  onClearFilters,
}: DataTableProps<TRow>) {
  const showSpinner = useLoadingIndicator(loading);
  const columnDefs = useMemo<ColumnDef<Features, TRow>[]>(
    () =>
      columns.map((column) => ({
        id: column.id,
        accessorFn: (row: TRow) => valueOf(column, row),
        enableSorting: column.sortable ?? false,
      })),
    [columns],
  );
  const columnVisibility = useMemo(() => Object.fromEntries(hidden.map((id) => [id, false])), [hidden]);
  const sorting = useMemo<SortingState>(() => (sort ? [{ id: sort.column, desc: sort.order === 'desc' }] : []), [sort]);
  // The table keeps the values of a row while its data is the same array; new columns, such as a column that now shows
  // another field, need their values read again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => [...rows], [rows, columnDefs]);
  const table = useTable({
    features,
    columns: columnDefs,
    data,
    getRowId: (row) => String(row.id),
    state: { columnVisibility, sorting },
    // The backend sorts; the table only steps through ascending, descending, unsorted.
    manualSorting: true,
    sortDescFirst: false,
    enableMultiSort: false,
    onSortingChange: (updater) => {
      const [next] = apply(updater, sorting);
      onSortChange(next ? { column: next.id, order: next.desc ? 'desc' : 'asc' } : undefined);
    },
  });
  const byId = new Map(columns.map((column) => [column.id, column]));
  const select = selection && onSelectionChange && { selection, onChange: onSelectionChange };
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  /** Moves the keyboard focus to a row of the page; nothing for a row past its ends. */
  const focusRow = (row: TRow | undefined) => {
    if (row) bodyRef.current?.querySelector<HTMLElement>(`[data-row-id="${row.id}"]`)?.focus();
  };
  // While a row is active, Up and Down make the row before or after it the active one, wherever the focus is,
  // unless a field, a dialog, or an open list takes the keys.
  useEffect(() => {
    if (activeId === undefined || !onRowClick) return;
    const onKey = (event: KeyboardEvent) => {
      const step = arrowStep(event.key);
      const side = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
      if ((step === 0 && side === 0) || event.defaultPrevented || keysTaken(event.target)) return;
      // An arrow with Alt, Ctrl, or Cmd is a shortcut of the system.
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      // The table of a page kept in memory behind another page takes no keys.
      if (bodyRef.current?.closest('[inert]')) return;
      event.preventDefault();
      if (side !== 0) return onPageStep?.(side);
      const next = rows[rows.findIndex((row) => row.id === activeId) + step];
      if (next) onRowClick(next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeId, onRowClick, onPageStep, rows]);
  // The row that becomes the active one takes the focus, unless the focus is at work elsewhere, as in the panel.
  useEffect(() => {
    const focused = document.activeElement;
    if (activeId === undefined || (focused !== document.body && !bodyRef.current?.contains(focused))) return;
    bodyRef.current?.querySelector<HTMLElement>(`[data-row-id="${activeId}"]`)?.focus();
  }, [activeId, rows]);
  // The last column holds the row's own buttons: Edit, then Delete.
  const rowButtons = Boolean(onEdit || onDelete);
  // Columns around the shown ones: the filler, and the checkbox and edit columns when the table has them.
  const ownColumns = 1 + (select ? 1 : 0) + (rowButtons ? 1 : 0);

  return (
    <div className="relative">
      {/* The frame scrolls a table wider than its place; the page does not. */}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table aria-label={label} className="w-full">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {select && (
                  <td className={classes(cellPadding, fitContent, stickyLeft, 'bg-surface-muted')}>
                    {/* A block, so the checkbox sits the same in its row whatever it shows. */}
                    <div className="flex">
                      <Checkbox
                        aria-label="Select all rows"
                        checked={headerState(select.selection)}
                        // Checked only when every record is selected, so a click selects all or, then, none.
                        onChange={(checked) => select.onChange(checked ? { all: true, except: [] } : noSelection)}
                        disabled={rows.length === 0}
                      />
                    </div>
                  </td>
                )}
                {group.headers.map((header) => {
                  const column = byId.get(header.column.id)!;
                  const { cell, minWidth: kindWidth } = kindStyles[column.kind];
                  const minWidth = column.minWidth ?? kindWidth;
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={ariaSort[String(header.column.getIsSorted())]}
                      className={classes(
                        cellPadding,
                        fitContent,
                        'bg-surface-muted font-overline text-text-secondary',
                        kindStyles[column.kind].header,
                      )}
                    >
                      {header.column.getCanSort() ? (
                        <SortButton
                          column={column}
                          sorted={header.column.getIsSorted()}
                          onClick={header.column.getToggleSortingHandler()}
                        />
                      ) : column.headerHidden ? (
                        <span className="sr-only">{column.header}</span>
                      ) : (
                        (column.shortHeader ?? column.header)
                      )}
                      {/* No height: it holds the least width of the column, with rows or without. */}
                      {minWidth && <div aria-hidden className={classes('h-0', cell, minWidth)} />}
                    </th>
                  );
                })}
                <td aria-hidden className="bg-surface-muted" />
                {rowButtons && <td className={classes(editPadding, stickyRight, 'bg-surface-muted')} />}
              </tr>
            ))}
          </thead>
          {/* Faded rows under the spinner take neither the pointer nor the keyboard. */}
          <tbody
            ref={bodyRef}
            inert={showSpinner && rows.length > 0}
            className={classes(showSpinner && rows.length > 0 && 'pointer-events-none opacity-50')}
          >
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                // A click that ends a text selection is for copying, not for the row.
                onClick={onRowClick && (() => window.getSelection()?.toString() === '' && onRowClick(row.original))}
                // The row takes the keyboard focus, so its details open without a mouse; keys pressed on its
                // checkbox or buttons are theirs.
                data-row-id={row.original.id}
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={
                  onRowClick &&
                  ((event) => {
                    if (event.target !== event.currentTarget) return;
                    // With a row active the arrows are handled for the whole page; here they only move the focus.
                    const step = activeId === undefined ? arrowStep(event.key) : 0;
                    if (step !== 0) {
                      event.preventDefault();
                      focusRow(rows[rows.indexOf(row.original) + step]);
                    } else if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onRowClick(row.original);
                    }
                  })
                }
                aria-selected={onRowClick ? row.original.id === activeId : undefined}
                // `group` brightens the Edit icon while the row is hovered.
                className={classes(
                  'group border-t border-border hover:bg-surface-muted',
                  onRowClick ? 'cursor-pointer outline-none' : 'cursor-text',
                  row.original.id === activeId && 'bg-surface-muted',
                )}
              >
                {select && (
                  <td
                    className={classes(cellPadding, fitContent, stickyLeft, stickyRowBackground, rowFocusRing)}
                    onClick={stopRowClick}
                  >
                    <div className="flex">
                      <Checkbox
                        aria-label="Select row"
                        checked={isSelected(select.selection, row.original.id)}
                        onChange={(checked) =>
                          select.onChange(toggleRow(select.selection, row.original.id, checked, total))
                        }
                      />
                    </div>
                  </td>
                )}
                {row.getVisibleCells().map((cell) => {
                  const column = byId.get(cell.column.id)!;
                  return (
                    <td
                      key={cell.id}
                      className={classes(cellPadding, fitContent, kindStyles[column.kind].cell, rowFocusRing)}
                    >
                      {/* Every cell is one 24px line (a badge with its padding), so every row is 48px high. */}
                      <div className={classes('flex h-6 items-center', kindStyles[column.kind].content)}>
                        {column.render?.(row.original) !== undefined ? (
                          column.render(row.original)
                        ) : (
                          <CellContent
                            kind={column.kind}
                            value={cell.getValue() as CellValue}
                            color={column.color?.(row.original)}
                            icon={column.icon?.(row.original)}
                          />
                        )}
                      </div>
                    </td>
                  );
                })}
                <td aria-hidden className={rowFocusRing} />
                {rowButtons && (
                  <td
                    className={classes(editPadding, stickyRight, stickyRowBackground, rowFocusRing)}
                    onClick={stopRowClick}
                  >
                    <div className="flex gap-1">
                      {onEdit && (
                        <Tooltip content="Edit">
                          <RowIconButton icon={SquarePen} label="Edit" onClick={() => onEdit(row.original)} />
                        </Tooltip>
                      )}
                      {onDelete && (canDelete?.(row.original) ?? true) && (
                        <Tooltip content="Delete">
                          <RowIconButton icon={Trash2} label="Delete" onClick={() => onDelete(row.original)} />
                        </Tooltip>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {/* Blank rows as high as rows, up to 5 rows; the line over the first one closes the last row. */}
            {Array.from({ length: Math.max(0, minRows - rows.length) }, (_, index) => (
              <tr
                key={`blank-${index}`}
                aria-hidden
                className={classes('border-t', index === 0 ? 'border-border' : 'border-transparent')}
              >
                <td colSpan={table.getVisibleLeafColumns().length + ownColumns} className={cellPadding}>
                  <div className="h-6" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Over the area of the rows and its sticky cells, under the 40px header row: the spinner, or with no rows the
          load error or the empty state. The overlay lets clicks through to the rows; only its content takes them. */}
      {(showSpinner || rows.length === 0) && (
        <div className="pointer-events-none absolute inset-x-0 top-10 bottom-0 z-20 flex items-center justify-center">
          {showSpinner ? (
            <Spinner />
          ) : error ? (
            <EmptyState icon={CircleAlert} tone="danger" text="Could not load the records" />
          ) : onClearFilters ? (
            <div className="pointer-events-auto flex flex-col items-center gap-3">
              <EmptyState text="No matching records" />
              <Button variant="secondary" onClick={onClearFilters}>
                Clear search and filters
              </Button>
            </div>
          ) : (
            <EmptyState text={`No ${label.toLowerCase()} yet`} />
          )}
        </div>
      )}
    </div>
  );
}
