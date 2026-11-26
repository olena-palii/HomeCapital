# How to Write Tests

Unit tests cover logic and backend. Component tests cover the frontend. E2E tests cover only what needs the running app. Never the reverse.

## Unit tests — Vitest

- Location: `tests/unit/<domain>/*.test.ts`
- Run: `npm test 2>&1 | tail -20`
- Test the **service** directly — never through IPC, never the repository / db.
- Every test gets its own `memoryDb()`. No shared DB state.

```ts
import { describe, it, expect } from 'vitest';
import { CategoryService } from '@services';
import { memoryDb, Repository, categories } from '@db';

describe('CategoryService.delete', () => {
  it('deletes an existing category and returns true', () => {
    const service = new CategoryService(new Repository(memoryDb(), categories));
    const c = service.create({ name: 'Food' });
    expect(service.delete(c.id)).toBe(true);
    expect(service.get(c.id)).toBeNull();
  });
});
```

## Component tests — Vitest browser mode

- Location: `tests/component/<folder of src>/*.test.tsx`
- Run: `npm test -- --project component 2>&1 | tail -20`
- Render the component, find elements by role and name, and act through `userEvent`. Assert what the user sees.
- `window.api` is the boundary: stub it with `installFakeApi` and assert the calls the component makes to it. Never mock components, hooks, or modules of `src/`.
- A component of `components/` is tested through its props. A page is tested through `window.api` and what it shows.
- The component that owns a behavior or a look tests it. A page or a component built from others tests only what it adds: which control it uses and with which data, not the look or the inner behavior of that control.

```tsx
it('Delete opens Confirm Deletion and deletes the selection', async () => {
  const batchDelete = vi.fn<Api['categories']['batchDelete']>(() =>
    Promise.resolve({ ok: true as const, data: { deleted: 1, failed: 0, errors: [] } }),
  );
  installFakeApi({ categories: { randomColor, list, batchDelete } });
  const screen = await render(<CategoriesPage />);

  await screen.getByRole('table', { name: 'Categories' }).getByRole('checkbox', { name: 'Select row' }).first().click();
  await screen.getByRole('button', { name: 'Delete' }).first().click();
  const dialog = screen.getByRole('dialog', { name: 'Confirm Deletion' });
  await dialog.getByRole('button', { name: 'Delete' }).click();

  await expect.element(dialog).not.toBeInTheDocument();
  expect(batchDelete).toHaveBeenCalledWith([1]);
});
```

### Elements that show after a delay

The app shows some things late on purpose: a tooltip 300 ms after the hover, a spinner 300 ms into a load, the result of a load or a sync once its indicator has shown for 400 ms, a search 300 ms after typing. `expect.element` looks for a missing element at growing intervals and notices such an element half a second late.

- Wait for an element that shows after a delay with `shown` from `tests/component/wait.ts`, and for a tooltip with `shownTooltip` from `tests/component/tooltip.ts`. Both check every 20 ms and return the locator.
- An element that is there at once, and a check that an element is absent, need neither.

```tsx
await button.hover();
await expect.element(await shownTooltip(screen)).toHaveTextContent('Clear search');

await dialog.getByRole('button', { name: 'Import' }).click();
await expect.element(await shown(dialog.getByText('Import Successful!'))).toBeVisible();
```

### Look

A look is tested only when `docs/design/user-interface.md` states it, in the test of the component that owns it.

- Assert the result in the browser: `getComputedStyle` and `getBoundingClientRect`. Never assert class names; the class of a `lucide-*` icon is the one exception, since nothing else tells icons apart.
- Test what a state changes (hover, focus, disabled, pressed, error, loading) and what data decides (a status color, a category color, a cut text). These are behavior that only a style shows.
- A fixed look of a component (its colors, text style, sizes) gets one test in that component, not one per place it is used.
- The value of a color role is tested in `tests/component/tokens.test.tsx` only. Other tests compare with an element that has the role class.

## E2E tests — Playwright

- Location: `tests/e2e/*.spec.ts`
- Run: `npm run build && npm run test:e2e`
- Import `test` and `expect` from the project's `fixtures.ts` — **not** from `@playwright/test`. The fixtures launch and close Electron.
- Only write E2E for what the built app alone can show: the window, the preload bridge, startup, the real database. Don't duplicate unit or component coverage.

```ts
import { test, expect } from './fixtures';

test('app loads and shows heading', async ({ window }) => {
  await expect(window.getByRole('heading', { level: 1 })).toHaveText('Grand Capital');
});
```

## Good and Bad Tests

### Good

**Integration-style**: Test through real interfaces, not mocks of internal parts.

```typescript
// GOOD: Tests observable behavior
test('user can checkout with valid cart', async () => {
  const cart = createCart();
  cart.add(product);
  const result = await checkout(cart, paymentMethod);
  expect(result.status).toBe('confirmed');
});
```

Characteristics:

- Tests behavior users/callers care about
- Uses public API only
- Survives internal refactors
- Describes WHAT, not HOW
- One logical assertion per test

### Bad

**Implementation-detail tests**: Coupled to internal structure.

```typescript
// BAD: Tests implementation details
test('checkout calls paymentService.process', async () => {
  const mockPayment = jest.mock(paymentService);
  await checkout(cart, payment);
  expect(mockPayment.process).toHaveBeenCalledWith(cart.total);
});
```

Red flags:

- Mocking internal collaborators
- Testing private methods
- Asserting on call counts/order
- Test breaks when refactoring without behavior change
- Test name describes HOW not WHAT
- Verifying through external means instead of interface

```typescript
// BAD: Bypasses interface to verify
test('createUser saves to database', async () => {
  await createUser({ name: 'Alice' });
  const row = await db.query('SELECT * FROM users WHERE name = ?', ['Alice']);
  expect(row).toBeDefined();
});

// GOOD: Verifies through interface
test('createUser makes user retrievable', async () => {
  const user = await createUser({ name: 'Alice' });
  const retrieved = await getUser(user.id);
  expect(retrieved.name).toBe('Alice');
});
```
