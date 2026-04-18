# CLAUDE.md

Grand Capital is a desktop app for tracking and analyzing personal finances, built with Electron, React, TypeScript, and Vite.

## Development Commands

```bash
npm run dev          # dev server with hot reload
npm run build        # production build
npm run typecheck    # TypeScript type checking
npm run lint         # ESLint on .ts/.tsx
npm test             # unit tests (Vitest, run once)
npm run test:watch   # unit tests (Vitest, watch mode)
npm run test:e2e     # end-to-end tests (Playwright)
```

## Architecture

SQLite via `better-sqlite3`. Production DB path: `app.getPath('userData') + '/data.db'`

Three Electron processes: main (Node.js, full access) → preload (`contextBridge`, exposes `window.ipcRenderer`) → renderer (React, IPC only).

### Target layout

```
electron/
  db/
    create.ts             # createDb(path) — SQLite factory
    schema.ts             # applySchema(db) — CREATE TABLE IF NOT EXISTS
    index.ts              # barrel re-exports
  services/
    <domain>/index.ts     # pure functions: (db, ...args) => result
  ipc/
    <domain>.handler.ts   # ipcMain.handle → delegates to service
  main.ts                 # wires DB, IPC handlers, BrowserWindow
  preload.ts              # contextBridge: on, off, send, invoke
src/                      # React renderer
tests/
  unit/
    helpers/db.ts         # createTestDb() — :memory: + schema
    <domain>.test.ts
  e2e/
    fixtures.ts           # Electron launch/close fixture
    app.spec.ts
vitest.config.ts
playwright.config.ts
```

`services/` and `ipc/` are planned — not yet present in the repo. Place new domain code there when adding it.

### Boundaries

- `electron/services/` must not import from `electron`. Services accept a `Database` handle and return plain objects.
- Only `electron/ipc/*.handler.ts` may import from `electron`.
- Renderer never imports services or db directly — it goes through `window.ipcRenderer`.

## Code style

ESLint configured for TypeScript + React.

## Workflow

- Use Context7 MCP for library/API documentation, code generation, setup, or configuration — without being asked.
- When adding features or fixing bugs, invoke the `write-tests` skill to write behavior-driven tests.
- After adding or changing business logic, invoke the `document-feature` skill to update `docs/`.
- After any notable change, invoke the `update-changelog` skill to update `CHANGELOG.md`.