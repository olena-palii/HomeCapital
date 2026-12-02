Status: Approved (2026-12-02)

# Plan — Investments Report Backend

Status: Approved (2026-12-02)

## Reference

[design-2026-12-02-17-51-investments-report-backend.md](../design/design-2026-12-02-17-51-investments-report-backend.md)

## Behaviors to test

Portfolio reads:

1. totalsOn gives the cost, the value, and the unrealized gain on each day asked, oldest first, equal to the
   snapshot of that day → tests/unit/portfolio/portfolio.totals-on.test.ts
2. byBroker gives every broker with investments its own positions, open and closed, each as a scope of its own,
   equal to allTime of that broker → tests/unit/portfolio/portfolio.by-broker.test.ts

Fees of investing:

3. investmentFees lists the commissions with investment set that are dated in the period, of every type, linked or
   not, each with its record, institution, and account; a commission without the flag is not in them →
   tests/unit/fees/fees.investment.test.ts
4. investmentFees lists the taxes dated in the period that are linked to a dividend or to an investment; a tax
   linked to an income, to a transfer, or to nothing is not in them → tests/unit/fees/fees.investment.test.ts
5. a refund and a return keep their sign, and a fee without a rate counts as 0 and is named in unconverted →
   tests/unit/fees/fees.investment.test.ts

Summary:

6. the summary has the portfolio of the last day of the period and of the day before it, with the return percent of
   each and the change of the value → tests/unit/investment-reports/investment-reports.summary.test.ts
7. the summary has the buys, the sells, the net invested, the trades, the realized gain, and the basis change of the
   period, below zero when more cost was sold than bought →
   tests/unit/investment-reports/investment-reports.summary.test.ts
8. the market gain is the change of the market value less the net invested, so a buy alone gains nothing →
   tests/unit/investment-reports/investment-reports.summary.test.ts
9. the summary counts the stocks and the brokers held on the last day →
   tests/unit/investment-reports/investment-reports.summary.test.ts
10. the warnings of the portfolio (unconverted, oversold, missing prices) are passed on →
    tests/unit/investment-reports/investment-reports.summary.test.ts

Dividends:

11. the dividends are the whole amounts of the dividends of the period: the converted amount plus the External
    charges linked to them → tests/unit/investment-reports/investment-reports.dividends.test.ts
12. the net dividends are the gross less the taxes and the commissions linked to dividends and dated in the period;
    a tax dated after the period is of the next one →
    tests/unit/investment-reports/investment-reports.dividends.test.ts
13. the dividends have a row per stock, largest gross first, with share and count, and the share of the net of the
    gross → tests/unit/investment-reports/investment-reports.dividends.test.ts
14. a partial year has the average of the net dividends per whole month, their run-rate, and the year-over-year by
    the run-rate → tests/unit/investment-reports/investment-reports.dividends.test.ts

Commissions and taxes:

15. a commission of investing linked to an investment is trading, every other one is service, whatever its type →
    tests/unit/investment-reports/investment-reports.commissions.test.ts
16. the average per trade is the trading commissions divided by the trades of the period, and null without a trade
    → tests/unit/investment-reports/investment-reports.commissions.test.ts
17. a trading commission is of the broker of its trade; a service commission of its institution, then that of its
    account, then External, then Unknown; rows come largest total first with their trades →
    tests/unit/investment-reports/investment-reports.commissions.test.ts
18. the taxes of investing are those linked to a dividend or to an investment; the hidden fee of a transfer to a
    broker is in nothing → tests/unit/investment-reports/investment-reports.commissions.test.ts

Holdings:

19. the holdings by stock list the open positions of every broker as one pool, largest market value first, with
    quantity, cost, value, weight, unrealized gain, return percent, and the close used →
    tests/unit/investment-reports/investment-reports.holdings.test.ts
20. a stock lists the brokers that hold it as its parts, each with its own quantity, cost, value, and share →
    tests/unit/investment-reports/investment-reports.holdings.test.ts
21. the holdings by asset class sum the stocks of a class, a stock without one under unknown, with the stocks as
    parts → tests/unit/investment-reports/investment-reports.holdings.test.ts
22. the holdings by broker value every broker as a scope of its own, so their cost does not add up to the totals of
    one pool, with the stocks as parts → tests/unit/investment-reports/investment-reports.holdings.test.ts
23. a row has what its group did in the period: buys, sells, dividends, taxes, and commissions; a service
    commission is in no stock and in no asset class → tests/unit/investment-reports/investment-reports.holdings.test.ts
24. a position worth less than its cost has a loss and a return below zero, and takes its weight →
    tests/unit/investment-reports/investment-reports.holdings.test.ts

Timeline and currencies:

25. the timeline always has 12 months, each with its buys and sells, the cost and the value of its last day, and its
    dividends with their taxes → tests/unit/investment-reports/investment-reports.timeline.test.ts
26. a month the period cuts is partial with the cost and the value of the last day of the period, a month after it
    is still to come; the averages are of the whole months →
    tests/unit/investment-reports/investment-reports.timeline.test.ts
27. the currency mix has the market value per trading currency of the stocks, largest first, with share and the
    number of stocks → tests/unit/investment-reports/investment-reports.currency-mix.test.ts

History:

28. the history has one point per year of the range, oldest first, with the cost and the value of its last day and
    the change of the value against the year before; a year before the first investment is a point of zeros →
    tests/unit/investment-reports/investment-reports.history.test.ts
29. every year has its buys, sells, dividends, taxes, and commissions →
    tests/unit/investment-reports/investment-reports.history.test.ts
30. the current year is partial and is valued on the last day of the current period →
    tests/unit/investment-reports/investment-reports.history.test.ts

All time:

31. all time lists every position ever held by stock, open and closed, with invested, cost, unrealized, realized,
    dividends, taxes, and commissions up to the day → tests/unit/investment-reports/investment-reports.all-time.test.ts
32. the net return is unrealized plus realized plus dividends less taxes and commissions, and its percent is of
    invested; rows come largest net return first → tests/unit/investment-reports/investment-reports.all-time.test.ts
33. all time by asset class and by broker; a group is closed only when every position of it is sold out; the totals
    hold the service commissions no row has → tests/unit/investment-reports/investment-reports.all-time.test.ts

Options:

34. every method rejects a currency that is not a default one, a date that is not a day, and a period out of order;
    the history rejects a range of years out of order; holdings and all time reject a group that is not one of the
    three; each under its field → tests/unit/investment-reports/investment-reports.validation.test.ts

Totals and cross-check:

35. totals gives the buys, the sells, the net invested, the commissions, and the taxes of a period, equal to the
    summary of that period → tests/unit/reports-crosscheck/investments.crosscheck.test.ts
36. the gross dividends of the summary are equal to the dividends of the income report of the same period →
    tests/unit/reports-crosscheck/investments.crosscheck.test.ts
37. the portfolio of the summary is equal to the period summary of the portfolio valuation, and to the totals of the
    holdings by stock and by asset class → tests/unit/reports-crosscheck/investments.crosscheck.test.ts
38. the last month of the timeline and the year of the history are equal to the summary of that year, and the
    commissions and the dividends reports to their parts of the summary →
    tests/unit/reports-crosscheck/investments.crosscheck.test.ts

Performance:

39. on 10 years of data (5,000 investments of 50 stocks at 3 brokers, daily prices, 5,000 dividends, 5,000 fees)
    every method of a year, and history and allTime of all the years, answer within 200 ms →
    tests/performance/investment-reports.large.test.ts

Also in this change, without a test of their own: `investmentReports` in `createServices`, its types in
`electron/services/index.ts`, its eight methods in `methods` of `electron/ipc/contract.ts`, `docs/reports.md`,
`docs/investments.md`, `docs/fees.md`, the architecture map, and the changelog.

## Out of scope

- The Investments page and any other change of the renderer.
- Any change of the rules of the portfolio: average cost, valuation, gains, and their warnings.
- Hidden fees of transfers to a broker.
- A tax of investing that is linked to no record.
- Splits of stocks, and cost by lots (FIFO).
- Crypto.
