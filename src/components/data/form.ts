import type { ReactNode } from 'react';

/**
 * What the filters and fields of a page see besides their own value: the loaded lists they choose from, and the
 * header's year and currency of a page that depends on the year.
 */
export type PageContext<TChoices> = {
  choices: Partial<TChoices>;
  scope: { year: number | 'all'; currency: string } | undefined;
};

/** What a field's control gets. */
export type FieldControl<V, TValues = unknown> = {
  value: V;
  /** Every value of the form, for a field that depends on another. */
  values: TValues;
  onChange: (value: V) => void;
  error?: string;
  /**
   * The errors of the parts of a value that is a list, by what follows the id of the field in the field an error
   * names: `0.date` for `start_balances.0.date`. All of them clear when the field changes. Add / Edit only.
   */
  errors?: Partial<Record<string, string>>;
  disabled: boolean;
  /**
   * Sets several fields at once, for example a category and its flags, and clears their errors; in Bulk Update only
   * the field's own value is set.
   */
  setValues: (patch: Partial<TValues>) => void;
  /** The dialog the field is in: Add, Edit, or Bulk Update. */
  mode: 'add' | 'edit' | 'bulk';
};

/** One field of the Add / Edit form; `id` is the key of the record value it edits. */
export type FormField<TValues, K extends keyof TValues = keyof TValues, TChoices = object> = {
  id: K & string;
  /** Label of the field; also the label of its checkbox in Bulk Update. */
  label: string;
  /** Value in a new record. */
  defaultValue: TValues[K];
  /** Value in a new record worked out from the loaded choices when Add opens, such as a fresh color; else `defaultValue`. */
  initialValue?: (choices: Partial<TChoices>) => TValues[K];
  /** Fields next to each other with the same `row` share one row of the Add / Edit dialog; Bulk Update ignores it. */
  row?: string;
  /**
   * The width of the field in its row as a CSS grid track, when the row is not two halves: `10rem`, or `auto` for
   * the width of its content; a field without one takes an equal part of the room left.
   */
  track?: string;
  render: (control: FieldControl<TValues[K], TValues>, page: PageContext<TChoices>) => ReactNode;
};

/** The fields of a form: each with the value type of its own key. */
export type FormFields<TValues, TChoices = object> = {
  [K in keyof TValues & string]: FormField<TValues, K, TChoices>;
}[keyof TValues & string][];

/** The context of a dialog used without a page: nothing loaded, no scope. */
export const noPageContext = <TChoices>(): PageContext<TChoices> => ({ choices: {}, scope: undefined });

/**
 * A field of Bulk Update: which field, and the value its input starts with when not its `defaultValue`; the value
 * may be worked out from the choices when the dialog opens, for example the first category.
 */
export type BulkField<TValues, TChoices = object> = {
  field: keyof TValues & string;
  value?: TValues[keyof TValues] | ((choices: Partial<TChoices>) => TValues[keyof TValues]);
};

/** Errors of a failed save: per field, and the rest as one message. `null` from `onSave` means saved. */
export type SaveErrors = { fields: Partial<Record<string, string>>; message: string | null };
