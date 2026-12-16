# Grand Capital

Grand Capital is a desktop application for tracking and analyzing personal finances.

Tech Stack: Electron, React, TypeScript, Vite, Tailwind CSS.

## Development Commands

```bash
npm run dev          # dev server with hot reload
npm run gallery      # every base component in every state, in the browser
npm run architecture # architecture diagrams in the browser (LikeC4)
npm run build        # production build (tsc + vite + electron-builder)
npm run typecheck    # TypeScript type checking
npm run lint         # ESLint
npm run format       # Prettier on src/ and electron/
npm run db:generate  # generate a Drizzle SQL migration from schema changes
npm run rebuild      # rebuild native modules (better-sqlite3) for Electron
npm test             # unit and component tests (Vitest, run once)
npm run test:watch   # unit and component tests (Vitest, watch mode)
npm run test:performance # performance tests on light data, about 10,000 transactions
npm run test:performance:heavy # performance tests on the full data (up to 200,000 transactions), one file at a time
npm run test:e2e     # end-to-end tests (Playwright), app window hidden; run `npm run build` first
npm run test:e2e:show # end-to-end tests with the app window shown
npm run sync:main    # bring main into the branch; version, changelog, and migration number on top of it
npm run check:release # check the version, changelog, pull request, and migration of the branch
npm run check:all    # check:release and every local check
npm run pr:ready     # sync, check, push, and mark the pull request of the branch ready
npm run pr:merge     # squash-merge the pull request of the branch, synced again when main moved
```

A development run from a git worktree keeps its database in `.dev-data` and its logs in `.dev-logs` inside the worktree, so branches with different migrations do not share one database. A run from the main checkout uses the app folders of the system.

## Tests

- **Unit** (`tests/unit/`, Vitest in Node): services on an in-memory database, checked through their method results; IPC handlers on a fake `ipcMain.handle`. `electron` is never imported.
- **Release flow** (`tests/unit/release-flow/`): the commands of `scripts/release-flow/` on real git and drizzle-kit in temporary folders, with a fake `gh` and fake checks. They never reach GitHub or this repository.
- **Component** (`tests/component/`, Vitest browser mode in Playwright Chromium): renderer components with a fake `window.api`. Needs `npx playwright install chromium` once.
- **E2E** (`tests/e2e/`, Playwright): the built app with a fresh folder for its data and logs and a hidden window, the whole chain renderer → preload → main → service. A few smoke tests and main flows, not every UI state.

## Documentation

- [Architecture](docs/architecture.md): processes, layers, and what may depend on what, with diagrams.
- [Expenses](docs/expenses.md) — record expenses and see them in one chosen currency.
- [Reports](docs/reports.md) — expense summaries, monthly averages, history, and comparisons in one currency.
- [Years](docs/years.md) — the years every page picks from, and the dates that hold data.
- [Categories](docs/categories.md) — classify expenses.
- [Incomes](docs/incomes.md) — record incomes and see them in one chosen currency.
- [Income Categories](docs/income-categories.md) — classify incomes.
- [Balances](docs/balances.md): account balances from transactions, checked against written balances and statements.
- [Transactions](docs/transactions.md) — every operation of an imported bank or broker statement, on its account.
- [Statements](docs/statements.md) — every imported statement file, what it wrote, and its undo.
- [Transaction Links](docs/transaction-links.md): records made of transactions, the status of a transaction, and Reconciliation.
- [Classification Rules](docs/classification-rules.md): rules that propose a record or Ignore for every pending transaction, the proposals, and Approve.
- [Investments](docs/investments.md) — record buys and sales of stocks by broker, with their proceeds.
- [Dividends](docs/dividends.md) — record dividends by broker and stock.
- [Stocks](docs/stocks.md) — the stocks records name, with their asset class and currency.
- [Stock Prices](docs/stock-prices.md) — daily closes of the stocks with investments, stored locally and fetched when missing.
- [Crypto Investments](docs/crypto-investments.md) — record buys and sales of crypto currencies by crypto exchange, with their proceeds.
- [Crypto Currencies](docs/crypto-currencies.md) — the crypto currencies crypto investments name, with the quantity of each.
- [Banks & Brokers](docs/institutions.md) — banks and brokers with the built-in Cash; records point at them.
- [Debts](docs/debts.md) — money lent and borrowed, opened and repaid by transactions, with what came back.
- [Cards](docs/cards.md) — the cards that lead to accounts; a statement finds an account by the card it names.
- [Taxes](docs/taxes.md) — record taxes by country and type.
- [Commissions](docs/commissions.md) — record fees by type.
- [Currencies](docs/currencies.md) — fixed catalog with user-picked defaults.
- [Rates](docs/rates.md) — daily exchange rates, stored locally and fetched when missing.
- [Import formats](docs/import.md) — date and number formats and column names of imported files, given or recognised.
- [Data storage](docs/data-storage.md) — local-only storage, automatic migrations.
- [Online requests](docs/online-requests.md) — how online requests fail, retry, and pause.
- [Logging](docs/logger.md) — a log file per launch, opened from Help → Open Logs Folder.

## AI

- Claude Code for coding and documentation
- [rtk](https://github.com/rtk-ai/rtk) to save tokens

### Workflow

- `grill-me` → interview the user relentlessly about a plan or design until reaching shared understanding.
- `plan` → write a design doc and a plan doc, get them approved.
- `tdd` → implement the plan with test-driven development.
- `refactor` → after all behaviors are implemented and tested, refactor for maintainability.
- `document-feature` → write a user-facing doc for the new feature.
- `update-changelog` → update `CHANGELOG.md`.
- `pull-request` → open the PR as a draft with the changelog section as the description, mark it ready with `npm run pr:ready`, and squash-merge it with `npm run pr:merge`.
- `backfill-tests` → add tests for existing behavior.
