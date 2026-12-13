# Design: Trade Rules

Status: Approved (2026-12-13)

Version 0.88.0.

## Problem

A rule cannot make an investment or a crypto investment, so every buy and sale in the statement of a broker or a crypto
exchange stays Unmatched, or is proposed as a side of a transfer, and is made by hand one by one. This release lets a
rule propose a trade, and Approve makes it, also for a selection.

## Terms

| Term         | Meaning                                                                              |
| ------------ | ------------------------------------------------------------------------------------ |
| Trade        | a transaction with a quantity other than 0: a buy for money out, a sale for money in |
| Trade result | the result Investment or Crypto Investment of a rule of the user                     |

## How it works

Transactions of one row of a broker file, read by two steps:

| Transaction    | Asset | Quantity | Rule                                    | Proposal                 |
| -------------- | ----- | -------- | --------------------------------------- | ------------------------ |
| `-1000.00 USD` | VWCE  | 10       | of the user, with the result Investment | Investment               |
| `-2.00 USD`    |       |          | built-in, Commission of transaction     | Commission of Investment |

Approve makes a buy of 10 VWCE for 1000.00 USD at the broker of the account, and the commission linked to it. An order
of a crypto exchange works the same with the result Crypto Investment.

## Public interface

No service method, parameter, or IPC call is added. What changes:

### `TransactionService.importStatement`

A step that maps the column of quantities reads trades. Each of its rows needs both values, or the row fails:

| Quantity of the row | Asset of the row | Result                                    |
| ------------------- | ---------------- | ----------------------------------------- |
| `10`                | `VWCE`           | a trade                                   |
| empty               | any              | fails: `Quantity is required`             |
| `0`                 | any              | fails: `Quantity cannot be 0`             |
| `ten`               | any              | fails, with the message of a wrong number |
| `10`                | empty            | fails: `Asset is required`                |

- A step that does not map the quantity keeps the rules of today: its rows are no trades, with or without an asset.
- The import of an own file of transactions keeps the rules of today: it holds trades and other transactions together.

### `RuleService`

- `create`, `update`, and a rules file take the tables `investments` and `crypto_investments` in a result. A trade
  result has no values of its own.
- The label of a trade result is `Investment` or `Crypto Investment`, on Classification Rules and on Reconciliation.
- The filters Result of `RuleService.list` and Proposal of `TransactionService.list` take the two tables.

### `ProposalService`

- A rule with a trade result fits only trades. Any other transaction gets no candidate of it, whatever its
  conditions, also when the rule has other results.
- Approve makes the record with the values New record starts with: the date, the currency, and the amount of the
  transaction, the institution of its account, buy or sale by the sign, the quantity without its sign, and its asset.
- Approve and Batch Approve add a stock or a crypto currency the list does not have. When the table refuses the record,
  nothing is added.
- A dividend also adds the stock the list does not have. Without an asset it still answers `Stock is required`.
- A refusal of the table is answered as it is: `Broker must be a broker` for an investment on an account of an
  institution of another kind, `Exchange must be a crypto exchange` for a crypto investment.

### Built-in rules

A trade is never a side of a transfer, a refund, a purchase that was refunded, a commission, a tax, or the income of a
tax. It is found only as the operation of a commission, as today. So these are not proposed:

| Transactions of one account or of two                            | Proposed today        |
| ---------------------------------------------------------------- | --------------------- |
| a buy for `-1000` at a broker, a deposit of `+1000` in a bank    | a transfer            |
| a dividend of AAPL `+10`, a buy of AAPL for `-8` on the same day | a tax of the dividend |
| a buy for `-1000`, a sale for `+900` with the same description   | a refund of the buy   |

A transaction read from one row of a file together with a trade is never a tax, in the row or outside it. It is proposed
only by Commission of transaction: Sure when it equals the commission the trade keeps, a Suggestion within the close
percent. A tax read from a row without a trade keeps its proposal, also on a day with a trade of the same stock.

A commission whose operation is a pending trade with a Sure proposal is certain, and Approve of it approves the trade
first, as it does for an income or a dividend.

### `TransactionLinkService`

`defaults` of a dividend starts with the asset of the transaction as its stock, as a trade does, so New record of a
dividend starts with it too.

### Renderer

- The result of a rule offers Investment and Crypto Investment, with no more fields.
- The filter Proposal of Reconciliation offers both.

## Data model

No table or column. The list of tables a rule can make is a list of the code, not a constraint of the database.

A migration makes the views again that name the results and say which tables a commission fits. It also deletes the
stored candidates the built-in rules no longer find for trades, and fills `proposal_options` from the view. So
transactions imported before need no new import. It finds no new candidates: a transfer whose place a trade had taken
is proposed once Opposite side of transfer is saved again.

## Module shape

- `electron/db/schema/enums.ts`: the two tables a rule can make.
- `electron/db/schema/rules.ts`, `electron/db/schema/proposalCandidates.ts`: the labels, and the tables a commission
  fits.
- `electron/services/transactions.ts`: the check of the rows of a step that reads quantities.
- `electron/services/rules.ts`: the values a trade result keeps: none.
- `electron/services/proposals.ts`: a rule with a trade result fits only trades. The lookup of the stock of a dividend
  moves out of it.
- `electron/services/transaction-links.ts`: the asset of a dividend.
- `electron/services/built-in-rules.ts`: the one rule of what a trade is, and its place in each built-in rule.
- `src/pages/ClassificationRulesPage.tsx`, `src/pages/ReconciliationPage.tsx`,
  `src/components/data/ResultCardEditor.tsx`, and the gallery: the two options.

No new domain.

## Architecture map

None: `ProposalService` already works through `TransactionLinkService`, which already makes trades.

## Boundaries

- A rule never writes a record: a trade is made by `TransactionLinkService` through the service of its table, as every
  other record.
- What a trade is, a transaction with a quantity other than 0, is written once, in `built-in-rules.ts`, and read by
  `ProposalService`.
- `seeks`, `touches`, `reaches`, and the targets of the built-in rules in `built-in-rules.ts` change together: the first
  three say whose candidates are worked out again.

## Limits that stay

- An investment keeps 6 decimals of a quantity and a crypto investment 8. Approve of a trade with more is refused by
  the table, as New record is today.
- A dividend with a quantity of shares read into the column of quantities is a trade. Its step leaves that column out.
