# Comment audit: tests/

Scope: everything under `tests/` (unit, component, e2e, performance, contract, seed; `tests/fixtures/` holds only CSV
files, no comments). Helper and fixture files were read in full: `tests/component/*.ts`, `component/layout/shell-api.ts`,
`component/pages/transfer-fixtures.ts`, every `tests/unit/**/helpers.ts`, `unit/setup.ts`, `unit/global-setup.ts`,
`unit/db/files.ts`, `unit/account-balances/statements.ts`, `unit/release-flow/world.ts`, all of `tests/e2e`,
`tests/performance/{scale,stored,timing}.ts`, `tests/contract`, `tests/seed`. For the `*.test.ts(x)` files every comment
was extracted (1992 comment blocks, about 2400 comment lines) and read, with the code around it read where the kind was
not clear.

## Counts

Comments counted as blocks: a JSDoc block, or a run of `//` lines, is one comment. A trailing `// ...` on a code line is
one comment. The A, B, and directive counts are exact. The C and D split is an estimate (about +-10%).

| folder | A | B | C (refactor) | C-keep | D | total comments |
|---|---|---|---|---|---|---|
| tests/unit (tests, ~330 files) | 25 | 1 | 175 | 376 | 150 | 727 |
| tests/unit (helpers/setup/world, 45 files) | 11 | 0 | 95 | 52 | 65 | 223 |
| tests/component (tests, ~128 files) | 24 | 0 | 330 | 302 | 205 | 861 |
| tests/component (helpers, 7 files) | 3 | 0 | 8 | 12 | 7 | 30 |
| tests/e2e | 3 | 0 | 8 | 7 | 2 | 20 (+2 directives) |
| tests/performance | 2 | 1 | 75 | 25 | 21 | 124 |
| tests/contract | 0 | 0 | 0 | 2 | 0 | 2 |
| tests/seed | 0 | 0 | 0 | 3 | 0 | 3 |
| **total** | **68** | **2** | **691** | **779** | **450** | **1990 (+2 directives)** |

The B item in performance (`reconciliation.large.test.ts:154`) is also an A item; it is counted in both columns, so the
row adds up to one more than its total.

C-keep is so large because most inline `//` comments in unit tests give the arithmetic or the domain rule behind an
expected value (`// 150 is half of what was received.`). That is the useful kind of comment in a test, and it stays.

## A items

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

## B items

| file:line | exact text |
|---|---|
| performance/reconciliation.large.test.ts:154 | `// Measured near 1,500 ms here, against 10 ms for the same record made right after the 10,000 above: the cause is` / `// not found yet.` |
| unit/income-categories/income-categories.references.test.ts:10 | `/** Services on one DB, with an income in each of these categories (the income service does not exist yet). */` (stale: `services.incomes` exists now; the setup still inserts through `DrizzleRepository`. Switch to `services.incomes.create` and drop the parenthesis.) |

No TODO, FIXME, XXX, HACK, "for now", or "temporary" (in the deferred sense) anywhere under tests/. The only
`test.skip` is `e2e/app.spec.ts:17`, which has a reason string (macOS-only menu). `describe.skipIf(!HEAVY)` in
performance is by design.

## Directives

| file:line | directive | reason |
|---|---|---|
| e2e/fixtures.ts:15 | `/* eslint-disable react-hooks/rules-of-hooks -- ... */` | given: "`use` here is Playwright's fixture callback, not React's use() hook" (A, keep) |
| e2e/fixtures.ts:43 | `/* eslint-enable react-hooks/rules-of-hooks */` | closes the one above |

No `@ts-expect-error`, `@ts-ignore`, `@ts-nocheck`, `istanbul`, `c8 ignore`, or `prettier-ignore` under tests/.

## C items by remedy

### Rename / name the test (the test-specific remedy)

- Step comments inside long tests, about 155: `CapitalReportPage.test.tsx:592-734` (14: `// KPI strip`, `// Export CSV`,
  `// Cards view` ...), `CashFlowReportPage.test.tsx:395-616` (25), `ExpensesReportPage.test.tsx:372-889` (28),
  `IncomesReportPage.test.tsx:352-701` (15), `InvestmentsReportPage.test.tsx:719-854` (11),
  `TaxesFeesReportPage.test.tsx:538-826` (19), `App.test.tsx:2309-3823` (about 30 Back-navigation steps: `// Open Reports →
  Expenses and switch to 2024`, `// Other navigation forgets the way back` ...), `ReportTable.test.tsx:282-299, 469-475`,
  `StackedBarChart.test.tsx:146,151`, `WaterfallChart.test.tsx:37-50`. Each one is a test that does too much. Split the
  test into `it(...)` cases named by the comment (with shared render in `beforeEach` or a setup helper), or use
  `test.step` if the steps must share state. The comments then go away.
- Trailing case labels: `unit/categories/categories.validate.test.ts:35-39` (`// 3-digit shorthand not supported`,
  `// 7 chars`, `// missing #` ...), `unit/expenses/expenses.conversion.test.ts:328-331, 366`,
  `unit/expenses/expenses.list.test.ts:91-93,169,213`, `unit/expenses/expenses.totals.test.ts:26,39,40,76,85,96,97`,
  `unit/tax-fee-reports/*.test.ts` trailing `// hidden fee 8`, `// (10 + 6 + 8) / 2`,
  `unit/clients/frankfurter.test.ts:78`, `unit/clients/yahoo.test.ts:87`. Use `it.each` with a named case
  (`{ name: 'missing #', value: '6fd2cf' }`), or a named variable (`const hiddenFee = 8`).
- `component/layout/App.test.tsx:766-773`: eight trailing labels (`// Hide menu`, `// Previous year` ...) on a list of
  header elements. Use a named list of `{ name, element }` or locate each by role/name.
- Comments above a test that say what it checks (about 90 in unit, 60 in component), e.g.
  `unit/transfers/transfers.import.test.ts:141-356` (`// A direction alone gives no side.`, `// A description alone
  names no side.`), `unit/refunds/refunds.mirror.test.ts:107-235`, `unit/transfers/transfers.fields.test.ts:62-128`,
  `component/pages/TransferDialog.test.tsx:142-393`, `component/data/Pagination.test.tsx:102-123`. Where the comment
  starts a separate assertion group, it is the name of a missing `it`. Where it is the whole test, it duplicates the
  `it` name: fold it into the name.
- Unclear names: `unit/account-balances/statements.ts:9` `operations` (counter): rename to `nextBankTransactionId`.
  `transfer-fixtures.ts:92,96` `outgoing`/`incoming`: rename to `outgoingOnly`/`incomingOnly`, and the comments go.
  `e2e/fixtures.ts:9` boolean fixture `welcome`: rename to `keepWelcomeDialog`.
  `unit/ipc/helpers.ts:75` boolean param `trusted`: use an options object, `newIpc({ trusted: false })`.
  `unit/demo/helpers.ts:15` `servicesOn` is fine; `unit/reports/helpers.ts:11` `newReportServices` only re-exports
  `newExpenseServices` with another clock: inline it or name it `expenseServicesAt(TODAY)`.

### Extract function / shared helper (duplicated fixture docs)

- `createServices(memoryDb(), new FakeRatesClient(() => undefined), now)` with "Every service on one in-memory DB
  without online rates..." appears in 18 helper files (`income-categories`, `institutions`, `stocks`, `taxes`,
  `commissions`, `dividends`, `investments`, `crypto-investments`, `income-reports`, `investment-reports`, `portfolio`,
  `tax-fee-reports`, `taxes-due`, `cash-flow-reports`, `capital-reports`, `ipc`, `data-transfer`, `balances`). Extract
  `offlineServices({ db, now, prices, chooseFolder, takeSnapshot })` in `unit/helpers.ts`. All those summaries collapse to
  the function name.
- `createServices` takes positional `undefined`s (`unit/data-transfer/helpers.ts:26-34`,
  `unit/stock-prices/helpers.ts:52`), which is why their `@param` lines are needed. An options object on
  `createServices` (source change) or on the wrapper above removes them.
- "Stores a rate." with `rate(date, from, to, value)` is defined 8 times (`account-balances`, `capital-reports`,
  `income-reports`, `investment-reports`, `portfolio`, `tax-fee-reports`, `reports`, and `balances` as `addRate`). Use
  `addRate` from `balances/helpers` everywhere.
- "Stores a close of a stock, by its ticker." (3), and the ticker lookup `stock`/`tradedIn` (3): extract
  `setStock(services, ticker, values)`.
- "An income category with the tax rate of each given year." is defined 3 times (`income-reports`, `tax-fee-reports`,
  `taxes-due`): extract `incomeCategory(services, name, rates)`.
- `trade/buy/sell` of VT with `Math.round(quantity * price * 100) / 100` is defined 4 times (`capital-reports`,
  `investment-reports`, `portfolio`, plus `cash-flow-reports`): extract `vtTrades(services, brokerId, date)`.
- `approvals/helpers.ts:149` and `:215`: the same `later` with the same doc. Extract `moveClocks(clock, seconds)`.
  `shown`/`answer`/`expenseOf` are also duplicated between `reviewsSetup` and `bankSetup`.
- `proposals/helpers.ts:78` `file`, `:149` `cash`, `:181` `importRows`: three copies of the header-from-row-keys
  plus `Step n` building. Extract `stepsOf(rows, steps)` once; the long JSDoc on `file` (`:71-77`) shrinks to its defaults.
- Component pages: "Today's local date as `YYYY-MM-DD`" (9 files), "The page for 2025 in EUR." (14), "A `X.list` that
  answers with these rows and records every request" (21), "Picks an option of a dropdown; the list opens outside the
  dialog" (4), "Every currency of the backend ... defaults EUR, USD, UAH" (5), "Opens the filter panel." (4), "Wide enough
  for the (400px) panel to leave the table in reach" (6). Extract to `tests/component/pages/page-helpers.ts`:
  `todayLocal()`, `renderPageFor(year, currency)`, `recordingList(rows)`, `pickOption(screen, field, name)`,
  `CURRENCIES`, `openFilters(screen)`, `widenForDetailsPanel()`. Each of those comments then exists at most once.
- e2e/app.spec.ts:166, :219, :281, :521 ("The app opens on Transactions before the account exists: open it again from
  another page.") and :339, :407, :463 (same for Reconciliation): extract `reopenTransactions(page)` and
  `openReconciliation(page)`, each with the reason once.
- e2e/app.spec.ts:131: the long setup block of an account plus a format. Extract `createNorthbankFormat(page)`.
- Performance: "Every day of the data: about 10 years before the test clock's today, 2026-03-15." (8 files), "The day
  of the `n`-th of `count` records spread evenly over the data." (7), "Runs a report and fails when the fastest of three
  runs takes `LIMIT_MS` or longer." (9), "Milliseconds `run` takes" (3), "Three buys of 2 for each sale of 1 per stock:
  positions only grow." (5), "One dataset of about 10 years shared by the tests, one report per test so each reports its
  own duration." (8). Move to `performance/data.ts`: `TEN_YEARS_OF_DAYS`, `spreadDay(n, count)`,
  `expectFastest(limit, run)` in `timing.ts`, `timed(run)`, `growingTrades(...)`.
- `unit/rates/rates.resync.test.ts:18`, `stock-prices.resync.test.ts:10`, `stock-prices.sync.test.ts:10`: "Waits for a
  sync started in the background to end." Extract `settled(services)` in a helper.
- "Makes a record of a table of the whole amount of a transaction with these values." (3), "The descriptions of the
  transactions the filters keep, A to Z." (3), "What a listed row says of the approval" (2), "Gives the expense of a
  transaction a description, as the user does." (2): move to `approvals/helpers.ts` / `proposals/helpers.ts`.

### Named constant

- `unit/db/files.ts:8` "`when` ... 1_700_000_000_000 plus its index by default": `const FIRST_JOURNAL_WHEN = 1_700_000_000_000`.
- `unit/files/files.test.ts:70` "The first bytes of every PNG file.": `const PNG_SIGNATURE = ...`.
- `component/tooltip.ts:5` 300 ms, `component/reports/ReportSection.test.tsx:188` "from 300 ms, at least until 700 ms",
  `component/base/useLoadingIndicator.test.tsx:41,59` "399 ms since it showed", `component/base/StatusBadge.test.tsx:42`
  "past the tooltip delay", `App.test.tsx:1630` "past the least time of Checking", `App.test.tsx:995` "1,000 ms it stays at
  most": import the delay constants from `src` (`TOOLTIP_DELAY_MS`, `SPINNER_DELAY_MS`, `SPINNER_MIN_MS` ...) and write
  `SPINNER_MIN_MS - 1`.
- `component/layout/App.test.tsx:28` and `component/settings/SettingsDialog.test.tsx:42` (spec-ref user-interface.md 3.1,
  the window size): one shared `APP_WINDOW_SIZE` constant, ideally the same one Electron uses. The spec-ref then lives in
  one place.
- `component/reports/CategorySparklineGrid.test.tsx:66,72` (`"4 3"` dash array, `r="4"` vs `r="2"`): export
  `PARTIAL_DASH`, `SELECTED_DOT_R` from the component.
- `component/pages/CashFlowReportPage.test.tsx:546` "Columns: Month(0), Gross(1), ... LiquidCash(9)": read cells by header
  name (`cellOf(row, 'Liquid Cash')`) instead of index.
- `unit/currencies/currencies.favorite.test.ts:74`, `currencies.move.test.ts:19,70` "seed: EUR=1, USD=2, UAH=3, CZK=4":
  `const SEEDED_ORDER = ['EUR', 'USD', 'UAH', 'CZK']` and assert against it.
- Fixture defaults stated in docs ("`-10 EUR` on 2026-03-03 by default", "100 EUR on 2026-03-10" ... about 60 helper
  JSDocs, e.g. `approvals/helpers.ts:27,108,159`, `proposals/helpers.ts:72`, `transactions/helpers.ts:30`,
  `transfers/helpers.ts:20,25`, `fees/helpers.ts:35-57`, `taxes/helpers.ts:12`, `dividends/helpers.ts:25`,
  `investments/helpers.ts:25`): name the default object (`const DEFAULT_ROW = { date: '2026-03-03', original_amount: -10 }`)
  and spread it. A reader then sees the defaults in the code.
- `unit/record-accounts/helpers.ts:7` and `unit/refunds/helpers.ts:7` "the five tables that take refunds": the constant
  exists (`refunds/helpers.ts:35 TABLES`). Rename it to `REFUNDABLE_TABLES` and type `add` by it.
- `component/pages/transfer-fixtures.ts:28` "In the order `accounts.choices()` gives them: Cash first.": C-keep, or name
  it `ACCOUNTS_AS_CHOICES_ORDERS_THEM`.

### Type / union

- `unit/approvals/helpers.ts:12-17, 106-114, 162-170`, `proposals/helpers.ts:10-15, 41-48`, `transaction-links/helpers.ts:9-15`,
  `rules/rules.from-record.test.ts:6`, `proposals.auto.test.ts:5`, `proposals.save-rule.test.ts:7`,
  `proposals.rows.test.ts:6`, `proposals.trades.test.ts:6`, `transaction-history.test.ts:37`: big summaries that list
  every returned helper ("`spend` imports money out of Black, `ruleFor` stores a Sure rule ..."). These setups return
  15-20 loose closures. Give them a named return type with a one-line doc per member, or split them (for example
  `bankSetup` into `bankRows()` plus `readByBankId()`). The prose list is then no longer needed and cannot go stale.
- `component/fake-api.ts:26` "true when it starts, false when it ends": the boolean parameter of `emitDemoGenerating`.
  Use `emitDemoGenerating('started' | 'ended')`, or two methods.
- `unit/ipc/helpers.ts:16` `EVENT = {} as IpcMainInvokeEvent` "the test's `isTrusted` decides": C-keep.

### Encode rule

- `unit/data-transfer/helpers.ts:296` "A debt is added by hand: no file of debts is imported." `FILES` includes
  `debts.csv`, but `fill` skips it. Encode it as `const EXPORT_ONLY = ['debts.csv', 'statements.csv']` and derive the
  import list from `FILES` minus that.
- `unit/rates/helpers.ts:71` "the default pairs need rates from 2021-01-01" with `RECORDS_FROM = '2021-01-05'`: the
  start-of-month rule is implicit. Either C-keep, or add `HISTORY_FROM = '2021-01-01'` next to it.

### Move to docs

- `performance/scale.ts:1-4` (how to run the heavy set), `contract/*.test.ts:4`, `seed/seed-files.test.ts:7`: how to run
  them. These fit in `docs/` or the testing section of README, but they are short and help at the point of use. Keep.

### Keep (C-keep, about 779)

Mostly the arithmetic or domain rule of an expected value (`fees.candidates.test.ts:27` "Below 10% of the side they
match, newest first"; `cash-flow-reports.trends.test.ts:46-87` year-by-year growth; `reports.summary.test.ts:223`
"11 categories spending 110, 100, ..., 10: total 660"), fixture facts the test relies on (`capital-reports.accounts.test.ts:6`
"At the end of 2025: Black holds 500 EUR and 100 USD (90 EUR) ..."), and the timing of async component tests
(`ReconciliationPage.test.tsx:1763` "The first Approve answers only once the second click came"). Also why a value was
measured: performance "Measured near 75 ms" (`classification-rules.large.test.ts:517,526,576,586`,
`reconciliation.large.test.ts:191,236,271`, `cash-flow-reports.large.test.ts:9` "measured at 231-242 ms"). Keep these.
They could move into a named limit (`const LIMIT_MS = 200; // measured near 75 ms`), but the comment is still the reason.

Spec refs: `App.test.tsx:28` and `SettingsDialog.test.tsx:42` (user-interface.md 3.1), merged by the shared constant
above. `portfolio.gains.test.ts:4` "The example of the design" (no file named; add the doc path). No other spec refs in
tests/.

## D patterns

1. `@param`/`@returns` that repeat the name or type (about 38 blocks): `component/tooltip.ts:6-7`, `component/wait.ts:8-9`,
   `component/fake-api.ts:48-49`, `unit/global-setup.ts:16-17`, `unit/db/files.ts:63-64, 73-75`,
   `unit/account-balances/statements.ts:14-18, 71`, `performance/stored.ts:16-18, 31-33, 42-44`, `performance/timing.ts:7`,
   `unit/ipc/helpers.ts:31, 75-77`, `unit/rates/helpers.ts:75-77`, `world.ts:378-379, 468-469`. Only a few say more than
   the name ("`null` is a canceled dialog" in `data-transfer/helpers.ts:17`, keep that one).
2. A summary that says the function name in words (about 300): "Stores a rate." (8), "Opens Add Expense." / "Opens Add
   Tax." / "Opens the filter panel." (about 25), "The texts of the column headers of the table." (about 10), "Creates a
   bank of this name." (`balances/helpers.ts:16`), "Id of the broker IBKR." (`investments/helpers.ts:20`), "The status of
   a transaction." (`debts/helpers.ts:91`), "Removes the folders of the tests of a file." (`world.ts:80`), "Pushes the branch
   and opens its pull request." (`world.ts:360`), "Number of categories in the first-launch seed file."
   (`e2e/app.spec.ts:7`), "Clicks an item of the File menu" (`e2e/app.spec.ts:631`).
3. "A X with defaults for every prop the test does not set." (about 12 component files: `DataTable`, `DetailsPanel`,
   `FeeChooser`, `FeesSection`, `ForSection`, `Pagination`, `ReportSection`, `ReportTable`, `DonutChart` ...). The
   `Partial<Props>` signature already says it.
4. "X with its own state, reporting every change to `onChange`." (8 base component tests: `AmountInput`, `DateField`,
   `MultiSelect`, `SearchMultiSelect`, `SearchSelect`, `Select`, `TextInput`, `CurrencyFilter`). Extract one
   `Controlled<T>` wrapper, or delete the comment.
5. Line comments that say what the next line does: `CashFlowReportPage.test.tsx:442` "// Switch to Ranked Bars" right
   above a click on Ranked Bars, `ExpensesPage.test.tsx:198` "// The checkbox, then Date, Account, Amount, and Ccy."
   above that exact list, `CryptoCurrenciesPage.test.tsx:74`. Most of the step comments in the report tests are this kind
   as well; they are counted under C (Rename) because the remedy is to split the test.

Files where deleting D would leave public helpers with no doc: none that matter. The helpers are internal to the tests,
and their names (`addDividend`, `ibkrId`, `importInto`) are clear. The big setup factories (`approvalsSetup`,
`bankSetup`, `reviewsSetup`, `builtInSetup`, `linksSetup`) do need the Type/union remedy first, or deleting their prose
loses the list of what they return.

## Notes

- Orphaned or misplaced comments (likely stale after edits):
  - `component/pages/TaxesPage.test.tsx:312-313`: two JSDoc blocks in a row above `openAdd`. "Opens Add Tax." is the old
    one; delete it.
  - `component/pages/StatementFormatsPage.test.tsx:129-130`: "Sets `window.api` with the institutions, the accounts, and
    these stubs." sits above `timeZones`, not above `installApi` (line 140) which it describes. Move it.
  - `unit/debts/helpers.ts:50`: "Imports rows of an account and returns the ids ..." sits above `const imports: number[] = []`,
    not above `importRows`. Move it down one statement.
- Comments that contradict the code:
  - `unit/proposals/helpers.ts:145`: "as `file` of `builtInBuiltInSetup` takes them". The name is `builtInSetup`.
  - `unit/expenses/helpers.ts:31` and `unit/incomes/helpers.ts:18`: "Expense/Income service plus the services it depends
    on". Both return every service of `createServices`, typed narrower.
  - `unit/investment-reports/helpers.ts:78`: "Sets the trading currency and optionally the asset class of a stock". It
    sets any values given.
  - `unit/transactions/helpers.ts:54`: "by `columns` of the options". `columns` is a separate parameter, not an option.
  - `unit/income-categories/income-categories.references.test.ts:10`: "(the income service does not exist yet)" is false
    now (see B).
  - `unit/reports/helpers.ts:21` "converted into UAH at rate 1": that is true only because the expense is in UAH. Fine,
    but "in UAH, so not converted" would be clearer.
- Probably obsolete workarounds: `component/setup.ts:32` (added 2026-11-26, commit 0d31c5a) moves the pointer to the
  window corner after every test. The local workarounds for the same problem are older: `Button.test.tsx:256`
  (2026-11-19), `TextButton.test.tsx:10`, `IconButton.test.tsx:106` (2026-11-21, `pt-16` wrapper),
  `DonutChart.test.tsx:25` (2026-11-22, `beforeEach` hover). They are likely redundant now: try removing them together
  with their code. `MultiSelect.test.tsx:202`, `DetailsPanel.test.tsx:73`, and `ToggleButton.test.tsx:52` are about
  where a tooltip opens or where the pointer is inside a test, not leftover pointers, so they stay.
- `performance/reconciliation.large.test.ts:154` is the one real open question in tests/: a write measured 150x slower
  than an identical one, with the limit raised to 3,000 ms to cover it. It belongs on the issue list, not only in a
  comment.
- The test style already avoids comment-heavy JSDoc on test bodies. The heavy prose is in setup factories and in the
  long multi-step report and App tests. Those two areas hold most of the C-refactor count; fixing them (named return
  types, split tests) removes about 400 comments.
