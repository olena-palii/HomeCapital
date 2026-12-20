import { useMemo } from 'react';
import type { InstitutionDto, StockDto } from '@services';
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
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import {
  numberInput,
  operationFilterOptions,
  operationOption,
  operationToggles,
  typedPrice,
} from './shared/operations';
import type { Operation } from './shared/operations';
import { amountWithCurrency, recordPage } from './data/records';
import type { CommonFilter } from './data/records';
import type { PageBack } from './shared/PageTitle';
import { assetClassOption } from './stocks';
import { recordFees } from './fees/fees';
import { RecordTransaction } from './transactions/RecordTransaction';
import { tradeLocked } from './data/locked';
import { valuePill } from './shared/pill';
import { classes } from '../styles/classes';
import { formatRate } from '../format/formatters';

type InvestmentFilter = { operation: 'all' | Operation; broker_id: string[]; stock: string[] };

export type InvestmentInitialFilter = Partial<CommonFilter & InvestmentFilter> & {
  sort?: Sort;
};

type InvestmentValues = { broker_id: string; stock: string; operation: Operation; quantity: string; price: string };

type InvestmentChoices = {
  brokers: InstitutionDto[];
  usedBrokers: string[];
  stocks: string[];
  allStocks: StockDto[];
};

const brokerOption = (b: InstitutionDto): SearchOption => ({
  value: String(b.id),
  label: b.code ?? b.name,
  description: b.code ? b.name : undefined,
});

function brokerOptions(brokers: InstitutionDto[], used: string[]): SearchOption[] {
  const inUse = new Set(used);
  return [...brokers.filter((b) => inUse.has(String(b.id))), ...brokers.filter((b) => !inUse.has(String(b.id)))].map(
    brokerOption,
  );
}

const newInvestmentBrokerId = (choices: Partial<InvestmentChoices>) =>
  String(choices.brokers?.find((b) => b.code === 'IBKR')?.id ?? '');

const stockOf = (stocks: StockDto[] | undefined, ticker: string) => {
  const key = ticker.trim().toUpperCase();
  return key ? stocks?.find((s) => s.ticker === key) : undefined;
};

// eslint-disable-next-line react-refresh/only-export-components -- Reconciliation opens the dialogs of the page from its config.
export const investmentsConfig = (api: () => typeof window.api.investments = () => window.api.investments) =>
  recordPage<typeof window.api.investments, InvestmentFilter, InvestmentValues, InvestmentChoices>({
    api,
    title: 'Investments',
    total: [
      { label: 'Total Buy', noun: 'matching buy', part: 'buy' },
      { label: 'Total Sold', noun: 'matching sale', part: 'sell' },
    ],
    shown: ['price'],
    locked: tradeLocked('broker_id', 'Broker'),
    detailsTransaction: (row, page) =>
      row.transaction_id != null && <RecordTransaction table="investments" id={row.id} version={page.answer} />,
    recordName: 'investment',
    fileName: 'investments',
    ...recordFees('investments', 'investment'),
    columns: ({ date, amount, currency, description }) => [
      date,
      { id: 'broker', header: 'Broker', kind: 'text', sortable: true, sortBy: 'broker_id', hidden: true },
      { id: 'stock', header: 'Stock', kind: 'text', sortable: true },
      {
        id: 'asset_class',
        header: 'Asset Class',
        kind: 'badge',
        sortable: true,
        hidden: true,
        value: (row) => assetClassOption(row.asset_class)?.label ?? null,
        icon: (row) => assetClassOption(row.asset_class)?.icon,
        minWidth: 'min-w-32',
      },
      {
        id: 'operation',
        header: 'Operation',
        kind: 'badge',
        sortable: true,
        value: (row) => operationOption(row.operation)?.label,
        icon: (row) => operationOption(row.operation)?.icon,
        minWidth: 'min-w-16',
      },
      { id: 'quantity', header: 'Quantity', kind: 'rate', sortable: true, minWidth: 'min-w-0' },
      {
        id: 'converted_price',
        header: 'Price',
        exportHeader: 'Converted Price',
        kind: 'amount',
        sortable: true,
        original: { id: 'price', header: 'Price' },
        detail: (row) => amountWithCurrency(row.price, row.original_currency),
      },
      {
        ...amount,
        exportHeader: 'Converted Amount',
        original: { id: 'original_amount', header: 'Amount' },
        detail: (row) => amountWithCurrency(row.original_amount, row.original_currency),
      },
      currency,
      description,
    ],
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
        price: '',
      }),
      toInput: (values) => ({
        ...('broker_id' in values && { broker_id: values.broker_id ? Number(values.broker_id) : null }),
        ...('quantity' in values && { quantity: numberInput(values.quantity ?? '') }),
      }),
    },
    fields: ({ date, amount: [, currency], description }) => [
      date,
      {
        id: 'broker_id',
        label: 'Broker',
        defaultValue: '',
        initialValue: newInvestmentBrokerId,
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
        label: 'Stock Ticker Symbol',
        defaultValue: '',
        render: ({ value, error, disabled, setValues }, { choices }) => (
          <div className="flex flex-col gap-2">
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
            {choices.allStocks && value.trim() && !stockOf(choices.allStocks, value) && (
              <MessageBox kind="warning">{`${value.trim()} is not in Stocks: Save adds it.`}</MessageBox>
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
        render: (control) => <AmountInput label="Quantity" required placeholder="10" {...control} />,
      },
      {
        id: 'original_amount',
        row: 'amount',
        label: 'Amount',
        defaultValue: '',
        render: (control) => <AmountInput label="Amount" required placeholder="0.00" {...control} />,
      },
      { ...currency, track: '9rem' },
      {
        id: 'price',
        label: 'Price',
        defaultValue: '',
        render: ({ values }) => {
          const price = typedPrice(values.quantity, values.original_amount);
          return price === null ? null : (
            <span className={classes(valuePill, 'w-fit')}>
              {`1 ${values.stock.trim().toUpperCase() || 'share'} = ${formatRate(price)} ${values.original_currency}`}
            </span>
          );
        },
      },
      description,
    ],
    bulk: [
      { field: 'date', value: '' },
      { field: 'broker_id', value: '' },
      { field: 'operation' },
      { field: 'original_currency', value: '' },
      { field: 'description' },
    ],
  });

export type InvestmentsPageProps = {
  scope: DataScope;
  onWrite: () => void;
  initialFilters?: InvestmentInitialFilter;
  back?: PageBack;
};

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
