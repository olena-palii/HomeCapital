# Design: Accounts

Status: Approved (2026-11-23)

## Problem

A balance says where money is held by repeating the institution, the account type, and the last four digits on every
row, and the total treats an institution and a currency as one account, so two accounts of one bank in one currency
are counted as one. The user needs a list of their accounts, so that every balance belongs to one account, the total
counts each account once, and a later statement import can load data into one account.

## Public interface

Every record table follows the existing record pattern (see [electron/README.md](../../electron/README.md)). Only what
differs is written here. Behavior rules are in [accounts.md](../accounts.md), [balances.md](../balances.md), and
[institutions.md](../institutions.md).

### Accounts

`AccountService` (`electron/services/accounts.ts`), an `ImportService`:

- `institution_id`: required, an `institutionIdField`: Cash, a bank, or a broker.
- `name`: required, up to 20 characters.
- `currency`: optional currency code. An account without a currency is multi-currency. Export writes
  `Multi-currency`; import reads a blank cell or `Multi-currency`, ignoring case, as no currency.
- `type`: `account | card`, `account` when left out.
- `last_four`: optional, exactly 4 digits (`Last four digits must be 4 digits`).
- `status`: `active | closed`, `active` when left out.
- An account of Cash has only a name, a currency, and a status: its type is always `account` and it stores no last
  four digits, in create, update, batch update, and import.
- Two accounts are the same when institution, name, and last four digits match, ignoring case ("Duplicate entry").
  The type, the currency, and the status do not make another account.
- `update` keeps the currency of an account while its balances need it: an account with balances in other currencies
  cannot take one currency (`Account has records in other currencies`, or `Card has records in other currencies`
  for a card).
- `delete` and `batchDelete` keep accounts that balances point at and report them, like categories:
  `Accounts with related records cannot be deleted.`
- `label` of an account, as export and messages name it: the institution name, a hyphen, the name, then the last four
  digits as `•• 1234`: `Monobank - Black •• 1234`, `Cash - Wallet`.
- `choices(): AccountChoice[]`: active accounts, then closed ones; in each group the accounts of Cash first, then by
  institution name, then by name. Each with its institution name and kind, name, type, last four digits, currency,
  and status.
- `find(ref)`: the account of an id, or of an institution, a name, and last four digits.
- `accountIdField(name, accounts)`: the field of a record that points at an account.
- Filters: `institution_id`, `type`, `status`.
- Batch update changes institution, type, currency, and status.
- Export and import columns: `institution`, `name`, `currency`, `type`, `last_four`, `status`. Export writes type
  and status with a capital letter (`Card`, `Closed`); import reads them in any case.

### Balances

`BalanceService`:

- `institution_id`, `account_type`, and `last_four` are removed. New field: `account_id`, required, an
  `accountIdField`.
- The original currency of a balance of an account with a currency must be that currency
  (`<label> is a UAH account`), in create, update, batch update, and import.
- A closed account takes balances like an active one.
- Rows listed in a default currency carry `institution_id`, `institution_name`, `institution_kind`, `account_name`,
  `account_type`, `last_four`, `account_currency`, and `account_status`.
- Filters: `institution_id` (the institutions of the accounts), `account_type` (`account`, `card`, or both), and
  `account_id`.
- `options('institution_id')` and `options('account_id')`: the ids of the institutions and of the accounts of every
  balance.
- Search also matches the name of the institution, the name of the account, and its last four digits.
- Sorting by account orders balances by the name of the institution, then by the name of the account, then by its
  last four digits.
- Summary: an account in the total is an account and an original currency, so a multi-currency account counts once
  per currency. The rest of the total is unchanged.
- Export columns: `date`, `institution`, `account`, `account_type`, `last_four`, `original_amount`,
  `original_currency`, `amount`, `currency`, `description`. `account` is the name of the account; `account_type` is
  written with a capital letter (`Card`).
- Import reads the same columns; `account` is required. A blank institution is Cash. A given institution is found
  by its name, then by the code of a broker; one that matches neither is added as a bank. The account is found by
  institution, account name, and last four digits; one that matches none is added as an active multi-currency
  account of the type of the row (`account` when blank). Both are added once per file.
- `duplicateKey`: date, account, original amount and currency, description.
- Batch update changes date, account, original currency, and description.

### Institutions

`InstitutionService`:

- An institution that accounts or dividends point at is kept:
  `Institutions with related records cannot be deleted.`
- Export writes the kind with a capital letter (`Bank`, `Broker`); import reads it in any case.

### IPC

`window.api.accounts`: `list`, `get`, `create`, `update`, `batchUpdate`, `delete`, `batchDelete`, `export`,
`import`, `choices`.

### Pages

- Menu section Accounts: Balances, Accounts (`WalletCards`), Banks & Brokers.
- Accounts page. Columns: Institution (kind icon and name), Type (`Account` / `Card`, hidden until the user shows
  it), Name (a `CreditCard` icon before the name of a card), Number (`•• 1234`), Currency (the code, or
  `Multi-currency`), Status (a green dot and `Active`, or a gray dot and `Closed`, as plain text). Filters: Institutions,
  Account Type (toggle group `Account / Card`, multiple choice), Status (toggle group `Active / Closed`, multiple
  choice).
- Add / Edit Account dialog. First row: Institution. Second row: Name and Currency. Third row: Status
  (toggle group `Active / Closed`; Active), Type (toggle group `Account / Card`; Account), and Last Four Digits;
  Type and Last Four Digits are not shown when the institution is Cash.
- The Currency field of an account is the currency dropdown with one more option before the currencies:
  Multi-currency, emphasized, with the `Layers` icon, chosen in a new account.
- Balances page. Columns: Date, Account, Amount, Currency, Description. The Account cell shows the kind icon and the
  name of the institution, a hyphen, the name of the account with a `CreditCard` icon before it for a card, and the
  number when the account has one: `Monobank - Black •• 1234`. Filters: Months, Institutions, Account Type (toggle
  group `Account / Card`, multiple choice), Accounts, Original Currency; the Accounts filter offers the accounts of
  the chosen institutions and account types. Add / Edit dialog: Date, Account (required; dropdown with search),
  Original Amount and Original Currency, Description. Choosing an account with a currency sets the Original Currency
  to it and locks the field.
- Dropdowns of accounts (the Account field and the Accounts filter) list active accounts first, then closed ones,
  each with Closed after its label.

## Data model

| Table           | Change                                                                                               |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| `accounts`      | new: `institution_id` → `institutions`, `name`, `currency`, `type` (default `account`), `last_four`, |
|                 | `status` (default `active`)                                                                          |
| `balances`      | drop `institution_id`, `account_type`, `last_four`; add `account_id` → `accounts`                    |
| `balances_list` | view joins `accounts` and `institutions`: institution id, name, and kind; account name, type, last   |
|                 | four, currency, and status                                                                           |

One migration, `0011_accounts.sql`. There are no real users yet, so it rebuilds `balances` without moving its rows and
clears its converted amounts.

## Module shape

```
electron/
  db/schema/accounts.ts              # new
  db/schema/balances.ts              # account_id, view joins accounts
  services/accounts.ts               # new
  services/balances.ts               # changed
  services/institutions.ts           # delete reason
  ipc/contract.ts                    # accounts
src/
  pages/AccountsPage.tsx             # new: Accounts → Accounts
  pages/accounts.ts                  # new: account option, type and status names, the Multi-currency option
  pages/AccountLabel.tsx             # new: an account as the Balances table and the dropdowns show it
  pages/BalancesPage.tsx             # account field, Account column, Account Type and Accounts filters
  components/base/MultiSelect.tsx    # an option takes a description, as an option of SearchSelect does
  components/data/types.ts, pages/data/useDataPage.ts             # a column can be hidden until the user shows it
  components/data/types.ts, pages/data/DataPage.tsx                # a column can export several columns
  components/base/FormLayout.tsx, components/data/form.ts, RecordDialog.tsx   # a field can set its width in a row
  layout/menu.ts                     # Accounts: Balances, Accounts, Banks & Brokers
```

No new domain folder.

## Boundaries

- [electron/README.md](../../electron/README.md): the institution and account columns of a balance come from the
  view; lookups across services go through `ForeignIdField`; services are wired only in `createServices`.
- Accounts ship neither in the migration nor as a seed: the user adds them, or a balance import does.
- [src/README.md](../../src/README.md): pages are described by a `DataPageConfig`; changed base components are shown
  in the gallery.
- user-interface.md: 1.6 Icon Reference, the menu, 5.7 Balances, and a new card for Accounts.
