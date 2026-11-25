import { Building, ChartPie, Gem, ScrollText } from 'lucide-react';
import type { StockDto } from '@services';
import { SearchSelect, Select, TextArea, TextInput, ToggleGroup } from '../components/base';
import type { SelectOption } from '../components/base';
import { FilterGroup } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, ListPage } from './data/useDataPage';
import { labelCell } from './data/options';
import { currencyChoices } from './currency-choices';

type AssetClass = NonNullable<StockDto['asset_class']>;

/** The filters of the page, as the backend's `list` takes them. */
type StockFilter = { asset_class: AssetClass[] };

/** The values of the Add / Edit form, as the form holds them: no asset class and no currency are `NONE`. */
type StockValues = {
  ticker: string;
  asset_class: AssetClass | typeof NONE;
  currency: string;
  description: string;
};

/** The lists of the page. */
type StockChoices = { currencies: Awaited<ReturnType<typeof currencyChoices>> };

/** The value of a dropdown that has nothing chosen. */
const NONE = 'none';

/**
 * The asset classes, in the order the filter and the dropdown list them, each with its icon; the dropdown also says
 * what each holds.
 */
const assetClassOptions: SelectOption<AssetClass>[] = [
  { value: 'bonds', label: 'Bonds', description: 'Fixed income', icon: ScrollText },
  { value: 'reit', label: 'REIT', description: 'Real estate', icon: Building },
  { value: 'commodities', label: 'Commodities', description: 'Gold, oil, metals', icon: Gem },
  { value: 'equities', label: 'Equities', description: 'Shares of companies', icon: ChartPie },
];

const noneOption = { value: NONE, label: 'None' } as const;

/** The name of an asset class, as the table shows it. */
const assetClassName = (assetClass: AssetClass | null) =>
  assetClassOptions.find((option) => option.value === assetClass)?.label ?? null;

/** Form values as the backend takes them: nothing chosen as none. */
function toInput(values: Partial<StockValues>): Record<string, unknown> {
  return {
    ...values,
    ...('asset_class' in values && { asset_class: values.asset_class === NONE ? null : values.asset_class }),
    ...('currency' in values && { currency: values.currency === NONE ? null : values.currency }),
    ...('description' in values && { description: values.description || null }),
  };
}

const config: DataPageConfig<StockDto, StockFilter, StockValues, ListPage<StockDto>, StockFilter, StockChoices> = {
  title: 'Stocks',
  // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
  list: (request) => window.api.stocks.list(request),
  columns: [
    { id: 'ticker', header: 'Ticker', kind: 'text', sortable: true },
    // A grey badge with the icon of the class; a stock without an asset class has an empty cell.
    {
      id: 'asset_class',
      header: 'Asset Class',
      kind: 'badge',
      sortable: true,
      value: (row) => assetClassName(row.asset_class),
      icon: (row) => assetClassOptions.find((option) => option.value === row.asset_class)?.icon,
    },
    // The currency the exchange quotes the stock in. The table writes it as Ccy, as the other tables do.
    { id: 'currency', header: 'Trading Currency', shortHeader: 'Ccy', kind: 'text', sortable: true },
    { id: 'description', header: 'Description', kind: 'longText', sortable: true },
  ],
  defaultSort: { column: 'ticker', order: 'asc' },
  choices: { currencies: currencyChoices },
  filters: {
    defaults: { asset_class: [] },
    render: (value, onChange) => (
      <FilterGroup title="Asset Class" changed={value.asset_class.length > 0}>
        <ToggleGroup
          type="multiple"
          value={value.asset_class}
          onChange={(asset_class) => onChange({ ...value, asset_class })}
          options={assetClassOptions}
        />
      </FilterGroup>
    ),
  },
  details: {
    relations: (id) => window.api.stocks.relations(id),
    // Dividends are filtered by the ticker of their stock.
    relationFilters: { dividends: (_, row) => ({ stock: [row.ticker] }) },
  },
  recordName: 'stock',
  rowName: (row) => row.ticker,
  fields: [
    {
      id: 'ticker',
      label: 'Ticker',
      defaultValue: '',
      render: (control) => <TextInput label="Ticker" required placeholder="AAPL" {...control} />,
    },
    {
      id: 'asset_class',
      label: 'Asset Class',
      defaultValue: NONE,
      render: ({ value, onChange, error, disabled }) => (
        <Select
          label="Asset Class"
          options={[noneOption, ...assetClassOptions]}
          value={value}
          onChange={onChange}
          error={error}
          disabled={disabled}
        />
      ),
    },
    {
      id: 'currency',
      label: 'Trading Currency',
      defaultValue: NONE,
      // None first, then every currency, searched by its code or name.
      render: ({ value, onChange, error, disabled }, { choices }) => (
        <SearchSelect
          label="Trading Currency"
          value={value}
          onChange={onChange}
          error={error}
          disabled={disabled}
          options={[
            noneOption,
            ...(choices.currencies ?? []).map(({ code, name }) => ({ value: code, label: code, description: name })),
          ]}
          searchPlaceholder="Search currency..."
        />
      ),
    },
    {
      id: 'description',
      label: 'Description',
      defaultValue: '',
      render: (control) => <TextArea label="Description" placeholder="Enter description..." {...control} />,
    },
  ],
  valuesOf: (row) => ({
    ticker: row.ticker,
    asset_class: row.asset_class ?? NONE,
    currency: row.currency ?? NONE,
    description: row.description ?? '',
  }),
  create: (values) => window.api.stocks.create(toInput(values)),
  update: (id, values) => window.api.stocks.update(id, toInput(values)),
  bulk: [{ field: 'asset_class' }],
  batchUpdate: (selection, patch) => window.api.stocks.batchUpdate(selection, toInput(patch)),
  batchValues: (selection) => window.api.stocks.batchValues(selection),
  batchDelete: (selection) => window.api.stocks.batchDelete(selection),
  fileName: 'stocks',
  export: (selection, columns) => window.api.stocks.export(selection, columns as (keyof StockDto)[]),
  import: {
    required: ['ticker'],
    optional: ['asset_class', 'currency', 'description'],
    // A file of a broker names the ticker Symbol, and the currency by any of its names.
    aliases: {
      ticker: ['Symbol', 'Ticker Symbol', 'Stock'],
      currency: ['Currency', 'Ccy', 'Quote Currency', 'Listing Currency', 'Price Currency', 'Currency of Quotation'],
    },
    // A value set by hand shows as the dropdown names it; nothing chosen is an empty cell.
    cells: {
      asset_class: (value: string) => (value === NONE ? '' : labelCell(assetClassOptions)(value as AssetClass)),
      currency: (value: string) => (value === NONE ? '' : value),
    },
    run: (rows, columns) => window.api.stocks.import(rows, { columns: columns as never }),
  },
};

/** Investments → Stocks (user-interface.md 5.13). */
export function StocksPage() {
  return <DataPage config={config} />;
}
