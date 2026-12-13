# Design: Faster Proposals

Status: Approved (2026-12-13)

## Problem

After a large statement import the proposals take longer than the import itself, and deleting a large import takes up
to a minute and a half. `stores 200,000 transactions` of `tests/performance/transactions.large.test.ts` takes 50 s
with a limit of 30 s. The proposals themselves are right and stay exactly the same.

## Causes

| Cause                                                                                                                               | Where                                |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| A date is built as text for every day around every transaction, up to 181 days for a refund                                         | `Universe.poolOf`, `Universe.around` |
| The same pool is read again for every transaction of one date                                                                       | `neighbors`, `placed`                |
| `proposal_candidates` has only partial indexes on `transaction_id`: the delete cascade reads every row for each deleted transaction | `db/schema/proposalCandidates.ts`    |
| Drizzle builds the SQL of `insert` again for every 500 rows                                                                         | `TransactionService.write`           |

## Measurements

On `4ae4b7d1` (Other Side Accounts, 0.86.0), by a prototype of each step; each step includes the ones before
it.

`stores 200,000 transactions`, in memory, each run alone:

| Code                           | Runs                     | Limit of 30 s       |
| ------------------------------ | ------------------------ | ------------------- |
| Today                          | 49.9, 51.4 s             | fails               |
| 1. Day numbers and the index   | 30.7, 30.9 s             | fails               |
| 2. Groups                      | 31.0, 29.3 s             | fails in one of two |
| 3. Transactions by `insertNew` | 28.4, 28.4, 29.0, 28.5 s | passes              |

The margin is 3 to 5 %: a busy computer can still fail the test.

Three accounts with purchases, incomes, refunds, and transfers, in a database file:

| Operation                                   | 37,398 rows: today | after 3 | 50,049 rows in 2 years: today | after 3 |
| ------------------------------------------- | -----------------: | ------: | ----------------------------: | ------: |
| Third import, 12,175 or 16,282 rows         |              8.8 s |   3.1 s |                        21.1 s |  11.6 s |
| Delete of one import, 12,088 or 16,188 rows |             13.5 s |   2.0 s |                        93.1 s |   6.9 s |
| Rates of one day                            |              5.6 s |   1.5 s |                        11.9 s |   5.7 s |
| Change of Opposite side of transfer         |              3.9 s |   1.2 s |                         9.3 s |   4.6 s |
| Change of Commission of transaction         |              3.7 s |   1.1 s |                         8.8 s |   4.3 s |
| Change of Refund of operation               |              1.9 s |   1.2 s |                         7.4 s |   6.6 s |
| Import of 20 rows                           |              0.4 s |   0.3 s |                         1.4 s |   1.2 s |

## Public interface

No service method, parameter, IPC call, or page changes. Inside the main process:

- `dayNumber(date)` of `built-in-rules.ts` is exported: the number of a `YYYY-MM-DD` day, each date read once.
- `transferFinder` takes `equalOf`, the equal transfers of a transaction the rule looks among, next to `poolOf`.
- `neighborGroup(rule, transaction)` of `built-in-rules.ts`, next to `touches` and `reaches`: the transactions of one group
  have the same neighbors by the rule, besides those of their rows of files.
- `insertNew`, `replace`, and `upsert` of `DrizzleRepository` refuse a nullable boolean or JSON column. What they write to
  the tables of today does not change.

## How it works

### 1. Day numbers and the index

`Universe` keeps its transactions by the number of the day in place of the text of the date, and by the account, then
the day. A pool walks whole numbers:

```ts
const date = dayNumber(transaction.date);
for (let day = date - days; day <= date + days; day++) {
  const found = ofTransfer ? this.byDateSign.get(day * 3 + sign) : account?.get(day);
```

### 2. Groups

Which transactions have the same neighbors is knowledge of the rule, so `neighborGroup` of `built-in-rules.ts` gives the
group, and it changes together with `touches` and the pools. `neighbors` reads the pool once per group of written
transactions. The others of the group add only what their rows of files have:

| Rule                    | Group                                      |
| ----------------------- | ------------------------------------------ |
| Both rules of transfers | the rule, the date, the sign               |
| Refund, commission      | the rule, the date, the account            |
| Tax                     | the rule, the date, the account, the asset |

The equal transfers of a transaction need no pool: they are of its date, which the days around the group hold. Since
the order in which neighbors are found does not change, the ids of the candidates do not change either.

`placed` takes the equal transfers of a transaction and of its targets from `equalOf`, which reads the index of
`Universe`, in place of a second pool. With a condition on the rule they are narrowed as the pool is. The fee and the tax
of a row are left out of them, as they are left out of the pool.

### 3. Transactions by `insertNew`

`TransactionService.write` writes its new transactions, with and without a `bank_transaction_id`, by the existing
`insertNew`, which runs one prepared statement per row in place of SQL built for every 500 rows:

```ts
const inserted = fresh.length > 0 ? this.repository.insertNew(fresh) : [];
```

`insertNew` skips a row whose unique key is taken. `transactions` has no unique key, and an imported row gives no id, so
no row is skipped and the rows come back in the order given, which `write` relies on. 1,300 generated rows written both
ways gave the same stored values and types, the same answers in the same order, and the same columns filled by the
database. `ProposalOptions.keeping` notes the same transactions, and a row that breaks a check fails with the same error.

A prepared statement of drizzle writes a `null` wrongly in two kinds of columns: a boolean becomes `false`
([drizzle-orm#6525](https://github.com/drizzle-team/drizzle-orm/issues/6525)), and a JSON one becomes the text `null` in
place of SQL `NULL`. A run of `insertNew`, `replace`, and `upsert` showed both. `transactions` has neither. The only such column of all tables is `statement_transactions.changes`,
and that table is written by `insert`, which stays as it is.

`DrizzleRepository` makes a prepared write in three places, and all three have this fault: `insertNewStatement`,
`replaceStatement`, and `updateStatement`, by which `upsert` overwrites a stored row. Each refuses to make a statement
that takes the value of a nullable boolean or a nullable JSON column, with an error that names the table, the column, and
the reason. So:

- `insertNew` and `replace` refuse a table with such a column, as they write every column;
- `upsert` refuses a patch that has such a column. One of other columns is written: its statement does not touch the
  column, and the new rows of `upsert` go through `insert`;
- `insert` and `update` take every table: their SQL is built for the values, and a `null` stays SQL `NULL`.

The refusal is by the columns of the statement and not by the values, so it shows on the first write in development and
not on the first `null`.

## Data model

An index `proposal_candidates_transaction` on `proposal_candidates (transaction_id)`, by one migration made with
`npm run db:generate`, after `0041_built_in_rules.sql`. The stored rows do not change. A dev database gets it on the
next launch.

## How the proposals are proven the same

A temporary comparison runs the old and the new code on the same generated data and compares, after every step, all
rows of `proposal_candidates` with their ids, all rows of `proposal_options`, and the answer of `proposals.of` of every
transaction: its level, its matches in their order, and their reasons.

- **Data:** rows of one to five transactions, with sides on Cash and on two exchanges, fees and taxes; EUR and USD with
  and without a rate; named accounts; equal transfers; near times; amounts of 0.
- **Steps:** imports, rates, every built-in rule changed, conditioned, or disabled, a changed account number, rules of
  the user, Ignore, deleted imports, and an import again.
- **Spread:** the same on data of 45, 300, and 1,200 days.
- **Moved rows:** an import that changes the date and the commission of stored transactions, with the rules of transfers
  enabled and disabled.

The prototype gave the same result after each of the 1,038 steps of 32 sets of data. Two deliberate errors were put in to
check the comparison, and it noticed both: the fee of a row counted among equal transfers, and the rows of files left out
of the groups, which shows only on moved rows. The existing unit tests notice neither, so a test of each is added.

The comparison runs again on the final code of each commit. It is not kept in the repository.

## Module shape

- `electron/services/proposals.ts`: `Universe` and `neighbors`.
- `electron/services/built-in-rules.ts`: `dayNumber`, `neighborGroup`, `transferFinder`, `placed`.
- `electron/db/schema/proposalCandidates.ts` and the migration: the index.
- `electron/services/transactions.ts`: `write` calls `insertNew`.
- `electron/db/drizzle.ts`: the refusal in the three prepared writes.

No new domain.

## Architecture map

None: no module and no dependency between modules is added.

## Boundaries

- What a built-in rule finds is still decided only in `built-in-rules.ts`, and candidates are still written only by
  `ProposalService` (`electron/README.md`).
- A migration merged into main is never changed: the index is a migration of its own.
- `electron/README.md`: the rule about prepared statements names `insertNew`, `replace`, and `upsert`, and both kinds of
  columns.
  New in it: why `proposal_candidates` has a full index on `transaction_id`.
- The limit of the performance test stays 30 s.
