# Design - Amount Includes Commission

Status: Approved (2026-12-08)

## Decisions

1. **Sign rules that remove the minus.** `Absolute`, `Only negative`, and `Non-positive` store money out without its
   minus, so "amount + |commission|" would add the commission to money out. The flag goes only with `As is`,
   `Invert`, `Only positive`, and `Non-negative`; the editor disables it under the other three and the service
   refuses such a step.
2. **Commission in another currency.** The row fails with `Commission in USD cannot be taken out of an amount in EUR`.
3. **Preview of a step.** Preview of a step with the flag shows the amount as the import stores it, worked out by the
   service, and "Commission was deducted from the amount" to the right of the row count.
4. **A row whose operation comes out as 0**, such as a fee-only row of an operation step (`-10` with a commission of
   `10`), is stored as `0` like any other row; a filter of the step leaves such rows out.

## Problem

Some banks write an amount that already includes the commission and no amount without it (Monobank `-1010` with a
commission `10`; ZEN `-3000.25` with a fee `-0.25`). A format cannot subtract one column from another, so the step of
the operation stores the commission twice once a `Fees` step stores it too. A step flag, `amount_includes_commission`,
makes the step store the amount of the operation without the commission.

## The rule

With the flag set, a row of the step gets:

```
original_amount = amount + |commission|
```

where `amount` is the amount after the sign rule of the step, as the money moves (money out negative), and
`commission` is the commission of the row, whatever its sign. One rule covers both directions and both ways a bank
writes the commission:

| File                           | Sign rule | Amount after the rule | Commission | Stored amount |
| ------------------------------ | --------- | --------------------- | ---------- | ------------- |
| Monobank, card payment         | As is     | `-1010`               | `10`       | `-1000`       |
| ZEN, settlement                | As is     | `-3000.25`            | `-0.25`    | `-3000`       |
| Received, commission held back | As is     | `990`                 | `10`       | `1000`        |
| Money out written as `1010`    | Invert    | `-1010`               | `10`       | `-1000`       |
| Money in written as `-990`     | Invert    | `990`                 | `10`       | `1000`        |
| Row without a commission       | any       | `-25`                 | blank      | `-25`         |

The commission column keeps what the file wrote (`bank_commission_amount` stays `10` or `-0.25`); only the amount
changes. The `Fees` step stays as it is: it maps the commission column to `original_amount` with its own sign rule
(`Invert` for Monobank's positive `10`, `As is` for ZEN's `-0.25`).

### Order: filters, sign rule, number format, commission

1. **Filters and the sign rule** run in the renderer (`takenRows` in `src/csv/format.ts`, `filterRows` in
   `src/csv/filter.ts`) on the text of the cell, as today. The sign rule decides which rows pass and adds or removes
   the minus on the amount cell as written, the commission included; it never reads the commission cell.
2. **The number format** is recognised in the service per step (`resolveFormats` of `importRows`). The amount cell is
   read by `SignedNumberField`, the commission cell by `AmountWithCurrencyField` (`readAmountCell`), both in the format
   of the file: `1 010,00`, `-3 000,25`, and `3,00 USD` read as they read today.
3. **The commission is taken out** last, in the service, on the parsed numbers.

The commission comes after the sign rule because only then is the sign of the amount the direction of the money.
Before it, `1010` of a file that writes money out positive could be money out or money in; the rule cannot know
whether the commission goes up or down. After `Invert` it is `-1010`, and `-1010 + 10 = -1000`.

The sum is rounded to 8 decimal places, which removes the float error (`-1.1 + 0.2` is `-0.9000000000000001` in floating point) and keeps every amount a
statement writes.

### Where it is worked out: the service

Recommended: in `TransactionService`, not in `applyFormat`.

- The renderer never reads numbers: `applyFormat` handles the sign by text, and the number format is recognised by
  the service per step. Working out a sum in the renderer would need a second number reader that agrees with
  `electron/services/core/formats.ts`.
- The currency of the row is known only in the service: the currency column, a currency set by hand, the currency of
  the card, else of the account.
- A row that cannot be worked out has to fail with a reason in the failed rows, which only the import does.

So Preview asks the service for the amounts of the rows of a step with the flag (decision 3).

### Cells of the commission

| Commission                                                                                         | Row                                                                                       |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| blank, a dash alone, or `0`                                                                        | keeps its amount                                                                          |
| a number (`10`, `-0,25`, `1 234,50`)                                                               | amount + \|commission\|                                                                   |
| with its currency, the currency of the row (`3,00 EUR`)                                            | amount + \|commission\|                                                                   |
| in another currency than the row (`3,00 USD` on EUR, or the commission currency column says `USD`) | fails with `Commission in USD cannot be taken out of an amount in EUR`                    |
| not a number (`n/a`)                                                                               | fails as today: `Invalid bank_commission_amount: n/a. Cannot recognize the number format` |

The currency of the commission is the one its cell writes, else the commission currency column or value set by hand,
else none, which is the currency of the row. The currency of the row is the one it is stored in: its column or value
set by hand, else the card, else the account.

The flag on a step that gives no commission (no column and no value set by hand) is refused on save (see
Validation); the import of a step without one never changes an amount.

## Public interface

`TransactionService.importStatement(steps, options)` (`electron/services/transactions.ts`):

- `StatementStep` gains `amount_includes_commission?: boolean`. With it true, each row of the step is stored with the
  rule above; a row whose commission is in another currency fails with
  `errorCommissionCurrency(commission, amount)`:
  `Commission in ${commission} cannot be taken out of an amount in ${amount}`.

- `statementAmounts(step)`: the amount of each row of the step as the import stores it, with the commission taken
  out when the step has the flag; `null` for a row whose amount or commission does not read. Writes nothing. The
  number format is guessed from the amount column as the import guesses it. The currency of the commission is checked
  only by the import.

`StatementFormatService` (`electron/services/statement-formats.ts`):

- `FormatStep` gains `amount_includes_commission?: boolean`; absent means false.
- `create`, `update`, `importFile`, and `importNew` refuse a step with the flag that gives no commission, with
  `errorStepMaps(step, 'commission')`: `Step "Card" maps no commission`.
- They refuse a step with the flag and a sign rule that removes the minus (decision 1), with
  `errorCommissionSign(step)`:
  `Step "Card": Amount includes commission needs As is, Invert, Only positive, or Non-negative`.
- A step is stored with the flag only when it is true: `false` is stored as absent. `toFile` therefore writes it
  only when set, and `get`, `all`, and `toFile` give it back as stored.
- `FORMATS_FILE` takes `amount_includes_commission: z.boolean().optional()`; a file without it stays valid, and a file
  with it keeps it on import (today `z.object` would strip it).

Renderer (`src/csv/format.ts`):

- `FormatStep` gains `amount_includes_commission?: boolean`.
- `StepRows` gains `amount_includes_commission?: boolean`; `applyFormat` sets it to true on the rows of a step that
  has it, and leaves it out otherwise. The rows themselves are unchanged.

## Data model

No table or column changes. `StoredFormatStep` (`electron/db/schema/statementFormats.ts`) gains the optional
`amount_includes_commission?: boolean`; steps are JSON in `statement_formats.steps`, so stored formats of today read
as steps without the flag. No migration.

## Module shape

No new domain. Changes:

- `src/csv/format.ts`: the type field and `applyFormat` handing the flag on.
- `src/components/data/import/formatSteps.ts`: `StepSetup` keeps the flag; `setupOf` reads it; `stepOf` writes it
  only when the step maps the amount and gives a commission and its sign rule keeps the sign, so a hidden or disabled
  checkbox never makes a step that Save refuses; `stepDetails` names it.
- `src/components/data/import/FilterStep.tsx`: an optional checkbox under Amount, shown only when the step view gives
  it (the import wizard of other pages never does).
- `src/components/data/import/StepView.tsx`: gives the checkbox when the step maps Original Amount and gives Commission
  Amount.
- `src/components/data/import/StepPreview.tsx`: the preview of one step; for a step with the flag it asks
  `previewAmounts`, which `StatementWizard` and `FormatEditor` take as an optional prop, and shows the amounts it gives
  (decision 3). `ConfirmStep` takes the amounts of its rows and a note to the right of the row count.
- `src/components/data/import/StepsStep.tsx`: the details of a step show it.
- `src/pages/TransactionsPage.tsx`: `withoutInstitution` hands the flag on to `importStatement`; `previewAmounts`
  calls `statementAmounts`.
- `electron/ipc/contract.ts`, `electron/ipc/handlers.ts`: the method `transactions.statementAmounts`, kept out of the
  call log as `statementDates` is.
- `electron/services/transactions.ts`: the step flag held for the call of `importRows` of the step, as `importZone`
  is held for the import; `rowIssues` fails the row of another currency; `completeRows` adds the commission.
- `electron/services/statement-formats.ts`: the types, `FORMATS_FILE`, `issues`, and `rowOf` dropping a false flag.
- `electron/db/schema/statementFormats.ts`: the optional field of `StoredFormatStep`.

## UI

- **Filter of a step** (statement wizard and format editor, `StepView`): under the Amount dropdown, a checkbox
  **Amount includes commission**, unchecked, with a Caption hint under it: "The commission is taken out of the
  amount: -1010 with a commission of 10 is imported as -1000."
  - Shown while the step maps Original Amount to a column and gives Commission Amount by a column or a value set by
    hand.
  - Disabled, keeping its state, while Amount is Absolute, Only negative, or Non-positive; the hint then reads
    "Not available while Amount removes the minus." The step is saved without the flag then.
  - Back and Next between Map, Filter, and Preview keep it, as they keep Amount.
- **Steps list, details of a step**: the footer of Filter shows the Sign pill and, with the flag, a second pill
  "Includes commission".
- **Preview of a step and Preview of the wizard**: with the flag, the Original Amount column shows the amount without
  the commission, and "Commission was deducted from the amount" stands to the right of the row count, so the count
  keeps its place (decision 3). A row whose amount the service cannot work out shows it as the file writes it.
- **Format Editor, Save**: names the two new issues with the existing ones.
- The import wizard of other pages has no such checkbox.

## Validation messages

In the style of `electron/services/statement-formats.ts`:

- `Step "Card" maps no commission` (existing `errorStepMaps`), when the flag is set and the step gives no
  Commission Amount.
- `Step "Card": Amount includes commission needs As is, Invert, Only positive, or Non-negative` (decision 1).
- Row: `Commission in USD cannot be taken out of an amount in EUR` (decision 2).

## Docs

- `docs/transactions.md`, Statement import: the rule, the order after the sign rule, the cells of the commission, the
  row failure, and the two format issues. The global rule "kept as written" gets the exception: the amount of a step
  whose amount includes the commission is stored without it.
- `docs/design/user-interface.md`, 4.5 Statement Wizard and Format Editor: the checkbox, its hint, when it is shown
  and disabled, the pill in the details, the Preview line, and the Save issues.
- `CHANGELOG.md` through `update-changelog` at release.

## Architecture map

None: no module or dependency between modules is added; the page already calls the transactions service.

## Boundaries

- `electron/README.md`: the business rule lives in the service; the renderer hands the flag on and never computes an
  amount.
- `src/README.md`: `components/` know nothing about the app; `FilterStep` takes the checkbox as optional props, and
  only `StepView` of statement formats gives them.
- The rule of Transactions that values are kept as the institution wrote them keeps holding for the commission; the
  amount of a flagged step is the one stated exception.
