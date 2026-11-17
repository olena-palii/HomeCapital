# Design: Import duplicates file

Status: Approved (2026-11-17)

## Problem

The import Result step offers **Download Duplicates** when rows were skipped as duplicates ([user-interface.md Step 4: Result](user-interface.md#step-4-result)). The import result reports only how many rows were duplicates, not which ones.

## Public interface

### `ImportResult` (`electron/services/core/service.ts`)

```ts
export interface ImportResult {
  imported: number;
  updated: number;
  duplicates: number;
  /** The file's header, then each row skipped as a duplicate with its cells as in the file, in file order; empty when none. */
  duplicateRows: string[][];
  failed: number;
  /** The file's header plus an `Error` column, then each failed row with its reason, in file order; empty when none. */
  failedRows: string[][];
  ...
}
```

- `errors` is renamed `failedRows`, so each count has its table under a matching name: `duplicates` / `duplicateRows`, `failed` / `failedRows`. Its content does not change. `BatchDeleteResult.errors` keeps its name.
- The duplicates table has no extra column, so it can be imported again as is.
- A row counts as a duplicate exactly as today: a taken `.unique()` value (categories), a row equal to the stored rate or repeating a key earlier in the file (rates), or one of the copies of an expense already stored. With M stored and N imported identical expenses, the first M copies in file order are the duplicates.
- `duplicates` always equals the number of rows in `duplicateRows` after the header.
- `seed` returns the same shape.

```ts
expenses.import([
  ['date', 'original_amount', 'original_currency', 'category'],
  ['2026-03-10', '80', 'EUR', 'Food'], // already stored
  ['2026-03-11', '12', 'EUR', 'Food'],
]);
// { imported: 1, duplicates: 1,
//   duplicateRows: [['date', 'original_amount', 'original_currency', 'category'], ['2026-03-10', '80', 'EUR', 'Food']], ... }
```

### Internals

- `WriteCounts.duplicates` becomes the list of input rows that were not written (`TInsert[]`), instead of their count. `write` and the `ExpenseService.write` override return the very row objects they were given; `DrizzleRepository.insert` and `upsert` already do.
- `splitTakenUnique` returns the dropped rows (`taken: Record<string, unknown>[]`); `create` and `update` check `taken.length`.
- `importRows` keeps the file index of every valid row by row object, and builds `duplicateRows` from the dropped rows of both steps, sorted by file index, with the same helper shape as `errorTable`.

## Data model

No changes.

## Module shape

- `electron/services/core/service.ts`: `ImportResult.duplicateRows` and `failedRows`, `WriteCounts`, `splitTakenUnique`, `importRows`.
- `electron/services/expenses.ts`: `write` returns the duplicate rows.

No new domain. The IPC contract needs no change: `import` already returns `ImportResult`.

## Boundaries

- [electron/README.md](../../electron/README.md): services never touch SQL; the duplicate rows come from what the repository already returns.
- Docs: [docs/import.md](../import.md) gains the rule "The duplicates table shows each row skipped as a duplicate with the file's own header and cells, without an extra column"; [docs/expenses.md](../expenses.md), [docs/categories.md](../categories.md), and [docs/rates.md](../rates.md) workflows mention the duplicates table next to the error table; the roadmap item in [user-interface.md](user-interface.md) is checked.
