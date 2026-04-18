---
name: write-tests
description: Write behavior-driven tests. Trigger when adding or changing business logic. Use this skill if the user says "add tests", "write a test for X".
---

Grand Capital uses two test layers: **unit tests** (Vitest, fast, no Electron) and **E2E tests** (Playwright, full app). Always write unit tests for service logic. Add E2E tests for user-visible flows.

## Core principle: test behavior, not implementation

Each test should answer the question: *what does this do for the user or the system?* — not *how is it implemented?*

- Name tests as sentences that describe observable outcomes: `"returns empty list when no accounts exist"`, not `"calls db.prepare"`
- Assert on outputs and state changes, not on which functions were called

---

## Unit Tests (Vitest)

**Location:** `tests/unit/**/*.test.ts`

**Run:** `npm test`

### Setup

Every unit test gets a fresh in-memory SQLite database:

```ts
import { createTestDb } from './helpers/db'

const db = createTestDb() // isolated, empty, schema applied
```

Call `createTestDb()` inside each test (or in `beforeEach`) so tests never share state.

### What to test

Test service functions directly — never through IPC. Services live in `electron/services/<domain>/index.ts` and accept a `Database` handle as their first argument.

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { createTestDb } from './helpers/db'
import { createAccount, listAccounts } from '@/electron/services/accounts'

describe('accounts', () => {
  it('lists no accounts when none have been created', () => {
    const db = createTestDb()
    expect(listAccounts(db)).toEqual([])
  })

  it('returns the account after creating it', () => {
    const db = createTestDb()
    const account = createAccount(db, { name: 'Checking', currency: 'USD' })
    expect(listAccounts(db)).toContainEqual(account)
  })
})
```

### Structure

Group related tests with `describe`. Use `it` (not `test`) for individual cases. Describe blocks should name the domain or scenario; `it` blocks should complete the sentence "it ___".

```
describe('<domain or feature>')
  describe('<scenario or precondition>')  // nest only when it adds clarity
    it('<observable outcome>')
```

---

## E2E Tests (Playwright)

**Location:** `tests/e2e/**/*.spec.ts`

**Run:** `npm run build && npm run test:e2e`

### Setup

Import `test` and `expect` from the project's fixtures file — not from `@playwright/test` directly. This gives you the `app` and `window` fixtures that launch and close Electron automatically.

```ts
import { test, expect } from './fixtures'

test('shows the main heading on launch', async ({ window }) => {
  await expect(window.getByRole('heading', { level: 1 })).toHaveText('Grand Capital')
})
```

### What to test

E2E tests cover user-visible flows that can only be verified with the full app running. Good candidates:

- A user creates an account and sees it in the list
- A transaction appears after being added
- Navigation between screens works correctly

Don't duplicate unit test coverage — E2E tests are slow, so focus on the important user flows.

### Assertions

Use Playwright's `expect` with auto-waiting locators. Prefer text and role-based locators over CSS selectors:

```ts
await expect(window.getByRole('button', { name: 'Add account' })).toBeEnabled()
```

---

## Checklist before finishing

- [ ] Unit tests cover the new or changed service function(s)
- [ ] Tests describe behavior, not implementation steps
- [ ] Each test uses its own `createTestDb()` — no shared DB state
- [ ] E2E test added if a new user-visible flow was introduced
- [ ] All tests pass: `npm test && npm run build && npm run test:e2e`
