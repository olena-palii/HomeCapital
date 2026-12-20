import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { noSelection } from '../../components/data';
import type {
  BulkField,
  CellValue,
  Column,
  DownloadKind,
  DownloadOutcome,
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
import type { BatchDeleteResult, Relation, Result, TableSelection, UpdateResult } from '@services';
import { useDataChanged } from '../shared/useDataChanged';

export function toggledColumns<TRow>(columns: Column<TRow>[], converted: boolean | undefined): Column<TRow>[] {
  if (converted !== false) return columns;
  return columns.map(({ original: field, ...column }) =>
    field ? { ...column, value: (row: TRow) => row[field.id as keyof TRow] as CellValue } : column,
  );
}

export type ListPage<TRow> = { items: TRow[]; total: number };

export type DataScope = {
  year: number | 'all';
  currency: string;
  currencySymbol: string;
  converted: boolean;
};

export type ListRequest<TRow, TQuery> = TQuery & {
  search: string;
  sortBy?: keyof TRow;
  sortOrder?: 'asc' | 'desc';
  page: number;
  size: number;
};

export type ListConfig<
  TRow,
  TFilter extends object,
  TPage extends ListPage<TRow> = ListPage<TRow>,
  TQuery extends object = TFilter,
  TChoices extends object = object,
> = {
  list: (request: ListRequest<TRow, TQuery>) => Promise<TPage>;
  query?: (filters: TFilter, scope: Omit<DataScope, 'converted'> | undefined) => TQuery;
  defaultSort?: Sort;
  columns?: Column<TRow>[];
  filledColumns?: (query: TQuery & { search: string }) => Promise<string[]>;
  filters?: {
    defaults: TFilter;
    forYear?: (filters: TFilter, year: DataScope['year']) => TFilter;
  };
  choices?: { [K in keyof TChoices]: () => Promise<TChoices[K]> };
};

export type TotalConfig = {
  label: string;
  noun?: string;
  part?: string;
};

export type DataPageConfig<
  TRow extends { id: number },
  TFilter extends object,
  TValues = unknown,
  TPage extends ListPage<TRow> = ListPage<TRow>,
  TQuery extends object = TFilter,
  TChoices extends object = object,
> = ListConfig<TRow, TFilter, TPage, TQuery, TChoices> & {
  title: string;
  reloadOn?: (reload: () => void) => () => void;
  reloadUnderDetails?: boolean;
  total?: TotalConfig | TotalConfig[];
  columns: Column<TRow>[];
  filters?: {
    defaults: TFilter;
    render: (value: TFilter, onChange: (value: TFilter) => void, page: PageContext<TChoices>) => ReactNode;
    hides?: (value: TFilter) => string[];
  };
  details?: {
    title?: string;
    relations?: (id: number) => Promise<Relation[]>;
    relationFilters?: Record<string, (id: number, row: TRow, relation: Relation) => Record<string, unknown>>;
    order?: string[];
    badge?: (row: TRow) => ReactNode;
    action?: {
      hidden?: (row: TRow) => boolean;
      label: (row: TRow) => string;
      icon: (row: TRow) => LucideIcon;
      dialog: (row: TRow, onClose: (saved: boolean) => void) => ReactNode;
    };
    section?: {
      title: string;
      emptyText: string;
      load: (row: TRow) => Promise<Detail[]>;
      dialog: (row: TRow, onClose: (saved: boolean) => void) => ReactNode;
    };
    history?: (id: number) => Promise<HistoryEntry[]>;
    extra?: (
      row: TRow,
      page: { scope: DataScope | undefined; answer: unknown; written: () => void; choices: Partial<TChoices> },
    ) => ReactNode;
  };
  deleteNote?: (selection: TableSelection<TQuery, TRow>, count: number) => Promise<string | null>;
  recordName: string;
  rowName: (row: TRow) => string;
  valuesOf?: (row: TRow) => TValues;
  fields: FormFields<TValues, TChoices>;
  dialog?: (props: {
    mode: 'add' | 'edit';
    initial: TValues;
    locked: readonly string[];
    notice?: ReactNode;
    page: PageContext<TChoices>;
    onSave: (values: TValues) => Promise<SaveErrors | null>;
    onClose: () => void;
  }) => ReactNode;
  create?: (values: TValues) => Promise<Result<TRow>>;
  locked?: (row: TRow) => readonly string[];
  lockedNotice?: string;
  lockedOnAdd?: { fields: readonly string[]; notice: string };
  update?: (id: number, values: TValues) => Promise<Result<TRow>>;
  bulk?: BulkField<TValues, TChoices>[];
  batchUpdate?: (
    selection: TableSelection<TQuery, TRow>,
    patch: Partial<TValues>,
  ) => Promise<Result<UpdateResult & { rejected?: number }>>;
  bulkFollowing?: (count: number) => string;
  bulkFromRecord?: (count: number) => string;
  bulkLocked?: (count: number) => string;
  bulkRejected?: string;
  batchValues?: (selection: TableSelection<TQuery, TRow>) => Promise<Result<Record<string, unknown>>>;
  batchDelete: (selection: TableSelection<TQuery, TRow>) => Promise<Result<BatchDeleteResult<TRow>>>;
  deletable?: (row: TRow) => boolean;
  fileName: string;
  fileWithoutYear?: boolean;
  export?: (selection: TableSelection<TQuery, TRow>, columns: string[]) => Promise<Result<string[][]>>;
  import?: {
    required: (keyof TValues & string)[];
    optional: (keyof TValues & string)[];
    labels?: Partial<Record<keyof TValues & string, string>>;
    aliases?: Partial<Record<keyof TValues & string, string[]>>;
    controls?: Partial<Record<keyof TValues & string, (page: PageContext<TChoices>) => ValueControl>>;
    handOnly?: (keyof TValues & string)[];
    dialog: (props: ImportDialogProps<TChoices>) => ReactNode;
  };
};

export type ImportDialogProps<TChoices> = {
  fields: WizardField[];
  choices: Partial<TChoices>;
  onImported: () => void;
  onDownload: (kind: DownloadKind, rows: string[][]) => Promise<DownloadOutcome>;
  onClose: () => void;
};

export type DataPageState<
  TRow,
  TFilter,
  TPage extends ListPage<TRow> = ListPage<TRow>,
  TQuery = TFilter,
  TChoices = object,
> = {
  rows: TRow[];
  total: number;
  sort: Sort | undefined;
  setSort: (sort: Sort | undefined) => void;
  page: number;
  setPage: (page: number) => void;
  pageSize: number;
  setPageSize: (size: number) => void;
  hidden: string[];
  setHidden: (hidden: string[]) => void;
  chooseColumns: (hidden: string[]) => void;
  defaultHidden: string[];
  showDefaultColumns: () => void;
  columnsWithData: boolean;
  setColumnsWithData: (on: boolean) => void;
  search: string;
  setSearch: (search: string) => void;
  filters: TFilter;
  setFilters: (filters: TFilter) => void;
  filtersChanged: boolean;
  resetFilters: () => void;
  loading: boolean;
  error: boolean;
  selection: Selection;
  setSelection: (selection: Selection) => void;
  reload: () => void;
  stale: boolean;
  selected: () => TableSelection<TQuery, TRow>;
  matching: TableSelection<TQuery, TRow>;
  answer: TPage | undefined;
  choices: Partial<TChoices>;
};

type Answer<TPage> = { request: object | undefined; result: TPage | undefined; error: boolean };

const noRows: never[] = [];

const keepWhatLoadedBefore = () => undefined;

const noFilters = <TFilter extends object>() => ({}) as TFilter;

const defaultPageSize = 10;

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
  const fieldOf = (id: string, shown = converted) => {
    const column = columns?.find((c) => c.id === id);
    return (!shown && column?.original?.id) || column?.sortBy || id;
  };
  const startSort = initialSort ?? config.defaultSort;
  const [sorted, setSorted] = useState(() => {
    const startSortReadsConverted = initialSort ? true : converted;
    return startSort && { ...startSort, field: fieldOf(startSort.column, startSortReadsConverted) };
  });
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
  const [reloads, setReloads] = useState(0);
  const [answer, setAnswer] = useState<Answer<TPage>>({ request: undefined, result: undefined, error: false });
  const [choices, setChoices] = useState<Partial<TChoices>>({});

  const loaders = config.choices;
  useEffect(() => {
    if (!loaders) return;
    let latest = true;
    for (const key of Object.keys(loaders) as (keyof TChoices)[]) {
      loaders[key]().then((value) => {
        if (latest) setChoices((loaded) => ({ ...loaded, [key]: value }));
      }, keepWhatLoadedBefore);
    }
    return () => {
      latest = false;
    };
  }, [loaders, reloads]);

  const setFilters = (next: TFilter) => {
    setFilterValues(next);
    setPage(1);
  };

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
  const [yearShown, setYearShown] = useState(year);
  if (year !== yearShown) {
    setYearShown(year);
    const forYear = config.filters?.forYear;
    if (forYear && year !== undefined) setFilterValues(forYear(filters, year));
    setPage(1);
    setSelection(noSelection);
  }

  const matching = useMemo(() => {
    const sortBy = sorted && { sortBy: sorted.field as keyof TRow, sortOrder: sorted.order };
    const backend = query ? query(filters, stableScope) : (filters as unknown as TQuery);
    return { ...backend, search, ...sortBy };
  }, [query, filters, stableScope, search, sorted]);

  const { filledColumns } = config;
  const backendQuery = useMemo(
    () => ({ ...(query ? query(filters, stableScope) : (filters as unknown as TQuery)), search }),
    [query, filters, stableScope, search],
  );
  useEffect(() => {
    if (!columnsWithData || !filledColumns) return;
    let latest = true;
    filledColumns(backendQuery).then((stored) => {
      if (!latest) return;
      const filled = new Set(stored);
      const isFilled = (column: Column<TRow>) =>
        [column.id, column.original?.id, column.sortBy].some((key) => key !== undefined && filled.has(key));
      setHidden((columns ?? []).filter((column) => column.hidden && !isFilled(column)).map((column) => column.id));
    }, keepWhatLoadedBefore);
    return () => {
      latest = false;
    };
  }, [columnsWithData, filledColumns, backendQuery, columns, reloads]);

  const request = useMemo<ListRequest<TRow, TQuery>>(
    () => ({ ...matching, page, size }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `reloads` is not sent: a new object alone loads the rows again
    [matching, page, size, reloads],
  );

  const { stale } = useDataChanged([request]);

  useEffect(() => {
    let latest = true;
    list(request).then(
      (result) => {
        if (!latest) return;
        setAnswer({ request, result, error: false });
        const lastPageLeftAfterWrite = Math.max(1, Math.ceil(result.total / request.size));
        if (request.page > lastPageLeftAfterWrite) setPage(lastPageLeftAfterWrite);
      },
      function showNoRowsLoggedByMainProcess() {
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
    reload: () => setReloads((count) => count + 1),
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
