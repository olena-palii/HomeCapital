Status: Approved (2026-12-02)

# Plan — Taxes & Fees Report Backend

## Reference

[design-2026-12-02-11-57-taxes-fees-report-backend.md](../design/design-2026-12-02-11-57-taxes-fees-report-backend.md)

## Behaviors to test

Summary, taxes:

1. the summary of a period has its taxes by type with total and count, and the total of the taxes →
   tests/unit/tax-fee-reports/tax-fee-reports.taxes.test.ts
2. taxes count by their date, not by their tax year; a tax outside the period is not counted →
   tests/unit/tax-fee-reports/tax-fee-reports.taxes.test.ts
3. a tax with withheld set and an External tax are withheld, every other tax is direct, per type and in total, with
   the percent of the withheld of the taxes → tests/unit/tax-fee-reports/tax-fee-reports.taxes.test.ts
4. a return lowers its type, and a type not above zero takes no share →
   tests/unit/tax-fee-reports/tax-fee-reports.taxes.test.ts
5. a type lists its countries, largest first, the taxes without a country as one of them; types come largest first,
   then by name, and a type with nothing is left out → tests/unit/tax-fee-reports/tax-fee-reports.taxes.test.ts

Summary, fees:

6. the fees by type have a row per type of the commissions of the period, External or on an account, refunds with
   their sign, whatever the investment flag → tests/unit/tax-fee-reports/tax-fee-reports.fees.test.ts
7. the hidden fees of the transfers received in the period are the row hidden_fee, counted by transfers →
   tests/unit/tax-fee-reports/tax-fee-reports.fees.test.ts
8. an External commission linked to a transfer is in the row of its type and lowers the hidden fee of the transfer,
   so the fees stay the same → tests/unit/tax-fee-reports/tax-fee-reports.fees.test.ts
9. the institution of a commission is its own, then that of its account, then External for an External one, then
   Unknown; the institution of a hidden fee is that of the account that received →
   tests/unit/tax-fee-reports/tax-fee-reports.fees.test.ts
10. a type lists its institutions with amount and count, largest first →
    tests/unit/tax-fee-reports/tax-fee-reports.fees.test.ts

Summary, totals:

11. fees are the commissions plus the hidden fees, the burden is the taxes plus the fees, with the percent of the
    taxes of the burden → tests/unit/tax-fee-reports/tax-fee-reports.summary.test.ts
12. the effective tax rate is the taxes against the gross income of the period, incomes and dividends as whole
    amounts, and null without a gross above 0 → tests/unit/tax-fee-reports/tax-fee-reports.summary.test.ts
13. the taxes due are of the tax year of the start of the period, also for a period that ends before the year →
    tests/unit/tax-fee-reports/tax-fee-reports.summary.test.ts
14. a partial year compares its burden with the year before by its run-rate, and has the averages of the taxes and
    of the fees per whole month → tests/unit/tax-fee-reports/tax-fee-reports.summary.test.ts
15. a tax, a commission, or a hidden fee without a rate counts as 0 and is named in unconverted; the rate matches
    are counted → tests/unit/tax-fee-reports/tax-fee-reports.summary.test.ts

Timeline:

16. the timeline always has 12 months, each with its taxes by type, direct and withheld, commissions, and hidden
    fees, a hidden fee in the month it was received → tests/unit/tax-fee-reports/tax-fee-reports.timeline.test.ts
17. a month the period cuts is partial and a month after it is still to come; the average burden is of the whole
    months → tests/unit/tax-fee-reports/tax-fee-reports.timeline.test.ts

Countries:

18. the taxes by country come largest first with share and count, the taxes without a country as one row →
    tests/unit/tax-fee-reports/tax-fee-reports.countries.test.ts

Bank commissions:

19. the bank commissions have per institution the commissions of the types banking and atm, the hidden fees, and
    their count, largest total first; a broker or unknown commission is not in them →
    tests/unit/tax-fee-reports/tax-fee-reports.bank-commissions.test.ts
20. a banking commission with the investment flag counts, and the totals name the number of transfers with a hidden
    fee → tests/unit/tax-fee-reports/tax-fee-reports.bank-commissions.test.ts

Largest:

21. the top taxes are the largest of the period, then the latest, then by id, 5 by default, each with its type,
    country, and whether it was withheld; a return is not in them →
    tests/unit/tax-fee-reports/tax-fee-reports.top.test.ts
22. the top commissions are the largest explicit commissions with their type and institution; a refund and a hidden
    fee are not in them → tests/unit/tax-fee-reports/tax-fee-reports.top.test.ts
23. the top hidden fees are the transfers with the largest hidden fee, each with its received date, account,
    institution, and amount in the received currency → tests/unit/tax-fee-reports/tax-fee-reports.top.test.ts

History:

24. the history has one point per year of the range, oldest first, with the taxes by type, the commissions, the
    hidden fees, and the change of the burden against the year before; a year with nothing is a point of zeros →
    tests/unit/tax-fee-reports/tax-fee-reports.history.test.ts
25. every year has its gross income and its effective tax rate →
    tests/unit/tax-fee-reports/tax-fee-reports.history.test.ts
26. the current year is partial up to the current period and has its run-rate →
    tests/unit/tax-fee-reports/tax-fee-reports.history.test.ts

Options:

27. every method rejects a currency that is not a default one, a date that is not a day, and a period out of order;
    the history rejects a range of years out of order; the three top lists reject a limit below 1 or above 50; each
    under its field → tests/unit/tax-fee-reports/tax-fee-reports.validation.test.ts

Totals and cross-check:

28. totals gives the taxes, direct and withheld, the commissions, the hidden fees, and the fees of a period, equal to
    the summary of that period → tests/unit/reports-crosscheck/taxes-fees.crosscheck.test.ts
29. the gross income of the summary is equal to the gross of the income report of the same period →
    tests/unit/reports-crosscheck/taxes-fees.crosscheck.test.ts
30. the taxes due of the summary are equal to the taxes due of that tax year, and the hidden fees to the hidden fees
    of the period of FeeService → tests/unit/reports-crosscheck/taxes-fees.crosscheck.test.ts
31. the taxes of the summary are equal to the sum of the months of the timeline and to the sum of the countries →
    tests/unit/reports-crosscheck/taxes-fees.crosscheck.test.ts

Performance:

32. on 10 years of data (10,000 taxes, 10,000 commissions, 5,000 transfers) every method of a year, and history of
    all the years, answer within 200 ms → tests/performance/tax-fee-reports.large.test.ts

Also in this change, without a test of their own: `taxFeeReports` in `createServices`, its types in
`electron/services/index.ts`, its eight methods in `methods` of `electron/ipc/contract.ts`, `docs/reports.md`, the
architecture map, and the changelog.

## Out of scope

- The Taxes & Fees page, editing an expected rate from it, and any other change of the renderer.
- Any change of the rule of the taxes due.
- The commissions of investing by the `investment` flag: they are of the Investments report.
- Names of countries: the report answers the code.
- Taxes by tax year anywhere but in the taxes due.
- Any change of the rules or results of `FeeService`.
