# Findings: services-core (electron/services/core/, electron/services/clients/)

Every file in scope was read in full. Counting rule: a JSDoc block or a run of `//` lines counts as one comment. A mixed
block (summary C, `@param`/`@returns` D) is counted under its strongest part (A > C-refactor > C-keep > D). So the D
column understates deletable lines: most C-keep blocks also carry `@param`/`@returns` lines that are D.
A, B and Directives are complete. C/D counts are exact by my tally, but the split between C-keep and D is a judgment call
that could go either way by about 10%.

## Counts

| file | A | B | C (refactor) | C-keep | D | total |
|---|---|---|---|---|---|---|
| clients/errors.ts | 1 | 0 | 0 | 1 | 0 | 2 |
| clients/http.ts | 2 | 0 | 0 | 3 | 9 | 14 |
| clients/network.ts | 0 | 0 | 0 | 1 | 3 | 4 |
| clients/queue.ts | 0 | 0 | 6 | 9 | 12 | 27 |
| clients/rates/client.ts | 0 | 0 | 0 | 2 | 1 | 3 |
| clients/rates/frankfurter.ts | 2 | 0 | 0 | 1 | 0 | 3 |
| clients/stocks/client.ts | 0 | 0 | 0 | 1 | 3 | 4 |
| clients/stocks/yahoo.ts | 4 | 0 | 1 | 1 | 1 | 7 |
| clients/index.ts | 0 | 0 | 0 | 0 | 0 | 0 |
| core/enums.ts | 0 | 0 | 0 | 0 | 0 | 0 |
| core/index.ts | 0 | 0 | 0 | 0 | 0 | 0 |
| core/transaction.ts | 0 | 0 | 0 | 2 | 1 | 3 |
| core/parse.ts | 0 | 0 | 1 | 4 | 0 | 5 |
| core/colors.ts | 0 | 0 | 0 | 4 | 4 | 8 |
| core/sync-tracker.ts | 0 | 0 | 2 | 3 | 4 | 9 |
| core/time-zones.ts | 1 | 0 | 2 | 4 | 3 | 10 |
| core/coverage.ts | 1 | 0 | 0 | 6 | 5 | 12 |
| core/foreign-fields.ts | 0 | 0 | 2 | 3 | 4 | 9 |
| core/categories.ts | 0 | 0 | 1 | 7 | 8 | 16 |
| core/errors.ts | 0 | 0 | 1 | 0 | 0 | 1 |
| core/converter.ts | 2 | 0 | 2 | 8 | 7 | 19 |
| core/periods.ts | 0 | 0 | 2 | 4 | 17 | 23 |
| core/formats.ts | 1 | 0 | 4 | 12 | 8 | 25 |
| core/reports.ts | 0 | 0 | 3 | 15 | 27 | 45 |
| core/fields.ts | 2 | 0 | 13 | 24 | 36 | 75 |
| core/service.ts | 2 | 0 | 7 | 28 | 43 | 80 |
| core/converted.ts | 4 | 0 | 14 | 46 | 42 | 106 |
| **Total** | **22** | **0** | **61** | **189** | **238** | **510** |

## A items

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

## B items

None. No TODO/FIXME/"for now"/"not yet"/"temporary"/deferred "later" in these files. The hits for "later" (errors.ts:123,125;
periods.ts:138,176; formats.ts:187; foreign-fields.ts:79) and "not yet" (converted.ts:555) describe behavior, not deferred work.

## Directives

None. No eslint-disable, ts-expect-error, ts-ignore or ts-nocheck in these files. Related pattern: unused hook parameters
are silenced with `void x;` (service.ts:370,379,432,851; fields.ts:145,182,193,205-206; converted.ts:419,537,588-589,972),
not with directives. They need no comment, but a lint config with `argsIgnorePattern: '^_'` plus `_x` names would remove them.

## C items by remedy

### Rename
- clients/queue.ts:19 | "Failures in a row so far." | `failures` -> `consecutiveFailures`.
- clients/queue.ts:31-35 | `next()` "Counts one more failure ... extends the block one step" | rename `next` -> `recordFailure(err, now)`.
- clients/queue.ts:201 | "For tests only." | rename `resetQueues` -> `resetQueuesForTests` (or export from a test-only module).
- clients/queue.ts:12 | THROTTLE_WAIT_MS "without suggested Retry-After" | rename -> `DEFAULT_THROTTLE_WAIT_MS`.
- clients/stocks/yahoo.ts:63-67 | `seconds(date)` "Seconds since the epoch at the start of a day in UTC" | rename -> `utcMidnightEpochSeconds`.
- core/sync-tracker.ts:8 | "Keys being downloaded, with how many downloads are fetching each." | `syncing` -> `downloadCountByKey`.
- core/time-zones.ts:27 | `offsetAt` "What a zone is ahead of UTC at an instant, in milliseconds" | -> `utcOffsetMs(zone, instant)`.
- core/time-zones.ts:38 | `wallOf` "as milliseconds of the same wall clock in UTC" | -> `wallClockAsUtcMs`.
- core/foreign-fields.ts:67 | "The row a blank cell points at, such as Unknown, has no color or icon of its own." | `isDefault` -> `pointsAtImportDefault`. The rule could also move into a `labelExtras(field, id)` helper.
- core/errors.ts:8 | `readable` "'original_amount' as a person reads it" | -> `humanFieldName`. Also dedupe `capitalize` with fields.ts:767.
- core/periods.ts:197-201 | `isPartialYear` "Whether a period ends before the end of the year it starts in" | -> `endsBeforeYearEnd`. The current name hides that the start of the period is not checked.
- core/formats.ts:42-47 | `parseIn` "a value with a time that does not fit is parsed without its time" | -> `parseDateLenientTime`.
- core/reports.ts:51-57 and :67-72 | `compare` and `change` are both documented "Change from a first value to a second one" but treat 0 differently (100% vs null) | rename to make the zero rule clear: `compareZeroAs100` / `changeOrNullFromZero`, or merge into one function with an explicit `fromZero` policy.
- core/sync-tracker.ts:60-63 | `isSyncing(key?)` "left out, whether any key is" | split into `isSyncing(key)` and `isAnySyncing()`.
- (no comment, related) fields.ts:601,628 | `TickerField`/`CatalogCodeField` use `parseCurrencyCodeMandatory/Optional` | rename the parse helpers to `parseUpperCodeMandatory/Optional`.

### Extract function
- clients/queue.ts:116 | "Ends inside: returns on success, throws on the last attempt or a non-retryable error." | replace the endless `for (;;)` with a bounded `for (attempt = 0; attempt <= retries; attempt++)` plus an `isRetryable(err)` helper. Then the comment can go.
- core/parse.ts:56 | "A year-first date is read whatever the format" | extract `readDateOrIso(trimmed, format)`.
- core/formats.ts:240 | "A candidate that reads half or fewer, or fewer than the best so far, cannot win." | extract `const minToWin = Math.max(majority(picked.length), bestParsed)` with `majority(n) = floor(n/2)+1`.
- core/formats.ts:301 | sample "above 1000, the first 500 and the last 500" | the numbers repeat SAMPLE_HALF. Say "first and last SAMPLE_HALF", or drop the comment since the code shows it.
- core/foreign-fields.ts:43-49 | addLabels repeats the `_color`/`_icon` naming already documented on `LabelsOf` (fields.ts:46) | extract `labelColumns(column) => ({ label, color: `${column}_color`, icon: `${column}_icon` })` and keep the doc only on `LabelsOf`.
- core/reports.ts:349 | positiveSum "what a share is counted among" | `shares()` (line 27) reimplements it. Make `shares` call `positiveSum`, then one comment is enough.
- core/service.ts:719-724 | importRows "maps the header, validates each row, writes the valid ones, and reports failures" | this 70-line function does too much. Extract `parseRecords`, `resolveValidRows`, `buildImportResult`.
- core/service.ts:999-1003 | withFileHeader: import reads the header as keys, then restores the file header | hidden coupling between `import` and `importRows`. Pass `fileHeader` into `importRows` for the output tables and delete `withFileHeader`.
- core/converted.ts:359 and :489 | the same comment "sorting by one of them falls back to the default sort" sits on duplicated code | extract `tableSortBy(sortBy)` that returns undefined for converted columns.
- core/converted.ts:754-755 | the long branch inside `update` ("What the refund kept as its own and follows again...") | extract `refundPatch(stored, changes): Result<changes>`.

### Named constant
- core/formats.ts:278-284 | dateScore "Order outweighs all the other signs together" with magic 50/400/100 | constants `POPULARITY_MAX = 50`, `ORDER_BONUS = 400`, `SIGN_BONUS = 100`, `RECENT_YEAR = 2020`, `MAX_YEAR_SPAN = 5`, plus a static check `ORDER_BONUS > 3 * SIGN_BONUS`.
- core/fields.ts:342-346 and :380 | "any number, compared to 2 decimals, when not set" | `DEFAULT_MATCH_DECIMALS = 2`.
- core/service.ts:172-176 | "`size` is clamped to `>= 1` (default 20)" | `DEFAULT_PAGE_SIZE = 20`, shared with converted.ts:369, which repeats it.
- core/converter.ts:43 | BULK_SIZE "Conversions in one run above which rates are read per currency pair" | rename -> `BULK_LOOKUP_THRESHOLD`.
- core/categories.ts:29 | `'rule_results' \|\| 'rule_categories'` | `const RULE_TABLES = ['rule_results', 'rule_categories']`. The comment ("categories of Vacations") is correct: the vacation rule kind uses rule_categories.

### Type/union
- core/fields.ts:212,250,290,442,557,588,619,664,787 and converted.ts:113,121,139,150 | 13 copies of "Type-only: value accepted by the filter DTO under this field's key" on `declare readonly filterInput` / abstract filter-marker classes | define one documented helper, `type FilterInput<T>` or `abstract class FilterMarker<T> extends Field`, and delete the 13 repeats.
- core/fields.ts:174-180 | toRepoFilter "Example: converts 'yes' \| 'no' \| 'all' to true \| false \| undefined" | the three hooks `toRepoFilter`/`toRepoOneOf`/`toRepoRange` are only told apart by their comments. Rename to `toRepoEquals`, or return one union `RepoCondition = {equals} \| {oneOf} \| {range}`.
- core/converter.ts:36-39 | `storedRates(bulk: boolean)` "true for a run of many conversions" | boolean parameter. Use `storedRates(conversions: number)` so the threshold lives in one place, or `storedRates('bulk' \| 'single')`.
- core/service.ts:47,50,60 | "The file's header, then each row ... empty when none" (three times) | type `FileTable = string[][] /* header first */`, or `{ header: string[]; rows: string[][] }`.
- core/service.ts:98-102 | UpdateResult block lists what `following`, `otherCurrency`, `locked` mean, away from the fields | move each meaning onto its own field (only `fromRecord` has one now). Delete the stale block at 94-97.
- core/periods.ts:56-61 | inWholeMonths "every month when the period has no whole month, as its whole months are then the period itself" | `wholeMonths` returns the period itself as a fallback, so callers must re-detect it. Add `hasWholeMonths: boolean` to `MonthlyDateRange`.
- core/converted.ts:244 | `linkedByOriginal` "False in a table where another record has a link of its own, which builds the filter itself" | boolean flag. Replace with an overridable `protected linkedConditions(linked)` method.

### Encode rule / remove hidden state
- core/converted.ts:451,453 | `describing`, `exportedDescriptions` "Whether the running export writes the column `bank_description`" | mutable per-call state set in `export` and read in `exportRows`/`formatField`. Pass an export context object through instead.
- core/converted.ts:612,616 | `listsTable`/`onTable` "A list from the table has no column of the view" | hidden mode flag read by `toRepoSort`. Pass `columns` (table or view) explicitly.
- core/converted.ts:778 | `followsTransaction` flag, set by `unlocked()` | same pattern. Pass `{ unlocked: true }` into update/lockedIssues.
- core/converted.ts:1067 | `keepsConverted` set by `writing()` | same pattern, and it is reset to `false`, not restored (see Notes).
- core/converted.ts:407 | "A service with another summary type overrides this method and `unconvertedSummary`" | implicit contract between two overrides. Group them in one `SummaryStrategy<TSummary>` object or make both abstract in the generic case.
- clients/queue.ts:58 | cooldownThrottle "checked before other cooldowns" | the order only matters through the array literal in `checkCooldowns`. Name the order there: `const byPriority = [throttle, wholeService, perUrl]`, or drop the comment.

### Split module
- None needed. converted.ts (1085 lines) mixes four concerns: conversion, refund linking, transaction locking, and export descriptions. Splitting refund linking (`RefundLinks`) and transaction locking into helper classes would make many of its C-keep comments local and shorter. Optional.

### Move to docs
- core/reports.ts:179-187 (YoyMetrics run-rate), :255-259, :290-296 (runway), :303-342 (fee institution precedence External/Unknown) | business rules of reports. They belong in the feature docs; keep one short line in code.
- core/converted.ts:24-29, 69-75, 94-99, 734-737, 876-883, 982-985 | the refund mirroring rules. Same: document the feature once and keep one-liners.
- core/converter.ts:102-107 | onRatesChanged "which rows a rate change may affect" | domain rule. Keep in code, since it is the spec of the method.

### Keep (189, summarized)
Genuine contracts and "why" that code cannot show. Examples:
- clients/queue.ts:44-52: the cooldown policy per error kind.
- clients/rates/client.ts:6-19, stocks/client.ts:14-21: interface contracts with examples.
- core/coverage.ts:12: invariant "they neither touch nor overlap".
- core/time-zones.ts:54-55: the algorithm's reason that only two offsets are candidates.
- core/formats.ts:6 (order of NUMBER_FORMATS wins), 8-14 and 145-163 (example formats), 75-96 (`@example`s), 198.
- core/service.ts:501-505 (`''`/null clears), 524-527 (why unique fields are not batch fields), 546-550 (idempotent delete), 382-387.
- core/fields.ts:101-104, 110-115, 366-369 (why the error does not name a format, repeated at 492-495), 418-427 (withoutFutureCheck), 688.
- core/categories.ts:15-18, 105, 110 (Unknown is hidden).
- core/converted.ts:528-531 (counting duplicates N-M), 848 (amounts kept off Approved), 901, 904.
No `spec-ref` comments (no references to *.md specs) in these files.

## D patterns

1. `@param x - <x restated>` and `@returns <type restated>`. The most common shape, in nearly every JSDoc. Examples:
   periods.ts:89-93 `@param a - one range. @param b - another range.`; converter.ts:181-184 `@param row - source row.
   @param currency - target currency code.`; queue.ts:84-87 `@param job - the work to run in turn. @returns the job's result.`
2. Summary that says the function name in words. Examples: network.ts:14-17 "OS network state. @returns whether the OS
   reports a network." for `isOnline()`; periods.ts:24 "First day of the month of a date." for `monthStart`;
   service.ts:163-166 "Fetches a row by id." for `get(id)`.
3. Section-label inline comments. Examples: fields.ts:222 `// Mandatory`, fields.ts:227 `// Optional`; http.ts:79,81
   `// NaN when ...`.
4. Field doc that repeats the field name. Examples: http.ts:6 "Timeout for a request." on DEFAULT_TIMEOUT_MS;
   http.ts:13 "Parse the body as JSON." on `json`; service.ts:52/54 "Date format the file was read with." on `dateFormat`.
5. Default-hook docs "Default: nothing." on empty hooks. Examples: service.ts:374-376 afterWrite (keep the "never empty"
   part), 581-583 afterDelete, 354-357 completeRow.
6. Dead or self-referencing docs. Examples: service.ts:78 and 94-97 (stacked blocks, the first is ignored by TS);
   http.ts:40 `@returns see httpRequest` inside `httpRequest` itself.

## Notes

- **Stale or contradicting comments (possible bugs):**
  - fields.ts:218 says `minLength` is the "shortest allowed value of a mandatory field", but line 229 also applies
    `minLength` to the optional schema. Either the doc or the code is wrong.
  - converted.ts:1077-1083 `writing()` sets `keepsConverted = false` in `finally`. The sibling helpers `onTable` (624) and
    `unlocked` (786) restore the previous value. If `writing` ever nests (e.g. a batchUpdate whose `afterWrite` triggers
    another write through `writing`), the outer write would convert again after the inner one ends. This is possibly a
    latent bug, and at least inconsistent.
  - service.ts:94-97 is an older, narrower doc of `UpdateResult`, stacked over 98-102. service.ts:78-79 is the same
    stacked pattern for `WriteCounts`. Only the last block applies, so the first should be deleted.
  - http.ts:40 `@returns see httpRequest` is inside httpRequest itself (copy-paste leftover). http.ts:12 has the typo "milliseconds/".
  - converted.ts:1062-1063 catches rejections of `rates.ensure`, which RatesSource documents (193) as "never rejects".
    It is harmless, but one of the two statements is not trusted.
  - service.ts:689 repeats the JSDoc at 685, and 731-732 repeats it again. One place is enough.
- clients/errors.ts: the 500-is-client rule is tested but its reason is not written anywhere. The owner must supply it.
- yahoo.ts:44 tells a 404 apart by `err.message.startsWith(\`HTTP 404 ${url}\`)`. A `status` field on ClientError would
  make this robust and remove the need to explain the message format.
- `capitalize` exists twice (errors.ts:4, fields.ts:767).
- core/reports.ts and core/periods.ts: deleting D leaves many small exported helpers without docs. Their names are mostly
  clear, so this is acceptable. The exceptions are `compare`/`change`/`shareOf`/`shares`, which need the renames above
  before their docs can go.
- fields.ts and service.ts are the public base API that every feature service extends (hooks `completeRow(s)`,
  `afterWrite`, `rowIssues`, `storedRow(s)`, `write`, `sameRecord`, `mirroredFor`). Their hook docs are mostly C-keep
  (when the hook runs, what "never empty" means). Delete only the `@param`/`@returns` lines there, not the summaries.
- Domain words leak into the generic core: service.ts:106 (`fromRecord` "The taxes that kept their base"), converted.ts:848
  ("take many transactions off Approved"), converted.ts:779-805 (transactions). These are C-keep, but they show that
  core/converted.ts knows about feature tables. The Split-module suggestion above would address it.

## Orchestrator verification
- fields.ts:218 vs 229: CONFIRMED, optional fields also get minLength.
- converted.ts writing() resets keepsConverted=false (line 1082), unlike followsTransaction restoring `before` (792): CONFIRMED by reading.
