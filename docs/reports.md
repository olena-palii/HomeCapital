# Reports

## Purpose

Show where money goes and how spending changes over time, with every amount in one chosen currency: totals and
shares per category, monthly averages, year-by-year history, and a side-by-side comparison of two periods.

## Capabilities

- [Expense summary](#expense-summary) — totals and shares per category for a period
- [Monthly expense summary](#monthly-expense-summary) — average spending per month per category for a period
- [Expense years](#expense-years) — the years that have expenses, to pick a period from
- [Expense history](#expense-history) — total, mandatory, and regular spending per year
- [Expense history by category](#expense-history-by-category) — spending of every category per year
- [Expense comparison](#expense-comparison) — two periods side by side, in total and per month

## Global rules

- [ ] Reports are in one currency, which must be a default currency; any other currency is rejected with
      `Currency <code> is not a default currency`.
- [ ] Amounts are the expenses' converted amounts in that currency (see [Expenses](expenses.md)); expenses without a
      converted amount are left out.
- [ ] A period is given by a start and an end date, both required, both included, written `YYYY-MM-DD`. A start
      later than the end is rejected with `Date from cannot be later than date to`. An end in the future is
      accepted.
- [ ] Every category row shows the category's id and name; the totals row is named `Total`.
- [ ] A percentage or an average whose base is 0 is 0.
- [ ] Amounts and percentages are not rounded.

## Shared concept: data months

Reports cover only the months that hold data, so months before the first expense, and months whose expenses are not
loaded yet, do not count as months without spending:

- Data months run from the 1st day of the month of the first expense to the last day of the month of the last
  expense, in any currency, converted or not. The first and the last month count as whole; when the last month is
  the current one, it ends today.
- A requested period is narrowed to the data months. A month without expenses between the first and the last one
  stays in the period as a month without spending.
- When the period shares no date with the data months, or there are no expenses at all, the report is empty and shows
  the period as requested.

Example, with the first expense on `2024-06-10` and today `2026-10-14`:

| period requested         | last expense `2026-10-14` | last expense `2026-08-20` |
| ------------------------ | ------------------------- | ------------------------- |
| `2024-01-01..2024-12-31` | `2024-06-01..2024-12-31`  | `2024-06-01..2024-12-31`  |
| `2026-01-01..2026-12-31` | `2026-01-01..2026-10-14`  | `2026-01-01..2026-08-31`  |
| `2030-01-01..2030-12-31` | empty                     | empty                     |

## Shared concept: whole months

Monthly averages use only the whole calendar months of the period inside the [data months](#shared-concept-data-months),
so a month still in progress does not lower the average:

- The start moves to the next 1st unless it is a 1st; the end moves back to the end of the previous month unless it
  is a month's last day. The months of the first and the last expense count as whole.
- Amounts are divided by the number of these months.
- When the period holds no whole month, it is kept and amounts are divided by the number of calendar months it
  touches.

Example, with the first expense on `2024-06-10` and the last one today, `2026-10-14`:

| period requested         | months averaged over     | months |
| ------------------------ | ------------------------ | ------ |
| `2024-01-01..2024-12-31` | `2024-06-01..2024-12-31` | 7      |
| `2024-06-15..2024-12-31` | `2024-07-01..2024-12-31` | 6      |
| `2026-01-01..2026-12-31` | `2026-01-01..2026-09-30` | 9      |
| `2026-10-01..2026-10-31` | `2026-10-01..2026-10-14` | 1      |

---

### Expense summary

**Purpose.** Show how much went to each category in a period, and how much of it was mandatory and regular.

**Workflow.**

1. User picks a currency and a year, for example UAH and 2025.
2. The app shows one row per category with its total, mandatory, non-mandatory, regular, and non-regular amounts and
   their percentages, plus a totals row.

**Rules.**

- [ ] The period follows the [data months](#shared-concept-data-months) rules, and the report shows it.
- [ ] Only categories with spending in the period are shown.
- [ ] Non-mandatory is the total minus mandatory; non-regular is the total minus regular.
- [ ] Every percentage is a share of the period's total: in the totals row the total is 100%, mandatory plus
      non-mandatory is 100%, and regular plus non-regular is 100%; in a category row both pairs add up to the
      category's share.
- [ ] Rows are sorted by total, largest first, then by category name.

---

### Monthly expense summary

**Purpose.** Show average monthly spending per category, without an incomplete month distorting it.

**Workflow.**

1. User picks a currency and a year.
2. The app shows the same table as the expense summary with every amount as a monthly average, and the months it
   averaged over.

**Rules.**

- [ ] Amounts are averaged over [whole months](#shared-concept-whole-months); the report shows that period and the
      number of months.
- [ ] Percentages are those of the expense summary of the same months.
- [ ] An empty period shows 0 months and amounts of 0.

---

### Expense years

**Purpose.** Let the user pick a year that has data.

**Workflow.**

1. User opens the reports.
2. The app lists the years that have expenses, newest first.

**Rules.**

- [ ] Every expense counts, in any currency, converted or not.
- [ ] Years without expenses are not listed; with no expenses at all the list is empty.

---

### Expense history

**Purpose.** Show how total, mandatory, and regular spending changed from year to year.

**Workflow.**

1. User picks a currency.
2. The app shows one point per year with the total, mandatory, non-mandatory, regular, and non-regular amounts.

**Rules.**

- [ ] Every year that has expenses is shown, oldest first.
- [ ] Each year shows its period, narrowed to the [data months](#shared-concept-data-months), so a partial first
      or current year can be labelled.
- [ ] A year whose expenses have no converted amount shows amounts of 0.

---

### Expense history by category

**Purpose.** Show how spending on every category changed from year to year.

**Workflow.**

1. User picks a currency.
2. The app shows one line per category across the years.

**Rules.**

- [ ] Categories with spending in at least one year are shown, sorted by name.
- [ ] Years and their periods are those of the [expense history](#expense-history).
- [ ] A category without spending in a year shows 0 for that year.

---

### Expense comparison

**Purpose.** Compare spending of two periods per category, in total and per month.

**Workflow.**

1. User picks a currency and two years, for example 2024 and 2026.
2. The app shows per category the amount of each period, the difference and its percentage, the monthly average of
   each period, and the monthly difference and its percentage, plus a totals row.

**Rules.**

- [ ] The periods can be given in any order, and can be the same; the same period twice shows differences of 0.
- [ ] Each period is narrowed to the [data months](#shared-concept-data-months) for its amounts, and averaged
      over its own [whole months](#shared-concept-whole-months) for its monthly averages; the report shows both.
- [ ] The difference is the second period minus the first; its percentage is a share of the first period's amount.
      The monthly difference and its percentage follow the same rule over the monthly averages.
- [ ] Categories with spending in either period are shown, sorted by name; a category without spending in one period
      shows 0 there.
- [ ] Problems with a period's dates name the period: `first.from`, `second.to`.
