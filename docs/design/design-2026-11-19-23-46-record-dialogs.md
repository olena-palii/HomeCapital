# Design: Add / Edit, Bulk Update, and Deletion dialogs

Status: Approved (2026-11-19)

## Problem

The Categories page shows and filters records but cannot change them. Every data page adds, edits, bulk updates, and deletes records through the same dialogs ([user-interface.md 4.2–4.4](user-interface.md#42-add--edit-dialog)); only their fields and texts differ. This item builds the four dialogs once, connects them to the backend through the data page, and gives Categories its fields, bulk fields, and delete message ([5.2](user-interface.md#52-categories)).

## Public interface

### Form fields of a page (`src/components/data/`)

A page lists its fields once; Add / Edit shows them all, Bulk Update shows the ones its own list names. A field knows nothing about Bulk Update.

```ts
/** What a field's control gets. */
export type FieldControl<V> = { value: V; onChange: (value: V) => void; error?: string; disabled: boolean };

/** One field of the Add / Edit form; `id` is the key of the record value it edits. */
export type FormField<TValues, K extends keyof TValues = keyof TValues> = {
  id: K & string;
  /** Label of the field; also the label of its checkbox in Bulk Update. */
  label: string;
  /** Value in a new record. */
  defaultValue: TValues[K];
  render: (control: FieldControl<TValues[K]>) => ReactNode;
};

/** A field of Bulk Update: which field, and the value its input starts with when not its `defaultValue`. */
export type BulkField<TValues> = { field: keyof TValues & string; value?: TValues[keyof TValues] };

/** Errors of a failed save: per field, and the rest as one message. `null` from `onSave` means saved. */
export type SaveErrors = { fields: Partial<Record<string, string>>; message: string | null };
```

### Dialogs (`src/components/data/`)

All four use `Dialog`, `DialogBody`, and `DialogFooter`. While `onSave` / `onDelete` runs, the dialog is `busy`: every field and button is disabled, X and Esc do nothing, and the submit button reads "Saving...".

```ts
/** Add / Edit (4.2). Title from the caller: "Add Category" or "Edit Category". */
export function RecordDialog<TValues>(props: {
  title: string;
  fields: FormField<TValues>[];
  /** Default values for Add, the row's values for Edit. */
  initial: TValues;
  onSave: (values: TValues) => Promise<SaveErrors | null>;
  onClose: () => void;
}): JSX.Element;

/** Bulk Update (4.3). */
export function BulkUpdateDialog<TValues>(props: {
  /** Number of selected records, for "Update N selected record(s)". */
  count: number;
  fields: FormField<TValues>[];
  bulk: BulkField<TValues>[];
  /** Only the ticked fields, with the values in their inputs. */
  onSave: (patch: Partial<TValues>) => Promise<SaveErrors | null>;
  onClose: () => void;
}): JSX.Element;

/** Confirm Deletion (4.4). `onDelete` resolves to an error message, or `null` when done. */
export function ConfirmDeleteDialog(props: {
  count: number;
  onDelete: () => Promise<string | null>;
  onClose: () => void;
}): JSX.Element;

/** Cannot Delete (4.4). */
export function CannotDeleteDialog(props: {
  /** Singular noun, for example "category". */
  recordName: string;
  /** Names of the records that were kept, all of them. */
  names: string[];
  /** The different reasons the backend gave, each a paragraph. */
  reasons: string[];
  onClose: () => void;
}): JSX.Element;
```

- **RecordDialog.** Fields in the order given, in a `FormStack`. Buttons Cancel and Save; Enter in a single-line field presses Save. Save calls `onSave`; on `null` the caller closes it. On errors, each field error shows under its field and goes away as soon as that field changes; `message` shows in an error `MessageBox` without a title at the top of the body. The values stay.
- **BulkUpdateDialog.** Title "Bulk Update". "Update **N selected record(s)**" (`countOf(count, 'record')`), then "Select the fields you want to update and provide new values." One `Checkbox` per bulk field, labelled with the field's `label`, none ticked; ticking one shows its control under it, starting at `value ?? defaultValue`; unticking hides it again. Update (accent) is disabled until a field is ticked; Enter in a single-line field presses it. Errors as in `RecordDialog`.
- **ConfirmDeleteDialog.** An `AlertDialog`, Danger, with a `Trash2` icon. Title "Confirm Deletion", and "Are you sure you want to delete **N selected record(s)**? This action cannot be undone." Buttons Cancel and Delete (danger). An error shows in an error `MessageBox`; the dialog stays open.
- **CannotDeleteDialog.** An `AlertDialog`, Warning, with a `TriangleAlert` icon. Title "Cannot Delete", then "**Cannot delete N {recordName}(s):** Name1, Name2." (`countOf`), then each reason as a paragraph, line breaks kept. Button OK; X and Esc close it too.

### Data page (`src/pages/data/`, changed)

`DataPageConfig` gets the record name and the writes:

```ts
export type DataPageConfig<TRow extends { id: number }, TFilter extends object, TValues> = {
  // ...as before
  /** Singular noun: "Add Category", "Edit Category", "Cannot delete 2 categories". */
  recordName: string;
  /** Name of a row in Cannot Delete. */
  rowName: (row: TRow) => string;
  fields: FormField<TValues>[];
  /** Fields of Bulk Update; without it, no Update button. */
  bulk?: BulkField<TValues>[];
  create: (values: TValues) => Promise<Result<TRow>>;
  update: (id: number, values: TValues) => Promise<Result<TRow>>;
  batchUpdate: (selection: TableSelection<TFilter, TRow>, patch: Partial<TValues>) => Promise<Result<UpdateResult>>;
  batchDelete: (selection: TableSelection<TFilter, TRow>) => Promise<Result<BatchDeleteResult<TRow>>>;
};
```

Behavior:

- **Buttons.** Add (primary, `Plus`) on the right of the title row. Update (accent, `SquarePen`, only with `bulk`) and Delete (danger, `Trash2`) in the selection bar. The Edit button of a row and a double-click on it open Edit.
- **Add / Edit.** Add opens with every field's `defaultValue`; Edit with the row's values of the fields. Save calls `create(values)` or `update(row.id, values)` with every field.
- **Selection sent.** The ids picked one by one, or, when every matching record is selected, the current filters, search, and sort with `excludeIds`, so a bulk action never reaches rows that no longer match.
- **Errors.** A `Result` with issues becomes `SaveErrors`: an issue with `field` goes under that field, the first one per field; the others join into `message`. A rejected call shows its error message in `message`.
- **After a write.** The dialog closes and the rows reload with the same request. The selection is cleared after Bulk Update and Delete; Add and Edit keep it. If the current page no longer exists, the table moves to the last page.
- **Cannot Delete.** When `batchDelete` reports `failed > 0`, Cannot Delete opens after the reload with `rowName` of each failed row and the different messages of `errors`.

### Categories (`src/pages/CategoriesPage.tsx`, changed)

```ts
recordName: 'category',
rowName: (row) => row.name,
fields: [
  { id: 'color', label: 'Color', defaultValue: '#2563eb', render: (c) => <ColorField label="Color" {...c} /> },
  { id: 'name', label: 'Name', defaultValue: '', render: (c) => <TextInput label="Name" required placeholder="Enter category name" {...c} /> },
  { id: 'type', label: 'Type', defaultValue: 'expenses', render: (c) => <Select label="Type" options={typeOptions} {...c} /> },
  { id: 'mandatory', label: 'Mandatory', defaultValue: false, render: (c) => <Checkbox label="Mandatory" checked={c.value} ... /> },
  { id: 'regular', label: 'Regular', defaultValue: false, render: (c) => <Checkbox label="Regular" checked={c.value} ... /> },
],
bulk: [{ field: 'color' }, { field: 'type' }, { field: 'mandatory' }, { field: 'regular' }],
create: (values) => window.api.categories.create(values),
update: (id, values) => window.api.categories.update(id, values),
batchUpdate: (selection, patch) => window.api.categories.batchUpdate(selection, patch),
batchDelete: (selection) => window.api.categories.batchDelete(selection),
```

The backend checks the values and gives the error texts: "Name is required", "Name must be 100 characters or less", and "Duplicate entry" for a name that exists. Cannot Delete reads "Cannot delete 2 categories: Food, Rent." and the backend's reason, "Categories with related expenses cannot be deleted. Please delete or reassign the expenses first."

### `user-interface.md` (changed)

- 4.1 Row Selection: after a bulk update, a delete, or an import, the selection is cleared; adding or editing a record keeps it.
- 5.2: validation errors "Name is required" and "Name must be 100 characters or less".
- Roadmap: the year list refresh after a write moves from Release 3 to the Expenses page item of Release 4; the dialogs item is checked when done.

## Data model

None.

## Module shape

- `src/components/data/RecordDialog.tsx`, `BulkUpdateDialog.tsx`, `DeleteDialogs.tsx` (Confirm Deletion and Cannot Delete), `form.ts` (`FormField`, `BulkField`, `FieldControl`, `SaveErrors`); exported from `data/index.ts`; every state in the gallery (Data tab).
- `src/pages/data/useDataPage.ts`: reload after a write, last-page move, selection sent to the backend.
- `src/pages/data/DataPage.tsx`: Add button, selection bar actions, the open dialog, `Result` to `SaveErrors`.
- `src/pages/CategoriesPage.tsx`: fields, bulk fields, writes.

No new folder.

## Boundaries

- [src/README.md](../../src/README.md): the dialogs are in `components/` and take only props: no `window.api`, no backend types; `SaveErrors` is their own type, and `pages/data` turns a backend `Result` into it. Every dialog state is in the gallery in the same commit. Counts and nouns through `countOf`.
- The backend is the only place that checks values; the renderer shows its issues as they come.
- Only types are imported from `@services` (`Result`, `TableSelection`, `UpdateResult`, `BatchDeleteResult`).
