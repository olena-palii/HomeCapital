# Design: Account Start Balances

Status: Approved (2026-12-08)

## Problem

A statement often starts when money is already on the account, and the app has no place to say what was there before
the first imported transaction. A balance worked out of transactions would be off by that amount, and an account
with several currencies (Wise, Revolut, a business account in UAH, EUR, and USD) is off in each of them. An account
needs a start balance per currency: an amount and the day it holds from.

## Stages

One stage: storage, the account service, the account dialog, and the files. No prototype: the block of rows is the
one of Category Taxes.

## What exists today

- **Balances** (`balances`, the page Balances) are what the user wrote down on a day. `AccountBalanceService` is the
  only reader of what an account held on a day, and it reads only them; the Capital report and Year Comparison read
  it.
- Nothing works out a balance of an account from its transactions. Transactions keeps the `Balance After` of the
  bank as written and shows money in and money out of the list.
- The roadmap (Release 8, Statement Coverage) plans the balance from transactions with the rule "every account
  starts at 0". A start balance replaces that zero.

A start balance is not a balance of Balances: a balance of Balances is a check written down on any day, any number
of them; a start balance is where the count of the transactions of a currency begins, one per account and currency.

## Examples

| Account             | Start balances                                            |
| ------------------- | --------------------------------------------------------- |
| Fio - Main CZK      | `2024-01-01` `12 500.00 CZK`                              |
| Wise - Main (multi) | `2023-06-01` `1 200.00 EUR`, `2023-09-14` `300.00 USD`    |
| Mono - Credit UAH   | `2025-03-01` `-4 000.00 UAH`                              |
| Cash - Wallet EUR   | `2024-01-01` `150.00 EUR`                                 |
| Revolut - Old       | none: the first statement starts with the account, from 0 |

## Decisions

### 1. The table and its rules

- One row per account and currency: the account, the currency, the amount, and the date.
- The currency is one of the catalog of currencies. An account with a currency takes a start balance in that
  currency only, so it has one at most: `Start balance must be in CZK, the currency of its account`. A
  multi-currency account takes any currency, each once: `Duplicate currency: EUR`. This is the rule of balances,
  transactions, and cards.
- The amount is any number: below zero for a credit card or an overdraft, zero for
  an account that had nothing on that day.
- An account of Cash and a closed account take start balances like any other.
- A start balance belongs to its account: it is deleted with the account, as its cards are. It is not a related
  record: it does not keep an account from being deleted or from moving to another institution.
- An account that takes a currency keeps only start balances of that currency. In the dialog the rows are saved
  with the account, so the rows sent are checked against the currency sent. A bulk update of the currency is
  rejected for every account when one of them has a start balance in another currency:
  `Account has start balances in other currencies`.
- A currency is never deleted: the currencies are a fixed catalog, so no rule is needed.

### 2. The date

- The date is the day the amount holds from: the money on the account before the first operation of that day. It is
  the opening balance of a statement whose period starts on that day.
- The balance of an account in a currency is its start balance of that currency plus its transactions of that
  currency from that date on. Transactions before the date are not counted. They are not refused: an older statement
  may be imported later, and then the user moves the start balance back to its first day.
- The date is compared with the bank date of a transaction, the date the file wrote, as the period of a statement
  is: an opening balance is of the day of the bank, not of the UTC day.
- A currency without a start balance starts at 0 and counts every transaction.
- The date is required, any valid date. Each currency has its own date.

### 3. What this release shows

This release stores the start balances and shows them; it works out no balance.

- Account Details lists the start balances of the account.
- No report and no page reads them yet. What an account held on a day stays the answer of `AccountBalanceService`
  from Balances. The balance from transactions, its use in the reports, and its check against Balances are
  Release 8, which has its own open questions (accounts without statements, Liquid Cash).

### 4. The account dialog

Add and Edit get the block **Start Balances** under IBAN (under Status for an account of Cash):

- a row has Date, Amount, Currency, and a button that removes it; `Add Start Balance` adds a row;
- on an account with a currency, the currency of the row is the currency of the account, shown and disabled, and
  Add is disabled once there is a row; changing the currency of the account changes the row;
- on a multi-currency account the currency of a row is any currency;
- a row left blank (no date and no amount) is not sent; an error is shown under the field of its row;
- an account without start balances shows `No start balances`.

Save writes the account and its start balances together, or nothing. Bulk Update does not offer start balances.

### 5. Files

Start balances are written in the file of accounts, as the tax rates of an income category are in its file. They
have no file and no page of their own.

- The file of accounts gains the columns `Start Date`, `Start Amount`, and `Start Currency`. An account has one row
  per start balance, or one row without them: a multi-currency account with EUR and USD is two rows.
- Import: a row has a start date and a start amount, or neither. A blank start currency is the currency of the
  account; on a multi-currency account it is required. A row of a new account adds the account with its start
  balance. A row of a stored account, or of an account of a row before, adds the start balance of a new currency or
  updates a changed one, and is a duplicate when it brings nothing new. A row whose start balance breaks a rule of
  decision 1 fails with that reason.
- The page Accounts has the column Start Balances, hidden until ticked in Columns; an export with it writes the
  three columns, an account as one row per start balance.
- Export All writes them in `accounts.csv`, and Import All reads them back. Remove All Data deletes them with the
  accounts. A backup holds the whole database.

### 6. Left out

- The balance of an account from its transactions, anywhere: Account Details, the Accounts table, the reports.
- Replacing Balances as the source of `AccountBalanceService`, and the balance check (Release 8).
- A start balance taken from the opening balance of an imported statement.
- A warning about transactions before the start date.
- Start balances in Bulk Update.
- A start quantity of a stock or a coin: a start balance is money.

## Public interface

`AccountService` (in `electron/services/accounts.ts`):

- `StartBalance = { currency: string; amount: number; date: string }`.
- `create(input)` and `update(id, patch)` take an optional `start_balances: { currency, amount, date }[]`. On
  `update`, a patch without it keeps the stored ones; with it, they are replaced: a currency left out loses its start
  balance. Issues are under `start_balances.<index>.<field>`. Nothing is written when the account or a row fails.
- `list()` rows carry `start_balances: StartBalance[]`, by currency A→Z.
- `batchUpdate` with a currency: the issue of decision 1 on `currency`.
- `describe()`, `export()`, and `import()` know the columns `start_date`, `start_amount`, `start_currency`.

Messages: `Start balance must be in CZK, the currency of its account`, `Duplicate currency: EUR`,
`Date is required`, `Amount is required`, `Currency is required`, `Account has start balances in other currencies`,
`Start Date is required with a start balance`, `Start Amount is required with a start balance`,
`Start Currency is required for a multi-currency account`.

No new IPC method: `accounts` already lists `create`, `update`, `list`, `import`, `export`.

## Data model

New table `account_start_balances`:

| column     | type    | notes                                                 |
| ---------- | ------- | ----------------------------------------------------- |
| account_id | INTEGER | not null, references `accounts.id`, on delete cascade |
| currency   | TEXT    | not null, references `currencies.code`                |
| amount     | REAL    | not null                                              |
| date       | TEXT    | not null, `YYYY-MM-DD`                                |

With the columns of `baseTable`, and unique on (`account_id`, `currency`).

One migration for the release: it creates the table.

## Module shape

- `electron/db/schema/accounts.ts`: the table `accountStartBalances`.
- `electron/services/account-start-balances.ts` (new): the fields and the checks of the rows of one account, their
  read and their replacement. Used only by `AccountService`, which gets a second repository, as
  `IncomeCategoryService` has one for its taxes.
- `electron/services/accounts.ts`: `create`, `update`, `list`, `batchUpdate`, and the file columns.
- `electron/services/services.ts`: the repository.
- `src/pages/AccountsPage.tsx`: the block of the dialog, the section of the details panel, the columns of the
  export and of the import wizard. The block is a component of `src/pages/accounts/`, drawn from its props.
- `src/components/data`: a field of Add / Edit gets the errors of the parts of its value (`start_balances.0.date`).
  `src/components/base`: the amount field keeps a minus when asked to.
- No new domain, no new IPC method. `DataTransferService` is not changed.

## Architecture map

None: the new file is part of the module `accounts, cards, record-accounts`, and adds no dependency.

## Boundaries

From `electron/README.md`:

- Services never touch SQL: the rows are read and written through a `DrizzleRepository` of the new table.
- User data goes through `insert` and `delete`, not `replace`.
- `origin` is set by the system: `manual` from the dialog, `imported` from a file.
- A migration merged into main is never changed; this branch regenerates its one migration if another release with a
  migration is merged first.
- `AccountBalanceService` stays the only answer to what an account held on a day; nothing in this release reads the
  start balances for a balance.

From `src/README.md`:

- The block is built from `components/base`; values are shown through `format/formatters.ts`.
- A component of `pages/` drawn from its props alone is shown in the gallery.

New rule: the start balances of an account are written only by `AccountService`, with the account, in one database
transaction.
