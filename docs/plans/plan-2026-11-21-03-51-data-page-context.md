# Plan: Data page context

Status: Approved (2026-11-21)

## Reference

[design-2026-11-21-03-51-data-page-context.md](../design/design-2026-11-21-03-51-data-page-context.md)

## Behaviors to test

`DataPage`, `tests/component/pages/DataPage.test.tsx` (a test config with a fake `list`, `choices`, and writes):

1. a page with a scope sends `query` of its filters, year, and currency to `list`.
2. without `query` the panel's filters go to `list` as they are.
3. a change of the year reloads the rows from page 1 and clears the selection.
4. a change of the year applies `forYear` to the filters before the rows load.
5. a change of the currency reloads the rows and keeps the selection and the page.
6. Bulk Update, Delete, and Export of "select all" send the same `query` as the table, with the year and the currency.
7. a column with `sortBy` sends it to `list`, and its header shows the sort arrow.
8. with `total`, the total block between the title and the toolbar shows the label, the summary in the scope's currency, and the count; zeros before the first answer.
9. the total block keeps its values while the next answer loads.
10. clicking the warning of the total block calls `onOpenCurrencies`.
11. without `total`, or without a scope, there is no total block.
12. each choice is loaded by its own call when the page opens, and the filter panel shows it.
13. a field of Add / Edit sees the loaded choices and the scope.
14. after add, edit, bulk update, delete, and import, every choice loads again.
15. a choice that fails to load keeps its previous value.
16. after every write a page with a scope calls `onWrite`; a page without a scope does not.
17. Edit opens with `valuesOf` of the row.
18. the import wizard names its fields by `import.labels`, falling back to the dialog labels.
19. a file with an alias header and no column of the field's name is mapped to that field in the wizard.
20. the export file of a page with a scope and a selected year is `{page}-{year}-{today}.csv`; with All, `{page}-{today}.csv`.
21. Download Duplicates and Download Errors of a page with a scope and a selected year are `{page}-duplicates-{today}.csv` and `{page}-errors-{today}.csv`.

`RecordDialog`, `tests/component/data/RecordDialog.test.tsx`:

22. `setValues` of a field changes the other fields of the patch at once.
23. `setValues` clears the errors of every patched field.

`BulkUpdateDialog`, `tests/component/data/BulkUpdateDialog.test.tsx`:

24. `setValues` of a field changes only that field's value.
25. a bulk value given as a function of the choices fills the field's input when it is ticked.
26. ticking a checkbox field and then its value checkbox moves nothing in the dialog.

`autoMap`, `tests/unit/renderer/csv/mapping.test.ts`:

27. a field with no column of its key or label is mapped from a column whose header is an alias, ignoring case.
28. a file exported from Expenses maps Original Amount and Original Currency and leaves Amount and Currency unmapped.
29. a file from another app with only Amount and Currency maps them to Original Amount and Original Currency.

`useSelection`, `tests/component/layout/useSelection.test.tsx` (new, a small component that shows the hook):

30. `reloadYears` shows the new year list.
31. a selected year no longer in the list becomes the latest one; "All" stays.
32. a failed reload keeps the list shown.

Categories, `tests/component/pages/CategoriesPage.test.tsx` and `tests/component/layout/App.test.tsx`:

33. unchanged and green: Categories gets no scope, a change of the year does not reload it, and its export file has no year.

Spec:

34. user-interface.md 4.5 names the downloads `{page}-duplicates-{today}.csv` and `{page}-errors-{today}.csv`, and the roadmap of Release 4 has the items "Data page context" and "Expenses page" (no test; doc change in the same commit).

## Out of scope

- The Expenses page: its config, columns, the category column kind, Months, the `App` wiring of `scope`, `onOpenCurrencies`, and `onWrite`, and the description limit in the backend.
- The changes to user-interface.md 5.1 (Months hidden, import aliases, the Currency options).
- Reloading data pages after a background conversion (`onDataChanged`), Release 5.
