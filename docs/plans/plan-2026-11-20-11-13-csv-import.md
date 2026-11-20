# Plan: CSV import wizard

Status: Approved (2026-11-20)

## Reference

[design-2026-11-20-11-13-csv-import.md](../design/design-2026-11-20-11-13-csv-import.md)

## Behaviors to test

Tracer through `CategoriesPage`, `tests/component/pages/CategoriesPage.test.tsx`, with `installFakeApi`:

1. Import CSV opens "Import from CSV"; a picked UTF-8 file with `Name,Type` goes through Map, Confirm, and Import, calls `categories.import` with the file's rows and `{ columns: { Name: 'name', Type: 'type' } }`, and shows "Import Successful!" with "Successfully imported 2 records".

Reading CSV, `tests/unit/renderer/csv/`:

2. a file with a UTF-8 byte order mark is read as UTF-8 and the mark is not part of the first header.
3. a file without the mark that is valid UTF-8 is read as UTF-8.
4. Cyrillic text in Windows-1251 is detected as Windows-1251.
5. Western text with accented letters in Windows-1252 is detected as Windows-1252.
6. a tie between Windows encodings goes to 1251, then 1252, then 1250.
7. the separator is the one that splits the header and the first rows into the same number of cells: comma, semicolon, tab, pipe.
8. a separator tie goes to comma, then semicolon, tab, pipe; a file of one column gets comma.
9. passed settings are used as they are, without detection.
10. empty headers become `Column {N}` and repeated ones, ignoring case, `Name (2)`, `Name (3)`.
11. `autoMap` maps a column whose header equals a field key or label, ignoring case, and each field to the first such column only.
12. `missingRequired` lists the required fields no column is mapped to, in field order.

Wizard, `tests/component/data/ImportWizard.test.tsx`:

13. the step indicator shows the current step, completed steps with a check, and future steps.
14. Upload: a dropped file that is not `.csv` shows "Only CSV files can be imported."; a `.csv` file then removes the text.
15. Upload: of several dropped files the first `.csv` one is used; the extension is matched ignoring case.
16. Upload: an empty file shows "The file is empty."; a file with only a header shows "The file has no rows to import."
17. Map: the file card shows the file name and "{N} columns detected"; Separator and Encoding show the detected values.
18. Map: changing the separator reads the file again, rebuilds the columns, and maps from scratch, dropping manual choices; the same for the encoding.
19. Map: with one column, the warning "Only one column was found. Check the separator." appears.
20. Map: the mapping message is success "All required fields are mapped" or warning "Please map all required fields: Name".
21. Map: a field used by another column is disabled in the other dropdowns; "Do not import" skips a column; required fields read `Name *`.
22. Map: Next with a required field missing stays on Map and shows the message as an error; Back returns to Upload.
23. Confirm: the preview shows the first 5 data rows of the mapped columns only, in field order, headed by the field labels, cells as in the file; Back returns to Map.
24. Result: while the import runs, the spinner and "Importing data..." are shown with no buttons.
25. Result: with skipped duplicates, the success box also shows "N duplicates skipped" and Download Duplicates appears; every step is success.
26. Result: with failed rows, "Import Completed with Errors!" shows imported, duplicates, and "N errors occurred", Download Errors appears, and the Result circle is danger.
27. Result: a rejected import shows "Import Failed" with its message and only Close.
28. Result: Download Duplicates and Download Errors pass their table to `onDownload`; a failed save shows "Could not save the file" with its message; a canceled one shows nothing.
29. closing the wizard at any step, with X, Esc, Cancel, or Close, calls `onClose`.

Import on the page:

30. downloads are saved as `categories-duplicates-{today}.csv` and `categories-errors-{today}.csv`.
31. after an import settles, the table reloads on page 1 with the selection cleared, also when it failed or the wizard was closed while it ran; reopening starts on Upload.
32. an exported Categories file (`Color,Name,Mandatory,Regular,Type`) maps all its columns automatically.

Gallery: the wizard at every step and the step indicator in every state.

Docs in the same commit: the `user-interface.md` changes of the design, the `src/csv/` folder and its rule in `src/README.md`, and the roadmap item checked.

## Out of scope

- Year list refresh after an import (Release 4).
- Expenses import fields and the date and number formats of the file (Release 4).
- Saving the duplicates and errors files in the separator or encoding of the imported file.
