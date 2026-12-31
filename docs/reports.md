# Reports

## Purpose

Show where money goes and where it comes from, and how both change over time, with every amount in one chosen
currency: totals and shares per category, monthly averages, year-by-year history, and a side-by-side comparison of two
periods; what a year cost besides spending: the taxes paid and still due, and the fees of banks and brokers; what
the investments are worth and what they returned; and where the income of a year went.

## Capabilities

- [Expense summary](#expense-summary) — totals, counts, shares, 2x2 flexibility quadrants, YoY context, and unconverted stats per category for a period
- [Monthly expense summary](#monthly-expense-summary) — average spending per month per category for a period
- [Monthly expense timeline](#monthly-expense-timeline) — actual month-by-month spending across a year, split by mandatory/regular and per category
- [Original currency mix](#original-currency-mix) — spending grouped by original currency and exchange rate match quality
- [Top expenses](#top-expenses) — largest individual expenses in a period, optionally filtered to one category
- [Expense history](#expense-history) — total, mandatory, and regular spending per year, with YoY change and partial-year run-rate
- [Expense history by category](#expense-history-by-category) — spending of every category per year with category colors and the growth of the selected year
- [Expense comparison](#expense-comparison) — two periods side by side
- [Trailing monthly average](#trailing-monthly-average) — the spending of the last whole months and its average per month
- [Income summary](#income-summary) — gross, expected tax, and net income per category and of the dividends, active and passive, for a period
- [Monthly income summary](#monthly-income-summary) — average income per month per row for a period
- [Monthly income timeline](#monthly-income-timeline) — actual month-by-month income across a year, per row
- [Income currency mix](#income-currency-mix) — income grouped by original currency and exchange rate match quality
- [Top incomes](#top-incomes) — the largest incomes and dividends of a period, of one row, or passive only
- [Income history](#income-history) — income per year, with YoY change and partial-year run-rate
- [Income history by category](#income-history-by-category) — income of every row per year with the growth of the selected year, and of all passive income
- [Taxes and fees summary](#taxes-and-fees-summary) — taxes by type and country, fees by type and institution, taxes due, and the effective tax rate of a period
- [Monthly taxes and fees timeline](#monthly-taxes-and-fees-timeline) — taxes and fees month by month across a year
- [Taxes by country](#taxes-by-country) — the taxes of a period per country
- [Bank commissions](#bank-commissions) — the commissions of banks and the hidden fees of transfers per institution
- [Top taxes, commissions, and hidden fees](#top-taxes-commissions-and-hidden-fees) — the largest taxes, commissions, and hidden fees of a period
- [Taxes and fees history](#taxes-and-fees-history) — taxes and fees per year, with the effective tax rate, YoY change, and partial-year run-rate
- [Taxes and fees trends](#taxes-and-fees-trends): the years of the taxes, of every tax type, of the commissions, and of the hidden fees with the growth of the selected year
- [Investments summary](#investments-summary) — the portfolio at the start and the end of a period, its trades, dividends, commissions, and taxes
- [Holdings](#holdings) — the open positions on the last day of a period by asset class, stock, or broker
- [Monthly investments timeline](#monthly-investments-timeline) — trades, cost, value, and dividends month by month across a year
- [Portfolio currency mix](#portfolio-currency-mix) — the value of the portfolio by trading currency of its stocks
- [Investment commissions](#investment-commissions) — trading and service commissions of a period per institution
- [Dividends](#dividends) — gross, taxes, and net dividends of a period per stock
- [Investments history](#investments-history) — the portfolio at the end of every year and what it did in each
- [Investments trends](#investments-trends): the years of the portfolio value, the cost basis, the dividends, and the commissions with the growth of the selected year
- [Investments all time](#investments-all-time) — every position ever held with its net return
- [Cash flow summary](#cash-flow-summary) — the income of a period and where it went: taxes, fees, expenses, investments, and cash left
- [Monthly cash flow timeline](#monthly-cash-flow-timeline) — the cash flow month by month across a year
- [Cash flow history](#cash-flow-history) — the cash flow per year, with the change of the net savings and partial-year run-rate
- [Cash flow trends](#cash-flow-trends): the years of every cash flow line with the growth of the selected year
- [Capital summary](#capital-summary) — what is owned on the last day of a period, its change, composition, runway, and what made the change
- [Capital accounts](#capital-accounts) — the accounts with what they hold on the last day of a period, less the taxes due
- [Monthly capital timeline](#monthly-capital-timeline) — the capital at the end of every month across a year
- [Runway scenarios](#runway-scenarios) — how long the capital lasts at three levels of spending, with and without the passive income
- [Capital history](#capital-history) — the capital at the end of every year, with its change and runway
- [Capital trends](#capital-trends) — the years of `history` per line with the growth of the selected year
- [Debts summary](#debts-summary) — what is owed and owed to the user at the end of a period, how much came back, and
  what the debts cost
- [Monthly debts timeline](#monthly-debts-timeline) — what is owed at the end of every month across a year
- [Open and closed debts](#open-and-closed-debts) — the debts open at the end of a period, and those closed in it
- [Debts history](#debts-history) — what is owed at the end of every year, what was taken on, and what came back
- [Debts trends](#debts-trends) — the years of the debts history per line with the growth of the selected year
- [Cash flow comparison](#cash-flow-comparison) — the cash flow of two periods side by side, with the shift of where
  the income went
- [Capital comparison](#capital-comparison) — the capital of two periods side by side, with its runway and its shares
  by type and by currency

## Global rules

- [ ] Reports are in one currency, which must be a default currency; any other currency is rejected with
      `Currency <code> is not a default currency`.
- [ ] Amounts are the records' converted amounts in that currency (see [Expenses](expenses.md),
      [Incomes](incomes.md), and [Dividends](dividends.md)); records without a converted amount are left out.
- [ ] A period is given by a start and an end date, both required, both included, written `YYYY-MM-DD`. A start
      later than the end is rejected with `Date from cannot be later than date to`. An end in the future is
      accepted.
- [ ] Every category row shows the category's id, name, and color; the totals row of an expense report is named
      `Total` and has no color.
- [ ] The Unknown category (see [Categories](categories.md#unknown-category)) is shown only where its amount is not
      0: a report where Unknown adds up to 0 has no Unknown row, line, or slice. With any other amount it is a
      category like the others and counts in totals and shares.
- [ ] A percentage or an average whose base is 0 is 0, except a change from 0 (see
      [Expense comparison](#expense-comparison)).
- [ ] Every report sums the amounts with their signs: a [refund](expenses.md#global-rules) lowers the category, the
      month, and the year of its own date, whenever the purchase was. A category, a month, or a year may add up to
      less than 0.
- [ ] A share is counted among what is above 0: its base is the sum of the positive parts of a whole, and a part
      below 0 has no share. Food 300, Transport 100, and Clothing -100 total 300, and their shares are 75%, 25%, and
      none. The parts of a whole are the categories of a period, the two sides of a pair (mandatory and not, regular
      and not, subscription and not), the four quadrants, and the original currencies.
- [ ] Amounts and percentages are not rounded.

## Shared concept: year period

A report of a year covers the [period of that year](years.md#shared-concept-year-period) from the
[year list](years.md#year-list), so months before the user started recording, and months still to come, do not count
as months without spending. Reports take the period as given; a month without expenses inside it counts as a month
without spending.

## Shared concept: whole months

Monthly averages use only the whole calendar months of the period, so a month still in progress does not lower the
average:

- The start moves to the next 1st unless it is a 1st; the end moves back to the end of the previous month unless it
  is a month's last day.
- Amounts are divided by the number of these months.
- When the period holds no whole month, it is kept and amounts are divided by the number of calendar months it
  touches.

Example:

| period requested         | months averaged over     | months |
| ------------------------ | ------------------------ | ------ |
| `2024-06-01..2024-12-31` | `2024-06-01..2024-12-31` | 7      |
| `2024-06-15..2024-12-31` | `2024-07-01..2024-12-31` | 6      |
| `2026-01-01..2026-10-14` | `2026-01-01..2026-09-30` | 9      |
| `2026-10-01..2026-10-14` | `2026-10-01..2026-10-14` | 1      |

## Shared concept: run-rate and year-over-year

Every report that compares a period with the year before compares it the same way:

- A period is a partial year when it ends before December 31 of the year it starts in.
- A partial year is compared by its **run-rate**: the total of its [whole months](#shared-concept-whole-months),
  divided by their number, times 12. A whole year is compared by its total.
- The year before is the whole calendar year before the year the period starts in. When its total is not above 0,
  there is no change and no previous total.

Example: spending of 900 in the 9 whole months of `2026-01-01..2026-10-14` has a run-rate of 1,200: against 1,000 in
2025 it is 20% more.

## Shared concept: growth of the selected year

The yearly lines of the [expense](#expense-history-by-category) and [income](#income-history-by-category) categories
and of the trends of the other reports give the growth of the selected year against the year before it:

- `growth_percent` is the change of the amount from the year before the selected year to the selected year. A year in
  progress is taken with what it has so far, without a run-rate.
- It is `null` when the years of the range do not hold both years, as for the first year, or when both amounts are 0.
- From 0 to another amount the growth is 100.
- Except in Expenses, it is `null` when the year before is below 0.
- For what is held or owed it is also `null` when the year before is 0: liquid cash in Cash Flow, portfolio value and
  cost basis in Investments, and every line of Capital and Debts.

## Shared concept: runway

How long a capital lasts at a spending per month: the capital divided by the monthly spending, rounded down to whole
months, and given as years and months. 100,000 at 3,000 a month lasts 33 months: 2 years and 9 months. Without
spending there is no runway; without capital it is 0.

## Shared concept: gross income and expected tax

The income reports count the incomes and the dividends together, and every one of them works the figures out the same
way, so the same period shows the same income in each:

- The **gross** of a record is its whole amount: its converted amount plus the [External fees](fees.md#external-fees)
  linked to it. A fee taken from an account adds nothing.
- All the dividends are one row, `Dividends`, without a category and a color; the incomes have one row per category.
- **Passive** income is every dividend and every income marked passive; every other income is **active**. The mark is
  of the income, so one category can have both.
- The **expected tax** of an income whose category has a [tax rate](income-categories.md) above 0 for the year of its
  date is its gross times that rate, whatever was withheld from it. Otherwise, and for every dividend, it is the taxes
  linked to the record, External or taken from an account, returns with their sign. A commission is never a tax.
- **Net income** is the gross less the expected tax.
- A record or a linked fee without a rate counts as 0 and is named once, as the
  [rate quality](#shared-concept-rate-quality) says.

Example: a salary of 900 EUR with an External fee of 100 EUR and a rate of 25% has a gross of 1,000 EUR, an expected
tax of 250 EUR, and a net income of 750 EUR. A dividend of 100 EUR with 15 EUR withheld expects 15 EUR.

## Shared concept: taxes and fees

The taxes and fees reports count every tax and every fee the same way, so the same period shows the same figures in
each:

- **Taxes** are the [taxes](taxes.md) dated in the period, by their date and not by the year they were paid for, of
  every type, External or on an account, returns with their sign. A tax is **withheld** when it says so, and an
  External tax always is; every other tax is **direct**.
- **Commissions** are the [commissions](commissions.md) dated in the period, of every type, External or on an account,
  refunds with their sign. Whether a commission is of investing does not matter here.
- **Hidden fees** are the [hidden fees of the transfers](fees.md#hidden-fees-of-a-period) received in the period: a
  loss of 0.01 or more, by the received date, already lowered by the External fees linked to the transfer, so such a
  fee is counted once.
- **Fees** are the commissions plus the hidden fees; the **burden** is the taxes plus the fees.
- A fee has a **type**: the type of the commission (`banking`, `atm`, `broker`, `unknown`), or `hidden_fee` for a
  hidden fee. **Bank commissions** are the commissions of the types `banking` and `atm` plus the hidden fees.
- The **institution** of a commission is its own; without one, that of its account; an External commission without
  either is of `External`, and any other of `Unknown`. The institution of a hidden fee is that of the account that
  received.
- The **effective tax rate** is the taxes of a period against the gross income of that period, as the
  [income reports](#shared-concept-gross-income-and-expected-tax) count it; none when the gross is not above 0.
- A tax, a commission, or a hidden fee without a rate counts as 0 and is named once, as the
  [rate quality](#shared-concept-rate-quality) says.

Example: taxes of 300, a commission of 60, and a transfer of 100 EUR that received 60 EUR give fees of 100 and a burden
of 400, of which the taxes are 75%. Against a gross income of 1,500 the effective tax rate is 20%.

## Shared concept: investments

The investment reports count the portfolio, its trades, its dividends, and what investing cost the same way, so the
same period shows the same figures in each:

- The **positions**, their cost, value, and gains come from the [portfolio value and gains](investments.md#portfolio-value-and-gains)
  as they are, with their warnings (unconverted, oversold, missing prices); the reports add no rule to them.
- The **return** of a position or a group is its unrealized gain against its cost; none when the cost is not above 0.
- A report **groups** the positions by asset class, by stock, or by broker. By asset class and by stock every broker is
  one pool, and a stock without an asset class is of `unknown`. By broker every broker is on its own, so the cost and
  the gains of the brokers do not add up to the totals; the totals are always of every broker as one pool.
- **Buys** and **sells** are of the trades dated in the period; **net invested** is the buys less the sells. The
  **market gain** is the change of the market value less the net invested, so a buy alone gains nothing. The **basis
  change** is the cost on the last day less the cost on the day before the period.
- **Dividends** are the dividends dated in the period as [whole amounts](#shared-concept-gross-income-and-expected-tax),
  as the income reports count them. **Net dividends** are the dividends less the taxes and the commissions of
  investing linked to dividends, each by its own date.
- The **commissions** and the **taxes** of investing are the [fees of investing](fees.md#fees-of-investing). A
  commission linked to an investment is **trading**; every other one is **service**. The **average per trade** is the
  trading commissions divided by the trades of the period; none without a trade.
- A fee linked to an investment or a dividend is of the stock and of the broker of that record. A commission linked to
  neither has no stock, and its institution is found as the [taxes and fees](#shared-concept-taxes-and-fees) find it,
  so a group of stocks or of asset classes has only the linked fees, and a service commission is only in the totals
  and in the row of its institution.
- The hidden fees of transfers are not in these reports.
- A record without a rate counts as 0 and is named once, as the [rate quality](#shared-concept-rate-quality) says.

Example: a portfolio worth 1,200 at the start of a year, with buys of 500 and a value of 2,000 at its end, has a
market gain of 300. Dividends of 100 with 15 withheld and a commission of 1 linked to them leave net dividends of 84.

## Shared concept: one owner of a shared figure

A figure several reports show is worked out in one place, and the others take it from there, so they always agree.
The gross, active, passive, and expected tax of the incomes belong to the income reports; the gross and the expected
tax of a taxed category are equal in the [income summary](#income-summary) of a calendar year and in the
[taxes due](taxes.md#taxes-due) of that tax year. The taxes, direct and withheld, the commissions, the hidden fees,
and the fees of a period belong to the taxes and fees reports, and their gross income is that of the income
reports. The buys, the sells, the net invested, the commissions, and the taxes of investing belong to the investment
reports; their dividends are those of the income reports, and the value of the portfolio is that of the
[portfolio value and gains](investments.md#portfolio-value-and-gains). The spending of a period belongs to the
expense reports. The cash flow reports own none of these: they take each from its report and work out only what
comes from them. The capital on a day belongs to the capital reports, which take the value of the portfolio, what
every account held on that day (see [balance on a day](balances.md#balance-on-a-day)), the
[taxes due](taxes.md#taxes-due), the spending, and the passive income from their owners. The comparison reports own
none of these either: each side takes its cash flow from the cash flow reports and its capital from the capital
reports, and works out only the changes, the averages, and the shares.

## Shared concept: cash flow

The cash flow reports show where the income went. Every figure they take is of the report that owns it, for the same
period and currency, so it is equal to the same figure there:

| Figure       | Taken from                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------- |
| Gross income | the [gross](#shared-concept-gross-income-and-expected-tax) of the incomes and the dividends |
| Taxes        | the [taxes](#shared-concept-taxes-and-fees), by their date                                  |
| Fees         | the commissions plus the hidden fees of transfers                                           |
| Expenses     | the spending, refunds with their sign                                                       |
| Net invested | the buys less the sells of stocks                                                           |

From them:

- **Net income** is the gross income less the taxes and the fees. An External fee is in the gross income and in its
  tax or fee, so it is taken off once.
- **Net savings** are the net income less the expenses.
- **Liquid cash** is the net savings less the net invested: what the records of the period left as cash. It is an
  estimate from the records, not a balance of the accounts.
- The **savings rate** is the net savings as a percent of the net income, and the **invested rate** the net invested
  as a percent of it; none when the net income is not above 0.
- Every figure keeps its sign: more sold than bought gives a net invested below 0, and investing more than was saved
  a liquid cash below 0.
- A record without a rate counts as 0 in its figure and is named once, by the report that owns it: the incomes and the
  dividends, every tax, commission, and hidden fee, the expenses, and the trades.

Example: a gross income of 10,000 with taxes of 2,000, fees of 500, expenses of 4,000, and a net invested of 1,000
gives a net income of 7,500, net savings of 3,500, a savings rate of 46.7%, and a liquid cash of 2,500.

## Shared concept: capital

The capital reports show what is owned on a day. Crypto is not part of the capital.

| Part        | What it is                                                                                                  |
| ----------- | ----------------------------------------------------------------------------------------------------------- |
| Investments | the market value of the [portfolio](#shared-concept-investments) on the day                                 |
| Banks       | what every account but those of Cash held on the day (see [balance on a day](balances.md#balance-on-a-day)) |
| Cash        | what the accounts of Cash held on the day                                                                   |
| Taxes due   | the [taxes due](taxes.md#taxes-due) of the tax year of the day and of the tax year before it                |

From them:

- The **liquid cash before taxes** is the banks plus the cash; the **liquid cash** is it less the taxes due; the
  **debts** are what the Borrowed debts open on the day still owe (see [Debts](debts.md#debts-in-the-capital)); the
  **net worth** is the investments plus the liquid cash less the debts. Both keep their sign when more is due than is
  held.
- The taxes due of a tax year are those of the [taxes due](taxes.md#taxes-due): a tax year settled today, from May 1
  of the year after it, is due nothing, also in the capital of a day before it was settled.
- The capital of a period is that of its last day; its start is the day before the period.
- Where the capital is split by type, institution, currency, or month, it is split before taxes: the taxes due belong
  to none of them and are given next to them.
- The **runway** is the net worth, and the liquid cash, at the average spending per month of the last 12 whole months
  before the day, as the [runway](#shared-concept-runway) says. The spending is that of the expense reports by month,
  equal to the [trailing monthly average](#trailing-monthly-average) of the day.
- An account **with a balance** holds something other than 0 in an original currency; an account that holds 0 in
  every currency has none.
- What the portfolio and the accounts could not convert counts as 0 and is named: an account once per currency.

Example: stocks worth 10,000, 5,000 in banks, 500 in cash, and 2,000 of taxes due give a liquid cash of 3,500 and a
net worth of 13,500.

## Shared concept: rate quality

Every report names what it could not convert in the same way: an amount without a rate into the report currency
counts as 0, and the report gives how many such records there are and their original currencies, A to Z. Where a
report also shows how the amounts were converted, it counts the records converted by the rate of their date, of the
nearest date, by a cross rate, and not at all, with the share of those by the rate of their date.

---

### Expense summary

**Purpose.** Show how much went to each category in a period, and how much of it was mandatory, regular, and subscriptions.

![The Expenses Report of the demo](screenshots/expenses-report.png)

**Workflow.**

1. User picks a currency and a year, for example UAH and 2025.
2. The app shows one row per category with its total, mandatory, non-mandatory, regular, non-regular, subscription,
   and non-subscription amounts and their percentages, plus a totals row.

**Rules.**

- [ ] The report covers the requested period, usually a [year period](#shared-concept-year-period), and returns both `period` and its `whole_months` range, plus `is_partial` (true when `period.to` is earlier than December 31 of `period.from`'s year).
- [ ] Only categories with spending in the period are shown.
- [ ] Non-mandatory is the total minus mandatory; non-regular is the total minus regular; non-subscription is the total minus subscription.
- [ ] Each row also carries its converted expense `count`, its four `mandatory x regular` quadrant totals (`mandatory_regular`, `mandatory_non_regular`, `non_mandatory_regular`, `non_mandatory_non_regular`), and its category-relative percentages (`mandatory_of_category`, `non_mandatory_of_category`, `regular_of_category`, `non_regular_of_category`, `subscription_of_category`, `non_subscription_of_category`), and its converted subscription expense count `subscription_count`.
- [ ] Every grand percentage is a share counted among what is above 0: in the totals row the total is 100%, or none when the period adds up to less than 0, and each pair (mandatory and not, regular and not, subscription and not) shares 100% between its two sides; in a category row the total and both sides of every pair are shares among the categories above 0, and every `*_of_category` percentage is the share of a side inside its pair in that category.
- [ ] Rows are sorted by total, largest first, then by category name.
- [ ] The report also gives the slices of the expenses donut over the categories whose total is above 0, largest first: with up to 10 such categories, one slice each; with more, the 9 largest and an `Other` slice (no id, no color) with the sum of the rest and its share among the categories above 0, plus `other_categories` listing the grouped tail categories largest first.
- [ ] The report gives `quadrants` summarizing all four `mandatory x regular` combinations (`fixed_essentials`, `irregular_essentials`, `recurring_lifestyle`, `one_off_discretionary`) with total, share among the quadrants above 0, whole-month average, subscription amount with its share of the quadrant (`subscription`, `subscription_share`), and top 3 contributing categories.
- [ ] The report gives `unconverted` (count of expenses in the period with missing rates and their distinct original currency codes, sorted A->Z) and `rate_matches` (counts of `exact`, `nearest`, `cross`, `missing`, and `exact_percent`).
- [ ] The report gives `annualized_total` (`(whole_months_total / whole_months.months) * 12` when `is_partial`, else `null`), `previous_year_total` (total of the previous calendar year when > 0, else `null`), and `yoy_percent` (comparing `annualized_total` when partial, else `totals.total`, against `previous_year_total`).
- [ ] The report gives `subscriptions` summarizing the subscription expenses of the period: `total`, `share` of the period's total, converted expense `count`, whole-month `monthly_average`, `annualized_total` (`monthly_average * 12` when `is_partial`, else `null`), and the `mandatory` and `non_mandatory` amounts with `mandatory_percent` of the subscription total.

---

### Monthly expense summary

**Purpose.** Show average monthly spending per category, without an incomplete month distorting it.

**Workflow.**

1. User picks a currency and a year.
2. The app shows the same rows as the expense summary with every amount as a monthly average, and the months it averaged over.

**Rules.**

- [ ] Amounts are averaged over [whole months](#shared-concept-whole-months); the report shows that period and the number of months.
- [ ] Percentages are those of the expense summary of the same months.
- [ ] `count` on each row is the average number of converted expenses per whole month (divided by `months`).
- [ ] A period without expenses shows its months and amounts of 0.

---

### Monthly expense timeline

**Purpose.** Show actual month-by-month spending across the year against the whole-month average, plus per-category monthly series for drill-down.

**Workflow.**

1. User picks a currency and a year.
2. The app shows 12 monthly points (January through December) split by mandatory/non-mandatory, regular/non-regular, and subscription/non-subscription, the whole-month average, the peak month, and a 12-month array per active category.

**Rules.**

- [ ] Always returns 12 points (`month` 1..12). Months starting after `period.to` have `future: true` and zero amounts; the month containing `period.to` has `partial: true` when `period.to` is before that month's last day.
- [ ] `average` is the whole-month average total over `whole_months(period)`.
- [ ] `peak_month` is the 1-based month with the highest total (> 0), or `null` when there is no spending.
- [ ] `by_category` returns a 12-element monthly total array for each category with converted spending in the period (excluding zero Unknown).

---

### Original currency mix

**Purpose.** Show how much spending occurred in each original currency and how much relied on exact-day exchange rates.

**Rules.**

- [ ] Groups converted spending in the period by `original_currency`, returning converted `amount`, `percent` of total converted spend, and converted `count`, sorted by `amount` descending then currency code A->Z.
- [ ] Returns `rate_matches` counts (`exact`, `nearest`, `cross`, `missing`) and `exact_percent` across all expenses in the period.

---

### Top expenses

**Purpose.** List the largest individual expenses in a period (overall, within one category, or only subscriptions) to explain spending peaks.

**Rules.**

- [ ] Includes only expenses with a converted amount in the requested currency inside the inclusive period, optionally restricted to `category_id` and to `subscription` (yes or no).
- [ ] Sorted by converted `amount` descending, then `date` descending, then `id` descending.
- [ ] `limit` is 5 by default; a limit that is not a whole number from 1 to 50 is rejected with
      `Invalid limit: <value>. Expected format: a whole number from 1 to 50`.

---

### Expense history

**Purpose.** Show how total, mandatory, and regular spending changed from year to year.

**Workflow.**

1. User picks a currency; the app takes the first and the last year of the [year list](years.md#year-list) and optionally the current year's period.
2. The app shows one point per year with the total, mandatory, non-mandatory, regular, and non-regular amounts, YoY change %, and annualized run-rate when the latest year is partial.

**Rules.**

- [ ] Every year from the first to the last is shown, oldest first, including years without expenses.
- [ ] Each year is a whole calendar year: all its expenses count.
- [ ] A year without expenses, or whose expenses have no converted amount, shows amounts of 0.
- [ ] `yoy_percent` is the percentage change from the preceding year when the preceding year's total is above 0, else `null`.
- [ ] When `current_period` is given and ends before December 31 of its year, that year's point has `partial: true` and `annualized` set to `(whole_months_total / whole_months.months) * 12`; all other points have `partial: false` and `annualized: null`.
- [ ] Both years are required whole numbers; a first year later than the last is rejected with `Year from cannot be later than year to`.

---

### Expense history by category

**Purpose.** Show how spending on every category changed from year to year.

**Workflow.**

1. User picks a currency.
2. The app shows each category's yearly series across the years with its color, cumulative total, and the
   [growth of the selected year](#shared-concept-growth-of-the-selected-year).

**Rules.**

- [ ] Categories with spending in at least one year are shown, sorted by name, each carrying `category_id`, `category`, `color`, `total` across the range, and `growth_percent`, the [growth of the selected year](#shared-concept-growth-of-the-selected-year) (without a selected year, from the first year above 0 to the latest year, a partial year left out, `null` without two such years).
- [ ] Years are those of the [expense history](#expense-history).
- [ ] A category without spending in a year shows 0 for that year.
- [ ] The report gives `subscriptions`: the subscription amount of every year across all categories, its `total` across the range, and `growth_percent` computed as for a category.

---

### Expense comparison

**Purpose.** Compare spending of two periods per category.

**Workflow.**

1. User picks a currency and two years, for example 2024 and 2026.
2. The app shows per category the amount of each period, the difference and its percentage, plus a totals row.

**Rules.**

- [ ] The periods can be given in any order, and can be the same; the same period twice shows differences of 0.
- [ ] Each period, usually a [year period](#shared-concept-year-period), is covered as requested; the report shows
      it.
- [ ] The difference is the second period minus the first; its percentage is a share of the first period's amount.
- [ ] A change from 0 to another amount is 100%; from 0 to 0 it is 0%.
- [ ] Categories with spending in either period are shown, sorted by the size of the difference, largest first
      whether it is an increase or a decrease, then by name; a category without spending in one period shows 0
      there.
- [ ] Problems with a period's dates name the period: `first.from`, `second.to`.
- [ ] The mandatory, the regular, and the subscription expenses of each period are given with their difference, by
      the same rule as the rows.
- [ ] Every category row has the [share](#global-rules) of the category in the total of each period, and the
      **shift**: the share of the second period less that of the first, in percentage points; no shift when either
      share is none. The totals row is the whole of each period.
- [ ] The **share shift list** gives the categories by the amounts of both periods together, largest first, then by
      name, each with its shares and their shift. With more than 10 categories it gives the 9 largest and one row
      `Other` that adds up the rest and says how many categories it holds; with 10 or fewer, no `Other`.

Example: Food at 600 of 1,000 in 2024 and 600 of 2,000 in 2025 has a share of 60% and 30%: a shift of -30 points.

---

### Trailing monthly average

**Purpose.** Show what an ordinary month costs now, from the last whole months, whatever day of the month it is.

**Workflow.**

1. User asks on 15 April 2026 for the average of the last 12 months in UAH.
2. The app shows the spending of `2025-04-01..2026-03-31`, its average per month, the mandatory spending of those
   months and its average per month, and the expenses it could not convert.

**Rules.**

- [ ] The months end on the day given when it is the last day of its month, otherwise on the last day of the month
      before; there are 12 of them unless another number is asked for.
- [ ] The average is the spending of those months divided by their number; the mandatory average is their mandatory
      spending divided by it.
- [ ] The expenses of those months without a rate count as 0 and are named, as the
      [rate quality](#shared-concept-rate-quality) says.
- [ ] A day that is not a real date is rejected with `Invalid date: <value>. Expected format: YYYY-MM-DD`.
- [ ] A number of months that is not a whole number of 1 or more is rejected with
      `Invalid months: <value>. Expected format: a whole number of 1 or more`.

---

### Income summary

**Purpose.** Show what was earned in a period: per category and from dividends, active against passive, and the tax
expected from it.

![The Incomes Report of the demo](screenshots/incomes-report.png)

**Workflow.**

1. User picks a currency and a year, for example EUR and 2025.
2. The app shows one row per income category and one for the dividends with the gross, active, passive, expected tax,
   net income, and count, plus the totals, the donut, the active and passive structure, and the change against the
   year before.

**Rules.**

- [ ] The report covers the requested period, usually a [year period](#shared-concept-year-period), and returns both
      `period` and its `whole_months` range, plus `is_partial`.
- [ ] Amounts follow the [gross income and expected tax](#shared-concept-gross-income-and-expected-tax).
- [ ] A row with nothing in the period is left out; a row of reversals stays and may add up to less than 0.
- [ ] Each row shows its share among the rows above 0, and the tax rate of its category for the year the period
      starts in, or none without a rate above 0; the dividends row has no rate.
- [ ] Rows are sorted by gross, largest first, then by name.
- [ ] The totals add every amount and count of the rows, with the expected tax as a percent of the gross, or none when
      the gross is not above 0.
- [ ] The donut has the rows above 0, largest first: with up to 10, one slice each; with more, the 9 largest and an
      `Other` slice (no row, no color) with the sum of the rest and its share, plus `other_categories` listing the rows
      in it.
- [ ] The structure gives the active and passive income, the share of the passive one, the dividends, the passive
      incomes without the dividends, the passive count, the passive income per whole month, and its run-rate for a
      partial year.
- [ ] The report gives the gross per [whole month](#shared-concept-whole-months) and the
      [change against the year before](#shared-concept-run-rate-and-year-over-year).
- [ ] The report gives `unconverted` (the records and the linked fees without a rate) and `rate_matches` (of the
      records).

---

### Monthly income summary

**Purpose.** Show the average income per month, without an incomplete month distorting it.

**Rules.**

- [ ] Every amount and count of the rows and the totals of the [income summary](#income-summary) of the
      [whole months](#shared-concept-whole-months) is divided by their number; the report shows those months.

---

### Monthly income timeline

**Purpose.** Show actual month-by-month income across the year against the whole-month average.

**Rules.**

- [ ] Always returns 12 points (`month` 1..12), each with its gross, active, passive, expected tax, net income, and
      count. Months starting after `period.to` have `future: true`; the month containing `period.to` has
      `partial: true` when `period.to` is before that month's last day.
- [ ] `average` is the gross of the [whole months](#shared-concept-whole-months) per month.
- [ ] `peak_month` is the month with the highest gross above 0, or `null` without one.
- [ ] `by_row` gives the 12 monthly totals of every row, in the order of the [income summary](#income-summary).

---

### Income currency mix

**Purpose.** Show how much income came in each original currency and how much relied on exact-day exchange rates.

**Rules.**

- [ ] Groups the gross of the records with a rate by their original currency, with its share and count, sorted by
      amount, largest first, then by code A to Z.
- [ ] Returns the rate matches of all the records of the period.

---

### Top incomes

**Purpose.** List the largest incomes and dividends of a period to explain its peaks.

**Rules.**

- [ ] Includes only the records with a rate, optionally of one category, of the incomes or the dividends only, and of
      the passive or the active records only.
- [ ] Sorted by gross, largest first, then the latest date, then the last added.
- [ ] Each record shows its date, description, row, color, the ticker of a dividend, whether it is passive, its
      original amount and currency, and its gross.
- [ ] `limit` is 5 by default; a limit that is not a whole number from 1 to 50 is rejected with
      `Invalid limit: <value>. Expected format: a whole number from 1 to 50`.

---

### Income history

**Purpose.** Show how the income changed from year to year.

**Rules.**

- [ ] Every year from the first to the last is shown, oldest first, with the amounts of the
      [income summary](#income-summary) totals; a year without incomes shows amounts of 0.
- [ ] The expected tax of a year uses the tax rates of that year.
- [ ] `yoy_percent`, `partial`, and `annualized` follow the [expense history](#expense-history).

---

### Income history by category

**Purpose.** Show how the income of every row changed from year to year, and of all passive income together.

**Rules.**

- [ ] Rows with a record in at least one year are shown, sorted by name, each with its color, the gross across the
      range, and `growth_percent`, the [growth of the selected year](#shared-concept-growth-of-the-selected-year).
- [ ] Every year has one total per row, in the order of the rows; a row without income in a year shows 0.
- [ ] `passive` gives the passive income of every year, its total, and `growth_percent` computed as for a row.

---

### Taxes and fees summary

**Purpose.** Show what a period cost besides spending: the taxes paid and still due, and the fees.

![The Taxes & Fees Report of the demo](screenshots/taxes-fees-report.png)

**Workflow.**

1. User picks a currency and a year, for example EUR and 2025.
2. The app shows the taxes by type with their countries, the fees by type with their institutions, the totals, the
   taxes due, the effective tax rate, and the change of the burden against the year before.

**Rules.**

- [ ] The report covers the requested period, usually a [year period](#shared-concept-year-period), and returns both
      `period` and its `whole_months` range, plus `is_partial`.
- [ ] Amounts follow the [taxes and fees](#shared-concept-taxes-and-fees).
- [ ] The totals give the taxes, direct and withheld, with the share of the withheld of the taxes; the commissions,
      the hidden fees, and the fees; the burden with the share of the taxes of it; each share none when its base is
      not above 0.
- [ ] Each type of tax shows its total, direct and withheld parts, count, share among the types above 0, and its
      countries with amount and share among the countries of that type above 0 (`null` below 0), largest first, the
      taxes without a country as one of them.
- [ ] Each type of fee shows its total, count (of commissions, or of transfers with a hidden fee), share among the
      types above 0, and its institutions with amount, share among the institutions of that type above 0 (`null` below
      0), and count, largest first.
- [ ] Types are sorted by total, largest first, then by name; a type with nothing in the period is left out, and a
      type of returns or refunds stays and may add up to less than 0.
- [ ] The report gives the gross income and the effective tax rate of the period.
- [ ] The taxes due are those of the [tax year](taxes.md#taxes-due) the period starts in, whatever its end, including
      its weighted `expected_rate` (`expected` / `gross` * 100, `null` when `gross` is not above 0) and each
      category's `due_percent` (share of `due` among categories with positive due).
- [ ] The report gives the taxes and the fees per [whole month](#shared-concept-whole-months) and the
      [change of the burden against the year before](#shared-concept-run-rate-and-year-over-year).
- [ ] The report gives `unconverted` (the taxes, the commissions, and the hidden fees without a rate) and
      `rate_matches` (of the taxes and the commissions).

---

### Monthly taxes and fees timeline

**Purpose.** Show the taxes and the fees month by month across the year against the whole-month average.

**Rules.**

- [ ] Always returns 12 points (`month` 1..12), each with its taxes, the taxes of every type, the direct and the
      withheld taxes, the commissions, and the hidden fees; a hidden fee is in the month it was received. `future`
      and `partial` follow the [monthly income timeline](#monthly-income-timeline).
- [ ] `average` is the burden of the [whole months](#shared-concept-whole-months) per month.

---

### Taxes by country

**Purpose.** Show to which countries the taxes of a period were paid.

**Rules.**

- [ ] One row per country with its amount, share among the countries above 0, and count; the taxes without a country
      are one row with no country.
- [ ] Sorted by amount, largest first, then by country code, the row without a country last among equals.

---

### Bank commissions

**Purpose.** Show what each bank took: its commissions and the hidden fees of the transfers it received.

**Rules.**

- [ ] One row per institution with its commissions of the types `banking` and `atm`, whether of investing or not, its
      hidden fees, their total, its share among the institutions above 0 (`null` below 0), and their count; commissions
      of the types `broker` and `unknown` are not in them.
- [ ] Sorted by total, largest first, then by name.
- [ ] The report gives the totals of the commissions, the hidden fees, and both, the shares `commissions_percent` and
      `hidden_fees_percent` among their positive parts, the monthly average over the
      [whole months](#shared-concept-whole-months) with `whole_months`, and the number of transfers with a hidden fee
      with a rate.

---

### Top taxes, commissions, and hidden fees

**Purpose.** List the largest taxes, commissions, and hidden fees of a period to explain its peaks.

**Rules.**

- [ ] Includes only the records above 0 with a rate: returns and refunds are not in them, and the hidden fees are not
      commissions.
- [ ] Sorted by amount, largest first, then the latest date, then the last added.
- [ ] Each tax shows its date, description, original amount and currency, amount, type, country, and whether it was
      withheld.
- [ ] Each commission shows its date, description, original amount and currency, amount, type, and
      [institution](#shared-concept-taxes-and-fees).
- [ ] Each hidden fee shows its transfer, received date, the account that received and its institution, and the
      amount in the received currency and in the report currency.
- [ ] `limit` is 5 by default; a limit that is not a whole number from 1 to 50 is rejected with
      `Invalid limit: <value>. Expected format: a whole number from 1 to 50`.

---

### Taxes and fees history

**Purpose.** Show how the taxes and the fees changed from year to year, and against the income.

**Rules.**

- [ ] Every year from the first to the last is shown, oldest first, with its taxes, the taxes of every type, the
      commissions, the hidden fees, and the burden; a year with nothing shows amounts of 0.
- [ ] Every year shows its gross income and its effective tax rate.
- [ ] `yoy_percent` is the change of the burden against the year before; it, `partial`, and `annualized` follow the
      [expense history](#expense-history).

---

### Taxes and fees trends

**Purpose.** Show how total taxes, each tax type, commissions, and hidden fees changed across years.

**Rules.**

- [ ] Returns a row for all taxes (`taxes`), one row per tax type with activity in the range (`tax:{type}`), one for
      commissions (`commissions`), and one for hidden fees (`hidden_fees`), each with one point per year of the range,
      oldest first, and its cumulative total.
- [ ] `growth_percent` is the [growth of the selected year](#shared-concept-growth-of-the-selected-year).

---

### Investments summary

**Purpose.** Show what the portfolio is worth and what it did in a period.

![The Investments Report of the demo](screenshots/investments-report.png)

**Workflow.**

1. User picks a currency and a year, for example EUR and 2025.
2. The app shows the portfolio at the start and at the end of the year, its trades, its gains, its dividends, and
   what investing cost.

**Rules.**

- [ ] The report covers the requested period, usually a [year period](#shared-concept-year-period), and returns both
      `period` and its `whole_months` range, plus `is_partial`.
- [ ] Amounts follow the [investments](#shared-concept-investments).
- [ ] `start` is the portfolio on the day before the period and `end` on its last day, each with its cost, value,
      unrealized gain, and return; the change of the value against the start is none when the start value is not
      above 0.
- [ ] The report gives the basis change, the structure share (`structure_percent`: cost basis of market value, or market
      value of cost basis at a loss, `null` when that part is below zero), the basis change share (`basis_change_percent`:
      start basis of end basis, or end of start when reduced, `null` when that part is below zero), the buys, the
      sells, the net invested, the market gain, the realized gain of the sales of the period, and the number of trades.
- [ ] The report counts the stocks and the brokers with an open position on the last day.
- [ ] The dividends give their gross, taxes, commissions, net, and count; the gross and the net per
      [whole month](#shared-concept-whole-months); the run-rate of the net of a partial year; and the
      [change of the gross against the year before](#shared-concept-run-rate-and-year-over-year).
- [ ] The commissions give their total, trading, service, and average per trade; the taxes their total.
- [ ] The report gives the warnings of the portfolio, and `unconverted` names the trades, the dividends, and the fees
      without a rate, each once.

---

### Holdings

**Purpose.** Show what the portfolio holds on the last day of a period, and what each part of it did in the period.

**Rules.**

- [ ] `group_by` is `asset_class`, `stock`, or `broker`; any other is rejected with
      `Invalid group_by: <value>. Expected format: asset_class, stock, or broker`.
- [ ] One row per group with an open position on the last day, with its cost, value, unrealized gain, return, and
      weight: its share of the value of every broker as one pool.
- [ ] A stock row also gives its quantity, asset class, trading currency, and the close used with its day.
- [ ] A row has parts, each with its quantity (of a stock), cost, value, share of the row, and return: the brokers that
      hold a stock, or the stocks of an asset class or of a broker.
- [ ] A row gives what its group did in the period: buys, sells, dividends with their taxes, commissions, and net,
      the taxes, and the commissions of investing.
- [ ] Rows and parts are sorted by value, largest first, then by name.
- [ ] The totals are of every broker as one pool, with what every group did, the service commissions included.

---

### Monthly investments timeline

**Purpose.** Show the trades, the portfolio, and the dividends month by month across the year.

**Rules.**

- [ ] Always returns 12 points (`month` 1..12), each with its buys and sells, the cost, value, and unrealized gain of
      its last day, its dividends, their taxes, and the net dividends. `future` and `partial` follow the
      [monthly income timeline](#monthly-income-timeline); a partial month is valued on the last day of the period,
      and a month still to come has a cost and a value of 0.
- [ ] `buys_average` and `dividends_average` are the buys and the dividends of the
      [whole months](#shared-concept-whole-months) per month.

---

### Portfolio currency mix

**Purpose.** Show in which currencies the stocks held on the last day of a period are traded.

**Rules.**

- [ ] One row per trading currency with the value of its stocks, its share of the whole value, and the number of
      stocks; the stocks without a trading currency are one row with no currency.
- [ ] Sorted by value, largest first, then by currency, the row without a currency last among equals.

---

### Investment commissions

**Purpose.** Show what trading and keeping the investments cost, and at which institution.

**Rules.**

- [ ] The report gives the trading, the service, and all the commissions of investing of the period, the share of the
      trading ones, the trades, and the average per trade.
- [ ] One row per institution with its trading, service, and all commissions, its share among the institutions above
      0, its trades, and its average per trade. A trading commission is of the broker of its trade; a service
      commission as the [investments](#shared-concept-investments) say.
- [ ] Sorted by total, largest first, then by name.
- [ ] `unconverted` names the commissions without a rate.

---

### Dividends

**Purpose.** Show what the stocks paid in a period, and what was left of it after taxes and commissions.

**Rules.**

- [ ] The report gives the gross, the taxes, the commissions, the net, and the count of the dividends of the period,
      the share of the net of the gross (none when the gross is not above 0), the net per
      [whole month](#shared-concept-whole-months), and the run-rate of the net of a partial year.
- [ ] One row per stock with its gross, taxes, commissions, net, count, and share of the gross among the stocks above
      0, largest gross first, then by ticker.
- [ ] A tax dated after the period is of the period of its own date.
- [ ] `unconverted` names the dividends, their External charges, and the fees linked to dividends without a rate,
      each once.

---

### Investments history

**Purpose.** Show how the portfolio grew from year to year.

**Rules.**

- [ ] Every year from the first to the last is shown, oldest first, with the cost, the value, the unrealized gain, and
      the return of its last day; a year before the first investment shows amounts of 0.
- [ ] Every year shows the change of its value against the end of the year before, none when that is not above 0.
- [ ] Every year shows its buys, sells, dividends, taxes, and commissions.
- [ ] The year of the current period is `partial` when that period ends before December 31; it is valued on the last
      day of that period, and its buys, sells, dividends, taxes, and commissions stop on that day.

---

### Investments trends

**Purpose.** Show the yearly series of Portfolio Value, Cost Basis, Dividends, and Commissions, with the growth of the
selected year.

**Rules.**

- [ ] Returns four rows in fixed order: `market_value`, `cost_basis`, `dividends`, and `commissions`.
- [ ] Each row has one point per year of the range, oldest first, equal to the corresponding figures of
      [investments history](#investments-history), with `partial` marking a current year ending before December 31.
- [ ] `growth_percent` is the [growth of the selected year](#shared-concept-growth-of-the-selected-year).
- [ ] Rejects a non-default currency or a year range out of order, as in [investments history](#investments-history).

---

### Investments all time

**Purpose.** Show what every position ever held returned up to a day.

**Rules.**

- [ ] `group_by` is checked as in the [holdings](#holdings); the day must be a real day.
- [ ] One row per group of every position ever held, open and closed, with what was invested (every buy), the cost,
      the unrealized and the realized gains, the dividends, the taxes, and the commissions up to the day.
- [ ] The net return is the unrealized gain plus the realized gain plus the dividends, less the taxes and the
      commissions; its percent is of what was invested, none when that is not above 0.
- [ ] A group is closed only when every position of it is sold out.
- [ ] Rows are sorted by net return, largest first, then by name.
- [ ] The totals are of every broker as one pool and hold the service commissions no row has, plus `fees`
      (`taxes + commissions`) and each component's percentage of what was invested, `null` when that is not above 0.

---

### Cash flow summary

**Purpose.** Show where the income of a period went: taxes, fees, expenses, investments, and the cash left.

![The Cash Flow Report of the demo](screenshots/cash-flow-report.png)

**Workflow.**

1. User picks a currency and a year, for example EUR and 2025.
2. The app shows the income of the year, what was taken from it, and what was left, with the share of each.

**Rules.**

- [ ] The report covers the requested period, usually a [year period](#shared-concept-year-period), and returns both
      `period` and its `whole_months` range, plus `is_partial`.
- [ ] Figures follow the [cash flow](#shared-concept-cash-flow): the gross income with its incomes and dividends, the
      taxes, the fees with their commissions and hidden fees, the net income, the expenses, the net savings, the net
      invested, the liquid cash, the savings rate, and the invested rate.
- [ ] The net income and the net savings are given as a percent of the gross income, none when it is not above 0;
      the liquid cash as a percent of the net savings, none when they are not above 0.
- [ ] The breakdown gives the expenses, the net invested, the taxes, the fees, and the liquid cash, largest first,
      which always add up to the gross income; each part above 0 has its percent of the gross income, and no part has
      one when the gross income is not above 0.
- [ ] `monthly_average` gives every figure of the [whole months](#shared-concept-whole-months) per month.
- [ ] The net savings and the net invested are compared with the
      [year before](#shared-concept-run-rate-and-year-over-year).
- [ ] `unconverted` names the records without a rate, each once.

---

### Monthly cash flow timeline

**Purpose.** Show the cash flow month by month across the year.

**Rules.**

- [ ] Always returns 12 points (`month` 1..12), each with every figure of the
      [cash flow](#shared-concept-cash-flow) and its savings rate; a month without records shows amounts of 0.
      `future` and `partial` follow the [monthly income timeline](#monthly-income-timeline).
- [ ] `gross_income_average` and `net_savings_average` are the gross income and the net savings of the
      [whole months](#shared-concept-whole-months) per month.
- [ ] `totals` gives every figure of the period.

---

### Cash flow history

**Purpose.** Show how the income and where it went changed from year to year.

**Rules.**

- [ ] Every year from the first to the last is shown, oldest first, with every figure of the
      [cash flow](#shared-concept-cash-flow) and its savings rate; a year without records shows amounts of 0.
- [ ] Every year shows the change of its net savings against the year before, none when that is not above 0.
- [ ] The year of the current period is `partial` when that period ends before December 31; its figures stop on the
      last day of that period, and it shows the run-rate of its gross income.

---

### Cash flow trends

**Purpose.** Show the multi-year trajectory of each cash flow line and its growth in the selected year.

**Rules.**

- [ ] Returns seven rows in order: `gross_income`, `taxes`, `fees`, `net_savings`, `expenses`, `net_invested`, and
      `liquid_cash`.
- [ ] Each row has one point per year of the range, oldest first, equal to the corresponding year of
      [Cash flow history](#cash-flow-history), with `partial` set for a current period ending before December 31.
- [ ] `growth_percent` is the [growth of the selected year](#shared-concept-growth-of-the-selected-year).

---

### Capital summary

**Purpose.** Show what is owned on the last day of a period, how it changed since the start, what it is made of, how
long it would last, and what made the change.

![The Capital Report of the demo](screenshots/capital-report.png)

**Workflow.**

1. User picks a currency and a year, for example EUR and 2025.
2. The app shows the capital on December 31, 2025 and on December 31, 2024, the change of each part, the composition,
   the runway, and the change split into cash flow and market gain.

**Rules.**

- [ ] The report gives the [capital](#shared-concept-capital) of the start and of the end, and the change of the net
      worth, the liquid cash, and the investments in amount and as a percent of the start; no percent when the start
      is not above 0.
- [ ] It gives the taxes due of each tax year with something due, oldest first.
- [ ] It counts the accounts with a balance and the stocks held on the last day.
- [ ] The composition splits the capital before taxes by type (investments, banks, cash), by institution (a broker
      with its portfolio and its money, Cash as one), and by currency (a stock by its trading currency, a balance by
      its original currency); each part has its [share](#global-rules). A part of 0 is not listed by institution or
      currency, which come largest first. By type it has the part Debts too, below zero, while something is owed; the
      page names it under the chart.
- [ ] It gives the average spending per month, the runway of the net worth and of the liquid cash, and the change of
      each runway against the start in months; none when either has no runway.
- [ ] The change is split so that the start plus the **cash flow** plus the **market gain** is the final net worth:
      the market gain is the change of the market value of the portfolio less the net invested, and the cash flow is
      the change of the liquid cash less the change of the debts, plus the net invested, the money the period brought,
      wherever it went. Money moved from an account into stocks changes neither, nor does money borrowed or repaid.
- [ ] It passes on the warnings of the portfolio of the last day: stocks sold beyond what was held, and stocks without
      a price, a currency, or a rate.

Example: a net worth of 5,200 at the start, a liquid cash that grew by 1,000, buys less sells of 780, and a portfolio
worth 1,000 more give a cash flow of 1,780, a market gain of 220, and a final net worth of 7,200.

---

### Capital accounts

**Purpose.** Show what every account holds on the last day of a period and what is left after the taxes due.

**Rules.**

- [ ] Every account [with a balance](#shared-concept-capital) on the last day is listed, largest first, with its institution, whether it is a
      bank or cash, what it holds, and its share of the accounts.
- [ ] An account gives the currency it holds, or none when it holds several; each currency of it, also one of 0, has its original
      amount, its converted amount, its share of the account, and its date, largest first.
- [ ] The report gives the totals of the banks and of the cash, the taxes due, and the total after them, with its
      sign.
- [ ] The accounts without a rate are named.

---

### Monthly capital timeline

**Purpose.** Show how the capital moved month by month across the year.

**Rules.**

- [ ] Always returns 12 points (`month` 1..12) of the year the period starts in, each with the investments, the
      banks, the cash, and their total before taxes on the last day of the month, and the change of the total against
      the month before; January has no change.
- [ ] The month the period ends in before its last day is `partial` and of the last day of the period; a month that
      starts after the period is `future`, with amounts of 0 and no change.
- [ ] The taxes due of the last day of the period are given next to the months.

---

### Runway scenarios

**Purpose.** Show how long the capital would last if spending dropped to the essentials, stayed as it is, or grew,
and how much the passive income adds.

**Workflow.**

1. User picks a currency and a year.
2. The app shows the net worth and the liquid cash of the last day, the net passive income per month, and three
   scenarios, each with its runway without and with the passive income.

**Rules.**

- [ ] The spending is of the last 12 whole months before the last day: **minimum** is the mandatory expenses only,
      **baseline** all expenses, **stress** all expenses plus 30%, each per month.
- [ ] The net passive income per month is the passive income of those months less its expected tax (see
      [gross income and expected tax](#shared-concept-gross-income-and-expected-tax)), divided by 12.
- [ ] Each scenario gives the [runway](#shared-concept-runway) of the net worth and of the liquid cash at its
      spending, and with the passive income at its spending less the net passive income, with the months gained.
- [ ] A scenario whose spending the net passive income covers is `covered`: with the passive income the capital
      lasts with no end, so it has no runway and no months gained.
- [ ] The net passive income is given as a percent of the spending of each scenario; none when the spending is not
      above 0.

Example: a net worth of 25,100, spending of 1,000 a month, and a net passive income of 225 a month last 25 months
without the passive income and 32 months with it: 7 months gained.

---

### Capital history

**Purpose.** Show how the capital grew from year to year.

**Rules.**

- [ ] Every year from the first to the last is shown, oldest first, with the [capital](#shared-concept-capital) of
      December 31, the change of its net worth against the year before (none when that is not above 0), its average
      spending per month, and its runway.
- [ ] The year of the current period is `partial` when that period ends before December 31; its capital is of the
      last day of that period.

---

### Capital trends

**Purpose.** Show the multi-year trend lines of net worth, investments, liquid cash, and physical cash for the Capital Report's History tab.

**Rules.**

- [ ] Returns four rows in order: `net_worth`, `investments`, `liquid_cash`, and `cash`, each with one point per year from `history` (oldest first, `partial` on the current period when it ends before December 31).
- [ ] `growth_percent` is the [growth of the selected year](#shared-concept-growth-of-the-selected-year).

---

### Debts summary

**Purpose.** Show what the user owes and is owed at the end of a period, how much of it came back in the period, and
what the debts cost or earned.

![The Debts Report of the demo](screenshots/debts-report.png)

**Workflow.**

1. User picks a currency and a year, for example EUR and 2026, and opens Reports → Debts.
2. The app shows You Owe, Owed to You, Debt Progress of each direction, and Debt Cost Spotlight.

**Rules.**

- [ ] The **rest** of a debt on a day is To repay less its repayments dated by that day, in the currency of the debt;
      zero for a debt that starts later or is closed by then, and never below zero. It is the same figure the
      [capital](#shared-concept-capital) takes off as the debts (see [Debts](debts.md#debts-in-the-capital)).
- [ ] Amounts are in the report currency: a rest at the stored rate of its day, a repayment at the rate of its date,
      Amount and To repay at the rate of the Start. One without a rate counts as 0, and its debt is named once in
      Unconverted. To repay is the value stored now, also for past years.
- [ ] **You Owe** is the rest of the Borrowed debts at the end of the period, equal to the debts of the capital of
      that day; **Owed to You** is the same of the Lent debts and is never part of the capital.
- [ ] **Debt Progress** of a direction: Repaid is the repayments of the period, a repayment above the rest counting
      whole; Left is the rest at the end of the period; Owed in the year is Repaid plus Left. From before is the rest
      on the day before the period, New is To repay of the debts that start in the period, and the percent of Repaid
      is of From before plus New: above 100% on an overpayment.
- [ ] The **difference** of a debt is To repay less Amount, named Cost, Earned, or Forgiven as on
      [Debts](debts.md#close-and-reopen); zero has no name.
- [ ] **Debt Cost Spotlight** gives the debts closed in the period by direction, by hand or by their repayments, with
      their count, Amount, To repay, the difference, and its percent of Amount; then the debts open at the end of the
      period whose To repay differs from Amount, as an expected difference, with a list of those debts, the largest
      percent first. A debt closed by hand counts with the To repay its Close fixed. It is hidden without a row.
- [ ] The Lent parts are shown only when a Lent debt is open some day of the period.

Example: 5,000 owed from 2025, a loan of 12,000 taken in 2026, and 11,000 repaid in 2026 give Repaid 11,000 (65%),
Left 6,000, and You Owe 6,000.

---

### Monthly debts timeline

**Purpose.** Show how what is owed moved month by month across a year.

**Rules.**

- [ ] Always 12 months, January first, of the year the period starts in; each direction gives the rest at the end of
      the month, New (To repay of the debts that start in the month), and Repaid in the month.
- [ ] New and Repaid count only inside the period, so the months add up to the [debts summary](#debts-summary); the
      month of the end of the period is partial, its rest of that day. Future months are empty.
- [ ] The page shows one direction at a time, Borrowed or Lent; the toggle is shown only while the Lent parts of the
      [debts summary](#debts-summary) are.

---

### Open and closed debts

**Purpose.** List the debts open at the end of a period, and those closed in it.

**Rules.**

- [ ] **Open Debts** lists the debts open at the end of the period with Name, Direction, To repay, what was repaid by
      then, the rest, Progress (of To repay in the currency of the debt), the Deadline, and the status: Overdue when the
      Deadline is before the end of the period, else Open. The nearest Deadline comes first, none last.
- [ ] **Closed Debts** lists the debts closed in the period, by hand or by their repayments, with Amount, To repay,
      Repaid, the difference with its name and percent, and Closed On, newest first.
- [ ] A row of either opens the debt on Data → Debts with its details; Back returns to the report.

---

### Debts history

**Purpose.** Show how the debts moved from year to year.

**Rules.**

- [ ] Every year from the first to the last, oldest first, gives for each direction the rest at December 31, New,
      Repaid, and the difference of the debts closed in it.
- [ ] The year of the current period is `partial` when that period ends before December 31; it is of that period.
- [ ] A year is equal to the [debts summary](#debts-summary) of that year.

---

### Debts trends

**Purpose.** Show the multi-year lines of the debts for the History tab of the Debts report.

**Rules.**

- [ ] Gives You Owe (the rest at the end of each year) and Borrowed (To repay of the new Borrowed debts), and Owed to
      You and Lent the same of the Lent debts only when Lent debts exist; each with one point per year of the
      [debts history](#debts-history).
- [ ] `growth_percent` is the [growth of the selected year](#shared-concept-growth-of-the-selected-year).

---

### Cash flow comparison

**Purpose.** Compare where the income of two periods went.

![Year Comparison of the demo](screenshots/year-comparison.png)

**Workflow.**

1. User picks a currency and two years, for example EUR, 2024, and 2025.
2. The app shows for each figure of the cash flow the amount of each year and the change, and the share of each part
   of the income in each year with its shift.

**Rules.**

- [ ] The figures are the gross income, the taxes, the fees, the expenses, the net invested, the net savings, and the
      liquid cash, in this order, each of the [cash flow](#shared-concept-cash-flow) of its period.
- [ ] The first period is the base and the second the compared one: the **change** is the second less the first, and
      its percent is of the first; no percent when the first is not above 0. No change is marked good or bad.
- [ ] Each period gives its range.
- [ ] The expenses, the taxes, the fees, the net invested, and the liquid cash of each period have their share of what
      is above zero among them, which adds up to 100%, and the shift of the share in percentage points. A part that is
      not above zero has no share and no shift.
- [ ] Each period is equal to the [cash flow summary](#cash-flow-summary) of that period, and its expenses to the
      totals of the [expense comparison](#expense-comparison).
- [ ] A record without a rate counts as 0 and is named for its period, each once.
- [ ] Problems with a period's dates name the period: `first.from`, `second.to`.

Example: a gross income of 1,000 in 2024 and 1,500 in 2025 changes by 500, 50%; expenses of 500 of 1,000 in 2024
and 800 of 2,000 in 2025 have shares of 50% and 40%: a shift of -10 points.

---

### Capital comparison

**Purpose.** Compare what was owned at the end of two periods, what it was made of, and how long it would last.

**Workflow.**

1. User picks a currency and two years, for example EUR, 2024, and 2025.
2. The app shows the capital of December 31 of each year with its change, the runway of each with its change, and the
   capital by type and by currency with the shift of the shares.

**Rules.**

- [ ] The [capital](#shared-concept-capital) of a period is that of its last day, equal to the end of the
      [capital summary](#capital-summary) of that period, with its composition and its runway.
- [ ] The net worth, the liquid cash, the investments, the taxes due, and the debts have the change of the
      [cash flow comparison](#cash-flow-comparison): the second less the first, its percent of the first, none when
      the first is not above 0.
- [ ] The runway of the net worth and of the liquid cash of each period has its change in months; none when either
      period has no runway.
- [ ] By type, the investments, the banks, and the cash before taxes have the amounts of each period, their change,
      their shares of the capital before taxes, and the shift of the shares. The debts are no part of them: the page
      shows them as a row under Taxes Due, only while either period owes.
- [ ] By currency, every currency either period holds is listed, largest first by both periods together, with the
      same columns; a currency one period does not hold is 0 there.
- [ ] Each period passes on the warnings of its portfolio and names what has no rate.
- [ ] Problems with a period's dates name the period: `first.from`, `second.to`.

Example: a net worth of 1,700 at the end of 2024 and 1,950 at the end of 2025 changes by 250, 14.7%; at spending of
200 and 100 a month it lasts 8 and 19 months: 11 months more.
