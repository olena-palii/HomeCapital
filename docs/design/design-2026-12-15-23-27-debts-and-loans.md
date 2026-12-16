Status: Approved (2026-12-15)

# Design — Debts and Loans

Status: Approved (2026-12-15)

## Problem

Money lent to people and money borrowed from people or banks has no place in the app: the user cannot see what is
owed, by when, and how much of it came back. A debt is a record of its own, made of the transactions that opened it
and repaid it on Reconciliation, as an expense is made of a transaction; the accounts stay as they are.

## Model

- A **debt** has a Name, a Direction, a Currency, an Amount, a To repay, a Start, an optional Deadline, and an
  optional date of a manual Close.
- **Direction** is `lent` (owed to the user) or `borrowed` (the user owes). Lent shows `ArrowUpRight` in the success
  status color, Borrowed `ArrowDownLeft` in the warning status color, everywhere a direction is shown.
- A **debt record** is a record made of a transaction, of one debt: the **opening**, the money that opened the debt
  (money out for Lent, money in for Borrowed), or a **repayment**, the money that came back (money in for Lent, money
  out for Borrowed). A record of the other sign is refused: `A lent debt opens with money out` and the like. One
  transaction may have several debt records, and debt records next to other records, as for any record.
- A debt has one opening at most. Its Amount, Currency, and Start follow the opening: the amount, the currency, and the
  date of the transaction. **To repay** is Amount when not given, and can be changed.
- **Repaid** is worked out on every read from its repayments: each at the stored rate of its date in the currency of
  the debt; one without a rate counts as nothing. **Progress** is Repaid / To repay as a percent, above 100% when more
  came back (`104%`).
- **Status**: **Closed** when Repaid reached To repay (closed on the date of the repayment that reached it, worked
  out, not stored) or when the user closed it; **Overdue** when open with a Deadline before today; **Open** otherwise.
- **Close** by hand forgives the rest: To repay is fixed at Repaid as it is then, and the date is stored. **Reopen**
  removes a manual Close; To repay stays the fixed value and can be changed. A debt closed by its repayments is not
  reopened: `Debt is repaid`.
- The difference of a closed debt is To repay less Amount: for Borrowed, above zero, **Cost**; for Lent, above zero
  **Earned**, below zero **Forgiven**.
- A debt without an opening shows the warning `No opening transaction`; it takes no repayment:
  `Debt has no opening transaction`.
- The **name** of a debt made of a transaction is the description of the transaction (`Anna, ресторан`), else
  `Borrowed 2026-03-12` or `Lent 2026-03-12`; it can be changed.

Examples:

```
Anna, ресторан   Borrowed  Opening  +60 EUR (Cash, 2026-03-12)        To repay 60
                           Repaid   -60 EUR (Monobank, 2026-03-20)     100%  Closed 2026-03-20
Loan iPhone      Borrowed  Opening  +40,000 UAH (Monobank)             To repay 44,000
                           Repaid   3 x -11,000                        75%   Open
Anna 2026-03     Lent      Opening  -500 EUR                           Repaid 300   60%
  Close  =>  To repay 300, Forgiven 200
```

## A payment someone made for the user

The budget file has one row `Paid for me 60 Anna, ресторан`. Its statement format reads the row twice, by two steps
on the same account of Cash: one with Invert, `+60 Anna, ресторан`, and one as it is, `-60 Anna, ресторан`. The
balance of Cash stays as it was. `+60` opens a Borrowed debt; `-60` is the expense, made as any expense. The built-in
rules of transfers never pair two transactions of one account in one currency, so the two are not a transfer.

## Classification rules

- A rule result **Debt** opens a new debt of the transaction: `table = 'debts'` with `debt_direction` (`lent` or
  `borrowed`, required) and `debt_deadline_days` (optional: the Deadline is the date of the transaction plus these
  days). It fits only a transaction of the sign of its Direction; another one gets no option of it. With the right
  sign it is a result as any other: Sure, Suggestion, auto approval.
- A new built-in rule **Debt repayment** (kind `debt`) offers a repayment of an open debt with an opening, in its
  Conditions as every built-in rule, to a pending transaction:
  - of the sign of a repayment of the debt;
  - whose amount, at the stored rate of its date in the currency of the debt, is at most the rest of the debt
    (To repay less Repaid) plus the close percent of the rule, 5% by default;
  - only when no option of a higher priority counts: it has the lowest priority, so a transfer, a refund, a
    commission, or a rule of the user wins.
- An amount equal to the rest at two decimals is an exact match: Sure, and auto approval may take it. A close match
  (within the percent, above or below) and a part of the rest are a Suggestion. Several debts that fit are a Choice.

## Reconciliation

- **New record** has **Debt**, which opens a new debt of the transaction (Name, Direction set by the sign, To repay,
  Deadline), and **Debt Repayment**, which picks an open debt with an opening, of the sign that repays it, with the
  amount of the record, the rest of the transaction by default. Several repayments of one transaction pay several debts.
- The details of a transaction on which a debt record stands show it in Linked Records, as any record.
- Undo of the approval that opened a debt deletes the debt with its opening; it is refused while the debt has a
  repayment: `Debt has repayments`. Undo of a repayment deletes the repayment.

## Capital

- The capital of a day is less the rest (To repay less Repaid by that day) of every Borrowed debt open on that day, at
  the rate of the day, as a part `Debts` of the composition. A closed debt takes nothing off, also one not fully
  repaid. A Lent debt adds nothing: it may not come back.

## Public interface

`DebtService` (in `electron/services/debts.ts`), a `CrudService` of the table `debts`:

- `list(query): ListResult<DebtRow>`: sort by any column of `DebtRow`, filter by Direction, Status, and
  `no_opening`, search by the name.
- `get(id): DebtRow | undefined`.
- `create(values)`, `update(id, values)`, `batchDelete(selection)`, `export(selection, columns)`: Add, Edit, Delete,
  and Export of the page. Amount, Currency, and Start of a debt with an opening are locked: an update of one fails on
  it. A delete deletes the debt records of the debt; their transactions are then Pending.
- `records(id): DebtRecordLine[]`: the opening and the repayments, oldest first, each with its transaction, its
  amount in its currency and in the currency of the debt, and the rate quality.
- `close(id): Result<DebtRow>`, `reopen(id): Result<DebtRow>`: refused with `Debt is closed`, `Debt is open`,
  `Debt is repaid`.
- `owedOn(day, currency)`: the rest of the open Borrowed debts on a day, for the capital; not in `methods`.

Debt records are a ninth table of records made of transactions: `TransactionLinkService.create(id, 'debt_records',
values)` with `{ debt_id, kind: 'repayment', original_amount }`, or `{ kind: 'opening', name, direction, to_repay,
deadline }`, which opens the debt in the same database transaction.

Refusals: `Amount must be greater than 0`, `To repay must be greater than 0`, `Deadline must not be before Start`,
`Debt has no opening transaction`, `Debt is closed` for a repayment of a closed debt, the sign messages above.

DTO:

```
DebtRow = { id, name, direction: 'lent' | 'borrowed', currency, amount, to_repay, repaid, progress, start,
  deadline: string | null, status: 'open' | 'closed' | 'overdue', closed_on: string | null,
  difference: number | null, opening_transaction_id: number | null }
DebtRecordLine = { id, kind: 'opening' | 'repayment', transaction_id, date, description: string | null,
  original_amount, original_currency, amount: number | null, rate_match }
```

## Data model

New table `debts`:

| column    | type | notes                                        |
| --------- | ---- | -------------------------------------------- |
| name      | TEXT | required, up to 50 characters                |
| direction | TEXT | `lent` or `borrowed`                         |
| currency  | TEXT | references `currencies.code`                 |
| amount    | REAL | above zero                                   |
| to_repay  | REAL | above zero; zero allowed once closed by hand |
| start     | TEXT | `YYYY-MM-DD`                                 |
| deadline  | TEXT | `YYYY-MM-DD`, null when none                 |
| closed_on | TEXT | the date of a manual Close; null otherwise   |

New table `debt_records`, a convertible table of records made of transactions:

| column                                                            | type    | notes                                                                 |
| ----------------------------------------------------------------- | ------- | --------------------------------------------------------------------- |
| debt_id                                                           | INTEGER | references `debts.id`, on delete cascade; indexed                     |
| kind                                                              | TEXT    | `opening` or `repayment`; one opening per debt (partial unique index) |
| transaction_id                                                    | INTEGER | the transaction it was made of                                        |
| date, original_amount, original_currency, account_id, description |         | as every record made of a transaction; the amount above zero          |

`rule_results` gets `debt_direction` and `debt_deadline_days`; `ruleTables` gets `debts`; `linkTables` gets
`debt_records`; `builtInRuleKinds` gets `debt`, a row of `rules` the migration adds. `proposal_candidates` gets
`target_debt_id`. `transaction_records` adds the debt records: what one adds is its amount with the sign of its
transaction; the key of a row is its id times 16 plus the key of its table, 1 to 9, and the migration gives
`approval_items.record_key` the new keys.

New table `transaction_record_totals`, one row per transaction with records: `transaction_id` (primary key, on delete
cascade), `records`, `table` (the first, A to Z), `record_id` (the lowest), and `linked` (their sum), as
`transaction_records` gives them. `transaction_states` reads it in place of a sum of the view, as the view with nine
tables nests too deep for SQLite in the options. Written only by `ProposalOptions`: in every write it keeps, the totals
of the touched transactions are worked out again before their options, and all of them where the options are worked
out in full; the migration fills it.

Migration `0049_debts_and_loans.sql`. Backups carry both tables; Export All writes `debts.csv`.

## Pages

- **Debts**, under Accounts in the menu, next to Accounts: Add, Edit, Delete, Export CSV; columns Name, Direction (icon
  and color), Currency, Amount, To repay, Repaid, Progress (a bar with its percent), Start, Deadline, Status (a pill),
  Closed On; the warning `No opening transaction` after the name; filters Direction, Status, No opening. Details: the
  values, Close or Reopen, and the sections **Opening** and **Repayments**, each line opening its transaction.
- **Reconciliation**: New record → Debt and Debt Repayment; debt records in Linked Records.
- **Classification Rules**: the result Debt with Direction and Deadline after (days); the built-in rule Debt repayment
  with its close percent.
- **Capital report**: the part Debts.

## Module shape

- `electron/db/schema/debts.ts`: `debts` and `debt_records` (`convertibleTable`), the generic repositories.
- `electron/services/debts.ts`: `DebtService`, a new domain: the list, Repaid, Status, Close and Reopen, the rest
  for the capital.
- `electron/services/debt-records.ts`: `DebtRecordService`, the records of the ninth link table, which open a debt
  through `DebtService`.
- `electron/services/built-in-rules.ts`: the rule Debt repayment, from the rest of the open debts that
  `ProposalService` gives it.
- `electron/services/capital-reports.ts`: the part Debts from `DebtService.owedOn`.
- `src/pages/DebtsPage.tsx`, the record dialogs of `src/pages/transactions/`, the result Debt of `src/pages/rules/`.

## Architecture map

Adds the module `DebtService` to `docs/architecture/grand-capital.c4`, used by `TransactionLinkService`,
`ProposalService`, and `CapitalReportService`.

## Boundaries

- A debt record is written only by `TransactionLinkService.create` and `split`, through `DebtRecordService`, as every
  record made of a transaction; it locks the date, the currency, and the account of its transaction.
- The debts of an account are not stored on it: accounts, Balance Check, and coverage do not change.
- Repaid and the closed status by repayments are never stored: they are worked out from the debt records on every
  read, so an import, its undo, a delete, and an undo of an approval need no write of a debt.
- What a built-in rule finds is decided only in `built-in-rules.ts`; the rule Debt repayment is the one that reads
  more than transactions: the rest of the open debts, which `ProposalService` reads from `DebtService` and passes in.
- The renderer reaches `DebtService` only through `window.api` (`ipc/contract.ts` allowlist).
