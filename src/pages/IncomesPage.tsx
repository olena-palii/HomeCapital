import { useMemo } from 'react';
import type { IncomeCategoryDto } from '@services';
import { Checkbox, MultiSelect, Select, ToggleGroup } from '../components/base';
import { FilterGroup } from '../components/data';
import type { Sort } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { recordPage } from './data/records';
import { RecordTransaction } from './transactions/RecordTransaction';
import { splitAction, splitApi } from './transactions/split';
import type { LinkConfig } from './transactions/LinkedRecordDialog';
import type { CommonFilter } from './data/records';
import type { PageBack } from './shared/PageTitle';
import {
  accountChoices,
  accountColumn,
  accountField,
  accountFilterDefaults,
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

type IncomeFilter = RecordAccountFilter & {
  category_id: string[];
  passive: 'all' | 'yes' | 'no';
};

export type IncomeInitialFilter = Partial<CommonFilter & IncomeFilter> & {
  sort?: Sort;
};

type IncomeValues = RecordAccountValues & {
  category_id: string;
  passive: boolean;
};

type IncomeChoices = RecordAccountChoices & {
  categories: IncomeCategoryDto[];
};

// eslint-disable-next-line react-refresh/only-export-components -- Reconciliation opens the dialogs of the page from its config.
export const incomesConfig = (api: () => typeof window.api.incomes = () => window.api.incomes) =>
  recordPage<typeof window.api.incomes, IncomeFilter, IncomeValues, IncomeChoices>({
    api,
    title: 'Incomes',
    total: { label: 'Total Incomes' },
    refund: {
      name: 'Reversal',
      plural: 'Reversals',
      past: 'Reversed',
      table: 'incomes',
      mirrored: ['category_id', 'passive'],
    },
    detailsAction: splitAction(
      'Split Income',
      (id): LinkConfig => incomesConfig(splitApi(window.api.incomes, 'incomes', id)) as unknown as LinkConfig,
    ),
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
      {
        id: 'category',
        header: 'Category',
        kind: 'badge',
        sortable: true,
        sortBy: 'category_id',
        color: (row) => row.category_color,
        icon: (row) => categoryIcon(row.category_icon)?.icon,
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
  });

export type IncomesPageProps = {
  scope: DataScope;
  onWrite: () => void;
  initialFilters?: IncomeInitialFilter;
  back?: PageBack;
};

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
