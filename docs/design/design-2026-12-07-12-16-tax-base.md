# Design: Tax Base

Status: Approved (2026-12-07)

## Problem

A tax says what kind it is (tax, social, medical, military) and nothing about what it was charged on. A yearly tax
paid with one transfer covers a salary and a sold ETF, and the app cannot tell the two parts apart, on the page or
in a report. A tax needs to say its base: incomes, investments, or dividends.

## Stages

One stage: storage, service, and the page Taxes. No prototype: one field, one column, one filter.

## Examples

| Tax                                              | Base          | How it is set                  |
| ------------------------------------------------ | ------------- | ------------------------------ |
| `3000 EUR` of a yearly tax, for the salary       | `incomes`     | by hand                        |
| `200 EUR` of the same yearly tax, for a sold ETF | `investments` | by hand                        |
| `150 EUR` withheld from a dividend, linked to it | `dividends`   | from the dividend, not changed |
| `200 EUR` withheld from a salary, linked to it   | `incomes`     | from the income, not changed   |
| a tax linked to a transfer                       | any           | by hand                        |
| a tax typed without a base                       | `unknown`     | the default                    |

A yearly tax of `3200 EUR` made of one transaction becomes two taxes with what Transaction Links gives: the amount
of the tax is changed to `3000`, and a second tax of `200` is made of the same transaction.

## Public interface

`TaxDto` gains `base: 'incomes' | 'investments' | 'dividends' | 'unknown'`, apart from `type`. Default `unknown`.

- `create` and `update` take `base`.
- A tax linked to a record it was charged on takes its base from the record:

  | Linked to           | Base          |
  | ------------------- | ------------- |
  | an income           | `incomes`     |
  | a dividend          | `dividends`   |
  | an investment       | `investments` |
  | a crypto investment | `investments` |
  | a transfer          | as set        |
  - The service writes that base on every write of the tax, whatever is sent. A `base` sent with another value
    fails on the field `base`: `Follows the linked record`.
  - A tax whose link is removed, or whose record is deleted, keeps the base it has, and it can be changed again.

- A tax return takes the base of its original, as it takes its other mirrored values.
- `list` filters by `base` (several values) and sorts by it. The view `taxes_list` has the column.
- `batchUpdate` takes `base`. Tax returns linked to an original keep it and are counted in `following`, as a
  refund's mirrored values are; taxes that take their base from a record keep it and are counted in `fromRecord`.
- Import reads a column `base`; a file without it gives `unknown`. Export writes `base`.
- Export All and Import All carry `base` in `taxes.csv`.

## Pages

**Taxes:**

- the column Base, after Type, and the filter Base;
- Add and Edit have the field Base, after Type; on a tax that takes its base from a record or an original the
  field is disabled, with the value shown;
- Bulk Update offers Base and reports the taxes it skipped, each kind on its own line: the returns with the line
  it has for refunds, and the taxes linked to a record with `N taxes take their base from a linked record.`

**Reconciliation:** the Add dialog of a tax made of a transaction has the field, as the dialog of Taxes does.

## Data model

Changed table `taxes`:

| column | type | notes                                                                           |
| ------ | ---- | ------------------------------------------------------------------------------- |
| base   | TEXT | not null, default `'unknown'`; `incomes`, `investments`, `dividends`, `unknown` |

The migration gives every stored tax linked to an income, a dividend, an investment, or a crypto investment the
base of its record, and every other tax `unknown`. The view `taxes_list` gains the column.

One migration for the release.

## Module shape

- `electron/db/schema/enums.ts`: `taxBases`; `electron/db/schema/taxes.ts`: the column.
- `electron/services/taxes.ts`: the field, the filter, the base of a linked tax, the batch update.
- `electron/services/fee-links.ts`: which base a linked record gives.
- `src/pages/TaxesPage.tsx`: the column, the filter, the field, Bulk Update.
- No new domain, no new IPC method.

## Boundaries

From `electron/README.md`:

- The rules of a record live in the service of its table: `TaxService` alone decides the base of a tax.
- Tests go through the services of `createServices`.

New rule: the base of a tax linked to a record is derived and stored, never typed: every write of the tax sets it.

Not in this release: a split action on a tax; a base on commissions; any change of a report (the effective tax
rate and a table of taxes by base in Taxes & Fees); linking a tax to the records its base covers.
