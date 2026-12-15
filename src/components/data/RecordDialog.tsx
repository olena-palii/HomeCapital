import { Fragment, useState } from 'react';
import type { ReactNode } from 'react';
import { Button, Dialog, DialogBody, DialogFooter, FormRow, FormStack, MessageBox } from '../base';
import { noPageContext } from './form';
import type { FormFields, PageContext, SaveErrors } from './form';
import { topMessage, useSave } from './useSave';

export type RecordDialogProps<TValues, TChoices = object> = {
  /** "Add Category" or "Edit Category". */
  title: string;
  /** Whether the record is new or a stored one; new when not given. */
  mode?: 'add' | 'edit';
  fields: FormFields<TValues, TChoices>;
  /** What the fields see besides their values; nothing loaded and no scope when not given. */
  page?: PageContext<TChoices>;
  /** Default values for Add, the row's values for Edit. */
  initial: TValues;
  /** Resolves to `null` when saved; the caller then closes the dialog. */
  onSave: (values: TValues) => Promise<SaveErrors | null>;
  onClose: () => void;
  /** What stands above the fields, such as the notice of the fields that follow a transaction. */
  notice?: ReactNode;
  /** The name of the primary button; Save when not given. */
  saveLabel?: string;
};

/** The rows of the form: each run of neighbouring fields with the same `row`, every other field alone. */
function rowsOf<TFields extends { row?: string }[]>(fields: TFields): TFields[number][][] {
  const rows: TFields[number][][] = [];
  for (const field of fields) {
    const last = rows[rows.length - 1];
    if (field.row !== undefined && last?.[0].row === field.row) last.push(field);
    else rows.push([field]);
  }
  return rows;
}

/** The errors of the parts of a field: those named `<id>.<part>`, by the part. */
function partErrors(fieldErrors: SaveErrors['fields'], id: string): Partial<Record<string, string>> {
  const prefix = `${id}.`;
  return Object.fromEntries(
    Object.entries(fieldErrors).flatMap(([key, error]) =>
      error && key.startsWith(prefix) ? [[key.slice(prefix.length), error]] : [],
    ),
  );
}

/** Add / Edit dialog of [user-interface.md 4.2](../../../docs/design/user-interface.md#42-add--edit-dialog). */
export function RecordDialog<TValues, TChoices = object>({
  title,
  mode = 'add',
  fields,
  page = noPageContext<TChoices>(),
  initial,
  onSave,
  onClose,
  notice,
  saveLabel = 'Save',
}: RecordDialogProps<TValues, TChoices>) {
  const [values, setValues] = useState(initial);
  const { saving, fieldErrors, message, save, clearError } = useSave(() => onSave(values));
  // The ids of the fields that show a control: the error of any other field is said at the top.
  const seen: string[] = [];
  const rows = rowsOf(fields).map((row) => {
    // A field that shows nothing, such as one another value hides, takes no place in its row.
    const shown = row
      .map((field) => ({
        field,
        control: field.render(
          {
            value: values[field.id],
            values,
            onChange: (value) => {
              setValues({ ...values, [field.id]: value });
              clearError(field.id);
            },
            setValues: (patch) => {
              setValues({ ...values, ...patch });
              for (const id of Object.keys(patch)) clearError(id);
            },
            error: fieldErrors[field.id],
            errors: partErrors(fieldErrors, field.id),
            disabled: saving,
            mode,
          },
          page,
        ),
      }))
      .filter(({ control }) => control !== null && control !== undefined && control !== false);
    // A shown field says the errors of its parts itself.
    for (const { field } of shown)
      seen.push(field.id, ...Object.keys(partErrors(fieldErrors, field.id)).map((part) => `${field.id}.${part}`));
    const controls = shown.map(({ field, control }) => <Fragment key={field.id}>{control}</Fragment>);
    if (row.length === 1) return controls;
    // A row keeps two halves unless one of its fields asks for a width.
    const tracks = row.some((field) => field.track)
      ? shown.map(({ field }) => field.track ?? 'minmax(0, 1fr)')
      : undefined;
    return (
      <FormRow key={row[0].id} tracks={tracks}>
        {controls}
      </FormRow>
    );
  });
  const said = topMessage(message, fieldErrors, seen);
  return (
    <Dialog title={title} onClose={onClose} busy={saving}>
      <DialogBody>
        <FormStack>
          {notice}
          {said && <MessageBox kind="error">{said}</MessageBox>}
          {rows}
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" onClick={() => void save()} disabled={saving}>
          {saving ? 'Saving...' : saveLabel}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
