# Comment audit: electron-other

Scope: `electron/*.ts`, `electron/ipc/`, `electron/demo/`, `electron/db/` (schema, seed, repositories, migrator). All paths below are relative to `electron/`. Counts are approximate (a JSDoc block, a field JSDoc, or a run of `//` lines = 1; mixed blocks counted by their dominant part); A and B lists are complete.

Generated files: `db/migrations/meta/*.json` have no comments. `db/migrations/*.sql`: only `--> statement-breakpoint` markers plus 6 hand-written comments (0010:53, 0011:38 `-- hand-written`; 0013:3, 0016:14, 0016:17 `-- hand-written: ...` reasons; 0049:89 explains the `id * 16 + key` record key). They mark manual edits to drizzle output: keep, out of the table.

## Counts

| file | A | B | C (refactor) | C-keep | D | total |
|---|---|---|---|---|---|---|
| app-menu.ts | 1 | 0 | 0 | 0 | 1 | 2 |
| backup-schedule.ts | 1 | 0 | 5 | 4 | 16 | 26 |
| config.ts | 0 | 1 | 0 | 0 | 0 | 1 |
| data-folder.ts | 1 | 0 | 0 | 1 | 1 | 3 |
| electron-env.d.ts | 0 | 0 | 0 | 0 | 1 | 1 |
| logger.ts | 1 | 0 | 1 | 3 | 5 | 10 |
| main.ts | 14 | 0 | 11 | 15 | 14 | 54 |
| menu.ts | 1 | 0 | 7 | 1 | 15 | 24 |
| preload.ts | 0 | 0 | 2 | 1 | 2 | 5 |
| settings-file.ts | 0 | 0 | 1 | 2 | 3 | 6 |
| ipc/contract.ts | 0 | 0 | 4 | 19 | 12 | 35 |
| ipc/events.ts | 0 | 0 | 1 | 0 | 0 | 1 |
| ipc/handlers.ts | 0 | 0 | 1 | 5 | 4 | 10 |
| demo/demo-database.ts | 2 | 0 | 6 | 9 | 11 | 28 |
| demo/generate.ts | 0 | 0 | 6 | 19 | 10 | 35 |
| demo/story.ts | 0 | 0 | 9 | 30 | 5 | 44 |
| db/backup.ts | 0 | 0 | 1 | 4 | 0 | 5 |
| db/connection.ts | 2 | 0 | 0 | 7 | 2 | 11 |
| db/drizzle.ts | 12 | 0 | 1 | 22 | 27 | 62 |
| db/launch.ts | 0 | 0 | 0 | 4 | 3 | 7 |
| db/migrator.ts | 2 | 0 | 1 | 8 | 9 | 20 |
| db/proposal-options.ts | 2 | 0 | 6 | 17 | 9 | 34 |
| db/query.ts | 2 | 0 | 1 | 2 | 11 | 16 |
| db/repository.ts | 1 | 0 | 0 | 16 | 12 | 29 |
| db/snapshots.ts | 0 | 0 | 4 | 5 | 4 | 13 |
| db/split-repository.ts | 0 | 0 | 1 | 0 | 2 | 3 |
| db/transaction-order.ts | 0 | 0 | 0 | 3 | 3 | 6 |
| db/seed/seed.ts | 1 | 0 | 0 | 3 | 4 | 8 |
| schema/accounts.ts | 0 | 0 | 1 | 6 | 0 | 7 |
| schema/approvals.ts | 1 | 0 | 0 | 14 | 0 | 15 |
| schema/balances.ts | 0 | 0 | 0 | 1 | 1 | 2 |
| schema/base.ts | 0 | 0 | 0 | 1 | 1 | 2 |
| schema/baseConverted.ts | 0 | 0 | 0 | 3 | 2 | 5 |
| schema/cards.ts | 0 | 0 | 0 | 2 | 1 | 3 |
| schema/catalogs.ts | 0 | 0 | 0 | 2 | 0 | 2 |
| schema/commissions.ts | 0 | 0 | 3 | 2 | 0 | 5 |
| schema/cryptoCurrencies.ts | 0 | 0 | 1 | 2 | 0 | 3 |
| schema/cryptoInvestments.ts | 0 | 0 | 1 | 2 | 0 | 3 |
| schema/debts.ts | 0 | 0 | 5 | 6 | 0 | 11 |
| schema/dividends.ts | 0 | 0 | 3 | 0 | 0 | 3 |
| schema/enums.ts | 0 | 0 | 1 | 18 | 6 | 25 |
| schema/expenses.ts | 0 | 0 | 3 | 1 | 0 | 4 |
| schema/feeRecords.ts | 0 | 0 | 1 | 1 | 0 | 2 |
| schema/incomeCategories.ts | 0 | 0 | 1 | 2 | 0 | 3 |
| schema/incomes.ts | 0 | 0 | 3 | 1 | 0 | 4 |
| schema/institutions.ts | 0 | 0 | 0 | 1 | 0 | 1 |
| schema/investments.ts | 0 | 0 | 1 | 2 | 0 | 3 |
| schema/proposalCandidates.ts | 3 | 0 | 1 | 41 | 6 | 51 |
| schema/rateSyncs.ts | 0 | 0 | 0 | 1 | 0 | 1 |
| schema/ruleCategories.ts | 0 | 0 | 0 | 1 | 0 | 1 |
| schema/ruleConditions.ts | 0 | 0 | 0 | 1 | 0 | 1 |
| schema/rulePeriods.ts | 0 | 0 | 1 | 1 | 1 | 3 |
| schema/ruleResults.ts | 0 | 0 | 2 | 2 | 0 | 4 |
| schema/rules.ts | 0 | 0 | 0 | 15 | 3 | 18 |
| schema/statementFormats.ts | 0 | 0 | 2 | 7 | 0 | 9 |
| schema/statementImports.ts | 0 | 0 | 0 | 1 | 0 | 1 |
| schema/statements.ts | 0 | 0 | 0 | 4 | 1 | 5 |
| schema/stockPriceSyncs.ts | 0 | 0 | 0 | 1 | 0 | 1 |
| schema/stockPrices.ts | 0 | 0 | 0 | 1 | 0 | 1 |
| schema/stocks.ts | 0 | 0 | 0 | 2 | 1 | 3 |
| schema/taxes.ts | 0 | 0 | 3 | 4 | 2 | 9 |
| schema/timeZones.ts | 0 | 0 | 0 | 2 | 0 | 2 |
| schema/transactionOrder.ts | 0 | 0 | 0 | 1 | 0 | 1 |
| schema/transactionRecords.ts | 1 | 0 | 1 | 8 | 0 | 10 |
| schema/transactionReviews.ts | 0 | 0 | 0 | 6 | 3 | 9 |
| schema/transactions.ts | 0 | 0 | 0 | 26 | 4 | 30 |
| schema/transfers.ts | 0 | 0 | 1 | 6 | 1 | 8 |
| **Total** | 48 | 1 | 104 | 398 | 219 | 770 |

No comments: `db/index.ts`, `ipc/index.ts`, `db/seed/index.ts`, `schema/currencies.ts`, `schema/categories.ts`, `schema/rates.ts`, `schema/index.ts`.

## A items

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

## B items

| file:line | exact text |
|---|---|
| config.ts:1-4 | "Values intended to become user settings (see the deferred app-settings plan). / Internal constants (URLs, timeouts, retry waits) live next to the code that uses them." |

No TODO/FIXME/"for now"/"not yet"/"temporary" in scope. Checked "later"/"until": proposal-options.ts:179 "worked out again later", ruleConditions.ts:8 "one deleted later stays", logger.ts:13 "unset until `initLog`", backup-schedule.ts:183 "stays until the next backup" all describe behavior, not B.

## Directives

None in scope (no eslint-disable, ts-expect-error, ts-ignore, ts-nocheck). Only `/// <reference types="vite-plugin-electron/electron-env" />` at electron-env.d.ts:1, a type reference, needed.

## C items by remedy

### Rename
- main.ts:107 | isTrusted "Whether an IPC call comes from the app's own page" | `isFromAppPage(event)`
- main.ts:231 | "The file the app works on: the own database, or the demo ... Set by the demo before the start too." | `activeDbPath`; the "set before start" order note stays only if switchTo keeps its `running` guard
- main.ts:273 | "The launch that created the own database ... asks once whether to look at the demo first." | `demo.launched(seed)` -> `demo.offerWelcome(createdOwnDatabase)`
- main.ts:305 | "The services of the open database, stopped before it is closed." | `current` -> `openServices`
- main.ts:307 | "A menu action that failed with the issues of a result: their messages." | `outcome` -> `toMenuResult`
- menu.ts:10 | snapshotsFolder "Folder the file dialog of Restore Backup opens in." | `restoreDialogFolder`
- menu.ts:12 | backupName "Name the save dialog of Create Backup starts with." | `defaultBackupName`
- menu.ts:27 | openDemo "generated first when there is none" | `openOrGenerateDemo`
- menu.ts:30 | remove "Deletes the demo and opens the own database." | `removeDemo`
- menu.ts:150 | run "a thrown error is logged and shown, never left unhandled" | `runReportingErrors`
- logger.ts:10 | KEEP_FILES "How many launch files are kept, counting the current one." | `MAX_LOG_FILES`
- backup-schedule.ts:11 | check "Why a backup cannot be written ..., or `null`" | `whyNotWritable(folder)`
- backup-schedule.ts:48 | version "The version of the app, the end of the name of a backup." | `appVersion`
- ipc/contract.ts:218 | state().welcome "whether the welcome question ... waits for an answer" | `welcomePending`
- ipc/contract.ts:236 | DATA_CHANGED "rates written in the background may have changed converted amounts" | `CONVERTED_AMOUNTS_CHANGED` (name is generic, meaning is narrow)
- ipc/events.ts:4-12 | (with Extract below) `held` -> `ratesChangedDuringSync`, `stored` -> `pricesStoredDuringSync`
- demo/demo-database.ts:36 | welcoming | `welcomePending`
- demo/demo-database.ts:41-44 | launched(newDatabase) | `offerWelcome(createdOwnDatabase)`
- demo/demo-database.ts:49 | welcome() "Whether the welcome question shows" | `isWelcomePending()`
- demo/demo-database.ts:128 | ready() "Brings demo.db to the running version, or makes it again" | `migrateOrRegenerate()`
- demo/generate.ts:22 | CURRENCIES "worth so many US dollars on the first day, with how much it moves a year" | fields `usdOnFirstDay`, `yearlyDrift`
- demo/generate.ts:146 | "What the account held when its first statement starts." | `opened` -> `startBalanceDate`
- demo/story.ts:23 | opened "The month ... of its first statement" | `firstStatementMonth`; `start` -> `startBalance`
- demo/story.ts:55,59 | MOVE / NEW_JOB month constants | `MOVE_MONTH`, `NEW_JOB_MONTH` (+ `type StoryMonth = number` alias, see Type)
- demo/story.ts:304 | STOCKS "price on the first day and how much it grows a year" | `firstDayPrice`, `yearlyGrowth`
- demo/story.ts:332 | DIVIDEND_TAX "The tax withheld of a dividend." | `DIVIDEND_TAX_RATE`
- db/migrator.ts:158-164 | inspectDatabase @returns explains `migrated/unknown/current` | `hasDrizzleTable`, `firstUnknownMigration`, `isCurrent`
- db/snapshots.ts:50 | KEPT "How many snapshots the folder keeps." | `MAX_SNAPSHOTS`
- db/snapshots.ts:53-57 | snapshotOf "number of its minute (1 for the first)" | `n` -> `indexInMinute`
- db/split-repository.ts:3 | class is `ListingRepository` in `split-repository.ts` | rename file to `listing-repository.ts` (class comment stays, C-keep)
- db/proposal-options.ts:73 | MOST "Past this many transactions ... worked out again in one pass" | `MAX_TOUCHED_FOR_PARTIAL_REFRESH`
- db/proposal-options.ts:108 | MOVES "The columns of a row that say its transactions" | `TRANSACTION_LINK_COLUMNS`
- db/proposal-options.ts:123 | NAMED "columns of a row of names the labels read" | `LABEL_COLUMNS`
- db/proposal-options.ts:126 | EARLY "sources whose delete takes rows of other tables with it" | `CASCADING_SOURCES` (keep "read before delete" reason)
- db/proposal-options.ts:150 | all "touched every transaction, or more than MOST" | `touchedAll`

### Extract function
- main.ts:47 | "Where a development run keeps its data and logs." | `useDevDataFolders()` (block 48-60)
- main.ts:62-68 | long block on moving old folders | move `moveOldFolders()` into data-folder.ts beside `moveOldFolder`; keep only the macOS logs-location A note
- main.ts:254 | "The app starts on the database it was on when it closed; a demo that cannot be made opens the own database." | `openLastDatabase(demo)`
- main.ts:336-340 | start() "Builds the services ... IPC handlers, events, the File menu, and the first syncs" | split into `connectServices()`, `buildMenu()`, `startSyncs()`; `seedNew` -> `createdNew`
- menu.ts:80-83 | removeAll "While the demo is open it removes the demo" | split `removeDemoData()` / `removeOwnData()`; dispatch on `data.demo.open`
- preload.ts:15 + ipc/handlers.ts:11 + ipc/contract.ts:20 | channel is `service:method` in two places | `channelOf(service, method)` in contract.ts, used by both
- preload.ts:46-66 | two copies of "never the IPC event" | `subscribeWith(channel, decode)`; one C-keep line remains
- settings-file.ts:23-27 | "written beside it and swapped in, so a write that fails leaves the file as it was" | `writeFileAtomic(path, text)` (also used by the same idea in snapshots.ts:88)
- backup-schedule.ts:99 | "Only the settings change: the last backup and the last attempt are written by the backups alone." | `settingsPatch(before, patch)`
- ipc/events.ts:4-12 | one function, two forwarding policies | `forwardRateEvents()`, `forwardPriceEvents()`; keep "Subscribe after createServices" as C-keep
- ipc/handlers.ts:72-78 | @returns enumerates every branch of summarizeArgs | map `argSummaries: Partial<Record<MethodName, (args) => string>>`; keep the one-line "never cells, never image data" reason
- demo/generate.ts:86,105,136,162,181,342,408,524,538,559,602,632 | section headers in a 600-line `generateDemo` | extract `rateWalks()`, `ensureCategories()`, `createAccounts()`, `createRules()`, `storyLines()`, `brokerLines()`, `importStatements()`, `writeBalances()`, `approveOlderProposals()`
- demo/generate.ts:566 + 605 | same comment twice "The statement of this year is downloaded on the day of the demo" | `statementEnd(year)`
- db/backup.ts:6-11 | createBackup only calls copyDatabase; comment repeats copyDatabase's | delete the wrapper or its comment
- db/transaction-order.ts + db/proposal-options.ts:146 | same `depth` nesting pattern, documented twice | shared `nestedWrite(onOutermost)` helper

### Named constant
- main.ts:135 | "1280 x 800 (user-interface.md 3.1), but never larger than the screen" | `DEFAULT_WINDOW = { width: 1280, height: 800 }`; spec-ref stays on the constant (C-keep)
- menu.ts:189 | "A backup is restored into the own database only." | `const canRestoreBackup = !data.demo.open`
- backup-schedule.ts:40 | madeAt duplicates the prefix regex of `SCHEDULED` | `SCHEDULED_PREFIX = /^(home|grand)-capital-auto-/` used by both
- ipc/contract.ts:196 | keep "1 to 100" (also a magic number in backup-schedule.ts:103) | export `KEEP_MIN = 1`, `KEEP_MAX = 100`
- demo/demo-database.ts:176 | "with the files SQLite keeps beside it" | `SQLITE_SIDE_FILES = ['-wal', '-shm', '-journal']`
- demo/story.ts:443 | TAX_OFFICE "paid each April" with `month: 3` | `APRIL = 3` (zero-based dayjs month)
- demo/story.ts:487-491 | "Dining Out is a Suggestion" | `SUGGESTION_CATEGORY = 'Dining Out'` (also used in generate.ts:306)
- db/snapshots.ts:111, 131 | "removes all but the 5 newest" | say `MAX_SNAPSHOTS` (comment drifts from constant)
- db/drizzle.ts:682 / db/query.ts:136 | two 500-row limits | one shared `SQLITE_BATCH_SIZE`
- schema/transactionRecords.ts:6-9 | "`key` keeps the rows of the tables apart in `id`: the keys 1 to 9 leave nine different remainders of a division by 16" | `RECORD_KEY_SPACE = 16` and a `TABLE_KEYS` map

### Type/union
- backup-schedule.ts:136-141 | backUp "@returns why it failed, or `null`" | return `Result<void>` / `{ ok } | { ok: false; reason }`
- ipc/contract.ts:202 | "ISO time of the last backup" | `type IsoTimestamp = string` (brand)
- ipc/contract.ts:175-186 | six "returns unsubscribe" | `type Unsubscribe = () => void` (the rest of each line is C-keep)
- demo/demo-database.ts:24 | "The section `demo` of `settings.json`: `{ open: boolean }`" | `type DemoSettings = { open: boolean }` and a typed `SettingsFile<T>`
- demo/story.ts:90, 92 | `times: [number, number]` "in Ukraine and in Czechia"; `ua/cz: [number, number]` "Amounts" | `{ ua: number; cz: number }` and `{ min; max }`
- demo/story.ts:55 | "months, counted from January 1 of the first year" | `type StoryMonth = number` alias used by every story constant
- db/query.ts:174-180 | `emptyApart = false` boolean parameter | options object `{ nullsApart: true }` or two functions
- db/proposal-options.ts:24-27 | proposalOf "@param options - ... at least one" | `[ProposalOption, ...ProposalOption[]]`
- db/proposal-options.ts:414-417 | joined "none when they are more than MOST" (returns null) | return `'too many'` instead of `null`
- schema/statementFormats.ts:9 | "the shape of `FormatStep` of the renderer" | share one type between renderer and schema
- schema/statementFormats.ts:21 | commission_paid_by "`other-side`; absent is the account" | `'other-side' | undefined`
- schema/accounts.ts:37, debts.ts:24/26/28, rulePeriods.ts:13 | "`YYYY-MM-DD`" on text columns | `text().$type<IsoDate>()`

### Encode rule
- preload.ts:13 | "Imports only `@ipc/contract`: the rest of `@ipc` is main-process code." | eslint `no-restricted-imports` for preload.ts
- schema/feeRecords.ts:10-13 | "at most one of the five is set" | check constraint
- schema/incomeCategories.ts:21 | tax_rate "From 0 to 100." | check constraint
- schema/debts.ts:20, 22 | amount / to_repay "above zero" | check constraint
- schema/ruleResults.ts:34, 36 | "Set only with the table `transfers`" / "`debts`" | check constraint (or discriminated `StoredRuleResult` type)
- schema/cryptoCurrencies.ts:8 | "2 to 10 letters and digits in upper case" | check constraint (or point at the service validator)
- schema/enums.ts:431 | builtInRuleKinds duplicates ruleKinds minus `custom` | derive with `Exclude` / filter
- schema/expenses.ts:18/21/23, incomes.ts:15/20/22, dividends.ts:19/22/24, commissions.ts:19/24/26, taxes.ts:27/32/34, investments.ts:23, cryptoInvestments.ts:26, transfers.ts:29 | same three column comments copied into each record table (counted as C-refactor) | `recordLinkColumns(self)` builder like `feeRecordColumns()`, one comment each
- schema/proposalCandidates.ts:158-167 | 10-line prose of the s1..s6 pipeline | rename CTEs `same_row_first`, `certain_first`, `exact_first`, `takes`, `taken`, `any_sure`; split the one-line SQL per CTE; keep one line per CTE at most

### Split module
- None needed beyond moving `moveOldFolders` (main.ts) into data-folder.ts, listed above.

### Move to docs
- logger.ts:4 | "Log where a failure is already handled ...; pass `err` only for unexpected errors" | logging convention, fits docs/architecture (also repeated at logger.ts:61)
- ipc/handlers.ts:12 | "Logs every call as a user action, once, here; services never log calls." | same convention doc
- config.ts:1-4 | the rule already lives in docs/design/design-2026-10-07-01-23-rates.md:264

### Keep (C-keep, ~398)
Examples: domain semantics of schema columns (transactions.ts, approvals.ts, rules.ts, proposalCandidates.ts views: the SQL is one line and the comments are its only readable spec); repository.ts query-API semantics (empty id list selects nothing vs empty filter selects all, inclusive ranges, null matches empty); safety rules (backup-schedule.ts:147 "A backup never replaces a file", backup.ts:44-53 swap semantics, migrator.ts:194-199 copy-then-swap); demo/story.ts constants (story data with no other spec). Spec-ref: only main.ts:135 (`user-interface.md 3.1`, valid: docs/design/user-interface.md "3.1 Application Window"): keep on the new constant.

## D patterns

1. `@param x - the x.` / `@returns` repeating the type: drizzle.ts (most methods, e.g. 171-175 "Smallest value of a column. @param column - column to read."), query.ts (12-16, 21-25, 141-146), migrator.ts (52-57 hasTable), snapshots.ts (14-18), logger.ts (33-37).
2. Summary = function name in words: menu.ts:43 "Shows a system message box.", menu.ts:121, main.ts:462 chooseFolder, drizzle.ts:717 chunks, drizzle.ts:747 isUniqueViolation, demo-database.ts:59/64 "The file of the demo."
3. Implementation JSDoc duplicating the interface JSDoc: drizzle.ts list/export/sum/totals/filled/min/max/years/distinct repeat repository.ts; ipc/contract.ts:230-246 event constants repeat Api 175-186.
4. Section headers in long functions: generate.ts:136 "Institutions and accounts.", 181, 408, 524 (become function names, see Extract).
5. Template leftovers: main.ts:24-32 and electron-env.d.ts:5-17 "The built directory structure" tree; main.ts:175 commented-out `win.loadFile('dist/index.html')`.
6. Type-level restatement: repository.ts:31-39 "`gte` means greater than or equal"; ListResult 109-115; schema `/** `YYYY-MM-DD`, not before `date_from`. */` next to the check constraint (rulePeriods.ts:15).

## Notes

- Misplaced/stacked JSDoc (comment no longer above what it documents): schema/transactions.ts:101-106 describes `transactionsView` but sits directly above another JSDoc on `listColumns`; schema/enums.ts:35 describes `statementOperations` but sits above the `rowOrders` comment.
- Stale vs code: enums.ts:422-427 `ruleKinds` doc lists every kind except `debt`; generate.ts:698 "@returns the formats, in the order their files are imported each month" while 559-561 imports one file a year; main.ts:35 "Vite@2.x" (repo uses vite 8.3.8); electron-env.d.ts:14 says `preload.js`, main.ts:31/151 use `preload.mjs`; electron-env.d.ts comment does not describe `APP_ROOT` at all.
- Possible contradiction (check): schema/transactions.ts:72 says `original_currency` is "A code of the catalog" (and drops the FK of convertibleTable), while 104-105 says "A transaction that is not converted, as one in a crypto currency, has no amount", and cryptoCurrencies.ts:8 says crypto codes are "never the code of a currency of the catalog". One of the two comments is wrong.
- Dead code a comment keeps alive: demo-database.ts:75-78 `path()` has no callers in electron/ or src/; config.ts is an empty module imported nowhere (its only content is the B comment); main.ts:251-253 `const paths = ownPaths` exists only to carry a comment.
- Duplicated logic tied only by a comment: proposal-options.ts:24-47 `proposalOf` re-implements the level/label rule of the SQL in schema/proposalCandidates.ts:327-348 (`transaction_proposals`). schema/transactionOrder.ts:3-9 restates the ORDER BY of transaction-order.ts:5. A parity test would replace the "by the rule of the view" comment.
- Fragile, uncommented: proposalCandidates.ts:273-280 `reviewedOptions` patches `countingOptions` output with `.replace()` of literal SQL text; if the text changes the patch silently does nothing. Worth an assertion.
- Repeated rationale (pick one home each): "a backup of the demo is no backup of the user's data" (main.ts:280-281, 362; backup-schedule.ts:75); "`app.name` stays the package name" (app-menu.ts:3, main.ts:92, menu.ts:166); atomic copy (backup.ts:6-8, snapshots.ts:88-90, settings-file.ts:24-25); "never the IPC event" (preload.ts:35, 47, 58); "skips drizzle's per-query SQL building" (drizzle.ts:292, 359, 433).
- Em-dashes in comments (owner rule): connection.ts:81, drizzle.ts:730, 739, 765-768.
- Odd wrapping from past edits (lines far over width mid-paragraph): proposalCandidates.ts:121-127, 158-164, 216-218, 288-290; transactionRecords.ts:17-21; handlers.ts:76-77, 110.
- Deleting D is safe for public API: repository.ts keeps the C-keep semantics (Selection, FilterOptions, SortSpec) that services rely on; drizzle.ts method docs duplicate the interface, so dropping them leaves the interface documented. ipc/contract.ts `Api` docs are what the renderer reads; keep those, drop the duplicate constant docs.
