# Plan: Expenses page

Status: Approved (2026-11-21)

## Reference

[design-2026-11-21-04-40-expenses-page.md](../design/design-2026-11-21-04-40-expenses-page.md)

## Behaviors to test

App, `tests/component/layout/App.test.tsx`:

1. Data → Expenses shows the Expenses page and asks `expenses.list` with the header's year and currency.
2. changing the year or the currency in the header lists the expenses again with the new values.
3. after a write on Expenses the header's year list loads again.
4. clicking the warning of the total block opens Data → Currencies.

`ExpensesPage`, `tests/component/pages/ExpensesPage.test.tsx`:

5. shows the title, the total "Total expenses", and the columns Date, Amount, Currency, Original Amount, Original Currency, Category, Mandatory, Regular, Description.
6. first asks for the selected year as `date_from` / `date_to`, no filters, Date descending, page 1 of 10.
7. with All, the request has no date range.
8. clicking Category sorts by `category_id`.
9. the Category column is at least 160px wide.
10. an unconverted expense shows empty Amount and Currency cells and its original amount and currency.
11. the Months filter of a selected year sends that month's date range.
12. the Months filter is hidden with All, and switching to All resets it.
13. the Categories filter lists every category A→Z and sends the chosen ids as numbers.
14. Mandatory and Regular filters send `yes` / `no`.
15. the Original Currency filter lists the original currencies of every expense and sends the chosen ones.
16. Add opens with today, an empty amount, EUR, no category, both flags unchecked, and an empty description.
    16a. Add shows Amount and Currency in one row, and Mandatory and Regular in one row; every other field has a row of its own.
17. the Currency field lists every currency, the default ones first in default order, then A→Z.
18. choosing a category copies its Mandatory and Regular into the checkboxes, which can still be changed.
19. Save sends the amount and the category id as numbers and an empty description as `null`.
20. a save error of a field shows under that field.
21. Edit opens with the row's values: the amount as text, the category chosen, the description.
22. Bulk Update offers Date, Currency, Category, Mandatory, Regular, and Description; Category starts at the first category.
23. Bulk Update of Category leaves Mandatory and Regular as they are.
24. Bulk Update sends the category id as a number.
25. the import wizard maps a file exported from Expenses: Original Amount and Original Currency, not Amount and Currency.
26. the import wizard maps Amount and Currency of a file from another app to Original Amount and Original Currency.
27. Export CSV saves `expenses-{year}-{today}.csv`.
28. after an import the categories and the original currencies load again.
    28a. Cannot Delete names a kept expense by its date, original amount, and original currency.

`RecordDialog`, `tests/component/data/RecordDialog.test.tsx`:

29a. neighbouring fields with the same `row` share one row, each half its width; the others have a row of their own.

Backend, `tests/unit/expenses/expenses.crud.test.ts`:

30. a description of 500 characters is saved; one of 501 fails with "Description must be 500 characters or less".

Gallery, `tests/component/gallery.test.tsx`:

31. Add / Edit of the gallery has two fields in one row.

Spec:

32. user-interface.md 5.1: Months hidden with All, the Currency options, the import alias sentence; the roadmap item "Expenses page" done (no test; doc change in the same commit).

## Out of scope

- Reloading data pages after a background conversion (`onDataChanged`), Release 5.
- The other converted pages (Incomes, Taxes, Commissions).
- A cross rate marker in the Amount cells.
