# Accounts

## Purpose

Keep one list of the accounts where money is held: the accounts and cards of banks and brokers, and the places of
cash. Balances point at the account they were taken from.

## Capabilities

- [Single-account CRUD](#single-account-crud) — add, update, delete one at a time
- [List and browse](#list-and-browse) — sort, filter, search, paginate
- [Batch update](#batch-update) — change institution, name, type, currency, or status on many accounts
- [Batch delete](#batch-delete) — delete many accounts in one call
- [Export](#export) — export selected accounts as a table with chosen columns
- [Import](#import) — load accounts from a table file, row by row
- [Accounts of Cash](#accounts-of-cash) — accounts with only a name, a currency, and a status
- [Crypto accounts](#crypto-accounts) — accounts of a crypto exchange that hold crypto currencies
- [Picking an account](#picking-an-account) — the list the fields of the records offer
- [Finding an account](#finding-an-account) — the stored account a row of an import file names
- [Related records](#related-records) — the balances, transfers, and records that point at an account

## Global rules

- [ ] An account has an institution, a name, a type, and a status; a currency and the last four digits are optional.
- [ ] The institution is Cash, a bank, a broker, or a crypto exchange of [Banks & Brokers](institutions.md).
- [ ] The name is required, up to 20 characters.
- [ ] The type is `account`, `card`, or `crypto`, `account` when not given. Any other value is rejected with
      `Invalid type: <value>. Expected format: account | card | crypto`. An account and a card hold money; a
      [crypto account](#crypto-accounts) holds crypto currencies.
- [ ] The last four digits are exactly 4 digits; anything else is rejected with `Last four digits must be 4 digits`.
- [ ] The status is `active` or `closed`, `active` when not given.
- [ ] An account without a currency is multi-currency: its balances are in any currency. The balances of an account
      with a currency are in that currency only (see [Balances](balances.md#global-rules)).
- [ ] Two accounts are the same when the institution, the name ignoring case, and the last four digits match. The
      type, the currency, and the status do not make another account. The page shows a clash as "Duplicate entry".
- [ ] Wherever an account is named in text, it is the name of its institution, a hyphen, its name, and its number:
      `Monobank - Black •• 1234`, `Cash - Wallet`.
- [ ] An account that [related records](#related-records) point at cannot be deleted; the reason is
      `Accounts with related records cannot be deleted.`
- [ ] The institution of an account with related records does not change; the reason is
      `Accounts with related records cannot change the institution`. An account nothing points at moves to another
      institution.
- [ ] Accounts do not depend on the year.

## Shared concept: selection model

Batch update, batch delete, and export pick their accounts as described in the
[selection model of Categories](categories.md#shared-concept-selection-model).

---

### Single-account CRUD

**Purpose.** Let the user add, update, and delete one account at a time.

**Workflow.**

1. User adds the card Black of Monobank, in UAH, ending in `1234`.
2. User closes an account they no longer use.
3. User deletes an account without balances.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] Sending an empty currency or last four digits in an update clears it.
- [ ] An account with related records in other currencies cannot take one currency:
      `Account has records in other currencies`, or `Card has records in other currencies` for a card. It can take
      the currency all its related records have: its balances, its sides of transfers, and its expenses, incomes,
      taxes, commissions, and dividends.
- [ ] An account that balances point at is kept when deleted, with the reason above.

---

### List and browse

**Purpose.** Let the user find and review accounts.

**Rules.**

- [ ] Listing is sorted by the name of the institution, then by the name of the account, by default; sorting by
      institution orders accounts by the name of the institution, ignoring case.
- [ ] Every account comes with the name and the kind of its institution.
- [ ] The institution, type, and status filters each accept any number of values; selecting none shows every account.
- [ ] Search is a partial, case-insensitive match on the name, the last four digits, and the name of the
      institution.
- [ ] Pagination and empty results behave as for [Categories](categories.md#list-and-browse).

---

### Batch update

**Purpose.** Change the same fields on many accounts in one call, for example to close them.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] Before a batch update, the app can ask what the selected accounts share: for every field that can be changed in
      bulk, the value all of them have, or none when they differ or the value is empty.
- [ ] Institution, name, type, currency, and status can be changed; any other field is rejected with
      `Batch update is not supported for <field> field`.
- [ ] A currency is rejected for every account when one of them has records in other currencies, with the reason of
      [Single-account CRUD](#single-account-crud).
- [ ] An institution is rejected for every account when one of them has related records, with the reason of the
      [global rules](#global-rules).
- [ ] An institution or a name that would make two accounts the same is rejected as a "Duplicate entry": accounts
      renamed together must differ in their last four digits. Accounts moved to Cash are compared without their
      last four digits.

---

### Batch delete

**Purpose.** Delete many accounts in a single call.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] Accounts that balances point at are kept and the others are deleted; each kept account is reported with the
      reason.

---

### Export

**Purpose.** Export accounts as a table with chosen columns.

**Rules.**

- [ ] Columns can be `institution`, `name`, `currency`, `type`, `last_four`, and `status`.
- [ ] `institution` shows the code of the institution, or its name when it has no code; `currency` shows
      `Multi-currency` for an account without a currency; type and status are written with a capital letter
      (`Card`, `Closed`).
- [ ] The file is saved as `accounts-{today}.csv`.
- [ ] An export can be imported back as is.

---

### Import

**Purpose.** Bulk-add accounts from a table file.

**Rules.**

- [ ] `Institution` and `Name` are required; `Currency`, `Type`, `Last Four`, and `Status` are optional.
- [ ] The institution is found by its code or its name, ignoring case; a row whose institution matches none fails.
- [ ] A blank currency, or `Multi-currency` in any case, is no currency.
- [ ] The last four digits may be a full card number or IBAN: its last four characters are kept when they are
      digits, spaces aside, so `5375 4141 0000 2234` is `2234`. A number that does not end in four digits fails
      with the reason of the [global rules](#global-rules).
- [ ] A row whose account is already stored, or appears earlier in the file, is a duplicate and skipped.
- [ ] Rows are validated one by one and the result is reported, as for [Categories](categories.md#import).

---

### Accounts of Cash

**Purpose.** Let the user keep cash in several places, such as a wallet and a safe.

**Rules.**

- [ ] An account of Cash has only a name, a currency, and a status.
- [ ] Its type is always `account` and it stores no last four digits, whatever is sent when it is added, updated,
      changed in bulk, or imported; an account moved to Cash loses its type and its last four digits.

---

### Crypto accounts

**Purpose.** Let the user keep what a crypto exchange holds in crypto currencies apart from the money it holds.

**Workflow.**

1. User adds the crypto exchange Binance in Banks & Brokers.
2. User adds its account Euro, an account of money like one of a bank.
3. User adds its account Spot of the type crypto.

**Rules.**

- [ ] A crypto account is an account of a crypto exchange. On an institution of another kind the type `crypto` is
      rejected with `A crypto account needs a crypto exchange`, when the account is added, updated, changed in bulk,
      or imported, and when it is moved to another institution.
- [ ] A crypto account has no currency: it holds any [crypto currency](crypto-currencies.md). A currency is rejected
      with `A crypto account is multi-currency`.
- [ ] It keeps its status and may have last four digits, as any account.
- [ ] A crypto exchange has any number of crypto accounts, and any number of accounts and cards of money, each with
      or without a currency.
- [ ] A file writes the type as `Crypto`.
- [ ] An account with transfers stays what it is: a crypto account does not become an account or a card, and an
      account or a card does not become a crypto account. The reason names the account under the type:
      `Binance - Spot has transfers`. Without transfers the type changes either way.

---

### Picking an account

**Purpose.** Offer the accounts where a record points at one.

**Rules.**

- [ ] The list has active accounts first, then closed ones.
- [ ] In each group the accounts of Cash come first, then the others by the name of the institution, then by the name
      of the account.

---

### Finding an account

**Purpose.** Find the stored account a row of an import file names, by whatever the row says about it, without ever
adding one.

**Workflow.**

1. A row gives any of: the institution, the type, the name, and the last four digits of an account.
2. The app answers with the stored account they name, or with the reason it has none.

**Rules.**

- [ ] Every part is optional; a blank part is not given. A row that gives none is rejected with
      `Account is required`.
- [ ] Parts are compared ignoring case and surrounding spaces. The institution matches by its name, then by the code
      of a broker. The last four digits may be a full card number or IBAN, as for [Import](#import).
- [ ] A row that gives an institution and a name names the account of both whose last four digits are exactly the
      given ones, and the account without digits when it gives none; a given type must also match. So an exported
      row finds the account it was exported from.
- [ ] Otherwise the row names the only account that matches every given part. Of several matching accounts it names
      the only active one.
- [ ] The last four digits of a row whose institution is Cash are not read.
- [ ] A row that matches no account is rejected with `Couldn't find the account by institution=Monobank, name=Blak`;
      a row that matches several, none or several of them active, with
      `Several accounts match institution=Monobank, name=Black`. The message names only the given parts, in the
      order institution, type, name, last 4 digits, as the row wrote them.
- [ ] Nothing is added: neither an account nor an institution.

---

### Related records

**Purpose.** Show which records point at an account, the records that keep it from being deleted.

**Rules.**

- [ ] The related records of an account are its balances, its [transfers](transfers.md), and the
      [expenses](expenses.md), [incomes](incomes.md), [taxes](taxes.md), [commissions](commissions.md), and
      [dividends](dividends.md) on it, in this order, each: how many, and their original currencies A→Z; for
      transfers, the currencies of the sides the account is on. A transfer counts once, also when the account is on
      both of its sides.
- [ ] Records of every year are counted.
- [ ] A table without such records is left out; an account nothing points at, or an unknown id, has no related records.
