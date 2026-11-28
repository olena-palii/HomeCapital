# Plan: Refunds and Returns

Status: Approved (2026-11-28)

## Reference

[design-2026-11-28-16-45-refunds-and-returns.md](../design/design-2026-11-28-16-45-refunds-and-returns.md)

## Behaviors to test

### 1. Expenses of another table are gone

1. an expense added, updated, or bulk updated with the category Taxes or Commissions stays an expense, and an
   import of such rows adds expenses only → tests/unit/expenses/expenses.crud.test.ts
2. a category has no target: `create`, `update`, `list`, and `export` neither take nor give it, and a file with a
   `target` column is imported with the column ignored → tests/unit/categories/categories.crud.test.ts
3. the seed has no Taxes and no Commissions category → tests/unit/seed/seed.test.ts
4. the Categories page has no Target column, field, or filter → tests/component/pages/CategoriesPage.test.tsx
5. the Expenses page saves an expense of any category without asking to move it →
   tests/component/pages/ExpensesPage.test.tsx

The tests of the move (`tests/unit/expenses/expenses.target.test.ts` and their page and wizard counterparts) are
removed with it.

### 2. The sign

Done for Taxes: the signed amount, the summary, the filter, sorting, search, export, import, duplicates, the round
trip of all data, a refund among the fees of a record, and Invert of the wizard
(tests/unit/taxes/taxes.returns.test.ts and the files the earlier commit touched). The filter is renamed to
`refund` there.

6. an expense, an income, a dividend, and a commission take a negative amount and list it with a negative converted
   amount, and `refund` filters each; a transfer and an investment reject one →
   tests/unit/refunds/refunds.sign.test.ts
7. the taxes expected from a reversal of an income are negative → tests/unit/incomes/incomes.fields.test.ts
8. a linked refund of a commission lowers the percent of the fees of its record, below zero when more came back
   than was charged → tests/unit/fees/fees.percent.test.ts
9. `shares` gives each part its share of the sum of the positive parts, none to a part below zero, and 0 to a part
   of nothing, also when no part is above zero → tests/unit/core/reports.shares.test.ts
10. the summary sums a refund in the period of its own date; a category below zero is a row with its total and no
    share, the others share 100%, and the donut has only the categories above zero →
    tests/unit/reports/reports.summary.test.ts
11. the pairs mandatory, regular, and subscription, the quadrants, and the pairs inside a category follow the same
    rule: a part below zero has no share → tests/unit/reports/reports.summary.test.ts
12. the comparison, the monthly report, and the history use the signed sums: a refund lowers the month and the year
    of its own date → tests/unit/reports/reports.comparison.test.ts
13. the report page shows a category without a share with its total and an empty share →
    tests/component/pages/ExpensesReportPage.test.tsx
14. a record page with `refund` names has the checkbox after the amount row, sends the amount with a minus, shows
    a refund in Edit without it, has no such field in Bulk Update, names the amount and currency of a refund in
    the details, and filters by `refund` → tests/component/pages/TaxesPage.test.tsx
15. Taxes names it Return, Expenses and Commissions Refund, Incomes and Dividends Reversal: the checkbox, the
    filter, and the names in the details → tests/component/pages/TaxesPage.test.tsx (Taxes; the tests of the
    earlier commit, renamed) and one line in each of ExpensesPage, CommissionsPage, IncomesPage, DividendsPage
    tests

### 3. The original of a refund

16. `link` points a refund at a record of its table, which the refund carries as `refund_of_id`; `unlink` takes it
    away → tests/unit/refunds/refunds.link.test.ts
17. `link` is rejected for a refund that is not negative, for an original that is a refund itself, and for an id of
    no record; it replaces the original a refund had → tests/unit/refunds/refunds.link.test.ts
18. works in each of the five tables, and `create` and `update` take `refund_of_id` →
    tests/unit/refunds/refunds.link.test.ts
19. a refund that stops being negative loses its original; an original that becomes negative loses its refunds; a
    deleted original leaves its refunds pointing at nothing, also in a batch delete →
    tests/unit/refunds/refunds.link.test.ts
20. a record keeps its link whatever currency, date, or amount either end is changed to →
    tests/unit/refunds/refunds.link.test.ts
21. `of` gives the refunds of an original by date with the percent given back, and the original of a refund with
    what names it; no percent without refunds, when a refund is in another currency, or when the original is of
    nothing → tests/unit/refunds/refunds.of.test.ts
22. `candidates` gives the records of the table that are not negative, are in the currency of the
    refund and dated no later than it, with a remainder not below the refund: the exact remainder first, then
    newest first → tests/unit/refunds/refunds.candidates.test.ts
23. the remainder counts the refunds already linked: a record given back in full is no candidate, and one given
    back in part is one for what is left → tests/unit/refunds/refunds.candidates.test.ts
24. with a search, `candidates` gives the matching records of any amount, still by table, sign, currency, and date,
    100 at most → tests/unit/refunds/refunds.candidates.test.ts
25. `link` gives the refund the mirrored values of the original, whatever it had: the category and the three flags
    of an expense → tests/unit/refunds/refunds.mirror.test.ts
26. the mirrored values of each table: the category of an income, the broker and the stock of a dividend, the type,
    the investment mark, and the institution of a commission, the type, the country, the year, and withholding of a
    tax → tests/unit/refunds/refunds.mirror.test.ts
27. a linked refund of a tax or a commission is charged on the record of its original, and follows it when the
    original is linked to another record or to none → tests/unit/refunds/refunds.mirror.test.ts
28. a write of the original writes the mirrored values to its refunds, also in a bulk update →
    tests/unit/refunds/refunds.mirror.test.ts
29. `update` of a linked refund with a mirrored value is rejected with `Follows the linked expense`, and
    `FeeService.link` and `unlink` of a linked refund the same way; its other values are updated →
    tests/unit/refunds/refunds.mirror.test.ts
30. `batchUpdate` skips the mirrored values of linked refunds, changes their other values and the other rows, and
    answers how many it skipped → tests/unit/refunds/refunds.mirror.test.ts
31. an unlinked refund keeps its last values and takes any update again →
    tests/unit/refunds/refunds.mirror.test.ts
32. `linked` filters the refunds by their original in every table, and the commissions and withholding taxes that
    are not refunds by their record; any other row is in neither answer → tests/unit/refunds/refunds.link.test.ts
33. `export`, `import`, and a bulk update of a table neither read nor write the original →
    tests/unit/refunds/refunds.link.test.ts
34. the export of all data writes `refs_refunds.csv` by the row numbers of both ends, an import into an empty
    database makes the links again, and a link that names no stored row is counted as failed →
    tests/unit/data-transfer/data-transfer.test.ts
35. the section of the original of a refund shows the original as a card, or "No linked transaction" with Link;
    the remove button asks first → tests/component/data/ForSection.test.tsx
36. the section of the refunds of an original shows its title with the percent and a line per refund with a remove
    button, and no button that adds one → tests/component/data/FeesSection.test.tsx
37. a page with refunds shows the section of the original for a refund and the section of the
    refunds for an original that has some, each under the names of the page; Link opens the chooser with the
    candidates and a search, and links the chosen record → tests/component/pages/ExpensesPage.test.tsx
38. Edit of a linked refund shows the mirrored fields disabled with the hint that they follow the original; an
    unlinked refund has them enabled → tests/component/pages/ExpensesPage.test.tsx
39. Bulk Update reports the rows that follow their original → tests/component/pages/ExpensesPage.test.tsx
40. the badge Linked or Unlinked and the Link Status filter read the original of a refund on Expenses, Incomes, and
    Dividends → tests/component/pages/ExpensesPage.test.tsx
41. Taxes and Commissions name the section of the record Tax For and Commission For; a linked refund has it
    without Link and without a remove button → tests/component/pages/TaxesPage.test.tsx; its line in the fees of the record has no
    remove button → tests/component/pages/IncomesPage.test.tsx

## Out of scope

- Negative amounts in Transfers and Investments.
- A refund counted in the period of its original in the reports.
- Linking from the side of the original.
- Changing the sign of many records at once in Bulk Update.
- A column of a page file for the mark of a refund or for its original.
