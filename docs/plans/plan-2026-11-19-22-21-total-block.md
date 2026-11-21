# Plan: Total block

Status: Approved (2026-11-19)

## Reference

[design-2026-11-19-22-21-total-block.md](../design/design-2026-11-19-22-21-total-block.md)

## Behaviors to test

`TotalBlock`, `tests/component/data/TotalBlock.test.tsx`:

1. shows the label, the amount with its currency, and the count of matching records: "Total expenses", "32,919.92 EUR", "248 matching records".
2. one matching record reads "1 matching record".
3. nothing matching shows "0.00 EUR" and "0 matching records".
4. the label and the scope line are in Caption style, `text-muted`; the amount is in Title style, `heading`.
5. without unconverted records there is no warning icon.
6. with unconverted records a warning icon in the warning color follows the amount on its line.
7. the icon is a button named by the message, for 3 records: "3 records could not be converted to EUR and are not included in the total."
8. for 1 record the message reads "1 record could not be converted to EUR and is not included in the total.".
9. hovering the icon shows a tooltip of two lines: the message and "Click to open Currencies for details.".
10. the icon is in the Tab order, and clicking it calls onOpenCurrencies.
11. new props update the amount, the count, the currency, and the warning together: the icon appears and disappears with `unconverted`.

`agree`, `tests/unit/renderer/formatters.test.ts`:

12. returns `is` for 1 and `are` for 0 and 3.
13. returns the noun in the form that agrees with the count, without the count: `record` for 1, `records` for 2.

Gallery, `tests/component/gallery.test.tsx`:

14. the Data tab shows the Total block section after Sync badge with 248 records, 1 record, 0 records, 1 unconverted, and 3 unconverted.

Spec:

15. user-interface.md 1.5 states that a verb next to a count agrees with it (no test; doc change in the same commit).

## Out of scope

- The Expenses page: the list call to `window.api`, zeros before the first list, keeping previous values while reloading, and the place of the block between the title and the toolbar.
- Total blocks of the other converted pages (Incomes, Balances, Investments, Dividends, Taxes, Commissions).
