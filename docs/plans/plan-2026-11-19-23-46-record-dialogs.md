# Plan: Add / Edit, Bulk Update, and Deletion dialogs

Status: Approved (2026-11-19)

## Reference

[design-2026-11-19-23-46-record-dialogs.md](../design/design-2026-11-19-23-46-record-dialogs.md)

## Behaviors to test

Tracer through `CategoriesPage`, `tests/component/pages/CategoriesPage.test.tsx`, with `installFakeApi`:

1. Add opens "Add Category"; typing a name and Save calls `categories.create` with the default values and the name, closes the dialog, and reloads the rows.

`RecordDialog`, `tests/component/data/RecordDialog.test.tsx`:

2. shows the title, every field in order with its initial value, and Cancel and Save; Cancel calls `onClose` without `onSave`.
3. Save calls `onSave` with the changed values; Enter in a single-line field does the same.
4. while `onSave` runs, every field and button is disabled, Save reads "Saving...", and X and Esc do nothing.
5. a field error shows under its field and goes away as soon as that field changes; the other values stay.
6. `message` shows in an error message box without a title at the top of the dialog.

Add and Edit on the page:

7. Add opens with the default values: color `#2563eb`, empty name with the placeholder "Enter category name", type Expenses, Mandatory and Regular unticked.
8. the Edit button of a row opens "Edit Category" with the row's values; Save calls `categories.update` with the row id and every field.
9. a double-click on a row opens Edit too.
10. "Name is required" from the backend shows under Name; "Duplicate entry" shows in the message box; a rejected call shows its error message in the message box.
11. Add and Edit keep the selection.

`BulkUpdateDialog`, `tests/component/data/BulkUpdateDialog.test.tsx`:

12. shows "Bulk Update", "Update N selected record(s)", the hint, and an unticked checkbox per bulk field labelled as the field; Update is disabled.
13. ticking a field shows its control with `value`, or `defaultValue` without one; unticking hides it again; Update is enabled while a field is ticked.
14. Update calls `onSave` with only the ticked fields and the values in their controls; Enter in a single-line field does the same.
15. saving state and errors as in `RecordDialog`.

Bulk Update on the page:

16. Update in the selection bar opens Bulk Update with Color, Type, Mandatory, and Regular; Update calls `categories.batchUpdate` with the picked ids and the patch, closes, reloads, and clears the selection.
17. with every matching record selected, `batchUpdate` gets the current filters, search, and sort with `excludeIds` of the unticked rows.

`ConfirmDeleteDialog` and `CannotDeleteDialog`, `tests/component/data/DeleteDialogs.test.tsx`:

18. Confirm Deletion is a danger alert with a `Trash2` icon and "Are you sure you want to delete N selected record(s)? This action cannot be undone.", with Cancel and Delete (danger).
19. Delete calls `onDelete`; while it runs Delete reads "Saving..." and everything is disabled; an error message shows in a message box and the dialog stays open.
20. Cannot Delete is a warning alert with a `TriangleAlert` icon, "Cannot delete N {recordName}(s): Name1, Name2.", every name, each reason as a paragraph with its line breaks, and OK; OK, X, and Esc call `onClose`.

Delete on the page:

21. Delete in the selection bar opens Confirm Deletion; Delete calls `categories.batchDelete` with the selection, closes, reloads, and clears the selection.
22. when `batchDelete` reports failed rows, Cannot Delete opens with their names and the backend's reason after the table reloads.

After a write:

23. when the current page no longer exists after a write, the table moves to the last page.

Gallery, `tests/component/gallery.test.tsx`:

24. the Data tab shows Add, Edit with errors, Saving, Bulk Update with a ticked field, Confirm Deletion, and Cannot Delete with a long list of names.

Docs in the same commit: the `user-interface.md` changes of the design, and the roadmap item checked.

## Out of scope

- Refresh of the year list after a write (Release 4, Expenses page).
- Import CSV and Export CSV buttons (their own items).
- Checking values in the renderer.
