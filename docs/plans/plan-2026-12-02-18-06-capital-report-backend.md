Status: Approved (2026-12-02)

# Plan — Capital Report Backend

Status: Approved (2026-12-02)

## Reference

[design-2026-12-02-18-04-capital-report-backend.md](../design/design-2026-12-02-18-04-capital-report-backend.md)

## Behaviors to test

Balance of an account on a day:

1. the balance of an account on a day is its latest record of the year on or before the day, with its date →
   tests/unit/account-balances/account-balances.test.ts
2. several records of that date in one currency are summed, and a record after the day is not counted →
   tests/unit/account-balances/account-balances.test.ts
3. a multi-currency account has an item per currency; a currency without a record in the year holds nothing while
   another currency of the account has one → tests/unit/account-balances/account-balances.test.ts
4. an account without a record in the year up to the day holds what it held on December 31 of the year before, and
   nothing when that year has no record either → tests/unit/account-balances/account-balances.test.ts
5. an account of the institution Cash is cash, an account of a bank, of a broker, or of an exchange is a bank; a
   closed account counts; the totals of the banks and of the cash add up →
   tests/unit/account-balances/account-balances.test.ts
6. the amount is converted at the rate of the day asked, not of the date of the record; without a rate it counts as
   0 and is named in unconverted → tests/unit/account-balances/account-balances.test.ts
7. onDays gives every day asked, oldest first, each equal to on of that day →
   tests/unit/account-balances/account-balances.test.ts

Expenses:

8. trailingMonthlyAverage also gives the mandatory expenses of its months and their average per month →
   tests/unit/reports/reports.trailing.test.ts

Summary:

9. the capital of a period is of its last day: the investments at their market value, the banks, the cash, and the
   net worth; crypto is not in it → tests/unit/capital-reports/capital-reports.summary.test.ts
10. the taxes due of the tax year of the day are subtracted from the liquid cash and the net worth, which keep their
    sign when more is due than is held → tests/unit/capital-reports/capital-reports.summary.test.ts
11. the taxes due of the tax year before count too until May 1, and the years with something due are listed →
    tests/unit/capital-reports/capital-reports.summary.test.ts
12. the start is the capital of the day before the period, with the change of the net worth, the liquid cash, and
    the investments in amount and percent → tests/unit/capital-reports/capital-reports.summary.test.ts
13. the summary counts the accounts with a balance and the stocks held, and passes on the warnings of the portfolio
    and what has no rate → tests/unit/capital-reports/capital-reports.summary.test.ts

Composition:

14. the composition by type has investments, banks, and cash before taxes, with their shares →
    tests/unit/capital-reports/capital-reports.composition.test.ts
15. the composition by institution adds the portfolio of a broker to its money, with Cash as one, largest first →
    tests/unit/capital-reports/capital-reports.composition.test.ts
16. the composition by currency adds the stocks by their trading currency to the balances by their original
    currency → tests/unit/capital-reports/capital-reports.composition.test.ts

Runway:

17. the runway is the net worth, and the liquid cash, divided by the average spending of the last 12 whole months, in
    years and months; none without expenses → tests/unit/capital-reports/capital-reports.runway.test.ts
18. the change of the runway against the start is in months →
    tests/unit/capital-reports/capital-reports.runway.test.ts
19. the scenarios are the mandatory expenses only, all expenses, and all expenses plus 30%, each with its runway
    without the passive income → tests/unit/capital-reports/capital-reports.runway.test.ts
20. the net passive income per month is the passive income of the last 12 whole months less its expected tax,
    divided by 12; with it a runway is longer by the months gained →
    tests/unit/capital-reports/capital-reports.runway.test.ts
21. a scenario whose spending the passive income covers is covered and has no runway with it →
    tests/unit/capital-reports/capital-reports.runway.test.ts

Attribution:

22. the market gain is the change of the market value of the portfolio less the net invested, and the cash flow the
    change of the liquid cash plus the net invested; the start plus both is the final net worth →
    tests/unit/capital-reports/capital-reports.attribution.test.ts
23. money moved from an account into stocks changes neither the cash flow nor the market gain →
    tests/unit/capital-reports/capital-reports.attribution.test.ts

Accounts:

24. the accounts list every account with a balance on the last day, largest first, with its share, and a
    multi-currency account with its currencies, their original amounts, and their shares →
    tests/unit/capital-reports/capital-reports.accounts.test.ts
25. the accounts have the totals of the banks and of the cash, the taxes due, and the total after them →
    tests/unit/capital-reports/capital-reports.accounts.test.ts

Timeline:

26. the timeline always has 12 months, each with the investments, the banks, and the cash of its last day before
    taxes, and its change against the month before → tests/unit/capital-reports/capital-reports.timeline.test.ts
27. a month the period cuts is partial and of the last day of the period, a month after it is still to come; the
    taxes due are given next to the months → tests/unit/capital-reports/capital-reports.timeline.test.ts

History:

28. the history has one point per year of the range, oldest first, with the capital of its last day, the change of
    the net worth against the year before, and its runway → tests/unit/capital-reports/capital-reports.history.test.ts
29. the current year is partial and of the last day of the current period →
    tests/unit/capital-reports/capital-reports.history.test.ts

Options:

30. every method rejects a currency that is not a default one, a date that is not a day, and a period out of order;
    the history rejects a range of years out of order; each under its field →
    tests/unit/capital-reports/capital-reports.validation.test.ts

Totals and cross-check:

31. totals gives the capital on a day, equal to the end of the summary of a period that ends on it →
    tests/unit/reports-crosscheck/capital.crosscheck.test.ts
32. the investments are equal to the market value of the investment report, the taxes due to those of the taxes due
    of the two years, and the net invested of the attribution to that of the investment report →
    tests/unit/reports-crosscheck/capital.crosscheck.test.ts
33. for a year whose balances are all dated December 31 the liquid cash before taxes is equal to the total balance
    of that year of BalanceService → tests/unit/reports-crosscheck/capital.crosscheck.test.ts
34. the last month of the timeline, the year of the history, and the totals of the accounts are equal to the summary
    → tests/unit/reports-crosscheck/capital.crosscheck.test.ts

Performance:

35. on 10 years of data (30 accounts with a balance every month, 5,000 investments with daily prices, 20,000
    incomes, 50,000 expenses) every method of a year, and history of all the years, answer within 200 ms →
    tests/performance/capital-reports.large.test.ts

Also in this change, without a test of their own: `accountBalances` and `capitalReports` in `createServices`, their
types in `electron/services/index.ts`, the five methods of the report in `methods` of `electron/ipc/contract.ts`,
the rule of one reader of balances in `electron/README.md`, `docs/reports.md`, `docs/balances.md`, the architecture
map, and the changelog.

## Out of scope

- The Capital page and the choice of the layout of the runway scenarios.
- Crypto in the capital.
- Balances worked out from the records of the accounts.
- Any change of the total balance of the Balances page.
- Any change of the rules of the portfolio and of the taxes due.
- A part of the change of the capital made by exchange rates.
