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
  label: string;
  columns: Column<TRow>[];
  rows: TRow[];
  sort?: Sort;
  onSortChange: (sort: Sort | undefined) => void;
  total: number;
  selection?: Selection;
  onSelectionChange?: (selection: Selection) => void;
  hidden?: string[];
  onEdit?: (row: TRow) => void;
  onRowClick?: (row: TRow) => void;
  activeId?: number;
  onPageStep?: (step: -1 | 1) => void;
  onDelete?: (row: TRow) => void;
  canDelete?: (row: TRow) => boolean;
  loading?: boolean;
  error?: boolean;
  onClearFilters?: () => void;
};

const features = tableFeatures({ columnVisibilityFeature, rowSortingFeature });
type Features = typeof features;
const noColumns: string[] = [];

const minRows = 5;

const cellPadding = 'px-4 py-3 whitespace-nowrap';
const fitContent = 'w-px';
const editPadding = 'w-px px-2 py-0';

const stickyLeft = 'sticky left-0 z-10';
const stickyRight = 'sticky right-0 z-10';
const stickyRowBackground = 'bg-surface group-hover:bg-surface-muted group-aria-selected:bg-surface-muted';

function stopRowClick(event: MouseEvent) {
  event.stopPropagation();
}

const lastRowInsideFrameCorners =
  'group-last:first:rounded-bl-[calc(var(--radius-lg)-1px)] group-last:last:rounded-br-[calc(var(--radius-lg)-1px)]';

const rowFocusRing = [
  'group-focus-visible:shadow-[inset_0_2px_0_0_var(--color-focus),inset_0_-2px_0_0_var(--color-focus)]',
  'group-focus-visible:first:shadow-[inset_0_2px_0_0_var(--color-focus),inset_0_-2px_0_0_var(--color-focus),inset_2px_0_0_0_var(--color-focus)]',
  'group-focus-visible:last:shadow-[inset_0_2px_0_0_var(--color-focus),inset_0_-2px_0_0_var(--color-focus),inset_-2px_0_0_0_var(--color-focus)]',
  lastRowInsideFrameCorners,
].join(' ');

function arrowStep(key: string): -1 | 0 | 1 {
  return key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0;
}

const takesKeysForItselfSelector = '[role="dialog"], [role="menu"], [role="listbox"]';

function keysTaken(target: EventTarget | null): boolean {
  if (document.querySelector(takesKeysForItselfSelector)) return true;
  return target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable="true"]');
}

function endsTextSelection(): boolean {
  return window.getSelection()?.toString() !== '';
}

const ariaSort: Record<string, 'ascending' | 'descending' | undefined> = { asc: 'ascending', desc: 'descending' };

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
  const arrowOrItsRoom = sorted ? (
    <Arrow className="size-4 shrink-0" aria-hidden />
  ) : (
    <span className="size-4 shrink-0" aria-hidden />
  );
  const overRightAlignedValues = column.kind === 'amount' || column.kind === 'rate';
  return (
    <button
      type="button"
      onClick={onClick}
      className={classes(
        'inline-flex cursor-pointer items-center gap-1 rounded-sm align-middle uppercase hover:text-text',
        focusRing,
      )}
    >
      {overRightAlignedValues && arrowOrItsRoom}
      {column.shortHeader ?? column.header}
      {!overRightAlignedValues && arrowOrItsRoom}
    </button>
  );
}

function apply<T>(updater: Updater<T>, old: T): T {
  return typeof updater === 'function' ? (updater as (old: T) => T)(old) : updater;
}

function valueOf<TRow>(column: Column<TRow>, row: TRow): CellValue {
  return column.value ? column.value(row) : (row as Record<string, CellValue>)[column.id];
}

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
  // eslint-disable-next-line react-hooks/exhaustive-deps -- columnDefs: TanStack keeps row values while data is the same array
  const data = useMemo(() => [...rows], [rows, columnDefs]);
  const table = useTable({
    features,
    columns: columnDefs,
    data,
    getRowId: (row) => String(row.id),
    state: { columnVisibility, sorting },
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
  const focusRow = (row: TRow | undefined) => {
    if (row) bodyRef.current?.querySelector<HTMLElement>(`[data-row-id="${row.id}"]`)?.focus();
  };
  useEffect(() => {
    if (activeId === undefined || !onRowClick) return;
    const onKey = (event: KeyboardEvent) => {
      const step = arrowStep(event.key);
      const pageSide = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
      if ((step === 0 && pageSide === 0) || event.defaultPrevented || keysTaken(event.target)) return;
      const systemShortcut = event.altKey || event.ctrlKey || event.metaKey;
      if (systemShortcut) return;
      const keptBehindAnotherPage = bodyRef.current?.closest('[inert]');
      if (keptBehindAnotherPage) return;
      event.preventDefault();
      if (pageSide !== 0) return onPageStep?.(pageSide);
      const next = rows[rows.findIndex((row) => row.id === activeId) + step];
      if (next) onRowClick(next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeId, onRowClick, onPageStep, rows]);
  useEffect(() => {
    const focused = document.activeElement;
    const focusAtWorkElsewhere = focused !== document.body && !bodyRef.current?.contains(focused);
    if (activeId === undefined || focusAtWorkElsewhere) return;
    bodyRef.current?.querySelector<HTMLElement>(`[data-row-id="${activeId}"]`)?.focus();
  }, [activeId, rows]);
  const rowButtons = Boolean(onEdit || onDelete);
  const blankRowCount = Math.max(0, minRows - rows.length);
  const fillerColumn = 1;
  const columnsAroundShown = fillerColumn + (select ? 1 : 0) + (rowButtons ? 1 : 0);

  return (
    <div className="relative">
      <div className="overflow-x-auto rounded-lg border border-border">
        <table aria-label={label} className="w-full">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {select && (
                  <td className={classes(cellPadding, fitContent, stickyLeft, 'bg-surface-muted')}>
                    <div className="flex">
                      <Checkbox
                        aria-label="Select all rows"
                        checked={headerState(select.selection)}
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
                      {minWidth && <div aria-hidden className={classes('h-0', cell, minWidth)} />}
                    </th>
                  );
                })}
                <td aria-hidden className="bg-surface-muted" />
                {rowButtons && <td className={classes(editPadding, stickyRight, 'bg-surface-muted')} />}
              </tr>
            ))}
          </thead>
          <tbody
            ref={bodyRef}
            inert={showSpinner && rows.length > 0}
            className={classes(showSpinner && rows.length > 0 && 'pointer-events-none opacity-50')}
          >
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                onClick={onRowClick && (() => !endsTextSelection() && onRowClick(row.original))}
                data-row-id={row.original.id}
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={
                  onRowClick &&
                  ((event) => {
                    const keyOfCheckboxOrButton = event.target !== event.currentTarget;
                    if (keyOfCheckboxOrButton) return;
                    const arrowsHandledForWholePage = activeId !== undefined;
                    const step = arrowsHandledForWholePage ? 0 : arrowStep(event.key);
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
            {Array.from({ length: blankRowCount }, (_, index) => (
              <tr
                key={`blank-${index}`}
                aria-hidden
                className={classes('border-t', index === 0 ? 'border-border' : 'border-transparent')}
              >
                <td colSpan={table.getVisibleLeafColumns().length + columnsAroundShown} className={cellPadding}>
                  <div className="h-6" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
