# Architecture

How Home Capital is split into processes and layers, and which of them may depend on which.

The diagrams are generated from one model, [architecture/grand-capital.c4](architecture/grand-capital.c4), written in [LikeC4](https://likec4.dev). The rules behind them are written in [electron/README.md](../electron/README.md) and [src/README.md](../src/README.md), and the import rules are enforced by `npm run lint` (the `boundaries` in `eslint.config.js`).

## Viewing and updating

```bash
npm run architecture       # interactive diagrams in the browser; reloads when the model changes
npm run architecture:png   # regenerates the pictures on this page
```

- A change that adds a module or a dependency between modules updates `grand-capital.c4` in the same commit, then regenerates the pictures.
- `npm run architecture:png` needs the Chromium build of the Playwright that ships with LikeC4, which is not the one the tests use. When the export asks for it, install it with `node_modules/likec4/node_modules/.bin/playwright install chromium`.
- `npm run architecture:png` names the views it exports: a new view with a picture on this page is added to that list in `package.json`. The view **Everything** is left out, as it is too large to export.
- The model is written by hand. Nothing checks that it matches the code: only the import rules are checked, by lint.

## How to read the diagrams

A color is a layer:

| Layer       | Color  | Where                                                                                                                                           | What it is                                                            |
| ----------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Screen      | indigo | `src/App.tsx`, `src/layout`, `src/pages`                                                                                                        | Knows the app: the menu, the open page, `window.api`                  |
| Control     | sky    | `src/components`                                                                                                                                | Knows nothing about the app: only props                               |
| Transport   | orange | `electron/preload.ts`, `electron/ipc`                                                                                                           | Carries calls between the two processes                               |
| Logic       | teal   | `electron/services`                                                                                                                             | Business logic, never SQL                                             |
| Persistence | blue   | `electron/db`, `data.db`                                                                                                                        | Tables, repositories, migrations, seed                                |
| Helper      | gray   | `electron/logger.ts`, `src/csv`, `src/format`                                                                                                   | Depends on nothing else in the app                                    |
| Wiring      | slate  | `electron/main.ts`, `electron/menu.ts`, `electron/backup-schedule.ts`, `electron/settings-file.ts`, `electron/secrets-file.ts`, `electron/demo` | Builds everything and connects it; the scheduled backups and the demo |

Two pictures color by level instead, because all their boxes are of one layer: on **Domain services** and on **Renderer: screens** a color tells the levels of imports apart, from the boxes everything imports at the bottom to the ones that import the rest.

An arrow is a dependency:

- **Solid gray**: a call or an event while the app runs (`window.api`, IPC, SQLite, HTTPS to the rate, stock price, Monobank, and Wise APIs).
- **Dotted light gray**: an import of types only; no code crosses.
- **Dashed dark gray**: an ordinary import. It says that at least one file of a folder imports the other folder, not how many.
- **`[...]`**: several relationships drawn as one; the interactive view lists them.

Left out of the model: `src/gallery` (a development tool), `src/styles` (used by every component), and what `main.ts` does with Electron itself (the window, the save dialog, the logs folder).

## Containers

The app is three pieces of code, its data file, the demo, the settings file, and the folder of the scheduled backups. The renderer never talks to the main process directly: every call goes through `window.api`, which the preload builds from an allowlist of service methods.

![Containers](architecture/png/index.png)

## Across the process boundary

The only code the renderer and the preload share with the main process is `ipc/contract.ts`. The screens import types from `@services` and `@ipc`, never code, so no main-process code gets into the renderer bundle; `src/components` imports not even the types. Events (`data-changed`, `sync-changed`, `prices-changed`, `price-sync-changed`, `bank-sync-changed`, and `backup-failed` from `main.ts`) go the other way, through the preload.

![Across the process boundary](architecture/png/boundary.png)

## Main process

Dependencies point down: transport, then logic, then persistence. The wiring (`main.ts`, `menu.ts`) builds every layer and connects them, so it is not drawn. `Seed` sits in `electron/db` but loads first-launch data through the services, so it is the one part of persistence that depends on logic. The logger is used by every layer and depends on none, so it is not drawn.

![Main process: layers](architecture/png/main.png)

Seven parts reach out of the main process: persistence reads and writes `data.db`, or `demo.db` while the demo is open, the demo generates and deletes `demo.db` and keeps whether it is open in `settings.json`, the scheduled backups read and write `settings.json` and write into the backup folder, Claude MCP answers the MCP proxy that Claude Desktop starts and keeps its switches in `settings.json`, the API clients call the two online sources and the Monobank and Wise APIs, `secrets-file.ts` reads and writes the tokens of the banks in `secrets.json`, and IPC answers the preload and sends it the events.

![Main process: outside](architecture/png/outside.png)

## Domain services

`electron/services` holds one file per domain. The groups are not folders: they show which services import which. `createServices` builds every service and passes in what a service only knows as a type, such as `RateService`. Imports point down from the links across records, through the records, to the accounts and the rates. `Reports and years` and `Files` are on top and take only types from the groups under them. `Reference data` (catalogs, categories, institutions, stocks, currencies, crypto-currencies) is under all of them: every group but `Files` imports it, so it is not drawn.

![Domain services](architecture/png/services.png)

## Renderer

Screens take their controls from `src/components`; controls never import screens. The first picture has the screens only, the second the components and the helpers under them.

Inside `src/pages` imports go one way too: a page imports the folders next to it, never the other way. A page describes itself to the shared data page; the shared pages take what they need of a domain from `Domain parts`. `Page parts` (`src/pages/shared`) is under all of them: every screen but `Layout` imports it, so it is not drawn.

![Renderer: screens](architecture/png/renderer.png)

`components/data` and `components/reports` never import each other: what both need is in `components/base`. `csv` and the formatters are helpers that import nothing else of the renderer.

![Renderer: components](architecture/png/components.png)

## Shared foundations

Seven parts touch almost everything in their process, so the pictures of the layers, the services, and the screens leave them out: their arrows would cross those pictures and say nothing. They are drawn here together, without arrows; `Base components` and `Formatters` are also on **Renderer: components**, with what imports them. Who uses each of them is on the view **Everything**, which has every box and every arrow of the model: it is too dense for a picture on this page, so open it with `npm run architecture`.

![Shared foundations](architecture/png/foundations.png)
