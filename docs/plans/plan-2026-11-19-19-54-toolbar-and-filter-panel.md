# Plan: Toolbar and filter panel

Status: Approved (2026-11-19)

## Reference

[design-2026-11-19-19-54-toolbar-and-filter-panel.md](../design/design-2026-11-19-19-54-toolbar-and-filter-panel.md)

## Behaviors to test

Tracer through `DataToolbar`, `tests/component/data/DataToolbar.test.tsx`:

1. a `DataToolbar` shows a search field named "Search" with the placeholder "Search...".

`TextButton`, `tests/component/base/TextButton.test.tsx`:

2. a `TextButton` is a button with its text in `accent` and Label style, `accent-strong` on hover, and calls `onClick`.

`Button`, `tests/component/base/Button.test.tsx`:

3. a `toolbar` button is 34px high, as high as a `Select`; a regular one keeps its height; a `success` button is `success`, `success-text` on hover.

`SearchField`, `tests/component/base/SearchField.test.tsx`:

4. typing shows the text at once and calls `onChange` once with the whole text 300 ms after the last keystroke.
5. a new `value` from outside replaces the text in the field.
6. with text, an `X` button named "Clear search" with a tooltip empties the field and calls `onChange('')` at once, without a later call from the typing, and keeps the focus in the field; without text there is no `X`.
7. Esc empties the field and calls `onChange('')` at once.
8. the field is 34px high, 320px wide, and a `Search` icon is shown in it.

Toolbar, `DataToolbar.test.tsx`:

9. typing in the toolbar's search calls `onSearchChange` after the pause.
10. `columns` shows a Columns dropdown labelled "All columns" with an option per column header; unticking one calls `onChange` with its id in `hidden`, and a hidden column is shown unticked.
11. every column can be unticked: unticking the last shown one calls `onChange` with every id.
12. without `columns` there is no Columns dropdown; without `filters` there is no Filters button.
13. the toolbar row is 34px high, and Filters, Columns, and Search stand in that order, 8px apart, with `actions` at the right end.
14. in a narrow toolbar Search shrinks down to 112px while Filters, Columns, and the actions keep their width.

Filters button and panel:

15. the Filters button is collapsed at first (`aria-expanded` false, `ChevronDown`, no panel); a click shows the panel with `content` (`ChevronUp`, `aria-expanded` true), another hides it.
16. while `changed`, the Filters button shows the `accent` dot and is named "Filters, changed"; otherwise it has no dot and is named "Filters".
17. the panel is a `surface-muted` box with a `border` border 12px under the toolbar.
18. the panel's title row has "Filters", Reset only while `changed` (calls `onReset`), and a close button "Close filters" that collapses the panel and moves the focus to Filters; the groups are in the same place with and without Reset.
19. a `FilterGroup` is a group named by its title, with the title in Label style 8px above its control.
20. groups that do not fit in one row wrap, 32px apart in a row and 16px between rows.

Selection bar:

21. with `{ all: false, ids: [3, 5] }` the selection bar replaces the toolbar: "2 selected", Clear selection, and the `actions`; Search, Columns, and Filters are not shown.
22. with `{ all: true, except: [4] }` and a total of 23 it shows "22 selected"; with nothing selected, or without `selectionToolbar`, the toolbar is shown.
23. Clear selection calls `onChange({ all: false, ids: [] })`.
24. after Clear selection by keyboard, the focus is on the first control of the toolbar that comes back.
25. the selection bar has the same height and place as the toolbar, with no background, its count 17px from the left edge.
26. an open filter panel stays in place while rows are selected, with its controls and Reset disabled and close enabled; they work again when the selection ends; a closed one stays closed.

Gallery, `tests/component/gallery.test.tsx`:

27. the working table has the toolbar: searching, changing a filter, and hiding a column change the rows and columns shown.
28. in the working table, a change of the search or a filter clears the selection and returns to page 1.
29. selecting rows in the working table shows the selection bar, and Update and Delete show the number of selected rows.
30. the read-only toolbar example shows Columns and Search, no Filters button, and "Sync rates" on the right.

## Out of scope

- Connecting the toolbar to the backend, clearing the selection and refreshing after record changes, state reset on leaving the page (Release 3, Data page).
- The Update and Delete dialogs (Release 3) and the Sync rates control (Release 5).
- A table without the checkbox column for pages without row selection (Release 5, Currencies).
