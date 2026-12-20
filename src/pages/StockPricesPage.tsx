import type { Api } from '@ipc/contract';
import { AmountInput, ComboInput, DateField, MultiSelect, ToggleGroup } from '../components/base';
import { FilterGroup } from '../components/data';
import { formatDate, formatRate } from '../format/formatters';
import { numberInput } from './shared/operations';
import { SyncPricesButton } from './shared/SyncButtons';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, DataScope } from './data/useDataPage';

type PriceListPage = Awaited<ReturnType<Api['stockPrices']['list']>>;
type PriceRow = PriceListPage['items'][number];

type Source = Exclude<PriceRow['origin'], 'preloaded'>;

const sourceNames: Record<PriceRow['origin'], string> = {
  manual: 'Entered',
  fetched: 'Fetched',
  imported: 'Imported',
  preloaded: 'Preloaded',
};

const sourceOptions: { value: Source; label: string }[] = [
  { value: 'manual', label: sourceNames.manual },
  { value: 'fetched', label: sourceNames.fetched },
  { value: 'imported', label: sourceNames.imported },
];

type PriceQuery = Omit<
  NonNullable<Parameters<Api['stockPrices']['list']>[0]>,
  'page' | 'size' | 'sortBy' | 'sortOrder'
>;

type PriceFilter = { stock: string[]; origin: Source[] };

type PriceValues = { date: string; stock: string; close: string };

type PriceChoices = {
  stocks: string[];
  allStocks: string[];
};

const query = (filters: PriceFilter, scope: Omit<DataScope, 'converted'> | undefined): PriceQuery => ({
  ...(scope && scope.year !== 'all' && { date_from: `${scope.year}-01-01`, date_to: `${scope.year}-12-31` }),
  ...filters,
});

function toInput(values: PriceValues): Record<string, unknown> {
  return { ...values, close: numberInput(values.close) };
}

const pad = (n: number) => String(n).padStart(2, '0');

function latestPublishedCloseDate(): string {
  const day = new Date();
  day.setDate(day.getDate() - 1);
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

const config: DataPageConfig<PriceRow, PriceFilter, PriceValues, PriceListPage, PriceQuery, PriceChoices> = {
  title: 'Stock Prices',
  list: (request) => window.api.stockPrices.list(request as Parameters<Api['stockPrices']['list']>[0]),
  query,
  reloadOn: (reload) => window.api.onPricesChanged(reload),
  columns: [
    { id: 'date', header: 'Date', kind: 'date', sortable: true },
    { id: 'stock', header: 'Stock', kind: 'text', sortable: true },
    { id: 'close', header: 'Close', kind: 'rate', sortable: true },
    { id: 'currency', header: 'Trading Currency', shortHeader: 'Ccy', kind: 'text' },
    { id: 'origin', header: 'Source', kind: 'text', sortable: true, value: (row) => sourceNames[row.origin] },
  ],
  defaultSort: { column: 'date', order: 'desc' },
  choices: {
    stocks: () => window.api.stockPrices.options('stock'),
    allStocks: async () => (await window.api.stocks.choices()).map((stock) => stock.ticker),
  },
  filters: {
    defaults: { stock: [], origin: [] },
    render: (value, onChange, { choices }) => (
      <>
        {(choices.stocks ?? []).length > 0 && (
          <FilterGroup title="Stocks" changed={value.stock.length > 0}>
            <MultiSelect
              value={value.stock}
              onChange={(stock) => onChange({ ...value, stock })}
              options={(choices.stocks ?? []).map((stock) => ({ value: stock, label: stock }))}
              placeholder="All stocks"
              allLabel="All stocks"
            />
          </FilterGroup>
        )}
        <FilterGroup title="Source" changed={value.origin.length > 0}>
          <ToggleGroup
            type="multiple"
            value={value.origin}
            onChange={(origin) => onChange({ ...value, origin })}
            options={sourceOptions}
          />
        </FilterGroup>
      </>
    ),
  },
  recordName: 'stock price',
  rowName: (row) => `${formatDate(row.date)} ${row.stock ?? ''} ${formatRate(row.close)}`,
  fields: [
    {
      id: 'date',
      label: 'Date',
      defaultValue: '',
      initialValue: () => latestPublishedCloseDate(),
      render: (control) => <DateField label="Date" required {...control} />,
    },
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
    {
      id: 'close',
      label: 'Close',
      defaultValue: '',
      render: (control) => <AmountInput label="Close" required placeholder="0.00" {...control} />,
    },
  ],
  valuesOf: (row) => ({ date: row.date, stock: row.stock ?? '', close: String(row.close) }),
  create: (values) => window.api.stockPrices.create(toInput(values)) as Promise<never>,
  update: (id, values) => window.api.stockPrices.update(id, toInput(values)) as Promise<never>,
  batchDelete: (selection) => window.api.stockPrices.batchDelete(selection as never) as Promise<never>,
  fileName: 'stock-prices',
  export: (selection, columns) => window.api.stockPrices.export(selection as never, columns as never),
};

export type StockPricesPageProps = {
  scope: DataScope;
};

export function StockPricesPage({ scope }: StockPricesPageProps) {
  return <DataPage config={config} scope={scope} actions={<SyncPricesButton />} />;
}
