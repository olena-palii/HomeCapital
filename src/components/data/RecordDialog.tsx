import { Fragment, useState } from 'react';
import { Button, Dialog, DialogBody, DialogFooter, FormRow, FormStack, MessageBox } from '../base';
import { noPageContext } from './form';
import type { FormFields, PageContext, SaveErrors } from './form';
import { useSave } from './useSave';

export type RecordDialogProps<TValues, TChoices = object> = {
  /** "Add Category" or "Edit Category". */
  title: string;
  fields: FormFields<TValues, TChoices>;
  /** What the fields see besides their values; nothing loaded and no scope when not given. */
  page?: PageContext<TChoices>;
  /** Default values for Add, the row's values for Edit. */
  initial: TValues;
  /** Resolves to `null` when saved; the caller then closes the dialog. */
  onSave: (values: TValues) => Promise<SaveErrors | null>;
  onClose: () => void;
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

/** Add / Edit dialog of [user-interface.md 4.2](../../../docs/design/user-interface.md#42-add--edit-dialog). */
export function RecordDialog<TValues, TChoices = object>({
  title,
  fields,
  page = noPageContext<TChoices>(),
  initial,
  onSave,
  onClose,
}: RecordDialogProps<TValues, TChoices>) {
  const [values, setValues] = useState(initial);
  const { saving, fieldErrors, message, save, clearError } = useSave(() => onSave(values));
  return (
    <Dialog title={title} onClose={onClose} busy={saving}>
      <DialogBody>
        <FormStack>
          {message && <MessageBox kind="error">{message}</MessageBox>}
          {rowsOf(fields).map((row) => {
            const controls = row.map((field) => (
              <Fragment key={field.id}>
                {field.render(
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
                    disabled: saving,
                  },
                  page,
                )}
              </Fragment>
            ));
            return row.length > 1 ? <FormRow key={row[0].id}>{controls}</FormRow> : controls;
          })}
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" onClick={() => void save()} disabled={saving}>
          {saving ? 'Saving...' : 'Save'}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
