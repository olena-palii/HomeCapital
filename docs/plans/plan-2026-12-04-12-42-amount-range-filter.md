# Plan: Amount Range Filter

Status: Approved (2026-12-04)

## Reference

[design-2026-12-04-12-42-amount-range-filter.md](../design/design-2026-12-04-12-42-amount-range-filter.md)

## Behaviors to test

1. amount_range keeps the expenses whose original amount is between from and to, both included →
   tests/unit/expenses/expenses.list.test.ts
2. amount_range with only from, or only to, limits on that side only → tests/unit/expenses/expenses.list.test.ts
3. amount_range with from greater than to keeps no expense → tests/unit/expenses/expenses.list.test.ts
4. amount_range compares the original amount, not the converted one, when listed in a currency →
   tests/unit/expenses/expenses.list.test.ts
5. a refund matches amount_range by its amount without the minus, and together with refund keeps only the refunds in
   range → tests/unit/refunds/refunds.sign.test.ts
6. amount_range keeps a transfer whose sent amount or received amount is in it; a one-sided transfer is compared by
   its side → tests/unit/transfers/transfers.list.test.ts
7. with has, amount_range compares only that side → tests/unit/transfers/transfers.list.test.ts
8. the typed bounds become an AmountRange of numbers; an empty field or "." gives no bound, and two empty fields give
   none → tests/unit/renderer/amount-range.test.ts
9. the Original Amount filter stands before Original Currency, sends amount_range, shows its changed dot, and Reset
   empties it → tests/component/pages/ExpensesPage.test.tsx
10. the Amount filter stands before Currency and sends amount_range → tests/component/pages/TransfersPage.test.tsx

## Out of scope

- Filtering by the converted amount.
- Swapping bounds typed in the wrong order.
- An amount filter on report pages, Rates, Stock Prices, or Fees.
