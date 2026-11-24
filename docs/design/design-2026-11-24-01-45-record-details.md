# Design: Record Details

Status: Approved (2026-11-24)

## Problem

An institution, an account, or a category that other records point at cannot be deleted, and the user has no place to
see which records those are. The user needs to open a record and see its details and its related records, and to go
from there to those records.

## Public interface

Behavior rules are in [accounts.md](../accounts.md), [institutions.md](../institutions.md),
[categories.md](../categories.md), and [income-categories.md](../income-categories.md).

### Relations

`AccountService`, `InstitutionService`, `CategoryService`, and `IncomeCategoryService` get one method:

- `relations(id): Relation[]`: the records that point at the row, one entry per table that has any, A→Z by
  table; an empty list when nothing points at it or the row does not exist.

`Relation = { table: RelationTable; count: number; currencies: string[] }`. `currencies` are the original currencies
of the records, A→Z; empty for a table without a currency.

| Row             | `table`     | Records counted             | `currencies`        |
| --------------- | ----------- | --------------------------- | ------------------- |
| account         | `balances`  | balances of the account     | original currencies |
| institution     | `accounts`  | accounts of the institution | none                |
| institution     | `dividends` | dividends of the broker     | original currencies |
| category        | `expenses`  | expenses of the category    | original currencies |
| income category | `incomes`   | incomes of the category     | original currencies |

Records of every year are counted, the same records that keep the row from being deleted.

### Delete messages

- Institutions: `Institutions with related records cannot be deleted.`
- Accounts: `Accounts with related records cannot be deleted.`

### IPC

`window.api.accounts`, `institutions`, `categories`, and `incomeCategories` each get `relations`.

### Pages

- Every data page has a details panel; `DataPageConfig.details` holds only what a page does differently: the title
  when it is not the record name and "Details" (`Category Details` for both category pages), the relations, and
  the order. Pages with relations: Accounts, Banks & Brokers, Expense Categories, and Income Categories; the
  panel of another page has no Related Records. Currencies, which is not a `DataPage`, has no panel.
- A row takes the keyboard focus: Tab stops at it, and Enter or Space opens its panel. Up and Down move the focus
  between rows, and with a panel open they show the previous or the next row in it; Left and Right then open the page
  before or after with its first record in the panel. The Edit and Delete buttons
  of a row show their names as tooltips.
- A click on a row opens the panel for that row at once. A click that ends a text selection, or on the checkbox or
  the buttons of the row, does not. A double-click opens nothing: a row is edited by its Edit button or the Edit
  button of the panel. The row of the open panel is highlighted.
- The panel lies over the right side of the working area, 400px wide, less in a narrow window and 360px at least, from the header to the bottom of the window,
  with a `border` line on its left and a shadow. The page under it keeps its width and is not dimmed, the pagination row ends left of the panel, and the part
  of the table left of the panel still takes clicks. A click on another row shows that row; X or Esc closes it;
  leaving the page closes it.
- Panel content, top to bottom:
  - Title in `heading` style and the close button of a dialog (`CloseButton`, shared by every X of the app).
  - A `border` line across the panel.
  - Details: every column of the table, hidden ones too, as a name in `text-muted` and the value, by the rules of
    user-interface.md 4.1 Details Panel: the fields and order of the Add / Edit dialog, full names, words after a
    lone icon, an em dash for an empty value, the fonts of the table for dates and numbers, and the original amount and currency of a money record under the names
    Original Amount and Original Currency. The order and the fields a record has come from the dialog fields of
    the page: a column shows the field named by its id, its id with `_id`, its `sortBy`, or its `original`. A column
    sets what differs from its cell (`Column.detail`, `Column.detailLabel`), and a page sets another order
    (`details.order`).
  - An **Edit** button (secondary), which opens the Edit dialog of the row, and a **Delete** button (danger), which
    asks to delete the row as its Delete button in the table does.
  - A `border` line across the panel, then relations under the heading **Related Records**: one link per relation, such as `13 balances (UAH, USD)`,
    `2 accounts`, `5 dividends (USD)`, `1 expense (EUR)`. Without relations: `No relations` in `text-faint`.
- A click on a relation opens the page of those records with the filter of the row applied and the filter panel
  open, and switches the header year to All when the page follows the year:

  | Relation    | Page      | Filter                        |
  | ----------- | --------- | ----------------------------- |
  | `balances`  | Balances  | Accounts: the account         |
  | `accounts`  | Accounts  | Institutions: the institution |
  | `dividends` | Dividends | Brokers: the broker           |
  | `expenses`  | Expenses  | Categories: the category      |
  | `incomes`   | Incomes   | Categories: the category      |

- Opening a page with filters is one mechanism for every data page: `App` keeps the page and its initial filters, and
  the page passes them to `DataPage` (`initialFilters`). The links of the Expenses report use the same mechanism and
  keep their Back button.
- A page opened by a relation link shows a Back button to the page the link was on ("Back to Accounts"). That page
  stays mounted, hidden, while the button is shown, so Back shows it as it was left, with its panel, its scroll
  position, and the year of the header. A write on the opened page or a page opened from the menu removes the
  button and unmounts the kept page. Only the page of the last link is kept.
- After a write on the page (edit, delete, import) the open panel reloads its row and relations; when the row is gone
  the panel closes.

## Data model

No change.

## Module shape

```
electron/
  services/core/service.ts            # relations of a row, from the tables that point at it
  services/accounts.ts, institutions.ts, core/categories.ts   # which tables, delete messages
  ipc/contract.ts                     # relations
src/
  components/data/DetailsPanel.tsx    # new: the panel frame, details, relations
  components/data/DataTable.tsx       # row click, highlighted row
  components/data/types.ts            # DataPageConfig.details
  pages/data/DataPage.tsx             # panel over the table, reload after a write
  pages/data/relations.ts             # new: relation names and the page and filter each leads to
  pages/AccountsPage.tsx, InstitutionsPage.tsx, CategoriesPage.tsx, IncomeCategoriesPage.tsx
  components/base/CloseButton.tsx     # new: the X of dialogs, panels, filters, and the selection bar
  App.tsx                             # initial filters for every data page, year All, the kept page and Back
  gallery/                            # the panel
```

No new domain folder.

## Boundaries

- [electron/README.md](../../electron/README.md): a service counts related records through the services wired in
  `createServices`, the same sources its delete check uses.
- [src/README.md](../../src/README.md): pages are described by a `DataPageConfig`; the panel is a data component shown
  in the gallery.
- user-interface.md: 4.1 Data Page (row click, details panel), 4.4 Deletion (messages), and the cards of the four
  pages.
