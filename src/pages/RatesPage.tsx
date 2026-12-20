import { useMemo } from 'react';
import type { Api } from '@ipc/contract';
import { AmountInput, DateField, SearchMultiSelect, SearchSelect, ToggleGroup } from '../components/base';
import type { FormFields } from '../components/data';
import { FilterGroup } from '../components/data';
import { formatDate, formatRate } from '../format/formatters';
import { currencyChoices } from './shared/currency-choices';
import { numberInput } from './shared/operations';
import { SyncRatesButton } from './shared/SyncButtons';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, DataScope } from './data/useDataPage';

type RateListPage = Awaited<ReturnType<Api['rates']['list']>>;
type RateRow = RateListPage['items'][number];

const sourceNames: Record<RateRow['origin'], string> = {
  manual: 'Entered',
  fetched: 'Fetched',
  imported: 'Imported',
  preloaded: 'Preloaded',
};

type RateQuery = Omit<NonNullable<Parameters<Api['rates']['list']>[0]>, 'page' | 'size' | 'sortBy' | 'sortOrder'>;

type RateFilter = { from_currency: string[]; to_currency: string[]; origin: RateRow['origin'][] };

const defaultFilters: RateFilter = { from_currency: [], to_currency: [], origin: [] };

const sourceOptions = Object.entries(sourceNames).map(([value, label]) => ({
  value: value as RateRow['origin'],
  label,
}));

const query = (filters: RateFilter, scope: Omit<DataScope, 'converted'> | undefined): RateQuery => ({
  ...(scope && scope.year !== 'all' && { date_from: `${scope.year}-01-01`, date_to: `${scope.year}-12-31` }),
  ...filters,
});

type RateValues = {
  date: string;
  from_currency: string;
  to_currency: string;
  rate: string;
};

type RateChoices = {
  rateCurrencies: string[];
  currencies: { code: string; name: string }[];
};

type RateConfig = DataPageConfig<RateRow, RateFilter, RateValues, RateListPage, RateQuery, RateChoices>;

function toInput(values: RateValues): Record<string, unknown> {
  return { ...values, rate: numberInput(values.rate) };
}

const pad = (n: number) => String(n).padStart(2, '0');

function latestPublishedRateDate(): string {
  const day = new Date();
  day.setDate(day.getDate() - 1);
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

function currencyField(id: 'from_currency' | 'to_currency', label: string, defaultValue: string) {
  return {
    id,
    row: 'pair',
    label,
    defaultValue,
    render: ({ value, onChange, error, disabled }, { choices }) => (
      <SearchSelect
        label={label}
        required
        value={value}
        onChange={onChange}
        error={error}
        disabled={disabled}
        options={(choices.currencies ?? []).map(({ code, name }) => ({ value: code, label: code, description: name }))}
        searchPlaceholder="Search currency..."
      />
    ),
  } satisfies FormFields<RateValues, RateChoices>[number];
}

function ratesConfig(defaultCodes: string[]): RateConfig {
  return {
    title: 'Rates',
    list: (request) => window.api.rates.list(request),
    query,
    reloadOn: (reload) => window.api.onDataChanged(reload),
    columns: [
      { id: 'date', header: 'Date', kind: 'date', sortable: true },
      { id: 'from_currency', header: 'From', kind: 'text', sortable: true },
      { id: 'to_currency', header: 'To', kind: 'text', sortable: true },
      { id: 'rate', header: 'Rate', kind: 'rate', sortable: true },
      { id: 'origin', header: 'Source', kind: 'text', sortable: true, value: (row) => sourceNames[row.origin] },
    ],
    defaultSort: { column: 'date', order: 'desc' },
    choices: { rateCurrencies: () => window.api.rates.currencies(), currencies: currencyChoices },
    filters: {
      defaults: defaultFilters,
      render: (value, onChange, { choices }) => {
        const codes = choices.rateCurrencies ?? [];
        const names = new Map((choices.currencies ?? []).map((c) => [c.code, c.name]));
        const options = codes.map((code) => ({ value: code, label: code, description: names.get(code) }));
        const currencyFilter = (key: 'from_currency' | 'to_currency', title: string) => (
          <FilterGroup title={title} changed={value[key].length > 0}>
            <SearchMultiSelect
              aria-label={title}
              value={value[key]}
              onChange={(codes) => onChange({ ...value, [key]: codes })}
              options={options}
              placeholder="All currencies"
              allLabel="All currencies"
              searchPlaceholder="Search currency..."
            />
          </FilterGroup>
        );
        return (
          <>
            {codes.length > 0 && currencyFilter('from_currency', 'From')}
            {codes.length > 0 && currencyFilter('to_currency', 'To')}
            <FilterGroup title="Source" changed={value.origin.length > 0}>
              <ToggleGroup
                type="multiple"
                value={value.origin}
                onChange={(origin) => onChange({ ...value, origin })}
                options={sourceOptions}
              />
            </FilterGroup>
          </>
        );
      },
    },
    recordName: 'rate',
    rowName: (row) => `${formatDate(row.date)} ${row.from_currency} → ${row.to_currency} ${formatRate(row.rate)}`,
    fields: [
      {
        id: 'date',
        label: 'Date',
        defaultValue: latestPublishedRateDate(),
        render: (control) => <DateField label="Date" required {...control} />,
      },
      currencyField('from_currency', 'From', defaultCodes[0] ?? ''),
      currencyField('to_currency', 'To', defaultCodes[1] ?? ''),
      {
        id: 'rate',
        label: 'Rate',
        defaultValue: '',
        render: (control) => <AmountInput label="Rate" required placeholder="0.00" {...control} />,
      },
    ],
    create: (values) => window.api.rates.create(toInput(values)),
    update: (id, values) => window.api.rates.update(id, toInput(values)),
    batchUpdate: (selection, patch) => window.api.rates.batchUpdate(selection, patch),
    batchDelete: (selection) => window.api.rates.batchDelete(selection),
    fileName: 'rates',
    export: (selection, columns) => window.api.rates.export(selection, columns as never),
  };
}

export type RatesPageProps = {
  scope: DataScope;
  defaultCodes: string[];
  onWrite: () => void;
  syncing: boolean;
};

export function RatesPage({ scope, defaultCodes, onWrite, syncing }: RatesPageProps) {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- built once as the page opened: a new default currency or a new day does not change a dialog being filled in
  const configAsPageOpened = useMemo(() => ratesConfig(defaultCodes), []);
  return (
    <DataPage
      config={configAsPageOpened}
      scope={scope}
      onWrite={onWrite}
      actions={<SyncRatesButton running={syncing} />}
    />
  );
}
