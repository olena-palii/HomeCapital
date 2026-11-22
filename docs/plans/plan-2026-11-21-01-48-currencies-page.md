# Plan: Currencies page

Status: Approved (2026-11-21)

## Reference

[design-2026-11-21-01-48-currencies-page.md](../design/design-2026-11-21-01-48-currencies-page.md)

## Behaviors to test

Tracer through `CurrenciesPage`, `tests/component/pages/CurrenciesPage.test.tsx`, with `installFakeApi` stubbing `currencies.list`:

1. the page shows the title "Currencies" and a table "Currencies" with the rows `currencies.list` returns, in the order it returns them.

Backend, `tests/unit/currencies/`:

2. `list` returns `defaultCount`, the number of default currencies.
3. `defaultCount` counts every default currency when a search or a page shows only some of them.

Table:

4. the columns are Default, Order, Code, Name, and Symbol, in that order; no header is sortable and there is no checkbox or edit column.
5. the first request is `{ search: '', page: 1, size: 100 }`, with no `sortBy` and no filters.
6. a default currency shows a pressed star "Remove from default currencies" and the buttons "Move up" and "Move down"; another currency shows an unpressed star "Add to default currencies" and no order buttons.
7. Move up is disabled for the currency with priority 1, and Move down for the one whose priority is `defaultCount`.
8. the star of the only default currency is disabled when `defaultCount` is 1.
9. search, Columns, and pagination work as on Categories: the search text goes into the request on page 1; an unticked column is hidden; Next asks for page 2.

Changes:

10. Move up calls `currencies.moveUp` with the row's id, then loads the table again.
11. Move down calls `currencies.moveDown` with the row's id, then loads the table again.
12. a pressed star calls `currencies.unfavorite` with the row's id at once, without a dialog, then loads the table again.
13. while a change runs, every star and order button is disabled, and no row moves before the backend answers.
14. when the change returns `ok: false`, the alert dialog "Could not Update Currencies" shows the messages of the issues one per line; OK closes it; the table loads again.
15. when the change rejects, the same dialog shows the error message.

Add to Default Currencies:

16. an unpressed star opens "Add to Default Currencies" with the text naming the code; Cancel closes it without calling `favorite`.
17. Add calls `currencies.favorite` with the row's id, closes the dialog, and loads the table again.
18. while `favorite` runs, Add and Cancel are disabled and Esc does not close the dialog.
19. when `favorite` fails, the dialog closes and "Could not Update Currencies" shows the message.

Header, `tests/component/layout/App.test.tsx`:

20. after a move on Currencies, the header currency list shows the new order.
21. after removing the selected header currency from the defaults, the header selects the first enabled default currency.
22. after adding a currency, it appears at the end of the header list.
23. the year filter is shown on Currencies, and changing it does not ask `currencies.list` again.
24. leaving Currencies and opening it again starts with the default search, columns, page, and 100 rows per page.

Shared data page, `tests/component/pages/CategoriesPage.test.tsx` stays green unchanged:

25. Categories still asks for `size: 10` on its first request.

Components, `tests/component/data/DataTable.test.tsx`, `tests/component/base/Button.test.tsx`:

26. `DataTable` without `selection` has no checkbox column and no header checkbox.
27. `DataTable` without `onEdit` has no edit column, and a double-click on a row does nothing.
28. a column with `render` shows what `render` returns for each row; the Columns dropdown lists it and can hide it.
29. `RowIconButton` with `pressed` has `aria-pressed="true"` and a filled `primary` icon; without it, the icon is `text-faint` and not filled.
30. the gallery shows the table without selection and edit with a `render` column, and the pressed row icon button.

Docs in the same commit: the `user-interface.md` changes of the design (5.3 error dialog, 2.3 alert dialog list, row icon button), and the roadmap box of "Currencies page" ticked.

## Out of scope

- Status column, Sync rates, turning icons while syncing, Sync Failed, reload of data pages after a sync (next item of Release 5).
- Sorting by a column header.
- Filters, row selection, editing, Add, Import CSV, and Export CSV on Currencies.
