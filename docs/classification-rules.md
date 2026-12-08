# Classification Rules

## Purpose

Say once what a kind of transaction is, by any value its statement gives, so the app proposes a result for every
pending transaction and why, and the user approves one or many at once instead of making each record by hand.

## Capabilities

- [Rules](#rules): add, edit, enable, and delete the rules of the user, each with one result or several to choose from
- [Rules file](#rules-file): export the rules as JSON and import them back
- [Proposal](#proposal): what the rules give each pending transaction
- [Approve](#approve): do what the proposal says, for one transaction or for a selection
- [Classification Rules page](#classification-rules-page): the page of the rules

## Global rules

- [ ] A rule never writes a record: it only proposes. Records are made by Approve, or by New record on
      [Reconciliation](transaction-links.md#reconciliation).
- [ ] A rule fits a transaction when every one of its conditions does; there are no groups of conditions and no "any
      of". "Either of two" is written as `is one of` within one field, or as two rules with the same result.
- [ ] A disabled rule fits no transaction: it proposes nothing, and its Pending and Conflicts are 0.
- [ ] Of the rules that fit a transaction, only those with the highest priority count; the others are left out
      completely. Different results of rules of one priority that do not agree are never ordered: they are shown as
      `Several matches`, and the user chooses. The results of one rule keep the order the user gave them.
- [ ] A new database has the rule `Zero amount`: Amount equals `0`, Ignore, Sure, priority 100.

## Shared concept: a condition

A condition reads one field of a transaction, compares it by an operator, and takes the values the operator needs:
one for most operators, two for `between`, one or more for `is one of`, `is not one of`, `contains one of`,
`does not contain any of`, `starts with one of`, `does not start with any of`, `ends with one of`, and
`does not end with any of`, none for `is empty` and `is not empty`.

| Kind   | Fields                                                                                                                                                                                                                                                      | Operators                                                                 |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| text   | Description, Counterparty, Counterparty Account, Bank Category, Transaction Type, Direction, Bank Status, Reference, Transaction ID, Variable Symbol, Constant Symbol, Specific Symbol, Commission Type, Commission Description, External Commission, Asset | the text operators, then the number operators                             |
| number | Amount, Bank Original Amount, Exchange Rate, Balance After, Commission, Counterparty Amount, Quantity, Price                                                                                                                                                | the number operators, is empty, and is not empty, then the text operators |
| choice | Institution, Account, Currency, Bank Original Currency, Commission Currency, Counterparty Currency                                                                                                                                                          | is one of, is not one of                                                  |
| date   | Date, Bank Date                                                                                                                                                                                                                                             | before, after, between                                                    |

- [ ] The text operators are is, is not, is one of, is not one of, is empty, is not empty, contains, does not
      contain, contains one of, does not contain any of, starts with, does not start with, starts with one of, does
      not start with any of, ends with, does not end with, ends with one of, does not end with any of. The number
      operators are equals, does not equal, greater than, less than, and between.
- [ ] A text field and a number field take both: a text field offers the text operators, then the number
      operators; a number field offers the number operators with `is empty` and `is not empty`, then the other text
      operators.
- [ ] A text operator on a number compares the number as text, written without trailing zeros and without
      thousands separators (`-1250.5`, `100`): `Amount ends with ".99"` fits `-12.99`.
- [ ] A number operator on text reads the text as a number only when the whole text, without the spaces around it,
      is a number: `5411` is, also with spaces around it, `5411 Groceries` is not. Text that is not a number fits
      only `does not equal`, as a transaction without the value does: `Bank Category between 3000 and 3299` fits
      `3050`, and every transaction fits exactly one of `equals 5411` and `does not equal 5411`.
- [ ] The values of a number operator are numbers, and those of a text operator text, on any field.
- [ ] Text is compared ignoring case, in any alphabet, and the spaces around it: `silpo` fits `SILPO 123 KYIV`,
      `сільпо` fits `СІЛЬПО`.
- [ ] Numbers are compared at two decimals. The amount keeps its sign: `less than 0` is money out.
- [ ] `between` and the dates include both ends. Date is the date of the transaction in UTC, Bank Date the date the
      file wrote.
- [ ] A transaction without the value fits `is empty` and every negative operator: `is not`, `is not one of`,
      `does not contain`, `does not contain any of`, `does not start with`, `does not start with any of`,
      `does not end with`, `does not end with any of`, and `does not equal`; it fits no other operator.
- [ ] An operator of a list fits a value that any of its values fits by the operator of one value
      (`contains one of` as `contains`), and its negative one a value that none of them fits.
- [ ] A condition is written as a line of a reason: `Description contains "SILPO"`, `Description contains one of
"LIDL", "ALBERT"`, `Institution is one of "Monobank"`, `Amount between -50 and -40`; a deleted institution or account
      is `Deleted`.

---

### Rules

**Purpose.** Keep what each kind of transaction is, with how sure the user is of it, or the results to choose from
when the transaction cannot tell, as at a shop that sells everything.

**Workflow.**

1. User adds a rule: its name, its priority, its conditions, its results, and its level.
2. User edits it, enables or disables it, or deletes it.

**Rules.**

- [ ] A result is an expense of a category, an income of an income category, a tax with its type and base, a
      commission with its type, a dividend, or Ignore. A tax or a commission without a type or a base takes
      `Unknown`.
- [ ] A rule has one result or more, in their order, of any tables and Ignore together. A rule without a result
      fails (`A rule needs a result`), and two equal results fail naming them (`Result 3 is equal to Result 1`).
- [ ] Each result keeps only the values of its table: no value of another table, and a result of Ignore no table
      and no value.
- [ ] The level is Sure or Suggestion, Suggestion when not given; a rule is enabled when not said otherwise. The
      level applies to a rule of one result: a rule of several results is a Choice, kept as a Suggestion.
- [ ] The priority is a whole number, 0 when not given, and may be negative (`Priority must be a whole number`). A narrower rule takes a higher priority than a general one, so it covers it. A recommended scale, not
      a limit: 100 technical rules (`Zero amount`), 50 a type of transaction (fees), 20 a period (a trip), 10 a
      narrower rule of one shop, 0 shops, -10 general rules by bank category.
- [ ] A rule without a name fails on its name (`Name is required`); no two rules have one name, compared ignoring
      case and the spaces around it (`Rule "Silpo groceries" already exists`).
- [ ] A rule without a condition fails (`A rule needs a condition`). A condition whose field does not take its
      operator, or whose values are not of the kind of the field or not as many as the operator takes, fails naming
      the condition (`Condition 2: Date does not take "contains"`, `Condition 1: operator "between" takes two values`,
      `Condition 1: operator "equals" takes only numbers`).
- [ ] `between` takes the smaller value or the earlier date first; equal ends are allowed
      (`Condition 1: operator "between" takes the smaller value first`).
- [ ] A rule may have several conditions on one field; an edit replaces the conditions of the rule.
- [ ] A value repeated in the list of a condition is stored once.
- [ ] A result of an expense needs a category, a result of an income an income category, and the message names
      the result (`Result 2: Category is required`, `Result 1: Income category is required`).
- [ ] An institution or an account of a condition is one that exists when the rule is written
      (`Condition 1: Institution 9 does not exist`). One deleted later stays in the condition, shown as `Deleted`, and
      fits no transaction; the rule is still edited, enabled, and disabled with it.
- [ ] A category or an income category a rule points at is not deleted; the reason names rules.
- [ ] The rules are listed with their result (`Expense · Groceries`, `Tax · military, unknown`, `Ignore`, or
      `3 options` for several), their priority, their level (Sure, Suggestion, or Choice), their Pending, the number
      of pending transactions with a proposal each counts for, and their Conflicts, how many of those have
      `Several matches`. A rule always covered by a rule of a higher priority has 0 of both.
- [ ] The list filters by result, keeping a rule when any of its results is of a chosen one, by level, Choice
      included, and by enabled, searches in the name and the values of the conditions (an institution and an
      account by name), and sorts by name, enabled, priority, result, level, Pending, and Conflicts.

---

### Rules file

**Purpose.** Move the rules between databases and keep them outside the app.

**Workflow.**

1. User exports the rules: a JSON file of all of them.
2. User imports a rules file. A file with names that are stored asks first, naming them; Replace replaces them.
3. The rules that were not stored are listed with their place in the file and the reason.

**Rules.**

- [ ] A rules file is a JSON list of rules, each with its results as a list, also of one result. An institution
      is named by its name, an account by its institution, account name, and account number, as the files of
      records name it, a category and an income category by its name.
- [ ] `enabled` may be left out of a rule of the file: the rule is enabled. `priority` may be left out: it is 0.
      Export writes both for every rule.
- [ ] Every rule of the file is checked as a new rule is. A rule that fails is reported with its place and its
      reason, an unknown name included (`Institution "Privat" is not found`, `Category "Pets" is not found`); the
      other rules are stored.
- [ ] Two rules of one file with one name fail the second (`Rule "Zero amount" is in the file twice`).
- [ ] A rule with the name of a stored one that is equal to it in enabled, conditions, results, level, and priority is a
      duplicate, not stored, whatever the order of the keys of its conditions: a file imported twice adds nothing the
      second time.
- [ ] A rule with the name of a stored one that differs is named in the question, and nothing of the file is stored
      until the user chooses Replace; then it replaces the stored rule.
- [ ] A text that is not a JSON list of rules is rejected (`The file is not a file of rules`), and nothing is
      stored.
- [ ] An institution or an account deleted after the rule was saved is left out of the export.
- [ ] Export All writes `rules.json`; Import All reads it after the categories, the income categories, the
      institutions, and the accounts, stores the rules whose names are not stored, and leaves the stored ones. Remove
      All Data removes the rules.

---

### Proposal

**Purpose.** Show what the app proposes for every pending transaction, how sure it is, and why.

| Candidates                                 | Proposal                       | Level                                               |
| ------------------------------------------ | ------------------------------ | --------------------------------------------------- |
| none                                       | none                           | Unmatched                                           |
| all with the same one result               | that result                    | Sure when any of its rules is Sure, else Suggestion |
| all with the same results, several of them | `3 options`, the count of them | Choice                                              |
| with different results                     | `Several matches`              | Conflict, whatever the levels of the rules          |

**Rules.**

- [ ] Only a pending transaction without records has a proposal. An approved or ignored one, and a pending one with
      a record, has none; it has its proposal again when it is pending without records again.
- [ ] Each enabled rule that fits the transaction gives a candidate. Only the candidates of the rules with the
      highest priority count: a rule of a lower priority is left out of the proposal, its matches, and Approve, a
      rule with several results included. A fee whose description names a shop takes the result of the fee rule at
      50, not of the shop rule at 0. Each different result of the candidates that count, by
      its action, table, and values, is a match, an option to approve: it names every rule it comes from. It is
      Sure when any of its rules of one result is Sure, Suggestion when any of its rules has one result, and Choice
      otherwise.
- [ ] Rules agree when they offer the same results, whatever their order. Rules of the highest priority that do
      not agree are a Conflict, even when each offers a choice.
- [ ] The matches are in the order of the rules by name and of the results within each rule.
- [ ] The proposal and its level are worked out of the candidates that count, as the table above says.
- [ ] The proposal is always the one of the rules as they are: after a statement import and its undo, after a
      changed operation, and after a rule is added, changed, enabled, disabled, deleted, or imported.
- [ ] The reason of a match lists the conditions of its rules, a line each, and their names.
- [ ] Transactions can be filtered by the result of the proposal, keeping a transaction when any of its matches is
      of a chosen one, and by its level.

---

### Approve

**Purpose.** Make the records the rules propose with one click.

**Workflow.**

1. User opens a pending transaction with a proposal and chooses Approve on a match.
2. Alternatively, user selects pending transactions and chooses Approve for the selection.

**Rules.**

- [ ] Approve of a result of a table makes its record with the amount that is left, in the sign of the table, and
      the values of the rule; every other value is the default of the table, as in New record. An expense rule on
      money in gives a refund.
- [ ] A dividend takes the stock whose ticker is the asset of the transaction; without such a stock Approve answers
      `Stock is required` and makes nothing.
- [ ] Approve of Ignore ignores the transaction.
- [ ] With several matches, of a Choice or of a Conflict, the user chooses one; Approve without a choice fails
      (`Choose one of the matches`).
- [ ] A transaction without a proposal is not approved (`The transaction has no proposal`).
- [ ] A refusal of the table is answered as it is, and the dialog of New record opens with the values of the match
      and the reason.
- [ ] Approve for a selection approves the Sure proposals with one match and ignores the Sure ones of Ignore. The
      transactions with a Suggestion, a Choice, a Conflict, or no proposal are left for review, and a refusal of a table stops
      no other: `12 approved, 3 ignored. 5 left for review.`, with `2 failed.` when a table refused.

---

### Classification Rules page

**Purpose.** Keep the rules in one place, next to Reconciliation.

**Workflow.**

1. User opens Statements → Classification Rules.
2. User filters, searches, and sorts the rules, and opens one by its Edit button.
3. User adds or edits a rule in its dialog, or deletes the selected ones.
4. User imports or exports a rules file.

**Rules.**

- [ ] A click on a row opens nothing; the selection offers Delete only.
- [ ] Save shows no toast: a failure, and the rules of a file that were not stored, are shown in an alert dialog.
