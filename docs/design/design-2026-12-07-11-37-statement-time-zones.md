# Design: Statement Time Zones

Status: Approved (2026-12-07)

## Problem

A statement writes the date and the time of an operation in the time zone of its institution: a Ukrainian bank in
the time of Ukraine, a Czech bank in the time of Czechia, an international one in UTC or in another zone. The app
stores them as written, so operations of different institutions are on different clocks: the two sides of one
transfer can be hours apart, and an operation near midnight can be on different days. Transactions need one clock,
UTC, and a format needs to say which zone its files are written in.

## Stages

One stage: storage, services, and the wizard. No prototype: one field is added to the Format step and to the
format editor.

## Examples

A format with the zone `Europe/Prague`:

| In the file           | `bank_date`  | `bank_time` | `date`       | `time`     |
| --------------------- | ------------ | ----------- | ------------ | ---------- |
| `2026-07-15 14:30`    | `2026-07-15` | `14:30:00`  | `2026-07-15` | `12:30:00` |
| `2027-01-01 00:30`    | `2027-01-01` | `00:30:00`  | `2026-12-31` | `23:30:00` |
| `2026-07-15`, no time | `2026-07-15` | none        | `2026-07-15` | none       |

A format with the zone `UTC`: `date` and `time` are those of the file.

## Public interface

### Time zone of a format

- `StatementFormat` gains `time_zone: string`: the name of a zone of the catalog (`Europe/Kyiv`, `Europe/Prague`,
  `UTC`). Default `UTC`.
- `create` and `update` of `StatementFormatService` refuse a name the catalog does not have, on the field
  `time_zone`: `Time zone is not recognized`.
- The file of formats keeps `time_zone`; a format of a file without one is read as `UTC`.
- `list` answers `time_zone` for the page.

### Catalog of time zones

A fixed catalog the app provides, as countries and currencies are: read only, with no page.

- `timeZones.choices()` answers every zone, `UTC` first, then by country and city:
  `{ name, country, region, city, offsets }`.
  - `name`: the IANA name, `Europe/Prague`;
  - `country`: the English name of its country, `Czechia`; none for `UTC`;
  - `region` and `city`: the parts of the name with spaces, `Europe` and `Prague`, `America` and `New York`;
  - `offsets`: what the zone is ahead of UTC on 1 January and on 1 July of this year, the lower first, each once:
    `['+01:00', '+02:00']` for Prague, `['+04:00']` for Dubai. They are worked out on every read and never stored.
- `timeZones.local()` answers the zone of the computer when the catalog has it, `UTC` otherwise.

### Import of a statement

- `StatementImportOptions` gains `time_zone?: string`, default `UTC`. A name the catalog does not have fails the
  import on the field `time_zone` and stores nothing.
- A row with a date and a time: they are read as a wall clock of the zone and stored in UTC as `date` and `time`.
  The zone decides summer and winter time by the date.
  - A time that happens twice, when the clock goes back, is the first of the two.
  - A time that does not happen, when the clock goes forward, is read as the same time an hour later.
- A row without a time: its `date` is the date of the file. A date alone is not moved.
- Every row keeps what the file wrote: `bank_date` and `bank_time`.
- Duplicates of rows without a `bank_transaction_id` are found by `account_id`, `bank_date`, `original_amount`,
  `original_currency`, and `bank_description`; the time compared is `bank_time`. A file imported again with another
  zone finds its rows.
- The period of a statement is in the dates of the file: it has to cover the `bank_date` of every row.
  `statementDates` answers the dates of the file, as today.
- A row of a later import with the same `bank_transaction_id` and another zone is a changed transaction: its date
  and time are written, and its records follow, as for any change.

`TransactionDto` gains `bank_date: string` and `bank_time: string | null`. `list` filters and sorts by both;
search finds a transaction by `bank_date`.

Everything that reads the date of a transaction reads the UTC date: the year, the rate, the reports, the date of a
record made of it.

### Other

- Export All writes `bank_date` and `bank_time` in `transactions.csv`; Import All reads the file as it is: `date`
  and `time` are UTC and are not moved.
- The export of Transactions offers the two columns.

### Pages

- **Wizard of statements, step Format:** the field Time zone, a searchable list of the catalog. An option reads
  `Europe, Prague` with `UTC+01:00 / +02:00` after it in muted text (`UTC+04:00` for a zone with one offset), and
  `UTC` alone for UTC; the search finds a zone by
  its region, its city, its country, and its name. A format that fits the file fills the field; a file no format fits starts with the zone of the
  computer. Save format and Update on Result store it.
- **Format editor:** the same field; a new format starts with the zone of the computer.
- **Statement Formats:** the column Time Zone.
- **Transactions and Reconciliation:**
  - the table keeps Date and Time first, in UTC; the columns Bank Date and Bank Time come right after Time, hidden
    by default and offered by Columns with data;
  - the details keep Date and Time in UTC where they are today, and list Bank Date and Bank Time among the bank
    fields when they differ from them.

## Data model

Changed table `statement_formats`:

| column    | type | notes                     |
| --------- | ---- | ------------------------- |
| time_zone | TEXT | not null, default `'UTC'` |

New table `time_zones`:

| column       | type | notes                                       |
| ------------ | ---- | ------------------------------------------- |
| name         | TEXT | not null, unique; the IANA name             |
| country_code | TEXT | null for `UTC`; references `countries.code` |

The migration fills it from `zone.tab` of the tz database, one row per zone with its country, and `UTC`.

Changed table `transactions`:

| column    | type | notes                                       |
| --------- | ---- | ------------------------------------------- |
| bank_date | TEXT | not null; `YYYY-MM-DD` as the file wrote it |
| bank_time | TEXT | null; `HH:mm:ss` as the file wrote it       |

The migration gives stored transactions their `date` as `bank_date` and their `time` as `bank_time`, and stored
formats `UTC`. The view `transactions_list` gains the two columns. The index of duplicates is on `account_id` and
`bank_date`.

One migration for the release.

## Module shape

- `electron/services/core/time-zones.ts`, new: `toUtc(date, time, zone)` and `offsetOf(zone, date)`, on
  `Intl.DateTimeFormat`, with no new dependency.
- `electron/services/time-zones.ts`, new: `TimeZoneService`, the catalog; `electron/db/schema/timeZones.ts`.
- `electron/services/transactions.ts`: the zone of an import, `bank_date` and `bank_time`, the key of duplicates,
  the period.
- `electron/services/statement-formats.ts`: `time_zone` of a format and of the file of formats.
- `electron/services/data-transfer.ts`: the two columns of `transactions.csv`.
- `electron/ipc/contract.ts`: `timeZones: ['choices', 'local']`.
- `src/components/data/import/`: `FormatSetupStep`, `FormatEditor`, `StatementWizard`.
- `src/pages/`: `StatementFormatsPage`, `TransactionsPage`, `ReconciliationPage`.
- No new domain.

## Boundaries

From `electron/README.md`:

- A transaction is written only by the imports of `TransactionService`; the conversion happens there, once, when a
  row is read.
- Values the app takes from the file as the institution wrote them have the prefix `bank_`: `bank_date` and
  `bank_time` follow it.
- Tests go through the services of `createServices`.

From `src/README.md`: the wizard and the editor get the zones through `window.api`.

New rule: `date` and `time` of a transaction are UTC. Nothing converts them again: not a page, not a report, not
an export.

Not in this release: a page of time zones and zones the user adds; showing dates in a zone of the user; a zone per account or per row; moving a date that has no
time; the imports of the pages of records, which have no formats.
