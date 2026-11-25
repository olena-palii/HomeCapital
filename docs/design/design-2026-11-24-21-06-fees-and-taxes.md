# Design: Fees and Taxes

Status: Approved (2026-11-24)

## Problem

Taxes and commissions say too little: a tax does not say which year it was paid for, a commission does not say who
charged it or whether it was paid for investing, and both hide records of no known kind behind "Other". Bank exports
list taxes and bank fees among expenses, so they land in the wrong table. Income categories cannot say which share of
an income is expected to go to taxes.

## Public interface

Every record table follows the existing record pattern (see [electron/README.md](../../electron/README.md)). Only what
differs is written here. Behavior rules go to [taxes.md](../taxes.md), [commissions.md](../commissions.md),
[categories.md](../categories.md), [expenses.md](../expenses.md), [income-categories.md](../income-categories.md), and
[institutions.md](../institutions.md).

### Taxes

`TaxService`:

- `type`: `tax | social | medical | military | unknown`, default `unknown` (in place of `other`).
- `year`: optional whole number from 1999 to the current year, the year the tax was paid for
  (`Year must be from 1999 to <current year>`). A blank value or `null` is no year. Part of `duplicateKey` and of the
  export and import columns; not a batch field.
- Every row carries `tax_year`: `year`, or the year of `date` when the tax has no year. It is read-only.
- List filter `yearBy: 'date' | 'tax_year'` (default `date`). With `tax_year`, a date range of whole years (January 1
  to December 31; either bound may be left out) selects by `tax_year`; any other range selects by date. Batch update,
  batch delete, export, and `batchValues` with a filter selection select the same way.

### Commissions

`CommissionService`:

- `type`: `atm | banking | broker | unknown`, default `unknown` (in place of `atm | investment | banking | other`).
- `investment`: boolean, optional, default false. Always true for type `broker`, in create, update, batch update, and
  import, whatever was sent. A batch field.
- `institution_id`: optional `institutionIdField`. Type `atm` and `banking` take a bank (`Institution must be a
bank`), `broker` takes a broker (`Institution must be a broker`), `unknown` takes none
  (`Institution is not allowed for an unknown type`). An update that changes only the type is checked against the
  stored institution. Import finds the institution by code or name and never adds one. Not a batch field: a batch
  update that changes the type clears the institutions of another kind.
- `duplicateKey`: date, original amount and currency, type, institution, description.
- List filter `investment`: true, false, or left out.
- List filter `institution_id`: any number of institutions; `options('institution_id')` answers the ids of the
  institutions of every commission.
- Listed rows carry `institution_name` and `institution_kind`; sorting by institution orders commissions by the name
  of the institution.
- `hasInstitution(id, types)`: registered as the records source that keeps the kind of a bank and of a broker.

A commission points at an institution, not at an account.

### Institutions

`InstitutionService`:

- `addRecordsSource` also takes the kind `bank`. Messages of a kept kind:
  `IBKR has dividends or broker commissions, so it must stay a broker.` and
  `Monobank has ATM or banking commissions, so it must stay a bank.`
- An institution with commissions cannot be deleted, as with accounts and dividends. Its related records add
  commissions (how many, and their original currencies A→Z) between accounts and dividends.

### Categories

`CategoryService`:

- `target`: `expenses | taxes | commissions`, default `expenses`: the table that keeps the expenses of the category.
  Read in any case in import; part of the export and import columns; not a batch field.
- `update` keeps the target of a category that has expenses:
  `Categories with related expenses cannot change their target.`
- Seed: the categories Taxes and Commissions have the targets `taxes` and `commissions`.

### Expenses

`ExpenseService` writes an expense of a category with the target `taxes` or `commissions` into that table through its
service, and keeps no expense:

- The tax or commission keeps the date, the original amount and currency, and the description; its type is `unknown`.
  The commission is not an investment and has no institution; the tax has no country and no year. Mandatory,
  regular, and subscription are dropped.
- `create` and `update` return `{ moved: { table: 'taxes' | 'commissions'; id: number } }` in place of the expense;
  `update` also deletes the expense.
- `batchUpdate` to such a category moves every selected expense and deletes it; the result adds
  `moved: { taxes: number; commissions: number }`. If one of them is rejected by the other table, nothing changes.
- `import` writes such rows through the import of the other table, which counts duplicates by its own rules; the
  result counts them as imported and adds `moved`. The whole import is one transaction.

### Income categories

`IncomeCategoryService`:

- `tax_rate`: optional number from 0 to 100 (`Tax % must be from 0 to 100`); a blank value or `null` is none. Stored,
  listed, exported, and imported as `Tax %`; not a batch field. Nothing computes with it yet.

### Renderer

- Taxes page: Year column and field, `Date paid / Tax year` filter that sets `yearBy`, Unknown type.
- Commissions page: types ATM, Banking, Broker, Unknown; Investment column, field, filter, and bulk field;
  Institution column, field, and filter; the field offers banks or brokers by the chosen type.
- Type of a tax and of a commission is a gray badge without a dot.
- Categories page: Target column and field. Income Categories page: Tax % column and field.
- Expenses page: saving an expense, or a bulk update, with a category of another target asks to confirm the move
  (`Move to Taxes?`), then reports where the records went; the import result names the moved rows per table.

## Data model

| Table               | Change                                                                                   |
| ------------------- | ---------------------------------------------------------------------------------------- |
| `taxes`             | `type`: `other` → `unknown`; add `year`; add generated column `tax_year`                 |
| `taxes_list`        | view also has `year` and `tax_year`                                                      |
| `commissions`       | `type`: `other` → `unknown`, `investment` → `broker`; add `investment`, `institution_id` |
| `categories`        | add `target`, default `expenses`                                                         |
| `income_categories` | add `tax_rate`, nullable                                                                 |

`tax_year` is a virtual generated column: `coalesce(year, cast(strftime('%Y', date) as integer))`.
`commissions.institution_id` references `institutions` without cascade, so the institution is kept.

One migration, `0013_fees_and_taxes.sql`. It renames the stored types: `other` becomes `unknown`, and a commission of
type `investment` becomes `broker` with `investment` set.

## Module shape

```
electron/
  db/schema/enums.ts                  # tax and commission types, categoryTargets
  db/schema/taxes.ts, commissions.ts, categories.ts, incomeCategories.ts
  db/seed/categories.csv              # target column
  services/core/transaction.ts        # new: Transact, inTransaction
  services/taxes.ts, commissions.ts, categories.ts, income-categories.ts, expenses.ts, institutions.ts
  services/services.ts                # wiring: taxes and commissions before expenses
src/
  pages/TaxesPage.tsx, CommissionsPage.tsx, CategoriesPage.tsx, IncomeCategoriesPage.tsx, ExpensesPage.tsx
  components/data/import/             # result step names the moved rows
```

No new domain folder.

## Changes against the code of pull request 24

This release takes the items Fee types, Tax year and income tax rate, Commission institution, and Category target of
pull request 24 and changes them as follows.

1. One migration in place of four.
2. `tax_year` is a column of `taxes`, so a list, a batch update, a batch delete, and an export by tax year filter in
   their own query. The service no longer loads the ids of every matching tax.
3. Listed commissions carry the name and the kind of their institution, and sort by the name of the institution, as
   balances do.
4. The Institution field and column of Commissions use `institutionOption` and `KindIcon` of
   `src/pages/institutions.ts`.
5. The message of a kept kind names commissions, and a bank can be kept as a bank.
6. Bulk Update follows the rule of release 0.21.0: fields start with the values the selected records share, and a
   date or a dropdown without a shared value starts empty. `batchValues` answers the new batch field `investment`.
7. The details panel of release 0.21.0 shows the new values: Year of a tax; Investment and Institution of a
   commission; Target of a category; Tax % of an income category. The details of an institution list its commissions
   among the related records. Their link opens Commissions filtered by the institution, so Commissions gets an
   Institutions filter.

## Boundaries

- [electron/README.md](../../electron/README.md): joins live in views; lookups across services go through
  `ForeignIdField`; services are wired only in `createServices`.
- New rule: a service that writes into another table calls the service of that table, never its repository, inside
  one transaction (`inTransaction`).
- [src/README.md](../../src/README.md): changed shared components are shown in the gallery.
- user-interface.md: 5.1 Expenses, 5.2 Categories, 5.6 Income Categories, 5.9 Taxes, 5.10 Commissions, 5.11 Banks &
  Brokers.
