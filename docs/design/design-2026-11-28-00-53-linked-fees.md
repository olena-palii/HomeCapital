# Design: Linked Fees

Status: Approved (2026-11-28)

## Problem

A commission or a tax is a record of its own: nothing says which income, transfer, investment, or dividend it was
charged on, so the user cannot see what a transfer or a purchase really cost. A transfer also loses money that no
bank reports: the amount that arrives is less than the rate gives, and that difference is nowhere.

## Public interface

### `CommissionService` and `TaxService`

A commission and a tax point at the record they were charged on.

```ts
type FeeRecordTable = 'incomes' | 'transfers' | 'investments' | 'dividends';
type FeeKind = 'commissions' | 'taxes';

/** New fields of `CommissionDto` and `TaxDto`; at most one of the four is set. */
type FeeLink = {
  income_id: number | null;
  transfer_id: number | null;
  investment_id: number | null;
  dividend_id: number | null;
};

/** The record a fee points at, as a listed row carries it. */
type FeeRecord = {
  table: FeeRecordTable;
  id: number;
  /** The category of an income, the stock and the operation of an investment, the stock of a dividend, the accounts of a transfer. */
  label: string;
  /** Date, amount, and currency: one for an income, an investment, and a dividend; one per side of a transfer, sent first. */
  parts: { date: string; amount: number; currency: string }[];
};
```

- `create` and `update` take the four ids. Each is the id of a stored record or `null`. A row with more than one of
  them is rejected under the second with `A commission is linked to one record` (`A tax ...`).
- A link has no other rule: any commission and any tax goes with any record, whatever their dates, currencies, and
  types. Linking changes no other field of the fee.
- `list` takes `linked?: boolean`: the fees with a record, or without one. Each listed row has `record`, the
  `FeeRecord` it points at, or `null`.
- A tax has `withheld: boolean`, false unless given: whether it was withheld from a payment. Only a withholding
  tax is linked: the four ids on any other tax, and `FeeService.link` of one, are rejected with
  `Only a withholding tax is linked to a record`; a tax whose `withheld` becomes false, in `update` or
  `batchUpdate`, loses its record; a link file does not link one. `list` filters by `withheld`; `export`, `import`,
  and `batchUpdate` take it. The candidates of a record are withholding taxes only.
- A record that is deleted leaves its fees: they stay, linked to nothing.
- `export`, `import`, and `batchUpdate` do not read or write the four ids: the files of a page and a bulk update
  stay as they are.

### `FeeService` (`electron/services/fees.ts`), new

What a record was charged, and the linking from both ends.

```ts
type FeeItem = {
  /** `hidden` is worked out, has no id, and is never unlinked. */
  kind: 'commission' | 'tax' | 'hidden';
  id: number | null;
  date: string;
  original_amount: number;
  original_currency: string;
  /** The type of the commission or of the tax; none for `hidden`. */
  type: string | null;
  description: string | null;
};

type RecordFees = {
  items: FeeItem[];
  /** The fees against the amount of the record, 0-100 and more; null when it cannot be worked out. */
  percent: number | null;
};
```

- `of(table, id, currency?): Result<RecordFees>`: the commissions and the taxes linked to the record, and for a
  transfer its hidden fee.
  - Order: by date; on one date the fees in the currency of the sent side, then the hidden fee, then the fees in
    the currency of the received side, then any other; then by id.
  - Hidden fee, for a transfer with both sides in currencies of the catalog:
    `sent amount × rate(sent currency → received currency, on the sent date) − received amount`, in the received
    currency, to 2 decimals, dated the received date. The rate is the stored rate (`RateService.storedRate`), `1`
    in one currency. No item without a stored rate, for a crypto transfer, and when the difference is `0`. It is
    below zero when more arrived than the rate gives. It is never stored.
  - `percent`: with a `currency`, the sum of the items brought into it, each at the stored rate of its own date,
    divided by the amount of the record brought into it the same way: the amount of an income or a dividend, the
    proceeds of an investment, the sent amount of a transfer, or its only side. `null` without a `currency`,
    without items, when an item or the record has no stored rate, and when the amount of the record is `0`.
- `candidates(kind, table, id, search?): Result<FeeItem[]>`: the fees linked to nothing that may be of the record,
  newest first.
  - Commissions: those with the date and the currency of the record, for a transfer of either side; first those
    below 10% of the amount they matched, then the others.
  - Taxes: those with the date and the currency of what a transfer received, or of any other record, and below 50%
    of that amount.
  - With `search`: the fees linked to nothing that the search of its page finds, dated no earlier than the record
    was sent, 100 at most, those below the share first: commissions in the currency of a side, of any amount;
    taxes in the currency of the amount they are taken from, and not above it.
- `records(kind, feeId, table, search?): Result<FeeRecord[]>`: the records of one table that the fee may be of, by
  the same rules from the other end: for a commission, those with its date and currency, a transfer by either side;
  for a tax, those that received on its date and in its currency an amount it is below 50% of. With `search`, the records the search of
  its page finds that `candidates` would offer the fee to, 100 at most.
- `link(kind, feeIds, table, id): Result<number>`: links the fees to the record, replacing the record each had;
  answers how many.
- `unlink(kind, feeIds): Result<number>`.
- `counts(table, selection): { commissions: number; taxes: number }`: the fees of the selected records, for the
  confirmation of a deletion.
- `exportLinks(kind): string[][]` and `importLinks(kind, rows, ids): { linked: number; failed: number }`: the link
  files of all data, below.

Error modes:

| case                                 | message                                   |
| ------------------------------------ | ----------------------------------------- |
| record or fee does not exist         | the not found message of an id            |
| more than one of the four ids on fee | `A commission is linked to one record`    |
| a table that is not one of the four  | `Invalid record: <value>`, in a link file |

### `DividendService`

A dividend has no income category and no expected taxes: its taxes are those linked to it.

- `create`, `update`, `batchUpdate`, and the `category_id` filter of `list` no longer take a category; a listed
  dividend has no `category`, `category_color`, `tax_rate`, and `expected_taxes`.
- `export` has no `category` column; `import` does not read one, so a file of an earlier version is imported.
- `IncomeCategoryService`: dividends are not among the related records of an income category and do not keep it
  from being deleted.

### `TransferService`

- `merge`: the transfer that is kept gets the fees of the transfer that is dropped.
- `split`: each fee of the transfer goes with one of the two:
  1. in the currency of one side only, with that side;
  2. otherwise on the date of one side only, with that side;
  3. otherwise with the sent side.
- A deleted transfer leaves its fees, as every record does.

### `DataTransferService`

The folder of all data has two more files, written and read after every table:

| file                   | columns                                  |
| ---------------------- | ---------------------------------------- |
| `refs_commissions.csv` | `commission_row`, `record`, `record_row` |
| `refs_taxes.csv`       | `tax_row`, `record`, `record_row`        |

- A row number is the place of a row among the data rows of its file, from 1. `record` is the table of the other
  end: `incomes`, `transfers`, `investments`, or `dividends`.
- An import links the record each row became. A link whose row was not stored (it failed, or was a duplicate), or
  names no row, is not made and is counted as failed; the others are made.
- `ImportAllResult` gets `links: Partial<Record<FeeKind, { linked: number; failed: number }>>`.
- `import` takes `rowIds: true`, and `ImportResult` then has `ids: (number | null)[]`: for each data row of the
  file, the id of the record it was stored as, `null` for a failed or a duplicate row. An import of a page does not
  ask for them.

### IPC

`window.api.fees`: `of`, `candidates`, `records`, `link`, `unlink`, `counts`.

## Renderer

- **Fees section**, in the details panel of an income, a transfer, an investment, and a dividend: the title
  `Fees (1.4%)`, or `Fees` without a percent; a line per item with its kind, type, date, and amount in its own
  currency; `No fees` without items. The Add and Edit dialogs of these records have nothing of fees.
  - `+ Commission` and `+ Tax` under the lines open the chooser of the fees linked to nothing, with a search and
    several picked at once, each by a click anywhere on its card; Add links them at once.
  - The remove button of a line asks first (Remove Fee), then unlinks the fee. The hidden fee has no remove button.
  - Nothing here adds or deletes a commission or a tax.
- **Commissions and Taxes**: the details panel shows Linked or Unlinked after its title, as a transfer has, and
  ends with the section For: the record as a card with a button that unlinks it after a confirmation (Unlink
  Transaction), or `No linked transaction` with Link. Link opens a chooser with the fee as a card, a search, the four tables as a toggle under it, and
  the candidates of the chosen table; Link on a card links the record at once. The chooser opens on Incomes for a
  tax, on Investments for a Broker commission, and on Transfers for any other commission. The Add and Edit dialogs have
  nothing of it. The table gets the column For, hidden until ticked, which names the record, and the filter Link
  Status: All, Linked, Unlinked. Taxes has the checkbox Withholding Tax after Type and the column Withheld; a tax
  that is not a withholding tax has no badge and no For section, and is not among the Unlinked.
- **Confirm Deletion** of the four record pages says how many commissions and taxes stay, linked to nothing, when
  the records have any.
- **Import wizard, Filter step**: in a dialog wide enough for one row, a line of a filter stays on one row
  whatever the name of its column and its condition: the column dropdown shrinks and cuts its text, and the remove
  button keeps its place.
- The gallery gets the Fees section in the details panel and the two choosers.

## Data model

Changed tables `commissions` and `taxes`, each with four new columns:

| column        | type    | notes                                         |
| ------------- | ------- | --------------------------------------------- |
| income_id     | INTEGER | null, `incomes.id`, set to null on delete     |
| transfer_id   | INTEGER | null, `transfers.id`, set to null on delete   |
| investment_id | INTEGER | null, `investments.id`, set to null on delete |
| dividend_id   | INTEGER | null, `dividends.id`, set to null on delete   |

`taxes` also gets `withheld` INTEGER, not null, default false.

The views `commissions_list` and `taxes_list` carry the new columns. Nothing is stored for the hidden fee or the
percent.

Changed table `dividends`: the column `category_id` is removed, and the view `dividends_list` with it.

Migration `0021_linked_fees.sql`: adds the columns and rebuilds the two views; rebuilds `dividends` without
`category_id`, keeping the converted amounts, and its view.

## Module shape

- `electron/db/schema/commissions.ts`, `taxes.ts`: the four columns.
- `electron/services/fees.ts`, new: `FeeService`. It holds the two fee services and the four record services, and
  is the only place that knows the pairs of a fee and a record: the items and their order, the hidden fee, the
  percent, the candidates of both ends, and the link files.
- `electron/services/commissions.ts`, `taxes.ts`: the four fields, the rule of one record, the `linked` filter, and
  `record` on listed rows, through a part both share in `electron/services/fee-links.ts`.
- `electron/db/schema/dividends.ts`, `electron/services/dividends.ts`, `src/pages/DividendsPage.tsx`: no income
  category.
- `electron/services/transfers.ts`: `merge` and `split` tell the fees which transfer took which, through a source
  `FeeService` registers, as the accounts and the crypto currencies register theirs.
- `electron/services/core/`: `ImportResult.ids` with `rowIds`; a field that a file never has (`isImported`); the
  ids of a selection (`selectedIds`).
- `electron/services/data-transfer.ts`: the two link files.
- `electron/services/services.ts`: builds `FeeService` after the six services. `electron/ipc/contract.ts`.
- `src/components/data/`: the Fees section and the two choosers, drawn from props; the details panel takes
  sections of the page, and Confirm Deletion a note. `src/pages/`: `RecordFees`, which loads and writes the fees of
  a record, wired into `IncomesPage`, `TransfersPage`, `InvestmentsPage`, and `DividendsPage`; `FeeFor`, the For
  section of a fee, with the status badge, the For column, and the Link Status filter of `CommissionsPage` and
  `TaxesPage`.
  `src/components/data/import/FilterStep.tsx`.

No new domain folder.

## Boundaries

- [electron/README.md](../../electron/README.md): services never touch SQL, so the fees of a record are read with
  the filters of the fee services, and the hidden fee and the percent are worked out in `FeeService` from rows and
  stored rates; a delete keeps a row another table references unless the reference is `ON DELETE CASCADE` or
  `SET NULL`, so the four references are `SET NULL` and a record with fees is deleted; fields only describe a
  value, so whether the record exists is checked through `ForeignFields`.
- `FeeService` only reads rates: it asks for no rate online and triggers no conversion.
- The record services do not know their fees: an income, an investment, and a dividend change nothing;
  `TransferService` only reports a merge and a split.
- New rule: a fee holds the link, a record never does; every read of the fees of a record goes through
  `FeeService`.
- [src/README.md](../../src/README.md): the section and the choosers are components of `components/data`, added to
  the gallery in the same commit; amounts, dates, and the percent are shown only through `format/formatters.ts`.
- Behavior goes to new `docs/fees.md`, and to [commissions.md](../commissions.md), [taxes.md](../taxes.md),
  [transfers.md](../transfers.md), [data-storage.md](../data-storage.md), [import.md](../import.md), and
  [user-interface.md](user-interface.md).
- Later releases, not here: a report of fees and of the hidden fee; a column of fees in the tables of records; an
  account on commissions, taxes, incomes, and dividends; commissions made from bank statements; merging imported
  transfers automatically.
