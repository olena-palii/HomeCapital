# Income Categories

## Purpose

Let the user classify incomes with a name and a colour. Income categories work like [expense categories](categories.md)
and have no Mandatory or Regular flags.

## Capabilities

- [Single-category CRUD](#single-category-crud) — add, update, delete one at a time
- [List and browse](#list-and-browse) — sort, search, paginate
- [Batch update](#batch-update) — change the colour of many categories in one call
- [Batch delete](#batch-delete) — delete many categories in one call
- [Export](#export) — export selected categories as a table (CSV, Excel) with chosen columns
- [Import](#import) — load categories from a table file (CSV, Excel), row by row
- [Unknown category](#unknown-category) — built-in category of incomes without a category
- [Related records](#related-records) — the incomes that point at an income category

## Global rules

- [ ] Names are required, up to 100 characters, and unique regardless of case, surrounding spaces, and singular or
      plural, as for [expense categories](categories.md#global-rules). The page shows a clash as "Duplicate entry".
- [ ] Colour values, when provided, must match `#RRGGBB`; without one an imported income category gets a colour of its own, as for [expense categories](categories.md), and any other gets `#2563eb`. The app gives a new colour on request by the same rule.
- [ ] An income category that has incomes cannot be deleted; the reason is
      `Categories with related incomes cannot be deleted. Please delete or reassign the incomes first.`
- [ ] Income categories and expense categories are separate: the same name may exist in both.

## Shared concept: selection model

Batch update, batch delete, and export pick their categories as described in the
[selection model of Categories](categories.md#shared-concept-selection-model).

---

### Single-category CRUD

**Purpose.** Let the user add, update, and delete one income category at a time.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] A category that has incomes is kept when deleted, with the reason above.

---

### List and browse

**Purpose.** Let the user find and review income categories.

**Rules.**

- [ ] Listing is sorted by name ascending by default; sort supports name, in either order.
- [ ] There are no filters. Search is a partial, case-insensitive match on the name only.
- [ ] Pagination and empty results behave as for [Categories](categories.md#list-and-browse).

---

### Batch update

**Purpose.** Change the colour of many income categories in a single call.

**Rules.**

- [ ] Before a batch update, the app can ask what the selected categories share: for every field that can be changed in
      bulk, the value all of them have, or none when they differ or the value is empty.
- [ ] The user can update the colour only; names are unique, so they cannot be changed this way.
- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).

---

### Batch delete

**Purpose.** Delete many income categories in a single call.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] Categories that have incomes are kept and the others are deleted; each kept category is reported by name with
      the reason, so the app can say "Cannot delete 2 income categories: Salary, Bonus."

---

### Export

**Purpose.** Export income categories as a table with chosen columns.

**Rules.**

- [ ] Export follows the rules of [Categories](categories.md#export), with the columns Color and Name.
- [ ] The file is saved as `income-categories-{today}.csv`.

---

### Import

**Purpose.** Bulk-add income categories from a table file.

**Rules.**

- [ ] `Name` is required and `Color` is optional; a category imported with a blank colour, or created by an income import, gets a colour of its own: a clear, not grey colour whose hue is as far as possible from the colours of the other categories.
- [ ] Rows are validated one by one, duplicates are skipped, and the result is reported, as for
      [Categories](categories.md#import).

---

### Unknown category

**Purpose.** Give incomes without a category a category of their own, outside the user's categories.

**Rules.**

- [ ] Every installation has the built-in income category Unknown, colour `#d1d5db`, and it follows the rules of the
      [expense Unknown](categories.md#unknown-category): it is not shown or counted, cannot be changed or deleted, and
      its name is taken.

---

### Related records

**Purpose.** Show which records point at an income category, the records that keep it from being deleted.

**Rules.**

- [ ] The related records of an income category are its incomes: how many, and their original currencies A→Z.
- [ ] Records of every year are counted.
- [ ] A table without such records is left out; an income category nothing points at, or an unknown id, has no related records.
