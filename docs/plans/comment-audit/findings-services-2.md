# Findings: services-2

Scope: electron/services/ investment-reports.ts, tax-fee-reports.ts, expense-reports.ts, income-reports.ts,
capital-reports.ts, cash-flow-reports.ts, debt-reports.ts, comparison-reports.ts, portfolio-valuation.ts,
balance-checks.ts, account-balances.ts, balances.ts, rate-coverage.ts, taxes-due.ts (8972 lines).
Every file read in full. A JSDoc block or a run of `//` lines = one comment; a mixed block is counted by its
dominant part (usually: summary C, `@param` D). C and D counts are approximate (+-5%); A and B are complete.

## Counts

| file | A | B | C (refactor) | C-keep | D | total |
|---|---|---|---|---|---|---|
| investment-reports.ts | 1 | 0 | 12 | 111 | 41 | 165 |
| tax-fee-reports.ts | 1 | 0 | 7 | 76 | 32 | 116 |
| income-reports.ts | 0 | 0 | 15 | 52 | 34 | 101 |
| expense-reports.ts | 0 | 0 | 14 | 52 | 26 | 92 |
| capital-reports.ts | 0 | 0 | 10 | 67 | 14 | 91 |
| debt-reports.ts | 0 | 0 | 2 | 50 | 18 | 70 |
| cash-flow-reports.ts | 0 | 0 | 4 | 43 | 18 | 65 |
| portfolio-valuation.ts | 1 | 0 | 2 | 38 | 16 | 57 |
| balance-checks.ts | 0 | 0 | 9 | 26 | 18 | 53 |
| comparison-reports.ts | 0 | 0 | 1 | 20 | 10 | 31 |
| account-balances.ts | 0 | 0 | 8 | 14 | 6 | 28 |
| balances.ts | 2 | 0 | 11 | 7 | 7 | 27 |
| taxes-due.ts | 0 | 0 | 5 | 8 | 0 | 13 |
| rate-coverage.ts | 0 | 0 | 0 | 4 | 3 | 7 |
| **total** | **5** | **0** | **100** | **568** | **243** | **916** |

Why C-keep is so large: about 60% of all C-keep are field docs on exported DTO types (the IPC contract with the
renderer): which rate a figure is converted at, when it is `null`, sort order of a list, what "partial"/"future"
mean. Code in the service cannot show these to a renderer author. Several of them repeat verbatim across files and
could shrink through shared types (see C items, Type/union).

## A items

| file:line | quote | quirk | action |
|---|---|---|---|
| balances.ts:37 | "the `amount_range` list filter, which is not a field: it is only typed here, so the filter DTO names it" | Type-level trick: a non-field is intersected into `Fields` only so `FilterDtoOf<Fields>` includes it. | Reword: "`amount_range` is a list filter, not a field: it is added to the type only so `FilterDtoOf` includes it." |
| balances.ts:110 | "The core service reads the table's and the converted columns of the view, so the view is narrowed here, in one place." | Justifies the `readRepository as unknown as ReadRepository<BalanceDto & ConvertedColumns>` double cast. | Reword: "ConvertedService reads only the table and converted columns, so the joined view is cast down to them here." |
| tax-fee-reports.ts:720 | "A hidden fee of 0 is one without a rate: only a loss of 0.01 or more is a hidden fee." | 0 is a sentinel for "no rate"; works only because real hidden fees are >= 0.01. Also see Notes 7 (two sources of truth). | Keep, reword: "FeeService gives a hidden fee without a rate as 0; a real hidden fee is at least 0.01, so 0 means unconverted." Better fix: `amount: number \| null` from FeeService. |
| portfolio-valuation.ts:612 | "Only the first row is needed: the rows are not counted." | Passes `1` as the `knownTotal` argument of `ReadRepository.list` (db/repository.ts:175) to skip the COUNT query; the result's `total`/pages are then fake. | Reword: "A known total of 1 skips the COUNT query; this result's total and pages are not used." Better fix: a `first()` / `limit` read on the repository. |
| investment-reports.ts:417 | "a list of ids is one SQL variable each, and SQLite limits them" | SQLite bound-parameter limit; chunking by `IDS_PER_READ = 500`. | Keep as-is. |

## B items

None. Every "later", "yet", "until" in these files describes behavior:
balance-checks.ts:290, 400, 458; cash-flow-reports.ts:378; portfolio-valuation.ts:598, 626; tax-fee-reports.ts:410.

## Directives

None in these files (no eslint-disable, ts-expect-error, ts-ignore, ts-nocheck, prettier-ignore).
Related undocumented lint workaround: account-balances.ts:225-228 `void account_status; void institution_kind; ...`
after a rest-destructure, to silence unused-variable lint. No comment explains it (see Notes 10).

## C items by remedy

### Rename
- balances.ts:53 | `ACCOUNT_CELL` = header the import adds | rename `IMPORT_ACCOUNT_HEADER`; keep a short why for the `\u0000` prefix (cannot clash with a file header).
- balances.ts:56 | `NO_ACCOUNT` starts a cell, reason follows | rename `NO_ACCOUNT_PREFIX`.
- balances.ts:62 | `NO_IDS = [-1]` "an id list no row matches" | rename `MATCH_NO_ROWS`.
- balances.ts:98 | `importAccounts` filled by `importRows`, read by `rowIssues` (instance state as a hidden channel) | rename `accountsOfRunningImport`; better, see Type/union balances.ts:161.
- account-balances.ts:52 | `Day` = what transactions added on one date | rename `DailySum`.
- account-balances.ts:62 | `sums` "at `i`, what the first `i` of them added" | rename `prefixSums`.
- account-balances.ts:197 | `countBefore` binary search, precondition explained | rename `partitionPoint` (standard name); keep one-line precondition.
- account-balances.ts:213 | `converted(...)` | rename `convertBalances`; drop the `@param`s.
- balance-checks.ts:143 | `keyOf` "what an account and a currency are known by" | rename `accountCurrencyKey`.
- balance-checks.ts:332 | `periodsByAccount` returns own statements | rename `ownStatementsByAccount`.
- balance-checks.ts:340 | `stretchesByAccount` returns a lookup function, doc explains | rename `stretchesLookup`; drop `@param`s.
- balance-checks.ts:458 | `next` "the first day no stretch holds yet" | rename `firstUncoveredDay`.
- taxes-due.ts:39 | `CategoryTaxes.linked` = what linked taxes paid | rename `linked_paid`.
- taxes-due.ts:105 | `part` "each category takes the same part of what is left" | rename `directShareOfLeft`.
- capital-reports.ts:235 | `STRESS = 0.3` "the part of the spending that the stress scenario adds" | rename `STRESS_EXTRA_SPENDING`; capital-reports.ts:195 then can cite the constant instead of "30%".
- capital-reports.ts:728 (+ :332 D comment) | `heldAccounts` = accounts with a non-zero amount | rename `accountsWithBalance`.
- income-reports.ts:219 | `DIVIDEND = () => ({...})` "what every dividend is" | rename `dividendKind()` (an UPPER_CASE function reads as a value).
- tax-fee-reports.ts:318 | `Rated.records` "every record, with a rate or not" (inline JSDoc mid-line) | rename `all_records`; delete comment.
- cash-flow-reports.ts:227 | `together` + 2-line comment on reading the year before in one pass | rename `startsOnMonthStart`, extract `readsYearBeforeTogether(period)`.

### Extract function
- balances.ts:175 | `update` explains inserting `currencyToSet` before the matching issue | extract `withCurrencyToSet(issues, account)`.
- balances.ts:231 | "With a mapping, a column it leaves out is not read." | extract `importKeys(header, columns)`.
- balances.ts:236 | "each account it names is looked up once" | extract `memoizedLookup()`.
- balances.ts:273 | `toRepoFilter` does institution filter + account search | split into `institutionFilter()` and `withAccountSearch()`.
- account-balances.ts:175 | "Before the date of its start balance an account holds 0." over a `let amount` with if/else | extract `amountOn(ledger, day)` with one branch per case.
- balance-checks.ts:398 | 5-line rule of `daysChecked` | extract `accountStart(account, statements)` and `checkedUntil(account, statements, lastDay)`; keep a 1-line summary.
- cash-flow-reports.ts:378 | "The year of the current period stops at its last day" | extract `yearlyFlows(range, partial)`.
- income-reports.ts:462 and tax-fee-reports.ts:617 | identical 2-line comment on when whole months can be read from the parts | extract one core helper `wholeMonthsCoveredByParts(whole, rangeFrom)` (tax-fee already uses `isMonthAligned`, income inlines the test).
- income-reports.ts:497, 673 | "a row of records without a rate only has nothing in the range" (unclear) | extract `hasAnythingToShow(amounts)`.
- income-reports.ts:613, 772, 822 | "Without a rate the record is expected to pay what was withheld" x3 | extract `expectedTax(gross, rate, withheld)`; one comment at the definition.
- expense-reports.ts:1196 + :1219 | `summaryRow` uses `base === null` as "this is the totals row" flag, explained at length | split `categoryRow(..., base)` and `totalsRow(...)`.
- expense-reports.ts:1359 | `categoryGrowth` does two different calculations depending on optional `selectedYear` | split `selectedYearGrowth()` / `firstToLatestGrowth()`.
- capital-reports.ts:269, 433, 637 (`taxYears` param) | a `Map` threaded through `day()`/`taxesOn()` as a memo, explained 3 times | extract a small `TaxesDueCache` (by tax year) created per report call.
- portfolio-valuation.ts:536 | `@param missing - takes the position with the reason` (out-parameter) | return `{ position, missing? }` instead of mutating.
- debt-reports.ts:390 | `amountsIn` returns an untyped object literal of closures with inline JSDoc on each | make it a `DebtAmounts` class; the rate rules (C-keep) stay on its methods.

### Named constant
- taxes-due.ts:26, 163 (+ rule text in :65) | "from May 1 of the year after it nothing is due" | constant `TAX_YEAR_SETTLES_ON = '05-01'` and `isSettled(taxYear, today)`; keep one line on the rule origin.
- account-balances.ts:69 | "crypto amounts keep their 8 places" | `CRYPTO_DECIMALS = 8`, `roundTo(sum, CRYPTO_DECIMALS)`.
- balance-checks.ts:160 | "`size` rows, 20 by default" | `DEFAULT_PAGE_SIZE = 20`.
- income-reports.ts:127 and expense-reports.ts:57 | "from 1 to 50; 5 by default" / "Default 5, clamped to 1..50" (magic 5 and 50 at income:412, expense:596-597) | share `TOP_DEFAULT`/`TOP_MAX` with tax-fee-reports.ts:294 and `limitIssues` in core.
- expense-reports.ts:83 (+ :1150) | "Top 3 categories" (`.slice(0, 3)`) | `QUADRANT_TOP_CATEGORIES = 3`.
- balances.ts:59, account-balances.ts:66, balance-checks.ts:133 | `ALL = Number.MAX_SAFE_INTEGER` "page size that lists every row" x3 | one exported `ALL_ROWS` in core.
- capital-reports.ts:230, investment-reports.ts:306 | "In the order of the keys above." (positional reference, breaks on reorder) | name the constant: "In the order of `TREND_KEYS`", or type rows as built from `TREND_KEYS`.

### Type/union
- Month 1..12 (12 comments): cash-flow-reports.ts:99, capital-reports.ts:151, debt-reports.ts:88, income-reports.ts:94, 252, expense-reports.ts:166, tax-fee-reports.ts:140, 312, investment-reports.ts:228 (+ C-keep ones that mention it: income:105, expense:184, 193) | add `type MonthNumber = 1 | ... | 12` in core; the comments become D.
- income-reports.ts:43 | `IncomeRowKey` "all the dividends (`category_id: null`)" | discriminated union `{source:'incomes'; category_id:number} | {source:'dividends'; category_id:null}`.
- income-reports.ts:190; expense-reports.ts:99, 132, 270, 289 | "or `Other`/totals row (`category_id: null`, `category: 'Total'`, `color: null`)" | union `CategoryRow | TotalsRow` / `CategorySlice | OtherSlice` with literal `category: 'Total' | 'Other'`.
- expense-reports.ts:62-65 | trailing `// mandatory: true, regular: true` on each `QuadrantKey` member | derive `type QuadrantKey = (typeof QUADRANT_DEFS)[number]['key']`; the defs already pair key with flags.
- comparison-reports.ts:60 | "`investments`, `banks`, or `cash`; or the code of a currency" | `key: CapitalTypeKey | CurrencyCode`, or separate row types for `by_type` and `by_currency`.
- investment-reports.ts:169 | `GroupKey` key meaning depends on `group` | discriminated union per group.
- investment-reports.ts:188, 201, 205, 207, 209, 211, 1318 | "For a stock only." x5, "`null` for a part that is not one stock", `notAStock()` | nest `stock: { quantity, asset_class, price_currency, close, price_date } | null` or a `StockHoldingRow | GroupHoldingRow` union.
- balance-checks.ts:63 | "Oldest first, never empty." | non-empty tuple `[DateRange, ...DateRange[]]` (keep "oldest first").
- balance-checks.ts:173 | `export` "the page is not read" | take `BalanceCheckFilter`, not `BalanceCheckListOptions`.
- account-balances.ts:114 | `heldOnDays` "the days, each once, oldest first" (caller must sort; `onDays` and `balance-checks.heldOn` both re-sort) | sort inside `heldOnDays` and drop the precondition.
- balances.ts:161 | `rowIssues` "the account is an id, or in an import the cell `importRows` added" | type the cell as `number | ImportAccountCell`; pass the import lookup through instead of instance state (balances.ts:98).
- cash-flow-reports.ts:531 | boolean `signed` param, and `positiveShare(..., true)` reads as a contradiction | split `share()` and `positiveShare()`.
- capital-reports.ts:527 + :715 | `slices(parts, false)`, doc explains `sorted` | split `slices()` / `sortedNonZeroSlices()`.
- investment-reports.ts:946 (+ :761, :839 comments that explain `false`) | boolean `withTrades` | two methods `activity()` / `activityWithoutTrades()` or `{ trades: false }`.
- expense-reports.ts:912 | optional boolean `mandatory` | `mandatoryTotal()`.
- Repeated contract (C-keep now): `@param currency - a default currency the caller has checked` (38x) and `checked by the caller` (13x) | a branded `ReportCurrency`/`CheckedPeriod` type returned by the issue checks would turn all 51 into D.

### Encode rule
- tax-fee-reports.ts:130, 220 (+ C-keep :55, :57) | "withheld ... and External" | helper `isWithheld(tax) = tax.withheld || tax.external`, used at :533 and :792 (now duplicated inline).
- portfolio-valuation.ts:389 | "buys before sales on one day" depends on `'buy' < 'sell'` sorting alphabetically on the `operation` column | sort by an explicit operation rank (or say so in the comment).
- capital-reports.ts:362 | "a stable sort keeps that order among equal amounts" (hidden dependency on `AccountBalanceService` order) | add explicit tie-breakers (institution, account) to the sort.
- "not listed for IPC" (10x, in every `totals`/`totalsBy`/`on` that other reports reuse) | C-keep today; could be encoded by an `internal` naming convention or a separate `...Totals` interface the IPC registry never sees.

### Split module (duplicated helpers; comment goes with the dedupe)
- `partialYear` x4: income-reports.ts:956, expense-reports.ts:983, tax-fee-reports.ts:1032, cash-flow-reports.ts:497 (D) | one core `partialYear`.
- `mergeUnconverted` local copies: income-reports.ts:895, taxes-due.ts:169 | core already exports it (used by cash-flow, capital, tax-fee, investment).
- `positiveSum`: expense-reports.ts:1188 | core already exports it.
- `sumGains` investment-reports.ts:1297 = `addGains` portfolio-valuation.ts:120 | export one.
- `inRange`: income-reports.ts:951, debt-reports.ts:367 (both D) | one core helper.
- (no comment) `round2` in balance-checks.ts:141 and debt-reports.ts:175; `'0000-01-01'` literal debt-reports.ts:464 vs `EARLIEST` investment-reports.ts:415.

### Move to docs
- taxes-due.ts:55-69 | five-bullet rule of `forTaxYear` (spec-like) | move to the feature doc, keep a 1-line summary plus pointer. Same shape: balance-checks.ts:239-245 (`gaps` rules), :398-404 (`daysChecked`), debt-reports.ts:19-33 (progress field rules), cash-flow-reports.ts:34-58.
- No `spec-ref` comments (no citations of docs files) in these files. Page names in comments ("the page Balance Check", "the page Accounts", "Portfolio Structure", "the basis bar") are UI references: C-keep.

### Keep (C-keep, 568)
Summary by kind, with examples:
- DTO field semantics, null rules and rates (~340): debt-reports.ts:23 "each at the rate of its date; one above the rest counts whole"; capital-reports.ts:52 "a Lent debt adds nothing"; account-balances.ts:21 "Converted at the rate of the day asked; 0 without a rate".
- Sort order of returned lists (~70): tax-fee-reports.ts:63 "Largest first, then by code; `null` ... last among equals"; balance-checks.ts:54 "oldest first: covered and gaps in turn".
- Domain rules / why (~90): balance-checks.ts:367 "A statement of another institution only wrote the other sides of its rows"; income-reports.ts:678 "a row of reversals takes nothing from the others"; portfolio-valuation.ts:91 EPSILON "what is left of decimals after a position is sold out"; comparison-reports.ts:263 why Debts are left out of `by_type`.
- Performance / read-once reasons (~25): account-balances.ts:93 "in one read of the transactions"; capital-reports.ts:274; tax-fee-reports.ts:1087.
- Contracts between modules (~45, overlapping the 51 "caller has checked" params): taxes-due.ts:42 "the caller checks the report currency"; the 10 "not listed for IPC".

## D patterns

1. `@param` restating name/type (the bulk, ~150): `@param options - default currency and the inclusive date range.` (27x); `@param day - the day.` (account-balances.ts:86, capital-reports.ts:639); `@param base - currency converted from.` (rate-coverage.ts:31-68, every method).
2. Summary = method name in words (~50): `/** Checks the options of a report of one period. */` (6x); `/** The name of every institution by id. */` (tax-fee:845, investment:1076); `/** Empty amounts. */` (income:984); `/** Lists balances; ... */` (balances.ts:304).
3. Type alias docs that restate the alias (~25): `/** A written balance as the check reads it. */` (balance-checks.ts:104, 107, 110); `/** A figure of each direction. */` (debt-reports.ts:16); `/** The options of a report over years. */` (5 files).
4. `@returns` restating the type (~10): `@returns issues; empty when the options are valid.` (expense-reports.ts:993, 1002, 1011); `@returns amounts by category id.` (expense-reports.ts:900, 1337).
5. Formula restating the next line (~8): capital-reports.ts:46 "`banks + cash`" next to `liquid_before_taxes` (borderline: also an IPC field doc, counted C-keep there); cash-flow-reports.ts:483 "Flows added together."

Deleting D leaves no public API undocumented: in every file the exported DTOs keep their C-keep field docs, and the
public method summaries that carry order/rate/null rules are C-keep. Files that would lose most: investment-reports.ts
(41 D) and income-reports.ts (34 D), both mostly `@param` lines.

## Notes

1. Stale/wrong: balances.ts:131 `@returns ... empty for any other column` but the code returns `super.options(column)` for other columns.
2. Wrong word: portfolio-valuation.ts:468 "A buy adds its quantity and its converted proceeds" but a buy adds cost (`holding.cost`, `invested`); proceeds are sales. Also omits the `mixed`/currency tracking.
3. Stale/incomplete: expense-reports.ts:253 `growth_percent` "(or latest year if only one)" but `categoryGrowth` returns `null` when only one eligible year exists (`firstIdx >= eligible.length - 1`), and the doc ignores the `selected_year` branch (:1369).
4. Stale: expense-reports.ts:1336 `@param groups - sums by category, mandatory, and regular` omits `subscription`.
5. Inconsistent behavior the comments document: expense `topExpenses` clamps `limit` to 1..50 (expense-reports.ts:57, 597), while income `topIncomes` and tax-fee `top*` reject it via `limitIssues` (income-reports.ts:127, 410; tax-fee-reports.ts:201, 527). Possible bug or unintended divergence.
6. Minor mismatch: balance-checks.ts:529 "text ignoring case" holds only for the two name columns (Collator); other text columns use plain `localeCompare`, and `coverage` sorts alphabetically (`covered < none < partly`), not by degree.
7. Two sources of truth: tax-fee-reports.ts:720 `totalsBy` counts unconverted hidden fees as `amount === 0`, while `totals` (via `figures`) uses `FeeService.transferHiddenFees().unconverted`. They agree only while the A-item sentinel holds.
8. Style split: expense-reports.ts uses an older English style ("YoY % vs", "Builds sorted summary rows", "True when"), while every other file uses the "The X of Y" house style. Rewording it is part of the cleanup even where the comment stays.
9. Possible bug to check: income-reports.ts and tax-fee-reports.ts `partialYear` return `range: currentPeriod` (the caller's object) while cash-flow-reports.ts copies it; harmless today, but the 4 copies have drifted.
10. account-balances.ts:225-228 `void` statements exist only to satisfy unused-variable lint after destructuring; no comment. An `omit()` helper or `const item = pick(...)` would remove both the lint dodge and the need to explain it.
11. Awkward placement: tax-fee-reports.ts:312 and :318 put JSDoc mid-line inside a type literal (`{ year: number; /** 1..12 */ month: number }`); both go away with `MonthNumber` and the `all_records` rename.
12. The heaviest repetition (could be cut mechanically): "a default currency the caller has checked" 38x, "default currency and the inclusive date range" 27x, "checked by the caller" 13x, "not listed for IPC" 10x, "1..12" 12x, "From the first whole year above 0 ..." 5x, "In percentage points; `null` when either share is `null`" 4x.
