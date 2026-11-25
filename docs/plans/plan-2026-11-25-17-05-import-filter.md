# Plan: Import Filter

Status: Approved (2026-11-25)

## Reference

[design-2026-11-25-16-51-import-filter.md](../design/design-2026-11-25-16-51-import-filter.md)

## Behaviors to test

Filtering rows, `tests/unit/renderer/csv/filter.test.ts`:

1. `filterRows` with `as-is` and no filters returns every row, header first, with `kept` and `total` the number of
   data rows.
2. `negative` keeps the rows whose amount starts with `-` and removes the minus.
3. an amount that starts with `−` (U+2212), or with spaces before the minus, is negative; `(125.50)` and `125.50-`
   are not.
4. `positive` keeps the amounts greater than 0, `non-negative` those and the zero ones, with the sign kept.
5. `non-positive` keeps the negative and the zero amounts and removes the minus; `-0.00` is zero.
6. `absolute` keeps every row and removes the minus.
7. an amount cell with no digit (blank, text) passes every amount rule unchanged.
8. without `amountColumn` the amount rule is not applied.
9. `one-of` keeps the rows whose cell, trimmed, is one of the values; `not-one-of` keeps the others; a blank cell is
   the value `''`.
10. `contains` keeps the rows whose cell contains the text, ignoring case, with the text trimmed; `not-contains`
    keeps the others.
11. a filter with no values, or with a blank text, is not applied.
12. a row is kept only when it passes the amount rule and every filter.
13. `distinctValues` gives the trimmed values of a column once each, in file order, a blank one as `''`.
14. `distinctValues` gives `null` for a column with more than 50 distinct values, and the values for one with
    exactly 50.

Wizard, `tests/component/data/ImportWizard.test.tsx`:

15. Next on Map opens Filter: the indicator reads Upload, Map, Filter, Confirm, Result with Filter current; Next
    there opens Confirm, and Back returns to Map.
16. Filter shows the Amount dropdown, `As is` at first, with the six rules, when the amount field is mapped to a
    column; not when the wizard has no amount field, or the field is not imported or has a value set by hand.
17. `Only negative` imports only the rows with a negative amount, without the minus.
18. Add filter adds a line with the first column, `is one of`, and a multi-select of the values of the column, a
    blank one as `(blank)`; the chosen values limit the imported rows.
19. a column with more than 50 distinct values offers only `contains` and `does not contain`, with a text field; the
    phrase limits the imported rows.
20. changing the column of a filter to one that does not allow its condition changes the condition to `contains` and
    clears the value.
21. the remove button of a filter line removes the filter.
22. the count line reads `2 of 3 rows will be imported` and follows every change.
23. Next with no row to import stays on Filter and shows the error `No rows match the filters`.
24. Confirm previews the first 5 rows that pass, with the sign handled, and shows the count line.
25. while the import runs, the number of rows is the number sent.
26. Result shows `1 row filtered out` after the counts when rows were left out, and no such line when none were.
27. Back from Confirm to Filter and from Filter to Map keeps the mapping, the Amount rule, and the filters.
28. a new separator on Map clears the Amount rule and the filters.

The existing wizard tests that go from Map to Confirm get one more Next; their assertions do not change.

Dialog, `tests/component/base/Dialog.test.tsx`:

29. a `wide` dialog is 640px wide and at least 24px from every edge of a small window.
30. the import wizard is a wide dialog → `tests/component/data/ImportWizard.test.tsx`.

Page, `tests/component/pages/ExpensesPage.test.tsx`:

31. importing a file with Amount `Only negative` calls `expenses.import` with the negative rows only, without the
    minus (proves `original_amount` is the amount field).

The page tests that walk the wizard (`CategoriesPage`, `DataPage`, `ExpensesPage`) get one more Next.

Gallery, `tests/component/gallery.test.tsx`: the Import wizard section shows the indicator with five steps and the
Filter screens (no filters; with an Amount rule and filters; no rows match).

Docs in the same commits as the components: `user-interface.md` 4.5 (the Filter step, the five steps, Confirm and
Result lines), its dialog width in 1.3 and 2.3, and `csv/` in `src/README.md`.

Header row, `tests/unit/renderer/csv/read.test.ts`:

32. `readCsv` of a file with summary rows above the table gives the rows from the header row, `headerRow` in the
    settings, and the top rows of the file in `lead`.
33. a passed `headerRow` is used as it is, without detection.
34. the header row is the first of the top 20 rows with as many cells as most rows of the file; row 1 when none of
    them has; of two numbers of cells as common, the larger wins.
35. the separator is detected below summary rows: a file with comma-separated summary lines above a semicolon table
    is read with semicolons.
36. `lead` holds 20 rows at most.

Header row on Map, `tests/component/data/ImportWizard.test.tsx`:

37. Map shows Header row with the detected row selected, named by its number and its cells; the columns and the
    mapping come from that row.
38. the Header row dropdown offers the top rows that have a row after them.
39. another header row reads the file again from it and maps from scratch, dropping manual choices; the rows above
    it are not imported.
40. a new separator keeps the chosen header row.

Gallery: the Map screen shows Header row.

Docs in the same commits: `user-interface.md` 4.5 Step 2 (the Header row setting and its detection, the separator
detection).

## Out of scope

- Summary rows under the table: a filter of the Filter step leaves them out.

- Import presets per bank or broker: filters are not kept after the wizard closes.
- A choice of "and" / "or" between filters.
- Reading `(125.50)` or `125.50-` as negative amounts.
- Any change to services, IPC, the import format, or the backend rule "0 or greater".
