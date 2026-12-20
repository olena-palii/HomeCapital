import type { ReactNode } from 'react';
import { Link2, Unlink2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { BatchDeleteResult, RefundTable, Result, UpdateResult } from '@services';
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
import type { BulkField, Column, FieldControl, FormField, FormFields, PageContext } from '../../components/data';
import { countOf, formatAmount, formatDate } from '../../format/formatters';
import { RefundLinks } from '../refunds/RefundLinks';
import { CurrencyFilter } from '../shared/CurrencyFilter';
import { AmountRangeFilter } from '../shared/AmountRangeFilter';
import { amountRangeQuery } from '../shared/amount-range';
import type { AmountRangeText } from '../shared/amount-range';
import { currencyChoices } from '../shared/currency-choices';
import { numberInput } from '../shared/operations';
import { sharedAccount } from '../accounts/recordAccount';
import type { DataPageConfig, DataScope, TotalConfig } from './useDataPage';
import { lockedRecordFields } from './locked';

export type Month = 'all' | `${number}`;

export type CommonFilter = {
  month: Month;
  original_amount: AmountRangeText;
  original_currency: string[];
  refund?: 'all' | 'yes' | 'no';
  linked?: 'all' | 'linked' | 'unlinked';
  transaction: 'all' | 'yes' | 'no';
  transaction_id?: string[];
};

export type CommonValues = { date: string; original_amount: string; original_currency: string; description: string };

type RefundValue = { refund?: boolean; refund_of_id?: number | null };

const linkStatusOptions: SelectOption<NonNullable<CommonFilter['linked']>>[] = [
  { value: 'all', label: 'All' },
  { value: 'linked', label: 'Linked' },
  { value: 'unlinked', label: 'Unlinked' },
];

const refundOptions: SelectOption<NonNullable<CommonFilter['refund']>>[] = [
  { value: 'all', label: 'All' },
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];

export type CommonChoices = {
  currencies: { code: string; name: string }[];
  originalCurrencies: string[];
};

export type RecordRow = {
  id: number;
  date: string;
  original_amount: number;
  original_currency: string;
  description: string | null;
  amount?: number | null;
  currency?: string;
  refund_of_id?: number | null;
  refunded?: number | null;
  transaction_id?: number | null;
};

export type RecordApi = {
  list: (options: never) => Promise<{ items: RecordRow[]; total: number }>;
  create: (input: never) => Promise<Result<unknown>>;
  update: (id: number, patch: never) => Promise<Result<unknown>>;
  batchUpdate: (selection: never, patch: never) => Promise<Result<UpdateResult>>;
  batchValues: (selection: never) => Promise<Result<Record<string, unknown>>>;
  batchDelete: (selection: never) => Promise<Result<BatchDeleteResult<unknown>>>;
  export: (selection: never, columns: never) => Promise<Result<string[][]>>;
  originalCurrencies: () => Promise<string[]>;
};

type RowOf<TApi extends RecordApi> = Awaited<ReturnType<TApi['list']>>['items'][number];
type PageOf<TApi extends RecordApi> = Awaited<ReturnType<TApi['list']>>;

export type RecordColumns<TRow> = {
  date: Column<TRow>;
  amount: Column<TRow>;
  currency: Column<TRow>;
  description: Column<TRow>;
};

type AnyField<TValues, TChoices> = FormFields<TValues, TChoices>[number];

export type RecordFields<TValues, TChoices> = {
  date: AnyField<TValues, TChoices>;
  amount: AnyField<TValues, TChoices>[];
  description: AnyField<TValues, TChoices>;
};

export type RecordPageSpec<
  TApi extends RecordApi,
  TOwnFilter extends object,
  TOwnValues,
  TOwnChoices extends object,
> = {
  api: () => TApi;
  title: string;
  total: TotalConfig | TotalConfig[];
  amountEntered?: boolean;
  locked?: { fields: readonly string[]; added: string; edited: string };
  shown?: string[];
  refund?: {
    name: string;
    plural: string;
    past: string;
    table: RefundTable;
    mirrored: string[];
  };
  recordName: string;
  fileName: string;
  columns: (parts: RecordColumns<RowOf<TApi>>) => Column<RowOf<TApi>>[];
  filters: {
    defaults: TOwnFilter;
    render: (
      value: TOwnFilter,
      onChange: (value: TOwnFilter) => void,
      page: PageContext<CommonChoices & TOwnChoices>,
    ) => ReactNode;
    leading?: (
      value: TOwnFilter,
      onChange: (value: TOwnFilter) => void,
      page: PageContext<CommonChoices & TOwnChoices>,
    ) => ReactNode;
    query?: (filters: TOwnFilter) => object;
    forYear?: (filters: TOwnFilter, year: DataScope['year']) => Partial<TOwnFilter>;
  };
  fields: (
    parts: RecordFields<CommonValues & TOwnValues, CommonChoices & TOwnChoices>,
  ) => FormFields<CommonValues & TOwnValues, CommonChoices & TOwnChoices>;
  own: {
    valuesOf: (row: RowOf<TApi>) => TOwnValues;
    toInput: (values: Partial<TOwnValues>) => Record<string, unknown>;
  };
  choices?: { [K in keyof TOwnChoices]: () => Promise<TOwnChoices[K]> };
  bulk: BulkField<CommonValues & TOwnValues, CommonChoices & TOwnChoices>[];
  validate?: (values: Partial<CommonValues & TOwnValues>) => { field: string; message: string }[];
  rowName?: (row: RowOf<TApi>) => string;
  detailsOrder?: string[];
  detailsExtra?: (
    row: RowOf<TApi>,
    page: { scope: DataScope | undefined; answer: unknown; written: () => void },
  ) => ReactNode;
  detailsBadge?: (row: RowOf<TApi>) => ReactNode;
  detailsTransaction?: (row: RowOf<TApi>, page: { answer: unknown }) => ReactNode;
  detailsAction?: {
    hidden?: (row: RowOf<TApi>) => boolean;
    label: (row: RowOf<TApi>) => string;
    icon: (row: RowOf<TApi>) => LucideIcon;
    dialog: (row: RowOf<TApi>, onClose: (saved: boolean) => void) => ReactNode;
  };
  deleteNote?: (selection: number[] | object, count: number) => Promise<string | null>;
};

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

const lastDayOfMonth = (year: number, month: number) => new Date(year, month, 0).getDate();

export function dateRange(year: DataScope['year'] | undefined, month: Month): { date_from?: string; date_to?: string } {
  if (year === undefined || year === 'all') return {};
  if (month === 'all') return { date_from: `${year}-01-01`, date_to: `${year}-12-31` };
  const m = Number(month);
  const last = lastDayOfMonth(year, m);
  return { date_from: `${year}-${pad(m)}-01`, date_to: `${year}-${pad(m)}-${pad(last)}` };
}

export function todayDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function commonInput(values: Partial<CommonValues>): Record<string, unknown> {
  const input: Record<string, unknown> = { ...values };
  if ('original_amount' in values) {
    input.original_amount = numberInput(values.original_amount ?? '');
  }
  if ('description' in values) input.description = values.description || null;
  return input;
}

export function amountWithCurrency(amount: number, currency: string): ReactNode {
  return (
    <>
      <span className="font-numeric">{formatAmount(amount)}</span> {currency}
    </>
  );
}

const writtenAfterTheAmount = () => null;

function recordColumns<TRow extends RecordRow>(refund?: string, past?: string): RecordColumns<TRow> {
  const refunded = (row: TRow) => (typeof row.refunded === 'number' ? row.refunded : null);
  return {
    date: { id: 'date', header: 'Date', kind: 'date', sortable: true },
    amount: {
      id: 'amount',
      header: 'Amount',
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
      shortHeader: 'Ccy',
      kind: 'text',
      sortable: true,
      value: (row) => (row.amount === null ? null : row.currency),
      original: { id: 'original_currency', header: 'Original Currency' },
      detail: writtenAfterTheAmount,
    },
    description: { id: 'description', header: 'Description', kind: 'longText', sortable: true },
  };
}

const noneWhileBulkRecordsDifferInCurrency = undefined;

const anyRecord = (originalCurrencies: string[] | undefined): originalCurrencies is string[] =>
  originalCurrencies !== undefined && originalCurrencies.length > 0;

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
    render: ({ value, onChange, error, disabled }, { choices }) => (
      <SearchSelect
        label="Original Currency"
        required
        value={value || noneWhileBulkRecordsDifferInCurrency}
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
  const checkboxForTheMinus: F[] = refund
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
    : [];
  return {
    date: date as unknown as F,
    amount: [amount as unknown as F, currency as unknown as F, ...checkboxForTheMinus],
    description: description as unknown as F,
  };
}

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
  const ownsLinkStatus = 'linked' in spec.filters.defaults;
  const withMirroredFieldsFollowingOriginal = <TFields extends { id: string }[]>(fields: TFields): TFields => {
    if (!refund) return fields;
    type Loose = {
      id: string;
      render: (control: FieldControl<unknown, unknown>, page: PageContext<CommonChoices & TOwnChoices>) => ReactNode;
    };
    const first = fields.find((field) => refund.mirrored.includes(field.id))?.id;
    return (fields as unknown as Loose[]).map((field) => {
      if (!refund.mirrored.includes(field.id)) return field;
      const render: Loose['render'] = (control, page) => {
        const { refund: isRefund, refund_of_id: original } = control.values as RefundValue;
        const stillARefundAfterSave = Boolean(isRefund);
        const follows = control.mode === 'edit' && original != null && stillARefundAfterSave;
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
          {anyRecord(page.choices.originalCurrencies) && (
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
    fields: withMirroredFieldsFollowingOriginal(
      spec.fields(recordFields<Values, CommonChoices & TOwnChoices>(today, spec.refund?.name)),
    ),
    locked: (row) => {
      const madeOfTransaction = (row as RecordRow).transaction_id != null;
      return madeOfTransaction ? (spec.locked?.fields ?? lockedRecordFields) : [];
    },
    lockedNotice: spec.locked?.edited,
    lockedOnAdd: spec.locked && { fields: spec.locked.fields, notice: spec.locked.added },
    bulkLocked: (count) => `Skipped the locked fields of ${countOf(count, 'linked record')}`,
    create: (values) => refused(values) ?? api().create(toInput(values) as never),
    update: (id, values) => refused(values) ?? api().update(id, toInput(values) as never),
    bulk: spec.bulk,
    batchUpdate: async (selection, patch) => {
      const issues = spec.validate?.(patch) ?? [];
      if (issues.length > 0) return { ok: false as const, issues };
      const result = await api().batchUpdate(selection as never, toInput(patch) as never);
      const skippedForTheirCurrency = result.ok && result.data.otherCurrency;
      return result.ok && skippedForTheirCurrency
        ? { ok: true as const, data: { ...result.data, rejected: skippedForTheirCurrency } }
        : result;
    },
    bulkRejected: 'the currency is not the currency of the account.',
    batchValues: async (selection) => {
      const result = await api().batchValues(selection as never);
      return result.ok ? { ok: true as const, data: sharedAccount(result.data) } : result;
    },
    batchDelete: (selection) => api().batchDelete(selection as never),
    details: (spec.detailsOrder ||
      spec.detailsExtra ||
      spec.detailsBadge ||
      spec.detailsTransaction ||
      spec.detailsAction ||
      refund) && {
      order: spec.detailsOrder,
      action: spec.detailsAction,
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
        const madeOf = spec.detailsTransaction?.(row, page);
        const isRefund = (row as RecordRow).original_amount < 0;
        return isRefund ? (
          <>
            {madeOf}
            {links}
            {own}
          </>
        ) : (
          <>
            {madeOf}
            {own}
            {links}
          </>
        );
      },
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
  };

  function refused(values: Partial<Values>): Promise<Result<never>> | undefined {
    const issues = spec.validate?.(values) ?? [];
    return issues.length > 0 ? Promise.resolve({ ok: false, issues }) : undefined;
  }

  function toInput(values: Partial<Values>): Record<string, unknown> {
    const input = commonInput({ ...values, ...spec.own.toInput(values) });
    if (!amountEntered) delete input.original_amount;
    for (const field of spec.shown ?? []) delete input[field];
    const amountOfSomething = typeof input.original_amount === 'number' && input.original_amount > 0;
    if ((values as RefundValue).refund && amountOfSomething) input.original_amount = -(input.original_amount as number);
    delete input.refund;
    delete input.refund_of_id;
    return input;
  }
}
