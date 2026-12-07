# Cards

## Purpose

Keep the cards that lead to the [accounts](accounts.md), so a statement that names a card finds the account the money
stays on, also after the card is issued again with other digits.

## Capabilities

- [Single-card CRUD](#single-card-crud) — add, update, delete one at a time
- [List and browse](#list-and-browse) — sort, filter, search, paginate
- [Batch update](#batch-update) — change account, currency, or status on many cards
- [Batch delete](#batch-delete) — delete many cards in one call
- [Export](#export) — export selected cards as a table with chosen columns
- [Import](#import) — load cards from a table file, row by row
- [Picking a card](#picking-a-card) — the list the card fields offer

## Global rules

- [ ] A card has an account, a name, a currency, its last four digits, and a status.
- [ ] The account is required: an account of a bank, a broker, or a crypto exchange. A card of an account of Cash is
      rejected with `Card must belong to an account of a bank, a broker, or an exchange`. The institution of a card
      is the one of its account.
- [ ] The name is required, up to 20 characters.
- [ ] The last four digits are required, exactly 4 digits; anything else is rejected with
      `Last four digits must be 4 digits`.
- [ ] The currency is a supported currency, or none for a multi-currency card. The card of an account with a currency
      has that currency: anything else is rejected with `Card currency must be UAH, the currency of its account`. A
      card of a multi-currency account has any currency, or none.
- [ ] The status is `active` or `closed`, `active` when not given.
- [ ] Two cards are the same when the account, the name ignoring case, and the last four digits match. The page shows
      a clash as "Duplicate entry". Cards of one institution, and cards of one account with other names, may have the
      same last four digits.
- [ ] Wherever a card is named in text, it is its name, its currency, and its last four digits: `Black UAH •• 0727`.
- [ ] No record points at a card: money is held on accounts only. Deleting an account deletes its cards.
- [ ] A row of a statement named by a card, or of the account of the file of a format with a card, and without a
      currency takes the currency of the card (see [Transactions](transactions.md#statement-import)).

## Shared concept: selection model

Batch update, batch delete, and export pick their cards as described in the
[selection model of Categories](categories.md#shared-concept-selection-model).

---

### Single-card CRUD

**Purpose.** Let the user add, update, and delete one card at a time.

**Workflow.**

1. User adds the card Black of the account UAH of Monobank, in UAH, ending in `0727`.
2. The bank issues the card again: the user closes the old card and adds the new one with its new digits.
3. User deletes a card they added by mistake.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] Sending an empty currency in an update makes the card multi-currency.

---

### List and browse

**Purpose.** Let the user find and review cards.

**Rules.**

- [ ] Listing is sorted by name by default; sorting by account orders cards by the name of the institution, then the
      name of the account, then its shown number.
- [ ] Every card comes with its account and the institution of that account.
- [ ] The institution, account, and status filters each accept any number of values; selecting none shows every card.
- [ ] Search is a partial, case-insensitive match on the name, the last four digits, the name of the account, and the
      name of its institution.
- [ ] Pagination and empty results behave as for [Categories](categories.md#list-and-browse).

---

### Batch update

**Purpose.** Change the same fields on many cards in one call, for example to close them.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] Before a batch update, the app can ask what the selected cards share, as for [Accounts](accounts.md#batch-update).
- [ ] Account, currency, and status can be changed; any other field is rejected with
      `Batch update is not supported for <field> field`.
- [ ] Every selected card must keep the rules of the [global rules](#global-rules) after the change; otherwise nothing
      changes and the reason is given.

---

### Batch delete

**Purpose.** Delete many cards in a single call.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] Nothing points at a card: every selected card is deleted.

---

### Export

**Purpose.** Export cards as a table with chosen columns.

**Rules.**

- [ ] Columns are `institution`, `account`, `account_number`, `name`, `currency`, `last_four`, and `status`.
- [ ] The account is written as every file names one: the name of its institution, its name, and its account
      number, else its IBAN, whole.
- [ ] `currency` shows `Multi-currency` for a card without a currency; the status is written with a capital letter.
- [ ] The file is saved as `cards-{today}.csv`.
- [ ] An export can be imported back as is.

---

### Import

**Purpose.** Bulk-add cards from a table file.

**Rules.**

- [ ] `Name` and `Last Four Digits` are required; the parts of the account, `Currency`, and `Status` are optional.
- [ ] The account of a row is the stored account its institution, account name, and account number name, as
      [Finding an account](accounts.md#finding-an-account) finds it; a row that names none, or several, fails with
      that reason. Nothing is added.
- [ ] A blank currency, or `Multi-currency` in any case, is no currency.
- [ ] A row whose card is already stored, or appears earlier in the file, is a duplicate and skipped.
- [ ] Rows are validated one by one and the result is reported, as for [Categories](categories.md#import).

---

### Picking a card

**Purpose.** Offer the cards where a card is picked: the account of a statement file.

**Rules.**

- [ ] The list has active cards first, then closed ones; in each group by name, then by the last four digits.
- [ ] Each card comes with the institution of its account and its name in text.
