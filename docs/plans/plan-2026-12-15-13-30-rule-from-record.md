# Plan: Rule from a Record

Status: Approved (2026-12-15)

## Reference

[design-2026-12-15-13-00-rule-from-record.md](../design/design-2026-12-15-13-00-rule-from-record.md)

## Behaviors to test

Owner: `tests/unit/rules/rules.from-record.test.ts` (new).

1. `conditionDraft gives a row per field of the transaction with a value: Description, Counterparty, Bank Category, Transaction Type, and Institution first in this order, the others after, each with its operator and value`
2. `conditionDraft checks Description, or Counterparty when the transaction has no description`
3. `similar lists the rules of the user with the same result whose condition of each checked field takes the value, the one-value operators too, and whose other conditions fit the transaction`
4. `similar leaves out a rule of another result, one without a condition of a checked field, one whose other condition does not fit, and every built-in rule`
5. `similar of an ignored transaction lists the rules of the user with Ignore`

Owner: `tests/component/pages/RuleFromRecordDialog.test.tsx` (new).

6. `step 1 shows the first rows, Show more the others, with the checks of conditionDraft, and Next disabled without a checked row`
7. `step 1 lists New rule and the rules similar gives for the checked rows, asked again when the checks change`
8. `Next with New rule shows the form with the name of the first checked value, the checked conditions, the result of the record or Ignore, level Sure, and no auto approval`
9. `Next with a rule shows its form as stored, with each checked value added to its condition of the field, contains becoming contains one of, and the badge New on each added value`
10. `Back keeps step 1, and step 2 when step 1 did not change; a change of step 1 fills step 2 again`
11. `Save saves the rule as on Classification Rules, with its question when it would approve transactions on Pending`
12. `Don't offer this again with Cancel or Save turns the setting off, and is not shown when opened from the details`

Owner: `tests/component/pages/ReconciliationPage.test.tsx`.

13. `New record of the whole amount shows Make a rule in its toast while the setting is on, and none for a part, after Approve, after an edit, or with the setting off`
14. `the details of an approved transaction with one record of its amount and of an ignored one have Make a rule, whatever the setting, and those of several records, of Pending, and with an open review have none`

Owner: `tests/component/pages/ClassificationRulesPage.test.tsx`.

15. The tests of the dialog of a rule pass as they are with the form taken out of it.

Owner: `tests/component/layout/App.test.tsx`.

16. `Settings has Offer a rule after New record, on by default, kept on the computer`

## Order

1. The service: `conditionDraft` and `similar` (1 to 5).
2. The form taken out of the dialog of Classification Rules (15).
3. The dialog of two steps (6 to 12).
4. The setting, the toast, and the details (13, 14, 16), and the gallery.
5. The docs (`docs/classification-rules.md`, `docs/design/user-interface.md`, `electron/README.md`, `src/README.md`),
   the changelog, and the version, with the name `Rule from a Record`.

## Out of scope

As in the design.
