# Design: Accounts and Cards

Status: Approved (2026-12-07)

## Problem

An account and a card are one record today, told apart by a type, and a card is found by its last four digits. A
card issued again gets new digits while the money stays on the same account, so old statements no longer find it,
and an account is found by a list of free identifiers. Money is held on accounts; a card only leads to one.

## Examples

Accounts and cards of one bank:

| Account | Account Number    | IBAN                                 | Shown as               |
| ------- | ----------------- | ------------------------------------ | ---------------------- |
| UAH     | none              | `UA44 1234 5600 0000 0012 3456 0005` | `UAH UAH UA44••••0005` |
| Main    | `4711223344/2010` | none                                 | `Main CZK 47••••3344`  |

| Card      | Account | Currency       | Last Four Digits | Status |
| --------- | ------- | -------------- | ---------------- | ------ |
| Black     | UAH     | UAH            | `0411`           | closed |
| Black     | UAH     | UAH            | `0727`           | active |
| Universal | Main    | Multi-currency | `4410`           | active |

A cell of a statement of that bank:

| Column         | Cell                  | Row goes to                             | Why                                      |
| -------------- | --------------------- | --------------------------------------- | ---------------------------------------- |
| Card Number    | `4000 **** **** 0411` | UAH                                     | the card `0411`, closed, of UAH          |
| Card Number    | `**** 7777`           | fails: `Card "**** 7777" not found`     | no card ends in `7777`                   |
| Account Number | `4711223344/2010`     | Main                                    | its account number                       |
| Account Number | `4711223344/0800`     | Main                                    | its account number without the bank code |
| Account Number | `UA..0005`            | UAH                                     | the last four digits of its IBAN         |
| Account Number | `9876543210`          | fails: `Account "9876543210" not found` | no number fits                           |

## Public interface

### Account

`AccountDto` loses `type`, `last_four`, and `identifiers`, and gains `account_number: string | null` and
`iban: string | null`.

- **Numbers.** Both are optional and kept as typed without the spaces around them. An empty value clears one. An
  IBAN, without spaces and ignoring case, is 2 letters, 2 digits, and 11 to 30 letters or digits; anything else
  fails with `IBAN must be 2 letters, 2 digits, and 11 to 30 letters or digits`. An account number is not checked.
- **A number is one account's.** Numbers are compared without spaces, ignoring case, and without the part after
  `/` (the number key). No two accounts of an institution share the key of an account number, nor of an IBAN; the
  write fails on the field: `Account number "4711223344" is used by account "Main"`,
  `IBAN "UA44..." is used by account "UAH"`.
- **Duplicate.** Two accounts are the same when the institution, the name ignoring case, and the shown number (the
  account number, else the IBAN, else none) match: `Duplicate entry`.
- **Shown number.** The account number, without spaces and the part after `/`, shortened to its first 2
  characters, `••••`, and its last 4: `4711223344/2010` is `47••••3344`, `5500112241/TESTUS33` is `55••••2241`. Else
  the IBAN, without spaces, shortened to its first 4 characters, `••••`, and its last 4:
  `UA441234560000000001234560005` is `UA44••••0005`. A number of 6 characters or fewer is shown whole.
- **Label.** Wherever an account is named: institution, hyphen, name, currency, shown number:
  `Fio - Main CZK 47••••3344`, `Cash - Wallet`.
- **Cash.** An account of Cash has no numbers and no cards, whatever is sent. An account with cards does not move
  to Cash: `Accounts with cards cannot move to Cash`. An account moved to Cash loses its numbers.
- **Currency and cards.** An account with cards in another currency does not take a currency:
  `Account has cards in other currencies`, as for its records.
- **Delete.** Deleting an account deletes its cards; related records still keep it.
- `list` searches the name, both numbers, and the institution; sorts by the shown number. Filters: institution and
  status. `batchUpdate` takes institution, name, currency, and status.
- `lookup(criteria)` (a file row): institution, name, and number, each optional; see Files below.

### Card

New `CardService` (`electron/services/cards.ts`), an `ImportService` of the table `cards`.

`CardDto = { id, account_id: number, name: string, currency: string | null, last_four: string, status, ... }`.

- `account_id` is required: an account of any institution but Cash
  (`Card must belong to an account of a bank, a broker, or an exchange`). The institution of a card is the one of
  its account.
- `name` is required, up to 20 characters. `last_four` is required, exactly 4 digits.
- `currency` is a supported code or none (Multi-currency). The card of an account with a currency has that currency:
  `Card currency must be UAH, the currency of its account`. A card of a multi-currency account has any.
- **Duplicate.** The same account, the name ignoring case, and the last four digits.
- Two cards of one institution may share their last four digits.
- `list` lists cards with the institution and the label of the account; searches the name, the last four digits,
  the account name, and the institution; filters by institution, account, and status. `batchUpdate` takes account,
  currency, and status.
- `cardsOf(accountId)`: the cards of an account, active first, then by name. Account Details shows them.
- `choices()`: active cards, then closed, with the label `Black UAH •• 0727`.
- Import and export of the page: Institution, Account Name, Account Number (the account, as Files below), Name,
  Currency, Last Four Digits, Status.

### Import of a statement

The fields that name the account of a row are **Account** (set by hand: the accounts of the institution only),
**Account Number**, and **Card Number** (from columns). The account of a row is, in this order:

1. the account its step sets;
2. by **Card Number**: the card of the institution whose last four digits are the last four digits of the cell.
   Closed cards count. One card: its account. Several, of which one is active: the active one's account. Several
   otherwise: `Several cards end with 0411`. None: `Card "4000 **** **** 0411" not found`. Fewer than four digits:
   `Card number needs four digits`. A blank cell goes on to step 3;
3. by **Account Number**, among the accounts of the institution, against the account number and the IBAN: the same
   number (without spaces, ignoring case); else the same number key (without the part after `/` on both sides);
   else the last four digits of the cell's key end the key of the number. One account at a step: it. Several at
   the last step, of which one is active: the active one. Several otherwise:
   `Several accounts end with 3344`. None: `Account "4711223344/2010" not found`. A cell that fits no number and
   has fewer than four digits: `Account number needs four digits`;
4. the account of the file;
5. none: `Account is required`.

No account is created: the option to create accounts for unknown numbers, its question, and the count of created
accounts are removed. A row that fails is in the failed rows, as today.

The account of a step is an account only. A format keeps the account of the file and, optionally, a card of it
(`card_id`, set null when the card is deleted); a card no longer of that account is left out. A formats file names
the card as `Black UAH •• 0727`.

### Files of other pages

Every file that names an account (Balances, Expenses, Incomes, Taxes, Commissions, Dividends, Transfers with its
From and To parts, Transactions, Export All / Import All) names it by **Institution**, **Account Name**, and
**Account Number**; the columns Account Type and Last Four Digits are gone. Export writes the shown account's number
whole: the account number, else the IBAN. A row names an account:

- among the accounts of the institution, when it is given; else among all;
- by the name, ignoring case, when given; by the number, as in step 3 above, when given; by both when both; with an
  institution and a name and no number, the account of both without numbers, when there is one;
- one account: it; several, of which one is active: it; else
  `Couldn't find the account by institution=Fio, name=Main, number=3344` or
  `Several accounts match institution=Fio, name=Main`.

A row of Cash is found by its name. Export All writes `accounts.csv` with `account_number` and `iban`, and
`cards.csv`; Import All reads `cards.csv` after `accounts.csv`.

A formats file names an account by its name and its shown number: `Main 47••••3344`.

### Pages

**Accounts:** columns Institution, Name, Number (the shown number), Account Number and IBAN (whole, hidden until
ticked in Columns), Currency, Status. Filters Institution and Status. Add / Edit: Institution, Name, Currency,
Status, Account Number ("Enter account number"), IBAN ("Enter IBAN", on a row of its own); the two
numbers are not shown for Cash. Bulk Update: Institution, Name, Currency, Status. Account Details: the columns,
Related Records, then the section **Cards**: the cards of the account, active first, each as `Black UAH •• 0727`
with the dot of its status; a click opens Cards filtered by the account.

**Cards** (new, under Accounts in the menu): columns Institution, Name (with the card icon), Number (`•• 0727`),
Currency, Account (the account without its institution: `Main CZK 47••••3344`), Status. Filters Institution,
Account, Status. Add / Edit: Account (accounts of every institution but Cash, with the institution), Name,
Currency (with Multi-currency), Last Four Digits (digits only, four at most), Status. Bulk Update: Account,
Currency, Status. Details: the columns; Account opens Accounts filtered by the account. Import and export CSV.

**Wizard of statements, step Format:** the block "Format and account" has a second row with **Account** and
**Card** side by side, each listing without the institution chosen above. Card lists the cards of the institution,
active first, or of the chosen account. Picking a card sets Account to its account; picking another account clears
a card not of it, and From the rows clears it. A format stores the account and the card, and opens with both; the
import gets the card, and the rows of the account of the file without a currency take its currency. The editor of a
format has the same row. Map has Account, Account Number, and Card Number in its Account section;
Account set by hand lists accounts only.

**Other pages:** the account dropdowns, filters, and columns of Balances, Expenses, Incomes, Taxes, Commissions,
Dividends, Transfers, Transactions, Reconciliation, and Statement Imports list accounts only, with the new label.
The filter Account Type of Balances and of the pages of records is removed, and so are the parts Account Type and
Last Four Digits of the account set by hand in their import wizards (Account Number takes their place).

## Data model

Changed table `accounts`: columns `type` and `last_four` removed; added:

| column         | type | notes                              |
| -------------- | ---- | ---------------------------------- |
| account_number | TEXT | null; as the institution writes it |
| iban           | TEXT | null; as typed                     |

New table `cards` (`baseTable`):

| column     | type    | notes                                                 |
| ---------- | ------- | ----------------------------------------------------- |
| account_id | INTEGER | not null; references `accounts.id`, on delete cascade |
| name       | TEXT    | not null                                              |
| currency   | TEXT    | null for multi-currency; references `currencies.code` |
| last_four  | TEXT    | not null                                              |
| status     | TEXT    | `active` or `closed`; default `active`                |

Removed table `account_identifiers`.

One migration for the release. It carries no data: the database is started clean.

## Module shape

- `electron/db/schema/accounts.ts`: the columns. `electron/db/schema/cards.ts`: new. `accountIdentifiers.ts`:
  removed.
- `electron/services/account-store.ts`: removed; `AccountService` takes the repository of `accounts`.
- `electron/services/accounts.ts`: the numbers, their rules, the shown number and the label, `lookup` by name and
  number, the account-number match (`accountByNumber`) the statement import and the files share.
- `electron/services/cards.ts`: new `CardService`, under the domain of accounts; it reads `AccountService` for the
  account and its currency, and `AccountService` asks it, through a registered source (as for transfers), whether
  an account has cards and in which currencies.
- `electron/services/record-accounts.ts`: the columns and lookup of an account in files.
- `electron/services/transactions.ts`: the account of a row by card and by number; creation of accounts removed.
- `electron/services/statement-formats.ts`: the field Card Number; formats file names.
- `electron/services/data-transfer.ts`: `cards.csv`.
- `electron/services/services.ts`, `electron/ipc`: `cards` methods.
- `src/pages/CardsPage.tsx`: new. `src/pages/AccountsPage.tsx`, `src/pages/accounts/`: the label, the columns, the
  Cards section. The wizard and the editor of statements: Account and Card.
- `src/gallery/`: account fixtures.
- Docs: `docs/accounts.md`, new `docs/cards.md`, `docs/transactions.md`, `docs/import.md` as it names files,
  `docs/design/user-interface.md`, `electron/README.md`.

## Architecture map

`docs/architecture/grand-capital.c4`: the logic group **Accounts** names `cards` beside `accounts` and
`record-accounts`. No new dependency between groups.

## Boundaries

From `electron/README.md` and `src/README.md`:

- The rules of a record live in the service of its table: `AccountService` decides the numbers of an account and how
  a number names one; `CardService` decides a card and its currency.
- A transaction is written only by the imports of `TransactionService`: the account of a row is found there.
- Fields only describe a value; lookups of other tables happen in services.
- Tests go through the services of `createServices`.

New rules:

- Money is held on accounts only: no record points at a card.
- A statement names an account by its step, by a card, by its number, or by the account of the file, in this order.

Not in this release: the counterparty account of a transfer, removing the imports of the pages of records, a card
of a transaction kept on it, a check of an IBAN checksum.
