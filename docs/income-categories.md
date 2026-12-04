# Income Categories

## Purpose

Let the user classify incomes with a name, a colour, and an icon, and say whether their incomes are passive. Income categories
work like [expense categories](categories.md) with a Passive flag in place of the Mandatory and Regular flags.

## Capabilities

- [Single-category CRUD](#single-category-crud) — add, update, delete one at a time
- [List and browse](#list-and-browse) — sort, search, paginate
- [Batch update](#batch-update) — change the colour, icon, and passive of many categories in one call
- [Batch delete](#batch-delete) — delete many categories in one call
- [Export](#export) — export selected categories as a table (CSV, Excel) with chosen columns
- [Import](#import) — load categories from a table file (CSV, Excel), row by row
- [Unknown category](#unknown-category) — built-in category of incomes without a category
- [Related records](#related-records) — the incomes that point at an income category
- [Taxes by year](#taxes-by-year) — the share of the incomes of a category expected to go to taxes, a rate per year

## Global rules

- [ ] Names are required, up to 100 characters, and unique regardless of case, surrounding spaces, and singular or
      plural, as for [expense categories](categories.md#global-rules). The page shows a clash as "Duplicate entry".
- [ ] Colour values, when provided, must match `#RRGGBB`; without one an imported income category gets a colour of its own, as for [expense categories](categories.md), and any other gets `#2563eb`. The app gives a new colour on request by the same rule.
- [ ] An income category has an icon from the same list as [expense categories](categories.md#global-rules), `tag` by
      default, with the same validation and import rules.
- [ ] An income category that has incomes cannot be deleted; the reason is
      `Categories with related incomes cannot be deleted. Please delete or reassign the incomes first.`
- [ ] A category may have a tax rate for each year: the share of income expected to go to taxes
      (see [Taxes by year](#taxes-by-year)). It is not a field of the category: adding, updating, and batch updating
      a category do not take it.
- [ ] A category defaults to passive=false. Passive is the value a new income of the category takes when the income
      does not give its own (see [Incomes](incomes.md#global-rules)).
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

- [ ] Listing is sorted by name ascending by default; sort supports name or passive, in either order.
- [ ] Every listed category has its tax rate of the year the list is asked for, by the rule of
      [Taxes by year](#taxes-by-year); without a year, the rate of its latest year; none for a category without
      taxes.
- [ ] Filter supports passive (all/yes/no). Search is a partial, case-insensitive match on the name only.
- [ ] Pagination and empty results behave as for [Categories](categories.md#list-and-browse).

---

### Batch update

**Purpose.** Change the colour, icon, and passive of many income categories in a single call.

**Rules.**

- [ ] Before a batch update, the app can ask what the selected categories share: for every field that can be changed in
      bulk, the value all of them have, or none when they differ or the value is empty.
- [ ] The user can update the colour, icon, and passive; names are unique, so they cannot be changed this way.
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

- [ ] Export follows the rules of [Categories](categories.md#export), with the columns Color, Name, Passive, Year, and Tax %.
- [ ] With Year or Tax % among the columns, a category has one row per year that has a rate, by year ascending, and
      a category without taxes has one row with both blank. Without them a category is one row.
- [ ] The file is saved as `income-categories-{today}.csv`.

---

### Import

**Purpose.** Bulk-add income categories from a table file.

**Rules.**

- [ ] `Name` is required, and `Color`, `Icon`, `Passive`, `Year`, and `Tax %` are optional; a blank `Passive` is not passive; a category imported with a blank colour, or created by an income import, gets a colour of its own: a clear, not grey colour whose hue is as far as possible from the colours of the other categories.
- [ ] A row with a Year and a Tax % also sets the rate of that year for its category, so a file names a category
      once per year. A row has both or neither: a year without a tax rate fails with `Tax % is required with a year`,
      a tax rate without a year with `Year is required with a tax rate`. The tax rate is read in the number format of
      the file.
- [ ] A row of a category that is already stored, or named by an earlier row, is imported when it brings the rate of
      a new year, updated when it brings another rate for a year, and a duplicate when it brings nothing new.
- [ ] Rows are validated one by one, duplicates are skipped, and the result is reported, as for
      [Categories](categories.md#import).

---

### Unknown category

**Purpose.** Give incomes without a category a category of their own, outside the user's categories.

**Rules.**

- [ ] Every installation has the built-in income category Unknown, colour `#d1d5db`, icon `tag`, not passive, and it follows the rules of the
      [expense Unknown](categories.md#unknown-category): it is not shown or counted, cannot be changed or deleted, and
      its name is taken.

---

### Related records

**Purpose.** Show which records point at an income category, the records that keep it from being deleted.

**Rules.**

- [ ] The related records of an income category are its incomes: how many, and their original currencies A→Z.
- [ ] Records of every year are counted.
- [ ] An income category nothing points at, or an unknown id, has no related records.

---

### Taxes by year

**Purpose.** Tax rates change from year to year: let a category keep the rate of each year, so the taxes expected
from an income follow the year of the income.

**Workflow.**

1. User opens the taxes of a category and enters a rate for 2024 and another for 2025.
2. The app stores them and shows them by year.
3. An income of 2025 expects taxes by the rate of 2025; an income of 2026 too, until 2026 gets a rate of its own.

**Rules.**

- [ ] A category has no taxes at first. A tax is a year and a rate: the year from 1999 to the current year, each year
      once per category; the rate a percentage from 0 to 100.
- [ ] The taxes of a category are saved together: the saved list replaces the stored one, so a year left out loses
      its rate, and an empty list clears them. They are answered by year ascending.
- [ ] A list with an invalid tax changes nothing. Each issue names its tax by its place in the list and its field:
      `Year is required`, `Invalid year: X. Expected format: YYYY`, `Year must be from 1999 to <current year>`,
      `Duplicate year: 2025`, `Tax % is required`, `Tax % must be from 0 to 100`.
- [ ] The built-in Unknown takes no taxes.
- [ ] A rate holds from its year until the next year that has one, so a rate is entered only when it changes. The
      rate of a category for a year is the rate of that year; without one, the rate of the last year before it that
      has one; before the first year that has a rate, the rate of that first year. For no year, it is the rate of the
      latest year. A category without taxes has no rate. With 5% for 2021 and 6% for 2025, every year up to 2024
      has 5%, 2020 included, and every year from 2025 has 6%.
- [ ] The taxes of a category are deleted with it, and do not keep it from being deleted.
