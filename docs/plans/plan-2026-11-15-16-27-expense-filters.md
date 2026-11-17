# Plan: Expense filters and search

Status: Approved (2026-11-15)

## Reference

[design-2026-11-15-16-27-expense-filters.md](../design/design-2026-11-15-16-27-expense-filters.md)

## Behaviors to test

Original currencies live in `ConvertedService`, so a new convertible domain gets them without service changes. Services from `createServices(memoryDb(), fakeClient, now)`.

Search (`tests/unit/expenses/expenses.list.test.ts`):

1. search matches the original amount as stored (`1234.5`, `100`).
2. search matches part of the date (`2025-03`).
3. search matches the description case-insensitively in Cyrillic.
4. search does not match the original currency or the currency.
5. search does not match the converted amount, in a default currency and without one.
6. search does not match the Mandatory and Regular flags.

Original currencies (`tests/unit/expenses/expenses.original-currencies.test.ts`):

7. returns the original currencies of every expense, of every year.
8. returns default currencies in default order, then the others A→Z.
9. returns each currency once.
10. returns an empty list when there are no expenses.

IPC (`tests/unit/ipc/`):

11. `expenses:originalCurrencies` is reachable from the renderer.

## Also in this commit

- Docs: `docs/expenses.md` "List and browse" (original currencies, search columns); `docs/design/user-interface.md` 4.1 Search (flags not searched), 5.1 search without amounts and currencies, Months, Categories, and Original Currency filters, and the roadmap item.

## Out of scope

- Months filter in the backend: the interface sends the month's dates as the date range.
- Sort and search by category, and the alphabetical sort of text columns: the next roadmap item.
- The filter panel in the interface: Release 4.
