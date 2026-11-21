# Design: Expenses page

Status: Approved (2026-11-21)

## Problem

Data → Expenses is still a placeholder. It is the first page that depends on the header's year and currency, and is built on the data page context ([design-2026-11-21-03-51-data-page-context.md](design-2026-11-21-03-51-data-page-context.md)) with the card of [user-interface.md 5.1](user-interface.md#51-expenses).

## Public interface

### `ExpensesPage` (`src/pages/ExpensesPage.tsx`)

```tsx
/** Data → Expenses (user-interface.md 5.1). */
export function ExpensesPage(props: { scope: DataScope; onOpenCurrencies: () => void; onWrite: () => void }): ReactNode;
```

`App`'s `Page` gets the whole `selection` and `open`. For `data/expenses` with a data year it renders:

```tsx
<ExpensesPage
  scope={{ year: selection.year.year, currency: selection.currency }}
  onOpenCurrencies={() => open('data/currencies')}
  onWrite={selection.reloadYears}
/>
```

Categories and the placeholders are unchanged.

### The config

`DataPageConfig<ExpenseRow, ExpenseFilter, ExpenseValues, ExpenseListPage, ExpenseQuery, ExpenseChoices>`, where the row, the answer (with `summary`), and the query are the types of `Api['expenses']['list']`; built once when the page opens (`useMemo`), so Today of Add and Bulk Update is the day the page was opened.

```ts
/** The panel's filters; Select and MultiSelect take strings. */
type ExpenseFilter = {
  month: 'all' | '1' | ... | '12';
  category_id: string[];
  mandatory: 'all' | 'yes' | 'no';
  regular: 'all' | 'yes' | 'no';
  original_currency: string[];
};

/** The Add / Edit values: the amount as typed, the category as a Select value. */
type ExpenseValues = {
  date: string;
  original_amount: string;
  original_currency: string;
  category_id: string;
  mandatory: boolean;
  regular: boolean;
  description: string;
};

type ExpenseChoices = {
  /** Every category, A→Z: the Categories filter, the Category field and its flags. */
  categories: CategoryDto[];
  /** The original currencies of every expense: the Original Currency filter. */
  originalCurrencies: string[];
  /** Every currency, the default ones first in default order, then A→Z: the Currency field. */
  currencies: string[];
};
```

- `query(filters, scope)`: the year, or the month of the year, as `date_from` / `date_to` (nothing for All); `category_id` as numbers; `currency: scope.currency`; the other filters as they are.
- `filters.forYear`: All sets `month` to `'all'`. Months is shown only for a selected year (5.1: "Hidden when the year is All").
- Columns: Date (`date`), Amount (`amount`), Currency (`text`), Original Amount (`amount`), Original Currency (`text`), Category (`{ id: 'category', kind: 'badge', sortBy: 'category_id' }`, at least 160px like every badge column), Mandatory and Regular (`flag`), Description (`longText`); all sortable. Default sort: Date descending.
- `total: { label: 'Total expenses' }`, `fileName: 'expenses'`, `recordName: 'expense'`, `rowName`: the date, the original amount and currency.
- Fields: Date (`DateField`, Today), Amount (`AmountInput`, empty) and Currency (`Select` of `choices.currencies`, EUR) in one `FormRow`; Category (`Select` of `choices.categories`, "Select category..."); Mandatory and Regular (`Checkbox`) in one `FormRow`; Description (`TextArea`, "Enter description..."). Choosing a category calls `setValues({ category_id, mandatory, regular })` with that category's flags.
- `valuesOf(row)`: the row's values, the amount as `String(row.original_amount)`, the category id as a string, a missing description as `''`.
- `create`, `update`, and `batchUpdate` send `toInput(values)`: the amount as a number, the category id as a number, an empty amount or category as `null` (the backend answers "is required"), an empty description as `null`.
- Bulk fields: Date (Today), Currency (EUR), Category (`(choices) => String(choices.categories?.[0]?.id ?? '')`), Mandatory, Regular, Description; independent of each other.
- Import: required `date`, `original_amount`, `original_currency`, `category_id`; optional `description`, `mandatory`, `regular`. `labels`: Original Amount, Original Currency. `aliases`: `original_amount: ['Amount']`, `original_currency: ['Currency']`.

### `FormField.row` (`src/components/data/form.ts`)

```ts
/** Fields next to each other with the same `row` share one row of the Add / Edit dialog; Bulk Update ignores it. */
row?: string;
```

`RecordDialog` puts each run of neighbouring fields with the same `row` in one `FormRow`; Expenses gives `row: 'amount'` to Amount and Currency and `row: 'flags'` to Mandatory and Regular.

### Backend

`ExpenseService`: `description: new StringField('description', 500).nullable()`. A longer description fails with "Description must be 500 characters or less".

## Data model

No changes.

## Module shape

```
src/
  App.tsx                      # Page gets selection and open; data/expenses -> ExpensesPage with its scope
  pages/ExpensesPage.tsx       # the config, query, toInput, valuesOf
  components/data/form.ts      # FormField.row
  components/data/RecordDialog.tsx
  gallery/RecordDialogExamples.tsx  # two fields in one row
electron/services/expenses.ts  # description up to 500
docs/design/user-interface.md  # 5.1: Months hidden, Currency options, import aliases
```

Tests:

- `tests/component/pages/ExpensesPage.test.tsx`: new, through `installFakeApi`.
- `tests/component/layout/App.test.tsx`: Expenses opens with the header's year and currency.
- `tests/component/data/RecordDialog.test.tsx`: fields of one row.
- `tests/unit/expenses/`: the description limit.

## Boundaries

- [src/README.md](../../src/README.md): `pages/ExpensesPage.tsx` knows the app and calls `window.api` in its config; `components/` gets only form rows, added to the gallery in the same commit.
- [electron/README.md](../../electron/README.md): the limit is a field rule in the service; no schema change.
- user-interface.md 5.1:
  - Months: "Hidden when the year is All" in place of "Disabled when the year is All".
  - Currency: "Every currency, the default currencies first in default order, then A→Z" in place of "EUR / USD / UAH / CZK".
  - Import: "A file from another app with only Amount and Currency columns maps them to Original Amount and Original Currency."
