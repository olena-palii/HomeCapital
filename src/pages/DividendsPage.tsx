import { useMemo } from 'react';
import type { InstitutionDto } from '@services';
import { ComboInput, MultiSelect, SearchMultiSelect, SearchSelect } from '../components/base';
import type { SearchOption } from '../components/base';
import { FilterGroup } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { recordPage } from './data/records';
import { recordFees } from './fees';

/** The own filters of Dividends. */
type DividendFilter = { broker_id: string[]; stock: string[] };

/** The own Add / Edit values: the broker as a dropdown value. */
type DividendValues = { broker_id: string; stock: string };

/** The own lists of Dividends. */
type DividendChoices = {
  /** The brokers of Banks & Brokers, A→Z. */
  brokers: InstitutionDto[];
  /** The ids of the brokers of the dividends, every year. */
  usedBrokers: string[];
  /** The stocks of the dividends, every year, A→Z. */
  stocks: string[];
  /** The tickers of every stock of Stocks, A→Z. */
  allStocks: string[];
};

/**
 * Options of the Broker field: the code, or the name without one, with the name after a code; the brokers the
 * dividends use first, then the others, each group A→Z by name.
 * @param brokers - every broker, A→Z.
 * @param used - the ids of the brokers the dividends use.
 */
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

/** The id of IBKR, the broker a new dividend opens with; empty when there is none. */
const ibkrId = (choices: Partial<DividendChoices>) => String(choices.brokers?.find((b) => b.code === 'IBKR')?.id ?? '');

/** The description of the page (user-interface.md 5.8). */
const dividendsConfig = () =>
  recordPage<typeof window.api.dividends, DividendFilter, DividendValues, DividendChoices>({
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    api: () => window.api.dividends,
    title: 'Dividends',
    total: { label: 'Total Dividends' },
    // A dividend that was taken back is a reversal.
    refund: {
      name: 'Reversal',
      plural: 'Reversals',
      past: 'Reversed',
      table: 'dividends',
      mirrored: ['broker_id', 'stock'],
    },
    recordName: 'dividend',
    fileName: 'dividends',
    ...recordFees('dividends', 'dividend'),
    columns: ({ date, amount, currency, description }) => [
      date,
      // The backend gives the code of the broker, or its name when it has none; it sorts dividends by it. Most people
      // have one broker, so the column is shown only when asked for.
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
    },
    filters: {
      defaults: { broker_id: [], stock: [] },
      query: ({ broker_id, stock }) => ({ broker_id: broker_id.map(Number), stock }),
      render: (value, onChange, { choices }) => {
        const used = new Set(choices.usedBrokers ?? []);
        return (
          <>
            <FilterGroup title="Brokers" changed={value.broker_id.length > 0}>
              <SearchMultiSelect
                aria-label="Brokers"
                value={value.broker_id}
                onChange={(broker_id) => onChange({ ...value, broker_id })}
                // The name after the code, so a broker is found by either.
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
      }),
      // An empty broker is `null`, so the backend answers that it is required; the stock goes as typed.
      toInput: (values) => ({
        ...('broker_id' in values && { broker_id: values.broker_id ? Number(values.broker_id) : null }),
      }),
    },
    fields: ({ date, amount, description }) => [
      date,
      {
        id: 'broker_id',
        label: 'Broker',
        defaultValue: '',
        initialValue: ibkrId,
        render: ({ value, onChange, error, disabled }, { choices }) => (
          <SearchSelect
            label="Broker"
            required
            value={value || undefined}
            onChange={onChange}
            error={error}
            disabled={disabled}
            options={brokerOptions(choices.brokers ?? [], choices.usedBrokers ?? [])}
            placeholder="Select broker..."
            searchPlaceholder="Search broker..."
          />
        ),
      },
      {
        id: 'stock',
        // The table, its filter, and Columns call it Stock; a dialog and the import wizard have room for the full name.
        label: 'Stock Ticker Symbol',
        defaultValue: '',
        // Offers every stock of Stocks.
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
      { field: 'stock', value: '' },
      { field: 'original_currency', value: '' },
      { field: 'description' },
    ],
    import: {
      required: ['broker_id', 'stock'],
      optional: ['description'],
      // A dropdown names the broker Broker; here it is the text of a file column, read as a ticker symbol or a name.
      labels: { broker_id: 'Broker Ticker Symbol' },
      // A file of a broker names the stock Symbol or Ticker.
      aliases: { broker_id: ['Broker'], stock: ['Symbol', 'Ticker', 'Ticker Symbol'] },
      // A file names a broker by its code, or its name when it has none.
      cells: {
        broker_id: (id: string, choices) => {
          const broker = choices.brokers?.find((b) => String(b.id) === id);
          return broker ? (broker.code ?? broker.name) : '';
        },
      },
    },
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
