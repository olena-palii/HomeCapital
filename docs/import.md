# Import formats

## Purpose

How the app reads the dates, numbers, and column names of an imported
table: a statement imported on [Transactions](transactions.md#statement-import).
A statement exported by a bank is read as it is, without fixing dates,
numbers, or column names by hand first.

## Workflow

1. User imports a statement and says which file column holds which field.
2. The app recognises the date and number formats of a statement.
3. The app imports the rows and reports the counts.

## Rules

- [ ] The first row of the file is always the header.
- [ ] A column the user assigned to a field is imported into that field;
      a column the user assigned to no field is not read, whatever its
      header.
- [ ] An import without assigned columns reads each column into the field
      with the same name as its header, in any case and with spaces for
      underscores (`Original Amount`); a column matching no field is
      ignored.
- [ ] The error table shows each failed row with the file's own header and
      cells, whatever columns were assigned.
- [ ] The duplicates table shows each row skipped as a duplicate with the
      file's own header and cells, in file order, without an extra column,
      so it can be imported again as is.
- [ ] A date or number format the user gives is used as is; only a format
      the user did not give is recognised from the file.
- [ ] The date format is recognised from the first date column that has
      values, the number format from the first number column that has
      values. Other columns of the same kind are read in the same format.
- [ ] Recognised date formats include `YYYY-MM-DD`, `DD/MM/YYYY`,
      `MM/DD/YYYY`, `DD.MM.YYYY`, `DD-MM-YYYY`, `5 December 2023`,
      `December 5, 2023`, `5 Dec 2023`, `Dec 5, 2023`, two-digit years, and
      one-digit days and months. A day before or after a month name may
      have a leading zero: `05 December 2023`, `Dec 05, 2023`.
- [ ] A month name is read in English, as a full name (`December`) or its
      first three letters (`Dec`), starting with a capital letter and
      without a dot. A column is read in one of the two forms.
- [ ] A date may be followed by a time, in any of these formats:
      `31.12.2025 02:00`, `30.09.2026 07:38:10`, `2026-11-24 17:12:35`,
      `2026-11-24T17:12:35`, `12/31/2025 2:05 PM`, with or without a
      fraction of a second and a time zone. Only the date is kept, except
      by a [statement import](transactions.md#statement-import) without a
      time column, which keeps the time of the date as `HH:mm:ss`. A
      column may mix dates with a time and dates without one.
- [ ] Recognised number formats are `1234.5`, `1,234.5`, `1234,5`,
      `1 234,5`, `1.234,5`, `1 234.5`, and `1'234.5`. A space between
      thousands may also be a no-break space. A number without a
      thousands separator is read in a file whose other numbers have one:
      `25000` next to `1 234,5`. A leading minus (`-` or `−`)
      makes a number negative; a field that does not take negative numbers
      then rejects the row with its own reason.
- [ ] A number may be in scientific notation, with `E` or `e`: `-4.2E-7`,
      `1.2E+5`. It is written without a thousands separator. Such numbers
      do not change the format the other numbers of the file are read in:
      they count only when the others fit several formats or there are no
      others. In a field that is no number, `12E4` stays text.
- [ ] The format that reads the most values wins, but only if it reads more
      than half of them; otherwise dates are read as `YYYY-MM-DD` and
      numbers as `1234.5`.
- [ ] When several date formats read the same number of values, the app
      prefers the one under which the dates go in order (oldest to newest
      or the reverse). Among those equally in order, it prefers the one
      that meets more of these, each counting the same: no date later than
      today, dates from 2020 on, dates spanning at most 5 years. Only then
      does the more common format win. For example, `01/09/2020`,
      `02/02/2020`, `06/03/2020` are read as month first, since only then
      are they in order; on `2026-10-13`, `03/11/2026`, `10/12/2026` are
      read as month first, since day first would put both in the future.
- [ ] When several number formats read the same number of values, the
      earlier one in the list above wins: `1,234` alone reads as 1234, and
      `1.234` alone as 1.234.
- [ ] In a large file, the format is recognised from the first 500 and the
      last 500 distinct values of the column.
- [ ] A `YYYY-MM-DD` date, with or without a time, is accepted whatever the
      date format of the file.
- [ ] A cell of a dash alone (a hyphen `-`, a figure, en `–`, em `—`, or
      horizontal dash, or a minus `−`), as some banks write for no value, is
      read as an empty cell in every column.
- [ ] A blank or missing required cell fails its row with `<Field> is required`.
- [ ] Text values that must match something (a type, a category name, a
      name already stored) match regardless of case, surrounding spaces,
      and singular or plural: `Expense`, `expenses` and `EXPENSES` are
      the same. Text in other languages matches regardless of case and
      surrounding spaces.
- [ ] A row whose date or number does not fit the format fails with a
      reason naming the field and the value, for example
      `Invalid date: 32.01.2026. Cannot recognize the date format`. The
      reason does not name a format, since it may have been recognised
      wrongly.
- [ ] The formats used, and whether each was given or recognised, are
      written to the log.
- [ ] Preloaded data is always read as `YYYY-MM-DD` and `1234.5`, never
      recognised.
- [ ] Export is not affected: it always writes `YYYY-MM-DD` and `1234.5`
      with field names as the header.

## Time zones

A statement writes the date and the time of an operation in the time zone of its institution. A statement format and
the import of a statement name that zone; see [Transactions](transactions.md#statement-import) for how a row is read
in it.

- [ ] The zones are a fixed catalog the app provides, from the tz database: one zone per row of its `zone.tab` with
      its country, and `UTC` without a country. The catalog has no page and the user adds no zone.
- [ ] A zone of the catalog is offered first by `UTC`, then in the alphabetical order of its region and city. An
      option reads `Europe, Prague` with `UTC+01:00 / +02:00` after it: what the zone is ahead of UTC on 1 January and
      on 1 July of this year, the lower first, each once (`UTC+04:00` for a zone without summer time). `UTC` reads
      `UTC` alone.
- [ ] The offsets are worked out on every read and never stored.
- [ ] The search of the field finds a zone by its region, its city, its country, and its name.
- [ ] A statement format keeps its zone; one stored without it, or read from a file of formats without one, has
      `UTC`. A zone the catalog does not have is refused with `Time zone is not recognized`.
- [ ] A statement format keeps a row order, Auto, Oldest first, or Newest first, which says which end of its files
      holds the oldest row; one stored without it, or read from a file of formats without one, has Auto. Another
      value is refused with `Row order is not recognized`. The wizard and the editor show it as Row order beside the
      time zone, and a file a stored format fits starts with its row order, Auto without one.
- [ ] A file no stored format fits, and a new format in the format editor, start with the zone of the computer, or
      `UTC` when the catalog does not have it.
