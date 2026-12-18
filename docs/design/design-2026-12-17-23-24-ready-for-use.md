Status: Approved (2026-12-17)

# Design — Ready for Everyday Use

Status: Approved (2026-12-17)

## Problem

The app does what it was built for, but a new install opens empty, the README is a list of commands, and the docs
grew release by release. Version 1.0.0 gives demo data to look around in, screenshots made from it, a README that
says what the app is and why it was built, and docs that match the app.

## Name

- **Home Capital.** The app is named Home Capital: the window title, the header, the welcome question, the README,
  and the docs. `package.json` is named `home-capital`, the `productName` of electron-builder is `Home Capital`, so the
  app is `Home Capital.app`, and the installers are `HomeCapital-Mac-<version>-Installer.dmg`,
  `HomeCapital-Windows-<version>-Setup.exe`, and `HomeCapital-Linux-<version>.AppImage`. The `appId` stays
  `com.olenapalii.grandcapital`, and the GitHub repository keeps its name for now.
- **The data folder** is `home-capital`, of the new `name`. On the first start, before anything opens a file in it,
  when `home-capital` does not exist and `grand-capital` does, the old folder is moved to the new name with one rename,
  with the database, the demo, `settings.json`, and the snapshots; on macOS the logs of `~/Library/Logs/grand-capital`
  move too. When both exist the new one is used and the old one is left as it is; a rename that fails is logged, the
  app starts on the new empty folder, and the old one is never deleted or changed.
- **Backups** are named `home-capital-*.db` and `home-capital-auto-*.db`; the scheduled backups of the old name in the
  folder still count in Keep.

## Demo

- **A database of its own.** The demo is `demo.db` in the folder of the app, next to `data.db`. The own database is
  never written while the demo is open, and the demo never enters it.
- **File menu.**
  - With the own database open: **Open Demo**. Without `demo.db`, it generates the demo first; with one, it opens it
    as it is.
  - With the demo open: **Open My Data**, which switches back and keeps `demo.db`.
  - The switch works as Restore Backup reopens a database: new services, handlers, and pages.
- **Which one opens at start** is kept in `settings.json` (section `demo`, `{ open: boolean }`): the app starts on the
  database it was on when it closed.
- **A demo that cannot be opened** (damaged, or its migrations fail) is deleted and generated again, without a
  question. The own database keeps its launch as now: it asks what to restore.
- **The bar.** While the demo is open, a bar above the working area, which cannot be closed:
  `You are looking at demo data. Your own data is not changed.` with **Open My Data** and **Remove Demo**.
- **While it is generated** the window shows `Generating the demo...`, and the menu items of the demo are disabled
  until it ends.
- **The welcome question.** Only on the launch that created a new own database, the one that loads the seeds, the app
  asks once: `Welcome to Home Capital` with `Look around with demo data, or start with your own.` and
  `You can open or remove the demo later from the File menu.`, and the buttons **Open Demo**, which works as File →
  Open Demo, and **Start with My Data**, which closes it and keeps the empty own database. It never shows again: not
  on a later launch, after a restore, after Remove All Data, or when the app starts on the demo.
- **Remove Demo** deletes `demo.db` and switches to the own database, after a confirmation as every deletion of the
  app has: `Remove the demo? This deletes the demo data.` with **Remove Demo** and **Cancel**.
- **Guards while the demo is open.**
  - Restore Backup... is disabled.
  - Scheduled backups pause: `tick` and Back up now do nothing, and Settings → Backups says
    `Paused while the demo is open`.
  - Remove All Data asks `Remove the demo data?` and works as Remove Demo.
  - The first step of the import wizard says `This goes into the demo data, which Remove Demo deletes.`
- **With the own database open**, Remove All Data asks
  `Remove all your data? This is your own database, not the demo.`, and takes its snapshot first, as now.

## Demo data

`electron/demo/` generates it through the services of the app, as the seeds load: the seeds first, then accounts,
statement formats, rules, rates, stock prices, and the statements, imported by `TransactionService.importStatement`,
so the records, the proposals, and the approvals are made as for a real import. Then the rules approve what they
are sure of, and a few transactions stay Pending.

- **Dates** are relative to the day of generation: from January 1 of the year three years before it, to yesterday.
- **Deterministic:** the amounts come from a seeded generator, so two generations on the same day are equal.
- **Rates and stock prices** are generated for every day of the period, so the reports are whole offline; a sync
  that runs later only adds the days that are missing.
- **The story of Alex** (all names invented):
  - Year 1, in Ukraine: Demo Bank UA in UAH, salary, rent, groceries, subscriptions, first buys at Demo Broker.
  - Year 2: moves to Czechia; Demo Bank CZ in CZK; Cash in EUR; a holiday in Italy; a phone loan, Borrowed, repaid
    in parts.
  - Year 3: a dip, three months between jobs, lower spending, capital falls; a loan to a friend, Lent.
  - Year 4 to yesterday: a new job with a higher salary, more investments, dividends, taxes; the friend repays part.
  - Every year: transfers to savings, a refund, bank and broker commissions.

The story may change in its details while it stays as varied: trends, a dip, two currencies over time, debts both
ways.

## Screenshots

`npm run screenshots` builds a demo in a temporary folder, launches the built app hidden as the e2e tests do, with
the switch `--screenshots` that hides the demo bar, and saves PNG files into `docs/screenshots/`. The switch exists
only on the command line; nothing in the app turns it on. The README uses three; the doc pages use the ones of
their features.

## Docs

- **README** of the root:
  - one line on what it is, with a wide screenshot of the Capital Report;
  - **Why I built it**, in the first person:
    - years of spreadsheets: keep every number, but stop typing statements by hand;
    - my data on my laptop: no server, no account; it works offline, and a large screen leaves room for charts;
    - you set up a format once for each bank, and its statements are imported by it from then on;
    - you set up rules that say what a transaction is, and the app proposes and approves by them;
    - reports go deeper than a spreadsheet can;
  - **What it does**: five or six lines, each a link to its doc page, with two small screenshots;
  - **Install**: the installers, and the warning of macOS at the first start of an unsigned app;
  - **How it works**: the data is one SQLite file on the computer; rates and stock prices come from public sources
    and are stored for offline use; backups by hand or on a schedule; each a link;
  - **Development**: the commands of now, and a link to `docs/`;
  - **How it was built**: with AI coding agents, in short, with a link to the workflow.
- **Every doc** of `docs/` (but `docs/design` and `docs/plans`, which keep the decisions as they were), the READMEs
  of `electron/` and `src/`, and `docs/architecture.md` are read against the app, and what is outdated, repeated, or
  wrong is fixed. Links between docs are checked by `npm run check:links`, which fails on a link to a missing file
  or heading.

## Public interface

- `DemoDatabase` (in `electron/demo/demo-database.ts`): `isOpen()`, `willGenerate()`, `open(): Result<void>`
  (generates when missing or broken), `openOwn()`, `remove(): Result<void>`, and the welcome question:
  `launched(newDatabase: boolean)`, `welcome()`, `dismissWelcome()`.
- `generateDemo(services: Services, today: string): void` (in `electron/demo/generate.ts`): fills an empty database.
- IPC (allowlisted): `demo:state` → `{ open: boolean; welcome: boolean }`, `demo:open`, `demo:openOwn`,
  `demo:remove`, `demo:dismissWelcome`; the menu items call `DemoDatabase` directly. The event `demo-generating`
  tells the window that the demo is being generated.
- `BackupSchedule` gets `pause(paused: boolean)`.

## Data model

None in the schema. `settings.json` gets `{ "demo": { "open": boolean } }`.

## Module shape

- `electron/demo/`: `generate.ts`, `story.ts` (the scenario as data), `demo-database.ts`.
- `electron/main.ts` and `electron/menu.ts`: the switch, the menu items, the guards.
- `src/layout/DemoBar.tsx`; the warning of the import wizard; the texts of Remove All Data.
- `scripts/screenshots.ts`, `scripts/check-links.ts`; `docs/screenshots/`.

## Architecture map

`docs/architecture/grand-capital.c4` adds the module of the demo in the main process, which uses the services and
the database switch, and the demo channels at the boundary.

## Boundaries

- The own database is never written by the demo: the demo has its own file and its own services.
- Demo data comes only through the services of the app, as seeds do; nothing writes its tables directly.
- No real data of the user is in the demo, the screenshots, or the docs: every name, amount, and account is invented.
- Version 1.0.0, with its changelog section.
