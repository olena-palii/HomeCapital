# Design: Zero amounts

Status: Approved (2026-11-17)

## Problem

The interface accepts an expense amount of zero ([user-interface.md 5.1](user-interface.md#51-expenses)), but the backend rejects it: `original_amount` is a `PositiveNumberField`. Original Amount is shared by every convertible table (Expenses, Incomes, Balances, Investments, Dividends, Taxes, Commissions), and zero is a valid value for them, for example an empty balance or a zero commission. Rates stay greater than 0.

## Public interface

### Fields (`electron/services/core/fields.ts`)

```ts
/** Number cell: parsing in the file's number format, `matchKey` to 2 decimals, export as `String(value)`. */
export abstract class NumberField extends Field { ... }

/** Greater than 0: "Rate must be greater than 0". */
export class PositiveNumberField extends NumberField { ... }

/** 0 or greater: "Original_amount must be 0 or greater". */
export class NonNegativeNumberField extends NumberField { ... }
```

- Subclasses differ only in the bound check; parsing, `matchKey`, and `exportFormat` live in `NumberField`.
- `expenses.original_amount` becomes a `NonNegativeNumberField`; `rates.rate` stays a `PositiveNumberField`.
- Import guesses the number format from the first `NumberField` column with values (`ImportService.formats`), so both field types count.

### Errors (`electron/services/core/errors.ts`)

```ts
export function errorNonNegative(name: string): string {
  return `${capitalize(name)} must be 0 or greater`;
}
```

```ts
expenses.create({ ...expense, original_amount: 0 }); // ok
expenses.create({ ...expense, original_amount: -5 });
// { ok: false, issues: [{ field: 'original_amount', message: 'Original_amount must be 0 or greater' }] }
expenses.import(file); // a row with 0 is imported; a row with -5 or −5 goes to the error table with the same message
```

A zero expense converts to zero in every default currency, counts in totals and reports as zero, and has no other special handling.

## Data model

No changes: `original_amount` is `real NOT NULL` without a check constraint.

## Module shape

- `electron/services/core/fields.ts`: `NumberField`, `PositiveNumberField`, `NonNegativeNumberField`.
- `electron/services/core/errors.ts`: `errorNonNegative`.
- `electron/services/core/service.ts`: number format guessed from `NumberField` columns.
- `electron/services/expenses.ts`: `original_amount` field.

No new domain.

## Boundaries

- [electron/README.md](../../electron/README.md): fields only describe a value. The convertible table rule gains: its `original_amount` is a `NonNegativeNumberField`.
- Docs: [docs/expenses.md](../expenses.md) "the original amount must be 0 or greater" and the import rule "a bad or negative amount"; [docs/import.md](../import.md) "a field that does not take negative numbers then rejects the row with its own reason"; the roadmap item in [user-interface.md](user-interface.md) is checked.
