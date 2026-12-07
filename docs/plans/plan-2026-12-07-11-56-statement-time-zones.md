# Statement Time Zones: storage, services, and the wizard

Status: Approved (2026-12-07)

## Reference

[Design](../design/design-2026-12-07-11-37-statement-time-zones.md).

## Behaviors to test

Built in this order. Each part ends in a commit on the branch `statement-time-zones`. One migration for the whole
release, regenerated when a later part changes the schema.

### 1. A wall clock read in UTC

Owner: `tests/unit/core/time-zones.test.ts` (new).

1. `14:30 in Prague in July is 12:30 UTC, and in January 13:30 UTC`
2. `00:30 on 1 January in Prague is 23:30 of 31 December UTC`
3. `a time in UTC is itself`
4. `a statement of 2015 is moved by the rules of 2015`
5. `a time that happens twice when the clock goes back is the first of the two`
6. `a time that does not happen when the clock goes forward is read an hour later`
7. `the offset of a zone on a date is answered as +01:00`

### 2. Catalog of time zones

Owner: `tests/unit/catalogs/time-zones.test.ts` (new), unless named.

8. `choices answer UTC first, then the zones by country and city`
9. `a zone has its name, its country, its region, and its city: Europe/Prague, Czechia, Europe, Prague`
10. `a city of several words is written with spaces: New York`
11. `a zone with summer time answers two offsets, the lower first, and a zone without it one`
12. `UTC has no country and the offset +00:00`
13. `every zone of the catalog is known to the runtime`
14. `local answers the zone of the computer, and UTC when the catalog does not have it`
15. `the migration fills time_zones, with UTC and Europe/Prague of Czechia` → `tests/unit/db/migrator.test.ts`

### 3. Time zone of a format

Owner: `tests/unit/statement-formats/statement-formats.crud.test.ts`, unless named.

16. `a format keeps its time zone, and one created without it has UTC`
17. `a time zone the catalog does not have is refused on time_zone`
18. `list answers the time zone of every format`
19. `exported formats are imported with their time zones, and a format of a file without one is read as UTC` →
    `tests/unit/statement-formats/statement-formats.file.test.ts`
20. `the migration gives stored formats UTC` → `tests/unit/db/migrator.test.ts`

### 4. Import of a statement in a zone

Owner: `tests/unit/transactions/transactions.zones.test.ts` (new), unless named.

21. `a row of a statement in Prague is stored in UTC, with the date and the time of the file as bank_date and
bank_time`
22. `a row just after midnight is stored on the day before, and its bank_date is the day of the file`
23. `a time read from the date cell is moved as a time of its own column`
24. `a row without a time keeps its date, and has no time and no bank_time`
25. `a statement without a zone is read as UTC: date and time are those of the file`
26. `a zone the catalog does not have fails the import on time_zone and stores nothing`
27. `the period covers the dates of the file: a row stored on the day before the period is taken`
28. `statementDates answers the dates of the file` → `tests/unit/transactions/transactions.dates.test.ts`
29. `the same file imported again with another zone finds its rows as duplicates` →
    `tests/unit/transactions/transactions.duplicates.test.ts`
30. `two rows of one account, date of the file, and amount with different times of the file are two transactions`
    → the same file
31. `a row with a bank_transaction_id imported again with another zone is a changed transaction, with its new date
and time`
32. `the record of a transaction whose date moved with the zone takes the new date` →
    `tests/unit/transaction-links/transaction-links.follow.test.ts`
33. `list filters and sorts by bank_date and bank_time, and search finds a transaction by its bank_date` →
    `tests/unit/transactions/transactions.list.test.ts`
34. `the year and the rate of a transaction are those of its UTC date`
35. `the migration gives stored transactions their date as bank_date and their time as bank_time` →
    `tests/unit/db/migrator.test.ts`

### 5. Export All and the export of the page

36. `Export All writes bank_date and bank_time in transactions.csv, and Import All reads date and time as they
are` → `tests/unit/data-transfer/data-transfer.test.ts`
37. `the export of Transactions offers bank_date and bank_time` →
    `tests/unit/transactions/transactions.import.test.ts`

### 6. The wizard and the format editor

Owner: `tests/component/data/StatementWizard.test.tsx`, unless named.

38. `the step Format has the field Time zone, with UTC first`
39. `an option reads Europe, Prague with UTC+01:00 / +02:00, and a zone with one offset shows one`
40. `the search finds a zone by its country, its city, and its name`
41. `a file no format fits starts with the zone of the computer`
42. `a format that fits the file fills its time zone`
43. `the import sends the chosen time zone` → `tests/component/pages/TransactionsPage.test.tsx`
44. `Save format on Result stores the time zone, and Update replaces it` → the same file
45. `the format editor has the field Time zone, and a new format starts with the zone of the computer` →
    `tests/component/data/FormatEditor.test.tsx`

### 7. Pages

46. `Statement Formats lists the time zone of a format` → `tests/component/pages/StatementFormatsPage.test.tsx`
47. `Transactions offers the columns Bank Date and Bank Time after Time, hidden by default` →
    `tests/component/pages/TransactionsPage.test.tsx`
48. `the details list Bank Date and Bank Time when they differ from Date and Time, and not when they are the
same` → the same file
49. `Reconciliation offers the two columns and lists them in the details the same way` →
    `tests/component/pages/ReconciliationPage.test.tsx`

### 8. The whole path

50. `a statement of a sample file in Europe/Prague is imported through the wizard, and its night row is listed on
the day before` → `tests/e2e/app.spec.ts`

No tests:

- `electron/ipc/contract.ts` and the preload for `timeZones`, covered by the suites of the contract.
- The gallery: the entries of the wizard and the format editor get the field.
- `docs/transactions.md`, `docs/statements.md`, `docs/import.md`, `docs/data-storage.md`,
  `docs/design/user-interface.md`, `electron/README.md`, the architecture map.
- The changelog and the version.

## Out of scope

- A page of time zones and zones the user adds.
- Showing dates in a zone of the user; a zone per account or per row.
- Moving a date that has no time.
- The imports of the pages of records.
- Tests for moving the data of a database of an earlier version, beyond the migration.
