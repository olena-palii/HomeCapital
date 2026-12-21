# Home Capital

A desktop app for personal finances: import your bank and broker statements, classify them by rules, and see where
the money goes and how the capital grows.

![The Capital Report of the demo](docs/screenshots/readme-capital-report.png)

## Why I built it

For years I kept my finances in spreadsheets. I wanted to keep every number, but I did not want to type statements
by hand any more.

My data stays on my laptop: there is no server and no account. The app works offline, and a large screen leaves room
for charts.

I set up a format once for each bank, and from then on its statements are imported by it. I set up rules that say
what a transaction is, and the app proposes and approves by them. And the reports go deeper than a spreadsheet can.

## What it does

- [Statements](docs/statements.md): import the statements of banks and brokers, each read by its
  [format](docs/transactions.md), with their undo.
- [Classification Rules](docs/classification-rules.md): rules that propose what each transaction is, and approve
  what they are sure of, on [Reconciliation](docs/transaction-links.md#reconciliation).
- [Expenses](docs/expenses.md), [Incomes](docs/incomes.md), [Transfers](docs/transfers.md), and
  [Debts](docs/debts.md), made of the transactions, in any currency, with [daily rates](docs/rates.md).
- [Investments](docs/investments.md) and [dividends](docs/dividends.md) by broker, valued at the
  [stock prices](docs/stock-prices.md) of each day.
- [Balance Check](docs/balances.md): what every account held, checked against the statements.
- [Reports](docs/reports.md): cash flow, expenses, incomes, taxes and fees, investments, capital, debts, and a
  comparison of years.

<p>
  <img src="docs/screenshots/readme-reconciliation.png" alt="Reconciliation of the demo" width="49%">
  <img src="docs/screenshots/readme-expenses-report.png" alt="The Expenses Report of the demo" width="49%">
</p>

The pictures are of the demo: four years of invented data, in a database of its own. A new install asks at its first
start whether to open it, and File → Open Demo opens it at any time. Your own data is not changed, and Remove Demo
deletes the demo.

## Install

Download the installer of your system from the [releases](https://github.com/olena-palii/HomeCapital/releases):
`HomeCapital-Mac-<version>-Installer.dmg`, `HomeCapital-Windows-<version>-Setup.exe`, or
`HomeCapital-Linux-<version>.AppImage`.

The app is not signed. At its first start macOS says that it cannot check the app: open System Settings → Privacy &
Security, and click Open Anyway next to the message about Home Capital. Windows shows a SmartScreen warning: click
More info, then Run anyway.

## How it works

- The data is one SQLite file on your computer, migrated by each new version: see
  [Data storage](docs/data-storage.md).
- Exchange rates and stock prices come from public sources and are stored for offline use: see
  [Rates](docs/rates.md), [Stock Prices](docs/stock-prices.md), and [Online requests](docs/online-requests.md).
- Backups are made by hand or on a schedule, and a snapshot is kept before every change of the database: see
  [Backup and restore](docs/data-storage.md#backup-and-restore) and
  [Scheduled backups](docs/data-storage.md#scheduled-backups).

## Development

Electron, React, TypeScript, Vite, Tailwind CSS, SQLite with Drizzle ORM.

```bash
npm run dev          # dev server with hot reload
npm run gallery      # every base component in every state, in the browser
npm run architecture # architecture diagrams in the browser (LikeC4)
npm run build        # production build (tsc + vite + electron-builder)
npm run typecheck    # TypeScript type checking
npm run lint         # ESLint
npm run format       # Prettier on src/, electron/, tests/, and the docs
npm run db:generate  # generate a Drizzle SQL migration from schema changes
npm run rebuild      # rebuild native modules (better-sqlite3) for Electron
npm test             # unit and component tests (Vitest, run once)
npm run test:watch   # unit and component tests (Vitest, watch mode)
npm run test:seed    # the seed files load through the services
npm run test:contract # one tiny test per real online client
npm run test:performance # performance tests on light data, about 10,000 transactions
npm run test:performance:heavy # performance tests on the full data (up to 200,000 transactions), one file at a time
npm run test:e2e     # end-to-end tests (Playwright), app window hidden; run `npm run build` first
npm run test:e2e:show # end-to-end tests with the app window shown
npm run screenshots  # the screenshots of the docs, made of the demo in the built app, window hidden
npm run check:links  # every link between the docs names a file and a heading that exist
npm run check:circular # no circular imports
npm run sync:main    # bring main into the branch; version, changelog, and migration number on top of it
npm run check:release # check the version, changelog, pull request, and migration of the branch
npm run check:full   # every code check of the Quality gate here: lint, types, all tests, build, e2e
npm run pr:ready     # sync, check the release, push, and open a ready pull request of the branch
npm run pr:merge     # squash-merge the pull request of the branch, synced again when main moved
```

A development run from a git worktree keeps its database in `.dev-data` and its logs in `.dev-logs` inside the
worktree, so branches with different migrations do not share one database. A run from the main checkout uses the app
folders of the system.

### Checks

- **Before each commit** (a Claude Code hook, `.claude/hooks/check-before-commit.sh`): Prettier on the changed files,
  ESLint and TypeScript with caches in `node_modules/.cache`, and circular imports. A few seconds once the caches are
  warm. A lint rule that reads types may still break in a file that did not change; the Quality gate finds it.
- **Before a pull request is opened, and before a push to a branch that has one** (`.claude/hooks/check-before-pr.sh`):
  the release check and the description of the pull request.
- **Quality gate** (GitHub Actions, `.github/workflows/ci.yml`): every check, on every push to a pull request, in
  parallel jobs: release check, lint, types, and circular imports; unit, component, and seed tests in shards; the build
  and e2e in two shards. The jobs unpack `node_modules` and Chromium from the caches of `.github/workflows/cache.yml`,
  which the first job starts when main has none for the dependencies of the pull request. A pull request is merged only
  when it passed on a branch that is up to date with main.
- `npm run check:full` runs every code check of the gate on this computer, on demand. The build runs after the unit
  tests and before e2e, because it rebuilds better-sqlite3 for Electron.
- `cache.yml` runs only on main, because a pull request reads the caches of main and not those of other pull requests.
  Its key hashes `.nvmrc` and `package-lock.json` without the app version, so a version bump keeps the caches.
- The `demo` tests have a Vitest project of their own, since they take seconds each; the release-flow tests run after
  every other test, since tests that wait for a delay time out beside their git and drizzle-kit processes.
- Comments: `npm run lint` fails on any comment in code (`code/no-comments`, and `scripts/check-comments.ts` for YAML,
  shell, JS, CSS, and HTML); a tool directive states its reason. `scripts/strip-comments.ts` removes comments from
  TypeScript and checks that the code tokens stay the same.

The hooks run only on the commands of Claude Code, not on git commands typed by hand.

The code is described in [electron/README.md](electron/README.md) (the main process) and
[src/README.md](src/README.md) (the renderer), and the layers in [Architecture](docs/architecture.md).

### Tests

- **Unit** (`tests/unit/`, Vitest in Node): services on an in-memory database, checked through their method results;
  IPC handlers on a fake `ipcMain.handle`. `electron` is never imported.
- **Release flow** (`tests/unit/release-flow/`): the commands of `scripts/release-flow/` on real git and drizzle-kit
  in temporary folders, with a fake `gh` and fake checks. They never reach GitHub or this repository.
- **Component** (`tests/component/`, Vitest browser mode in Playwright Chromium): renderer components with a fake
  `window.api`. Needs `npx playwright install chromium` once.
- **E2E** (`tests/e2e/`, Playwright): the built app with a fresh folder for its data and logs and a hidden window,
  the whole chain renderer → preload → main → service. A few smoke tests and main flows, not every UI state.

### Documentation

Every feature has a doc in [docs/](docs/): what it does and the rules it follows.

- [Architecture](docs/architecture.md): processes, layers, and what may depend on what, with diagrams.
- [Transactions](docs/transactions.md): every operation of an imported bank or broker statement, on its account.
- [Statements](docs/statements.md): every imported statement file, what it wrote, and its undo.
- [Transaction Links](docs/transaction-links.md): records made of transactions, the status of a transaction, and
  Reconciliation.
- [Classification Rules](docs/classification-rules.md): rules that propose a record or Ignore for every pending
  transaction, the proposals, and Approve.
- [Versions](docs/versions.md): the rules and the statement formats as they were before and after each import, to
  restore, download, or delete.
- [Balances](docs/balances.md): account balances from transactions, checked against written balances and statements.
- [Expenses](docs/expenses.md) and [Categories](docs/categories.md): expenses in one chosen currency, and their
  categories.
- [Incomes](docs/incomes.md) and [Income Categories](docs/income-categories.md): incomes, and their categories.
- [Refunds](docs/refunds.md): money that came back, linked to what it gives back.
- [Fees](docs/fees.md), [Taxes](docs/taxes.md), and [Commissions](docs/commissions.md): fees by type, linked to their
  records.
- [Transfers](docs/transfers.md): money moved between own accounts, in one currency or two.
- [Accounts](docs/accounts.md), [Cards](docs/cards.md), and [Banks & Brokers](docs/institutions.md): where money is
  held, and the cards that lead to it.
- [Debts](docs/debts.md): money lent and borrowed, opened and repaid by transactions.
- [Investments](docs/investments.md), [Dividends](docs/dividends.md), [Stocks](docs/stocks.md), and
  [Stock Prices](docs/stock-prices.md): buys and sales by broker, and the daily closes they are valued at.
- [Crypto Investments](docs/crypto-investments.md) and [Crypto Currencies](docs/crypto-currencies.md): buys and sales
  of crypto currencies by exchange.
- [Currencies](docs/currencies.md) and [Rates](docs/rates.md): the catalog with the default currencies, and daily
  exchange rates.
- [Reports](docs/reports.md) and [Years](docs/years.md): every report in one currency, and the years they pick from.
- [Import formats](docs/import.md): date and number formats and column names of imported files.
- [Data storage](docs/data-storage.md): local-only storage, migrations, backups, the demo, and the removal of all
  data.
- [Online requests](docs/online-requests.md): how online requests fail, retry, and pause.
- [Logging](docs/logger.md): a log file per launch, opened from Help → Open Logs Folder.

## How it was built

The app is written with AI coding agents ([Claude Code](https://claude.com/claude-code)), in small releases, each
with a design, a plan, tests first, and its docs. The steps are [skills](.claude/skills/) of this repository:

- `grill-me`: interview about an idea until the decisions are clear.
- `plan`: write a design and a plan, approved before any code. They are temporary working files of the release, not
  kept in the repository.
- `tdd`: build the plan one behavior at a time, a failing test first.
- `refactor`: clean the code up once the behaviors pass.
- `document-feature`: write the doc of the feature, with what lasts of its design and plan.
- `update-changelog`: add the release to the [changelog](CHANGELOG.md).
- `pull-request`: open the pull request, check it, and merge it.
- `backfill-tests`: add tests for behavior that has none.

[rtk](https://github.com/rtk-ai/rtk) keeps the output of commands short, to save tokens.
