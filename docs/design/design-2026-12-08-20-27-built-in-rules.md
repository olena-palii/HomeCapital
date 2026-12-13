# Design: Built-in Rules

Status: Approved (2026-12-09)

## Problem

The rules of the user read one transaction. Four kinds of transaction are known only by another one: the other
side of a transfer between own accounts or currencies, a refund of an earlier purchase, a fee of an operation, and
a tax withheld from an income. Today each is made by hand: two sides of a transfer are made apart and merged on
Transfers, a refund, a commission, and a tax are linked on their pages. The app needs to find the other
transaction, propose the linked record, and make it with one Approve. No link is made by hand, and the proposal a
transaction has on Pending stays the same after another transaction is approved.

## Examples

Built-in rules, as a new database has them:

| Name                      | Exact match, Sure                                                                         | Close match, Suggestion            | Priority |
| ------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------- | -------- |
| Opposite side of transfer | the same amount, or the amount the other side names, within 2 days                        | within 10 days, amount within 3%   | 80       |
| Refund of operation       | the amount of the purchase, within 30 days                                                | not above it, within 90 days       | 80       |
| Commission of transaction | the commission kept on the operation, of the same row of the statement or of the same day | within 0 days, not above 10% of it | 80       |
| Tax withheld of income    | the same asset, within 0 days                                                             | the same asset, within 3 days      | 80       |

Pending transactions:

| Transaction                                                                                                        | Other transaction                                                                            | Proposal                          | Level       |
| ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- | --------------------------------- | ----------- |
| Monobank `-500.00 UAH`, 3 Mar                                                                                      | Privat `+500.00 UAH`, 4 Mar, pending                                                         | Transfer to Privat card           | Sure        |
| Privat `+500.00 UAH`, 4 Mar                                                                                        | Monobank `-500.00 UAH`, 3 Mar, pending                                                       | Transfer from Monobank Black      | Sure        |
| Revolut `-100.00 EUR`, 3 Mar, counterparty amount `2 480.00 CZK`                                                   | Revolut `+2 480.00 CZK`, 3 Mar, the same account                                             | Transfer to Revolut               | Sure        |
| Monobank `-100.00 EUR`, 3 Mar                                                                                      | Revolut `+2 480.00 CZK`, 9 Mar, pending                                                      | Transfer to Revolut CZK           | Suggestion  |
| Monobank `-100.00 EUR` `Exchange`, 3 Mar, with a rule of the user `Exchanges`: Transfer, Sure                      | Revolut `+2 480.00 CZK`, 9 Mar                                                               | Transfer to Revolut CZK           | Sure        |
| Monobank `-200.00 EUR`, 5 Mar                                                                                      | Privat `+200.00 EUR` on 5 Mar and Revolut `+200.00 EUR` on 5 Mar                             | 2 options                         | Choice      |
| Monobank `-200.00 EUR`, 5 Mar, the first of two                                                                    | two of Privat `+200.00 EUR` on 5 Mar                                                         | Transfer to Privat card           | Sure        |
| Monobank `-3 000.00 UAH` `ATM`, 6 Mar, with a rule of the user `Cash`: Transfer · ATM, Sure                        | none                                                                                         | Transfer · ATM                    | Sure        |
| Privat `+45.00 UAH` `SILPO 123`, 10 Mar                                                                            | Privat `-45.00 UAH` `SILPO 123`, 2 Mar, Expense Groceries                                    | Refund of Expense · Groceries     | Sure        |
| Monobank `+5.00 EUR` `Cancellation. SPOTIFY`, 12 Mar                                                               | Monobank `-5.00 EUR` `SPOTIFY`, 10 Mar, pending, proposal Expense · Subscriptions, Sure      | Refund of Expense · Subscriptions | Sure        |
| Privat `+12.00 UAH` `SILPO 123`, 20 Apr                                                                            | the same purchase of `45.00`                                                                 | Refund of Expense · Groceries     | Suggestion  |
| XTB `-2.00 USD` `Trade fee`, 7 Mar                                                                                 | XTB `-1 000.00 USD`, 7 Mar, commission `2.00`, the same row, pending without a Sure proposal | Commission of operation, 7 Mar    | Sure        |
| XTB `-2.00 USD` `Trade fee`, 7 Mar                                                                                 | the same, approved as an Investment                                                          | Commission of Investment          | Sure        |
| XTB `-2.00 USD` `Trade fee`, 7 Mar, with a rule of the user `Trade fees`: Commission · broker, Sure, at priority 0 | the same, approved as an Investment                                                          | Commission · broker of Investment | Sure        |
| XTB `-1.50 USD` `Tax`, asset `AAPL`, 8 Mar                                                                         | XTB `+10.00 USD`, asset `AAPL`, 8 Mar, pending, proposal Dividend, Sure                      | Tax of Dividend                   | Sure        |
| XTB `-1.50 USD` `Tax`, asset `AAPL`, 8 Mar, with a rule of the user `Dividend tax`: Tax · tax, dividends, Sure     | XTB `+10.00 USD`, asset `AAPL`, 8 Mar, approved as a Dividend                                | Tax · tax, dividends of Dividend  | Sure        |
| Monobank `-500.00 UAH` `Transfer`, 3 Mar, with a rule of the user `Transfers out`: Expense · Other, at priority 90 | Privat `+500.00 UAH`                                                                         | Expense · Other                   | by the rule |
| IBKR `-4.00 USD` `Fee`, with a rule of the user `Broker fees`: Commission, Sure, at priority 50                    | Privat `+113.00 UAH`, close by the rate                                                      | Commission                        | Sure        |

## Public interface

### Built-in rule

A built-in rule is a rule of the list of rules with a fixed name and a fixed result. It is never added and never
deleted.

`RuleDto` gains:

| Field         | Type                                                        | Note                                                                      |
| ------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------- |
| kind          | `custom`, `transfer`, `cash`, `refund`, `commission`, `tax` | set by the app; `custom` for a rule of the user                           |
| exact_days    | whole number, 0 or more                                     | `transfer`, `cash`, `refund`, `tax`                                       |
| close_days    | whole number, 0 or more                                     | `transfer`, `cash`, `refund`, `commission`, `tax`; not below `exact_days` |
| close_percent | whole number, 0 to 100                                      | `transfer`, `cash`, `commission`                                          |

- A built-in rule has `enabled`, `priority` (80 by default, 70 for Refund of operation), its limits, and optional conditions. It has no results
  and no level of its own: an exact match is Sure, a close match a Suggestion, but for a close match of a transfer
  on a named account, which is Sure; so the dialog and the details of the two rules of transfers name no level next
  to their matches. Tax withheld of income has limits of
  days and no percent.
- The conditions of a built-in rule narrow the transactions it proposes for. Those of Opposite side of transfer are
  checked on both transactions: a transaction they do not fit gets no proposal of the rule and is no target of it.
  Those of Opposite side of cash transfer are checked the same way on a transaction of a bank, and never on a
  transaction of a place of cash, which no bank wrote. Those of the other built-in rules are checked on the pending
  transaction, never on the other one. A built-in rule without a condition looks at every transaction.
- `update` of a built-in rule takes `enabled`, `priority`, the limits, and `conditions`. A name, a result, or a
  level sent fails: `A built-in rule keeps its name and its result`. A limit of a custom rule is not kept.
- `Close days cannot be below exact days`; a limit that is not a whole number of its range fails on its field.
- `create` never makes a built-in rule. `delete` of one fails: `Built-in rule "Refund of operation" cannot be
deleted`; `batchDelete` skips the built-in rules and answers how many.
- A rule of the user cannot take the name of a built-in rule, by the rule of unique names.
- A rules file holds the built-in rules with the rules of the user. `exportFile` writes each with its `kind`,
  `enabled`, `priority`, limits, and conditions, and no results and no level:

  ```json
  {
    "name": "Opposite side of transfer",
    "kind": "transfer",
    "enabled": true,
    "priority": 80,
    "exact_days": 2,
    "close_days": 10,
    "close_percent": 3,
    "conditions": []
  }
  ```

- `importFile` finds the stored built-in rule by the `kind` of the rule of the file, and checks it as `update`
  does. One equal to the stored rule is a duplicate. One that differs is named in the question with the rules of
  the user whose names are stored, and nothing of the file is stored until the user chooses Replace; then its
  `enabled`, priority, limits, and conditions replace the stored ones.
- A rule of a file with a `kind` that is not known, a built-in `kind` twice, a built-in rule with another name
  than its own, with a result, or with a level, fails with its place in the file, and the other rules are stored.
  A rule of the file without a `kind` is a rule of the user.
- A file without a built-in rule leaves the stored one as it is: the import never adds and never deletes one.
- Export All writes them in `rules.json`. Import All replaces the stored built-in rules by those of the file
  without asking, since a built-in rule is always stored; the rules of the user are imported as before.
- Remove All Data deletes the rules of the user and gives the built-in rules their first values.
- `list` gains the filter `kind` (`builtin`, `custom`); the built-in rules come first in the default order. Their
  `result` is `Transfer to it`, `Refund linked`, `Commission linked`, `Tax linked`, their level `By match`, and
  their `pending` and `conflicts` are counted as for any rule.

### Negative number operators

- A condition takes three more number operators, on a text field and a number field: `is less or equal`,
  `is greater or equal`, and `is not between`, offered after `between`.
- `is less or equal` and `is greater or equal` fit the value itself; `is not between` fits a number below its smaller
  value or above its larger one, and takes the smaller value first.
- As every negative operator, they fit a transaction without the value and text that is not a number:
  `Bank Category is not between 4000 and 4999` fits `Groceries`.

### A rule of the user that gives a transfer

A result of a rule of the user can be a transfer: the table `transfers` with a type, `transfer` or `atm`.

- The result is one side of a transfer: the outgoing side when the amount of the transaction is below zero, the
  incoming side otherwise, as New record makes it. Its label is `Transfer` or `Transfer · ATM`.
- Approve makes the side through `TransactionLinkService.create`, and the transaction is Approved. The other
  side, when its statement comes, finds this one as a target and is merged into it.
- The rule says what the transaction is, and Opposite side of transfer says with whom: see
  [Proposal](#proposal). A result Commission and a result Tax take the target of Commission of transaction and of
  Tax withheld of income the same way.
- A rules file reads and writes the result as any other. The filter by result of the list of rules gains Transfer.

### The dates of a transfer

A transfer can be received 1 day before it was sent, by the dates of its two sides, and never earlier.

- `TransferService` rejects an earlier received date with
  `Received date cannot be more than 1 day before the sent date`, when adding, changing, batch updating, importing,
  and in Merge.
- The candidates of [Merge](../transfers.md#merge-and-split) of a transfer with only an outgoing side are received
  from 1 day before its sent date to 10 days after it; those of a transfer with only an incoming side are sent from
  10 days before its received date to 1 day after it. A search text lifts the limit of 10 days and keeps the limit
  of 1 day.

### What a built-in rule finds

Each rule looks for a **target**: another transaction. A candidate of a built-in rule is a transaction, the rule,
the target, and the level. Common to the five:

- a transaction of amount `0` is never a target and gets no candidate;
- an ignored transaction keeps its candidates and stays a candidate target, as a transaction of any status does: it
  has no proposal, and as a target it does not count;
- a rule keeps the exact and the close targets of a transaction; while an exact target counts, the close ones of
  the rule do not;
- Opposite side of transfer and Refund of operation count days between the dates (`date`) of the two transactions,
  Commission of transaction and Tax withheld of income compare the bank dates (`bank_date`);
- amounts are compared without their sign, at two decimals.

**Opposite side of transfer.** The target is a transaction of the other sign, on another account, or on the same
account in another currency.

**Opposite side of cash transfer** (`cash`) finds by the same rules, with its own priority, limits, and conditions.
The two split the pairs and never find the same one: a pair with a side on an account of an institution of the kind
`cash` is of Opposite side of cash transfer, a withdrawal, a deposit, or an exchange of cash; every other pair is of
Opposite side of transfer. A user who knows a transaction is a withdrawal leaves it out of Opposite side of transfer
by a condition and it still finds its cash. Everywhere a proposal is worked out the two are one kind: a result
Transfer of a rule of the user takes the targets of both, and a match of either is linked as a transfer, whose type
follows the rule of Merge.

- The same row: two transactions of the other sign that two steps read from one row of one file, a withdrawal and
  its cash, are the two sides of one transfer of cash. Each is an exact target of the other, marked as of the same
  row, whatever their dates, amounts, and currencies, and the only target `built-in-rules.ts` keeps for either.
  The row is compared within the import of the file: the statements of its accounts differ, their import is one.
- In `base_candidates`, while both sides are free, a candidate of the same row is never contested, and no other
  candidate of the rule counts that has one of the two as its transaction or its target. Once one side is ignored
  or takes another record, the other is found as any transaction is.

| Match | Date                                            | Amount                                                                                |
| ----- | ----------------------------------------------- | ------------------------------------------------------------------------------------- |
| exact | money in from 0 to `exact_days` after money out | the same, in one currency; in two currencies, the amount one side names for the other |
| close | money in from 0 to `close_days` after money out | received within `close_percent` of sent, never above it in one currency               |

- A day back: when one of the two transactions has a time (`time`) and the other has none, money in dated 1 day
  before the money out is within the limits of days, as money in of the same day is. A date without a time is the
  day of the bank, and a date with a time is the day in UTC, so the two can be a day apart for one moment.
- One side names the amount of the other when its `bank_counterparty_amount` and currency, or its
  `bank_original_amount` and currency, are the amount without its sign and the currency of the other side.
- One institution: when the accounts of the two transactions are of one institution, `exact_days` and `close_days`
  count as 1 at most. Money moved inside an institution arrives within a day, so money in dated later is another
  operation and no target, exact or close.
- A named account: a `bank_counterparty_account` that equals the `account_number` or the `iban` of an own account,
  both by their number key: without spaces, the part after `/`, and the case. A transaction that names an account has targets only on that
  account, and is a target only of the transactions of it; several accounts of one number all count. With no
  target there the transaction has no candidate of the rule. A masked number and the number of no own account name
  nothing.
- A close target of a pair in which one side names the account of the other is an exact one, Sure, while it is the
  only target of the transaction on that account, exact or close; its line is `Account named, amount within 3%, 5
days later`.
- An amount in another currency is compared in the currency of the money out, by the stored rate of the date of the
  money in; without a stored rate the pair is not a close match. These are the rules of the candidates of
  [Merge](../transfers.md#merge-and-split).
- The time: among the exact targets of a transaction, by the same amount or by the amount a side names, the time
  pairs it with one. Both have a moment, `utc_datetime`, so two time zones and a pair over midnight compare as they
  happened; the two moments are 120 seconds apart at most; and seen from each of the two, the next nearest exact
  target with a moment is 30 seconds or more further than the other. The two keep each other as their only exact
  target, and every other transaction loses its exact pairs with them. An exact target without a moment takes no
  part: it neither is paired nor stops a pair. Neither does a transaction that has its other side by the row of a
  file, in the time, in the only possible pair, and in the place. The pairs are found in one pass, from the pairs before any is
  taken: a pair lost to them makes no new pair by the time. Close targets, and a close target that a named account
  makes Sure, are not changed by the time.
- The only possible pair, after the time: a transaction with two or more exact targets left, exactly one of which
  has the transaction as its only exact target left, takes that one. Money that passes through an account on one
  day is told apart by it: the money received on the middle account can only come from the first payment. The two
  keep each other as their only exact target, and the other targets of the transaction lose their pair with it.
  With two such targets, or with none, nothing is taken: two payments that both can only go to one received
  amount stay contested. It is found in one pass, from what the time left: a pair lost to it makes no new one.
- Equal transfers: transactions of one account, one date, one amount, and one currency. When the exact targets of
  a transaction left by the time and the only possible pair are equal transfers, it keeps one of them, the one at its own place: the first of
  the equal transactions of its side goes with the first of the other side, the second with the second, by the bank
  time and then by the order they were stored, whatever their status; the place is counted among the transactions
  that neither of the two gave another side. A transaction with no target at its place keeps none of them. Targets that are not equal,
  on two accounts or two dates, all stay.
- The target counts while it is pending without records, or approved with one record, a side of a transfer that has
  no other side.
- A contested target: an exact target that another transaction also has as an exact target of the rule, while that
  other transaction could itself be a target, pending without records or a transfer of one side. Two payments of
  `200.00 EUR` from two accounts on one day both name the one `+200.00 EUR` received. A match with a contested
  target is a Suggestion, never Sure, so no batch joins a pair the app cannot tell from another; the received side
  has both as a Choice. It still hides the close targets of the rule. A pair of the time, an only possible pair,
  and equal transfers are not contested: each keeps its one target.

**Refund of operation.** The transaction is money in; the target is an earlier transaction of money out on the same
account, in the same currency, with a like description.

| Match | Date                            | Amount                     |
| ----- | ------------------------------- | -------------------------- |
| exact | from 0 to `exact_days` after it | the amount of the purchase |
| close | from 0 to `close_days` after it | not above it               |

- A like description: the same counterparty when both transactions have one; else the same description, or one
  description inside the other when the shorter one has 4 characters or more. Both are compared ignoring case and
  the spaces around them: `Cancellation. SPOTIFY` is like `SPOTIFY`.
- The target fits with one record, an expense that is not a refund and whose remainder is not below the amount of
  the transaction. The remainder is the amount of the expense less the refunds in its currency already linked to
  it, as for the [candidates of a refund](../refunds.md#candidates): a purchase of `45.00` with a refund of
  `45.00` is no target of another refund, and with a refund of `12.00` it is one for `33.00` and not for `40.00`.

**Commission of transaction.** The transaction is money out; the target is another transaction on the same
account.

| Match | Date                                   | Amount                                                      |
| ----- | -------------------------------------- | ----------------------------------------------------------- |
| exact | the same row of the same statement     | equal to the commission kept on the target, in its currency |
| exact | the same bank date                     | equal to the commission kept on the target, in its currency |
| close | within `close_days` before or after it | not above `close_percent` of the amount of the target       |

- While a target of the same row counts, it is the only target of the rule for the transaction, also when it is
  uncertain and another target is certain.
- The commission kept on the target is its `bank_commission_amount`, in its `bank_commission_currency`, or in the
  currency of the target when the file gave none.
- A close match is looked for only when the rule has a condition: without one, any small payment next to a large
  one would be proposed as its fee.
- The target fits with exactly one record of the tables a fee is linked to: an income, a side of a transfer, an
  investment, a crypto investment, or a dividend.

**Tax withheld of income.** The transaction is money out; the target is a transaction of money in on the same
account, with the same asset (`bank_asset`), of an amount not below it in the same currency. A transaction without
an asset gets no candidate.

| Match | Date                                   |
| ----- | -------------------------------------- |
| exact | the same row of the same statement     |
| exact | within `exact_days` before or after it |
| close | within `close_days` before or after it |

- While a target of the same row counts, it is the only target of the rule for the transaction, also when it is
  uncertain and another target is certain.

- The first limits are 0 and 3 days: the tax of the same bank date is an exact match, one of up to 3 days apart a
  close one. A broker that books the tax a day after the income is covered by `exact_days` of 1.

- The target fits with exactly one record, a dividend or an income.

**A target that counts.** For a refund, a commission, and a tax, the target counts:

- while it is approved and fits;
- while it is pending without records and its own proposal is Sure with one match of a table that fits;
- while it is pending without records and its own proposal is not Sure: a Suggestion, a Choice, a Conflict, or
  none.

A pending target whose own proposal is Sure for a record that does not fit, and an approved one that does not fit,
does not count.

A certain target hides the uncertain ones. A target is certain while it is approved and fits, or pending with a Sure
proposal of a table that fits; it is uncertain while its own proposal is not Sure. While a rule has a certain
target for a transaction, its uncertain targets for that transaction do not count: a tax of `AAPL` next to a
dividend with a Sure proposal and a sale of `AAPL` nobody classified yet is `Tax of Dividend`, not `2 options`. Two
uncertain targets stay a Choice. This is checked after a target of the same row hides the others of Commission of
transaction and of Tax withheld of income, and before an exact target hides the close ones. The own proposal of a target is the one the rules of the user and Opposite side of transfer give
it: its candidates of the three other built-in rules are not read for this.

A candidate whose target does not count is left out, as a rule of a lower priority is.

### Proposal

The candidates of the built-in rules count with those of the rules of the user, by the same priority: only the
candidates of the rules with the highest priority count. Two rules come before the priority, in this order:

1. **A result of a rule takes the target.** Three results of a rule of the user go each with one built-in rule:
   Transfer with Opposite side of transfer, Commission with Commission of transaction, Tax with Tax withheld of
   income. When a rule of the user has such a result for a transaction and its built-in rule, enabled, has targets
   that count for it, exact or close, the result becomes the record linked to the target: the transfer to the
   target, or the commission or the tax of the result, with its type and its base, withholding, linked to the
   target.
   - A rule of one result with one target gives one match, at the level of the rule, or Sure when the target is
     exact, or a Suggestion when the target is contested. With several targets it gives a Choice of them.
   - In a rule of several results, such a result becomes one option for each target, the other results stay, and
     the level stays a Choice.
   - The rule then counts at the higher of its own priority and the priority of the built-in rule, and the
     candidates of that built-in rule for the transaction are not counted apart.
   - Without a target the result stays as the rule gives it, one side of a transfer or a fee linked to nothing,
     at the priority of the rule.
   - A result takes the target of its own built-in rule only. A result of another table, and a built-in rule
     that goes with no result of the rule, count by the priority.
2. **A close match gives way to a Sure one.** A close candidate of a built-in rule does not count for a transaction
   that has a Sure candidate of any priority: an exact one of a built-in rule, or one of a rule of the user of level
   Sure with one result. A close target taken by a rule of the user under the first rule is not such a candidate
   and stays.

Matches:

- Each target of a built-in rule is a match of its own. Its key holds the rule and the target, its level is the
  level of the candidate.
- One built-in rule with one target gives its label and its level. With several targets it gives `2 options`, a
  Choice. Built-in rules that do not agree, or a built-in rule and a rule of the user of one priority, give
  `Several matches`, a Conflict.
- Labels of a target with a record, or pending with a Sure proposal: `Transfer to Privat card`,
  `Transfer from Monobank Black` (the account of the target as the tables name it),
  `Refund of Expense · Groceries`, `Commission of Investment`, `Commission of Income · Salary`,
  `Commission of Transfer`, `Tax of Dividend`, `Tax of Income · Salary`.
- A commission or a tax of a rule of the user that took the target is named as the rule names it:
  `Commission · broker of Investment`, `Tax · tax, dividends of Dividend`,
  `Commission · broker of operation, 7 Mar`.
- Labels of a pending target whose proposal is not Sure, with its date: `Refund of purchase, 2 Mar`,
  `Commission of operation, 7 Mar`, `Tax of income, 8 Mar`.
- The reason of a match of a built-in rule: a line of the match (`Same amount 1 day later`, `Same amount 1 day earlier`,
  `Names the amount received`, `Amount within 3%, 6 days later`, `Account named, amount within 3%, 5 days later`,
  `Same description 8 days earlier`,
  `Same row of the statement`, `Equals the commission of the operation`, `Same asset, the same day`,
  `Same asset, 1 day later`), the lines of
  the conditions of the rule, and `Built-in: Opposite side of transfer`. A match that took the target of a rule of
  the user names both rules.
- A match with a target carries the target: its transaction, and the record it links to when there is one.
- The filter `proposal` of `TransactionService.list` gains `transfers` and `refunds`; a match of Commission of
  transaction is of `commissions`, one of Tax withheld of income of `taxes`.

`ProposalService`:

- `approve(transactionId, key?)` of a match with a target calls `TransactionLinkService.createLinked`. It answers
  `approved`, the number of transactions that left Pending with the call: 1, 2 with the other side or the target,
  3 for a fee of a pending side of a transfer.
- A target of a transfer that no longer counts fails: `The other transaction is no longer free`.
- A pending target of a refund, a commission, or a tax is approved first, by its own Sure proposal, in the same
  database transaction. A target whose proposal is not Sure fails the call: `Approve the operation first`. Nothing
  stays written when any step fails.
- `batchApprove` approves the Sure matches of the selection in a fixed order: by the date, then the bank time, then
  the id of the transaction, and a target before the transactions that link to it. "Earlier in the selection" is
  earlier in this order. The answer does not depend on the order of the selection, of the rows of a file, or of the imports. `approved`
  counts every transaction that left Pending, once each, a target outside the selection too, so the counts can add
  up to more than the selection. A match whose target was taken earlier in the same selection, a refund above what
  the earlier refunds of the selection left of its purchase, or a match whose target cannot be approved, is counted
  in `left`.

`TransactionLinkService.createLinked(transactionId, kind, targetTransactionId, values?): Result<{ status }>`, in one
database transaction:

| Kind         | What it writes                                                                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `transfer`   | a side of a transfer of the transaction; a side of the target when it is pending; the two transfers merged. Both transactions are Approved. The type follows the rule of Merge. |
| `refund`     | an expense of the transaction with its amount below zero, linked to the expense of the target: it takes its category and flags.                                                 |
| `commission` | a commission of the transaction with the defaults of New record, or with the type of `values`, withholding, linked to the record of the target.                                 |
| `tax`        | a tax of the transaction with the defaults of New record, or with the type and the base of `values`, withholding, linked to the record of the target.                           |

`values` are those of a result of a rule of the user that took the target: the type of a commission, the type and
the base of a tax.

`refund`, `commission`, and `tax` need an approved target that fits. A refusal of a table, of Merge, or of a link
is answered as it is, and nothing stays written.

### Statement import

The import keeps, for every transaction a statement read, the number of the file row it was read from. Two
transactions made by two steps of a format from one row have the same number.

### Pages

**Classification Rules:**

- the built-in rules are the first rows, with a lock icon and the tooltip `Built-in rule`; the filter Type (All,
  Built-in, Custom); the selection of a built-in rule offers no Delete;
- the dialog of a rule of the user offers the result Transfer with its type, Transfer or ATM;
- Edit of a built-in rule opens its own dialog:

  ```
  Opposite side of transfer                 Priority [ 80 ]   [x] Enabled

  Result            Transfer to it

  Exact match       Sure
    Within days     [  2 ]
    Amount          the same, or the amount the other side names

  Close match       Suggestion
    Within days     [ 10 ]
    Amount within   [  3 ] %

  Conditions (optional)
    [ Add condition ]
  ```

  Refund of operation has Within days of both matches and no percent; Commission of transaction has no limit of
  the exact match, Within days and `Not above [ 10 ] %` of the close one, and the note `A close match needs a
condition` while it has none; Tax withheld of income has Within days of both matches, no percent, and the line `The same asset`.

**Reconciliation**, tab Pending:

- the column Proposal shows the labels above; the filter Proposal gains Transfer and Refund;
- a match with a target is a card with its result and level, the lines of its reason, a `LinkedItemCard` of the
  target (the account, the date, the amount, and the description of the other transaction, with an arrow that
  opens it), and Approve. It has no Edit: the same is done by hand with New record;
- Approve shows `Transaction approved`, or the number the service answers: `2 transactions approved`,
  `3 transactions approved`.

The gallery page of Classification Rules is changed to this dialog and these labels.

## Data model

`rules` gains:

| column        | type    | notes                                                                           |
| ------------- | ------- | ------------------------------------------------------------------------------- |
| kind          | TEXT    | not null, default `custom`; `custom`, `transfer`, `refund`, `commission`, `tax` |
| exact_days    | INTEGER | null for a custom rule and for `commission`                                     |
| close_days    | INTEGER | null for a custom rule                                                          |
| close_percent | INTEGER | null for a custom rule and for `refund`, `tax`                                  |

`rule_results`: `table` takes `transfers` too, and gains:

| column        | type | notes                                                  |
| ------------- | ---- | ------------------------------------------------------ |
| transfer_type | TEXT | `transfer`, `atm`; set only with the table `transfers` |

`proposal_candidates` gains:

| column                | type    | notes                                                                      |
| --------------------- | ------- | -------------------------------------------------------------------------- |
| target_transaction_id | INTEGER | null for a custom rule; references `transactions`, cascade                 |
| level                 | TEXT    | null for a custom rule; `sure`, `suggestion`                               |
| same_row              | INTEGER | boolean, not null, default 0: the target is of the same row of a statement |

Unique on the transaction and the rule for a candidate without a target, and on the transaction, the rule, and
the target for one with a target: two partial unique indexes, since a unique of SQLite does not compare nulls. An
index on `target_transaction_id`.

`statement_transactions` gains:

| column | type    | notes                                                                                  |
| ------ | ------- | -------------------------------------------------------------------------------------- |
| row    | INTEGER | the number of the file row the transaction was read from; null for a row stored before |

The five built-in rules are rows the migration adds: a fixed catalog every install has. The views
`counting_candidates`, `transaction_proposals`, `transaction_proposal_kinds`, `transactions_list`, and `rules_list`
read the target and the level of a candidate, leave out a candidate whose target does not count, by the records of
the target in `transaction_records` and by its own proposal, and apply the two rules that come before the priority.
The views are layered: the proposal by the rules of the user and Opposite side of transfer alone; the candidates
whose target counts, read from it; the candidates that count; the proposal. `rules_list` counts `pending` and
`conflicts` by transactions, not by candidates: a transaction with two targets of a rule is one.

One migration for the release.

## Module shape

- `electron/db/schema/rules.ts`, `ruleResults.ts`, `proposalCandidates.ts`, `statements.ts`, `enums.ts` (the kinds
  of a rule, the tables of a result), and the views.
- `electron/services/built-in-rules.ts` (new): the first values of the five rules, and for each kind the targets
  of a transaction among transactions with their level and the line of the reason. Pure functions.
- `electron/services/rules.ts`: the fields and the checks of a built-in rule, the filter `kind`, no delete, its
  place in a rules file; the result Transfer of a rule of the user.
- `electron/services/proposals.ts`: the candidates of the built-in rules, a match with a target, Approve of it and
  of its target, the order of `batchApprove`. The matches of a transaction are read from the views, with no copy
  of the priority in the service.
- `electron/services/rates.ts`: `onWritten`, for `ProposalService`.
- `electron/services/transaction-links.ts`: `createLinked`.
- `electron/services/transfers.ts`: a received date up to 1 day before the sent date, in the check of a transfer
  and in the candidates of Merge.
- `electron/services/statement-imports.ts` and the import of transactions: the row of a transaction.
- `electron/services/data-transfer.ts`: Remove All Data calls `RuleService.resetBuiltIn()`, which gives the
  built-in rules their first `enabled`, priority, limits, and no conditions.
- `electron/ipc/contract.ts`: nothing new is listed.
- `src/pages/ClassificationRulesPage.tsx`, `src/pages/ReconciliationPage.tsx`, `src/gallery/`.
- `docs/classification-rules.md`, `docs/transaction-links.md`, `docs/statements.md`,
  `docs/design/user-interface.md`, `electron/README.md`.

## Architecture map

`docs/architecture/grand-capital.c4`: `TransactionLinkService` calls `TransferService.merge`, `RefundService.link`,
and `FeeService.link`.

## Boundaries

From `electron/README.md`:

- A rule never writes a record; candidates are written only by `ProposalService`.
- Approve makes a record only through `TransactionLinkService`: `createLinked` is the only new write, and it calls
  the services of the tables, `TransferService.merge`, `RefundService.link`, and `FeeService.link`; it writes no
  row itself.
- The proposal and its level are worked out only in views.
- `TransactionService` does not know rules.
- Fixed catalogs every install needs stay in migrations: the five built-in rules.

New rules:

- What a built-in rule finds is decided only in `built-in-rules.ts`, from the values of transactions and the rows
  of their statements alone: the date, the time, the amount, the currency, the account, the description, the
  counterparty, the commission, the asset, the amounts the bank names for the other side, the counterparty account
  with the numbers of the own accounts, and the row. It never reads a status or a record.
- The candidates of the built-in rules are written again:
  - when a transaction is written: its own, those of every transaction it can be a target of, those of its
    equal transfers, and, for the two rules of transfers, those of every transaction dated within three times the
    exact days and 1 of it: a pair the time makes or breaks takes its two sides from their other exact targets, or
    gives them back, which changes the only possible pair of the targets of those, and the place of their equal
    transfers moves with it; that is six exact pairs away at most, and two pairs in a row are the exact days and 1
    apart at most. A statement import does it once, after
    all its steps and the rows of its statements are written;
  - when a transaction is deleted: those of the same transactions as when it is written; the candidates it was a
    target of go with it;
  - when a rule is written, as those of the rules of the user are;
  - when a rate is stored: the close candidates of Opposite side of transfer of the transactions in two
    currencies the rate can compare;
  - when an account is written: the candidates of Opposite side of transfer of the transactions with a
    counterparty account, and of their neighbors.
- Ignore, Restore, Approve, and any write of a record write no candidate: what they change is read in the views.
- Whether a target still counts depends on records, on Ignore, and on the proposal of the target, and is read only
  in the views, whenever a proposal is read. So is an exact target hiding the close ones.
- The proposal of a target is read without its candidates of Refund of operation, Commission of transaction, and
  Tax withheld of income, so no proposal depends on itself.
- A built-in rule is ordered among the rules of the user by its priority. Only two rules come before the priority:
  a result of a rule of the user takes the target of its built-in rule, and a close match gives way to a Sure
  one.
- Approve of one transaction approves another one only as its other side or as its target with a Sure proposal.

Known limit: a pair of the time, and an only possible pair, stays one whatever happens to its two sides: when one of them is ignored or takes
another record, the other gets no proposal of the rule, and the other exact targets of the two do not get them
back. Likewise a transaction keeps its place among equal transfers whatever happens to it. When one is ignored, or
merged by hand with a transfer of another place, the transfer at its place of the other side gets no proposal of
the rule and is merged by hand.

Not in this release: the undo of an approval and the history of a transaction; links found after both records are
approved; a transaction the bank changed classified again; approval without asking; a rule of the user that gives
an investment or a crypto investment; a fee linked to an expense; a refund found without a like description; a
transfer found by the row of a statement; a return of a tax, a refund of a commission, and a reversal of an income
or a dividend found by a built-in rule; a proposal by the sign alone; Edit of a
match with a target.
