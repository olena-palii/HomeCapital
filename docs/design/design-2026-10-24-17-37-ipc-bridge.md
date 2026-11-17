Status: Approved (2026-10-24)

# Design: IPC bridge

Status: Approved (2026-10-24)

## Problem

The renderer has no way to reach the services: the app never builds them, and the preload script exposes the raw `ipcRenderer`, which lets the page send anything on any channel. The interface in [user-interface.md](user-interface.md) needs a typed API to the services it uses, and a signal when rates downloaded in the background change converted amounts.

## Public interface

### Composition root: `createServices` (`electron/services/services.ts`)

```ts
export function createServices(db: DrizzleDB, client: RatesClient, now: () => Date = () => new Date()) {
  // currencies -> rates -> categories -> expenses (table, view, converted) -> expense reports
  return { categories, currencies, rates, expenses, expenseReports };
}
export type Services = ReturnType<typeof createServices>;
```

- One set of services per database. `ConvertedService` subscribes to `rates.onRatesChanged` and `currencies.onDefaultAdded` in its constructor, so there is never a second set on the same database.
- Services get their dependencies through constructors, never the whole `Services`.
- `main.ts`, `loadSeeds`, and the unit test helpers all build services with it.

### Contract (`electron/ipc/contract.ts`)

```ts
import type { Services } from '@services';

type Remote<S, K extends keyof S> = {
  [M in K]: S[M] extends (...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never;
};

const crud = ['list', 'create', 'update', 'batchUpdate', 'batchDelete', 'import', 'export', 'describe'] as const;

export const methods = {
  categories: crud,
  expenses: crud,
  currencies: ['list', 'defaultCodes', 'favorite', 'unfavorite', 'moveUp', 'moveDown'],
  rates: ['syncStatus', 'syncAll'],
  expenseReports: ['summary', 'monthlySummary', 'history', 'comparison'],
} as const satisfies { [N in keyof Services]: readonly (keyof Services[N])[] };

type Methods = typeof methods;
export type MethodName = Methods[keyof Methods][number];

export type Api = { [N in keyof Methods]: Remote<Services[N], Methods[N][number]> } & {
  /** Calls `cb` whenever rates written in the background may have changed converted amounts; returns unsubscribe. */
  onDataChanged(cb: () => void): () => void;
};

export const DATA_CHANGED = 'data-changed';
```

- `methods` is the allowlist. A method not listed has no channel (`seed`, `createImported`, `ensure`, `storedRate`, `delete`, `get`, ...). Later pull requests add their methods here.
- Channel of a method: `${service}:${method}`, for example `expenses:list`.
- Arguments and return values pass through unchanged, including `Result` and `Status`.

### Preload (`electron/preload.ts`)

```ts
import { methods, DATA_CHANGED } from '@ipc/contract';
import type { Api } from '@ipc/contract';

contextBridge.exposeInMainWorld('api', api); // one invoker per entry of `methods`, plus onDataChanged
```

- `window.ipcRenderer` is no longer exposed.
- `onDataChanged` calls `cb()` without arguments, so the IPC event object never reaches the page, and returns a function that removes the listener.
- Renderer typing: `interface Window { api: import('@ipc').Api }` in `src/vite-env.d.ts`.

### Handlers (`electron/ipc/handlers.ts`)

```ts
type Handle = (channel: string, fn: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown) => void;

export function registerHandlers(
  handle: Handle,
  services: Services,
  isTrusted: (e: IpcMainInvokeEvent) => boolean,
): void;
```

- Registers one handler per entry of `methods`. `main.ts` passes `ipcMain.handle.bind(ipcMain)`; unit tests pass a fake.
- Error modes:
  - Expected failures: the service's `Result` / `Status` is returned as is.
  - Untrusted sender: throws `Untrusted IPC sender`; the service is not called.
  - Unexpected error thrown by a service: logged, then rethrown; the renderer's promise rejects.

**Logging.** User actions are logged once, here, never inside services.

- Calls the renderer makes on its own (`list`, `describe`, `defaultCodes`, `syncStatus`, `summary`, `monthlySummary`, `history`, `comparison`) are not logged on success, and neither is a failed `Result` they return. Every other call is a user action and is logged on success with `log.info`, including `export`.
  ```ts
  const silentMethods = new Set<string>([...] satisfies MethodName[]);
  ```
  A method missing from `silentMethods` is logged; `isLogged(method)` checks it.
- A thrown error is always logged with `log.error`, with the arguments and the error.
- Line: `${channel} args=${summarizeArgs(method, args)} -> ${summarize(result)}`.
- `summarizeArgs`: `import` → `rows=N header=[...] options={...}`, without the cells; `batchUpdate` / `batchDelete` with an id array → `ids=N` (plus `patch={...}` for `batchUpdate`); other arguments as JSON.
- `summarize`:
  - failed `Result` / `Status` → `issues=<messages joined with "; ">`;
  - otherwise the value is `data` of a `Result`, or the return value itself; an array → `rows=N`; a row (an object with a numeric `id`) → `id=N`;
  - an object → its top-level numbers as `key=value` and arrays as `key=<length>` (`imported=10 updated=0 duplicates=2 failed=1 errors=2`, `deleted=5 failed=1 errors=1`, `inserted=40 failed=2`);
  - nothing of that → `ok`.

### Events (`electron/ipc/events.ts`)

```ts
export function forwardEvents(services: Services, send: (channel: string) => void): void;
```

- Sends `DATA_CHANGED` after every `rates.onRatesChanged` notification. It subscribes after `createServices`, so converted amounts are already recomputed when the event is sent.
- `main.ts` passes a `send` that posts to every open window.

### Window security (`electron/main.ts`)

- `isTrusted`: the sender frame's URL is the app's page. In development its origin equals the Vite dev server's origin; packaged, its URL without the hash equals the URL of `dist/index.html`.
- Navigation to any page but the app's own is blocked (`will-navigate`; reloading the app's page stays allowed), and new windows are denied (`setWindowOpenHandler`).
- The demo `main-process-message` is removed from `main.ts` and `src/main.tsx`.

### Startup (`electron/main.ts`)

```ts
const db = openDb(dbPath); // after runMigrations succeeded
const services = createServices(db, new FrankfurterClient());
if (result.newDatabaseCreated) loadSeeds(services, seedDir);
registerHandlers(ipcMain.handle.bind(ipcMain), services, isTrusted);
forwardEvents(services, send);
app.on('will-quit', () => db.close());
```

`seedNewDatabase` with its own connection is removed; seeds run on the app's services.

## Data model

No changes.

## Module shape

- `electron/services/services.ts`: `createServices`, `Services`; exported through the services barrel.
- `electron/ipc/` (new folder, replaces "planned"):
  - `contract.ts`: `methods`, `MethodName`, `Api`, `DATA_CHANGED`;
  - `handlers.ts`: `registerHandlers`, `summarize`, `summarizeArgs`;
  - `events.ts`: `forwardEvents`;
  - `index.ts`: barrel.
- `electron/preload.ts`, `electron/main.ts`, `electron/db/seed/seed.ts`, `electron/electron-env.d.ts` (the `Window` declaration moves to `src/vite-env.d.ts`).
- `tsconfig.json`: `@ipc` and `@ipc/*` paths. `vite.config.ts`: `resolve: { tsconfigPaths: true }` for the preload build.
- Tests:
  - unit: `tests/unit/ipc/`; test helpers build services with `createServices(memoryDb(), fakeClient, now)`;
  - e2e: the fixture launches the project folder (as `electron .`) with `--user-data-dir` set to a temporary folder; `app.spec.ts` checks that `window.api.categories.list()` returns the seeded categories and that `window.ipcRenderer` is undefined.
- Docs:
  - `electron/README.md`: structure and rules below;
  - `README.md`: test levels and commands;
  - `design-2026-10-12-12-49-logging.md`: the "Contract for the IPC feature" section states the logging rules above.

## Boundaries

- Existing: the renderer never imports services or db; `ConvertedService` subscribes itself, and `RateService` / `CurrencyService` never know their listeners; user actions are logged where IPC handlers are registered.
- New rules in `electron/README.md`:
  - The renderer calls the main process only through `window.api`; it imports only types, from `@ipc` and `@services`.
  - `electron/ipc/contract.ts` imports services only with `import type`, and the preload imports only `@ipc/contract`, so neither the preload nor the renderer bundle gets main-process code.
  - Service methods listed in `methods` take and return plain data only: primitives, arrays, and objects without methods.
  - Services are built only by `createServices`.
