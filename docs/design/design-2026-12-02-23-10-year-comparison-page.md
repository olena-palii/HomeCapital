Status: Approved (2026-12-02)

# Design — Year Comparison Page

## Problem

The backend compares two periods (`comparisonReports.cashFlow`, `comparisonReports.capital`,
`expenseReports.comparison`), but every page of the Comparison menu is a placeholder. This release builds one page
that puts two years side by side in three tabs: the cash flow, the capital, and the expenses. It is built on the Year
Comparison Backend release, and on the Cash Flow and the Capital Report page releases.

## Public interface

### Backend

No addition: every value comes from `comparisonReports.cashFlow`, `comparisonReports.capital`, and
`expenseReports.comparison` as they are.

### Menu (`src/layout/menu.ts`)

The section Comparison of the Reports tab has one item, **Year Comparison**: the id `comparison/years`, the title
`Year Comparison`, the icon `GitCompareArrows`. The ids `comparison/expenses`, `comparison/incomes`,
`comparison/investments`, and `comparison/capital` are removed.

### `YearComparisonPage` (`src/pages/YearComparisonPage.tsx`)

```ts
/** In `src/pages/reports/useReport.ts`, next to `ReportScope`. */
type ComparisonScope = { a: number; b: number; currency: string; currencySymbol: string };

type YearComparisonPageProps = {
  /** The two years of the header and the currency. */
  scope: ComparisonScope;
  onOpenCurrencies?: () => void;
};
```

It follows the comparison page pattern of `user-interface.md` 4.8: the years come from the "{Year A} vs {Year B}"
dropdowns of the header, Year A is the base (`first`) and Year B the compared one (`second`). Each side is the
period of its year in the year list, so the current year ends today. The page has the title with the refresh pill
and three tabs: **Cash Flow** (default), **Capital**, **Expenses**. Each tab asks its own call when it is first
opened and again when a year or the currency changes.

The comparison bar stands above the tabs, in one block with them as the period bar of a report page:
`Report Period:` with the period of each year after its year. Under it are the warnings of the tab in sight, so they
change with the tab: for Cash Flow and for Capital a warning per year names the records without a rate of that side,
with their count, their currencies, and a link to Currencies; Expenses has none. While the tab in sight has not
answered yet, the bar keeps the two periods.

The sections stay out of sight until the first call of the page has answered (`firstLoad` of `ReportPage`), so the
page appears in its final layout, and `App` keeps the page left in sight until then. A tab opened later does not hide
the sections again.

Both dropdowns may show the same year; then every difference is zero. A year without records is compared as zero:
the page shows zeros or the empty state of a section, never an error for missing data. The page has no link to Data.

**Differences.** A difference is shown as the amount with its sign and, where a column or a card has it, the change
in percent with its sign, in the color of its direction by 4.8; a difference of zero has the no-change color. The
favorable direction:

- a rise is favorable for Gross Income, Net Savings, Net Invested, Liquid Cash, and every figure of the capital;
- a rise is unfavorable for Taxes, Fees, and every figure of the expenses.

A change without a percent (the base is not above zero) shows the amount only. A share shift is shown in percentage
points ("+2.4 pp") without a color: a share is neither good nor bad.

**Tables.** Every column of a comparison table sorts its rows on a click of its header; the bold last row and the
rows of the footer keep their place.

The chart section of a tab has a subtitle in each mode, with the two years of the header; the tables have none:

| Section                                     | `Amounts`                                     | `Shares`                                 |
| ------------------------------------------- | --------------------------------------------- | ---------------------------------------- |
| Cash Flow Comparison                        | `Change from {A} to {B}`                      | `Shares of gross income`                 |
| Capital Composition Comparison, By Type     | `Change from {A} to {B}, grouped by type`     | `Shares of capital, grouped by type`     |
| Capital Composition Comparison, By Currency | `Change from {A} to {B}, grouped by currency` | `Shares of capital, grouped by currency` |
| Biggest Movers / Expense Share Shift        | `Top 10 categories by change`                 | `Shares of all expenses`                 |

**Cash Flow**

1. **Indicators**, four cards: Gross Income, Expenses, Net Savings, Net Invested, each with the difference, the
   change in percent, and the values of Year A and Year B.
2. **Cash Flow Comparison**: the toggle `Amounts` (default) or `Shares`. `Amounts` draws a row per figure for Gross
   Income, Taxes, Fees, Expenses, and Net Invested: an arrow from the value of Year A to the value of Year B, and
   the difference with its percent on the right. `Shares` draws one stacked bar per year of the five parts of the
   gross income (Expenses, Taxes, Fees, Invested, Liquid Cash) as shares, with the shares of a year in the tooltip,
   without a share of either year the section shows its
   empty state. Export PNG `cash-flow-comparison-{mode}-{A}-vs-{B}-{currency}.png`, the mode being `total` or
   `share`.
3. **Detailed Comparison Table**: Item, {Year A}, {Year B}, Difference, Change %, for Gross Income, Taxes, Fees,
   Expenses, Net Invested, Liquid Cash, and a bold row Net Savings. It follows the mode of the chart: the amounts of
   the two periods, or, for `Shares`, the shares of the five parts with Share Shift in place of the two last
   columns. Export CSV `cash-flow-comparison-{mode}-{A}-vs-{B}.csv`.

**Capital**

The capital of a year is that of the last day of its period, which for the current year is today.

Under the comparison bar the tab also warns of what the portfolio of either year could not work out, in one warning box
with a line per year and kind: `{year}: Sold more than held: {tickers}` for stocks sold more than held, and
`{year}: {n} stocks without a price: {tickers}` for stocks without a price. Without such stocks there is no box.

1. **Indicators**, four cards: Net Worth, Liquid Cash, Investment Portfolio, each with the difference, the change in
   percent, and the two values, and Capital Runway with the two runways of the net worth and their change. A runway
   and its change are written by `formatRunway` and `formatRunwayDelta`, in years and months by the rules of the
   Capital report. A year without a runway reads `No expenses in the last 12 months`, and the change is then a dash.
2. **Capital Composition Comparison**: the toggle `By Type` (default) or `By Currency`, and `Amounts` (default) or
   `Shares`. `Amounts` draws a row per row of the group with an arrow from Year A to Year B; `Shares` draws one
   stacked bar per year of the rows as shares. Export PNG
   `capital-comparison-{group}-{view}-{A}-vs-{B}-{currency}.png`, the view being `paired` or `share`.
3. **Capital Comparison Table**: Component, {Year A}, {Year B}, Difference, Change %, with the group toggle of the
   chart. By type: Investment Portfolio, Banks, Physical Cash, then in the footer Taxes Due, a negative amount in
   red without a difference, and a bold Net Worth. By currency: a row per currency and a bold Net Worth. Export CSV
   `capital-comparison-{group}-{A}-vs-{B}.csv`, with Taxes Due after the rows and before Net Worth.

**Expenses**

1. **Indicators**, four cards: Expenses, Mandatory, Regular, Subscriptions, each with the difference, the change in
   percent, and the two values.
2. **Biggest Movers**, with the toggle `Amounts` (default) or `Shares`: the arrows of the Cash Flow tab for the 10
   categories with the largest change of the amount, largest first. A row per category has an arrow from Year A to
   Year B in the color of the category and the difference with its percent, green for a drop and red for a rise. In
   the mode `Shares` the section is titled **Expense Share Shift** and draws one stacked bar per year of the rows of
   the share shift list as shares: every category when there are 10 or fewer, otherwise the 9 largest and Other.
   Export PNG `expenses-comparison-{mode}-{A}-vs-{B}-{currency}.png`.
3. **Expense Comparison Table**: Category, {Year A}, {Year B}, Difference, Change %, every category by the size of
   its change, largest first, with a bold Total row. It follows the mode of the chart: the amounts of the two
   periods, or, for `Shares`, the shares of each category with Share Shift in place of the two last columns, by the
   size of the shift and without a Total row. Export CSV `expenses-comparison-{mode}-{A}-vs-{B}.csv`.

### `App` (`src/App.tsx`)

`App` shows `YearComparisonPage` for `comparison/years` with the two years of the header and the currency, and
opens it as a report: the page left stays in sight until the comparison has shown its sections, and a click on
its menu item while it is open does nothing, so the page keeps its tab and scroll.

### Components (`src/components/reports/`)

- `ComparisonCard` (new): one indicator with the difference in the color of its direction by 4.8, the change in
  percent as a badge, and the values of the two years. It takes a preformatted difference for a value that is not an
  amount.
- `PairedBarsChart` (new): a row per group with its name and one mark on a scale shared by the rows, from the least
  value or zero to the greatest value or zero, so a value below zero stands left of zero. The mark is a hollow dot
  at the value of Year A and a line from it to the value of Year B that ends in an arrowhead pointing at Year B, all
  in the color of the group, or in the color of the Other part of the charts for a group without one; there is no track behind the line. The
  arrow is at least 24 px long from the center of the dot to its tip, with a head of 10 px: for a smaller change the
  tip keeps the place of Year B and the dot stands 24 px before it. Equal values, a difference under 0.005, draw the
  dot alone. The value of Year B stands at the tip as a compact amount. The difference with its percent is on the
  right in the color of its direction, the only place of that color in a row; the favorable direction is given for
  the chart and may be given for a group. The zero line is drawn when the scale crosses zero. The legend has a
  hollow dot for Year A and an arrow for Year B; the tooltip of a row has the two exact values and the difference.
- `ShareShiftChart` (new): a legend of the parts and one stacked horizontal bar per year of shares that add up to
  100%, with the shares of a year in the tooltip.
- `ComparisonBar` (new): the bar of the two periods, the warning of each side, and a slot for more warnings under
  them.
- `ReportTable` gains a column kind for a difference by 4.8 (`difference`), one for a share shift (`shareShift`),
  the flag `signed` for a percent column that shows its sign, and `footerRows`: rows in `<tfoot>` above the Total
  row that are not sorted. In an exported file (`report-csv.ts`) a difference is its amount with the sign, a share
  shift its percentage points with the sign, a signed percent has its sign, and the Total row of `reportCsv` is
  optional.
- `ReportTable`, for every report: a third click on a sorted column clears the sort, so the rows return to the order
  the page gave them; `onSortChange` then gets `null`, and a CSV file follows the order the table shows.
- `runway.ts`: `formatRunway` and `formatRunwayDelta`, how a runway and its change are written.
- `ReportSection` and `ChartTooltip` are used as they are.
- `src/styles/chart-colors.ts`: the parts of the cash flow take the colors of the Cash Flow report, and the types
  of the capital those of the Capital report (`investments`, `banks`, `cash`). A part without a color of its own,
  such as Other of the expenses, takes `other`, the color of the donut Other slice, in the arrows and in the
  shares. The currencies of the capital have no color of their own and take the fallback palette in their order.

## Data model

None.

## Module shape

No new folder.

- `src/pages/YearComparisonPage.tsx`: the page, with `useReport` and `useReportExport`.
- `src/pages/reports/comparison-columns.ts`: the columns of the three tables.
- `src/pages/reports/years.ts`: `comparisonYears(a, b)`, the periods of the two years from the year list.
- `src/pages/reports/useReport.ts`: `ComparisonScope`.
- `src/components/reports/report-csv.ts`: the two new column kinds and `signed` of `ReportColumn`.
- `src/App.tsx`, `src/layout/menu.ts`: the page and its one menu item.
- `src/components/reports/`, `src/gallery/`: the new and the changed components, each in the gallery.
- Tests: `tests/component/pages/YearComparisonPage.test.tsx`; `tests/component/layout/App.test.tsx` for the menu and
  the header's two years; `tests/component/reports/` for the five new components and `ReportTable`.
- Docs: `docs/design/user-interface.md`: 3.3 has the one item of Comparison, 4.8 gains the share shift and the
  comparison bar, and 6 has Comparison: Years in place of Comparison: Expenses; the roadmap items of the expense
  comparison become this page.

## Architecture map

None: the page joins `Pages`.

## Boundaries

- `src/README.md`: the page reaches the main process only through `window.api` and imports only types from `@ipc`
  and `@services`; `components/reports` takes props only, and Recharts stays inside it; every new or changed
  component is in the gallery in the same commit; colors through role classes and `chart-colors.ts`, values through
  `format/formatters.ts`.
- `user-interface.md` 4.7 and 4.8: the page never sums records, never converts, and works out no difference, no
  percent, and no share: each comes from the backend. It decides only which direction is favorable.
- A number that adds up records of several pages of Data is not a link.
- This release is built after the Year Comparison Backend release, and after the Cash Flow and the Capital Report
  page releases.
