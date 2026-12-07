import { useMemo } from 'react';
import { CircleDollarSign, CircleOff } from 'lucide-react';
import type { CategoryDto } from '@services';
import { Checkbox, MultiSelect, Select, ToggleGroup } from '../components/base';
import { chartSeriesColors } from '../styles/chart-colors';
import { FilterGroup } from '../components/data';
import type { Sort } from '../components/data';
import { DataPage } from './data/DataPage';
import type { PageBack } from './shared/PageTitle';
import type { DataScope } from './data/useDataPage';
import { yesNoAll } from './shared/options';
import { recordPage } from './data/records';
import { RecordTransaction } from './transactions/RecordTransaction';
import type { CommonFilter } from './data/records';
import {
  accountChoices,
  accountColumn,
  accountField,
  accountFilterDefaults,
  accountImport,
  accountInput,
  accountQuery,
  accountRequired,
  accountValuesOf,
  unknownAccountOption,
} from './accounts/recordAccount';
import type { RecordAccountChoices, RecordAccountFilter, RecordAccountValues } from './accounts/recordAccount';
import { AccountFilterGroups } from './accounts/accountFilters';
import { categoryIcon } from './shared/category-icons';

/** The own filters of Expenses; Select and MultiSelect take strings. */
type ExpenseFilter = RecordAccountFilter & {
  category_id: string[];
  mandatory: 'all' | 'yes' | 'no';
  regular: 'all' | 'yes' | 'no';
  subscription: 'all' | 'yes' | 'no';
};

/** Filters and optional sort that can be pre-applied when opening Expenses (for example from a report drill-down). */
export type ExpenseInitialFilter = Partial<CommonFilter & ExpenseFilter> & {
  sort?: Sort;
};

/** The own Add / Edit values: the category as a Select value. */
type ExpenseValues = RecordAccountValues & {
  category_id: string;
  mandatory: boolean;
  regular: boolean;
  subscription: boolean;
};

/** The own lists of Expenses. */
type ExpenseChoices = RecordAccountChoices & {
  /** Every category A→Z, then Unknown. */
  categories: CategoryDto[];
};

/** Icon of the Subscription flag: purple coin when true, muted crossed-out circle when false. */
const subscriptionIcon = (subscription: boolean) =>
  subscription ? (
    <CircleDollarSign
      role="img"
      aria-label="Yes"
      className="inline-block size-4"
      style={{ color: chartSeriesColors.subscription }}
    />
  ) : (
    <CircleOff role="img" aria-label="No" className="inline-block size-4 text-border-strong" />
  );

/** The description of the page (user-interface.md 5.1). */
// eslint-disable-next-line react-refresh/only-export-components -- Reconciliation opens the dialogs of the page from its config.
export const expensesConfig = (api: () => typeof window.api.expenses = () => window.api.expenses) =>
  recordPage<typeof window.api.expenses, ExpenseFilter, ExpenseValues, ExpenseChoices>({
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    api,
    title: 'Expenses',
    total: { label: 'Total Expenses' },
    // Money a shop gave back is a refund.
    refund: {
      name: 'Refund',
      plural: 'Refunds',
      past: 'Refunded',
      table: 'expenses',
      mirrored: ['category_id', 'mandatory', 'regular', 'subscription'],
    },
    // The transaction the record was made of, with Open transaction.
    detailsTransaction: (row, page) =>
      row.transaction_id != null && <RecordTransaction table="expenses" id={row.id} version={page.answer} />,
    recordName: 'expense',
    validate: accountRequired,
    fileName: 'expenses',
    columns: ({ date, amount, currency, description }) => [
      date,
      accountColumn(),
      amount,
      currency,
      // The backend sorts expenses by category id, not by the category name (user-interface.md 5.1).
      // A dot of the category color before its name; the backend gives Unknown none.
      {
        id: 'category',
        header: 'Category',
        kind: 'badge',
        sortable: true,
        sortBy: 'category_id',
        color: (row) => row.category_color,
        icon: (row) => categoryIcon(row.category_icon)?.icon,
      },
      { id: 'mandatory', header: 'Mandatory', kind: 'flag', sortable: true },
      { id: 'regular', header: 'Regular', kind: 'flag', sortable: true },
      {
        id: 'subscription',
        header: 'Subscription',
        kind: 'flag',
        sortable: true,
        render: (row) => subscriptionIcon(row.subscription),
        detail: (row) => (
          <span className="inline-flex items-center gap-2">
            {subscriptionIcon(row.subscription)}
            {row.subscription ? 'Yes' : 'No'}
          </span>
        ),
      },
      description,
    ],
    choices: {
      // A→Z, then the built-in Unknown.
      categories: () => window.api.categories.choices(),
      ...accountChoices((column) => window.api.expenses.options(column)),
    },
    filters: {
      defaults: { ...accountFilterDefaults, category_id: [], mandatory: 'all', regular: 'all', subscription: 'all' },
      query: ({ category_id, institution_id, account_type, account_id, ...filters }) => ({
        category_id: category_id.map(Number),
        ...accountQuery({ institution_id, account_type, account_id }),
        ...filters,
      }),
      render: (value, onChange, { choices }) => (
        <>
          <AccountFilterGroups value={value} onChange={onChange} choices={choices} unknown={unknownAccountOption} />
          <FilterGroup title="Categories" changed={value.category_id.length > 0}>
            <MultiSelect
              value={value.category_id}
              onChange={(category_id) => onChange({ ...value, category_id })}
              options={(choices.categories ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
              placeholder="All categories"
              allLabel="All categories"
            />
          </FilterGroup>
          <FilterGroup title="Mandatory" changed={value.mandatory !== 'all'}>
            <ToggleGroup
              type="single"
              value={value.mandatory}
              onChange={(mandatory) => onChange({ ...value, mandatory })}
              options={yesNoAll}
            />
          </FilterGroup>
          <FilterGroup title="Regular" changed={value.regular !== 'all'}>
            <ToggleGroup
              type="single"
              value={value.regular}
              onChange={(regular) => onChange({ ...value, regular })}
              options={yesNoAll}
            />
          </FilterGroup>
          <FilterGroup title="Subscription" changed={value.subscription !== 'all'}>
            <ToggleGroup
              type="single"
              value={value.subscription}
              onChange={(subscription) => onChange({ ...value, subscription })}
              options={yesNoAll}
            />
          </FilterGroup>
        </>
      ),
    },
    own: {
      valuesOf: (row) => ({
        category_id: String(row.category_id),
        mandatory: row.mandatory,
        regular: row.regular,
        subscription: row.subscription,
        ...accountValuesOf(row),
      }),
      // An empty category is `null`, so the backend answers that it is required.
      toInput: (values) => ({
        ...('category_id' in values && { category_id: values.category_id ? Number(values.category_id) : null }),
        ...accountInput(values),
      }),
    },
    fields: ({ date, amount, description }) => [
      accountField(),
      date,
      ...amount,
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
        track: 'minmax(0, 1fr)',
        label: 'Mandatory',
        defaultValue: false,
        render: ({ value, onChange, disabled }) => (
          <Checkbox label="Mandatory" checked={value} onChange={onChange} disabled={disabled} />
        ),
      },
      {
        id: 'regular',
        row: 'flags',
        track: 'minmax(0, 1fr)',
        label: 'Regular',
        defaultValue: false,
        render: ({ value, onChange, disabled }) => (
          <Checkbox label="Regular" checked={value} onChange={onChange} disabled={disabled} />
        ),
      },
      {
        id: 'subscription',
        row: 'flags',
        track: 'minmax(0, 1fr)',
        label: 'Subscription',
        defaultValue: false,
        render: ({ value, onChange, disabled }) => (
          <Checkbox label="Subscription" checked={value} onChange={onChange} disabled={disabled} />
        ),
      },
      description,
    ],
    // Each field on its own: a category set here leaves the flags of the expenses as they are.
    bulk: [
      { field: 'date', value: '' },
      { field: 'account_id' },
      { field: 'original_currency', value: '' },
      { field: 'category_id' },
      { field: 'mandatory' },
      { field: 'regular' },
      { field: 'subscription' },
      { field: 'description' },
    ],
    import: {
      required: [],
      // A blank or missing Category gives Unknown; missing Subscription defaults to false.
      optional: [...accountImport().optional, 'category_id', 'description', 'mandatory', 'regular', 'subscription'],
      labels: accountImport().labels,
      aliases: { ...accountImport().aliases, subscription: ['Sub', 'Subs', 'Subscriptions'] },
      controls: accountImport().controls,
      // A file names a category by its name.
      cells: {
        category_id: (id: string, choices) => choices.categories?.find((c) => String(c.id) === id)?.name ?? '',
      },
    },
  });

export type ExpensesPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
  /** Optional filters applied when opening the page. */
  initialFilters?: ExpenseInitialFilter;
  /** Shows a back arrow before the title, to the report that deep-linked here. */
  back?: PageBack;
};

/** Data → Expenses (user-interface.md 5.1). */
export function ExpensesPage({ scope, onWrite, initialFilters, back }: ExpensesPageProps) {
  const { sort, ...filters } = initialFilters ?? {};
  const config = useMemo(() => expensesConfig(), []);
  return (
    <DataPage
      config={config}
      scope={scope}
      onWrite={onWrite}
      initialFilters={initialFilters ? filters : undefined}
      initialSort={sort}
      back={back}
    />
  );
}
