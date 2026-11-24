# Plan: Record Details

Status: Approved (2026-11-24)

## Reference

[design-2026-11-24-01-45-record-details.md](../design/design-2026-11-24-01-45-record-details.md)

## Release and work order

Part of the release Accounts (branch `accounts`, version 0.21.0), after the accounts work.

1. Relations. `relations` of the four services, the delete messages, and the IPC, with the `tdd` skill.
2. Panel. The details panel as a data component, the row click of the table, shown in the gallery.
3. Pages. The panel on the four pages, the relation links, and pages opened with filters from `App`.
4. Docs. Feature docs (`document-feature`) and the user-interface.md parts of the design.

Every commit ends green on `npm run typecheck`, `npm run lint`, `npm run check:circular`, `npm test`, and
`npm run test:seed`.

## Behaviors to test

Step 1: relations.

1. the relations of an account are its balances of every year with their original currencies A→Z, and nothing for an
   account without balances or an unknown id → `tests/unit/accounts/accounts.references.test.ts`.
2. the relations of an institution are its accounts, then its dividends, each only when it has any, without
   currencies → `tests/unit/institutions/institutions.references.test.ts`.
3. the relations of a category are its expenses with their original currencies →
   `tests/unit/categories/categories.references.test.ts`.
4. the relations of an income category are its incomes with their original currencies →
   `tests/unit/income-categories/income-categories.references.test.ts`.
5. an account with balances is kept with `Accounts with related records cannot be deleted.` →
   `tests/unit/accounts/accounts.references.test.ts` (existing test, changed).
6. an institution with accounts or dividends is kept with `Institutions with related records cannot be deleted.` →
   `tests/unit/institutions/institutions.references.test.ts` (existing test, changed).
7. `relations` is exposed for accounts, institutions, categories, and income categories →
   `tests/unit/ipc/handlers.test.ts` (existing test, extended).

Step 2: panel.

8. the panel shows its title, a Close button, every detail as a label and a value, an Edit button, and one link per
   relation with its count, plural, and currencies → `tests/component/data/DetailsPanel.test.tsx`.
9. the panel shows `No relations` when the row has none → `tests/component/data/DetailsPanel.test.tsx`.
10. X and Esc close the panel; Edit and a relation link call their handlers →
    `tests/component/data/DetailsPanel.test.tsx`.
11. a click on a row calls the row click handler and marks the open row; a click on its checkbox or buttons, or one
    that ends a text selection, does not → `tests/component/data/DataTable.test.tsx`.
12. a click on a row counts at once, Enter or Space on a focused row counts too, and a double click opens nothing →
    `tests/component/data/DataTable.test.tsx`.

Step 3: pages.

13. a page with details opens the panel on a row click with every column, hidden ones too, and the relations of the
    row; a click on another row shows that row → `tests/component/pages/DataPage.test.tsx`.
14. the panel reloads its row and relations after an edit, and closes when its row is deleted →
    `tests/component/pages/DataPage.test.tsx`.
15. Edit in the panel opens the Edit dialog of the row → `tests/component/pages/DataPage.test.tsx`.
16. the Accounts panel is titled Account Details and its balances link asks for Balances filtered by the account →
    `tests/component/pages/AccountsPage.test.tsx`.
17. the Banks & Brokers panel is titled Institution Details and links to Accounts by the institution and to Dividends
    by the broker → `tests/component/pages/InstitutionsPage.test.tsx`.
18. the Expense Categories panel is titled Category Details and links to Expenses by the category →
    `tests/component/pages/CategoriesPage.test.tsx`.
19. the Income Categories panel is titled Category Details and links to Incomes by the category →
    `tests/component/pages/IncomeCategoriesPage.test.tsx`.
20. a relation link opens its page with the filter applied and the filter panel open, and switches the year to All
    on a page that follows the year → `tests/component/layout/App.test.tsx`.
21. opening a page from the menu after a relation link shows it without the filter →
    `tests/component/layout/App.test.tsx`.
22. the links of the Expenses report still open Expenses with their filters and the Back button →
    `tests/component/layout/App.test.tsx` (existing tests, unchanged).
23. a page opened by a relation link has a Back button to the page of the link, which returns to it as it was, and
    the button goes after a write or a click in the menu, with the kept page → `tests/component/layout/App.test.tsx`.
24. a column can show something else in the panel than in its cell, or stay out of it for a row; a flag has Yes or
    No after its icon → `tests/component/pages/DataPage.test.tsx`, `tests/component/pages/CategoriesPage.test.tsx`.
25. Institution Details names the kind after its icon, and Account Details of an account of Cash has no Number →
    `tests/component/pages/InstitutionsPage.test.tsx`, `tests/component/pages/AccountsPage.test.tsx`.
26. every page has the panel, titled by its record name, without Related Records when nothing can point at its
    records; the values follow the order of the dialog fields, and a value the dialog hides for the record is left
    out → `tests/component/pages/DataPage.test.tsx`, `tests/component/pages/ExpensesPage.test.tsx`.
27. the Edit and Delete buttons of a row show their names as tooltips →
    `tests/component/data/DataTable.test.tsx`.
28. an amount and its currency are the original ones in the panel, under their own names →
    `tests/component/pages/DataPage.test.tsx`.
29. Up and Down move the focus between rows, and with a row active make the previous or next row the active one; a
    focused row shows its ring over every cell → `tests/component/data/DataTable.test.tsx`.
30. with the panel open, Right and Left open the next and the previous page with the details of its first record →
    `tests/component/pages/DataPage.test.tsx`.

## Out of scope

- A details panel on Currencies.
- A new delete message for categories.
- Capitalized types in the exports of Taxes and Commissions.
