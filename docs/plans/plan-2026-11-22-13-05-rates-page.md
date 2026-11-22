# Plan: Rates page

Status: Approved (2026-11-22)

## Reference

[design-2026-11-22-13-05-rates-page.md](../design/design-2026-11-22-13-05-rates-page.md)

## Behaviors to test

Tracer through `App`, `tests/component/layout/App.test.tsx`, with `installFakeApi` stubbing `rates.list`:

1. Data → Rates shows the title "Rates" and a table "Rates" with the rows `rates.list` returns.

Backend, `tests/unit/rates/`:

2. `currencies` returns every currency with a stored rate, from either column, each once: default currencies in default order, then the others A→Z.
3. `currencies` returns an empty list when no rate is stored.
4. `list` search matches part of the date, so `2026-03` finds only the rates of March 2026.
5. `export` writes the origin column as Entered, Fetched, Imported, or Preloaded, one per source.
6. `export` writes the other columns as before, so an export of date, from_currency, to_currency, and rate still imports back as is.

Format, `tests/unit/renderer/`:

7. `formatRate` keeps up to six decimals and drops trailing zeros: `48.9` → `48.9`, `0.02044872` → `0.020449`, `41` → `41`.
8. `formatRate` groups thousands: `1234.5` → `1,234.5`.

Component, `tests/component/data/DataTable.test.tsx`:

9. a `rate` column shows its values through `formatRate`, right-aligned in Numeric style, with the sort arrow before the header text.
10. the gallery sample table has a rate column.

Page, `tests/component/pages/RatesPage.test.tsx`:

11. the columns are Date, From, To, Rate, and Source, in that order, every one sortable; Source shows Entered for `manual`, and Fetched, Imported, Preloaded for the others.
12. the first request sorts by date, newest first, with `date_from` and `date_to` of the selected year; with All it has no date range.
13. the search text goes into the request on page 1.
14. the From and To filters list `rates.currencies()` in its order; choosing codes sends them as `from_currency` and `to_currency`; Reset clears them.
15. the From and To filters are not shown while `rates.currencies()` is empty.
16. Add opens "Add Rate" with Date yesterday, From and To in one row set to the first and second default currency, and an empty Rate with the placeholder `0.00`.
17. with one default currency, To starts empty.
18. Save sends `{ date, from_currency, to_currency, rate }` with the rate as a number to `rates.create`, then loads the table and `rates.currencies()` again and calls `onWrite`.
19. an empty Rate goes as `null`, and the backend's "Rate is required" shows under Rate.
20. the backend's same-currency error shows under To, and "Duplicate entry" of an edit shows in the message box.
21. Edit opens "Edit Rate" with the row's values and sends them to `rates.update` with the row's id.
22. selecting rows shows the selection bar with Delete and without Update.
23. Delete asks "Confirm Deletion" and sends the selection to `rates.batchDelete`; after it the selection is cleared.
24. Export CSV asks `rates.export` for the shown columns and saves `rates-{year}-{today}.csv`, or `rates-{today}.csv` with All.
25. the import wizard lists Date, From, To, and Rate as required fields with no optional ones, and maps the headers `Base` and `Quote` to From and To, and `From Currency` and `To Currency` too.
26. a data-changed event keeps the rows and shows the refresh pill; Refresh loads the rows and `rates.currencies()` again and hides it.
27. a data-changed event that arrives during the page's own Add leaves no pill after the table loads again.

Header and expenses, `tests/component/layout/App.test.tsx` and `tests/component/pages/ExpensesPage.test.tsx`:

28. after a write on Rates, the header loads the default currencies and the sync status again, and does not ask for the year list.
29. changing the header year on Rates asks for the new year's range.
30. the Expenses Original Currency field still lists every currency, the default ones first in default order, then A→Z (green unchanged after the move to `currencyChoices`).

Searchable currency filters and source filter:

Backend, `tests/unit/rates/rates.list.test.ts`:

31. `list` with `origin: ['manual', 'imported']` returns only the entered and imported rates.
32. `list` with an empty `origin`, or with only values that are not sources, returns every rate.
33. `batchDelete` and `export` of a filter with `origin` reach only the rates of those sources.

Component, `tests/component/base/SearchMultiSelect.test.tsx`:

34. the trigger shows the placeholder, then the one chosen label, then "{N} selected", then the all label, like `MultiSelect`.
35. the list shows each option with its description after the label, and a click toggles it.
36. typing in the search hides the options whose label and description do not match, ignoring case; chosen ones stay chosen.
37. Select all is shown only while the search is empty, and chooses every option.
38. a search that matches nothing shows "No matches".
39. the gallery shows `SearchMultiSelect` closed, open with descriptions, and with some chosen.

Page, `tests/component/pages/RatesPage.test.tsx`:

40. the From filter lists each currency of `rates.currencies()` with its name; searching "zloty" leaves PLN only.
41. the Source filter offers Entered, Fetched, Imported, and Preloaded; choosing Entered and Imported sends `origin: ['manual', 'imported']`; Reset clears it.
42. the first request carries `origin: []`.

Docs in the same commit: the `user-interface.md` changes of the design (1.4 Rate row, 5.4 Rates, roadmap without numbers with Done and Planned, Rates release with the Rates page box ticked), and the `rates.md` changes (search by date, currencies with stored rates, exported source, source filter); 2.1 Multi-select Dropdown with the search variant; 5.4 filters as multi-select dropdowns with search and a Source toggle group.

## Out of scope

- A Months filter on Rates.
- Bulk update of rates.
- Changes to the Confirm Deletion text.
- Renumbering references to releases in older design and plan docs.
- The changelog entry and version bump (when the release ships).
