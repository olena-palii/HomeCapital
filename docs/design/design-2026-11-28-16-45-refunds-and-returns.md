# Design — Refunds and Returns

Status: Approved (2026-11-28)

## Problem

Money comes back: a shop refunds a purchase, a tax office returns overpaid tax, a broker reverses a dividend. The
user needs such a record to lower the totals of its table and of the reports, to stay next to what it gives back,
and to be read from a statement that lists it with the opposite sign of a payment.

## Terms

A **refund** is a record with a negative original amount in one of five tables. The interface names it by the table:

| Table              | Name     | Amount and currency in the details | Its original, in the details | The refunds of an original |
| ------------------ | -------- | ---------------------------------- | ---------------------------- | -------------------------- |
| Expenses           | Refund   | Refund Amount, Refund Currency     | Refund For                   | Refunds                    |
| Commissions        | Refund   | Refund Amount, Refund Currency     | Refund For                   | Refunds                    |
| Taxes              | Return   | Return Amount, Return Currency     | Return For                   | Returns                    |
| Incomes, Dividends | Reversal | Reversal Amount, Reversal Currency | Reversal For                 | Reversals                  |

The **original** of a refund is the record of the same table it gives back. Transfers and investments take no
negative amount.

## Public interface

### Expenses of another table are gone

- `CategoryService` — a category has no `target`: no field, no column of a file, no rule. A file with a `target`
  column is imported with the column ignored.
- `ExpenseService` — `create`, `update`, `batchUpdate`, and `import` store expenses only; nothing is moved to taxes
  or commissions, and their answers carry no `moved`.
- The seed has no Taxes and no Commissions category. Stored ones stay as categories of expenses.

### The sign

`ExpenseService`, `IncomeService`, `DividendService`, `CommissionService`, `TaxService`:

- `create`, `update`, `import` — `original_amount` takes any number. A negative amount is a refund; zero is not.
- `list`, `export`, `batchUpdate`, `batchDelete` — the filter takes `refund?: boolean`: the refunds, or the others.
- Totals, converted amounts, sorting, and export carry the sign. Search matches the digits of the amount. A refund
  and a payment that differ only in sign are not duplicates. Files have no other mark of a refund.
- `IncomeService.list` — the taxes expected from a reversal are negative.
- `FeeService.of` — a linked refund of a commission or of a tax is a line with a negative amount and lowers the
  percent, which may go below zero.

`ExpenseReportService` — every report sums the amounts with their signs, a refund in the period of its own date.

- A share is counted among what is above zero: its base is the sum of the positive parts, and a part below zero
  has no share (`null`); a part of nothing has a share of 0. This holds for the categories of a period, for each pair (mandatory, regular,
  subscription), for the quadrants, and for the pairs inside a category. Food 300, Transport 100, Clothing -100:
  the total is 300, the shares are 75%, 25%, and none.
- The donut has the categories above zero, with the same shares.
- Comparisons, monthly amounts, averages, and history use the signed sums and have no rule of their own.

Renderer, the sign of the amounts of a file (`src/csv/filter.ts`): `AmountSign` has `'invert'`, the same options for
every table: As is, Absolute, Invert, Only negative, Only positive, Non-negative, Non-positive.

### The original of a refund

`RefundService` (in `electron/services/refunds.ts`), over the five tables (`RefundTable`):

- `link(table, refundId, originalId): Result<void>` — points a refund at its original, replacing the one it had,
  and gives the refund the mirrored values of the original. Rejected when the refund is not negative, when the
  original is a refund itself, or when either is not found.
- `unlink(table, refundIds): Result<number>` — the refunds keep their last values and point at nothing.
- `of(table, id): Result<{ original: RefundOriginal | null; items: RefundItem[]; percent: number | null }>` — both
  ends of the link of a record: the original of a linked refund, and the refunds of a record by date with the share
  of it they give back; no percent without refunds, when a refund is in another currency, or when the record is of
  nothing. `RefundItem = { id, date, original_amount, original_currency, description }`; `RefundOriginal` adds
  `label`, what names the record on its page (the category, the stock, the type).
- `candidates(table, refundId, search?): Result<RefundCandidate[]>` — the originals a refund may point at: not
  negative, in the currency of the refund, dated no later than it. Without a search, only those whose remainder (the
  amount less the refunds already linked) is not below the refund. With a search, of any amount. The exact remainder
  first, then by date, newest first. At most 100. `RefundCandidate` is a `RefundOriginal` with its `remainder`.
- `exportLinks(): string[][]`, `importLinks(rows): { linked: number; failed: number }` — the links of all five
  tables by the row numbers of both ends, for the export and import of all data (`refs_refunds.csv`).

The five services:

- A row carries `refund_of_id`, the id of its original; what the original is comes from `RefundService.of`.
- The filter takes `linked?: boolean`. It reads the link a row is expected to have: the original of a refund; the
  record of a commission or of a withholding tax that is not a refund. Any other row is in neither answer.
- `create` and `update` take `refund_of_id`; a file and a bulk update neither read nor write it.

Mirroring, while a refund has an original:

| Table       | Mirrored values                                                    |
| ----------- | ------------------------------------------------------------------ |
| Expenses    | category, mandatory, regular, subscription                         |
| Incomes     | category                                                           |
| Dividends   | broker, stock                                                      |
| Commissions | type, investment, institution, and the record it is charged on     |
| Taxes       | type, country, year, withholding, and the record it is withheld of |

- A write of the original writes the same values to its refunds.
- `update` of a refund with a mirrored value is rejected with `Follows the linked <noun>`; `FeeService.link` and
  `unlink` of such a commission or tax are rejected the same way.
- `batchUpdate` skips the mirrored values of linked refunds and answers how many it skipped (`following`).
- A refund that stops being negative loses its original. An original that becomes negative loses its refunds. A
  deleted original leaves its refunds, pointing at nothing.
- Nothing else is checked after linking: the currency, the dates, and the amounts are rules of `candidates` only.

### Pages

Expenses, Incomes, Dividends, Commissions, Taxes:

- Add and Edit: a checkbox named as the table names a refund, after the amount row; the amount is typed without a
  minus. Edit of a linked refund shows the mirrored fields disabled, with the hint that they follow the original.
  Bulk Update has no such checkbox.
- Table: a refund shows its amounts with the minus.
- Details of a refund: its amount and currency under the names of the table, without the minus; a section named
  as the table names its original, with the original as a card and a remove button that asks first, or
  "No linked transaction" and **Link**, which opens a chooser with a search. The badge Linked or Unlinked follows
  the filter `linked`.
- Details of an original with refunds: a section named as the table names them, with the percent given back in its
  title and a line per refund with a remove button that asks first. It has no button that adds one.
- Filters: one named as the table names a refund (All, Yes, No), and Link Status (All, Linked, Unlinked).
- Commissions and Taxes: the section of the record a fee is charged on is named Commission For and Tax For; for a
  linked refund it has no Link and no remove button.
- Categories: no Target column, field, or filter.

## Data model

Migration `0022_refunds_and_returns.sql`, the one migration of the release:

| table                                              | column         | type    | notes                                |
| -------------------------------------------------- | -------------- | ------- | ------------------------------------ |
| `categories`                                       | `target`       |         | dropped                              |
| `expenses`, `incomes`, `dividends`, `commissions`, | `refund_of_id` | INTEGER | nullable, references the same table, |
| `taxes`                                            |                |         | `ON DELETE SET NULL`                 |

The amount columns already store any number.

## Module shape

- `electron/services/core/fields.ts` — `SignedNumberField`.
- `electron/services/core/converted.ts` — `refundFields()`: the signed amount and `refund_of_id`; the `refund` and
  `linked` filters; `RefundLinking`, what a service declares of its refunds, and with it in `ConvertedService` the
  rule of both ends, the mirroring on linking and on a write of the original, and the batch update that skips the
  mirrored values.
- `electron/services/refunds.ts` — `RefundService`, built in `createServices` over the five services: what works
  across the tables.
- `electron/services/core/reports.ts` — `shares(parts)`: the shares among the positive parts.
- `electron/services/expense-reports.ts` — uses it for every share.
- `electron/services/expenses.ts`, `categories.ts`, `db/schema/categories.ts`, `db/seed/categories.csv` — the move
  to another table and `target` removed.
- `electron/services/data-transfer.ts` — `refs_refunds.csv`.
- `electron/db/repository.ts`, `query.ts` — `RangeSpec.lt`.
- `src/pages/data/records.tsx` — `refund: { name, plural, table, mirrored }` of a record page gives it the checkbox,
  the filters, the names in the details, both sections, the badge, and the mirrored fields kept in Edit;
  `src/pages/RefundLinks.tsx` — the two sections with their chooser; `src/components/data/` — `ForSection`,
  `FeesSection`, and `RecordChooser` take a title and work without what only fees need.

No new domain folder.

## Boundaries

- `electron/README.md`: a convertible table has a `NonNegativeNumberField` or a `PositiveNumberField` as its
  amount. The five tables of this release take a `SignedNumberField`; the README names them.
- The sign is the only mark of a refund. No field, flag, or file column stores it; the checkbox and the filter are
  views of it.
- A refund holds the link to its original; an original never knows its refunds. Every read from the side of the
  original goes through `RefundService`.
- Mirrored values are stored on the refund, so lists, reports, and files read them as any other value. They are
  written only by the link and by a write of the original, inside the transaction of that write.
- Report services only read: the share rule is arithmetic over sums they already have.
- The amount rule of the import wizard stays in `src/csv` and knows nothing of the table.
