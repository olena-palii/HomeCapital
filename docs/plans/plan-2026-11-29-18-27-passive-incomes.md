Status: Approved (2026-11-29)

# Plan — Passive Incomes

Status: Approved (2026-11-29)

## Reference

[design-2026-11-29-18-27-passive-incomes.md](../design/design-2026-11-29-18-27-passive-incomes.md)

## Behaviors to test

1. an income created without passive takes the passive of its category → tests/unit/incomes/incomes.fields.test.ts
2. an income created with passive keeps its own value, whatever its category has → tests/unit/incomes/incomes.fields.test.ts
3. changing the passive of a category, or the category of an income, leaves stored incomes as they are → tests/unit/incomes/incomes.fields.test.ts
4. a new income category is not passive, and create and update set passive → tests/unit/income-categories/income-categories.crud.test.ts
5. Unknown is not passive and its passive cannot be changed → tests/unit/income-categories/income-categories.crud.test.ts
6. batch update changes the passive and the color of the selected income categories → tests/unit/income-categories/income-categories.crud.test.ts
7. import reads Passive of income categories; a blank cell is not passive → tests/unit/income-categories/income-categories.crud.test.ts
8. the passive filter limits incomes to passive ones, or to the others → tests/unit/incomes/incomes.fields.test.ts
9. batch update sets passive on the selected incomes; setting only the category keeps each one's passive → tests/unit/incomes/incomes.fields.test.ts
10. an import row with a blank or missing passive takes the passive of its category, and a filled one keeps its own → tests/unit/incomes/incomes.fields.test.ts
11. an export of incomes with the column passive can be imported back with the same passive → tests/unit/incomes/incomes.export.test.ts
12. a linked reversal mirrors passive from its income (add to the line of each table's own values) → tests/unit/refunds/refunds.mirror.test.ts
13. the Income Categories page shows a Passive column and filter; Add / Edit and Bulk Update have Passive → tests/component/pages/IncomeCategoriesPage.test.tsx
14. the Incomes page shows a Passive column and filter, and Bulk Update offers Passive → tests/component/pages/IncomesPage.test.tsx
15. choosing a category in Add / Edit of an income fills Passive from it, and Save sends it → tests/component/pages/IncomesPage.test.tsx
16. the import wizard of incomes offers Passive among the optional columns → tests/component/pages/IncomesPage.test.tsx

## Out of scope

- The report of passive incomes together with dividends.
- A passive flag on dividends: they are always passive.
- Built-in or seeded Interest and Cashback categories: they are user categories with Passive on.
