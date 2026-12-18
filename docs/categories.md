# Categories

## Purpose

Let the user classify expenses with metadata such as whether the category is mandatory, regular, and what colour
and icon to use in the UI.

## Capabilities

- [Single-category CRUD](#single-category-crud) — add, update, delete one at a time
- [List and browse](#list-and-browse) — sort, filter, search, paginate
- [Batch update](#batch-update) — change fields on many categories in one call
- [Batch delete](#batch-delete) — delete many categories in one call
- [Export](#export) — export selected categories as a table (CSV, Excel) with chosen columns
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
reassign the expenses first.` A category a rule points at is not deleted
      either; the reason names rules (see
      [Classification Rules](classification-rules.md#rules)).
- [ ] Saving a category without changing its name is allowed and does not
      trigger the uniqueness error; neither does renaming it to another form
      of its own name (`Gifts` to `Gift`).
- [ ] Colour values, when provided, must match `#RRGGBB` (e.g. `#2563eb`);
      invalid colours are rejected with a clear error.
- [ ] A category defaults to mandatory=false, regular=false,
      colour="#2563eb", and icon=`tag`. A category an import adds without a
      colour gets a colour of its own instead: clear, not grey, and far from
      the colours of every category and of the other rows of the import. The
      app gives a new colour on request by the same rule.
- [ ] The icon is one of a fixed list of category icons, each the name of a
      Lucide icon (`shopping-cart`, `utensils`, `house`, ...); any other value is
      rejected with `Invalid icon: <value>. Expected format: one of the category
icons`.
- [ ] A new installation comes with preloaded default categories (see
      [Seed data](data-storage.md#seed-data)).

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
      colour or icon) fails with `<Field> is required` and changes nothing.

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
- [ ] The user can update mandatory, regular, colour, and icon on many
      categories at once. Names are unique, so they cannot be changed this way.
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

### Unknown category

**Purpose.** Give expenses without a category a category of their own, outside the user's categories.

**Rules.**

- [ ] Every installation has the built-in category Unknown: not mandatory, not regular,
      colour `#d1d5db`, icon `tag`.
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

- [ ] The related records of a category are its expenses: how many, and their original currencies A→Z. A category
      that rules point at also lists them: how many.
- [ ] Records of every year are counted.
- [ ] A table without such records is left out; a category nothing points at, or an unknown id, has no related records.
