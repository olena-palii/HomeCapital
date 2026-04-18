# Testing & Data Layer Setup — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire up Vitest for fast business logic tests, Playwright for Electron E2E tests, and better-sqlite3 as the DB layer — with in-memory isolation for tests and persisted storage for dev/prod.

**Architecture:** Business logic lives in `electron/services/` as pure functions that accept a `Database` handle — no Electron imports allowed there. IPC handlers in `electron/ipc/` are the only layer that touches `electron`. Vitest tests services directly; Playwright tests the full Electron binary.

**Tech Stack:** Vitest, @playwright/test, better-sqlite3, @types/better-sqlite3, @electron/rebuild

---

## File Map

| File | Action | Responsibility |
|------|--------|---------------|
| `electron/db/index.ts` | Create | `createDb(path)` factory |
| `electron/db/schema.ts` | Create | `applySchema(db)` — DDL |
| `tests/unit/helpers/db.ts` | Create | `createTestDb()` — in-memory DB for tests |
| `tests/unit/db.test.ts` | Create | Smoke test: verify tables exist |
| `tests/e2e/fixtures.ts` | Create | Playwright Electron launch/close fixture |
| `tests/e2e/app.spec.ts` | Create | E2E smoke: app loads and shows heading |
| `vitest.config.ts` | Create | Vitest config (Node env, unit glob) |
| `playwright.config.ts` | Create | Playwright config (e2e glob) |
| `vite.config.ts` | Modify | Externalize `better-sqlite3` from main bundle |
| `tsconfig.json` | Modify | Add `tests` to include |
| `package.json` | Modify | Add test scripts and rebuild script |
| `CLAUDE.md` | Modify | Document architecture rules and test commands |

---

### Task 1: Install packages

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Install runtime dependency**

```bash
npm install better-sqlite3
```

- [ ] **Step 2: Install dev dependencies**

```bash
npm install -D @types/better-sqlite3 @electron/rebuild vitest @playwright/test
```

- [ ] **Step 3: Verify installs**

```bash
npx vitest --version && npx playwright --version
```

Expected: both print a version number without error.

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: install vitest, playwright, better-sqlite3"
```

---

### Task 2: Configure Vite and add rebuild script

`better-sqlite3` is a native Node addon — Vite must not bundle it into the Electron main output. It also needs rebuilding against Electron's Node ABI for the packaged app.

**Files:**
- Modify: `vite.config.ts`
- Modify: `package.json`

- [ ] **Step 1: Externalize better-sqlite3 in vite.config.ts**

Replace the `main` section in `vite.config.ts`:

```ts
import { defineConfig } from 'vite'
import path from 'node:path'
import electron from 'vite-plugin-electron/simple'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    react(),
    electron({
      main: {
        entry: 'electron/main.ts',
        vite: {
          build: {
            rollupOptions: {
              external: ['better-sqlite3'],
            },
          },
        },
      },
      preload: {
        input: path.join(__dirname, 'electron/preload.ts'),
      },
      renderer: process.env.NODE_ENV === 'test'
        ? undefined
        : {},
    }),
  ],
})
```

- [ ] **Step 2: Add rebuild script to package.json**

Add to the `scripts` section:

```json
"rebuild": "electron-rebuild -f -w better-sqlite3"
```

> **Note:** Run `npm run rebuild` if Vitest unit tests fail with `NODE_MODULE_VERSION` mismatch. This recompiles better-sqlite3 against Electron's Node. For the packaged app, electron-builder handles this automatically.

- [ ] **Step 3: Commit**

```bash
git add vite.config.ts package.json
git commit -m "chore: externalize better-sqlite3 from electron bundle, add rebuild script"
```

---

### Task 3: Configure Vitest

**Files:**
- Create: `vitest.config.ts`
- Modify: `package.json`
- Modify: `tsconfig.json`

- [ ] **Step 1: Create vitest.config.ts**

```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
  },
})
```

- [ ] **Step 2: Add test scripts to package.json**

Add to `scripts`:

```json
"test": "vitest run",
"test:watch": "vitest"
```

- [ ] **Step 3: Add tests to tsconfig.json include**

Change `"include": ["src", "electron"]` to:

```json
"include": ["src", "electron", "tests"]
```

- [ ] **Step 4: Commit**

```bash
git add vitest.config.ts package.json tsconfig.json
git commit -m "chore: configure vitest with node environment"
```

---

### Task 4: Create DB layer (TDD)

**Files:**
- Create: `tests/unit/helpers/db.ts`
- Create: `tests/unit/db.test.ts`
- Create: `electron/db/index.ts`
- Create: `electron/db/schema.ts`

- [ ] **Step 1: Write failing test**

Create `tests/unit/db.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { createTestDb } from './helpers/db'

describe('DB setup', () => {
  it('creates accounts table', () => {
    const db = createTestDb()
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as { name: string }[]
    expect(tables.map(t => t.name)).toContain('accounts')
  })

  it('creates transactions table', () => {
    const db = createTestDb()
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as { name: string }[]
    expect(tables.map(t => t.name)).toContain('transactions')
  })

  it('each test gets an isolated empty DB', () => {
    const db = createTestDb()
    const count = db
      .prepare('SELECT COUNT(*) as n FROM accounts')
      .get() as { n: number }
    expect(count.n).toBe(0)
  })
})
```

- [ ] **Step 2: Run — verify it fails**

```bash
npm test
```

Expected: FAIL — `Cannot find module './helpers/db'`

- [ ] **Step 3: Create the test helper**

Create `tests/unit/helpers/db.ts`:

```ts
import { createDb } from '../../../electron/db/index'
import { applySchema } from '../../../electron/db/schema'
import type Database from 'better-sqlite3'

export function createTestDb(): Database.Database {
  const db = createDb(':memory:')
  applySchema(db)
  return db
}
```

- [ ] **Step 4: Run — verify it still fails**

```bash
npm test
```

Expected: FAIL — `Cannot find module '../../../electron/db/index'`

- [ ] **Step 5: Create electron/db/index.ts**

```ts
import Database from 'better-sqlite3'

export function createDb(path: string): Database.Database {
  return new Database(path)
}
```

- [ ] **Step 6: Create electron/db/schema.ts**

```ts
import type Database from 'better-sqlite3'

export function applySchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL REFERENCES accounts(id),
      amount REAL NOT NULL,
      description TEXT,
      date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)
}
```

- [ ] **Step 7: Run — verify tests pass**

```bash
npm test
```

Expected:
```
✓ DB setup > creates accounts table
✓ DB setup > creates transactions table
✓ DB setup > each test gets an isolated empty DB
```

- [ ] **Step 8: Commit**

```bash
git add electron/db/ tests/unit/ 
git commit -m "feat: add DB layer and Vitest smoke tests"
```

---

### Task 5: Configure Playwright

**Files:**
- Create: `playwright.config.ts`
- Create: `tests/e2e/fixtures.ts`
- Modify: `package.json`

- [ ] **Step 1: Install Playwright browsers**

```bash
npx playwright install chromium
```

Expected: Chromium downloaded to Playwright cache.

- [ ] **Step 2: Create playwright.config.ts**

```ts
import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  timeout: 30000,
})
```

- [ ] **Step 3: Create tests/e2e/fixtures.ts**

```ts
import { test as base, _electron as electron } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import path from 'node:path'

type Fixtures = {
  app: ElectronApplication
  window: Page
}

export const test = base.extend<Fixtures>({
  app: async ({}, use) => {
    const app = await electron.launch({
      args: [path.join(process.cwd(), 'dist-electron/main.js')],
    })
    await use(app)
    await app.close()
  },
  window: async ({ app }, use) => {
    const page = await app.firstWindow()
    await use(page)
  },
})

export { expect } from '@playwright/test'
```

- [ ] **Step 4: Add test:e2e script to package.json**

```json
"test:e2e": "playwright test"
```

- [ ] **Step 5: Commit**

```bash
git add playwright.config.ts tests/e2e/fixtures.ts package.json
git commit -m "chore: configure playwright with electron fixture"
```

---

### Task 6: First E2E smoke test

E2E tests require the app to be built first (`npm run build`). The `dist-electron/main.js` must exist.

**Files:**
- Create: `tests/e2e/app.spec.ts`

- [ ] **Step 1: Build the app**

```bash
npm run build
```

Expected: `dist-electron/main.js` is created. (Ignore installer artifacts — only the JS output matters for tests.)

- [ ] **Step 2: Write the smoke test**

Create `tests/e2e/app.spec.ts`:

```ts
import { test, expect } from './fixtures'

test('app loads and shows heading', async ({ window }) => {
  await expect(window.locator('h1')).toHaveText('Grand Capital')
})
```

- [ ] **Step 3: Run E2E test**

```bash
npm run test:e2e
```

Expected:
```
✓ app loads and shows heading
```

- [ ] **Step 4: Commit**

```bash
git add tests/e2e/app.spec.ts
git commit -m "test: add e2e smoke test for app startup"
```

---

### Task 7: Update CLAUDE.md

**Files:**
- Modify: `CLAUDE.md`

- [ ] **Step 1: Add architecture and testing sections to CLAUDE.md**

Add after the existing `## Electron Multi-Process Architecture` section:

```markdown
## Data Layer

SQLite via `better-sqlite3`. The DB handle is created in `electron/main.ts` and passed into services.

**Rule:** `electron/services/` must not import from `electron`. Services accept a `Database` handle as a parameter and return plain objects. Only `electron/ipc/*.handler.ts` files may import from `electron`.

```
electron/
  db/
    index.ts          # createDb(path) factory
    schema.ts         # applySchema(db) — DDL
  services/
    <domain>/
      index.ts        # pure functions: (db, ...args) => result
  ipc/
    <domain>.handler.ts  # ipcMain.handle → delegates to service
```

Production DB path: `app.getPath('userData') + '/data.db'`

## Testing

**Unit tests (Vitest) — fast, no Electron:**

```bash
npm test          # run once
npm run test:watch  # watch mode
```

Tests live in `tests/unit/**/*.test.ts`. Each test calls `createTestDb()` from `tests/unit/helpers/db.ts` for a fresh in-memory SQLite DB — never touches your real data file.

Test services directly, not through IPC. Tests should assert behavior, not implementation.

**E2E tests (Playwright) — full Electron app:**

```bash
npm run build     # required before e2e
npm run test:e2e
```

Tests live in `tests/e2e/**/*.spec.ts`. Use the `test` and `expect` from `tests/e2e/fixtures.ts` (not from `@playwright/test` directly) to get the `app` and `window` fixtures.
```

- [ ] **Step 2: Run typecheck to confirm no issues**

```bash
npm run typecheck
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: document data layer architecture and test commands in CLAUDE.md"
```

---

## Done

After all tasks:
- `npm test` runs Vitest unit tests (fast, no Electron needed)
- `npm run test:watch` runs in watch mode during development
- `npm run build && npm run test:e2e` runs Playwright E2E against the real app
- `npm run rebuild` recompiles better-sqlite3 if binary mismatch errors appear
