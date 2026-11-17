Status: Approved (2026-10-12)

# Design: Logging

Status: Approved (2026-10-12)

## Problem

Failures that the app handles quietly (a broken seed file, a failed online request) or that crash it leave no trace, so they cannot be investigated afterwards. Every launch writes a local log file of important events and failures, and the user can open the logs folder from the app menu.

## Public interface

Module `@logger` (`electron/logger.ts`), imported as `import { log } from '@logger'`. It never imports `electron`, so services and db code that log still run in plain Node (vitest).

- `log.error(message: string, err?: unknown): void`, `log.warn(message: string): void`, `log.info(message: string): void`: append one entry to the current launch's file. `error` also goes to `console.error`. When `err` is given, `error` appends `: ` and its stack, or its message when there is no stack, or `String(err)` for a non-`Error` value. Before `initLog` they do nothing, so unit tests stay silent. A failed write (disk full, folder removed) is ignored: logging never breaks the app.
- `initLog(dir: string): void`: creates `dir` if needed, starts this launch's file `main-YYYY-MM-DD-HH-mm-ss.log` (local time), then removes all but the 30 newest `main-*.log` files, ordered by name. Other files in `dir` are never touched.

Line format: `[YYYY-MM-DD HH:mm:ss.SSS] [LEVEL] message`, `LEVEL` is `ERROR`, `WARN` or `INFO`. A message may span lines (stack traces).

The public interface stays this small, so the internals can later be replaced (for example by `electron-log`) or extended (scopes, extra transports) without changing call sites.

### What is logged

Stack traces only for unexpected errors (passed as `err`); expected, classified failures (`ClientError`, migration results) log their message as text, without `err`.

| Level | Event                                                                                     | Where                                                         |
| ----- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| info  | App started: `GrandCapital 0.4.0 started (darwin arm64, packaged)`                        | `main.ts`                                                     |
| info  | Database created or found, migrations applied or none new, seeds skipped (see below)      | `main.ts`, from `MigrationResult`                             |
| info  | Database restored from backup after a crash                                               | `main.ts`, from `MigrationResult.databaseRestored`            |
| info  | Seed file loaded: file name and counts                                                    | `loadSeeds`                                                   |
| info  | Rates sync finished: rows inserted, pairs failed                                          | `RateService.runSync`                                         |
| warn  | Online request failed after its last attempt, with the cooldown it started (see below)    | `RequestQueue.setCooldown`                                    |
| warn  | Seed file loaded but some rows were rejected: file name and count                         | `loadSeeds`                                                   |
| error | Seed file failed to load, with stack                                                      | `loadSeeds`                                                   |
| error | Migration or backup restore failed, with the dialog message                               | `main.ts`                                                     |
| error | Uncaught exception or unhandled rejection in main, with stack; then error dialog and quit | `main.ts`                                                     |
| error | Window renderer process gone: reason and exit code                                        | `main.ts`, `app` `render-process-gone`                        |
| error | Renderer console error: message and source location                                       | `main.ts`, `webContents` `console-message` with level `error` |

Startup database lines, one fact per line:

```
[INFO] Database created at /Users/.../GrandCapital/data.db
[INFO] Migrations applied
[INFO] Seed categories.csv loaded: 42 imported, 0 duplicates, 0 failed

[INFO] Database found at /Users/.../GrandCapital/data.db
[INFO] No new migrations
[INFO] Seeds skipped: database already existed
```

A failed request and the cooldown it starts are one line, since every failure except offline starts a cooldown:

```
[WARN] Request failed (server): HTTP 503 https://api.frankfurter.dev/v1/... Cooldown for this server until 14:05:32
[WARN] Request failed (client): HTTP 404 https://api.frankfurter.dev/v1/... Cooldown for this URL until 14:05:32
[WARN] Request failed (offline): No network connection
```

Not logged: requests rejected by a cooldown (the failure that started it is already logged), internal calls such as `getRate` during conversion or repository lookups.

### Changed interfaces

- `MigrationResult` gains `databaseRestored: boolean`: true when this launch restored a missing or corrupt database from a backup before migrating.
- `MigrationResult` gains `databaseMigrationApplied: boolean`: true when this launch applied at least one migration. `runMigrations` compares the row count of Drizzle's `__drizzle_migrations` table before and after `migrate()` (0 before when the table does not exist yet).

### App menu

`setAppMenu(logsPath: string)` (`electron/menu.ts`) sets the native menu: the standard sections by role (app menu on macOS, Edit, View, Window) plus Help → Open Logs Folder, which opens `logsPath` with `shell.openPath`. No UI button.

### Contract for the IPC feature

User actions are logged once, where IPC handlers are registered (`registerHandlers` in `electron/ipc/handlers.ts`), never inside services, so internal calls never reach the log. Built in [design-2026-10-24-17-37-ipc-bridge.md](design-2026-10-24-17-37-ipc-bridge.md).

- A user action is any call except those the renderer makes on its own (`reads`: lists, descriptions, statuses, reports). On success it is logged with `info`: `${channel} args=<arguments> -> <result>`. A read is not logged on success, nor when it returns a failed `Result`.
- A thrown error is always logged with `error`, with the arguments and the error. User data is not hidden (personal app).
- Arguments never flood the log: an imported file is written as its row count, header, and options; an id selection as its number of ids.
- The result is written as its issues when it failed, `rows=N` for an array, `id=N` for a row, otherwise its top-level numbers and array lengths, or `ok`.
- Renderer errors may move from `console-message` to an `api.log.error` channel with full stacks.

## Data model

No database changes.

## Module shape

- `electron/logger.ts`: one file at the `electron/` root, like `config.ts`, because both `db/` and `services/` use it.
- Alias `@logger` → `electron/logger.ts` in `tsconfig.json`, `vite.config.ts`, and all four `vitest*.config.ts`.
- `electron/menu.ts`: `setAppMenu`.
- `electron/main.ts`: `initLog(app.getPath('logs'))` first in `whenReady`, crash handlers registered before it, startup and migration logging, `setAppMenu(logsPath)` with the same path, renderer listeners in `createWindow`.
- `electron/db/migrator.ts`: `databaseRestored` and `databaseMigrationApplied` flags; `dbCreated` renamed to `newDatabaseCreated`.
- `electron/db/seed/seed.ts`, `electron/services/clients/queue.ts`, `electron/services/rates.ts`: one log call each at the points above.

Folder: Electron's default logs folder (`app.getPath('logs')`, created on first call; on macOS `~/Library/Logs/GrandCapital`).

## Boundaries

- `electron/README.md` import rules apply: imports go through the `@logger` alias.
- New rule: `@logger` depends on nothing in the app and never imports `electron`; the Electron-specific folder comes from `main.ts`. `db/` and `services/` may import `@logger`, never the reverse.
- New rule: log failures where they are already handled, with a direct `log.*` call; no decorators or wrappers in services.
- `docs/data-storage.md` "no user data leaves the device" still holds: log files are local and may contain user data.
- Tests: unit tests for the logger module only (format, levels, console, keep-30 cleanup, silence before `initLog`). Each test calls `initLog` with a fresh temp folder; the silence test loads a fresh module copy with `vi.resetModules()`, so no test-only reset is exported. Log calls in other modules are not asserted; logs are checked once by hand after a launch. The new `databaseRestored` and `databaseMigrationApplied` fields are checked by extending the expected results of existing `runMigrations` tests, with no new test cases.
