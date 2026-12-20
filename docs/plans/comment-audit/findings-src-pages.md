# Comment audit: src-pages (src/pages/, src/gallery/)

How it was done: each comment was pulled out with its following code line (a JSDoc block, a run of `//` lines, or a run of
adjacent `{/* */}` lines counts as one comment), and the dense files and every suspect were read in context.
Per-file A and B are exact. The split of C-refactor / C-keep / D within a file is an estimate (about +-15%). Directive
lines are listed under Directives and are not counted in the table. Scope: 140 files, about 41.5k lines. There are no
trailing (end-of-line) comments in these folders.

## Counts

| file | A | B | C (refactor) | C-keep | D | total comments |
|---|---|---|---|---|---|---|
| src/pages/AccountsPage.tsx | 1 | 0 | 6 | 10 | 14 | 31 |
| src/pages/BalancesPage.tsx | 0 | 0 | 4 | 8 | 11 | 23 |
| src/pages/CapitalReportPage.tsx | 0 | 0 | 1 | 1 | 3 | 5 |
| src/pages/CardsPage.tsx | 1 | 0 | 2 | 6 | 8 | 17 |
| src/pages/CashFlowReportPage.tsx | 0 | 0 | 1 | 2 | 8 | 11 |
| src/pages/CategoriesPage.tsx | 1 | 0 | 1 | 4 | 3 | 9 |
| src/pages/ClassificationRulesPage.tsx | 1 | 0 | 4 | 15 | 20 | 40 |
| src/pages/CommissionsPage.tsx | 1 | 0 | 4 | 17 | 13 | 35 |
| src/pages/CryptoCurrenciesPage.tsx | 1 | 0 | 1 | 6 | 4 | 12 |
| src/pages/CryptoInvestmentsPage.tsx | 2 | 0 | 3 | 13 | 13 | 31 |
| src/pages/CurrenciesPage.tsx | 1 | 0 | 6 | 14 | 18 | 39 |
| src/pages/DebtsPage.tsx | 1 | 0 | 2 | 9 | 10 | 22 |
| src/pages/DebtsReportPage.tsx | 0 | 0 | 1 | 2 | 5 | 8 |
| src/pages/DividendsPage.tsx | 2 | 0 | 3 | 12 | 12 | 29 |
| src/pages/ExpensesPage.tsx | 3 | 0 | 1 | 8 | 9 | 21 |
| src/pages/ExpensesReportPage.tsx | 0 | 0 | 2 | 5 | 13 | 20 |
| src/pages/IncomeCategoriesPage.tsx | 1 | 0 | 2 | 8 | 7 | 18 |
| src/pages/IncomeCategoryTaxesDialog.tsx | 1 | 0 | 1 | 5 | 3 | 10 |
| src/pages/IncomesPage.tsx | 3 | 0 | 1 | 7 | 9 | 20 |
| src/pages/IncomesReportPage.tsx | 0 | 0 | 2 | 3 | 13 | 18 |
| src/pages/InstitutionsPage.tsx | 1 | 0 | 1 | 5 | 4 | 11 |
| src/pages/InvestmentsPage.tsx | 2 | 0 | 3 | 15 | 17 | 37 |
| src/pages/InvestmentsReportPage.tsx | 0 | 0 | 2 | 5 | 8 | 15 |
| src/pages/RatesPage.tsx | 3 | 0 | 3 | 8 | 12 | 26 |
| src/pages/ReconciliationPage.tsx | 1 | 0 | 12 | 45 | 33 | 91 |
| src/pages/StatementFormatsPage.tsx | 0 | 0 | 2 | 6 | 8 | 16 |
| src/pages/StatementsPage.tsx | 0 | 0 | 1 | 8 | 7 | 16 |
| src/pages/StockPricesPage.tsx | 3 | 0 | 3 | 6 | 12 | 24 |
| src/pages/StocksPage.tsx | 1 | 0 | 3 | 13 | 13 | 30 |
| src/pages/TaxesFeesReportPage.tsx | 0 | 0 | 1 | 1 | 11 | 13 |
| src/pages/TaxesPage.tsx | 1 | 0 | 5 | 20 | 21 | 47 |
| src/pages/TransactionsPage.tsx | 0 | 0 | 8 | 39 | 40 | 87 |
| src/pages/TransfersPage.tsx | 1 | 0 | 4 | 24 | 22 | 51 |
| src/pages/YearComparisonPage.tsx | 0 | 0 | 2 | 6 | 8 | 16 |
| src/pages/accounts/AccountLabel.tsx | 0 | 0 | 0 | 4 | 3 | 7 |
| src/pages/accounts/KindIcon.tsx | 0 | 0 | 0 | 0 | 1 | 1 |
| src/pages/accounts/StartBalancesField.tsx | 0 | 0 | 0 | 3 | 4 | 7 |
| src/pages/accounts/accountFilters.tsx | 0 | 0 | 1 | 1 | 3 | 5 |
| src/pages/accounts/accountOption.tsx | 0 | 0 | 0 | 1 | 0 | 1 |
| src/pages/accounts/accountParts.ts | 0 | 0 | 1 | 0 | 0 | 1 |
| src/pages/accounts/accounts.ts | 0 | 0 | 0 | 5 | 9 | 14 |
| src/pages/accounts/institutions.ts | 0 | 0 | 0 | 1 | 4 | 5 |
| src/pages/accounts/offeredAccounts.ts | 0 | 0 | 0 | 2 | 4 | 6 |
| src/pages/accounts/recordAccount.tsx | 0 | 0 | 4 | 11 | 13 | 28 |
| src/pages/accounts/start-balances.ts | 1 | 0 | 0 | 1 | 3 | 5 |
| src/pages/balances/AddWrittenBalanceDialog.tsx | 0 | 0 | 0 | 2 | 4 | 6 |
| src/pages/balances/BalanceCheckDetailsPanel.tsx | 0 | 0 | 0 | 1 | 4 | 5 |
| src/pages/balances/CoverageGapMark.tsx | 0 | 0 | 0 | 1 | 5 | 6 |
| src/pages/balances/CoverageSection.tsx | 0 | 0 | 0 | 1 | 4 | 5 |
| src/pages/balances/WrittenBalancesSection.tsx | 0 | 0 | 0 | 1 | 2 | 3 |
| src/pages/balances/check.tsx | 0 | 0 | 0 | 2 | 2 | 4 |
| src/pages/balances/columns.tsx | 0 | 0 | 0 | 1 | 2 | 3 |
| src/pages/balances/coverage.ts | 0 | 0 | 0 | 0 | 2 | 2 |
| src/pages/data/DataPage.tsx | 0 | 0 | 8 | 40 | 31 | 79 |
| src/pages/data/locked.tsx | 0 | 0 | 0 | 2 | 4 | 6 |
| src/pages/data/records.tsx | 3 | 0 | 6 | 44 | 40 | 93 |
| src/pages/data/relations.ts | 0 | 0 | 0 | 6 | 14 | 20 |
| src/pages/data/useDataPage.ts | 0 | 0 | 6 | 72 | 46 | 124 |
| src/pages/fees/FeeFor.tsx | 0 | 0 | 2 | 5 | 9 | 16 |
| src/pages/fees/RecordFees.tsx | 0 | 0 | 1 | 5 | 9 | 15 |
| src/pages/fees/UnlinkDialog.tsx | 0 | 0 | 0 | 1 | 4 | 5 |
| src/pages/fees/feeRecord.tsx | 0 | 0 | 0 | 4 | 4 | 8 |
| src/pages/fees/feeTypes.ts | 0 | 0 | 0 | 2 | 8 | 10 |
| src/pages/fees/fees.tsx | 0 | 0 | 0 | 0 | 2 | 2 |
| src/pages/refunds/RefundLinks.tsx | 0 | 0 | 1 | 8 | 14 | 23 |
| src/pages/reports/ReportFrame.tsx | 0 | 0 | 0 | 3 | 8 | 11 |
| src/pages/reports/capital-columns.ts | 0 | 0 | 0 | 0 | 6 | 6 |
| src/pages/reports/cash-flow-columns.ts | 0 | 0 | 0 | 1 | 3 | 4 |
| src/pages/reports/comparison-columns.ts | 0 | 0 | 0 | 1 | 0 | 1 |
| src/pages/reports/debt-columns.ts | 0 | 0 | 0 | 4 | 9 | 13 |
| src/pages/reports/expense-columns.ts | 0 | 0 | 0 | 2 | 2 | 4 |
| src/pages/reports/income-columns.ts | 0 | 0 | 0 | 2 | 4 | 6 |
| src/pages/reports/investment-columns.ts | 0 | 0 | 0 | 2 | 10 | 12 |
| src/pages/reports/links.ts | 0 | 0 | 0 | 2 | 3 | 5 |
| src/pages/reports/report-helpers.ts | 0 | 0 | 0 | 5 | 7 | 12 |
| src/pages/reports/tax-fee-columns.ts | 0 | 0 | 0 | 0 | 11 | 11 |
| src/pages/reports/useReport.ts | 0 | 0 | 0 | 12 | 11 | 23 |
| src/pages/reports/useReportExport.tsx | 1 | 0 | 1 | 3 | 8 | 13 |
| src/pages/reports/useRowDrilldown.ts | 1 | 0 | 0 | 3 | 4 | 8 |
| src/pages/reports/useYearReport.ts | 0 | 0 | 0 | 4 | 12 | 16 |
| src/pages/reports/years.ts | 0 | 0 | 0 | 1 | 1 | 2 |
| src/pages/rules/ApproveOnSaveDialog.tsx | 0 | 0 | 0 | 1 | 2 | 3 |
| src/pages/rules/RuleForm.tsx | 0 | 0 | 1 | 2 | 2 | 5 |
| src/pages/rules/RuleFromRecordConditions.tsx | 0 | 0 | 0 | 3 | 10 | 13 |
| src/pages/rules/RuleFromRecordDialog.tsx | 0 | 0 | 1 | 10 | 9 | 20 |
| src/pages/rules/choices.ts | 0 | 0 | 0 | 0 | 1 | 1 |
| src/pages/rules/rule-form.ts | 3 | 0 | 2 | 7 | 11 | 23 |
| src/pages/rules/useRuleSave.ts | 0 | 0 | 0 | 4 | 3 | 7 |
| src/pages/shared/AmountRangeFilter.tsx | 0 | 0 | 0 | 1 | 1 | 2 |
| src/pages/shared/CategoryIconCell.tsx | 0 | 0 | 0 | 0 | 1 | 1 |
| src/pages/shared/CurrencyFilter.tsx | 0 | 0 | 0 | 1 | 1 | 2 |
| src/pages/shared/CurrencyValueSelect.tsx | 0 | 0 | 0 | 1 | 0 | 1 |
| src/pages/shared/PageTitle.tsx | 0 | 0 | 0 | 3 | 4 | 7 |
| src/pages/shared/SyncButtons.tsx | 0 | 0 | 0 | 9 | 4 | 13 |
| src/pages/shared/amount-range.ts | 0 | 0 | 0 | 1 | 2 | 3 |
| src/pages/shared/category-icons.ts | 0 | 0 | 0 | 2 | 3 | 5 |
| src/pages/shared/currency-choices.ts | 1 | 0 | 1 | 0 | 1 | 3 |
| src/pages/shared/currencyControl.tsx | 0 | 0 | 0 | 0 | 2 | 2 |
| src/pages/shared/debt-views.ts | 0 | 0 | 0 | 3 | 4 | 7 |
| src/pages/shared/debts.tsx | 0 | 0 | 0 | 2 | 3 | 5 |
| src/pages/shared/operations.ts | 1 | 0 | 0 | 2 | 4 | 7 |
| src/pages/shared/options.ts | 0 | 0 | 0 | 1 | 2 | 3 |
| src/pages/shared/pill.ts | 0 | 0 | 0 | 1 | 0 | 1 |
| src/pages/shared/shown-number.ts | 0 | 0 | 0 | 1 | 1 | 2 |
| src/pages/shared/useDataChanged.ts | 0 | 0 | 1 | 2 | 2 | 5 |
| src/pages/stocks.ts | 0 | 0 | 0 | 1 | 2 | 3 |
| src/pages/transactions/LinkedRecordDialog.tsx | 0 | 0 | 1 | 4 | 9 | 14 |
| src/pages/transactions/LinkedRecords.tsx | 0 | 0 | 0 | 2 | 6 | 8 |
| src/pages/transactions/RecordTransaction.tsx | 0 | 0 | 0 | 2 | 3 | 5 |
| src/pages/transactions/UndoApprovalDialog.tsx | 0 | 0 | 0 | 1 | 4 | 5 |
| src/pages/transactions/debt-records.tsx | 0 | 0 | 1 | 2 | 4 | 7 |
| src/pages/transactions/history.ts | 0 | 0 | 0 | 3 | 6 | 9 |
| src/pages/transactions/links.ts | 0 | 0 | 0 | 6 | 11 | 17 |
| src/pages/transactions/split.tsx | 0 | 0 | 0 | 1 | 2 | 3 |
| src/pages/transfers/TransferDialog.tsx | 0 | 0 | 3 | 21 | 16 | 40 |
| src/pages/transfers/TransferOtherSideDialog.tsx | 0 | 0 | 2 | 7 | 11 | 20 |
| src/pages/transfers/transfers.ts | 1 | 0 | 0 | 2 | 4 | 7 |
| **Subtotal src/pages (117 files)** | **45** | **0** | **142** | **737** | **916** | **1840** |
| src/gallery/Gallery.tsx | 0 | 0 | 0 | 6 | 3 | 9 |
| src/gallery/chrome.tsx | 0 | 0 | 0 | 0 | 2 | 2 |
| src/gallery/registry.ts | 0 | 0 | 0 | 1 | 3 | 4 |
| src/gallery/pages/BalanceCheck.tsx | 0 | 0 | 0 | 1 | 3 | 4 |
| src/gallery/pages/Buttons.tsx | 0 | 0 | 0 | 1 | 2 | 3 |
| src/gallery/pages/ClassificationRules.tsx | 0 | 1 | 3 | 25 | 41 | 70 |
| src/gallery/pages/Data.tsx | 1 | 0 | 0 | 12 | 10 | 23 |
| src/gallery/pages/Dialogs.tsx | 0 | 0 | 0 | 6 | 7 | 13 |
| src/gallery/pages/Dropdowns.tsx | 0 | 0 | 0 | 2 | 5 | 7 |
| src/gallery/pages/Feedback.tsx | 0 | 0 | 0 | 1 | 5 | 6 |
| src/gallery/pages/Fields.tsx | 0 | 0 | 0 | 5 | 6 | 11 |
| src/gallery/pages/Foundations.tsx | 0 | 0 | 0 | 1 | 3 | 4 |
| src/gallery/pages/Reports.tsx | 0 | 0 | 0 | 7 | 27 | 34 |
| src/gallery/pages/RuleFromRecord.tsx | 0 | 0 | 0 | 4 | 4 | 8 |
| src/gallery/pages/SelectionControls.tsx | 0 | 0 | 0 | 0 | 1 | 1 |
| src/gallery/pages/StartBalances.tsx | 0 | 0 | 0 | 0 | 2 | 2 |
| src/gallery/pages/StatementFormats.tsx | 0 | 0 | 3 | 25 | 24 | 52 |
| src/gallery/pages/TransactionLinks.tsx | 0 | 0 | 1 | 6 | 8 | 15 |
| src/gallery/pages/TransferCards.tsx | 0 | 0 | 0 | 0 | 2 | 2 |
| **Subtotal src/gallery (19 files)** | **1** | **1** | **7** | **103** | **158** | **270** |
| **Total** | **46** | **1** | **149** | **840** | **1074** | **2110** |

Files with no comments are left out of the table.

## A items

### A1. `window.api` looked up lazily because the preload sets it after module load in tests (20 sites, same text)
Every site has the same quote: "Looked up on each call: `window.api` is set by the preload, after this module loads in tests."
Sites: AccountsPage.tsx:97, CardsPage.tsx:95, CategoriesPage.tsx:36, CommissionsPage.tsx:127, CryptoCurrenciesPage.tsx:27,
CryptoInvestmentsPage.tsx:105, CurrenciesPage.tsx:41, DebtsPage.tsx:146, DividendsPage.tsx:76, ExpensesPage.tsx:76,
IncomeCategoriesPage.tsx:41, IncomesPage.tsx:59, InstitutionsPage.tsx:33, InvestmentsPage.tsx:92, RatesPage.tsx:111,
StockPricesPage.tsx:78, StocksPage.tsx:136, TaxesPage.tsx:151, TransfersPage.tsx:391, shared/currency-choices.ts:9 (all src/pages/).
- Quirk: test setup and module load order. A module-level `window.api.x` would be read before the preload mock exists.
- Action: keep, but in one place. Add a helper (e.g. `shared/api.ts`: `export const api = <K extends keyof Api>(k: K) => () => window.api[k]`)
  with this comment once: "Read on each call, not at import: in tests the preload sets `window.api` after page modules load."
  Then delete the 19 copies.

### A2. Backend sorts by category id, not by name (deliberate or known odd behavior)
- src/pages/ExpensesPage.tsx:104 | "The backend sorts expenses by category id, not by the category name (user-interface.md 5.1)."
- src/pages/IncomesPage.tsx:88 | "The backend sorts incomes by category id, not by the category name (user-interface.md 5.5)."
- Keep as-is. The spec says this, but users may read it as a bug, so ask the owner whether it is still wanted.

### A3. Platform or library quirks
- src/pages/ReconciliationPage.tsx:763 | "takes the focus back once it is enabled again, as a disabled button loses it" | A browser
  drops focus from a disabled button. Keep. Reword: "A disabled button loses focus; give it back when Approve is enabled
  again, so Enter approves the next row. Focus the user moved stays." This would also work as an extracted hook (`useRefocusWhenEnabled`).
- src/pages/data/records.tsx:282 | "Day 0 of the next month is the last day of this one." | JS `Date` rolls day 0 back. Keep as-is,
  or extract `lastDayOfMonth(year, month)` and keep the comment there.
- src/pages/reports/useReportExport.tsx:23 | "html-to-image rejects with the error event of an image it could not load, which has
  no message of its own." | A library quirk. Keep as-is.
- src/pages/reports/useRowDrilldown.ts:7 | "Waits two frames, so the expanded content is laid out." | A layout timing quirk. Keep.
  Move it next to the double `requestAnimationFrame` in the code.
- src/gallery/pages/Data.tsx:496 | "The transform makes this box the place the fixed panel lies in" | A CSS quirk: a transform creates
  the containing block for `position: fixed`. Keep. Reword: "`transform` makes this box the containing block of the fixed details panel."

### A4. Outside-world reason: the online source publishes with a one-day lag
- src/pages/RatesPage.tsx:75 | "Yesterday's local date ...: the latest rate the online source has published." | Keep.
- src/pages/StockPricesPage.tsx:69 | "Yesterday's local date ...: the latest close the online source has." | Keep (see Notes: stale use site).
  Both should live in one shared `yesterdayDate()` with one comment.

### A5. Deliberate: send invalid or empty input as-is, so the backend's validation names the error (17 sites)
- src/pages/ExpensesPage.tsx:191, src/pages/IncomesPage.tsx:152 | "An empty category is `null`, so the backend answers that it is required."
- src/pages/InvestmentsPage.tsx:233, src/pages/DividendsPage.tsx:185, src/pages/CryptoInvestmentsPage.tsx:244 | "An empty broker/exchange is `null`, so the backend answers that it is required; the stock/asset goes as typed."
- src/pages/RatesPage.tsx:64, src/pages/StockPricesPage.tsx:58 | "text that is not a number, such as a lone \".\", goes as typed, so the backend names it and not NaN."
- src/pages/data/records.tsx:293 (JSDoc), :300 | same rule for the common amount.
- src/pages/IncomeCategoryTaxesDialog.tsx:62, src/pages/accounts/start-balances.ts:22, src/pages/transfers/transfers.ts:53 | "goes as typed, so the backend names it."
- src/pages/ClassificationRulesPage.tsx:401, src/pages/rules/rule-form.ts:125, :157, :259 | "as typed ... for the service to answer" / "as a lone minus, goes as typed".
- src/pages/shared/operations.ts:40 | `numberInput`: "empty as `null`, so the backend answers that it is required; text that is no number as is."
- This is one app-wide convention: validation lives in the backend only. Keep one comment, at `numberInput` in
  shared/operations.ts:40 (move it to a neutral module such as `shared/input.ts`). Reword: "Empty is `null` and non-numeric text is
  sent unchanged: the backend validates, and its message names the field (never `NaN`)." Then make the other 16
  sites call it and delete their comments.

## B items

There is no real TODO/FIXME or deferred work in src/pages. In src/gallery:
- src/gallery/pages/ClassificationRules.tsx:904 | `// Built-in target proposals (future releases shown in prototype)`
  (borderline B: it marks prototype data as "future". The app now has target matches (ReconciliationPage `match.target`), so this is probably stale.)

Near misses, which are history labels and not B (see Notes): src/gallery/pages/ClassificationRules.tsx:2118 "Gallery prototype for Classification
Rules (Stage 1).", src/gallery/pages/TransactionLinks.tsx:1194 "Full gallery prototype for Transaction Links (Stage 1).". Every
"until" or "later" in these folders describes behavior (for example "kept until the page reloads", src/gallery/pages/StatementFormats.tsx:414).

## Directives

| file:line | directive | reason |
|---|---|---|
| src/pages/ExpensesPage.tsx:73 | react-refresh/only-export-components | given: "Reconciliation opens the dialogs of the page from its config." |
| src/pages/IncomesPage.tsx:56 | same | given (same text) |
| src/pages/TaxesPage.tsx:148 | same | given (same text) |
| src/pages/CommissionsPage.tsx:124 | same | given (same text) |
| src/pages/DividendsPage.tsx:73 | same | given (same text) |
| src/pages/InvestmentsPage.tsx:89 | same | given (same text) |
| src/pages/CryptoInvestmentsPage.tsx:95 | same | given (same text) |
| src/pages/TransfersPage.tsx:420 | same | given (same text) |
| src/pages/TransactionsPage.tsx:550 | same | given: "Reconciliation shows the table of the page." |
| src/pages/RatesPage.tsx:203 | react-hooks/exhaustive-deps | not after `--`. The reason is on the line above (:202): "The defaults of the page as it opened: a new default currency does not change a dialog being filled in." |
| src/pages/data/DataPage.tsx:245 | react-hooks/exhaustive-deps | given: "the ids by their text: a render builds a new list" (deps on `hidesKey` string) |
| src/pages/data/useDataPage.ts:552 | react-hooks/exhaustive-deps | not after `--`. The reason is on the line above (:551): "`writes` is not sent: a new object alone loads the rows again." |

All 9 react-refresh disables have one cause: each page module exports its `xxxConfig` next to its component. Moving the configs to
`<page>.config.tsx` modules removes all 9. The two exhaustive-deps reasons should move into the `-- reason` form.

## C items by remedy

### Rename
- src/pages/accounts/accountParts.ts:1 | the const `accountParts` (export header parts) has the same name as the function `accountParts()` in accounts.ts:69 | rename the const to `accountExportParts`.
- Filter-vs-query type pairs that need comments to explain "as the panel holds them" vs "as the backend takes them":
  src/pages/AccountsPage.tsx:37/:40, src/pages/CardsPage.tsx:26/:29, src/pages/DebtsPage.tsx:34/:37, src/pages/RatesPage.tsx:25/:28,
  src/pages/StockPricesPage.tsx:32/:38, src/pages/IncomeCategoriesPage.tsx:20/:26, src/pages/ClassificationRulesPage.tsx:77/:85 |
  use the names `XFormFilter` (string ids) and `XListQuery` (backend), and delete both comments.
- src/pages/AccountsPage.tsx:64 `currencyOf` "as the backend has it: none for Multi-currency" | rename to `backendCurrency`.
- src/pages/rules/RuleFromRecordDialog.tsx:58 `TAKING` "the operator ... that values are added to, and the one of a list it becomes" | rename to `LIST_OPERATOR_OF`.
- src/pages/data/DataPage.tsx:417 `original` "True while the amounts toggle shows original amounts" | rename to `showsOriginalAmounts`.
- `sent(...)` in src/pages/CryptoCurrenciesPage.tsx:16, src/pages/DebtsPage.tsx:133, src/pages/transactions/debt-records.tsx:140 "What `create` and `update` take" | rename to `toInput`, as the other pages do, and drop the comment.
- src/pages/CommissionsPage.tsx:123, TaxesPage.tsx:147 and others: "The description of the page" over `xxxConfig` | "description" means config here, so the comment can go (keep the spec-ref only).

### Extract function / shared helper
- A1 (20 sites) -> `api(name)` helper (see A1).
- A5 (17 sites) -> reuse `numberInput` (see A5).
- src/pages/fees/FeeFor.tsx:8, src/pages/fees/RecordFees.tsx:13, src/pages/refunds/RefundLinks.tsx:9 | three copies of `messageOf` "The messages of a failed answer, or of a thrown error" | one `errorText(reason)` in shared.
- src/pages/BalancesPage.tsx:104, src/pages/StatementFormatsPage.tsx:56, src/pages/data/DataPage.tsx:172, src/pages/data/records.tsx:287 (today) and src/pages/RatesPage.tsx:75, src/pages/StockPricesPage.tsx:69 (yesterday) | six local-date helpers | one `localIsoDate(offsetDays = 0)`.
- src/pages/reports/useReport.ts:42 and src/pages/shared/useDataChanged.ts:10 | `sameDeps` twice | export it once.
- src/pages/CurrenciesPage.tsx:71 and src/pages/data/DataPage.tsx:93 (`noValue`, em dash), plus inline at src/pages/balances/BalanceCheckDetailsPanel.tsx:69 | a shared `<NoValue/>`.
- src/pages/CurrenciesPage.tsx:66 and src/pages/balances/CoverageGapMark.tsx:11 | `stopRowClick` twice | shared.
- src/pages/CapitalReportPage.tsx:228 and src/pages/DebtsReportPage.tsx:124 | the same `historyOptions` with the same comment ("the period of the last year only when it ends before December 31") | move it into useYearReport.
- src/pages/DebtsPage.tsx:54 and src/pages/transactions/debt-records.tsx:14 | the same `directionChoices` with the same comment | export from shared/debt-views.ts.
- src/pages/data/DataPage.tsx:145, src/pages/transactions/LinkedRecordDialog.tsx:73, src/pages/BalancesPage.tsx:111 | three `saveErrors` variants | one shared function.
- Details-panel "follow" state, with the same comments copied: "Set by Left or Right with the panel open ...", "The ... of the panel in this render: the
  one it moves to once the rows it waits for loaded, so the panel never passes through none", "A row that left the rows shown takes
  its panel with it", "A panel closed while the page asked for loads stays closed". Sites: src/pages/BalancesPage.tsx:154,:165; src/pages/CurrenciesPage.tsx:211,:213,:225,:310;
  src/pages/data/DataPage.tsx:271,:273,:284,:291,:760; src/pages/ReconciliationPage.tsx:670,:672,:703 | extract `usePanelFollow(rows, loading)` and document it once.
- "Turns at least 400 ms, so a short sync is still seen (user-interface.md 2, Loading indicator)": src/pages/CurrenciesPage.tsx:59, src/pages/StocksPage.tsx:44,
  src/pages/shared/SyncButtons.tsx:12, :65 | `useSyncSpinner(on)` wrapping `useLoadingIndicator(on, { showAfter: 0 })`, with the spec-ref once.
- "Only the latest answer is shown": src/pages/data/useDataPage.ts:473, :560; src/pages/reports/useReport.ts:82; src/pages/data/DataPage.tsx:523 (`noteAsked`);
  src/pages/ReconciliationPage.tsx:920 (`menuOpening`) | `useLatest()` or a `latestOnly(promise)` helper.
- "Ends left of the open panel, as wide as the panel, so the page of rows stays in sight." is copied 3 times: src/pages/BalancesPage.tsx:345,
  src/pages/CurrenciesPage.tsx:291, src/pages/data/DataPage.tsx:680 | a `<PanelAwareContent shown>` wrapper.
- "Nothing to choose before the first X." ({/* */} before a conditional filter): src/pages/RatesPage.tsx:146, src/pages/StockPricesPage.tsx:102,
  src/pages/TransfersPage.tsx:372, src/pages/data/records.tsx:605 | a helper `nonEmpty(list) && ...`, or no comment (the code is clear).
- src/pages/IncomeCategoryTaxesDialog.tsx:75 | "An issue names its line by its place among the lines sent" plus a regex | `lineIssue(issue): {index, field}`.
- src/pages/ReconciliationPage.tsx:763 | refocus logic | `useRefocusWhenEnabled()`.
- src/pages/ReconciliationPage.tsx:595-:600, :717-:736 | a run of comments about the load order of counts, proposal, and history | extract `useTabCounts`, `usePanelProposal`.

### Named constant
- src/pages/AccountsPage.tsx:61 `CASH = '0'` and src/pages/CardsPage.tsx:48 `CASH = 0` | the same id, as a string in one file and a number in the other | one `CASH_INSTITUTION_ID` (plus `String()` where needed).
- `ALL = Number.MAX_SAFE_INTEGER` "Page size that lists every ...": src/pages/BalancesPage.tsx:58, src/pages/TaxesPage.tsx:77, src/pages/shared/currency-choices.ts:1,
  plus uncommented inline uses at src/pages/TaxesFeesReportPage.tsx:415, src/pages/transactions/debt-records.tsx:130 | one exported `UNPAGED`.
- src/pages/CategoriesPage.tsx:93 and src/pages/IncomeCategoriesPage.tsx:115 `'#2563eb'` | `FALLBACK_CATEGORY_COLOR`.
- src/pages/DividendsPage.tsx:69 and src/pages/InvestmentsPage.tsx:78 `ibkrId`: "The id of IBKR, the broker a new X opens with" | `DEFAULT_BROKER_CODE = 'IBKR'` and one shared `defaultBrokerId(brokers)`.
- src/pages/CurrenciesPage.tsx:86 "once a change has run 300 ms" | `DIM_AFTER_MS`.
- src/pages/transfers/TransferOtherSideDialog.tsx:80 `SEARCH_DELAY = 300` "as the search of a table" | import the table's constant. :98 repeats "300 ms", so drop the number from that comment.
- src/pages/TransactionsPage.tsx:92/:95 `NO_ACCOUNT`/`NO_CARD = '-'` and src/gallery/pages/StatementFormats.tsx:70 `noAccount = '-'` ("a dropdown value cannot be empty") | one shared `NO_OPTION`. Its comment (C-keep) explains the Select limit once.
- src/pages/TransfersPage.tsx:231 `groups = [[0], [1], [2, 3], [4]]` "Date, account, amount with its currency, description." | pair the columns by id or kind instead of index.
- src/pages/reports/useReportExport.tsx:9 "at twice the screen resolution" | `EXPORT_PIXEL_RATIO = 2`.
- src/pages/shared/PageTitle.tsx:28 "Keeps the height of the page header buttons (38px)" | `min-h-9.5`: name the token or say "button height".

### Type / union
- "A write answers with the stored X, without the columns of the list; the page reads only whether it worked." plus a cast:
  src/pages/AccountsPage.tsx:359, src/pages/CardsPage.tsx:331, src/pages/IncomeCategoriesPage.tsx:158, src/pages/RatesPage.tsx:179, src/pages/StockPricesPage.tsx:161, src/pages/TransfersPage.tsx:497,
  src/pages/data/records.tsx:638, src/pages/TransactionsPage.tsx:725 (batchDelete) | type `create`/`update`/`batchDelete` in `DataPageConfig` as `Promise<Result<unknown>>`.
  The 8 comments and the `as never`/`as Promise<...>` casts then go.
- src/pages/StocksPage.tsx:53 "`listStocks` gives every row the sync state" plus `row as StockRow` | make the page config generic on `StockRow`.
- src/pages/data/records.tsx:321 `recordColumns(refund?: string, past?: string)` with 2 `@param` explanations | pass the spec's `refund` object.
- src/pages/CryptoCurrenciesPage.tsx:74, src/pages/InstitutionsPage.tsx:101 "No bulk update: the Update button is not shown." | config `bulk: false`, or drop the comment (the absence of `bulk` already means this, per useDataPage.ts:249).

### Boolean parameter -> options object or two functions
- src/pages/accounts/recordAccount.tsx:61 `accountQuery(filter, institution = true)`, :109 `accountColumn(institution = true, external = false)`, :143 `accountInput(values, external = false)`.
  The call sites read `accountColumn(false, true)`, which needs src/pages/CommissionsPage.tsx:162 to explain it. Use `{ withInstitution, external }`.
- src/pages/TransactionsPage.tsx:544 `transactionTable(withStatus: boolean)` | `{ statusFilter: true }`, or two consts.
- src/pages/data/DataPage.tsx:359 `save(write, clearSelection = false)` | `saveSelected(write)`.
- src/pages/fees/feeTypes.ts:38 `feeTypeLabel(kind, type, external = false)`; src/pages/ReconciliationPage.tsx:812 `moved(id, toast, maybe = false)` | options object.

### Encode rule
- Commission type rules: src/pages/CommissionsPage.tsx:294, :314, :341, :353 (Broker only on a broker account, Broker means an investment, External means withheld) and :80/:103.
  Tax rules: src/pages/TaxesPage.tsx:309, :372, :390, :417, :135 (External means withheld, linked keeps base) | one pure `commissionConstraints(values, choices)` and `taxConstraints`
  that return `{ typeOptions, investmentForced, withheldForced }`. The four field comments then become one doc on that function (C-keep).
- src/pages/transfers/TransferDialog.tsx:238, :252, :165 | type rules (FX needs two currencies, ATM needs Cash plus another kind) | `typeConstraints(type, from, to)` next to `typeOf` in transfers.ts.
- src/pages/rules/RuleForm.tsx:67 and src/gallery/pages/ClassificationRules.tsx:1312 "A rule of several results is kept as a Suggestion." | call `shownLevelOf` (src/pages/rules/rule-form.ts:244), which already encodes it.
- src/pages/ExpensesPage.tsx:205, src/pages/IncomesPage.tsx:166 "A chosen category copies its flags ...; in Bulk Update only the category is set." | a shared `categoryField({ copies: [...] })`.

### Split module
- src/pages/TransactionsPage.tsx (999 lines): the statement-import half (:248-:530, :739-:985, about 40 comments) | `transactions/statementImport.tsx`. Most of the
  comments there describe the wizard contract and would become its module doc.
- src/pages/ReconciliationPage.tsx (1405 lines, 91 comments) | details-panel state, approve-menu state, and undo into hooks (see Extract).
- The 9 page modules with react-refresh disables -> `*.config.tsx` (see Directives).
- src/gallery/pages/ClassificationRules.tsx (3464 lines): its 17 banner comments are a symptom | split it into `gallery/pages/classification-rules/*`.

### Move to docs
- `spec-ref`: about 75 comments cite user-interface.md. Most are a page or component summary such as "Data → Expenses (user-interface.md 5.1)".
  They are C-keep as a one-line pointer. Option: one `pageSpec` map in the nav or registry, which would replace about 40 page-level ones.
  Formats differ: report pages use markdown links (ExpensesReportPage.tsx:453, CashFlowReportPage.tsx:358, ReportFrame.tsx:35,
  TransferDialog.tsx:97, expense-columns.ts:89, income-columns.ts:139), while the others use plain "(user-interface.md 5.x)".
  One has no section: reports/investment-columns.ts:114 "(user-interface.md)".
- src/pages/data/records.tsx:166 (a 7-line refund model in a type doc), src/pages/data/useDataPage.ts:139/:192/:256-:277 | domain rules that also belong in the feature docs.
  Keep a short form in code.

### Keep (C-keep summary, about 840)
- Config and public-API contracts: `DataPageConfig`/`DataPageState` (src/pages/data/useDataPage.ts, about 70) and `RecordPageSpec` (src/pages/data/records.tsx, about 35).
  Examples: useDataPage.ts:68 "The same filter goes to `list`, to the selection of Bulk Update and Delete, and to Export, so they never reach
  records the table does not show"; :123 `reloadUnderDetails`.
- Hidden timing and order rules in panels and loads. Examples: src/pages/data/DataPage.tsx:265 "The rows never move under an open details panel or dialog";
  src/pages/reports/useReport.ts:72 "Switched in the same render as `deps`, so the page never shows the old data as current"; src/pages/ReconciliationPage.tsx:760
  "A proposal asked for before the last write ended may be gone with it"; src/pages/TaxesPage.tsx:117 (race guard in CountryName).
- React reference identity (borderline A): src/pages/CurrenciesPage.tsx:39, src/pages/data/useDataPage.ts:399, :419, :494, src/pages/TransfersPage.tsx:386, src/pages/YearComparisonPage.tsx:278
  (`JSON.stringify(info)` as a dep key), src/pages/BalancesPage.tsx:70.
- Column or UX rationale: "Most people have one broker, so the column is shown only when asked for" (src/pages/DividendsPage.tsx:99, src/pages/InvestmentsPage.tsx:110);
  "Named so in a file, so converted amounts are never imported as entered ones" (src/pages/TransactionsPage.tsx:189, src/pages/TransfersPage.tsx:192, src/pages/data/records.tsx:337).
- Implicit contract with the main process: "The main process logs the error" at empty `catch`/rejection handlers (src/pages/data/useDataPage.ts:480, :540, :570;
  src/pages/reports/useReport.ts:92; src/pages/shared/SyncButtons.tsx:16, :69).
- Cross-reference to a test: src/pages/data/relations.ts:46 (names the test that fails on a missing noun). Keep.
- Gallery: what each sample shows and why (for example src/gallery/pages/StatementFormats.tsx:428 the outcome rules of the made-up import,
  src/gallery/pages/Fields.tsx:175 "the app asks the backend for one far from the colors in use").

## D patterns

1. Prop docs that restate the prop and are copied on every page (about 90):
   - `/** The header's year and currency. */ scope: DataScope;` (about 20 pages, for example src/pages/ExpensesPage.tsx:269, src/pages/TaxesPage.tsx:423)
   - `/** Called after every write, as the year list may have changed. */ onWrite` (about 12), `/** Optional filters applied when opening the page. */ initialFilters` (about 10),
     `/** Shows a back arrow before the title, to the report that deep-linked here. */ back?: PageBack` (about 10)
   - `/** Opens a page of Data with filters; `view` is where the user was, to come back to. */ onOpenData` (6 report pages).
   Fix: one shared `PageProps`/`ReportPageProps` type, documented once.
2. `@param`/`@returns` that repeat names (about 120): "@param values - the values of the form." (src/pages/CommissionsPage.tsx:103, src/pages/TaxesPage.tsx:135),
   "@param account - the account." (src/pages/accounts/accountOption.tsx:6, src/pages/accounts/accounts.ts:69), "@param table - the table." (src/pages/ReconciliationPage.tsx:308, src/pages/transactions/split.tsx:10),
   "@returns the options." (src/pages/shared/options.ts:3, :22).
3. Summary = name in words (about 400): "/** Today's local date as `YYYY-MM-DD`. */ function today()", "/** Columns of the Taxes Breakdown
   table. */ taxBreakdownColumns" (src/pages/reports/tax-fee-columns.ts, all 11), "/** Series definition for the Monthly Spending Timeline chart. */
   timelineSeries" (all report pages), "/** The own lists of Expenses. */ type ExpenseChoices", "/** The filters of the page. */ type DebtFilter".
4. A type-alias doc that restates its `Awaited<ReturnType<...>>`: "/** A row of the table, as `rules.list` answers it. */"
   (src/pages/ClassificationRulesPage.tsx:68, src/pages/rules/rule-form.ts:16, src/pages/rules/useRuleSave.ts:7, src/pages/ReconciliationPage.tsx:79, src/pages/TransactionsPage.tsx:47, src/pages/StatementFormatsPage.tsx:23, src/pages/StatementsPage.tsx:23).
5. Gallery scaffolding: section banners `// ----` / `{/* ==== Section N ==== */}` (src/gallery/pages/ClassificationRules.tsx, 17), list labels
   `// Text`, `// Number`, `// Choice`, `// Date` (:136-:169), and "/** components/reports: the X. */" summaries (src/gallery/pages/Reports.tsx, about 25),
   which repeat the function name.
6. Empty-catch markers: `// Nothing to show.` (src/pages/shared/SyncButtons.tsx:21, :73) next to a comment that already says why.

## Notes

- **Possible bug: a stale comment on a default date.** src/pages/StockPricesPage.tsx:131 says "Read when the dialog opens its first time:
  the day before the page was loaded", but `config` is module-level (:76), so `yesterdayDate()` runs once at module load (app start).
  After midnight the default Date of a new price is a day old. RatesPage builds its config in `useMemo` on page open (RatesPage.tsx:104, :202)
  and does not have this problem.
- **Misplaced JSDoc.** src/pages/TransactionsPage.tsx:795-:799 documents `withoutInstitution` (defined at :803) but sits directly above the
  JSDoc of `previewAmounts` (:800). The result is two stacked docs, the first attached to nothing.
- **Orphan banner.** src/gallery/pages/ClassificationRules.tsx:1186 "Condition Row Editor (shared by User Rule dialog and Built-in Rule dialog)"
  is followed at once by the next banner. The section has no code.
- **Stale history labels in the gallery.** "(Stage 1)" (src/gallery/pages/ClassificationRules.tsx:2118, src/gallery/pages/TransactionLinks.tsx:1194), "invented prototype data",
  and "future releases shown in prototype" (:904). These features ship now, so the gallery is no longer a prototype for them.
- Unclear wording: src/pages/data/DataPage.tsx:345 `// Bulk Update still works from its usual starts.` (in an empty catch). Reword: "A failed load opens
  Bulk Update with no shared values." Also src/pages/reports/useReport.ts:85 "as before it existed" is history phrasing. Use "Without a step, calls start at once."
- Duplicated rule text that can drift: TransferOtherSideDialog.tsx:98 repeats the 300 ms that `SEARCH_DELAY` holds; RuleForm.tsx:67 restates `shownLevelOf`;
  the details-panel and 400 ms comments are copied 3-4 times (see Extract).
- Deleting D in src/pages/data/useDataPage.ts and src/pages/data/records.tsx would leave the main page-config API undocumented. Those blocks are mostly
  C-keep. Trim only the trivially named members (`title`, `recordName`, `fileName`, `page: 1-based` is fine).
- The house style ("The X of the Y, as Z ...") makes many comments longer than the code, and every page repeats the same column rationale
  ("Everything that names the account, so an exported file tells the accounts apart" 4 times; "The table, its filter, and Columns call it Stock;
  a dialog has room for the full name" 3 times; "The transaction the record was made of, with Open transaction" 6 times). Shared column or field
  factories (`accountExportColumns`, `stockTickerField`, `transactionSection`) would let each live once.

## Orchestrator verification
- StockPricesPage.tsx:131: CONFIRMED. `config` is module-level (line 76), so yesterdayDate() runs once at module load; RatesPage builds its fields inside the component. With the app open past midnight the default is a day old. The comment describes it, so it may be known; owner decides.
