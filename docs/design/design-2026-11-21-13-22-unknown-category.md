# Design: Unknown category

Status: Approved (2026-11-21)

## Problem

Every expense needs a category, so an imported row without one fails, and a new installation without categories has nothing to pick in the expense Category field. A built-in category "Unknown" takes those expenses; it lives outside the user's categories and shows up in reports only when its amount is not 0.

## Public interface

### Unknown (`electron/services/categories.ts`)

```ts
/** Id of the built-in category of expenses without a category. */
export const UNKNOWN_CATEGORY_ID = 0;
```

| Field     | Value       |
| --------- | ----------- |
| id        | `0`         |
| name      | `Unknown`   |
| type      | `expenses`  |
| mandatory | `false`     |
| regular   | `false`     |
| color     | `#d1d5db`   |
| origin    | `preloaded` |

### `CategoryService` (`electron/services/categories.ts`)

Unknown exists outside the user's categories: `list`, `export`, `batchUpdate`, and `batchDelete` act as if it were not stored, whether the selection is a filter or a list of ids, and leave it out of every count.

```ts
categories.list(); // no Unknown; total counts the user's categories only
categories.export([0, 5], ['name']); // [['name'], ['Gifts']]
categories.batchUpdate([0, 5], { color: '#ff0000' }); // { ok: true, data: { updated: 1 } }
categories.batchDelete([0, 5]); // { ok: true, data: { deleted: 1, failed: 0, errors: [] } }
```

Changing or deleting Unknown by id fails and changes nothing:

```ts
categories.update(0, { color: '#ff0000' });
categories.delete(0);
// { ok: false, issues: [{ message: 'Unknown is an immutable built-in category' }] }
```

Its name is taken. `create` and `update` reject it, compared like every category name (case, spaces, singular or plural):

```ts
categories.create({ name: 'unknowns' });
categories.update(5, { name: 'Unknown' });
// { ok: false, issues: [{ field: 'name', message: 'Unknown is a built-in category name' }] }
categories.import([['name'], ['Unknown']]); // duplicates: 1, like any taken name
```

`get(0)` and `labelsBy` include Unknown, so expenses check, label, and import it like any category.

New method, for the expense Category field:

```ts
/** Every category sorted by name (alphanumeric, like `list`), then Unknown. */
choices(): CategoryDto[];

categories.choices(); // [Bills, Groceries, ..., Vacation, Unknown]; [Unknown] when there are no other categories
```

It is added to the IPC `methods` of `categories`.

### `ExpenseService` (`electron/services/expenses.ts`)

- `create`, `update`, and `batchUpdate` still require `category_id`; `0` (Unknown) is a valid value.
- Import: the Category column is optional. A blank cell, or no Category column at all, gives `category_id = 0`. A cell naming Unknown (`unknown`, `Unknown`) also gives `0`, without creating a category. Mandatory and Regular left blank come from Unknown, as from any category: `false`.
- `describe().importFields` lists `category` under `optional`.
- Export writes `Unknown` in the category column, so an exported file imports back to Unknown.

```ts
expenses.import([
  ['date', 'original_amount', 'original_currency'],
  ['2026-01-05', '12', 'EUR'],
]);
// imported: 1, the expense has category_id 0, mandatory false, regular false
expenses.describe().importFields;
// { required: ['date', 'original_amount', 'original_currency'], optional: ['category', 'mandatory', 'regular', 'description'] }
```

### Field option (`electron/services/core/fields.ts`)

```ts
/**
 * Import reads a blank cell, or a missing column, as `id`; create and update still require a value.
 * The field counts as optional in `describe().importFields`.
 */
ForeignIdField.prototype.importDefault(id: number): this;

category_id: new ForeignIdField('category_id', categories, 'name').autoCreate().importDefault(UNKNOWN_CATEGORY_ID),
```

### `ExpenseReportService` (`electron/services/expense-reports.ts`)

Unknown is left out wherever its amount is 0; with any other amount it is a category like the others and counts in totals, shares, mandatory, and regular. Other categories keep their behavior.

- `summary`, `monthlySummary`: no Unknown row when its total in the period is 0.
- `comparison`: no Unknown row when its amount and monthly average are 0 on both sides.
- `categoryHistory`: Unknown is in `categories` and the points only when its amount is not 0 in some year of the range.
- `history` and the donut slices: unchanged (no category rows; slices already hold totals above 0 only).

### Errors (`electron/services/core/errors.ts`)

```ts
export const errorImmutableCategory = 'Unknown is an immutable built-in category';
export const errorBuiltInCategoryName = 'Unknown is a built-in category name';
```

## Data model

No schema change. Migration `0007_unknown_category.sql` inserts the row:

```sql
INSERT INTO `categories` (`id`, `name`, `type`, `mandatory`, `regular`, `color`, `origin`)
VALUES (0, 'Unknown', 'expenses', 0, 0, '#d1d5db', 'preloaded');
```

Autoincrement ids start above the largest stored id, so `0` never collides with a new category. The snapshot `0007_snapshot.json` repeats `0006`.

## Module shape

- `electron/db/migrations/0007_unknown_category.sql`, `meta/0007_snapshot.json`, `meta/_journal.json`.
- `electron/services/categories.ts`: `UNKNOWN_CATEGORY_ID`, `choices`, and overrides of the core service hooks that hide Unknown and guard it.
- `electron/services/core/fields.ts`: `ForeignIdField.importDefault`; `describe()` in `core/service.ts` treats such a field as an optional import field.
- `electron/services/core/errors.ts`: the two messages.
- `electron/services/expenses.ts`: `category_id` field; `completeRows` reads flags from `choices()`, since `list` no longer has Unknown.
- `electron/services/expense-reports.ts`: Unknown filter in the category rows.
- `electron/ipc/contract.ts`: `choices` in `methods.categories`.

No new domain. The renderer is unchanged: the Categories page lists through `categories.list`, which has no Unknown.

## Boundaries

- [electron/README.md](../../electron/README.md): Unknown is a fixed catalog row every installation needs and the user cannot edit, so it ships in a migration, not in the seed. The service hides and guards it; no DB constraint. Fields only describe a value: `importDefault` gives the id, `ForeignFields` does no lookup for it.
- Docs: [docs/categories.md](../categories.md) gains the Unknown rules (hidden from list, export, batch; cannot be changed or deleted; its name is taken) and `choices`; [docs/expenses.md](../expenses.md) import: Category is optional and a blank one gives Unknown; [docs/reports.md](../reports.md): Unknown with 0 is left out; [docs/data-storage.md](../data-storage.md) fixed catalogs include Unknown. [user-interface.md](user-interface.md): 5.1 Category field lists `categories.choices()` with Unknown last, Bulk Update default is the first of them, Category is an optional import field and a blank one gives Unknown; 1.1 Fixed series colors: Donut "Other" becomes `#8b929c`; roadmap gains "Release 3.2: Unknown Category" with this item checked.
