# Import formats

## Purpose

Let the user import table files exported from other apps as they are,
without fixing dates, numbers, or column names by hand first. Applies to
every import (categories, rates).

## Workflow

1. User picks a table file. Optionally, the user says which file column
   holds which field, and in which date or number format the file is
   written.
2. The app reads the columns, and for each format the user did not give it
   recognises the format from the file.
3. The app imports the rows and reports, along with the counts, the date
   and number formats it read the file with.

## Rules

- [ ] The first row of the file is always the header.
- [ ] A column the user assigned to a field is imported into that field.
      Any other column is imported into the field with the same name as its
      header; a column matching no field is ignored.
- [ ] The error table shows each failed row with the file's own header and
      cells, whatever columns were assigned.
- [ ] A date or number format the user gives is used as is; only a format
      the user did not give is recognised from the file.
- [ ] The date format is recognised from the first date column that has
      values, the number format from the first number column that has
      values. Other columns of the same kind are read in the same format.
- [ ] Recognised date formats include `YYYY-MM-DD`, `DD/MM/YYYY`,
      `MM/DD/YYYY`, `DD.MM.YYYY`, `DD-MM-YYYY`, `5 December 2023`,
      `December 5, 2023`, two-digit years, one-digit days and months, and
      date-times (only the date is kept).
- [ ] Recognised number formats are `1234.5`, `1,234.5`, `1234,5`,
      `1 234,5`, `1.234,5`, `1 234.5`, and `1'234.5`. A space between
      thousands may also be a no-break space. A leading minus (`-` or `−`)
      makes a number negative; a field that takes only positive numbers
      then rejects the row with its own reason.
- [ ] The format that reads the most values wins, but only if it reads more
      than half of them; otherwise dates are read as `YYYY-MM-DD` and
      numbers as `1234.5`.
- [ ] When several date formats read the same number of values, the app
      prefers the one under which the dates go in order (oldest to newest
      or the reverse), then dates from 2020 on spanning at most 5 years,
      then the more common format. For example, `01/09/2020`,
      `02/02/2020`, `06/03/2020` are read as month first, since only then
      are they in order.
- [ ] When several number formats read the same number of values, the
      earlier one in the list above wins: `1,234` alone reads as 1234, and
      `1.234` alone as 1.234.
- [ ] In a large file, the format is recognised from the first 500 and the
      last 500 distinct values of the column.
- [ ] A `YYYY-MM-DD` date is accepted whatever the date format of the file.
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
