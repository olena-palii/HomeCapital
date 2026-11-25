# Plan: Export and Import All Data

Status: Approved (2026-11-25)

## Reference

[design-2026-11-25-01-48-export-import-all-data.md](../design/design-2026-11-25-01-48-export-import-all-data.md)

## Behaviors to test

All in `tests/unit/transfer/transfer.test.ts` unless another file is named. The tests use real services on a test
database, a temporary folder, and a fake folder dialog.

1. `exportAll` writes `categories.csv` with the stored categories into the chosen folder.
2. `exportAll` writes a file for every table, and reports the folder and the number of rows per table.
3. `exportAll` writes only the columns the import of the table reads: no converted amount or currency.
4. `exportAll` writes a header-only file for an empty table.
5. `exportAll` overwrites a file of the same name and leaves other files of the folder alone.
6. `exportAll` answers `{ saved: false }` and writes nothing when the folder dialog is canceled.
7. `exportAll` answers an issue that names the file when a file cannot be written.
8. `importAll` imports `categories.csv` of the chosen folder and reports its counts.
9. `importAll` imports every table of an exported folder into an empty database, and a second export gives the same
   files (round trip of all tables, with rows that point at categories, institutions, and accounts).
10. `importAll` skips a table whose file is missing and gives it no entry in the result.
11. `importAll` keeps the stored rows and counts the rows of the files that are already stored as duplicates.
12. `importAll` reports the failed rows of a table and still imports the other tables.
13. `importAll` answers the issue `No data files found in <folder>` for a folder with none of the files.
14. `importAll` answers `{ opened: false }` and changes nothing when the folder dialog is canceled.
15. `replaceAll` deletes the stored rows of every table and imports the folder.
16. `replaceAll` keeps the stored rates when the folder has no `rates.csv`, and replaces them when it has.
17. `replaceAll` keeps the built-in Unknown categories.
18. `replaceAll` deletes nothing when a file of the folder cannot be read.
19. `replaceAll` with a folder that has none of the files deletes the stored rows of every table but rates.
20. `transfer` has no channel for the renderer → `tests/unit/ipc/handlers.test.ts`.

Not covered by tests, checked in the app: the `File` menu, the confirm of `Import and Replace All Data...`, that the
item is absent from a packaged build, the result message boxes, and that open pages reload after an import.

## Out of scope

- Default currencies and their order.
- The source of a row (entered or imported) and record ids.
- One archive file in place of a folder.
- Buttons inside the app window.
- A demo data set in the repository.
- Changes to the seed data of a new database.
