# Design: Classification Rules

Status: Approved (2026-12-07)

## Problem

Every record is made of a transaction by hand: the user opens each pending transaction, picks a table, and fills the
dialog, although most transactions repeat. The user needs to say once what a kind of transaction is, by any value
the statement gives, see what the app proposes for every pending transaction and why, and approve one or many at
once.

## Stages

1. **Prototype in the gallery**, reviewed before stage 2: the page Classification Rules, the dialog of a rule with
   its list of conditions, the columns Proposal and Level of the tab Pending, the section Proposal of the details
   with one match and with several, and the toast of Approve for a selection. Invented data. No table, no service.

   The prototype also shows the built-in rules of later releases, so the pages have their place before any is
   built:
   - on Classification Rules, rows with a lock icon and the tooltip `Built-in rule`, listed first:
     `Opposite side of transfer`, `Commission of transaction`, `Refund of operation`, each with its result
     (`Transfer to it`, `Commission linked`, `Refund linked`), its level, Pending, and Conflicts; the filter Type
     (All, Built-in, Custom);
   - the dialog of a built-in rule: Enabled, its limits (days, a percent of the amount), optional conditions of
     fields that narrow it, the result shown and fixed, and Level. A built-in rule is not added and not deleted;
   - on Reconciliation, a proposal with a target: the labels `Transfer to Privat card`, `Refund of ...`,
     `Commission of ...` in the column Proposal, the results Transfer and Refund in the filter Proposal, and in
     the details a candidate with a card of the other transaction or the record it found.

2. **Storage, services, and pages**, for the rules of the user only. No built-in rule, no limit, and no target is
   stored or worked out in this release.

## Examples

Rules:

| #   | Name                     | Conditions, all of them                                               | Result                                         | Level      |
| --- | ------------------------ | --------------------------------------------------------------------- | ---------------------------------------------- | ---------- |
| 1   | Zero amount              | Amount equals `0`                                                     | Ignore                                         | Sure       |
| 2   | Silpo groceries          | Description contains `silpo`                                          | Expense · Groceries                            | Sure       |
| 3   | Silpo-Food counterparty  | Counterparty is `Silpo-Food LLC`                                      | Expense · Groceries                            | Suggestion |
| 4   | Silpo at Monobank        | Description contains `SILPO`; Institution is one of `Monobank`        | Expense · Household                            | Sure       |
| 5   | Monthly salary           | Description contains `salary`; Amount greater than `0`                | Income · Salary                                | Suggestion |
| 6   | XTB tax withholding      | Transaction Type is one of `WHT`, `Tax`; Institution is one of `XTB`  | Tax · tax, incomes                             | Sure       |
| 7   | Groceries (non-pharmacy) | Bank Category is `Groceries`; Description does not contain `pharmacy` | Expense · Groceries                            | Suggestion |
| 8   | Online store             | Description contains `ONLINE STORE`                                   | Expense · Household, Expense · Clothes, Ignore | Choice     |

Pending transactions:

| Transaction                                    | Proposal            | Level     | Why                                   |
| ---------------------------------------------- | ------------------- | --------- | ------------------------------------- |
| Privat `-45.00` `SILPO 123 KYIV`               | Expense · Groceries | Sure      | the rule 2                            |
| Privat `-45.00` `Silpo`, from `Silpo-Food LLC` | Expense · Groceries | Sure      | the rules 2 and 3 give one result     |
| Monobank `-45.00` `Silpo`                      | Several matches     | Conflict  | the rules 2 and 4 give different ones |
| Privat `+12.00` `SILPO REFUND`                 | Expense · Groceries | Sure      | the rule 2; the expense is `-12.00`   |
| Privat `0.00` `Card check`                     | Ignore              | Sure      | the rule 1                            |
| Privat `-30.00` `ONLINE STORE 77`              | 3 options           | Choice    | the rule 8 offers three results       |
| Privat `-20.00` `Pharmacy`                     | none                | Unmatched | no rule fits                          |

## Public interface

### Rule

A rule is a name, a list of conditions, and a list of results. It fits a transaction when every condition does.
"Either of two" is written as `is one of` within one field, or as two rules with the same results. A rule with
several results offers them to choose from, in their order: a shop that sells everything cannot know the category.

`RuleDto`:

| Field      | Type                   | Note                         |
| ---------- | ---------------------- | ---------------------------- |
| name       | text                   | required                     |
| enabled    | boolean                | default `true`               |
| conditions | `RuleCondition[]`      | at least one                 |
| results    | `RuleResult[]`         | at least one, in their order |
| level      | `sure` or `suggestion` | default `suggestion`         |
| priority   | whole number           | default `0`; may be negative |

`RuleResult`:

| Field              | Type                                                       | Note                             |
| ------------------ | ---------------------------------------------------------- | -------------------------------- |
| action             | `create` or `ignore`                                       |                                  |
| table              | `expenses`, `incomes`, `taxes`, `commissions`, `dividends` | with `create` only               |
| category_id        | number                                                     | `expenses`: required             |
| income_category_id | number                                                     | `incomes`: required              |
| tax_type           | a tax type                                                 | `taxes`; default `unknown`       |
| tax_base           | a tax base                                                 | `taxes`; default `unknown`       |
| commission_type    | a commission type                                          | `commissions`; default `unknown` |

`RuleCondition = { field, operator, values }`: one value for most operators, two for `between`, one or more for
`is one of`, `is not one of`, `contains one of`, `does not contain any of`, `starts with one of`,
`does not start with any of`, `ends with one of`, and `does not end with any of`, none for `is empty` and
`is not empty`.

Fields, by kind:

| Kind   | Fields                                                                                                                                                                                                                                                      |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| text   | Description, Counterparty, Counterparty Account, Bank Category, Transaction Type, Direction, Bank Status, Reference, Transaction ID, Variable Symbol, Constant Symbol, Specific Symbol, Commission Type, Commission Description, External Commission, Asset |
| number | Amount (signed: below zero is money out), Bank Original Amount, Exchange Rate, Balance After, Commission, Counterparty Amount, Quantity, Price                                                                                                              |
| choice | Institution, Account, Currency, Bank Original Currency, Commission Currency, Counterparty Currency                                                                                                                                                          |
| date   | Date, Bank Date                                                                                                                                                                                                                                             |

Operators, by kind:

| Kind   | Operators                                                                     |
| ------ | ----------------------------------------------------------------------------- |
| text   | the text operators, then the number operators                                 |
| number | the number operators, `is empty`, and `is not empty`, then the text operators |
| choice | is one of, is not one of                                                      |
| date   | before, after, between                                                        |

- The text operators are is, is not, is one of, is not one of, is empty, is not empty, contains, does not contain,
  contains one of, does not contain any of, starts with, does not start with, starts with one of, does not start
  with any of, ends with, does not end with, ends with one of, does not end with any of. The number operators are
  equals, does not equal, greater than, less than, and between.
- A text field and a number field take both: a text field offers the text operators, then the number operators; a
  number field offers the number operators with `is empty` and `is not empty`, then the other text operators.
- A text operator on a number compares the number as text, written without trailing zeros and without thousands
  separators (`-1250.5`, `100`): `Amount ends with ".99"` fits `-12.99`.
- A number operator on text reads the text as a number only when the whole text, without the spaces around it, is
  a number: `5411` is, also with spaces around it, `5411 Groceries` is not. Text that is not a number fits only
  `does not equal`, as a transaction without the value does: `Bank Category between 3000 and 3299` fits `3050`,
  and every transaction fits exactly one of `equals 5411` and `does not equal 5411`.
- The values of a number operator are numbers, and those of a text operator text, on any field.
- Text is compared ignoring case, in any alphabet, and the spaces around it: `silpo` fits `SILPO 123 KYIV`,
  `сільпо` fits `СІЛЬПО`.
- Numbers are compared at two decimals; `between` and the dates include both ends.
- A transaction without the value fits `is empty` and every negative operator: `is not`, `is not one of`,
  `does not contain`, `does not contain any of`, `does not start with`, `does not start with any of`,
  `does not end with`, `does not end with any of`, and `does not equal`; it fits no other operator.
- An operator of a list fits a value that any of its values fits by the operator of one value (`contains one of`
  as `contains`), and its negative one a value that none of them fits.
- A condition is written as a line of a reason that lists its values: `Description contains one of "LIDL",
"ALBERT"`.
- A rule may have several conditions on one field.
- A rule without a name fails on `name`: `Name is required`. No two rules have one name, compared ignoring case
  and the spaces around it: `Rule "Silpo groceries" already exists`.
- A disabled rule fits no transaction: it gives no candidate, and its `pending` and `conflicts` are 0.
- A rule without a condition fails on `conditions`: `A rule needs a condition`. A condition whose field does not
  take its operator, or whose values are not of the kind of the field or not as many as the operator takes, fails
  on `conditions`, naming the condition. The message puts the
  operator in double quotes: `Condition 2: Date does not take "contains"`,
  `Condition 1: operator "between" takes only numbers`, `Condition 1: operator "ends with" takes only text`,
  `Condition 1: operator "between" takes two values`, `Condition 1: operator "does not start with" takes one value`,
  `Condition 1: operator "is empty" takes no value`, `Condition 1: operator "is one of" takes one value or more`.
- An institution or an account of a condition is one that exists when the rule is written. One deleted later stays
  in the condition, shown as `Deleted`, and fits no transaction.
- A rule without a result fails on `results`: `A rule needs a result`. A result that lacks a value of its table
  fails on `results`, naming the result: `Result 2: Category is required`. The results of a rule may be of any
  tables and Ignore together, but no two are equal: `Result 3 is equal to Result 1`.
- A value of a table other than the one of the result is not kept. A result of Ignore keeps no table and no value.
- The level applies to a rule with one result. A rule with several results is a Choice: it is listed with the level
  `Choice` and stored as a Suggestion, whatever level is sent.
- The priority is a whole number, 0 by default, and may be negative: `Priority must be a whole number`
  otherwise. Of the rules that fit a transaction, only those with the highest priority count (see Proposal).
- A category or an income category a rule points at is not deleted; the delete answers the reason it gives for its
  other records, naming rules.

`RuleService` (in `electron/services/rules.ts`): `list` (filters by result, level, and enabled, a rule of several
results kept when any of them is of the result chosen and by the level `choice`; search in the name and the values
of the conditions; sort by name, enabled, priority, result, level, `pending`, and `conflicts`; each row with its conditions,
its results, `result` (`Expense · Groceries`, or `3 options` for several), `pending`, the number of pending
transactions it counts for, and `conflicts`, how many of those have `Several matches`; a rule always covered by a
rule of a higher priority has 0 of both), `create`, `update`,
`delete`, `batchDelete`, `exportFile`, `importFile`, `importNew`.

- A rules file is JSON, a list of rules:

  ```json
  [
    {
      "name": "Silpo groceries",
      "enabled": true,
      "conditions": [
        { "field": "description", "operator": "contains", "values": ["SILPO"] },
        { "field": "institution", "operator": "is one of", "values": ["Monobank", "Privat"] }
      ],
      "results": [{ "action": "create", "table": "expenses", "category": "Groceries" }],
      "level": "sure",
      "priority": 0
    },
    {
      "name": "Online store",
      "conditions": [{ "field": "description", "operator": "contains", "values": ["ONLINE STORE"] }],
      "results": [
        { "action": "create", "table": "expenses", "category": "Household" },
        { "action": "create", "table": "expenses", "category": "Clothes" },
        { "action": "ignore" }
      ],
      "level": "suggestion"
    },
    {
      "name": "Zero amount",
      "conditions": [{ "field": "amount", "operator": "equals", "values": [0] }],
      "results": [{ "action": "ignore" }],
      "level": "sure",
      "priority": 100
    }
  ]
  ```

  - An institution is named by its name, an account by its institution, account name, and account number, as the
    files of records name it, a category and an income category by its name.
  - `results` is always a list, also of one result.
  - `enabled` may be left out of a rule of the file: the rule is enabled. `priority` may be left out: it is 0.
    `exportFile` writes both for every rule.
  - `exportFile` writes all the rules.
  - `importFile(text, { replace? }): Result<{ imported, replaced, duplicates, failed, existing }>` checks every
    rule as `create` does. A rule that fails is in `failed` with its place in the file and its reason, an unknown
    name included; the other rules are stored.
  - A rule of the file with the name of a stored one:

    | Rule of the file                                           | Outcome                                               |
    | ---------------------------------------------------------- | ----------------------------------------------------- |
    | equal in enabled, conditions, results, level, and priority | a duplicate, not stored                               |
    | different, without `replace`                               | its name is answered in `existing`; nothing is stored |
    | different, with `replace`                                  | it replaces the stored rule                           |

    A file imported twice adds nothing the second time. Two rules of one file with one name fail the second.

  - `importNew(text)` stores the rules whose names are not stored and leaves the stored ones: Import All and the
    seed use it.
  - A text that is not a JSON list of rules is rejected, and nothing is stored.

- Export All writes `rules.json`; Import All reads it after the categories, the income categories, the
  institutions, and the accounts. Remove All Data removes the rules.
- The seed `rules.json` has one rule: `Zero amount`, `amount equals 0`, Ignore, Sure, priority 100.

### Proposal

A candidate is what one enabled rule gives one transaction it fits. Of the candidates of a transaction, only those
of the rules with the highest priority count; a rule of a lower priority is left out completely, a rule with
several results included. The proposal of a transaction and its level are worked out from the candidates that
count:

| Candidates                                 | Proposal               | Level                                               |
| ------------------------------------------ | ---------------------- | --------------------------------------------------- |
| none                                       | none                   | Unmatched                                           |
| all with the same one result               | that result            | Sure when any of its rules is Sure, else Suggestion |
| all with the same results, several of them | `3 options`, the count | Choice                                              |
| with different results                     | `Several matches`      | Conflict, whatever the levels of the rules          |

- A Conflict is a disagreement of rules of one priority. A narrower rule with a higher priority covers a general
  one: a fee whose description names a shop takes the result of the fee rule at 50, not of the shop rule at 0.
- The priorities are the user's to choose. A recommended scale, not a limit:

  | Priority | Rules                          |
  | -------- | ------------------------------ |
  | 100      | technical: `Zero amount`       |
  | 50       | a type of transaction: fees    |
  | 20       | a period: a trip               |
  | 10       | a narrower rule of one shop    |
  | 0        | shops                          |
  | -10      | general rules by bank category |

- Two results are the same when their action, table, and values are the same. Rules agree when their results are
  the same set, whatever their order; rules that do not agree are a Conflict, even when each offers a choice.
- Each different result of the candidates that count is a match, an option to approve: it names every rule it comes from. Its
  level is Sure when any of its rules with one result is Sure, Suggestion when any of its rules has one result, and
  Choice otherwise. The matches are in the order of the rules by name and of the results within each rule.
- Only a pending transaction without records has a proposal. An approved or ignored one, and a pending one with a
  record, has none; it has its proposal again when it is pending without records again.
- The proposal of a transaction is always the one of the rules as they are: after an import, after its undo, and
  after a rule is added, changed, enabled, disabled, deleted, or imported.
- The reason of a match lists the conditions of its rules, a line each, and their names:
  `Description contains "SILPO"`, `Institution is one of "Monobank"`, `Silpo at Monobank`.

`ProposalService` (in `electron/services/proposals.ts`):

- `of(transactionId): Result<Proposal>`: the proposal with its level and its matches, each with its result, level,
  and rules (the name and the lines of the conditions of each); only the rules that count.
- `approve(transactionId, key?): Result<{ status }>`: does what the proposal says. Each match has a `key`, the same
  for the same result whatever rule gives it; with several matches the match of `key` is taken, and without it, or
  with a key of no match, the call fails with `Choose one of the matches`.
  - `create` makes the record through `TransactionLinkService.create` with the amount that is left, in the sign of
    the table, and the values of the rule; every other value is the default of the table, as in New record. An
    expense rule on money in gives a refund.
  - `ignore` ignores the transaction.
  - A dividend takes the stock whose ticker is the asset of the transaction.
  - A refusal of the table is answered as it is (`Stock is required`): the page then opens the dialog of New record
    with the values of the proposal.
- `batchApprove(selection): Result<{ approved, ignored, left, failed }>`: approves the Sure proposals of the
  selection. `left` counts the selected transactions with a Suggestion, a Choice, a Conflict, or no proposal,
  `failed` those a table refused.

`TransactionService.list` rows gain `proposal`: the action and the table of one result, the label
(`Expense · Groceries`, `Ignore`, `3 options`, `Several matches`), and the level (`sure`, `suggestion`, `choice`,
`conflict`, `unmatched`); the filter gains `proposal` (a table, `ignore`), which keeps a transaction when any of its
matches is of it, and `level`.

### Pages

**Classification Rules** (new, in the menu after Reconciliation):

- columns Name, Enabled (a check or a cross, as Mandatory of Expenses), Priority, Result (`3 options` for several), Level
  (Sure, Suggestion, Choice), Pending, Conflicts, each sortable; one line a row; a disabled rule is dimmed;
- filters Result, Level (Sure, Suggestion, Choice), and Enabled (All, Enabled, Disabled); search in the name and the
  values of the conditions;
- a rule opens by its Edit button only;
- Add and Edit: Name with Priority, a number box that takes a minus, 0 for a new rule, and the switch Enabled
  beside it; then Conditions, each a card `Condition N` with Field (a
  dropdown with search, sorted by name), Operator, and Value, and a remove button on every card but the only one;
  Add condition; then Results, each a card `Result N` with Result (Expense, Income, Tax, Commission, Dividend,
  Ignore) and its values, and a remove button on every card but the only one; Add result; then Level, shown only
  with one result. The operators offered are those of the field; the value is a text box, a number box for a number
  operator on any field, a date picker, a list of typed values for every text operator of a list, or a picker of
  several values, by the operator;
- a message of the service is shown under Name, one of `conditions` in an error box under the heading Conditions,
  and one of `results` in an error box under the heading Results;
- Delete for the selection, and no other action for it;
- Import JSON and Export JSON of a rules file, as on Statement Formats; Export writes all the rules. A file with
  names that are stored asks first, naming them, and replaces those rules on Replace;
- no toast: a failure, and the rules of a file that were not stored with their places and reasons, are shown in an
  alert dialog, as on Statement Formats.

**Reconciliation**, tab Pending:

- the column Proposal (`3 options` for a Choice, `Several matches` in the color of an error) and the column Level
  (Sure, Suggestion, Choice, Conflict, Unmatched; Choice in the color of Suggestion); the filter Proposal (Expense,
  Income, Tax, Commission, Dividend, Ignore) and the filter Level with the five levels;
- Approve, green, for the selection, before Ignore, both without a count; its toast:
  `12 approved, 3 ignored. 5 left for review.`, with `2 failed.` when a table refused. Approve in the details
  shows `Transaction approved`, and Approve of an Ignore `Transaction ignored`, as today;
- the details have the section Proposal under New record and Ignore, above Linked Records, with the heading
  `Proposal`, `Proposal · 3 options`, or `Proposal · Several matches`. Each match is a card, in the order of the
  matches: its result and its level, the lines of the conditions of its rules, each with a check, the names of its
  rules, and Approve and Edit (no Edit for Ignore). Approve sends the key of its match.
  Edit opens the dialog of New record with the values of the match. A transaction without a proposal has no
  section;
- a linked record, in Linked Records and in the target of a match, is one card (`LinkedItemCard`): the kind with
  an arrow that opens it, the label and the amount on one line, and the description under them, two lines at most.
  The card itself is not a button.

## Data model

New table `rules`:

| column   | type    | notes                                                |
| -------- | ------- | ---------------------------------------------------- |
| name     | TEXT    | not null                                             |
| enabled  | INTEGER | not null, default 1                                  |
| level    | TEXT    | not null, default `suggestion`; `sure`, `suggestion` |
| priority | INTEGER | not null, default 0                                  |

New table `rule_results`:

| column             | type    | notes                                 |
| ------------------ | ------- | ------------------------------------- |
| rule_id            | INTEGER | not null; references `rules`, cascade |
| position           | INTEGER | not null; the order in the rule       |
| action             | TEXT    | not null; `create`, `ignore`          |
| table              | TEXT    | null with `ignore`                    |
| category_id        | INTEGER | null; references `categories`         |
| income_category_id | INTEGER | null; references `income_categories`  |
| tax_type           | TEXT    | null                                  |
| tax_base           | TEXT    | null                                  |
| commission_type    | TEXT    | null                                  |

New table `rule_conditions`:

| column   | type    | notes                                                                     |
| -------- | ------- | ------------------------------------------------------------------------- |
| rule_id  | INTEGER | not null; references `rules`, cascade                                     |
| position | INTEGER | not null; the order in the rule                                           |
| field    | TEXT    | not null                                                                  |
| operator | TEXT    | not null                                                                  |
| values   | TEXT    | not null; a JSON list; an institution and an account are kept by their id |

New table `proposal_candidates`, written only by `ProposalService`:

| column         | type    | notes                                        |
| -------------- | ------- | -------------------------------------------- |
| transaction_id | INTEGER | not null; references `transactions`, cascade |
| rule_id        | INTEGER | not null; references `rules`, cascade        |

Unique on the pair. A row is kept for every transaction a rule fits, whatever its status, so a change of status
writes nothing. The view `transactions_list` works the proposal and the level of a pending transaction without
records out of the candidates of its enabled rules with the highest priority.

One migration for the release.

## Module shape

- `electron/db/schema/rules.ts`, `ruleConditions.ts`, `ruleResults.ts`, `proposalCandidates.ts`; `enums.ts`: the actions, the levels,
  the fields, and the operators of a rule.
- `electron/services/rules.ts`: `RuleService`, a `CrudService` over a store that writes a rule with its
  conditions and its results together, as `TransferStore` does, and the rules file. New domain.
- `electron/services/rule-conditions.ts`: the fields with their kinds, the operators of a kind, the check of a
  condition, whether a condition fits a transaction, and a condition as the text of a reason. Pure functions.
- `electron/services/proposals.ts`: `ProposalService`: the candidates, the proposal, Approve. New domain.
- `electron/services/transactions.ts`: the proposal in the list and its filters.
- `electron/services/data-transfer.ts`: `rules.json`.
- `electron/db/seed/`: `rules.json`, and `loadSeeds` reads a JSON seed through `importNew`.
- `electron/ipc/contract.ts`: `rules` and `proposals`.
- `src/pages/ClassificationRulesPage.tsx` (new), `src/pages/ReconciliationPage.tsx`, `src/gallery/`.
- `src/components/data/TransactionRecordsSection.tsx`: `LinkedItemCard`.
- `docs/classification-rules.md` (new), `docs/transaction-links.md`, `docs/transactions.md`,
  `docs/design/user-interface.md`, `electron/README.md`.

## Architecture map

`RuleService` and `ProposalService` in `docs/architecture/grand-capital.c4`: `ProposalService` reads
`RuleService` and `TransactionService` and writes through `TransactionLinkService`.

## Boundaries

From `electron/README.md`:

- A record made of a transaction is written only by `TransactionLinkService.create`: `ProposalService` calls it and
  never the service of a table.
- `ignored_at` is written only by `ignore` and `restore` of `TransactionService`: Approve of an Ignore calls
  `ignore`.
- `TransactionService` does not know rules: it tells its listeners what an import wrote, and `ProposalService`
  subscribes in its constructor, as `TransactionLinkService` does. `RuleService` tells `ProposalService` of its
  writes the same way.
- A record stored in several tables is one flat record to its service: a rule with its conditions and its results.
- The status of a transaction and its proposal are worked out in views; no service adds up records in code.
- User-editable default data ships as a seed: the first rule is in `rules.json`, not in a migration.
- Tests go through the services of `createServices`.

New rules:

- A rule never writes a record: it only gives candidates. Records are made by Approve.
- Whether a rule fits a transaction is decided in one place, `rule-conditions.ts`; candidates are written only by
  `ProposalService`, for one transaction when an import writes it and for all when the rules change.
- Different results of rules that do not agree are never ordered: they are shown as `Several matches`, a Conflict,
  and the user chooses. The results of one rule keep the order the user gave them.
- The conditions of a rule are all required; there are no groups and no "any of".

Not in this release: groups of conditions and "any of"; regular expressions; a rule that gives a transfer, an
investment, or a crypto investment; the matchers of a transfer, a fee, and a refund, and a proposal by the sign
alone; approval without asking; a rule made from an approval or suggested by the app; the undo of an approval; the
history of a transaction.
