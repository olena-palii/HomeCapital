import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { noSelection } from '../../components/data';
import type { BulkField, Column, FormFields, Selection, Sort } from '../../components/data';
import type { BatchDeleteResult, ImportResult, Result, TableSelection, UpdateResult } from '@services';
import { useDataChanged } from '../useDataChanged';

/** One page of rows and the number of matching records, as the backend's `list` returns them. */
export type ListPage<TRow> = { items: TRow[]; total: number };

/** What a data page asks its `list` for: its filters, the search, the sort, and the page. */
export type ListRequest<TRow, TFilter> = TFilter & {
  search: string;
  sortBy?: keyof TRow;
  sortOrder?: 'asc' | 'desc';
  page: number;
  size: number;
};

/** What makes one data page different from another (user-interface.md 4.1, 5). */
export type DataPageConfig<TRow extends { id: number }, TFilter extends object, TValues = unknown> = {
  /** Page title and accessible name of the table, for example "Categories". */
  title: string;
  /** The backend's list, for example `window.api.categories.list`. */
  list: (request: ListRequest<TRow, TFilter>) => Promise<ListPage<TRow>>;
  columns: Column<TRow>[];
  /** The sort the page opens with; its arrow is shown. Unsorted sends no `sortBy`, so the backend's order applies. */
  defaultSort?: Sort;
  /** The filters of the panel. */
  filters: {
    defaults: TFilter;
    /** The groups of the panel for the current value. */
    render: (value: TFilter, onChange: (value: TFilter) => void) => ReactNode;
  };
  /** Singular noun: "Add Category", "Edit Category", "Cannot delete 2 categories". */
  recordName: string;
  /** Name of a row in Cannot Delete. */
  rowName: (row: TRow) => string;
  /** The fields of Add / Edit. */
  fields: FormFields<TValues>;
  create: (values: TValues) => Promise<Result<TRow>>;
  update: (id: number, values: TValues) => Promise<Result<TRow>>;
  /** Fields of Bulk Update; without it, no Update button. */
  bulk?: BulkField<TValues>[];
  batchUpdate: (selection: TableSelection<TFilter, TRow>, patch: Partial<TValues>) => Promise<Result<UpdateResult>>;
  batchDelete: (selection: TableSelection<TFilter, TRow>) => Promise<Result<BatchDeleteResult<TRow>>>;
  /** First part of the export file name: `categories` gives `categories-2026-11-20.csv`. */
  fileName: string;
  export: (selection: TableSelection<TFilter, TRow>, columns: string[]) => Promise<Result<string[][]>>;
  /** The fields of the import wizard and the backend's import. */
  import: {
    /** Field keys in the standard order of the wizard; labels come from `fields`. */
    required: (keyof TValues & string)[];
    optional: (keyof TValues & string)[];
    /** Imports the rows with the mapping file header -> field key. */
    run: (rows: string[][], columns: Record<string, string>) => Promise<ImportResult>;
  };
};

/** The state of a data page, in the shape the table, the toolbar, and the pagination take. */
export type DataPageState<TRow, TFilter> = {
  rows: TRow[];
  total: number;
  sort: Sort | undefined;
  setSort: (sort: Sort | undefined) => void;
  /** 1-based. */
  page: number;
  setPage: (page: number) => void;
  pageSize: number;
  /** Shows this many rows per page, from page 1. */
  setPageSize: (size: number) => void;
  /** Ids of the columns not shown. */
  hidden: string[];
  setHidden: (hidden: string[]) => void;
  search: string;
  /** Searches for this text, from page 1. */
  setSearch: (search: string) => void;
  filters: TFilter;
  /** Shows the records these filters match, from page 1. */
  setFilters: (filters: TFilter) => void;
  /** True while the filters differ from their defaults. */
  filtersChanged: boolean;
  /** Sets the filters back to their defaults. */
  resetFilters: () => void;
  /** True while the rows of the latest request load; the previous rows stay until they arrive. */
  loading: boolean;
  /** True when the last request failed; the rows are empty then. */
  error: boolean;
  /** The selected records of every page. */
  selection: Selection;
  setSelection: (selection: Selection) => void;
  /** Loads the rows again with the same request, after a write or on Refresh. */
  reload: () => void;
  /** True after exchange rates were written, until the rows load again (user-interface.md 4.9). */
  stale: boolean;
  /**
   * The selection as the backend takes it: the ids picked one by one, or the current filters, search, and sort with
   * the ids unticked, so a bulk action never reaches rows that no longer match.
   */
  selected: () => TableSelection<TFilter, TRow>;
  /** Every matching record as the backend takes it: the current filters, search, and sort, ignoring the selection. */
  matching: TableSelection<TFilter, TRow>;
};

/** The rows `list` gave for a request, or that it failed. */
type Answer<TRow> = { request: object | undefined; rows: TRow[]; total: number; error: boolean };

/** Rows per page when the page opens (user-interface.md 4.1, Pagination). */
const defaultPageSize = 10;

/**
 * The state of one data page, loaded through its `list`.
 * @param config - the page's description.
 */
export function useDataPage<TRow extends { id: number }, TFilter extends object, TValues>(
  config: DataPageConfig<TRow, TFilter, TValues>,
): DataPageState<TRow, TFilter> {
  const { list } = config;
  const [filters, setFilterValues] = useState(config.filters.defaults);
  const [search, setSearchText] = useState('');
  const [sort, setSort] = useState(config.defaultSort);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(defaultPageSize);
  const [hidden, setHidden] = useState<string[]>([]);
  const [selection, setSelection] = useState<Selection>(noSelection);
  // Counts writes: a new value makes a new request object, so the rows load again.
  const [writes, setWrites] = useState(0);
  // The last answer and the request it answers; the page loads while that is not the current request.
  const [answer, setAnswer] = useState<Answer<TRow>>({ request: undefined, rows: [], total: 0, error: false });

  const setFilters = (next: TFilter) => {
    setFilterValues(next);
    setPage(1);
  };

  // The records the page shows: its filters, search, and sort, without the page.
  const matching = useMemo(() => {
    // A sortable column's id is the field of the row it shows.
    const sortBy = sort && { sortBy: sort.column as keyof TRow, sortOrder: sort.order };
    return { ...filters, search, ...sortBy };
  }, [filters, search, sort]);

  const request = useMemo<ListRequest<TRow, TFilter>>(
    () => ({ ...matching, page, size }),
    // `writes` is not sent: a new object alone loads the rows again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [matching, page, size, writes],
  );

  // Every new request reads the rates as they are now: search, filters, sort, page, a write, and Refresh.
  const { stale } = useDataChanged([request]);

  useEffect(() => {
    // Only the answer to the latest request is shown, so a quick search never shows rows of a previous text.
    let latest = true;
    list(request).then(
      ({ items, total }) => {
        if (!latest) return;
        setAnswer({ request, rows: items, total, error: false });
        // After a write the current page may be gone, for example when its records were deleted.
        const last = Math.max(1, Math.ceil(total / request.size));
        if (request.page > last) setPage(last);
      },
      // The main process logs the error; the page shows no rows and keeps no selection of rows it cannot show.
      () => {
        if (!latest) return;
        setAnswer({ request, rows: [], total: 0, error: true });
        setSelection(noSelection);
      },
    );
    return () => {
      latest = false;
    };
  }, [list, request]);

  return {
    rows: answer.rows,
    total: answer.total,
    sort,
    setSort,
    page,
    setPage,
    pageSize: size,
    setPageSize: (next) => {
      setSize(next);
      setPage(1);
    },
    hidden,
    setHidden,
    search,
    setSearch: (next) => {
      setSearchText(next);
      setPage(1);
    },
    filters,
    setFilters,
    filtersChanged: JSON.stringify(filters) !== JSON.stringify(config.filters.defaults),
    resetFilters: () => setFilters(config.filters.defaults),
    loading: answer.request !== request,
    error: answer.error,
    selection,
    setSelection,
    reload: () => setWrites((count) => count + 1),
    stale,
    selected: () => {
      if (!selection.all) return selection.ids;
      return { ...matching, excludeIds: selection.except };
    },
    matching,
  };
}
