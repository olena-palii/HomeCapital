// The shared part of every record page: a data page of dated amounts in an original currency, converted into the
// header's currency, with a total (user-interface.md 4.1, 5.1).

import type { ReactNode } from 'react';
import { Link2, Unlink2 } from 'lucide-react';
import type { BatchDeleteResult, ImportResult, RefundTable, Result, UpdateResult } from '@services';
import {
  AmountInput,
  Checkbox,
  DateField,
  SearchSelect,
  Select,
  StatusBadge,
  TextArea,
  ToggleGroup,
} from '../../components/base';
import type { SelectOption } from '../../components/base';
import { FilterGroup } from '../../components/data';
import type {
  BulkField,
  Column,
  FieldControl,
  FormField,
  FormFields,
  PageContext,
  ValueControl,
} from '../../components/data';
import { countOf, formatAmount, formatDate } from '../../format/formatters';
import { RefundLinks } from '../refunds/RefundLinks';
import { CurrencyFilter } from '../shared/CurrencyFilter';
import { AmountRangeFilter } from '../shared/AmountRangeFilter';
import { amountRangeQuery } from '../shared/amount-range';
import type { AmountRangeText } from '../shared/amount-range';
import { currencyChoices } from '../shared/currency-choices';
import { sharedAccount } from '../accounts/recordAccount';
import type { DataPageConfig, DataScope, TotalConfig } from './useDataPage';
import { lockedRecordFields } from './locked';

/** A month of the year, 1 to 12, as the Months dropdown takes it. */
export type Month = 'all' | `${number}`;

/** Filters every record page has: Months first, Original Amount and Original Currency last. */
export type CommonFilter = {
  month: Month;
  /** The original amounts to keep, without their sign, as typed. */
  original_amount: AmountRangeText;
  original_currency: string[];
  /** On a page whose records may be refunds: the refunds, or the others. */
  refund?: 'all' | 'yes' | 'no';
  /** On such a page without a Link Status filter of its own: the refunds with an original, or without one. */
  linked?: 'all' | 'linked' | 'unlinked';
  /** Linked to a transaction: the records made of a transaction, or the others. */
  transaction: 'all' | 'yes' | 'no';
  /** The records of these transactions; set by a link of Transactions or Reconciliation, not by the panel. */
  transaction_id?: string[];
};

/**
 * Values every record page has, as the form holds them: the amount as typed. On a page whose records may be refunds
 * the amount is typed without a minus, and the form also holds `refund`: whether it is one (`RefundValue`).
 */
export type CommonValues = { date: string; original_amount: string; original_currency: string; description: string };

/**
 * What the form of a page whose records may be refunds holds besides its values: the checkbox of a refund, and the
 * original the record is linked to, which says whether its mirrored fields follow it.
 */
type RefundValue = { refund?: boolean; refund_of_id?: number | null };

/** The choices of the Link Status filter. */
const linkStatusOptions: SelectOption<NonNullable<CommonFilter['linked']>>[] = [
  { value: 'all', label: 'All' },
  { value: 'linked', label: 'Linked' },
  { value: 'unlinked', label: 'Unlinked' },
];

/** The choices of the filter of refunds. */
const refundOptions: SelectOption<NonNullable<CommonFilter['refund']>>[] = [
  { value: 'all', label: 'All' },
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];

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
  /** On a page with refunds: the record a refund gives back; none for any other record. */
  refund_of_id?: number | null;
  /** On a page with refunds: what the refunds of the record give back; `null` when one is in another currency. */
  refunded?: number | null;
  /** The transaction the record was made of; none for a record typed by hand. */
  transaction_id?: number | null;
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
  /** Original Amount and Original Currency, in one row, then the checkbox of a refund on a page that has one. */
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
  /**
   * The fields a record made of a transaction takes from it, and what Edit says of them; the account, the date, and
   * the currency when not given.
   */
  locked?: { fields: readonly string[]; added: string; edited: string };
  /** Ids of fields the dialog shows and never sends, such as the price of a trade worked out of other fields. */
  shown?: string[];
  /**
   * How the page names a record with an amount below zero, money that came back: "Refund", "Return", "Reversal". It
   * gives the page the checkbox after the amount row, which stands for the minus, the filter, and the names of the
   * amount and the currency of such a record in the details. A refund is linked to the record of the page it gives
   * back: the details show that record, or the refunds of a record, the status badge and the Link Status filter read
   * the link, and Edit of a linked refund keeps the `mirrored` fields, which follow its original. Left out by a page
   * whose amounts are never negative.
   */
  refund?: {
    name: string;
    /** Several of them, as the title of their section in the details: "Refunds". */
    plural: string;
    /** What happened to an amount that came back, as the details name the total of it: "Refunded". */
    past: string;
    /** The table of the page, as the backend of the links names it. */
    table: RefundTable;
    /** The ids of the dialog fields a linked refund takes from its original. */
    mirrored: string[];
  };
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
  /**
   * What the form itself asks of the values before they are sent, for a rule the backend does not have: a choice the
   * dialog wants made by hand. Runs for Add, Edit, and Bulk Update, on the values each of them sends.
   */
  validate?: (values: Partial<CommonValues & TOwnValues>) => { field: string; message: string }[];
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
  /** The section Transaction of the details panel: the transaction the record was made of. */
  detailsTransaction?: (row: RowOf<TApi>, page: { answer: unknown }) => ReactNode;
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

/**
 * An amount with the code of its currency after it, as the details panel writes the two in one value.
 * @param amount - the amount.
 * @param currency - the code of its currency.
 */
export function amountWithCurrency(amount: number, currency: string): ReactNode {
  return (
    <>
      <span className="font-numeric">{formatAmount(amount)}</span> {currency}
    </>
  );
}

/**
 * The common columns. In the details panel the original amount has the code of its currency after it, and the
 * currency has no value of its own.
 * @param refund - how the page names a refund, when its records may be refunds: the details name the amount of one
 * after it, and show it without its minus.
 * @param past - how the page names what came back of a record: under the amount of a record with refunds the
 * details write the total of them, "Total Refunded", and what is left of the record, "Net Amount".
 */
function recordColumns<TRow extends RecordRow>(refund?: string, past?: string): RecordColumns<TRow> {
  /** What the refunds of a record give back, when it has refunds in its own currency. */
  const refunded = (row: TRow) => (typeof row.refunded === 'number' ? row.refunded : null);
  return {
    date: { id: 'date', header: 'Date', kind: 'date', sortable: true },
    amount: {
      id: 'amount',
      header: 'Amount',
      // Named so in a file, so converted amounts are never imported as entered ones by accident.
      exportHeader: 'Converted Amount',
      kind: 'amount',
      sortable: true,
      original: {
        id: 'original_amount',
        header: 'Original Amount',
        ...(refund && {
          detailLabel: (row: TRow) => (row.original_amount < 0 ? `${refund} Amount` : 'Original Amount'),
        }),
      },
      detail: (row) =>
        amountWithCurrency(refund ? Math.abs(row.original_amount) : row.original_amount, row.original_currency),
      detailAfter: past
        ? [
            {
              label: () => `Total ${past}`,
              value: (row) => {
                const back = refunded(row);
                return back === null ? null : amountWithCurrency(back, row.original_currency);
              },
            },
            {
              label: () => 'Net Amount',
              value: (row) => {
                const back = refunded(row);
                return back === null ? null : amountWithCurrency(row.original_amount - back, row.original_currency);
              },
            },
          ]
        : undefined,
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
      // The details write the currency after the amount.
      detail: () => null,
    },
    description: { id: 'description', header: 'Description', kind: 'longText', sortable: true },
  };
}

/** The common fields; Today is the day the page was opened. */
function recordFields<TValues extends CommonValues, TChoices extends CommonChoices>(
  today: string,
  refund?: string,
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
    amount: [
      amount as unknown as F,
      currency as unknown as F,
      // The amount is typed without a minus; the checkbox stands for it.
      ...(refund
        ? [
            {
              id: 'refund',
              label: refund,
              defaultValue: false,
              render: ({ value, onChange, disabled }) => (
                <Checkbox label={refund} checked={Boolean(value)} onChange={onChange} disabled={disabled} />
              ),
            } as FormField<RefundValue, 'refund', CommonChoices> as unknown as F,
          ]
        : []),
    ],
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
  const refund = spec.refund;
  /** Whether the page has a Link Status filter of its own, which reads more than the original of a refund. */
  const ownsLinkStatus = 'linked' in spec.filters.defaults;
  /**
   * The fields of the dialog, with the mirrored ones kept as they are in Edit of a linked refund: they follow its
   * original, and the first of them says so.
   */
  const following = <TFields extends { id: string }[]>(fields: TFields): TFields => {
    if (!refund) return fields;
    type Loose = {
      id: string;
      render: (control: FieldControl<unknown, unknown>, page: PageContext<CommonChoices & TOwnChoices>) => ReactNode;
    };
    const first = fields.find((field) => refund.mirrored.includes(field.id))?.id;
    return (fields as unknown as Loose[]).map((field) => {
      if (!refund.mirrored.includes(field.id)) return field;
      const render: Loose['render'] = (control, page) => {
        // A record that is being saved as no refund loses its original with the save, and follows nothing.
        const { refund: isRefund, refund_of_id: original } = control.values as RefundValue;
        const follows = control.mode === 'edit' && original != null && Boolean(isRefund);
        if (!follows) return field.render(control, page);
        return (
          <div className="flex flex-col gap-1">
            {field.render({ ...control, disabled: true }, page)}
            {field.id === first && (
              <p className="font-caption text-text-muted">{`Follows the linked ${spec.recordName}`}</p>
            )}
          </div>
        );
      };
      return { ...field, render };
    }) as unknown as TFields;
  };
  return {
    title: spec.title,
    total: spec.total,
    list: (request) => api().list(request as never) as Promise<PageOf<TApi>>,
    query: (
      { month, original_amount, original_currency, refund: sign, linked, transaction, transaction_id, ...own },
      scope,
    ) => ({
      ...dateRange(scope?.year, month),
      ...(transaction !== 'all' && { transaction: transaction === 'yes' }),
      ...(transaction_id && transaction_id.length > 0 && { transaction_id: transaction_id.map(Number) }),
      currency: scope?.currency,
      original_currency,
      ...amountRangeQuery(original_amount),
      ...(sign && sign !== 'all' && { refund: sign === 'yes' }),
      ...(!ownsLinkStatus && linked && linked !== 'all' && { linked: linked === 'linked' }),
      // A page with a Link Status filter of its own sends it itself.
      ...ownQuery((ownsLinkStatus ? { ...own, linked } : own) as unknown as TOwnFilter),
    }),
    columns: spec.columns(recordColumns<RowOf<TApi>>(spec.refund?.name, spec.refund?.past)),
    defaultSort: { column: 'date', order: 'desc' },
    choices: {
      currencies: currencyChoices,
      originalCurrencies: () => api().originalCurrencies(),
      ...spec.choices,
    } as { [K in keyof (CommonChoices & TOwnChoices)]: () => Promise<(CommonChoices & TOwnChoices)[K]> },
    filters: {
      defaults: {
        month: 'all',
        original_amount: { from: '', to: '' },
        original_currency: [],
        transaction: 'all',
        ...(spec.refund && { refund: 'all' as const }),
        ...(spec.refund && !ownsLinkStatus && { linked: 'all' as const }),
        ...spec.filters.defaults,
      },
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
          {spec.refund && !ownsLinkStatus && (
            <FilterGroup title="Link Status" changed={(value.linked ?? 'all') !== 'all'}>
              <ToggleGroup
                type="single"
                value={value.linked ?? 'all'}
                onChange={(linked) => onChange({ ...value, linked })}
                options={linkStatusOptions}
              />
            </FilterGroup>
          )}
          <FilterGroup title="Linked to a transaction" changed={value.transaction !== 'all'}>
            <ToggleGroup
              type="single"
              value={value.transaction}
              onChange={(transaction) => onChange({ ...value, transaction })}
              options={refundOptions}
            />
          </FilterGroup>
          {spec.refund && (
            <FilterGroup title={spec.refund.name} changed={(value.refund ?? 'all') !== 'all'}>
              <ToggleGroup
                type="single"
                value={value.refund ?? 'all'}
                onChange={(refund) => onChange({ ...value, refund })}
                options={refundOptions}
              />
            </FilterGroup>
          )}
          <FilterGroup
            title="Original Amount"
            changed={value.original_amount.from !== '' || value.original_amount.to !== ''}
          >
            <AmountRangeFilter
              title="Original Amount"
              value={value.original_amount}
              onChange={(original_amount) => onChange({ ...value, original_amount })}
            />
          </FilterGroup>
          {/* Nothing to choose before the first record. */}
          {page.choices.originalCurrencies && page.choices.originalCurrencies.length > 0 && (
            <FilterGroup title="Original Currency" changed={value.original_currency.length > 0}>
              <CurrencyFilter
                value={value.original_currency}
                onChange={(original_currency) => onChange({ ...value, original_currency })}
                currencies={page.choices.originalCurrencies}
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
        // A refund shows its amount without the minus, which the checkbox stands for.
        original_amount: String(spec.refund ? Math.abs(record.original_amount) : record.original_amount),
        original_currency: record.original_currency,
        description: record.description ?? '',
        ...(spec.refund && { refund: record.original_amount < 0, refund_of_id: record.refund_of_id ?? null }),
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
    fields: following(spec.fields(recordFields<Values, CommonChoices & TOwnChoices>(today, spec.refund?.name))),
    // A write answers with the stored record, without the columns of the list; the page reads only whether it worked.
    // A record made of a transaction takes the values of its locked fields from it.
    locked: (row) => ((row as RecordRow).transaction_id != null ? (spec.locked?.fields ?? lockedRecordFields) : []),
    lockedNotice: spec.locked?.edited,
    lockedOnAdd: spec.locked && { fields: spec.locked.fields, notice: spec.locked.added },
    bulkLocked: (count) => `Skipped the locked fields of ${countOf(count, 'linked record')}`,
    create: (values) => refused(values) ?? api().create(toInput(values) as never),
    update: (id, values) => refused(values) ?? api().update(id, toInput(values) as never),
    bulk: spec.bulk,
    // The records the backend skipped for their currency are the ones Cannot Update counts.
    batchUpdate: async (selection, patch) => {
      const issues = spec.validate?.(patch) ?? [];
      if (issues.length > 0) return { ok: false as const, issues };
      const result = await api().batchUpdate(selection as never, toInput(patch) as never);
      return result.ok && result.data.otherCurrency
        ? { ok: true as const, data: { ...result.data, rejected: result.data.otherCurrency } }
        : result;
    },
    bulkRejected: 'the currency is not the currency of the account.',
    // Records that are all External share External as their account.
    batchValues: async (selection) => {
      const result = await api().batchValues(selection as never);
      return result.ok ? { ok: true as const, data: sharedAccount(result.data) } : result;
    },
    batchDelete: (selection) => api().batchDelete(selection as never),
    details: (spec.detailsOrder || spec.detailsExtra || spec.detailsBadge || spec.detailsTransaction || refund) && {
      order: spec.detailsOrder,
      // A refund says first what it gives back, then what the page adds; any other record has the sections of the
      // page first, then its refunds.
      extra: (row, page) => {
        const links = refund && (
          <RefundLinks
            table={refund.table}
            row={{ ...(row as RecordRow), refund_of_id: (row as RecordRow).refund_of_id ?? null }}
            names={{ name: refund.name, plural: refund.plural, noun: spec.recordName }}
            version={page.answer}
            onWritten={page.written}
          />
        );
        const own = spec.detailsExtra?.(row, page);
        // The transaction a record was made of comes first.
        const made = spec.detailsTransaction?.(row, page);
        return (row as RecordRow).original_amount < 0 ? (
          <>
            {made}
            {links}
            {own}
          </>
        ) : (
          <>
            {made}
            {own}
            {links}
          </>
        );
      },
      // A refund is Linked when it has its original; any other record has the badge of the page, if any.
      badge: (row) => {
        const record: RecordRow = row;
        if (!refund || !(record.original_amount < 0)) return spec.detailsBadge?.(row);
        return record.refund_of_id != null ? (
          <StatusBadge kind="success" variant="soft" icon={Link2} label="Linked" />
        ) : (
          <StatusBadge kind="warning" variant="soft" icon={Unlink2} label="Unlinked" />
        );
      },
    },
    bulkFollowing: refund
      ? (count) =>
          `${countOf(count, refund.name.toLowerCase())} ${count === 1 ? 'follows its' : 'follow their'} linked ${spec.recordName}: the values ${count === 1 ? 'it shares' : 'they share'} with it were not changed.`
      : undefined,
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
      cells: spec.import.cells as NonNullable<
        DataPageConfig<
          RowOf<TApi>,
          CommonFilter & TOwnFilter,
          Values,
          PageOf<TApi>,
          object,
          CommonChoices & TOwnChoices
        >['import']
      >['cells'],
      controls: spec.import.controls as Partial<
        Record<keyof Values & string, (page: PageContext<CommonChoices & TOwnChoices>) => ValueControl>
      >,
      run: (rows, columns) => api().import(rows, { columns } as never),
    },
  };

  /** The answer of a write the form does not send: the issues of its own rule; nothing when the values pass it. */
  function refused(values: Partial<Values>): Promise<Result<never>> | undefined {
    const issues = spec.validate?.(values) ?? [];
    return issues.length > 0 ? Promise.resolve({ ok: false, issues }) : undefined;
  }

  /** Common and own values as the backend takes them; the common values are converted last, whatever `own` returns. */
  function toInput(values: Partial<Values>): Record<string, unknown> {
    const input = commonInput({ ...values, ...spec.own.toInput(values) });
    if (!amountEntered) delete input.original_amount;
    for (const field of spec.shown ?? []) delete input[field];
    // A refund gets its minus; an amount of nothing has none.
    if ((values as RefundValue).refund && typeof input.original_amount === 'number' && input.original_amount > 0)
      input.original_amount = -input.original_amount;
    delete input.refund;
    // The original of a refund is set in its details, not by the dialog.
    delete input.refund_of_id;
    return input;
  }
}
