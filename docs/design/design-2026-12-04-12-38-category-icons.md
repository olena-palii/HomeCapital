Status: Approved (2026-12-04)

# Design — Category Icons

## Problem

A category is told apart only by its color, a small dot in a badge. An icon of its own makes expense and income
categories quicker to recognize in tables and lets two categories with close colors look different.

## Public interface

`CategoryService` (in `electron/services/categories.ts`) and `IncomeCategoryService` (in
`electron/services/income-categories.ts`):

- `create`, `update`, `get`, `list`, `export`, `import`, `choices`, `batchValues` take and return the new field
  `icon`, one key of the fixed list `categoryIcons`.
- `icon` defaults to `tag` on create and on import (blank cell or no column).
- A value outside the list is rejected with `Invalid icon: <value>. Expected format: one of the category icons`; an
  imported row with it fails with that reason. Import reads the key ignoring case and surrounding spaces
  (`Shopping-Cart` is `shopping-cart`).
- An empty value in an update fails with `Icon is required`, as for the color.
- `icon` is a batch field: `batchUpdate` changes it on many categories, and `batchValues` gives the icon they share.
- Unknown keeps `tag` and cannot be changed, as today.

`ExpenseService` and `IncomeService`: a listed row gains `category_icon` next to `category_color`, the icon of its
category, or `null` for Unknown, like the color.

`ForeignIdField.withIcon(key)` (in `electron/services/core/fields.ts`), next to `withColor`: `list` adds the icon of
the pointed row under `<name>_icon`; a row pointing at the `importDefault` row has none. `LabelsOf` types it.

DTO: `CategoryDto` and `IncomeCategoryDto` gain `icon: CategoryIcon`; listed expense and income rows gain
`category_icon: string | null`, typed like the other labels.

### The icon list

`categoryIcons` in `electron/db/schema/enums.ts`, `CategoryIcon` its union; each key is a Lucide icon name
(lucide-react 1.71.0), 85 in all:

- Shopping and food: `tag`, `shopping-cart`, `shopping-basket`, `shopping-bag`, `store`, `utensils`, `coffee`,
  `pizza`, `wine`, `beer`, `apple`, `receipt`.
- Home and bills: `house`, `sofa`, `lamp`, `wrench`, `hammer`, `zap`, `droplet`, `flame`, `wifi`, `smartphone`,
  `tv`, `laptop`, `headphones`, `gamepad-2`, `code`, `cloud`.
- Personal and health: `scissors`, `shirt`, `glasses`, `gem`, `heart-pulse`, `pill`, `stethoscope`, `baby`, `dog`,
  `cat`, `paw-print`, `flower-2`, `sprout`.
- Transport and travel: `car`, `fuel`, `bus`, `train-front`, `plane`, `bike`, `map-pin`, `hotel`, `tent`,
  `tree-palm`, `luggage`, `truck`, `package`.
- Learning and leisure: `graduation-cap`, `book-open`, `dumbbell`, `trophy`, `music`, `film`, `ticket`, `drama`,
  `party-popper`, `gift`, `heart`, `hand-heart`, `church`, `sparkles`, `star`.
- Work and money: `briefcase`, `building-2`, `landmark`, `piggy-bank`, `wallet`, `credit-card`, `banknote`, `coins`,
  `chart-line`, `percent`, `hand-coins`, `circle-dollar-sign`, `shield`, `umbrella`, `folder`, `circle-help`.

## Data model

Changed tables `categories` and `income_categories`:

| column | type | notes                     |
| ------ | ---- | ------------------------- |
| icon   | TEXT | not null, default `'tag'` |

Migration `0028_<generated>.sql`: adds `icon` to both tables; stored rows, Unknown included, get `tag`.

Seed `electron/db/seed/categories.csv` gains an `icon` column: Groceries `shopping-cart`, Dining Out `utensils`,
Bills `receipt`, Household `house`, Services `wrench`, Healthcare `heart-pulse`, Clothing `shirt`, Electronics
`smartphone`, Software `code`, Sport `dumbbell`, Projects `briefcase`, Education `graduation-cap`, Transportation
`bus`, Vacation `tree-palm`, Gifts `gift`, Charity `hand-heart`, Entertainment `ticket`, Relocation `truck`.

## Module shape

Lives under the existing categories and income-categories domains; no new domain.

- `electron/db/schema/enums.ts` — `categoryIcons`, `CategoryIcon`, `defaultCategoryIcon`.
- `electron/db/schema/categories.ts`, `incomeCategories.ts` — the column.
- `electron/services/core/fields.ts` — `EnumField` takes an optional text of what its error says is expected, for a
  list too long to name; `ForeignIdField.withIcon`.
- `electron/services/core/foreign-fields.ts` — adds `<name>_icon` in `list`, as for the color.
- `electron/services/categories.ts` — `categoryIconField()`, an `EnumField` over `categoryIcons` that expects "one of
  the category icons" and defaults to `tag`; `income-categories.ts` uses it too.
- `electron/services/expenses.ts`, `incomes.ts` — `.withIcon('icon')` on `category_id`.
- `src/pages/shared/category-icons.ts` — `categoryIconChoices`: every key with its Lucide component and a name
  (`shopping-cart` → "Shopping cart", `tree-palm` → "Palm tree"), from a `Record<CategoryIcon, [LucideIcon, string]>`
  so a key added to the backend list without an icon fails to compile; `categoryIcon(value)` gives the choice of a
  value, none for `null`.
- `src/pages/shared/CategoryIconCell.tsx` — the icon of the Icon column, in the category color and named by its name.
- `src/components/base/IconField.tsx` — a form field, generic over the value: a 34px bordered button showing the
  chosen icon; it opens a popover with a search field (matches the label) and a grid of 8 icon buttons, each with its
  label in a tooltip and as its accessible name; the chosen one is marked, and picking one closes the popover. It
  takes the choices as props and knows nothing of categories. Added to the gallery.
- `src/components/data/table-cells.tsx` — a badge with both a color and an icon shows the icon in the color, 16px,
  in place of the dot; a badge with a color and no icon keeps the dot; a grey badge keeps its `text-muted` icon.
- `src/pages/CategoriesPage.tsx`, `IncomeCategoriesPage.tsx` — an Icon column after Color (the icon in the category
  color), the Icon field in Add / Edit after Color, Icon in Bulk Update, and an optional `icon` import column.
- `src/pages/ExpensesPage.tsx`, `IncomesPage.tsx` — the Category badge takes `category_icon`.
- `docs/categories.md`, `docs/income-categories.md`, `docs/expenses.md`, `docs/incomes.md`,
  `docs/design/user-interface.md` — the rules above.

Reports, chart legends, and the category dropdowns and filters keep the dot.

## Architecture map

None.

## Boundaries

- `components/` knows nothing about the app (src/README.md): `IconField` and the badge take icon components as props;
  the key-to-component map lives in `pages/shared`, which imports `CategoryIcon` with `import type` only.
- Fields only describe a value (electron/README.md): `withIcon` is a description, and `ForeignFields` does the lookup
  next to the color.
- User-editable default data ships as a seed (electron/README.md): the seed icons go into `categories.csv`, not the
  migration; `npm run test:seed` covers the new column.
