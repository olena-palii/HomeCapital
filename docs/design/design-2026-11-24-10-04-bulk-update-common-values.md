# Design — Bulk Update common values

Status: Approved (2026-11-24)

## Problem

Bulk Update opens with default values (Today, EUR, the first category), which say nothing about the selected records.
The user wants to see what the selected records already share, so a field left unticked is known to be the same on
every record and a ticked field starts from the value the records have.

## Public interface

`Service` (in `electron/services/core/service.ts`), so every service with `batchUpdate` has it:

- `batchValues(selection): Result<Record<string, unknown>>` — for every field of `batchFields`, the value every
  selected record has, or `null` when the records differ or the value is empty. The selection is the one
  `batchUpdate` takes: an id list, or a filter with `excludeIds`. A service without batch update answers with the
  issue `Batch update is not supported`, as `batchUpdate` does. An empty selection answers with `null` for every
  field.
- Values are compared as stored: text exactly, a foreign key by id, a flag as a flag.

IPC: `batchValues` next to `batchUpdate` in `electron/ipc/contract.ts`, for every table that has `batchUpdate`.

Renderer:

- `DataPageConfig.batchValues?: (selection) => Promise<Result<Record<string, unknown>>>`, set by the page builders
  next to `batchUpdate`.
- `BulkUpdateDialogProps.common?: Partial<TValues>` — the values the selected records share, as the form holds them.
  The dialog itself stays without data loading.

Behavior of the dialog:

- Update loads the common values of the selection, then opens the dialog. No checkbox is ticked.
- A field with a common value starts with it: ticking it shows the value of the records.
- A field without a common value starts empty when its control can be empty: a date, a dropdown, a text field.
  Saving it ticked and empty shows the usual required error of the field.
- A field without a common value whose control cannot be empty starts with its default as before: a toggle group, a
  checkbox, a color.
- A load that fails opens the dialog with the starts of a selection without common values.

Example for three selected expenses of 2026-03-10 in EUR, of the categories Food and Rent, all mandatory, with
different descriptions:

| Field             | Starts with |
| ----------------- | ----------- |
| Date              | 2026-03-10  |
| Original Currency | EUR         |
| Category          | empty       |
| Mandatory         | ticked      |
| Regular           | its default |
| Description       | empty       |

## Data model

No change.

## Module shape

- `electron/services/core/service.ts` — `batchValues`, built on `batchFields` and the rows of the selection; no
  service overrides it.
- `electron/ipc/contract.ts`, `electron/ipc/handlers` — the new channel.
- `src/pages/data/DataPage.tsx` — loads the common values when Update is clicked and turns them into form values
  with the `valuesOf` of the page, keeping only the fields that have a common value.
- `src/components/data/BulkUpdateDialog.tsx` — start value of a field: its common value, else the bulk value of the
  page, else its `defaultValue`.
- Pages (`ExpensesPage`, `IncomesPage`, `BalancesPage`, `CommissionsPage`, `DividendsPage`, `TaxesPage`,
  `AccountsPage`) — the bulk value of a date and of a dropdown becomes empty; Today, EUR, and the first category
  are no longer bulk starts.
- Docs: `docs/design/user-interface.md` 4.3 Bulk Update and the Bulk update line of every page card; the Batch update
  section of every feature doc.

## Boundaries

- Business rules stay in the service: which fields can be changed in bulk is `batchFields`, read by both
  `batchUpdate` and `batchValues`; the renderer keeps only the order of the fields.
- Tests pin `batchValues` through the service (`tests/unit/<domain>`), and the dialog through page component tests.
- No change to `batchUpdate`: the patch still holds only the ticked fields.
