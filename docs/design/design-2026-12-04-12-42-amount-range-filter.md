# Design: Amount Range Filter

Status: Approved (2026-12-04)

## Problem

A user looking for a payment of a known size has no way to narrow a page to it: only search, which matches the text
of the amount exactly. Pages of records and Transfers get a filter that keeps the amounts between two bounds.

## Public interface

### Filter DTO

```ts
/** Inclusive bounds of an amount; a bound left out does not limit. */
export type AmountRange = { from?: number; to?: number };
```

Exported from `electron/services/core/converted.ts`, beside `RefundFilter`.

### `ConvertedService` (`electron/services/core/converted.ts`)

Every service that extends it (Expenses, Incomes, Taxes, Commissions, Dividends, Investments, Balances) takes
`amount_range?: AmountRange` in `list`, `export`, and every selection of a batch call, as it takes `refund`.

```ts
/** Type-only: the list filter `amount_range`, which the fields do not hold. */
export abstract class AmountRangeFilter extends Field {
  declare readonly filterInput: AmountRange;
}
```

Each service adds `amount_range: AmountRangeFilter` to its `Fields` type, as it adds `refund: RefundFilter`.

Rules:

- A record matches when `|original_amount|` is between `from` and `to`, both included. A refund of -30 matches
  `{ from: 20, to: 40 }`, as the details panel shows it without the minus.
- The bound is compared with the amount in its own currency, whatever currency the page lists in.
- `from` greater than `to` matches no record. A negative bound is compared as given, so `{ to: -1 }` matches none.
- With `refund`, both filters apply: `{ refund: true, amount_range: { from: 20 } }` keeps the refunds of 20 or more.

### `TransferService` (`electron/services/transfers.ts`)

`TransferSideFilter` gains `amount_range?: AmountRange`.

- A transfer matches when its `sent_amount` or its `received_amount` is between the bounds, as a currency matches on
  either side. A side that does not exist does not match.
- With `has` (the Show filter), only that side is compared: Show Sent with `{ from: 100 }` keeps the transfers that
  sent 100 or more.

### Renderer

- Pages of records (`src/pages/data/records.tsx`): a filter **Original Amount**, before Original Currency, on every
  page built by `recordPage`.
- Transfers (`src/pages/TransfersPage.tsx`): a filter **Amount**, before Currency.
- The control is two `AmountInput`s in one row, placeholders "From" and "To", accessible names "{Title} from" and
  "{Title} to". The filter holds the typed text; empty by default. An empty field, or one that is not a number
  (".") sends no bound. The group shows its changed dot while either field is not empty; Reset empties both.
- The list reloads on every change, as for search: only the answer to the latest request is shown.

`docs/design/user-interface.md` lists the new filter in the Filters of each page and describes the control.

## Data model

No change.

## Module shape

- `electron/services/core/converted.ts` — `AmountRange`, `AmountRangeFilter`, and the range in `toRepoFilter`: two
  alternatives of one `anyOf` group, `original_amount` in `[from, to]` or in `[-to, -from]`.
- `electron/services/transfers.ts` — the range in `toRepoFilter`: an `anyOf` group of the two side columns, or the
  column of `has` alone.
- The `Fields` type of each converted service names `amount_range`.
- `src/pages/data/records.tsx` and `src/pages/TransfersPage.tsx` — the filter, its default, and its query.
- `src/pages/shared/AmountRangeFilter.tsx` — the control both pages use, as `CurrencyFilter`.

No new domain.

## Architecture map

None.

## Boundaries

- Filters are translated into the repo's structural shape by the service (`ranges`, `anyOf`); no SQL in services
  (electron/README.md, Boundaries).
- The sign of the amount stays the only mark of a refund: the range reads the amount without its sign and stores
  nothing.
- `pages/shared/` imports no other folder of `pages/` (src/README.md, Rules).
