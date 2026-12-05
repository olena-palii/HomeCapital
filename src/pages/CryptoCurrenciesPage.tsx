import type { BatchDeleteResult, CryptoCurrencyListRow, Result } from '@services';
import { TextInput } from '../components/base';
import { formatQuantity } from '../format/formatters';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, DataScope, ListPage } from './data/useDataPage';

/** The values of the Add / Edit form; `locked` says the code cannot change, and is not sent. */
type CryptoCurrencyValues = { code: string; name: string; locked: boolean };

/** The page has no filters. */
type NoFilter = Record<string, never>;

/** What the list is asked for besides the sort and the page: the year whose end the quantities are of. */
type YearQuery = { year?: number };

/** What `create` and `update` take: the code and the name, none when left empty. */
const sent = ({ code, name }: CryptoCurrencyValues) => ({ code, name: name.trim() ? name : null });

const config: DataPageConfig<
  CryptoCurrencyListRow,
  NoFilter,
  CryptoCurrencyValues,
  ListPage<CryptoCurrencyListRow>,
  YearQuery
> = {
  title: 'Crypto Currencies',
  // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
  list: (request) => window.api.cryptoCurrencies.list(request as never),
  // The quantities are of the end of the year of the header; All counts every year.
  query: (_, scope) => (scope === undefined || scope.year === 'all' ? {} : { year: scope.year }),
  columns: [
    { id: 'code', header: 'Code', kind: 'text', sortable: true },
    { id: 'name', header: 'Name', kind: 'longText', sortable: true },
    // What was bought less what was sold up to the end of the year: two to eight decimals, as much as it has.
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
    // The crypto investments of a crypto currency are those of its code.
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
      // A crypto currency that crypto investments have keeps its code.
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
  create: (values) => window.api.cryptoCurrencies.create(sent(values)) as Promise<Result<CryptoCurrencyListRow>>,
  update: (id, values) =>
    window.api.cryptoCurrencies.update(id, sent(values)) as Promise<Result<CryptoCurrencyListRow>>,
  // No bulk update: the Update button is not shown.
  batchDelete: (selection) =>
    window.api.cryptoCurrencies.batchDelete(selection as never) as Promise<
      Result<BatchDeleteResult<CryptoCurrencyListRow>>
    >,
  fileName: 'crypto-currencies',
  export: (selection, columns) => window.api.cryptoCurrencies.export(selection as never, columns as never),
  import: {
    required: ['code'],
    optional: ['name'],
    run: (rows, columns) => window.api.cryptoCurrencies.import(rows, { columns: columns }),
  },
};

export type CryptoCurrenciesPageProps = {
  /** The header's year: the quantities are of its end. Without it they are of every year. */
  scope?: DataScope;
};

/** Crypto → Crypto Currencies (user-interface.md 5.17). */
export function CryptoCurrenciesPage({ scope }: CryptoCurrenciesPageProps) {
  return <DataPage config={config} scope={scope} />;
}
