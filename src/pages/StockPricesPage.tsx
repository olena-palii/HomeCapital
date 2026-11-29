import type { Api } from '@ipc/contract';
import { AmountInput, ComboInput, DateField, MultiSelect, ToggleGroup } from '../components/base';
import { FilterGroup } from '../components/data';
import { formatDate, formatRate } from '../format/formatters';
import { SyncPricesButton } from './shared/SyncButtons';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, DataScope } from './data/useDataPage';

/** An answer of `stockPrices.list`. */
type PriceListPage = Awaited<ReturnType<Api['stockPrices']['list']>>;
/** A row of the Stock Prices table: a stored close with the ticker and the trading currency of its stock. */
type PriceRow = PriceListPage['items'][number];

/** The sources a price has; a price is never preloaded. */
type Source = Exclude<PriceRow['origin'], 'preloaded'>;

/** How the source of a price is shown: `manual` is a price the user entered. */
const sourceNames: Record<PriceRow['origin'], string> = {
  manual: 'Entered',
  fetched: 'Fetched',
  imported: 'Imported',
  preloaded: 'Preloaded',
};

/** Choices of the Source filter. */
const sourceOptions: { value: Source; label: string }[] = [
  { value: 'manual', label: sourceNames.manual },
  { value: 'fetched', label: sourceNames.fetched },
  { value: 'imported', label: sourceNames.imported },
];

/** What `stockPrices.list` takes: the backend's filter of the page, with the date range of the year. */
type PriceQuery = Omit<
  NonNullable<Parameters<Api['stockPrices']['list']>[0]>,
  'page' | 'size' | 'sortBy' | 'sortOrder'
>;

/** The panel's filters: the tickers of the stocks, and the sources. */
type PriceFilter = { stock: string[]; origin: Source[] };

/** The Add / Edit values: the ticker and the close as typed. */
type PriceValues = { date: string; stock: string; close: string };

/** The lists the filters and fields choose from. */
type PriceChoices = {
  /** The tickers of the stocks of the stored prices, A→Z. */
  stocks: string[];
  /** The ticker of every stock of Stocks, A→Z. */
  allStocks: string[];
};

/** The prices of the panel's filters in the header's year; All has no date range. */
const query = (filters: PriceFilter, scope: Omit<DataScope, 'converted'> | undefined): PriceQuery => ({
  ...(scope && scope.year !== 'all' && { date_from: `${scope.year}-01-01`, date_to: `${scope.year}-12-31` }),
  ...filters,
});

/**
 * The values as the backend takes them: the close as a number. An empty close is `null`, so the backend answers that
 * it is required; text that is not a number goes as typed, so the backend names it and not NaN.
 */
function toInput(values: PriceValues): Record<string, unknown> {
  const close = Number(values.close);
  return { ...values, close: !values.close ? null : Number.isNaN(close) ? values.close : close };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Yesterday's local date as `YYYY-MM-DD`: the latest close the online source has. */
function yesterdayDate(): string {
  const day = new Date();
  day.setDate(day.getDate() - 1);
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

const config: DataPageConfig<PriceRow, PriceFilter, PriceValues, PriceListPage, PriceQuery, PriceChoices> = {
  title: 'Stock Prices',
  // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
  // The page sorts only by the columns the backend sorts by: Trading Currency is not sortable.
  list: (request) => window.api.stockPrices.list(request as Parameters<Api['stockPrices']['list']>[0]),
  query,
  // Prices a sync stored in the background show at once: the page shows no amounts a notice would protect.
  reloadOn: (reload) => window.api.onPricesChanged(reload),
  columns: [
    { id: 'date', header: 'Date', kind: 'date', sortable: true },
    { id: 'stock', header: 'Stock', kind: 'text', sortable: true },
    // Up to 6 decimals without trailing zeros, like a rate.
    { id: 'close', header: 'Close', kind: 'rate', sortable: true },
    // The currency the exchange quotes the stock in; set on Stocks. The table writes it as Ccy, as the other tables do.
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
        {/* Nothing to choose before the first price. */}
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
      // Read when the dialog opens its first time: the day before the page was loaded.
      defaultValue: yesterdayDate(),
      render: (control) => <DateField label="Date" required {...control} />,
    },
    {
      id: 'stock',
      // The table, its filter, and Columns call it Stock; a dialog and the import wizard have room for the full name.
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
  // A write answers with the stored price; the page reads only whether it worked.
  create: (values) => window.api.stockPrices.create(toInput(values)) as Promise<never>,
  update: (id, values) => window.api.stockPrices.update(id, toInput(values)) as Promise<never>,
  batchDelete: (selection) => window.api.stockPrices.batchDelete(selection as never) as Promise<never>,
  fileName: 'stock-prices',
  export: (selection, columns) => window.api.stockPrices.export(selection as never, columns as never),
  import: {
    required: ['date', 'stock', 'close'],
    optional: [],
    // A file of a broker or of a price source names the stock Symbol or Ticker, and the close Price.
    aliases: { stock: ['Stock', 'Symbol', 'Ticker', 'Ticker Symbol'], close: ['Close', 'Price', 'Closing Price'] },
    run: (rows, columns) => window.api.stockPrices.import(rows, { columns: columns }),
  },
};

export type StockPricesPageProps = {
  /** The header's year and currency; only the year is read. */
  scope: DataScope;
};

/** Investments → Stock Prices (user-interface.md 5.15). */
export function StockPricesPage({ scope }: StockPricesPageProps) {
  return <DataPage config={config} scope={scope} actions={<SyncPricesButton />} />;
}
