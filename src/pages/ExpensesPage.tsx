import { useMemo } from 'react';
import type { Api } from '@ipc/contract';
import type { BatchDeleteResult, CategoryDto, Result } from '@services';
import {
  AmountInput,
  Checkbox,
  DateField,
  MultiSelect,
  SearchSelect,
  Select,
  TextArea,
  ToggleGroup,
} from '../components/base';
import type { SelectOption } from '../components/base';
import { FilterGroup } from '../components/data';
import { formatAmount, formatDate } from '../format/formatters';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, DataScope } from './data/useDataPage';

/** What `expenses.list` takes: the backend's filter of the page, with the date range and the display currency. */
type ExpenseQuery = Omit<NonNullable<Parameters<Api['expenses']['list']>[0]>, 'page' | 'size' | 'sortBy' | 'sortOrder'>;
/** An answer of `expenses.list`, with the total of the matching expenses. */
type ExpenseListPage = Awaited<ReturnType<Api['expenses']['list']>>;
/** A row of the Expenses table: the expense, its category name, and its amount in the display currency. */
type ExpenseRow = ExpenseListPage['items'][number];

/** A month of the year, 1 to 12, as the Months dropdown takes it. */
type Month = 'all' | `${number}`;

/** The panel's filters; Select and MultiSelect take strings. */
type ExpenseFilter = {
  month: Month;
  category_id: string[];
  mandatory: 'all' | 'yes' | 'no';
  regular: 'all' | 'yes' | 'no';
  original_currency: string[];
};

/** Every expense of the year: no filter chosen. */
const defaultFilters: ExpenseFilter = {
  month: 'all',
  category_id: [],
  mandatory: 'all',
  regular: 'all',
  original_currency: [],
};

/** The Add / Edit values: the amount as typed, the category as a Select value. */
type ExpenseValues = {
  date: string;
  original_amount: string;
  original_currency: string;
  category_id: string;
  mandatory: boolean;
  regular: boolean;
  description: string;
};

/** The lists the filters and fields choose from. */
type ExpenseChoices = {
  /** Every category A→Z, then Unknown. */
  categories: CategoryDto[];
  /** The original currencies of every expense, the same for every year. */
  originalCurrencies: string[];
  /** Every currency with its name, the default ones first in default order, then A→Z: the Currency field. */
  currencies: { code: string; name: string }[];
};

type ExpenseConfig = DataPageConfig<
  ExpenseRow,
  ExpenseFilter,
  ExpenseValues,
  ExpenseListPage,
  ExpenseQuery,
  ExpenseChoices
>;

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

/** Choices of the Mandatory and Regular filters. */
const yesNoAll: SelectOption<ExpenseFilter['mandatory']>[] = [
  { value: 'all', label: 'All' },
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];

/** Choices of the Months filter. */
const monthOptions: SelectOption<Month>[] = [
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
function dateRange(year: DataScope['year'] | undefined, month: Month): Pick<ExpenseQuery, 'date_from' | 'date_to'> {
  if (year === undefined || year === 'all') return {};
  if (month === 'all') return { date_from: `${year}-01-01`, date_to: `${year}-12-31` };
  const m = Number(month);
  // Day 0 of the next month is the last day of this one.
  const last = new Date(year, m, 0).getDate();
  return { date_from: `${year}-${pad(m)}-01`, date_to: `${year}-${pad(m)}-${pad(last)}` };
}

/** The expenses of the panel's filters in the header's year and currency. */
const query = (
  { month, category_id, ...filters }: ExpenseFilter,
  scope: Omit<DataScope, 'converted'> | undefined,
): ExpenseQuery => ({
  ...dateRange(scope?.year, month),
  currency: scope?.currency,
  category_id: category_id.map(Number),
  ...filters,
});

/** What the backend's list and batch methods take. */
type ListOptions = Parameters<Api['expenses']['list']>[0];
type BackendSelection = Parameters<Api['expenses']['batchDelete']>[0];

/**
 * The values as the backend takes them: the amount and the category id as numbers. An empty amount or category is
 * `null`, so the backend answers that it is required; an empty description is none.
 */
function toInput(values: Partial<ExpenseValues>): Record<string, unknown> {
  const input: Record<string, unknown> = { ...values };
  if ('original_amount' in values) {
    // Text that is not a number, such as a lone ".", goes as typed, so the backend names it and not NaN.
    const amount = Number(values.original_amount);
    input.original_amount = !values.original_amount ? null : Number.isNaN(amount) ? values.original_amount : amount;
  }
  if ('category_id' in values) input.category_id = values.category_id ? Number(values.category_id) : null;
  if ('description' in values) input.description = values.description || null;
  return input;
}

/** Today's local date as `YYYY-MM-DD`. */
function todayDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * The description of the page; built when the page opens, so Today is the day the page was opened. The table sorts
 * only by the columns the backend sorts by, so its requests and selections are the backend's.
 */
function expensesConfig(): ExpenseConfig {
  const today = todayDate();
  return {
    title: 'Expenses',
    total: { label: 'Total expenses' },
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    list: (request) => window.api.expenses.list(request as ListOptions),
    query,
    columns: [
      { id: 'date', header: 'Date', kind: 'date', sortable: true },
      // In the display currency; both empty for an expense that could not be converted (user-interface.md 4.1).
      {
        id: 'amount',
        header: 'Amount',
        // Named so in a file, so converted amounts are never imported as entered ones by accident.
        exportHeader: 'Converted Amount',
        kind: 'amount',
        sortable: true,
        original: { id: 'original_amount', header: 'Original Amount' },
      },
      {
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
      // The backend sorts expenses by category id, not by the category name (user-interface.md 5.1).
      { id: 'category', header: 'Category', kind: 'badge', sortable: true, sortBy: 'category_id' },
      { id: 'mandatory', header: 'Mandatory', kind: 'flag', sortable: true },
      { id: 'regular', header: 'Regular', kind: 'flag', sortable: true },
      { id: 'description', header: 'Description', kind: 'longText', sortable: true },
    ],
    defaultSort: { column: 'date', order: 'desc' },
    choices: {
      // A→Z, then the built-in Unknown.
      categories: () => window.api.categories.choices(),
      originalCurrencies: () => window.api.expenses.originalCurrencies(),
      currencies: async () => {
        const [all, defaults] = await Promise.all([
          window.api.currencies.list({ size: ALL }),
          window.api.currencies.defaultCodes(),
        ]);
        const byCode = new Map(all.items.map((c) => [c.code, { code: c.code, name: c.name }]));
        const others = [...byCode.keys()].filter((code) => !defaults.includes(code)).sort();
        return [...defaults, ...others].flatMap((code) => byCode.get(code) ?? []);
      },
    },
    filters: {
      defaults: defaultFilters,
      // A month means nothing without a year: All shows every month.
      forYear: (filters, year) => (year === 'all' ? { ...filters, month: 'all' } : filters),
      render: (value, onChange, { scope, choices }) => (
        <>
          {scope?.year !== 'all' && (
            <FilterGroup title="Months">
              <Select
                aria-label="Months"
                value={value.month}
                onChange={(month) => onChange({ ...value, month })}
                options={monthOptions}
              />
            </FilterGroup>
          )}
          <FilterGroup title="Categories">
            <MultiSelect
              value={value.category_id}
              onChange={(category_id) => onChange({ ...value, category_id })}
              options={(choices.categories ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
              placeholder="All categories"
              allLabel="All categories"
            />
          </FilterGroup>
          <FilterGroup title="Mandatory">
            <ToggleGroup
              type="single"
              value={value.mandatory}
              onChange={(mandatory) => onChange({ ...value, mandatory })}
              options={yesNoAll}
            />
          </FilterGroup>
          <FilterGroup title="Regular">
            <ToggleGroup
              type="single"
              value={value.regular}
              onChange={(regular) => onChange({ ...value, regular })}
              options={yesNoAll}
            />
          </FilterGroup>
          {/* Nothing to choose before the first expense. */}
          {choices.originalCurrencies && choices.originalCurrencies.length > 0 && (
            <FilterGroup title="Original Currency">
              <ToggleGroup
                type="multiple"
                value={value.original_currency}
                onChange={(original_currency) => onChange({ ...value, original_currency })}
                options={choices.originalCurrencies.map((code) => ({ value: code, label: code }))}
              />
            </FilterGroup>
          )}
        </>
      ),
    },
    valuesOf: (row) => ({
      date: row.date,
      original_amount: String(row.original_amount),
      original_currency: row.original_currency,
      category_id: String(row.category_id),
      mandatory: row.mandatory,
      regular: row.regular,
      description: row.description ?? '',
    }),
    recordName: 'expense',
    rowName: (row) => `${formatDate(row.date)} ${formatAmount(row.original_amount)} ${row.original_currency}`,
    fields: [
      {
        id: 'date',
        label: 'Date',
        defaultValue: today,
        render: (control) => <DateField label="Date" required {...control} />,
      },
      {
        id: 'original_amount',
        row: 'amount',
        label: 'Original Amount',
        defaultValue: '',
        render: (control) => <AmountInput label="Original Amount" required placeholder="0.00" {...control} />,
      },
      {
        id: 'original_currency',
        row: 'amount',
        label: 'Original Currency',
        defaultValue: 'EUR',
        // Every currency: searched by its code or name, which shows after the code in the list.
        render: ({ value, onChange, error, disabled }, { choices }) => (
          <SearchSelect
            label="Original Currency"
            required
            value={value}
            onChange={onChange}
            error={error}
            disabled={disabled}
            options={(choices.currencies ?? []).map(({ code, name }) => ({
              value: code,
              label: code,
              description: name,
            }))}
            searchPlaceholder="Search currency..."
          />
        ),
      },
      {
        id: 'category_id',
        label: 'Category',
        defaultValue: '',
        // A chosen category copies its flags into Mandatory and Regular; in Bulk Update only the category is set.
        render: ({ value, setValues, error, disabled }, { choices }) => (
          <Select
            label="Category"
            required
            placeholder="Select category..."
            emptyText="No categories"
            options={(choices.categories ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
            value={value || undefined}
            onChange={(id) => {
              const chosen = choices.categories?.find((c) => String(c.id) === id);
              setValues({ category_id: id, ...(chosen && { mandatory: chosen.mandatory, regular: chosen.regular }) });
            }}
            error={error}
            disabled={disabled}
          />
        ),
      },
      {
        id: 'mandatory',
        row: 'flags',
        label: 'Mandatory',
        defaultValue: false,
        render: ({ value, onChange, disabled }) => (
          <Checkbox label="Mandatory" checked={value} onChange={onChange} disabled={disabled} />
        ),
      },
      {
        id: 'regular',
        row: 'flags',
        label: 'Regular',
        defaultValue: false,
        render: ({ value, onChange, disabled }) => (
          <Checkbox label="Regular" checked={value} onChange={onChange} disabled={disabled} />
        ),
      },
      {
        id: 'description',
        label: 'Description',
        defaultValue: '',
        render: (control) => <TextArea label="Description" placeholder="Enter description..." {...control} />,
      },
    ],
    // A write answers with the stored expense, without the columns of the list; the page reads only whether it worked.
    create: (values) => window.api.expenses.create(toInput(values)) as Promise<Result<ExpenseRow>>,
    update: (id, values) => window.api.expenses.update(id, toInput(values)) as Promise<Result<ExpenseRow>>,
    // Each field on its own: a category set here leaves the flags of the expenses as they are.
    bulk: [
      { field: 'date' },
      { field: 'original_currency' },
      { field: 'category_id', value: (choices) => String(choices.categories?.[0]?.id ?? '') },
      { field: 'mandatory' },
      { field: 'regular' },
      { field: 'description' },
    ],
    batchUpdate: (selection, patch) => window.api.expenses.batchUpdate(selection as BackendSelection, toInput(patch)),
    batchDelete: (selection) =>
      window.api.expenses.batchDelete(selection as BackendSelection) as Promise<Result<BatchDeleteResult<ExpenseRow>>>,
    fileName: 'expenses',
    export: (selection, columns) => window.api.expenses.export(selection as BackendSelection, columns as never),
    import: {
      required: ['date', 'original_amount', 'original_currency'],
      // A blank or missing Category gives Unknown.
      optional: ['category_id', 'description', 'mandatory', 'regular'],
      // The fields are named like the table columns, so a file exported from this page is mapped: its converted
      // Amount and Currency match no field (user-interface.md 5.1).
      // A file from another app names them Amount and Currency.
      aliases: { original_amount: ['Amount'], original_currency: ['Currency'] },
      run: (rows, columns) => window.api.expenses.import(rows, { columns: columns as never }),
    },
  };
}

export type ExpensesPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
};

/** Data → Expenses (user-interface.md 5.1). */
export function ExpensesPage({ scope, onWrite }: ExpensesPageProps) {
  const config = useMemo(() => expensesConfig(), []);
  return <DataPage config={config} scope={scope} onWrite={onWrite} />;
}
