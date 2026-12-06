# Rates

## Purpose

Convert amounts between currencies for reports and totals without going
online for every conversion. Daily exchange rates are kept on the user's
machine, filled in from an online source when missing, and still usable
offline.

## Capabilities

- [Get a rate](#get-a-rate) — the rate between two currencies on a date
- [Sync rates](#sync-rates) — see which default currencies are up to date, and fill what is missing
- [Resync a currency](#resync-a-currency) — delete every rate of one currency and fetch them again
- [Single-rate CRUD](#single-rate-crud) — add, update, delete one rate at a time
- [List and browse](#list-and-browse) — sort, filter, search, paginate, and the currencies with stored rates
- [Batch delete](#batch-delete) — delete many rates in one call
- [Export](#export) — export selected rates as a table with chosen columns
- [Import](#import) — load rates from a table file, row by row

## Global rules

- [ ] A rate is the number of `to` currency units for 1 unit of the `from`
      currency on one calendar day (e.g. `USD` to `UAH` on `2026-03-10`
      is `41.5`).
- [ ] There is at most one rate per date and direction; `USD` to `UAH` and
      `UAH` to `USD` on the same date are separate rates.
- [ ] Both currencies must exist in the currency catalog and must differ.
- [ ] A currency code is three letters in any case. A code in another
      format is reported as a wrong format; a three-letter code missing
      from the catalog is reported as unsupported.
- [ ] A rate must be greater than 0.
- [ ] Dates are written `YYYY-MM-DD` and must be real calendar days.
- [ ] Rates fetched online never replace a rate that is already stored.
      Rates the user enters or imports always replace the stored rate.
- [ ] Every rate records its source: entered, imported, preloaded, or
      fetched. Adding or editing a rate by hand marks it as entered; an
      import that adds or replaces a rate marks it as imported. The user
      cannot set the source directly.
- [ ] The online source is Frankfurter, which publishes rates blended from
      many central banks. It needs no account or key.
- [ ] Only the requested dates and currencies are stored from an online
      answer; anything else in it is ignored. An answer in an unexpected
      format counts as a failed request (see
      [Online requests](online-requests.md)).
- [ ] Rate history of the default currencies is kept complete from 1 January
      of the year of the earliest record. Without any record, no rate of a
      default currency is downloaded.
- [ ] A new installation comes with preloaded rates (see
      [Seed data](data-storage.md#seed-data)).

## Shared concept: selection model

Batch delete and export pick _which_ rates they act on in the same way. A
caller either:

- **Picks specific rows** by passing an explicit list of ids, or
- **Picks everything matching a filter** — the same filter the list uses,
  minus pagination — optionally excluding a few ids.

## Shared concept: default pairs

Every ordered pair of two different default currencies is a **default
pair**. With the defaults `EUR`, `USD`, `UAH`, `CZK` there are 12 default
pairs (`EUR` to `USD`, `USD` to `EUR`, and so on). Sync keeps the default
pairs complete; other currencies are fetched only when a conversion needs
them.

---

### Get a rate

**Purpose.** Give reports and conversions a rate for any two currencies on
any date, using stored rates first and going online only when needed.

**Workflow.**

1. A report asks for the `USD` to `UAH` rate on `2026-03-10`.
2. The app uses the stored rate for that date, or the reverse-direction
   rate inverted.
3. If neither is stored, the app syncs the default pairs and checks again.
4. If still missing, it asks the online source for that one date, for the
   `from` currency against every default currency and the `to` currency.
5. If still missing (offline, source error, or no data), it uses the
   closest stored rate: the nearest earlier date, otherwise the nearest
   later date.
6. If no rate exists at all, the report gets a clear "no rate" message and
   can carry on without that conversion.

**Rules.**

- [ ] The same currency on both sides gives a rate of 1.
- [ ] Today and future dates use yesterday's rate.
- [ ] A rate stored in the requested direction is preferred over the
      inverted reverse-direction rate.
- [ ] An unknown currency code or an invalid date returns a clear error
      without going online.
- [ ] A one-day request that returned no rate is not repeated for 1 hour.
- [ ] The closest-rate fallback has no day limit; between an earlier and a
      later date it always prefers the earlier one. On the same date, the
      requested direction wins over the reverse direction.
- [ ] Rates found through the closest-rate fallback are not stored.
- [ ] A missing rate is reported as a result, never as a crash.
- [ ] Many simultaneous requests for the same missing rate cause each
      online request only once.

---

### Sync rates

**Purpose.** Show which currencies have every rate they need, and fetch
whatever is missing in one go.

**Workflow.**

1. User opens the currency list and sees, for each currency that needs
   rates, whether it is synced, not up to date, or missing rates.
2. User adds a new default currency; its rates download in the background,
   and it shows as syncing until they arrive.
3. User opens the app, starts a sync, or a conversion starts it.
4. The app fetches every default pair that is not complete over the
   period, and the rates that records in other currencies lack, and stores
   the missing days.
5. The app reports how many rates were added and which pairs failed.

**Rules.**

- [ ] The period runs from 1 January of the year of the earliest record to
      yesterday. A record of an earlier year moves the start to 1 January of
      that year.
- [ ] Without any record there is no period: a sync downloads no rate of a
      default pair, and every default currency is synced. The same holds while
      the period has not begun: on 1 January, with records of that day only.
- [ ] Stored rates of days before the period stay, whether preloaded,
      imported, entered, or downloaded earlier; deleting every record keeps
      the stored rates.
- [ ] A pair is complete when it has a rate in its direction for every day
      of the period, or when it has any rate in either direction and the
      source was asked for every day of the period.
- [ ] The app remembers which days the source answered a request for, per
      pair, even when it returned no rate. A failed request is not
      remembered.
- [ ] A default currency is synced when its pairs to every other default
      currency are complete; it is missing rates when one of those pairs
      has no rate in either direction; otherwise it is not up to date.
- [ ] A default currency without any rate to another default currency, in
      either direction, is reported as having no rates yet.
- [ ] A currency that is not default but has records is synced when every
      record converts with the rate of its date, or with the rate of another
      date for a day the source was already asked for, into every default
      currency; it is missing rates when a record converts through a cross
      rate or not at all; otherwise (a record uses the rate of another date
      that the source was not asked for yet) it is not up to date. Conversions into a currency that is no longer
      default do not count.
- [ ] A currency that is not default and has no records needs no rates and
      has no status.
- [ ] "Yesterday" follows the clock, so a currency that was synced becomes
      not up to date the next day until the next sync.
- [ ] A currency is syncing while its rates are being downloaded; the app
      announces when a download starts and when it ends.
- [ ] Adding a default currency starts a sync in the background.
- [ ] Opening the app starts one sync in the background, so the days that
      passed since the last run, and the rates that records written before
      the app was closed still lack, are fetched.
- [ ] Only pairs that are not complete are fetched; complete pairs cause no
      online request.
- [ ] A sync asks only for the days the source was not asked for yet, plus
      the last 3 asked days; days a pair has without a gap from the period
      start are not asked for.
- [ ] When the first asked day has no rate, the sync also stores the last
      rate the source knows before it.
- [ ] Deleting a rate makes the next sync ask again for the days around it.
- [ ] A sync also fetches, for every currency that is not default but has
      records lacking a rate of their date, the range of those dates that
      the source was not asked for yet, one request per default currency.
- [ ] A sync adds only missing days and never changes stored rates.
- [ ] When some pairs fail, the others are still stored and the failed
      pairs are listed with a reason.
- [ ] When the app is offline, every pair that needs fetching is listed as
      failed with the same offline reason, and nothing is sent.
- [ ] Starting a sync while one is running returns the running sync's
      result instead of syncing again.
- [ ] Pairs that become needed while a sync runs (a currency becomes
      default) are fetched by the same sync; each pair is tried once per
      sync.

---

### Resync a currency

**Purpose.** Replace rates that are wrong at their source or were
entered or imported by mistake, which a sync never changes.

**Workflow.**

1. User opens a currency and sees how many rates are stored for it, and
   the dates of the earliest and the latest one.
2. User asks to resync the currency and confirms.
3. The app deletes every stored rate with the currency on either side of
   the pair and forgets the days it asked the source for.
4. A sync starts in the background and fetches the rates the currency
   needs.
5. User sees the currency as syncing until the download ends, then its
   new status.

**Rules.**

- [ ] The stored rates of a currency are counted with the currency on
      either side of the pair; a currency without rates has a count of 0
      and no dates.
- [ ] Every rate with the currency on either side is deleted, whatever its
      source: entered, imported, fetched, and preloaded.
- [ ] Without a network connection the resync is refused with
      `No network connection`, and nothing is deleted.
- [ ] A resync of a code that is not a currency of the catalog is refused.
- [ ] The rates of pairs without the currency are kept, and the source is
      not asked for them.
- [ ] The sync follows the rules of [Sync rates](#sync-rates): the default
      pairs of a default currency are fetched over the whole period, and
      a currency that is not default gets the rates its records lack. A
      currency that needs no rates gets none.
- [ ] A day whose rate the source did not have less than an hour ago is
      asked for again.
- [ ] A resync asked for while a sync runs fetches the pairs of the
      currency after that sync ends.
- [ ] The currency is syncing from the resync until its download ends.
      Amounts converted with a deleted rate are converted again, and the
      app tells its pages once, when the download ends, that data changed.

---

### Single-rate CRUD

**Purpose.** Let the user enter or correct a rate by hand.

**Workflow.**

1. User adds the `USD` to `UAH` rate `41.5` for `2026-03-10`.
2. User corrects it to `41.6`.
3. User deletes a rate they no longer need.

**Rules.**

- [ ] Adding a rate for a date and direction that already has one replaces
      the stored rate.
- [ ] A date later than today is rejected with a clear error.
- [ ] Any stored rate can be deleted, whatever its source; a deleted
      fetched rate comes back on the next fetch that needs it.
- [ ] Changing many rates in one call is not supported and returns
      `Batch update is not supported`.
- [ ] Adding, changing, or deleting a rate updates the converted expense
      amounts that use it.

---

### List and browse

**Purpose.** Let the user find and review stored rates.

**Workflow.**

1. User browses the rate list, newest dates first.
2. User filters by `from` and `to` currency, by a date range, and by source.
3. User searches for `czk`, or for `2026-03`.
4. User picks the currencies to filter by from those that have stored rates.

**Rules.**

- [ ] Listing returns rates by date descending, then `from` currency and
      `to` currency ascending, by default.
- [ ] Sorting by a column the list does not have is an error that names the column and lists the sortable
      columns.
- [ ] The `from` and `to` currency filters each accept any number of
      currencies and show rates with any selected currency; selecting no
      currencies shows all rates. Codes are matched case-insensitively,
      surrounding spaces are ignored, and blank codes are skipped.
- [ ] The source filter accepts any number of sources (entered, fetched,
      imported, preloaded) and shows rates of any selected source; selecting
      none shows all rates, and a value that is not a source is ignored. It
      applies to batch delete and export too.
- [ ] The date range filter includes both end dates; either end can be
      left open.
- [ ] Search is a partial, case-insensitive match on the date as written
      (`YYYY-MM-DD`) or on either currency code.
- [ ] The currencies with stored rates are every currency that has a rate,
      as `from` or `to`, each once: the default currencies first in default
      order, then the others A→Z. With no rates the list is empty.

---

### Batch delete

**Purpose.** Let the user delete many rates in one call.

**Workflow.**

1. User selects rates, or a filter such as "`EUR` to `USD` in 2024".
2. The app deletes them and reports how many were deleted.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] The call returns the number of rates deleted, the number that failed,
      and each failed rate with the reason.
- [ ] Converted expense amounts that used a deleted rate are updated (see
      [Expenses](expenses.md#shared-concept-converted-amount)).

---

### Export

**Purpose.** Let the user export selected rates as a table with chosen
columns.

**Workflow.**

1. User picks the columns and the rates.
2. The app returns a header row plus one row per rate.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] An empty column list, a repeated column, or an unknown column is
      rejected with a clear error before anything is exported.
- [ ] An export with the columns `date`, `from_currency`, `to_currency`,
      and `rate` can be imported back as is.
- [ ] The source is exported as `Entered`, `Fetched`, `Imported`, or
      `Preloaded`.

---

### Import

**Purpose.** Let the user bulk-load rates from a table file, for example
rates exported from a bank's website. Each row is validated on its own so
bad rows never block the rest.

**Workflow.**

1. User picks a table file whose header names the columns `date`,
   `from_currency`, `to_currency`, and `rate`, or says which file column
   holds each of them (see [Import formats](import.md)).
2. The app validates each row. New rates are added, changed rates replace
   the stored ones, and rows equal to what is stored are skipped.
3. The app reports how many rows were imported, updated, skipped as
   duplicates, and failed, plus a table of the rows skipped as duplicates,
   an error table with each failed row and the reason, and the date and
   number formats it read the file with.

**Rules.**

- [ ] Dates and rates are read in the file's date and number format, given
      or recognised (see [Import formats](import.md)).
- [ ] Columns whose header is not recognised are ignored, unless the user
      assigned them to a field (see [Import formats](import.md)). A source
      column is always ignored.
- [ ] A row whose rate differs from the stored rate for that date and
      direction replaces it, whether the stored rate was entered, imported,
      preloaded, or fetched.
- [ ] A row equal to the stored rate is counted as a duplicate.
- [ ] When a file repeats a date and direction, only one of those rows is
      imported; the others count as duplicates.
- [ ] A row with a bad date, a bad number, an unknown currency, or the same
      currency on both sides is not imported; the import continues with the
      next row.
- [ ] Files with tens of thousands of rows import in one go.
