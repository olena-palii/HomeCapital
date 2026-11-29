# Taxes

## Purpose

Record the taxes paid, when, in which currency, in which country, and of which kind, and see every amount in one
chosen currency, so taxes paid in several currencies can be totalled. Bank exports can be loaded as they are.

Taxes work like [Expenses](expenses.md): the converted amount, the selection model, sorting, search, pagination,
the summary, batch update, batch delete, export, and import follow the same rules, and only what differs is written
here.

## Capabilities

- [Single-tax CRUD](#single-tax-crud) — add, update, delete one tax at a time
- [List and browse](#list-and-browse) — filter by country, type, and year, with a total
- [Batch update](#batch-update) — change date, year, account, currency, country, type, withholding, or description on many taxes
- [Batch delete](#batch-delete) — delete many taxes in one call
- [Export](#export) — export selected taxes as a table with chosen columns
- [Import](#import) — load taxes from a table file, row by row

## Global rules

- [ ] A tax may have an account, by the rules of the [account of a record](expenses.md#shared-concept-account-of-a-record).
- [ ] A tax has a date, an original amount, and an original currency; country, type, year, and description are optional.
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
- [ ] The year is the year the tax was paid for: a whole number from 1999 to the current year, or none. A year outside
      that range is rejected. A tax with no year is for the year of its date; that year is its tax year, and a tax with a
      year has that year as its tax year, whatever its date. Every listed tax has its tax year.
- [ ] A withholding tax may be linked to the income, transfer, investment, or dividend it was withheld from, one at
      most; see [Fees](fees.md#linking). Any other tax is linked to nothing: linking one is rejected with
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

- [ ] Listing, sorting, the date range and original currency filters, pagination, and the summary follow
      [Expenses](expenses.md#list-and-browse); taxes are listed by date descending, then newest added first.
- [ ] The country and type filters each accept any number of values and show taxes with any selected value;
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
- [ ] Date, year, account, External, original currency, country, type, withholding, and description can be changed; changing the original amount on
      many taxes at once is rejected, as for expenses.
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
- [ ] Columns can be `date`, `institution`, `account_type`, `account`, `last_four`, `external`, `original_amount`, `original_currency`, `amount`, `currency`, `country`, `type`, `withheld`, `year`,
      and `description`. An empty column list, a repeated column, or any other column is rejected with a clear error.
- [ ] `country` is the code, empty when the tax has none; `year` is empty when the tax has none; `withheld` and `external` are `Yes` or `No`; `type` is written as stored (`tax`, `social`, `medical`,
      `military`, `unknown`).
- [ ] A return is written with its minus, in the original and in the converted amount.
- [ ] An export with the columns `date`, `original_amount`, `original_currency`, `country`, `type`, `withheld`, and
      `description` can be imported back as is.

---

### Import

**Purpose.** Let the user bulk-load taxes from a table file without creating duplicates when the same file is loaded
again. Each row is validated on its own so bad rows never block the rest.

**Workflow.**

1. User picks a table file whose header names the columns `date`, `original_amount`, and `original_currency`, and
   optionally `country`, `type`, `withheld`, `external`, `year`, and `description`, or says which file column holds each of them (see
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
- [ ] Two taxes are the same when date, original amount (to 2 decimals), original currency, country, type, year, and
      description match.
- [ ] Importing the same file twice adds nothing the second time, while several identical taxes in one file are all
      kept.
