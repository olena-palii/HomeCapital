import { useMemo } from 'react';
import { ComboInput, MultiSelect, SearchSelect } from '../components/base';
import { FilterGroup } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { catalogOptions } from './data/options';
import { recordPage } from './data/records';

/** The own filters of Dividends. */
type DividendFilter = { stock: string[] };

/** The own Add / Edit values. */
type DividendValues = { broker: string; stock: string };

/** The own lists of Dividends. */
type DividendChoices = {
  /** Every broker of the catalog. */
  brokers: { code: string; name: string }[];
  /** The brokers of the dividends, every year. */
  usedBrokers: string[];
  /** The stocks of the dividends, every year, A→Z. */
  stocks: string[];
};

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

/** The description of the page (user-interface.md 5.8). */
const dividendsConfig = () =>
  recordPage<typeof window.api.dividends, DividendFilter, DividendValues, DividendChoices>({
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    api: () => window.api.dividends,
    title: 'Dividends',
    total: { label: 'Total Dividends' },
    recordName: 'dividend',
    fileName: 'dividends',
    columns: ({ date, amount, currency, description }) => [
      date,
      { id: 'broker', header: 'Broker', kind: 'text', sortable: true },
      { id: 'stock', header: 'Stock', kind: 'text', sortable: true },
      amount,
      currency,
      description,
    ],
    choices: {
      brokers: async () => (await window.api.brokers.list({ size: ALL })).items,
      usedBrokers: () => window.api.dividends.options('broker'),
      stocks: () => window.api.dividends.options('stock'),
    },
    filters: {
      defaults: { stock: [] },
      render: (value, onChange, { choices }) => (
        <FilterGroup title="Stocks" changed={value.stock.length > 0}>
          <MultiSelect
            value={value.stock}
            onChange={(stock) => onChange({ ...value, stock })}
            options={(choices.stocks ?? []).map((stock) => ({ value: stock, label: stock }))}
            placeholder="All stocks"
            allLabel="All stocks"
          />
        </FilterGroup>
      ),
    },
    own: {
      valuesOf: (row) => ({ broker: row.broker, stock: row.stock }),
      // Broker and stock go as typed.
      toInput: () => ({}),
    },
    fields: ({ date, amount, description }) => [
      date,
      {
        id: 'broker',
        label: 'Broker',
        defaultValue: 'IBKR',
        render: ({ value, onChange, error, disabled }, { choices }) => (
          <SearchSelect
            label="Broker"
            required
            value={value || undefined}
            onChange={onChange}
            error={error}
            disabled={disabled}
            options={catalogOptions(choices.brokers ?? [], choices.usedBrokers ?? [])}
            placeholder="Select broker..."
            searchPlaceholder="Search broker..."
          />
        ),
      },
      {
        id: 'stock',
        label: 'Stock',
        defaultValue: '',
        // Offers the stocks already stored.
        render: ({ value, onChange, error, disabled }, { choices }) => (
          <ComboInput
            label="Stock"
            required
            placeholder="AAPL"
            value={value}
            onChange={onChange}
            error={error}
            disabled={disabled}
            suggestions={choices.stocks ?? []}
          />
        ),
      },
      ...amount,
      description,
    ],
    bulk: [
      { field: 'date' },
      { field: 'broker', value: 'IBKR' },
      { field: 'stock', value: '' },
      { field: 'original_currency' },
      { field: 'description' },
    ],
    import: { required: ['broker', 'stock'], optional: ['description'] },
  });

export type DividendsPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
};

/** Data → Dividends (user-interface.md 5.8). */
export function DividendsPage({ scope, onWrite }: DividendsPageProps) {
  const config = useMemo(() => dividendsConfig(), []);
  return <DataPage config={config} scope={scope} onWrite={onWrite} />;
}
