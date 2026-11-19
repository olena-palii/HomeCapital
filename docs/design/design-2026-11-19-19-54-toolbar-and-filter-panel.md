# Design: Toolbar and filter panel

Status: Approved (2026-11-19)

## Problem

Every data page shows a toolbar above its table: Filters, Columns, and Search, a filter panel under it, and a selection bar in its place while rows are selected ([user-interface.md 4.1](user-interface.md#toolbar): Toolbar, Selection Bar, Filter Panel). The rules that tie them together (the bar replaces the toolbar, the panel hides and comes back, the height never changes) are the same on every page, so they are built once in one component that pages fill with their own state and filters.

## Public interface

### `DataToolbar` (`src/components/data/`)

Controlled like `DataTable`: the page keeps the search, the hidden columns, the filters, and the selection. The only state of its own is whether the filter panel is open, and the search text typed but not yet sent.

```ts
export type DataToolbarProps<TRow> = {
  toolbar: {
    /** The search sent to the page; the field shows what is typed at once. */
    search: string;
    /** Called 300 ms after the last keystroke, at once on clear. */
    onSearchChange: (search: string) => void;
    /** The Columns dropdown; without it, no dropdown. */
    columns?: {
      /** The same columns as the table's; options are their ids and headers. */
      all: Column<TRow>[];
      /** Ids of the columns not shown, the same list as `DataTable.hidden`. */
      hidden: string[];
      onChange: (hidden: string[]) => void;
    };
    /** The Filters button and the filter panel; without it, neither. */
    filters?: {
      /** The groups of the panel, usually `FilterGroup`s. */
      content: ReactNode;
      /** True while any filter differs from its default: the dot on Filters and the Reset link. */
      changed: boolean;
      onReset: () => void;
    };
    /** The page's own controls on the right, such as Sync rates. */
    actions?: ReactNode;
  };
  /** The selection bar; without it, the toolbar is always shown. */
  selectionToolbar?: {
    /** The same selection and total as the table's. */
    selection: Selection;
    total: number;
    onChange: (selection: Selection) => void;
    /** On the right, such as Update and Delete. */
    actions?: ReactNode;
  };
};

export function DataToolbar<TRow>(props: DataToolbarProps<TRow>): JSX.Element;

export type FilterGroupProps = { title: string; children: ReactNode };
/** One filter of the panel: its title in Label style, 8px above its control; `role="group"` named by the title. */
export function FilterGroup(props: FilterGroupProps): JSX.Element;
```

Behavior:

- **Which bar.** The selected count is `selection.all ? total - except.length : ids.length`. While it is above 0, the selection bar is shown in place of the toolbar; otherwise the toolbar is. An open filter panel stays under either. Both are one 34px row in the same place, so the table below never moves.
- **Toolbar row.** Filters, Columns, Search on the left, 8px apart; `actions` on the right (`ml-auto`). Filters, Columns, and the actions keep their width; Search is 320px and shrinks first, down to 112px.
- **Filters button.** Secondary `Button` of toolbar height with `Filter`, the text, and `ChevronDown` (collapsed) or `ChevronUp` (expanded); `aria-expanded`, `aria-controls` the panel. A click toggles the panel, collapsed at first. While `changed`, an `accent` dot sits on the `Filter` icon and the accessible name is "Filters, changed".
- **Columns.** `MultiSelect` with placeholder "Columns" and all label "All columns". Its value is every column id not in `hidden`; a change sends back the ids left unticked. Every column can be unticked.
- **Search.** `SearchField` (below).
- **Filter panel.** Under the toolbar or the selection bar, 12px below it, while open: `surface-muted`, `border` border, Large radius, 12px padding at the top and 16px on the other sides. A title row as high as its title: "Filters" (Label, `text`) on the left; Reset (`TextButton`, only while `changed`, calls `onReset`) and a close button (`X`, tooltip "Close filters", 28px, `text-faint` icon that turns `text` on hover, no background, like the dialog's X) on the right, 8px apart, the 28px close button standing out of the row evenly. `content` 12px below, in a wrapping row, 32px between groups and 16px between rows. Close collapses the panel and moves keyboard focus to the first control of the row above. While rows are selected, `content` sits in a disabled `fieldset` and Reset is disabled, so every control in it is dimmed and does not react; close still works.
- **Selection bar.** No background of its own; the count starts 17px from the left edge, in line with the table's checkboxes and the panel title: "N selected" (Label, `heading`, `formatNumber`), then Clear selection (`TextButton`), and `actions` on the right. Clear selection calls `onChange({ all: false, ids: [] })` and moves keyboard focus to the first control of the toolbar that comes back.

### `SearchField` (`src/components/base/`)

```ts
export type SearchFieldProps = {
  value: string;
  /** 300 ms after the last keystroke; at once when cleared. */
  onChange: (value: string) => void;
  /** Layout only. */
  className?: string;
};
export function SearchField(props: SearchFieldProps): JSX.Element;
```

- A text field of the dropdown height (34px), accessible name "Search", `Search` icon (16px, `text-faint`) inside on the left, placeholder "Search...".
- Typing shows the text at once and calls `onChange` once, 300 ms after the last keystroke. A new `value` from the page replaces the text.
- While it has text: an `X` button at the right end (`text-faint`, `text` on hover, tooltip and name "Clear search"). It and Esc empty the field and call `onChange('')` at once, dropping a pending call, and keep the focus in the field.

### `TextButton` (`src/components/base/`)

```ts
export type TextButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;
export function TextButton(props: TextButtonProps): JSX.Element;
```

A `<button>` that looks like a link: Label style, `accent`, `accent-strong` on hover, no underline, focus ring.

### `Button` (changed)

New prop `toolbar?: boolean`: a fixed height of 34px instead of 8px vertical padding, so buttons with and without a border are as high as the fields beside them (Filters, Sync rates, Update, Delete). The width rules stay.

New variant `success`: `success` with `on-primary` text, `success-text` on hover, like a success status badge (Sync rates).

### `MultiSelect` (changed)

The list keeps the room of a scroll bar (`scrollbar-gutter: stable`), so in browsers that put the scroll bar inside the list (Firefox, Safari) a long list does not squeeze its option names.

## Data model

None.

## Module shape

- `src/components/base/SearchField.tsx`, `TextButton.tsx`; `Button.tsx` gets `toolbar` and `success`; `MultiSelect.tsx` keeps the room of a scroll bar. Exported from `base/index.ts`.
- `src/components/data/DataToolbar.tsx` with `FilterGroup`; the filter panel and the selection bar are its own parts in the same folder. Exported from `data/index.ts`.
- `src/gallery/TableExamples.tsx`: the working table gets the toolbar above it.
  - Search over date, currency, category, and description; filters Mandatory and Regular (`ToggleGroup` All / Yes / No) and Currency (multiple choice); Columns.
  - Any change of the search or a filter clears the selection and returns to page 1.
  - Update and Delete show "Update: N" or "Delete: N" next to the table; the "N selected" line above the table goes, the selection bar shows it.
  - A second example without filters and selection, with a "Sync rates" success button on the right.

No new folder.

## Boundaries

- [src/README.md](../../src/README.md): `components/` take only props, no `window.api`; `components/data` is built from `components/base`, so `DataToolbar` uses `Button`, `MultiSelect`, `SearchField`, and `TextButton` and no Radix directly; colors through role classes; the count through `formatNumber`; every new component and state in the gallery in the same commit.
- `DataToolbar` and `DataTable` share `Column` and `Selection`; the count follows the same `Selection` rules as `selection.ts`.
- Clearing the selection on a search, filter, or year change, page 1, and refreshing after record changes are the page's (Release 3); the gallery does them in memory.
