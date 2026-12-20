# Comment audit

Phase 1 of the comment cleanup: every comment in `electron/`, `scripts/`, `src/` and `tests/` sorted into four
categories, with the code change each one needs. No code is changed by this report.

- **A.** Workaround, known bug, odd but deliberate behavior, library or platform quirk. Stays, possibly reworded.
- **B.** Deferred work. The owner decides each item.
- **C.** Explains how something works. Either a code change makes it unnecessary (**C-refactor**), or it states a reason
  the code cannot show (**C-keep**).
- **D.** Restates the code. Deleted.

Every file was read in full, except the `*.test.ts(x)` files, whose comments were extracted and read in context. A, B
and the directives are complete lists. The C-refactor, C-keep and D split is an estimate (about 10%). A JSDoc block
counts once; a C-keep block often also holds `@param` / `@returns` lines that are D, which go either way.

Per-area findings, with every C-refactor item by file and line, are in [comment-audit/](comment-audit/).

## Counts

Comments (blocks, not lines).

| Area | A | B | C-refactor | C-keep | D | Total |
|---|---:|---:|---:|---:|---:|---:|
| `electron/services/core`, `clients` | 22 | 0 | 61 | 189 | 238 | 510 |
| `electron/services`: transactions, proposals, rates, fees, rules, approvals, links | 38 | 0 | 90 | 494 | 295 | 917 |
| `electron/services`: reports, valuation, balances | 5 | 0 | 100 | 568 | 243 | 916 |
| `electron/services`: the other 37 files | 74 | 0 | 162 | 404 | 483 | 1123 |
| `electron/db`, `ipc`, `demo`, top-level files | 48 | 1 | 104 | 398 | 219 | 770 |
| **electron** | **187** | **1** | **517** | **2053** | **1478** | **4236** |
| **scripts** | **20** | **0** | **6** | **99** | **50** | **175** |
| `src` components, csv, format, styles, layout, `App.tsx` | 35 | 2 | 88 | 1034 | 602 | 1761 |
| `src/pages` | 45 | 0 | 142 | 737 | 916 | 1840 |
| `src/gallery` | 1 | 1 | 7 | 103 | 158 | 270 |
| **src** | **81** | **3** | **237** | **1874** | **1676** | **3871** |
| **tests** | **68** | **2** | **691** | **779** | **450** | **1990** |
| **All** | **356** | **6** | **1451** | **4805** | **3654** | **10272** |

What this means:

- Most comments stay (C-keep), but most of those lose their `@param` / `@returns` lines. In `electron/` the big
  C-keep share is field docs on exported DTOs and business rules ("which rate a figure uses", "null when ...").
- The D share is highest in `src/pages` (50%) and `electron/services` (35%).
- The `tests` C-refactor count is high because about 155 step comments in long tests (`// KPI strip`,
  `// Export CSV`) are better as named `it` cases.
- There are no TODO, FIXME, HACK or XXX markers anywhere.

## B items: your decision for each

| # | file:line | Text | Note |
|---|---|---|---|
| B1 | `electron/config.ts:1-4` | "Values intended to become user settings (see the deferred app-settings plan). Internal constants (URLs, timeouts, retry waits) live next to the code that uses them." | The file is `export {};` and nothing imports it. The rule is already in `docs/design/design-2026-10-07-01-23-rates.md:264`. |
| B2 | `src/layout/Placeholder.tsx:2` | "Title of the page that is not built yet." | Fallback at `src/App.tsx:741` for a menu page with no implementation. If no `PageId` reaches it, the component goes; if some do, those pages are the deferred work. |
| B3 | `src/layout/Placeholder.tsx:6` | "Shown instead of a page that is not built yet (user-interface.md 3.1)." | Same as B2. |
| B4 | `src/gallery/pages/ClassificationRules.tsx:904` | "Built-in target proposals (future releases shown in prototype)" | Probably stale: target matches have shipped. |
| B5 | `tests/performance/reconciliation.large.test.ts:154` | "Measured near 1,500 ms here, against 10 ms for the same record made right after the 10,000 above: the cause is not found yet." | The limit is raised to 3,000 ms to cover it. An open performance problem. |
| B6 | `tests/unit/income-categories/income-categories.references.test.ts:10` | "Services on one DB, with an income in each of these categories (the income service does not exist yet)." | Stale: `electron/services/incomes.ts` exists. The setup could use `services.incomes.create`. |

Decided (2026-12-20):

- **B1:** delete `electron/config.ts` (PR 5).
- **B2, B3:** check whether any `PageId` still reaches `Placeholder`. If none does, delete the component and the
  fallback; if some do, report them before deleting anything (PR 7).
- **B4:** delete the stale note (PR 8).
- **B5:** keep the comment as it is, with no GitHub issue. It stays in [Bugs to check](#bugs-to-check) (bug 6).
- **B6:** delete the stale parenthesis, and set the test up through `services.incomes` (PR 9).

## Questions: answered

- **HTTP 500 as a `client` error:** no logic change. The comment gives the reason: third-party APIs sometimes answer
  500 for what should be a 4xx, so a 500 does not mean the service is down (PR 1).
- **`fees.ts:164`:** the comment was never updated after the constant changed. Remove the wrong number from the
  comment; no code change (PR 2).
- **`favorable` defaults:** no change.
- **Expenses and incomes sorted by category id in the backend:** no change.
- **PR order:** as proposed.

## Possible bugs

Bugs and suspected bugs the audit found are listed in [Bugs to check](#bugs-to-check), at the end. None of them goes
into a comment PR.

## Comments that are wrong or out of place

Fixed in the area PRs, since rewording a comment changes no behavior. The full list is in the per-area files; the
notable ones:

- **Wrong counts:**
  - `fees.ts:712` says four tables; there are five.
  - `built-in-rules.ts:19` says six built-in rules; there are seven.
  - `transaction-links.ts:211` says six tables; there are nine.
- **Wrong facts:**
  - `portfolio-valuation.ts:468` says a buy adds proceeds; it adds cost.
  - `record-accounts.ts:252, 313` and `transfers.ts:290` name a type column that does not exist, and say last four
    digits where the column holds the full number.
  - `generate.ts:698` says a file is imported each month; it is one a year.
  - `main.ts:35` refers to Vite 2.x.
  - `electron-env.d.ts` names `preload.js`; the file is `preload.mjs`.
- **On the wrong function or orphaned:**
  - `stock-prices.ts:179` (docs `resync`, sits above `stop`).
  - `services.ts:729`.
  - `service.ts:78` and `:94-97` (dead blocks stacked over the real one).
  - `accounts.ts:207`.
  - `schema/transactions.ts:101-106`.
  - `schema/enums.ts:35`.
  - `TransactionsPage.tsx:795`.
  - `App.tsx:426`.
  - `ClassificationRules.tsx:1186`.
  - Test helpers: `TaxesPage.test.tsx:312`, `StatementFormatsPage.test.tsx:129`, `debts/helpers.ts:50`,
    `proposals/helpers.ts:145`.
- **Stale:**
  - The `Page` doc at `App.tsx:481` (leaving a page no longer always unmounts it).
  - The `ruleKinds` doc leaves out `debt`.
  - Gallery labels "prototype" and "(Stage 1)" for shipped features.
- **Em-dashes:** `connection.ts:81`, `drizzle.ts:730, 739, 765-768`.

## Directives

22 in all, all `eslint-disable`; no `@ts-expect-error` or `@ts-ignore`.

| Where | Rule | Reason | Proposal |
|---|---|---|---|
| 9 pages (`ExpensesPage.tsx:73`, `InvestmentsPage.tsx:89`, `TaxesPage.tsx:148`, `TransactionsPage.tsx:550`, `CryptoInvestmentsPage.tsx:95`, `TransfersPage.tsx:420`, `DividendsPage.tsx:73`, `CommissionsPage.tsx:124`, `IncomesPage.tsx:56`) | `react-refresh/only-export-components` | Given: Reconciliation uses the config of the page | Move each config to a `*.config.tsx` module; all 9 go |
| `SearchSelect.tsx:77`, `ComboInput.tsx:64` | `react-hooks/exhaustive-deps` | None | Both leave out `optionId`, rebuilt every render. Build the id inline and the directive goes |
| `StepPreview.tsx:42`, `DataTable.tsx:192`, `panelLoad.ts:144`, `RatesPage.tsx:203`, `useDataPage.ts:552` | `react-hooks/exhaustive-deps` | On the line above, not after `--` | Move the reason after `--` |
| `App.tsx:259`, `App.tsx:382`, `FormatEditor.tsx:165`, `StatementWizard.tsx:282`, `DataPage.tsx:245` | `react-hooks/*` | Given after `--` | Keep |
| `tests/e2e/fixtures.ts:15` (and its enable at :43) | `react-hooks/rules-of-hooks` | Given | Keep |

Undocumented dodges that work like directives:
- 9 `void x;` lines in `electron/services`, plus `account-balances.ts:225-228`, silence unused variables.
- About 46 `as unknown as` / `as never` casts carry no comment.
- Each is either a typing fix or an A comment, decided case by case in the area PR.

## C items, grouped by the code change they need

The per-area files list each item by file and line.

### 1. A shared constant or helper instead of a copied comment

The same comment is repeated because the same code is repeated. One definition, one comment at most.

- `ALL`:
  - defined 16 times in `electron/services` and 3 more times in reports and pages;
  - `ALL = MAX_SAFE_INTEGER` in three pages.
- The "no row matches" id list:
  - `[-1]` in 8 places (transfers, record-accounts, stock-prices, dividends, trades);
  - `[0]` in `statement-imports.ts:130`. That one is safe, since statement import ids start at 1. Share one
    `NO_MATCH_IDS`.
- The name collator: 4 copies.
- Utilities:
  - `partialYear`: 4 copies.
  - `capitalize`: in `errors.ts` and `fields.ts`.
  - `mergeUnconverted` and `positiveSum`: local copies of core exports.
- In `src`:
  - today/yesterday date helpers: 6;
  - `messageOf`: 3;
  - `sameDeps`: 2;
  - the search debounce;
  - the "keys owned by a dialog or menu" check;
  - `axisTick`;
  - `fromRows`.
- `CASH` is `'0'` in one file and `0` in another.
- The note that `window.api` is read on each call, because the preload sets it after page modules load in tests:
  20 copies. It becomes one `api()` helper with the A comment once.
- The convention that empty input goes as `null` and non-numeric text unchanged, so the backend names the error:
  17 copies. It stays once, at `numberInput` in `src/pages/shared/operations.ts`.
- `App.tsx` repeats one reload comment 12 times; a `reloadAfterWrite()` helper replaces them.
- In tests:
  - "every service on one in-memory DB": 18 helper files;
  - the rate helper: 8;
  - "`X.list` that answers with these rows": 21 component tests;
  - performance timing and dataset helpers: 8-9 files.
- `electron/db/schema`: the record-link column comment is copied into 8 schema files; a shared column builder
  replaces it.

### 2. A type instead of a sentence

- **Branded or aliased primitives:**
  - `IsoDate`, `EpochSeconds`, `MonthNumber` (replaces "1..12", 12 times).
  - `Percent100`, `Share`.
  - A checked default-currency type (replaces "a default currency the caller has checked", 38 times).
- **Discriminated unions:**
  - Total / Other report rows, `IncomeRowKey`, `GroupKey`.
  - The fields that apply "for a stock only".
- **Small types:**
  - A `Favorable` union; `Loading<T>`; `Unsubscribe`; `{ ua, cz }` in place of tuples.
  - String unions in place of plain strings.
- **Shared types:**
  - One `CommissionFields` type.
  - One shared module for the statement-format types that `electron` copies from the renderer by hand.
  - Typing page `create` / `update` as `Result<unknown>` removes 8 "the page reads only whether it worked" comments
    and their casts.
- **Filter typing:** the 13 "Type-only" comments on `filterInput` and the filter-marker classes in
  `services/core/fields.ts` become one documented helper type.
- **Schema:** check constraints in place of "above zero" and "at most one is set" comments.

### 3. A rename

- **Names that collide or mislead:**
  - `isTrade` (two modules).
  - `compare` vs `change` in `services/core/reports.ts`, which share a doc but treat 0 differently.
  - `parseCurrencyCode*`, also used for tickers.
  - `checked` in `src`, explained in 6 places; becomes `showIssues`.
- **Vague names:**
  - `sameRow`, `finds`, `Universe`, `must`.
  - `MOST`, `MOVES`, `NAMED`, `EARLY`, `KEEP_FILES`, `KEPT`.
  - `offsetAt` / `wallOf`, `isPartialYear`.
- **Opaque steps:** `s1` to `s6` in the proposal SQL.
- **Menu fields and the demo welcome state.**
- **In tests:** a comment above a test that says what it checks becomes the test name, or a named fixture.

### 4. A named constant instead of a number in prose

- **`electron`:**
  - The percentages and limits in `electron/services` prose: 10%, 50%, 100, 0.01, 1 day, 2 minutes, 30 seconds.
  - The magic `2000` twice in `proposals.ts` (1249, 1405).
  - The `slice(0, 8)` at `proposals.ts:1615`, which must match the key at :207.
  - The date-format scoring weights in `dateScore`.
  - The default page size 20 (two places), the 2-decimal comparison default, and the shared 500-row limit.
  - The 1 to 100 keep range of backups, and the `id * 16` record key.
  - The May 1 tax-year settlement date, and the top-list defaults.
- **Window size:** 1280 x 800 (user-interface.md 3.1), also in tests.
- **`src`:** px widths, ms delays (300 / 400 / 700), the hard-coded `'IBKR'` default broker, the `'#2563eb'` fallback
  color.

### 5. A smaller function, or explicit state instead of hidden state

- **Hidden mode flags in `services/core/converted.ts`:** `describing`, `listsTable`, `followsTransaction` and
  `keepsConverted` should be passed explicitly instead of set on the instance and read across calls. Bug 1 of
  [Bugs to check](#bugs-to-check) lives here.
- **Per-import state in `transactions.ts`:** about 12 fields on the service instance become an import-run object.
- **Long functions to split into named steps:**
  - `importStatement`, `rowIssues`, `write` and `importRows` (with its `withFileHeader` coupling).
  - The `main.ts` startup sequence.
  - The 600-line `generateDemo`.
- **Boolean parameters become options or two functions:**
  - `transactionFilter(view)`, `storedRates(bulk)`.
  - `signed`, `sorted`, `withTrades`, `mandatory`.
  - `accountColumn(false, true)`.
- **One shared function per rule:**
  - One `expectedTax()` for a rule written three times.
  - A `TaxesDueCache` in place of a Map passed through three methods.
- **Hooks and test factories:**
  - A `usePanelFollow` hook for the details-panel logic copied in four pages.
  - Named return types for the test setup factories (`approvalsSetup`, `bankSetup`, `builtInSetup` return 15-20
    closures described in prose).

### 6. Encode a rule instead of describing it

- **The IPC allowlist:** 28 "Not listed in `methods`" sentences repeat what `electron/ipc/contract.ts` already says.
  Drop them, or mark the methods with a type.
- **The service cycle:** Transaction, Proposal, Approval and Link services depend on each other and are wired with
  setters after construction. 15 A comments ("none until a source is set") collapse into one wiring point with one
  comment.
- **Commission and tax rules** spread over four field comments each become pure constraint functions.

### 7. Larger moves: approve each one separately

These are bigger than a comment PR should carry. Each is proposed as its own PR, after the area PRs:

- Merge `investments.ts` and `crypto-investments.ts` (near copies), and extract the account-column import logic
  written three times.
- Move the 9 page configs to `*.config.tsx` (removes the 9 directives).
- Split the statement-import half out of `TransactionsPage.tsx`.
- Split the long report and App component tests into named `it` cases (about 155 step comments).

### C-keep: what stays

- Business rules and their origin.
- Exported DTO field contracts, such as what `undefined` or `null` means, which rate a figure uses, and sort order.
- The page-config contract in `src/pages/data/useDataPage.ts` and `records.tsx`.
- The contracts in `src/components/data/import/`.
- The release-flow "why" lines.
- About 75 spec references to `user-interface.md`. They come in two formats, to be made one;
  `reports/investment-columns.ts:114` has no section number.

These keep their summary and lose `@param` / `@returns` lines that repeat the signature.

## D: what gets deleted

- `@param` / `@returns` lines that repeat the name and type: by far the most common.
- Summaries that say the function name in words.
- "Optional ..." / "e.g." lines that restate `?:` (reports components).
- Implementation docs in `electron/db/drizzle.ts` that repeat the interface docs in `electron/db/repository.ts`.
- Section banners, Vite template leftovers, and comments that say what the next line does.

## Proposed order of PRs

One PR per area. Each PR:
- deletes D;
- applies the approved C refactors from groups 1 to 6;
- keeps or rewords A;
- fixes the wrong and misplaced comments;
- handles B as you decide.

Behavior stays the same (the `refactor` skill). Each PR runs lint, typecheck and the tests, and has a version bump
and a changelog section for `check:release`.

1. **`electron/services/core` and `clients`.** First, because the shared constants and types (`ALL`, `NO_MATCH_IDS`,
   the collator, the filter helper type, `IsoDate`, the currency type) live here and the later PRs use them.
2. **`electron/services`: transactions, proposals, rates, fees, rules, approvals, transaction links.** Includes the
   service wiring point and the import-run object.
3. **`electron/services`: reports, valuation, balances.**
4. **`electron/services`: the other 37 files.**
5. **`electron/db`, `ipc`, `demo` and the top-level `electron` files.** Includes B1.
6. **`scripts`.** Small: mostly `@param` lines.
7. **`src` components, csv, format, styles, layout, `App.tsx`.** Includes B2 and B3 and the two reasonless
   directives.
8. **`src/pages` and `src/gallery`.** Includes B4.
9. **`tests`.** Last; includes B5 and B6.
10. **Group 7 moves**, one PR each, only those you approve.

The bugs in [Bugs to check](#bugs-to-check) are not in any of these. A separate session fixes them.

## Appendix: every A item

Grouped by area, as found. "Keep" means it stays as written; "Reword" gives the new wording or the change.

### electron/services/core and clients

Source: [comment-audit/findings-services-core.md](comment-audit/findings-services-core.md)

| file:line | quote | workaround / quirk | action |
|---|---|---|---|
| clients/errors.ts:6-7 | "`server`: HTTP 501-599 ... `client`: any other failure (500, ...)" | HTTP 500 is classed as `client` (per-URL cooldown), not `server`. This is deliberate: tests/unit/clients/http.test.ts:94 checks it. No reason is given anywhere. | Reword and add the reason. Owner to confirm the reason, likely: "500 usually means this URL's request broke the server, not that the server is down, so only this URL cools down." Keep the kind list. |
| clients/http.ts:50 | "fetch rejects only when no HTTP response arrived." | fetch semantics: a rejection means no response arrived, so the error is `unreachable`. | Keep as-is. |
| clients/http.ts:78 | "missing or empty; Number() would turn both into 0" | JS quirk: `Number('')` is 0, so the empty check must come first. | Keep. Drop the D comments next to it (79, 81). |
| clients/rates/frankfurter.ts:6 | "Cold full-range requests can take close to a minute while Frankfurter computes blended rates." | The provider is slow, so the timeout is 120 s. | Keep as-is. |
| clients/rates/frankfurter.ts:27-28 | "When `from` has no rate, the endpoint also returns the last rate it knows before it" | Provider behavior that the code keeps on purpose (one row per pair before `from`). | Keep. Could shorten to "Frankfurter adds the last rate before `from` when `from` has none; keep only the latest per pair." |
| clients/stocks/yahoo.ts:9 | "Yahoo stores prices as 32-bit floats (116.30000305175781)" | float32 noise, hence `toPrecision(7)`. | Keep as-is. |
| clients/stocks/yahoo.ts:20 | "A range without trading has no timestamps and no closes." | Why the schema has `.optional()`. | Keep. |
| clients/stocks/yahoo.ts:34-35 | "Each timestamp is the start of a trading day; a day on each side catches every time zone" | Why period1/period2 are padded and dates are read in the exchange's time zone. | Keep. |
| clients/stocks/yahoo.ts:43 | "Yahoo answers an unknown ticker with 404 and `{ chart: { result: null ... } }`" | 404 is mapped to StockNotFound by matching the message prefix. | Keep. The prefix match on `err.message` is fragile (see Notes). |
| core/time-zones.ts:58-59 | "The earlier instant that writes this wall clock; when none does, the clock went forward over it." | DST overlap and gap handling: picks the earlier instant on overlap, uses the before-offset in a gap. | Keep. Could reword: "DST overlap: take the earlier instant. DST gap (no instant matches): use the offset before the change." |
| core/coverage.ts:4 | "so a value the source published late is stored" | Sources publish late, so the last 3 days are always fetched again. | Keep as-is. |
| core/converter.ts:3 | "so id lists stay within SQLite's limits" | SQLite has a limit on variables per statement. | Keep. |
| core/converter.ts:70-72 | "`replace` rather than `insert`, since nothing is left to conflict and `insert` would look up its unique key first" | Deliberate choice of `replace` because of how the repository behaves (speed). | Keep. Shorten the first sentence: "Delete every converted row of these sources (also of currencies no longer default), then write anew." |
| core/formats.ts:67-70 | "a time zone, which is read as written and not applied" | Deliberate: a zone suffix is accepted but ignored. | Keep. |
| core/fields.ts:358 | "An empty field of a form is sent as `null`." | Renderer contract: an empty form input arrives as null, so it reports "required" rather than a format error. | Keep. |
| core/fields.ts:773 | "Text in other languages is compared trimmed and lower-cased; pluralizing it never throws." | `pluralize` library behavior on non-English text. | Keep. Drop the @param/@returns lines. |
| core/service.ts:158 | "built on first use, since subclasses set `fields` late" | TS/JS class-field init order: subclass fields are not set yet when the base constructor runs. | Keep. |
| core/service.ts:931 | "A cell of a dash alone, which some files write for no value" | Bank files use dashes for empty cells. | Keep. The list of dash kinds could go, since the regex shows it. |
| core/converted.ts:43 | "the first day of the exchange rate history" | 1999-01-01 comes from the outside world (when rate history starts, ECB/euro). | Keep. |
| core/converted.ts:949-952 | "a list of the ids they may point at, such as the rows of a large import, would not fit one query" | SQLite limit on variables, so all linked refunds are read instead of filtering by id. | Keep. |
| core/converted.ts:993-994 | "a service that corrects the rows of a write after it, such as a tax that loses its record, hands on rows from before its correction" | Odd but deliberate: the rows passed in are stale, so they are read again. | Keep. Better, fix the subclass to pass corrected rows (then the comment and the extra read can go). |
| core/converted.ts:1062 | "a download that fails, also one answered after the database closed, is only logged" | Fire-and-forget, and the DB may close before the reply comes back. | Keep. Note that `ensure` is documented "never rejects" (193), so the catch is defensive. |


### electron/services: transactions group

Source: [comment-audit/findings-services-1.md](comment-audit/findings-services-1.md)

There are 38. The setter-injection defaults are listed one by one but share one root cause: the services depend on each other in a cycle, so they are wired after construction.

| file:line | short quote | workaround / quirk | keep / reword |
|---|---|---|---|
| transactions.ts:457 | "a read that names a proposal column ... reads the view with the proposals" | `withoutProposals` sends a read to the costly view only when `JSON.stringify(args)` contains `"proposal_"`. It is a performance trick that works by sniffing strings. | Reword: "Reads that touch a `proposal_*` column go to `transactions_list`; all others go to `transactions_plain`, which skips computing proposals (slow). Detected by column name." Drop the `@param`/`@returns` lines (D). |
| transactions.ts:653 | "The core service reads the table's and the converted columns of the view, so the view is narrowed here." | Explains the `as unknown as ReadRepository<...>` double cast to the base class type. | Keep, shortened: "Cast: the base service only reads table and converted columns." |
| transactions.ts:665 | "the formats service passes it in, as it knows transactions" | Setter injection to break the formats <-> transactions cycle. | Keep. Better: one comment on a single `connect()`/wiring point (see Notes). |
| transactions.ts:916 | "One by one: a long step has more rows than a call takes arguments." | `push(...rows)` overflows the JS argument limit on large files. | Keep: "Loop, not push(...rows): spread exceeds the engine's argument limit on large files." |
| transactions.ts:1639 | "The records made of transactions, which the links service knows." | Default no-op source until `TransactionLinkService` injects it (cycle). | Keep, reword: "Injected by TransactionLinkService (circular dependency); empty until then." |
| transactions.ts:1660 | "none until a source is set" | Setter-injected by ProposalService (cycle). | Same rewording as above. |
| transactions.ts:1671 | "nothing until an approver is set" | Setter-injected by ProposalService. | Same. |
| transactions.ts:1683 | "none until a source is set" | Setter-injected by ProposalService. | Same. |
| transactions.ts:1694 | "none until a source is set" | Setter-injected by ApprovalService. | Same. |
| transactions.ts:1697 | "nothing until a source is set" | Setter-injected by ApprovalService. | Same. |
| transactions.ts:1718 | "One by one: a long step has more rows than a call takes arguments." | Same argument-limit quirk (duplicate of 916). | Keep, or extract a `pushAll(target, items)` helper that carries the one comment. |
| transactions.ts:1835 | "by the rule of `transaction_proposals`" | JS copies a rule that the SQL view also encodes. The two must stay in sync. | Keep and make it explicit: "Must match the SQL view `transaction_proposals`." |
| transactions.ts:2052 | "`|| 0`: money out of no transaction is 0, not -0." | Avoids JS negative zero. | Keep. |
| transactions.ts:2184 | "halves away from zero, as SQLite's `round(x, 2)`" | JS rounding has to match SQLite so the JS status equals the view's status. | Keep: "Matches SQLite round(x, 2) (half away from zero) so the status agrees with the view." |
| proposals.ts:207 | "as `rule_result_labels` makes it" | `currentKey` copies the key format the SQL view builds. 1615 depends on it through `slice(0, 8)`. | Keep: "Must match the key built by the SQL view `rule_result_labels`." Add a constant for the 8 parts (see Notes). |
| proposals.ts:642 | "The numbers are those of the stored rule, which is undone: the issue is never answered." | Returns `{ok:false, issues: []}` on purpose so `inTransaction` rolls back the rule save. The real answer leaves through the closure variable `asked`. | Keep: "Fail with no issues to roll back the save; the counts are returned through `asked`." |
| proposals.ts:1324 | "The fee of a row is told by the limit of Commission of transaction, also while the rule is disabled." | Odd but deliberate: the transfer rules read the commission rule's percent even when that rule is off. | Keep. |
| proposals.ts:1404 | "A few transactions read only their own rows ... never every row of every statement." | Performance heuristic with threshold 2000. The same magic 2000 also appears, uncommented, at 1249. | Keep the reason and add `const TARGETED_ROWS_MAX = 2000` for both sites. |
| proposals.ts:1556 | "The undo of an import tells its changes after its writes, so one of those is read only while the transaction still has the amount after." | Cross-module event-order quirk between `revert` (transactions.ts) and the `onWritten`/`onChanged` listeners. | Keep, reword: "On undo, `onChanged` fires after `onWritten`; an entry applies only while the amount still equals `after`." |
| rates.ts:89 | "a download that ends after it writes nothing" | Async download outlives a database switch. The guard flag stops it writing to a closed DB. | Keep. |
| rates.ts:127 | "Stops the downloads before the database of the service is closed, as a switch to another database does" | Same lifecycle reason. | Keep. |
| rates.ts:319 | "The client's queue applies its waits after a failure; a later write or sync asks again." | Swallows the error on purpose: backoff lives in the client. | Keep. |
| rates.ts:352 | "The client's queue applies its waits after a failure; the caller falls back to stored rates." | Same. | Keep. |
| fees.ts:150 | "a list of ids is one SQL variable each, and SQLite limits them" | SQLite host-parameter limit, so reads are chunked to 500. | Keep. |
| fees.ts:164 | "measured to cross near 5,600" | Performance threshold that was measured. See Notes: the constant is 4000. | Keep. Reword if 4000 is a chosen safety margin ("crossover measured near 5,600; 4000 leaves margin"). |
| fees.ts:167 | "measured on 10 years with 2,500 such fees, 7 ms per 500 transfers against 19 ms for one read" | Threshold that was measured. | Keep. |
| rules.ts:519 | "Whether a filter or a selection names a count of `rules_list`, so only that view can answer it." | Same string-sniff trick as transactions.ts:457, using a regex on `JSON.stringify(selection)`. The counts are expensive. | Keep the reason ("counts are costly; only the counting view has them"). The regex hack itself should become a column inspection (C). |
| rules.ts:648 | "The conditions go with their rule." | Relies on a DB foreign-key cascade (only the `rules` row is deleted). | Keep: "Conditions, results, categories and periods are removed by FK cascade." |
| rules.ts:659 | "Only Vacations, which is never inserted, has categories and periods." | Explains why two destructured fields are discarded with `void`. | Keep. |
| rules.ts:677 | "The row of the rule is written whatever changed, so it carries the time of the change." | Deliberate no-op update to bump `updated_at`. | Keep. |
| built-in-rules.ts:19 | "The first values of the six built-in rules; the migration that adds them writes the same." | Data copied into a migration that must stay identical. Also stale: there are 7 kinds (see Notes). | Keep the contract and fix the count: "Must match the seed values in the migration that adds the built-in rules." |
| built-in-rules.ts:510 | "It follows what `touches` compares and what the pools of `ProposalService` are read by, so it changes together with them." | Coupling across modules that the code does not enforce. | Keep. |
| built-in-rules.ts:714 | "A day back: with a time on one side only, money in may be dated a day before money out." | Quirk of bank data in the outside world. | Keep. |
| approvals.ts:150 | "nothing until a source is set" | Setter injection from ProposalService (cycle). | Same rewording as the transactions.ts setters. |
| approvals.ts:156 | "`ProposalService`, which sets it, writes the reviews." | Same. | Same. |
| transaction-links.ts:201 | "An amount rounded to two decimals; never -0." | `|| 0` avoids negative zero. | Keep. |
| transaction-links.ts:238 | "Runs the write of the records that follow their transactions" (default runs it directly) | Setter-injected by ApprovalService (cycle). | Same rewording. |
| transaction-links.ts:241 | "`ApprovalService`, which sets it, does not take it for an edit of the user." | Same. | Same. |


### electron/services: reports group

Source: [comment-audit/findings-services-2.md](comment-audit/findings-services-2.md)

| file:line | quote | quirk | action |
|---|---|---|---|
| balances.ts:37 | "the `amount_range` list filter, which is not a field: it is only typed here, so the filter DTO names it" | Type-level trick: a non-field is intersected into `Fields` only so `FilterDtoOf<Fields>` includes it. | Reword: "`amount_range` is a list filter, not a field: it is added to the type only so `FilterDtoOf` includes it." |
| balances.ts:110 | "The core service reads the table's and the converted columns of the view, so the view is narrowed here, in one place." | Justifies the `readRepository as unknown as ReadRepository<BalanceDto & ConvertedColumns>` double cast. | Reword: "ConvertedService reads only the table and converted columns, so the joined view is cast down to them here." |
| tax-fee-reports.ts:720 | "A hidden fee of 0 is one without a rate: only a loss of 0.01 or more is a hidden fee." | 0 is a sentinel for "no rate"; works only because real hidden fees are >= 0.01. Also see Notes 7 (two sources of truth). | Keep, reword: "FeeService gives a hidden fee without a rate as 0; a real hidden fee is at least 0.01, so 0 means unconverted." Better fix: `amount: number \| null` from FeeService. |
| portfolio-valuation.ts:612 | "Only the first row is needed: the rows are not counted." | Passes `1` as the `knownTotal` argument of `ReadRepository.list` (db/repository.ts:175) to skip the COUNT query; the result's `total`/pages are then fake. | Reword: "A known total of 1 skips the COUNT query; this result's total and pages are not used." Better fix: a `first()` / `limit` read on the repository. |
| investment-reports.ts:417 | "a list of ids is one SQL variable each, and SQLite limits them" | SQLite bound-parameter limit; chunking by `IDS_PER_READ = 500`. | Keep as-is. |


### electron/services: other files

Source: [comment-audit/findings-services-3.md](comment-audit/findings-services-3.md)

Same pattern in many files, grouped first:

**A1. NUL-prefixed added import columns.** These are header names the service adds to the parsed file so the added column can never collide with a header in the user's file. None of the comments says why it uses `\u0000`.
- transfers.ts:157 `sideCell` "Header of the column an import adds to its file for a side"; transfers.ts:160 `NO_ACCOUNT`
- record-accounts.ts:31 `ACCOUNT_CELL`, :34 `NO_ACCOUNT`, :202 `ACCOUNT_ID_CELL`, :205 `NO_ACCOUNT_ID`
- cards.ts:93 `ACCOUNT_CELL`, :96 `NO_ACCOUNT` (copy of record-accounts)
- Reword, kept once in one shared module: "Starts with NUL so it never equals a header of the user's file."

**A2. Filter-only keys in the `Fields` type.** The type names keys that the runtime `fields` object does not hold, so filter DTOs can be typed. Also the `declare readonly filterInput` "Type-only" fields. The code alone looks wrong without these comments.
- accounts.ts:125 "Type-only: value accepted by the filter DTO under this field's key." (`declare readonly filterInput`)
- record-accounts.ts:55 `AccountInstitutionFilter` "Type-only: the list filter by the institution..."; record-accounts.ts:221 (same Type-only line)
- taxes.ts:46 (Type-only), :74 `YearByFilter` "Type-only: the list filter `yearBy`...", :107 "They are not fields of a tax, so `fields` does not hold them", :148 "`yearBy`, `linked`, and `refund` are only filters, so the object does not hold them."
- commissions.ts:55 (same), :138 "`linked` is only a filter, so the object does not hold it."
- investments.ts:61, crypto-investments.ts:63, dividends.ts:50, incomes.ts:50, expenses.ts:51, cards.ts:60 "...which are not fields: they are only typed here, so the filter DTO names them."
- Keep the reason, but say it once: add a helper type such as `WithListFilters<F, { linked: LinkedFilter; ... }>` (or a `FilterOnlyField<T>` class) that holds the A comment, and drop the per-file copies.

**A3. Faking an empty ticker or code to reuse the "is required" message.**
- stock-prices.ts:422 "A price without a stock is answered as one with an empty ticker: \"Stock is required\"."
- investments.ts:235, crypto-investments.ts:206 ("empty code: \"Asset is required\""), dividends.ts:160
- Keep as is, or extract `requireStock(input)` and keep the comment there once.

**Other A items:**

| file:line | quote | quirk | action |
|---|---|---|---|
| accounts.ts:107 | "Its checksum is not checked." | the IBAN check is deliberately format-only | keep |
| transfers.ts:147 | "(\"-\" or U+2212)" | bank files use the Unicode minus | keep |
| transfers.ts:338 | "can be a day apart: money may arrive a day before it left" | dates with and without a time can differ by a day across time zones | keep; also name the `-1` (see C) |
| transfers.ts:465 | "Transfers have no unique key, so rows are counted ... `max(0, N - M)`" | duplicate detection counts copies, so reloading a statement still works after linking | keep (or move to docs) |
| transfers.ts:573 | "date of a side made of a transaction ... is not checked against today" | the future-date check is waived | keep |
| transfers.ts:1022 | "Written also when the type stays: both sides carry the time of the merge." | no-op write to bump `updated_at` | keep |
| transfers.ts:1042 | "The side that stays carries the time of the split too." | same | keep |
| transfer-sides.ts:255 | "an import writes thousands of them" | rates are batched for speed | keep |
| transfer-sides.ts:272 / :277 | "Transfers have no key... nothing is written over." / "As `upsert`." | the Repository methods throw on purpose | keep; reword :277 to "Throws: no unique key." |
| transfer-sides.ts:287 | "written whatever changed, so it carries the time of the change" | no-op write to bump time | keep |
| transfer-sides.ts:359 | "one that does undoes the whole write" | throws so the DB transaction rolls back | keep |
| stock-prices.ts:37 | "weekends and exchange holidays" | outside-world reason for the 10 days | keep |
| stock-prices.ts:137 | "a download that ends after it writes nothing" | guard against writing to a closed or switched DB | keep |
| stock-prices.ts:184 | `stop()` doc | same; the doc is also misplaced (see Notes) | keep, move |
| stock-prices.ts:195 | "Syncing from here on, so the deleted and the fetched prices are announced together" | order dependency: tracker start before delete | keep |
| stock-prices.ts:294 | "tried once per symbol for the first day it needs" | loop guard against refetch | keep |
| stock-prices.ts:317 / :325 | "The symbol changed meanwhile: these closes are of the old one" | race with a symbol edit during a download | keep |
| stock-prices.ts:497 | "one close on many stocks and days is never meaningful" | bulk edit deliberately disabled | keep |
| statement-formats.ts:19, :24, :30, :38 | "the shape of `FormatFilter` / `FormatStep` / `AmountSign` / `StatementFormat` of the renderer" | renderer types copied by hand, must stay in sync | remove by sharing one type module (see C Type); until then keep |
| commissions.ts:253 | "Under the account: a form sets the institution of a commission by its account only." | issue put on another field for the UI | keep |
| commissions.ts:366 | "a type is taken with spaces around it" | the `matchKey` trim quirk | keep |
| institutions.ts:32 | "none for a missing code, so institutions without a code never match" | `undefined` key on purpose | keep |
| institutions.ts:175 | "so a label keeps its key once an import adds the institution it names" | key stays stable while an import runs | keep |
| institutions.ts:287 | "the row check that needs the code runs only once every field is valid" | ordering quirk of the base service | keep |
| statement-imports.ts:347 | "A value that goes back may not fit the values another import left" | undo can fail on constraints | keep |
| taxes.ts:38 | "the first year of the exchange rate history" | outside reason for 1999 | keep |
| taxes.ts:275 | "Run with no taxes too: it checks the patch" | call made only for its side effect | keep |
| investments.ts:181 / crypto-investments.ts:181 | "The list view has the asset class ... besides the base columns." | `as unknown as` cast | keep |
| crypto-currencies.ts:247 | "The stored order knows the quantity of every year only" | sorts in memory because the view cannot sort by year | keep |
| income-categories.ts:38 | "An empty field of a form is sent as `null`" | renderer sends `null` | keep |
| data-transfer.ts:133 | "Links of fees and of refunds are not written." | known gap: Export All loses links | keep; check the owner knows round-trip loses links |
| data-transfer.ts:146 | "The byte order mark tells Excel the file is UTF-8" | Excel quirk | keep |
| data-transfer.ts:184 / :189 | "so they go first" / "Reverse order: a table is emptied before the tables it points at." | FK delete order | keep |
| files.ts:33 | "so Cyrillic names open correctly" | Excel quirk | keep |
| services.ts:148 | "Build one set per database: converted services subscribe ... in their constructors." | constructor side effects | keep |
| incomes.ts:137 / expenses.ts:137 | "Loads categories in one query to avoid an N+1 query loop when importing." | why the override exists | keep |
| transaction-history.ts:61 / :113 | "so those of one second keep it" / "A stable sort" | relies on stable sort order | keep |
| time-zones.ts:23 (and :38) | "on 1 January and on 1 July" | catches standard and daylight time in both hemispheres; the comment does not say so | reword: "1 January and 1 July, to catch standard and daylight time in either hemisphere." |


### electron/db, ipc, demo, top-level

Source: [comment-audit/findings-electron-other.md](comment-audit/findings-electron-other.md)

| file:line | quote | quirk / reason | action |
|---|---|---|---|
| app-menu.ts:3 | "`app.name` is the `name` of `package.json` ... so it is never changed" | package name also names the data folder; product name lives elsewhere | keep; make it the single copy (main.ts:92 and menu.ts:166 repeat it) |
| data-folder.ts:3 | "The name of the app before 1.0.0" | history: old folder name | keep |
| logger.ts:45 | "Logging must never break the app (disk full, folder removed)." | deliberately swallowed error | keep |
| main.ts:35 | "🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x" | vite-plugin-electron template quirk; stale (package.json has vite 8.3.8) | verify the quirk still exists; delete if not, else reword "Bracket access keeps Vite's define plugin from replacing it at build time." |
| main.ts:39 | "a packaged app gets it from its bundle (electron-builder reads build/)" | icon only needed in dev | keep |
| main.ts:55-56 | "A run from a git worktree, where `.git` is a file ..." | git quirk + reason for per-worktree data | keep; extract `isGitWorktree()` so only the "why" stays |
| main.ts:73 | "not read through `app.getPath('logs')`, which makes the folder" | Electron side effect | keep |
| main.ts:85-87 | "The lock is kept in the folder of the data, so it is taken after the move" | Electron lock creates the folder; order dependency | keep |
| main.ts:92 | "names the product, not `app.name`" | same as app-menu.ts:3 | shorten to "See PRODUCT_NAME." or delete |
| main.ts:144 | "Shown once the page has painted ... not as an empty white window" | avoid white flash | keep |
| main.ts:152 | "A hidden window would otherwise slow its timers and animations down." | Chromium background throttling | keep |
| main.ts:180-182 | "Quit when all windows are closed, except on macOS ..." | platform convention (template text) | reword: "macOS apps stay running without windows." |
| main.ts:191-192 | "On OS X it's common to re-create a window ..." | platform convention (template text) | reword: "macOS: a Dock click with no window opens one." |
| main.ts:314-317 | "A generation blocks the main process, so the windows are first told ..." | sync work blocks main; must paint first | keep |
| main.ts:384 | "A download of the services of a database that was swapped out fails on its closed connection: only logged." | known failure mode accepted | keep |
| main.ts:398 | "The downloads ... end without writing it once it is closed." | relies on services' closed-connection behavior | keep |
| main.ts:415-417 | "two animation frames of its page, or `PAINT_WAIT_MS`" | double rAF = after paint (browser quirk) | keep, say why: "Two frames: the first runs before paint." |
| menu.ts:166 | "the role `appMenu` names its items by `app.name`" | Electron role quirk | keep (short) |
| backup-schedule.ts:34-37 | "`grand-capital-auto-*.db` of the name before 1.0.0, which still counts in Keep" | history; plus safety rule "Only such a file is ever deleted" | keep |
| demo/demo-database.ts:141-142 | "does not wait for the disk after each write: a demo a crash leaves damaged is deleted and generated again" | deliberate unsafe pragmas for speed | keep |
| demo/demo-database.ts:152-153 | "downloads ... end without touching the connection once it is closed" | relies on closed-connection behavior | keep |
| db/connection.ts:67 | "Splitting by a captured group puts the digit runs at the odd indexes." | JS `split` quirk | keep |
| db/connection.ts:81 | "SQLite's built-in lower() which is ASCII-only [em-dash]" | SQLite limitation | keep; remove the em-dash: "SQLite's lower() is ASCII-only; this one lowers Cyrillic too." |
| db/drizzle.ts:243 | "The source as a plain table type, which drizzle's write builders accept." | drizzle typing quirk | keep |
| db/drizzle.ts:268 | "written in chunks ... so large batches stay within SQLite's limits" | SQLite limits | keep (point at CHUNK_SIZE) |
| db/drizzle.ts:274 | "inside another transaction it becomes a savepoint" | drizzle nested transaction behavior | keep |
| db/drizzle.ts:292 | "skips drizzle's per-query SQL building" | drizzle perf | keep (one line) |
| db/drizzle.ts:358-360 | "skips drizzle's per-query SQL building that dominates large writes" | drizzle perf | keep (one line) |
| db/drizzle.ts:432-433 | same perf reason for `updateById` | drizzle perf | keep (one line) |
| db/drizzle.ts:456-457 | "`$onUpdate` columns take a placeholder too, since drizzle would otherwise compute their value once" | drizzle prepared-statement quirk | keep |
| db/drizzle.ts:649 | "A null never clashes in a unique index" | SQLite semantics | keep |
| db/drizzle.ts:682 | "Keeps OR chains under SQLite's expression depth limit (1000) and parameters under its variable limit (32766)." | SQLite limits | keep |
| db/drizzle.ts:688-690 | "filling an omitted one as drizzle's insert does" | mirrors drizzle internals | keep |
| db/drizzle.ts:702-705 | "drizzle encodes the value of a placeholder without looking for `null` ... issues/6525" | drizzle bug | keep as is |
| db/drizzle.ts:770-772 | "Drizzle stores the two kinds in different places, hence the two loops" | drizzle internals | keep this part; delete the examples and em-dashes (765-768) |
| db/migrator.ts:28 | "the SQL error, which Drizzle keeps as the cause of the error it throws" | drizzle error shape | keep |
| db/migrator.ts:37 | "Drizzle records `when` as `created_at` of the migration" | drizzle internals | keep |
| db/proposal-options.ts:142-143 | "kept in temporary tables ... as a select that names it in common table expressions is nested too deep for SQLite" | SQLite nesting limit | keep |
| db/proposal-options.ts:154-155 | "made inside a write that is undone, they would be undone with it" | temp tables must be created outside transactions | keep |
| db/query.ts:118 | "number columns match as SQLite stores them (`1234.5`, `100.0`)" | SQLite text cast | keep |
| db/query.ts:136-138 | "SQLite takes at most 32,766 values in one query" | SQLite limit | keep; share the constant with drizzle.ts:683 (both 500) |
| db/repository.ts:4-5 | "SQLite's default applies (nulls first for `asc`, last for `desc`)" | SQLite default | keep |
| db/seed/seed.ts:15-16 | "deliberately not exported from the db barrel, so `@db` -> `@services` -> `@db` never forms a cycle" | import cycle avoidance | keep |
| schema/approvals.ts:74-77 | "text, as the prepared insert of the items would store a null of a column of JSON as the text `null`" | same drizzle bug as drizzle.ts:702 | keep; add the issue link |
| schema/proposalCandidates.ts:35 | "A unique of SQLite does not compare nulls: one index for the candidates without a target, one for those with one." | SQLite semantics | keep |
| schema/proposalCandidates.ts:49-50 | "a delete by a foreign key never reads the partial indexes above" | SQLite planner quirk | keep |
| schema/proposalCandidates.ts:255-258 | "How many options ... counts as its rule's: every one of them, so the rules agree in a Choice" (`REVIEWED_OPTIONS = 1000`) | sentinel value hack | keep; reword "A count no rule reaches, so ..." |
| schema/transactionRecords.ts:55-56 | "the views of the proposals read it in place of the view, which nests too deep there" | SQLite nesting limit | keep |


### scripts and src UI

Source: [comment-audit/findings-scripts-src-ui.md](comment-audit/findings-scripts-src-ui.md)

#### scripts

| file:line | quote | quirk | action |
|---|---|---|---|
| generate-rates-seed.ts:36 | "The default pairs are synced from the year of the earliest record" | A stub records source (`earliestDate: () => SEED_START`) makes the app's sync start at the seed start | keep |
| release-flow/check.ts:18 | "It is told by the gate itself, never by the clone" | The Quality gate checkout has one commit. A shallow local clone looks the same, so the gate has to say it is the gate | keep |
| release-flow/check.ts:162 | "The website writes the ends of lines its own way." | GitHub returns the PR body with CRLF | reword: "GitHub returns the PR body with CRLF line ends." |
| release-flow/cli.ts:53 | "GitHub ends an error at the end of its line" | GitHub workflow commands end at a newline, so `%` and `\n` must be escaped as `%25` and `%0A` | reword: "Workflow commands end at a newline: escape % and newlines (%25, %0A) so a long message stays one error." |
| release-flow/context.ts:69 | "A program may end without reading all of its input" | Writing stdin to a child that has exited raises EPIPE, which is ignored; the exit code decides | keep |
| release-flow/dev-database.ts:37 | "The full history: a merge that took the folder of main would hide the commits" | git history simplification hides branch commits after a merge that took main's version of the path | keep |
| release-flow/dev-database.ts:115 | "lsof ... ends with 1 when there are none" | lsof exits 1 when no process has the file open | keep |
| release-flow/drizzle.ts:36 | "drizzle-kit ends with 0 after this error too" | drizzle-kit exits 0 after "Interactive prompts require a TTY" | keep |
| release-flow/git.ts:31 | "In a clone whose history is cut it may be missing, and git then says only that there is none" | merge-base in a shallow clone fails without saying why | keep |
| release-flow/git.ts:60 | "In a clone whose history is cut, \"no\" may mean only that the way between the two is missing." | is-ancestor in a shallow clone can return a false "no" | keep |
| release-flow/git.ts:65 | "Anywhere else it would cut the history of the repository, for all of its worktrees" / "Use it, not `origin/main`, which other worktrees move too" | `fetch --depth=1` makes the shared repo shallow, and `origin/main` is shared across worktrees | keep |
| release-flow/git.ts:185 | "The code is the number of conflicts, 127 at most; above it, git failed." | git merge-file exit-code contract | keep |
| release-flow/git.ts:203 | "1 means conflicts, and only together with a tree." | git merge-tree exit-code contract | keep |
| release-flow/github.ts:71 | "A push to a draft leaves a skipped run on its commit, and a newer run cancels the one before it." | GitHub check-run behaviour | keep |
| release-flow/local-checks.ts:4 (2nd para) | "it rebuilds better-sqlite3 for Electron" | The build rebuilds the native module for Electron's ABI, so it must run after the unit tests (Node ABI) and before e2e | keep |
| release-flow/merge.ts:66 | "right after a push, the pull request may still name the commit before it" | GitHub PR head lags a push, so git ls-remote is asked | keep |
| release-flow/merge.ts:119 | "An answer can be lost on the way" | gh can fail even though the merge happened, so the PR state is checked again | keep |
| release-flow/migrations.ts:93 | "Drizzle runs only a migration later than the last one a database ran." | Drizzle migrator compares `when` timestamps, not names | keep |
| release-flow/ready.ts:55 | "GitHub takes a moment for it, and marked ready before that, the Quality gate would run on the commit before." | PR head lags a push | keep |
| release-flow/temporary.ts:10 | "drizzle-kit compares paths, and the temporary folder of macOS is a link." | macOS `/var` is a symlink to `/private/var`, so the path goes through realpath | keep |

#### src

| file:line | quote | quirk | action |
|---|---|---|---|
| App.tsx:176 | "Setting the state then would leave an update that changes nothing in the queue, and React would apply it over the pages kept at the next switch" | A no-op React state update queued while nothing waits would be applied later over the kept pages, so the signal is dropped by a ref check | keep |
| App.tsx:385 | "The elements of the last commit, read once in the render where the page changes" | A ref is read during render on purpose (goes with the `react-hooks/refs` disable at :382) | keep |
| benign-errors.ts:1 | "ResizeObserver could not deliver every resize within one animation frame" | Browser "ResizeObserver loop" error is harmless | keep summary, drop `@param` |
| components/base/ComboInput.tsx:133 | "Picked before the field loses the focus, which would close the list." | mousedown fires before blur, so the pick happens on mousedown with preventDefault | keep |
| components/base/Dialog.tsx:30 | "Radix also renders hidden inputs for a checkbox or a dropdown inside a form" | Radix bubble inputs are `aria-hidden` and must be skipped by the autofocus selector | keep |
| components/base/Dialog.tsx:56 | "The page opens the dialog with its own button, not a Radix trigger, so the frame remembers where to return." | Without a Radix trigger, focus return is done by hand | keep |
| components/base/Dialog.tsx:72 | "without one, Radix focuses X, the first button." | Radix default autofocus | keep |
| components/base/IconField.tsx:83 | "the last groups never reach the top." | Scroll-spy cannot mark the last groups, so a chip click pins the mark | keep |
| components/base/MultiSelect.tsx:126 | "a button cannot hold another one." | HTML: no nested buttons, so the X overlays the trigger | keep |
| components/base/RefreshPill.tsx:15 | "Chrome measures sticky from the padding edge of the scroll container." | Chromium sticky offset quirk | keep |
| components/base/Select.tsx:96 | "No asChild: Radix wraps the label in a fragment, which cannot take the props asChild passes." | Radix Select.Value limitation | keep |
| components/base/Select.tsx:132 | "Not by `data-state`: the tooltip around the option writes its own state there." | Tooltip and Radix item collide on `data-state` | keep |
| components/base/Select.tsx:134 | "A disabled option keeps pointer events, so its hint shows; Radix does not pick it." | Disabled elements get no hover, so pointer events are kept and Radix still blocks selection | keep |
| components/base/Switch.tsx:41 | "so hover still triggers when the switch itself is disabled." | Disabled controls fire no pointer events | keep |
| components/base/Tabs.tsx:69 | "Radix focuses the tab from script on mouse down, which the browser may show with the keyboard focus ring" | Radix and Chromium focus-visible quirk | keep |
| components/base/ToggleGroup.tsx:71 | "on the button itself it would take over its pressed state." | Tooltip trigger overwrites Radix `data-state` | keep |
| components/base/ToggleGroup.tsx:90 | "Radix sends '' when the selected button is clicked again" | Radix single ToggleGroup deselect | keep |
| components/base/Tooltip.tsx:25 | "switching `open` between a value and undefined would make Radix warn." | Controlled vs uncontrolled warning | keep |
| components/base/Tooltip.tsx:32 | "Focus that Tab did not move, such as the focus a closed dialog gives back ... Skip when disabled so ... Select.Item never blocks their own onFocus" | Radix tooltip opens on programmatic focus, and preventDefault would break Select.Item | keep (second sentence in the same style as the first) |
| components/base/date-mask.ts:17 | "`new Date` reads years 0 to 99 as 1900 to 1999" | JS Date legacy | keep |
| components/base/escape.ts:1 | "A dialog sees Esc before the field does, so the field cannot stop it" | Radix Dialog listens for Esc on document (capture) | keep |
| components/base/useMask.ts:13 | "React writes the masked value back, which moves it to the end." | Controlled input caret jump | keep |
| components/base/useMask.ts:27 | "Nothing changes, so there is no render: put the text and the caret back here." | React skips the render when the state is equal, so the DOM is fixed by hand | keep |
| components/data/DataTable.tsx:190 | "The table keeps the values of a row while its data is the same array; new columns ... need their values read again." | TanStack caches row values per data identity, so `columnDefs` is a deliberately unused memo dependency (hence the disable at :192) | keep and move the reason onto the directive line |
| components/data/import/FilterStep.tsx:232 | "a blank one cannot be the value of an option." | Radix Select forbids `''` as an item value, so the index is used | reword: "Radix Select forbids '' as a value, so an option is its index." |
| components/data/import/FormatSetupStep.tsx:181 | "The same file picked again is a change too." | `<input type=file>` fires no change for the same file unless its value is cleared | reword (both copies): "Cleared so that picking the same file again fires change." |
| components/data/import/MapStep.tsx:6 | "a dropdown value cannot be empty" | Same Radix rule as above (also behind `noFormat = '-'` in StatementWizard.tsx:212, which does not say so) | keep; give StatementWizard.tsx:212 the same reason |
| components/data/import/UploadStep.tsx:37 | "Moving onto the icon, a text, or the button inside is still over the area." | dragleave fires when the pointer enters a child | keep |
| components/data/import/UploadStep.tsx:66 | "The same file picked again is a change too." | Copy of FormatSetupStep.tsx:181 | reword as above |
| components/data/panelLoad.ts:53 | "After the effects of this render: a load ended by its cleanup may be followed by the next one, which starts in the same commit" | queueMicrotask waits past the effect cleanup and re-run of one commit | keep |
| components/data/panelLoad.ts:69 | "After the sections started their loads in the effects of this render" | Same microtask ordering trick | keep |
| csv/read.ts:19 | "The mark is not text in any encoding: a Windows one would read it as letters, such as \"п»ї\"" | A UTF-8 BOM decoded as cp1251 or 1252 becomes letters | keep |
| layout/DemoBar.tsx:72 | "which it starts once this has painted: the app does not answer until it ends" | The main process blocks while it generates and waits for this overlay to paint first (electron/main.ts:316) | keep, and name the other side: "(electron/main.ts waits for this paint)" |
| layout/Header.tsx:112 | "by the place of the key, so they work in every keyboard layout." | `event.code` instead of `event.key` | keep |
| styles/index.css:91 | "No font family may be named after a text style below (body, title, ...)." | Tailwind v4 makes a `font-*` utility from every `--font-*` theme key, which would clash with the `@utility font-body` text styles | reword: "Tailwind makes a font-* utility from each --font-* key; a family named like a text style (body, title) would clash with the utilities below." |


### src/pages and src/gallery

Source: [comment-audit/findings-src-pages.md](comment-audit/findings-src-pages.md)

#### A1. `window.api` looked up lazily because the preload sets it after module load in tests (20 sites, same text)
Every site has the same quote: "Looked up on each call: `window.api` is set by the preload, after this module loads in tests."
Sites: AccountsPage.tsx:97, CardsPage.tsx:95, CategoriesPage.tsx:36, CommissionsPage.tsx:127, CryptoCurrenciesPage.tsx:27,
CryptoInvestmentsPage.tsx:105, CurrenciesPage.tsx:41, DebtsPage.tsx:146, DividendsPage.tsx:76, ExpensesPage.tsx:76,
IncomeCategoriesPage.tsx:41, IncomesPage.tsx:59, InstitutionsPage.tsx:33, InvestmentsPage.tsx:92, RatesPage.tsx:111,
StockPricesPage.tsx:78, StocksPage.tsx:136, TaxesPage.tsx:151, TransfersPage.tsx:391, shared/currency-choices.ts:9 (all src/pages/).
- Quirk: test setup and module load order. A module-level `window.api.x` would be read before the preload mock exists.
- Action: keep, but in one place. Add a helper (e.g. `shared/api.ts`: `export const api = <K extends keyof Api>(k: K) => () => window.api[k]`)
  with this comment once: "Read on each call, not at import: in tests the preload sets `window.api` after page modules load."
  Then delete the 19 copies.

#### A2. Backend sorts by category id, not by name (deliberate or known odd behavior)
- src/pages/ExpensesPage.tsx:104 | "The backend sorts expenses by category id, not by the category name (user-interface.md 5.1)."
- src/pages/IncomesPage.tsx:88 | "The backend sorts incomes by category id, not by the category name (user-interface.md 5.5)."
- Keep as-is. The spec says this, but users may read it as a bug, so ask the owner whether it is still wanted.

#### A3. Platform or library quirks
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

#### A4. Outside-world reason: the online source publishes with a one-day lag
- src/pages/RatesPage.tsx:75 | "Yesterday's local date ...: the latest rate the online source has published." | Keep.
- src/pages/StockPricesPage.tsx:69 | "Yesterday's local date ...: the latest close the online source has." | Keep (see Notes: stale use site).
  Both should live in one shared `yesterdayDate()` with one comment.

#### A5. Deliberate: send invalid or empty input as-is, so the backend's validation names the error (17 sites)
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


### tests

Source: [comment-audit/findings-tests.md](comment-audit/findings-tests.md)

Platform, library, and outside-world facts the code cannot show. All stay. Some could be worded more plainly.

| file:line | quote | quirk | action |
|---|---|---|---|
| component/setup.ts:32 | "The tests of a file share one page, and the page keeps the pointer where a test left it" | Vitest browser mode reuses one page per file, and the pointer position carries over between tests | keep |
| component/wait.ts:4-7 | "`expect.element` looks for a missing element at growing intervals ... noticed up to half a second late" | Vitest `expect.element` polls with backoff | keep the summary; drop `@param`/`@returns` |
| component/tooltip.ts:5 | "Waits until a tooltip shows, 300 ms after the hover" | app tooltip delay (a magic number, see C) | keep the fact; take the delay from the source constant |
| component/base/Select.test.tsx:100 | "While the list is open, Radix hides the rest of the page from the accessibility tree." | Radix aria-hidden on the outside | keep |
| component/base/Tooltip.test.tsx:21 | "Radix decides on the next pointer move whether the pointer left for good" | Radix pointer-grace logic needs an extra move | keep |
| component/reports/DonutChart.test.tsx:113 | same text as Tooltip.test.tsx:21 | same | keep; or move into a shared `leaveForGood(locator)` helper with the comment once |
| component/base/Tooltip.test.tsx:89 | "Radix also renders the text once more, hidden, for screen readers." | Radix duplicate hidden tooltip text | keep |
| component/base/useLoadingIndicator.test.tsx:18 | "Only timeouts are fake: React and the animation frame keep the real clock." | `vi.useFakeTimers({toFake})` needed for React and rAF | keep |
| component/data/DataTable.test.tsx:165 and :214 | "which a mix reports as `color(srgb r g b)` in parts of 1" | Chromium serializes `color-mix()` as `color(srgb ...)` | keep once: the `rgb()` helper is defined twice; move it to `component/token-color.ts` |
| component/data/DataTable.test.tsx:380 and :433 | "10ch rounds to a fraction of a pixel under the drawn text." | sub-pixel rounding of `ch` widths | keep |
| component/layout/App.test.tsx:548 | "Read from the page itself: an open dialog hides the header from roles." | Radix aria-hidden while a modal is open | keep |
| component/layout/App.test.tsx:754 | "The test browser draws scroll bars over the content" | overlay scroll bars in the test Chromium | keep |
| component/layout/App.test.tsx:2392 | "Dispatch click without Playwright's pre-click scrollIntoView" | Playwright scrolls before it clicks | keep |
| component/reports/StackedBarChart.test.tsx:47 | "so Playwright never targets the tooltip cursor path" | Recharts tooltip cursor intercepts the click | keep the reason, drop the "Clicks the center of a bar path" part (D) |
| component/reports/DonutChart.test.tsx:189 | "elementFromPoint skips what ignores it" | `pointer-events:none` and `elementFromPoint` | keep |
| component/reports/DonutChart.test.tsx:238 | "Measured in the bundled font, not in a fallback shown while it loads." | web font load race | keep |
| component/reports/DonutChart.test.tsx:260 | "On Linux, Chromium rounds the advance of each glyph to whole pixels" | platform text metrics | keep |
| component/reports/CategorySparklineGrid.test.tsx:63 | "Wait for Recharts to render curves and dots." | Recharts draws after mount | keep, or reword: "Recharts draws the curves after the first render." |
| component/tokens.test.tsx:64 | "Resolve modern CSS color spaces ... via Chromium's canvas color engine." | `getComputedStyle` keeps `oklch()`; a canvas turns it into RGB | keep |
| component/pages/YearComparisonPage.test.tsx:302 | "Out of sight, the tabs are not in the accessibility tree: found in the DOM." | hidden elements leave the a11y tree | keep |
| component/pages/DataPage.test.tsx:588 | "Hidden elements are out of the accessibility tree, so they are found by their text and tag." | same | keep |
| component/base/Button.test.tsx:256 | "The pointer may still be where an earlier test left it" | shared page pointer; see Notes: probably obsolete since setup.ts:32 | check, then delete with the `unhover()` |
| component/base/TextButton.test.tsx:10 | same text | same | same |
| component/base/IconButton.test.tsx:106 | "Room above, so the pointer of an earlier test does not hover a button." | same | same (and the `pt-16` wrapper) |
| component/reports/DonutChart.test.tsx:25 | "The page is shared with the tests before: a mouse left over the place of the donut would open its tooltip." | same | same (and the `beforeEach`) |
| e2e/app.spec.ts:19 | "Electron shows its own menu until the app has opened its database and set the menu." | Electron default menu | keep |
| e2e/app.spec.ts:637 | "Electron types `click` as a bare Function" | Electron typing gap behind a cast | keep |
| e2e/app.spec.ts:646 | "The generation blocks the main process, through which Playwright reads the page" | Playwright-Electron goes through the main process | keep |
| unit/setup.ts:41 | "SQLite takes far longer to compile them than to run them." | prepare cost | keep |
| unit/setup.ts:56 | "A database a test closed has nothing to compare." (matches the better-sqlite3 TypeError text) | better-sqlite3 error on a closed DB | reword: "better-sqlite3 throws this TypeError once a test closed the database: nothing to compare." |
| unit/global-setup.ts:29 | "In watch mode a migration can change between the runs." | Vitest watch rerun | keep |
| unit/rates/helpers.ts:20-24 | "Like the real httpRequest, it rejects as offline ... Like Frankfurter, when `from` has no rate it also returns the last rate before it, within `LOOKBACK_DAYS`" | the fake copies the real API's quirks | keep; it is the contract of the fake |
| unit/stock-prices/helpers.ts:17 | "Like the real `httpRequest`, it rejects as offline without recording a call" | same | keep |
| unit/release-flow/world.ts:53 | "with its columns and its filter on lines apart, so two changes of it merge in git" | git line-based merge | keep |
| unit/release-flow/world.ts:202 | "A commit the pull request still names, for this many looks, after the branch got another one." | GitHub reports a stale `headRefOid` for a while | reword: "GitHub keeps reporting the old head commit for a few reads after a push." |
| unit/release-flow/world.ts:225 | "Every push to a draft leaves a skipped run on its commit." | GitHub Actions on drafts | keep |
| unit/release-flow/world.ts:281 | "The files of git that hold the path of the folder a world is in." | git writes absolute paths into config, worktree `.git` and gitdir, so a copied world must rewrite them | reword: "git writes absolute paths here; a copied world rewrites them." |
| unit/release-flow/world.ts:390-391 | "GitHub makes that commit itself, and makes none, so runs no gate, when the two conflict." | GitHub `refs/pull/N/merge` | keep |
| unit/release-flow/world.ts:467 | "as an app that was killed leaves it: with the files of its last writes" | WAL and shm files; the copy is taken before `close()` on purpose | keep; add "copied before close, so the WAL still holds the writes" |
| unit/release-flow/dev-database.test.ts:90 | "With the folder of main exactly, this merge would hide the commits of the branch from a short history." | git shallow-history and tree-equal merge behavior | keep |
| unit/release-flow/main-checkout.test.ts:33 | "In a file of its own: what it records is every path of the process." | fs spy sees the whole worker process | keep |
| unit/approvals/approvals.bank.test.ts:4 | "Days after the records were made, whose time SQLite sets by its own clock." | SQLite `CURRENT_TIMESTAMP`/`strftime` ignores fake timers | keep |
| unit/approvals/approvals.reviews.test.ts:5 | same | same | keep; or a shared constant `SQLITE_CLOCK_SLACK_DAYS` with the comment once |
| unit/transaction-history/transaction-history.test.ts:40 (in the block at :37) | "as SQLite takes it by its own clock" | same | keep |
| unit/transaction-history/transaction-history.test.ts:226 | "SQLite writes the time a record was made by its own clock." | same | keep |
| unit/transactions/transactions.status.test.ts:118 | "SQLite stamps `created_at` by its own clock" | same | keep |
| unit/transactions/transactions.status.test.ts:139 | "SQLite takes at most 32,766 values in one query" | SQLITE_MAX_VARIABLE_NUMBER | keep; better as a named constant that the test and the source share |
| unit/db/prepared-writes.test.ts:35 | "A prepared statement of drizzle writes the null of a boolean as false, and the null of JSON as the text `null`." | drizzle prepared-statement null encoding bug | keep (key workaround doc) |
| unit/db/prepared-writes.test.ts:29 | "`null` for SQL `NULL`, `text` for the text `null`" | same, from the SQLite side | keep |
| unit/db/memory-db.test.ts:21 | "`__drizzle_migrations` keeps its own times" | drizzle migration table | keep |
| unit/db/memory-db.test.ts:35 | "They run work on the database instead of telling a setting." | some SQLite pragmas act instead of reporting | keep |
| unit/db/migrator.test.ts:15 | "as a version of before `__app_migrations` did: Drizzle alone" | history of the migrator | keep |
| unit/rules/rules.file.test.ts:225 | "A file written before the rules had it." | older file format | keep |
| unit/clients/yahoo.test.ts:13 | "the market opens at 09:30 New York time" | Yahoo timestamps are market open | keep |
| unit/core/time-zones.test.ts:21 | "Moscow kept UTC+04:00 the whole year from 2011 to October 2014" | tz database history | keep |
| unit/core/time-zones.test.ts:29, :36, :43, :48, :53 | DST transitions of Prague, Auckland, Chatham | real DST rules | keep (or move into the `it` names) |
| unit/renderer/csv/read.test.ts:50 | "0x96 is a dash in all three" | Windows code pages | keep |
| unit/renderer/csv/read.test.ts:52 | "letters at the same bytes in 1252 and 1250" | same | keep |
| unit/renderer/csv/read.test.ts:57 | "'příliš' reads as 'pøíliš' in 1252" | same | keep |
| unit/transfers/transfers.merge.test.ts:59 | "10.30 - 9.27 is 1.0300000000000011 as a number." | IEEE float | keep |
| performance/transactions.large.test.ts:45 | "One statement longer than a function call takes arguments" | V8 max argument count (spread) | reword: "130,000 rows exceed V8's argument limit for a spread call." |
| performance/reconciliation.large.test.ts:154-155 | "Measured near 1,500 ms here, against 10 ms ... the cause is not found yet." | unexplained slow write, limit loosened | keep; also listed under B |

## Bugs to check

Every bug or suspected bug the audit found; 19 was found during PR 1. None is part of the comment cleanup PRs; a
separate session fixes them, each with a failing test first (`tdd`).

- **Confirmed** means the code was read and does what the entry says. Whether that is wrong may still need your call.
- **Possible** means a comment and the code disagree, or an auditor reported it and the code was not read to the end.

### 1. A nested write ends the outer write's skip of conversions

- **Where:** `electron/services/core/converted.ts:1077-1084`, `writing()`.
- **What:** it sets `keepsConverted` from the patch, then sets it to `false` in `finally`. The sibling helpers save
  the value before and restore it (`followsTransaction` at :786-792, `onTable` at :624).
- **How sure:** confirmed in code.
- **Likely effect:** if a write runs inside another `writing()` (for example from an `afterWrite` hook), the outer
  write converts its rows again after the inner one ends. That is extra work, or converted rows rewritten when the
  patch did not touch the converted columns.
- **How to verify:**
  - Find every caller of `writing()` and every path where one can run inside another.
  - Write a test with a nested write that spies on the conversion.

### 2. `minLength` of a text field applies to optional fields too

- **Where:** `electron/services/core/fields.ts:218` (doc), `:229` (code).
- **What:** the doc says `minLength` is the shortest value "of a mandatory field". The code also applies it to the
  optional schema.
- **How sure:** confirmed in code. Either the doc or the code is wrong.
- **Likely effect:** an optional text field with `minLength` rejects a short value that is not empty.
- **How to verify:**
  - List the `StringField`s built with `minLength` that are used optionally.
  - Check their feature docs in `docs/` for which behavior is meant.

### 3. Stock price dialog: the default date goes stale after midnight

- **Where:** `src/pages/StockPricesPage.tsx:76` (module-level `config`), `:132` (`defaultValue: yesterdayDate()`).
- **What:** `yesterdayDate()` runs once, when the module loads. `RatesPage` builds the same field when the page
  opens.
- **How sure:** confirmed in code. The comment at :131 describes it, so it may be known.
- **Likely effect:** with the app left open past midnight, Add stock price defaults to the day before yesterday.
- **How to verify:** a component test that loads the page, moves the clock past midnight with fake timers, opens Add,
  and checks the Date field.

### 4. The view a read goes to is chosen by searching the arguments as text

- **Where:**
  - `electron/services/transactions.ts:469`: `withoutProposals`, `JSON.stringify(args).includes('"proposal_')`.
  - `electron/services/rules.ts:520`: `namesCounts`, `/"(pending|conflicts)"/`.
- **What:** a search text or a filter value that contains `"proposal_` or `"pending"` also matches, because quotes
  stay in the serialized text.
- **How sure:** confirmed in code.
  - Only false matches are possible. Every proposal column starts with `proposal_` (`PROPOSAL_COLUMNS` at
    `transactions.ts:372`), so no read that needs the full view misses it.
- **Likely effect:** such a read goes to the heavier view. The result should be the same and only slower.
- **How to verify:**
  - A test that searches transactions for `"proposal_x` and rules for `"pending"`, checking the result and which
    repository answered.
  - Better, pick the view from the column names instead of from text.

### 5. Transaction `original_currency`: catalog code or crypto code?

- **Where:**
  - `electron/db/schema/transactions.ts:72`: "A code of the catalog."
  - `electron/db/schema/transactions.ts:104-105`: a transaction in a crypto currency is not converted.
  - `electron/db/schema/cryptoCurrencies.ts:8`: a crypto code is "never the code of a currency of the catalog".
- **What:** the two schema comments cannot both be right.
- **How sure:** possible.
- **Likely effect:** if a transaction in a crypto currency can exist, the field doc is wrong. If not, the view handles
  a case that cannot happen.
- **How to verify:**
  - Import or create a transaction in a crypto code (such as `BTC`) on an account of a crypto exchange, and see
    whether `CurrencyCodeField` accepts it (`transactions.ts:268`).
  - Check `docs/transactions.md`.

### 6. One write measured 150 times slower than an identical one

- **Where:** `tests/performance/reconciliation.large.test.ts:154` (B5).
- **What:** "Measured near 1,500 ms here, against 10 ms for the same record made right after the 10,000 above: the
  cause is not found yet." The limit is raised to 3,000 ms to cover it.
- **How sure:** confirmed by the measurement in the test; the cause is unknown.
- **Likely effect:** the first write of this kind after a large import takes about 1.5 s. Possible causes are a cold
  cache, a statement that is not prepared yet, a missing index, or a refresh that only the first write triggers.
- **How to verify:**
  - Profile that write in the test, and log the SQL with timings.
  - Run `EXPLAIN QUERY PLAN` for its statements.
  - Compare with the second write.

### 7. Top expenses clamps `limit`; top incomes and the tax-fee tops reject it

- **Where:**
  - `electron/services/expense-reports.ts:596-597`: clamps to 1..50.
  - `electron/services/income-reports.ts:410` and `electron/services/tax-fee-reports.ts:201, 527`: reject through
    `limitIssues`.
- **How sure:** confirmed in code. Whether the difference is intended is open.
- **Likely effect:** `limit: 0` or `limit: 100` returns 1 or 50 expenses, but an error for incomes and taxes.
- **How to verify:** check `docs/reports.md` and the report docs for which is specified; a test per report.

### 8. Tax-fee report: totals and breakdown count unconverted hidden fees from two sources

- **Where:** `electron/services/tax-fee-reports.ts:720` (`totalsBy` treats `amount === 0` as unconverted), against
  `totals` reading `FeeService.transferHiddenFees().unconverted`.
- **How sure:** possible.
- **Likely effect:** the two agree only while a hidden fee of 0 always means "no rate". A real fee of 0, or a change
  to that convention, makes the count of unconverted fees differ between the totals and the breakdown.
- **How to verify:** a test with one hidden fee without a rate and one real fee of 0; compare `totals` with `totalsBy`.

### 9. Expense growth: doc and code disagree with one year of data

- **Where:** `electron/services/expense-reports.ts:253` (doc of `growth_percent`), against `categoryGrowth` (about
  :1361-1369).
- **What:**
  - The doc says the latest year is used "if only one"; the code returns `null` when only one eligible year exists.
  - The doc also leaves out the `selected_year` branch.
- **How sure:** possible.
- **Likely effect:** a category with one year of expenses shows no growth. That is either right with a stale doc, or
  a missing value.
- **How to verify:** check `docs/reports.md` (expense growth); a test with a category that has one year of data.

### 10. Coverage sorts alphabetically, not by degree

- **Where:** `electron/services/balance-checks.ts:529` and the coverage column.
- **What:**
  - `coverage` sorts as text: `covered < none < partly`.
  - The doc says text sorts ignoring case, which holds only for the two name columns.
- **How sure:** possible.
- **Likely effect:** sorting balance checks by coverage gives an order that is not none, partly, covered.
- **How to verify:** sort by coverage in a test or in the app; check the spec of balance checks.

### 11. Order relies on things nothing states

- **Where:**
  - Trades, where buys come before sells only because `buy` sorts before `sell` as text.
  - `electron/services/capital-reports.ts:362`, which relies on a stable sort.
- **How sure:** possible.
- **Likely effect:** renaming an operation value, or changing the sort, reorders same-day trades or report rows.
- **How to verify:** a test with a buy and a sell on the same day, and with equal sort keys in the capital report.

### 12. `-0` handled in some rounding helpers, not others

- **Where:**
  - `debts.ts:621` and `transaction-links.ts:202` turn `-0` into `0`.
  - `transfers.ts:98`, `fees.ts:145` and `built-in-rules.ts:68` do not.
- **How sure:** possible.
- **Likely effect:** a transfer or fee amount that rounds to `-0` could show as `-0.00`, or compare oddly in a key.
- **How to verify:** a test with amounts that round to `-0` in a transfer and a fee; one shared `round2` in core.

### 13. Bank review counts depend on SQL text matched by `.replace()`

- **Where:** `electron/db/schema/proposalCandidates.ts:273-280`, `reviewedOptions`.
- **What:** it patches the output of `countingOptions` and `REVIEW_OPTIONS` by replacing literal SQL text. If that
  text changes, the replace does nothing and no error is raised.
- **How sure:** confirmed in code (the fragility). No current bug is known.
- **Likely effect:** after an edit to `countingOptions`, the options of transactions under Bank review are counted as
  normal ones, without any error.
- **How to verify:** assert that each replace changed the string, or build the SQL from parts.

### 14. `startServices` and `rates.ensure` "never reject"

- **Where:**
  - `electron/services/services.ts:729-734`.
  - `electron/services/core/converted.ts:1062-1063`, against the "never rejects" doc at :193.
- **What:**
  - The doc of `startServices` sits above `stopServices`, and its "never rejects" claim is unproven: it awaits
    `rates.syncAll()` and `stockPrices.sync()` directly.
  - The caller at `electron/main.ts:385` catches and logs, so a rejection costs only a log line.
  - `converted.ts` catches rejections of `rates.ensure`, which its doc says never rejects.
- **How sure:** confirmed in code that the doc is misplaced and that rejections are caught. Whether the syncs can
  reject is possible.
- **Likely effect:** none for the user today; the contracts are not trusted by their own callers.
- **How to verify:** tests that make the rate and price clients throw, and check whether `syncAll` and `sync` reject
  or resolve with an issue.

### 15. HTTP 500 is treated as a client error

- **Where:** `electron/services/clients/errors.ts`; tested at `tests/unit/clients/http.test.ts:94`.
- **What:** a 500 answer starts a cooldown for that URL only, not for the whole server. No comment says why.
- **How sure:** confirmed and deliberate (tested); the reason is missing.
- **Likely effect:** a server that fails every request with 500 is asked again for each URL.
- **Decided:** deliberate. No logic change; PR 1 adds the reason as an A comment (third-party APIs sometimes answer
  500 for what should be a 4xx, so a 500 does not mean the service is down).

### 16. Unknown tickers are recognized by the text of an error message

- **Where:** `electron/services/clients/stocks/yahoo.ts:44`: ``err.message.startsWith(`HTTP 404 ${url}`)``.
- **How sure:** confirmed in code (the fragility). No current bug is known.
- **Likely effect:** if the message format of the HTTP client changes, an unknown ticker becomes a generic error with
  a cooldown instead of "stock not found".
- **How to verify:** a `status` field on `ClientError`, and a test of a 404 that checks the result kind.

### 17. The fee crossover constant differs from the measurement in its comment

- **Where:** `electron/services/fees.ts:164`: says measured near 5,600; `ONE_PASS_IDS = 4000`.
- **How sure:** possible (perhaps a deliberate margin).
- **Likely effect:** speed only. Between 4,000 and 5,600 fees, the slower path may be used.
- **Decided:** the comment is stale. PR 2 removes the wrong number; the constant stays.

### 18. Smaller ones

- **`built-in-rules.ts:191`:** a module-level `dayNumbers` Map that is never cleared.
  - Possible slow memory growth over a long session; probably small, since there are few dates.
  - To verify, count its entries after several refreshes.
- **`partialYear` in `income-reports.ts` and `tax-fee-reports.ts`:** these return the caller's `currentPeriod` object
  itself, while `cash-flow-reports.ts` copies it.
  - Harmless unless someone mutates the result.
  - To verify, consolidate the 4 copies into one.

### 19. Import `columns`: a header the mapping leaves out

- **Where:** `electron/services/core/service.ts:67-68` (doc of `ImportOptions.columns`), against `:596-598` in
  `importRows`.
- **What:** the doc says a header not listed "maps to the field of the same name". The code maps it to `''`, so the
  column is not read, and the inline comment at :596 says so.
- **How sure:** confirmed in code. Either the doc is stale or the code is wrong.
- **Likely effect:** an import with a partial mapping ignores the columns the mapping leaves out, even when they have
  the name of a field.
- **How to verify:** check `docs/import.md` for what a mapping does with other columns; a test that imports with a
  mapping that leaves out a column named like a field.

### Checked, not bugs

- **`electron/services/expenses.ts:136, 158`:** the comments say only `mandatory` and `regular` come from the
  category, while the code also defaults `subscription` to false. Categories have no subscription column, and
  `docs/expenses.md:39` says a missing subscription means none. Only the comment is incomplete.
- **`electron/services/data-transfer.ts:133`:** "Links of fees and of refunds are not written" by Export All. This is
  specified (`docs/data-storage.md:302`), so it is intended, not a gap. Note that a round trip through Export All and
  Import All loses those links.
- **`electron/services/statement-imports.ts:130`:** `NO_IDS = [0]`, unlike `[-1]` elsewhere. It is safe because no
  statement import has id 0.
