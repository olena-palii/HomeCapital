Status: Approved (2026-12-16)

# Design — Debts in Reports

Status: Approved (2026-12-16)

## Problem

The capital already takes off what Borrowed debts owe, but the user cannot see how much they owe or are owed over a
year, how much of it came back, and what the debts cost. Capital Change Attribution does not add up when a debt
changes, and Year Comparison shows Debts as a bar of the capital.

## Figures

- **Rest of a debt on a day**: To repay less its repayments dated by that day, in the currency of the debt; zero for a
  debt that starts later or is closed by then. `DebtService.owedOn` already gives the sum of the Borrowed ones; the
  report reads the same figure for each debt, for both directions.
- **Amounts in the report currency.** A rest on a day is at the stored rate of that day, a repayment at the rate of
  its date, Amount and To repay at the rate of the Start. One without a rate counts as 0 and is named in Unconverted.
- **To repay** is the value stored now, also for past years.
- **Difference** of a closed debt: To repay less Amount. Borrowed above zero **Cost**, below zero **Forgiven**; Lent
  above zero **Earned**, below zero **Forgiven**; zero has no name. The Debts page shows Forgiven for Borrowed too.
- **Owed to You** and every Lent figure never enter the capital; Lent parts are hidden when no Lent debt has a figure
  in the period.

## Changes of existing reports

- **Capital Change Attribution**: `cash_flow = change of liquid cash - change of debts + net invested`, so
  `start + cash_flow + market_gain = final`. No new step.
- **Year Comparison, capital**: `CapitalComparison` gets `debts: CapitalComparisonValue`, what the Borrowed debts owe on
  each side. `by_type` no longer has Debts, so it is no bar and no part of Share Shift. The page shows Debts as a
  footer row under Taxes Due, negative, with the danger tone when not zero, only when either side owes.
- **Capital Composition**: the part Debts gets `View in Debts Report →`.
- Nothing else of Capital Report or Year Comparison changes.

## Debts Report

`Reports → Debts`, after Capital, title `Debts Report`, icon `Handshake`. Year, period, and currency as every report.

- **KPI**:
  - **You Owe**: the rest of Borrowed debts at the end of the period, equal to Debts of Capital on that day.
  - **Owed to You**: the same of Lent debts, noted as not in the capital.
  - **Debt Progress** (`KpiSplitCard`, span 2): a bar per direction, Repaid and Left, Left being the rest at the end of
    the period. `Owed in the year = Repaid + Left`. Repaid is the repayments of the period; a repayment above the
    rest still counts all of it, and Left is never below 0. The percent of Repaid is of what the year had to repay:
    From before, the rest at the start of the period at the rate of that day, plus New, To repay of the debts that
    start in the period at the rate of their Start; it goes above 100% on an overpayment.
- **Debt Cost Spotlight** (Insights): the debts closed in the period by direction, with their count, Amount, To repay,
  Difference, and its percent of Amount; then the Borrowed and Lent debts open at the end of the period whose To repay
  differs from Amount, as an expected difference, with a list of those debts, the largest percent first. Hidden when
  it has no row.
- **Monthly Debts Timeline**: a bar per month, the rest at the month end; the tooltip has the rest, New (To repay of
  the debts that start in the month), and Repaid in the month. A toggle Borrowed / Lent, shown only with Lent debts.
  Future months are empty.
- **Open Debts**: the debts open at the end of the period: Name, Direction, To repay, Repaid by then, Rest, Progress,
  Deadline, Status (Open, or Overdue when the Deadline is before the end of the period); nearest Deadline first,
  none last.
- **Closed Debts**: the debts closed in the period, by hand or by repayments: Name, Direction, Amount, To repay,
  Repaid, Difference with its name and percent, Closed On; newest first.
- A row of either table opens the debt on Data → Debts. Every section exports as the sections of other reports do.
- **Debts History**: a bar per year, the rest at its end, with the toggle; a table of the year, Owed at end, New,
  Repaid, Difference of the debts closed in it. The current year is of its period.
- **Trends**: You Owe and Borrowed (To repay of new Borrowed debts), and Owed to You and Lent when Lent debts exist,
  each with its growth across whole years.

Example, 2026, CZK:

```
You Owe 6 000        Owed to You 300
Debt Progress   Borrowed  Repaid 11 000 (65%) · Left 6 000      (5 000 from 2025 + 12 000 new)
Debt Cost       Closed Borrowed (1)  Amount 10 000  To repay 10 500  +500 Cost  +5.0%
```

## Public interface

`DebtReportService` (in `electron/services/debt-reports.ts`), listed in `methods`:

- `summary(options: ReportPeriodOptions): Result<DebtSummaryReport>`: the KPI, Debt Progress, and the spotlight.
- `monthlyTimeline(options: ReportPeriodOptions): Result<DebtTimelineReport>`.
- `openDebts(options: ReportPeriodOptions): Result<DebtListReport>`, `closedDebts(options): Result<DebtListReport>`.
- `history(options: DebtHistoryOptions): Result<DebtHistoryPoint[]>`, `trends(options): Result<DebtTrends>`.

Options are checked as every report checks them (`periodReportIssues`, `historyIssues`). DTOs:

```
DebtSides<T> = { borrowed: T; lent: T }
DebtProgress = { owed: number; repaid: number; left: number; from_before: number; new: number;
  repaid_percent: number | null }   // owed = repaid + left; repaid_percent = repaid / (from_before + new)
DebtSummaryReport = { period, symbol, you_owe: number, owed_to_you: number, progress: DebtSides<DebtProgress>,
  spotlight: { closed: DebtSides<DebtCostRow>, open: DebtSides<DebtCostRow & { debts: DebtCostLine[] }> },
  has_lent: boolean, unconverted }
DebtCostRow = { count: number; amount: number; to_repay: number; difference: number; percent: number | null }
DebtCostLine = { id, name, amount, to_repay, difference, percent }
DebtTimelinePoint = { month, borrowed: { rest, new, repaid }, lent: { rest, new, repaid }, partial, future }
DebtListRow = { id, name, direction, currency, amount, to_repay, repaid, rest, progress, deadline, status,
  closed_on, difference }
DebtHistoryPoint = { year, partial, borrowed: { rest, new, repaid, difference }, lent: { ... } }
DebtTrends = { rows: { key: 'you_owe' | 'borrowed' | 'owed_to_you' | 'lent', growth_percent, points }[] }
```

`DebtService` gets a plain `ledger(): DebtLedger[]`, not in `methods`: every debt with Amount, To repay, Start,
Deadline, the date it closed, and its repayments with their dates in its currency. `owedOn` and `DebtReportService`
both work out the rest from it, by one pure function, so You Owe and Debts of Capital cannot differ.

## Data model

None. No migration.

## Module shape

- `electron/services/debt-reports.ts`: `DebtReportService`, a new report domain.
- `electron/services/debts.ts`: `ledger` and the rest of a debt on a day.
- `electron/services/capital-reports.ts` (Attribution), `electron/services/comparison-reports.ts` (`debts`).
- `src/pages/DebtsReportPage.tsx`, `src/pages/reports/debt-columns.ts`; the menu item; the Debts row of
  `YearComparisonPage.tsx`; the link of the part Debts in `CapitalReportPage.tsx`; Forgiven in
  `src/pages/shared/debt-views.ts`.

## Architecture map

`docs/architecture/grand-capital.c4`: the description of `reports` adds `debt-reports over debts`, and the relation
`reports -[types]-> debts` adds the ledger of the Debts report.

## Boundaries

- The rules of report services in `electron/README.md` apply: `DebtReportService` only reads, through `DebtService`
  and the stored rates, never converts or fetches, and takes its periods from the caller.
- One owner of the figure: what a debt still owes on a day is worked out only from `DebtService.ledger`; Capital and
  Year Comparison take Debts from `CapitalReportService`, as they take Taxes Due.
- `tests/unit/reports-crosscheck` gets data with debts and checks:
  - the steps of Attribution add up to the final net worth;
  - You Owe of the Debts report, Debts of Capital, and Debts of Year Comparison are equal on the same day;
  - the months of the timeline and the years of the history agree with the summary, and the trends with the history.
