import type { BatchDeleteResult, CryptoCurrencyListRow, Result } from '@services';
import { TextInput } from '../components/base';
import { formatQuantity } from '../format/formatters';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, DataScope, ListPage } from './data/useDataPage';

type CryptoCurrencyValues = { code: string; name: string; locked: boolean };

type NoFilter = Record<string, never>;

type YearQuery = { year?: number };

const toInput = ({ code, name }: CryptoCurrencyValues) => ({ code, name: name.trim() ? name : null });

const config: DataPageConfig<
  CryptoCurrencyListRow,
  NoFilter,
  CryptoCurrencyValues,
  ListPage<CryptoCurrencyListRow>,
  YearQuery
> = {
  title: 'Crypto Currencies',
  list: (request) => window.api.cryptoCurrencies.list(request as never),
  query: (_, scope) => (scope === undefined || scope.year === 'all' ? {} : { year: scope.year }),
  columns: [
    { id: 'code', header: 'Code', kind: 'text', sortable: true },
    { id: 'name', header: 'Name', kind: 'longText', sortable: true },
    {
      id: 'quantity',
      header: 'Quantity',
      kind: 'amount',
      sortable: true,
      render: (row) => formatQuantity(row.quantity),
      detail: (row) => formatQuantity(row.quantity),
    },
  ],
  defaultSort: { column: 'code', order: 'asc' },
  details: {
    relations: (id) => window.api.cryptoCurrencies.relations(id),
    relationFilters: { crypto_investments: (_, row) => ({ asset: [row.code] }) },
    order: ['code', 'name', 'quantity'],
  },
  recordName: 'crypto currency',
  rowName: (row) => row.code,
  fields: [
    {
      id: 'code',
      label: 'Code',
      defaultValue: '',
      render: ({ values, disabled, ...control }) => (
        <TextInput label="Code" required placeholder="USDT" {...control} disabled={disabled || values.locked} />
      ),
    },
    {
      id: 'name',
      label: 'Name',
      defaultValue: '',
      render: (control) => <TextInput label="Name" placeholder="Tether" {...control} />,
    },
  ],
  valuesOf: (row) => ({ code: row.code, name: row.name ?? '', locked: row.crypto_investments > 0 }),
  create: (values) => window.api.cryptoCurrencies.create(toInput(values)) as Promise<Result<CryptoCurrencyListRow>>,
  update: (id, values) =>
    window.api.cryptoCurrencies.update(id, toInput(values)) as Promise<Result<CryptoCurrencyListRow>>,
  batchDelete: (selection) =>
    window.api.cryptoCurrencies.batchDelete(selection as never) as Promise<
      Result<BatchDeleteResult<CryptoCurrencyListRow>>
    >,
  fileName: 'crypto-currencies',
  export: (selection, columns) => window.api.cryptoCurrencies.export(selection as never, columns as never),
};

export type CryptoCurrenciesPageProps = {
  scope?: DataScope;
};

export function CryptoCurrenciesPage({ scope }: CryptoCurrenciesPageProps) {
  return <DataPage config={config} scope={scope} />;
}
