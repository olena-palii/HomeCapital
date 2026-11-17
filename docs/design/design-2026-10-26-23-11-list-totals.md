Status: Approved (2026-10-26)

# Design: Totals on data pages

Status: Approved (2026-10-26)

## Problem

Every data page with converted amounts shows a total block: the sum of all matching records in the header currency, and a warning with the number of records that could not be converted ([user-interface.md Total](user-interface.md#total), [Unconverted Amounts](user-interface.md#unconverted-amounts)). The list returns only one page of rows and their count, so the renderer cannot compute either number.

## Public interface

### `ConvertedService.list` (`electron/services/core/converted.ts`)

```ts
/** Total of all matching rows in the chosen currency. */
export type ListSummary = { totalAmount: number; currency: string; unconverted: number };

list(options?: ListOptions<...> & { currency?: string }):
  ListResult<TRow & Partial<ConvertedColumns> & LabelsOf<TFields>> & { summary?: ListSummary };
```

- `summary` covers all matching rows: the same filter, ranges, and search as the page. Pagination and sort do not change it.
- With a default `currency`: `totalAmount` is the sum of the converted amounts, not rounded; `unconverted` is the number of matching rows whose `rate_match` is `missing` (no amount). Rows converted with a `nearest` rate count in the total.
- With a currency that is not default: rows have no converted amounts, so `totalAmount` is 0 and `unconverted` is the number of matching rows.
- Without `currency`: no `summary`.
- Nothing matching: `{ totalAmount: 0, currency, unconverted: 0 }`.

```ts
list({ currency: 'UAH' }); // { items, total: 248, ..., summary: { totalAmount: 32919.92, currency: 'UAH', unconverted: 3 } }
list({ currency: 'GBP' }); // { items, total: 248, ..., summary: { totalAmount: 0, currency: 'GBP', unconverted: 248 } }
list({}); // { items, total: 248, ... }
```

IPC: no change; `expenses:list` returns the new shape.

### `ReadRepository.totals` and `ReadRepository.list` (`electron/db/repository.ts`)

```ts
/**
 * Total of one column over all matching rows.
 * `count` is the number of matching rows; `filled` the number of them whose value is not empty.
 */
export type Totals = { sum: number; count: number; filled: number };

/** One page of rows; a `total` already known for the same filter skips counting the rows again. */
list(options: ListOptions<TRow>, total?: number): ListResult<TRow>;
/** Sum of one column over all matching rows, with the row counts. */
totals(options: FilterOptions<TRow> & { column: keyof TRow }): Totals;
```

`totals` is one aggregate query without grouping; `sum` is 0 when nothing matches or every value is empty. A converted list runs two queries: `totals`, whose `count` is the list's `total`, and the page.

```ts
const totals = this.readRepository.totals({ ...filter, column: 'amount' });
// { sum: 32919.92, count: 248, filled: 245 }
this.readRepository.list({ ...filter, sort, page, size }, totals.count);
```

`amount` is empty exactly when `rate_match` is `missing`, so `unconverted` is `count - filled`.

## Data model

No change.

## Module shape

- `electron/db/repository.ts`, `electron/db/drizzle.ts`: `Totals`, `totals`, the known `total` of `list`.
- `electron/services/core/converted.ts`: `ListSummary`, `summary` in `list`. No domain service changes; every convertible domain gets it through `ConvertedService`.

## Boundaries

- [electron/README.md](../../electron/README.md): the service never touches SQL; the summary goes through `ReadRepository.totals`.
- Docs: [docs/expenses.md](../expenses.md) "List and browse" gains the summary rules.
