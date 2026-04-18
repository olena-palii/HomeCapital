# Testing & Data Layer Setup

**Date:** 2026-04-18
**Status:** Approved

## Goal

Set up Vitest, Playwright, and better-sqlite3 so that:
- Business logic is tested quickly and survives implementation changes
- Full user flows are covered by E2E tests against the real Electron app
- Tests use an isolated in-memory DB (`:memory:`) — never touching real user data — via the same `createDb` factory used in production

## Architecture

### Folder structure

```
electron/
  db/
    index.ts              # createDb(path) factory
    schema.ts             # applySchema(db) — CREATE TABLE IF NOT EXISTS
  services/
    accounts/
      index.ts            # pure functions over a Database handle
    transactions/
      index.ts
  ipc/
    accounts.handler.ts   # ipcMain.handle → delegates to accounts service
    transactions.handler.ts
  main.ts                 # wires DB, IPC handlers, BrowserWindow
src/                      # React renderer (unchanged)
tests/
  unit/
    helpers/
      db.ts               # createTestDb() — :memory: + schema applied
    accounts.test.ts
    transactions.test.ts
  e2e/
    fixtures.ts           # Electron launch/close fixture
    app.spec.ts
vitest.config.ts
playwright.config.ts
```

### Architectural rule

`electron/services/` must not import from `electron`. Services receive a `Database` handle as a parameter and return plain objects. Electron IPC handlers in `electron/ipc/` are the only layer allowed to import from `electron`.

## DB Layer

`electron/db/index.ts` exports:
```ts
export function createDb(path: string): Database
```

`electron/db/schema.ts` exports:
```ts
export function applySchema(db: Database): void
```

Production: `main.ts` calls `createDb(userDataPath + '/data.db')` then `applySchema(db)`.

## Vitest (unit tests)

- Config: `vitest.config.ts`, `environment: 'node'`
- Tests glob: `tests/unit/**/*.test.ts`
- Each test gets a fresh DB via `createTestDb()` from `tests/unit/helpers/db.ts`
- Services are called directly — no IPC, no Electron

```ts
// tests/unit/helpers/db.ts
export function createTestDb(): Database {
  const db = createDb(':memory:')
  applySchema(db)
  return db
}

// tests/unit/accounts.test.ts
const db = createTestDb()
const account = createAccount(db, { name: 'Savings' })
expect(account.name).toBe('Savings')
```

Scripts:
```json
"test": "vitest run",
"test:watch": "vitest"
```

## Playwright (E2E tests)

- Config: `playwright.config.ts`
- Launches `dist-electron/main.js` via `electron.launch()`
- Tests glob: `tests/e2e/**/*.spec.ts`
- Shared fixture in `tests/e2e/fixtures.ts` handles app lifecycle per test
- Requires built app: run `npm run build` before `npm run test:e2e`

Script:
```json
"test:e2e": "playwright test"
```

## CLAUDE.md additions

Document the no-electron-in-services rule and the two test commands in CLAUDE.md.
