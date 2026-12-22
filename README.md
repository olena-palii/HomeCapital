# Home Capital

Desktop app for personal finances: import bank and broker statements, classify them by rules, see where the money goes
and how the capital grows.

![The Capital Report of the demo](docs/screenshots/readme-capital-report.png)

<p>
  <img src="docs/screenshots/readme-reconciliation.png" alt="Reconciliation of the demo" width="49%">
  <img src="docs/screenshots/readme-expenses-report.png" alt="The Expenses Report of the demo" width="49%">
</p>

Screenshots show the demo: four years of invented data. Open it with File → Open Demo.

## Why I built it

For years I kept my finances in spreadsheets and got tired of copying statements by hand and fitting them to the table,
because every bank has its own format.

In Home Capital I set up a bank's format once, and its statements import correctly from then on. Classification rules
sort transactions into types automatically. Claude can be connected over MCP to help configure statement formats
and classification rules, and to sort expenses and incomes. Preparing my data is now much faster, and I get more detailed reports than I could build
in Excel.

All data stays on my computer. The app goes online only for exchange rates, stock prices, and its own updates, and
Claude sees only what I allow in Settings.

## Features

- [Statements](docs/statements.md): import bank and broker statements, with undo.
- [Bank connections](docs/bank-connections.md): read the operations of a bank with a personal token.
- [Classification Rules](docs/classification-rules.md): propose and approve what each transaction is.
- [Expenses](docs/expenses.md), [Incomes](docs/incomes.md), [Transfers](docs/transfers.md), [Debts](docs/debts.md):
  any currency, [daily rates](docs/rates.md).
- [Investments](docs/investments.md) and [Dividends](docs/dividends.md), valued at daily
  [stock prices](docs/stock-prices.md).
- [Balance Check](docs/balances.md): account balances checked against statements.
- [Reports](docs/reports.md): cash flow, expenses, incomes, taxes and fees, investments, capital, debts, years.
- [Claude MCP](docs/claude-mcp.md): Claude Desktop reads the data, changes rules and formats, and updates
  expenses and incomes, as allowed.
- [App Updates](docs/app-updates.md): new versions download in the background, ready to install.

## Install

Download the installer from [releases](https://github.com/olena-palii/HomeCapital/releases).

The app is not signed with a certificate of Apple or Microsoft. macOS: System Settings → Privacy & Security → Open Anyway. Windows: More info → Run anyway.

## Development

Electron, React, TypeScript, Vite, Tailwind CSS, SQLite with Drizzle ORM.

```bash
npm install
npm run dev      # app with hot reload
npm run gallery  # base components in every state, in the browser
npm test         # unit and component tests
```

All commands, checks, and tests: [Development](docs/development.md).

## Docs

Features in [docs/](docs/), code in [electron/README.md](electron/README.md) and [src/README.md](src/README.md),
layers in [Architecture](docs/architecture.md).
