import { useMemo } from 'react';
import type { CategoryDto } from '@services';
import { Checkbox, MultiSelect, Select, ToggleGroup } from '../components/base';
import { FilterGroup } from '../components/data';
import type { Sort } from '../components/data';
import { DataPage } from './data/DataPage';
import type { PageBack } from './PageTitle';
import type { DataScope } from './data/useDataPage';
import { yesNoAll } from './data/options';
import { recordPage } from './data/records';
import type { CommonFilter } from './data/records';

/** The own filters of Expenses; Select and MultiSelect take strings. */
type ExpenseFilter = {
  category_id: string[];
  mandatory: 'all' | 'yes' | 'no';
  regular: 'all' | 'yes' | 'no';
};

/** Filters and optional sort that can be pre-applied when opening Expenses (for example from a report drill-down). */
export type ExpenseInitialFilter = Partial<CommonFilter & ExpenseFilter> & {
  sort?: Sort;
};

/** The own Add / Edit values: the category as a Select value. */
type ExpenseValues = {
  category_id: string;
  mandatory: boolean;
  regular: boolean;
};

/** The own lists of Expenses. */
type ExpenseChoices = {
  /** Every category A→Z, then Unknown. */
  categories: CategoryDto[];
};

/** The description of the page (user-interface.md 5.1). */
const expensesConfig = () =>
  recordPage<typeof window.api.expenses, ExpenseFilter, ExpenseValues, ExpenseChoices>({
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    api: () => window.api.expenses,
    title: 'Expenses',
    total: { label: 'Total Expenses' },
    recordName: 'expense',
    fileName: 'expenses',
    columns: ({ date, amount, currency, description }) => [
      date,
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
      },
      { id: 'mandatory', header: 'Mandatory', kind: 'flag', sortable: true },
      { id: 'regular', header: 'Regular', kind: 'flag', sortable: true },
      description,
    ],
    choices: {
      // A→Z, then the built-in Unknown.
      categories: () => window.api.categories.choices(),
    },
    filters: {
      defaults: { category_id: [], mandatory: 'all', regular: 'all' },
      query: ({ category_id, ...filters }) => ({ category_id: category_id.map(Number), ...filters }),
      render: (value, onChange, { choices }) => (
        <>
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
        </>
      ),
    },
    own: {
      valuesOf: (row) => ({ category_id: String(row.category_id), mandatory: row.mandatory, regular: row.regular }),
      // An empty category is `null`, so the backend answers that it is required.
      toInput: (values) =>
        'category_id' in values ? { category_id: values.category_id ? Number(values.category_id) : null } : {},
    },
    fields: ({ date, amount, description }) => [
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
      description,
    ],
    // Each field on its own: a category set here leaves the flags of the expenses as they are.
    bulk: [
      { field: 'date' },
      { field: 'original_currency' },
      { field: 'category_id', value: (choices) => String(choices.categories?.[0]?.id ?? '') },
      { field: 'mandatory' },
      { field: 'regular' },
      { field: 'description' },
    ],
    import: {
      required: [],
      // A blank or missing Category gives Unknown.
      optional: ['category_id', 'description', 'mandatory', 'regular'],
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
  const config = useMemo(() => expensesConfig(), []);
  const { sort, ...filters } = initialFilters ?? {};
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
