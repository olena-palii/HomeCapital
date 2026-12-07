# Taxes

## Purpose

Record the taxes paid, when, in which currency, in which country, and of which kind, and see every amount in one
chosen currency, so taxes paid in several currencies can be totalled. Bank exports can be loaded as they are.

Taxes work like [Expenses](expenses.md): the converted amount, the selection model, sorting, search, pagination,
the summary, batch update, batch delete, export, and import follow the same rules, and only what differs is written
here.

## Capabilities

- [Single-tax CRUD](#single-tax-crud) — add, update, delete one tax at a time
- [List and browse](#list-and-browse) — filter by country, type, base, and year, with a total
- [Batch update](#batch-update) — change date, year, account, currency, country, type, base, withholding, or description on many taxes
- [Batch delete](#batch-delete) — delete many taxes in one call
- [Export](#export) — export selected taxes as a table with chosen columns
- [Import](#import) — load taxes from a table file, row by row
- [Taxes due](#taxes-due) — what the incomes of a tax year are expected to pay, less the taxes paid for them, for reports

## Global rules

- [ ] A tax may be made of a transaction on Reconciliation: it takes its date, currency, and account, which
      stay locked while the transaction is there, and the amount it was made with, which may change. The details show the
      transaction, and the filter Linked to a transaction keeps the taxes with one, or without one; see
      [Transaction Links](transaction-links.md#a-linked-record).
- [ ] A tax may have an account, by the rules of the [account of a record](expenses.md#shared-concept-account-of-a-record).
- [ ] A tax has a date, an original amount, and an original currency; country, type, base, year, and description are optional.
- [ ] A tax is a withholding tax when it was withheld from a payment as it was made, such as the tax a broker keeps
      from a dividend. A tax that does not say so is not one: an advance, or a tax paid for a year.
- [ ] The list filters the withholding taxes, or the others.
- [ ] A tax may be [External](fees.md#external-fees): withheld before the money reached any account, such as the
      tax an employer keeps. It has no account and is always a withholding tax.
- [ ] Date, original amount, and original currency follow the rules of [Expenses](expenses.md#global-rules), and
      every tax is kept converted like an expense (see [converted amount](expenses.md#shared-concept-converted-amount)).
- [ ] A tax with an amount below zero is a tax return: tax that came back, as a refund is among expenses. It has the
      type of the tax, or `unknown` for a return of several kinds at once. Taxes of 100 EUR and a return of -30 EUR
      total 70 EUR.
- [ ] Nothing else marks a return, and no rule ties it to the type or to withholding: a return may be a withholding
      tax and be linked to a record, whose fees it lowers (see [Fees](fees.md#percent)).
- [ ] The list filters the returns, or the others; a tax of `0` is not a return.
- [ ] The country is a code of the country catalog, such as `DE`; a tax may have no country. The code is stored in
      upper case whatever case was typed. A code that is not in the catalog is rejected with `Unknown country: XX`.
- [ ] The type is one of `tax`, `social`, `medical`, `military`, and `unknown`; a tax without a type is `unknown`. Any
      other type is rejected with an error that lists the types.
- [ ] The base is what the tax was charged on: one of `incomes`, `investments`, `dividends`, and `unknown`; a tax
      without a base is `unknown`. Any other base is rejected with an error that lists the bases. A yearly tax paid
      with one transfer for a salary and a sold ETF is two taxes, one of `incomes` and one of `investments`.
- [ ] A tax linked to a record takes its base from the record: an income gives `incomes`, a dividend `dividends`, an
      investment and a crypto investment `investments`. The base is written on every write of the tax, whatever is
      sent, and a base sent with another value is rejected on `base` with `Follows the linked record`. A tax linked to a
      transfer keeps the base it is given.
- [ ] A tax whose link is removed, or whose record is deleted, keeps the base it has, and it can be changed again.
- [ ] A linked tax return takes the base of its original, as its other [mirrored values](refunds.md#mirroring).
- [ ] The year is the year the tax was paid for: a whole number from 1999 to the current year, or none. A year outside
      that range is rejected. A tax with no year is for the year of its date; that year is its tax year, and a tax with a
      year has that year as its tax year, whatever its date. Every listed tax has its tax year.
- [ ] A withholding tax may be linked to the income, transfer, investment, crypto investment, or dividend it was
      withheld from, one at most; see [Fees](fees.md#linking). Any other tax is linked to nothing: linking one is rejected with
      `Only a withholding tax is linked to a record`, and a tax that stops being a withholding tax loses its record. The list filters the taxes with a record, or without one, and each listed tax carries
      its record. A file, an import, and a batch update neither read nor write the link.
- [ ] Every tax records its source: entered or imported, as for expenses.
- [ ] Nothing prevents deleting a tax.

---

### Single-tax CRUD

**Purpose.** Let the user enter or correct one tax.

**Workflow.**

1. User adds a tax of 120 EUR on `2026-03-10` for Germany, of type Social.
2. User corrects the amount, or clears the country.
3. User deletes a tax they no longer need.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] Sending an empty country in an update gives the tax no country; sending an empty year gives it no year; sending an
      empty description clears it.
- [ ] Changing the date, amount, or currency updates the converted amounts.

---

### List and browse

**Purpose.** Let the user find and review taxes, with every amount shown in one chosen currency.

**Workflow.**

1. User picks a default currency and browses taxes, newest first.
2. User filters by country and by type.
3. User searches for "DE".

**Rules.**

- [ ] Listing, sorting, the date range, original amount, and original currency filters, pagination, and the summary follow
      [Expenses](expenses.md#list-and-browse); taxes are listed by date descending, then newest added first.
- [ ] The country, type, and base filters each accept any number of values and show taxes with any selected value;
      selecting none shows all taxes.
- [ ] The countries to filter by are those of every tax, whatever the year or the filters, each once, A→Z. Taxes
      without a country add none.
- [ ] The list can select by the year in the date range in one of two ways: by the date the tax was paid (the default) or
      by its tax year. By tax year, a date range of whole years (January 1 to December 31) lists the taxes of those tax
      years, so a tax paid on `2026-03-10` for 2025 is listed for 2025 and not for 2026, and the summary counts it. Any
      other date range, such as one month, still selects by date.
- [ ] Batch update, batch delete, and export with a filter selection select by the same choice as the list.
- [ ] Search is a partial, case-insensitive match on the date, the original amount, the country, and the
      description. `120` finds a tax of `120` and a return of `-120`.
- [ ] Sorted by the amount, returns come below payments.

---

### Batch update

**Purpose.** Change the same fields on many taxes in one call.

**Workflow.**

1. User selects taxes, or a filter such as "Germany in 2025".
2. User sets a new type for all of them.
3. The app reports how many taxes were updated.

**Rules.**

- [ ] Selection follows the [shared selection model](expenses.md#shared-concept-selection-model).
- [ ] Before a batch update, the app can ask what the selected taxes share: for every field that can be changed in
      bulk, the value all of them have, or none when they differ or the value is empty.
- [ ] Date, year, account, External, original currency, country, type, base, withholding, and description can be changed; changing the original amount on
      many taxes at once is rejected, as for expenses.
- [ ] A tax that takes its base from a record or from its original keeps it and takes the rest of the update. The
      answer counts the taxes linked to a record in `fromRecord`, and the linked returns, which keep their
      [mirrored values](refunds.md#mirroring), in `following`.
- [ ] Sending an empty year gives every selected tax no year, so the year of its date; sending an empty country gives
      no country; sending an empty description clears it; leaving a field out keeps each tax's value.
- [ ] Changing the date or currency updates the converted amounts.

---

### Batch delete

**Purpose.** Let the user delete many taxes in one call.

**Workflow.**

1. User selects taxes, or a filter.
2. The app deletes them and reports how many were deleted.

**Rules.**

- [ ] Selection follows the [shared selection model](expenses.md#shared-concept-selection-model).

---

### Export

**Purpose.** Let the user export selected taxes as a table with chosen columns, including amounts in the chosen
currency.

**Workflow.**

1. User picks the columns and the taxes, with the same currency as the list.
2. The app returns a header row plus one row per tax.

**Rules.**

- [ ] Selection follows the [shared selection model](expenses.md#shared-concept-selection-model); a filter selection
      also carries the list's currency.
- [ ] Columns can be `date`, `institution`, `account_type`, `account`, `last_four`, `external`, `original_amount`, `original_currency`, `amount`, `currency`, `country`, `type`, `base`, `withheld`, `year`,
      and `description`. An empty column list, a repeated column, or any other column is rejected with a clear error.
- [ ] `country` is the code, empty when the tax has none; `year` is empty when the tax has none; `withheld` and `external` are `Yes` or `No`; `type` is written with a capital first letter (`Tax`, `Social`,
      `Medical`, `Military`, `Unknown`), and `base` too (`Incomes`, `Investments`, `Dividends`, `Unknown`).
- [ ] A return is written with its minus, in the original and in the converted amount.
- [ ] An export with the columns `date`, `original_amount`, `original_currency`, `country`, `type`, `base`, `withheld`,
      and `description` can be imported back as is.

---

### Import

**Purpose.** Let the user bulk-load taxes from a table file without creating duplicates when the same file is loaded
again. Each row is validated on its own so bad rows never block the rest.

**Workflow.**

1. User picks a table file whose header names the columns `date`, `original_amount`, and `original_currency`, and
   optionally `country`, `type`, `base`, `withheld`, `external`, `year`, and `description`, or says which file column holds each of them (see
   [Import formats](import.md)).
2. The app validates each row.
3. Rows already stored are skipped; the rest are added and converted.
4. The app reports how many rows were imported, skipped as duplicates, and failed, with a table of each.

**Rules.**

- [ ] `withheld` and `external` are read as yes or no, as the flags of [Expenses](expenses.md#import) are; a blank
      cell, or no such column, is no. An External row is a withholding tax whatever `withheld` says, and one that
      names an account fails (see [External fees](fees.md#external-fees)).
- [ ] Dates, amounts, missing columns, and bad rows are handled as for [Expenses](expenses.md#import), but an amount
      with a minus is read as a tax return and not rejected.
- [ ] A return and a payment that differ only in sign are two taxes, not duplicates.
- [ ] A country code is read in any case; a blank or missing country gives the tax no country; a code that is not in
      the catalog fails the row with `Unknown country: XX`.
- [ ] A blank or missing year gives the tax no year; a year outside the range fails the row.
- [ ] A type is read in any case, singular or plural (`Taxes`, `MILITARY`); a blank or missing type gives `unknown`.
- [ ] A base is read in any case (`Incomes`, `DIVIDENDS`); a blank or missing base gives `unknown`.
- [ ] Two taxes are the same when date, original amount (to 2 decimals), original currency, country, type, year, and
      description match.
- [ ] Importing the same file twice adds nothing the second time, while several identical taxes in one file are all
      kept.

---

### Taxes due

**Purpose.** Let a report show how much tax a year still owes: what its incomes are expected to pay, less the taxes
paid for them.

**Workflow.**

1. User has a salary of 1,000 EUR gross in 2025: 800 EUR reached the account, and an External tax of 200 EUR is
   linked to the income. The tax rate of Salary for 2025 is 25%.
2. The taxes due of 2025 are 250 EUR expected, 200 EUR paid, 50 EUR due; once a tax of 50 EUR for 2025 is recorded,
   nothing is due.

**Rules.**

- [ ] An income category counts when its [tax rate](income-categories.md) for the tax year is above 0; a rate of an
      earlier year holds until the next year that has one.
- [ ] The gross of an income is its amount plus the [External charges](fees.md#external-adjustments) linked to it:
      the gross income the reports show. The gross of a category is the gross of its incomes dated in the calendar
      year, refunds with their sign.
- [ ] The expected taxes are the gross times the rate, per income, per category, and in total.
- [ ] What is paid is taxes only, never a commission, and never more than what is expected:
  - [ ] The [taxes linked](fees.md#linked-taxes) to an income, External or on an account, returns with their sign,
        count up to its expected taxes. What one income paid above them is lost: it does not pass to another income.
        No tax above zero counts against a refund income, and a tax return lowers what was paid. What is paid for a
        category is never below 0 and never above its expected taxes.
  - [ ] The taxes for that tax year that are not withholding taxes, of every type, by the year they are for and not
        by their date, returns with their sign, are shared among the categories by what is left to pay of each. A
        category takes no more than what is left of it, and what is above everything left does not count.
  - [ ] A tax linked to a dividend, an investment, a crypto investment, or a transfer, and a withholding tax linked
        to nothing, are not part of it.
- [ ] What is due is the expected taxes less what was paid. The categories add up to the totals.
- [ ] From May 1 of the year after the tax year, the year is settled and nothing is due: rates and amounts are
      approximate, so a small difference does not stay due forever.
- [ ] The categories come by expected taxes, largest first, then by name.
- [ ] Only incomes by category are counted: dividends and the gains of sold stocks are not.
- [ ] An income, an External charge, a linked tax, or a tax without a rate into the report currency counts as 0 and
      is named, as the [rate quality](reports.md#shared-concept-rate-quality) of reports says.

Example: Salary at 25% has two incomes of 1,000 gross, with taxes of 300 linked to the first and none to the second:
the first counts 250. Rent at 30% has an income of 3,000 and nothing linked. The taxes paid for the year are 230.

| Category | Expected | Linked, counted | Left  | Share of 230 | Paid | Due |
| -------- | -------- | --------------- | ----- | ------------ | ---- | --- |
| Salary   | 500      | 250             | 250   | 50           | 300  | 200 |
| Rent     | 900      | 0               | 900   | 180          | 180  | 720 |
| Total    | 1,400    | 250             | 1,150 | 230          | 480  | 920 |
