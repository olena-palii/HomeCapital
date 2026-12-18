# Accounts

## Purpose

Keep one list of the accounts where money is held: the accounts of banks, brokers, and crypto exchanges, and the
places of cash. Balances point at the account they were taken from. A card only leads to an account (see
[Cards](cards.md)). An account says what it held before its first imported transaction, per currency.

![The Accounts page of the demo](screenshots/accounts.png)

## Capabilities

- [Single-account CRUD](#single-account-crud) — add, update, delete one at a time
- [List and browse](#list-and-browse) — sort, filter, search, paginate
- [Batch update](#batch-update) — change institution, name, currency, or status on many accounts
- [Batch delete](#batch-delete) — delete many accounts in one call
- [Export](#export) — export selected accounts as a table with chosen columns
- [Accounts of Cash](#accounts-of-cash) — accounts with only a name, a currency, and a status
- [Cards of an account](#cards-of-an-account) — what the cards of an account keep it from
- [Start balances](#start-balances) — what an account held, per currency, before its first imported transaction
- [Coverage warning](#coverage-warning) — the accounts whose statements do not cover the selected year
- [Picking an account](#picking-an-account) — the list the fields of the records offer
- [Finding an account](#finding-an-account) — the stored account a row of an import file names
- [Related records](#related-records) — the balances, transfers, transactions, and records that point at an account

## Global rules

- [ ] An account has an institution, a name, and a status; a currency, an account number, and an IBAN are optional.
- [ ] The institution is Cash, a bank, a broker, or a crypto exchange of [Banks & Brokers](institutions.md).
- [ ] The name is required, up to 20 characters.
- [ ] The status is `active` or `closed`, `active` when not given.
- [ ] The account number and the IBAN are kept as typed, without the spaces around them. An account number is not
      checked. An IBAN, without spaces and ignoring case, is 2 letters, 2 digits, and 11 to 30 letters or digits;
      anything else is rejected with `IBAN must be 2 letters, 2 digits, and 11 to 30 letters or digits`. Its
      checksum is not checked.
- [ ] Numbers are compared without spaces, ignoring case, and without the part after `/`: `4711223344/2010` and
      `4711 2233 44/0800` are the same number. No two accounts of an institution have the same account number, nor
      the same IBAN; the write is rejected on the field with `Account number "4711223344" is used by account "Main"`
      or `IBAN "UA44..." is used by account "UAH"`. This holds for a batch update that moves accounts to another
      institution, and for an import, where the rows read before count too. Accounts of other institutions may have
      the same numbers.
- [ ] The shown number of an account is its account number, without spaces and the part after `/`, as its first 2
      characters, `••••`, and its last 4: `4711223344/2010` is `47••••3344`. An account without an account number
      shows its IBAN, without spaces, as its first 4 characters, `••••`, and its last 4: `UA44••••0005`. A number of
      6 characters or fewer is shown whole; an account without numbers shows none.
- [ ] An account without a currency is multi-currency: its balances are in any currency. The balances of an account
      with a currency are in that currency only (see [Balances](balances.md#global-rules)).
- [ ] Two accounts are the same when the institution, the name ignoring case, and the shown number match. The
      currency and the status do not make another account. The page shows a clash as "Duplicate entry".
- [ ] Wherever an account is named in text, it is the name of its institution, a hyphen, its name, its currency,
      and its shown number: `Fio - Main CZK 47••••3344`, `Cash - Wallet`.
- [ ] An account that [related records](#related-records) point at cannot be deleted; the reason is
      `Accounts with related records cannot be deleted.`
- [ ] The institution of an account with related records does not change; the reason is
      `Accounts with related records cannot change the institution`. An account nothing points at moves to another
      institution.
- [ ] Accounts do not depend on the year; only the [coverage warning](#coverage-warning) does.

## Shared concept: selection model

Batch update, batch delete, and export pick their accounts as described in the
[selection model of Categories](categories.md#shared-concept-selection-model).

---

### Single-account CRUD

**Purpose.** Let the user add, update, and delete one account at a time.

**Workflow.**

1. User adds the account Main of Fio, in CZK, with the account number `4711223344/2010`.
2. User closes an account they no longer use.
3. User deletes an account without balances.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] Sending an empty currency, account number, or IBAN in an update clears it.
- [ ] An account is added and updated together with its [start balances](#start-balances), when they are sent.
- [ ] An account with related records in other currencies cannot take one currency:
      `Account has records in other currencies`. It can take the currency all its related records have: its
      balances, its sides of transfers, its [transactions](transactions.md), its expenses, incomes, taxes,
      commissions, and dividends, and the records of its [debts](debts.md).
- [ ] An account that related records point at is kept when deleted, with the reason above.
- [ ] Deleting an account deletes its periods of [statements](statements.md); a statement left without any is
      deleted.

---

### List and browse

**Purpose.** Let the user find and review accounts.

**Rules.**

- [ ] Listing is sorted by the name of the institution, then by the name of the account, by default; sorting by
      institution orders accounts by the name of the institution, ignoring case.
- [ ] Every account comes with the name and the kind of its institution.
- [ ] The institution and status filters each accept any number of values; selecting none shows every account.
- [ ] Search is a partial, case-insensitive match on the name, the account number, the IBAN, and the name of the
      institution.
- [ ] Accounts can be sorted by the account number and by the IBAN.
- [ ] Pagination and empty results behave as for [Categories](categories.md#list-and-browse).

---

### Batch update

**Purpose.** Change the same fields on many accounts in one call, for example to close them.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] Before a batch update, the app can ask what the selected accounts share: for every field that can be changed in
      bulk, the value all of them have, or none when they differ or the value is empty.
- [ ] Institution, name, currency, and status can be changed; any other field is rejected with
      `Batch update is not supported for <field> field`.
- [ ] A currency is rejected for every account when one of them has records in other currencies, with the reason of
      [Single-account CRUD](#single-account-crud).
- [ ] An institution is rejected for every account when one of them has related records, with the reason of the
      [global rules](#global-rules).
- [ ] A currency is rejected for every account when one of them has a [start balance](#start-balances) in another
      currency: `Account has start balances in other currencies`.
- [ ] Start balances cannot be changed in bulk: `Batch update is not supported for start_balances field`.
- [ ] An institution or a name that would make two accounts the same is rejected as a "Duplicate entry": accounts
      renamed together must differ in their shown number. Accounts moved to Cash are compared without their
      numbers.
- [ ] Accounts with cards are not moved to Cash, with the reason of [Cards of an account](#cards-of-an-account).

---

### Batch delete

**Purpose.** Delete many accounts in a single call.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] Accounts that related records point at are kept and the others are deleted; each kept account is reported
      with the reason.

---

### Export

**Purpose.** Export accounts as a table with chosen columns.

**Rules.**

- [ ] Columns can be `institution`, `name`, `currency`, `account_number`, `iban`, `status`, `start_date`,
      `start_amount`, and `start_currency`.
- [ ] With `start_date`, `start_amount`, or `start_currency` among the columns, an account is one row per
      [start balance](#start-balances), by currency A→Z, or one row with these columns blank when it has none.
      Without them, an account is one row.
- [ ] `institution` shows the code of the institution, or its name when it has no code; `currency` shows
      `Multi-currency` for an account without a currency; the numbers are written whole, as stored; the status is
      written with a capital letter (`Closed`).
- [ ] The file is saved as `accounts-{today}.csv`.
- [ ] An export can be imported back as is.

### Accounts of Cash

**Purpose.** Let the user keep cash in several places, such as a wallet and a safe.

**Rules.**

- [ ] An account of Cash has only a name, a currency, and a status.
- [ ] It stores no account number and no IBAN, whatever is sent when it is added, updated, changed in bulk, or
      imported; an account moved to Cash loses its numbers.
- [ ] It has no cards.

---

### Cards of an account

**Purpose.** Keep an account and its [cards](cards.md) consistent.

**Rules.**

- [ ] An account with cards in another currency than the one it is given cannot take it:
      `Account has cards in other currencies`. A multi-currency card is in another currency than any one.
- [ ] An account with cards does not move to Cash: `Accounts with cards cannot move to Cash`.
- [ ] Deleting an account deletes its cards; cards are not related records and do not keep it.
- [ ] Account Details lists the cards of the account, active first, then by name.

---

### Start balances

**Purpose.** Say what was on an account before its first imported transaction, so a balance counted from its
transactions starts from the right amount, in each currency of the account.

**Workflow.**

1. User opens Add or Edit of the account Main of Wise, a multi-currency account.
2. User adds a start balance of 1,200.00 EUR from `2023-06-01`, and one of 300.00 USD from `2023-09-14`.
3. User saves: the account and its start balances are stored together.
4. Account Details lists the start balances.

**Rules.**

- [ ] A start balance has a date, an amount, and a currency; each is required: `Date is required`,
      `Amount is required`, `Currency is required`.
- [ ] The amount is what the account held in that currency before its first operation of that date, by the dates
      of the bank: the opening balance of a statement that starts on that day.
- [ ] The amount is any number: below zero for money owed, zero for an account that held nothing.
- [ ] The date is a valid `YYYY-MM-DD` date; the currency is one of the catalog of [currencies](currencies.md).
- [ ] An account has one start balance per currency; a second one of a currency is rejected with
      `Duplicate currency: EUR`.
- [ ] A start balance of an account with a currency is in that currency, so the account has one at most; another
      currency is rejected with `Start balance must be in CZK, the currency of its account`. A multi-currency
      account takes any currency.
- [ ] An account of Cash and a closed account take start balances like any other.
- [ ] The start balances sent with an account replace the ones it has: a currency left out loses its start balance,
      and an empty list removes them all. An update that does not send them keeps them.
- [ ] An issue of a start balance is reported under its place in the list and its field. Nothing is stored when the
      account or one of its start balances has an issue: neither the account nor a start balance changes.
- [ ] An account with a start balance in another currency cannot take one currency, unless the same update sends
      start balances in that currency: `Account has start balances in other currencies`.
- [ ] Every listed account comes with its start balances, by currency A→Z.
- [ ] Deleting an account deletes its start balances. They are not related records: they do not keep an account
      from being deleted or from moving to another institution.
- [ ] What an account [held on a day](balances.md#balance-on-a-day) is worked out from its start balance and its
      transactions, and the days its [coverage](balances.md#coverage) is checked from begin with its earliest start
      balance or first statement.

---

### Coverage warning

**Purpose.** Show in the list of accounts which of them miss a statement, so missing data is seen without opening
[Balance Check](balances.md#balance-check).

**Workflow.**

1. Today is December 14, 2026, and the statements of Savings cover January to October.
2. User opens Accounts for 2026: Savings has a warning that names the gap from November 1 to November 30.
3. User clicks the warning: Balance Check opens on Savings for 2026.
4. User imports the statement of November, and the warning is gone.

**Rules.**

- [ ] An account has the warning when a day checked is in no period of its statements. The days checked and the
      statements that count are those of [coverage](balances.md#coverage), except for the next two rules.
- [ ] The days checked end on the last day of the previous month, or on the end of the selected year when it is
      earlier: the month that is not over is not checked.
- [ ] An account of Cash is checked only when it has a statement of its own, in any year.
- [ ] Every other active account is checked, also one without any statement.
- [ ] With all years the days run from the start of each account; an account without a start and without transactions
      has no warning.
- [ ] The warning names the gaps, oldest first: the first three, and how many more there are.
- [ ] The warning opens Balance Check filtered by the account, for the same year. An account that has no row there has
      the warning without the link.
- [ ] The warning is not exported, and accounts are not sorted or filtered by it.

---

### Picking an account

**Purpose.** Offer the accounts where a record points at one.

**Rules.**

- [ ] The list has active accounts first, then closed ones.
- [ ] In each group the accounts of Cash come first, then the others by the name of the institution, then by the name
      of the account, then by the shown number.

---

### Finding an account

**Purpose.** Find the stored account a row of an import file names, by whatever the row says about it, without ever
adding one.

**Workflow.**

1. A row gives any of: the institution, the name, and the number of an account.
2. The app answers with the stored account they name, or with the reason it has none.

**Rules.**

- [ ] Every part is optional; a blank part is not given. A row that gives none is rejected with
      `Account is required`.
- [ ] Parts are compared ignoring case and surrounding spaces. The institution matches by its name, then by the code
      of a broker. With an institution the row names an account of it; without one, an account of any institution.
- [ ] The name names the accounts of that name. The number names accounts by their account number or IBAN: those
      with the same number, without spaces and ignoring case; else those with the same number without the part after
      `/`; else those whose number, without the part after `/`, ends with the last four digits of the given number.
      `4711223344/0800` names the account `4711223344/2010`, and `UA..0005` the IBAN `UA44 1234 5600 0000 0012 3456
0005`. With both a name and a number, the account has both.
- [ ] A row that gives an institution and a name and no number names the account of both without numbers, when
      there is one. So an exported row finds the account it was exported from.
- [ ] One account found is the one named. Of several it is the only active one.
- [ ] The number of a row whose institution is Cash is not read.
- [ ] A row that names no account is rejected with
      `Couldn't find the account by institution=Fio, name=Main, number=3344`; a row that names several, none or
      several of them active, with `Several accounts match institution=Fio, name=Main`. The message names only the
      given parts, in the order institution, name, number, as the row wrote them.
- [ ] Nothing is added: neither an account nor an institution.

---

### Related records

**Purpose.** Show which records point at an account, the records that keep it from being deleted.

**Rules.**

- [ ] The related records of an account are its balances, its [transfers](transfers.md), and the
      [expenses](expenses.md), [incomes](incomes.md), [taxes](taxes.md), [commissions](commissions.md),
      [dividends](dividends.md), and [transactions](transactions.md) on it, in this order, each: how many, and their
      original currencies A→Z; for transfers, the currencies of the sides the account is on. A transfer counts once,
      also when the account is on both of its sides. Then the [statements](statements.md) with a period of the
      account, how many. Then the records of [debts](debts.md) on it (how many, and their original currencies A→Z),
      and the statement formats of it (how many).
- [ ] Records of every year are counted.
- [ ] A table without such records is left out; an account nothing points at, or an unknown id, has no related records.
