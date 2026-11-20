import { Fragment, useState } from 'react';
import { Button, Dialog, DialogBody, DialogFooter, FormStack, MessageBox } from '../base';
import type { FormFields, SaveErrors } from './form';
import { useSave } from './useSave';

export type RecordDialogProps<TValues> = {
  /** "Add Category" or "Edit Category". */
  title: string;
  fields: FormFields<TValues>;
  /** Default values for Add, the row's values for Edit. */
  initial: TValues;
  /** Resolves to `null` when saved; the caller then closes the dialog. */
  onSave: (values: TValues) => Promise<SaveErrors | null>;
  onClose: () => void;
};

/** Add / Edit dialog of [user-interface.md 4.2](../../../docs/design/user-interface.md#42-add--edit-dialog). */
export function RecordDialog<TValues>({ title, fields, initial, onSave, onClose }: RecordDialogProps<TValues>) {
  const [values, setValues] = useState(initial);
  const { saving, fieldErrors, message, save, clearError } = useSave(() => onSave(values));
  return (
    <Dialog title={title} onClose={onClose} busy={saving}>
      <DialogBody>
        <FormStack>
          {message && <MessageBox kind="error">{message}</MessageBox>}
          {fields.map((field) => (
            <Fragment key={field.id}>
              {field.render({
                value: values[field.id],
                onChange: (value) => {
                  setValues({ ...values, [field.id]: value });
                  clearError(field.id);
                },
                error: fieldErrors[field.id],
                disabled: saving,
              })}
            </Fragment>
          ))}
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
