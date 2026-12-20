# Comment audit: services-3

Scope: 37 files directly in `electron/services/` (accounts, transfers, debts, record-accounts, stock-prices, statement-formats, commissions, institutions, rule-conditions, statement-imports, taxes, investments, crypto-currencies, crypto-investments, refunds, income-categories, dividends, stocks, statements, transfer-sides, fee-links, cards, withheld-fees, currencies, account-start-balances, data-transfer, debt-records, trades, services, files, incomes, time-zones, years, expenses, transaction-history, catalogs, categories). About 12.6k lines.

Method: every comment was read with the code around it, and bodies were opened where a comment made a claim worth checking. The total per file is an exact count of comment units (one JSDoc block, or one run of `//` lines, counts as one). The split into A/C/D is my estimate. Mixed JSDoc blocks are counted by their main part: the usual mix is a C summary with D `@param` lines, which counts as C. A and B are complete.

## Counts

| file | A | B | C (refactor) | C-keep | D | total comments |
|---|---|---|---|---|---|---|
| accounts.ts | 2 | 0 | 22 | 28 | 35 | 87 |
| transfers.ts | 8 | 0 | 25 | 36 | 35 | 104 |
| debts.ts | 0 | 0 | 8 | 24 | 27 | 59 |
| record-accounts.ts | 6 | 0 | 10 | 22 | 20 | 58 |
| stock-prices.ts | 9 | 0 | 10 | 22 | 29 | 70 |
| statement-formats.ts | 4 | 0 | 8 | 17 | 26 | 55 |
| commissions.ts | 4 | 0 | 8 | 20 | 14 | 46 |
| institutions.ts | 3 | 0 | 4 | 14 | 14 | 35 |
| rule-conditions.ts | 0 | 0 | 6 | 22 | 15 | 43 |
| statement-imports.ts | 1 | 0 | 4 | 18 | 18 | 41 |
| taxes.ts | 6 | 0 | 5 | 10 | 12 | 33 |
| investments.ts | 3 | 0 | 4 | 12 | 22 | 41 |
| crypto-currencies.ts | 1 | 0 | 3 | 10 | 17 | 31 |
| crypto-investments.ts | 3 | 0 | 3 | 11 | 21 | 38 |
| refunds.ts | 0 | 0 | 4 | 15 | 14 | 33 |
| income-categories.ts | 1 | 0 | 5 | 10 | 14 | 30 |
| dividends.ts | 2 | 0 | 4 | 12 | 18 | 36 |
| stocks.ts | 0 | 0 | 2 | 7 | 10 | 19 |
| statements.ts | 0 | 0 | 2 | 7 | 12 | 21 |
| transfer-sides.ts | 5 | 0 | 2 | 9 | 9 | 25 |
| fee-links.ts | 0 | 0 | 3 | 9 | 11 | 23 |
| cards.ts | 3 | 0 | 4 | 9 | 14 | 30 |
| withheld-fees.ts | 0 | 0 | 2 | 8 | 7 | 17 |
| currencies.ts | 0 | 0 | 2 | 3 | 8 | 13 |
| account-start-balances.ts | 0 | 0 | 1 | 6 | 6 | 13 |
| data-transfer.ts | 4 | 0 | 2 | 6 | 10 | 22 |
| debt-records.ts | 0 | 0 | 2 | 7 | 8 | 17 |
| trades.ts | 0 | 0 | 2 | 3 | 3 | 8 |
| services.ts | 1 | 0 | 1 | 4 | 2 | 8 |
| files.ts | 1 | 0 | 0 | 3 | 6 | 10 |
| incomes.ts | 2 | 0 | 1 | 3 | 5 | 11 |
| time-zones.ts | 1 | 0 | 1 | 5 | 7 | 14 |
| years.ts | 0 | 0 | 0 | 3 | 4 | 7 |
| expenses.ts | 2 | 0 | 1 | 2 | 3 | 8 |
| transaction-history.ts | 2 | 0 | 1 | 5 | 4 | 12 |
| catalogs.ts | 0 | 0 | 0 | 1 | 2 | 3 |
| categories.ts | 0 | 0 | 0 | 1 | 1 | 2 |
| **TOTAL** | **74** | **0** | **162** | **404** | **483** | **1123** |

Note: about 300 of the 404 C-keep blocks also carry D `@param`/`@returns` lines. If those are trimmed, D roughly doubles in line count, though not in block count.

## A items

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

## B items

None. Every "until" / "later" / "yet" / "no longer" in these files describes behavior: accounts.ts:254, :928; transfers.ts:724; debts.ts:161, :403, :501; stock-prices.ts:135, :270, :380; crypto-currencies.ts:231; refunds.ts:203; income-categories.ts:77, :81, :302; fee-links.ts:114; debt-records.ts:78; statement-formats.ts:180; currencies.ts:70. There is no TODO/FIXME/temporary/for now.

## Directives

No `eslint-disable`, `@ts-expect-error`, `@ts-ignore` or `@ts-nocheck` in these files. Related escape hatches:
- `void x;` to silence unused variables, never explained: accounts.ts:481 (`void rows;`, needed by the override signature), transfers.ts:475 (`void onDuplicate;`), statement-formats.ts:340, :375, :376 (`void id; void lastUsed;` after destructuring to drop keys), investments.ts:234, :243, crypto-investments.ts:205, :219 (`void ignored;` dropping `price`). Better: name the parameter `_rows` (if the lint config allows it), or use an `omit()` helper for the destructuring cases.
- `as unknown as` / `as never` casts: investments.ts:182 and crypto-investments.ts:182 (reason given, A). No reason given: record-accounts.ts:486, refunds.ts:267, withheld-fees.ts:50, withheld-fees.ts:120, services.ts:367, debts.ts:292 (`as never` twice).

## C items by remedy

### Rename
- accounts.ts:221 `NO_NUMBERS` "The numbers of an account of Cash." -> `CASH_ACCOUNT_NUMBERS`
- accounts.ts:250/252/254 ImportState fields -> `storedByIdentity`, `newAccountCurrencyByIdentity`, `pendingStartBalances`
- accounts.ts:986 and cards.ts:308 `rowKey` "What makes an account/card the same as another" -> `identityKey`. Then accounts.ts:905 and cards.ts:277 (`splitTakenUnique` summaries that repeat it) become D.
- accounts.ts:991 `institutionOf` "the institution of that name, then the broker of that code" -> `institutionByNameOrBrokerCode`
- accounts.ts:700 `completeRow` "An account of Cash has no numbers." -> extract `withoutCashNumbers(row)`
- transfers.ts:85/87 `CANDIDATE_DAYS`, `CANDIDATE_TOLERANCE` -> `MERGE_SEARCH_DAYS`, `MERGE_AMOUNT_TOLERANCE` (ratio)
- transfers.ts:129 `NEUTRAL` "columns of an import file that belong to no side" -> `STATEMENT_ROW_COLUMNS`. This also clears the "columns of no side" wording at :372-:448.
- transfers.ts:150 `leaves` "Whether an amount cell is of money that left" -> `isMoneyOut(cell)`
- transfers.ts:889 `isDefault` -> `isDefaultCurrency`
- transfers.ts:581 `following` "nothing is locked" -> `followingTransaction` (better: see Type)
- debts.ts:176 `LOCKED` "values of a debt with an opening that are those of the opening" -> `OPENING_VALUES`
- stock-prices.ts:374 `asked` -> `sourceCovers(stockId, from, to)`
- statement-imports.ts:113 `holds` -> `stillHoldsWritten`, with `1e-9` -> `FLOAT_EPSILON`
- income-categories.ts:80 `rateOf` -> `rateInEffect`. Its rule is then repeated as D at :151 (list `@returns`) and :206 (`taxRates` `@returns`).
- trades.ts:4 `tradeLockedFields` (comment is stale, see Notes) -> `valuesTakenFromTransaction`, and drop the comment
- debt-records.ts:72 `moneyIn` "Whether the money came in: the transaction is above zero." -> fine as named; the comment is D

### Named constant
- `ALL = Number.MAX_SAFE_INTEGER` "Page size that lists every row of a small table." is defined in 16 files (accounts:215, transfers:163, debts:180, commissions:116, taxes:138, investments:87, crypto-currencies:34, crypto-investments:85, refunds:86, dividends:75, stocks:16, transfer-sides:58, cards:99, debt-records:85, incomes:73, expenses:76). Export one `PAGE_SIZE_ALL` from core and delete all 16 comments.
- "No row matches" sentinel ids. `NO_IDS = [-1]` at transfers:166 and record-accounts:40; inline `[-1]` with a comment at stock-prices:521, :535, dividends:277, :289, trades:88, :103; `NO_IDS = [0]` at statement-imports:129. Use one shared `NO_MATCH_IDS` and drop the per-site comments.
- `NAME_ORDER = new Intl.Collator(...)` "ignoring case, numbers by value" in accounts:218, debts:173, institutions:112, cards:81 -> one shared `NAME_COLLATOR`
- transfers.ts:338 and :964 `addDays(..., -1)` "money may arrive a day before it left" -> `MAX_EARLY_ARRIVAL_DAYS = 1`. Prose at transfers:907-916 and :957 hardcodes "10 days", "10%" and "1 day"; refer to the constants instead so the text cannot drift.
- debts.ts:127 "20 by default" and statement-formats.ts:281 `options.size ?? 20` -> `DEFAULT_PAGE_SIZE`
- taxes.ts:42 "from 1999" and income-categories.ts:179 "a year from 1999" -> refer to the exported `EARLIEST_YEAR`
- refunds.ts:89 (one comment covering two constants) and :210 "100 at most" -> separate comments, or refer to `CANDIDATES_LIMIT`
- stock-prices.ts:362 positional `1` "Only the first row is needed: the rows are not counted." -> named option `{ count: false }`
- debts.ts:618 `BULK = 50` "Debt records above which the rates are read per currency pair" -> fine as a constant; the comment should say why (speed); also see the boolean in Type
- transfer-sides.ts:49 `new PositiveNumberField('transfer_id', 0)` -> the magic `0` decimals has no comment; name it `INTEGER`

### Extract function
- accounts.ts:283 `accountsByNumber` (three-step algorithm in prose) -> `sameNumber`, `sameNumberKey`, `endsWithLastFour` chained by `firstNonEmpty`
- accounts.ts:504 `rowIssues` (institution by name, rows read before, duplicate rule) -> extract `institutionIdOf(row)` and `rememberImportedNumbers`
- accounts.ts:720 `lookup` plus inline :742, :750 -> extract `namedAccounts(criteria)` and `plainAccountOf(...)`. :750 repeats the summary (D).
- accounts.ts:926/938 and income-categories.ts:300/313 implement the same "a taken row still counts when it brings a new sub-row" import pattern -> one shared helper, comment once
- accounts.ts:520 `startRowIssues` (three fallbacks for the account's currency) -> `currencyOfImportRow(row)`
- transfers.ts:297 `rowIssues` (five rules in one sentence) -> `sideIssues`, `arrivalIssues`, `typeCurrencyIssues`
- transfers.ts:358 `importRows` plus inline :372-:448 -> extract `sidesOfRow(row)` (direction, fallbacks for date and description); move the file format to docs
- transfers.ts:563 `withDefaults` and :1004 merge type rule -> one `typeOf({ cash, exchanged })`
- transfers.ts:907/952 `candidates` and `candidateFilter` -> `mergeWindow(transfer, term)` that returns the date bounds
- record-accounts.ts:460-:506 `toRepoFilter` and `toRepoSort` Unknown/External handling -> `unknownAccountRows()`, `externalRows()`
- commissions.ts:355-:376 `update` and :426 `afterWrite` (investment flag rules) -> `alwaysInvestment(row)` (exists as `isInvestment`; reuse it)
- taxes.ts:227-:245 `update` -> `taxAfterPatch(stored, parsed)`
- stock-prices.ts:242 `syncStatus` rule chain -> `statusOf(stock, earliest, yesterday): StockPriceStatus`
- stock-prices.ts:510 and dividends.ts:266 `toRepoFilter` re-implement `byAsset` (trades.ts:65) -> call `byAsset`
- rule-conditions.ts:176, :238, :365: `(kind === 'text' || kind === 'number') && NUMBER_OPERATORS.includes(op)` is repeated -> `comparesAsNumber(kind, operator)`
- expenses.ts:136/:158 and incomes.ts:136/:151: `completeRows` and `completeRow` duplicate the same logic -> `withCategoryFlags(row, category)`

### Type / union
- accounts.ts:351/:353 `importing?` and `importState?` "none outside an import" -> one optional `importRun?: {...}`; income-categories.ts:130-:135 same (`pendingTaxes`, `importOrigin`, `exportsTaxes`); accounts.ts:355 `exportsStartBalances` same for export
- transfers.ts:258 `accountsById` cache and :581 `following` flag (hidden instance state that changes `update`) -> pass a context argument (`update(id, patch, { following: true })`)
- statement-formats.ts:19-:38 renderer-shape types -> one shared types module imported by main and renderer (removes 4 A comments)
- statement-formats.ts:544 `issues(format, id?, nameTaken = true)`: the boolean is not in the JSDoc (call site :443 passes `false`) -> `{ checkNameTaken: false }` or split out `fileFormatIssues`
- accounts.ts:1017 `currencyIssue(..., startBalances = true)` and accounts.ts:520 `startRowIssues(..., valid)`: boolean parameters explained only in `@param` -> options object
- debts.ts:410 `storedRates(ledger.length > BULK)` -> `storedRates({ perPair: ... })`
- Late-bound setters "none until X sets it": accounts.ts:454/:462/:470, transfers.ts:724/:727, debts.ts:501/:504, stock-prices.ts:135/:210, crypto-currencies.ts:223/:231, fee-links.ts:114, withheld-fees.ts:37. Constructor injection, or a typed registration step in `createServices`, would make the order explicit. If that is not done, mark them C-keep.

### Encode rule
- "Not in `methods`" / "Not listed in `methods`" (IPC exposure is documented only in prose): transfers.ts:586, :604; debts.ts:383, :389, :403, :423, :492; refunds.ts:188; debt-records.ts:127. Encode it, for example with a naming convention or by keeping the `methods` allowlist next to the class, or with an `@internal` tag. Then drop the sentence.
- taxes.ts:95/:100 and commissions.ts:49 "A tax/commission that does not say so is not ..." on `.optional()` -> `.default(false)`, which makes the comments D. taxes.ts:91/:93 "without a type is `unknown`" already restate `.default('unknown')` (D).
- commissions.ts:45 and :149 state the same `withheld` default twice; taxes.ts:95 and :159 the same -> one source (`withheldByDefault` read from the field default)
- debts.ts:223 `completeRow` "To repay is Amount when not given." -> already encoded; D. debts.ts:228 "A Deadline before Start is refused." D.

### Split module
- investments.ts and crypto-investments.ts are near copies (get/create/update/list/export/summary/options/priceOf/withTicker or withCode, and the same comments). A shared `TradeService<TAssetKey>` base would remove about 25 duplicate comments.
- The "added account column on import" flow is written three times: transfers.ts:358-:448, record-accounts.ts:251-:290 and :546-:590, cards.ts:190-:227. The comments are copied too ("With a mapping, a column it leaves out is not read.", "A file names an account on many rows: each account it names is looked up once."). Extract one helper.
- `addDays` is implemented twice: transfers.ts:92 (ms arithmetic) and debt-records.ts:79 (UTC `setUTCDate`) -> one date util

### Move to docs
- File formats and import rules: transfers.ts:289, :358; accounts.ts:589; record-accounts.ts:546; cards.ts:190; income-categories.ts:219 (an override that only calls `super`, kept just to hold this doc, see Notes); data-transfer.ts:133, :195
- Sync algorithm: stock-prices.ts:242, :268, :287
- Undo semantics: statement-imports.ts:321
- Leave a one-line pointer in code.

### Keep (C-keep), about 404 blocks
Mostly domain rules no type can carry. Examples:
- debts.ts:159 `restOn` ("A debt that starts later or is closed by then owes nothing, and none owes below zero")
- debts.ts:343 close forgives the rest
- rule-conditions.ts:164 `fits` (empty value fits negative operators)
- withheld-fees.ts:90 "An External fee is always withheld"
- refunds.ts:120 account inheritance on link
- record-accounts.ts:432 "A linked refund that lost its account ... follows its original again"
- transfers.ts:224-:229 `TransferFeesSource` ("Called before the drop", an order contract)
- institutions.ts:63 `OTHER_SIDE_KINDS` reason
- statement-imports.ts:57-:63 "set only by the link of ..." (UI contracts)
- Spec-refs: none in these files (no `*.md` section citations).

## D patterns

1. `@param` / `@returns` that repeat the name. Examples: accounts.ts:358-:365 ctor ("@param repository - storage of accounts."), debts.ts:579 "One debt. @param id - the debt. @returns undefined for an unknown debt.", cards.ts:108-:113. Present in almost every JSDoc block; about 300 blocks carry such lines.
2. Summary that says the name in words: debts.ts:245 "Every stored debt." `all()`; dividends.ts:256 "Adds the ticker of its stock to a dividend." `withTicker`; stock-prices.ts:557/:562; crypto-investments.ts:361/:375; transfers.ts:97 "An amount rounded to two decimals." `round2`; transfers.ts:803 "Adds to transfers the account of each side." `withSides`.
3. Boilerplate repeated across files: "Columns `export` accepts; ids and system columns mean nothing outside this installation." (transfers:144, commissions:66, taxes:119, investments:67, crypto-investments:69, dividends:61, incomes:58, expenses:59); "Fields that make two X the same Y when importing." (commissions:151, taxes:161, investments:137, crypto-investments:144, dividends:109, incomes:93, expenses:93); "An amount below zero is a refund: money that came back." (commissions:39, dividends:37, incomes:37, expenses:36, taxes:86); "Page size that lists every row of a small table." (16x).
4. Error constants that restate their string: accounts.ts:228, :231; commissions.ts:90, :93, :96; debt-records.ts:37, :43; crypto-currencies.ts:39, :42; transfers.ts:72.
5. Listener pairs: a field doc "Called after ..." plus a method doc "Registers a listener called after ..." (stock-prices.ts:133/:218, debts.ts:372/:375, currencies.ts:16-:19/:48-:57, investments.ts:196/:199, stocks.ts:45/:138). Keep one at most.
6. The same rule stated twice in one file: accounts.ts:720 and :750; transfers.ts:535 and :750; income-categories.ts:80, :151, :206; commissions.ts:45 and :149; taxes.ts:95 and :159; record-accounts.ts:267 and :565.

## Notes

- **Misplaced JSDoc (a doc sits on the wrong function):**
  - stock-prices.ts:179-183: the doc "Deletes every stored price of a stock ... starts a sync" sits above `stop()`, which has its own doc at :184. `resync()` at :192 is left undocumented. Its offline check (`OFFLINE_MESSAGE`) is not mentioned.
  - services.ts:729-734: the doc "Background work when the app opens ... it never rejects" sits above `stopServices`'s doc. `startServices` at :745 is left undocumented. Check the "never rejects" claim: `startServices` awaits `rates.syncAll()` and `stockPrices.sync()` directly.
  - accounts.ts:207: an orphan line "What `AccountService.list` returns" sits above the doc of `AccountInstitutionColumns`. It was meant for `AccountListResult` at :213.
- **Stale comments (contradict the code):**
  - record-accounts.ts:252 and :313, transfers.ts:290: "by its institution, type, name, and last four digits". There is no type column (`ACCOUNT_COLUMNS` is institution, account, account_number), and `account_number` exports the full number or IBAN. record-accounts.ts:547 and cards.ts:166 say it correctly ("institution, name, and number").
  - expenses.ts:136 and :158: "Takes `mandatory` and `regular` from the expense's category". The code also fills `subscription`, and defaults it to `false` instead of taking it from the category. This is a stale doc, or a possible bug if `subscription` should come from the category.
  - trades.ts:4: "its broker or its exchange besides the date and the currency". The list also has `operation`.
  - institutions.ts:115: `IN_USE` "it names every table whose records point at institutions". The message is a generic sentence that names no table. institutions.ts:238 and stocks.ts:193 "with one reason for every table of records" read as one reason per table, but the code uses one shared message. Reword: "One message, whichever tables point at it."
  - statement-formats.ts:539: the JSDoc of `issues` leaves out the `nameTaken` parameter.
- **Inconsistent sentinels:** `NO_IDS` is `[-1]` in transfers and record-accounts but `[0]` in statement-imports. It works because ids start at 1, which is another reason to share one constant.
- debts.ts:621 `round2 = ... || 0` turns `-0` into `0`, with no comment (a hidden quirk; transfers.ts:98 `round2` lacks it). Name it `round2NoNegativeZero` or comment it.
- income-categories.ts:223: `override import(...)` only calls `super.import`. It exists just to hold a JSDoc. Delete it and move the text to docs.
- fee-links.ts:47, :50, :73 hardcode "five" columns. That is correct today (5 keys) but will drift; say "every column of `FEE_RECORD_COLUMNS`".
- Comment lines over 120 chars, several of them with sentences pasted mid-line (signs of edits by hand): transfers.ts:300, :363, :910; fee-links.ts:57 (203 chars); refunds.ts:67, :205; investments.ts:285; crypto-investments.ts:264; taxes.ts:108; services.ts:157; data-transfer.ts:197 (odd line break).
- currencies.ts is in an older style ("Promotes ...", "No-op success when ...", "Returns an issue when ..."). Its comments are C and accurate, but the style differs from the rest.
- Deleting the D items leaves no public API undocumented in a harmful way. Most methods are reached through IPC `methods`, and their names and types read well. The biggest drop would be in `stocks.ts`, `statements.ts` and `catalogs.ts`, where the comments are almost all D.

## Orchestrator verification
- expenses.ts:136/158 subscription: NOT a bug. Categories have no subscription column; docs/expenses.md:39 says a missing subscription means not a subscription. The comment is only incomplete.
