# Findings: services-1

Files (electron/services/): transactions.ts, proposals.ts, rates.ts, fees.ts, rules.ts, built-in-rules.ts, approvals.ts, transaction-links.ts.
All eight files were read in full. A, B and directives are complete. C-refactor is complete at block level. C-keep and D counts are approximate (within about 10%). A JSDoc block, or a run of `//` lines, counts as one comment. A mixed block is counted under its main part.

## Counts

Totals come from counting JSDoc blocks plus runs of `//` lines. The split into categories is approximate.

| file | A | B | C (refactor) | C-keep | D | total comments |
|---|---|---|---|---|---|---|
| transactions.ts | 14 | 0 | 38 | 92 | 65 | 209 |
| proposals.ts | 5 | 0 | 11 | 109 | 42 | 167 |
| rates.ts | 4 | 0 | 10 | 22 | 42 | 78 |
| fees.ts | 3 | 0 | 11 | 58 | 35 | 107 |
| rules.ts | 4 | 0 | 7 | 65 | 48 | 124 |
| built-in-rules.ts | 3 | 0 | 5 | 63 | 21 | 92 |
| approvals.ts | 2 | 0 | 4 | 42 | 17 | 65 |
| transaction-links.ts | 3 | 0 | 4 | 43 | 25 | 75 |
| **total** | **38** | **0** | **90** | **494** | **295** | **917** |

Separately: there are about 470 `@param`/`@returns`/`@throws` tag lines, and most are D. rates.ts alone has 117. Most C-keep blocks have D tag lines inside them.

## A items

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

## B items

None. Checked for TODO/FIXME/"for now"/"not yet"/"temporary"/"later"/"until". Every hit describes behavior, not deferred work:
- transactions.ts:1660, 1671, 1683, 1694, 1697 and approvals.ts:152: "until a source is set" (behavior of setter injection).
- rates.ts:275, 287, 319: "left to later calls" / "a later write or sync asks again" (retry behavior).
- rates.ts:328, 931; built-in-rules.ts:183, 207, 709; transaction-links.ts:56: "later" as a date or time direction.

## Directives

None. No eslint-disable, @ts-expect-error, @ts-ignore or @ts-nocheck in these eight files.

Related and uncommented: about 40 `as unknown as` / `as (id: number) => unknown` casts, mainly transactions.ts (656, 1570, 1953, 1984, 2066), fees.ts (316, 447), transaction-links.ts (366, 379, 405, 455, 581, 616, 646) and proposals.ts:1335. These are type workarounds and carry no comment. Only transactions.ts:653 explains its cast.

## C items by remedy

### Rename
- transactions.ts:152 | "An id no transaction has: a filter that matches nothing." | `NO_IDS` -> `MATCH_NOTHING_IDS`, or better an `idFilter(ids)` helper (see Extract).
- transactions.ts:155 and fees.ts:136 | "Page size that lists every row" | `ALL` -> `ALL_ROWS` (one shared constant in core).
- proposals.ts:55 | "An option that counts, as `counting_candidates` gives it." | Delete the alias `OptionRow = ProposalOption`, or rename it to `CountingOption`.
- proposals.ts:271 | "Whether a rule is a built-in rule that finds another transaction" | `finds` -> `findsTargets` (type guard `isTargetRule`).
- proposals.ts:286 | "One number for a day and a sign, -1, 0, or 1." | `signedDay` -> `daySignKey`. The `* 3` follows from the three sign values; say so with `const SIGN_SLOTS = 3`.
- proposals.ts:289 | "The transactions of a refresh with what the built-in rules read of them, found by date, account, and row." | `Universe` -> `RefreshIndex` / `TransactionIndex`.
- proposals.ts:1183 | "The data of a result that does not fail." | `must` -> `unwrapOrThrow`.
- proposals.ts:1261 | "The stored rates of a refresh, each pair read once." | `rateOf` -> `cachedRateOf`.
- rates.ts:588 | "Whether the rates of the other currencies were fetched since the last pass over the default pairs." | `lackingFetched` -> `fetchedOthersSinceLastPairPass`.
- fees.ts:139 | "What a table is called in messages." (wrong) | `INVALID_RECORD` -> `errorInvalidRecord` (the repo's `error*` convention). The comment is then not needed.
- fees.ts:718 | "The not found issue of the first fee that does not exist." | The function also returns follow and not-withheld issues: `feeIssues` -> `linkIssues`, or rewrite the comment.
- fees.ts:983 | "Whether a fee is an External charge ..." | `takenOutside` -> `isExternalCharge`.
- fees.ts:1026 | "Whether the accounts let a fee and a record be offered to each other without a search" | `sameAccount` -> `accountsAllowPair`.
- rules.ts:216 | "Whether a rule as sent has a field of Vacations alone." | `ofVacations` -> `hasVacationOnlyField`.
- rules.ts:340, 352 | "A condition ... with each of its values once" / "A rule with each value of a list ... once" | `keptCondition` -> `withUniqueValues`. `kept` -> `normalizedRule` (keep the domain rule sentence about Choice/Suggestion/auto approval).
- built-in-rules.ts:260 | "Whether two transactions were read from the same row of the same statement." | `sameRow` -> `sameStatementRow` (next to `sameFileRow`, the only difference is the name).
- built-in-rules.ts:404 (with 400) | "Whether two transactions have a like description" | `alike` -> `haveLikeDescriptions`.
- built-in-rules.ts:559 | "Whether one side names the amount and the currency of the other" | `names` -> `namesAmountOf`.
- approvals.ts:91 | "Whether an item is of what made a record: Approve, or an option of a review of the bank." | Rename to `madeRecord`, plus a union type `MakerAction = 'made' | 'replaced'` next to `ANSWERS`.
- transaction-links.ts:1003 | "Whether a table holds trades." | `isTrade` -> `isTradeTable`. It clashes with `isTrade(transaction)` in built-in-rules.ts, which both proposals.ts and the links code use.

### Extract function / Split module
- transactions.ts:627, 630, 632, 634, 681, 709, 851, 1009, 1012, 1066, 1069, 1072 (12) | "The transactions the running statement import wrote so far", "The rows the running write was given", "The zone the running statement import reads dates ...", "Who paid the commission ... of the running step", "Whether the running step ... reads quantities", etc. | Mutable per-import state on the service instance, reset in `finally` blocks, with hidden ordering. Extract an `ImportRun` object (zone, clock, lookups, moments, deferredWritten, callWritten) plus a `StepContext` (positions, commissionPayer, readsTrades, fileRows), and pass them explicitly. Most of these 12 comments then go away.
- transactions.ts:741 | big summary of `importStatement` (about 250 lines) | Split into `checkStatementOptions`, `checkStepAccounts` (786-797), `rowAccountResolver` (799-839), `stepCells` (866-896), `recordStatementImport` (938-957) and `importResult`.
- transactions.ts:799 | "The account of each row: the one its step sets, the one of its card, the one its number names, or the account of the file." | Extract `resolveRowAccount()`. The function name plus the order of the guard clauses then shows the precedence.
- transactions.ts:819, 830 | "of several, the only active one" (twice) | Extract `onlyOrOnlyActive(matching)`, used by both card and number lookup.
- transactions.ts:866, 869 | "A time from its own column, or else from the date cell." / "The currency of a row: its cell, else the currency of the card" | Extract `timeSource(keys)` / `rowCurrency(row, account)`.
- transactions.ts:1147 | importRows doc covers only own files | Two explicit entry points (`importStatementRows`, `importOwnRows`) instead of branching on `header.includes(ACCOUNT_ID_CELL)`.
- transactions.ts:1181, 1197, 1213, 1232 | rowIssues summary plus three inline rule comments | Extract `tradeIssues`, `commissionIssues`, `cellCurrencyIssues`, `pairedCurrencyIssues`. Each comment becomes a function name.
- transactions.ts:1310, 1344, 1391 | `write` summary plus "A key that several stored transactions share names none of them" plus "A row without an id is the stored transaction it copies ..." | Extract `writeRowsWithBankId` and `writeRowsWithoutId`.
- transactions.ts:1822 | "Listed rows with their proposal as one value: rows read without it get it from the options ..." | Extract `proposalsFromOptions(openIds)` apart from the merge back into the rows.
- transactions.ts:1957 | "Only the ids: one group per transaction of the status." | The pattern `{ column: 'id', values: ids.length > 0 ? ids : NO_IDS }` repeats 6 times. Extract `idFilter(ids)` and `idsWhere(oneOf)`.
- proposals.ts:938, 949 | "The options of the rules first, then the result category of Vacations, then the record the transaction has." | `groupOf` returns the magic 0/1/2. Use a named enum `MatchGroup { Rule, VacationResult, Keep }`.
- proposals.ts:1553, 1672 | "How many reviews of the bank the writes ... opened since `importStatement` asked last" / "How many reviews the last write of rules opened, for `saveRule`." | Counters used as a return channel, reset by the caller. Return the count from `reviewBank`/`refreshReviewing` instead, or keep it on the `ImportRun` object.
- rates.ts:135, 327 (and the same line at 249, 296, 922) | "Today and future dates use yesterday's rate." | `date > yesterday ? yesterday : date` appears 5 times. Extract `rateDay(date)` with the rule in its name or doc.
- rates.ts:361, 927 | nearestRate / RateTable.pairRate "Same rules as `RateService.storedRate`" | The two copies of the nearest/inverse/tie logic must agree. Share one pure function over an `{exact, closest}` reader.
- fees.ts:239 | "On one date: the currency of the sent side, the hidden fee, the currency of the received side, any other." | Extract `feeRankOnDate(item, sent, received)`.
- rules.ts:432 (with 453, 466) | sameRule / sameBuiltIn / sameVacation | Extract the shared `conditionTuples(conditions)`. These summaries are otherwise D.
- rules.ts:1086, 1115 | `idOf` closure copied in `vacationFromFile` and `fromFile` | Extract `idByName(names, name)` at module level.
- approvals.ts:604 | "Each record points at another one of its group, and the last one at itself." | Inline union-find. Extract a small `UnionFind<number>` class; the comment then goes away.
- transaction-links.ts:433, 444 | "A debt record keeps the sign of its transaction ..." / "A trade keeps its operation ..." | The same condition is written twice. Extract `followedAmount(before, after, whole)`.
- proposals.ts:142 + approvals.ts:28 | "Transactions picked on a page: ids, or the filters of `TransactionService.list` with the rows left out." (same type and comment twice) | Export one `TransactionSelection` from transactions.ts.

### Named constant
- transactions.ts:113, 116, 119 | headers `'\u0000currency'`, `'\u0000time'`, `'\u0000position'` | The comments do not say why NUL is used. Add `addedHeader(name)` with one comment: "NUL-prefixed so it cannot collide with a header of the file."
- transactions.ts:182 | "A sum of amounts rounded to 8 decimal places" | `const STATEMENT_DECIMALS = 8`, then `roundTo(sum, STATEMENT_DECIMALS)`.
- rates.ts:698 | "true while the 1-hour wait is running" | Restates `MISSING_RETRY_MS`; refer to the constant instead.
- fees.ts:419 | "a hidden fee of 0.01 or more" | Refer to `MIN_LOSS`.
- fees.ts:496, 554 | "below 10%", "below 50%", "100 at most" | Prose copies of `SMALL_SHARE`, `TAX_SHARE` and `SEARCH_LIMIT`, so they go stale. Name the constants instead.
- rules.ts:244 | "the last three are of Vacations alone" | `VACATION_ONLY = VACATION_FIELDS.slice(2)`. List `VACATION_ONLY` explicitly and build `VACATION_FIELDS = ['enabled', 'conditions', ...VACATION_ONLY]`.
- built-in-rules.ts:400 | "when the shorter one has 4 characters or more" | `MIN_CONTAINED_DESCRIPTION = 4`.
- built-in-rules.ts:683 | "looked for within 1 day at most" | Refer to `SAME_INSTITUTION_DAYS`.
- built-in-rules.ts:756 | "within 2 minutes ... 30 seconds or more further" | Refer to `NEAR_SECONDS` / `APART_SECONDS`.
- approvals.ts:124 | "What an item of an option of a review of the bank replaced." | Default literal `'{"records":[],"ignored":null}'` -> `EMPTY_REPLACED` constant.

### Type / union
- transactions.ts:333 | "`operation` - Read only with `statement_import_id`" | Encode the dependency: `statement_import?: { ids: number[]; operations?: StatementOperation[] }`.
- transactions.ts:1568, 2064 | "The view `transactions_list`, whose rows have the status columns" / "... with every column, as `direction`" | Two getters exist only to cast `readRepository`. Make the base class generic over the read row type so the casts and comments are not needed.
- transactions.ts:1921 | "The filter of the table or of the list view ... @param view - true for the list view." | Boolean parameter. Use `source: 'table' | 'view'`, or two thin methods.
- rates.ts:259 | "@param bulk - true for many conversions ..." | Boolean parameter. Use `storedRates()` / `bulkStoredRates()`.
- rates.ts:766, 776, 785 | list / batchDelete / export overrides "a filter with `origin` reaches only ..." | The overrides only call `super` to widen the filter type. Give `ImportService` a filter type parameter and delete them.
- fees.ts:314 | "Summed by the database per record ... without what a listed fee shows" | Explains a `ReadRepository<ViewFeeRow>` cast. Type `FeeViews` with the narrow row types instead.
- rules.ts:211 | "The limits of a built-in rule: whole days of 0 or more, a percent from 0 to 100." | The comment sits on `LIMIT_NAMES` but describes `LimitField`'s ranges. Move it there, or encode the range in a `LIMIT_RANGES` map.
- "Not listed in `methods`" (18 sub-parts inside C-keep blocks): transactions.ts:1465, 1474, 1484, 1504; fees.ts:609; rules.ts:1349, 1400; approvals.ts:166, 221, 240, 364, 403; transaction-links.ts:261, 310, 344, 361, 391, 778 | Says a public method is not on the IPC allowlist in `electron/ipc/contract.ts`. The allowlist already encodes this, so these sub-sentences can go. Keep only the second half where it names the in-process caller ("`ProposalService` reads it"). Splitting these into an internal interface (`TransactionsInternal`) would encode the caller too.

### Fix (stale text, counted as C-refactor)
- built-in-rules.ts:19 "six built-in rules" (7 kinds), transaction-links.ts:211 "across the six tables" (9 link tables), fees.ts:712 "a table that is not one of the four" (5 fee record tables). Use `FEE_RECORD_TABLES` / `linkTables` wording with no number. These are in the Fix group only; for built-in-rules.ts:19 the A row above covers the comment.

### Move to docs
- None needed. The long algorithm specs are discussed under Keep.

### Keep (C-keep, about 494)
These explain domain rules the code does not name, cross-module contracts, or the shape of DTOs the renderer depends on. Examples by kind:
- IPC/DTO field docs, where the semantics are not visible in the type: transactions.ts:326-350 (`TransactionFilters`), 501-521 (`StatementImportOptions`), 533-556; proposals.ts:108-131 (`ProposalMatch`), 148-183; rates.ts:54-67 (`SyncStatus`); rules.ts:122-135 (`RuleInput`); approvals.ts:31-57 (`UndoApprovalCounts`); transaction-links.ts:41-72. About 140 comments.
- Domain rules: transactions.ts:1374 "A new status or values the transaction lacked only fill it; another stored value is a change by the bank"; proposals.ts:255 debt sign rule; rates.ts:110 "manual edits always win", 220 "a change to yesterday's rate changes today's too"; fees.ts:173-180 shares, 729 refund follows its original; built-in-rules.ts:34 "The lowest priority: any other option of a transaction wins", 371 "Without a condition any small payment next to a large one would be proposed as its fee".
- Algorithm specs that describe a multi-pass heuristic: built-in-rules.ts:607-620 (`rowFinder`), 683-688 (`transferPairs`), 756-778 (`transferFinder`); proposals.ts:278-284 (`chainDays`), 1384-1390. These are true "why/how" docs. They should stay, but be reworded in plain English: the current register ("The X of the Y of Z") is very hard to read.
- Ordering and transaction reasons: proposals.ts:408, 411, 573; rates.ts:554; transactions.ts:927, 1642.
- Performance reasons: rules.ts:550, 563, 607, 1211, 1216 ("the counts cost a pass over the candidates of every rule").

## D patterns

1. `@param`/`@returns` that restate the name or type. This is the biggest group, about 470 tag lines, mostly inside otherwise C-keep blocks:
   - rates.ts:137-140 `@param from - currency code to convert from.` / `@param to - currency code to convert to.` / `@param date - calendar date`. The same triple repeats at 241-243, 364-366, 382-384 and 401-403.
   - fees.ts:220-222 `@param table - the table of the record.` / `@param id - the id of the record.`
   - transaction-links.ts:275-276 `@param ids - the transactions.` / `@returns one entry per table that has any, A to Z.` (repeated at 284-285).
2. A summary that is just the function name in words:
   - rates.ts:212 "Tells the listeners which rates were written." (`notifyRates`); transactions.ts:1723 "Tells the listeners which transactions were written." (`tellWritten`), 1744; rules.ts:1384, 1389.
   - approvals.ts:94 "Whether an item is of an answer of a review." (`isAnswerItem`); transaction-links.ts:998 "Whether the records of a table are split.", 1003.
   - rates.ts:755 "Codes of the default currencies, in the user's priority order." (`defaultCodes`); fees.ts:707 "The fees of one kind linked to a transfer." (`linkedTo`).
3. Field or type docs that repeat the declaration:
   - transactions.ts:1633-1638 listener arrays ("Called before transactions are deleted, with their ids."); rules.ts:1372; transaction-links.ts:250.
   - rates.ts:56, 63 "True while any rates are being downloaded." on `syncing: boolean`; fees.ts:20 "The two kinds of fees, by the name of their service."
4. A comment that says what the next line does:
   - transactions.ts:781 "A column the step does not map is not read.", 930 "The period is in the dates of the file."; rates.ts:143 "Validate arguments before any lookup or fetch."; proposals.ts:818 "The transaction gets a record or is ignored."; transaction-links.ts:575 "The amount as the table took it."
5. Duplicated comments:
   - rules.ts:816 repeats rules.ts:525 (`RULE_ORDER`); transaction-links.ts:887 repeats 58 (`splittable`); approvals.ts:28 repeats proposals.ts:142.

Deleting D does not leave any public API undocumented in a harmful way. The public types keep their C-keep field docs, and the method names plus the C-keep summaries carry the meaning.

## Notes

Comments that are wrong or stale compared with the code:
- fees.ts:139 "What a table is called in messages." sits above `INVALID_RECORD = (value) => \`Invalid record: ...\``, an error-message builder. The comment is wrong.
- fees.ts:712 "a table that is not one of the four": `FEE_RECORD_TABLES` has 5 (incomes, transfers, investments, crypto_investments, dividends).
- fees.ts:718 "The not found issue of the first fee that does not exist." `feeIssues` also returns the refund-follows issue and the not-withheld issue.
- fees.ts:164 says the crossover was "measured to cross near 5,600", but `ONE_PASS_IDS = 4000`. This may be a deliberate margin. If not, it is a mistuned constant. Ask the owner.
- built-in-rules.ts:19 "the six built-in rules": `BUILT_IN_FIRST` has 7 (transfer, cash, refund, commission, tax, vacation, debt). Debt repayment was probably added later.
- transaction-links.ts:211 "across the six tables": `LinkServices` and the code cover 9 tables (the same file says "nine tables" at 120).
- transactions.ts:1147: the `importRows` doc describes only the own-file path. The method also runs the statement path (`header.includes(ACCOUNT_ID_CELL)`).

Code that needs a comment but has none (possible hidden bugs, or candidates for C-refactor):
- transactions.ts:1156-1157 `this.importLookups = null; this.importLookups = this.lookups();`. The null is needed so that `lookups()` reads fresh data instead of the previous run's cache. This order dependency is not stated anywhere.
- approvals.ts:567 `each.edited ? (row.updated_at === null ? 0 : null) : row.updated_at`. This picks a `written_at` that can never equal `updated_at`, so `isEdited` stays true for a record that was edited before. The trick is not explained. Extract `editedMark(updatedAt)`.
- proposals.ts:1615 `option.key.split('|').slice(0, 8)` and the `'builtin|'` prefix. The 8 must equal the number of parts in `currentKey` (207), which itself must match the SQL view. Use a shared constant or a key builder.
- proposals.ts:1249 and 1405: magic `2000` appears twice, and only the second has a comment.
- transactions.ts:1454: epsilon `1e-9`, uncommented. Compare `withoutFloatError` (1e8): name one tolerance constant.
- transactions.ts:1390, 1554, 2074 and rules.ts:660-661, 993-994, 1053: `void x;` to silence unused variables. Only rules.ts:659 explains its use. Destructuring with `_name` or omitting the key would be clearer.
- built-in-rules.ts:191: module-level `dayNumbers` Map that grows without bound across refreshes. It is probably fine (dates are few), but nothing says so.

Structure:
- Seven or more setter-injection pairs (`setFormatsSource`, `setProposalKinds`, `setImportApprover`, `setReviewCounter`, `setApprovedSource`, `setRecordsSource`, `setReopening`, `setFollowing`) all work around the same circular dependency among Transaction, Proposal, Approval and Link services. One wiring module (or a single `connect()` per service with one A comment) would replace about 15 comments.
- "String-sniffing" to pick a view appears twice (transactions.ts:469 `includes('"proposal_')`, rules.ts:520 regex). It is fragile: a search term that contains `"proposal_` or `"pending"` would change which view is read. Recommend checking column names structurally.
- The `round2` helper is defined three times (fees.ts:145, built-in-rules.ts:68, transaction-links.ts:202, and only the last guards -0). `roundCents` is in transactions.ts:2188 and `cents` is in proposals.ts:1568 and built-in-rules.ts:188. Consolidate into core.
- Several JSDoc blocks are hard-wrapped badly (built-in-rules.ts:459-465, 683-688, 756-762; proposals.ts:383-388; transactions.ts:745). Lines run past 120 columns mid-paragraph, which suggests they were edited in place without rewrapping.
- Register: almost every comment uses a stilted "The X of the Y" style ("The transactions of approvals and of rules; none until a source is set"). Even the C-keep comments would gain a lot from a plain-English rewrite. That is a separate pass from deletion.

## Orchestrator verification
- transactions.ts:469 and rules.ts:520 view choice by JSON.stringify substring: CONFIRMED. A search text containing `"proposal_` / `"pending"` matches too (quotes survive as \"). Effect is probably only which view answers (speed), not results; not verified.
