# Debts

## Purpose

Show what is owed, by when, and how much of it came back: money lent to people, and money borrowed from people or
from a bank. A debt is a record of its own, made of the transactions that opened it and repaid it on Reconciliation;
the accounts stay as they are.

![The Debts page of the demo](screenshots/debts.png)

## Capabilities

- [Add, edit, and delete a debt](#add-edit-and-delete-a-debt) — the debts of the page Debts, with or without a
  transaction
- [Open a debt of a transaction](#open-a-debt-of-a-transaction) — New record → Debt on Reconciliation
- [Repay a debt](#repay-a-debt) — New record → Debt Repayment, and what Repaid and Progress are
- [Status](#status) — Open, Overdue, and Closed by the repayments
- [Close and Reopen](#close-and-reopen) — end a debt at what came back, and see what it cost, earned, or forgave
- [List and browse](#list-and-browse) — the page Debts: filter, sort, search, details, export
- [A payment someone made for the user](#a-payment-someone-made-for-the-user) — one row of a budget file, read twice
- [Debts in the capital](#debts-in-the-capital) — what is owed takes off the net worth

## Global rules

- [ ] A debt has a Name, a Direction, a Currency, an Amount, a To repay, a Start, and an optional Deadline. Amount, To
      repay, and Repaid are in its currency.
- [ ] Direction is Lent, money owed to the user, or Borrowed, money the user owes. Lent is shown with an arrow up and
      to the right in the success color, Borrowed with an arrow down and to the left in the warning color, wherever a
      direction is shown.
- [ ] A debt record is a record made of a transaction, of one debt: the opening, the money that opened the debt (money
      out for Lent, money in for Borrowed), or a repayment, the money that came back (money in for Lent, money out for
      Borrowed). Its amount is above zero; it adds to its transaction in the sign of the transaction.
- [ ] A debt has one opening at most. A debt without one shows the warning `No opening transaction` before its
      Amount, in the table and in its details, and takes no repayment.
- [ ] To repay is not required: left empty, it is saved as Amount. It can be changed.
- [ ] Repaid is worked out on every read from the repayments, each at the stored rate of its date in the currency of
      the debt; a repayment without a rate counts as nothing.
- [ ] The accounts of the transactions of a debt do not change: what they held, Balance Check, and coverage are as
      without debts.

---

### Add, edit, and delete a debt

**Purpose.** Keep a debt that no transaction of a statement shows, and correct the values of any debt.

**Workflow.**

1. User opens Accounts → Debts and chooses Add.
2. User enters Name, Direction, Currency, Amount, To repay, Start, and Deadline, and saves.
3. Alternatively, user opens a debt, chooses Edit, changes its values, and saves; or selects debts and chooses
   Delete.

**Rules.**

- [ ] Name, Direction, Currency, Amount, and Start are required; a Name is up to 50 characters.
- [ ] Amount and To repay are above zero (`Amount must be greater than 0`, `To repay must be greater than 0`); a
      Deadline before Start fails on Deadline (`Deadline must not be before Start`).
- [ ] A debt added on the page has no opening transaction.
- [ ] Amount, Currency, and Start of a debt with an opening follow the opening: Edit shows them disabled, and a change
      of one fails on it (`Follows the opening transaction`). Its Name, Direction, To repay, and Deadline change.
- [ ] Delete deletes the debt with its records; their transactions are Pending again.

---

### Open a debt of a transaction

**Purpose.** Make a debt of the money that left or reached an account, without typing what the statement says.

**Workflow.**

1. User opens a pending transaction on Reconciliation and chooses New record → Debt.
2. The dialog starts with the Direction of the sign of the transaction and the amount that is left.
3. User changes the Name, To repay, or Deadline, and saves: the debt opens, and the transaction is approved when
   nothing is left of it.

**Rules.**

- [ ] Amount, Currency, and Start of the debt are the amount of the record, the currency, and the date of the
      transaction.
- [ ] The Name is the one entered, else the description of the transaction (`Anna, ресторан`), else
      `Borrowed 2026-03-12` or `Lent 2026-03-12`.
- [ ] An opening of the other sign of its Direction is refused: `A lent debt opens with money out`,
      `A borrowed debt opens with money in`.
- [ ] A rule with the result Debt opens a debt the same way (see
      [Classification Rules](classification-rules.md#rules)).
- [ ] Undo of the approval that opened a debt deletes the debt with its opening; it is refused while the debt has a
      repayment: `Debt has repayments`.

---

### Repay a debt

**Purpose.** Count the money that came back against the debt it repays.

**Workflow.**

1. User opens a pending transaction on Reconciliation and chooses New record → Debt Repayment.
2. User picks one of the open debts with an opening of the sign the transaction repays, and the amount, the rest of
   the transaction by default, and saves.
3. Alternatively, user approves the proposal of the built-in rule Debt repayment (see
   [Classification Rules](classification-rules.md#built-in-rules)).

**Rules.**

- [ ] Several repayments of one transaction pay several debts.
- [ ] A repayment of the wrong sign is refused (`A lent debt is repaid with money in`,
      `A borrowed debt is repaid with money out`); so is one of a closed debt (`Debt is closed`) and one of a debt
      without an opening (`Debt has no opening transaction`).
- [ ] Progress is Repaid of To repay as a percent, above 100% when more came back: `104.0%`.
- [ ] A repayment in another currency than the debt counts at the stored rate of its date: `100.00 USD` at `0.9` adds
      `90.00 EUR`.
- [ ] Undo of a repayment, and a delete of its transaction, take it off Repaid.

---

### Status

**Purpose.** Tell at a glance which debts are still open, late, or done.

**Workflow.**

1. User reads the Status of each debt on Debts, and in its details.

**Rules.**

- [ ] A debt is Closed when Repaid reached To repay, on the date of the repayment that reached it, and Open again when
      that repayment goes away.
- [ ] A debt is Overdue while it is open with a Deadline before today; a closed debt and a debt without a Deadline are
      never Overdue.
- [ ] A debt is Open otherwise.

---

### Close and Reopen

**Purpose.** End a debt at what came back, and see what it cost, earned, or forgave.

**Workflow.**

1. User opens a debt on Debts and chooses Close Debt, then confirms.
2. Alternatively, user opens a debt closed by hand and chooses Reopen Debt, then confirms.

**Rules.**

- [ ] Close forgives what is left: To repay is fixed at Repaid, and the debt is closed today.
- [ ] Reopen takes the Close away; To repay stays as the Close fixed it, and can be changed.
- [ ] A closed debt shows its difference, To repay less Amount: Cost for Borrowed above zero, Earned for Lent above
      zero, Forgiven for either below zero, and Difference at zero.
- [ ] Close of a closed debt is refused (`Debt is closed`), Reopen of an open one too (`Debt is open`); a debt closed
      by its repayments is not reopened (`Debt is repaid`).

---

### List and browse

**Purpose.** See every debt with what is owed and by when.

**Workflow.**

1. User opens Accounts → Debts: the debts of every year, by Name.
2. User filters by Direction, Status, and No opening transaction, searches by the name, or sorts by any column.
3. User opens a debt: its values, Close Debt or Reopen Debt, and the sections Opening and Repayments; a line opens
   its transaction.
4. User exports the shown debts with Export CSV.

**Rules.**

- [ ] The columns are Name, Direction, Currency, Amount, To Repay, Repaid, Progress (a bar with its percent), Start,
      Deadline, Status, and Closed On; the details show Progress as its percent.
- [ ] A line of Opening or Repayments shows the date and the description of its transaction and its amount with the
      sign of the transaction: `-500.00 EUR` opened a Lent debt, `+300.00 EUR` repaid it. A line in another currency
      also shows what it counts in the currency of the debt, or `No rate`.
- [ ] Export All writes `debts.csv` with every debt; a backup carries the debts with their records.

---

### A payment someone made for the user

**Purpose.** Keep a payment a person made for the user both as an expense and as a debt to that person.

**Workflow.**

1. A budget file has one row `Paid for me 60 Anna, ресторан`.
2. Its statement format reads the row twice, by two steps on the same account of Cash: one with Invert gives
   `+60 Anna, ресторан`, the other `-60 Anna, ресторан`.
3. `+60` opens a Borrowed debt, by New record → Debt or by a rule with the result Debt; `-60` is the expense.

**Rules.**

- [ ] The balance of the account of Cash stays as it was.
- [ ] The two transactions are never a transfer: the built-in rules of transfers never pair two transactions of one
      account in one currency.

---

### Debts in the capital

**Purpose.** Show the capital less what the user owes.

**Workflow.**

1. User opens Reports → Capital: Capital Composition by type has the part Debts under the chart, with
   `View in Debts Report →`, which opens Reports → Debts of the same year and currency.

**Rules.**

- [ ] The capital of a day is less the rest, To repay less Repaid by that day, of every Borrowed debt open on that
      day, at the rate of the day.
- [ ] A debt closed by that day takes nothing off, also one not fully repaid, nor one that starts later.
- [ ] A Lent debt adds nothing: it may not come back.
- [ ] Year Comparison shows the debts of each year as a row Debts under Taxes Due, negative, only while either year
      owes; they are no part of the capital by type.
- [ ] Reports → Debts shows what is owed and owed to the user, what came back, and what the debts cost (see
      [Debts summary](reports.md#debts-summary)).
