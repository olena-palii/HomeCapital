import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { noSelection } from '../../components/data';
import type {
  BulkField,
  CellValue,
  Column,
  ConfirmField,
  DownloadKind,
  DownloadOutcome,
  ImportMore,
  ImportOutcome,
  Detail,
  FormFields,
  HistoryEntry,
  PageContext,
  SaveErrors,
  Selection,
  Sort,
  ValueControl,
  WizardField,
} from '../../components/data';
import type { BatchDeleteResult, ImportResult, Relation, Result, TableSelection, UpdateResult } from '@services';
import type { ImportMode } from '../../csv';
import { useDataChanged } from '../shared/useDataChanged';

/**
 * The columns a table shows by the amounts toggle: with original amounts, a column with `original` shows that field.
 * @param columns - the columns of the page.
 * @param converted - whether the toggle shows converted amounts; any value but false does.
 * @returns the same array with converted amounts, so the table keeps its column definitions.
 */
export function toggledColumns<TRow>(columns: Column<TRow>[], converted: boolean | undefined): Column<TRow>[] {
  if (converted !== false) return columns;
  return columns.map(({ original: field, ...column }) =>
    field ? { ...column, value: (row: TRow) => row[field.id as keyof TRow] as CellValue } : column,
  );
}

/** One page of rows and the number of matching records, as the backend's `list` returns them. */
export type ListPage<TRow> = { items: TRow[]; total: number };

/** The header's year and currency, for a page that depends on the year. */
export type DataScope = {
  year: number | 'all';
  currency: string;
  currencySymbol: string;
  /** True while amounts are shown in `currency`; false shows them as entered (`Column.original`). */
  converted: boolean;
};

/** What a data page asks its `list` for: its backend filter, the search, the sort, and the page. */
export type ListRequest<TRow, TQuery> = TQuery & {
  search: string;
  sortBy?: keyof TRow;
  sortOrder?: 'asc' | 'desc';
  page: number;
  size: number;
};

/** The part of a page's description that `useDataPage` reads: how the rows load. */
export type ListConfig<
  TRow,
  TFilter extends object,
  TPage extends ListPage<TRow> = ListPage<TRow>,
  TQuery extends object = TFilter,
  TChoices extends object = object,
> = {
  /** The backend's list, for example `window.api.categories.list`; what it returns beyond the rows is in `answer`. */
  list: (request: ListRequest<TRow, TQuery>) => Promise<TPage>;
  /**
   * The backend's filter for the panel's filters and the header's year and currency. The same filter goes to `list`,
   * to the selection of Bulk Update and Delete, and to Export, so they never reach records the table does not show.
   * Without it the panel's filters go as they are.
   */
  query?: (filters: TFilter, scope: Omit<DataScope, 'converted'> | undefined) => TQuery;
  /** The sort the page opens with; its arrow is shown. Unsorted sends no `sortBy`, so the backend's order applies. */
  defaultSort?: Sort;
  /** The columns, for the field the backend sorts each by. */
  columns?: Column<TRow>[];
  /**
   * The backend's stored columns with a value in at least one record the filter and search match, such as
   * `window.api.transactions.filledColumns`. With it, Columns offers Columns with data.
   */
  filledColumns?: (query: TQuery & { search: string }) => Promise<string[]>;
  filters?: {
    /** The filters the page opens with; without them, the request carries none. */
    defaults: TFilter;
    /** The filters after the header's year changes; for a filter that means nothing in the new year. */
    forYear?: (filters: TFilter, year: DataScope['year']) => TFilter;
  };
  /** Lists the filters and fields choose from, each loaded by its own call when the page opens and after every write. */
  choices?: { [K in keyof TChoices]: () => Promise<TChoices[K]> };
};

/** One total block of a data page (user-interface.md 4.1, Total). */
export type TotalConfig = {
  label: string;
  /** What the scope line counts when not matching records, singular: "balance" (`ListSummary.count`). */
  noun?: string;
  /**
   * The key of the summary this block reads, for a summary of several totals: `buy` of `{ buy, sell }`; without it,
   * the summary is one `ListSummary`.
   */
  part?: string;
};

/** What makes one data page different from another (user-interface.md 4.1, 5). */
export type DataPageConfig<
  TRow extends { id: number },
  TFilter extends object,
  TValues = unknown,
  TPage extends ListPage<TRow> = ListPage<TRow>,
  TQuery extends object = TFilter,
  TChoices extends object = object,
> = ListConfig<TRow, TFilter, TPage, TQuery, TChoices> & {
  /** Page title and accessible name of the table, for example "Categories". */
  title: string;
  /**
   * Loads the rows again whenever something outside the page changed what it shows: prices or rates a sync stored.
   * The page then shows no refresh pill, and the load waits while the details panel or a dialog is open.
   * @param reload - loads the rows again, keeping the page, the filters, and the selection.
   * @returns unsubscribe.
   */
  reloadOn?: (reload: () => void) => () => void;
  /**
   * The load of `reloadOn` changes values of the rows only, never which rows are shown or their order, so it does
   * not wait for the details panel to close: the price statuses of Stocks.
   */
  reloadUnderDetails?: boolean;
  /**
   * The total block; only for an answer with a summary (`ListResult & { summary?: ListSummary }`). Several blocks
   * stand in one row, each reading its `part` of the summary.
   */
  total?: TotalConfig | TotalConfig[];
  columns: Column<TRow>[];
  /** The filters of the panel; without them, no Filters button. */
  filters?: {
    defaults: TFilter;
    /** The groups of the panel for the current value. */
    render: (value: TFilter, onChange: (value: TFilter) => void, page: PageContext<TChoices>) => ReactNode;
    /**
     * The ids of the columns a filter hides, for a filter that leaves some columns empty in every row it keeps: the
     * columns of what was received while Transfers shows what was sent. The columns are set whenever the answer
     * changes, so Columns still shows and hides them one by one until the filter changes again; a column hidden in
     * Columns that the filter did not hide stays hidden.
     */
    hides?: (value: TFilter) => string[];
  };
  /**
   * False for a page whose rows open only by their Edit button: a click on a row, or Enter on a focused one, then
   * opens nothing. True by default.
   */
  rowOpens?: boolean;
  /**
   * What the details panel of the page does differently (user-interface.md 4.1, Details Panel). Every page has the
   * panel: a click on a row, or Enter on a focused one, opens it, unless `rowOpens` is false.
   */
  details?: {
    /** Title of the panel when it is not the record name and "Details": "Category Details" for an income category. */
    title?: string;
    /** The records that point at the row with this id; without it the panel has no Related Records. */
    relations?: (id: number) => Promise<Relation[]>;
    /**
     * The filters a related-records link opens the page of a table with, when they are not the usual ones of that
     * table: the dividends of an income category are filtered by the category, not by a broker.
     */
    relationFilters?: Record<string, (id: number, row: TRow, relation: Relation) => Record<string, unknown>>;
    /** Ids of the columns in the order the panel lists them, when it is not the order of the dialog fields. */
    order?: string[];
    /** What stands after the title of the panel for a row, such as a status badge: Linked for a transfer. */
    badge?: (row: TRow) => ReactNode;
    /**
     * A button of the record's own between Edit and Delete, for a record without such a section, with the dialog
     * it opens; the dialog calls `onClose(true)` after a save, which loads the rows again.
     */
    action?: {
      /** The rows the panel has no such button for; none by default. */
      hidden?: (row: TRow) => boolean;
      label: (row: TRow) => string;
      icon: (row: TRow) => LucideIcon;
      dialog: (row: TRow, onClose: (saved: boolean) => void) => ReactNode;
    };
    /**
     * A section of the record's own under Related Records, such as the taxes of a category, with a button between
     * Edit and Delete that opens the dialog that edits it.
     */
    section?: {
      /** Heading of the section and text of its button: "Taxes". */
      title: string;
      /** Shown while the record has no lines: "No taxes". */
      emptyText: string;
      /** The lines of a row; loaded when the panel opens and after every answer of the list. */
      load: (row: TRow) => Promise<Detail[]>;
      /** The dialog that edits the lines of a row; it calls `onClose(true)` after a save, which loads the rows again. */
      dialog: (row: TRow, onClose: (saved: boolean) => void) => ReactNode;
    };
    /** The writes of a row, newest first, for the History section; loaded like the relations. */
    history?: (id: number) => Promise<HistoryEntry[]>;
    /**
     * Sections of the record's own at the end of the panel, which load and write by themselves: the fees of a
     * record. They load through `usePanelLoad`, so the panel opens with them. `answer` is the last answer of the list,
     * new after every load, so a section reads its lines again; `written` loads the rows again after a write of the
     * section that changes them.
     */
    extra?: (row: TRow, page: { scope: DataScope | undefined; answer: unknown; written: () => void }) => ReactNode;
  };
  /**
   * What Confirm Deletion says after its question for the records to delete, or `null` for nothing: the fees that
   * stay. `count` is the number of records.
   */
  deleteNote?: (selection: TableSelection<TQuery, TRow>, count: number) => Promise<string | null>;
  /** Singular noun: "Add Category", "Edit Category", "Cannot delete 2 categories". */
  recordName: string;
  /** Name of a row in Cannot Delete. */
  rowName: (row: TRow) => string;
  /** The Edit values of a row, when they are not the row's fields as they are (an amount as typed text). */
  valuesOf?: (row: TRow) => TValues;
  /** The fields of Add / Edit. */
  fields: FormFields<TValues, TChoices>;
  /**
   * The page's own Add / Edit dialog, when its form is not a list of fields: the two sides of a transfer. The fields
   * still name the values in Bulk Update, the details panel, and the import wizard.
   */
  dialog?: (props: {
    mode: 'add' | 'edit';
    /** Default values for Add, the row's values for Edit. */
    initial: TValues;
    /** The ids of the values of the record that follow its transaction: they are not changed. */
    locked: readonly string[];
    /** What stands above the form: the notice of the values that follow a transaction. */
    notice?: ReactNode;
    page: PageContext<TChoices>;
    /** Resolves to `null` when saved; the dialog is closed then. */
    onSave: (values: TValues) => Promise<SaveErrors | null>;
    onClose: () => void;
  }) => ReactNode;
  /** Adds a record; without it, no Add button: the records come only from an import. */
  create?: (values: TValues) => Promise<Result<TRow>>;
  /**
   * The ids of the fields of a record that follow its transaction: Edit shows them disabled under the notice of
   * locked fields. None for a record not made of a transaction.
   */
  locked?: (row: TRow) => readonly string[];
  /** What Edit says above the locked fields; the notice of a record with an account when not given. */
  lockedNotice?: string;
  /**
   * What the dialog of a new record made of a transaction disables, and what it says above them; the account, the
   * date, and the currency, and their notice, when not given.
   */
  lockedOnAdd?: { fields: readonly string[]; notice: string };
  /** Changes a record; without it, no Edit button in the table or the details panel: records are never edited. */
  update?: (id: number, values: TValues) => Promise<Result<TRow>>;
  /** Fields of Bulk Update; without them or without `batchUpdate`, no Update button. */
  bulk?: BulkField<TValues, TChoices>[];
  /** Changes the selected rows; left out by a page whose rows are not changed in bulk. */
  batchUpdate?: (
    selection: TableSelection<TQuery, TRow>,
    patch: Partial<TValues>,
  ) => Promise<Result<UpdateResult & { rejected?: number }>>;
  /**
   * What the page says after a bulk update that left some values of some of the selected records as they were,
   * because those records follow another record: the linked refunds, which follow their originals. The backend
   * answers how many as `following`.
   */
  bulkFollowing?: (count: number) => string;
  /**
   * What the page says, next to `bulkFollowing`, after a bulk update that left the value some records take from the
   * record they are linked to, such as the base of a tax; the backend answers how many as `fromRecord`.
   */
  bulkFromRecord?: (count: number) => string;
  /**
   * What the page says after a bulk update that kept the values some records take from their transactions; the
   * backend answers how many such records as `locked`.
   */
  bulkLocked?: (count: number) => string;
  /**
   * Why a bulk update keeps some of the selected records as they were, for a backend that updates the others and
   * answers how many it `rejected`: the text of Cannot Update after the count.
   */
  bulkRejected?: string;
  /**
   * What the selected rows share, by field: Bulk Update starts a field from it; `null` for a field in which the rows
   * differ. Without it Bulk Update starts from the bulk and default values.
   */
  batchValues?: (selection: TableSelection<TQuery, TRow>) => Promise<Result<Record<string, unknown>>>;
  batchDelete: (selection: TableSelection<TQuery, TRow>) => Promise<Result<BatchDeleteResult<TRow>>>;
  /** First part of the export file name: `categories` gives `categories-2026-11-20.csv`. */
  fileName: string;
  /**
   * True for a page with a `scope` whose records belong to no year, so the name of its export file has no year:
   * income categories, which only show the tax rates of the header's year.
   */
  fileWithoutYear?: boolean;
  /** Exports the selection as CSV; without it, no Export CSV: a page that exports another file gives its own button. */
  export?: (selection: TableSelection<TQuery, TRow>, columns: string[]) => Promise<Result<string[][]>>;
  /** The fields of the import wizard and the backend's import; without them, no Import CSV: nothing is imported here. */
  import?: {
    /** Field keys in the standard order of the wizard; labels come from `labels`, then from `fields`. */
    required: (keyof TValues & string)[];
    optional: (keyof TValues & string)[];
    /** Groups of fields of which at least one has to take a column or a value; `name` is what they name. */
    oneOf?: { name: string; fields: (keyof TValues & string)[] }[];
    /** Ways to map a file, such as one side of a transfer or both; `oneOf` is not used with them. */
    modes?: ImportMode[];
    /** Names in the wizard when they differ from the dialog labels. */
    labels?: Partial<Record<keyof TValues & string, string>>;
    /** Other headers a field is mapped from when no column has its key or name. */
    aliases?: Partial<Record<keyof TValues & string, string[]>>;
    /**
     * The field that holds the amount of a record, for which the Filter step offers what to do with the sign of its
     * column; `original_amount` when not given.
     */
    amount?: keyof TValues & string;
    /**
     * A value set by hand as a cell of the file, when it is not the value the field of the dialog holds as text
     * (an id as the name it stands for); a field left out goes as text, a flag as Yes or No.
     */
    cells?: Partial<
      Record<keyof TValues & string, (value: never, choices: Partial<TChoices>, values: Partial<TValues>) => string>
    >;
    /** The controls of the values set by hand of the fields that are not fields of the dialog. */
    controls?: Partial<Record<keyof TValues & string, (page: PageContext<TChoices>) => ValueControl>>;
    /**
     * Imports the rows with the mapping file header -> field key. `more` holds the name of the file, and the dates of
     * Confirm and the answer to the question of the outcome before, for a page whose import has them. A page with
     * its own `dialog` has none.
     */
    run?: (
      rows: string[][],
      columns: Record<string, string>,
      more: ImportMore,
    ) => Promise<ImportResult & ImportOutcome>;
    /** The import dialog of a page that does not use the import wizard of the other pages, such as Transactions. */
    dialog?: (props: ImportDialogProps<TChoices>) => ReactNode;
    /** The fields that take only a value set by hand, never a column of the file. */
    handOnly?: (keyof TValues & string)[];
    /** Dates of the Confirm step that go with the import, such as the period of a statement. */
    confirmFields?: ConfirmField[];
    /** What the dates of Confirm start with, for the rows to import. */
    confirmValues?: (rows: string[][], columns: Record<string, string>) => Promise<Record<string, string>>;
  };
};

/** What a page's own import dialog gets from the data page. */
export type ImportDialogProps<TChoices> = {
  /** The fields of the import, built as for the import wizard, each with the control the page gives it. */
  fields: WizardField[];
  /** The lists of the page. */
  choices: Partial<TChoices>;
  /** Called after an import ran: the page loads its rows again. */
  onImported: () => void;
  /** Saves a table of the result under a name of the page. */
  onDownload: (kind: DownloadKind, rows: string[][]) => Promise<DownloadOutcome>;
  onClose: () => void;
};

/** The state of a data page, in the shape the table, the toolbar, and the pagination take. */
export type DataPageState<
  TRow,
  TFilter,
  TPage extends ListPage<TRow> = ListPage<TRow>,
  TQuery = TFilter,
  TChoices = object,
> = {
  rows: TRow[];
  total: number;
  /** The sort, while its column shows the field the rows are sorted by; otherwise none, and no arrow is shown. */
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
  /** Shows these columns, chosen by hand: Columns with data goes off. */
  chooseColumns: (hidden: string[]) => void;
  /** The ids of the columns the page opens without. */
  defaultHidden: string[];
  /** Shows the columns the page opens with: Columns with data goes off. */
  showDefaultColumns: () => void;
  /** Whether Columns with data is on: the columns the page opens with and those with a value in a matching record. */
  columnsWithData: boolean;
  /** Switches Columns with data on or off; off keeps the columns shown. */
  setColumnsWithData: (on: boolean) => void;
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
  selected: () => TableSelection<TQuery, TRow>;
  /** Every matching record as the backend takes it: the current filters, search, and sort, ignoring the selection. */
  matching: TableSelection<TQuery, TRow>;
  /**
   * The whole last answer of `list`, with what it returns beyond the rows; kept while the next one loads, like `rows`.
   * `undefined` before the first answer and after a failed one.
   */
  answer: TPage | undefined;
  /** The lists loaded by `choices`; a list not loaded yet is missing. */
  choices: Partial<TChoices>;
};

/** What `list` gave for a request: its answer, or that it failed. */
type Answer<TPage> = { request: object | undefined; result: TPage | undefined; error: boolean };

/** The rows before the first answer and after a failed one; one array, so the table sees no new rows. */
const noRows: never[] = [];

/** The filters of a page without any: the request carries none. */
const noFilters = <TFilter extends object>() => ({}) as TFilter;

/** Rows per page when the page opens (user-interface.md 4.1, Pagination). */
const defaultPageSize = 10;

/**
 * The state of one data page, loaded through its `list`.
 * @param config - how the rows load.
 * @param scope - the header's year and currency, for a page that depends on the year.
 * @param initialFilters - optional filter overrides applied on initial mount.
 */
export function useDataPage<
  TRow extends { id: number },
  TFilter extends object,
  TPage extends ListPage<TRow> = ListPage<TRow>,
  TQuery extends object = TFilter,
  TChoices extends object = object,
>(
  config: ListConfig<TRow, TFilter, TPage, TQuery, TChoices>,
  scope?: DataScope,
  initialFilters?: Partial<TFilter>,
  initialSort?: Sort,
): DataPageState<TRow, TFilter, TPage, TQuery, TChoices> {
  const { list, query, columns } = config;
  const defaultFilters = config.filters?.defaults ?? noFilters<TFilter>();
  const [filters, setFilterValues] = useState<TFilter>(() => {
    if (!initialFilters) return defaultFilters;
    const defined = Object.fromEntries(Object.entries(initialFilters).filter(([, value]) => value !== undefined));
    return { ...defaultFilters, ...defined };
  });
  const [search, setSearchText] = useState('');
  const converted = scope?.converted ?? true;
  /**
   * The field the backend sorts a column by: with original amounts the original field it shows, else the field it
   * names, else its id.
   */
  const fieldOf = (id: string, shown = converted) => {
    const column = columns?.find((c) => c.id === id);
    return (!shown && column?.original?.id) || column?.sortBy || id;
  };
  // The sort keeps the field it was set with, so switching the amounts toggle never sorts the rows again.
  const startSort = initialSort ?? config.defaultSort;
  // A sort the page is opened with, as from a report, is by the converted amounts the report compares, whatever the
  // table shows: with the amounts as entered the rows keep that order and the column has no arrow.
  const [sorted, setSorted] = useState(
    () => startSort && { ...startSort, field: fieldOf(startSort.column, initialSort ? true : converted) },
  );
  const sort =
    sorted && fieldOf(sorted.column) === sorted.field ? { column: sorted.column, order: sorted.order } : undefined;
  const setSort = (next: Sort | undefined) => setSorted(next && { ...next, field: fieldOf(next.column) });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(defaultPageSize);
  const defaultHidden = useMemo(
    () => (config.columns ?? []).filter((column) => column.hidden).map((column) => column.id),
    [config.columns],
  );
  const [hidden, setHidden] = useState<string[]>(defaultHidden);
  const [columnsWithData, setColumnsWithData] = useState(false);
  const [selection, setSelection] = useState<Selection>(noSelection);
  // Counts writes: a new value makes a new request object, so the rows load again.
  const [writes, setWrites] = useState(0);
  // The last answer and the request it answers; the page loads while that is not the current request.
  const [answer, setAnswer] = useState<Answer<TPage>>({ request: undefined, result: undefined, error: false });
  const [choices, setChoices] = useState<Partial<TChoices>>({});

  // Each list loads by its own call, so one that fails or is slow does not hold the others; a write may change any
  // of them, for example an import that adds categories.
  const loaders = config.choices;
  useEffect(() => {
    if (!loaders) return;
    // Only the latest loads are shown, so a slow answer to an earlier write never replaces a newer list.
    let latest = true;
    for (const key of Object.keys(loaders) as (keyof TChoices)[]) {
      loaders[key]().then(
        (value) => {
          if (latest) setChoices((loaded) => ({ ...loaded, [key]: value }));
        },
        // The main process logs the error; the list loaded before stays, and the next write tries again.
        () => {},
      );
    }
    return () => {
      latest = false;
    };
  }, [loaders, writes]);

  const setFilters = (next: TFilter) => {
    setFilterValues(next);
    setPage(1);
  };

  // The parent may build a new scope object on every render; the rows load again only when its values change.
  const year = scope?.year;
  const currency = scope?.currency;
  const currencySymbol = scope?.currencySymbol;
  const stableScope = useMemo(
    () =>
      year === undefined || currency === undefined || currencySymbol === undefined
        ? undefined
        : { year, currency, currencySymbol },
    [year, currency, currencySymbol],
  );
  // A new year shows other records: back to page 1 with nothing selected, before the rows of the old page load.
  const [yearShown, setYearShown] = useState(year);
  if (year !== yearShown) {
    setYearShown(year);
    const forYear = config.filters?.forYear;
    if (forYear && year !== undefined) setFilterValues(forYear(filters, year));
    setPage(1);
    setSelection(noSelection);
  }

  // The records the page shows: its filters, search, and sort, without the page.
  const matching = useMemo(() => {
    const sortBy = sorted && { sortBy: sorted.field as keyof TRow, sortOrder: sorted.order };
    const backend = query ? query(filters, stableScope) : (filters as unknown as TQuery);
    return { ...backend, search, ...sortBy };
  }, [query, filters, stableScope, search, sorted]);

  // Columns with data: the columns the page opens with, and the others with a value in a record the filters and the
  // search match. Not the sort or the page: moving between pages keeps the columns.
  const { filledColumns } = config;
  const backendQuery = useMemo(
    () => ({ ...(query ? query(filters, stableScope) : (filters as unknown as TQuery)), search }),
    [query, filters, stableScope, search],
  );
  useEffect(() => {
    if (!columnsWithData || !filledColumns) return;
    let latest = true;
    filledColumns(backendQuery).then(
      (stored) => {
        if (!latest) return;
        const filled = new Set(stored);
        const isFilled = (column: Column<TRow>) =>
          [column.id, column.original?.id, column.sortBy].some((key) => key !== undefined && filled.has(key));
        setHidden((columns ?? []).filter((column) => column.hidden && !isFilled(column)).map((column) => column.id));
      },
      // The main process logs the error; the columns shown stay.
      () => {},
    );
    return () => {
      latest = false;
    };
    // `writes`: a write may fill or empty a column.
  }, [columnsWithData, filledColumns, backendQuery, columns, writes]);

  const request = useMemo<ListRequest<TRow, TQuery>>(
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
      (result) => {
        if (!latest) return;
        setAnswer({ request, result, error: false });
        // After a write the current page may be gone, for example when its records were deleted.
        const last = Math.max(1, Math.ceil(result.total / request.size));
        if (request.page > last) setPage(last);
      },
      // The main process logs the error; the page shows no rows and keeps no selection of rows it cannot show.
      () => {
        if (!latest) return;
        setAnswer({ request, result: undefined, error: true });
        setSelection(noSelection);
      },
    );
    return () => {
      latest = false;
    };
  }, [list, request]);

  return {
    rows: answer.result?.items ?? noRows,
    total: answer.result?.total ?? 0,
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
    chooseColumns: (next) => {
      setColumnsWithData(false);
      setHidden(next);
    },
    defaultHidden,
    showDefaultColumns: () => {
      setColumnsWithData(false);
      setHidden(defaultHidden);
    },
    columnsWithData,
    setColumnsWithData,
    search,
    setSearch: (next) => {
      setSearchText(next);
      setPage(1);
    },
    filters,
    setFilters,
    filtersChanged: JSON.stringify(filters) !== JSON.stringify(defaultFilters),
    resetFilters: () => setFilters(defaultFilters),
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
    answer: answer.result,
    choices,
  };
}
