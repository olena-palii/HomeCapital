# Plan: Built-in Rule Vacations

Status: Approved (2026-12-13)

## Reference

[design-2026-12-13-01-32-vacations-rule.md](../design/design-2026-12-13-01-32-vacations-rule.md)

Part of release 0.84.0 on the branch `built-in-rules`. Migration `0041_built_in_rules` is regenerated once, in
part 1. Each part is its own commit.

## Behaviors to test

### 1. The rule and its proposal

Owner: `tests/unit/proposals/proposals.vacations.test.ts` (new).

1. `a transaction dated within a period, with a Sure proposal of an expense of a chosen category, gets a Choice of
the result category first and its own category second`
2. `the same transaction dated a day before the first date or a day after the last date keeps its Sure proposal, and
one dated on the first or on the last date gets the Choice`
3. `a proposal of a category that is not chosen, of an income, and of a transfer stays as it is`
4. `a Suggestion of a chosen category becomes a Choice, and a Choice of two categories gets the result category as a
third option, the first`
5. `a rule that already gives the result category gets no option, and stays Sure`
6. `two rules that agree on a chosen category both get the option and give one Choice of two, not a Conflict`
7. `the option is covered with its rule: a rule of a higher priority that gives another category leaves no Choice`
8. `the rule gives nothing while it is disabled, has no result category, no chosen category, or no period`
9. `a transaction the conditions of Vacations do not fit keeps its Sure proposal within a period`
10. `Approve of the option makes the expense with the result category, and Approve of the other option the expense
with its own`
11. `batchApprove leaves a transaction with the Choice of Vacations pending`
12. `of gives the option as a match with the names of the rule of the user and Built-in: Vacations`
13. `a period added, removed, or changed gives the proposals of the transactions of its dates again`
14. `a transaction imported after the rule was set gets the Choice`
15. `pending of Vacations counts the transactions it added an option to`

### 2. Writing the rule

Owner: `tests/unit/rules/rules.builtin.test.ts`.

16. `a new database has Vacations enabled, the sixth built-in rule, with no category, no categories, no periods, and
the result No category`
17. `update of Vacations stores the result category, the categories, the periods, and the conditions, and a field not
sent stays`
18. `the periods are listed with the latest first date first`
19. `a category that is not stored fails Category not found, as the result and in the categories`
20. `a wrong date fails Date is not valid, a last date before the first The last date is before the first, and the
same period twice The period is listed twice`
21. `a name, a priority, a limit, a level, or results sent to Vacations fail A built-in rule keeps its name and its
result`
22. `categories, periods, or a result category sent to another rule fail`
23. `Remove All Data gives Vacations no category, no categories, no periods, and no conditions`

### 3. Categories

Owner: `tests/unit/categories/categories.references.test.ts`.

24. `a category that is the result of Vacations, or one of its categories, is not deleted, and the reason names
rules`

### 4. Files

Owners: `tests/unit/rules/rules.file.test.ts` (25 to 27), `tests/unit/data-transfer` and `tests/unit/db/migrator`
tests that count the built-in rules (28).

25. `a rules file writes Vacations with its category and categories by name, its periods, and its conditions, and
reads them back`
26. `a rules file with a category of Vacations the database does not have fails the rule with its place`
27. `a rules file without Vacations leaves the stored one as it is`
28. `the migration and Export All have six built-in rules`

### 5. Page Classification Rules

Owner: `tests/component/pages/ClassificationRulesPage.test.tsx`.

29. `Edit of Vacations opens its dialog with Enabled, Result category, Categories, Dates, and Conditions, and no
Priority and no matches`
30. `Add puts a period above the ones added, the latest first, and remove takes one away`
31. `Save of Vacations sends enabled, category_id, category_ids, periods, and conditions`
32. `a message of the service is shown under its field`
33. `Rule Details of Vacations shows its result, its categories, its dates, and its conditions`

### 6. Not tested

- `src/gallery/`: the dialog and the details of Vacations.
- `docs/classification-rules.md`, `docs/design/user-interface.md`, `electron/README.md`, `CHANGELOG.md`.

## Out of scope

- A result category per period, and a mark of a vacation on an expense.
- Proposals of anything but an expense: incomes, transfers, refunds.
- Expenses already approved: the rule changes proposals only.
- A priority and limits of Vacations.
