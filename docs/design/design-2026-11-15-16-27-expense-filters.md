# Design: Expense filters and search

Status: Approved (2026-11-15)

## Problem

The Expenses page filters by original currency with buttons for only the currencies its expenses have, and searches the raw values of every column it loads ([user-interface.md 4.1](user-interface.md#41-data-page), [5.1](user-interface.md#51-expenses)). The backend has no list of a table's original currencies and searches the description only.

## Public interface

### `ConvertedService.originalCurrencies` (`electron/services/core/converted.ts`)

```ts
/** Original currencies of every row of the table: default currencies in default order, then the others A→Z. */
originalCurrencies(): string[];
```

- No filter applies: the list is the same for every year and every filter.
- No rows: `[]`.
- Every convertible domain gets it through `ConvertedService`.

```ts
expenses.originalCurrencies(); // ['EUR', 'UAH', 'CZK', 'GBP']
```

IPC: `expenses:originalCurrencies` is added to `methods` (`electron/ipc/contract.ts`).

### Search

`ExpenseService.searchColumns` becomes `['date', 'original_amount', 'description']`, in every currency. The category name, the currencies, the converted amount, and the Mandatory and Regular flags are not searched. Search stays a partial, case-insensitive match, Cyrillic included. A number is matched as SQLite stores it as text: `1234.5`, `100.0`.

```ts
expenses.list({ search: 'кава' }); // description 'Кава з собою'
expenses.list({ search: '1234.5' }); // original_amount 1234.5
expenses.list({ search: '512.3', currency: 'UAH' }); // no match: the converted amount 512.3 is not searched
expenses.list({ search: '2025-03' }); // every expense of March 2025
```

### Repository (`electron/db/query.ts`)

Search compares `lower(CAST(column AS TEXT))`, so number columns can be searched.

`originalCurrencies` reads the existing `distinct(['original_currency'])` of the table.

## Data model

No changes.

## Module shape

- `electron/db/query.ts`: search over number columns.
- `electron/services/core/converted.ts`: `originalCurrencies`.
- `electron/services/expenses.ts`: search columns.
- `electron/ipc/contract.ts`: `originalCurrencies` for expenses.

No new domain.

## Boundaries

- [electron/README.md](../../electron/README.md): the service never touches SQL; it names its search columns.
- Docs: [docs/expenses.md](../expenses.md) "List and browse": original currencies of the table, search columns. [user-interface.md](user-interface.md) 4.1 Search: the Mandatory and Regular flags are not searched. 5.1: search skips Amount, Currency, and Original Currency; Months is a single-choice dropdown (`All`, January…December, default All) that sends the month's dates as the date range and is disabled when the year is All; Categories defaults to none selected (shows all); Original Currency shows the currencies of every expense in the table, the same for every year, and reloads them after expenses are created, edited, deleted, or imported; the roadmap item matches.
