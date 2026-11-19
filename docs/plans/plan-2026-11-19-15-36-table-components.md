# Plan: Table components

Status: Approved (2026-11-19)

## Reference

[design-2026-11-19-15-36-table-components.md](../design/design-2026-11-19-15-36-table-components.md)

## Behaviors to test

Tracer through `DataTable`, `tests/component/data/DataTable.test.tsx` (installs `@tanstack/react-table` 9.3.1):

1. a `DataTable` is found by its label and shows a header and a cell per row for a `text` column.

`cutText`, `tests/unit/renderer/formatters.test.ts`:

2. text of 30 characters or fewer is returned as is; longer text is cut to 30 characters and gets "...".

Cells by kind, `DataTable.test.tsx`:

3. a `date` cell shows the formatted date in Numeric style.
4. an `amount` cell shows the formatted amount in Numeric style, right-aligned, and its header is right-aligned; a `null` amount gives an empty cell.
5. a `text` cell longer than 30 characters is cut with "..." and shows the full text in a tooltip on hover; a shorter one has no tooltip.
6. a `badge` cell shows the value as a `surface-subtle` pill, cut like `text`.
7. a `flag` cell shows `Check` named "Yes" for true and `X` named "No" for false, centered.
8. a `color` cell shows a swatch of the color and its hex code in a tooltip on hover.
9. `value` gives the cell its value instead of `row[id]`.

Layout:

10. headers are in Overline style, `text-secondary`, on `surface-muted`; cells do not wrap.
11. the table fills the width of its place, the columns keep to the width of their content, and the empty space is before the edit column.
12. an `amount` column is at least as wide as `100,000.00`, a `longText` column at least 240px, a `badge` column at least 160px, and a `text` column keeps to its content.
13. a table wider than its place scrolls horizontally inside its frame; the page does not scroll.
14. hidden columns are not shown.

Sorting:

15. clicking a sortable header calls `onSortChange` with ascending, then (with that sort) descending, then `undefined`.
16. the sorted header shows `ChevronUp` or `ChevronDown` and has `aria-sort`; an unsorted one has no arrow and no `aria-sort`; in an `amount` column the arrow is before the text.
17. a sortable header is reached with Tab and sorts with Enter; a column without `sortable` has no button.

Selection:

18. ticking a row ("Select row") adds its id to `ids`, and unticking it removes it; ids of other pages stay.
19. with `{ all: true, except }` every row is ticked but those in `except`; unticking a row adds it to `except`, and ticking it again removes it.
20. the header checkbox ("Select all rows") is checked for `{ all: true, except: [] }`, empty for `{ all: false, ids: [] }`, and partly selected otherwise.
21. clicking the header checkbox when empty or partly selected gives `{ all: true, except: [] }`, and when checked `{ all: false, ids: [] }`.
22. ticking rows one by one until `ids` reaches `total` gives `{ all: true, except: [] }`; unticking them until `except` reaches `total` gives `{ all: false, ids: [] }`.

Editing:

23. the Edit button of a row calls `onEdit` with that row and does not change the selection.
24. double-clicking a row calls `onEdit` and leaves no word selected; double-clicking its checkbox or its Edit button does not; a single click on a row does nothing.
25. rows get `surface-muted` on hover and show the text cursor, their text can be selected, and the checkboxes and the Edit button show the pointer.

Empty and loading:

26. with no rows the header stays, "No data found" is shown in the area of the rows, and the header checkbox is disabled.
27. the area of the rows is at least as high as 5 rows, with 0, 1, or 5 rows.
28. rows with badges, flags, and swatches keep the height of 5 rows with fewer rows.
29. a line closes the last row of a table with fewer than 5 rows, and the space under it has no lines.
30. the table keeps its height whatever the header checkbox shows.
31. while loading, nothing changes for 300 ms; then a spinner shows over the rows, which are at 50% opacity and ignore clicks, and it stays at least 400 ms.
32. while loading with no rows, the spinner is shown instead of "No data found".

`Checkbox`, `tests/component/base/Checkbox.test.tsx`:

33. a checkbox without a label takes its name from `aria-label`.

`BorderedIconButton`, `tests/component/base/IconButton.test.tsx`:

34. a bordered icon button is a 34px square with a `border-strong` border, is named by its label, shows it in a tooltip, gets `surface-muted` on hover, and is dimmed and not clickable when disabled.

`Pagination`, `tests/component/data/Pagination.test.tsx`:

35. shows "Showing 11-20 of 1,248" and "2 / 125" for page 2 of 10 rows.
36. Next, Previous, First, and Last call `onPageChange` with page + 1, page - 1, 1, and the page count.
37. First and Previous are disabled on page 1; Next and Last on the last page.
38. with no records it shows "Showing 0 of 0" and "0 / 0", and all four buttons are disabled.
39. choosing 20 in "Rows per page" calls `onPageSizeChange(20)`; the options are 5, 10, 20, 50, 100.
40. the texts are Body `text-muted`, the numbers Numeric; the buttons are as high as the dropdown.

Gallery, `tests/component/gallery.test.tsx`:

41. the Data tab has a "Data table" section after "Sync badge".
42. the working table sorts, selects with "N selected", pages, and shows "Edit: date amount" after an Edit; the header checkbox selects the rows of every page.
43. the section shows tables with 0, 1, and 5 rows, both loading tables with a spinner, the 480px scrolling table, and the color table.

## Out of scope

- Toolbar, selection bar, filter panel, and the Columns dropdown (next item).
- Connecting the table to the backend, clearing the selection on search, filter, or year changes, and the page that keeps the previous rows while loading (Release 3 Data page).
- The unconverted amounts warning (Release 3+); only the empty cell is shown here.
- Shift-click range selection.
