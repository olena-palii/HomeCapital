# Transactions

## Purpose

Keep every operation of a bank or broker statement as the institution wrote it, on its account, so the history of an
account can be checked against what the institution says, and browse them in one place in one chosen currency.

![The Transactions page of the demo](screenshots/transactions.png)

## Capabilities

- [Statement import](#statement-import) — load a statement file of an institution into its accounts
- [Duplicates and changed operations](#duplicates-and-changed-operations) — what a file loaded again does
- [Statements](#statements) — what each imported file did, its periods, and its undo
- [List and browse](#list-and-browse) — sort, filter, search, paginate, with money in and money out
- [Batch delete](#batch-delete) — delete many transactions in one call
- [Export and import of all data](#export-and-import-of-all-data) — transactions in the folder of all data

## Global rules

- [ ] A transaction comes only from an import: it cannot be added, edited, or changed in bulk.
- [ ] A transaction has an account, a date, an original amount with its sign (below zero is money out), and an
      original currency; the time and every value the file gives about the operation are optional.
- [ ] The date and the time of a transaction are those of the bank: the date and the time as the file wrote them, in
      the time zone of its format. Everything that reads the date of a transaction reads that date: the year, the
      rate, the reports, the balance of an account, the period of a statement, and the date of a record made of it.
- [ ] A transaction with a time also has its `utc_datetime`, the moment of the row in UTC, read once when the file is
      imported and never written again; it is used for the order and never for a day or a year. A transaction
      without a time and a transaction of an own file have none. A transaction has the place of its row in the file
      that created it, `statement_position`, counted from the oldest row, 1 first; one of an own file has none.
- [ ] Transactions are in one order, `sequence`, oldest first: by date, by the moment in UTC (a transaction without
      one first), by the start of the period of the statement that created it, by the id of that statement, by its
      place in the file, and by its id. Transactions are listed by it, newest first, and so are the records made of
      them: records of one date by the sequence of their transactions, those typed by hand after them.
- [ ] A value the app takes from the file as the institution wrote it is kept as written: the description, the
      operation id, the reference, the status, the transaction type, the direction, the counterparty and its
      account, the amount and currency of the purchase or payment, the exchange rate, the balance after, the
      category, the commission with its currency, type (OUR, SHA), and description, the amount and currency the counterparty sent
      with the external commission taken on the way, and the asset, quantity, and price of a trade. The amount of a
      step whose amount includes the commission is stored without it, and a commission the other side paid is not
      stored.
- [ ] A transaction of an account with a currency is in that currency; another currency fails its row with
      `EUR Account is selected`. A multi-currency account takes any currency.
- [ ] A transaction is in a currency of the catalog.
- [ ] A closed account takes transactions like an active one.
- [ ] Every transaction is kept converted into each default currency, as for
      [expenses](expenses.md#shared-concept-converted-amount).
- [ ] The years of transactions are in the [year list](years.md).
- [ ] An account that transactions point at cannot be deleted, does not move to another institution, and takes no
      currency its transactions are not in, as described in [Accounts](accounts.md).

---

### Statement import

**Purpose.** Load every operation of a statement file of an institution, in one step, into the right accounts.

![The Statement Formats page of the demo](screenshots/statement-formats.png)

**Workflow — success.**

1. User picks the institution, and either the one account of the file, with a card of it when they wish, or the
   columns that hold the card number or the account number of each row.
2. User says which file column holds the date, the amount, and any other value (see [Import formats](import.md)).
3. The app fills the period of the statement with the dates of the first and the last operation; the user may widen
   it.
4. The app stores the operations, and reports how many were imported, skipped as duplicates, updated, changed, and
   failed.
5. The app approves the new operations that the rules with
   [auto approval](classification-rules.md#auto-approval) are Sure about, and reports how many were approved, ignored,
   and refused. The user may undo these approvals from the result.

**Rules.**

- [ ] The date and the amount are required; the currency is optional.
- [ ] A row without a currency takes the currency of the card its card number names, or, on the account of the file,
      the currency of the card of the file; else the currency of its account; with none it fails with
      `Currency is required`. A currency set by hand on the step is the currency of the row.
- [ ] An account given for the whole file must be an account of the institution, active or closed; otherwise the
      import is rejected and nothing is stored. A card given for the file must be a card of that account; otherwise
      the import is rejected with `Card must belong to the account of the file`.
- [ ] A statement format keeps the account of the file and its card. A card of another account than the account of
      the format is rejected with `Card must belong to the account of the format`. A format whose card was deleted,
      or moved to another account, keeps its account without a card. A formats file names the card by its name,
      currency, and last four digits (`Black UAH •• 0727`), and its import finds it among the cards of the account of
      the format, or fails with `Card "Black UAH •• 0727" is not found`.
- [ ] A step of a file without an account for the whole file must set an account or map the card number or the
      account number; otherwise the wizard does not go on past Steps, and a format is not stored, with `Step "Card" maps no account`.
- [ ] The account of a row is, in this order: the account its step sets; the account of its card; the account its
      account number names; the account of the file. A row that gets none fails with `Account is required`.
- [ ] The account a step sets is an account of the institution, or an **other side account**: one of another
      institution, of Cash or of a crypto exchange. Any other account rejects the import with
      `Account must be of the institution, Cash, or a crypto exchange`, and nothing is stored. The account and the
      card of the file, and the accounts that card numbers and account numbers name, are of the institution.
- [ ] With an other side account one row of a file gives both sides of a transfer: a step of a bank writes `-20000 UAH`
      on its own account, and a second step that takes the same row with Invert writes `+20000 UAH` on the account of
      the exchange. The other side follows the rules of any row: its currency, its duplicates, and its failed rows.
- [ ] A statement format keeps an other side account in a step, and refuses any other account of another institution
      with `Step "P2P to exchange": Account must be of the institution, Cash, or a crypto exchange`.
- [ ] An import of a formats file that writes keeps the formats before and after it as [versions](versions.md),
      which can be restored.
- [ ] A formats file names an account of the institution by its name and its number (`Main 47••••3344`), and an other
      side account with its institution (`Binance - Main`). The import of the file looks for the account of a step
      among those of the institution first, then among those of Cash and of the crypto exchanges. A name of no account,
      or of two, fails with `Account "Binance - Main" is not found`.
- [ ] The file of P2P orders of an exchange has the purchase of the coin, which is another operation than the money
      received. The money received or sent is written only by the statement of the bank.
- [ ] By card number, a row goes to the account of the [card](cards.md) of the institution whose last four digits
      are the last four digits of the cell: `4000 **** **** 0411` and `**** 0411` match `0411`. Closed cards count. Of
      several such cards, the only active one is taken; otherwise the row fails with `Several cards end with 0411`. A
      number no card has fails its row with `Card "**** 0411" not found`, and the row takes no other account; a cell
      with fewer than four digits fails with `Card number needs four digits`. A blank cell goes on to the account
      number.
- [ ] By account number, a row goes to the account of the institution its number names, as
      [Finding an account](accounts.md#finding-an-account) matches a number: the same account number or IBAN, then
      the same without the part after `/`, then the last four digits. Of several accounts, the only active one is
      taken; otherwise the row fails with `Several accounts end with 3344`. A number no account has fails its row
      with `Account "9876543210" not found`; a cell that fits none and has fewer than four digits fails with
      `Account number needs four digits`.
- [ ] No account is created: a row of an unknown number fails, and is in the failed rows.
- [ ] The time is read from its own column, or else from a date cell that has a time (`24.12.2025 17:44:31`), and is
      kept as `17:44:31`; a date without a time keeps no time.
- [ ] A statement is read in a time zone of the [catalog](import.md#time-zones), `UTC` when none is given; a zone the
      catalog does not have rejects the import with `Time zone is not recognized` and nothing is stored.
- [ ] A row keeps the date and the time of the file: `2027-01-01 00:30` in `Europe/Prague` is stored on `2027-01-01`
      at `00:30:00`, with the `utc_datetime` `2026-12-31T23:30:00Z`. The zone decides summer and winter time by the
      date. A time that happens twice when the clock goes back is the first of the two; a time that does not happen
      when the clock goes forward is read an hour later.
- [ ] A statement has a row order: Auto, Oldest first, or Newest first, Auto when none is given; another value rejects
      the import with `Row order is not recognized`. The place of a row in the file is its number, counted from the
      last row when the file is newest first. With Auto the file is oldest first when the date of its first row is
      before the date of its last row, and newest first otherwise, also when they are equal.
- [ ] A row that a later import brings again keeps the place in the file of the file that created it.
- [ ] A row with a time is not after the current moment, or fails with `Time cannot be in the future`; a row without a
      time is not after tomorrow of the computer, or fails with `Date cannot be in the future`. A record made of a
      transaction takes its date and is not checked against today.
- [ ] A cell of the time column must be a time alone (`17:44`, `2:05 PM`); any other cell, a date with a time
      included, fails its row.
- [ ] A counterparty amount or a commission may be written with its currency (`3762,00 USD`).
- [ ] A currency written in such a cell is one of the catalog; any other fails its row with
      `Unsupported currency: FEE`.
- [ ] An external commission is kept as the file writes it, as text: `20,00 USD, 0,00 USD`.
- [ ] An amount of the purchase or payment, or a counterparty amount, needs its currency; without one the row
      fails.
- [ ] A commission without a currency is kept without one and shown in the currency of the transaction; a
      commission currency without a commission fails its row.
- [ ] A step of a statement format may say that its amount includes the commission, for a bank that writes no amount
      without it, and who paid that commission: this account, which is also meant when the step says nothing, or the
      other side.
- [ ] A row whose commission this account paid is stored with the amount of the operation: the amount, after the sign
      rule of the step, plus the commission without its sign. `-1010` with a commission of `10` or `-10` is stored as `-1000`;
      `990` received with a commission of `10` as `1000`; `1010` of a file that writes money out without a minus, read
      with Invert, as `-1000`. The commission is kept as the file wrote it.
- [ ] A row whose commission the other side paid is stored with the amount, after the sign rule of the step, minus the
      commission without its sign: of a withdrawal of `-2010` with a commission of `10` that the bank paid, the step
      on Cash, read with Invert, gives `2000` (the step of the bank, whose account paid it, gives `-2000`). The amount, the currency, the type, and the description of the
      commission are not stored on that account.
- [ ] A commission the other side paid that is larger than an amount of 0 or more fails the row with
      `Commission of 10 is larger than the amount of 5`; one as large as the amount gives an amount of 0.
- [ ] The filters and the sign rule of the step read the amount as the file wrote it, the commission included.
- [ ] A row of such a step with a blank, dash, or zero commission keeps its amount; a commission that is not a number
      fails the row as any commission does.
- [ ] The commission of such a row is in the currency the commission cell writes, else in its commission currency,
      else in the currency of the row; one in another currency than the row fails it with
      `Commission in USD cannot be taken out of an amount in EUR`.
- [ ] A step whose amount includes the commission and that gives no commission is refused with
      `Step "Card" maps no commission`. One whose commission this account paid and whose sign rule removes the minus
      (Absolute, Only negative, Non-positive) is refused with
      `Step "Card": Amount includes commission needs As is, Invert, Only positive, or Non-negative`; a commission the
      other side paid takes every sign rule.
- [ ] Any other payer of the commission is refused, in a format and in an import, with
      `Step "Card": Commission paid by must be This account or The other side`.
- [ ] A formats file keeps that the amount of a step includes the commission, and writes it only on such a step; who
      paid it is written only when it is the other side.
- [ ] A step may calculate any field that is a number from columns of the row, for a file that has no column with it:
      one or more columns multiplied, and the product divided by any number of other columns. The fields are the
      amount, the commission, the quantity, the price, the bank original amount, the exchange rate, the balance after,
      and the counterparty amount.

      | Row of a statement in USD                                        | Calculation                                  | Sign rule | Result      |
      | ---------------------------------------------------------------- | -------------------------------------------- | --------- | ----------- |
      | 1000 EUR bought at `1.10` USD                                    | Quantity × Price                             | Invert    | `-1100` USD |
      | 50 shares bought at `10` EUR                                     | Quantity × Price                             | Invert    | `-500` EUR  |
      | its commission of `-3.27` USD, with a gross amount of `-545` USD | Quantity × Price × Commission ÷ Gross Amount | Invert    | `-3` EUR    |
      | 4 shares for `10` EUR, in a file without a price                 | Gross Amount ÷ Quantity                      |           | `2.5`       |

- [ ] A calculated amount follows the rules of a mapped one: the sign rule takes rows by its sign and changes it, and a
      commission the step says it includes is taken out after that. The other calculated fields have no sign rule.
- [ ] The columns of a calculation stay free: each may also be mapped to a field, read by another calculation, or
      used by a filter. So a step may read quantities for the amount only, without reading trades.
- [ ] A calculation gives a number only: the step still maps or sets the currency.
- [ ] The columns are read in one number format, recognised from the column of the amount, or from all the columns
      it is calculated from. A calculated value is kept to 8 decimals and not rounded to cents, so the sum of small
      operations agrees with the institution.
- [ ] A row with a value that cannot be calculated fails with the column that stops it:

      | Cell                           | Reason                                                    |
      | ------------------------------ | --------------------------------------------------------- |
      | blank or a dash, of the amount | `Amount cannot be calculated: Price is blank`             |
      | not a number                   | `Amount cannot be calculated: Price is not a number: ten` |
      | `0` in a column to divide by   | `Commission cannot be calculated: Gross Amount is 0`      |

- [ ] A `0` among the multiplied columns gives `0`. A blank column of any calculation but that of the amount
      leaves the field empty, as a blank cell of a mapped field does.
- [ ] The commission kept on an operation is not in the [balance](balances.md). A file that has it in the row of the
      operation gives it a step of its own, with the same calculation as its amount; Commission of transaction then
      matches the two exactly, as they are equal and in one currency.
- [ ] A format is refused when a step calculates a field that is no number
      (`Step "Buy": bank_asset is not a number, so it cannot be calculated`), names no column to multiply
      (`Step "Buy": a calculated field needs a column to multiply`), or calculates a field it also maps or sets
      (`Step "Buy": Amount is both calculated and mapped`).
- [ ] A formats file keeps the calculations of a step, and writes them only on a step that has one. A format without
      them reads as before.
- [ ] The asset, quantity, and price are read from the file of any institution.
- [ ] A step that maps or calculates the quantity reads trades, and each of its rows needs a quantity and an asset:

      | Quantity of the row | Asset of the row | Result                                                                    |
      | ------------------- | ---------------- | ------------------------------------------------------------------------- |
      | `10`                | `VWCE`           | a trade                                                                   |
      | empty               | any              | fails: `Quantity is required`                                             |
      | `0`                 | any              | fails: `Quantity cannot be 0`                                             |
      | `ten`               | any              | fails: `Invalid bank_quantity: ten. Cannot recognize the number format`   |
      | `10`                | empty            | fails: `Asset is required`, also when the step does not read the asset    |

- [ ] A step that does not map the column of quantities stores its rows with or without an asset: they are no trades. A
      file with trades, dividends, and fees reads the dividends and the fees by steps of their own.
- [ ] An own file of transactions holds trades and other transactions together: a row without a quantity is stored.
- [ ] A period side that is not a `YYYY-MM-DD` date rejects the import with `Period must be YYYY-MM-DD dates`, and a
      start after the end with `Statement To must not be before Statement From`.
- [ ] The period is in the dates of the file: a period that leaves the date of an operation of the file
      outside rejects the import with `Period must include every transaction of the file`.
- [ ] A row that fails is reported with its reason under the header of the file; the other rows are stored.
- [ ] The rows with errors, the duplicates, and the changed rows download as the file has them, under its header row:
      every cell with the sign of the amount it has in the file, without the values set by hand, in file order. A row two steps
      failed shows once, with each reason once. A file of them, corrected, imports again by the same format.
- [ ] The import is all or nothing beyond its failed rows: when it is rejected, neither its transactions, its
      statement, nor the accounts it created are kept.

---

### Duplicates and changed operations

**Purpose.** Let the user load overlapping statements without storing an operation twice, and keep an operation up
to date when the institution changed it.

**Workflow.**

1. User imports a statement that covers days already imported.
2. The app skips the operations already stored, writes the new status of those whose status changed, writes
   the new values of those the institution changed, and fills the values the stored ones lacked.
3. The app reports the counts and offers the changed rows as a table. An approved or ignored transaction the rules now
   give another result goes back to Pending to be [asked about](classification-rules.md#changes-of-the-bank), and the
   result counts it: `12 approved transactions moved to Pending: changed by the bank`.

**Rules.**

- [ ] A row with an operation id is the stored transaction of the same account, id, and currency: the same values
      are a duplicate; another status, values the stored transaction lacks, or both are written and counted as
      updated; any other change writes the values that differ and is counted as changed. Only changed rows are
      offered as the table of changed rows.
- [ ] A row with an operation id whose time is at most 1 second from the stored time, on the same date, has the same
      time: the stored time stays, and the difference alone makes the row neither updated nor changed. A time 2
      seconds apart is a change and is written.
- [ ] A row of a [bank sync](bank-connections.md#sync) whose stored transaction a statement of a file has written is a
      duplicate, and only a status that differs is written and counted as updated: the amount, the description, and
      every other value of the file stay. A sync over a transaction only a sync wrote follows the rules above.
- [ ] A file imported over rows of a sync follows the rules above: the amount of a synced conversion or transfer
      changes to the one of the file, the row of the fee is added, the category and the rate are filled, and nothing
      is stored twice. An approved transaction the file only fills stays approved when the rules give it the same
      result.
- [ ] Only the values a row gives are compared and written: a file with fewer columns erases no stored value.
- [ ] Two rows of one file with the same operation id, account, and currency are counted as rows without an id, and
      so is a row whose operation id, account, and currency several stored transactions share.
- [ ] A row without an operation id is a duplicate of a stored transaction with the same account, date, amount,
      currency, and description, and the same time when both have one. Equal rows are counted: with two stored and
      three in the file, one is added.
- [ ] A row with an operation id imported again in another time zone is a duplicate: the date and the time are the
      ones the file wrote, and its `utc_datetime` is not written again.
- [ ] The reference, the status, and the direction never make a row without an id new.
- [ ] A row without an id whose stored transaction lacks values it gives, and has every other value it gives, fills
      those values and is counted as updated; one with any value other than a stored one is a duplicate and fills
      nothing.

---

### Statements

**Purpose.** Record what each imported file did, so it can be checked and undone.

**Workflow.**

1. User imports a statement file.
2. The app records it as a statement with the period of each account it has rows of and what it did to each
   transaction, as described in [Statements](statements.md).

**Rules.**

- [ ] A period side left out is the date of the first or the last operation of the file.
- [ ] Deleting transactions leaves the statements; deleting an account deletes its periods, and a statement left
      without any is deleted.

---

### List and browse

**Purpose.** Let the user find and review the transactions of every account, in one chosen currency.

**Workflow.**

1. User picks a default currency and a year, and browses transactions, newest first.
2. User filters by status, institution, account, flow, original amount, original currency, bank
   status, statement, and operation.
3. User searches for an operation id or a counterparty account.
4. The app shows money in and money out.

**Rules.**

- [ ] Converted amounts, the date range, and pagination work as for [expenses](expenses.md#list-and-browse).
- [ ] Listing returns transactions by their sequence, newest first.
- [ ] The list filters and sorts by the date and the time, and search finds a transaction by its date.
- [ ] Every transaction comes with its account and the institution of the account, as for
      [balances](balances.md#list).
- [ ] Flow Money In shows the transactions with an amount of 0 or more, Money Out those below zero.
- [ ] Every transaction comes with its [status](transaction-links.md#status-of-a-transaction): Pending, Approved, or
      Ignored, and the status filter keeps those of the chosen ones.
- [ ] A pending transaction without records comes with its [proposal](classification-rules.md#proposal): the
      result, its label (`Expense · Groceries`, `Ignore`, `3 options`, `Several matches`), and its level (Sure,
      Suggestion, Choice, Conflict, Unmatched); the filter by the result of the proposal keeps those with any match
      of the chosen ones, and the filter by its level those of the chosen levels.
- [ ] The bank statuses to filter by are those of every stored transaction, each once.
- [ ] The original amount filter keeps transactions whose original amount, without its minus, is between the two
      bounds, as for [expenses](expenses.md#list-and-browse).
- [ ] Search is a partial, case-insensitive match on every text value of a transaction and the name of the
      institution, the name, and the numbers of its account.
- [ ] The statement filter keeps the transactions the chosen statements created, updated, or changed; the operation
      filter keeps those written that way, and is read only with a statement chosen.
- [ ] The statements to filter by are listed newest first, each with the time of its import.
- [ ] With a currency chosen, the response includes money in and money out (as an amount of 0 or more), each with the
      number of its transactions and of those unconverted; money in has those of 0 or more, money out those below
      zero.
- [ ] The details of a transaction show its [history](statements.md#history-of-a-transaction), link to the
      statements that wrote it, and list its records read only, each opening on its own page.

---

### Batch delete

**Purpose.** Let the user delete many transactions in one call.

**Workflow.**

1. User selects transactions, or a filter.
2. The app deletes them and reports how many were deleted.

**Rules.**

- [ ] Selection follows the [selection model of expenses](expenses.md#shared-concept-selection-model).
- [ ] The records made of the transactions are deleted with them, and the warning names them per table; see
      [Transaction Links](transaction-links.md#the-transaction-goes-away).

---

### Export and import of all data

**Purpose.** Keep transactions in the folder of all data, so a database can be rebuilt from it.

**Workflow.**

1. User exports all data: the folder gets `transactions.csv`, and `statements.csv` with the
   [statements](statements.md#export-and-all-data).
2. User imports the folder into another database.

**Rules.**

- [ ] A file names the account as Balances does: institution, account name, and account number.
- [ ] The import of `transactions.csv` follows the duplicate rules above, creates no account, and records no
      statement; importing the same file twice adds nothing the second time.
- [ ] `statements.csv` is not read.
- [ ] `transactions.csv` has the column Ignored, Yes or No; an import ignores a transaction marked Yes. No record is
      linked to an imported transaction.
- [ ] `transactions.csv` has the date and the time as the file wrote them; it has no `utc_datetime` and no place in the
      file, and the import reads the date and the time as they are.
