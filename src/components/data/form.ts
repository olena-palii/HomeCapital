import type { ReactNode } from 'react';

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

/** The fields of a form: each with the value type of its own key. */
export type FormFields<TValues> = { [K in keyof TValues & string]: FormField<TValues, K> }[keyof TValues & string][];

/** A field of Bulk Update: which field, and the value its input starts with when not its `defaultValue`. */
export type BulkField<TValues> = { field: keyof TValues & string; value?: TValues[keyof TValues] };

/** Errors of a failed save: per field, and the rest as one message. `null` from `onSave` means saved. */
export type SaveErrors = { fields: Partial<Record<string, string>>; message: string | null };
