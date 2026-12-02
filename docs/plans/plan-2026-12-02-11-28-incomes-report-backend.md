Status: Approved (2026-12-02)

# Plan — Incomes Report Backend

Status: Approved (2026-12-02)

## Reference

[design-2026-12-02-00-33-incomes-report-backend.md](../design/design-2026-12-02-00-33-incomes-report-backend.md)

## Behaviors to test

Summary:

1. the summary of a period has one row per income category with its gross and count, and the total →
   tests/unit/income-reports/income-reports.summary.test.ts
2. the gross of an income is its amount plus the External charges linked to it; a fee on an account adds nothing →
   tests/unit/income-reports/income-reports.summary.test.ts
3. all dividends are one row named Dividends, without a category and a color →
   tests/unit/income-reports/income-reports.summary.test.ts
4. rows come by gross, largest first, then by name; a category with nothing in the period is left out; a record
   outside the period is not counted → tests/unit/income-reports/income-reports.summary.test.ts
5. a refund lowers the gross of its row, and a row not above zero takes no share →
   tests/unit/income-reports/income-reports.summary.test.ts
6. more than 10 rows fold into the largest 9 slices and Other, with the folded rows listed →
   tests/unit/income-reports/income-reports.summary.test.ts
7. a record without a rate counts as 0, is left out of the count, and is named in unconverted; the rate matches are
   counted → tests/unit/income-reports/income-reports.summary.test.ts
8. a partial year is compared with the year before by its run-rate, and has its average per whole month →
   tests/unit/income-reports/income-reports.summary.test.ts

Expected tax and net income:

9. a category with a rate above 0 expects its gross times the rate, whatever was withheld, and shows the rate →
   tests/unit/income-reports/income-reports.taxes.test.ts
10. a category without a rate, or with a rate of 0, expects the taxes linked to its incomes, External or on an
    account, returns with their sign, and shows no rate → tests/unit/income-reports/income-reports.taxes.test.ts
11. the dividends expect the taxes linked to them → tests/unit/income-reports/income-reports.taxes.test.ts
12. a commission, a direct tax, and a tax linked to another record are no expected tax →
    tests/unit/income-reports/income-reports.taxes.test.ts
13. net income is the gross less the expected tax, in every row and in the total, with the percent of the expected
    tax of the total → tests/unit/income-reports/income-reports.taxes.test.ts
14. a linked tax without a rate counts as 0 and is named in unconverted once, also when it is External →
    tests/unit/income-reports/income-reports.taxes.test.ts

Active and passive:

15. an income with passive set and every dividend are passive, every other income is active, and one category can
    have both → tests/unit/income-reports/income-reports.structure.test.ts
16. the structure has the passive percent, the dividends, the passive incomes without them, the passive count, and
    the passive average per whole month → tests/unit/income-reports/income-reports.structure.test.ts
17. the passive income of a partial year is annualized, and of a whole year is not →
    tests/unit/income-reports/income-reports.structure.test.ts

Monthly:

18. the monthly summary divides every amount and count of the whole months of the period by their number, and leaves
    a partial month out → tests/unit/income-reports/income-reports.monthly.test.ts
19. the timeline always has 12 months, each with its total, active, passive, expected tax, net income, and count →
    tests/unit/income-reports/income-reports.timeline.test.ts
20. a month the period cuts is partial and a month after it is still to come; the average is of the whole months,
    with the month of the highest total → tests/unit/income-reports/income-reports.timeline.test.ts
21. the timeline has the 12 monthly totals of every row → tests/unit/income-reports/income-reports.timeline.test.ts

Currency mix:

22. the currency mix has the gross per original currency of the records, largest first, with its share and count, and
    the rate matches → tests/unit/income-reports/income-reports.currency-mix.test.ts

Top incomes:

23. the top incomes are the records with the largest gross, then the latest, then by id, 5 by default, each with its
    original amount and currency and the ticker of a dividend →
    tests/unit/income-reports/income-reports.top-incomes.test.ts
24. the top incomes of one category, of the dividends, and of the passive records only →
    tests/unit/income-reports/income-reports.top-incomes.test.ts
25. a limit below 1 or above 50 is rejected under its field →
    tests/unit/income-reports/income-reports.top-incomes.test.ts

History:

26. the history has one point per year of the range, oldest first, with the change against the year before; a year
    without incomes is a point of zeros → tests/unit/income-reports/income-reports.history.test.ts
27. the expected tax of a year uses the rates of that year → tests/unit/income-reports/income-reports.history.test.ts
28. the current year is partial up to the current period and has its run-rate →
    tests/unit/income-reports/income-reports.history.test.ts
29. the category history has the gross of every row per year with its growth, and the same for all passive income
    together → tests/unit/income-reports/income-reports.category-history.test.ts

Options:

30. every method rejects a currency that is not a default one, a date that is not a day, and a period out of order,
    each under its field; the histories reject a range of years out of order →
    tests/unit/income-reports/income-reports.validation.test.ts

Totals and cross-check:

31. totals gives the gross, incomes, dividends, active, passive, expected tax, and passive expected tax of a period,
    equal to the totals of the summary of that period → tests/unit/reports-crosscheck/incomes.crosscheck.test.ts
32. for a whole calendar year the gross and the expected tax of every category with a rate are equal in the summary
    and in the taxes due of that tax year → tests/unit/reports-crosscheck/incomes.crosscheck.test.ts

Performance:

33. on 10 years of data (20,000 incomes, 5,000 dividends, 5,000 External fees and linked taxes) every method of a
    year, and history and categoryHistory of all the years, answer within 200 ms →
    tests/performance/income-reports.large.test.ts

Also in this change, without a test of their own: `incomeReports` in `createServices`, its types in
`electron/services/index.ts`, its seven methods in `methods` of `electron/ipc/contract.ts`, the rule of one owner of a
shared figure in `electron/README.md`, `docs/reports.md`, the architecture map, and the changelog.

## Out of scope

- The Incomes page and any other change of the renderer.
- The other five reports.
- Whole amounts in the expected taxes column of the Data, Incomes page.
- Taxes of dividends in the taxes due.
- A filter of the report by account, institution, or stock.
