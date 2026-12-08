# Plan - Amount Includes Commission

Status: Approved (2026-12-08)

## Reference

[design-2026-12-08-02-43-amount-includes-commission.md](../design/design-2026-12-08-02-43-amount-includes-commission.md)

Lines marked with a decision number follow the decision of that number in the design.

## Behaviors to test

Service: the import of a step (`importStatement` with `StatementStep.amount_includes_commission`).

1. a step whose amount includes the commission stores the amount without it, `-1010` with `10` as `-1000` and
   `-3000.25` with `-0.25` as `-3000`, and keeps the commission as written
   → tests/unit/transactions/transactions.steps.test.ts.
2. money in with a commission held back is stored with the commission added back, `990` with `10` as `1000`
   → tests/unit/transactions/transactions.steps.test.ts.
3. a row with a blank, dash, or zero commission keeps its amount → tests/unit/transactions/transactions.steps.test.ts.
4. a commission read in the number format of the file, with its currency of the row (`1 010,00` and `10,00 UAH`), is
   taken out, and the sum has no float error (`-1.1` with `0.2` is `-0.9`)
   → tests/unit/transactions/transactions.steps.test.ts.
5. a commission in another currency than the row, by its cell or its currency column, fails the row with
   `Commission in USD cannot be taken out of an amount in EUR` (decision 2)
   → tests/unit/transactions/transactions.steps.test.ts.
6. a step without the flag stores the amount as written next to its commission, in the same call as a step with it
   → tests/unit/transactions/transactions.steps.test.ts.

Service: formats (`StatementFormatService`).

7. a step with the flag is read back with it, and one with the flag false or absent is read back without it
   → tests/unit/statement-formats/statement-formats.crud.test.ts.
8. a step with the flag that gives no commission is refused with `Step "Card" maps no commission`
   → tests/unit/statement-formats/statement-formats.crud.test.ts.
9. a step with the flag and the sign Absolute, Only negative, or Non-positive is refused with
   `Step "Card": Amount includes commission needs As is, Invert, Only positive, or Non-negative` (decision 1)
   → tests/unit/statement-formats/statement-formats.crud.test.ts.
10. exported formats are imported with the flag of their steps, a step without it is written without the key, and a
    file without the key stays valid → tests/unit/statement-formats/statement-formats.file.test.ts.

Renderer: reading a file by a format.

11. applyFormat hands the flag on with the rows of a step that has it, and leaves the rows as the sign rule makes them
    → tests/unit/renderer/csv/format.test.ts.

Sample file, end to end (renderer read, service import).

12. a sample whose amount includes the commission, read by an operation step with the flag and a Fees step (the
    commission to the amount, Invert), stores the operation without the commission and the fee once; a second layout
    writes money out positive and uses Invert on the operation step
    → tests/unit/statement-formats/statement-formats.samples.test.ts, with new invented fixtures
    `tests/fixtures/statements/amount-includes-commission.csv` and `amount-includes-commission-inverted.csv`.

Components: the step view and the steps list.

13. Filter of a step shows "Amount includes commission" while the step maps the amount and gives the commission, and
    not otherwise; a check is kept through Back and Next and saved with the step
    → tests/component/data/FormatEditor.test.tsx.
14. the checkbox is disabled under Absolute, Only negative, and Non-positive, and the step is saved without the flag
    then (decision 1) → tests/component/data/FormatEditor.test.tsx.
15. the details of a step in the steps list show "Includes commission" next to its sign
    → tests/component/data/FormatEditor.test.tsx.
16. the statement wizard sends the flag of a step to the import, and Preview of that step shows the amounts
    `previewAmounts` gives and "Commission was deducted from the amount" (decision 3)
    → tests/component/data/StatementWizard.test.tsx.

Service: amounts for Preview.

17. `statementAmounts` gives the amount of each row of a step with the commission taken out, in the number format of
    the file; `null` for a row whose amount does not read; the amount as read for a step without the flag; and writes
    nothing → tests/unit/transactions/transactions.amounts.test.ts.

Page: the wiring of Preview.

18. Preview of the Transactions page shows the amounts `transactions.statementAmounts` gives for a step with the flag
    → tests/component/pages/TransactionsPage.test.tsx.

Docs, with the change that makes them true (`document-feature`):

- `docs/transactions.md`, Statement import: the rule, its order after the sign rule, the commission cells, the row
  failure, and the two format issues; the exception in the global rule "kept as written".
- `docs/design/user-interface.md`, 4.5 Statement Wizard and Format Editor: the checkbox, hint, shown and disabled
  states, the details pill, the Preview line, and the Save issues.

## Out of scope

- A computed field as the difference of two named columns.
- Any change to the `Fees` step or to how a commission is stored.
- Taking the commission out in the renderer.
- Checking the currency of the commission in Preview: the import fails such a row.
- The import wizard of pages other than Transactions.
- Matching transactions imported earlier with a hand-added column against a new import with the flag (no real
  users; the database starts clean).
- A migration: steps are JSON and the flag is optional.
