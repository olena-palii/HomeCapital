Status: Approved (2026-10-13)

# Design: Expenses

Status: Approved (2026-10-13)

## Problem

The user needs to record expenses (date, amount, currency, category, mandatory, regular, description), bulk-load them from bank exports, export them, and browse them with every amount shown in one chosen currency. Browsing must stay fast on decades of data, so converted amounts are stored, not computed per request. Incomes, investments, and dividends will need the same conversion, so it is built once as a shared mechanism.

## Public interface

### `ExpenseService` (`electron/services/expenses.ts`)

`ExpenseService extends ConvertedService`. Fields:

| field               | kind                                    | notes                                             |
| ------------------- | --------------------------------------- | ------------------------------------------------- |
| `date`              | `DateField().noFuture()`                | real calendar day, not later than today (local)   |
| `original_amount`   | `PositiveNumberField`                   | `> 0`                                             |
| `original_currency` | `CurrencyCodeField`                     | any catalog currency                              |
| `category_id`       | `ForeignIdField` (new)                  | CRUD: existing id; import/export: category name   |
| `mandatory`         | `BooleanField().optional()`             | missing -> category's value                       |
| `regular`           | `BooleanField().optional()`             | missing -> category's value                       |
| `description`       | `StringField('description').nullable()` | no length limit; `''`/`null` in a patch clears it |

- `create(input): Result<ExpenseDto>`, `update(id, patch): Result<ExpenseDto>` — unknown `category_id` fails with `Not found id=<id>`; a future date fails with `errorFutureDate`. `origin = manual`.
- `batchUpdate(selection, patch): Result<UpdateResult>` — `batchFields = ['date', 'original_currency', 'category_id', 'mandatory', 'regular', 'description']`.
- `delete`, `batchDelete` — as every service (see below).
- `list(options & { currency?: string }): ListResult<ExpenseDto | ExpenseListRow>` — every row also carries `category` (the category name; see `ForeignIdField`); with a default `currency`, rows carry the converted columns; without one, or with a currency that is not default, rows have none and sorting by `amount` falls back to the default sort. Filters: `date_from`/`date_to`, `original_currency[]`, `category_id[]`, `mandatory`, `regular` (`yes`/`no`/`all`). Search: partial, case-insensitive on `description`. Sort: any column, including converted `amount` (nulls last); default `date desc, id desc`.
- `export(selection & { currency?: string }, columns): Result<string[][]>` — same signature as every service (see export columns below); the selection carries the list's `currency`; without a default `currency`, `amount` and `currency` cells are empty. Columns from `date, original_amount, original_currency, amount, currency, category, mandatory, regular, description`. `category` renders the name; `amount` is empty when no rate. Export without `amount`/`currency` imports back as is.
- `import(data, options): ImportResult` — `created.category` counts the categories created. Required fields `date, original_amount, original_currency, category`; a missing column fails every row with `<Field> is required`. Columns `amount`/`currency` are ignored.

`ExpenseListRow = ExpenseDto & { currency: string; amount: number | null; rate_match: 'exact' | 'nearest' | 'missing' }`.

#### Import specifics

- Category: the row's `category` text is matched against existing category names by `matchKey`. No match -> a category is created with default values and `origin = imported`; later rows with the same `matchKey` reuse it. Categories are created only for rows that pass validation. Created names are logged.
- `mandatory`/`regular` blank or absent -> the (found or created) category's value.
- Duplicates: counting dedup. Signature = `matchKey` of `date, original_amount, original_currency, category_id, description`. With M stored rows and N file rows of one signature, `max(0, N - M)` rows are inserted; the rest count as duplicates. `updated` is always 0.

### `ConvertedService` (`electron/services/core/converted.ts`)

`abstract class ConvertedService extends ImportService`, base for every table with `date`, `original_amount`, `original_currency`.

```ts
constructor(
  repository: Repository<TRow, TInsert>,            // source table
  readRepository: ReadRepository<TListRow>,         // <source>_list view
  convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
  rates: RateService,
  currencies: CurrencyService,
  now?: () => Date,
)
```

- Subscribes itself: `rates.onRatesChanged(...)`, `currencies.onDefaultAdded(...)`. `RateService` and `CurrencyService` only keep listener lists.
- `afterWrite(rows)` -> `converter.refresh(rows)`, then background refinement of the rates it lacked (not awaited).
- Overrides `list` and `export` to read `readRepository` filtered by `currency` when it is a default currency, and the source table otherwise. Neither validates `currency`.

### `Converter` (`electron/services/core/converter.ts`)

Owns all upkeep of one `<source>_converted` table. Synchronous; reads stored rates only.

- `refresh(rows)` — copies `date, original_amount, original_currency` from the written source rows and writes one row per default currency; returns the rates the rows lacked (converted by the nearest-date rate or not at all).
- `onRatesChanged(changes: { date; from; to }[])` — recomputes rows whose `(original_currency, currency)` is `(from, to)` or `(to, from)` and whose `date = change.date`, or `rate_match` is `nearest` or `missing`.
- `onDefaultAdded(code)` — writes rows for source rows that have none for `code`. Removing a default deletes nothing.

Rate per row: `rates.storedRate(from, to, date)`: same currency -> 1; today -> yesterday; direct -> inverse -> nearest date (`exact = false`) -> `null`.

Background refinement: `rates.ensure(lacking)` — runs `syncAll`, then for each non-default currency one range fetch from its earliest to latest lacking date. Stored rates fire `onRatesChanged`, which updates the rows.

### `RateService` additions

- `storedRate(from, to, date): { rate: number; exact: boolean } | null` — DB only, never online.
- `ensure(needs): Promise<void>` — as above.
- `onRatesChanged(listener)` — fired after every write of rates: create, update, delete, batchDelete, import, sync, fetch. A change on yesterday is also reported for today, since today uses yesterday's rate.

### `CurrencyService` additions

- `defaultCodes(): string[]`; `onDefaultAdded(listener)` — fired by `favorite` when a currency becomes default.

### Shared changes in core

- **`Field.matchKey(value)`** — value used to compare two values. Default: the value. `StringField`, `EnumField`: `pluralize(trim(lowercase))`. `PositiveNumberField`: `toFixed(2)`. Exact match always matches; Cyrillic and empty strings never throw.
- **`EnumField` import** matches the cell to `values` by `matchKey`; `transactionTypeAliases` is removed.
- **`.unique()` fields** — `create`, `update` (other rows only), and `import` (stored rows and earlier rows of the file) reject a value whose `matchKey` is taken, with `errorDuplicate` / a duplicate count. Checked in memory. Category `name` becomes `.unique()`; `Gift` vs `gifts` is a duplicate, renaming `Gifts` to `Gift` on the same row is allowed. The DB `unique` on `categories.name` stays.
- **`ForeignIdField(name, source, labelKey)`** — an `_id` column that points at a row of another service (`source`), named there by its `labelKey` field (for expenses: `new ForeignIdField('category_id', categories, 'name')`); `.autoCreate()` lets import add a missing row. The field only records the service; it never calls it. `source` is typed as `ForeignIdSource`, the part of `CrudService` used: `get`, `labelsBy(key)`, `matchKey(key, value)`, `createImported`. Every lookup lives in `ForeignFields` (`services/core/foreign-fields.ts`), which the core service calls: an unknown id in create, update, or batch update fails with `Not found id=<id>` (`source.get`); `list` adds the label under the column name without `_id` (`category`, `null` when none), typed by `LabelsOf<TFields>`; import finds the id by the label field's own `matchKey` and adds a missing row through `createImported`, failing the row with the source's issues when that fails; `ImportResult.created` counts the added rows by column (`{ category: 2 }`), and the import logs their labels; export adds the labels the same way and writes the `category` column as a plain value.
- **`StringField(name, maxLength?)`** — `maxLength` optional.
- **Clearing** — in `update`/`batchUpdate`, a key present with `''` or `null` sets a nullable column to `null`; an absent key leaves it unchanged. For a `NOT NULL` column, `''`/`null` fails with `<Field> is required`.
- **`batchFields`** (`CrudService`) — fields `batchUpdate` may change; default every field except `.unique()` ones, since one value on many rows would repeat it. Empty -> `Batch update is not supported`. A patch with other fields fails with one issue per field: `Batch update is not supported for <field> field`. `RateService` sets `[]` and drops its `batchUpdate` override.
- **Export columns** (`ImportService.export`, every service) — an empty column list, a repeated column, or a column not in `describe().exportColumns` is rejected before any row is read: `export` returns `Result<string[][]>` with one issue per problem (`Export columns are required`, `Duplicate export column: <column>`, `Unknown export column: <column>`). This closes a gap: `docs/categories.md` already states the rule, but it is not implemented or tested.
- **`afterWrite(rows)`** / **`afterDelete(rows)`** (`CrudService`) — hooks with the rows written by create, update, batchUpdate, import, or deleted by delete, batchDelete; called only when at least one row changed; no-op by default.
- **`describe()`** (`ImportService`) — `{ batchFields, importFields: { required, optional }, exportColumns }`.
- **Delete blocked by references** — `delete(id)` on a row referenced through a non-cascade FK fails with `` `${Table} with related ${referencing} cannot be deleted.\nPlease delete or reassign the ${referencing} first.` `` (table names, first one capitalised). `batchDelete` deletes what it can and returns `{ deleted, failed, errors: [{ row, message }] }`; any other per-row failure lands in `errors` the same way.
- **Date format guessing** — `guessDateFormat(values, today)`. Score: dates in order +400, no date after `today` +100, earliest year >= 2020 +100, year span <= 5 +100, popularity `max(0, 50 - index)`.

## Data model

Migration `0003_expenses.sql` (generated by `npm run db:generate`):

`expenses` = `convertibleTable('expenses', ...)`:

| column              | type    | notes                                    |
| ------------------- | ------- | ---------------------------------------- |
| base columns        |         | `id, created_at, updated_at, origin`     |
| `date`              | TEXT    | NOT NULL                                 |
| `original_amount`   | REAL    | NOT NULL                                 |
| `original_currency` | TEXT    | NOT NULL, FK `currencies.code`           |
| `category_id`       | INTEGER | NOT NULL, FK `categories.id` (no action) |
| `mandatory`         | INTEGER | boolean, NOT NULL                        |
| `regular`           | INTEGER | boolean, NOT NULL                        |
| `description`       | TEXT    | NULL                                     |

`expenses_converted` = `convertedTable(expenses)`:

| column              | type    | notes                                        |
| ------------------- | ------- | -------------------------------------------- |
| `source_id`         | INTEGER | NOT NULL, FK `expenses.id` ON DELETE CASCADE |
| `date`              | TEXT    | copy                                         |
| `original_amount`   | REAL    | copy                                         |
| `original_currency` | TEXT    | copy, FK `currencies.code`                   |
| `currency`          | TEXT    | NOT NULL, FK `currencies.code`               |
| `amount`            | REAL    | NULL = no rate                               |
| `rate_match`        | TEXT    | NOT NULL: `exact`, `nearest`, or `missing`   |

Unique `(source_id, currency)`; index `(currency, original_currency, date)`.

View `expenses_list` = `convertedView(expenses, expensesConverted)`: `expenses.*` plus `currency, amount, rate_match`, inner join on `source_id = id`. If `drizzle-kit` does not emit the view, it is added to the migration by hand.

## Module shape

New domain `expenses`, plus a shared conversion layer:

- `electron/db/schema/baseConverted.ts` — `convertibleTable`, `convertedTable`, `convertedView`.
- `electron/db/schema/expenses.ts` — `expenses`, `expensesConverted`, `expensesView`.
- `electron/db/drizzle.ts` — `replace(rows)`: insert-or-overwrite on the first unique group with `ON CONFLICT DO UPDATE`, no lookups, for derived rows; `null` in an equality filter matches empty values. Read operations (`find`, `list`, `export`) work over a table or a view (`ReadRepository`); `delete` reports rows blocked by non-cascade FKs, found from `getTableConfig(t).foreignKeys` across the schema.
- `electron/services/core/converter.ts` — `Converter`.
- `electron/services/core/converted.ts` — `ConvertedService`.
- `electron/services/core/fields.ts` — `matchKey`, `.unique()`, `ForeignIdField`, optional `maxLength`.
- `electron/services/core/formats.ts` — `guessDateFormat(values, today)`.
- `electron/services/expenses.ts` — `ExpenseService`.
- `electron/services/rates.ts`, `currencies.ts`, `categories.ts` — additions above.
- Dev dependency `@types/pluralize`.

Docs: new `docs/expenses.md`; `docs/import.md` (future-date rule, `matchKey`); `docs/categories.md` (plural-insensitive names, delete blocked by expenses, batch delete result).

## Boundaries

- README: one generic `DrizzleRepository`, no per-domain subclasses. The view keeps it that way: joins live in SQL, the repository only reads.
- README: services never touch SQL. `Converter` works through repositories only.
- README: `origin` is set by the system. `expenses_converted` is not a `baseTable`; it has no `origin`.
- New rule: conversion state is written only by `Converter`; services call it through `afterWrite`.
- New rule: `RateService` and `CurrencyService` never know their listeners; `ConvertedService` subscribes in its constructor, so a new convertible domain changes no other service.
- Unit tests use a fake rates client (README); `Converter` tests can run against a real `RateService` with an in-memory DB.
