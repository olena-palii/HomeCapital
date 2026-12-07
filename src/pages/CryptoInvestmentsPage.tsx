import { useMemo } from 'react';
import type { CryptoCurrencyDto, InstitutionDto } from '@services';
import {
  AmountInput,
  ComboInput,
  MessageBox,
  MultiSelect,
  SearchMultiSelect,
  SearchSelect,
  ToggleGroup,
} from '../components/base';
import type { SearchOption } from '../components/base';
import { FilterGroup } from '../components/data';
import type { Sort } from '../components/data';
import { formatQuantity } from '../format/formatters';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { labelCell } from './shared/options';
import {
  numberInput,
  operationFilterOptions,
  operationOption,
  operationOptions,
  operationToggles,
  typedPrice,
} from './shared/operations';
import type { Operation } from './shared/operations';
import { amountWithCurrency, recordPage } from './data/records';
import type { CommonFilter } from './data/records';
import { recordFees } from './fees/fees';
import { RecordTransaction } from './transactions/RecordTransaction';
import { tradeLocked } from './data/locked';
import { valuePill } from './shared/pill';
import { classes } from '../styles/classes';

/** The own filters of Crypto Investments. */
type CryptoInvestmentFilter = { operation: 'all' | Operation; exchange_id: string[]; asset: string[] };

/** Filters and optional sort that can be pre-applied when opening Crypto Investments (for example from a crypto currency). */
export type CryptoInvestmentInitialFilter = Partial<CommonFilter & CryptoInvestmentFilter> & {
  sort?: Sort;
};

/** The own Add / Edit values: the exchange as a dropdown value, the quantity and the price as typed. */
type CryptoInvestmentValues = {
  exchange_id: string;
  asset: string;
  operation: Operation;
  quantity: string;
  price: string;
};

/** The own lists of Crypto Investments. */
type CryptoInvestmentChoices = {
  /** The crypto exchanges of Banks & Brokers, A→Z. */
  exchanges: InstitutionDto[];
  /** The ids of the exchanges of the crypto investments, every year. */
  usedExchanges: string[];
  /** The codes of the crypto currencies of the crypto investments, every year, A→Z. */
  assets: string[];
  /** Every crypto currency of Crypto Currencies, A→Z by code. */
  allAssets: CryptoCurrencyDto[];
};

/** The option of an exchange: its name. */
const exchangeOption = (exchange: InstitutionDto): SearchOption => ({
  value: String(exchange.id),
  label: exchange.name,
});

/**
 * Options of the Exchange field: the exchanges the crypto investments use first, then the others, each group A→Z.
 * @param exchanges - every crypto exchange, A→Z.
 * @param used - the ids of the exchanges the crypto investments use.
 */
function exchangeOptions(exchanges: InstitutionDto[], used: string[]): SearchOption[] {
  const inUse = new Set(used);
  return [
    ...exchanges.filter((e) => inUse.has(String(e.id))),
    ...exchanges.filter((e) => !inUse.has(String(e.id))),
  ].map(exchangeOption);
}

/** The exchange a new crypto investment opens with: the first one the crypto investments use, else the first one. */
const firstExchange = (choices: Partial<CryptoInvestmentChoices>) =>
  exchangeOptions(choices.exchanges ?? [], choices.usedExchanges ?? [])[0]?.value ?? '';

/** A quantity or a price with every decimal it has, up to eight, and the code of its currency when it has one. */
const exact = (value: number, currency?: string) => (
  <>
    <span className="font-numeric">{formatQuantity(value)}</span>
    {currency && ` ${currency}`}
  </>
);

/** The description of the page (user-interface.md 5.18). */
// eslint-disable-next-line react-refresh/only-export-components -- Reconciliation opens the dialogs of the page from its config.
export const cryptoInvestmentsConfig = (
  api: () => typeof window.api.cryptoInvestments = () => window.api.cryptoInvestments,
) =>
  recordPage<
    typeof window.api.cryptoInvestments,
    CryptoInvestmentFilter,
    CryptoInvestmentValues,
    CryptoInvestmentChoices
  >({
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    api,
    title: 'Crypto Investments',
    total: [
      { label: 'Total Buy', noun: 'matching buy', part: 'buy' },
      { label: 'Total Sold', noun: 'matching sale', part: 'sell' },
    ],
    // The price is worked out of the amount and the quantity: the dialog shows it and does not send it.
    shown: ['price'],
    locked: tradeLocked('exchange_id', 'Exchange'),
    // The transaction the crypto investment was made of, with Open transaction.
    detailsTransaction: (row, page) =>
      row.transaction_id != null && <RecordTransaction table="crypto_investments" id={row.id} version={page.answer} />,
    recordName: 'crypto investment',
    fileName: 'crypto-investments',
    ...recordFees('crypto_investments', 'crypto investment'),
    columns: ({ date, amount, currency, description }) => [
      date,
      // Most people use one exchange, so the column is shown only when asked for. The details, the dialog, and the
      // import wizard have room for the full name.
      {
        id: 'exchange',
        header: 'Exchange',
        detailLabel: 'Crypto Exchange',
        kind: 'text',
        sortable: true,
        sortBy: 'exchange_id',
        hidden: true,
      },
      { id: 'asset', header: 'Asset', kind: 'text', sortable: true },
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
      // Two decimals in the table, where each asset would want its own; the details have every decimal.
      {
        id: 'quantity',
        header: 'Quantity',
        kind: 'amount',
        sortable: true,
        minWidth: 'min-w-0',
        detail: (row) => exact(row.quantity),
      },
      // In the display currency, like the amount; the price worked out of the original amount while the page shows
      // original amounts.
      {
        id: 'converted_price',
        header: 'Price',
        exportHeader: 'Converted Price',
        kind: 'amount',
        sortable: true,
        original: { id: 'price', header: 'Price' },
        detail: (row) => exact(row.price, row.original_currency),
      },
      // The money paid or received; the details write the code of its currency after it.
      {
        ...amount,
        exportHeader: 'Converted Amount',
        original: { id: 'original_amount', header: 'Amount' },
        detail: (row) => amountWithCurrency(row.original_amount, row.original_currency),
      },
      currency,
      description,
    ],
    // Price, which the dialog has no field for, stands where the table has it; Description is last.
    detailsOrder: [
      'date',
      'exchange',
      'asset',
      'operation',
      'quantity',
      'converted_price',
      'currency',
      'amount',
      'description',
    ],
    choices: {
      exchanges: () => window.api.institutions.choices(['exchange']),
      usedExchanges: () => window.api.cryptoInvestments.options('exchange_id'),
      assets: () => window.api.cryptoInvestments.options('asset'),
      allAssets: () => window.api.cryptoCurrencies.choices(),
    },
    filters: {
      defaults: { operation: 'all', exchange_id: [], asset: [] },
      query: ({ operation, exchange_id, asset }) => ({
        operation: operation === 'all' ? [] : [operation],
        exchange_id: exchange_id.map(Number),
        asset,
      }),
      render: (value, onChange, { choices }) => {
        const used = new Set(choices.usedExchanges ?? []);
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
            <FilterGroup title="Exchanges" changed={value.exchange_id.length > 0}>
              <SearchMultiSelect
                aria-label="Exchanges"
                value={value.exchange_id}
                onChange={(exchange_id) => onChange({ ...value, exchange_id })}
                options={(choices.exchanges ?? []).filter((e) => used.has(String(e.id))).map(exchangeOption)}
                placeholder="All exchanges"
                allLabel="All exchanges"
                searchPlaceholder="Search exchange..."
              />
            </FilterGroup>
            <FilterGroup title="Assets" changed={value.asset.length > 0}>
              <MultiSelect
                value={value.asset}
                onChange={(asset) => onChange({ ...value, asset })}
                options={(choices.assets ?? []).map((asset) => ({ value: asset, label: asset }))}
                placeholder="All assets"
                allLabel="All assets"
              />
            </FilterGroup>
          </>
        );
      },
    },
    own: {
      valuesOf: (row) => ({
        exchange_id: String(row.exchange_id),
        asset: row.asset ?? '',
        operation: row.operation,
        quantity: String(row.quantity),
        price: '',
      }),
      // An empty exchange is `null`, so the backend answers that it is required; the asset goes as typed.
      toInput: (values) => ({
        ...('exchange_id' in values && { exchange_id: values.exchange_id ? Number(values.exchange_id) : null }),
        ...('quantity' in values && { quantity: numberInput(values.quantity ?? '') }),
      }),
    },
    fields: ({ date, amount: [, currency], description }) => [
      date,
      {
        id: 'exchange_id',
        label: 'Crypto Exchange',
        defaultValue: '',
        initialValue: firstExchange,
        render: ({ value, onChange, error, disabled }, { choices }) => (
          <SearchSelect
            label="Crypto Exchange"
            required
            value={value || undefined}
            onChange={onChange}
            error={error}
            disabled={disabled}
            options={exchangeOptions(choices.exchanges ?? [], choices.usedExchanges ?? [])}
            placeholder="Select exchange..."
            searchPlaceholder="Search exchange..."
          />
        ),
      },
      {
        id: 'asset',
        label: 'Asset',
        defaultValue: '',
        // Offers every crypto currency with its name after its code; a code none has is added by Save, which a warning
        // says, so a code written otherwise is noticed.
        render: ({ value, onChange, error, disabled }, { choices }) => (
          <div className="flex flex-col gap-2">
            <ComboInput
              label="Asset"
              required
              placeholder="USDT"
              value={value}
              onChange={onChange}
              error={error}
              disabled={disabled}
              suggestions={(choices.allAssets ?? []).map((crypto) => ({
                value: crypto.code,
                description: crypto.name ?? undefined,
              }))}
            />
            {choices.allAssets &&
              value.trim() &&
              !choices.allAssets.some((crypto) => crypto.code === value.trim().toUpperCase()) && (
                <MessageBox kind="warning">{`${value.trim()} is not in Crypto Currencies: Save adds it.`}</MessageBox>
              )}
          </div>
        ),
      },
      {
        id: 'operation',
        label: 'Operation',
        defaultValue: 'buy',
        render: ({ value, onChange, disabled }) => (
          <ToggleGroup
            type="single"
            label="Operation"
            required
            value={value}
            onChange={onChange}
            options={operationToggles.map((option) => ({ ...option, disabled }))}
          />
        ),
      },
      {
        id: 'quantity',
        row: 'amount',
        label: 'Quantity',
        defaultValue: '',
        render: (control) => <AmountInput label="Quantity" required placeholder="100" {...control} />,
      },
      {
        id: 'original_amount',
        row: 'amount',
        label: 'Amount',
        defaultValue: '',
        render: (control) => <AmountInput label="Amount" required placeholder="0.00" {...control} />,
      },
      // Quantity, Amount, and the currency share one row; the currency needs room for a code only.
      { ...currency, track: '9rem' },
      // Worked out as the quantity and the amount are typed; not a field of the crypto investment.
      {
        id: 'price',
        label: 'Price',
        defaultValue: '',
        render: ({ values }) => {
          const price = typedPrice(values.quantity, values.original_amount);
          // As the rate of a transfer: one unit of the crypto currency in the currency of the amount.
          return price === null ? null : (
            <span className={classes(valuePill, 'w-fit')}>
              {`1 ${values.asset.trim().toUpperCase() || 'unit'} = ${formatQuantity(price)} ${values.original_currency}`}
            </span>
          );
        },
      },
      description,
    ],
    bulk: [
      { field: 'date', value: '' },
      { field: 'exchange_id', value: '' },
      { field: 'operation' },
      { field: 'original_currency', value: '' },
      { field: 'description' },
    ],
    import: {
      required: ['exchange_id', 'asset', 'operation', 'quantity'],
      optional: ['description'],
      // The exchange is the text of a file column, read as its name.
      labels: { exchange_id: 'Crypto Exchange' },
      aliases: { exchange_id: ['Exchange', 'Crypto Exchange'], asset: ['Asset', 'Asset Type'] },
      // A file names an exchange by its name, and an operation by its label.
      cells: {
        operation: labelCell(operationOptions),
        exchange_id: (id: string, choices) => choices.exchanges?.find((e) => String(e.id) === id)?.name ?? '',
      },
    },
  });

export type CryptoInvestmentsPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
  /** Optional filters applied when opening the page. */
  initialFilters?: CryptoInvestmentInitialFilter;
};

/** Crypto → Crypto Investments (user-interface.md 5.18). */
export function CryptoInvestmentsPage({ scope, onWrite, initialFilters }: CryptoInvestmentsPageProps) {
  const { sort, ...filters } = initialFilters ?? {};
  const config = useMemo(() => cryptoInvestmentsConfig(), []);
  return (
    <DataPage
      config={config}
      scope={scope}
      onWrite={onWrite}
      initialFilters={initialFilters ? filters : undefined}
      initialSort={sort}
    />
  );
}
