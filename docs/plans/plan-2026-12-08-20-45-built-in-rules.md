# Built-in Rules: targets, proposals, and linked approvals

Status: Approved (2026-12-09)

## Reference

[Design](../design/design-2026-12-08-20-27-built-in-rules.md).

## Behaviors to test

Built in this order. Each part ends in a commit on the branch `built-in-rules`. One migration for the whole
release.

### 1. Built-in rules in the list

Owner: `tests/unit/rules/rules.builtin.test.ts` (new).

1. `a new database lists Opposite side of transfer, Opposite side of cash transfer, Refund of operation, Commission of transaction, and Tax withheld of income first, enabled, at priority 80 and Refund of operation at 70, with their first limits`
2. `a built-in rule is listed with its fixed result, the level By match, and no results of its own`
3. `the filter kind keeps the built-in rules, or the rules of the user`
4. `update of a built-in rule changes enabled, priority, its limits, and its conditions`
5. `a built-in rule is saved without a condition`
6. `update of a built-in rule with a name, a result, or a level fails with A built-in rule keeps its name and its result`
7. `close days below exact days fail with Close days cannot be below exact days`
8. `a limit that is not a whole number of its range fails on its field`
9. `a limit sent for a rule of the user, and a limit a built-in rule does not have (a percent of Tax withheld of income, exact days of Commission of transaction), is not kept`
10. `create never makes a built-in rule, whatever kind is sent`
11. `delete of a built-in rule fails naming it, and batchDelete skips the built-in rules and answers how many`
12. `a rule of the user cannot take the name of a built-in rule`

### 2. A rule of the user that gives a transfer

13. `a rule is saved with the result Transfer of type transfer or atm, and is listed as Transfer or Transfer · ATM` →
    `tests/unit/rules/rules.crud.test.ts`
14. `a result Transfer keeps no value of another table, and another result keeps no transfer type` →
    `tests/unit/rules/rules.crud.test.ts`
15. `the filter by result keeps the rules with a result Transfer` → `tests/unit/rules/rules.crud.test.ts`
16. `a rules file writes and reads a result Transfer with its type` → `tests/unit/rules/rules.file.test.ts`
17. `a transaction the rule fits, with no other side, gets the proposal Transfer at the level of the rule` →
    `tests/unit/proposals/proposals.test.ts`
18. `Approve of Transfer makes the outgoing side for money out and the incoming side for money in, of the type of the result, and the transaction is Approved` →
    `tests/unit/proposals/proposals.approve.test.ts`

### 3. Rules file and all data

19. `exportFile writes the built-in rules with their kind, enabled, priority, limits, and conditions, and no results` →
    `tests/unit/rules/rules.file.test.ts`
20. `a file exported and imported back stores nothing: its built-in rules are duplicates` →
    `tests/unit/rules/rules.file.test.ts`
21. `a built-in rule of a file that differs from the stored one is named in the question with the stored names, and nothing is stored without Replace` →
    `tests/unit/rules/rules.file.test.ts`
22. `Replace writes the enabled, priority, limits, and conditions of the built-in rule of the file, and gives the proposals again` →
    `tests/unit/rules/rules.file.test.ts`
23. `a file without a built-in rule leaves the stored ones as they are` →
    `tests/unit/rules/rules.file.test.ts`
24. `a built-in rule of a file with an unknown kind, a kind twice, another name, a result, or a level fails with its place, and the other rules are stored` →
    `tests/unit/rules/rules.file.test.ts`
25. `a limit of a built-in rule of a file that update refuses fails with its place and its message` →
    `tests/unit/rules/rules.file.test.ts`
26. `Remove All Data deletes the rules of the user and gives the built-in rules their first enabled, priority, and limits, and no conditions` →
    `tests/unit/data-transfer/data-transfer.test.ts`
27. `Export All, Remove All Data, and Import All give the built-in rules the changed values of the export` →
    `tests/unit/data-transfer/data-transfer.test.ts`

### 4. The row of a statement

Owner: `tests/unit/transactions/transactions.steps.test.ts`.

28. `two transactions made by two steps from one row of a file keep the same row number, and those of two rows keep two`
29. `a transaction a later statement reads again keeps the row of each statement`

### 5. What a built-in rule finds

Owner: `tests/unit/rules/built-in-rules.test.ts` (new). Pure functions of `built-in-rules.ts`.

Transfer:

30. `money in on another account with the same amount in one currency within the exact days is an exact target`
31. `money in on the same account in another currency is a target, and one in the same currency is none`
32. `a pair in two currencies is an exact target when one side names the amount and the currency of the other, by its counterparty amount or its original amount`
33. `a pair in two currencies where no side names the other is never an exact target`
34. `money in after the exact days and within the close days is a close target`
35. `money in within the close percent below the money out is a close target, and one above the money out in one currency is none`
36. `money in dated before the money out is no target when both transactions have a time, or none has, and the same holds seen from the money in`
37. `money in dated 1 day before the money out is a target when one of the two has a time and the other has none: exact with the same amount, close by the close limits, and 2 days before is none`
38. `a transaction of the same sign, or of amount 0, is no target`
39. `an amount in another currency is compared by the stored rate of the date of the money in, and is no close target without a rate`
40. `of equal transfers the first of one side keeps the first of the other and the second the second, by the bank time and then by the order they were stored`
41. `an equal transfer with no target at its place keeps none of them`
42. `exact targets on two accounts, or of two dates, all stay`

Refund:

43. `money in with the same description as an earlier money out on the same account, of its amount, within the exact days, is an exact target`
44. `money in not above the purchase within the close days is a close target, and one above it is none`
45. `the counterparty is compared when both transactions have one, else the description, ignoring case and the spaces around it`
46. `a description inside the other is like it when the shorter one has 4 characters or more, and is not with 3`
47. `a purchase on another account, in another currency, or dated after the money in is no target`

Commission:

48. `money out equal to the commission kept on a transaction of the same row of the same statement is an exact target, marked as of the same row`
49. `the same row of another statement, and the same row with another amount, is no target by the row`
50. `money out equal to the commission kept on a transaction of the same account and bank date is an exact target`
51. `a commission kept in another currency than the money out is no exact target`
52. `with a condition, money out not above the close percent of a transaction of the same account within the close days before or after it is a close target`
53. `without a condition the rule finds no close target`

Tax:

54. `money out with the asset of a money in of the same account and bank date is an exact target`
55. `a transaction without an asset, another asset, or another account gives no target`
56. `money out with the asset of a money in of the same account within the exact days before or after it is an exact target, within the close days a close one, and after them none`
57. `with the first limits a tax of the next bank date is a close target, and with exact days of 1 an exact one`
58. `money out above the money in, or in another currency, is no target`

Common:

59. `a rule keeps the exact and the close targets of a transaction`
60. `amounts are compared without their sign, and a commission kept without a currency is in the currency of the target`
61. `Opposite side of transfer and Refund of operation count days by the date, Commission of transaction and Tax withheld of income compare the bank date`
62. `an ignored transaction is found as a target and keeps its place among equal transfers`
63. `the line of a reason says the match: Same amount 1 day later, Same amount 1 day earlier, Names the amount received, Amount within 3%, 6 days later, Same description 8 days earlier, Same row of the statement, Equals the commission of the operation, Same asset, 1 day later, Same asset, the same day`

### 6. Candidates and the proposal

Owner: `tests/unit/proposals/proposals.builtin.test.ts` (new).

Transfers:

64. `two pending sides of a transfer imported in one file each get the proposal Transfer to and Transfer from the account of the other, Sure`
65. `a side imported by a later file gives both transactions their proposal`
66. `a transaction imported later that is an exact target, or an equal transfer of an earlier time, changes the proposal of the stored one`
67. `a rate stored after the import gives a close transfer in two currencies its proposal`
68. `a fee and its operation made by two steps from one row of one file get the proposal by the row`
69. `the two legs of an exchange on one account get the proposal of a transfer to that account`
70. `a close transfer is a Suggestion`
71. `while an exact target counts the close ones of the rule do not, and a close one counts once the exact one is ignored or takes another record`
72. `while a target of the same row counts it is the only target of Commission of transaction`
73. `a transaction with two targets of one rule gets 2 options, a Choice, each match with its target`
74. `the target of a transfer counts while it is pending without records or approved as a transfer of one side, and not when it is ignored, has another record, or is a transfer of two sides`
75. `two payments that both have one received transaction as their exact target each get a Suggestion, and the received one gets 2 options`
76. `a contested target is Sure again once the other payment is ignored, takes another record, or is merged with another side`
77. `equal transfers paired by their place are not contested and stay Sure`

A target that counts:

78. `a refund whose purchase is approved as one expense gets Refund of Expense · Groceries`
79. `a refund whose purchase is pending with a Sure proposal of an expense gets the same label by that proposal`
80. `a refund whose purchase is pending with a Suggestion, a Choice, a Conflict, or no proposal gets Refund of purchase with its date`
81. `a purchase made into two expenses, or into a refund, or pending with a Sure proposal of another table, is no target`
82. `a purchase whose linked refunds leave less than the refund is no target: with a refund of all of it none, with a refund of 12.00 of 45.00 a target for 33.00 and none for 40.00, and a refund in another currency takes nothing`
83. `a fee gets Commission of Investment, of Income · Salary, or of Transfer by the one record of its approved operation`
84. `a fee whose operation is pending with a Sure proposal of a transfer gets Commission of Transfer, and with a proposal that is not Sure Commission of operation with its date`
85. `a fee whose operation is an expense, approved or by a Sure proposal, gets the proposal of the rules of the user`
86. `a tax gets Tax of Dividend or Tax of Income · Salary by the record or the Sure proposal of its income, and Tax of income with its date otherwise`
87. `a tax dated a day after its dividend is a Suggestion, and Sure once the exact days of the rule are 1`
88. `the proposal of a target is read without its own candidates of a refund, a commission, and a tax`
89. `a certain target hides the uncertain ones of the rule: a tax next to a dividend with a Sure proposal and an income with none gets Tax of Dividend, and with two incomes without a Sure proposal 2 options`
90. `an uncertain exact target hidden by a certain close one does not hide it: the certain close target is the proposal`

Priority:

91. `a rule of the user that gives an expense, of a higher priority, covers an exact match of a built-in rule, and one of a lower priority is covered by it`
92. `a built-in rule and a rule of the user that gives an expense, of one priority, give Several matches, a Conflict`
93. `a close match does not count for a transaction with a Sure candidate of a lower priority, of a rule of the user that takes no target or of a built-in rule`
94. `a close match counts against a Suggestion and a Choice of the rules of the user, by the priority`
95. `a rule of the user that gives Transfer takes the one target of Opposite side of transfer: an exact target is Sure, a close one is of the level of the rule, and a contested one is a Suggestion`
96. `a rule of the user that gives Transfer with several targets gives a Choice of them`
97. `a rule of the user that gives Transfer of a higher priority than Opposite side of transfer still takes its target`
98. `a rule of the user that gives Transfer at priority 0 with a target counts at the priority of Opposite side of transfer: a rule of priority 10 does not cover it`
99. `a rule of the user that gives Transfer at priority 0 without a target is covered by a rule of priority 10`
100.  `in a rule of several results the result Transfer becomes an option for each target, the other results stay, and the level is a Choice`
101.  `with Opposite side of transfer disabled, the rule gives Transfer, one side`
102.  `a rule of the user that gives Commission takes the one target of Commission of transaction: the match is the commission of the result linked to the target, Sure with an exact target, of the level of the rule with a close one`
103.  `a rule of the user that gives Tax takes the target of Tax withheld of income, with the type and the base of the result`
104.  `a rule of the user that gives Commission or Tax at priority 0 with a target counts at the priority of its built-in rule, one of a higher priority still takes the target, and several targets give a Choice of them`
105.  `in a rule of several results the result Commission becomes an option for each target, and the other results stay`
106.  `a result takes the target of its own built-in rule only: Commission with a target of Tax withheld of income, and Tax with a target of Commission of transaction, count by the priority`
107.  `a rule that gives Commission or Tax without a target, or with its built-in rule disabled, gives the fee linked to nothing at the priority of the rule`
108.  `a commission and a tax of a rule that took the target are labelled Commission · broker of Investment, Tax · tax, dividends of Dividend, and Commission · broker of operation with its date`

Other:

109. `a disabled built-in rule gives no candidate, and its pending and conflicts are 0`
110. `the conditions of Opposite side of transfer are checked on both transactions, and those of another built-in
rule on the pending one only`
111. `a changed limit, and a changed condition, of a built-in rule gives the proposals again`
112. `the undo of an import that wrote a target removes the proposal of the other transaction`
113. `the undo of an import that wrote an exact target gives the other transaction its close target back`
114. `an ignored transaction has no proposal and is no target, and restored it has both again`
115. `of gives a match of a built-in rule with its key, level, target, the lines of its reason, and Built-in: with the name of the rule; a match that took the target of a rule of the user names both rules`
116. `the filter proposal keeps transfers and refunds, a match of Commission of transaction is of commissions, and one of Tax withheld of income of taxes`
117. `pending and conflicts of a built-in rule count the transactions whose target counts, a transaction with two targets once`

### 7. Linked records

Owner: `tests/unit/transaction-links/transaction-links.linked.test.ts` (new).

118. `createLinked of a transfer makes one transfer with the two sides of the two transactions, and both are Approved`
119. `the type of the transfer follows the rule of Merge: an fx of two currencies, on two accounts or on one, an atm with an account of Cash`
120. `createLinked of a transfer whose target is a transfer of one side merges into it`
121. `createLinked of a transfer whose money in is dated 1 day before the money out makes the transfer`
122. `a transfer received 1 day before it was sent is saved, and 2 days before fails with Received date cannot be more than 1 day before the sent date` → `tests/unit/transfers/transfers.fields.test.ts`
123. `the candidates of Merge keep a side received 1 day before the sent date, with a search text too, and none received 2 days before` → `tests/unit/transfers/transfers.merge.test.ts`
124. `Merge of an incoming side dated 1 day before the outgoing one makes the transfer, and 2 days before is rejected` → `tests/unit/transfers/transfers.merge.test.ts`
125. `createLinked of a refund makes an expense below zero linked to the expense of the target, with its category and flags`
126. `createLinked of a commission makes a withholding commission linked to the record of the target`
127. `createLinked of a tax makes a withholding tax linked to the dividend or the income of the target`
128. `createLinked of a commission with values writes their type, and of a tax their type and their base, withholding`
129. `createLinked of a refund, a commission, or a tax with a pending target, or one that does not fit, fails and writes nothing`
130. `a refusal of a table, of Merge, or of a link is answered as it is and leaves nothing written`
131. `a target of a transfer that no longer counts fails with The other transaction is no longer free`

### 8. Approve

Owner: `tests/unit/proposals/proposals.approve.test.ts`.

132. `Approve of a transfer proposal approves both transactions, and the other one has no proposal after it`
133. `Approve of 2 options without a key fails with Choose one of the matches, and with a key takes that target`
134. `Approve of a refund, of a commission, and of a tax proposal with an approved target makes the linked record`
135. `Approve of a commission and of a tax of a rule of the user that took the target writes the type and the base of the result, withholding, linked to the record of the target`
136. `Approve of a match whose target is pending with a Sure proposal approves the target first and then links to its record`
137. `Approve of a match whose target is pending without a Sure proposal fails with Approve the operation first, and nothing is written`
138. `a target that fails its own approval fails the call, and nothing is written`
139. `Approve of a fee of a pending side of a transfer approves both sides and links the fee`
140. `approve answers how many transactions left Pending: 1, 2 with the other side or the target, 3 for a fee of a pending side of a transfer`
141. `batchApprove approves the Sure matches with a target and leaves the Suggestions`
142. `batchApprove of a fee selected before its operation approves both, whatever the order of the selection`
143. `batchApprove takes the transactions by the date, the bank time, and the id: of two refunds of the whole of one purchase the earlier is linked and the later is left, whatever the order of the selection`
144. `batchApprove leaves two payments that contest one received transaction, and their fees`
145. `batchApprove of both sides of one transfer counts them as approved once each and makes one transfer`
146. `batchApprove of a fee whose Sure target is outside the selection approves the target with it and counts both as approved`
147. `batchApprove counts a match whose target was taken earlier in the selection, or cannot be approved, as left`

### 9. Migration

148. `a database of the version before gets the five built-in rules, and its rules, candidates, and statement rows stay` →
     `tests/unit/db/migrator.test.ts`

### 10. Page Classification Rules

Owner: `tests/component/pages/ClassificationRulesPage.test.tsx`.

149. `a built-in rule has a lock icon named Built-in rule, and its selection offers no Delete`
150. `the filter Type is sent to list`
151. `Edit of a built-in rule opens its dialog with Priority, Enabled, the fixed result, and the limits of its kind`:
     Opposite side of transfer names no level next to its matches, Tax withheld of income names Sure and Suggestion.
152. `the dialog of Commission of transaction shows A close match needs a condition while it has none`
153. `the dialog of Tax withheld of income shows Within days of both matches, no percent, and the line The same asset`
154. `Save of a built-in rule sends enabled, priority, the limits, and the conditions, and no name and no result`
155. `a message of the service is shown under its limit`
156. `the dialog of a rule of the user offers the result Transfer with its type, and Save sends it`

### 11. Page Reconciliation

Owner: `tests/component/pages/ReconciliationPage.test.tsx`.

157. `the filter Proposal offers Transfer and Refund`
158. `a match with a target is a card with its result, level, reason, and the card of the other transaction, with Approve and no Edit`
159. `the arrow of the target opens the other transaction`
160. `Approve of a match with a target sends its key and shows Transaction approved, or the number the service answers: 2 transactions approved, 3 transactions approved`
161. `Approve the operation first is shown as the message of the service`

### 12. Speed

Owner: `tests/performance/classification-rules.large.test.ts`. On 10,000 stored transactions with 300 rules of
the user and the five built-in rules enabled, 1,000 of the transactions being sides of transfers and 500 fees of
the same row as their operation:

162. `a statement import of 1,000 transactions stays within the limit it has without built-in rules, plus a half`
163. `the list of Pending and the list of rules stay within their limits`
164. `Approve of one transfer proposal takes under 200 ms`
165. `batchApprove of 500 pending operations with their 500 fees takes under 5 s`
166. `a changed limit of a built-in rule takes under 2 s`

### 13. Negative number operators

Owners: `tests/unit/rules/rule-conditions.test.ts`, `tests/unit/rules/rules.crud.test.ts`,
`tests/component/data/ConditionRowEditor.test.tsx`.

167. `is not between, is less or equal, and is greater or equal fit a number the positive operator does not fit,
both ends of between excluded`
168. `a text that is not a number and an empty value fit is not between, is less or equal, and is greater or equal`
169. `a reason writes is not between with both of its values: Bank Category is not between 4000 and 4999`
170. `a condition with values of another kind, or not as many as its operator takes, fails on conditions`: is not
     between takes two values, the smaller one first, and only numbers; Date does not take it.
171. `a number operator on a text field takes a number box, and a text operator on a number field a text box`: is not
     between takes Minimum and Maximum.

### 14. Conditions of a transfer on both sides

Owner: `tests/unit/proposals/proposals.builtin.test.ts`.

172. `a transaction the conditions of Opposite side of transfer do not fit is no target of it, and one of two
targets left out leaves the other Sure`

### 15. Counterparty account

Owner: `tests/unit/proposals/proposals.builtin.test.ts`.

173. `a transaction whose counterparty account is the number of an own account has targets only on that account,
from both sides`
174. `a counterparty account that names an own account without a pair on it leaves the transaction Unmatched, and a
masked number or the number of no own account changes nothing`
175. `a close target on the account a counterparty account names is Sure from both sides while it is the only
target on that account, and a Suggestion with two`
176. `a changed number of an account gives the proposals of the transactions that name it again`
177. `a counterparty account names an account by its IBAN, typed in groups and in lower case`

### 16. Opposite side of cash transfer

Owner: `tests/unit/proposals/proposals.builtin.test.ts`; the catalog of five rules in the owners of parts 1, 3, and 9.

178. `a withdrawal and its cash get their proposal by Opposite side of cash transfer, and a pair of two bank
accounts by Opposite side of transfer`
179. `with Opposite side of cash transfer disabled a withdrawal and its cash get no proposal, and with Opposite side
of transfer disabled they still get theirs`
180. `the conditions of Opposite side of cash transfer are checked on the transaction of the bank, never on the one
of cash`
181. `a transaction the conditions of Opposite side of transfer leave out still gets its cash by Opposite side of
cash transfer`
182. `the two legs of an exchange of cash get their proposal by Opposite side of cash transfer`

### 17. A transfer of cash of one row

Owners: `tests/unit/proposals/proposals.builtin.test.ts`, `tests/unit/rules/built-in-rules.test.ts`.

183. `cash moved between two places of cash by two steps from one row of one file is Sure by the row, and another
payment of the same amount is no target of it`
184. `a pair with a side on a place of cash is a target of the rule of cash only, and a pair of two other accounts
of Opposite side of transfer only`
185. `a withdrawal and the cash of the same row of one file, on two accounts, are the only target of each other,
whatever their dates and amounts`

A step of a statement of a bank cannot set an account of Cash yet (`Account is not of the institution`), so the
withdrawal of a bank with its cash is tested on `targetsOf` alone; the import of both sides from one row is not part
of this release.

### 18. One institution

Owner: `tests/unit/proposals/proposals.builtin.test.ts`.

186. `a transfer between two accounts of one institution is looked for within 1 day only, and one between two
institutions within the days of the rule`

### 19. The nearest in time

Owners: `tests/unit/proposals/proposals.builtin.test.ts` (187 to 193), `tests/unit/rules/built-in-rules.test.ts`
(194 to 198).

187. `two payments of two accounts and two equal amounts received each take the one of their time, all four Sure`
188. `of two equal payments the one a second before the money received takes it, and the earlier one gets no
proposal`
189. `money that passes through an account is paired by the time, and the pair left without the taken ones is Sure`
190. `two transfers of one amount on one day, each with its other side within seconds, are two Sure pairs`
191. `two exact targets less than 30 seconds apart stay a Choice`
192. `equal transfers left once the time took one of them are paired by their place among those left`
193. `a payment imported later, as near in time to the money received as the one that took it, breaks that pair,
and the payment of before takes its other target`
194. `an exact target 120 seconds away is the only exact one, a target without a time is ignored by the time, and at
121 seconds both stay`
195. `the nearest target is taken when the next nearest is 30 seconds further, and not when it is 29`
196. `a pair is taken only when the target has no other transaction as near: a rival 20 seconds further from the
target leaves all pairs`
197. `the time between two sides is that of their moments: of two time zones, and over midnight`
198. `a close target of a transaction the time paired stays`

`transferTargets` becomes `transferPairs`, the pairs of one transaction, and `transferFinder`, which keeps the pairs
of a refresh and chooses among them; `placed` counts the place among the transactions the time left. `neighbors`
adds the transactions within `chainDays` of a written one, and `universeAround` reads twice that far when it is
further than the pool.

### 20. The only possible pair

Owners: `tests/unit/proposals/proposals.builtin.test.ts` (199, 200), `tests/unit/rules/built-in-rules.test.ts`
(201 to 204).

199. `money that passes through an account without times: each side takes the target that has no other pair, and all
four are Sure`
200. `a payment imported later that gives one of two targets a second pair leaves the other target as the only
possible one`
201. `a transaction with two exact targets takes the one that has no other exact pair, and the other target loses it`
202. `with two targets that have no other exact pair, and with two that both have one, all targets stay`
203. `a pair of the time is not counted: a transaction left with two targets takes the one whose other pair the time
took`
204. `a transaction with its other side of the same row takes no part in the only possible pair: another target of it
keeps its other targets`

`transferFinder` gets `leftOf`, `onlyOf`, and `partnerOf`; `placed` counts the place among the transactions with no
other side by the time or as the only possible pair. `chainDays` stays three times the exact days and 1: six exact
pairs in a row are that far apart at most.

### 21. Not tested

- `src/gallery/`: the dialog of a built-in rule with two matches and Priority, the labels of the proposals.
- `docs/classification-rules.md`, `docs/transaction-links.md`, `docs/transfers.md`, `docs/statements.md`,
  `docs/design/user-interface.md`, `electron/README.md`, `docs/architecture/grand-capital.c4`.
- `CHANGELOG.md` and the version.

## Out of scope

- The undo of an approval; the history of a transaction.
- Links found after both records are approved; a transaction the bank changed classified again.
- Approval without asking.
- A rule of the user that gives an investment or a crypto investment.
- A fee linked to an expense; a refund found without a like description; a transfer between two accounts of banks
  found by the row of a statement.
- A return of a tax, a refund of a commission, and a reversal of an income or a dividend found by a built-in rule.
- A proposal by the sign alone.
- Edit of a match with a target.
- Tests for moving the data of a database of an earlier version, beyond the migration.
