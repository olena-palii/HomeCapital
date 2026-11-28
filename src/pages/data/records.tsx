// The shared part of every record page: a data page of dated amounts in an original currency, converted into the
// header's currency, with a total (user-interface.md 4.1, 5.1).

import type { ReactNode } from 'react';
import type { BatchDeleteResult, ImportResult, Result, UpdateResult } from '@services';
import { AmountInput, DateField, SearchSelect, Select, TextArea, ToggleGroup } from '../../components/base';
import type { SelectOption } from '../../components/base';
import { FilterGroup } from '../../components/data';
import type { BulkField, Column, FormField, FormFields, PageContext, ValueControl } from '../../components/data';
import { formatAmount, formatDate } from '../../format/formatters';
import { currencyChoices } from '../currency-choices';
import type { DataPageConfig, DataScope, TotalConfig } from './useDataPage';

/** A month of the year, 1 to 12, as the Months dropdown takes it. */
export type Month = 'all' | `${number}`;

/** Filters every record page has: Months first, Original Currency last. */
export type CommonFilter = { month: Month; original_currency: string[] };

/** Values every record page has, as the form holds them: the amount as typed. */
export type CommonValues = { date: string; original_amount: string; original_currency: string; description: string };

/** Lists every record page loads. */
export type CommonChoices = {
  /** Every currency with its name, the default ones first in default order, then A→Z: the Currency field. */
  currencies: { code: string; name: string }[];
  /** The original currencies of every record, the same for every year: the Original Currency filter. */
  originalCurrencies: string[];
};

/** A row of every record table: the stored columns of every record and the converted amount. */
export type RecordRow = {
  id: number;
  date: string;
  original_amount: number;
  original_currency: string;
  description: string | null;
  amount?: number | null;
  currency?: string;
};

/** The backend of a record page: a `window.api` service of a convertible table. */
export type RecordApi = {
  list: (options: never) => Promise<{ items: RecordRow[]; total: number }>;
  create: (input: never) => Promise<Result<unknown>>;
  update: (id: number, patch: never) => Promise<Result<unknown>>;
  batchUpdate: (selection: never, patch: never) => Promise<Result<UpdateResult>>;
  batchValues: (selection: never) => Promise<Result<Record<string, unknown>>>;
  batchDelete: (selection: never) => Promise<Result<BatchDeleteResult<unknown>>>;
  export: (selection: never, columns: never) => Promise<Result<string[][]>>;
  import: (rows: string[][], options: never) => Promise<ImportResult>;
  originalCurrencies: () => Promise<string[]>;
};

/** The row of a backend's list. */
type RowOf<TApi extends RecordApi> = Awaited<ReturnType<TApi['list']>>['items'][number];
/** An answer of a backend's list, with the total of the matching records. */
type PageOf<TApi extends RecordApi> = Awaited<ReturnType<TApi['list']>>;

/** Columns every record page has, placed by the page. */
export type RecordColumns<TRow> = {
  date: Column<TRow>;
  /** In the display currency; empty for a record that could not be converted (user-interface.md 4.1). */
  amount: Column<TRow>;
  currency: Column<TRow>;
  description: Column<TRow>;
};

/** One field of a form, of any of its keys. */
type AnyField<TValues, TChoices> = FormFields<TValues, TChoices>[number];

/** Fields every record page has, placed by the page. */
export type RecordFields<TValues, TChoices> = {
  date: AnyField<TValues, TChoices>;
  /** Original Amount and Original Currency, in one row. */
  amount: AnyField<TValues, TChoices>[];
  description: AnyField<TValues, TChoices>;
};

/** What makes one record page different from another: its own columns, filters, fields, and lists. */
export type RecordPageSpec<
  TApi extends RecordApi,
  TOwnFilter extends object,
  TOwnValues,
  TOwnChoices extends object,
> = {
  /** The backend, looked up on each call: `() => window.api.expenses`. */
  api: () => TApi;
  title: string;
  /**
   * Label of the total block, and the noun of its scope line when it does not count records; several blocks for a
   * summary of several totals, each reading its part.
   */
  total: TotalConfig | TotalConfig[];
  /**
   * False when the app computes the original amount (the proceeds of Investments): it is neither sent nor imported.
   * Default true.
   */
  amountEntered?: boolean;
  /** Singular noun: "Add Expense", "Cannot delete 2 expenses". */
  recordName: string;
  /** First part of the export file name: `expenses` gives `expenses-2026-11-22.csv`. */
  fileName: string;
  /** Columns in table order, the common ones included from `parts`. */
  columns: (parts: RecordColumns<RowOf<TApi>>) => Column<RowOf<TApi>>[];
  /** Own filters, shown between Months and Original Currency. */
  filters: {
    defaults: TOwnFilter;
    render: (
      value: TOwnFilter,
      onChange: (value: TOwnFilter) => void,
      page: PageContext<CommonChoices & TOwnChoices>,
    ) => ReactNode;
    /** Own filters shown before Months. */
    leading?: (
      value: TOwnFilter,
      onChange: (value: TOwnFilter) => void,
      page: PageContext<CommonChoices & TOwnChoices>,
    ) => ReactNode;
    /** The backend's filter of the own filters, when they do not go as they are (ids as numbers). */
    query?: (filters: TOwnFilter) => object;
    /** The own filters after the header's year changes; for a filter that means nothing in the new year. */
    forYear?: (filters: TOwnFilter, year: DataScope['year']) => Partial<TOwnFilter>;
  };
  /** Fields in dialog order, the common ones included from `parts`. */
  fields: (
    parts: RecordFields<CommonValues & TOwnValues, CommonChoices & TOwnChoices>,
  ) => FormFields<CommonValues & TOwnValues, CommonChoices & TOwnChoices>;
  /**
   * Own values of a row, and the own values the backend takes in another form (ids and numbers from text, `''` as
   * `null`); `toInput` returns only those, the others go as they are.
   */
  own: {
    valuesOf: (row: RowOf<TApi>) => TOwnValues;
    toInput: (values: Partial<TOwnValues>) => Record<string, unknown>;
  };
  /** Own lists to load. */
  choices?: { [K in keyof TOwnChoices]: () => Promise<TOwnChoices[K]> };
  /** Bulk fields in dialog order, the common ones included by id. */
  bulk: BulkField<CommonValues & TOwnValues, CommonChoices & TOwnChoices>[];
  /** Import fields after Date, Original Amount, and Original Currency, which every page requires. */
  import: {
    required: string[];
    /** In the wizard's order; include `description` where it goes. */
    optional: string[];
    /** Groups of fields of which at least one has to take a column or a value; `name` is what they name. */
    oneOf?: { name: string; fields: string[] }[];
    /** Names in the wizard of the fields that are not fields of the dialog. */
    labels?: Record<string, string>;
    /** Other headers an own field is mapped from when no column has its key or name. */
    aliases?: Record<string, string[]>;
    /**
     * A value set by hand as a cell of the file, for a field whose value is not that text, such as an id, or whose
     * cell another value set by hand decides (`values`).
     */
    cells?: Record<
      string,
      (
        value: never,
        choices: Partial<CommonChoices & TOwnChoices>,
        values: Partial<CommonValues & TOwnValues>,
      ) => string
    >;
    /** The controls of the values set by hand of the fields that are not fields of the dialog. */
    controls?: Record<string, (page: PageContext<CommonChoices & TOwnChoices>) => ValueControl>;
  };
  /** Name of a row in Cannot Delete; default: the date, the original amount and currency. */
  rowName?: (row: RowOf<TApi>) => string;
  /** Ids of the columns in the order the details panel lists them, when it is not the order of the dialog fields. */
  detailsOrder?: string[];
  /** Sections of the record's own at the end of the details panel: the fees of a record. */
  detailsExtra?: (
    row: RowOf<TApi>,
    page: { scope: DataScope | undefined; answer: unknown; written: () => void },
  ) => ReactNode;
  /** What stands after the title of the details panel for a row: Linked for a commission with a record. */
  detailsBadge?: (row: RowOf<TApi>) => ReactNode;
  /** What Confirm Deletion says after its question for the records to delete: the fees that stay. */
  deleteNote?: (selection: number[] | object, count: number) => Promise<string | null>;
};

/** Choices of the Months filter. */
export const monthOptions: SelectOption<Month>[] = [
  { value: 'all', label: 'All' },
  ...[
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ].map((label, index) => ({ value: String(index + 1) as Month, label })),
];

const pad = (n: number) => String(n).padStart(2, '0');

/** The dates of a year, or of one month of it; none for All. */
export function dateRange(year: DataScope['year'] | undefined, month: Month): { date_from?: string; date_to?: string } {
  if (year === undefined || year === 'all') return {};
  if (month === 'all') return { date_from: `${year}-01-01`, date_to: `${year}-12-31` };
  const m = Number(month);
  // Day 0 of the next month is the last day of this one.
  const last = new Date(year, m, 0).getDate();
  return { date_from: `${year}-${pad(m)}-01`, date_to: `${year}-${pad(m)}-${pad(last)}` };
}

/** Today's local date as `YYYY-MM-DD`. */
export function todayDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * The common values as the backend takes them: the amount as a number, an empty amount as `null`, so the backend
 * answers that it is required, and an empty description as none.
 */
function commonInput(values: Partial<CommonValues>): Record<string, unknown> {
  const input: Record<string, unknown> = { ...values };
  if ('original_amount' in values) {
    // Text that is not a number, such as a lone ".", goes as typed, so the backend names it and not NaN.
    const amount = Number(values.original_amount);
    input.original_amount = !values.original_amount ? null : Number.isNaN(amount) ? values.original_amount : amount;
  }
  if ('description' in values) input.description = values.description || null;
  return input;
}

/** The common columns. */
function recordColumns<TRow extends RecordRow>(): RecordColumns<TRow> {
  return {
    date: { id: 'date', header: 'Date', kind: 'date', sortable: true },
    amount: {
      id: 'amount',
      header: 'Amount',
      // Named so in a file, so converted amounts are never imported as entered ones by accident.
      exportHeader: 'Converted Amount',
      kind: 'amount',
      sortable: true,
      original: { id: 'original_amount', header: 'Original Amount' },
    },
    currency: {
      id: 'currency',
      header: 'Currency',
      exportHeader: 'Converted Currency',
      // Tables write Currency as Ccy and Original as Orig.; Columns and the exported file keep the full names.
      shortHeader: 'Ccy',
      kind: 'text',
      sortable: true,
      value: (row) => (row.amount === null ? null : row.currency),
      original: { id: 'original_currency', header: 'Original Currency' },
    },
    description: { id: 'description', header: 'Description', kind: 'longText', sortable: true },
  };
}

/** The common fields; Today is the day the page was opened. */
function recordFields<TValues extends CommonValues, TChoices extends CommonChoices>(
  today: string,
): RecordFields<TValues, TChoices> {
  type F = AnyField<TValues, TChoices>;
  const date: FormField<CommonValues, 'date', CommonChoices> = {
    id: 'date',
    label: 'Date',
    defaultValue: today,
    render: (control) => <DateField label="Date" required {...control} />,
  };
  const amount: FormField<CommonValues, 'original_amount', CommonChoices> = {
    id: 'original_amount',
    row: 'amount',
    label: 'Original Amount',
    defaultValue: '',
    render: (control) => <AmountInput label="Original Amount" required placeholder="0.00" {...control} />,
  };
  const currency: FormField<CommonValues, 'original_currency', CommonChoices> = {
    id: 'original_currency',
    row: 'amount',
    label: 'Original Currency',
    defaultValue: 'EUR',
    // Every currency: searched by its code or name, which shows after the code in the list.
    render: ({ value, onChange, error, disabled }, { choices }) => (
      <SearchSelect
        label="Original Currency"
        required
        // Empty in Bulk Update while the selected records are in different currencies.
        value={value || undefined}
        onChange={onChange}
        error={error}
        disabled={disabled}
        options={(choices.currencies ?? []).map(({ code, name }) => ({ value: code, label: code, description: name }))}
        placeholder="Select currency..."
        searchPlaceholder="Search currency..."
      />
    ),
  };
  const description: FormField<CommonValues, 'description', CommonChoices> = {
    id: 'description',
    label: 'Description',
    defaultValue: '',
    render: (control) => <TextArea label="Description" placeholder="Enter description..." {...control} />,
  };
  // Each common field edits a common value, which every page's values have.
  return {
    date: date as unknown as F,
    amount: [amount as unknown as F, currency as unknown as F],
    description: description as unknown as F,
  };
}

/**
 * The config of a record page: the list, its query in the header's year and currency, the total, the common columns,
 * filters, fields, and import fields, around what the page adds. Built when the page opens, so Today of Add and Bulk
 * Update is the day the page was opened.
 * @param spec - what the page adds.
 * @returns the config of `DataPage`.
 */
export function recordPage<TApi extends RecordApi, TOwnFilter extends object, TOwnValues, TOwnChoices extends object>(
  spec: RecordPageSpec<TApi, TOwnFilter, TOwnValues, TOwnChoices>,
): DataPageConfig<
  RowOf<TApi>,
  CommonFilter & TOwnFilter,
  CommonValues & TOwnValues,
  PageOf<TApi>,
  object,
  CommonChoices & TOwnChoices
> {
  type Values = CommonValues & TOwnValues;
  const api = spec.api;
  const ownQuery = spec.filters.query ?? ((filters: TOwnFilter) => filters);
  const amountEntered = spec.amountEntered ?? true;
  const today = todayDate();
  return {
    title: spec.title,
    total: spec.total,
    list: (request) => api().list(request as never) as Promise<PageOf<TApi>>,
    query: ({ month, original_currency, ...own }, scope) => ({
      ...dateRange(scope?.year, month),
      currency: scope?.currency,
      original_currency,
      ...ownQuery(own as unknown as TOwnFilter),
    }),
    columns: spec.columns(recordColumns<RowOf<TApi>>()),
    defaultSort: { column: 'date', order: 'desc' },
    choices: {
      currencies: currencyChoices,
      originalCurrencies: () => api().originalCurrencies(),
      ...spec.choices,
    } as { [K in keyof (CommonChoices & TOwnChoices)]: () => Promise<(CommonChoices & TOwnChoices)[K]> },
    filters: {
      defaults: { month: 'all', original_currency: [], ...spec.filters.defaults },
      // A month means nothing without a year: All shows every month.
      forYear: (filters, year) => ({
        ...filters,
        ...(year === 'all' && { month: 'all' }),
        ...spec.filters.forYear?.(filters, year),
      }),
      render: (value, onChange, page) => (
        <>
          {spec.filters.leading?.(value, (own) => onChange({ ...value, ...own }), page)}
          {page.scope?.year !== 'all' && (
            <FilterGroup title="Months" changed={value.month !== 'all'}>
              <Select
                aria-label="Months"
                value={value.month}
                onChange={(month) => onChange({ ...value, month })}
                options={monthOptions}
              />
            </FilterGroup>
          )}
          {spec.filters.render(value, (own) => onChange({ ...value, ...own }), page)}
          {/* Nothing to choose before the first record. */}
          {page.choices.originalCurrencies && page.choices.originalCurrencies.length > 0 && (
            <FilterGroup title="Original Currency" changed={value.original_currency.length > 0}>
              <ToggleGroup
                type="multiple"
                value={value.original_currency}
                onChange={(original_currency) => onChange({ ...value, original_currency })}
                options={page.choices.originalCurrencies.map((code) => ({ value: code, label: code }))}
              />
            </FilterGroup>
          )}
        </>
      ),
    },
    valuesOf: (row) => {
      const record: RecordRow = row;
      return {
        date: record.date,
        original_amount: String(record.original_amount),
        original_currency: record.original_currency,
        description: record.description ?? '',
        ...spec.own.valuesOf(row),
      };
    },
    recordName: spec.recordName,
    rowName:
      spec.rowName ??
      ((row) => {
        const record: RecordRow = row;
        return `${formatDate(record.date)} ${formatAmount(record.original_amount)} ${record.original_currency}`;
      }),
    fields: spec.fields(recordFields<Values, CommonChoices & TOwnChoices>(today)),
    // A write answers with the stored record, without the columns of the list; the page reads only whether it worked.
    create: (values) => api().create(toInput(values) as never),
    update: (id, values) => api().update(id, toInput(values) as never),
    bulk: spec.bulk,
    batchUpdate: (selection, patch) => api().batchUpdate(selection as never, toInput(patch) as never),
    batchValues: (selection) => api().batchValues(selection as never),
    batchDelete: (selection) => api().batchDelete(selection as never),
    details: (spec.detailsOrder || spec.detailsExtra || spec.detailsBadge) && {
      order: spec.detailsOrder,
      extra: spec.detailsExtra,
      badge: spec.detailsBadge,
    },
    deleteNote: spec.deleteNote,
    fileName: spec.fileName,
    export: (selection, columns) => api().export(selection as never, columns as never),
    import: {
      // A page may name import fields that are not values of its form, such as the parts that name an account.
      required: [
        'date',
        ...(amountEntered ? ['original_amount'] : []),
        'original_currency',
        ...spec.import.required,
      ] as (keyof Values & string)[],
      optional: spec.import.optional as (keyof Values & string)[],
      oneOf: spec.import.oneOf as { name: string; fields: (keyof Values & string)[] }[] | undefined,
      labels: spec.import.labels as Partial<Record<keyof Values & string, string>> | undefined,
      // The fields are named like the table columns, so a file exported from the page is mapped: its converted
      // Amount and Currency match no field. A file from another app names them Amount and Currency, or CCY.
      aliases: {
        original_amount: ['Amount'],
        original_currency: ['Currency', 'CCY'],
        ...spec.import.aliases,
      } as Partial<Record<keyof Values & string, string[]>>,
      cells: spec.import.cells as DataPageConfig<
        RowOf<TApi>,
        CommonFilter & TOwnFilter,
        Values,
        PageOf<TApi>,
        object,
        CommonChoices & TOwnChoices
      >['import']['cells'],
      controls: spec.import.controls as Partial<
        Record<keyof Values & string, (page: PageContext<CommonChoices & TOwnChoices>) => ValueControl>
      >,
      run: (rows, columns) => api().import(rows, { columns } as never),
    },
  };

  /** Common and own values as the backend takes them; the common values are converted last, whatever `own` returns. */
  function toInput(values: Partial<Values>): Record<string, unknown> {
    const input = commonInput({ ...values, ...spec.own.toInput(values) });
    if (!amountEntered) delete input.original_amount;
    return input;
  }
}
