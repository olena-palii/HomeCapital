# Design: Investments

Status: Approved (2026-11-25)

## Problem

The app records what stocks pay (dividends) but not the stocks themselves: what was bought and sold, when, at which
broker, at what price. Without it the money put into stocks and taken out of them cannot be totalled, and holdings
cannot be valued later.

## Public interface

### `InvestmentService` (`electron/services/investments.ts`)

The standard record service of a converted table (`get`, `list`, `create`, `update`, `delete`, `batchUpdate`,
`batchValues`, `batchDelete`, `export`, `import`, `originalCurrencies`, `options`), as `DividendService` is.

```ts
type InvestmentOperation = 'buy' | 'sell';
type InvestmentDto = {
  id: number;
  date: string;
  broker_id: number;
  stock_id: number;
  operation: InvestmentOperation;
  quantity: number;
  price: number;
  /** The proceeds: quantity × price, rounded to cents, computed on every save. */
  original_amount: number;
  original_currency: string;
  description: string | null;
  /* ... */
};
/** A row of the list. */
type InvestmentListRow = InvestmentDto & {
  stock: string;
  asset_class: AssetClass | null;
  /** The converted proceeds divided by the quantity; null when they could not be converted. */
  converted_price: number | null;
  /* the converted columns */
};
/** The summary of the list: the matching buys and the matching sales, each as the summary of another record page. */
type InvestmentSummary = { buy: ListSummary; sell: ListSummary };
```

Rules:

- The quantity is greater than 0 (`Quantity must be greater than 0`), the price is 0 or greater
  (`Price must be 0 or greater`), both with up to 6 decimals. Any other operation is rejected with
  `Invalid operation: <value>. Expected format: buy | sell`.
- An `original_amount` sent with an investment is ignored: the proceeds are always computed. Changing the quantity or
  the price computes them again.
- The broker and the stock follow the rules of a dividend: the broker is of kind broker, the stock is written by its
  ticker, and a ticker no stock has adds the stock.
- The asset class belongs to the stock. An investment shows the current one of its stock and never writes it.
- `list` filters by date range, operation, stock, broker, and original currency; search looks at the date, the
  proceeds, the ticker, and the description.
- Bulk update changes date, broker, operation, original currency, and description.
- Export columns: `date`, `broker`, `stock`, `operation`, `quantity`, `price`, `converted_price`, `original_amount`,
  `original_currency`, `amount`, `currency`, `asset_class`, `description`.
- Import reads `date`, `broker`, `stock`, `operation`, `quantity`, `price`, `original_currency` (required) and
  `description`; `original_amount` and the converted columns are ignored. Two investments are the same when date,
  broker, stock, operation, quantity, price, original currency, and description match; identical rows are counted, as
  for dividends.
- A broker with investments cannot be deleted and stays a broker; a stock with investments cannot be deleted. Both list
  their investments among their related records.

Other services:

- `YearService` also takes its years from investments.
- `TransferService` writes and reads `investments.csv`, after `dividends.csv`.
- `RateService` takes investments as a source of the rates it needs.

### IPC

`window.api.investments`: the record methods, `originalCurrencies`, and `options`.

### Pages

- **Investments** (replaces the placeholder; depends on the year).
  - Total: two total blocks side by side, "Total buy" and "Total sold", each with its own count and unconverted
    warning.
  - Columns: Date, Broker, Stock, Operation (a fixed value badge: Buy, Sell), Quantity, Price, Proceeds, Ccy, Asset
    Class (the fixed value badge of Stocks; empty when not set), Description. Price and Proceeds follow the amounts
    toggle, as Amount does.
  - Filters: Months, Operation, Brokers, Stocks, Original Currency. Search also looks at Stock.
  - Add / Edit dialog: Date, Broker, Stock Ticker Symbol (as for a dividend; picking a stock that has a trading
    currency sets Original Currency to it), Operation (toggle group `Buy / Sell`; Buy), Quantity, Price, and Original
    Currency in one row, Description.
  - Bulk update: Date, Broker, Operation, Original Currency, Description.
  - CSV import: Broker, Stock, Operation, Quantity, Price required; Description optional.
- **Stocks** and **Banks & Brokers**: investments among the related records, opened with the filter of the stock or
  the broker.

## Data model

New table `investments` (a convertible table, with `investments_converted` and the view `investments_list`):

| column      | type    | notes                       |
| ----------- | ------- | --------------------------- |
| broker_id   | INTEGER | not null, `institutions.id` |
| stock_id    | INTEGER | not null, `stocks.id`       |
| operation   | TEXT    | not null, `buy` or `sell`   |
| quantity    | REAL    | not null                    |
| price       | REAL    | not null                    |
| description | TEXT    | null                        |

The view adds `stock` (the ticker), `asset_class` of the stock, and `converted_price`.

Migration: `0017_investments.sql`.

## Module shape

```
electron/
  db/schema/investments.ts        # new
  db/schema/enums.ts              # investmentOperations
  services/investments.ts         # new
  services/years.ts, transfer.ts, services.ts, ipc/contract.ts
src/
  pages/InvestmentsPage.tsx       # new
  pages/StocksPage.tsx, InstitutionsPage.tsx, data/relations.ts
  App.tsx
```

No new folder.

## Boundaries

- [electron/README.md](../../electron/README.md): services return `Result`; a field that points at another table
  resolves its label through the service of that table, so an investment finds or adds its stock through
  `StockService`, as a dividend does.
- [src/README.md](../../src/README.md): the page is configured through `DataPage`; a new state of a component is
  added to the gallery in the same commit.
- Behavior goes to new `docs/investments.md`, to [stocks.md](../stocks.md), [institutions.md](../institutions.md),
  [data-storage.md](../data-storage.md), and [user-interface.md](user-interface.md).
- Later releases, not here: Linked Fees (commissions and taxes saved with an investment, taxes saved with a
  dividend), Stock Prices (daily closes for stocks with investments, Sync prices), IBKR Import.
