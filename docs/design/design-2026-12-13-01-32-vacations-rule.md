# Design: Built-in Rule Vacations

Status: Approved (2026-12-13)

## Problem

On a vacation the usual expenses (groceries, restaurants, transport) belong to the vacation, but the rules of the
user propose their usual categories as Sure, and a batch approves them. The user needs the app to stop and ask
during the dates of a vacation, and only then: at any other time the same rules stay Sure.

## Examples

The rule as the user set it:

| Result             | Categories                        | Dates                                              |
| ------------------ | --------------------------------- | -------------------------------------------------- |
| Expense · Vacation | Groceries, Restaurants, Transport | 2027-07-01 to 2027-07-14, 2026-12-24 to 2026-12-31 |

| Transaction       | Proposal of the rules of the user | Proposal with Vacations                           |
| ----------------- | --------------------------------- | ------------------------------------------------- |
| SILPO, 2027-07-03 | Expense · Groceries, Sure         | Choice: Expense · Vacation, Expense · Groceries   |
| SILPO, 2027-07-20 | Expense · Groceries, Sure         | Expense · Groceries, Sure                         |
| Cafe, 2027-07-05  | Expense · Restaurants, Suggestion | Choice: Expense · Vacation, Expense · Restaurants |
| Shop, 2027-07-06  | Choice: Groceries, Pharmacy       | Choice: Expense · Vacation, Groceries, Pharmacy   |
| Rent, 2027-07-02  | Expense · Housing, Sure           | Expense · Housing, Sure                           |
| Hotel, 2027-07-02 | Expense · Vacation, Sure          | Expense · Vacation, Sure                          |

## Behavior

- Vacations is the sixth built-in rule, of the kind `vacation`, listed after Tax withheld of income. It has
  `enabled`, one result category of expenses, a set of categories of expenses it applies to, and a list of periods,
  each a first and a last date, both counted, and optional conditions, as every built-in rule has. It has no
  priority of its own, no limits, and no level. A new database has it enabled with no category, no period, and no
  condition.
- The conditions narrow the transactions it applies to: with `Description does not contain "RENT"` a transaction
  with that text keeps its usual proposal on a vacation too.
- It finds no target. For a transaction that has a proposal, dated within one of the periods, that every condition
  of the rule fits, every rule of the user that counts with an option Expense of one of the categories gets one more
  option, Expense of the result category, the first of its options. A rule of one result so gives two options, and
  the proposal is a Choice; a rule of several results gives one more. The option is Sure, a Suggestion, or one of a
  Choice: the level of the rule does not matter.
- The option is added once per rule, and not to a rule that already has the result category among its options. Two
  rules that agreed before still agree: both get the option. A Conflict stays a Conflict.
- The option counts at the priority of the rule it is added to, so it is covered by a rule of a higher priority
  exactly as that rule is.
- Approve of the option makes the expense with the result category, as an option of a rule of the user does. The
  match names both rules: the rule of the user and `Built-in: Vacations`.
- The rule gives nothing while it is disabled, has no result category, no category, or no period. The date read is
  the date of the transaction; a period may be in the future.
- `pending` and `conflicts` of Vacations count the transactions it added an option to, as those of a built-in rule
  whose target a rule of the user took.

## Public interface

`RuleService` (in `electron/services/rules.ts`):

- `update(id, patch)` of Vacations takes `enabled`, `category_id`, `category_ids`, `periods`, and `conditions`; a
  field not sent stays. The conditions are checked as those of every rule. Any other field fails with `A built-in rule keeps its name and its result`.
  - `category_id`: an expense category or null; one that is not stored fails `Category not found`.
  - `category_ids`: expense categories, each once; one that is not stored fails `Category not found`.
  - `periods`: `{ date_from, date_to }[]`, dates `YYYY-MM-DD`; a wrong date fails `Date is not valid`, a last date
    before the first `The last date is before the first`, the same period twice `The period is listed twice`.
    Periods may overlap. They are stored and listed with the latest first date first.
- `list`, `get`, `export`: a rule row has `vacation_category_ids: number[]` and `periods: { date_from, date_to }[]`,
  empty for every other rule. The result category of Vacations is its one result (`results[0]`), and `result` is
  its label, `Expense · Vacation`, or `No category`. Its level is `choice`.
- `exportFile` / `importFile`: Vacations is written with `category` and `categories` by name, `periods`, and its
  conditions; a name
  the database does not have fails the rule with its place, as a result of a rule of the user does.
- `resetBuiltIn` gives it no category, no categories, no periods, and no conditions.

`CategoryService.delete`: a category Vacations has as its result or in its set is not deleted; the reason names
rules, as for a result of a rule of the user.

`ProposalService`: no new method. `of(id)` gives the added option as a match with `rules` of two names.

## Data model

`rules.kind` gets `vacation`. The result category of Vacations is a row of `rule_results` (`create`, `expenses`,
`category_id`, position 0), written only by `update` of the rule.

New table `rule_categories`:

| column      | type    | notes                                    |
| ----------- | ------- | ---------------------------------------- |
| rule_id     | INTEGER | references `rules`, cascade              |
| category_id | INTEGER | references `categories`; unique per rule |

New table `rule_periods`:

| column    | type    | notes                                                                             |
| --------- | ------- | --------------------------------------------------------------------------------- |
| rule_id   | INTEGER | references `rules`, cascade                                                       |
| date_from | TEXT    | `YYYY-MM-DD`                                                                      |
| date_to   | TEXT    | `YYYY-MM-DD`, check `date_to >= date_from`; unique with `rule_id` and `date_from` |

Candidates: Vacations writes one candidate, without a target, for every transaction dated within one of its
periods that its conditions fit, as a rule of the user writes one for a transaction it fits. They are written
again when the rule is written and when a transaction is written.

Views:

- `counting_candidates` (`countingOptions`): after the options of the rules of the user are made, one more row per
  transaction and rule for which the transaction has a candidate of the enabled rule of the kind `vacation` and
  the rule has an option of `expenses` with a category of `rule_categories`: the key and the label
  of the result of Vacations, `rule_id` of the rule of the user, `with_rule_id` of Vacations, position -1, the
  level and the priority of the rule. No row when the rule already has an option of that key.
- `rules_with_conditions`: `vacation_category_ids`, `periods`, `kind_order` 6 for `vacation` (7 for `custom`),
  `result` and `level` of Vacations as above.

Migration `0041_built_in_rules` is regenerated with the two tables, the views, and the row of Vacations. A dev
database that ran the migration of this branch is recreated.

## Module shape

- `electron/db/schema/ruleCategories.ts`, `electron/db/schema/rulePeriods.ts`: the tables.
- `electron/db/schema/proposalCandidates.ts`, `electron/db/schema/rules.ts`: the views.
- `electron/services/rules.ts`: the fields of Vacations in `update`, the files, and `resetBuiltIn`.
- `electron/services/proposals.ts`: the candidates of Vacations, the values of the added option on Approve, and
  its match.
- `electron/services/built-in-rules.ts`: `vacation` finds no target; `BUILT_IN_FIRST.vacation`.
- `src/pages/ClassificationRulesPage.tsx`: the dialog and the details of Vacations.

No new domain.

## User interface

Dialog of Vacations (wide): the switch Enabled; **Result category**, a dropdown of the expense categories;
**Categories**, a multi-select of the expense categories; under it **Dates**: First date and Last date with
**Add**, then the periods added, the latest first, each with a remove button; then **Conditions (optional)**, as in the dialog of
every built-in rule. No Priority and no matches. Rule Details shows Result, Categories, a line each, Dates, a line
each period, and Conditions.

## Architecture map

None.

## Boundaries

- What the proposal of a transaction is stays worked out in the views; `proposal_options` is written only by
  `ProposalOptions`, and the write of a rule, of `rule_categories`, and of `rule_periods` works its rows out again
  as the write of a rule does today.
- Vacations reads no status and no record; it adds an option only to options that count. Whether its conditions
  fit a transaction is decided in code, by `fits`, and stored as its candidate; the views never read a condition.
- A built-in rule still has no result of the user: the row of `rule_results` of Vacations is its fixed kind of
  result with a chosen category, and `results` sent with an update still fails.
