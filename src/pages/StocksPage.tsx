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
import { currencyChoices } from './shared/currency-choices';
import { assetClassOption, assetClassOptions } from './stocks';
import type { AssetClass } from './stocks';

type StockRow = StockDto & {
  price_status: StockPriceStatus | null;
  price_syncing: boolean;
};

const statusLines: Record<StockPriceStatus, string[]> = {
  synced: ['All prices are up to date.'],
  outdated: ['Some prices are not up to date.'],
  missing: ['No prices, or none for the first investments.', 'Sync, set the sync symbol, or add prices by hand.'],
  unverified: [
    'Yahoo Finance does not know this ticker.',
    'Set the sync symbol, change the ticker, or add prices by hand.',
  ],
};

const syncingLine = 'Syncing stock prices...';

function PriceStatus({ status, syncing }: { status: StockPriceStatus; syncing: boolean }) {
  const turning = useLoadingIndicator(syncing, { showAfter: 0 });
  return (
    <SyncBadge state={status} syncing={turning} variant="dot" tooltip={turning ? [syncingLine] : statusLines[status]} />
  );
}

function priceStatus(row: StockDto) {
  const { price_status: status, price_syncing: syncing } = row as StockRow;
  return status && <PriceStatus status={status} syncing={syncing} />;
}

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

type StockFilter = { asset_class: AssetClass[] };

type StockValues = {
  ticker: string;
  sync_symbol: string;
  asset_class: AssetClass | typeof NONE;
  currency: string;
  description: string;
};

const syncSymbolInfo =
  'The symbol Yahoo Finance knows the stock by, such as VWRA.L for VWRA on the London Stock Exchange. Leave empty to use the ticker.';

type StockChoices = { currencies: Awaited<ReturnType<typeof currencyChoices>> };

const NONE = 'none';

const noneOption = { value: NONE, label: 'None' } as const;

const assetClassName = (assetClass: AssetClass | null) => assetClassOption(assetClass)?.label ?? null;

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
  list: listStocks,
  reloadOn: (reload) => window.api.onPriceSyncChanged(reload),
  reloadUnderDetails: true,
  columns: [
    { id: 'ticker', header: 'Ticker', detailLabel: 'Ticker Symbol', kind: 'text', sortable: true },
    {
      id: 'asset_class',
      header: 'Asset Class',
      kind: 'badge',
      sortable: true,
      value: (row) => assetClassName(row.asset_class),
      icon: (row) => assetClassOptions.find((option) => option.value === row.asset_class)?.icon,
      minWidth: 'min-w-32',
    },
    { id: 'currency', header: 'Trading Currency', shortHeader: 'Ccy', kind: 'text', sortable: true },
    {
      id: 'price_status',
      header: 'Status',
      kind: 'status',
      render: priceStatus,
      detail: priceStatus,
      exportColumns: [],
    },
    { id: 'description', header: 'Description', kind: 'longText', sortable: true },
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
    relationFilters: {
      dividends: (_, row) => ({ stock: [row.ticker] }),
      investments: (_, row) => ({ stock: [row.ticker] }),
    },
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
};

export function StocksPage() {
  return <DataPage config={config} actions={<SyncPricesButton />} />;
}
