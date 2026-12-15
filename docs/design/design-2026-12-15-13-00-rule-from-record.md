# Design: Rule from a Record

Status: Approved (2026-12-15)

## Problem

When the user classifies a transaction by hand, the next one like it waits on Pending again: making a rule, or adding
a value to an existing one, means going to Classification Rules and typing the values of the transaction. The app
should offer it right after the record, prefilled from the transaction.

## Examples

The user makes `Expense · Transport` by New record for `UBER *TRIP PRAGUE`, -12.50 EUR, the whole amount:

```
Expense · Transport made.                      [ Make a rule ]
```

Make a rule, step 1:

```
Make a rule from UBER *TRIP PRAGUE · -12.50 EUR

Conditions
  [x] Description       contains     [ UBER *TRIP PRAGUE ]
  [ ] Counterparty      contains     [ Uber BV           ]
  [ ] Bank Category     is one of    [ 4121              ]
  [ ] Transaction Type  is one of    [ CARD_PAYMENT      ]
  [ ] Institution       is one of    [ Revolut         v ]
  Show more

Rule
  ( ) Taxi            Expense · Transport   Description contains one of: Bolt, Liftago
  (•) New rule        Expense · Transport

  [ ] Don't offer this again
                                        [ Cancel ]  [ Next ]
```

Step 2 is the form of a rule, as on Classification Rules:

| Rule picked | Step 2                                                                                       |
| ----------- | -------------------------------------------------------------------------------------------- |
| New rule    | name `UBER`, the conditions checked, the result of the record, level Sure, no auto approval  |
| Taxi        | Taxi as stored, with `UBER` added to its condition `Description contains one of`, marked New |

| What was done                              | Offered |
| ------------------------------------------ | ------- |
| New record of the whole amount, one record | yes     |
| New record of a part, or a second record   | no      |
| Approve of any match of the proposal       | no      |
| Edit of a record                           | no      |

**Make a rule** in the details of a transaction:

| Tab                                | Make a rule | Result of a new rule              |
| ---------------------------------- | ----------- | --------------------------------- |
| Approved, one record of its amount | yes         | the record: `Expense · Transport` |
| Approved, several records          | no          |                                   |
| Ignored                            | yes         | Ignore                            |
| Pending                            | no          |                                   |

## Behavior

**When.** After a save of New record on Reconciliation that leaves the transaction approved with that one record,
while the setting **Offer a rule after New record** is on. Its toast has **Make a rule**. A transaction with an open
review is not offered.

**Make a rule** also stands in the details of a transaction on Approved with one record that adds up to its amount,
however the record was made, and on Ignored, next to Undo approval or Restore, whatever the setting. A transaction
with an open review has none.

**Step 1, conditions.** A row per field of the transaction that has a value, with an operator and the value, each
editable:

- first Description `contains`, Counterparty `contains`, Bank Category `is one of`, Transaction Type `is one of`, and
  Institution `is one of`, in this order;
- under **Show more**, every other field a condition may read that has a value, Amount with `equals`, Account with
  `is one of`;
- checked at first: Description, or Counterparty when there is no description; any rows may be checked.

**Step 1, rule.** **New rule**, and every rule of the user with the same result as the record (the table and its
values the result names: the category, the income category, the tax type and base, the commission type, the
transfer type), or with Ignore for an ignored transaction, that the checked conditions can be added to:

- for each checked field, the rule has a condition of that field whose operator takes several values (`is one of`,
  `contains one of`, `starts with one of`, `ends with one of`) or is the one of them with one value (`is`,
  `contains`, `starts with`, `ends with`), and whose kind matches that of the checked row;
- every other condition of the rule fits the transaction.

The list follows the checked rows. Built-in rules are never listed. **Next** is enabled with a row checked.

**Step 2.** The form of the rule, as its dialog on Classification Rules has it, with **Back**, **Cancel**, and
**Save**:

- a new rule: the name is the first checked value, the conditions are the checked rows, the result is the one of the
  record with its values, or Ignore, the level Sure, auto approval off, the priority as for any new rule;
- an existing rule: its values as stored, with the value of each checked row added to its condition of that field
  (`contains` becoming `contains one of`); each added value has the badge `New`.

Back keeps step 1 as it was, and step 2 when step 1 did not change; after a change of step 1, step 2 is filled
again. **Save** is the save of a rule on Classification Rules, with its question when it would approve transactions
on Pending, and the pending transactions it fits get their proposals.

**Not offering.** `Don't offer this again`, shown when the dialog was opened from the toast, with Cancel or Save
turns the setting off; it never hides Make a rule of the details. The setting is in Settings,
group General: `Offer a rule after New record`, on by default. It is kept on the computer with the other settings of
the window, not in the database.

## Public interface

`RuleService`:

- `similar(transactionId, conditions, result): RuleRow[]`: the rules of the user that the conditions can be added to,
  as above; IPC `rules:similar`.
- `conditionDraft(transactionId): ConditionDraft[]`: the rows of step 1, each with its field, operator, value, and
  whether it is in the first list; IPC `rules:conditionDraft`.

`ConditionDraft = { field: RuleField; operator: RuleOperator; values: string[]; primary: boolean; checked: boolean }`.

The rest is the page: the merge of the values into the rule, and the form, read the rule and its fields as the dialog
of Classification Rules does.

## Data model

None, and no migration.

## Module shape

- `electron/services/rules.ts`, `electron/services/rule-conditions.ts`: `conditionDraft` and `similar`.
- `electron/ipc/contract.ts`.
- `src/pages/rules/RuleFromRecordDialog.tsx` (new): the two steps.
- `src/pages/ClassificationRulesPage.tsx`: the form of a rule is taken out of its dialog, so both dialogs use it.
- `src/pages/ReconciliationPage.tsx`: the toast and the dialog.
- `src/components/settings/SettingsDialog.tsx`, `src/styles/` or a small settings module: the setting.
- The gallery.

No new domain.

## Boundaries

- A rule is written only by `RuleService`, through the same save as on Classification Rules.
- What a condition fits is told only by `rule-conditions.ts`.

## Out of scope

- Rules the app suggests by itself from repeated records.
- Make a rule offered in the toast after Approve, after a part, or after an edit.
- Adding a condition of a new field to an existing rule.
