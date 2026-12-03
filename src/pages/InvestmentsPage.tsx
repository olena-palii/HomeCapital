import { useMemo } from 'react';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import type { InstitutionDto, StockDto } from '@services';
import { AmountInput, ComboInput, MultiSelect, SearchMultiSelect, SearchSelect, ToggleGroup } from '../components/base';
import type { SearchOption, SelectOption } from '../components/base';
import { FilterGroup } from '../components/data';
import type { Sort } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { labelCell } from './shared/options';
import { amountWithCurrency, recordPage } from './data/records';
import type { CommonFilter } from './data/records';
import type { PageBack } from './shared/PageTitle';
import { assetClassOption } from './stocks';
import { recordFees } from './fees/fees';

type Operation = 'buy' | 'sell';

/** The own filters of Investments. */
type InvestmentFilter = { operation: 'all' | Operation; broker_id: string[]; stock: string[] };

/** Filters and optional sort that can be pre-applied when opening Investments (for example from a report drill-down). */
export type InvestmentInitialFilter = Partial<CommonFilter & InvestmentFilter> & {
  sort?: Sort;
};

/** The own Add / Edit values: the broker as a dropdown value, the quantity and the price as typed. */
type InvestmentValues = { broker_id: string; stock: string; operation: Operation; quantity: string; price: string };

/** The own lists of Investments. */
type InvestmentChoices = {
  /** The brokers of Banks & Brokers, A→Z. */
  brokers: InstitutionDto[];
  /** The ids of the brokers of the investments, every year. */
  usedBrokers: string[];
  /** The tickers of the stocks of the investments, every year, A→Z. */
  stocks: string[];
  /** Every stock of Stocks, A→Z by ticker. */
  allStocks: StockDto[];
};

/** The operations, in the order the filter and the dialog list them, each with the icon of its badge. */
const operationOptions: SelectOption<Operation>[] = [
  { value: 'buy', label: 'Buy', icon: ArrowDownLeft },
  { value: 'sell', label: 'Sell', icon: ArrowUpRight },
];

/** The operations as a toggle group shows them: without icons. */
const operationToggles = operationOptions.map(({ value, label }) => ({ value, label }));

/** The choices of the Operation filter. */
const operationFilterOptions: SelectOption<'all' | Operation>[] = [{ value: 'all', label: 'All' }, ...operationToggles];

const operationOption = (operation: Operation) => operationOptions.find((option) => option.value === operation);

/** The option of a broker: the code, or the name without one, with the name after a code. */
const brokerOption = (b: InstitutionDto): SearchOption => ({
  value: String(b.id),
  label: b.code ?? b.name,
  description: b.code ? b.name : undefined,
});

/**
 * Options of the Broker field: the brokers the investments use first, then the others, each group A→Z by name.
 * @param brokers - every broker, A→Z.
 * @param used - the ids of the brokers the investments use.
 */
function brokerOptions(brokers: InstitutionDto[], used: string[]): SearchOption[] {
  const inUse = new Set(used);
  return [...brokers.filter((b) => inUse.has(String(b.id))), ...brokers.filter((b) => !inUse.has(String(b.id)))].map(
    brokerOption,
  );
}

/** The id of IBKR, the broker a new investment opens with; empty when there is none. */
const ibkrId = (choices: Partial<InvestmentChoices>) =>
  String(choices.brokers?.find((b) => b.code === 'IBKR')?.id ?? '');

/** The stored stock of a ticker as typed, compared in capitals; none for a new ticker. */
const stockOf = (stocks: StockDto[] | undefined, ticker: string) => {
  const key = ticker.trim().toUpperCase();
  return key ? stocks?.find((s) => s.ticker === key) : undefined;
};

/** A number as typed: empty as `null`, so the backend answers that it is required; text that is no number as is. */
const numberInput = (text: string) => (!text ? null : Number.isNaN(Number(text)) ? text : Number(text));

/** The description of the page (user-interface.md 5.14). */
const investmentsConfig = () =>
  recordPage<typeof window.api.investments, InvestmentFilter, InvestmentValues, InvestmentChoices>({
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    api: () => window.api.investments,
    title: 'Investments',
    total: [
      { label: 'Total Buy', noun: 'matching buy', part: 'buy' },
      { label: 'Total Sold', noun: 'matching sale', part: 'sell' },
    ],
    // The proceeds are quantity × price, computed by the backend.
    amountEntered: false,
    recordName: 'investment',
    fileName: 'investments',
    ...recordFees('investments', 'investment'),
    columns: ({ date, amount, currency, description }) => [
      date,
      // The backend gives the code of the broker, or its name when it has none; it sorts investments by it. Most
      // people have one broker, so the column is shown only when asked for.
      { id: 'broker', header: 'Broker', kind: 'text', sortable: true, sortBy: 'broker_id', hidden: true },
      { id: 'stock', header: 'Stock', kind: 'text', sortable: true },
      // The asset class of the stock, as Stocks shows it; a stock without one has no badge.
      {
        id: 'asset_class',
        header: 'Asset Class',
        kind: 'badge',
        sortable: true,
        // Shown only when asked for: the page is about the operations, and Stocks lists the classes.
        hidden: true,
        value: (row) => assetClassOption(row.asset_class)?.label ?? null,
        icon: (row) => assetClassOption(row.asset_class)?.icon,
        minWidth: 'min-w-32',
      },
      // A grey badge with the icon of the operation.
      {
        id: 'operation',
        header: 'Operation',
        kind: 'badge',
        sortable: true,
        value: (row) => operationOption(row.operation)?.label,
        icon: (row) => operationOption(row.operation)?.icon,
        minWidth: 'min-w-16',
      },
      // Up to 6 decimals without trailing zeros, like a rate; a quantity is short, so the column keeps no room for a
      // long number.
      { id: 'quantity', header: 'Quantity', kind: 'rate', sortable: true, minWidth: 'min-w-0' },
      // In the display currency, like the proceeds; the price as entered while the page shows original amounts.
      {
        id: 'converted_price',
        header: 'Price',
        exportHeader: 'Converted Price',
        kind: 'amount',
        sortable: true,
        original: { id: 'price', header: 'Price' },
        // The details write the code of the currency after the price, as after the proceeds.
        detail: (row) => amountWithCurrency(row.price, row.original_currency),
      },
      // The proceeds are the amount of an investment; the details panel writes the code of their currency after them.
      {
        ...amount,
        header: 'Proceeds',
        exportHeader: 'Converted Proceeds',
        original: { id: 'original_amount', header: 'Proceeds' },
        detail: (row) => amountWithCurrency(row.original_amount, row.original_currency),
      },
      currency,
      description,
    ],
    // The values the dialog has no field for (Asset Class, Proceeds) stand where the table has them; Description
    // is last.
    detailsOrder: [
      'date',
      'broker',
      'stock',
      'asset_class',
      'operation',
      'quantity',
      'converted_price',
      'currency',
      'amount',
      'description',
    ],
    choices: {
      brokers: () => window.api.institutions.choices(['broker']),
      usedBrokers: () => window.api.investments.options('broker_id'),
      stocks: () => window.api.investments.options('stock'),
      allStocks: () => window.api.stocks.choices(),
    },
    filters: {
      defaults: { operation: 'all', broker_id: [], stock: [] },
      query: ({ operation, broker_id, stock }) => ({
        operation: operation === 'all' ? [] : [operation],
        broker_id: broker_id.map(Number),
        stock,
      }),
      render: (value, onChange, { choices }) => {
        const used = new Set(choices.usedBrokers ?? []);
        return (
          <>
            <FilterGroup title="Operation" changed={value.operation !== 'all'}>
              <ToggleGroup
                type="single"
                value={value.operation}
                onChange={(operation) => onChange({ ...value, operation })}
                options={operationFilterOptions}
              />
            </FilterGroup>
            <FilterGroup title="Brokers" changed={value.broker_id.length > 0}>
              <SearchMultiSelect
                aria-label="Brokers"
                value={value.broker_id}
                onChange={(broker_id) => onChange({ ...value, broker_id })}
                // The name after the code, so a broker is found by either.
                options={(choices.brokers ?? []).filter((b) => used.has(String(b.id))).map(brokerOption)}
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
        operation: row.operation,
        quantity: String(row.quantity),
        price: String(row.price),
      }),
      // An empty broker is `null`, so the backend answers that it is required; the stock goes as typed.
      toInput: (values) => ({
        ...('broker_id' in values && { broker_id: values.broker_id ? Number(values.broker_id) : null }),
        ...('quantity' in values && { quantity: numberInput(values.quantity ?? '') }),
        ...('price' in values && { price: numberInput(values.price ?? '') }),
      }),
    },
    fields: ({ date, amount: [, currency], description }) => [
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
        // Offers every stock of Stocks; a stock with a trading currency sets Original Currency to it.
        render: ({ value, error, disabled, setValues }, { choices }) => (
          <ComboInput
            label="Stock Ticker Symbol"
            required
            placeholder="AAPL"
            value={value}
            onChange={(stock) => {
              const currency = stockOf(choices.allStocks, stock)?.currency;
              setValues({ stock, ...(currency && { original_currency: currency }) });
            }}
            error={error}
            disabled={disabled}
            suggestions={(choices.allStocks ?? []).map((stock) => stock.ticker)}
          />
        ),
      },
      {
        id: 'operation',
        label: 'Operation',
        defaultValue: 'buy',
        render: ({ value, onChange }) => (
          <ToggleGroup
            type="single"
            label="Operation"
            required
            value={value}
            onChange={onChange}
            options={operationToggles}
          />
        ),
      },
      {
        id: 'quantity',
        row: 'amount',
        label: 'Quantity',
        defaultValue: '',
        render: (control) => <AmountInput label="Quantity" required placeholder="10" {...control} />,
      },
      {
        id: 'price',
        row: 'amount',
        label: 'Price',
        defaultValue: '',
        render: (control) => <AmountInput label="Price" required placeholder="0.00" {...control} />,
      },
      // Quantity, Price, and the currency share one row; the currency needs room for a code only.
      { ...currency, track: '9rem' },
      description,
    ],
    bulk: [
      { field: 'date', value: '' },
      { field: 'broker_id', value: '' },
      { field: 'operation' },
      { field: 'original_currency', value: '' },
      { field: 'description' },
    ],
    import: {
      required: ['broker_id', 'stock', 'operation', 'quantity', 'price'],
      optional: ['description'],
      // A dropdown names the broker Broker; here it is the text of a file column, read as a ticker symbol or a name.
      labels: { broker_id: 'Broker Ticker Symbol' },
      // A file of a broker names the stock Symbol or Ticker.
      aliases: { broker_id: ['Broker'], stock: ['Stock', 'Symbol', 'Ticker', 'Ticker Symbol'] },
      // A file names a broker by its code, or its name when it has none, and an operation by its label.
      cells: {
        operation: labelCell(operationOptions),
        broker_id: (id: string, choices) => {
          const broker = choices.brokers?.find((b) => String(b.id) === id);
          return broker ? (broker.code ?? broker.name) : '';
        },
      },
    },
  });

export type InvestmentsPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
  /** Optional filters applied when opening the page. */
  initialFilters?: InvestmentInitialFilter;
  /** Shows a back arrow before the title, to the report that deep-linked here. */
  back?: PageBack;
};

/** Investments → Investments (user-interface.md 5.14). */
export function InvestmentsPage({ scope, onWrite, initialFilters, back }: InvestmentsPageProps) {
  const { sort, ...filters } = initialFilters ?? {};
  const config = useMemo(() => investmentsConfig(), []);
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
