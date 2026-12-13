# Plan: Trade Rules

Status: Approved (2026-12-13)

## Reference

[design-2026-12-13-20-38-trade-rules.md](../design/design-2026-12-13-20-38-trade-rules.md)

Release 0.88.0 on the branch `trade-rules`. One migration. Each part is its own commit and leaves the app working.

## Behaviors to test

### 1. A rule makes a trade

Owner: `tests/unit/proposals/proposals.trades.test.ts` (new).

1. `a rule with the result Investment proposes Investment for a buy read from a broker file, and Approve makes the buy with its stock, quantity, amount, and broker`
2. `money in gives a sale, and a quantity below zero is kept without its sign`
3. `a rule with the result Crypto Investment proposes it for an order of a crypto exchange, and Approve makes it with the coin`
4. `a transaction without a quantity gets no proposal of a rule with a trade result, also when the rule has another result`
5. `Approve adds a stock and a crypto currency the list does not have`
6. `Approve answers Broker must be a broker for an investment on an account of a bank, the transaction stays pending, and no stock is added`
7. `Batch Approve makes every Sure trade of the selection, and two trades of one new ticker add it once`

Owner: `tests/unit/rules/rules.crud.test.ts`.

8. `a result Investment or Crypto Investment is stored with no value of another table, under its label`

Owner: `tests/unit/rules/rules.file.test.ts`.

9. `a rules file keeps a rule with a trade result`

Owner: `tests/unit/transactions/transactions.list.test.ts`.

10. `the filter Proposal keeps the transactions proposed as an investment or as a crypto investment`

### 2. The fee of a trade

Owner: `tests/unit/proposals/proposals.trades.test.ts`.

11. `the fee of a pending trade with a Sure proposal gets Commission of Investment, or of Crypto Investment, and Approve of it approves the trade first`
12. `the fee of a trade whose proposal is a Suggestion gets Commission of operation with its date`
13. `Batch Approve of a trade and its fee makes the investment and the commission linked to it`

### 3. Built-in rules leave trades out

Owner: `tests/unit/rules/built-in-rules.test.ts`, for the cases of each rule.

14. `a trade has no target of a transfer, a refund, a commission, or a tax, and is no target of a transfer, a refund, or a tax`
15. `a trade stays the operation of a commission, of its row and of its date`

Owner: `tests/unit/proposals/proposals.trades.test.ts`, for what the user sees.

16. `a buy and an equal deposit on another account are no transfer, and the deposit is paired with its real other side`
17. `a buy of a stock on the day of its dividend is no tax of it, and the real tax keeps Tax of Dividend`
18. `a sale with the description of an earlier buy is no refund`
19. `the fee of a sale that names the asset of the sale is its commission and not its tax`
20. `an import that gives a stored transaction its quantity works out its proposal and those of its neighbors again`

Tests of these rules whose fixtures have a quantity by chance lose it; no other expectation changes.

### 4. Import of trades

Owner: `tests/unit/transactions/transactions.steps.test.ts`.

21. `a row of a step that reads quantities fails with Quantity is required when its quantity is empty, and the other rows are stored`
22. `a row with a quantity and no asset fails with Asset is required, also when the step does not read the asset`
23. `a step that does not read quantities stores its rows with or without an asset`

Owner: `tests/unit/transactions/transactions.import.test.ts`.

24. `an own file of transactions keeps rows without a quantity next to trades`

### 5. Dividends

Owner: `tests/unit/proposals/proposals.approve.test.ts`.

25. `Approve of a dividend rule adds the stock the list does not have`
26. `Approve of a dividend rule of a transaction without an asset answers Stock is required and makes nothing`

The test `Approve of a dividend rule without such a stock answers Stock is required and makes nothing` is replaced by
these two, and the Batch Approve test that counts such a dividend as failed takes a transaction without an asset.

Owner: `tests/unit/transaction-links/transaction-links.create.test.ts`.

27. `the defaults of a dividend start with the asset of the transaction as its stock`

### 6. Pages

Owner: `tests/component/pages/ClassificationRulesPage.test.tsx`.

28. `the dialog offers Investment and Crypto Investment as results, with no more fields, and Save sends them`

Owner: `tests/component/pages/ReconciliationPage.test.tsx`.

29. `Edit of a proposal of an investment opens its Add dialog with the stock and the quantity of the transaction`

### 7. End to end

Owner: `tests/e2e/app.spec.ts`.

30. `a broker file with a trade and its fee, and a rule with the result Investment, give an investment with its commission after Approve`

### 8. Migration, docs, gallery, and version

- One migration: the views again, the stored candidates of trades the built-in rules no longer find deleted, and
  `proposal_options` filled from the view. It is run by hand on a development database of invented files with trades, and the
  proposals are compared with those of a database that imported the same files anew. No test keeps it.
- `docs/classification-rules.md`, `docs/transactions.md`, and `docs/transaction-links.md` state the rules of the design.
- `docs/design/user-interface.md`: the results of a rule and the filter Proposal.
- The gallery shows a rule and a proposal of an investment.
- `CHANGELOG.md` and `package.json`: 0.88.0, Trade Rules.

Fixtures use invented accounts, tickers, and amounts only.

Checks: typecheck, lint, all unit and component tests, `npm run test:seed`, the build, the hidden e2e, and
`tests/performance/classification-rules.large.test.ts` with the time before and after part 3.

## Out of scope

- Corporate actions, options, and a swap of one coin for another.
- More than 6 decimals in the quantity of an investment.
- A check of the kind of the institution when a rule is saved.
