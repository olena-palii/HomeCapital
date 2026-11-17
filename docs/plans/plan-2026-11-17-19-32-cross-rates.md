# Plan: Cross rates

Status: Approved (2026-11-17)

## Reference

[design-2026-11-17-19-32-cross-rates.md](../design/design-2026-11-17-19-32-cross-rates.md)

## Behaviors to test

Expenses from `newExpenseServices()` (defaults `EUR`, `USD`, `UAH`, `CZK`), checked by their converted amount and `rate_match` in `expenses.list({ currency })` (`tests/unit/expenses/expenses.conversion.test.ts`).

Lookup:

1. an expense in a pair without any rate converts through another default currency and is marked `cross` (tracer: one row, direct steps).
2. a cross step may use the inverse rate and the rate of the closest date.
3. the first default currency in default order with both steps is used; `from` and `to` are never candidates.
4. a pair with only a rate of another date uses it as `nearest`, not a cross rate.
5. without any candidate with both steps the amount stays `missing`.
6. many rows at once (bulk lookup) convert through a cross rate the same way.

Totals and background:

7. a `cross` amount counts in the total, and only `missing` ones count as unconverted (`tests/unit/expenses/expenses.totals.test.ts`).
8. a `cross` amount asks for the direct rate in the background (`expenses.conversion.test.ts`, background refinement).

Rate changes:

9. adding a rate of a step pair turns a `missing` amount into `cross`.
10. changing a step rate updates the `cross` amount.
11. storing the direct rate turns a `cross` amount into `exact`.
12. deleting a step rate turns a `cross` amount into `missing` or another cross.

Default currency changes:

13. a currency that becomes default can serve as a step: a `missing` amount becomes `cross`.
14. a currency that stops being default is no longer a step: the amount is converted through the next candidate or becomes `missing`.
15. moving a default currency changes which candidate comes first.

## Also in this commit

- `npm run db:generate` reports no changes.
- Docs: `docs/rates.md` stored-rate rules, `docs/expenses.md` "Shared concept: converted amount", and the roadmap item in `docs/design/user-interface.md` checked.

## Out of scope

- Cross rates in `getRate`.
- The cross-rate mark in the interface: Release 4.
