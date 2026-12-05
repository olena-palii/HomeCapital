import { RefreshCw } from 'lucide-react';
import type { StockDto, StockPriceStatus } from '@services';
import {
  SearchSelect,
  Select,
  SyncBadge,
  TextArea,
  TextInput,
  ToggleGroup,
  useLoadingIndicator,
} from '../components/base';
import { FilterGroup, ResyncDialog } from '../components/data';
import { SyncPricesButton } from './shared/SyncButtons';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, ListPage } from './data/useDataPage';
import { labelCell } from './shared/options';
import { currencyChoices } from './shared/currency-choices';
import { assetClassOption, assetClassOptions } from './stocks';
import type { AssetClass } from './stocks';

/** A row of the table: a stock with the sync state of its prices. */
type StockRow = StockDto & {
  /** None for a stock without investments: it needs no prices. */
  price_status: StockPriceStatus | null;
  /** True while prices of the stock are being downloaded. */
  price_syncing: boolean;
};

/** The tooltip of each status (user-interface.md 5.13, Price Status of a Stock). */
const statusLines: Record<StockPriceStatus, string[]> = {
  synced: ['All prices are up to date.'],
  outdated: ['Some prices are not up to date.'],
  missing: ['No prices, or none for the first investments.', 'Sync, set the sync symbol, or add prices by hand.'],
  unverified: [
    'Yahoo Finance does not know this ticker.',
    'Set the sync symbol, change the ticker, or add prices by hand.',
  ],
};

/** The tooltip while prices of the stock are being downloaded. */
const syncingLine = 'Syncing stock prices...';

/** The sync status of the prices of one stock in its row; its own component, so each row has its own least turning time. */
function PriceStatus({ status, syncing }: { status: StockPriceStatus; syncing: boolean }) {
  // Turns at least 400 ms, so a short sync is still seen (user-interface.md 2, Loading indicator).
  const turning = useLoadingIndicator(syncing, { showAfter: 0 });
  return (
    <SyncBadge state={status} syncing={turning} variant="dot" tooltip={turning ? [syncingLine] : statusLines[status]} />
  );
}

/** The status badge of a row of the table; nothing for a stock without investments. */
function priceStatus(row: StockDto) {
  // `listStocks` gives every row the sync state of its prices.
  const { price_status: status, price_syncing: syncing } = row as StockRow;
  return status && <PriceStatus status={status} syncing={syncing} />;
}

/** The stocks of a request, each with the sync state of its prices. */
async function listStocks(request: Parameters<typeof window.api.stocks.list>[0]): Promise<ListPage<StockRow>> {
  const [page, sync] = await Promise.all([window.api.stocks.list(request), window.api.stockPrices.syncStatus()]);
  const states = new Map(sync.stocks.map((stock) => [stock.id, stock]));
  return {
    ...page,
    items: page.items.map((row) => ({
      ...row,
      price_status: states.get(row.id)?.status ?? null,
      price_syncing: states.get(row.id)?.syncing ?? false,
    })),
  };
}

/** Resync Prices of user-interface.md 5.13: the confirmation of deleting the prices of a stock and downloading them again. */
function ResyncPricesDialog({ stock, onClose }: { stock: StockDto; onClose: (saved: boolean) => void }) {
  return (
    <ResyncDialog
      title="Resync Prices"
      onResync={async () => {
        const result = await window.api.stockPrices.resync(stock.id);
        if (!result.ok) return result.issues.map((issue) => issue.message).join('\n');
        onClose(true);
        return null;
      }}
      onClose={() => onClose(false)}
    >
      <p>
        All stored prices of <strong>{stock.ticker}</strong> for all years will be deleted, including entered and
        imported ones, and downloaded again from Yahoo Finance. This action cannot be undone.
      </p>
      {stock.status === 'unverified' && (
        <p>Yahoo Finance does not know this stock, so no prices will be downloaded after the deletion.</p>
      )}
    </ResyncDialog>
  );
}

/** The filters of the page, as the backend's `list` takes them. */
type StockFilter = { asset_class: AssetClass[] };

/** The values of the Add / Edit form, as the form holds them: no asset class and no currency are `NONE`. */
type StockValues = {
  ticker: string;
  sync_symbol: string;
  asset_class: AssetClass | typeof NONE;
  currency: string;
  description: string;
};

/** What the Sync Symbol field is for, in its info tooltip. */
const syncSymbolInfo =
  'The symbol Yahoo Finance knows the stock by, such as VWRA.L for VWRA on the London Stock Exchange. Leave empty to use the ticker.';

/** The lists of the page. */
type StockChoices = { currencies: Awaited<ReturnType<typeof currencyChoices>> };

/** The value of a dropdown that has nothing chosen. */
const NONE = 'none';

const noneOption = { value: NONE, label: 'None' } as const;

/** The name of an asset class, as the table shows it. */
const assetClassName = (assetClass: AssetClass | null) => assetClassOption(assetClass)?.label ?? null;

/** Form values as the backend takes them: nothing chosen as none. */
function toInput(values: Partial<StockValues>): Record<string, unknown> {
  return {
    ...values,
    ...('asset_class' in values && { asset_class: values.asset_class === NONE ? null : values.asset_class }),
    ...('currency' in values && { currency: values.currency === NONE ? null : values.currency }),
    ...('description' in values && { description: values.description || null }),
    ...('sync_symbol' in values && { sync_symbol: values.sync_symbol || null }),
  };
}

const config: DataPageConfig<StockDto, StockFilter, StockValues, ListPage<StockDto>, StockFilter, StockChoices> = {
  title: 'Stocks',
  // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
  list: listStocks,
  // The statuses follow a download as it starts and ends.
  reloadOn: (reload) => window.api.onPriceSyncChanged(reload),
  // A download changes the statuses only, so the open details panel follows it too.
  reloadUnderDetails: true,
  columns: [
    // The table has room for Ticker only; the details and the dialog give the full name.
    { id: 'ticker', header: 'Ticker', detailLabel: 'Ticker Symbol', kind: 'text', sortable: true },
    // A grey badge with the icon of the class; a stock without an asset class has an empty cell.
    {
      id: 'asset_class',
      header: 'Asset Class',
      kind: 'badge',
      sortable: true,
      value: (row) => assetClassName(row.asset_class),
      icon: (row) => assetClassOptions.find((option) => option.value === row.asset_class)?.icon,
      minWidth: 'min-w-32',
    },
    // The currency the exchange quotes the stock in. The table writes it as Ccy, as the other tables do.
    { id: 'currency', header: 'Trading Currency', shortHeader: 'Ccy', kind: 'text', sortable: true },
    // Whether the stock has the prices it needs; empty for a stock without investments. It is not a field of the
    // stock, so an exported file has no column for it.
    {
      id: 'price_status',
      header: 'Status',
      kind: 'status',
      render: priceStatus,
      detail: priceStatus,
      exportColumns: [],
    },
    { id: 'description', header: 'Description', kind: 'longText', sortable: true },
    // The symbol Yahoo Finance knows the stock by; seldom needed, so shown only when ticked in Columns.
    { id: 'sync_symbol', header: 'Sync Symbol', kind: 'text', hidden: true },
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
    // Dividends and investments are filtered by the ticker of their stock.
    relationFilters: {
      dividends: (_, row) => ({ stock: [row.ticker] }),
      investments: (_, row) => ({ stock: [row.ticker] }),
    },
    // Deletes every price of the stock and downloads them again.
    action: {
      label: () => 'Resync',
      icon: () => RefreshCw,
      dialog: (row, onClose) => <ResyncPricesDialog stock={row} onClose={onClose} />,
    },
  },
  recordName: 'stock',
  rowName: (row) => row.ticker,
  fields: [
    {
      id: 'ticker',
      label: 'Ticker Symbol',
      defaultValue: '',
      render: (control) => <TextInput label="Ticker Symbol" required placeholder="AAPL" {...control} />,
    },
    {
      id: 'sync_symbol',
      label: 'Sync Symbol',
      defaultValue: '',
      render: (control) => <TextInput label="Sync Symbol" placeholder="VWCE.DE" info={syncSymbolInfo} {...control} />,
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
    sync_symbol: row.sync_symbol ?? '',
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
    optional: ['sync_symbol', 'asset_class', 'currency', 'description'],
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
    run: (rows, columns) => window.api.stocks.import(rows, { columns: columns }),
  },
};

/** Investments → Stocks (user-interface.md 5.13). */
export function StocksPage() {
  return <DataPage config={config} actions={<SyncPricesButton />} />;
}
