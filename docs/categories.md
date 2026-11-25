# Categories

## Purpose

Let the user classify expenses with metadata such as whether the category is mandatory, regular, and what colour
to use in the UI.

## Capabilities

- [Single-category CRUD](#single-category-crud) — add, update, delete one at a time
- [List and browse](#list-and-browse) — sort, filter, search, paginate
- [Batch update](#batch-update) — change fields on many categories in one call
- [Batch delete](#batch-delete) — delete many categories in one call
- [Export](#export) — export selected categories as a table (CSV, Excel) with chosen columns
- [Import](#import) — load categories from a table file (CSV, Excel), row by row
- [Unknown category](#unknown-category) — built-in category of expenses without a category
- [Choices](#choices) — every category the expense Category field offers
- [Related records](#related-records) — the expenses that point at a category

## Global rules

- [ ] Category names must be unique regardless of case, surrounding spaces,
      and singular or plural (`Gift`, `gifts` and `GIFTS` are the same
      name); adding a new category with an existing name, or renaming a
      category to a name already used by another category, fails with a
      clear error.
- [ ] A category that has expenses cannot be deleted; the reason is
      `Categories with related expenses cannot be deleted. Please delete or
reassign the expenses first.`
- [ ] Saving a category without changing its name is allowed and does not
      trigger the uniqueness error; neither does renaming it to another form
      of its own name (`Gifts` to `Gift`).
- [ ] Colour values, when provided, must match `#RRGGBB` (e.g. `#2563eb`);
      invalid colours are rejected with a clear error.
- [ ] A category defaults to mandatory=false, regular=false, and
      colour="#2563eb".
- [ ] A category has a target: where its expenses are kept, as expenses,
      taxes, or commissions; without one, expenses. An expense of a category
      with the target taxes or commissions is kept in that table instead (see
      [Expenses](expenses.md#categories-of-another-table)).
- [ ] A category that has expenses keeps its target; changing it fails with
      `Categories with related expenses cannot change their target.`
- [ ] A new installation comes with preloaded default categories (see
      [Seed data](data-storage.md#seed-data)); among them, Taxes has the
      target taxes and Commissions the target commissions.

## Shared concept: selection model

Batch update, batch delete, and export all pick _which_ categories they act
on in the same way. A caller either:

- **Picks specific rows** by passing an explicit list of ids, or
- **Picks everything matching a filter** — the same filter the list uses,
  minus pagination — optionally excluding a few ids.

Each capability below documents what it _does_ with the selection; the way
selection is expressed is the same everywhere.

---

### Single-category CRUD

**Purpose.** Let the user add, update, and delete one category at a time.

**Workflow.**

1. User adds a category "Rent" with mandatory=true, regular=true,
   colour="#2563eb".
2. User updates the colour of "Rent" to "#ff0000".
3. User deletes a category they no longer need.

**Rules.**

- [ ] Update accepts a partial set of fields; the user can change just one
      field (e.g. colour) without resending the others. Fields not included
      in the update keep their current values.
- [ ] Sending an empty value for a field that must have a value (e.g.
      colour) fails with `<Field> is required` and changes nothing.

---

### List and browse

**Purpose.** Let the user find and review their categories through sort,
filter, search, and pagination.

**Workflow.**

1. User browses the categories list, sorted by name ascending by default.
2. User filters the list to show only mandatory expenses.
3. User searches for "ren" and the "Rent" category appears.
4. User pages through the results.

**Rules.**

- [ ] Listing returns categories sorted by name ascending by default.
- [ ] Sort supports name, mandatory, or regular, in ascending or
      descending order.
- [ ] The name sorts in alphanumeric order ignoring case: numbers first, then
      Latin, then Cyrillic letters, Ukrainian ones in the order of the
      Ukrainian alphabet. Numbers inside the name sort by value (`Gift 9`
      before `Gift 10`).
- [ ] Sorting by a column the list does not have is an error that names the
      column and lists the sortable columns.
- [ ] When the user picks a sort column, results are ordered by that column
      first, with name ascending applied as the tie-breaker; the user's
      column is not repeated as the tie-breaker.
- [ ] Filter supports mandatory (all/yes/no) and regular (all/yes/no);
      filters can be combined.
- [ ] Search is a partial, case-insensitive match on the category name.
- [ ] Special characters in the search term (e.g. `%`, `_`) are matched
      literally and are not interpreted as wildcards — searching `50%` finds
      names containing the literal text `50%`, not names that start with `50`.
- [ ] Pagination uses `page` (1-based) and `size`; the response includes the
      total number of matching categories and the total number of pages.
- [ ] `size` defaults to 20 when not specified.
- [ ] Listing succeeds with zero results when no categories exist or none
      match the current filter and search; total count and total pages are
      reported as zero, with no error.

---

### Batch update

**Purpose.** Change the same fields on many categories in a single call.

**Workflow.**

1. User selects several categories in the list and applies the same colour
   to all of them in one batch.
2. _Alternative:_ user filters the list and asks to update every matching
   category, optionally deselecting a few rows to leave untouched.

**Rules.**

- [ ] Before a batch update, the app can ask what the selected categories share: for every field that can be changed in
      bulk, the value all of them have, or none when they differ or the value is empty.
- [ ] The user can update mandatory, regular, and colour on many
      categories at once. Names are unique, so they cannot be changed this way;
      the target is changed one category at a time.
- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] The call returns the number of categories actually updated, and
      leaves the others untouched.

---

### Batch delete

**Purpose.** Delete many categories in a single call.

**Workflow.**

1. User selects several categories and deletes them all in one batch;
   categories that have expenses are kept and reported.
2. _Alternative:_ user filters the list and deletes every matching category,
   optionally deselecting a few rows to leave untouched.

**Rules.**

- [ ] The user can delete many categories at once.
- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] Categories that have expenses are kept; the others are deleted.
- [ ] The call returns the number of categories deleted, the number that
      failed, and each failed category with the reason, so the app can say
      e.g. "Cannot delete categories: Gifts, Clothing" followed by each
      distinct reason.

---

### Export

**Purpose.** Let the user export the selected categories as a table with
caller-chosen columns, ready to render to CSV, Excel, clipboard, or any
other table format.

**Workflow.**

1. User picks which columns to include and in what order.
2. User either acts on an explicit selection, or lets the current filter
   define "everything" (optionally deselecting a few rows).
3. The app returns a table — a header row plus one row per category —
   ready to render in any format.

**Rules.**

- [ ] Export produces a table: a header row followed by one row per
      category, with every value rendered as a string.
- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] When driven by a filter, export honours the same sort and search as
      the list but ignores pagination — every matching category is included.
- [ ] The caller chooses which columns appear and in what order; the header
      row echoes the caller's column keys verbatim, and each data row
      presents columns in the same order.
- [ ] Values are stringified: booleans render as `Yes` / `No`, the creation
      timestamp renders as `YYYY-MM-DD` in local time, remaining fields pass
      through as-is.
- [ ] When no categories match the selection, export returns the header row
      only, with no data rows and no error.
- [ ] An empty column list, a repeated column, or an unknown column is
      rejected with a clear error before anything is exported.

---

### Import

**Purpose.** Let the user bulk-add categories from a table file (CSV,
Excel, …). Each row is validated on its own so bad rows never block the
rest.

**Workflow.**

1. User picks a table file (CSV, Excel, …). The header row names the
   columns; `Name` is required, `mandatory`, `regular`, `color`, and `target`
   are optional. Alternatively, the user says which file column
   holds which field (see [Import formats](import.md)).
2. The app validates each row independently. Valid rows are inserted. Rows
   whose name duplicates an existing category are skipped; when a file
   repeats a name, only one of those rows is imported. Invalid rows are
   collected into an error report.
3. The app reports how many rows were imported, how many were skipped as
   duplicates, and how many failed, plus a downloadable table of the rows
   skipped as duplicates and a downloadable error table with the original
   failed rows and a human-readable reason for each.

**Rules.**

- [ ] The header row names the columns; `Name` is required,
      `mandatory`, `regular`, `color`, and `target` are optional.
- [ ] `target` is `expenses`, `taxes`, or `commissions` in any case; a blank
      cell is expenses.
- [ ] Columns whose header is not recognised are ignored, unless the user
      assigned them to a field (see [Import formats](import.md)).
- [ ] Boolean columns accept `yes`/`no`, `y`/`n`, `true`/`false`, `1`/`0`
      (case-insensitive); blank cells fall back to the default.
- [ ] A category imported with a blank or missing colour gets a colour of its own: a clear, not grey colour whose hue is far from the colours of the other categories; so does a category an expense import creates. A category created without a colour any other way gets `#2563eb`.
- [ ] The app gives a new colour for a category on request, by the same rule, so the Add dialog can start with one and offer another on demand.
- [ ] A row with fewer cells than the header is treated as if the missing
      trailing cells were blank; defaults apply where applicable rather than
      failing the row.
- [ ] A row whose `Name` matches an existing category (see the uniqueness
      rule above) is counted as a duplicate and not inserted; the existing
      category is left unchanged. When a file repeats a name, only one of
      those rows is imported; the others count as duplicates.
- [ ] A row that fails validation (missing name, name too long, invalid
      boolean/colour) is not inserted; the import continues with the
      next row.
- [ ] Import returns counts for imported, updated, duplicate, and failed
      rows, and an error table containing each failed row exactly as the user provided
      it, with one extra `Error` column describing why that row failed.
- [ ] An empty input (header only, or nothing at all) succeeds with all
      counts at zero and no error.
- [ ] The updated count is always zero for categories, because an existing
      category is never changed by import.
- [ ] Files with thousands of rows import in one go.

---

### Unknown category

**Purpose.** Give expenses without a category a category of their own, outside the user's categories.

**Rules.**

- [ ] Every installation has the built-in category Unknown: not mandatory, not regular,
      colour `#d1d5db`, target expenses.
- [ ] Unknown is not part of the user's categories: list, search, filters, export, batch update, and batch
      delete act as if it were not stored and leave it out of every count, whether the selection is a filter
      or a list of ids.
- [ ] Changing or deleting Unknown fails with `Unknown is an immutable built-in category` and changes nothing.
- [ ] The name Unknown is taken, compared like every category name: adding a category with it, or renaming one
      to it, fails with `Unknown is a built-in category name`; an imported row with it counts as a duplicate.

---

### Choices

**Purpose.** Give the expense Category field every category it may offer.

**Rules.**

- [ ] Choices are every category sorted by name in alphanumeric order, then Unknown; with no other
      categories, Unknown alone.

---

### Related records

**Purpose.** Show which records point at a category, the records that keep it from being deleted.

**Rules.**

- [ ] The related records of a category are its expenses: how many, and their original currencies A→Z.
- [ ] Records of every year are counted.
- [ ] A table without such records is left out; a category nothing points at, or an unknown id, has no related records.
