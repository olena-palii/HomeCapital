Status: Approved (2026-11-29)

# Plan — Withholding Commissions

Status: Approved (2026-11-29)

## Reference

[design-2026-11-29-21-15-withholding-commissions.md](../design/design-2026-11-29-21-15-withholding-commissions.md)

## Behaviors to test

1. a commission is a withholding commission unless it says not; the list filters by it →
   tests/unit/commissions/commissions.withheld.test.ts
2. import reads withheld as yes or no, blank and missing as yes; export writes Yes or No and is imported back as is →
   tests/unit/commissions/commissions.withheld.test.ts
3. only a withholding commission is linked to a record: from the commission, from the record, and in create and
   update → tests/unit/commissions/commissions.withheld.test.ts
4. a commission that stops being a withholding commission loses its record, also in a bulk update, and its linked
   refunds follow → tests/unit/commissions/commissions.withheld.test.ts
5. the candidates of a record are withholding commissions only, with and without a search, and a commission that is
   not withholding has no candidate records → tests/unit/commissions/commissions.withheld.test.ts
6. the Linked and Unlinked filters leave out the commissions that are not withholding →
   tests/unit/commissions/commissions.withheld.test.ts
7. an External commission is a withholding commission whatever was sent, added, changed, bulk updated, or imported,
   and one that stops being External stays one → tests/unit/commissions/commissions.withheld.test.ts
8. a linked refund mirrors withheld of its commission, and an External refund keeps its own →
   tests/unit/refunds/refunds.mirror.test.ts
9. Add has Withholding Commission after Investment, checked, and Save sends it →
   tests/component/pages/CommissionsPage.test.tsx
10. picking External checks Withholding Commission and disables it; picking an account enables it and leaves it
    checked → tests/component/pages/CommissionsPage.test.tsx
11. a commission that is not withholding has no Linked or Unlinked and no For section →
    tests/component/pages/CommissionsPage.test.tsx
12. the Withheld column, the details, and the Withheld filter show and send withheld →
    tests/component/pages/CommissionsPage.test.tsx

The move of the withholding rules into `WithheldFeeService` is a refactor: `tests/unit/taxes/taxes.withheld.test.ts`
and the rest of the tax suites stay green and gain no test.

Also in this change, without a test of their own: the migration, the seed check (`npm run test:seed`), `withheld`
in the all-data folder (owned by the export columns), `docs/commissions.md`, `docs/fees.md`, the architecture map,
and the changelog.

## Out of scope

- The report of what holding an account and acting on it costs.
- Any change to reports, balances, or the fees and percent of a record.
- Rules that tie withholding to the type of a commission.
