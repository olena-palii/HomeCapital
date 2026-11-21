# Design: Total block

Status: Approved (2026-11-19)

## Problem

Every data page with converted amounts shows, between its title and its toolbar, the total of all matching records in the header currency, their count, and a warning when some of them could not be converted ([user-interface.md Total](user-interface.md#total), [Unconverted Amounts](user-interface.md#unconverted-amounts)). The look and the texts are the same on every such page, so they are built once in one component that pages fill from the `summary` of their list.

## Public interface

### `TotalBlock` (`src/components/data/`)

Exported from `index.ts`. Only props; the page passes the numbers.

```ts
export type TotalBlockProps = {
  /** The label from the page card, such as "Total expenses". */
  label: string;
  /** Sum of all matching records in `currency`, not rounded (`ListSummary.totalAmount`). */
  amount: number;
  /** The currency selected in the header. */
  currency: string;
  /** Number of matching records (`ListResult.total`). */
  count: number;
  /** Number of matching records that could not be converted (`ListSummary.unconverted`). */
  unconverted: number;
  /** Called by a click on the warning icon; the page opens Data → Currencies. */
  onOpenCurrencies: () => void;
};

export function TotalBlock(props: TotalBlockProps): JSX.Element;

<TotalBlock label="Total expenses" amount={32919.92} currency="EUR" count={248} unconverted={3} onOpenCurrencies={openCurrencies} />;
```

Renders three lines:

| Line   | Text                                      | Style                          |
| ------ | ----------------------------------------- | ------------------------------ |
| Label  | `label`                                   | `font-caption text-text-muted` |
| Amount | `formatAmount(amount)` + ` ` + `currency` | `font-title text-heading`      |
| Scope  | `countOf(count, 'matching record')`       | `font-caption text-text-muted` |

```
Total expenses
32,919.92 EUR ⚠
248 matching records
```

- Nothing matching: `0.00 EUR` and "0 matching records". The page passes the same zeros before its first list arrives; later reloads keep the previous values until the new ones come.
- While `unconverted > 0`, a `TriangleAlert` icon (`size-5`, `text-warning`) follows the amount on the same line, 8px apart, centered on it. Without unconverted records there is no icon.
- The icon is a `<button>` named by `message`, with `cursor-pointer` and the focus ring, in the Tab order. Clicking it calls `onOpenCurrencies`, like the sync indicator of the header.
- Hovering it shows a `Tooltip` of two lines: `message`, and "Click to open Currencies for details."
- `message`, with the noun and the verb agreeing with `unconverted`:

```ts
`${countOf(unconverted, 'record')} could not be converted to ${currency} and ${agree('is', unconverted)} not included in the total.`;
// 1: "1 record could not be converted to EUR and is not included in the total."
// 3: "3 records could not be converted to EUR and are not included in the total."
```

### `agree` (`src/format/formatters.ts`)

```ts
/**
 * Word in the form that agrees with a count, without the count: `is` / `are`, `record` / `records`.
 * @param word - the word in the singular.
 * @param count - the number it agrees with.
 */
export function agree(word: string, count: number): string;

agree('is', 1); // 'is'
agree('is', 3); // 'are'
agree('is', 0); // 'are'
```

`countOf` uses it for its noun.

### Gallery

Data tab, a **Total block** section after Sync badge, with "Total expenses" in EUR:

- 248 matching records, all converted.
- 1 matching record.
- 0 matching records (`0.00 EUR`).
- 1 unconverted record, with the warning.
- 3 unconverted records, with the warning.

## Data model

No changes.

## Module shape

```
src/
  components/data/
    TotalBlock.tsx           # new; exported from index.ts
  format/formatters.ts       # agree
  gallery/Gallery.tsx        # Total block in the Data tab
docs/design/user-interface.md  # 1.5: verbs agree with the count too
```

Tests:

- `tests/component/data/TotalBlock.test.tsx`: new.
- `tests/unit/renderer/formatters.test.ts`: `agree`.
- `tests/component/gallery.test.tsx`: the new section.

The page that shows the block, its call to `window.api`, and its place between the title and the toolbar come with the Expenses page.

## Boundaries

- [src/README.md](../../src/README.md):
  - `TotalBlock` in `components/data` takes only props and is built from `components/base` (`Tooltip`); it knows nothing about `window.api`, the header currency, the list, or the menu: the page passes `onOpenCurrencies`.
  - Values and texts only through `format/formatters.ts`: `formatAmount`, `countOf`, `agree`. `pluralize` stays imported only there.
  - Colors and text styles only through role classes and `font-*` utilities.
  - A new component is added to the gallery in the same commit.
- [user-interface.md 1.5](user-interface.md#15-texts-and-plurals) gains the rule that a verb next to a count agrees with it ("1 record is", "3 records are").
