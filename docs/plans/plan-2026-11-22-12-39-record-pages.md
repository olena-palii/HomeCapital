# Plan: Record pages

Status: Approved (2026-11-22)

## Reference

[design-2026-11-22-12-24-record-pages.md](../design/design-2026-11-22-12-24-record-pages.md)

## Release and work order

Release 8: Record Pages, branch `release-8-record-pages`, one pull request, one changelog version. Each item below is one commit.

| Phase | Items          | How                                                                                                 |
| ----- | -------------- | --------------------------------------------------------------------------------------------------- |
| A     | A1, A2, A3     | One after another on the release branch. Phase B starts only after A3 is reviewed.                  |
| B     | B1-B6          | Six agents at once, each in its own worktree from the A3 commit, each one commit on its own branch. |
| C     | merge, release | Merge B1-B6 into the release branch in that order, then the release checks.                         |

Every item is built with the `tdd` skill, behavior by behavior in the order listed, then `document-feature` where a feature doc is named. Every item ends green on `npm run typecheck`, `npm run lint`, `npm run check:circular`, `npm test`, and `npm run test:seed` when the seed changed.

## Agents and models

Agents work, think, and report in English; briefs are in English and name the files to read instead of pasting them. A report is the branch, the commit, the check results, and anything that stopped the agent, in a few lines.

| Item                 | Who           | Why                                                                  |
| -------------------- | ------------- | -------------------------------------------------------------------- |
| A1, A2, A3           | main session  | shared code every page builds on; reviewed one by one                |
| B1 Income Categories | agent, Sonnet | a copy of Categories with two fields                                 |
| B2 Incomes           | agent, Sonnet | Expenses with one foreign id field                                   |
| B3 Dividends         | agent, Sonnet | shared catalog and ticker fields, one options filter                 |
| B4 Taxes             | agent, Sonnet | shared catalog and enum fields, two filters                          |
| B5 Commissions       | agent, Sonnet | one enum field                                                       |
| B6 Balances          | agent, Opus   | its own summary, with grouping and dates up to the end of the period |
| C                    | main session  | merging and release checks                                           |

## Rules for the Phase B agents

Each agent gets its item from this plan, the design, and its user-interface.md card, and follows them literally:

- Follow the recipe of the design for its domain: the same file names, the same order of parts, `recordPage` for the page, the shared fields for the service. Copy the shape of the Expenses files (`electron/services/expenses.ts`, `src/pages/ExpensesPage.tsx`, `tests/unit/expenses/`, `tests/component/pages/ExpensesPage.test.tsx`), not their shared logic.
- Never add a migration, never change a schema file, and never change the shared parts (`services/core/`, `pages/data/`, `components/`). A missing shared behavior stops the agent: it reports what is missing and does not write a local version.
- In shared files, only add the lines of its own domain, at the place given here, in the order Incomes, Dividends, Taxes, Commissions, Balances:
  - `electron/services/services.ts`: the service after the services of the earlier domains; its repository in the `YearService` list; `rateService.addRecordsSource(<domain>Service)`; its key in the returned object.
  - `electron/services/index.ts`: `export * from './<domain>'`.
  - `electron/ipc/contract.ts`: its `methods` entry.
  - `src/App.tsx`: its `if` block in `Page`, after Expenses.
- Does not edit `user-interface.md`, `CHANGELOG.md`, `package.json`, or other domains' files.
- Tests cover only the behaviors of its item: shared behavior is already tested through Expenses.
- Ends with one commit on its branch, message `<Domain> page`, and reports the branch.

## Behaviors to test

### A1: Record tables and catalogs

Schema of every table, the migration with the catalog rows and Unknown income category, `CatalogService`, `categories.type` removed. Also user-interface.md 5.2 without Type and `docs/categories.md`.

`tests/unit/db/migrator.test.ts`:

1. a new database has 249 countries, the broker IBKR "Interactive Brokers", and the income category Unknown with id 0, all `preloaded`.
2. a database of the previous version keeps its categories and loses only their type.

`tests/unit/catalogs/catalogs.list.test.ts`:

3. countries are listed A→Z by code.
4. countries are searched by code and by name, ignoring case.
5. `codes()` returns every code.
6. brokers list IBKR.

`tests/unit/categories/`:

7. a category is created, listed, and exported without a type.
8. an imported file with a Type column imports its categories and ignores the column.

`tests/unit/seed/seed.test.ts`, `npm run test:seed`:

9. the seed categories load without a type column.

`tests/component/pages/CategoriesPage.test.tsx`:

10. Categories shows no Type column, filter, dialog field, bulk field, or import field.

`tests/unit/ipc/handlers.test.ts`:

11. `countries.list` and `brokers.list` are reachable from the renderer.

### A2: Shared record backend

`convertibleFields`, `descriptionField`, `ConvertedService` with `duplicateKey`, `options`, `summary`, `ListSummary.count`; `CatalogCodeField`, `TickerField`; `CategoryServiceBase`; `CategoryService` and `ExpenseService` on them; `IncomeCategoryService`, wired, with IPC `incomeCategories`. Every existing expense and category test passes unchanged.

`tests/unit/income-categories/`:

12. tracer: an income category is created, listed A→Z, and exported.
13. a name is required, up to 100 characters, and unique ignoring case ("Duplicate entry").
14. Unknown is not listed, not matched by any filter or selection, and cannot be updated or deleted.
15. no income category can take the name Unknown.
16. `choices()` returns every income category by name, then Unknown.
17. import reads Name and Color; a name already stored is a duplicate.
18. batch update changes the color of the selected income categories.

`tests/unit/expenses/expenses.totals.test.ts`:

19. the summary of expenses has no `count`.

### A3: Shared record page

`src/pages/data/records.tsx`, `TotalBlock.noun`, `DataPage` with `summary.count`, `ExpensesPage` on `recordPage`, the menu item `data/income-categories` (placeholder), user-interface.md 3.3, 4.1 Total, cards 5.4-5.9, and Release 8 in the roadmap. Every existing ExpensesPage test passes unchanged.

`tests/unit/renderer/records.test.ts`:

20. `catalogOptions` lists the used codes first, then the others, each A→Z by code, each with its name as description.
21. `catalogOptions` with no used codes lists every code A→Z.
22. `enumOptions` lists the values in their order with their labels.

`tests/component/data/TotalBlock.test.tsx`:

23. with the noun "balance" the scope line reads "3 balances" and the warning "1 balance could not be converted to EUR and is not included in the total."

`tests/component/pages/DataPage.test.tsx`:

24. a summary with `count` shows that count in the scope line, not the number of matching rows.

`tests/component/layout/App.test.tsx`:

25. EARNINGS shows Categories after Incomes; it opens the page titled "Income Categories".

`tests/component/gallery.test.tsx`:

26. the gallery shows a total block with a noun.

### B1: Income Categories page

`src/pages/IncomeCategoriesPage.tsx`, its route; `docs/income-categories.md`.

`tests/component/pages/IncomeCategoriesPage.test.tsx`:

27. shows the title "Income Categories" and the columns Color and Name, sorted by Name A→Z, with no filters and no total.
28. Add opens with `#2563eb` and an empty name; Save sends both.
29. Bulk Update offers Color only.
30. Cannot Delete reads "Cannot delete 1 income category: Salary. Categories with related incomes cannot be deleted. Please delete or reassign the incomes first."
31. the import wizard offers Name (required) and Color.
32. Export CSV saves `income-categories-{today}.csv`.

`tests/unit/income-categories/`:

33. an income category with incomes cannot be deleted and is reported by name.

### B2: Incomes

`electron/services/incomes.ts`, wiring, IPC, `src/pages/IncomesPage.tsx`, route; `docs/incomes.md`.

`tests/unit/incomes/`:

34. tracer: an income is created, listed in EUR with its converted amount and the summary, and exported.
35. the category is required and must exist.
36. import with an unknown category name creates the income category; a blank category gives Unknown.
37. importing the same file twice adds nothing the second time.
38. search finds an income by date, original amount, and description, not by category.
39. the Categories filter limits incomes to the chosen ids.
40. batch update changes date, original currency, category, and description; not the amount.
41. incomes join the year list and the rate sync.

`tests/component/pages/IncomesPage.test.tsx`:

42. shows "Total incomes" and the columns Date, Amount, Currency, Category, Description.
43. the Categories filter lists every income category A→Z and sends the chosen ids as numbers.
44. Add opens with no category; the Category field lists `incomeCategories.choices()`; Save sends the id as a number.
45. Bulk Update offers Date, Currency, Category, Description; Category starts at the first category.
46. the import wizard requires Date, Original Amount, Original Currency, and offers Category and Description.
47. Export CSV saves `incomes-{year}-{today}.csv`.

### B3: Dividends

`electron/services/dividends.ts`, wiring, IPC, `src/pages/DividendsPage.tsx`, route; `docs/dividends.md`.

`tests/unit/dividends/`:

48. tracer: a dividend is created, listed in EUR with the summary, and exported.
49. the broker is required; `ibkr` is stored as IBKR; an unknown broker fails with "Unknown broker: XYZ".
50. the stock is required; `brk.b` is stored as BRK.B; VOW3.DE and RDS-A are accepted; "BRK B" fails with "Invalid stock: BRK B. Expected format: AAPL".
51. importing the same file twice adds nothing the second time.
52. search finds a dividend by stock.
53. `options('stock')` and `options('broker')` list the values of every dividend A→Z; `options('description')` is empty.
54. the Stocks filter limits dividends to the chosen stocks.
55. batch update changes date, broker, stock, original currency, and description.

`tests/component/pages/DividendsPage.test.tsx`:

56. shows "Total dividends" and the columns Date, Broker, Stock, Amount, Currency, Description.
57. the Stocks filter lists `options('stock')` and sends the chosen stocks.
58. Add opens with IBKR and an empty stock; the Broker field lists the used brokers first.
59. Bulk Update offers Date, Broker, Stock, Currency, Description.
60. the import wizard requires Date, Original Amount, Original Currency, Broker, Stock, and offers Description.
61. Export CSV saves `dividends-{year}-{today}.csv`.

### B4: Taxes

`electron/services/taxes.ts`, wiring, IPC, `src/pages/TaxesPage.tsx`, route; `docs/taxes.md`.

`tests/unit/taxes/`:

62. tracer: a tax is created, listed in EUR with the summary, and exported.
63. a tax without a country is stored with none; `de` is stored as DE; an unknown country fails with "Unknown country: XX".
64. a tax without a type is stored as `other`; an unknown type fails with the list of types.
65. import reads `Taxes` and `MILITARY` as their types and a blank type as `other`.
66. importing the same file twice adds nothing the second time.
67. search finds a tax by country.
68. the Countries and Type filters limit taxes to the chosen values.
69. `options('country')` lists the countries of every tax A→Z.
70. batch update changes date, original currency, country, type, and description.

`tests/component/pages/TaxesPage.test.tsx`:

71. shows "Total taxes" and the columns Date, Amount, Currency, Country, Type, Description; Type shows its label.
72. the Countries filter lists the used countries with their names; the Type filter offers Tax, Social, Medical, Military, Other.
73. Add opens with no country and Other; the Country field lists "No country", then the used countries, then the others.
74. Bulk Update offers Date, Currency, Country, Type, Description.
75. the import wizard requires Date, Original Amount, Original Currency, and offers Country, Type, and Description.
76. Export CSV saves `taxes-{year}-{today}.csv`.

### B5: Commissions

`electron/services/commissions.ts`, wiring, IPC, `src/pages/CommissionsPage.tsx`, route; `docs/commissions.md`.

`tests/unit/commissions/`:

77. tracer: a commission is created, listed in EUR with the summary, and exported.
78. a commission without a type is stored as `other`; import reads `atm` and `ATMs` as ATM.
79. importing the same file twice adds nothing the second time.
80. the Type filter limits commissions to the chosen types.
81. batch update changes date, original currency, type, and description.

`tests/component/pages/CommissionsPage.test.tsx`:

82. shows "Total commissions" and the columns Date, Amount, Currency, Type, Description; Type shows its label.
83. the Type filter offers ATM, Investment, Banking, Other.
84. Add opens with Other; Bulk Update offers Date, Currency, Type, Description.
85. the import wizard requires Date, Original Amount, Original Currency, and offers Type and Description.
86. Export CSV saves `commissions-{year}-{today}.csv`.

### B6: Balances

`electron/services/balances.ts` with its `summary`, wiring, IPC, `src/pages/BalancesPage.tsx`, route; `docs/balances.md`.

`tests/unit/balances/`:

87. tracer: a balance is created, listed in EUR with the summary, and exported.
88. the name is required and up to 100 characters.
89. the summary of a year adds the latest balance of every name up to December 31, from that year or before: 1,700 for 2024 in the design's example.
90. the summary of All adds the latest balance of every name.
91. the summary of a month adds the latest balances up to its last day.
92. names are grouped ignoring case and surrounding spaces.
93. of two balances of a name on the same date, the one added last counts.
94. a latest balance without a rate counts as unconverted and adds 0; `count` is the number of names.
95. the summary follows the Names, Cash, and Original Currency filters and the search.
96. importing the same file twice adds nothing the second time.
97. `options('name')` lists the names of every balance A→Z.
98. batch update changes date, name, original currency, cash, and description.

`tests/component/pages/BalancesPage.test.tsx`:

99. shows "Total balance" with "N balances" and the columns Date, Name, Amount, Currency, Cash, Description.
100. the Names filter lists `options('name')`; Cash sends `yes` / `no`.
101. Add opens with an empty name and Cash unchecked; Save sends both.
102. Bulk Update offers Date, Name, Currency, Cash, Description.
103. the import wizard requires Date, Original Amount, Original Currency, Name, and offers Cash and Description.
104. Export CSV saves `balances-{year}-{today}.csv`.

### C: Merge and release

- Merge B1-B6 into `release-8-record-pages` in order; in the shared files keep every domain's lines in the order of the rules above.
- Tick the Release 8 items in the roadmap.
- `update-changelog` with one version for the release.
- Every check of the work order on the merged branch, and `npm run test:e2e`.

## Out of scope

- Reports and comparisons of incomes, dividends, taxes, commissions, and balances.
- Investments and Stock Prices.
- A Broker filter, and a page or editing for countries and brokers.
