# Plan: Alphanumeric sort

Status: Approved (2026-11-15)

## Reference

[design-2026-11-15-23-25-alphanumeric-sort.md](../design/design-2026-11-15-23-25-alphanumeric-sort.md)

## Behaviors to test

Services from `createServices(memoryDb(), fakeClient, now)`. Names and descriptions are chosen so that the alphanumeric order differs from the byte order and from the order they were added.

Alphanumeric order (`tests/unit/categories/categories.list.test.ts`, `tests/unit/expenses/expenses.list.test.ts`):

1. category list in the default sort orders names alphanumerically ignoring case: numbers, Latin, then Cyrillic in the Ukrainian alphabet (`гора`, `ґанок`, `ель`, `єнот`, `исток`, `іній`, `Їжа`, `Яблуко`).
2. expense list sorted by description ascending follows the same order, in a default currency and without one.
3. expense list sorted by description descending follows the reverse order.
4. expense descriptions equal but for case keep the default order, newest first.
5. a Latin letter with a diacritic sorts next to its base letter (`eclair`, `éclair`, `Food`).
6. other Cyrillic letters sort among the Cyrillic letters (`ель`, `ёлка`, `єнот`; `Эскимо` before `Яблуко`).
7. numbers inside the description sort by value (`9 кг`, `10 кг`, `100 кг`; `кава`, `Кава 2`, `Кава 10`).
8. export sorted by description follows the alphanumeric order (`tests/unit/expenses/expenses.export.test.ts`).

Sort by category (`tests/unit/expenses/expenses.list.test.ts`):

9. expense list sorted by `category_id` orders expenses by category id, not by the category name, in a default currency and without one.

Unknown sort column:

10. expense list sorted by an unknown column throws an error naming the column and listing the sortable columns (`tests/unit/expenses/expenses.list.test.ts`).
11. expense list sorted by `category` throws the same error.
12. expense export sorted by an unknown column throws the same error (`tests/unit/expenses/expenses.export.test.ts`).
13. expense export without a default currency sorted by `amount` uses the default order.
14. category, currency, and rate lists sorted by an unknown column throw (`tests/unit/categories/categories.list.test.ts`, `tests/unit/currencies/currencies.list.test.ts`, `tests/unit/rates/rates.list.test.ts`).
15. every column of a listed expense row except `category` is sortable, in a default currency and without one.
16. every column of a listed category, currency, and rate row is sortable.

## Also in this commit

- Performance test (`tests/performance/expenses.large.test.ts`): expense list of 55,000 rows sorted by description returns a page of 50 in under 500 ms, in a default currency.
- Docs: `docs/expenses.md` and `docs/categories.md` (alphanumeric sort of the description and the name); `docs/expenses.md` (sort by category id); `docs/expenses.md`, `docs/categories.md`, `docs/currencies.md`, `docs/rates.md` (an unknown sort column is an error); `docs/design/user-interface.md` 5.1 (sorting by Category) and the roadmap item; `electron/README.md` (`StringField` sorts alphanumerically).

## Out of scope

- Sort and search by the category name.
- A setting for the collator's language.
- A stored sort key column: only if the performance test fails, in a new design.
