# Classification Rules

## Purpose

Say once what a kind of transaction is, by any value its statement gives, so the app proposes a result for every
pending transaction and why, and the user approves one or many at once instead of making each record by hand.

## Capabilities

- [Rules](#rules): add, edit, enable, and delete the rules of the user, each with one result or several to choose from
- [Built-in rules](#built-in-rules): six rules with a fixed result that find another transaction or the open debt a
  transaction repays
- [Vacations](#vacations): a built-in rule that offers one category for the usual expenses within the dates of a
  vacation, and asks again about those approved before the vacation was added
- [Changes of the bank](#changes-of-the-bank): ask again about an approved or ignored transaction when an import changed
  it so that the rules give another result
- [What a built-in rule finds](#what-a-built-in-rule-finds): the other side of a transfer, the purchase of a refund,
  the operation of a fee, and the income of a tax
- [Rules file](#rules-file): export the rules as JSON and import them back
- [Proposal](#proposal): what the rules give each pending transaction
- [Approve](#approve): do what the proposal says, for one transaction or for a selection
- [Auto approval](#auto-approval): let a Sure rule approve its transactions without a click on Approve
- [Rule from a record](#rule-from-a-record): make a rule, or add to one, from a transaction classified by hand
- [Classification Rules page](#classification-rules-page): the page of the rules

## Global rules

- [ ] A rule never writes a record: it only proposes. Records are made by Approve, by [auto approval](#auto-approval)
      at the end of an import, or by New record on [Reconciliation](transaction-links.md#reconciliation).
- [ ] A rule fits a transaction when every one of its conditions does; there are no groups of conditions and no "any
      of". "Either of two" is written as `is one of` within one field, or as two rules with the same result.
- [ ] A disabled rule fits no transaction: it proposes nothing, and its Pending and Conflicts are 0.
- [ ] Of the rules that fit a transaction, only those with the highest priority count; the others are left out
      completely. Different results of rules of one priority that do not agree are never ordered: they are shown as
      `Several matches`, and the user chooses. The results of one rule keep the order the user gave them.
- [ ] A new database has the rule `Zero amount`: Amount equals `0`, Ignore, Sure, priority 100.
- [ ] A new database has the seven built-in rules: Opposite side of transfer, Opposite side of cash transfer,
      Commission of transaction, and Tax withheld of income, enabled, at priority 80, Refund of operation, enabled, at
      70, Vacations, enabled, without a category and without dates, and Debt repayment, enabled, at
      priority -1. A built-in rule is never
      added and never deleted.

## Shared concept: a condition

A condition reads one field of a transaction, compares it by an operator, and takes the values the operator needs:
one for most operators, two for `between` and `is not between`, one or more for `is one of`, `is not one of`, `contains one of`,
`does not contain any of`, `starts with one of`, `does not start with any of`, `ends with one of`, and
`does not end with any of`, none for `is empty` and `is not empty`.

| Kind   | Fields                                                                                                                                                                                                                                                      | Operators                                                                 |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| text   | Description, Counterparty, Counterparty Account, Bank Category, Transaction Type, Direction, Bank Status, Reference, Transaction ID, Variable Symbol, Constant Symbol, Specific Symbol, Commission Type, Commission Description, External Commission, Asset | the text operators, then the number operators                             |
| number | Amount, Bank Original Amount, Exchange Rate, Balance After, Commission, Counterparty Amount, Quantity, Price                                                                                                                                                | the number operators, is empty, and is not empty, then the text operators |
| choice | Institution, Account, Currency, Bank Original Currency, Commission Currency, Counterparty Currency                                                                                                                                                          | is one of, is not one of                                                  |
| date   | Date                                                                                                                                                                                                                                                        | before, after, between                                                    |

- [ ] The text operators are is, is not, is one of, is not one of, is empty, is not empty, contains, does not
      contain, contains one of, does not contain any of, starts with, does not start with, starts with one of, does
      not start with any of, ends with, does not end with, ends with one of, does not end with any of. The number
      operators are equals, does not equal, greater than, less than, between, is less or equal, is greater or
      equal, and is not between.
- [ ] A text operator on a number compares the number as text, written without trailing zeros and without
      thousands separators (`-1250.5`, `100`): `Amount ends with ".99"` fits `-12.99`.
- [ ] A number operator on text reads the text as a number only when the whole text, without the spaces around it,
      is a number: `5411` is, also with spaces around it, `5411 Groceries` is not. Text that is not a number fits
      only the negative number operators, as a transaction without the value does: `Bank Category between 3000 and
3299` fits `3050`, `Bank Category is not between 4000 and 4999` fits `Groceries`, and every transaction fits
      exactly one of `equals 5411` and `does not equal 5411`.
- [ ] The values of a number operator are numbers, and those of a text operator text, on any field.
- [ ] Text is compared ignoring case, in any alphabet, and the spaces around it: `silpo` fits `SILPO 123 KYIV`,
      `сільпо` fits `СІЛЬПО`.
- [ ] Numbers are compared at two decimals. The amount keeps its sign: `less than 0` is money out.
- [ ] `between` and the dates include both ends; `is not between` fits a number below the smaller value or above
      the larger one. `is less or equal` and `is greater or equal` fit the value itself. Date is the date of the transaction, the date the file wrote.
- [ ] A transaction without the value fits `is empty` and every negative operator: `is not`, `is not one of`,
      `does not contain`, `does not contain any of`, `does not start with`, `does not start with any of`,
      `does not end with`, `does not end with any of`, `does not equal`, `is less or equal`, `is greater or equal`,
      and `is not between`; it fits no other operator.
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
      commission with its type, a dividend, one side of a transfer of the type Transfer or ATM, an investment, a crypto
      investment, a debt with its Direction and Deadline after (days), or Ignore. A tax or a commission without a type or a base takes `Unknown`.
- [ ] A trade is a transaction with a quantity other than 0: a buy for money out, a sale for money in. A rule with a result
      Investment or Crypto Investment fits only trades: any other transaction gets no proposal of it,
      whatever its conditions, also when the rule has other results. The two have no values of their own, and are listed
      as `Investment` and `Crypto Investment`.
- [ ] A result Debt opens a new [debt](debts.md#open-a-debt-of-a-transaction) of the transaction: its Direction is
      required (`Direction is required`), and Deadline after (days), a whole number of 0 or more, gives the Deadline as
      the date of the transaction plus these days. A rule with a result Debt fits only money out for Lent and money in
      for Borrowed: any other transaction gets no proposal of it. It is listed as `Debt · Lent` or `Debt · Borrowed`.
- [ ] A rule has one result or more, in their order, of any tables and Ignore together. A rule without a result
      fails (`A rule needs a result`), and two equal results fail naming them (`Result 3 is equal to Result 1`).
- [ ] Each result keeps only the values of its table: no value of another table, and a result of Ignore no table
      and no value.
- [ ] The level is Sure or Suggestion, Suggestion when not given; a rule is enabled when not said otherwise. The
      level applies to a rule of one result: a rule of several results is a Choice, kept as a Suggestion.
- [ ] A Sure rule of one result may have auto approval, off when not given. Any other rule keeps it off, whatever is
      sent: a change of the level to Suggestion, or a second result, turns it off.
- [ ] The priority is a whole number, 0 when not given, and may be negative (`Priority must be a whole number`). A narrower rule takes a higher priority than a general one, so it covers it. A recommended scale, not
      a limit: 100 technical rules (`Zero amount`), 50 a type of transaction (fees), 20 a period (a trip), 10 a
      narrower rule of one shop, 0 shops, -10 general rules by bank category.
- [ ] A rule without a name fails on its name (`Name is required`); no two rules have one name, compared ignoring
      case and the spaces around it (`Rule "Silpo groceries" already exists`).
- [ ] A rule without a condition fails (`A rule needs a condition`). A condition whose field does not take its
      operator, or whose values are not of the kind of the field or not as many as the operator takes, fails naming
      the condition (`Condition 2: Date does not take "contains"`, `Condition 1: operator "between" takes two values`,
      `Condition 1: operator "equals" takes only numbers`).
- [ ] `between` and `is not between` take the smaller value or the earlier date first; equal ends are allowed
      (`Condition 1: operator "between" takes the smaller value first`).
- [ ] A rule may have several conditions on one field; an edit replaces the conditions of the rule.
- [ ] A value repeated in the list of a condition is stored once.
- [ ] A result of an expense needs a category, a result of an income an income category, and the message names
      the result (`Result 2: Category is required`, `Result 1: Income category is required`).
- [ ] An institution or an account of a condition is one that exists when the rule is written
      (`Condition 1: Institution 9 does not exist`). One deleted later stays in the condition, shown as `Deleted`, and
      fits no transaction; the rule is still edited, enabled, and disabled with it.
- [ ] A category or an income category a rule points at is not deleted; the reason names rules.
- [ ] A result Transfer is the outgoing side of a transfer for money out and the incoming side otherwise, listed as
      `Transfer` or `Transfer · ATM`.
- [ ] The rules are listed with their result (`Expense · Groceries`, `Tax · military, unknown`, `Ignore`, or
      `3 options` for several), their priority, their level (Sure, Suggestion, Choice, or By match for a built-in rule but
      Vacations), their Pending, the number
      of pending transactions with a proposal each counts for, and their Conflicts, how many of those have
      `Several matches`. A rule always covered by a rule of a higher priority has 0 of both.
- [ ] The built-in rules come first in the default order. The list filters by type (Built-in, Custom), by result,
      keeping a rule when any of its results is of a chosen one, Transfer included, by level, Choice included, and by
      enabled, searches in the name and the values of the conditions (an institution and an
      account by name), and sorts by name, enabled, priority, result, level, auto approval, Pending, and Conflicts.

---

### Built-in rules

**Purpose.** Find the transaction another one belongs with, which no rule of one transaction can tell: the other side
of a transfer, the purchase of a refund, the operation of a fee, and the income of a tax; and the open debt a
transaction repays.

**Workflow.**

1. User opens a built-in rule by its Edit button.
2. User changes its priority, enables or disables it, changes its limits, turns its auto approval on or off, or adds
   conditions, and saves.

**Rules.**

| Name                           | Result            | Exact match, Sure                               | Close match, Suggestion                                                           |
| ------------------------------ | ----------------- | ----------------------------------------------- | --------------------------------------------------------------------------------- |
| Opposite side of transfer      | Transfer to it    | within `2` days                                 | within `10` days, amount within `3` %                                             |
| Opposite side of cash transfer | Transfer to it    | within `2` days                                 | within `10` days, amount within `3` %                                             |
| Refund of operation            | Refund linked     | within `30` days                                | within `90` days                                                                  |
| Commission of transaction      | Commission linked | the same row of the statement, or the same date | the same row, or with a condition within `0` days; not above `10` % of the amount |
| Tax withheld of income         | Tax linked        | within `0` days                                 | within `3` days                                                                   |
| Debt repayment                 | Repayment linked  | the rest of the debt                            | a part of the rest, or not above the rest plus `5` %                              |

- [ ] A built-in rule has a name and a result that never change, the level By match (an exact match is Sure, a close
      one a Suggestion, but for a close match of a transfer on a named account, which is Sure), a priority, enabled, auto approval, off at first, its limits, and conditions that are not needed.
- [ ] Debt repayment offers each open debt with an opening to a pending transaction of the sign that repays it, whose
      amount at the stored rate of its date in the currency of the debt is at most the rest plus the close percent. The
      rest at two decimals is an exact match, Sure, which auto approval may take; a part of the rest and a close match
      above it are a Suggestion; several debts are a Choice. Its priority is below the default 0, so a rule of 0 or above
      wins over it, and it wins over a rule below its priority, such as a general rule by bank category at -10. The
      user may change its priority.
- [ ] A name, a result, or a level sent with a change fails: `A built-in rule keeps its name and its result`.
- [ ] Days are whole numbers of 0 or more and a percent a whole number from 0 to 100; another value fails on its limit
      (`Close percent must be a whole number from 0 to 100`). Close days below exact days fail:
      `Close days cannot be below exact days`. A limit a rule does not have is not kept.
- [ ] The conditions of Opposite side of transfer are checked on both transactions: a transaction they do not fit
      gets no proposal of the rule and is no target of it. Those of Opposite side of cash transfer are checked the
      same way on a transaction of a bank, and never on a transaction of a place of cash. The conditions of the
      other built-in rules are checked on the pending transaction, never on the other one.
- [ ] Delete of a built-in rule fails (`Built-in rule "Refund of operation" cannot be deleted`); a delete of a
      selection deletes the rules of the user and names the built-in rules it kept.
- [ ] A rule of the user cannot take the name of a built-in rule.
- [ ] Remove All Data deletes the rules of the user and gives the built-in rules their first values, auto approval off,
      and no conditions.

---

### Vacations

**Purpose.** Stop and ask during a vacation: the usual expenses (groceries, restaurants, transport) may belong to
the vacation, while at any other time the same rules stay Sure.

**Workflow.**

1. User opens Vacations by its Edit button.
2. User picks the category of its result and the categories of expenses it applies to, adds the dates of each
   vacation, a future one too, and saves.
3. A pending transaction dated within a vacation, proposed as an expense of one of the categories, is a Choice with
   the category of Vacations first.
4. An expense approved before the vacation was added is on Pending again, and the user chooses the category of the
   vacation or the one the expense has.

**Rules.**

| Transaction       | Proposal of the rules of the user | Proposal with Vacations                           |
| ----------------- | --------------------------------- | ------------------------------------------------- |
| SILPO, 2027-07-03 | Expense · Groceries, Sure         | Choice: Expense · Vacation, Expense · Groceries   |
| SILPO, 2027-07-20 | Expense · Groceries, Sure         | Expense · Groceries, Sure                         |
| Cafe, 2027-07-05  | Expense · Restaurants, Suggestion | Choice: Expense · Vacation, Expense · Restaurants |
| Shop, 2027-07-06  | Choice: Groceries, Pharmacy       | Choice: Expense · Vacation, Groceries, Pharmacy   |
| Rent, 2027-07-02  | Expense · Housing, Sure           | Expense · Housing, Sure                           |
| Hotel, 2027-07-02 | Expense · Vacation, Sure          | Expense · Vacation, Sure                          |

With the result Vacation, the categories Groceries, Restaurants, and Transport, and the dates 2027-07-01 to
2027-07-14.

- [ ] Vacations is the sixth built-in rule. It has enabled, one result category of expenses, a set of categories of
      expenses, a list of periods, each a first and a last date, both counted, and conditions that are not needed.
      It has no priority, no limits, no auto approval, and no level of its own: it is listed as a Choice, with the result
      `Expense · Vacation`, or `No category`.
- [ ] It finds no other transaction. For a pending transaction dated within one of the periods that every
      condition of Vacations fits, every rule that counts with an option Expense of one of the categories gets one
      more option, Expense of the result category, the first of its options: the proposal is a Choice. The level
      of the rule does not matter.
- [ ] The option is added once per rule, and not to a rule that already offers the result category. Two rules that
      agreed still agree. A Conflict stays a Conflict.
- [ ] The option counts at the priority of the rule it is added to: a rule of a higher priority covers it with its
      rule.
- [ ] The rule gives nothing while it is disabled, has no result category, no category, or no period. A proposal
      of a category that is not chosen, of an income, or of a transfer stays as it is.
- [ ] The match of the option names both rules: the rule of the user and `Built-in: Vacations`. Approve of it makes
      the expense with the result category.
- [ ] Pending and Conflicts of Vacations count the transactions it added an option to.
- [ ] A category that is not stored fails: `Category not found`. A wrong date fails `Date is not valid`, a last date
      before the first `The last date is before the first`, two periods of one first date
      `The period is listed twice`. Periods may overlap. They are listed with the latest first date first.
- [ ] Any other value sent with a change fails: `A built-in rule keeps its name and its result`. A result category,
      categories, or periods sent to another rule fail: `Only Vacations has categories and periods`.
- [ ] A category Vacations has as its result or among its categories is not deleted; the reason names rules.
- [ ] Remove All Data gives Vacations no category, no categories, no periods, and no conditions.

**Reviews of approved expenses.**

| Expense approved before the vacation was saved         | After the save                        |
| ------------------------------------------------------ | ------------------------------------- |
| SILPO, Groceries, 2027-07-03                           | Pending, Choice: Vacation, Groceries  |
| Cafe, 2027-07-05, proposed Restaurants, made Groceries | Pending, Choice: Vacation, Groceries  |
| SILPO, Groceries, 2027-07-20                           | Approved: outside the period          |
| Rent, Housing, 2027-07-02                              | Approved: not a category of Vacations |
| Hotel, Vacation, 2027-07-02                            | Approved: has the category already    |
| Receipt, 2027-07-06, Groceries 30 and Pharmacy 20      | Approved: split by the user           |

- [ ] Vacations fits an approved transaction when the rule gives the transaction its category, as above, and its one
      record is an expense of one of the categories, not of the result category and not a linked refund, made by
      Approve or by New record.
- [ ] A write of Vacations, by its dialog or by the import of a rules file, opens a review of every transaction it fits
      after the write and did not fit before it: by a new or a longer period, a new category, a removed condition, or the
      rule enabled again. An expense approved while Vacations already fitted it is never asked about.
- [ ] A save in the dialog of Vacations that would open reviews asks first how many transactions it moves to Pending;
      until it is confirmed nothing is stored. A save that opens none asks nothing. After the save a toast says
      `12 transactions moved to Pending`, with Open to Reconciliation. The import of a rules file asks nothing.
- [ ] While its review is open, a transaction is pending with the level Choice, the proposal `2 options`, and two
      matches: the result category, by `Built-in: Vacations`, then the category the expense has, by no rule, with the
      line `Current category`. Pending of Vacations counts it.
- [ ] The expense stays as it is everywhere else, with its refunds. As the target of a refund or a commission the
      transaction counts as approved. It takes no new record and is not ignored; its expense can be edited and deleted.
- [ ] `Sure proposals` and auto approval leave a review. A shared proposal takes it together with other pending
      transactions that have the same option.
- [ ] Approve of the result category changes only the category of the expense; its linked refunds follow it. Approve of
      the current category writes nothing. Both end the review, and are an approval that can be
      [undone](transaction-links.md#undo-of-an-approval).
- [ ] A review ends without an answer when Vacations no longer fits: its period is removed or shortened, the rule is
      disabled, or the expense gets a category outside the rule. The transaction is approved again. An expense that
      already took the category of the vacation keeps it.
- [ ] A record made of the transaction again, after its expense was deleted, is not asked about.

---

### Changes of the bank

**Purpose.** Ask again about a transaction the user already approved or ignored when the bank changed it, such as its
description, so that the rules now give it another result, and keep its record until the user answers.

Rules: SILPO makes `Expense · Groceries`, UBER makes `Expense · Transport`. An import changes a transaction:

| Before the import                            | The change                | After the import                                   |
| -------------------------------------------- | ------------------------- | -------------------------------------------------- |
| Approved, `Expense · Groceries` by SILPO     | description SILPO => UBER | Pending, Choice: `Expense · Transport`, Keep as is |
| Approved, `Expense · Groceries` by hand      | description SILPO => UBER | Pending, the same Choice                           |
| Ignored                                      | description => UBER       | Pending, Choice: `Expense · Transport`, Keep as is |
| Approved, `Expense · Groceries` by SILPO     | amount 10.00 => 12.00     | Approved, the expense takes 12.00                  |
| Approved, `Expense · Groceries` by hand      | description => Bolt       | Approved: no rule fits Bolt                        |
| Approved, Groceries 30.00 and Pharmacy 20.00 | amount 50.00 => 55.00     | Pending with the reason, the parts as they are     |

**Workflow.**

1. User imports a statement that changes a transaction already approved or ignored.
2. The app puts it on Pending when the rules now give it another result, and the result of the import counts it:
   `12 approved transactions moved to Pending: changed by the bank`.
3. The details show `Changed by the bank` with the time and the fields of the import, and the Choice of the options of
   the rules and Keep as is.
4. User approves one of them; Undo approval takes the answer back.

**Rules.**

- [ ] After every write of an import, or of the undo of an import, to a transaction, the changes that only fill values
      or a status included, the app compares the options of the rules, as Pending would have them, before and after
      the write with what the transaction is. It is asked about when it has one record, made by Approve or by New
      record, or is ignored; the write changed the options; they are not empty; and none of them is what it is now:
      Ignore for an ignored one; for a record, an option of the same table with the same category, income category,
      tax type and base, commission type, or transfer type, and, for a linked option, the same other transaction.
- [ ] A record the user made against the rule is not asked about while the options stay as they were, such as after an
      import that only updates the status, and neither is a transaction answered by Keep as is.
- [ ] A later import after which an option is what the transaction is, or the undo of the import that changed it, ends
      the review. A write of a rule never opens or ends one.
- [ ] A transaction of several records whose amount an import changed so that the parts no longer add up shows the
      reason too, with no Choice: the user edits the parts, and once they add up it is approved again. A change of its
      description is not asked about.
- [ ] While the review is open the transaction is pending, with the level Choice and the proposal `2 options`; its
      record stays as it is everywhere else, and as the target of a refund or a fee it counts as approved, or as
      ignored. New record and Ignore are disabled, and a match has no Edit.
- [ ] The matches are the options of the rules, then Keep as is, the record it has or Ignore, by no rule. With a
      review of a [vacation](#vacations) open too, there is one Choice: the options of the rules, the result category
      of Vacations when none of them is it, then Keep as is.
- [ ] `Sure proposals` and auto approval leave the review, also with a Sure option of a rule with auto approval. A
      shared proposal takes it together with other transactions of the same option, never by Keep as is.
- [ ] Keep as is changes nothing. An option of the rules does what Undo approval of the transaction would do to its
      record, also to a record made by hand: the record goes, the refunds, the fees, and the other side of a transfer
      Approve linked to it go back to Pending, those made by hand stay without the link; an ignored transaction is
      restored. Then the option is approved, as on Pending. The category of a vacation only changes the category of
      the expense. Every answer ends every review of the transaction.
- [ ] Each answer is a manual approval, with its time and its rules, none for Keep as is, and can be
      [undone](transaction-links.md#undo-of-an-approval).

---

### What a built-in rule finds

**Purpose.** Say which other transaction, the target, a transaction belongs with, and how sure the app is of it.

**Rules.**

- [ ] A transaction of amount `0` gets no target and is no target. Amounts are compared without their sign, at two
      decimals. Days are counted by the date of the transaction.
- [ ] An ignored transaction is still found as a target; it has no proposal, and as a target it does not count.
- [ ] A trade is never a side of a transfer, a refund, a purchase that was refunded, a commission, a tax, or the income
      of a tax. It is found only as the operation of a commission. It takes no place among equal transfers.

      | Transactions of one account or of two                            | Is not proposed as      |
      | ---------------------------------------------------------------- | ----------------------- |
      | a buy for `-1000` at a broker, a deposit of `+1000` in a bank    | a transfer              |
      | a dividend of AAPL `+10`, a buy of AAPL for `-8` on the same day | a tax of the dividend   |
      | a buy for `-1000`, a sale for `+900` with the same description   | a refund of the buy     |

- [ ] Opposite side of cash transfer finds as Opposite side of transfer does, each among its own pairs: a pair with
      a side on an account of Cash is of Opposite side of cash transfer, a withdrawal, a deposit, or an exchange
      of cash; every other pair is of Opposite side of transfer. The two never find the same pair, and each has
      its own priority, limits, and conditions.
- [ ] Two transactions read from one row of one file, by two steps of its format, that are the only transactions
      of the row are one transfer, of cash or not: each is the exact target of the other, whatever their dates and
      amounts.
- [ ] In a row that gave more transactions, the sides of one are those of the other sign on another account, but for the
      fee and the tax of the row: money out that Commission of transaction or Tax withheld of income matches to
      another transaction of the row by its amount, also while that rule is disabled.
- [ ] The fee and the tax of a row are no side of a transfer outside the row either: they have no target of either rule
      of transfers, and are no target of another transaction, which is free for its real other side. A fee of another
      row or of another file is matched as any transaction, so an equal transfer gives it a Conflict.
- [ ] The sides of a row are compared by how much the two amounts differ, in percent of the amount sent. An amount one
      side names for the other is equal; another currency is compared by the stored rate of the date of the money in.
      A side without a rate is outside the close percent and comes last.

      | Sides of the row                             | Proposal                                        |
      | -------------------------------------------- | ----------------------------------------------- |
      | one within the close percent of the rule     | that one, Sure                                  |
      | several within it                            | a Choice of those, the closest amount first     |
      | several, none within it                      | a Choice of all of them, the closest first      |
      | one, not within it                           | that one, a Suggestion                          |

- [ ] A pair of a row is Sure only while each of the two is the only side within the close percent for the other. Both are
      then taken: neither is a side of another transaction of the row by the same rule.
- [ ] While the row gives a transaction a side, by either rule of transfers, no transaction outside the row is its
      target, and it is no target of any of them.
- [ ] The reason of a pair of a row is `Same row of the statement`, with the difference when the amounts differ:
      `Same row of the statement, amount differs by 12%`.
- [ ] Opposite side of transfer: money of the other sign on another account, or on the same account in another
      currency, received from the day it was sent. Exact: the same amount in one currency, or in two currencies the
      amount one side names for the other by its counterparty amount or its original amount. Close: received within
      the percent of sent, never above it in one currency; another currency is compared by the stored rate of the
      date of the money in, and without one the pair is no close match.
- [ ] When one of the two transactions has a time and the other has none, money in dated 1 day before the money out
      is within the days of the rule.
- [ ] A transfer between two accounts of one institution is looked for within 1 day at most, whatever the days of
      the rule: money received later is no target, exact or close.
- [ ] A counterparty account that is the account number or the IBAN of an own account, compared without spaces,
      the part after `/`, and the case, names that account: the transaction has targets only on it, and is a target only of
      the transactions of it. Without a target there it has no proposal of the rule. A masked number and the number
      of no own account change nothing.
- [ ] A close target of a pair in which one side names the account of the other is Sure while it is the only target
      on its account (`Account named, amount within 3%, 5 days later`).
- [ ] The time pairs two sides: a transaction and an exact target of it, each with a time, within 2 minutes of each
      other, when for both the next nearest exact target with a time is 30 seconds or more further. Each is then
      the only exact target of the other, and no other transaction has either of them as an exact target. The time
      is compared as one moment, whatever the time zones of the two files. A target without a time takes no part.
- [ ] The only possible pair: a transaction with several exact targets left by the time, exactly one of which has
      no other exact pair, takes that one. Each is then the only exact target of the other, and the other targets
      lose their pair with the transaction. With two such targets, or with none, all targets stay.
- [ ] Equal transfers, of one account, one date, one amount, and one currency, that neither of the two paired are paired
      by their place: the first of one side with the first of the other, by the time and then by the order they
      were stored. One with no target at its place keeps none of them.
- [ ] An exact target that another transaction also has as its exact target, while that one could still be a target
      itself, is contested: its match is a Suggestion. The targets of Opposite side of transfer and of Opposite side
      of cash transfer are counted together.
- [ ] Refund of operation: money in, and an earlier purchase on the same account in the same currency with a like
      description: the same counterparty when both have one, else the same description, or one inside the other when
      the shorter has 4 characters or more, ignoring case. Exact: the amount of the purchase; close: not above it.
- [ ] Commission of transaction: money out, and a transaction of the same account. Exact: equal to the commission
      kept on it, in its currency, of the same row of the same statement (then it is the only target) or of the same
      date. Close: not above the percent of its amount, of the same row (`Same row of the statement, not above 10% of
the operation`), or of another row only with a condition. One that equals the commission kept on an operation of
      its row has no close target in the row.
- [ ] A transaction read from one row of a file together with a trade has no target of Tax withheld of income, in the row
      or outside it: the fee `-0.05` of VWCE of the row of a buy of VWCE is no tax of a dividend of VWCE of that day. It
      is proposed only by Commission of transaction. A tax of a row without a trade keeps its target.
- [ ] Tax withheld of income: money out with an asset, and money in of the same account with that asset, not below it
      in the same currency. Exact: of the same row of the same statement, whatever their dates (then it is the only
      target), or within the exact days.
- [ ] A target counts while it is pending without records and its own proposal is not Sure (an uncertain target),
      while it is pending with a Sure proposal of a table that fits, or while it is approved and fits (a certain
      target). A transfer fits a transaction pending without records or approved as a transfer of one side; a refund
      an expense whose remainder after its refunds is not below the refund; a commission an income, a side of a
      transfer, an investment, a crypto investment, or a dividend; a tax a dividend or an income.
- [ ] A target of the same row hides the others of Commission of transaction and of Tax withheld of income, also when
      it is uncertain and they are certain. Then a certain target hides the uncertain ones of the rule, and an exact
      target the close ones.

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
      `auto_approve` may be left out: it is off. Export writes the three for every rule but Vacations, which has only
      `enabled`.
- [ ] Every rule of the file is checked as a new rule is. A rule that fails is reported with its place and its
      reason, an unknown name included (`Institution "Privat" is not found`, `Category "Pets" is not found`); the
      other rules are stored.
- [ ] Two rules of one file with one name fail the second (`Rule "Zero amount" is in the file twice`).
- [ ] A rule with the name of a stored one that is equal to it in enabled, conditions, results, level, auto approval, and priority is a
      duplicate, not stored, whatever the order of the keys of its conditions: a file imported twice adds nothing the
      second time.
- [ ] A rule with the name of a stored one that differs is named in the question, and nothing of the file is stored
      until the user chooses Replace; then it replaces the stored rule.
- [ ] A text that is not a JSON list of rules is rejected (`The file is not a file of rules`), and nothing is
      stored.
- [ ] An institution or an account deleted after the rule was saved is left out of the export.
- [ ] A rules file holds the built-in rules with their kind, enabled, auto approval, priority, limits, and conditions, and no
      results and no level. One equal to the stored rule is a duplicate; one that differs is named in the question and replaces
      it on Replace. One with an unknown kind, a kind twice, another name, a result, or a level fails with its place. A
      file without a built-in rule leaves the stored ones as they are.
- [ ] Vacations is held with its kind, enabled, `category` and `categories` by name, `periods`, and conditions. A
      category the file leaves out is none, as categories and periods. A name the database does not have fails the
      rule with its place (`Category "Trips" is not found`).
- [ ] Export All writes `rules.json`. Remove All Data removes the rules.
- [ ] An import that writes keeps the rules before and after it as [versions](versions.md), which can be restored.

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

- [ ] Only a pending transaction without records, or with an open review of a [vacation](#vacations) or of the
      [bank](#changes-of-the-bank), has a proposal. An approved or
      ignored one, and any other pending one with a record, has none; it has its proposal again when it is pending
      without records again.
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
- [ ] Each target of a built-in rule is a match of its own, at the level of the match. One target gives its label, two
      of one rule `2 options`, a Choice; a built-in rule and another rule of one priority `Several matches`.
- [ ] Two rules come before the priority. A result Transfer, Commission, or Tax of a rule of the user takes the
      targets of Opposite side of transfer, Commission of transaction, or Tax withheld of income: it becomes the
      record linked to each target, Sure with an exact one, of the level of the rule with a close one, a Suggestion
      with a contested one, and the rule counts at the higher of its priority and that of the built-in rule. A close
      match gives way to a Sure candidate of any priority.
- [ ] Labels of a target with a record or a Sure proposal: `Transfer to Privat Card`, `Refund of Expense · Groceries`,
      `Commission of Investment`, `Commission of Crypto Investment`, `Tax of Dividend`,
      `Commission · broker of Investment`; of an uncertain target its
      date: `Refund of purchase, 2 Mar`, `Commission of operation, 7 Mar`, `Tax of income, 8 Mar`.
- [ ] The reason of a match of a built-in rule says the match (`Same amount 1 day later`, `Names the amount received`,
      `Account named, amount within 3%, 5 days later`, `Same row of the statement`,
      `Same asset, the same day`), the conditions of the rule, and its name after
      `Built-in:`.
- [ ] The proposal is always the one of the rules as they are: after a statement import and its undo, after a
      changed operation, after a changed number of an account, and after a rule is added, changed, enabled,
      disabled, deleted, or imported. A change of Commission of transaction gives those of both rules of transfers
      again.
- [ ] The reason of a match lists the conditions of its rules, a line each, and their names.
- [ ] Transactions can be filtered by the result of the proposal, keeping a transaction when any of its matches is
      of a chosen one, Transfer, Investment, Crypto Investment, and Refund included, and by its level.

---

### Approve

**Purpose.** Make the records the rules propose with one click.

**Workflow.**

1. User opens a pending transaction with a proposal and chooses Approve on a match.
2. Alternatively, user selects pending transactions, opens the menu of Approve for the selection, and chooses
   `Sure proposals` or a proposal that all of them share.

**Rules.**

- [ ] Approve of a result of a table makes its record with the amount that is left, in the sign of the table, and
      the values of the rule; every other value is the default of the table, as in New record. An expense rule on
      money in gives a refund.
- [ ] An investment, a crypto investment, and a dividend start with the values New record starts with: the stock or the
      crypto currency is the asset of the transaction, and a trade has its quantity without its sign. Approve adds a
      stock or a crypto currency the list does not have; when the table refuses the record, nothing is added.
- [ ] A dividend of a transaction without an asset answers `Stock is required` and makes nothing.
- [ ] An investment on an account of an institution that is no broker answers `Broker must be a broker`, and a crypto
      investment on one that is no crypto exchange `Exchange must be a crypto exchange`.
- [ ] Approve of Ignore ignores the transaction.
- [ ] With several matches, of a Choice or of a Conflict, the user chooses one; Approve without a choice fails
      (`Choose one of the matches`).
- [ ] A transaction without a proposal is not approved (`The transaction has no proposal`).
- [ ] Approve of a match with a target makes the linked record: one transfer of both transactions, a refund linked to
      the expense of the purchase, or a withholding commission or tax linked to the record of the operation. A pending
      target with a Sure proposal is approved first, in the same step; one without fails
      (`Approve the operation first`), and a target of a transfer that is taken fails
      (`The other transaction is no longer free`). Nothing stays written when a step fails.
- [ ] Approve is remembered and can be [undone](transaction-links.md#undo-of-an-approval), for one transaction, for the
      whole approval, or for everything one rule gave.
- [ ] Approve says how many transactions left Pending: `Transaction approved`, `2 transactions approved`.
- [ ] A refusal of the table is answered as it is, and the dialog of New record opens with the values of the match
      and the reason.
- [ ] `Sure proposals` approves the Sure proposals with one match and ignores the Sure ones of Ignore. The
      transactions with a Suggestion, a Choice, a Conflict, or no proposal are left for review, and a refusal of a table stops
      no other: `12 approved, 3 ignored. 5 left for review.`, with `2 failed.` when a table refused.
- [ ] A shared proposal is a match that every selected transaction has, whatever its level and its rules: the same
      action, table, and values. With an Unmatched transaction in the selection, or a pending one with a record,
      nothing is shared.
- [ ] A match with a target is not a shared proposal: every transaction is approved with its own target, also when
      several are transfers to the same account.
- [ ] The shared proposals are listed after `Sure proposals` by their label, A to Z, Ignore included.
- [ ] Approve with a shared proposal approves that match of every selected transaction, or ignores them for Ignore. A
      transaction that no longer has the match is left for review, and a refusal of a table stops no other:
      `58 approved. 2 left for review.`, or `58 approved. 2 failed.`
- [ ] Approve of a selection is one approval, with the rules of the match of each transaction.
- [ ] A selection is approved by the date, the time, and the order the transactions were stored, a target before
      the transactions that link to it. Every transaction that left Pending is counted once, a target outside the
      selection too; a match whose target was taken earlier in the selection or cannot be approved is left for review.

---

### Auto approval

**Purpose.** Spare the click on Approve for the rules the user trusts: their new transactions are approved at the end of
the import, and those already on Pending when the rule is saved.

**Workflow.**

1. User turns on Enable auto approval of a Sure rule or of a built-in rule and saves it. When transactions on Pending fit
   it, the app says how many it approves now. User confirms, or goes back to the dialog, where nothing is lost.
2. User imports a statement. The new transactions such a rule is Sure about are approved, and the result says how many.
3. Alternatively, user undoes these approvals right from the result, or later on Reconciliation.

**Rules.**

| Transaction of the import                        | Proposal                      | After the import |
| ------------------------------------------------ | ----------------------------- | ---------------- |
| of a rule with auto approval                     | Expense · Subscriptions, Sure | Approved         |
| of a rule without it                             | Expense · Groceries, Sure     | Pending          |
| a transfer, its other side pending, 1 day apart  | Transfer to it, Sure          | both Approved    |
| a transfer, its other side pending, 8 days apart | Transfer to it, Suggestion    | Pending          |
| of a rule with it, in a vacation that covers it  | `2 options`, a Choice         | Pending          |

With auto approval of Opposite side of transfer.

- [ ] A match is allowed when it is the one match of a Sure proposal and an enabled Sure rule with auto approval gives
      it. Of several rules with one equal result, one such rule is enough. A Suggestion, a Choice, and a Conflict are
      left for the user.
- [ ] When a rule of the user takes the target of a built-in rule, the auto approval is that of the rule of the user.
- [ ] The transactions the import created are approved, and those pending from before whose pair it brought: the other
      side of an allowed match of a transfer, and a commission, a tax, or a refund with an allowed match whose operation
      the import approves.
- [ ] Any other transaction pending from before, and one the import updated or changed, is left for the user, so a
      transaction whose approval was undone stays on Pending when its file is imported again.
- [ ] A commission, a tax, or a refund of a pending operation is approved only when the operation is approved by the same
      import. Otherwise both stay on Pending.
- [ ] An allowed match of Ignore ignores the transaction.
- [ ] The save of an enabled rule with auto approval in its dialog, new or changed, approves the transactions on Pending
      with an allowed match of this rule, the other sides of its transfers, and the commissions, the taxes, and the
      refunds with an allowed match whose operation it approves. A commission, a tax, or a refund of this rule whose
      operation is pending is left. A transaction whose approval was undone is approved as any other.
- [ ] Such a save asks first, every time it would approve something, with the number of the values in the dialog. Until
      it is confirmed nothing is stored. With nothing to approve the rule is stored without asking.
- [ ] The import of a rules file approves nothing: `Sure proposals` of [Approve](#approve) takes what is on Pending.
- [ ] A transfer in two currencies that is compared by a rate not stored yet is not Sure at the import. Its proposal is
      worked out again when the rate arrives, and it waits for the user.
- [ ] A refusal of a table stops neither the import nor the other approvals: the transaction stays on Pending with its
      proposal, and is counted.
- [ ] The approvals of an import, or of the save of a rule, are one approval, [Automatic](transaction-links.md#undo-of-an-approval), found by the filters Approval and Rule, shown
      in the details of a transaction, and [undone](transaction-links.md#undo-of-an-approval) as any other.
- [ ] An import and its approvals are stored together or not at all, and so are a rule and the approvals of its save.

---

### Rule from a record

**Purpose.** Spare retyping the values of a transaction classified by hand, so the next one like it gets a proposal.

**Workflow.**

1. User makes a record of the whole amount of a transaction by New record on Reconciliation; the toast offers Make a
   rule. Alternatively, user chooses Make a rule in the details of an approved or an ignored transaction.
2. User checks the conditions the transaction gives, changes their operators or values, and picks New rule or a rule
   of the same result.
3. User reviews the rule, with the added values marked `New`, and saves it.

**Rules.**

| What was done                              | Offered in the toast |
| ------------------------------------------ | -------------------- |
| New record of the whole amount, one record | yes                  |
| New record of a part, or a second record   | no                   |
| Approve of any match of the proposal       | no                   |
| Edit of a record                           | no                   |

| Tab                                | Make a rule in the details | Result of a new rule              |
| ---------------------------------- | -------------------------- | --------------------------------- |
| Approved, one record of its amount | yes                        | the record: `Expense · Transport` |
| Approved, several records          | no                         |                                   |
| Ignored                            | yes                        | Ignore                            |
| Pending                            | no                         |                                   |

- [ ] The toast offers Make a rule after New record that approves the transaction with that one record, while the
      setting Offer a rule after New record is on. The setting is on by default, kept on the computer, not in the
      database, and turned off in Settings, page General, or by `Don't offer this again`, shown only when the dialog was opened from
      the toast, with Cancel or Save.
- [ ] Make a rule of the details is there whatever the setting. A transaction with an open review is offered neither.
- [ ] The conditions are a row per field of the transaction that has a value, with its operator and value:
      Description `contains`, Counterparty `contains`, Bank Category `is one of`, Transaction Type `is one of`, and
      Institution `is one of` first, in this order; under Show more the others, a text `is one of`, a number `equals`,
      a choice `is one of`, and Date `between` its date and its date. Description is checked, or Counterparty when
      there is no description; any rows may be checked.
- [ ] The rules offered besides New rule are the rules of the user with one result equal to that of the record (its
      table and values), or Ignore for an ignored transaction, that have for each checked field a condition whose
      operator takes a list (`is one of`, `contains one of`, `starts with one of`, `ends with one of`) or is the one of
      them of one value (`is`, `contains`, `starts with`, `ends with`), of the kind of the checked row, and whose other
      conditions fit the transaction. Built-in rules are never offered. The list follows the checked rows.
- [ ] A new rule is named by the first checked value, has the checked rows as its conditions, the result of the record
      with its values, or Ignore, the level Sure, no auto approval, and priority 0.
- [ ] A rule picked keeps its values as stored, with the value of each checked row added to its first condition of the
      field that takes it, whose operator becomes that of a list (`contains` becomes `contains one of`). A value the
      condition already has, compared ignoring case and the spaces around it, is not added again.
- [ ] Back keeps the conditions and the rule picked, and the rule as edited while they did not change; after a change
      the rule is filled again.
- [ ] Save is the save of a rule on the Classification Rules page, with its question when it would approve
      transactions on Pending, and the pending transactions the rule fits get their proposals.

---

### Classification Rules page

**Purpose.** Keep the rules in one place, next to Reconciliation.

![The Classification Rules page of the demo](screenshots/classification-rules.png)

**Workflow.**

1. User opens Statements → Classification Rules.
2. User filters, searches, and sorts the rules, and opens the details of one by a click on its row.
3. User adds or edits a rule in its dialog, or deletes the selected ones.
4. User imports or exports a rules file.

**Rules.**

- [ ] A click on a row opens Rule Details: the values, Edit and Delete (no Delete for a built-in rule), the conditions as lines, and the results or, for a built-in rule, its exact and close match.
- [ ] The selection offers Delete only, and none with a built-in rule.
- [ ] The dialog of a rule shows Level under Name, and Enable auto approval beside it. With several results Level is
      Suggestion and cannot be changed. Without the level Sure the auto approval is off and disabled, and says
      `Only for a Sure level.` The column Auto Approval and Rule Details mark the rules that have it.
- [ ] A built-in rule has a lock with the tooltip `Built-in rule`. Its Edit opens its own dialog:
      Priority, Enabled, the fixed result, the sections Exact match and Close match, each with its level, which cannot be
      changed, and its limits, and its conditions. Enable auto approval is in Exact match. Commission of transaction says
      `A close match needs a condition` while it has none, and the close match of a transfer `Sure on a named account.`
- [ ] Edit of Vacations opens its own dialog: Enabled, Result category, Categories, Dates, and its conditions. First
      date and Last date with Add put a period in the list under them, the latest first; each period has a remove
      button, and one not saved yet the badge `New`. Rule Details of Vacations shows Result, Categories, Dates, and Conditions.
- [ ] Save shows no toast, but for what it approved and for the reviews Vacations opened: a failure, and the rules of a file that were not stored, are shown in an alert dialog.
