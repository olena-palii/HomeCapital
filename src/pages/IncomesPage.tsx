import { useMemo } from 'react';
import type { IncomeCategoryDto } from '@services';
import { Checkbox, MultiSelect, Select, ToggleGroup } from '../components/base';
import { FilterGroup } from '../components/data';
import type { Sort } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { recordPage } from './data/records';
import { RecordTransaction } from './transactions/RecordTransaction';
import type { CommonFilter } from './data/records';
import type { PageBack } from './shared/PageTitle';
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
import { formatAmount, formatNumber } from '../format/formatters';
import { recordFees } from './fees/fees';
import { yesNoAll } from './shared/options';
import { categoryIcon } from './shared/category-icons';

/** The own filters of Incomes; MultiSelect takes strings. */
type IncomeFilter = RecordAccountFilter & {
  category_id: string[];
  passive: 'all' | 'yes' | 'no';
};

/** Filters and optional sort that can be pre-applied when opening Incomes (for example from a report drill-down). */
export type IncomeInitialFilter = Partial<CommonFilter & IncomeFilter> & {
  sort?: Sort;
};

/** The own Add / Edit values: the category as a Select value. */
type IncomeValues = RecordAccountValues & {
  category_id: string;
  passive: boolean;
};

/** The own lists of Incomes. */
type IncomeChoices = RecordAccountChoices & {
  /** Every income category A→Z, then Unknown. */
  categories: IncomeCategoryDto[];
};

/** The description of the page (user-interface.md 5.5). */
// eslint-disable-next-line react-refresh/only-export-components -- Reconciliation opens the dialogs of the page from its config.
export const incomesConfig = (api: () => typeof window.api.incomes = () => window.api.incomes) =>
  recordPage<typeof window.api.incomes, IncomeFilter, IncomeValues, IncomeChoices>({
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    api,
    title: 'Incomes',
    total: { label: 'Total Incomes' },
    // Income that was taken back is a reversal.
    refund: {
      name: 'Reversal',
      plural: 'Reversals',
      past: 'Reversed',
      table: 'incomes',
      mirrored: ['category_id', 'passive'],
    },
    // The transaction the record was made of, with Open transaction.
    detailsTransaction: (row, page) =>
      row.transaction_id != null && <RecordTransaction table="incomes" id={row.id} version={page.answer} />,
    recordName: 'income',
    validate: accountRequired,
    fileName: 'incomes',
    ...recordFees('incomes', 'income'),
    columns: ({ date, amount, currency, description }) => [
      date,
      accountColumn(),
      amount,
      currency,
      // The backend sorts incomes by category id, not by the category name (user-interface.md 5.5).
      // A dot of the category color before its name; the backend gives Unknown none.
      {
        id: 'category',
        header: 'Category',
        kind: 'badge',
        sortable: true,
        sortBy: 'category_id',
        color: (row) => row.category_color,
        icon: (row) => categoryIcon(row.category_icon)?.icon,
        // The taxes expected from the income, when its category has a tax rate: the rate as entered is in the name
        // of the row, and the value is that share of the original amount, in the original currency.
        detailAfter: [
          {
            label: (row) => `Expected Taxes (${formatNumber(row.tax_rate ?? 0, 3, 0)}%)`,
            value: (row) =>
              row.tax_rate === null || row.expected_taxes === null ? null : (
                <>
                  <span className="font-numeric">{formatAmount(row.expected_taxes)}</span> {row.original_currency}
                </>
              ),
          },
        ],
      },
      { id: 'passive', header: 'Passive', kind: 'flag', sortable: true },
      description,
    ],
    choices: {
      // A→Z, then the built-in Unknown.
      categories: () => window.api.incomeCategories.choices(),
      ...accountChoices((column) => window.api.incomes.options(column)),
    },
    filters: {
      defaults: { ...accountFilterDefaults, category_id: [], passive: 'all' },
      query: ({ category_id, passive, ...account }) => ({
        category_id: category_id.map(Number),
        passive,
        ...accountQuery(account),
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
          <FilterGroup title="Passive" changed={value.passive !== 'all'}>
            <ToggleGroup
              type="single"
              value={value.passive}
              onChange={(passive) => onChange({ ...value, passive })}
              options={yesNoAll}
            />
          </FilterGroup>
        </>
      ),
    },
    own: {
      valuesOf: (row) => ({ category_id: String(row.category_id), passive: row.passive, ...accountValuesOf(row) }),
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
        // A chosen category copies its Passive; in Bulk Update only the category is set.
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
              setValues({ category_id: id, ...(chosen && { passive: chosen.passive }) });
            }}
            error={error}
            disabled={disabled}
          />
        ),
      },
      {
        id: 'passive',
        label: 'Passive',
        defaultValue: false,
        render: ({ value, onChange, disabled }) => (
          <Checkbox label="Passive" checked={value} onChange={onChange} disabled={disabled} />
        ),
      },
      description,
    ],
    bulk: [
      { field: 'date', value: '' },
      { field: 'account_id' },
      { field: 'original_currency', value: '' },
      { field: 'category_id' },
      { field: 'passive' },
      { field: 'description' },
    ],
    import: {
      required: [],
      // A blank or missing Category gives Unknown; a blank or missing Passive takes the one of the category.
      optional: [...accountImport().optional, 'category_id', 'passive', 'description'],
      labels: accountImport().labels,
      aliases: accountImport().aliases,
      controls: accountImport().controls,
      // A file names a category by its name.
      cells: {
        category_id: (id: string, choices) => choices.categories?.find((c) => String(c.id) === id)?.name ?? '',
      },
    },
  });

export type IncomesPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
  /** Optional filters applied when opening the page. */
  initialFilters?: IncomeInitialFilter;
  /** Shows a back arrow before the title, to the report that deep-linked here. */
  back?: PageBack;
};

/** Data → Incomes (user-interface.md 5.5). */
export function IncomesPage({ scope, onWrite, initialFilters, back }: IncomesPageProps) {
  const { sort, ...filters } = initialFilters ?? {};
  const config = useMemo(() => incomesConfig(), []);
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
