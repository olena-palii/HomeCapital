# Design — Record Accounts

Status: Approved (2026-11-28)

## Problem

Expenses, incomes, taxes, commissions, and dividends do not say which account the money left or reached, so a
statement of one card cannot be told from another, and a refund or a fee is offered records of any account. The user
needs an optional account on these five tables, as balances and transfers have one.

## Terms

The **five tables** are Expenses, Incomes, Taxes, Commissions, and Dividends. A record without an account has the
account **Unknown**: stored as empty, shown and filtered as Unknown.

## Public interface

### The account of a record

`ExpenseService`, `IncomeService`, `TaxService`, `CommissionService`, `DividendService`:

- `create`, `update`, `batchUpdate`, `import` take `account_id`, optional. An empty value in `update` and
  `batchUpdate` clears it.
- A closed account is taken as an active one. A crypto account is rejected under `account_id` with
  `Expenses are not kept for crypto accounts`, with the name of the table.
- A record on an account with a currency is in that currency, by the rules and the messages of Balances:
  `UAH Account is selected` under the currency, and in `update` also `UAH Original Currency must be set` under the
  account. A multi-currency account takes any currency.
- `batchUpdate` never changes a currency the update does not name. A selected record that the update would leave
  in another currency than its account is skipped whole: an account with a currency set on records of other
  currencies, or a currency set on records whose accounts have another one. The others are changed, and the answer
  counts the skipped ones in `otherCurrency`. Cash - Wallet (UAH) set on 250 UAH, 85 UAH, and 20 EUR changes two
  records and skips one.
- `list` gives every row the columns of its account that Balances gives (`institution_*` of the account,
  `account_name`, `account_type`, `last_four`, `account_currency`, `account_status`), none for Unknown.
- Filters: `account_id?: (number | null)[]`, where `null` is Unknown; `account_type?: AccountType[]`; and
  `institution_id?: number[]` on Expenses, Incomes, and Taxes. Commissions and Dividends keep the institution and
  broker filters they have: with an account these are the institution of the account.
- `options('account_id')` gives the accounts of every record of the table, each once.
- Sorting by `account_id` orders as Balances: institution name, account name, last four digits; Unknown first.
- Search also matches the name of the institution, the name of the account, and its last four digits.

### Commissions

- With an account, the institution of a commission is the institution of the account. A different `institution_id`
  sent with it is rejected with `Institution must be the institution of the account`.
- With an account, the types ATM, Banking, and Unknown take an account of any institution. The type Broker takes
  only an account of a broker: otherwise `Institution must be a broker`, also when the type of a stored commission
  is changed to Broker.
- Without an account, the rules of the institution by type stay as they are.
- A commission that loses its account keeps its institution when the rule of its type takes it, and loses it
  otherwise.
- Investment stays as it is: always set for Broker, as sent for the other types.

### Dividends

- The broker stays required. With an account and no broker sent, `create` takes the broker of the account.
- The account is an account of the broker of the dividend: otherwise it is rejected under `account_id` with
  `Account must be an account of the broker`. This also rejects a change of the broker that leaves the account of
  another one, alone or in a batch, unless the same call sets or clears the account.

### Files

Export and the export of all data:

- Expenses, Incomes, Taxes: columns `institution`, `account_type`, `account`, `last_four`, written as Balances
  writes them, empty for Unknown.
- Commissions: `account_type`, `account`, `last_four` next to the `institution` column it has.
- Dividends: `account_type`, `account`, `last_four` next to the `broker` column it has.

Import and the import of all data:

- Expenses, Incomes, Taxes: a row that gives none of the four parts is imported with the account Unknown. A row
  that gives any is looked up by `AccountService.lookup`; a row whose account is not found, or that matches several,
  fails with the reason of the lookup.
- Commissions and Dividends: the account is looked up only when the row gives `account` or `last_four`; the lookup
  then also reads the institution or broker and `account_type` of the row. A row with the institution or broker
  alone is imported as today, with the account Unknown.
- A row in another currency than its account, or on a crypto account, fails with the reason above.
- Duplicates: a row that names an account is the same as a stored record with that account and the other values of
  the rule of the table. A row that names none is the same as a stored record with those values on any account.
- An import adds no accounts and no institutions.

### Accounts

`AccountService`:

- `relations(id)` also counts the records of the five tables with their original currencies, after balances and
  transfers, in the order expenses, incomes, taxes, commissions, dividends.
- An account that a record of the five tables points at cannot be deleted, with the reason it has.
- An account does not take a currency while a record of the five tables on it is in another one, with the reason
  it has (`Account has records in other currencies`).
- The institution of an account with related records does not change: `update` and `batchUpdate` reject it under
  `institution_id` with `Accounts with related records cannot change the institution`, by the check that keeps such
  an account from being deleted. An account nothing points at moves to another institution as today.
- The related records and their currencies of every table come from `relations`, by the foreign keys of the
  tables. `setBalancesSource` is gone, and `setTransfersSource` gives only the number of transfers.

### Refunds

`RefundService`:

- `candidates` — without a search, when the refund has an account, a candidate is on that account or Unknown. With
  a search, the matching records of any account are candidates. A refund of Unknown is offered the records of any
  account.
- `link` — takes a refund and an original of any accounts. When one of the two is Unknown, it takes the account of
  the other; when both are Unknown, or they have two different accounts, nothing changes. When the record cannot
  take that account (its currency, its broker, its type), the link is made and the record stays Unknown.
- The account is copied once, on linking. It is not mirrored: afterwards either record takes any account and the
  link stays.
- A refund of a commission with an account has the institution of its account, and a reversal of a dividend with an
  account the broker of its account: the institution and the broker are mirrored only for a refund without an
  account.

### Fees

`FeeService`:

- `candidates` and `records`, for commissions and for taxes, without a search: a fee with an account is offered
  to, and offered, the incomes and dividends on that account or Unknown, the transfers with that account on either
  side, and every investment. A fee of Unknown, and a record of Unknown, are not limited. With a search, the
  account limits nothing.
- `link` stays as it is: any fee goes with any record, and no account is changed.

### Pages

Expenses, Incomes, Taxes, Commissions, Dividends:

- Add and Edit: the field Account is the first one, before the date, the amount, and the currency. Its list has
  Unknown, then the active accounts, then the closed ones, the accounts of Cash first in each group, and no crypto
  accounts. The account is chosen by hand: Add opens with the field empty, with the placeholder
  `Select account...`, and a record is not saved while it is empty, with `Account is required` under the field;
  Unknown is one of the choices. The backend still takes a record without an account. Edit of a record without an
  account shows Unknown. In Add an account with a currency
  sets the Original Currency.
- Commissions: the form and Bulk Update have no Institution field. The Type list has no Broker while the account is
  not one of a broker; picking such an account on a Broker commission sets the type to Unknown. With the account
  Unknown every type is offered. The Investment checkbox is checked and disabled for Broker; for any other type it
  starts unchecked and is set by hand, and a commission that stops being Broker, by its type or by its account,
  gets it unchecked.
- Dividends: the form starts with Broker, required, then Account, optional. The Account list has Unknown and the
  accounts of the picked broker only; picking another broker empties the account, which is chosen again.
- Table: a column Account after Date (after Date and Year on Taxes) and before the amounts, sortable, showing the
  account as Balances shows it, or Unknown.
- Filters: Account with Unknown among its values, Institution, and Account Type, as on Balances. Commissions and
  Dividends keep their Institution and Broker filters in place of a second Institution filter.
- Details: Account in the list of fields, in the order of the dialog.
- Bulk Update: Account, with Unknown to clear it. When records were skipped for their currency, Cannot Update
  says after the update how many were not changed and why. On Dividends its list has the accounts of the broker the update
  sets, or else of the broker all selected dividends share.

## Data model

Migration `0023_record_accounts.sql`, the one migration of the release:

| table                                          | column       | type    | notes                               |
| ---------------------------------------------- | ------------ | ------- | ----------------------------------- |
| `expenses`, `incomes`, `taxes`, `commissions`, | `account_id` | INTEGER | nullable, references `accounts.id`; |
| `dividends`                                    |              |         | no `ON DELETE`, so a delete is kept |

The five `<source>_list` views are rebuilt with the column. `commissions.institution_id` and `dividends.broker_id`
stay as they are.

## Module shape

- `electron/services/record-accounts.ts` (new) — what the services with an account share: the optional account
  field, the crypto and currency rules, the list columns, the filters, the sort, the search, the file columns, and
  the lookup of an import row. `BalanceService` takes the same parts from it, with its behavior unchanged.
- `electron/services/expenses.ts`, `incomes.ts`, `taxes.ts`, `commissions.ts`, `dividends.ts` — the account field,
  the duplicate rule, and for the last two the rules of the institution and the broker.
- `electron/services/core/converted.ts` — the duplicate rule with a value that counts only when the row gives it.
- `electron/services/accounts.ts` — the currency rule and the institution rule read `relations`.
- `electron/db/query.ts` — a `rank` sort with `nulls` places the rows without a value first or last.
- `electron/services/refunds.ts`, `fees.ts` — the account in the candidates; the copy and the check in `link`.
- `electron/services/data-transfer.ts` — no change of its own: the files of the tables carry the columns.
- `src/pages/data/records.tsx` — `account` of a record page gives it the field, the column, the filters, the
  details line, and the Bulk Update field; `src/pages/accountFilters.tsx`, `accountOption.tsx`, `accountImport.tsx`
  are reused from Balances. `CommissionsPage.tsx` and `DividendsPage.tsx` hold their own rules of the form.

No new domain folder.

## Boundaries

- `electron/README.md`: fields only describe a value; the lookups of an account (the id check, the label, the row
  of an import) stay in services. Services never touch SQL; the account columns of a list come from
  `AccountService.choices`, as in Balances.
- `DrizzleRepository.delete` keeps an account a foreign key without `ON DELETE` references; the five new keys join
  that rule with no code of their own.
- `AccountService` never knows the record services: they register as sources in `createServices`.
- A refund holds the link and the mirrored values; the account is not one of them. `RefundService` still writes no
  row itself: the copy of an account goes through `update` of the service of the table.
- A fee and a record keep their own accounts; `FeeService` only reads them.
- New rule: a commission with an account takes its institution from it, and a dividend takes an account of its
  broker only. Both are enforced in the services, for create, update, batch update, and import.
- One migration per release.
