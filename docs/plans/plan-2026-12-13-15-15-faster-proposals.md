# Plan: Faster Proposals

Status: Approved (2026-12-13)

## Reference

[design-2026-12-13-10-15-faster-proposals.md](../design/design-2026-12-13-10-15-faster-proposals.md)

A release of its own on the branch `faster-proposals`: a patch, as no feature is added. Its number is set by
`npm run pr:ready`. One migration. Each part is its own commit and leaves the app working.

## Behaviors to test

The proposals do not change, so most tests pin what is already true: each is written first, passes on the code of today,
and is seen to fail with the error it guards against. The tests that exist pass unchanged.

### 1. Day numbers and the index

Owner: `tests/performance/classification-rules.large.test.ts`.

1. `the delete of an import of 12,000 transactions among 37,000 with their proposals takes under 6 s`: 13.5 s today,
   2.0 s by the prototype

Then the code: the migration of `proposal_candidates_transaction` by
`npm run db:generate -- --name proposal_candidates_index`, and `Universe` by the number
of the day.

### 2. Groups

Owner: `tests/unit/proposals/proposals.rows.test.ts`.

2. `two payments equal to the fee of a row are paired with their two other sides by the place, as if the fee was not there`:
   fails when `placed` counts the fee
3. `with the rules of transfers disabled, an import that moves an operation to another date gives the fee of its row its proposal, also next to another transaction of that date`:
   fails when a group leaves out the rows of files

Then the code: `neighborGroup` in `built-in-rules.ts`, which `neighbors` calls, and `equalOf` in `transferFinder` and `placed`.

### 3. Transactions by `insertNew`

Owner: `tests/unit/db/prepared-writes.test.ts` (new), on tables of its own.

4. `insertNew and replace refuse a table with a nullable boolean or JSON column, and name the table and the column`
5. `upsert refuses to overwrite such a column, and overwrites the others of the table`
6. `insert and update store a null of such a column as NULL`

Owner: `tests/unit/transactions/transactions.import.test.ts`.

7. `an import of rows with and without an id answers and stores each with its own values and its row of the file`

Then the code: the refusal where `insertNewStatement`, `replaceStatement`, and `updateStatement` are made, and the two
calls in `TransactionService.write`. No table written by them today may be refused: the whole unit suite shows it.

The time of the whole is held by `stores 200,000 transactions`, whose limit stays 30 s. It passes only after part 3.

### 4. Docs and changelog

- `electron/README.md`, with the part it belongs to: why `proposal_candidates` has a full index on `transaction_id`
  (part 1); the rule of prepared statements names `insertNew`, `replace`, and `upsert`, and both kinds of columns (part 3).
- `docs/classification-rules.md` does not change: no rule does.
- `CHANGELOG.md` and `package.json`: the next patch, Faster Proposals, with one entry under Changed.

## Checks

- **After each of the three commits**, on its final code: the comparison of the proposals with the code of `main` on the
  32 sets of data of the design, with the moved rows; the unit tests of proposals, rules, transactions, statement
  imports, transaction links, and the database; typecheck and lint. A difference stops the work.
- **After part 2**: the two deliberate errors are put in once more, and both the comparison and tests 2 and 3 notice them.
- **At the end**, each run alone: `stores 200,000 transactions` at least three times, the operations of the second table
  of the design, the whole performance suite, then all local checks of a release. When a run does not stay under 30 s,
  the numbers are shown and the user decides.

The comparison and its data are temporary and are not committed. Runs that measure wait until no other session tests.

## Out of scope

- `DrizzleRepository.insert` and `update`, and the other tables they write.
- The limit of `stores 200,000 transactions`.
- The speed of Refund of operation on many transactions of one account: its pool of 181 days stays.
- Any change of what the rules find.
