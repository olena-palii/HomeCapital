# Plan: Original amounts toggle

Status: Approved (2026-11-21)

## Reference

[design-2026-11-21-18-30-original-amounts.md](../design/design-2026-11-21-18-30-original-amounts.md)

## Behaviors to test

App, `tests/component/layout/App.test.tsx`:

1. on Data → Expenses, clicking "Convert to EUR" in the header shows the original amounts and currencies in the Amount and Ccy columns.
2. the toggle is right after the Currency dropdown, pressed when the app opens, and its name follows the header currency ("Convert to UAH").
3. the toggle is shown on every page, also on Categories and report pages, and can be switched there.
4. a state switched on another page is the one Expenses opens with.

`BorderedIconButton`, `tests/component/base/IconButton.test.tsx`:

5. with `pressed` it is a toggle (`aria-pressed`), `primary` with `on-primary` while pressed and `surface` with `text` while not; without `pressed` it has no `aria-pressed`.

`DataPage`, `tests/component/pages/DataPage.test.tsx` (a test config with a column with `original`):

6. with `converted: false` a column with `original` shows the row's original field, also for a row its `value` leaves empty.
7. with `converted: false` clicking that column's header sends `original.id` to `list`.
8. switching the toggle sends no `list` request and keeps the rows, their order, the selection, and the page; a column sorted by the other field shows no arrow, and switching back shows it again.
9. with the arrow hidden, clicking the header sorts by the shown field ascending.
10. with `converted: false` Export writes `original.id` headed `original.header`; with `converted: true` it writes the column headed `exportHeader`.
11. the table headers, the column widths, and the Columns dropdown are the same in both states.
12. the total block shows the converted total in both states.

Expenses, `tests/component/pages/ExpensesPage.test.tsx`:

13. the table has Amount and Ccy and no Original Amount / Original Currency columns; Columns lists Amount and Currency.
14. with original amounts an unconverted expense shows its amount and currency.
15. Export with converted amounts heads Converted Amount and Converted Currency; with original amounts Original Amount and Original Currency.
16. the import wizard leaves Converted Amount and Converted Currency as "Do not import".

Gallery, `tests/component/gallery.test.tsx`:

17. Buttons shows a bordered icon button pressed and not pressed.

Spec:

18. user-interface.md 2, 3.2, 4.1, 4.6, 5.1, and the roadmap item "Original amounts toggle" in Release 4 (no test; doc change in the same commit).

## Out of scope

- Keeping the toggle after the app closes.
- The other converted pages (Incomes, Taxes, Commissions, Dividends); they use `Column.original` when they are built.
- Report pages: the toggle does not change them.
