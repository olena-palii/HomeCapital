# Years

## Purpose

Give every page the same years to pick from, each with the dates that hold data, so that a report of a year does not
count months before the user started recording, or months still to come, as months without money spent or earned.

## Capabilities

- [Year list](#year-list) — every year from the first to the last record, with its period, to pick a year from

## Global rules

- [ ] Years and dates come from the dated records of [Expenses](expenses.md), [Incomes](incomes.md),
      [Dividends](dividends.md), [Investments](investments.md), [Crypto Investments](crypto-investments.md),
      [Taxes](taxes.md), [Commissions](commissions.md), the written balances of [Balances](balances.md), the sides
      of [Transfers](transfers.md), the records of [Debts](debts.md), and [Transactions](transactions.md).
      Categories, currencies, and rates do not count.
- [ ] Records count in any currency, converted or not.

## Shared concept: year period

The period of a year is its calendar year, from January 1 to December 31, narrowed to the dates that hold data:

- It starts no earlier than the 1st day of the month of the earliest record, in any of those tables.
- It ends no later than today.
- It does not depend on the latest record: a past year whose records stop in August still runs to December 31.

Example, with the earliest record on `2021-03-10`, no records after `2024-08-15`, and today `2026-10-26`:

| year | period                   |
| ---- | ------------------------ |
| 2021 | `2021-03-01..2021-12-31` |
| 2023 | `2023-01-01..2023-12-31` |
| 2024 | `2024-01-01..2024-12-31` |
| 2026 | `2026-01-01..2026-10-26` |

---

### Year list

**Purpose.** Let the user pick a year on any page.

**Workflow.**

1. User opens any page.
2. The app lists the years, oldest first, each with its [period](#shared-concept-year-period).

**Rules.**

- [ ] Every year from the year of the earliest record to the year of the latest record is listed, including years
      without records in between. Example: records in 2021 and 2024 give 2021, 2022, 2023, 2024.
- [ ] The year a tax was paid for is listed too, when it is before the year of the earliest record or after the year
      of the latest one; a year before the dates that hold data has its whole calendar year as its period. Example: a
      tax paid on `2025-02-10` for 2022, with the earliest record in 2024, gives 2022, 2023, 2024, 2025.
- [ ] The list ends with the year of the latest record, even when the current year is later.
- [ ] With no records at all the list holds only the current year, from January 1 to today.
- [ ] The list follows the records: after the only record of the first year is deleted, that year is no longer
      listed.
