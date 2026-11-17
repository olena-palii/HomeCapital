Status: Approved (2026-10-24)

# Plan: IPC bridge

Status: Approved (2026-10-24)

## Reference

[design-2026-10-24-17-37-ipc-bridge.md](../design/design-2026-10-24-17-37-ipc-bridge.md)

## Behaviors to test

Unit (`tests/unit/ipc/`), with `registerHandlers` on a fake `handle` and `createServices(memoryDb(), fakeClient, now)`:

1. `categories:list` channel returns the same result as the service's `list`.
2. registers one channel per method in `methods`, named `service:method`.
3. has no channel for a method not in `methods` (`seed`, `createImported`, `delete`, `get`).
4. passes arguments to the service unchanged (`expenses:create` returns the created expense; `categories:batchDelete` with an id array deletes those rows).
5. returns a failed `Result` unchanged (`categories:create` without a name returns its issues).
6. rejects a call from an untrusted sender, and the service is not called (no category is created).
7. rethrows an error thrown by a service.
8. logs a user action with `log.info`: channel, summarized arguments, summarized result (`categories:create`).
9. logs `export` as a user action.
10. does not log a successful read (`categories:list`).
11. does not log a failed `Result` of a read (`expenseReports:summary` with a currency that is not default).
12. logs a thrown error with `log.error`, with the arguments, for a read and for an action.
13. summarizes `import` arguments as the row count, the header, and the options, without the cells.
14. summarizes an id-array selection as `ids=N`.
15. summarizes a failed `Result` or `Status` as its issue messages.
16. summarizes a result object as its top-level numbers and array lengths (`imported=… duplicates=… errors=…`).
17. summarizes an array result as `rows=N` (`export`).
18. summarizes a successful `Status` without data as `ok`.
19. `forwardEvents` sends `data-changed` after rates are written.
20. when `data-changed` is sent, expenses already list the amounts converted with the new rates.
21. `loadSeeds` on services from `createServices` loads the seed categories and rates.

E2E (`tests/e2e/`), the app launched with a temporary data folder:

22. `window.api.categories.list()` returns the seeded categories.
23. `window.ipcRenderer` is undefined.

## Also in this commit

- Unit test helpers (`tests/unit/expenses/helpers.ts`, `tests/unit/reports/helpers.ts`, and others that build the service graph) build services with `createServices`; the existing tests pass unchanged.
- `seedNewDatabase` is removed; `main.ts` opens one connection, builds services, seeds a new database through them, registers handlers and events, and closes the connection on `will-quit`.
- `main-process-message` is removed from `electron/main.ts` and `src/main.tsx`; the `Window` declaration moves from `electron/electron-env.d.ts` to `src/vite-env.d.ts`.
- `tsconfig.json` gets `@ipc` paths; the preload build in `vite.config.ts` gets `resolve: { tsconfigPaths: true }`.
- Manual check: blocking `will-navigate` does not break the Vite dev server reload (`npm run dev`, edit a renderer file).
- Docs: `electron/README.md` (structure, new rules), `README.md` (test levels and commands), the "Contract for the IPC feature" section of `design-2026-10-12-12-49-logging.md`.

## Out of scope

- Component tests and their setup: first commit of Release 2.
- Sync start and end events, syncing state: Currency sync status.
- Channels for methods added by later commits of Release 1 (year list, totals, currency export, and so on): each adds its own.
- How the interface shows an unexpected error: Release 2.
- Moving the database to a `utilityProcess`.
