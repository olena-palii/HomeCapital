# Classification Rules: prototype, rules, proposals, and pages

Status: Approved (2026-12-07)

## Reference

[Design](../design/design-2026-12-07-18-41-classification-rules.md).

## Behaviors to test

Built in this order. Each part ends in a commit on the branch `classification-rules`. One migration for the whole
release. Part 0 is shown to the user and approved before part 1 starts.

### 0. Prototype in the gallery

No tests. Entries of `src/gallery/`, on invented data, with no table and no service:

- the page Classification Rules: rules of the user and built-in rows with a lock icon, listed first, with the
  filter Type;
- the dialog of a rule: Name and Enabled, the cards of conditions with every kind of field and its operators,
  each result with its values, Level;
- the dialog of a built-in rule: Enabled, the limits, optional conditions, the fixed result, Level;
- the tab Pending of Reconciliation with the columns Proposal and Level, their filters, and Approve for the
  selection with its toast;
- the section Proposal of the details: one match, several matches, a match with a target, and no proposal;
- `LinkedItemCard`, used by Linked Records and by the target of a match.

Built on the branch `prototype_classification_rules`.

### 1. Conditions

Owner: `tests/unit/rules/rule-conditions.test.ts` (new).

1. `a text condition fits by is, is not, contains, does not contain, starts with, and ends with`
2. `text is compared ignoring case in Latin and Cyrillic, and the spaces around it`
3. `is one of fits any of its values, and is not one of none of them`
4. `a number condition fits by equals, does not equal, greater than, less than, and between, at two decimals`
5. `the amount is compared with its sign: less than 0 is money out`
6. `a choice condition fits the institution, the account, and a currency of the transaction`
7. `a date condition fits by before, after, and between, both ends included`
8. `a transaction without the value fits is empty, is not, does not contain, is not one of, and does not equal,
and no other operator`
9. `a condition is written as text for a reason: description contains "SILPO", institution is one of "Monobank"`

### 2. Rules

Owner: `tests/unit/rules/rules.crud.test.ts` (new), unless named.

10. `a rule is stored with its name, its conditions in their order, its result, and its level, and is read back`
11. `a rule without a level is a suggestion, and one without enabled is enabled`
12. `a rule without a name, or with the name of another rule ignoring case, fails on name, and one without a
condition on conditions with A rule needs a condition`
13. `a condition with an operator its field does not take fails on conditions, naming the condition`
14. `a condition with values of another kind, or not as many as its operator takes, fails on conditions`
15. `a condition that names an institution or an account that does not exist fails on conditions`
16. `an expense rule needs a category, an income rule an income category`
17. `a tax rule and a commission rule take unknown for a type or a base that is not sent`
18. `a rule keeps no value of another table, and a rule of Ignore no table and no value`
19. `an update replaces the conditions of a rule`
20. `a rule may have several conditions on one field`
21. `list filters by table, action, level, and enabled, searches in the name and the values of the conditions,
and sorts by name, enabled, result, and level`
22. `a delete and a batch delete remove rules with their conditions`
23. `a category a rule points at is not deleted, and the reason names rules` →
    `tests/unit/categories/` and `tests/unit/income-categories/`, the suite of delete of each
24. `an institution of a condition that is deleted later stays in the condition as Deleted`

### 3. Rules file

Owner: `tests/unit/rules/rules.file.test.ts` (new), unless named.

25. `exportFile writes all the rules as a JSON list with their names, naming institutions, accounts, and
categories`
26. `importFile stores the rules of a file that exportFile wrote`
27. `a rule of the file that fails is reported with its place and its reason, and the others are stored`
28. `a rule that names an unknown institution, account, or category fails with the name`
29. `a rule with a stored name that is equal to it is counted as a duplicate, and a file imported twice adds
nothing`
30. `a rule with a stored name that differs is answered in existing and nothing is stored, and with replace it
replaces the stored rule`
31. `importNew stores the rules whose names are not stored and leaves the stored ones`
32. `a text that is not a JSON list of rules is rejected, and nothing is stored`
33. `Export All writes rules.json, and Import All reads it after the categories, the institutions, and the
accounts` → `tests/unit/data-transfer/data-transfer.test.ts`
34. `Remove All Data removes the rules` → the same file
35. `the seed gives a new database the rule Zero amount: amount equals 0, Ignore, Sure` → `tests/unit/seed/`, the suite of
    `loadSeeds`

### 4. Proposals

Owner: `tests/unit/proposals/proposals.test.ts` (new), unless named.

36. `a pending transaction a rule fits has the proposal of the rule, with the lines of its conditions and its
name`
37. `a transaction no rule fits has no proposal and the level Unmatched`
38. `two rules with one result give one match that names both, Sure when either is Sure`
39. `two rules with different results give Several matches, a Conflict, whatever their levels`
40. `an approved, an ignored, and a pending transaction with a record have no proposal`
41. `a transaction whose only record is deleted, and a restored one, have their proposal again`
42. `a rule added, changed, enabled, disabled, deleted, or imported changes the proposals of stored transactions,
and a disabled rule gives no candidate`
43. `a statement import gives its transactions proposals, and a changed operation gets the proposal of its new
values`
44. `the undo of a statement import leaves no candidate of its transactions`
45. `list rows carry the proposal with its label and one of the four levels, and the filters proposal and level
keep them` →
    `tests/unit/transactions/transactions.list.test.ts`
46. `a rule is listed with the number of pending transactions it is a candidate for, and how many of them have
Several matches, and sorts by both` →
    `tests/unit/rules/rules.crud.test.ts`
47. `the migration creates the three tables and leaves stored transactions without candidates` →
    `tests/unit/db/migrator.test.ts`

### 5. Approve

Owner: `tests/unit/proposals/proposals.approve.test.ts` (new).

48. `Approve of an expense rule makes an expense of the whole amount with the category of the rule, and the
transaction is approved`
49. `Approve of an income, a tax, and a commission rule makes the record with the values of the rule and the
defaults of the table`
50. `Approve of an expense rule on money in makes a refund`
51. `Approve of a dividend rule takes the stock whose ticker is the asset of the transaction`
52. `Approve of a dividend rule without such a stock answers Stock is required and makes nothing`
53. `Approve of Ignore ignores the transaction`
54. `Approve of Several matches without a rule fails with Choose one of the matches, and with a rule does what
that candidate says`
55. `Approve of a transaction without a proposal fails`
56. `batchApprove approves the Sure proposals and ignores the Sure Ignore ones, and answers the counts`
57. `batchApprove leaves Suggestions, Conflicts, and transactions without a proposal, and counts them as left`
58. `batchApprove counts a transaction a table refused as failed and approves the others`

### Components of the pages

Parts 6 and 7 build the pages out of components, and the prototype is their look, not their code:

- moved out of `src/gallery/pages/ClassificationRules.tsx` into `src/components/data`: the card of a condition
  (`ConditionRowEditor` with `TextTagInput`), the section Proposal (`ProposalSection`), and `LevelBadge`;
- not moved: `PrefilledRecordDialog` (the pages open the dialogs of New record of each table), the filtering,
  sorting, and counting in memory (the services do it), the checks of the dialog (the messages come from the
  service), and the invented lists of fields and operators (they come from `rule-conditions.ts` through the
  contract);
- the gallery shows the moved components themselves. Its entries of built-in rules, the filter Type, and a match
  with a target stay as they are, for later releases.

### 6. Page Classification Rules

Owner: `tests/component/pages/ClassificationRulesPage.test.tsx` (new).

59. `the table lists the rules with Name, Enabled, Priority, Result, Level, Pending, and Conflicts, and a click on a row opens nothing`
60. `the filters Result, Level, and Enabled and the search are sent to list`
61. `Add starts with one condition, offers the fields sorted by name, the operators of the chosen field, and the
value input of the operator`
62. `Add condition adds a card Condition 2, and the only card has no remove button`
63. `the dialog shows the values of the chosen result, and none for Ignore`
64. `Save sends the name, enabled, the conditions, the result, and the level, and shows no toast`
65. `a message of the service is shown under Name, and one of conditions in a box under Conditions`
66. `Edit opens a rule with its name and its conditions`
67. `Delete removes the selection after a confirmation, and the selection has no other action`
68. `Import JSON reads a rules file and shows the rules that were not stored in an alert dialog, and Export JSON
saves all the rules`
69. `Import JSON of a file with stored names asks first, naming them, and sends replace on Replace`
70. `the page is in the menu after Reconciliation` → `tests/component/` suite of the menu

### 7. Page Reconciliation

Owner: `tests/component/pages/ReconciliationPage.test.tsx`.

71. `the tab Pending has the columns Proposal and Level and the filters Proposal and Level, and the other tabs do
not`
72. `Level shows Sure, Suggestion, Conflict for Several matches, and Unmatched without a proposal`
73. `the details show the section Proposal under New record and Ignore: a card with the result, the level, the
lines of the conditions, and the names of the rules`
74. `the details of a transaction without a proposal have no section Proposal`
75. `Approve in the details approves the transaction and shows Transaction approved, and Approve of an Ignore
shows Transaction ignored`
76. `Edit opens the dialog of New record with the values of the match, and a match of Ignore has no Edit`
77. `Several matches has the heading Proposal · Several matches and a card for each match, and Approve of one
sends its match`
78. `a refusal of Approve opens the dialog of New record with the values of the match and the message`
79. `Approve for the selection shows 12 approved, 3 ignored. 5 left for review., with 2 failed. when a table
refused`
80. `a linked record opens by the arrow beside its kind, and shows its description under the label and the amount`
    → `tests/component/data/TransactionRecordsSection.test.tsx`

### 8. Several results

A rule has a list of results, and a rule with several results gives the level Choice. The table `rule_results`
takes the result of a rule out of `rules`; the migration `0039_classification_rules` is regenerated. The tests of
parts 2 to 7 send and read `results` instead of the result of a rule, and the seed `rules.json` and the rules files
of the tests write `results` as a list.

Owner: `tests/unit/rules/rules.crud.test.ts`, unless named.

81. `a rule is stored with its results in their order, of any tables and Ignore together`
82. `a rule without a result fails with A rule needs a result, and a result without the value of its table fails
naming the result`
83. `a rule with two equal results fails naming them`
84. `a rule with several results is listed with the result 3 options and the level Choice, and is stored as a
Suggestion`
85. `list keeps a rule when any of its results is of the result chosen, and filters by the level Choice`
86. `exportFile writes the results of a rule as a list, also of one result, and importFile reads them back` →
    `tests/unit/rules/rules.file.test.ts`
87. `a rule with several results gives a Choice labeled 3 options, with a match per result in the order of the
rule` → `tests/unit/proposals/proposals.test.ts`
88. `rules with the same results in any order agree: one result gives Sure or Suggestion, several a Choice` → the
    same file
89. `rules whose results differ give a Conflict, even when each offers a choice, with a match per different result`
    → the same file
90. `the filter proposal keeps a transaction when any of its matches is of it, and the filter level keeps Choice` →
    `tests/unit/transactions/transactions.list.test.ts`
91. `Approve of a Choice takes the match of the key sent, and fails with Choose one of the matches without one` →
    `tests/unit/proposals/proposals.approve.test.ts`
92. `batchApprove leaves a Choice and counts it as left` → the same file
93. `Add result adds a card Result 2, the only card has no remove button, and Level is hidden with several results`
    → `tests/component/pages/ClassificationRulesPage.test.tsx`
94. `Save sends the results in their order, and a message of results is shown in a box under Results` → the same
    file
95. `a rule with several results shows 3 options and the level Choice, and the filter Level offers Choice` → the
    same file
96. `a Choice shows 3 options and the level Choice in the color of Suggestion, and the filter Level offers Choice`
    → `tests/component/pages/ReconciliationPage.test.tsx`
97. `the details of a Choice have the heading Proposal · 3 options and a card per option in its order, and Approve
sends the key of its match` → the same file

`tests/performance/classification-rules.large.test.ts` gets a rule with several results and stays within its
limits.

### 9. Operators of text

A text field takes is, is not, is one of, is not one of, is empty, is not empty, contains, does not contain,
contains one of, does not contain any of, starts with, does not start with, starts with one of, does not start with
any of, ends with, does not end with, ends with one of, does not end with any of, in this order. Choice, number, and
date fields keep their operators. Operators are stored as text: no migration.

Owner: `tests/unit/rules/rule-conditions.test.ts`, unless named.

98. `a text field offers the text operators in their order, then the number ones, a number field the number ones
first, and a choice field is one of and is not one of` →
    `tests/unit/rules/rules.crud.test.ts`
99. `contains one of, starts with one of, and ends with one of fit a value that any of their values fits, and their
negative ones a value that none fits`
100.  `does not start with and does not end with fit a value that does not start or end so`
101.  `a transaction without the value fits every negative text operator, and not is not empty`
102.  `an operator of one value takes exactly one value, and an operator of a list one or more` →
      `tests/unit/rules/rules.crud.test.ts`
103.  `a reason lists the values of an operator of a list: Description contains one of "LIDL", "ALBERT"`
104.  `an operator of a list of text takes its values in the tag input of is one of` →
      `tests/component/data/ConditionRowEditor.test.tsx`

`tests/performance/classification-rules.large.test.ts` stays within its limits.

### 10. Text and number operators on both kinds

A text field and a number field take both the text operators and the number operators. Date and choice fields keep
theirs. Behavior 98 offers the shared set in its order. No migration.

Owner: `tests/unit/rules/rule-conditions.test.ts`, unless named.

105. `a number operator reads a text as a number when the whole text is one: 3050 fits between 3000 and 3299, and
5411 with spaces around it equals 5411`
106. `a text that is not a number fits no number operator but does not equal, and an empty value only does not
equal`
107. `a text operator on a number compares the number as text without trailing zeros: Amount ends with ".99" fits
-12.99`
108. `a number operator takes numbers and a text operator text, on a text field and on a number field` →
     `tests/unit/rules/rules.crud.test.ts`
109. `a reason writes the values of a number operator as numbers and of a text operator as text, on any field`
110. `a number operator on a text field takes a number box, and a text operator on a number field a text box` →
     `tests/component/data/ConditionRowEditor.test.tsx`
111. `Save sends the values of a number operator as numbers and of a text operator as text, on any field` →
     `tests/component/pages/ClassificationRulesPage.test.tsx`

`tests/performance/classification-rules.large.test.ts` stays within its limits.

### 11. Priority

A rule has a priority, a whole number, 0 by default. Of the enabled rules that fit a transaction only those with the
highest priority count: in the proposal, its matches, Approve, the filters of Pending, and `pending` and
`conflicts` of a rule. Candidates are stored as now; the views pick the highest priority. The column `priority` of
`rules` regenerates the migration `0039_classification_rules`. The seed `Zero amount` gets priority 100.

Owner: `tests/unit/proposals/proposals.test.ts`, unless named.

112. `a rule is stored with its priority, 0 when not sent, a negative one too, and a priority with decimals fails`
     → `tests/unit/rules/rules.crud.test.ts`
113. `list sorts the rules by priority` → `tests/unit/rules/rules.crud.test.ts`
114. `exportFile writes the priority of every rule, and importFile reads a rule without it as 0` →
     `tests/unit/rules/rules.file.test.ts`
115. `a rule of the file that differs from the stored one only in priority is different` →
     `tests/unit/rules/rules.file.test.ts`
116. `the seed gives a new database the rule Zero amount: amount equals 0, Ignore, Sure, priority 100` →
     `tests/unit/seed/seed.test.ts`
117. `a fee whose description names a shop takes the proposal of the fee rule at 50, not of the shop rule at 0, and
is no Conflict`
118. `a rule at 10 with one result covers a rule at 0 with several: no Choice`
119. `two rules at the highest priority that disagree are a Conflict, whatever the rules of a lower priority say`
120. `a transaction of 0 that a shop rule fits is Ignore by a rule of amount equals 0 at 100`
121. `disabling the rule of the higher priority brings the rule of the lower one back`
122. `pending and conflicts of a rule count only the transactions it counts for: a covered rule shows 0, and the
rule that covers it counts them`
123. `Approve and batchApprove take the result of the rules that count only` →
     `tests/unit/proposals/proposals.approve.test.ts`
124. `the filter proposal keeps a transaction by the matches of the rules that count only` →
     `tests/unit/transactions/transactions.list.test.ts`
125. `the dialog has Priority beside Enabled, 0 for a new rule, and Save sends it, a negative one too` →
     `tests/component/pages/ClassificationRulesPage.test.tsx`
126. `the column Priority shows the priority of each rule and sorts by it` →
     `tests/component/pages/ClassificationRulesPage.test.tsx`

`tests/performance/classification-rules.large.test.ts` gives some of its rules a priority and stays within its
limits.

No tests:

- Part 0 and the entries of the gallery for the pages of stage 2.
- `electron/ipc/contract.ts`: the suites of the contract cover `rules` and `proposals`.
- `docs/classification-rules.md`, `docs/transaction-links.md`, `docs/transactions.md`,
  `docs/design/user-interface.md`, `electron/README.md`, `docs/architecture/grand-capital.c4`.
- The changelog and the version.

## Out of scope

- Built-in rules, their limits, and a proposal with a target, beyond the prototype.
- Groups of conditions and "any of"; regular expressions.
- A rule that gives a transfer, an investment, or a crypto investment.
- Approval without asking; a rule made from an approval or suggested by the app.
- The undo of an approval; the history of a transaction.
- Tests for moving the data of a database of an earlier version, beyond the migration.
