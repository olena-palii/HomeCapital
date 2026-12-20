import { useMemo } from 'react';
import type { InstitutionDto } from '@services';
import { ComboInput, MultiSelect, SearchMultiSelect, SearchSelect } from '../components/base';
import type { SearchOption } from '../components/base';
import { FilterGroup } from '../components/data';
import type { Sort } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { recordPage } from './data/records';
import { RecordTransaction } from './transactions/RecordTransaction';
import type { CommonFilter } from './data/records';
import type { PageBack } from './shared/PageTitle';
import { recordFees } from './fees/fees';
import {
  accountChoices,
  accountColumn,
  accountField,
  accountInput,
  accountQuery,
  accountRequired,
  accountValuesOf,
  unknownAccountOption,
} from './accounts/recordAccount';
import type { RecordAccountChoices, RecordAccountFilter, RecordAccountValues } from './accounts/recordAccount';
import { AccountFilterGroups } from './accounts/accountFilters';
import { keptAccounts } from './accounts/offeredAccounts';

type DividendFilter = Omit<RecordAccountFilter, 'institution_id'> & { broker_id: string[]; stock: string[] };

export type DividendInitialFilter = Partial<CommonFilter & DividendFilter> & {
  sort?: Sort;
};

type DividendValues = RecordAccountValues & { broker_id: string; stock: string };

type DividendChoices = RecordAccountChoices & {
  brokers: InstitutionDto[];
  usedBrokers: string[];
  stocks: string[];
  allStocks: string[];
};

function brokerOptions(brokers: InstitutionDto[], used: string[]): SearchOption[] {
  const inUse = new Set(used);
  const option = (b: InstitutionDto): SearchOption => ({
    value: String(b.id),
    label: b.code ?? b.name,
    description: b.code ? b.name : undefined,
  });
  return [...brokers.filter((b) => inUse.has(String(b.id))), ...brokers.filter((b) => !inUse.has(String(b.id)))].map(
    option,
  );
}

const BROKER_EXPORTED_IN_ITS_OWN_COLUMN = true;

const DEFAULT_BROKER_CODE = 'IBKR';

const defaultBrokerId = (choices: Partial<DividendChoices>) =>
  String(choices.brokers?.find((b) => b.code === DEFAULT_BROKER_CODE)?.id ?? '');

// eslint-disable-next-line react-refresh/only-export-components -- Reconciliation opens the dialogs of the page from its config.
export const dividendsConfig = (api: () => typeof window.api.dividends = () => window.api.dividends) =>
  recordPage<typeof window.api.dividends, DividendFilter, DividendValues, DividendChoices>({
    api,
    title: 'Dividends',
    total: { label: 'Total Dividends' },
    refund: {
      name: 'Reversal',
      plural: 'Reversals',
      past: 'Reversed',
      table: 'dividends',
      mirrored: ['broker_id', 'stock'],
    },
    detailsTransaction: (row, page) =>
      row.transaction_id != null && <RecordTransaction table="dividends" id={row.id} version={page.answer} />,
    recordName: 'dividend',
    validate: accountRequired,
    fileName: 'dividends',
    ...recordFees('dividends', 'dividend'),
    columns: ({ date, amount, currency, description }) => [
      date,
      accountColumn(!BROKER_EXPORTED_IN_ITS_OWN_COLUMN),
      { id: 'broker', header: 'Broker', kind: 'text', sortable: true, sortBy: 'broker_id', hidden: true },
      { id: 'stock', header: 'Stock', kind: 'text', sortable: true },
      amount,
      currency,
      description,
    ],
    choices: {
      brokers: () => window.api.institutions.choices(['broker']),
      usedBrokers: () => window.api.dividends.options('broker_id'),
      stocks: () => window.api.dividends.options('stock'),
      allStocks: async () => (await window.api.stocks.choices()).map((stock) => stock.ticker),
      ...accountChoices((column) => window.api.dividends.options(column)),
    },
    filters: {
      defaults: { broker_id: [], account_id: [], stock: [] },
      query: ({ broker_id, account_id, stock }) => ({
        broker_id: broker_id.map(Number),
        ...accountQuery({ institution_id: broker_id, account_id }, false),
        stock,
      }),
      render: (value, onChange, { choices }) => {
        const used = new Set(choices.usedBrokers ?? []);
        return (
          <>
            <FilterGroup title="Brokers" changed={value.broker_id.length > 0}>
              <SearchMultiSelect
                aria-label="Brokers"
                value={value.broker_id}
                onChange={(broker_id) =>
                  onChange({
                    ...value,
                    broker_id,
                    account_id: keptAccounts(
                      choices,
                      { institution_id: broker_id },
                      value.account_id,
                      unknownAccountOption,
                    ),
                  })
                }
                options={(choices.brokers ?? [])
                  .filter((b) => used.has(String(b.id)))
                  .map((b) => ({
                    value: String(b.id),
                    label: b.code ?? b.name,
                    description: b.code ? b.name : undefined,
                  }))}
                placeholder="All brokers"
                allLabel="All brokers"
                searchPlaceholder="Search broker..."
              />
            </FilterGroup>
            <AccountFilterGroups
              value={{
                institution_id: value.broker_id,
                account_id: value.account_id,
              }}
              onChange={({ account_id }) => onChange({ ...value, account_id })}
              choices={choices}
              institutions={false}
              unknown={unknownAccountOption}
            />
            <FilterGroup title="Stocks" changed={value.stock.length > 0}>
              <MultiSelect
                value={value.stock}
                onChange={(stock) => onChange({ ...value, stock })}
                options={(choices.stocks ?? []).map((stock) => ({ value: stock, label: stock }))}
                placeholder="All stocks"
                allLabel="All stocks"
              />
            </FilterGroup>
          </>
        );
      },
    },
    own: {
      valuesOf: (row) => ({
        broker_id: String(row.broker_id),
        stock: row.stock ?? '',
        ...accountValuesOf(row),
      }),
      toInput: (values) => ({
        ...('broker_id' in values && { broker_id: values.broker_id ? Number(values.broker_id) : null }),
        ...accountInput(values),
      }),
    },
    fields: ({ date, amount, description }) => [
      {
        id: 'broker_id',
        label: 'Broker',
        defaultValue: '',
        initialValue: defaultBrokerId,
        render: ({ value, setValues, error, disabled }, { choices }) => (
          <SearchSelect
            label="Broker"
            required
            value={value || undefined}
            onChange={(broker_id) =>
              setValues({
                broker_id,
                ...(broker_id !== value && { account_id: '' }),
              })
            }
            error={error}
            disabled={disabled}
            options={brokerOptions(choices.brokers ?? [], choices.usedBrokers ?? [])}
            placeholder="Select broker..."
            searchPlaceholder="Search broker..."
          />
        ),
      },
      accountField({
        accounts: (choices, values) =>
          (choices.accounts ?? []).filter((account) => String(account.institution_id) === values.broker_id),
      }),
      date,
      {
        id: 'stock',
        label: 'Stock Ticker Symbol',
        defaultValue: '',
        render: ({ value, onChange, error, disabled }, { choices }) => (
          <ComboInput
            label="Stock Ticker Symbol"
            required
            placeholder="AAPL"
            value={value}
            onChange={onChange}
            error={error}
            disabled={disabled}
            suggestions={choices.allStocks ?? []}
          />
        ),
      },
      ...amount,
      description,
    ],
    bulk: [
      { field: 'date', value: '' },
      { field: 'broker_id', value: '' },
      { field: 'account_id' },
      { field: 'stock', value: '' },
      { field: 'original_currency', value: '' },
      { field: 'description' },
    ],
  });

export type DividendsPageProps = {
  scope: DataScope;
  onWrite: () => void;
  initialFilters?: DividendInitialFilter;
  back?: PageBack;
};

export function DividendsPage({ scope, onWrite, initialFilters, back }: DividendsPageProps) {
  const { sort, ...filters } = initialFilters ?? {};
  const config = useMemo(() => dividendsConfig(), []);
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
