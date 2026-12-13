# Design: Other Side Accounts

Status: Approved (2026-12-13)

Version 0.85.0.

## Problem

A P2P payment on a bank statement is a transfer to a crypto exchange, and a cash withdrawal is a transfer to Cash, but
the other side has no transaction, so the transfer is matched to a wrong one or to none. This release lets a step of a
statement format write the other side on an account of Cash or of a crypto exchange, so both sides come from one row
and are matched by it.

## Terms

| Term               | Meaning                                                                                         |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| Own account        | an account of the institution of the import                                                     |
| Other side account | an account of another institution whose kind is `cash` or `exchange`, set by a step of a format |

## How it works

A bank format has two steps that take the same rows:

| Step            | Account         | Amount rule | Row `-20000 UAH` becomes     |
| --------------- | --------------- | ----------- | ---------------------------- |
| Transactions    | of the file     | As is       | `-20000 UAH` on the bank     |
| P2P to exchange | Exchange · Main | Invert      | `+20000 UAH` on the exchange |

The file of P2P orders of the exchange has the purchase of the coin, `-20000 UAH` with the asset. It is another
operation than the money received, so the two files never hold the same transaction and the account returns to 0. The
money received or sent is written only by the statement of the bank: a format of the exchange has no step for it.

## Public interface

No service method, parameter, or IPC call is added. What changes:

### `TransactionService.importStatement`

- The account a step sets (`account_id`) is an own account or an other side account. Any other account rejects the
  import with the issue `account_id`:
  `Account must be of the institution, Cash, or a crypto exchange`.
- The account of the file, the card of the file, card numbers, and account numbers name own accounts only, with the
  messages of today.
- Currency, duplicates, the failed rows, and the counts of an other side account follow the rules of an own one.
- An account an import has rows of gets a statement with the period of the import, also an other side account: the
  transaction keeps its history and its file row, and deleting the import deletes both sides.

### `StatementFormatService`

- `create` and `update` accept an other side account in a step; another account is refused with
  `Step "P2P to exchange": Account must be of the institution, Cash, or a crypto exchange`. The account of the format
  itself stays an own account, with `Account is not of the institution`.
- A formats file names an other side account with its institution, an own one as today:

```json
{ "name": "Transactions", "fixed": { "account_id": "Main 47••••3344" } }
{ "name": "P2P to exchange", "fixed": { "account_id": "Binance - Main" } }
```

- The import of a formats file looks for the name among the own accounts first, then among the accounts of Cash and of
  the crypto exchanges by `Institution - Name`. One not found, or found twice, fails with
  `Account "Binance - Main" is not found`.

### `BalanceCheckService`

- `list`, `details`, and `export` read only the statements of an account whose import is of the institution of the
  account. A statement that only wrote other sides gives no coverage, no start of the account, and no last day of a
  closed account.
- Balances do not change: an other side is money on its account.

| Exchange, year 2026                            | Coverage  |
| ---------------------------------------------- | --------- |
| only other sides of a bank file, January-March | `None`    |
| the same and own statements for the whole year | `Covered` |

### Built-in rules: several transactions of one row

For Opposite side of transfer and Opposite side of cash transfer:

- Two transactions that are the only ones of their row are one transfer, whatever their amounts, as today.
- In a row that gave more, the sides of a transaction are those of the row with the opposite sign on another account.
  The fee and the tax of the row are no sides: a transaction that Commission of transaction or Tax withheld of income
  matches to another one of the row by its own amount limit.
- The fee and the tax of a row take no part in either rule of transfers outside the row too: they have no target of a
  transfer and are no target of another transaction, and the pairs by the time, the only possible pair, and the pairs
  by the place do not count them. A fee of another row or of another file is matched as any transaction, so it is a
  Conflict with an equal transfer.
- The deviation of a side is the difference of the two amounts, in percent of the amount sent. An amount one side
  names for the other counts as equal; another currency is compared by the stored rate of the date of the money in.
  The allowed deviation is the close percent of the rule, 3 by default.

| Sides of the row                 | Proposal                                        |
| -------------------------------- | ----------------------------------------------- |
| one within the allowed deviation | that one, Sure                                  |
| several within it                | Choice of those, the closest amount first       |
| none within it, several sides    | Choice of all of them, the closest amount first |
| none within it, one side         | that one, Suggestion                            |

- A pair is Sure only when each of the two is the only one within the allowed deviation for the other. Both are then
  taken: neither is offered to another transaction, of the row or not.
- A side without a rate to compare by is outside the allowed deviation and comes last. Sides of an equal deviation
  keep the order they were stored in.
- Each of the two rules compares the sides among its own pairs, as today: a side on Cash is of the rule of cash. A Sure
  side of one rule hides a Suggestion of the other, and sides of both that count are a Conflict.
- While a row gives a transaction a side, no transaction outside the row is a target of it.
- The line of the reason is `Same row of the statement`, and
  `Same row of the statement, amount differs by 12%` when the amounts differ.

| Row gave                                                         | Bank `-1000`                        |
| ---------------------------------------------------------------- | ----------------------------------- |
| bank `-1000`, Cash `+1000`                                       | Cash `+1000`, Sure                  |
| bank `-1000` with a commission of `10`, bank `-10`, Cash `+1000` | Cash `+1000`, Sure                  |
| bank `-1000`, Binance `+985`, OKX `+700`                         | Binance `+985`, Sure                |
| bank `-1000`, Binance `+990`, OKX `+1000`                        | Choice: OKX `+1000`, Binance `+990` |
| bank `-1000`, Binance `+600`, OKX `+800`                         | Choice: OKX `+800`, Binance `+600`  |

For Commission of transaction:

- Money out of the same row, not above the close percent of the rule (10 by default) of an operation of the same
  account and currency, is its commission: a Suggestion, also when the rule has no condition. One that equals the
  commission kept on the operation stays Sure and hides the others.
- With several operations of the row it passes for, the proposal is a Choice of them in the order they were stored in.
- Transactions of other rows still need a condition for a close match.

| Row gave                                            | Proposal of the small one               |
| --------------------------------------------------- | --------------------------------------- |
| bank `-1000` with a commission of `10`, bank `-10`  | Commission of the operation, Sure       |
| bank `-1000` without a commission kept, bank `-10`  | Commission of the operation, Suggestion |
| bank `-1000` without a commission kept, bank `-150` | none                                    |

Tax withheld of income keeps its limit for transactions of one row: a tax is not above the income of the same asset.

The percents are the values of the built-in rules, changed on Classification Rules. The fee and the tax of a row are
told by these limits also while their rule is disabled: a disabled rule proposes nothing, but its fee is still no side
of a transfer, in the row or outside it. A change of the close percent of Commission of transaction works out the proposals of both rules of
transfers again.

### Renderer

- **Set a value** of Account in Map of a step, in the wizard and in the format editor, lists the own accounts first,
  then the accounts of Cash and of the crypto exchanges. Every option already shows its institution.
- The Account of the file on Format lists own accounts only.
- The list of steps names an other side account with its institution: `Binance - Main`.
- When another institution is picked on Format, an other side account of a step stays; an account of the institution
  left goes empty, as today.

## Data model

No table, column, or migration. Whether a statement is of an other side follows from two stored values: the
institution of its import and the institution of its account. An account with related records cannot change its
institution, so the answer does not change later.

## Module shape

- `electron/services/institutions.ts`: the one rule of which kinds an other side may be on (`cash`, `exchange`), and
  its use by the three services below.
- `electron/services/transactions.ts`: the check of the account a step sets.
- `electron/services/statement-formats.ts`: the check of a step, and the names in a formats file.
- `electron/services/balance-checks.ts`: the statements of an account that count.
- `electron/services/built-in-rules.ts`: the sides of a row and their deviation.
- `electron/services/proposals.ts`: the order of the options of a Choice of one row, and the proposals worked out
  again after a change of the close percent of a commission.
- `src/pages/TransactionsPage.tsx`: the accounts Map offers.

No new domain.

## Architecture map

None.

## Boundaries

- Services validate and the renderer only narrows the choice: the rule of the kinds is enforced in
  `importStatement` and in the format, not in the list of options.
- A bank or a broker is never an other side account: its own statement holds its side of a transfer, so a second one
  would be a duplicate.
- No account is created by an import.

## Statements imported before

A row of a statement imported again is a duplicate and gets no file row of the new import, so its other side is not
paired by the row. Such a statement is deleted on Statements and imported again with the new step.
